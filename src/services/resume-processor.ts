/**
 * 简历处理器
 * 处理新邮件，判断是否为简历投递，提取信息并写入飞书
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { EmailMessage } from '../services/email';
import { resumePipeline } from '../services/resume-pipeline';
import { structuredExtractor } from '../services/structured-extractor';
import { feishuService } from '../services/feishu';
import { convertToFeishuFields } from '../services/resume-parser';
import * as path from 'path';
import * as fs from 'fs';

export interface ResumeProcessResult {
  isResume: boolean;
  confidence: number;
  reason: string;
  resumeData?: any;
  feishuRecordId?: string;
  error?: string;
}

/**
 * 简历处理器类
 */
export class ResumeProcessor extends EventEmitter {
  private processedEmails: Set<string> = new Set();

  constructor() {
    super();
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

      // 步骤 2: 查找 PDF 附件
      logger.debug('步骤 2: 查找 PDF 附件...');
      const pdfAttachment = email.attachments.find(
        (att) => att.filename.toLowerCase().endsWith('.pdf') && att.content
      );

      let resumeResult: any;

      if (pdfAttachment && pdfAttachment.content) {
        // 步骤 3a: 有 PDF 附件，解析 PDF
        logger.debug('步骤 3a: 解析 PDF 简历...');
        
        // 保存 PDF 到临时文件
        const tempPdfPath = path.join(process.cwd(), 'temp', 'resume.pdf');
        fs.writeFileSync(tempPdfPath, pdfAttachment.content);

        try {
          resumeResult = await resumePipeline.parseFromPdf(
            tempPdfPath,
            email.subject,
            email.body,
            email.from
          );

          // 清理临时文件
          fs.unlinkSync(tempPdfPath);
        } catch (pdfErr) {
          logger.error(`PDF 解析失败，尝试从邮件正文提取：${pdfErr}`);
          // PDF 解析失败，尝试从邮件正文提取
          resumeResult = await resumePipeline.parseFromText(email.subject, email.body, email.from);
        }
      } else {
        // 步骤 3b: 无 PDF 附件，从邮件正文提取
        logger.debug('步骤 3b: 从邮件正文提取简历信息...');
        resumeResult = await resumePipeline.parseFromText(email.subject, email.body, email.from);
      }

      // 步骤 4: 处理结果
      if (!resumeResult.success || !resumeResult.resume) {
        logger.warn(`简历提取失败：${resumeResult.error}`);
        return {
          isResume: true,
          confidence: judgment.confidence,
          reason: judgment.reason,
          error: resumeResult.error,
        };
      }

      logger.info(`简历提取成功：${resumeResult.resume.name} - ${resumeResult.resume.position || '未指定岗位'}`);

      // 步骤 5: 写入飞书多维表格
      let feishuRecordId: string | undefined;

      if (resumeResult.feishuRecordId) {
        feishuRecordId = resumeResult.feishuRecordId;
        logger.info(`已写入飞书多维表格：${feishuRecordId}`);
      }

      // 触发自定义事件
      this.emit('resumeProcessed', {
        email,
        resume: resumeResult.resume,
        feishuRecordId,
      });

      return {
        isResume: true,
        confidence: judgment.confidence,
        reason: judgment.reason,
        resumeData: resumeResult.resume,
        feishuRecordId,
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
   * 清除已处理记录（定期清理，避免内存泄漏）
   */
  clearProcessedRecords(): void {
    const oldSize = this.processedEmails.size;
    this.processedEmails.clear();
    logger.info(`已清除 ${oldSize} 条已处理记录`);
  }
}

export const resumeProcessor = new ResumeProcessor();
export default resumeProcessor;
