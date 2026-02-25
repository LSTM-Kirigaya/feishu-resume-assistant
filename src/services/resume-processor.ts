/**
 * 简历处理器（支持岗位匹配）
 * 处理新邮件，判断是否为简历投递，匹配岗位并写入对应的简历收集表格
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { EmailMessage } from '../services/email';
import { resumePipeline } from '../services/resume-pipeline';
import { structuredExtractor } from '../services/structured-extractor';
import { feishuService } from '../services/feishu';
import { jobPositionService, JobPosition } from '../services/job-position';
import { convertToFeishuFields } from '../services/resume-parser';
import { config } from '../config';
import * as path from 'path';
import * as fs from 'fs';

export interface ResumeProcessResult {
  isResume: boolean;
  confidence: number;
  reason: string;
  matchedPosition?: JobPosition | null;
  resumeData?: any;
  feishuRecordId?: string;
  targetTable?: {
    appToken: string;
    tableId: string;
    positionName: string;
  };
  error?: string;
}

/**
 * 简历处理器类（支持岗位匹配）
 */
export class ResumeProcessor extends EventEmitter {
  private processedEmails: Set<string> = new Set();

  constructor() {
    super();
    
    // 初始化岗位管理服务
    if (config.jobManager.masterBitableToken && config.jobManager.masterTableId) {
      jobPositionService.initConfig(
        config.jobManager.masterBitableToken,
        config.jobManager.masterTableId
      );
    }
  }

