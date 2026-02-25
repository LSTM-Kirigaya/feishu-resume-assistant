#!/usr/bin/env node
/**
 * 查看和管理飞书多维表格
 * 
 * 使用方式：
 *   node list-batables.js              # 列出所有多维表格
 *   node list-batables.js --delete     # 删除所有测试表格
 *   node list-batables.js --dryRun     # 预览要删除的表格（不实际删除）
 * 
 * 环境变量：
 *   FEISHU_APP_ID
 *   FEISHU_APP_SECRET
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

// 列出多维表格（通过云文档 API）
async function listBitables(token) {
  console.log('正在获取多维表格列表...\n');
  
  // 飞书云文档 API - 列出文档（多维表格也是一种云文档）
  const url = 'https://open.feishu.cn/open-apis/drive/v1/files?folder_token=root&file_type=bitable&page_size=50';
  
  const result = await request(url, 'GET', null, token);
  
  if (result.data?.code !== 0) {
    console.error('❌ 获取失败:', result.data?.msg);
    return [];
  }
  
  const files = result.data.data?.items || [];
  // 过滤出多维表格
  const bitables = files.filter(f => f.file_type === 'bitable' || f.obj_type === 'bitable');
  
  return bitables.map(b => ({
    name: b.name,
    app_token: b.token,
    created_time: b.created_at || b.created_time,
    url: b.url
  }));
}

// 删除多维表格
async function deleteBitable(token, appToken) {
  // 注意：飞书 API 不直接支持删除多维表格
  // 需要通过云文档 API 删除
  const url = `https://open.feishu.cn/open-apis/drive/v1/files/ba${appToken}`;
  
  const result = await request(url, 'DELETE', null, token);
  
  return result;
}

// 主函数
async function main() {
  loadEnv();
  
  const args = process.argv.slice(2);
  const shouldDelete = args.includes('--delete');
  const dryRun = args.includes('--dryRun') || args.includes('--dry-run');
  
  console.log('=== 飞书多维表格管理 ===\n');
  console.log(`当前配置:`);
  console.log(`  App ID: ${process.env.FEISHU_APP_ID || '未配置'}`);
  console.log(`  Bitable Token: ${process.env.FEISHU_BITABLE_TOKEN || '未配置'}`);
  console.log('');
  
  // 获取 Token
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 列出多维表格
  console.log('2. 获取多维表格列表...\n');
  const bitables = await listBitables(token);
  
  if (bitables.length === 0) {
    console.log('   没有找到多维表格\n');
    return;
  }
  
  console.log(`   找到 ${bitables.length} 个多维表格:\n`);
  console.log('   ┌────┬──────────────────────────────────────┬──────────────────────────────────────┬──────────────┐');
  console.log('   │序号 │ 名称                                 │ App Token                            │ 创建时间     │');
  console.log('   ├────┼──────────────────────────────────────┼──────────────────────────────────────┼──────────────┤');
  
  bitables.forEach((bitable, index) => {
    const num = String(index + 1).padStart(2);
    const name = (bitable.name || '未命名').padEnd(36).substring(0, 36);
    const appToken = (bitable.app_token || bitable.token || '').padEnd(36).substring(0, 36);
    const createdTime = bitable.created_time || '-';
    
    console.log(`   │ ${num} │ ${name} │ ${appToken} │ ${createdTime.substring(0, 10).padEnd(12)} │`);
  });
  
  console.log('   └────┴──────────────────────────────────────┴──────────────────────────────────────┴──────────────┘\n');
  
  // 删除操作
  if (shouldDelete) {
    console.log('⚠️  警告：即将删除多维表格！\n');
    
    // 过滤出测试表格（名称包含"测试"、"简历"、"PRD"等）
    const testBitables = bitables.filter(b => 
      b.name && (
        b.name.includes('测试') || 
        b.name.includes('简历') ||
        b.name.includes('PRD') ||
        b.name.includes('Resume') ||
        b.name.includes('Bitable')
      )
    );
    
    if (testBitables.length === 0) {
      console.log('   没有找到符合条件的测试表格\n');
      return;
    }
    
    console.log(`   将删除 ${testBitables.length} 个测试表格:\n`);
    testBitables.forEach((b, i) => {
      console.log(`   ${i + 1}. ${b.name} (${b.app_token || b.token})`);
    });
    console.log('');
    
    if (dryRun) {
      console.log('📝 预览模式：未实际删除\n');
      return;
    }
    
    console.log('3. 开始删除...\n');
    
    for (const bitable of testBitables) {
      const appToken = bitable.app_token || bitable.token;
      console.log(`   删除：${bitable.name}...`);
      
      try {
        const result = await deleteBitable(token, appToken);
        
        if (result.data?.code === 0) {
          console.log(`      ✅ 删除成功`);
        } else {
          console.log(`      ❌ 删除失败：${result.data?.msg}`);
        }
      } catch (error) {
        console.log(`      ❌ 删除失败：${error.message}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 删除完成');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  } else {
    console.log('💡 提示：使用 --delete 参数删除测试表格');
    console.log('   使用 --dryRun 参数预览删除（不实际删除）\n');
  }
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
