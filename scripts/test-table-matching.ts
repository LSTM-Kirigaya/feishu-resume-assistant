#!/usr/bin/env npx ts-node
/**
 * 数据表匹配逻辑测试（不写入飞书）
 * 以 mock/real_resumes 中的 PDF 为样例，测试 LLM 上下文匹配环节
 *
 * 使用方式：
 *   npx ts-node scripts/test-table-matching.ts
 *   npx ts-node scripts/test-table-matching.ts --pdf=./mock/real_resumes/黄哲龙.pdf
 *   npx ts-node scripts/test-table-matching.ts --pdf=./mock/resumes/resume_001.pdf --mock-tables
 *
 * 参数：
 *   --pdf=路径     指定 PDF 文件（不指定则自动在 mock/real_resumes 或 mock/resumes 中查找）
 *   --all          测试目录下所有 PDF（逐个输出匹配结果）
 *   --mock-tables  使用模拟数据表列表（不调用飞书 API，仅测试 LLM 匹配逻辑）
 *   --subject=xxx  邮件主题（默认：应聘前端工程师 - 测试）
 *   --body=xxx     邮件正文（默认：请查阅附件简历）
 */

import * as path from 'path';
import * as fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

import { parsePdf } from '../src/services/pdf-parser';
import { structuredExtractor } from '../src/services/structured-extractor';
import { feishuService } from '../src/services/feishu';
import { logger } from '../src/utils/logger';

const DIRS = [
  path.resolve(__dirname, '../mock/real_resumes'),
  path.resolve(__dirname, '../mock/resumes'),
];

/** 模拟数据表（与常见岗位对应） */
const MOCK_TABLES = [
  { tableId: 'mock-1', tableName: '前端工程师', description: '前端/Web 开发岗位' },
  { tableId: 'mock-2', tableName: '后端工程师', description: '后端/服务端开发岗位' },
  { tableId: 'mock-3', tableName: '算法工程师', description: '算法/AI 岗位' },
  { tableId: 'mock-4', tableName: '产品经理', description: '产品设计与管理' },
  { tableId: 'mock-5', tableName: '技术类型岗位招聘', description: '通用技术岗位' },
];

function findPdfs(all: boolean): string[] {
  const results: string[] = [];
  for (const dir of DIRS) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir);
    const pdfs = files.filter((f) => f.toLowerCase().endsWith('.pdf')).map((f) => path.join(dir, f));
    results.push(...pdfs);
    if (!all) return results.length ? [results[0]] : [];
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  let pdfPath = args.find((a) => a.startsWith('--pdf='))?.split('=')[1];
  const useMockTables = args.includes('--mock-tables');
  const runAll = args.includes('--all');
  const subject = args.find((a) => a.startsWith('--subject='))?.split('=')[1] || '应聘前端工程师 - 测试';
  const body = args.find((a) => a.startsWith('--body='))?.split('=')[1] || '请查阅附件简历。';

  let pdfPaths: string[] = [];
  if (pdfPath) {
    if (!path.isAbsolute(pdfPath)) pdfPath = path.resolve(process.cwd(), pdfPath);
    if (fs.existsSync(pdfPath)) pdfPaths = [pdfPath];
  } else {
    pdfPaths = findPdfs(runAll);
  }

  if (pdfPaths.length === 0) {
    console.error('❌ 未找到 PDF 文件');
    console.error('  请指定：--pdf=./mock/real_resumes/xxx.pdf');
    console.error('  或使用 --all 测试 mock/real_resumes 与 mock/resumes 下所有 PDF');
    process.exit(1);
  }

  console.log('========================================');
  console.log('=== 数据表匹配环节测试（不写入飞书）===');
  console.log('========================================\n');
  console.log(`📄 PDF: ${pdfPaths.length} 个`);
  console.log(`📧 主题: ${subject}`);
  console.log(`📋 表源: ${useMockTables ? '模拟数据表' : '飞书多维表格'}\n`);

  let tables: { tableId: string; tableName: string; description?: string }[];
  if (useMockTables) {
    tables = MOCK_TABLES;
    console.log('可选数据表：');
    tables.forEach((t) => console.log(`  - ${t.tableName}${t.description ? ` (${t.description})` : ''}`));
  } else {
    try {
      tables = await feishuService.listAllTables();
      if (tables.length === 0) tables = MOCK_TABLES;
    } catch {
      tables = MOCK_TABLES;
    }
  }
  console.log('');

  try {
    for (let i = 0; i < pdfPaths.length; i++) {
      const p = pdfPaths[i];
      if (pdfPaths.length > 1) {
        console.log(`\n━━━ [${i + 1}/${pdfPaths.length}] ${path.basename(p)} ━━━`);
      }
      console.log('步骤 1: 解析 PDF...');
      const pdfResult = await parsePdf(p);
      console.log(`  ✓ ${pdfResult.pageCount} 页，${pdfResult.text.length} 字符`);

      console.log('步骤 2: LLM 上下文匹配...');
      const result = await structuredExtractor.matchTableForResume(
        { pdfText: pdfResult.text, emailSubject: subject, emailBody: body },
        tables
      );

      const rejected = 'reject' in result && result.reject;
      if (rejected) {
        console.log(`  ❌ 拒绝: ${result.reason}`);
      } else {
        const m = result as { tableId: string; tableName: string; reason: string };
        console.log(`  ✅ 匹配: ${m.tableName} | ${m.reason || '-'}`);
      }
    }
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ 测试完成');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  } catch (err) {
    console.error('\n❌ 测试异常:', err);
    logger.error(String(err));
    process.exit(1);
  }
}

main();
