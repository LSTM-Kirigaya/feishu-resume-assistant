#!/usr/bin/env node
/**
 * Skill 2: 批量写入记录到飞书多维表格
 * 
 * 使用方式：
 *   node write-records.js --data=./data.json
 *   node write-records.js --dataType=resume
 * 
 * 环境变量：
 *   FEISHU_APP_ID
 *   FEISHU_APP_SECRET
 *   FEISHU_BITABLE_TOKEN
 *   FEISHU_TABLE_ID
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// 加载 .env 文件
function loadEnv() {
  const envPath = path.resolve(__dirname, '../../../.env');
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
  fields['到岗时间'] = candidate.available_date ? 
    Math.floor(new Date(candidate.available_date).getTime() / 1000) : null;
  fields['技能特长'] = candidate.skills;
  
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

// 写入单条记录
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
async function writeRecords(options = {}) {
  loadEnv();
  
  const appToken = options.appToken || process.env.FEISHU_BITABLE_TOKEN;
  const tableId = options.tableId || process.env.FEISHU_TABLE_ID;
  const records = options.records || [];
  const dataType = options.dataType || 'custom';
  
  if (!appToken || !tableId) {
    console.error('❌ 缺少必要参数：appToken 和 tableId');
    process.exit(1);
  }
  
  if (records.length === 0) {
    console.error('❌ 没有数据可写入');
    process.exit(1);
  }
  
  console.log('=== 批量写入记录到飞书多维表格 ===\n');
  console.log(`表格：${appToken} / ${tableId}`);
  console.log(`数据量：${records.length} 条\n`);
  
  // 获取 Token
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 写入记录
  console.log('2. 写入记录...\n');
  
  const results = [];
  
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    let fields;
    
    // 根据数据类型转换
    if (dataType === 'resume') {
      fields = convertResumeToFields(record);
    } else {
      fields = record;
    }
    
    const name = record.candidate_info?.name || record.name || `记录${i + 1}`;
    console.log(`   写入：${name}...`);
    
    const result = await writeRecord(token, appToken, tableId, fields);
    
    if (result.success) {
      console.log(`      ✅ 成功 (ID: ${result.record_id})`);
    } else {
      console.log(`      ❌ 失败：${result.error}`);
    }
    
    results.push({
      name,
      ...result
    });
    
    // 避免触发频控
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 总结
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 写入完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`总计：${records.length} 条`);
  console.log(`成功：${successCount} 条`);
  console.log(`失败：${failCount} 条\n`);
  
  return {
    success: failCount === 0,
    written: successCount,
    failed: failCount,
    records: results
  };
}

// CLI 入口
if (require.main === module) {
  // 解析命令行参数
  const args = process.argv.slice(2);
  const options = {};
  let dataFile = null;
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      if (match[1] === 'data') {
        dataFile = match[2];
      } else {
        options[match[1]] = match[2];
      }
    }
  });
  
  // 加载数据文件
  if (dataFile) {
    const dataPath = path.resolve(dataFile);
    if (fs.existsSync(dataPath)) {
      const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
      options.records = data.records || data;
    } else {
      console.error(`❌ 数据文件不存在：${dataPath}`);
      process.exit(1);
    }
  }
  
  writeRecords(options)
    .then(result => {
      console.log('执行完成:', JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ 执行失败:', error.message);
      process.exit(1);
    });
}

module.exports = { writeRecords, convertResumeToFields };
