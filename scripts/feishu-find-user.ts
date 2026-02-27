#!/usr/bin/env npx ts-node
/**
 * 从飞书通讯录查找用户 open_id
 * 用法：npm run feishu:find-user [-- 关键词]
 * 示例：npm run feishu:find-user -- 黄哲龙
 */

import dotenv from 'dotenv';
dotenv.config();

import { feishuService } from '../src/services/feishu';

async function main() {
  const keyword = process.argv.find((a) => !a.startsWith('-')) || '';
  console.log('========================================');
  console.log('=== 飞书通讯录 - 查找用户 open_id ===');
  console.log('========================================\n');

  try {
    const users = await feishuService.listUsersByDepartment('0');
    console.log(`共获取 ${users.length} 个用户\n`);

    const filtered = keyword
      ? users.filter(
          (u) =>
            u.name?.includes(keyword) ||
            u.email?.toLowerCase().includes(keyword.toLowerCase())
        )
      : users;

    if (filtered.length === 0) {
      console.log(keyword ? `未找到包含「${keyword}」的用户` : '暂无用户');
      if (keyword) {
        console.log('\n全部用户：');
        users.forEach((u) => console.log(`  - ${u.name} (${u.email || '-'})`));
      }
      return;
    }

    console.log(keyword ? `匹配「${keyword}」的用户：\n` : '用户列表：\n');
    filtered.forEach((u) => {
      console.log(`  姓名: ${u.name}`);
      console.log(`  open_id: ${u.open_id}`);
      console.log(`  邮箱: ${u.email || '-'}`);
      console.log('');
    });
    console.log('请将目标用户的 open_id 填入 .env：');
    console.log('  FEISHU_RECEIVE_ID=上方的open_id');
    console.log('  FEISHU_RECEIVE_ID_TYPE=open_id');
  } catch (err) {
    console.error('❌ 失败:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
