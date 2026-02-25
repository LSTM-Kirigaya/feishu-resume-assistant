#!/usr/bin/env node
/**
 * Skill 3: 简历筛选并写入飞书多维表格
 * 
 * 使用方式：
 *   node filter-resumes.js --source=mock
 *   node filter-resumes.js --file=./resumes.json
 *   node filter-resumes.js --source=mock --minExperience=5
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

// 筛选简历
function filterResume(resume, rules = {}) {
  const candidate = resume.candidate_info || resume;
  const result = {
    matched: true,
    reasons: []
  };
  
  // 工作年限筛选
  if (rules.minExperience) {
    const experience = calculateWorkYears(candidate.work_experience || []);
    if (experience < rules.minExperience) {
      result.matched = false;
      result.reasons.push(`工作年限 ${experience} 年 < 要求的 ${rules.minExperience} 年`);
    }
  }
  
  // 关键词匹配
  if (rules.keywords && rules.keywords.length > 0) {
    const skills = (candidate.skills || '').toLowerCase();
    const position = (candidate.position || '').toLowerCase();
    const introduction = (candidate.self_introduction || '').toLowerCase();
    const content = skills + position + introduction;
    
    const hasKeyword = rules.keywords.some(kw => 
      content.includes(kw.toLowerCase())
    );
    
    if (!hasKeyword) {
      result.matched = false;
      result.reasons.push(`不包含关键词：${rules.keywords.join(', ')}`);
    }
  }
  
  // 排除关键词
  if (rules.excludeKeywords && rules.excludeKeywords.length > 0) {
    const skills = (candidate.skills || '').toLowerCase();
    const introduction = (candidate.self_introduction || '').toLowerCase();
    const content = skills + introduction;
    
    const hasExcludeKeyword = rules.excludeKeywords.some(kw => 
      content.includes(kw.toLowerCase())
    );
    
    if (hasExcludeKeyword) {
      result.matched = false;
      result.reasons.push(`包含排除词：${rules.excludeKeywords.join(', ')}`);
    }
  }
  
  return result;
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
  if (candidate.available_date) {
    fields['到岗时间'] = Math.floor(new Date(candidate.available_date).getTime() / 1000);
  }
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

// 主函数
async function filterResumes(options = {}) {
  loadEnv();
  
  const appToken = options.appToken || process.env.FEISHU_BITABLE_TOKEN;
  const tableId = options.tableId || process.env.FEISHU_TABLE_ID;
  const source = options.source || 'mock';
  const dataFile = options.file;
  let records = options.records || [];
  const filterRules = options.filterRules || {};
  const dryRun = options.dryRun || false;
  
  if (!appToken || !tableId) {
    console.error('❌ 缺少必要参数：appToken 和 tableId');
    process.exit(1);
  }
  
  // 加载数据
  console.log('=== 简历筛选并写入飞书多维表格 ===\n');
  console.log('1. 加载简历数据...');
  
  if (source === 'mock') {
    records = loadMockResumes();
    console.log(`   ✅ 从 Mock 目录加载 ${records.length} 份简历\n`);
  } else if (dataFile) {
    const dataPath = path.resolve(dataFile);
    if (fs.existsSync(dataPath)) {
      const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
      records = data.records || data;
      console.log(`   ✅ 从文件加载 ${records.length} 份简历\n`);
    } else {
      console.error(`❌ 文件不存在：${dataPath}`);
      process.exit(1);
    }
  }
  
  if (records.length === 0) {
    console.error('❌ 没有简历数据');
    process.exit(1);
  }
  
  // 筛选简历
  console.log('2. 筛选简历...\n');
  
  if (Object.keys(filterRules).length > 0) {
    console.log(`   筛选规则:`);
    if (filterRules.minExperience) console.log(`   - 最少工作年限：${filterRules.minExperience} 年`);
    if (filterRules.keywords) console.log(`   - 关键词：${filterRules.keywords.join(', ')}`);
    if (filterRules.excludeKeywords) console.log(`   - 排除词：${filterRules.excludeKeywords.join(', ')}`);
    console.log('');
  }
  
  const filteredResumes = [];
  
  records.forEach(resume => {
    const candidate = resume.candidate_info || resume;
    const filterResult = filterResume(resume, filterRules);
    
    if (filterResult.matched) {
      filteredResumes.push(resume);
      console.log(`   ✅ ${candidate.name} - ${candidate.position} - 通过筛选`);
    } else {
      console.log(`   ❌ ${candidate.name} - ${candidate.position} - ${filterResult.reasons.join('; ')}`);
    }
  });
  
  console.log(`\n   通过筛选：${filteredResumes.length}/${records.length}\n`);
  
  if (filteredResumes.length === 0) {
    console.log('⚠️  没有简历通过筛选');
    return {
      success: true,
      total: records.length,
      filtered: 0,
      written: 0
    };
  }
  
  // 写入多维表格
  if (dryRun) {
    console.log('⚠️  预览模式：不实际写入数据\n');
    return {
      success: true,
      total: records.length,
      filtered: filteredResumes.length,
      written: 0,
      dryRun: true
    };
  }
  
  console.log('3. 写入飞书多维表格...\n');
  console.log(`表格：${appToken} / ${tableId}\n`);
  
  // 获取 Token
  console.log('   获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 写入记录
  const results = [];
  
  for (const resume of filteredResumes) {
    const candidate = resume.candidate_info || resume;
    const fields = convertResumeToFields(resume);
    
    console.log(`   写入：${candidate.name} - ${candidate.position}...`);
    
    const result = await writeRecord(token, appToken, tableId, fields);
    
    if (result.success) {
      console.log(`      ✅ 成功 (ID: ${result.record_id})`);
    } else {
      console.log(`      ❌ 失败：${result.error}`);
    }
    
    results.push({
      name: candidate.name,
      position: candidate.position,
      ...result
    });
    
    // 避免触发频控
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 总结
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 处理完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`总简历数：${records.length}`);
  console.log(`通过筛选：${filteredResumes.length}`);
  console.log(`写入成功：${successCount}`);
  console.log(`写入失败：${failCount}\n`);
  
  return {
    success: failCount === 0,
    total: records.length,
    filtered: filteredResumes.length,
    written: successCount,
    failed: failCount,
    details: results
  };
}

// CLI 入口
if (require.main === module) {
  // 解析命令行参数
  const args = process.argv.slice(2);
  const options = {};
  const filterRules = {};
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      const key = match[1];
      const value = match[2];
      
      if (key === 'minExperience') {
        filterRules.minExperience = parseInt(value);
      } else if (key === 'keywords') {
        filterRules.keywords = value.split(',').map(k => k.trim());
      } else if (key === 'excludeKeywords') {
        filterRules.excludeKeywords = value.split(',').map(k => k.trim());
      } else {
        options[key] = value;
      }
    }
  });
  
  if (Object.keys(filterRules).length > 0) {
    options.filterRules = filterRules;
  }
  
  filterResumes(options)
    .then(result => {
      console.log('执行完成:', JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ 执行失败:', error.message);
      console.error(error.stack);
      process.exit(1);
    });
}

module.exports = { filterResumes, filterResume, convertResumeToFields };
