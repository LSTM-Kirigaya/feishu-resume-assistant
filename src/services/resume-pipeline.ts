/**
 * 简历解析管线
 * 整合 PDF 解析、大模型提取、飞书写入的完整流程
 */

import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';
import { config } from '../config';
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
  matchedTable?: { appToken: string; tableId: string; tableName: string };
  skipReason?: string;
}

export interface ResumePipelineOptions {
  appToken?: string;
  tableId?: string;
  writeToFeishu?: boolean;
  enableTableMatching?: boolean;
  matchingThreshold?: number;
}

/**
 * 简历解析管线
 */
export class ResumePipeline {
  private options: ResumePipelineOptions & {
    writeToFeishu: boolean;
    enableTableMatching: boolean;
    matchingThreshold: number;
  };

  constructor(options: ResumePipelineOptions = {}) {
    this.options = {
      writeToFeishu: true,
      enableTableMatching: true,
      matchingThreshold: 0.6,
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

      // 4. 岗位匹配：获取所有数据表，找出与应聘岗位最相关的表，无匹配则拒绝录入
      let matchedTable: { appToken: string; tableId: string; tableName: string } | undefined;
      let skipReason: string | undefined;

      if (this.options.writeToFeishu) {
        if (this.options.enableTableMatching) {
          // 将 PDF、邮件与所有数据表放入同一上下文，由大模型综合判断录入哪张表或拒绝
          logger.debug('步骤 4: 基于简历与邮件全文匹配数据表（LLM 上下文匹配）...');

          const appToken = targetTable?.appToken || this.options.appToken || process.env.FEISHU_BITABLE_TOKEN || config.feishu.bitableToken;

          if (appToken) {
            try {
              const matchResult = await feishuService.findMatchingTableByContent(
                pdfText,
                emailSubject,
                emailBody
              );

              if ('skipReason' in matchResult) {
                skipReason = matchResult.skipReason;
                logger.warn(skipReason);
                return { success: true, resume, email: emailInfo, skipReason };
              }

              matchedTable = {
                appToken,
                tableId: matchResult.tableId,
                tableName: matchResult.tableName,
              };
              logger.info(`找到匹配的数据表：${matchResult.tableName}`);
            } catch (err) {
              logger.error(`数据表匹配过程出错：${err}`);
              skipReason = `数据表匹配失败：${err}`;
              return {
                success: false,
                error: skipReason,
              };
            }
          } else {
            skipReason = '未配置飞书多维表格信息，无法进行岗位匹配';
            logger.warn(skipReason);
            return {
              success: true,
              resume,
              email: emailInfo,
              skipReason,
            };
          }
        } else {
          // 禁用岗位匹配：使用配置的默认表格
          const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN || config.feishu.bitableToken;
          const tableId = this.options.tableId || process.env.FEISHU_TABLE_ID || config.feishu.tableId;

          if (appToken && tableId) {
            matchedTable = {
              appToken,
              tableId,
              tableName: '默认表格',
            };
            logger.debug(`步骤 4: 使用默认表格 ${tableId}`);
          } else {
            skipReason = '未配置飞书表格信息';
            logger.warn(skipReason);
          }
        }
      }

      // 5. 写入飞书多维表格
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu && matchedTable) {
        logger.debug('步骤 5: 写入飞书多维表格...');

        const tableId = matchedTable.tableId;
        let fileToken: string | undefined;
        try {
          fileToken = await feishuService.uploadMedia(pdfPath);
        } catch (uploadErr) {
          logger.warn(`PDF 上传失败，将跳过附件字段：${uploadErr}`);
        }
        await feishuService.ensureTableFieldsMatchPrd(tableId);
        const fields = convertToFeishuFields(resume, emailInfo, fileToken);
        feishuRecordId = await feishuService.createRecord(fields, tableId, {
          filterToExistingFields: true,
        });
        logger.info(`飞书记录创建成功：${feishuRecordId} (表格：${matchedTable.tableName})`);
      }

      logger.info(`简历解析完成：${resume.name} - ${resume.position}`);

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
        matchedTable,
        skipReason,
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

      // 4. 岗位匹配：获取所有数据表，找出与应聘岗位最相关的表，无匹配则拒绝录入
      let matchedTable: { appToken: string; tableId: string; tableName: string } | undefined;
      let skipReason: string | undefined;

      if (this.options.writeToFeishu && this.options.enableTableMatching) {
        logger.debug('步骤 4: 基于简历与邮件全文匹配数据表（LLM 上下文匹配）...');

        const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN || config.feishu.bitableToken;

        if (appToken) {
          try {
            // 无 PDF 时，邮件正文即为简历内容
            const matchResult = await feishuService.findMatchingTableByContent(
              '',
              emailSubject,
              emailBody
            );

            if ('skipReason' in matchResult) {
              skipReason = matchResult.skipReason;
              logger.warn(skipReason);
              return { success: true, resume, email: emailInfo, skipReason };
            }

            matchedTable = {
              appToken,
              tableId: matchResult.tableId,
              tableName: matchResult.tableName,
            };
            logger.info(`找到匹配的数据表：${matchResult.tableName}`);
          } catch (err) {
            logger.error(`数据表匹配过程出错：${err}`);
            skipReason = `数据表匹配失败：${err}`;
            return {
              success: false,
              error: skipReason,
            };
          }
        } else {
          skipReason = '未配置飞书多维表格信息，无法进行岗位匹配';
          logger.warn(skipReason);
          return {
            success: true,
            resume,
            email: emailInfo,
            skipReason,
          };
        }
      }

      // 5. 写入飞书
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu && matchedTable) {
        const tableId = matchedTable.tableId;
        await feishuService.ensureTableFieldsMatchPrd(tableId);
        const fields = convertToFeishuFields(resume, emailInfo);
        feishuRecordId = await feishuService.createRecord(fields, tableId, {
          filterToExistingFields: true,
        });
      }

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
        matchedTable,
        skipReason,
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

