/**
 * 检查飞书多维表格结构的脚本
 * 用于查看多维表格中有哪些数据表以及字段信息
 */

import * as dotenv from 'dotenv';
dotenv.config();

import { FeishuService } from './src/services/feishu';

async function inspectBitable() {
  console.log('=== 飞书多维表格结构检查 ===\n');

  const feishuService = new FeishuService();

  try {
    // 1. 获取所有数据表列表
    console.log('📊 获取所有数据表...\n');
    const tables = await feishuService.listAllTables();

    console.log(`✅ 共找到 ${tables.length} 个数据表:\n`);
    
    tables.forEach((table, index) => {
      console.log(`${index + 1}. 数据表名称：${table.tableName}`);
      console.log(`   数据表 ID: ${table.tableId}`);
      if (table.description) {
        console.log(`   描述：${table.description}`);
      }
      console.log('');
    });

    // 2. 获取每个数据表的字段信息
    for (const table of tables) {
      console.log(`\n📋 数据表「${table.tableName}」的字段信息:`);
      console.log('='.repeat(60));
      
      try {
        // 需要临时修改 tableId 来获取不同表格的字段
        // 这里我们通过直接调用 API 的方式
        const token = await feishuService.getTenantAccessToken();
        const bitableToken = process.env.FEISHU_BITABLE_TOKEN;
        
        const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitableToken}/tables/${table.tableId}/fields`;
        
        const response = await global.fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        const result = await response.json();

        if (result.code !== 0) {
          console.log(`   ❌ 获取字段失败：${result.msg}`);
          continue;
        }

        const fields = result.data?.items || [];
        
        console.log(`   共 ${fields.length} 个字段:\n`);
        
        fields.forEach((field: any, idx: number) => {
          console.log(`   ${idx + 1}. ${field.field_name} (${field.field_type})`);
          if (field.description) {
            console.log(`      描述：${field.description}`);
          }
          if (field.type_config && field.type_config.options) {
            const options = field.type_config.options.map((opt: any) => opt.name).join(', ');
            console.log(`      选项：${options}`);
          }
        });

      } catch (error) {
        console.log(`   ❌ 获取字段信息失败：${error}`);
      }
      
      console.log('');
    }

    // 3. 分析与建议
    console.log('\n📌 分析与建议:');
    console.log('='.repeat(60));
    
    // 查找与简历/候选人相关的表格
    const resumeRelatedTables = tables.filter(t => 
      t.tableName.toLowerCase().includes('简历') ||
      t.tableName.toLowerCase().includes('candidate') ||
      t.tableName.toLowerCase().includes('resume') ||
      t.tableName.toLowerCase().includes('应聘') ||
      t.tableName.toLowerCase().includes('招聘')
    );

    if (resumeRelatedTables.length > 0) {
      console.log('\n✅ 找到与简历招聘相关的数据表:');
      resumeRelatedTables.forEach(t => {
        console.log(`   - ${t.tableName} (${t.tableId})`);
      });
      console.log('\n💡 建议使用上述表格中的一个作为技术岗位招聘的数据表');
    } else {
      console.log('\n⚠️  未找到明显与简历招聘相关的数据表');
      console.log('💡 建议创建一个专门用于简历管理的数据表');
    }

    // 检查当前配置的表格
    const currentTableId = process.env.FEISHU_TABLE_ID;
    const currentTable = tables.find(t => t.tableId === currentTableId);
    if (currentTable) {
      console.log(`\n📍 当前配置的表格：${currentTable.tableName} (${currentTableId})`);
    } else {
      console.log(`\n⚠️  当前配置的表格 ID (${currentTableId}) 未在多维表格中找到`);
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  }
}

inspectBitable();
