/**
 * 根据 PRD 批量创建多维表格字段
 * 使用正确的飞书 API 格式
 * 
 * 运行：npx ts-node tests/create-prd-fields-api.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

// 加载 .env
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

console.log('=== 批量创建 PRD 字段 ===\n');

interface FieldConfig {
  field_name: string;
  type: number;
  description?: string;
}

// PRD 定义的字段配置
// 字段类型：1=多行文本，2=数字，3=单选，4=多选，5=日期，6=复选框，7=人员，8=超链接，9=附件，13=双向关联，14=创建时间，15=最后更新时间，16=创建人，17=修改人
const PRD_FIELDS: FieldConfig[] = [
  { field_name: '姓名', type: 1, description: '求职者姓名（主字段）' },
  { field_name: '联系电话', type: 1, description: '手机号码' },
  { field_name: '投递邮箱', type: 1, description: '邮箱地址' },
  { field_name: '应聘岗位', type: 1, description: '意向职位' },
  { field_name: '自我介绍', type: 1, description: '求职信/自我描述' },
  { field_name: '性别', type: 3, description: '单选：男/女/未知' },
  { field_name: '年龄', type: 2, description: '数字' },
  { field_name: '现居地', type: 1, description: '当前居住城市' },
  { field_name: '最高学历', type: 3, description: '单选：高中/中专/大专/本科/硕士/博士' },
  { field_name: '毕业院校', type: 1, description: '学校名称' },
  { field_name: '专业', type: 1, description: '所学专业' },
  { field_name: '工作年限', type: 2, description: '工作年数' },
  { field_name: '当前公司', type: 1, description: '目前就职公司' },
  { field_name: '当前职位', type: 1, description: '目前职位' },
  { field_name: '期望薪资', type: 1, description: '期望薪资范围' },
  { field_name: '到岗时间', type: 5, description: '日期' },
  { field_name: '技能特长', type: 1, description: '专业技能' },
  { field_name: '简历附件', type: 9, description: 'PDF 简历文件' },
  { field_name: '投递时间', type: 15, description: '最后更新时间' },
  { field_name: '邮件主题', type: 1, description: '原始邮件主题' },
  { field_name: '处理状态', type: 3, description: '单选：待处理/已查看/已联系/已录用/已淘汰' },
  { field_name: '备注', type: 1, description: 'HR 手动填写备注' },
];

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
          reject(new Error(`解析失败：${data}`));
        }
      });
    });
    
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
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

async function createField(token: string, appToken: string, tableId: string, field: FieldConfig): Promise<{ success: boolean; field_id?: string; error?: string }> {
  // 正确的 API URL 包含 /open-apis/
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  const body = {
    field_name: field.field_name,
    type: field.type,
  };
  
  console.log(`   创建：${field.field_name} (${field.type})...`);
  
  try {
    const result: any = await request(url, 'POST', body, token);
    
    if (result.data?.code === 0) {
      const fieldId = result.data.data?.field?.field_id;
      console.log(`      ✅ 成功 (ID: ${fieldId})`);
      return { success: true, field_id: fieldId };
    } else {
      console.log(`      ❌ 失败：${result.data?.msg}`);
      return { success: false, error: result.data?.msg };
    }
  } catch (error: any) {
    console.log(`      ❌ 错误：${error.message}`);
    return { success: false, error: error.message };
  }
}

async function main() {
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  const appToken = process.env.FEISHU_BITABLE_TOKEN!;
  const tableId = process.env.FEISHU_TABLE_ID!;
  
  console.log(`表格：${appToken} / ${tableId}\n`);
  
  // 先获取现有字段（注意：获取字段 API 使用 /open-apis/ 路径）
  console.log('2. 获取现有字段...');
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  const existingFields = fieldsResult.data?.data?.items || [];
  console.log(`   现有 ${existingFields.length} 个字段:`);
  existingFields.forEach((f: any) => {
    console.log(`   - ${f.field_name} (类型：${f.type})`);
  });
  
  // 创建字段
  console.log('\n3. 批量创建 PRD 字段...\n');
  
  const results = [];
  
  for (const field of PRD_FIELDS) {
    // 检查是否已存在
    if (existingFields.some((f: any) => f.field_name === field.field_name)) {
      console.log(`   ⏭️  跳过：${field.field_name} (已存在)`);
      continue;
    }
    
    const result = await createField(token, appToken, tableId, field);
    results.push({ name: field.field_name, ...result });
    
    // 避免触发频控（10 QPS）
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 总结
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  const skipCount = PRD_FIELDS.length - successCount - failCount;
  
  console.log(`\n   总计：${PRD_FIELDS.length} 个字段`);
  console.log(`   成功：${successCount} 个`);
  console.log(`   失败：${failCount} 个`);
  console.log(`   跳过：${skipCount} 个（已存在）\n`);
  
  if (failCount > 0) {
    console.log('失败详情:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`   - ${r.name}: ${r.error}`);
    });
    console.log('');
  }
  
  console.log(`表格 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
  
  if (successCount > 0) {
    console.log('✅ 字段创建成功！现在可以运行 Mock 数据测试了：');
    console.log('   npx ts-node tests/test-write-mock-resumes.ts\n');
  }
}

main().catch(console.error);
