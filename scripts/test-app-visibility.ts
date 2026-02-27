#!/usr/bin/env npx ts-node
/**
 * 测试 getAppVisibility：获取并罗列当前机器人应用的可用用户
 * 用法：npm run test:app-visibility
 */

import dotenv from 'dotenv';
dotenv.config();

import { feishuService } from '../src/services/feishu';

async function main() {
  console.log('========================================');
  console.log('=== 机器人应用可用范围 - 用户列表 ===');
  console.log('========================================\n');

  try {
    const visibility = await feishuService.getAppVisibility();
    const {
      isVisibleToAll,
      users,
      departments,
      groups,
      invisibleUsers,
      invisibleDepartments,
      invisibleGroups,
    } = visibility;

    console.log('【可用性配置】');
    console.log(`  全员可见: ${isVisibleToAll ? '是' : '否'}`);
    console.log(`  单独添加的可用用户数: ${users.length}`);
    console.log(`  可用部门数: ${departments.length}`);
    console.log(`  可用用户组数: ${groups.length}`);
    if (invisibleUsers.length > 0 || invisibleDepartments.length > 0 || invisibleGroups.length > 0) {
      console.log(`  单独禁用的用户数: ${invisibleUsers.length}`);
      console.log(`  禁用部门数: ${invisibleDepartments.length}`);
      console.log(`  禁用用户组数: ${invisibleGroups.length}`);
    }
    console.log('');

    if (isVisibleToAll) {
      console.log('【说明】当前为「全员可见」，企业内所有成员均可使用本机器人。');
      console.log('下面尝试获取通讯录用户列表（需 contact 权限）：\n');
      try {
        const contactUsers = await feishuService.listUsersByDepartment('0');
        console.log(`通讯录用户共 ${contactUsers.length} 人：\n`);
        contactUsers.forEach((u, i) => {
          console.log(`  ${(i + 1).toString().padStart(3)}. ${u.name}`);
          console.log(`      open_id: ${u.open_id}`);
          if (u.email) console.log(`      邮箱: ${u.email}`);
          console.log('');
        });
      } catch (e) {
        console.log('  （获取通讯录失败，可能未开通 contact 权限）');
        console.log(`  ${e instanceof Error ? e.message : e}\n`);
      }
    } else {
      console.log('【单独配置的可用用户】');
      if (users.length === 0) {
        console.log('  无（仅通过部门/用户组授权）\n');
      } else {
        users.forEach((u, i) => {
          console.log(`  ${(i + 1).toString().padStart(3)}. open_id: ${u.open_id}${u.user_id ? ` | user_id: ${u.user_id}` : ''}`);
        });
        console.log('');
      }

      if (departments.length > 0) {
        console.log('【可用部门】');
        departments.forEach((d) => console.log(`  - ${d.id}`));
        console.log('  （部门内成员可用，未在此展开）\n');
      }

      if (groups.length > 0) {
        console.log('【可用用户组】');
        groups.forEach((g) => console.log(`  - ${g.id}`));
        console.log('  （用户组成员可用，未在此展开）\n');
      }

      if (invisibleUsers.length > 0) {
        console.log('【单独禁用的用户】');
        invisibleUsers.forEach((u) => console.log(`  - open_id: ${u.open_id}`));
        console.log('');
      }
    }

    console.log('========================================');
    console.log('测试完成');
    console.log('========================================');
  } catch (err) {
    console.error('❌ 失败:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
