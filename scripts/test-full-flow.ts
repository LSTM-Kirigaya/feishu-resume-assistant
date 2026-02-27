#!/usr/bin/env npx ts-node
/**
 * 完整流程测试：简历投递 → 匹配数据表 → 同步字段 → 上传附件 → 写入飞书
 *
 * 测试目标：技术类型岗位招聘 数据表
 *
 * 使用方式：
 *   npm run test:full-flow
 *   npx ts-node scripts/test-full-flow.ts --resume=auto --subject="应聘技术工程师"
 */

import * as path from 'path';
import * as fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

import { processResumeToFeishu } from '../src/services/resume-to-feishu';
import { config } from '../src/config';

function findPdf(): string {
  const dir = path.resolve(__dirname, '../mock/real_resumes');
  if (!fs.existsSync(dir)) throw new Error('mock/real_resumes 不存在');
  const files = fs.readdirSync(dir);
  const pdf = files.find((f) => f.toLowerCase().endsWith('.pdf'));
  if (!pdf) throw new Error('未找到 PDF');
  return path.join(dir, pdf);
}

async function main() {
  let pdfPath = process.argv.find((a) => a.startsWith('--resume='))?.split('=')[1];
  const subject =
    process.argv.find((a) => a.startsWith('--subject='))?.split('=')[1] ||
    '应聘技术工程师 - 完整流程测试';
  const from =
    process.argv.find((a) => a.startsWith('--from='))?.split('=')[1] ||
    'test-full-flow@local';

  if (pdfPath === 'auto' || !pdfPath) {
    pdfPath = findPdf();
  } else if (!path.isAbsolute(pdfPath)) {
    pdfPath = path.resolve(process.cwd(), pdfPath);
  }

  if (!fs.existsSync(pdfPath)) {
    console.error('❌ PDF 不存在：', pdfPath);
    process.exit(1);
  }

  console.log('========================================');
  console.log('=== 完整流程测试 ===');
  console.log('========================================\n');
  console.log(`📄 PDF: ${pdfPath}`);
  console.log(`📧 主题: ${subject}`);
  console.log(`🎯 目标表: 技术类型岗位招聘\n`);
  console.log('流程：解析 → 匹配表 → 同步 PRD 字段 → 上传 PDF → 写入\n');

  const result = await processResumeToFeishu(
    pdfPath,
    subject,
    '',
    from,
    { matchingThreshold: 0.5 }
  );

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 测试结果');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`  成功: ${result.success}`);

  if (result.resume) {
    console.log(`  姓名: ${result.resume.name}`);
    console.log(`  岗位: ${result.resume.position || '(未提取)'}`);
  }

  if (result.matchedTable) {
    console.log(`  匹配表: ${result.matchedTable.tableName}`);
    console.log(`  Table ID: ${result.matchedTable.tableId}`);
  }

  if (result.fieldsCreated !== undefined && result.fieldsCreated > 0) {
    console.log(`  新增字段: ${result.fieldsCreated} 个`);
  }

  if (result.feishuRecordId) {
    console.log(`  飞书记录: ${result.feishuRecordId}`);
    console.log(
      `  查看: https://bcnkfk6ai293.feishu.cn/base/${config.feishu.bitableToken}?table=${result.matchedTable?.tableId}`
    );
    console.log('\n✅ 完整流程测试通过');
  } else if (result.skipReason) {
    console.log(`  跳过: ${result.skipReason}`);
    console.log('\n⚠️ 未写入（岗位不匹配）');
    process.exit(1);
  } else if (result.error) {
    console.log(`  错误: ${result.error}`);
    console.log('\n❌ 测试失败');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌', err);
  process.exit(1);
});
