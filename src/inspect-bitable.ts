/**
 * 检查飞书多维表格结构的脚本
 */

import { config } from './config';

async function inspectBitable() {
  console.log('=== 飞书多维表格结构检查 ===\n');

  const bitableToken = config.feishu.bitableToken;
  const appId = config.feishu.appId;
  const appSecret = config.feishu.appSecret;

  console.log(`📍 多维表格 URL: ${config.feishu.url}`);
  console.log(`📍 Bitable Token: ${bitableToken}`);
  console.log(`📍 Table ID: ${config.feishu.tableId}`);
  console.log('');

  if (!bitableToken || !appId || !appSecret) {
    console.error('❌ 缺少必要的配置，请检查 .env 文件');
    return;
  }

  try {
    // 1. 获取租户访问令牌
    console.log('🔑 获取访问令牌...');
    const tokenResponse = await global.fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: appId,
        app_secret: appSecret,
      }),
    });

    const tokenResult: any = await tokenResponse.json();
    if (tokenResult.code !== 0) {
      console.error(`❌ 获取令牌失败：${tokenResult.msg}`);
      return;
    }

    const accessToken = tokenResult.data?.tenant_access_token || tokenResult.tenant_access_token;
    console.log('✅ 访问令牌获取成功\n');

    // 2. 获取所有数据表列表
    console.log('📊 获取所有数据表...\n');
    const tablesResponse = await global.fetch(
      `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitableToken}/tables`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const tablesResult: any = await tablesResponse.json();
    if (tablesResult.code !== 0) {
      console.error(`❌ 获取数据表失败：${tablesResult.msg}`);
      return;
    }

    const tables = tablesResult.data?.items || [];
    console.log(`✅ 共找到 ${tables.length} 个数据表:\n`);
    
    tables.forEach((table: any, index: number) => {
      console.log(`${index + 1}. 数据表名称：${table.name}`);
      console.log(`   数据表 ID: ${table.table_id}`);
      if (table.description) {
        console.log(`   描述：${table.description}`);
      }
      console.log('');
    });

    // 3. 获取每个数据表的字段信息
    console.log('\n');
    console.log('='.repeat(80));
    
    // 飞书字段类型映射（数字代码 -> 中文名称）
    const fieldTypeMap: Record<number, string> = {
      1: '文本',
      2: '数字',
      3: '单选',
      4: '多选',
      5: '日期',
      7: '邮箱',
      8: '电话',
      9: '链接',
      11: '复选框',
      13: '人员',
      14: '附件',
      15: '日期时间',
      17: '长文本',
    };

    for (const table of tables) {
      console.log(`\n📋 数据表「${table.name}」的字段信息:`);
      console.log('-'.repeat(80));
      
      try {
        const fieldsResponse = await global.fetch(
          `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitableToken}/tables/${table.table_id}/fields`,
          {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          }
        );

        const fieldsResult: any = await fieldsResponse.json();

        if (fieldsResult.code !== 0) {
          console.log(`   ❌ 获取字段失败：${fieldsResult.msg}`);
          continue;
        }

        const fields = fieldsResult.data?.items || [];
        
        console.log(`   共 ${fields.length} 个字段:\n`);
        
        fields.forEach((field: any, idx: number) => {
          const fieldTypeCode = field.type;
          const fieldTypeName = fieldTypeMap[fieldTypeCode] || `未知类型 (${fieldTypeCode})`;
          const fieldName = field.field_name;
          const isPrimary = field.is_primary ? ' [主字段]' : '';
          
          console.log(`   ${idx + 1}. ${fieldName}${isPrimary} - ${fieldTypeName}`);
          
          // 显示单选选项
          if (fieldTypeCode === 3 && field.property?.options) {
            const options = field.property.options.map((opt: any) => opt.name).join(', ');
            console.log(`      选项：${options}`);
          }
        });

      } catch (error) {
        console.log(`   ❌ 获取字段信息失败：${error}`);
      }
    }

    // 4. 分析与建议
    console.log('\n\n');
    console.log('📌 分析与建议:');
    console.log('='.repeat(80));
    
    // 查找与简历/候选人相关的表格
    const resumeRelatedTables = tables.filter((t: any) => 
      t.name.toLowerCase().includes('简历') ||
      t.name.toLowerCase().includes('candidate') ||
      t.name.toLowerCase().includes('resume') ||
      t.name.toLowerCase().includes('应聘') ||
      t.name.toLowerCase().includes('招聘') ||
      t.name.toLowerCase().includes('技术') ||
      t.name.toLowerCase().includes('岗位')
    );

    if (resumeRelatedTables.length > 0) {
      console.log('\n✅ 找到与简历招聘相关的数据表:');
      resumeRelatedTables.forEach((t: any) => {
        console.log(`   - ${t.name} (${t.table_id})`);
      });
      console.log('\n💡 建议使用上述表格中的一个作为技术岗位招聘的数据表');
    } else {
      console.log('\n⚠️  未找到明显与简历招聘相关的数据表');
      console.log('💡 当前表格已包含简历管理所需字段，可以直接使用');
    }

    // 检查当前配置的表格
    const currentTableId = config.feishu.tableId;
    const currentTable = tables.find((t: any) => t.table_id === currentTableId);
    if (currentTable) {
      console.log(`\n📍 当前配置的表格：${currentTable.name} (${currentTableId})`);
    } else {
      console.log(`\n⚠️  当前配置的表格 ID (${currentTableId}) 未在多维表格中找到`);
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  }
}

inspectBitable();