      // 4. 岗位匹配：获取所有数据表，找出与应聘岗位最相关的表，无匹配则拒绝录入
      let matchedTable: { appToken: string; tableId: string; tableName: string } | undefined;
      let skipReason: string | undefined;

      if (this.options.writeToFeishu) {
        if (this.options.enableTableMatching) {
          logger.debug('步骤 4: 基于简历与邮件全文匹配数据表（LLM 上下文匹配）...');

          const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN || config.feishu.bitableToken;

          if (appToken) {
            try {
              const matchResult = await feishuService.findMatchingTableByContent(
                pdfText,
                emailSubject,
                emailBody
              );

              if ('skipReason' in matchResult) {
                skipReason = matchResult.skipReason;
                logger.warn(skipReason);
                return { success: true, resume, email: emailInfo, skipReason };
              }

              matchedTable = {
                appToken,
                tableId: matchResult.tableId,
                tableName: matchResult.tableName,
              };
              logger.info(`找到匹配的数据表：${matchResult.tableName}`);
            } catch (err) {
              logger.error(`数据表匹配过程出错：${err}`);
              return {
                success: false,
                error: `数据表匹配失败：${err}`,
              };
            }
          } else {
            skipReason = '未配置飞书多维表格信息，无法进行岗位匹配';
            logger.warn(skipReason);
            return {
              success: true,
              resume,
              email: emailInfo,
              skipReason,
            };
          }
        } else {
          const appToken = this.options.appToken || process.env.FEISHU_BITABLE_TOKEN || config.feishu.bitableToken;
          const tableId = this.options.tableId || process.env.FEISHU_TABLE_ID || config.feishu.tableId;
          if (appToken && tableId) {
            matchedTable = {
              appToken,
              tableId,
              tableName: '默认表格',
            };
          }
        }
      }

      // 5. 写入飞书
      let feishuRecordId: string | undefined;

      if (this.options.writeToFeishu && matchedTable) {
        let fileToken: string | undefined;
        try {
          fileToken = await feishuService.uploadMediaFromBuffer(pdfBuffer, 'resume.pdf');
        } catch (uploadErr) {
          logger.warn(`PDF 上传失败，将跳过附件字段：${uploadErr}`);
        }
        await feishuService.ensureTableFieldsMatchPrd(matchedTable.tableId);
        const fields = convertToFeishuFields(resume, emailInfo, fileToken);
        feishuRecordId = await feishuService.createRecord(fields, matchedTable.tableId, {
          filterToExistingFields: true,
        });
        logger.info(`飞书记录创建成功：${feishuRecordId} (表格：${matchedTable.tableName})`);
      }

      return {
        success: true,
        resume,
        email: emailInfo,
        feishuRecordId,
        matchedTable,
        skipReason,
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
