#!/usr/bin/env npx ts-node
/**
 * 驱动机器人应用向飞书发信息
 *
 * 执行此脚本可驱动简历助手机器人向飞书发送消息或录入简历数据
 *
 * 使用方式：
 *   # 发送文本消息到飞书（群聊或私聊）
 *   npm run drive:feishu -- --message="你好，这是一条测试消息"
 *
 *   # 处理简历并写入飞书多维表格
 *   npm run drive:feishu -- --resume=./mock/real_resumes/xxx.pdf
 *
 *   # 同时发送通知 + 处理简历
 *   npm run drive:feishu -- --message="新简历已处理" --resume=./resume.pdf
 *
 * 环境变量（发消息时需配置）：
 *   FEISHU_RECEIVE_ID      - 接收者 ID（群聊 chat_id 或用户 open_id）
 *   FEISHU_RECEIVE_ID_TYPE - 类型：chat_id | open_id | user_id | email（默认 chat_id）
 *
 * 飞书应用需开通「发送消息」权限：im:message
 */

import * as path from 'path';
import * as fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

import { feishuService } from '../src/services/feishu';
import { ResumePipeline } from '../src/services/resume-pipeline';
import { config } from '../src/config';

async function sendMessage(text: string): Promise<void> {
  const receiveId = process.env.FEISHU_RECEIVE_ID;
  const receiveIdType = (process.env.FEISHU_RECEIVE_ID_TYPE || 'chat_id') as
    | 'chat_id'
    | 'open_id'
    | 'user_id'
    | 'email';

  if (!receiveId) {
    console.error('❌ 未配置 FEISHU_RECEIVE_ID');
    console.error('请在 .env 中配置：');
    console.error('  FEISHU_RECEIVE_ID=群聊ID或用户open_id');
    console.error('  FEISHU_RECEIVE_ID_TYPE=chat_id  # 或 open_id');
    console.error('');
    console.error('获取方式：');
    console.error('  群聊：在飞书中创建群聊，将机器人拉入群，通过 API 或事件获取 chat_id');
    console.error('  用户：通过「获取用户 ID」API 获取 open_id');
    process.exit(1);
  }

  const messageId = await feishuService.sendMessage(text, receiveId, receiveIdType);
  console.log(`✅ 消息已发送到飞书，message_id: ${messageId}`);
}

async function findPdfInMockDir(): Promise<string | null> {
  const dir = path.resolve(__dirname, '../mock/real_resumes');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  const pdf = files.find(f => f.toLowerCase().endsWith('.pdf'));
  return pdf ? path.join(dir, pdf) : null;
}

async function processResume(pdfPath: string): Promise<void> {
  let absolutePath = path.isAbsolute(pdfPath) ? pdfPath : path.resolve(process.cwd(), pdfPath);

  if (!fs.existsSync(absolutePath) && pdfPath === 'auto') {
    const found = await findPdfInMockDir();
    if (found) absolutePath = found;
  }

  if (!fs.existsSync(absolutePath)) {
    console.error(`❌ PDF 不存在：${absolutePath}`);
    console.error('提示：可使用 --resume=auto 自动使用 mock/real_resumes 中的 PDF');
    process.exit(1);
  }

  const useDefaultTable = process.argv.includes('--no-matching');
  const pipeline = new ResumePipeline({
    writeToFeishu: true,
    enableTableMatching: !useDefaultTable,
  });

  const subject = process.argv.find(a => a.startsWith('--subject='))?.split('=')[1] || '应聘 - 驱动脚本录入';
  const from = process.argv.find(a => a.startsWith('--from='))?.split('=')[1] || 'drive-script@local';

  const result = await pipeline.parseFromPdf(absolutePath, subject, '', from);

  if (result.feishuRecordId) {
    console.log(`✅ 简历已录入飞书：${result.resume?.name}`);
    console.log(`   记录 ID: ${result.feishuRecordId}`);
    console.log(`   查看: https://bcnkfk6ai293.feishu.cn/base/${config.feishu.bitableToken}?table=${result.matchedTable?.tableId || config.feishu.tableId}`);
  } else if (result.skipReason) {
    console.log(`⚠️ 未录入：${result.skipReason}`);
  } else if (result.error) {
    console.error(`❌ 失败：${result.error}`);
    process.exit(1);
  }
}

async function main() {
  const message = process.argv.find(a => a.startsWith('--message='))?.split('=')[1];
  const resume = process.argv.find(a => a.startsWith('--resume='))?.split('=')[1];

  console.log('========================================');
  console.log('=== 驱动机器人向飞书发信息 ===');
  console.log('========================================\n');

  if (!message && !resume) {
    console.log('用法：');
    console.log('  --message="内容"     发送文本消息到飞书');
    console.log('  --resume=path        处理简历并录入飞书多维表格');
    console.log('');
    console.log('示例：');
    console.log('  npm run drive:feishu -- --message="测试消息"');
    console.log('  npm run drive:feishu -- --resume=./mock/real_resumes/xxx.pdf');
    console.log('');
    process.exit(0);
  }

  try {
    if (message) {
      console.log('📤 发送消息到飞书...');
      await sendMessage(message);
      console.log('');
    }

    if (resume) {
      console.log('📄 处理简历并录入飞书...');
      await processResume(resume);
      console.log('');
    }

    console.log('✅ 执行完成');
  } catch (err) {
    console.error('\n❌ 执行失败:', err);
    process.exit(1);
  }
}

main();
