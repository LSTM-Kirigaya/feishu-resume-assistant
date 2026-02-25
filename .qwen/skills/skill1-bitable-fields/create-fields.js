#!/usr/bin/env node
/**
 * Skill 1: 批量创建飞书多维表格字段
 * 
 * 使用方式：
 *   node create-fields.js
 *   node create-fields.js --appToken=xxx --tableId=xxx
 * 
 * 环境变量：
 *   FEISHU_APP_ID
 *   FEISHU_APP_SECRET
 *   FEISHU_BITABLE_TOKEN
 *   FEISHU_TABLE_ID
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// 加载 .env 文件
function loadEnv() {
  const envPath = path.resolve(__dirname, '../../../.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    envContent.split('\n').forEach(line => {
      const match = line.match(/^([^#][^=]+)=(.*)$/);
      if (match) {
        process.env[match[1].trim()] = match[2].trim();
      }
    });
  }
}

// PRD 定义的字段配置
const PRD_FIELDS = [
  { field_name: '姓名', type: 1 },
  { field_name: '联系电话', type: 1 },
  { field_name: '投递邮箱', type: 1 },
  { field_name: '应聘岗位', type: 1 },
  { field_name: '自我介绍', type: 1 },
  { field_name: '性别', type: 3, options: ['男', '女', '未知'] },
  { field_name: '年龄', type: 2 },
  { field_name: '现居地', type: 1 },
  { field_name: '最高学历', type: 3, options: ['高中', '中专', '大专', '本科', '硕士', '博士'] },
  { field_name: '毕业院校', type: 1 },
  { field_name: '专业', type: 1 },
  { field_name: '工作年限', type: 2 },
  { field_name: '当前公司', type: 1 },
  { field_name: '当前职位', type: 1 },
  { field_name: '期望薪资', type: 1 },
  { field_name: '到岗时间', type: 5 },
  { field_name: '技能特长', type: 1 },
  { field_name: '简历附件', type: 9 },
  { field_name: '投递时间', type: 15 },
  { field_name: '邮件主题', type: 1 },
  { field_name: '处理状态', type: 3, options: ['待处理', '已查看', '已联系', '已录用', '已淘汰'] },
  { field_name: '备注', type: 1 },
];

// HTTP 请求封装
function request(url, method, body, token) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
    };
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          reject(new Error(`解析失败：${data}`));
        }
      });
    });
    
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// 获取 Token
async function getTenantAccessToken() {
  const result = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }
  );
  
  if (result.data?.code !== 0) {
    throw new Error(`Token 获取失败：${result.data?.msg}`);
  }
  
  return result.data.tenant_access_token;
}

// 创建字段
async function createField(token, appToken, tableId, field) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  const body = {
    field_name: field.field_name,
    type: field.type,
  };
  
  if (field.options) {
    body.single_select = {
      options: field.options.map(opt => ({ name: opt }))
    };
  }
  
  const result = await request(url, 'POST', body, token);
  
  if (result.data?.code === 0) {
    return {
      success: true,
      field_id: result.data.data?.field?.field_id,
      name: field.field_name
    };
  } else {
    return {
      success: false,
      error: result.data?.msg,
      name: field.field_name
    };
  }
}

// 主函数
async function createBitableFields(options = {}) {
  loadEnv();
  
  const appToken = options.appToken || process.env.FEISHU_BITABLE_TOKEN;
  const tableId = options.tableId || process.env.FEISHU_TABLE_ID;
  const fields = options.fields || PRD_FIELDS;
  
  if (!appToken || !tableId) {
    console.error('❌ 缺少必要参数：appToken 和 tableId');
    console.error('请设置环境变量或通过参数传入');
    process.exit(1);
  }
  
  console.log('=== 批量创建飞书多维表格字段 ===\n');
  console.log(`表格：${appToken} / ${tableId}\n`);
  
  // 获取 Token
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 获取现有字段
  console.log('2. 获取现有字段...');
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  const fieldsResult = await request(fieldsUrl, 'GET', null, token);
  
  const existingFields = fieldsResult.data?.data?.items || [];
  console.log(`   现有 ${existingFields.length} 个字段\n`);
  
  // 创建字段
  console.log('3. 批量创建字段...\n');
  
  const results = [];
  
  for (const field of fields) {
    // 检查是否已存在
    if (existingFields.some(f => f.field_name === field.field_name)) {
      console.log(`   ⏭️  跳过：${field.field_name} (已存在)`);
      results.push({ name: field.field_name, success: true, skipped: true });
      continue;
    }
    
    console.log(`   创建：${field.field_name}...`);
    const result = await createField(token, appToken, tableId, field);
    
    if (result.success) {
      console.log(`      ✅ 成功 (ID: ${result.field_id})`);
    } else {
      console.log(`      ❌ 失败：${result.error}`);
    }
    
    results.push(result);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 总结
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  const skipCount = results.filter(r => r.skipped).length;
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`总计：${fields.length} 个字段`);
  console.log(`成功：${successCount - skipCount} 个`);
  console.log(`失败：${failCount} 个`);
  console.log(`跳过：${skipCount} 个\n`);
  
  return {
    success: failCount === 0,
    created: successCount - skipCount,
    failed: failCount,
    skipped: skipCount,
    fields: results
  };
}

// CLI 入口
if (require.main === module) {
  // 解析命令行参数
  const args = process.argv.slice(2);
  const options = {};
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      options[match[1]] = match[2];
    }
  });
  
  createBitableFields(options)
    .then(result => {
      console.log('执行完成:', JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ 执行失败:', error.message);
      process.exit(1);
    });
}

module.exports = { createBitableFields, PRD_FIELDS };
