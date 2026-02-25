/**
 * PDF 解析服务
 * 使用 pdf-parse 库解析 PDF 文件内容
 */

import * as fs from 'fs';
import * as path from 'path';
import pdf from 'pdf-parse';
import { logger } from '../utils/logger';

export interface PdfParseResult {
  text: string;
  pageCount: number;
  info: {
    title?: string;
    author?: string;
    subject?: string;
    creator?: string;
    producer?: string;
    creationDate?: string;
    modDate?: string;
  };
}

/**
 * 解析 PDF 文件
 * @param filePath PDF 文件路径
 * @returns 解析结果
 */
export async function parsePdf(filePath: string): Promise<PdfParseResult> {
  try {
    logger.debug(`开始解析 PDF 文件：${filePath}`);
    
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`文件不存在：${filePath}`);
    }
    
    // 读取 PDF 文件
    const dataBuffer = fs.readFileSync(filePath);
    
    // 使用 pdf-parse 解析
    const data = await pdf(dataBuffer);
    
    const result: PdfParseResult = {
      text: data.text,
      pageCount: data.numpages,
      info: {
        title: data.info?.Title,
        author: data.info?.Author,
        subject: data.info?.Subject,
        creator: data.info?.Creator,
        producer: data.info?.Producer,
        creationDate: data.info?.CreationDate,
        modDate: data.info?.ModDate,
      },
    };
    
    logger.debug(`PDF 解析完成：${data.numpages} 页，${data.text.length} 字符`);
    
    return result;
  } catch (error) {
    logger.error(`PDF 解析失败：${error}`);
    throw error;
  }
}

/**
 * 解析 PDF Buffer
 * @param buffer PDF 文件 Buffer
 * @returns 解析结果
 */
export async function parsePdfBuffer(buffer: Buffer): Promise<PdfParseResult> {
  try {
    const data = await pdf(buffer);
    
    return {
      text: data.text,
      pageCount: data.numpages,
      info: {
        title: data.info?.Title,
        author: data.info?.Author,
        subject: data.info?.Subject,
        creator: data.info?.Creator,
        producer: data.info?.Producer,
        creationDate: data.info?.CreationDate,
        modDate: data.info?.ModDate,
      },
    };
  } catch (error) {
    logger.error(`PDF Buffer 解析失败：${error}`);
    throw error;
  }
}

/**
 * 清理 PDF 文本
 * 移除多余的空白字符和乱码
 * @param text 原始文本
 * @returns 清理后的文本
 */
export function cleanPdfText(text: string): string {
  return text
    // 替换多个空白字符为单个空格
    .replace(/\s+/g, ' ')
    // 移除特殊字符
    .replace(/[^\x20-\x7E\u4e00-\u9fa5]/g, '')
    // 移除行首行尾空白
    .trim();
}
