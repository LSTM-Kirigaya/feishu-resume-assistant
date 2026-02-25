#!/usr/bin/env node
/**
 * 创建岗位管理母表格
 * 
 * 使用方式：
 *   node create-job-master-bitable.js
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

// 创建多维表格
async function createBitable(token, name) {
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps';
  const result = await request(url, 'POST', { name }, token);
  
  if (result.data?.code === 0) {
    return {
      appToken: result.data.data?.app?.app_token,
      tableId: result.data.data?.app?.default_table_id,
    };
  } else {
    throw new Error(`创建失败：${result.data?.msg}`);
  }
}

// 创建字段
async function createField(token, appToken, tableId, fieldName, fieldType, options) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  const body = {
    field_name: fieldName,
    field_type: fieldType,
  };
  
  if (options) {
    body.single_select = options;
  }
  
  const result = await request(url, 'POST', body, token);
  return result.data;
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('=== 创建岗位管理母表格 ===\n');
  
  // 获取 Token
  console.log('1. 获取 Token...');
  const token = await getTenantAccessToken();
  console.log('   ✅ Token 获取成功\n');
  
  // 创建表格
  console.log('2. 创建岗位管理母表格...');
  const bitableName = `岗位管理母表格-${new Date().toISOString().slice(0, 10)}`;
  const bitable = await createBitable(token, bitableName);
  console.log(`   ✅ 创建成功`);
  console.log(`   App Token: ${bitable.appToken}`);
  console.log(`   Table ID: ${bitable.tableId}`);
  console.log(`   URL: https://bcnkfk6ai293.feishu.cn/base/${bitable.appToken}\n`);
  
  // 创建字段
  console.log('3. 创建字段...\n');
  
  const fields = [
    { name: '岗位名称', type: 1 },
    { name: '所属部门', type: 1 },
    { name: '岗位类型', type: 3, options: ['全职', '兼职', '实习', '外包'] },
    { name: '工作地点', type: 1 },
    { name: '薪资范围', type: 1 },
    { name: '岗位要求', type: 18 },
    { name: '岗位职责', type: 18 },
    { name: '招聘状态', type: 3, options: ['招聘中', '已关闭', '暂停'] },
    { name: '简历收集表格 Token', type: 1 },
    { name: '简历收集表格 ID', type: 1 },
    { name: '招聘人数', type: 2 },
    { name: '发布日期', type: 5 },
    { name: '截止日期', type: 5 },
    { name: '招聘负责人', type: 1 },
    { name: '负责人联系方式', type: 1 },
    { name: '备注', type: 18 },
  ];
  
  for (const field of fields) {
    console.log(`   创建：${field.name}...`);
    
    try {
      const result = await createField(token, bitable.appToken, bitable.tableId, field.name, field.type, field.options);
      
      if (result?.code === 0) {
        console.log(`      ✅ 成功`);
      } else {
        console.log(`      ❌ 失败：${result?.msg}`);
      }
    } catch (err) {
      console.log(`      ❌ 错误：${err.message}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 创建示例岗位
  console.log('\n4. 创建示例岗位...\n');
  
  const samplePositions = [
    {
      '岗位名称': '前端工程师',
      '所属部门': '技术部',
      '岗位类型': '全职',
      '工作地点': '北京',
      '薪资范围': '20-40k',
      '岗位要求': '3 年以上前端开发经验，熟悉 React/Vue',
      '岗位职责': '负责公司前端产品开发和维护',
      '招聘状态': '招聘中',
      '招聘人数': 2,
      '招聘负责人': '张三',
      '负责人联系方式': 'zhangsan@company.com',
    },
    {
      '岗位名称': '后端工程师',
      '所属部门': '技术部',
      '岗位类型': '全职',
      '工作地点': '上海',
      '薪资范围': '25-45k',
      '岗位要求': '3 年以上 Java/Go 开发经验',
      '岗位职责': '负责公司后端服务开发和优化',
      '招聘状态': '招聘中',
      '招聘人数': 3,
      '招聘负责人': '李四',
      '负责人联系方式': 'lisi@company.com',
    },
  ];
  
  const recordUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${bitable.appToken}/tables/${bitable.tableId}/records`;
  
  for (const position of samplePositions) {
    console.log(`   创建：${position['岗位名称']}...`);
    
    try {
      const result = await request(recordUrl, 'POST', { fields: position }, token);
      
      if (result.data?.code === 0) {
        console.log(`      ✅ 成功`);
      } else {
        console.log(`      ❌ 失败：${result.data?.msg}`);
      }
    } catch (err) {
      console.log(`      ❌ 错误：${err.message}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  // 总结
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  console.log('岗位管理母表格已创建：');
  console.log(`  URL: https://bcnkfk6ai293.feishu.cn/base/${bitable.appToken}?table=${bitable.tableId}`);
  console.log('');
  console.log('请在 .env 文件中配置：');
  console.log(`  JOB_MASTER_BITABLE_TOKEN=${bitable.appToken}`);
  console.log(`  JOB_MASTER_TABLE_ID=${bitable.tableId}`);
  console.log('');
  console.log('下一步操作：');
  console.log('  1. 在飞书中打开上面的 URL 查看表格');
  console.log('  2. 在 .env 中配置岗位管理母表格信息');
  console.log('  3. 重启服务，系统会自动使用岗位匹配功能');
  console.log('');
}

main().catch(error => {
  console.error('❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
