#!/usr/bin/env node
/**
 * 列出多维表格中的所有数据表
 * API: GET /open-apis/bitable/v1/apps/:app_token/tables
 * 文档：https://open.feishu.cn/document/server-docs/docs/bitable-v1/app-table/list
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env
function loadEnv() {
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
}

// HTTP 请求
function request(url, method, token) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    };
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        console.log(`\n[API 响应] 状态码：${res.statusCode}`);
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode === 200 && parsed.code === 0) {
            resolve(parsed);
          } else {
            reject(new Error(`${parsed.msg || '请求失败'} (code: ${parsed.code})`));
          }
        } catch (e) {
          reject(new Error(`解析失败：${data}`));
        }
      });
    });
    
    req.on('error', (err) => {
      reject(new Error(`请求失败：${err.message}`));
    });
    req.end();
  });
}

// 获取 Token
async function getTenantAccessToken() {
  console.log('正在获取 tenant_access_token...');
  
  const result = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    ''
  );
  
  // POST 请求需要 body
  return new Promise((resolve, reject) => {
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    const body = JSON.stringify({
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    });
    
    const req = https.request(
      'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
      options,
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.code === 0) {
              console.log('✅ Token 获取成功\n');
              resolve(parsed.tenant_access_token);
            } else {
              reject(new Error(`Token 获取失败：${parsed.msg} (code: ${parsed.code})`));
            }
          } catch (e) {
            reject(new Error(`解析失败：${data}`));
          }
        });
      }
    );
    
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// 列出所有数据表
async function listTables(token, appToken) {
  const tables = [];
  let pageToken = '';
  let hasMore = true;
  let total = 0;
  
  console.log(`正在获取数据表列表 (app_token: ${appToken})...\n`);
  
  while (hasMore) {
    const url = new URL(`https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables`);
    url.searchParams.append('page_size', '100');
    if (pageToken) {
      url.searchParams.append('page_token', pageToken);
    }
    
    console.log(`请求：GET ${url.pathname}${url.search}`);
    
    const result = await request(url.toString(), 'GET', token);
    
    console.log(`响应：code=${result.code}, total=${result.data?.total || 0}, has_more=${result.data?.has_more}`);
    
    const items = result.data?.items || [];
    tables.push(...items);
    total = result.data?.total || tables.length;
    
    hasMore = result.data?.has_more || false;
    pageToken = result.data?.page_token || '';
    
    if (hasMore) {
      console.log(`已获取 ${tables.length}/${total} 个，继续获取下一页...\n`);
    }
  }
  
  return { tables, total };
}

// 列出数据表的所有视图
async function listViews(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/views`;
  
  console.log(`   请求：GET /bitable/v1/apps/${appToken}/tables/${tableId}/views`);
  
  const result = await request(url, 'GET', token);
  
  return result.data?.items || [];
}

// 列出数据表的所有字段
async function listFields(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  console.log(`   请求：GET /bitable/v1/apps/${appToken}/tables/${tableId}/fields`);
  
  const result = await request(url, 'GET', token);
  
  return result.data?.items || [];
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('========================================');
  console.log('=== 飞书多维表格结构检查 ===');
  console.log('========================================\n');
  
  // 目标多维表格
  const TARGET_BITABLE_TOKEN = process.env.FEISHU_BITABLE_TOKEN || 'DQM2bgAKGagm8IsEqZrcfI4tnHh';
  
  console.log(`目标多维表格：${TARGET_BITABLE_TOKEN}`);
  console.log(`URL: https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}\n`);
  
  // 获取 Token
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. 获取 tenant_access_token');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  let token;
  try {
    token = await getTenantAccessToken();
  } catch (err) {
    console.error(`❌ ${err.message}`);
    console.error('\n请检查 .env 文件中的配置：');
    console.error('  FEISHU_APP_ID=你的应用 ID');
    console.error('  FEISHU_APP_SECRET=你的应用 Secret');
    console.error('\n获取 App Secret 步骤：');
    console.error('  1. 访问：https://open.feishu.cn/app/' + process.env.FEISHU_APP_ID);
    console.error('  2. 点击「凭证管理」');
    console.error('  3. 点击「查看」App Secret');
    console.error('  4. 复制并更新到 .env 文件');
    return;
  }
  
  // 列出数据表
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('2. 列出所有数据表');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  try {
    const { tables, total } = await listTables(token, TARGET_BITABLE_TOKEN);
    
    if (tables.length === 0) {
      console.log('\n   没有找到数据表\n');
      return;
    }
    
    console.log(`\n✅ 找到 ${tables.length}/${total} 个数据表\n`);
    
    // 遍历每个数据表
    for (let i = 0; i < tables.length; i++) {
      const table = tables[i];
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`📊 数据表 ${i + 1}: ${table.name || '未命名'}`);
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`   Table ID: ${table.table_id}`);
      console.log(`   版本号：${table.revision}`);
      console.log(`   访问 URL: https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}?table=${table.table_id}\n`);
      
      // 获取视图
      console.log('   视图列表:');
      try {
        const views = await listViews(token, TARGET_BITABLE_TOKEN, table.table_id);
        
        if (views.length === 0) {
          console.log('      (无视图)\n');
        } else {
          views.forEach((view, j) => {
            const viewType = getViewTypeName(view.type);
            console.log(`      ${j + 1}. ${view.name || '未命名'} ${viewType}`);
            console.log(`         ID: ${view.id}`);
          });
          console.log('');
        }
      } catch (err) {
        console.log(`      ❌ 获取失败：${err.message}\n`);
      }
      
      // 获取字段
      console.log('   字段列表:');
      try {
        const fields = await listFields(token, TARGET_BITABLE_TOKEN, table.table_id);
        
        if (fields.length === 0) {
          console.log('      (无字段)\n');
        } else {
          console.log(`      共 ${fields.length} 个字段:`);
          fields.forEach((field, j) => {
            const typeName = getFieldType_name(field.type);
            const primary = field.is_primary ? ' [主字段]' : '';
            console.log(`      ${j + 1}. ${field.field_name} (${typeName})${primary}`);
          });
          console.log('');
        }
      } catch (err) {
        console.log(`      ❌ 获取失败：${err.message}\n`);
      }
    }
    
    console.log('\n========================================');
    console.log('📊 统计信息');
    console.log('========================================');
    console.log(`   数据表总数：${tables.length}`);
    console.log('');
    
  } catch (error) {
    console.error('\n❌ 获取失败:', error.message);
    console.error('\n可能原因：');
    console.error('  1. 应用没有读取权限 (base:table:read 或 bitable:app)');
    console.error('  2. 多维表格不存在');
    console.error('  3. Token 已过期');
    console.error('\n权限申请地址：');
    console.error('  https://open.feishu.cn/app/' + process.env.FEISHU_APP_ID + '/auth');
  }
}

// 字段类型名称映射
function getFieldType_name(type) {
  const typeMap = {
    1: '文本',
    2: '数字',
    3: '单选',
    4: '多选',
    5: '日期',
    6: '复选框',
    7: '人员',
    8: '超链接',
    9: '附件',
    10: '单向关联',
    11: '双向关联',
    12: '查找引用',
    13: '创建时间',
    14: '最后更新时间',
    15: '创建人',
    16: '修改人',
    17: '公式',
    18: '长文本',
    13: '邮箱',
    15: '电话',
  };
  return typeMap[type] || `类型${type}`;
}

// 视图类型名称映射
function getViewTypeName(type) {
  const typeMap = {
    0: '表格视图',
    1: '看板视图',
    2: '日历视图',
    3: '画廊视图',
    4: '表单视图',
    5: '甘特图',
    6: '仪表盘',
  };
  return typeMap[type] ? `(${typeMap[type]})` : `(类型${type})`;
}

main().catch(error => {
  console.error('\n❌ 执行失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
