#!/usr/bin/env npx ts-node
/**
 * 列出机器人加入的飞书群聊，并可向指定群发送消息
 * 用法：
 *   npm run feishu:list-chats              # 仅列出群聊
 *   npm run feishu:list-chats -- --send "消息内容"  # 向第一个群发送消息
 *   npm run feishu:list-chats -- --send "消息" --chat=chat_id  # 向指定群发送
 */

import dotenv from 'dotenv';
dotenv.config();

import { feishuService } from '../src/services/feishu';

async function main() {
  const sendArg = process.argv.find((a) => a.startsWith('--send='))?.split('=')[1];
  const chatArg = process.argv.find((a) => a.startsWith('--chat='))?.split('=')[1];

  console.log('========================================');
  console.log('=== 飞书 - 机器人加入的群聊 ===');
  console.log('========================================\n');

  try {
    const chats = await feishuService.listChats();
    console.log(`共 ${chats.length} 个群聊：\n`);

    if (chats.length === 0) {
      console.log('暂无群聊，请先将机器人拉入群。');
      return;
    }

    chats.forEach((c, i) => {
      console.log(`  ${i + 1}. ${c.name || '(未命名)'}`);
      console.log(`     chat_id: ${c.chat_id}\n`);
    });

    if (sendArg) {
      const targetChat = chatArg || chats[0]?.chat_id;
      if (!targetChat) {
        console.error('❌ 无可用群聊');
        process.exit(1);
      }
      console.log(`\n📤 向群发送消息: ${sendArg}\n`);
      const msgId = await feishuService.sendMessage(sendArg, targetChat, 'chat_id');
      console.log(`✅ 消息已发送，message_id: ${msgId}`);
    } else {
      console.log('向群发送消息示例：');
      console.log(`  npm run feishu:list-chats -- --send="测试消息"`);
      console.log(`  npm run feishu:list-chats -- --send="测试" --chat=${chats[0]?.chat_id || 'chat_id'}`);
    }
  } catch (err) {
    console.error('❌ 失败:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
