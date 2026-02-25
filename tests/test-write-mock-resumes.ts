/**
 * 测试：将 Mock 简历数据写入飞书多维表格
 * 
 * 运行：npx ts-node tests/test-write-mock-resumes.ts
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

console.log('=== 测试：Mock 简历数据写入飞书多维表格 ===\n');

interface ResumeData {
  id: string;
  email_info: {
    subject: string;
    from: string;
    received_time: string;
  };
  candidate_info: {
    name: string;
    gender: string;
    age: string;
    email: string;
    phone: string;
    location: string;
    position: string;
    self_introduction: string;
    education: Array<{ school: string; major: string; degree: string }>;
    work_experience: Array<{ company: string; position: string; description: string }>;
    skills: string;
    expected_salary: string;
    available_date: string;
  };
  attachments: Array<{ filename: string; local_path: string }>;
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

function convertToFeishuFields(resume: ResumeData): Record<string, any> {
  const fields: Record<string, any> = {};
  
  // 从 candidate_info 映射字段
  fields['姓名'] = resume.candidate_info.name;
  fields['性别'] = resume.candidate_info.gender;
  fields['年龄'] = parseInt(resume.candidate_info.age) || 0;  // 数字类型
  fields['投递邮箱'] = resume.candidate_info.email;
  fields['联系电话'] = resume.candidate_info.phone;
  fields['现居地'] = resume.candidate_info.location;
  fields['应聘岗位'] = resume.candidate_info.position;
  fields['自我介绍'] = resume.candidate_info.self_introduction;
  
  // 教育背景（取最高学历）
  if (resume.candidate_info.education && resume.candidate_info.education.length > 0) {
    const edu = resume.candidate_info.education[0];
    fields['最高学历'] = edu.degree;
    fields['毕业院校'] = edu.school;
    fields['专业'] = edu.major;
  }
  
  // 工作经历（取最近一份）
  if (resume.candidate_info.work_experience && resume.candidate_info.work_experience.length > 0) {
    const work = resume.candidate_info.work_experience[0];
    fields['工作年限'] = calculateWorkYears(resume.candidate_info.work_experience);  // 数字类型
    fields['当前公司'] = work.company;
    fields['当前职位'] = work.position;
  }
  
  // 其他字段
  fields['期望薪资'] = resume.candidate_info.expected_salary;
  fields['到岗时间'] = Math.floor(new Date(resume.candidate_info.available_date).getTime() / 1000);  // Unix 时间戳
  fields['技能特长'] = resume.candidate_info.skills;
  
  // 邮件信息（跳过投递时间，因为字段类型问题）
  fields['邮件主题'] = resume.email_info.subject;
  // fields['投递时间'] = Math.floor(new Date(resume.email_info.received_time).getTime() / 1000);  // 跳过
  
  // 默认状态
  fields['处理状态'] = '待处理';
  
  // 备注
  fields['备注'] = `来自 ${resume.email_info.from} 的简历投递`;
  
  return fields;
}

function calculateWorkYears(experiences: Array<{ start_date?: string; end_date?: string; company?: string; position?: string }>): number {
  let totalMonths = 0;
  experiences.forEach(exp => {
    if (exp.start_date && exp.end_date) {
      const start = new Date(exp.start_date);
      const end = new Date(exp.end_date);
      const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
      totalMonths += Math.max(0, months);
    }
  });
  return Math.round(totalMonths / 12);
}

async function writeResumeToBitable(token: string, resume: ResumeData): Promise<{ success: boolean; recordId?: string; error?: string }> {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  const fields = convertToFeishuFields(resume);
  
  console.log(`\n写入简历：${resume.candidate_info.name} - ${resume.candidate_info.position}`);
  console.log('字段映射:');
  Object.entries(fields).forEach(([key, value]) => {
    if (value) {
      console.log(`   ${key}: ${String(value).substring(0, 50)}${String(value).length > 50 ? '...' : ''}`);
    }
  });
  
  const result: any = await request(url, 'POST', { fields }, token);
  
  if (result.data?.code === 0) {
    const recordId = result.data.data?.record?.record_id;
    console.log(`✅ 写入成功！记录 ID: ${recordId}`);
    return { success: true, recordId };
  } else {
    console.log(`❌ 写入失败：${result.data?.msg}`);
    if (result.data?.error?.message) {
      console.log(`   详情：${result.data.error.message}`);
    }
    return { success: false, error: result.data?.msg };
  }
}

async function readAndDisplayRecords(token: string) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('读取表格记录...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records?page_size=10`;
  
  const result: any = await request(url, 'GET', undefined, token);
  
  if (result.data?.code === 0) {
    const records = result.data.data?.items || [];
    const total = result.data.data?.total || records.length;
    
    console.log(`表格共有 ${total} 条记录\n`);
    
    if (records.length > 0) {
      console.log('最新记录:');
      console.log('┌────┬──────────┬────────────┬─────────────────┬────────────┬──────────┬────────┐');
      console.log('│序号 │ 姓名     │ 应聘岗位   │ 投递邮箱         │ 处理状态   │ 期望薪资 │ 年龄   │');
      console.log('├────┼──────────┼────────────┼─────────────────┼────────────┼──────────┼────────┤');
      
      records.slice(0, 5).forEach((record: any, index: number) => {
        const fields = record.fields || {};
        const num = String(index + 1).padStart(2);
        const name = String(fields['姓名'] || '-').padEnd(8);
        const position = String(fields['应聘岗位'] || '-').padEnd(10);
        const email = String(fields['投递邮箱'] || '-').padEnd(15);
        const status = String(fields['处理状态'] || '-').padEnd(8);
        const salary = String(fields['期望薪资'] || '-').padEnd(8);
        const age = String(fields['年龄'] || '-').padEnd(6);
        
        console.log(`│ ${num} │ ${name} │ ${position} │ ${email} │ ${status} │ ${salary} │ ${age} │`);
      });
      
      console.log('└────┴──────────┴────────────┴─────────────────┴────────────┴──────────┴────────┘\n');
    }
    
    return records;
  } else {
    console.log('❌ 读取失败:', result.data?.msg);
    return [];
  }
}

async function main() {
  console.log('1. 加载 Mock 数据...\n');
  
  const mockDir = path.resolve(__dirname, '../mock/resumes');
  const mockFiles = fs.readdirSync(mockDir).filter(f => f.endsWith('.json'));
  
  if (mockFiles.length === 0) {
    console.log('❌ 未找到 Mock 数据文件');
    console.log(`   目录：${mockDir}`);
    return;
  }
  
  const resumes: ResumeData[] = [];
  mockFiles.forEach(file => {
    const filePath = path.join(mockDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);
    resumes.push(data);
    console.log(`   ✅ 加载：${file} - ${data.candidate_info.name}`);
  });
  
  console.log(`\n共加载 ${resumes.length} 份简历\n`);
  
  // 获取 Token
  console.log('2. 获取飞书 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 检查表格字段
  console.log('3. 检查表格字段...');
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  const existingFields = fieldsResult.data?.data?.items || [];
  console.log(`   现有 ${existingFields.length} 个字段:`);
  existingFields.forEach((f: any) => {
    console.log(`   - ${f.field_name} (${f.type})`);
  });
  
  if (existingFields.length < 5) {
    console.log('\n⚠️  警告：表格字段较少，可能影响写入测试');
    console.log('   请先在飞书界面添加 PRD 定义的字段\n');
  }
  
  // 写入简历
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('4. 写入简历数据到多维表格\n');
  
  const results = [];
  for (const resume of resumes) {
    const result = await writeResumeToBitable(token, resume);
    results.push({ name: resume.candidate_info.name, ...result });
    await new Promise(resolve => setTimeout(resolve, 500)); // 避免限流
  }
  
  // 读取并展示
  await readAndDisplayRecords(token);
  
  // 总结
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 测试总结');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log(`\n   成功：${successCount} 份`);
  console.log(`   失败：${failCount} 份\n`);
  
  if (failCount > 0) {
    console.log('失败详情:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`   - ${r.name}: ${r.error}`);
    });
    console.log('\n⚠️  如果失败是因为字段不存在，请先在飞书界面添加对应字段');
  }
  
  console.log(`\n表格 URL: https://bcnkfk6ai293.feishu.cn/base/${process.env.FEISHU_BITABLE_TOKEN}?table=${process.env.FEISHU_TABLE_ID}\n`);
}

main().catch(console.error);
