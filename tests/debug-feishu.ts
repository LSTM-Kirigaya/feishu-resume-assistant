/**
 * 飞书 API 连接测试脚本
 * 
 * 运行：npx ts-node tests/debug-feishu.ts
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

// 手动加载 .env 文件，处理可能的编码问题
const envPath = path.resolve(__dirname, '../.env');
console.log(`加载环境变量：${envPath}`);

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
  console.log('✅ 环境变量加载成功\n');
} else {
  console.log('❌ .env 文件不存在\n');
}

import * as https from 'https';

console.log('=== 飞书 API 连接测试 ===\n');

// 检查环境变量
console.log('1. 环境变量检查:');
console.log('   FEISHU_APP_ID:', process.env.FEISHU_APP_ID || '❌ 未配置');
console.log('   FEISHU_APP_SECRET:', process.env.FEISHU_APP_SECRET ? '✅ 已配置' : '❌ 未配置');
console.log('   FEISHU_BITABLE_TOKEN:', process.env.FEISHU_BITABLE_TOKEN || '❌ 未配置');
console.log('   FEISHU_TABLE_ID:', process.env.FEISHU_TABLE_ID || '❌ 未配置');

if (!process.env.FEISHU_APP_ID || !process.env.FEISHU_APP_SECRET || !process.env.FEISHU_BITABLE_TOKEN) {
  console.log('\n❌ 环境变量未完整配置，无法继续测试');
  process.exit(1);
}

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
          resolve(JSON.parse(data));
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

async function testGetToken() {
  console.log('\n2. 获取 Tenant Access Token...');
  
  const url = 'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal';
  
  try {
    const result: any = await request(url, 'POST', {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    });
    
    console.log('   响应数据:', JSON.stringify(result, null, 2));
    
    // 飞书内部应用返回格式：code, expire, msg, tenant_access_token (没有 data 包装)
    if (result.code === 0) {
      console.log('   ✅ Token 获取成功!');
      return result.tenant_access_token;
    } else {
      console.log(`   ❌ 失败：${result.msg}`);
      return null;
    }
  } catch (error) {
    console.log('   ❌ 请求失败:', error);
    return null;
  }
}

async function testGetTableFields(token: string) {
  console.log('\n3. 获取多维表格字段...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/fields`;
  
  try {
    const result: any = await request(url, 'GET', undefined, token);
    console.log('   响应数据:', JSON.stringify(result, null, 2));
    
    if (result.code === 0) {
      console.log('   ✅ 字段获取成功!');
      console.log('   字段列表:');
      result.data.items.forEach((field: any) => {
        console.log(`     - ${field.field_name} (${field.type})`);
      });
      return true;
    } else {
      console.log(`   ❌ 失败：${result.msg}`);
      return false;
    }
  } catch (error) {
    console.log('   ❌ 请求失败:', error);
    return false;
  }
}

async function testCreateRecord(token: string) {
  console.log('\n4. 测试创建记录...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  const testFields = {
    '姓名': '测试用户-' + Date.now(),
    '投递邮箱': `test_${Date.now()}@example.com`,
    '应聘岗位': '测试工程师',
    '处理状态': 'pending',
  };
  
  try {
    const result: any = await request(url, 'POST', { fields: testFields }, token);
    console.log('   响应数据:', JSON.stringify(result, null, 2));
    
    if (result.code === 0) {
      console.log('   ✅ 记录创建成功!');
      console.log(`   记录 ID: ${result.data.record_id}`);
      return result.data.record_id;
    } else {
      console.log(`   ❌ 失败：${result.msg}`);
      return null;
    }
  } catch (error) {
    console.log('   ❌ 请求失败:', error);
    return null;
  }
}

async function testDeleteRecord(token: string, recordId: string) {
  console.log('\n5. 测试删除记录...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records/${recordId}`;
  
  try {
    const result: any = await request(url, 'DELETE', undefined, token);
    console.log('   响应数据:', JSON.stringify(result, null, 2));
    
    if (result.code === 0) {
      console.log('   ✅ 记录删除成功!');
      return true;
    } else {
      console.log(`   ❌ 失败：${result.msg}`);
      return false;
    }
  } catch (error) {
    console.log('   ❌ 请求失败:', error);
    return false;
  }
}

// 主流程
async function main() {
  const token = await testGetToken();
  
  if (!token) {
    console.log('\n❌ Token 获取失败，无法继续测试');
    console.log('\n请检查:');
    console.log('1. FEISHU_APP_ID 和 FEISHU_APP_SECRET 是否正确');
    console.log('2. 应用是否已发布并安装到工作区');
    console.log('3. 应用是否有「获取租户访问令牌」权限');
    process.exit(1);
  }
  
  const fieldsOk = await testGetTableFields(token);
  
  if (!fieldsOk) {
    console.log('\n❌ 获取字段失败，可能是权限问题');
    console.log('\n请检查:');
    console.log('1. 应用是否已安装到工作区');
    console.log('2. 应用是否有「多维表格」权限');
    console.log('3. Bitable Token 是否正确（应该是多维表格 URL 中 /base/ 后面的部分）');
    console.log('4. Table ID 是否正确（应该是 URL 中 table= 后面的部分）');
    process.exit(1);
  }
  
  const recordId = await testCreateRecord(token);
  
  if (recordId) {
    await testDeleteRecord(token, recordId);
  }
  
  console.log('\n=== 测试完成 ===');
}

main().catch(console.error);
