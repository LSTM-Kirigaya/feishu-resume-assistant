#!/usr/bin/env node
/**
 * Skill 5: 简历解析管线
 * 从 PDF 和邮件内容中提取结构化简历信息并写入飞书多维表格
 * 
 * 使用方式：
 *   node parse-resume.js --pdf=./resume.pdf --subject="应聘职位" --from="email@example.com"
 *   node parse-resume.js --pdf=./resume.pdf --email-content=./email.txt
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env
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

// PDF 解析
async function parsePdf(filePath) {
  const pdf = require('pdf-parse');
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdf(dataBuffer);
  return {
    text: data.text,
    pageCount: data.numpages,
  };
}

// HTTP 请求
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

// 调用大模型提取简历
async function extractResume(text, apiKey, model) {
  return new Promise((resolve, reject) => {
    const url = new URL('https://api.deepseek.com/v1/chat/completions');
    
    const body = JSON.stringify({
      model: model || 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content: `你是一个专业的简历解析助手。请从以下文本中提取求职者的简历信息。

要求：
1. 严格按照 JSON 格式返回数据
2. 如果某些信息不存在，留空或返回空数组
3. 不要添加任何额外说明，只返回 JSON 数据

返回的 JSON 包含以下字段：
- name: 姓名（必填）
- email: 邮箱
- phone: 电话
- location: 现居地
- position: 应聘岗位
- expectedSalary: 期望薪资
- availableDate: 到岗时间
- selfIntroduction: 自我介绍
- education: 教育背景数组（每项包含 school, degree, major, startDate, endDate）
- workExperience: 工作经历数组（每项包含 company, position, startDate, endDate, description）
- projectExperience: 项目经历数组（每项包含 name, role, startDate, endDate, description）
- skills: 技能特长
- summary: 个人总结`
        },
        {
          role: 'user',
          content: `请从以下简历文本中提取结构化信息：\n\n${text.substring(0, 8000)}`
        }
      ],
      temperature: 0.1,
      response_format: { type: 'json_object' },
    });

    const options = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Authorization': `Bearer ${apiKey}`,
      },
      timeout: 30000,
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.choices?.[0]?.message?.content) {
            const content = JSON.parse(parsed.choices[0].message.content);
            resolve(content);
          } else {
            reject(new Error('AI 返回内容为空'));
          }
        } catch (e) {
          reject(new Error(`响应解析失败：${data}`));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('请求超时 (30s)'));
    });

    req.write(body);
    req.end();
  });
}

// 写入飞书
async function writeRecord(token, appToken, tableId, fields) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  const result = await request(url, 'POST', { fields }, token);
  
  if (result.data?.code === 0) {
    return result.data.data?.record?.record_id;
  } else {
    throw new Error(result.data?.msg || '写入失败');
  }
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('=== 简历解析管线 ===\n');
  
  // 解析参数
  const args = process.argv.slice(2);
  let pdfPath = null;
  let subject = '';
  let from = '';
  let body = '';
  
  args.forEach(arg => {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) {
      if (match[1] === 'pdf') pdfPath = match[2];
      if (match[1] === 'subject') subject = match[2];
      if (match[1] === 'from') from = match[2];
      if (match[1] === 'body') body = match[2];
      if (match[1] === 'email-content') {
        body = fs.readFileSync(match[2], 'utf-8');
      }
    }
  });
  
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    console.error('❌ PDF 文件不存在或未指定');
    console.error('使用方式：node parse-resume.js --pdf=./resume.pdf --subject="应聘" --from="email@example.com"');
    process.exit(1);
  }
  
  console.log(`PDF: ${pdfPath}`);
  console.log(`主题：${subject}`);
  console.log(`发件人：${from}\n`);
  
  // 1. 解析 PDF
  console.log('1. 解析 PDF...');
  const pdfResult = await parsePdf(pdfPath);
  console.log(`   ✅ ${pdfResult.pageCount} 页，${pdfResult.text.length} 字符\n`);
  
  // 2. 提取简历信息
  console.log('2. 提取简历信息...');
  const resume = await extractResume(
    pdfResult.text,
    process.env.LLM_API_KEY,
    process.env.LLM_MODEL_NAME
  );
  console.log(`   ✅ ${resume.name} - ${resume.position || '未指定岗位'}\n`);
  
  // 3. 写入飞书
  const appToken = process.env.FEISHU_BITABLE_TOKEN;
  const tableId = process.env.FEISHU_TABLE_ID;
  
  if (appToken && tableId) {
    console.log('3. 写入飞书多维表格...');
    
    const token = await getTenantAccessToken();
    
    // 转换字段
    const fields = {
      '姓名': resume.name,
      '投递邮箱': resume.email || from,
      '联系电话': resume.phone || '',
      '应聘岗位': resume.position || subject.replace(/应聘/g, '').trim() || '未指定',
      '自我介绍': resume.selfIntroduction || '',
      '最高学历': resume.education?.[0]?.degree || '',
      '毕业院校': resume.education?.[0]?.school || '',
      '专业': resume.education?.[0]?.major || '',
      '工作年限': calculateWorkYears(resume.workExperience || []),
      '当前公司': resume.workExperience?.[0]?.company || '',
      '当前职位': resume.workExperience?.[0]?.position || '',
      '期望薪资': resume.expectedSalary || '',
      '技能特长': resume.skills || '',
      '邮件主题': subject,
      '处理状态': '待处理',
      '备注': from ? `来自 ${from} 的简历投递` : '',
      '投递时间': Math.floor(Date.now() / 1000),
    };
    
    // 过滤空值
    Object.keys(fields).forEach(key => {
      if (!fields[key]) delete fields[key];
    });
    
    const recordId = await writeRecord(token, appToken, tableId, fields);
    console.log(`   ✅ 记录 ID: ${recordId}\n`);
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ 简历解析完成！');
    console.log(`查看数据：https://bcnkfk6ai293.feishu.cn/base/${appToken}?table=${tableId}\n`);
  } else {
    console.log('⚠️  飞书配置缺失，跳过写入\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ 简历解析完成！');
    console.log('请配置 FEISHU_BITABLE_TOKEN 和 FEISHU_TABLE_ID 以写入飞书\n');
  }
  
  // 保存结果
  const outputPath = path.resolve(__dirname, '../../mock/real_resumes/parsed_result.json');
  fs.writeFileSync(outputPath, JSON.stringify({ resume, email: { subject, from, body } }, null, 2));
  console.log(`📄 结构化数据已保存：${outputPath}\n`);
}

function calculateWorkYears(experiences) {
  let totalMonths = 0;
  (experiences || []).forEach(exp => {
    if (exp.startDate && exp.endDate) {
      const start = new Date(exp.startDate.replace(/年/g, '-').replace(/月/g, ''));
      const end = new Date(exp.endDate.replace(/年/g, '-').replace(/月/g, ''));
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
        totalMonths += Math.max(0, months);
      }
    }
  });
  return Math.round(totalMonths / 12);
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
