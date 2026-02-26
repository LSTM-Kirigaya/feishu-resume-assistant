#!/usr/bin/env node
/**
 * 在指定多维表格中创建新的数据表
 * 
 * 使用方式：
 *   node create-tables.js
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env
function loadEnv() {
  const envPath = path.resolve(__dirname, '../.env');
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

// HTTP 请求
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
    throw new Error(`Token 获取失败：${result.data?.msg} (code: ${result.data?.code})`);
  }
  
  return result.data.tenant_access_token;
}

// 创建数据表
async function createTable(token, appToken, tableName) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables`;
  
  // 正确的请求体格式
  const body = {
    table: {
      name: tableName,
    },
  };
  
  console.log(`正在创建数据表：${tableName}...`);
  
  const result = await request(url, 'POST', body, token);
  
  if (result.data?.code === 0) {
    console.log(`   ✅ 创建成功`);
    console.log(`   Table ID: ${result.data.data.table_id}`);
    return result.data.data;
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    throw new Error(result.data?.msg);
  }
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('=== 在多维表格中创建新的数据表 ===\n');
  
  // 目标多维表格
  const TARGET_BITABLE_TOKEN = 'DQM2bgAKGagm8IsEqZrcfI4tnHh';
  
  console.log(`目标多维表格：${TARGET_BITABLE_TOKEN}`);
  console.log(`URL: https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}\n`);
  
  // 获取 Token
  console.log('1. 获取 Token...');
  let token;
  try {
    token = await getTenantAccessToken();
    console.log('   ✅ Token 获取成功\n');
  } catch (err) {
    console.error('   ❌ Token 获取失败:', err.message);
    console.error('\n请检查 .env 文件中的配置：');
    console.error('  FEISHU_APP_ID=你的应用 ID');
    console.error('  FEISHU_APP_SECRET=你的应用 Secret');
    return;
  }
  
  // 创建数据表
  console.log('2. 创建数据表...\n');
  
  try {
    console.log('创建数据表 1：待处理简历...');
    const table1 = await createTable(token, TARGET_BITABLE_TOKEN, '待处理简历');
    
    console.log('');
    
    console.log('创建数据表 2：已处理简历...');
    const table2 = await createTable(token, TARGET_BITABLE_TOKEN, '已处理简历');
    
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 创建完成');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    console.log('已创建的数据表:\n');
    console.log('┌────┬────────────────────┬──────────────────────┐');
    console.log('│序号 │ 数据表名称         │ Table ID             │');
    console.log('├────┼────────────────────┼──────────────────────┤');
    console.log(`│ 1  │ 待处理简历         │ ${table1.table_id.padEnd(20)} │`);
    console.log(`│ 2  │ 已处理简历         │ ${table2.table_id.padEnd(20)} │`);
    console.log('└────┴────────────────────┴──────────────────────┘\n');
    
    console.log('访问 URL:');
    console.log(`  待处理简历：https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}?table=${table1.table_id}`);
    console.log(`  已处理简历：https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}?table=${table2.table_id}`);
    console.log('');
    
    console.log('💡 提示：');
    console.log('  数据表已创建，默认包含一个"文本"字段');
    console.log('  可以在飞书界面手动添加其他字段');
    console.log('');
    
  } catch (error) {
    console.error('\n❌ 创建失败:', error.message);
    console.error('\n可能原因：');
    console.error('  1. 应用没有编辑权限');
    console.error('  2. 多维表格不存在');
    console.error('  3. 表名重复');
  }
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