  /**
   * 处理新邮件
   */
  async processEmail(email: EmailMessage): Promise<ResumeProcessResult> {
    const emailId = email.id;

    // 避免重复处理
    if (this.processedEmails.has(emailId)) {
      logger.debug(`邮件已处理过，跳过：${emailId}`);
      return {
        isResume: false,
        confidence: 0,
        reason: '邮件已处理',
      };
    }

    this.processedEmails.add(emailId);
    logger.info(`开始处理邮件：${email.subject} (ID: ${emailId})`);

    try {
      // 步骤 1: 判断是否为简历邮件
      logger.debug('步骤 1: 判断是否为简历邮件...');
      const judgment = await structuredExtractor.isResumeEmail(email.subject, email.body);

      logger.info(`邮件判断结果：${judgment.isResume ? '是简历' : '非简历'} (置信度：${judgment.confidence.toFixed(2)})`);

      if (!judgment.isResume) {
        logger.info(`非简历邮件，跳过：${judgment.reason}`);
        return {
          isResume: false,
          confidence: judgment.confidence,
          reason: judgment.reason,
        };
      }

      // 步骤 2: 提取应聘岗位
      logger.debug('步骤 2: 提取应聘岗位...');
      const positionFromEmail = await this.extractPositionFromEmail(email.subject, email.body);
      
      if (!positionFromEmail) {
        logger.warn('无法从邮件中提取岗位信息');
        return {
          isResume: true,
          confidence: judgment.confidence,
          reason: '无法提取岗位信息',
          error: '无法从邮件中提取岗位信息',
        };
      }

      logger.info(`提取到岗位：${positionFromEmail}`);

      // 步骤 3: 匹配岗位
      logger.debug('步骤 3: 匹配岗位...');
      let matchedPosition: JobPosition | null = null;
      let shouldCreateNewPosition = false;

      if (jobPositionService.isConfigured()) {
        matchedPosition = await jobPositionService.matchPosition(positionFromEmail);
        
        if (!matchedPosition) {
          logger.warn(`未匹配到岗位：${positionFromEmail}`);
          // 可以选择创建新岗位或跳过
          // 这里选择跳过，如果需要创建可以设置 shouldCreateNewPosition = true
          return {
            isResume: true,
            confidence: judgment.confidence,
            reason: judgment.reason,
            matchedPosition: null,
            error: `未匹配到岗位：${positionFromEmail}`,
          };
        }

        logger.info(`匹配到岗位：${matchedPosition.positionName}`);
        logger.info(`简历收集表格：${matchedPosition.resumeBitableToken} / ${matchedPosition.resumeTableId}`);
      } else {
        logger.warn('岗位管理未配置，使用默认表格');
      }

      // 步骤 4: 查找 PDF 附件并解析简历
      logger.debug('步骤 4: 解析简历...');
      const pdfAttachment = email.attachments.find(
        (att) => att.filename.toLowerCase().endsWith('.pdf') && att.content
      );

      let resumeResult: any;

      if (pdfAttachment && pdfAttachment.content) {
        // 有 PDF 附件
        logger.debug('解析 PDF 简历...');
        const tempPdfPath = path.join(process.cwd(), 'temp', 'resume.pdf');
        fs.writeFileSync(tempPdfPath, pdfAttachment.content);

        try {
          // 使用匹配的岗位表格
          if (matchedPosition) {
            resumeResult = await resumePipeline.parseFromPdf(
              tempPdfPath,
              email.subject,
              email.body,
              email.from,
              {
                appToken: matchedPosition.resumeBitableToken,
                tableId: matchedPosition.resumeTableId,
              }
            );
          } else {
            resumeResult = await resumePipeline.parseFromPdf(
              tempPdfPath,
              email.subject,
              email.body,
              email.from
            );
          }

          fs.unlinkSync(tempPdfPath);
        } catch (pdfErr) {
          logger.error(`PDF 解析失败，尝试从邮件正文提取：${pdfErr}`);
          resumeResult = await resumePipeline.parseFromText(email.subject, email.body, email.from);
        }
      } else {
        // 无 PDF 附件，从邮件正文提取
        logger.debug('从邮件正文提取简历信息...');
        resumeResult = await resumePipeline.parseFromText(email.subject, email.body, email.from);
      }

      // 步骤 5: 处理结果
      if (!resumeResult.success || !resumeResult.resume) {
        logger.warn(`简历提取失败：${resumeResult.error}`);
        return {
          isResume: true,
          confidence: judgment.confidence,
          reason: judgment.reason,
          matchedPosition,
          error: resumeResult.error,
        };
      }

      logger.info(`简历提取成功：${resumeResult.resume.name} - ${resumeResult.resume.position || positionFromEmail}`);

      // 步骤 6: 写入对应的简历收集表格
      let feishuRecordId: string | undefined;
      let targetTable: ResumeProcessResult['targetTable'];

      if (resumeResult.feishuRecordId) {
        feishuRecordId = resumeResult.feishuRecordId;
        
        if (matchedPosition) {
          targetTable = {
            appToken: matchedPosition.resumeBitableToken,
            tableId: matchedPosition.resumeTableId,
            positionName: matchedPosition.positionName,
          };
        }
        
        logger.info(`已写入简历收集表格：${feishuRecordId}`);
      }

      // 触发自定义事件
      this.emit('resumeProcessed', {
        email,
        resume: resumeResult.resume,
        matchedPosition,
        feishuRecordId,
        targetTable,
      });

      return {
        isResume: true,
        confidence: judgment.confidence,
        reason: judgment.reason,
        matchedPosition,
        resumeData: resumeResult.resume,
        feishuRecordId,
        targetTable,
      };
    } catch (error) {
      logger.error(`处理邮件失败：${error}`);
      return {
        isResume: false,
        confidence: 0,
        reason: `处理失败：${error}`,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 从邮件中提取岗位名称
   */
  private async extractPositionFromEmail(subject: string, body: string): Promise<string | null> {
    // 首先尝试从主题提取
    const positionPatterns = [
      /应聘\s*(.+?)(?:\s*[-—-]\s*.+?)?$/i,
      /求职\s*(.+?)$/i,
      /申请\s*(.+?)$/i,
      /Position:\s*(.+?)$/i,
      /Apply for:\s*(.+?)$/i,
    ];

    for (const pattern of positionPatterns) {
      const match = subject.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    // 尝试从正文提取
    try {
      const extraction = await structuredExtractor.extractResume(body);
      if (extraction.position) {
        return extraction.position;
      }
    } catch (e) {
      logger.debug(`从正文提取岗位失败：${e}`);
    }

    // 降级：返回主题中的关键词
    const keywords = subject.replace(/应聘 | 求职 | 申请 |apply|position/gi, '').trim();
    if (keywords.length > 0 && keywords.length < 50) {
      return keywords;
    }

    return null;
  }

  /**
   * 清除已处理记录
   */
  clearProcessedRecords(): void {
    const oldSize = this.processedEmails.size;
    this.processedEmails.clear();
    logger.info(`已清除 ${oldSize} 条已处理记录`);
  }
}

export const resumeProcessor = new ResumeProcessor();
export default resumeProcessor;
