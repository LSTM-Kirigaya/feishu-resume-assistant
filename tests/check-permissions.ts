/**
 * 飞书权限检查脚本
 * 
 * 运行：npx ts-node tests/check-permissions.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

// 手动加载 .env 文件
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

console.log('=== 飞书权限检查 ===\n');

console.log('1. 当前配置:');
console.log(`   App ID: ${process.env.FEISHU_APP_ID}`);
console.log(`   Bitable Token: ${process.env.FEISHU_BITABLE_TOKEN}`);
console.log(`   Table ID: ${process.env.FEISHU_TABLE_ID}`);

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

async function checkAppInfo(token: string) {
  console.log('\n2. 获取应用信息...');
  
  const url = 'https://open.feishu.cn/open-apis/auth/v3/app_info/v2';
  
  try {
    const result: any = await request(url, 'GET', undefined, token);
    console.log('   响应:', JSON.stringify(result.data, null, 2));
    
    if (result.data?.code === 0) {
      console.log('   ✅ 应用信息获取成功');
      console.log(`   应用名称：${result.data.data?.name}`);
      console.log(`   应用类型：${result.data.data?.type}`);
    }
  } catch (error: any) {
    console.log('   ❌ 失败:', error.message);
  }
}

async function checkBitableAccess(token: string) {
  console.log('\n3. 检查多维表格访问权限...');
  
  // 尝试获取表格详情
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}`;
  
  try {
    const result: any = await request(url, 'GET', undefined, token);
    console.log('   响应:', JSON.stringify(result, null, 2));
    
    if (result.data?.code === 0) {
      console.log('   ✅ 可以访问多维表格');
    } else {
      console.log('   ❌ 无法访问多维表格:', result.data?.msg);
    }
  } catch (error: any) {
    console.log('   ❌ 请求失败:', error.message);
  }
}

async function checkTableFields(token: string) {
  console.log('\n4. 检查表格字段（需要 table 权限）...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/fields`;
  
  try {
    const result: any = await request(url, 'GET', undefined, token);
    console.log('   响应 code:', result.data?.code);
    console.log('   响应 msg:', result.data?.msg);
    
    if (result.data?.code === 0) {
      console.log('   ✅ 可以读取表格字段');
      console.log('   字段列表:');
      result.data.data?.items?.forEach((field: any) => {
        console.log(`     - ${field.field_name} (${field.type})`);
      });
    } else {
      console.log('   ❌ 无法读取表格字段');
    }
  } catch (error: any) {
    console.log('   ❌ 请求失败:', error.message);
  }
}

async function checkTablePermissions(token: string) {
  console.log('\n5. 检查表格写入权限...');
  
  // 尝试创建一个测试记录
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  // 使用表格中实际的字段名「文本」
  const testFields = {
    '文本': `测试记录-${Date.now()}`,
  };
  
  console.log('   尝试写入字段:', JSON.stringify(testFields));
  
  try {
    const result: any = await request(url, 'POST', { fields: testFields }, token);
    console.log('   响应 code:', result.data?.code);
    console.log('   响应 msg:', result.data?.msg);
    
    if (result.data?.code === 0) {
      console.log('   ✅ 可以创建记录！');
      const recordId = result.data.data?.record_id;
      
      // 删除测试记录
      if (recordId) {
        await request(`${url}/${recordId}`, 'DELETE', undefined, token);
        console.log('   已清理测试记录');
      }
      return true;
    } else {
      console.log('   ❌ 无法创建记录:', result.data?.msg);
      console.log('\n   可能原因:');
      console.log('   1. 应用缺少「多维表格 - 编辑」权限');
      console.log('   2. 权限未生效，需要重新安装应用');
      console.log('   3. 表格字段配置问题');
      return false;
    }
  } catch (error: any) {
    console.log('   ❌ 请求失败:', error.message);
    return false;
  }
}

async function main() {
  // 获取 Token
  console.log('正在获取 Token...');
  const tokenResult: any = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }
  );
  
  if (tokenResult.data?.code !== 0 || !tokenResult.data?.tenant_access_token) {
    console.log('❌ Token 获取失败');
    return;
  }
  
  const token = tokenResult.data.tenant_access_token;
  console.log('✅ Token 获取成功\n');
  
  await checkAppInfo(token);
  await checkBitableAccess(token);
  await checkTableFields(token);
  await checkTablePermissions(token);
  
  console.log('\n=== 检查完成 ===');
}

main().catch(console.error);
