/**
 * 模拟真实简历数据写入测试
 * 
 * 运行：npx ts-node tests/write-resume-data.ts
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

console.log('=== 模拟简历数据写入测试 ===\n');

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

async function writeResumeData(token: string) {
  console.log('1. 准备模拟简历数据...\n');
  
  // 模拟简历数据
  const mockResumes = [
    {
      '姓名': '张三',
      '联系电话': '13800138000',
      '投递邮箱': 'zhangsan@example.com',
      '应聘岗位': '前端工程师',
      '自我介绍': '5 年前端开发经验，熟悉 React、Vue 框架，有良好的团队协作能力',
      '性别': '男',
      '年龄': '28',
      '最高学历': '本科',
      '毕业院校': '北京大学',
      '专业': '计算机科学与技术',
      '工作年限': '5',
      '当前公司': '某某科技公司',
      '当前职位': '高级前端工程师',
      '期望薪资': '25-35k',
      '到岗时间': '2026-03-15',
      '技能特长': 'React, Vue, TypeScript, Node.js',
      '投递时间': new Date().toISOString(),
      '邮件主题': '应聘前端工程师 - 张三 - 5 年经验',
      '处理状态': '待处理',
    },
    {
      '姓名': '李四',
      '联系电话': '13900139000',
      '投递邮箱': 'lisi@example.com',
      '应聘岗位': '后端工程师',
      '自我介绍': '8 年 Java 开发经验，精通 Spring Boot、微服务架构',
      '性别': '男',
      '年龄': '32',
      '最高学历': '硕士',
      '毕业院校': '清华大学',
      '专业': '软件工程',
      '工作年限': '8',
      '当前公司': '某互联网大厂',
      '当前职位': '技术专家',
      '期望薪资': '40-50k',
      '到岗时间': '2026-04-01',
      '技能特长': 'Java, Spring Boot, MySQL, Redis, Kubernetes',
      '投递时间': new Date().toISOString(),
      '邮件主题': '应聘后端工程师 - 李四 - 8 年经验',
      '处理状态': '待处理',
    },
    {
      '姓名': '王五',
      '联系电话': '13700137000',
      '投递邮箱': 'wangwu@example.com',
      '应聘岗位': '产品经理',
      '自我介绍': '6 年产品经验，主导过多个百万级用户产品',
      '性别': '女',
      '年龄': '29',
      '最高学历': '硕士',
      '毕业院校': '复旦大学',
      '专业': '工商管理',
      '工作年限': '6',
      '当前公司': '某创业公司',
      '当前职位': '产品总监',
      '期望薪资': '35-45k',
      '到岗时间': '2026-03-20',
      '技能特长': '产品设计，数据分析，团队管理',
      '投递时间': new Date().toISOString(),
      '邮件主题': '应聘产品经理 - 王五 - 6 年经验',
      '处理状态': '待处理',
    },
  ];
  
  mockResumes.forEach((resume, index) => {
    console.log(`   ${index + 1}. ${resume['姓名']} - ${resume['应聘岗位']} - ${resume['期望薪资']}`);
  });
  
  console.log('\n2. 写入多维表格...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  const createdRecords = [];
  
  for (const resume of mockResumes) {
    const result: any = await request(url, 'POST', { fields: resume }, token);
    
    if (result.data?.code === 0) {
      const recordId = result.data.data?.record?.record_id;
      console.log(`   ✅ ${resume['姓名']} - 写入成功 (ID: ${recordId})`);
      createdRecords.push(recordId);
    } else {
      console.log(`   ❌ ${resume['姓名']} - 写入失败：${result.data?.msg}`);
    }
    
    // 避免 API 限流
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  return createdRecords;
}

async function readRecords(token: string) {
  console.log('\n3. 读取表格记录...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records?page_size=5`;
  
  const result: any = await request(url, 'GET', undefined, token);
  
  if (result.data?.code === 0) {
    const records = result.data.data?.items || [];
    console.log(`   当前表格共有 ${result.data.data?.total || records.length} 条记录\n`);
    
    console.log('   最新 5 条记录:');
    console.log('   ┌────┬──────────┬────────────┬──────────────┬────────────┬──────────┐');
    console.log('   │ 序号 │ 姓名     │ 应聘岗位   │ 投递邮箱      │ 处理状态   │ 期望薪资 │');
    console.log('   ├────┼──────────┼────────────┼──────────────┼────────────┼──────────┤');
    
    records.forEach((record: any, index: number) => {
      const fields = record.fields || {};
      console.log(`   │ ${String(index + 1).padStart(2)} │ ${String(fields['姓名'] || '-').padEnd(8)} │ ${String(fields['应聘岗位'] || '-').padEnd(10)} │ ${String(fields['投递邮箱'] || '-').padEnd(12)} │ ${String(fields['处理状态'] || '-').padEnd(8)} │ ${String(fields['期望薪资'] || '-').padEnd(8)} │`);
    });
    
    console.log('   └────┴──────────┴────────────┴──────────────┴────────────┴──────────┘\n');
    
    return records;
  } else {
    console.log('   ❌ 读取失败:', result.data?.msg);
    return [];
  }
}

async function cleanupRecords(token: string, recordIds: string[]) {
  console.log('\n4. 清理测试数据...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${process.env.FEISHU_BITABLE_TOKEN}/tables/${process.env.FEISHU_TABLE_ID}/records`;
  
  for (const recordId of recordIds) {
    const result: any = await request(`${url}/${recordId}`, 'DELETE', undefined, token);
    
    if (result.data?.code === 0) {
      console.log(`   ✅ 已删除记录：${recordId}`);
    } else {
      console.log(`   ⚠️  删除失败：${recordId}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const token = await getTenantAccessToken();
  console.log('✅ Token 获取成功\n');
  
  // 写入模拟数据
  const createdRecords = await writeResumeData(token);
  
  // 读取并展示
  await readRecords(token);
  
  // 询问是否清理
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('测试完成！');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`\n   成功写入 ${createdRecords.length} 条简历数据`);
  console.log('\n   是否删除测试数据？');
  console.log('   - 输入 "y" 删除测试数据');
  console.log('   - 输入其他或直接回车保留数据\n');
  console.log(`   多维表格 URL: https://bcnkfk6ai293.feishu.cn/base/${process.env.FEISHU_BITABLE_TOKEN}\n`);
}

main().catch(console.error);
