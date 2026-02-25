#!/usr/bin/env node
/**
 * 查看指定多维表格的字段信息
 * 
 * 使用方式：
 *   node inspect-bitable.js --token=DQM2bgAKGagm8IsEqZrcfI4tnHh --tableId=tbl1BraGdrws4Y47
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env 文件
function loadEnv() {
  const envPath = path.resolve(__dirname, '../../.env');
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

// 获取表格字段
async function getBitableFields(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  const result = await request(url, 'GET', null, token);
  
  if (result.data?.code !== 0) {
    throw new Error(`获取字段失败：${result.data?.msg}`);
  }
  
  return result.data.data?.items || [];
}

// 获取表格记录
async function getBitableRecords(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records?page_size=10`;
  
  const result = await request(url, 'GET', null, token);
  
  if (result.data?.code !== 0) {
    throw new Error(`获取记录失败：${result.data?.msg}`);
  }
  
  return {
    records: result.data.data?.items || [],
    total: result.data.data?.total || 0
  };
}

// 主函数
async function main() {
  loadEnv();
  
  // 解析命令行参数
  const args = process.argv.slice(2);
  let appToken = process.env.FEISHU_BITABLE_TOKEN;
  let tableId = process.env.FEISHU_TABLE_ID;
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      if (match[1] === 'token') appToken = match[2];
      if (match[1] === 'tableId') tableId = match[2];
    }
  });
  
  if (!appToken || !tableId) {
    console.error('❌ 缺少必要参数');
    console.error('使用方式：node inspect-bitable.js --token=xxx --tableId=xxx');
    process.exit(1);
  }
  
  console.log('=== 飞书多维表格检查 ===\n');
  console.log(`表格信息:`);
  console.log(`  App Token: ${appToken}`);
  console.log(`  Table ID: ${tableId}`);
  console.log(`  URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
  
  // 获取 Token
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 获取字段
  console.log('2. 获取字段信息...\n');
  const fields = await getBitableFields(token, appToken, tableId);
  
  if (fields.length === 0) {
    console.log('   ⚠️  表格没有字段，请先添加字段\n');
  } else {
    console.log(`   找到 ${fields.length} 个字段:\n`);
    console.log('   ┌────┬────────────────────┬──────────┬──────────┬────────────┐');
    console.log('   │序号 │ 字段名             │ 类型     │ 主字段   │ 字段 ID    │');
    console.log('   ├────┼────────────────────┼──────────┼──────────┼────────────┤');
    
    fields.forEach((field, index) => {
      const num = String(index + 1).padStart(2);
      const name = field.field_name.padEnd(18);
      const type = String(field.type).padEnd(8);
      const isPrimary = field.is_primary ? '✅ 是' : '❌ 否';
      const fieldId = field.field_id || '-';
      
      console.log(`   │ ${num} │ ${name} │ ${type} │ ${isPrimary.padEnd(6)} │ ${fieldId.padEnd(10)} │`);
    });
    
    console.log('   └────┴────────────────────┴──────────┴──────────┴────────────┘\n');
  }
  
  // 获取记录
  console.log('3. 获取记录信息...\n');
  const { records, total } = await getBitableRecords(token, appToken, tableId);
  
  console.log(`   总记录数：${total}\n`);
  
  if (records.length > 0) {
    console.log('   最新记录:\n');
    console.log('   ┌────┬────────────────────┬──────────────────────────────────────┐');
    console.log('   │序号 │ 记录 ID            │ 字段内容                             │');
    console.log('   ├────┼────────────────────┼──────────────────────────────────────┤');
    
    records.slice(0, 5).forEach((record, index) => {
      const num = String(index + 1).padStart(2);
      const recordId = record.record_id || record.id;
      const fieldsStr = JSON.stringify(record.fields);
      const content = fieldsStr.length > 40 ? fieldsStr.substring(0, 40) + '...' : fieldsStr;
      
      console.log(`   │ ${num} │ ${recordId.padEnd(18)} │ ${content.padEnd(36)} │`);
    });
    
    console.log('   └────┴────────────────────┴──────────────────────────────────────┘\n');
  }
  
  // 字段映射建议
  console.log('4. Mock 数据字段映射建议\n');
  
  const mockFields = {
    '姓名': '文本',
    '联系电话': '文本/电话',
    '投递邮箱': '文本/邮箱',
    '应聘岗位': '文本',
    '自我介绍': '长文本',
    '性别': '单选',
    '年龄': '数字',
    '最高学历': '单选',
    '毕业院校': '文本',
    '专业': '文本',
    '工作年限': '数字',
    '当前公司': '文本',
    '当前职位': '文本',
    '期望薪资': '文本',
    '到岗时间': '日期',
    '技能特长': '长文本',
    '邮件主题': '文本',
    '处理状态': '单选'
  };
  
  const existingFieldNames = fields.map(f => f.field_name);
  const missingFields = [];
  
  Object.keys(mockFields).forEach(fieldName => {
    if (!existingFieldNames.includes(fieldName)) {
      missingFields.push({ name: fieldName, type: mockFields[fieldName] });
    }
  });
  
  if (missingFields.length === 0) {
    console.log('   ✅ 所有必需字段都已存在，可以直接写入 Mock 数据\n');
  } else {
    console.log('   ⚠️  缺少以下字段，需要手动添加:\n');
    missingFields.forEach(f => {
      console.log(`   - ${f.name} (${f.type})`);
    });
    console.log('');
  }
  
  console.log('💡 下一步操作:');
  console.log('   如果字段齐全，运行以下命令写入 Mock 数据:');
  console.log(`   node .qwen/skills/skill3-resume-filter/filter-resumes.js --source=mock`);
  console.log('');
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
