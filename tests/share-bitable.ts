/**
 * 设置多维表格为组织内公开可编辑
 * 
 * 运行：npx ts-node tests/share-bitable.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

// 加载 .env
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8');
  const lines = envContent.split('\n');
  lines.forEach(line => {
    const match = line.match(/^([^#][^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim();
      process.env[key] = value;
    }
  });
}

console.log('=== 设置多维表格组织共享 ===\n');

function request(url: string, method: string, body?: any, token?: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      } as any,
    };
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        console.log(`   [${method}] ${url} → ${res.statusCode}`);
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          reject(new Error(`响应解析失败：${data}`));
        }
      });
    });
    
    req.on('error', reject);
    
    if (body) {
      req.write(JSON.stringify(body));
    }
    
    req.end();
  });
}

async function getTenantAccessToken() {
  const result: any = await request(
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

async function shareBitableToOrg(token: string, appToken: string) {
  console.log('尝试设置组织共享...\n');
  
  const docToken = `ba${appToken}`;
  
  // 方法 1: 使用新版分享 API
  console.log('方法 1: 使用 drive/v1/permissions API...');
  const permissionUrl = `https://open.feishu.cn/open-apis/drive/v1/permissions/${docToken}`;
  
  try {
    const result: any = await request(permissionUrl, 'POST', {
      member: {
        type: 'tenant',
        id: '',
      },
      role: 'editor',
    }, token);
    
    console.log('响应:', JSON.stringify(result.data, null, 2));
    
    if (result.data?.code === 0) {
      console.log('✅ 权限设置成功!\n');
      return true;
    }
  } catch (error: any) {
    console.log('失败:', error.message);
  }
  
  // 方法 2: 使用 bitable 分享 API
  console.log('\n方法 2: 使用 bitable 分享 API...');
  const shareUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/share`;
  
  try {
    const result: any = await request(shareUrl, 'POST', {
      type: 'public',
      permission: 'edit',
    }, token);
    
    console.log('响应:', JSON.stringify(result.data, null, 2));
    
    if (result.data?.code === 0) {
      console.log('✅ 分享设置成功!\n');
      return true;
    }
  } catch (error: any) {
    console.log('失败:', error.message);
  }
  
  // 方法 3: 获取当前权限列表
  console.log('\n方法 3: 获取当前权限列表...');
  const listUrl = `https://open.feishu.cn/open-apis/drive/v1/permissions/${docToken}/list`;
  
  try {
    const result: any = await request(listUrl, 'GET', undefined, token);
    console.log('响应:', JSON.stringify(result.data, null, 2));
  } catch (error: any) {
    console.log('失败:', error.message);
  }
  
  return false;
}

async function main() {
  const appToken = process.env.FEISHU_BITABLE_TOKEN;
  
  if (!appToken) {
    console.log('❌ 请先在 .env 中配置 FEISHU_BITABLE_TOKEN');
    return;
  }
  
  console.log(`当前多维表格：${appToken}`);
  console.log(`URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}\n`);
  
  const token = await getTenantAccessToken();
  console.log('✅ Token 获取成功\n');
  
  await shareBitableToOrg(token, appToken);
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('如果自动设置失败，请手动设置:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. 打开多维表格 URL');
  console.log('2. 点击右上角「分享」按钮');
  console.log('3. 点击「权限设置」');
  console.log('4. 选择「组织内获得链接的人」');
  console.log('5. 设置为「可编辑」');
  console.log('6. 保存\n');
}

main().catch(console.error);
