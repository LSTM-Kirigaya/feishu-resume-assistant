/**
 * 简历到飞书完整流程
 *
 * 用户投递简历 → 解析 → 匹配数据表 → 同步 PRD 字段 → 上传 PDF → 写入记录
 */

import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';
import { parsePdf, parsePdfBuffer } from './pdf-parser';
import { structuredExtractor } from './structured-extractor';
import { convertToFeishuFields, type Resume, type EmailInfo } from './resume-parser';
import { feishuService } from './feishu';
import { config } from '../config';

export interface ProcessResumeResult {
  success: boolean;
  resume?: Resume;
  email?: EmailInfo;
  feishuRecordId?: string;
  matchedTable?: { appToken: string; tableId: string; tableName: string };
  fieldsCreated?: number;
  skipReason?: string;
  error?: string;
}

export interface ProcessResumeOptions {
  /** 岗位匹配阈值，默认 0.6 */
  matchingThreshold?: number;
  /** 是否跳过字段同步（表已有完整字段时可设为 true） */
  skipFieldSync?: boolean;
}

/**
 * 完整流程：解析简历 → 匹配数据表 → 同步 PRD 字段 → 上传 PDF → 写入飞书
 *
 * @param pdfPath PDF 文件路径
 * @param emailSubject 邮件主题
 * @param emailBody 邮件正文
 * @param emailFrom 发件人邮箱
 */
export async function processResumeToFeishu(
  pdfPath: string,
  emailSubject: string,
  emailBody: string,
  emailFrom: string,
  options: ProcessResumeOptions = {}
): Promise<ProcessResumeResult> {
  const { matchingThreshold = 0.6, skipFieldSync = false } = options;

  try {
    logger.info(`[完整流程] 开始处理简历：${pdfPath}`);

    // 1. 解析 PDF
    logger.debug('[完整流程] 步骤 1: 解析 PDF...');
    const pdfResult = await parsePdf(pdfPath);
    const pdfText = pdfResult.text;

    // 2. 提取简历信息
    logger.debug('[完整流程] 步骤 2: 提取简历信息...');
    let resume = await structuredExtractor.extractResume(pdfText);
    const emailInfo: EmailInfo = {
      subject: emailSubject,
      from: emailFrom,
      body: emailBody,
      receivedTime: new Date().toISOString(),
    };

    // 若简历未提取岗位，尝试从邮件主题提取（供飞书字段展示用）
    if (!resume.position?.trim() && emailSubject) {
      const match = emailSubject.match(/应聘[：:\s]*([^\s-—]+)/);
      if (match) {
        resume = { ...resume, position: match[1].trim() };
        logger.debug(`[完整流程] 从邮件主题提取岗位：${resume.position}`);
      }
    }

    // 3. 基于 PDF 与邮件全文在 LLM 上下文中匹配数据表（不依赖应聘岗位字段）
    logger.debug('[完整流程] 步骤 3: 基于简历与邮件全文匹配数据表...');
    const matchResult = await feishuService.findMatchingTableByContent(
      pdfText,
      emailSubject,
      emailBody
    );

    if ('skipReason' in matchResult) {
      logger.warn(`[完整流程] ${matchResult.skipReason}`);
      return {
        success: true,
        resume,
        email: emailInfo,
        skipReason: matchResult.skipReason,
      };
    }

    const matchingTable = matchResult;
    logger.info(`[完整流程] 匹配到数据表：${matchingTable.tableName} (${matchingTable.tableId})`);

    // 4. 同步 PRD 字段（若表字段与 PRD 不一致则创建缺失字段）
    let fieldsCreated = 0;
    if (!skipFieldSync) {
      logger.debug('[完整流程] 步骤 4: 同步 PRD 字段...');
      fieldsCreated = await feishuService.ensureTableFieldsMatchPrd(matchingTable.tableId);
      if (fieldsCreated > 0) {
        logger.info(`[完整流程] 新增 ${fieldsCreated} 个字段`);
      }
    }

    // 5. 上传 PDF 附件
    logger.debug('[完整流程] 步骤 5: 上传 PDF 附件...');
    let fileToken: string | undefined;
    try {
      fileToken = await feishuService.uploadMedia(pdfPath);
    } catch (uploadErr) {
      logger.warn(`[完整流程] PDF 上传失败，将跳过附件：${uploadErr}`);
    }

    // 6. 写入记录（仅写入表中已存在字段，避免因部分字段创建失败而报错）
    logger.debug('[完整流程] 步骤 6: 写入飞书记录...');
    const fields = convertToFeishuFields(resume, emailInfo, fileToken);
    const recordId = await feishuService.createRecord(fields, matchingTable.tableId, {
      filterToExistingFields: true,
    });

    logger.info(`[完整流程] 完成：${resume.name} → ${matchingTable.tableName}，记录 ${recordId}`);

    return {
      success: true,
      resume,
      email: emailInfo,
      feishuRecordId: recordId,
      matchedTable: {
        appToken: config.feishu.bitableToken,
        tableId: matchingTable.tableId,
        tableName: matchingTable.tableName,
      },
      fieldsCreated,
    };
  } catch (error) {
    logger.error(`[完整流程] 失败：${error}`);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * 从 Buffer 处理简历（适用于邮件附件场景）
 */
export async function processResumeBufferToFeishu(
  pdfBuffer: Buffer,
  emailSubject: string,
  emailBody: string,
  emailFrom: string,
  pdfFileName: string = 'resume.pdf',
  options: ProcessResumeOptions = {}
): Promise<ProcessResumeResult> {
  const { matchingThreshold = 0.6, skipFieldSync = false } = options;

  try {
    logger.info(`[完整流程] 开始处理简历 Buffer`);

    const pdfResult = await parsePdfBuffer(pdfBuffer);
    let resume = await structuredExtractor.extractResume(pdfResult.text);
    const emailInfo: EmailInfo = {
      subject: emailSubject,
      from: emailFrom,
      body: emailBody,
      receivedTime: new Date().toISOString(),
    };

    if (!resume.position?.trim() && emailSubject) {
      const match = emailSubject.match(/应聘[：:\s]*([^\s-—]+)/);
      if (match) {
        resume = { ...resume, position: match[1].trim() };
      }
    }

    const matchResult = await feishuService.findMatchingTableByContent(
      pdfResult.text,
      emailSubject,
      emailBody
    );

    if ('skipReason' in matchResult) {
      return {
        success: true,
        resume,
        email: emailInfo,
        skipReason: matchResult.skipReason,
      };
    }

    const matchingTable = matchResult;
    let fieldsCreated = 0;
    if (!skipFieldSync) {
      fieldsCreated = await feishuService.ensureTableFieldsMatchPrd(matchingTable.tableId);
    }

    let fileToken: string | undefined;
    try {
      fileToken = await feishuService.uploadMediaFromBuffer(pdfBuffer, pdfFileName);
    } catch (uploadErr) {
      logger.warn(`[完整流程] PDF 上传失败：${uploadErr}`);
    }

    const fields = convertToFeishuFields(resume, emailInfo, fileToken);
    const recordId = await feishuService.createRecord(fields, matchingTable.tableId, {
      filterToExistingFields: true,
    });

    return {
      success: true,
      resume,
      email: emailInfo,
      feishuRecordId: recordId,
      matchedTable: {
        appToken: config.feishu.bitableToken,
        tableId: matchingTable.tableId,
        tableName: matchingTable.tableName,
      },
      fieldsCreated,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
