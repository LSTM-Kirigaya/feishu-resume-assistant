#!/usr/bin/env node
/**
 * 列出指定多维表格中的所有数据表
 * 
 * 使用方式：
 *   node list-tables.js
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
function request(url, method, token) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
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

// 列出所有数据表
async function listTables(token, appToken) {
  const tables = [];
  let pageToken = '';
  let hasMore = true;
  
  while (hasMore) {
    const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables?page_size=50${pageToken ? '&page_token=' + pageToken : ''}`;
    
    console.log(`正在获取数据表列表...${pageToken ? '(分页)' : ''}`);
    
    const result = await request(url, 'GET', token);
    
    if (result.data?.code !== 0) {
      throw new Error(`获取失败：${result.data?.msg}`);
    }
    
    const items = result.data.data?.items || [];
    tables.push(...items);
    
    hasMore = result.data.data?.has_more || false;
    pageToken = result.data.data?.page_token || '';
  }
  
  return tables;
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('=== 列出多维表格中的所有数据表 ===\n');
  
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
  
  // 列出数据表
  console.log('2. 获取数据表列表...\n');
  
  try {
    const tables = await listTables(token, TARGET_BITABLE_TOKEN);
    
    if (tables.length === 0) {
      console.log('   没有找到数据表\n');
      return;
    }
    
    console.log(`   ✅ 找到 ${tables.length} 个数据表:\n`);
    console.log('   ┌────┬──────────────────────────────────────┬──────────────────────┬────────────┐');
    console.log('   │序号 │ 数据表名称                         │ Table ID             │ 创建时间   │');
    console.log('   ├────┼──────────────────────────────────────┼──────────────────────┼────────────┤');
    
    tables.forEach((table, i) => {
      const num = String(i + 1).padStart(2);
      const name = (table.name || '未命名').padEnd(36).substring(0, 36);
      const tableId = (table.table_id || '').padEnd(20);
      const createdAt = table.created_at ? table.created_at.substring(0, 10) : '-';
      
      console.log(`   │ ${num} │ ${name} │ ${tableId} │ ${createdAt.padEnd(10)} │`);
    });
    
    console.log('   └────┴──────────────────────────────────────┴──────────────────────┴────────────┘\n');
    
    console.log('📊 统计信息:');
    console.log(`   数据表总数：${tables.length}`);
    console.log('');
    
    console.log('访问 URL:');
    tables.forEach((table, i) => {
      console.log(`   ${i + 1}. ${table.name || '未命名'}: https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}?table=${table.table_id}`);
    });
    console.log('');
    
  } catch (error) {
    console.error('\n❌ 获取失败:', error.message);
    console.error('\n可能原因：');
    console.error('  1. 应用没有读取权限');
    console.error('  2. 多维表格不存在');
    console.error('  3. Token 已过期');
  }
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
