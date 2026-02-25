/**
 * 简历解析管线
 * 整合 PDF 解析、大模型提取、飞书写入的完整流程
 */

import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';
import { parsePdf, parsePdfBuffer } from '../services/pdf-parser';
import { structuredExtractor } from '../services/structured-extractor';
import { convertToFeishuFields, type Resume, type EmailInfo } from '../services/resume-parser';
import { feishuService } from '../services/feishu';

export interface ResumeParsingResult {
  success: boolean;
  resume?: Resume;
  email?: EmailInfo;
  feishuRecordId?: string;
  error?: string;
}

export interface ResumePipelineOptions {
  appToken?: string;
  tableId?: string;
  writeToFeishu?: boolean;
}

/**
 * 简历解析管线
 */
export class ResumePipeline {
  private options: ResumePipelineOptions;

  constructor(options: ResumePipelineOptions = {}) {
    this.options = {
      writeToFeishu: true,
      ...options,
    };
  }

  /**
   * 从文件和邮件内容解析简历
   * @param pdfPath PDF 文件路径
   * @param emailSubject 邮件主题
   * @param emailBody 邮件正文
   * @param emailFrom 发件人邮箱
   * @param targetTable 目标表格（可选，用于岗位匹配）
   */
  async parseFromPdf(
    pdfPath: string,
    emailSubject: string,
    emailBody: string,
    emailFrom: string,
    targetTable?: { appToken: string; tableId: string }
  ): Promise<ResumeParsingResult> {
    try {
      logger.info(`开始解析简历：${pdfPath}`);

      // 1. 解析 PDF
      logger.debug('步骤 1: 解析 PDF 文件...');
      const pdfResult = await parsePdf(pdfPath);
      const pdfText = pdfResult.text;

      logger.debug(`PDF 解析完成：${pdfResult.pageCount} 页，${pdfText.length} 字符`);

      // 2. 使用大模型提取简历信息
      logger.debug('步骤 2: 提取简历信息...');
      const resume = await structuredExtractor.extractResume(pdfText);

      // 3. 提取邮件信息
      logger.debug('步骤 3: 提取邮件信息...');
      const emailInfo: EmailInfo = {
        subject: emailSubject,
        from: emailFrom,
        body: emailBody,
        receivedTime: new Date().toISOString(),
      };

      // 4. 写入飞书多维表格
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu) {
        logger.debug('步骤 4: 写入飞书多维表格...');

        // 使用目标表格或默认配置
        const appToken = targetTable?.appToken || this.options.appToken || process.env.FEISHU_BITABLE_TOKEN;
        const tableId = targetTable?.tableId || this.options.tableId || process.env.FEISHU_TABLE_ID;

        if (appToken && tableId) {
          const fields = convertToFeishuFields(resume, emailInfo);
          const result = await feishuService.createRecord(fields);
          feishuRecordId = result;
          logger.info(`飞书记录创建成功：${feishuRecordId}`);
        } else {
          logger.warn('飞书配置缺失，跳过写入');
        }
      }

      logger.info(`简历解析完成：${resume.name} - ${resume.position}`);

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
      };
    } catch (error) {
      logger.error(`简历解析失败：${error}`);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 从文本内容解析简历（无 PDF 附件）
   * @param emailSubject 邮件主题
   * @param emailBody 邮件正文
   * @param emailFrom 发件人邮箱
   */
  async parseFromText(
    emailSubject: string,
    emailBody: string,
    emailFrom: string
  ): Promise<ResumeParsingResult> {
    try {
      logger.info(`开始从文本解析简历`);

      // 1. 判断是否为简历邮件
      const checkResult = await structuredExtractor.isResumeEmail(emailSubject, emailBody);

      if (!checkResult.isResume) {
        logger.warn(`不是简历邮件：${checkResult.reason}`);
        return {
          success: false,
          error: `不是简历邮件：${checkResult.reason}`,
        };
      }

      logger.debug(`确认为简历邮件，置信度：${checkResult.confidence}`);

      // 2. 从邮件正文提取简历信息
      logger.debug('提取简历信息...');
      const resume = await structuredExtractor.extractResume(emailBody);

      // 3. 邮件信息
      const emailInfo: EmailInfo = {
        subject: emailSubject,
        from: emailFrom,
        body: emailBody,
        receivedTime: new Date().toISOString(),
      };

      // 4. 写入飞书
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu) {
        const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN;
        const tableId = this.options.tableId || process.env.FEISHU_TABLE_ID;

        if (appToken && tableId) {
          const fields = convertToFeishuFields(resume, emailInfo);
          const result = await feishuService.createRecord(fields);
          feishuRecordId = result;
        }
      }

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
      };
    } catch (error) {
      logger.error(`文本简历解析失败：${error}`);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 从 Buffer 解析简历
   * @param pdfBuffer PDF 文件 Buffer
   * @param emailSubject 邮件主题
   * @param emailBody 邮件正文
   * @param emailFrom 发件人邮箱
   */
  async parseFromPdfBuffer(
    pdfBuffer: Buffer,
    emailSubject: string,
    emailBody: string,
    emailFrom: string
  ): Promise<ResumeParsingResult> {
    try {
      logger.info(`开始从 Buffer 解析简历`);

      // 1. 解析 PDF Buffer
      const pdfResult = await parsePdfBuffer(pdfBuffer);
      const pdfText = pdfResult.text;

      // 2. 提取简历信息
      const resume = await structuredExtractor.extractResume(pdfText);

      // 3. 邮件信息
      const emailInfo: EmailInfo = {
        subject: emailSubject,
        from: emailFrom,
        body: emailBody,
        receivedTime: new Date().toISOString(),
      };

      // 4. 写入飞书
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu) {
        const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN;
        const tableId = this.options.tableId || process.env.FEISHU_TABLE_ID;

        if (appToken && tableId) {
          const fields = convertToFeishuFields(resume, emailInfo);
          const result = await feishuService.createRecord(fields);
          feishuRecordId = result;
        }
      }

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
      };
    } catch (error) {
      logger.error(`Buffer 简历解析失败：${error}`);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

export const resumePipeline = new ResumePipeline();
export default resumePipeline;
