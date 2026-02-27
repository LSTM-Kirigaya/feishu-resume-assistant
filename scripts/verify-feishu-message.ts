#!/usr/bin/env npx ts-node
/**
 * 飞书消息验证 - 向指定用户发送测试消息
 *
 * 使用方式：
 *   npm run verify:feishu-message
 *     → 向 .env 中 FEISHU_RECEIVE_EMAIL 对应的用户（黄哲龙）发送验证消息
 *
 *   npm run verify:feishu-message -- --message="自定义消息"
 *
 * 环境变量（.env）：
 *   FEISHU_RECEIVE_EMAIL - 接收者的飞书账号邮箱（如 zhelonghuang@qq.com）
 *
 * 前置：需开通 contact:user.id:readonly（通过邮箱查用户）、im:message（发消息）权限
 */

import dotenv from 'dotenv';
dotenv.config();

import { feishuService } from '../src/services/feishu';

async function main() {
  const customMessage = process.argv.find((a) => a.startsWith('--message='))?.split('=')[1];
  const message =
    customMessage ||
    '✅ 飞书简历助手 - 验证成功！应用已连接飞书，可正常发送消息。';

  const directReceiveId = process.env.FEISHU_RECEIVE_ID;
  const directReceiveIdType = (process.env.FEISHU_RECEIVE_ID_TYPE || 'open_id') as 'open_id' | 'user_id' | 'chat_id' | 'email';
  const email = process.env.FEISHU_RECEIVE_EMAIL || process.env.EMAIL_USERNAME || '';

  console.log('========================================');
  console.log('=== 飞书消息验证（发送给个人） ===');
  console.log('========================================\n');

  let receiveId: string;
  let receiveIdType: 'open_id' | 'email' | 'user_id' | 'chat_id' = 'open_id';

  // 优先使用直接配置的 FEISHU_RECEIVE_ID（如已知 open_id）
  if (directReceiveId) {
    receiveId = directReceiveId;
    receiveIdType = directReceiveIdType;
    console.log(`📤 使用 .env 中配置的接收者: ${receiveId.slice(0, 20)}... (${directReceiveIdType})\n`);
  } else if (!email) {
    console.error('❌ 未配置接收者\n');
    console.error('请在 .env 中配置之一：');
    console.error('  FEISHU_RECEIVE_ID=open_id值      # 直接指定接收者（推荐）');
    console.error('  FEISHU_RECEIVE_EMAIL=邮箱       # 通过邮箱查找（需通讯录有该邮箱）\n');
    process.exit(1);
  } else {
    console.log(`📤 接收者邮箱: ${email}`);
    console.log(`📋 尝试通过邮箱获取 open_id...\n`);

    try {
      const id = await feishuService.getOpenIdByEmail(email);
      if (id) {
        receiveId = id;
        receiveIdType = 'open_id';
        console.log(`   已解析到 open_id: ${id.slice(0, 12)}...\n`);
      } else {
        console.error(`❌ 通讯录未找到该邮箱对应的飞书用户：${email}`);
        console.error('');
        console.error('请改用以下方式之一：');
        console.error('  1. 在 .env 中配置 FEISHU_RECEIVE_ID=黄哲龙的open_id');
        console.error('     获取方式：飞书管理后台 → 通讯录 → 找到该用户 → 用户详情中查看');
        console.error('  2. 确认 zhelonghuang@qq.com 已绑定到飞书企业通讯录\n');
        process.exit(1);
      }
    } catch (err) {
      console.error('❌ 获取 open_id 失败:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  }

  console.log(`📝 消息: ${message}\n`);

  try {
    const messageId = await feishuService.sendMessage(message, receiveId, receiveIdType);
    console.log('✅ 验证成功！消息已发送给目标用户');
    console.log(`   message_id: ${messageId}`);
    console.log('\n请在飞书客户端查看是否收到消息。');
  } catch (err) {
    console.error('❌ 验证失败:', err instanceof Error ? err.message : err);
    console.error('\n请检查：');
    console.error('  1. 飞书应用是否开通「发送消息」权限 (im:message)');
    console.error('  2. 应用「可用性」是否包含目标用户（机器人 → 可用性范围）');
    process.exit(1);
  }
}

main();
