#!/usr/bin/env node
/**
 * 将 Mock 简历数据写入指定的飞书多维表格
 * 
 * 使用方式：
 *   node write-mock-to-bitable.js --token=DQM2bgAKGagm8IsEqZrcfI4tnHh --tableId=tbl1BraGdrws4Y47
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env 文件
function loadEnv() {
  const envPath = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    envContent.split('\n').forEach(line => {
      const match = line.match(/^([^#][^=]+)=(.*)$/);
      if (match) {
        process.env[match[1].trim()] = match[2].trim();
      }
    });
  }
}

// HTTP 请求封装
function request(url, method, body, token) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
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

// 获取 Token
async function getTenantAccessToken() {
  const result = await request(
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

// 加载 Mock 数据
function loadMockResumes() {
  const mockDir = path.resolve(__dirname, '../../../mock/resumes');
  const resumes = [];
  
  if (fs.existsSync(mockDir)) {
    const files = fs.readdirSync(mockDir).filter(f => f.endsWith('.json'));
    files.forEach(file => {
      const filePath = path.join(mockDir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content);
      resumes.push(data);
    });
  }
  
  return resumes;
}

// 计算工作年限
function calculateWorkYears(experiences) {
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

// 转换简历数据为飞书字段格式
function convertResumeToFields(resume) {
  const fields = {};
  const candidate = resume.candidate_info || resume;
  const emailInfo = resume.email_info || {};
  
  // 基本信息
  fields['姓名'] = candidate.name;
  fields['性别'] = candidate.gender;
  fields['年龄'] = parseInt(candidate.age) || 0;
  fields['投递邮箱'] = candidate.email;
  fields['联系电话'] = candidate.phone;
  fields['现居地'] = candidate.location;
  fields['应聘岗位'] = candidate.position;
  fields['自我介绍'] = candidate.self_introduction;
  
  // 教育背景
  if (candidate.education && candidate.education.length > 0) {
    const edu = candidate.education[0];
    fields['最高学历'] = edu.degree;
    fields['毕业院校'] = edu.school;
    fields['专业'] = edu.major;
  }
  
  // 工作经历
  if (candidate.work_experience && candidate.work_experience.length > 0) {
    const work = candidate.work_experience[0];
    fields['工作年限'] = calculateWorkYears(candidate.work_experience);
    fields['当前公司'] = work.company;
    fields['当前职位'] = work.position;
  }
  
  // 其他字段
  fields['期望薪资'] = candidate.expected_salary;
  fields['技能特长'] = candidate.skills;
  
  // 日期字段（Unix 时间戳）
  if (candidate.available_date) {
    fields['到岗时间'] = Math.floor(new Date(candidate.available_date).getTime() / 1000);
  }
  
  // 邮件信息
  fields['邮件主题'] = emailInfo.subject;
  fields['处理状态'] = '待处理';
  fields['备注'] = emailInfo.from ? `来自 ${emailInfo.from} 的简历投递` : '';
  
  // 过滤空值
  Object.keys(fields).forEach(key => {
    if (fields[key] === null || fields[key] === undefined || fields[key] === '') {
      delete fields[key];
    }
  });
  
  return fields;
}

// 写入记录
async function writeRecord(token, appToken, tableId, fields) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  
  const result = await request(url, 'POST', { fields }, token);
  
  if (result.data?.code === 0) {
    return {
      success: true,
      record_id: result.data.data?.record?.record_id
    };
  } else {
    return {
      success: false,
      error: result.data?.msg
    };
  }
}

// 主函数
async function main() {
  loadEnv();
  
  // 解析命令行参数
  const args = process.argv.slice(2);
  let appToken = process.env.FEISHU_BITABLE_TOKEN;
  let tableId = process.env.FEISHU_TABLE_ID;
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      if (match[1] === 'token') appToken = match[2];
      if (match[1] === 'tableId') tableId = match[2];
    }
  });
  
  if (!appToken || !tableId) {
    console.error('❌ 缺少必要参数');
    console.error('使用方式：node write-mock-to-bitable.js --token=xxx --tableId=xxx');
    process.exit(1);
  }
  
  console.log('=== 写入 Mock 简历数据到飞书多维表格 ===\n');
  console.log(`目标表格:`);
  console.log(`  App Token: ${appToken}`);
  console.log(`  Table ID: ${tableId}`);
  console.log(`  URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
  
  // 加载 Mock 数据
  console.log('1. 加载 Mock 数据...');
  const resumes = loadMockResumes();
  
  if (resumes.length === 0) {
    console.log('   ❌ 未找到 Mock 数据文件');
    process.exit(1);
  }
  
  console.log(`   ✅ 加载 ${resumes.length} 份简历\n`);
  
  resumes.forEach(r => {
    const name = r.candidate_info?.name || r.name;
    const position = r.candidate_info?.position || r.position;
    console.log(`   - ${name} - ${position}`);
  });
  console.log('');
  
  // 获取 Token
  console.log('2. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 写入记录
  console.log('3. 写入数据...\n');
  
  const results = [];
  
  for (const resume of resumes) {
    const candidate = resume.candidate_info || resume;
    const fields = convertResumeToFields(resume);
    
    console.log(`   写入：${candidate.name} - ${candidate.position}...`);
    console.log(`   字段：${Object.keys(fields).length} 个`);
    
    const result = await writeRecord(token, appToken, tableId, fields);
    
    if (result.success) {
      console.log(`      ✅ 成功 (ID: ${result.record_id})\n`);
    } else {
      console.log(`      ❌ 失败：${result.error}\n`);
    }
    
    results.push({
      name: candidate.name,
      position: candidate.position,
      ...result
    });
    
    // 避免触发频控
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  // 总结
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 写入完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`总计：${resumes.length} 份`);
  console.log(`成功：${successCount} 份`);
  console.log(`失败：${failCount} 份\n`);
  
  if (successCount > 0) {
    console.log('✅ 数据已成功写入你的多维表格！');
    console.log(`\n查看数据：https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
  }
  
  return {
    success: failCount === 0,
    total: resumes.length,
    written: successCount,
    failed: failCount,
    details: results
  };
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
