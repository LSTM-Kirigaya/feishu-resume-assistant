#!/usr/bin/env npx ts-node
/**
 * 简历管线验证脚本
 * 验证从 PDF 输入到飞书多维表格上传的完整流程，包括数据表匹配
 * 
 * 使用方式：
 *   npx ts-node scripts/verify-pipeline.ts
 *   npx ts-node scripts/verify-pipeline.ts --pdf=./mock/real_resumes/黄哲龙.pdf
 */

import * as path from 'path';
import * as fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

import { ResumePipeline } from '../src/services/resume-pipeline';
import { config } from '../src/config';
import { logger } from '../src/utils/logger';

const MOCK_REAL_RESUMES = path.resolve(__dirname, '../mock/real_resumes');

async function findPdfInMockDir(): Promise<string | null> {
  if (!fs.existsSync(MOCK_REAL_RESUMES)) {
    return null;
  }
  const files = fs.readdirSync(MOCK_REAL_RESUMES);
  const pdf = files.find(f => f.toLowerCase().endsWith('.pdf'));
  return pdf ? path.join(MOCK_REAL_RESUMES, pdf) : null;
}

async function main() {
  console.log('========================================');
  console.log('=== 简历管线验证 ===');
  console.log('========================================\n');

  // 解析参数
  let pdfPath = process.argv.find(a => a.startsWith('--pdf='))?.split('=')[1];
  if (!pdfPath) {
    pdfPath = await findPdfInMockDir() ?? undefined;
  }
  if (pdfPath && !path.isAbsolute(pdfPath)) {
    pdfPath = path.resolve(process.cwd(), pdfPath);
  }

  if (!pdfPath || !fs.existsSync(pdfPath)) {
    console.error('❌ 未找到 PDF 文件');
    console.error('请指定：--pdf=./mock/real_resumes/xxx.pdf');
    console.error('或在 mock/real_resumes 目录下放置 PDF 文件');
    process.exit(1);
  }

  console.log(`📄 PDF: ${pdfPath}`);
  console.log(`📧 飞书配置: bitable=${config.feishu.bitableToken}, table=${config.feishu.tableId}`);
  console.log('');

  const subject = '应聘算法工程师 - 管线验证测试';
  const from = 'verify-pipeline@test.local';
  const body = '这是管线验证测试邮件';

  // 使用默认表格验证（enableTableMatching: false），确保能成功写入
  const useDefaultTable = process.argv.includes('--no-matching');
  const pipeline = new ResumePipeline({
    writeToFeishu: true,
    enableTableMatching: !useDefaultTable,
  });

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`执行管线：PDF 解析 → LLM 提取 → ${useDefaultTable ? '默认表格' : '岗位匹配'} → 飞书写入`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    const result = await pipeline.parseFromPdf(
      pdfPath,
      subject,
      body,
      from,
      undefined,
    );

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 验证结果');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  成功: ${result.success}`);
    if (result.resume) {
      console.log(`  姓名: ${result.resume.name}`);
      console.log(`  岗位: ${result.resume.position || '(未提取)'}`);
      console.log(`  邮箱: ${result.resume.email}`);
    }
    if (result.matchedTable) {
      console.log(`  匹配表格: ${result.matchedTable.tableName} (${result.matchedTable.tableId})`);
    }
    if (result.feishuRecordId) {
      console.log(`  飞书记录 ID: ${result.feishuRecordId}`);
      console.log(`  查看: https://bcnkfk6ai293.feishu.cn/base/${config.feishu.bitableToken}?table=${result.matchedTable?.tableId || config.feishu.tableId}`);
      console.log('\n✅ 管线验证通过：简历已成功写入飞书多维表格');
    } else if (result.skipReason) {
      console.log(`  跳过原因: ${result.skipReason}`);
      console.log('\n⚠️ 管线执行完成，但因岗位不匹配未写入飞书');
      console.log('   提示：可将 enableTableMatching 设为 false 以使用默认表格');
    } else if (result.error) {
      console.log(`  错误: ${result.error}`);
      console.log('\n❌ 管线验证失败');
      process.exit(1);
    } else {
      console.log('\n⚠️ 未写入飞书（请检查配置）');
    }
    console.log('');
  } catch (err) {
    console.error('\n❌ 管线执行异常:', err);
    process.exit(1);
  }
}

main();
