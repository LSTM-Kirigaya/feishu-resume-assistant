/**
 * 根据 PRD 创建多维表格字段 - 修正版
 * 使用正确的字段类型代码
 * 
 * 运行：npx ts-node tests/create-prd-fields-fixed.ts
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

console.log('=== 根据 PRD 创建多维表格字段（修正版） ===\n');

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
        console.log(`      [${method}] ${res.statusCode}`);
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode === 200 && parsed.code === 0) {
            resolve({ data: parsed });
          } else {
            resolve({ data: parsed, error: true });
          }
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
  
  if (!result.error) {
    const appToken = result.data.data?.app?.app_token;
    const defaultTableId = result.data.data?.app?.default_table_id;
    console.log(`   ✅ 创建成功!`);
    console.log(`   App Token: ${appToken}`);
    console.log(`   Table ID: ${defaultTableId}`);
    console.log(`   URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
    return { appToken, defaultTableId };
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return null;
  }
}

async function addPRDFields(token: string, appToken: string, tableId: string) {
  console.log('\n2. 添加 PRD 字段...\n');
  
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  // 飞书多维表格字段类型代码
  // 1=文本，3=单选，5=日期，13=邮箱，15=电话，16=日期时间，17=附件/多选，18=长文本
  
  const prdFields = [
    { field_name: '联系电话', field_type: 1 },
    { field_name: '投递邮箱', field_type: 1 },
    { field_name: '应聘岗位', field_type: 1 },
    { field_name: '自我介绍', field_type: 18 },
    { field_name: '性别', field_type: 3, options: ['男', '女', '未知'] },
    { field_name: '年龄', field_type: 1 },
    { field_name: '现居地', field_type: 1 },
    { field_name: '最高学历', field_type: 3, options: ['高中', '中专', '大专', '本科', '硕士', '博士'] },
    { field_name: '毕业院校', field_type: 1 },
    { field_name: '专业', field_type: 1 },
    { field_name: '工作年限', field_type: 1 },
    { field_name: '当前公司', field_type: 1 },
    { field_name: '当前职位', field_type: 1 },
    { field_name: '期望薪资', field_type: 1 },
    { field_name: '到岗时间', field_type: 5 },
    { field_name: '技能特长', field_type: 18 },
    { field_name: '简历附件', field_type: 17 },
    { field_name: '投递时间', field_type: 16 },
    { field_name: '邮件主题', field_type: 1 },
    { field_name: '处理状态', field_type: 3, options: ['待处理', '已查看', '已联系', '已录用', '已淘汰'] },
    { field_name: '备注', field_type: 18 },
  ];
  
  const addedFields = [];
  
  for (const field of prdFields) {
    console.log(`   添加：${field.field_name}...`);
    
    const payload: any = {
      field_name: field.field_name,
      field_type: field.field_type,
    };
    
    // 单选字段需要特殊处理
    if (field.options) {
      payload.single_select = {
        options: field.options.map((opt: string) => ({ name: opt }))
      };
    }
    
    const result: any = await request(fieldsUrl, 'POST', payload, token);
    
    if (!result.error) {
      console.log(`      ✅ 成功`);
      addedFields.push(field.field_name);
    } else {
      console.log(`      ❌ 失败：${result.data?.msg}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  return addedFields;
}

async function testWrite(token: string, appToken: string, tableId: string) {
  console.log('\n3. 测试写入数据...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  
  // 先获取字段
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  const existingFields = fieldsResult.data?.data?.items || [];
  console.log('   现有字段:');
  existingFields.forEach((f: any) => {
    console.log(`   - ${f.field_name}`);
  });
  
  // 使用主字段测试
  const primaryField = existingFields.find((f: any) => f.is_primary);
  if (!primaryField) {
    console.log('   ❌ 没有找到主字段');
    return false;
  }
  
  const testData: any = {};
  testData[primaryField.field_name] = `测试-${Date.now()}`;
  
  const result: any = await request(url, 'POST', { fields: testData }, token);
  
  if (!result.error) {
    const recordId = result.data.data?.record?.record_id;
    console.log(`   ✅ 写入成功! (ID: ${recordId})`);
    
    // 清理
    if (recordId) {
      await request(`${url}/${recordId}`, 'DELETE', undefined, token);
    }
    return true;
  } else {
    console.log(`   ❌ 写入失败：${result.data?.msg}`);
    return false;
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const token = await getTenantAccessToken();
  console.log('✅ Token 获取成功\n');
  
  const bitableName = `简历管理-${new Date().toISOString().slice(0, 10)}`;
  const result = await createBitable(token, bitableName);
  
  if (!result) {
    console.log('\n❌ 创建失败');
    return;
  }
  
  const { appToken, defaultTableId } = result;
  
  const addedFields = await addPRDFields(token, appToken, defaultTableId);
  
  const canWrite = await testWrite(token, appToken, defaultTableId);
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
  console.log('');
  console.log('请在 .env 中更新:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${defaultTableId}`);
  console.log('');
  
  if (addedFields.length > 0) {
    console.log(`✅ 成功添加 ${addedFields.length} 个字段`);
  }
  
  if (canWrite) {
    console.log('✅ API 写入测试通过');
  }
  
  console.log('\n=== 完成 ===\n');
}

main().catch(console.error);
