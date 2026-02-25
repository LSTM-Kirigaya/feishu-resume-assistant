/**
 * 创建多维表格并自动设置组织共享权限
 * 使用云文档 API 设置权限
 * 
 * 运行：npx ts-node tests/create-bitable-auto-share.ts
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

console.log('=== 创建多维表格并自动设置组织共享 ===\n');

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

async function createBitable(token: string, name: string) {
  console.log(`1. 创建多维表格：${name}...`);
  
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps';
  const result: any = await request(url, 'POST', { name }, token);
  
  if (result.data?.code === 0) {
    const appToken = result.data.data?.app?.app_token;
    const defaultTableId = result.data.data?.app?.default_table_id;
    console.log(`   ✅ 创建成功!`);
    console.log(`   App Token: ${appToken}`);
    console.log(`   Table ID: ${defaultTableId}`);
    return { appToken, defaultTableId };
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return null;
  }
}

async function setBitablePermissionToOrg(token: string, appToken: string) {
  console.log('\n2. 设置组织共享权限...');
  
  // 多维表格也是一种云文档，使用云文档 API 设置权限
  // 文档 ID 格式：ba{appToken}
  const docToken = `ba${appToken}`;
  
  // 方法 1: 使用公开链接分享（最简单）
  console.log('   2.1 创建公开分享链接...');
  
  const shareUrl = `https://open.feishu.cn/open-apis/drive/v1/permissions/${docToken}/link`;
  const shareResult: any = await request(shareUrl, 'POST', {
    type: 'anyone_can_access',  // 任何人可访问
    permission: 'edit',          // 可编辑
  }, token);
  
  console.log('   分享响应:', JSON.stringify(shareResult.data, null, 2));
  
  if (shareResult.data?.code === 0 || shareResult.status === 200) {
    console.log('   ✅ 分享链接创建成功');
    console.log(`   分享 URL: ${shareResult.data?.data?.url || 'https://bcnkfk6ai293.feishu.cn/base/' + appToken}`);
  } else {
    console.log('   ⚠️  分享链接创建失败，尝试方法 2...');
  }
  
  // 方法 2: 添加到公共空间
  console.log('\n   2.2 尝试添加到公共空间...');
  
  // 获取公共空间列表
  const spacesUrl = 'https://open.feishu.cn/open-apis/drive/v1/spaces?scope=public';
  const spacesResult: any = await request(spacesUrl, 'GET', undefined, token);
  
  console.log('   公共空间:', JSON.stringify(spacesResult.data, null, 2));
  
  if (spacesResult.data?.code === 0 && spacesResult.data?.data?.items?.length > 0) {
    const publicSpaceId = spacesResult.data.data.items[0].id;
    console.log(`   找到公共空间：${publicSpaceId}`);
    
    // 移动文档到公共空间
    const moveUrl = `https://open.feishu.cn/open-apis/drive/v1/files/${docToken}/move`;
    const moveResult: any = await request(moveUrl, 'POST', {
      target_token: publicSpaceId,
    }, token);
    
    console.log('   移动响应:', JSON.stringify(moveResult.data, null, 2));
    
    if (moveResult.data?.code === 0) {
      console.log('   ✅ 已移动到公共空间，组织成员可访问');
    } else {
      console.log('   ⚠️  移动到公共空间失败');
    }
  } else {
    console.log('   ⚠️  未找到公共空间');
  }
  
  // 方法 3: 直接授权给组织所有人
  console.log('\n   2.3 尝试授权给组织所有人...');
  
  const permissionUrl = `https://open.feishu.cn/open-apis/drive/v1/permissions/${docToken}`;
  const permissionResult: any = await request(permissionUrl, 'POST', {
    member: {
      type: 'tenant',  // 组织
      id: '',          // 空表示整个组织
    },
    role: 'editor',    // 编辑者权限
  }, token);
  
  console.log('   权限响应:', JSON.stringify(permissionResult.data, null, 2));
  
  if (permissionResult.data?.code === 0) {
    console.log('   ✅ 组织权限设置成功');
    return true;
  } else {
    console.log('   ⚠️  组织权限设置失败');
    console.log('   错误:', permissionResult.data?.msg);
  }
  
  return false;
}

async function testWrite(token: string, appToken: string, tableId: string) {
  console.log('\n3. 测试 API 写入...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  
  // 获取字段
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  const existingFields = fieldsResult.data?.data?.items || [];
  const textField = existingFields.find((f: any) => f.type === 1 || f.ui_type === 'Text');
  
  if (!textField) {
    console.log('   ⚠️  没有找到文本字段');
    return false;
  }
  
  const testFields: any = {};
  testFields[textField.field_name] = `测试-${Date.now()}`;
  
  const result: any = await request(url, 'POST', { fields: testFields }, token);
  
  if (result.data?.code === 0) {
    console.log('   ✅ API 写入成功!');
    const recordId = result.data.data?.record_id;
    
    // 清理
    if (recordId) {
      await request(`${url}/${recordId}`, 'DELETE', undefined, token);
    }
    
    return true;
  } else {
    console.log('   ❌ API 写入失败:', result.data?.msg);
    return false;
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const token = await getTenantAccessToken();
  console.log('✅ Token 获取成功\n');
  
  // 创建多维表格
  const bitableName = `简历管理-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 6)}`;
  const result = await createBitable(token, bitableName);
  
  if (!result) {
    console.log('\n❌ 创建失败');
    return;
  }
  
  const { appToken, defaultTableId } = result;
  
  // 设置组织权限
  const permissionSet = await setBitablePermissionToOrg(token, appToken);
  
  // 测试写入
  const canWrite = await testWrite(token, appToken, defaultTableId);
  
  // 输出
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`多维表格 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
  console.log('');
  console.log('请在 .env 中更新:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${defaultTableId}`);
  console.log('');
  
  if (permissionSet && canWrite) {
    console.log('🎉 权限设置成功！组织成员可以编辑了！');
  } else {
    console.log('⚠️  权限设置可能未生效，请手动设置:');
    console.log('   1. 打开上面的 URL');
    console.log('   2. 点击右上角「分享」');
    console.log('   3. 设置为「组织内可编辑」');
  }
  
  console.log('\n=== 完成 ===\n');
}

main().catch(console.error);
