#!/usr/bin/env node
/**
 * 列出当前应用创建的所有多维表格
 * 使用飞书官方 API: GET /open-apis/bitable/v1/apps
 * 
 * 使用方式：
 *   node list-all-batables.js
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

// 列出所有多维表格 - 使用官方 API
async function listAllBitables(token) {
  console.log('正在获取多维表格列表...\n');
  
  // 飞书官方 API: 列出多维表格
  // 文档：https://open.feishu.cn/document/server-docs/docs/bitable-v1/app/list
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps?page_size=50';
  
  const result = await request(url, 'GET', token);
  
  console.log('API 响应:', JSON.stringify(result.data, null, 2));
  console.log('');
  
  if (result.data?.code !== 0) {
    console.error('❌ 获取失败:', result.data?.msg);
    
    if (result.data?.code === 99991663) {
      console.error('\n⚠️  应用权限不足！');
      console.error('请在飞书开放平台申请以下权限：');
      console.error('  - base:app (访问多维表格)');
      console.error('  - base:app:read (读取多维表格信息)');
      console.error('\n申请地址：');
      console.error('https://open.feishu.cn/app/' + process.env.FEISHU_APP_ID + '/auth');
    }
    
    return [];
  }
  
  const bitables = result.data.data?.items || [];
  
  return bitables.map(b => ({
    name: b.name,
    appToken: b.app_token,
    defaultTableId: b.default_table_id,
    icon: b.icon,
    revision: b.revision,
  }));
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('=== 列出所有多维表格 ===\n');
  console.log('使用 API: GET /open-apis/bitable/v1/apps');
  console.log('文档：https://open.feishu.cn/document/server-docs/docs/bitable-v1/app/list\n');
  console.log(`应用 ID: ${process.env.FEISHU_APP_ID}`);
  console.log('');
  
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
  
  // 列出多维表格
  console.log('2. 调用 API 获取多维表格列表...\n');
  const bitables = await listAllBitables(token);
  
  if (bitables.length === 0) {
    console.log('   没有找到多维表格\n');
    console.log('💡 提示：');
    console.log('   - 检查应用是否有「多维表格」权限');
    console.log('   - 在飞书开放平台申请 base:app 权限');
    console.log('   - 手动在飞书创建多维表格');
    return;
  }
  
  console.log(`   ✅ 找到 ${bitables.length} 个多维表格:\n`);
  console.log('   ┌────┬──────────────────────────────────────┬──────────────────────────────────────┬──────────────┐');
  console.log('   │序号 │ 名称                                 │ App Token                            │ 默认表 ID    │');
  console.log('   ├────┼──────────────────────────────────────┼──────────────────────────────────────┼──────────────┤');
  
  bitables.forEach((b, i) => {
    const num = String(i + 1).padStart(2);
    const name = (b.name || '未命名').padEnd(36).substring(0, 36);
    const tokenStr = (b.appToken || '').padEnd(36).substring(0, 36);
    const tableId = (b.defaultTableId || '-').padEnd(12);
    
    console.log(`   │ ${num} │ ${name} │ ${tokenStr} │ ${tableId} │`);
  });
  
  console.log('   └────┴──────────────────────────────────────┴──────────────────────────────────────┴──────────────┘\n');
  
  // 显示配置中的表格
  console.log('3. 当前环境配置的表格:\n');
  console.log(`   FEISHU_BITABLE_TOKEN: ${process.env.FEISHU_BITABLE_TOKEN || '未配置'}`);
  console.log(`   FEISHU_TABLE_ID: ${process.env.FEISHU_TABLE_ID || '未配置'}`);
  console.log(`   JOB_MASTER_BITABLE_TOKEN: ${process.env.JOB_MASTER_BITABLE_TOKEN || '未配置'}`);
  console.log('');
  
  // 匹配配置中的表格
  const configuredToken = process.env.FEISHU_BITABLE_TOKEN;
  if (configuredToken) {
    const matched = bitables.find(b => b.appToken === configuredToken);
    if (matched) {
      console.log(`   ✅ 已找到配置的表格：${matched.name}`);
      console.log(`   URL: https://bcnkfk6ai293.feishu.cn/base/${matched.appToken}`);
    } else {
      console.log(`   ⚠️  配置的表格未在列表中找到：${configuredToken}`);
      console.log(`   可能原因：表格已被删除或 Token 配置错误`);
    }
  }
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('💡 提示：');
  console.log('   - 打开表格 URL 查看内容');
  console.log('   - 在 .env 中配置正确的 Token 和 Table ID');
  console.log('');
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
