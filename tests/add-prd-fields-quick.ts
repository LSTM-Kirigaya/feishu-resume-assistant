/**
 * 快速添加 PRD 字段到现有表格
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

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

console.log('=== 快速添加 PRD 字段 ===\n');

function req(url: string, method: string, body?: any, token?: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      } as any,
    };
    
    const request = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        console.log(`[${method} ${res.statusCode}]`);
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          console.log('响应:', data.substring(0, 200));
          reject(new Error('解析失败'));
        }
      });
    });
    
    request.on('error', reject);
    if (body) request.write(JSON.stringify(body));
    request.end();
  });
}

async function main() {
  // 获取 Token
  const tokenResult: any = await req(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    { app_id: process.env.FEISHU_APP_ID, app_secret: process.env.FEISHU_APP_SECRET }
  );
  
  const token = tokenResult.tenant_access_token;
  console.log('✅ Token 获取成功\n');
  
  const appToken = process.env.FEISHU_BITABLE_TOKEN!;
  const tableId = process.env.FEISHU_TABLE_ID!;
  
  console.log(`表格：${appToken} / ${tableId}\n`);
  
  // 1. 获取现有字段
  console.log('1. 获取现有字段...');
  const fieldsResult: any = await req(
    `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`,
    'GET',
    undefined,
    token
  );
  
  const existingFields = fieldsResult.data?.items || [];
  console.log(`   现有 ${existingFields.length} 个字段:`);
  existingFields.forEach((f: any) => {
    console.log(`   - ${f.field_name} (${f.type})`);
  });
  
  // 2. 添加 PRD 字段
  console.log('\n2. 添加 PRD 字段...\n');
  
  const prdFields = [
    '姓名', '联系电话', '投递邮箱', '应聘岗位', '自我介绍',
    '性别', '年龄', '现居地', '最高学历', '毕业院校',
    '专业', '工作年限', '当前公司', '当前职位', '期望薪资',
    '到岗时间', '技能特长', '简历附件', '投递时间',
    '邮件主题', '处理状态', '备注'
  ];
  
  const addedFields = [];
  
  for (const fieldName of prdFields) {
    // 检查是否已存在
    if (existingFields.some((f: any) => f.field_name === fieldName)) {
      console.log(`   ⏭️  跳过：${fieldName} (已存在)`);
      continue;
    }
    
    console.log(`   添加：${fieldName}...`);
    
    try {
      const result: any = await req(
        `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`,
        'POST',
        { field_name: fieldName, field_type: 1 },  // 1 = 文本
        token
      );
      
      if (result.code === 0) {
        console.log(`      ✅ 成功`);
        addedFields.push(fieldName);
      } else {
        console.log(`      ❌ 失败：${result.msg}`);
      }
    } catch (error: any) {
      console.log(`      ❌ 错误：${error.message}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  // 3. 总结
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`成功添加 ${addedFields.length} 个字段:`);
  if (addedFields.length > 0) {
    console.log(addedFields.join(', '));
  }
  console.log(`\n表格 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
}

main().catch(console.error);
