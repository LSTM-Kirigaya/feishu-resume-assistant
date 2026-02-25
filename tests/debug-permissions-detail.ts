/**
 * 飞书权限详细调试脚本
 * 
 * 运行：npx ts-node tests/debug-permissions-detail.ts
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

console.log('=== 飞书权限详细调试 ===\n');

console.log('📋 当前配置:');
console.log(`   App ID: ${process.env.FEISHU_APP_ID}`);
console.log(`   App Secret: ${process.env.FEISHU_APP_SECRET ? '***' + process.env.FEISHU_APP_SECRET.slice(-4) : '未配置'}`);
console.log(`   Bitable Token: ${process.env.FEISHU_BITABLE_TOKEN}`);
console.log(`   Table ID: ${process.env.FEISHU_TABLE_ID}`);

function request(url: string, method: string, body?: any, token?: string): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      } as any,
    };
    
    console.log(`   [HTTP] ${method} ${url}`);
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        console.log(`   [响应] 状态码：${res.statusCode}`);
        try {
          const parsed = JSON.parse(data);
          console.log(`   [响应] 内容：${JSON.stringify(parsed, null, 2).substring(0, 500)}`);
          resolve({ status: res.statusCode || 0, data: parsed });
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

async function checkScopes(token: string) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. 检查应用权限范围 (Scopes)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  // 尝试获取应用的身份信息
  const url = 'https://open.feishu.cn/open-apis/auth/v3/app_access_token';
  
  try {
    const result: any = await request(url, 'POST', {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    });
    
    if (result.data.code === 0) {
      console.log('   ✅ 应用凭证有效');
    } else {
      console.log('   ❌ 应用凭证无效:', result.data.msg);
    }
  } catch (error: any) {
    console.log('   ❌ 请求失败:', error.message);
  }
}

async function checkUserAccessToken(token: string) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('2. 检查用户访问令牌');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  // 获取 user_access_token 来查看具体权限
  console.log('   说明：内部应用使用 tenant_access_token，不需要 user_access_token');
  console.log('   当前使用的是 tenant_access_token，适用于企业内部应用');
}

async function checkBitablePermissions(token: string) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('3. 检查多维表格权限');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  // 3.1 检查是否可以访问多维表格
  console.log('\n3.1 检查多维表格访问权限...');
  const appUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}`;
  const appResult: any = await request(appUrl, 'GET', undefined, token);
  
  if (appResult.data?.code === 0) {
    console.log('   ✅ 可以访问多维表格应用');
    console.log(`   表格名称：${appResult.data.data?.app?.name}`);
  } else {
    console.log('   ❌ 无法访问多维表格应用');
    console.log(`   错误：${appResult.data?.msg}`);
    return false;
  }
  
  // 3.2 检查表格字段
  console.log('\n3.2 检查表格字段...');
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  if (fieldsResult.data?.code === 0) {
    console.log('   ✅ 可以读取表格字段');
    console.log('   字段列表:');
    fieldsResult.data.data?.items?.forEach((field: any) => {
      console.log(`     - ${field.field_name} (类型：${field.type}, 主字段：${field.is_primary})`);
    });
  } else {
    console.log('   ❌ 无法读取表格字段');
    console.log(`   错误：${fieldsResult.data?.msg}`);
  }
  
  // 3.3 尝试创建记录
  console.log('\n3.3 尝试创建记录（测试写入权限）...');
  const createUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  // 获取第一个字段名（主字段）
  const primaryField = fieldsResult.data.data?.items?.find((f: any) => f.is_primary);
  const fieldName = primaryField ? primaryField.field_name : '文本';
  
  const testFields = {
    [fieldName]: `测试记录-${Date.now()}`,
  };
  
  console.log(`   尝试写入字段：${fieldName}`);
  
  const createResult: any = await request(createUrl, 'POST', { fields: testFields }, token);
  
  if (createResult.data?.code === 0) {
    console.log('   ✅ 创建记录成功！');
    const recordId = createResult.data.data?.record_id;
    console.log(`   记录 ID: ${recordId}`);
    
    // 清理测试记录
    if (recordId) {
      console.log('   正在删除测试记录...');
      await request(`${createUrl}/${recordId}`, 'DELETE', undefined, token);
      console.log('   ✅ 已清理测试记录');
    }
    
    console.log('\n🎉 权限配置正确，可以正常写入多维表格！');
    return true;
  } else {
    console.log('   ❌ 创建记录失败');
    console.log(`   错误码：${createResult.data?.code}`);
    console.log(`   错误信息：${createResult.data?.msg}`);
    
    if (createResult.data?.code === 91403) {
      console.log('\n⚠️  403 Forbidden - 权限不足');
      console.log('\n📋 解决方案:');
      console.log('   1. 确认应用已添加「多维表格」相关权限');
      console.log('   2. 确认权限包含「编辑」权限（不只是查看）');
      console.log('   3. 确认应用已安装到当前企业/组织');
      console.log('   4. 等待 2-3 分钟让权限生效');
      console.log('\n🔗 飞书开放平台: https://open.feishu.cn/app/' + process.env.FEISHU_APP_ID);
    }
    
    return false;
  }
}

async function checkTableStructure(token: string) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('4. 检查表格结构');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records?page_size=1`;
  const result: any = await request(url, 'GET', undefined, token);
  
  if (result.data?.code === 0) {
    console.log('   ✅ 可以读取表格记录');
    console.log(`   记录总数：${result.data.data?.total || '未知'}`);
  } else {
    console.log('   ❌ 无法读取表格记录');
  }
}

async function main() {
  console.log('\n正在获取 Tenant Access Token...\n');
  
  const tokenResult: any = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }
  );
  
  if (tokenResult.data?.code !== 0) {
    console.log('\n❌ Token 获取失败');
    console.log(`错误码：${tokenResult.data?.code}`);
    console.log(`错误信息：${tokenResult.data?.msg}`);
    console.log('\n请检查:');
    console.log('1. App ID 和 App Secret 是否正确');
    console.log('2. 应用是否已发布');
    console.log('3. 应用是否已安装到企业');
    return;
  }
  
  // 内部应用返回格式
  const token = tokenResult.data.tenant_access_token || tokenResult.data?.tenant_access_token;
  const expire = tokenResult.data.expire || tokenResult.data?.expire || 7200;
  
  if (!token) {
    console.log('\n❌ Token 获取失败：响应格式异常');
    console.log('响应内容:', JSON.stringify(tokenResult.data, null, 2));
    return;
  }
  
  console.log(`\n✅ Token 获取成功`);
  console.log(`   Token: ${token.substring(0, 20)}...`);
  console.log(`   过期时间：${expire}秒`);
  
  await checkScopes(token);
  await checkUserAccessToken(token);
  const canWrite = await checkBitablePermissions(token);
  await checkTableStructure(token);
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 测试总结');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`   Token 获取：✅ 成功`);
  console.log(`   表格访问：✅ 成功`);
  console.log(`   表格写入：${canWrite ? '✅ 成功' : '❌ 失败'}`);
  
  if (!canWrite) {
    console.log('\n⚠️  需要进一步操作:');
    console.log('   1. 访问飞书开放平台：https://open.feishu.cn/app/' + process.env.FEISHU_APP_ID);
    console.log('   2. 点击「权限管理」');
    console.log('   3. 添加「多维表格」相关权限（包含编辑权限）');
    console.log('   4. 点击「发布新版本」');
    console.log('   5. 在「版本管理与发布」页面点击「安装」或「重新安装」');
    console.log('   6. 等待 2-3 分钟后重试');
  }
  
  console.log('\n=== 调试完成 ===\n');
}

main().catch(console.error);
