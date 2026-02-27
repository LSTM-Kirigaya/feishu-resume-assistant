#!/usr/bin/env npx ts-node
/**
 * 批量上传 PDF 简历到飞书多维表格
 *
 * 流程：
 * 1. 从指定目录读取所有 PDF 文件
 * 2. 按 resume-pipeline 解析并录入飞书多维表格（含岗位匹配、PDF 附件上传）
 * 3. 每完成一条录入，向飞书群【艺见心招聘专员群】发送通知，并附带多维表格链接
 *
 * 用法：
 *   npm run batch:upload  # 使用默认路径（微信文件目录 2026-02）
 *   npm run batch:upload -- --folder="C:\path\to\pdf\folder"
 *   npm run batch:upload -- "C:\path\to\pdf\folder"
 *
 * 环境变量：
 *   FEISHU_GROUP_CHAT_ID  - 目标群 chat_id（默认使用艺见心招聘专员群）
 *   --no-matching         - 禁用岗位匹配，使用默认表格
 */

import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';

dotenv.config();

import { ResumePipeline } from '../src/services/resume-pipeline';
import { sendResumeNotification } from '../src/utils/feishu-notification';

const DEFAULT_PDF_FOLDER =
  'C:\\Users\\K\\Documents\\xwechat_files\\wxid_ttvnuqp8rqoq22_4099\\msg\\file\\2026-02';

/**
 * 获取目录下所有 PDF 文件的完整路径（支持中文文件名）
 */
function getPdfFiles(folderPath: string): string[] {
  if (!fs.existsSync(folderPath)) {
    return [];
  }
  const entries = fs.readdirSync(folderPath, { withFileTypes: true });
  const pdfs: string[] = [];
  for (const ent of entries) {
    if (ent.isFile() && ent.name.toLowerCase().endsWith('.pdf')) {
      pdfs.push(path.join(folderPath, ent.name));
    }
  }
  return pdfs;
}

async function main() {
  let folderArg = process.argv.find((a) => a.startsWith('--folder='))?.split('=')[1];
  if (!folderArg) {
    const positional = process.argv.slice(2).find((a) => !a.startsWith('--'));
    if (positional && (positional.includes(path.sep) || positional.includes(':'))) {
      folderArg = positional;
    }
  }
  const pdfFolder = folderArg
    ? path.resolve(folderArg)
    : path.resolve(DEFAULT_PDF_FOLDER);
  const noMatching = process.argv.includes('--no-matching');

  console.log('========================================');
  console.log('=== 批量上传 PDF 简历到飞书 ===');
  console.log('========================================\n');
  console.log(`📁 PDF 目录: ${pdfFolder}\n`);

  const pdfFiles = getPdfFiles(pdfFolder);
  if (pdfFiles.length === 0) {
    console.log('⚠️ 该目录下没有找到 PDF 文件。');
    process.exit(0);
  }

  console.log(`找到 ${pdfFiles.length} 个 PDF 文件：`);
  pdfFiles.forEach((f, i) => console.log(`  ${i + 1}. ${path.basename(f)}`));
  console.log('');

  const pipeline = new ResumePipeline({
    writeToFeishu: true,
    enableTableMatching: !noMatching,
  });

  const subject = '应聘 - 本地批量导入';
  const from = 'batch-upload@local';

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;

  for (let i = 0; i < pdfFiles.length; i++) {
    const pdfPath = pdfFiles[i];
    const fileName = path.basename(pdfPath);
    console.log(`\n[${i + 1}/${pdfFiles.length}] 处理: ${fileName}`);

    try {
      const result = await pipeline.parseFromPdf(pdfPath, subject, '', from);

      if (result.feishuRecordId && result.matchedTable) {
        successCount++;
        console.log(`  ✅ 已录入：${result.resume?.name} - ${result.resume?.position}`);

        await sendResumeNotification({
          name: result.resume!.name,
          position: result.resume?.position,
          matchedTable: result.matchedTable,
        });
        console.log(`  📤 已向【艺见心招聘专员群】发送通知`);
      } else if (result.skipReason) {
        skipCount++;
        console.log(`  ⚠️ 跳过：${result.skipReason}`);
      } else if (result.error) {
        failCount++;
        console.error(`  ❌ 失败：${result.error}`);
      }
    } catch (err) {
      failCount++;
      console.error(`  ❌ 异常：`, err instanceof Error ? err.message : err);
    }
  }

  console.log('\n========================================');
  console.log(`✅ 完成：成功 ${successCount}，跳过 ${skipCount}，失败 ${failCount}`);
  console.log('========================================');
}

main().catch((err) => {
  console.error('执行失败:', err);
  process.exit(1);
});
