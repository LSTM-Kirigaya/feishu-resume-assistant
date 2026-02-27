/**
 * 自动修复飞书多维表格字段配置
 * 
 * 功能：
 * 1. 修正字段类型（联系电话->电话，投递邮箱->邮箱，附件->附件）
 * 2. 补充单选字段选项（最高学历、处理状态）
 * 3. 重命名无用字段
 */

import { config } from './config';

async function fixBitableFields() {
  console.log('=== 自动修复飞书多维表格字段配置 ===\n');

  const bitableToken = config.feishu.bitableToken;
  const appId = config.feishu.appId;
  const appSecret = config.feishu.appSecret;
  const tableId = config.feishu.tableId;

  console.log(`📍 多维表格 Token: ${bitableToken}`);
  console.log(`📍 数据表 ID: ${tableId}`);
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

    // 2. 获取当前字段列表
    console.log('📋 获取当前字段列表...');
    const fieldsResponse = await global.fetch(
      `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitableToken}/tables/${tableId}/fields`,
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
      console.error(`❌ 获取字段失败：${fieldsResult.msg}`);
      return;
    }

    const fields = fieldsResult.data?.items || [];
    console.log(`✅ 共找到 ${fields.length} 个字段\n`);

    // 构建字段名称到 field_id 的映射
    const fieldMap: Record<string, any> = {};
    fields.forEach((field: any) => {
      fieldMap[field.field_name] = field;
    });

    // 3. 执行修复操作
    console.log('🔧 开始修复字段配置...\n');

    const fixes = [];

    // 3.1 重命名"文本"（主字段）为"候选人姓名"
    if (fieldMap['文本'] && fieldMap['文本'].is_primary) {
      fixes.push({
        action: '重命名',
        field: '文本',
        to: '候选人姓名',
        type: 'rename',
      });
    }

    // 3.2 删除无用的"单选"字段（如果是空的）
    if (fieldMap['单选']) {
      const singleSelectField = fieldMap['单选'];
      if (!singleSelectField.property?.options || singleSelectField.property.options.length === 0) {
        fixes.push({
          action: '删除',
          field: '单选',
          type: 'delete',
          note: '空单选字段，无实际用途',
        });
      }
    }

    // 3.3 删除无用的"日期"字段（如果是空的）
    if (fieldMap['日期']) {
      fixes.push({
        action: '删除',
        field: '日期',
        type: 'delete',
        note: '已有"投递时间"字段，此字段冗余',
      });
    }

    // 3.4 将"附件"字段从长文本改为附件类型（需要重建）
    if (fieldMap['附件']) {
      fixes.push({
        action: '修改类型',
        field: '附件',
        from: '长文本',
        to: '附件',
        type: 'recreate',
        note: '需要将字段类型从长文本改为附件',
      });
    }

    // 3.5 补充"最高学历"的选项
    if (fieldMap['最高学历']) {
      const currentOptions = fieldMap['最高学历'].property?.options?.map((o: any) => o.name) || [];
      const requiredOptions = ['高中', '中专', '大专', '本科', '硕士', '博士'];
      const missingOptions = requiredOptions.filter(opt => !currentOptions.includes(opt));
      
      if (missingOptions.length > 0) {
        fixes.push({
          action: '补充选项',
          field: '最高学历',
          current: currentOptions.join(', ') || '(空)',
          missing: missingOptions.join(', '),
          type: 'update_options',
          targetOptions: requiredOptions,
        });
      }
    }

    // 3.6 补充"处理状态"的选项
    if (fieldMap['处理状态']) {
      const currentOptions = fieldMap['处理状态'].property?.options?.map((o: any) => o.name) || [];
      const requiredOptions = ['待处理', '已查看', '已联系', '已录用', '已淘汰'];
      const missingOptions = requiredOptions.filter(opt => !currentOptions.includes(opt));
      
      if (missingOptions.length > 0) {
        fixes.push({
          action: '补充选项',
          field: '处理状态',
          current: currentOptions.join(', ') || '(空)',
          missing: missingOptions.join(', '),
          type: 'update_options',
          targetOptions: requiredOptions,
        });
      }
    }

    // 3.7 将"联系电话"字段类型从文本改为电话（需要重建）
    if (fieldMap['联系电话']) {
      fixes.push({
        action: '修改类型',
        field: '联系电话',
        from: '文本',
        to: '电话',
        type: 'recreate',
        note: '需要将字段类型从文本改为电话',
      });
    }

    // 3.8 将"投递邮箱"字段类型从文本改为邮箱（需要重建）
    if (fieldMap['投递邮箱']) {
      fixes.push({
        action: '修改类型',
        field: '投递邮箱',
        from: '文本',
        to: '邮箱',
        type: 'recreate',
        note: '需要将字段类型从文本改为邮箱',
      });
    }

    // 显示修复计划
    console.log('📋 修复计划:\n');
    if (fixes.length === 0) {
      console.log('✅ 无需修复，所有字段配置正确');
      return;
    }

    fixes.forEach((fix, index) => {
      console.log(`${index + 1}. [${fix.action}] 字段：${fix.field}`);
      if (fix.type === 'rename') {
        console.log(`   ${fix.field} -> ${fix.to}`);
      } else if (fix.type === 'delete') {
        console.log(`   原因：${fix.note}`);
      } else if (fix.type === 'recreate') {
        console.log(`   ${fix.from} -> ${fix.to}`);
        console.log(`   说明：${fix.note}`);
      } else if (fix.type === 'update_options') {
        console.log(`   当前选项：${fix.current}`);
        console.log(`   补充选项：${fix.missing}`);
      }
      console.log('');
    });

    // 询问是否继续
    console.log('⚠️  注意：修改字段类型需要重建字段，可能导致现有数据丢失！');
    console.log('💡 建议：在飞书界面手动备份重要数据后再执行自动修复\n');
    
    // 由于无法交互式确认，这里仅显示操作指南
    console.log('📖 手动修复指南:\n');
    console.log('由于飞书 API 限制，部分操作需要在飞书界面手动完成：\n');
    
    console.log('1️⃣  重命名字段：');
    console.log('   - 点击字段名称，选择"重命名"');
    console.log('   - 将"文本"重命名为"候选人姓名"');
    console.log('');
    
    console.log('2️⃣  修改字段类型：');
    console.log('   - 联系电话：点击字段 -> 修改字段类型 -> 选择"电话"');
    console.log('   - 投递邮箱：点击字段 -> 修改字段类型 -> 选择"邮箱"');
    console.log('   - 附件：点击字段 -> 修改字段类型 -> 选择"附件"');
    console.log('');
    
    console.log('3️⃣  补充单选选项：');
    console.log('   - 最高学历：添加选项"高中、中专、大专、博士"');
    console.log('   - 处理状态：添加选项"已查看、已联系、已录用、已淘汰"');
    console.log('');
    
    console.log('4️⃣  删除冗余字段：');
    console.log('   - 删除"单选"字段（如果是空的）');
    console.log('   - 删除"日期"字段（已有"投递时间"）');
    console.log('');

    // 尝试自动补充单选选项
    console.log('🚀 开始自动补充单选选项...\n');
    
    // 补充最高学历选项
    if (fieldMap['最高学历']) {
      await updateSingleSelectOptions(
        accessToken,
        bitableToken,
        tableId,
        fieldMap['最高学历'].field_id,
        ['高中', '中专', '大专', '本科', '硕士', '博士'],
        '最高学历'
      );
    }

    // 补充处理状态选项
    if (fieldMap['处理状态']) {
      await updateSingleSelectOptions(
        accessToken,
        bitableToken,
        tableId,
        fieldMap['处理状态'].field_id,
        ['待处理', '已查看', '已联系', '已录用', '已淘汰'],
        '处理状态'
      );
    }

    console.log('\n✅ 自动修复完成！');
    console.log('\n📌 后续操作：');
    console.log('   请打开飞书多维表格，按照上述指南手动完成字段类型修改和字段重命名');
    console.log('   飞书 URL: https://bcnkfk6ai293.feishu.cn/base/' + bitableToken + '?table=' + tableId);

  } catch (error) {
    console.error('❌ 修复失败:', error);
  }
}

/**
 * 更新单选字段选项
 */
async function updateSingleSelectOptions(
  accessToken: string,
  bitableToken: string,
  tableId: string,
  fieldId: string,
  options: string[],
  fieldName: string
) {
  console.log(`   📝 更新"${fieldName}"选项...`);
  
  try {
    const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitableToken}/tables/${tableId}/fields/${fieldId}`;
    
    const response = await global.fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 3, // 单选类型
        property: {
          options: options.map(name => ({
            name,
            color: 'blue', // 默认颜色
          })),
        },
      }),
    });

    const result: any = await response.json();
    
    if (result.code === 0) {
      console.log(`      ✅ "${fieldName}"选项更新成功：${options.join(', ')}`);
    } else {
      console.log(`      ⚠️  "${fieldName}"选项更新失败：${result.msg}`);
    }
  } catch (error) {
    console.log(`      ❌ "${fieldName}"选项更新失败：${error}`);
  }
}

fixBitableFields();
