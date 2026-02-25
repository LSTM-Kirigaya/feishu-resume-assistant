/**
 * 创建新的测试多维表格
 * 
 * 运行：npx ts-node tests/create-test-bitable.ts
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

console.log('=== 创建测试多维表格 ===\n');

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

async function createBitable(token: string) {
  console.log('1. 创建新的多维表格...');
  
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps';
  
  const result: any = await request(url, 'POST', {
    name: '简历投递管理 - 测试表格',
  }, token);
  
  console.log('   响应:', JSON.stringify(result.data, null, 2));
  
  if (result.data?.code === 0) {
    const appToken = result.data.data?.app?.app_token || result.data.data?.app_token;
    console.log(`   ✅ 多维表格创建成功!`);
    console.log(`   App Token: ${appToken}`);
    console.log(`   访问 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
    return appToken;
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return null;
  }
}

async function createTableWithFields(token: string, appToken: string) {
  console.log('\n2. 创建数据表并添加字段...');
  
  // 首先获取默认表（多维表格创建时会自动创建一个默认表）
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables`;
  
  const result: any = await request(url, 'GET', undefined, token);
  console.log('   获取现有表:', JSON.stringify(result.data, null, 2));
  
  let tableId = result.data?.data?.items?.[0]?.table_id;
  
  if (!tableId) {
    // 如果没有默认表，创建一个新表
    console.log('   创建新数据表...');
    const createResult: any = await request(url, 'POST', {
      name: '简历列表',
    }, token);
    
    tableId = createResult.data?.data?.table_id;
    console.log(`   表 ID: ${tableId}`);
  }
  
  if (!tableId) {
    console.log('   ❌ 无法获取表 ID');
    return null;
  }
  
  console.log(`   ✅ 使用表 ID: ${tableId}`);
  
  // 添加字段
  console.log('\n3. 添加字段...');
  
  // 飞书多维表格字段类型：https://open.feishu.cn/document/ukTMukTMukTM/uEjNwUjLxYDM14SM2ATN
  const fieldsToAdd = [
    { field_name: '姓名', field_type: 1 },           // text
    { field_name: '联系电话', field_type: 1 },        // text
    { field_name: '投递邮箱', field_type: 1 },        // text
    { field_name: '应聘岗位', field_type: 1 },        // text
    { field_name: '自我介绍', field_type: 1 },        // text
    { field_name: '性别', field_type: 17, options: ['男', '女', '未知'] },  // single_select
    { field_name: '年龄', field_type: 1 },            // text
    { field_name: '最高学历', field_type: 17, options: ['专科', '本科', '硕士', '博士'] },  // single_select
    { field_name: '毕业院校', field_type: 1 },        // text
    { field_name: '专业', field_type: 1 },            // text
    { field_name: '工作年限', field_type: 1 },        // text
    { field_name: '当前公司', field_type: 1 },        // text
    { field_name: '当前职位', field_type: 1 },        // text
    { field_name: '期望薪资', field_type: 1 },        // text
    { field_name: '到岗时间', field_type: 1 },        // text
    { field_name: '技能特长', field_type: 1 },        // text
    { field_name: '简历附件', field_type: 1 },        // text
    { field_name: '投递时间', field_type: 1 },        // text
    { field_name: '邮件主题', field_type: 1 },        // text
    { field_name: '处理状态', field_type: 17, options: ['待处理', '已查看', '已联系', '已录用', '已淘汰'] },  // single_select
    { field_name: '备注', field_type: 1 },            // text
  ];
  
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  for (const field of fieldsToAdd) {
    console.log(`   添加字段：${field.field_name}...`);
    
    const payload: any = {
      field_name: field.field_name,
      field_type: field.field_type,
    };
    
    if (field.options) {
      payload.single_select = { options: field.options.map((o: string) => ({ name: o })) };
    }
    
    const fieldResult: any = await request(fieldsUrl, 'POST', payload, token);
    
    if (fieldResult.data?.code === 0) {
      console.log(`      ✅ ${field.field_name} 添加成功`);
    } else {
      console.log(`      ⚠️ ${field.field_name} 添加失败：${fieldResult.data?.msg}`);
    }
    
    // 避免 API 限流
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  return tableId;
}

async function testCreateRecord(token: string, appToken: string, tableId: string) {
  console.log('\n4. 测试创建记录...');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  
  const testFields = {
    '姓名': '测试候选人',
    '联系电话': '13800138000',
    '投递邮箱': 'test@example.com',
    '应聘岗位': '前端工程师',
    '自我介绍': '这是一个自动化测试创建的测试记录',
    '性别': '男',
    '年龄': '28',
    '最高学历': '本科',
    '毕业院校': '测试大学',
    '专业': '计算机科学',
    '工作年限': '5',
    '当前公司': '测试公司',
    '当前职位': '高级工程师',
    '期望薪资': '25-35k',
    '到岗时间': '2026-03-01',
    '技能特长': 'React, Vue, TypeScript',
    '简历附件': '',
    '投递时间': new Date().toISOString(),
    '邮件主题': '测试邮件',
    '处理状态': '待处理',
    '备注': '测试备注',
  };
  
  const result: any = await request(url, 'POST', { fields: testFields }, token);
  console.log('   响应:', JSON.stringify(result.data, null, 2));
  
  if (result.data?.code === 0) {
    const recordId = result.data.data?.record_id;
    console.log(`   ✅ 记录创建成功!`);
    console.log(`   记录 ID: ${recordId}`);
    
    // 删除测试记录
    console.log('   正在删除测试记录...');
    await request(`${url}/${recordId}`, 'DELETE', undefined, token);
    console.log('   ✅ 已清理测试记录');
    
    return true;
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return false;
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const tokenResult: any = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }
  );
  
  if (tokenResult.data?.code !== 0) {
    console.log('❌ Token 获取失败');
    return;
  }
  
  const token = tokenResult.data.tenant_access_token;
  console.log('✅ Token 获取成功\n');
  
  // 创建多维表格
  const appToken = await createBitable(token);
  
  if (!appToken) {
    console.log('\n❌ 无法创建多维表格');
    console.log('可能原因：应用缺少「创建多维表格」权限');
    return;
  }
  
  // 创建表和字段
  const tableId = await createTableWithFields(token, appToken);
  
  if (!tableId) {
    console.log('\n❌ 无法创建数据表');
    return;
  }
  
  // 测试创建记录
  const canCreate = await testCreateRecord(token, appToken, tableId);
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`多维表格 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
  console.log(`Table ID: ${tableId}`);
  console.log('');
  console.log('请在 .env 文件中更新以下配置:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${tableId}`);
  console.log('');
  
  if (canCreate) {
    console.log('🎉 测试成功！新表格可以正常写入！');
  } else {
    console.log('⚠️  写入测试失败，请检查应用权限');
  }
  
  console.log('\n=== 完成 ===\n');
}

main().catch(console.error);
