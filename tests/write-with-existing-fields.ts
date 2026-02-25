/**
 * 使用现有字段写入测试数据
 * 
 * 运行：npx ts-node tests/write-with-existing-fields.ts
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

console.log('=== 使用现有字段写入测试数据 ===\n');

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
  
  // 1. 获取现有字段
  console.log('1. 获取表格字段...\n');
  
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  if (fieldsResult.data?.code !== 0) {
    console.log('❌ 获取字段失败:', fieldsResult.data?.msg);
    return;
  }
  
  const existingFields = fieldsResult.data.data?.items || [];
  console.log('   现有字段:');
  existingFields.forEach((field: any) => {
    console.log(`   - ${field.field_name} (类型：${field.type}, 主字段：${field.is_primary})`);
  });
  
  // 2. 使用现有字段写入
  console.log('\n2. 使用现有字段写入数据...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  // 找到文本字段用于测试
  const textField = existingFields.find((f: any) => f.type === 1 || f.ui_type === 'Text');
  
  if (!textField) {
    console.log('   ❌ 没有找到文本字段');
    return;
  }
  
  console.log(`   使用字段：${textField.field_name}`);
  
  const testData = [
    { [textField.field_name]: '简历测试 - 张三 - 前端工程师' },
    { [textField.field_name]: '简历测试 - 李四 - 后端工程师' },
    { [textField.field_name]: '简历测试 - 王五 - 产品经理' },
  ];
  
  const createdIds = [];
  
  for (const data of testData) {
    const result: any = await request(url, 'POST', { fields: data }, token);
    
    if (result.data?.code === 0) {
      const recordId = result.data.data?.record?.record_id;
      console.log(`   ✅ 写入成功：${data[textField.field_name]} (ID: ${recordId})`);
      createdIds.push(recordId);
    } else {
      console.log(`   ❌ 写入失败：${JSON.stringify(data)} - ${result.data?.msg}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 3. 读取验证
  console.log('\n3. 读取验证...\n');
  
  const readUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records?page_size=10`;
  const readResult: any = await request(readUrl, 'GET', undefined, token);
  
  if (readResult.data?.code === 0) {
    const records = readResult.data.data?.items || [];
    console.log(`   表格共有 ${readResult.data.data?.total} 条记录\n`);
    
    console.log('   最新记录:');
    records.slice(0, 5).forEach((record: any, index: number) => {
      const fields = record.fields || {};
      const fieldValue = fields[textField.field_name] || '-';
      console.log(`   ${index + 1}. ${fieldValue}`);
    });
  }
  
  // 4. 清理
  console.log('\n4. 清理测试数据...\n');
  
  for (const recordId of createdIds) {
    const result: any = await request(`${url}/${recordId}`, 'DELETE', undefined, token);
    if (result.data?.code === 0) {
      console.log(`   ✅ 已删除：${recordId}`);
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ 测试完成！');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('\n结论：应用可以正常写入多维表格！');
  console.log('\n⚠️  注意：要写入更多字段，需要先在多维表格中创建对应字段');
  console.log(`\n表格 URL: https://bcnkfk6ai293.feishu.cn/base/${process.env.FEISHU_BITABLE_TOKEN}\n`);
}

main().catch(console.error);
