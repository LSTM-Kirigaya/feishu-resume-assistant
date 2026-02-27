#!/usr/bin/env node
/**
 * 列出多维表格中的所有数据表和视图
 * API: GET /open-apis/bitable/v1/apps/:app_token/tables
 */

const https = require('https');
const path = require('path');
const fs = require('fs');

// 加载 .env（优先 .qwen/.env，其次项目根 .env）
function loadEnv() {
  let envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    envPath = path.resolve(__dirname, '../../.env');
  }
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

// 获取 Token
async function getTenantAccessToken() {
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
    
    console.log('请求参数:');
    console.log(`  app_id: ${process.env.FEISHU_APP_ID}`);
    console.log(`  app_secret: ${process.env.FEISHU_APP_SECRET ? '***' + process.env.FEISHU_APP_SECRET.slice(-4) : '未配置'}`);
    console.log('');
    
    const req = https.request(
      'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
      options,
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          console.log(`[API 响应] 状态码：${res.statusCode}`);
          console.log(`[API 响应] 内容：${data.substring(0, 200)}\n`);
          
          try {
            const parsed = JSON.parse(data);
            if (parsed.code === 0) {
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
  
  while (hasMore) {
    const url = new URL(`https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables`);
    url.searchParams.append('page_size', '100');
    if (pageToken) {
      url.searchParams.append('page_token', pageToken);
    }
    
    const result = await new Promise((resolve, reject) => {
      const options = {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      };
      
      const req = https.request(url.toString(), options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`解析失败：${data}`));
          }
        });
      });
      
      req.on('error', reject);
      req.end();
    });
    
    if (result.code !== 0) {
      throw new Error(`获取数据表失败：${result.msg} (code: ${result.code})`);
    }
    
    const items = result.data?.items || [];
    tables.push(...items);
    
    hasMore = result.data?.has_more || false;
    pageToken = result.data?.page_token || '';
  }
  
  return tables;
}

// 列出数据表的所有视图
async function listViews(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/views`;
  
  const result = await new Promise((resolve, reject) => {
    const options = {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    };
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`解析失败：${data}`));
        }
      });
    });
    
    req.on('error', reject);
    req.end();
  });
  
  if (result.code !== 0) {
    throw new Error(`获取视图失败：${result.msg} (code: ${result.code})`);
  }
  
  return result.data?.items || [];
}

// 列出数据表的所有字段
async function listFields(token, appToken, tableId) {
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  const result = await new Promise((resolve, reject) => {
    const options = {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    };
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`解析失败：${data}`));
        }
      });
    });
    
    req.on('error', reject);
    req.end();
  });
  
  if (result.code !== 0) {
    throw new Error(`获取字段失败：${result.msg} (code: ${result.code})`);
  }
  
  return result.data?.items || [];
}

// 字段类型名称映射
function getFieldType_name(type) {
  const typeMap = {
    1: '文本', 2: '数字', 3: '单选', 4: '多选', 5: '日期',
    6: '复选框', 7: '人员', 8: '超链接', 9: '附件',
    10: '单向关联', 11: '双向关联', 12: '查找引用',
    13: '创建时间', 14: '最后更新时间', 15: '创建人', 16: '修改人',
    17: '公式', 18: '长文本',
  };
  return typeMap[type] || `类型${type}`;
}

// 视图类型名称映射
function getViewTypeName(type) {
  const typeMap = {
    0: '表格视图', 1: '看板视图', 2: '日历视图',
    3: '画廊视图', 4: '表单视图', 5: '甘特图', 6: '仪表盘',
  };
  return typeMap[type] ? `(${typeMap[type]})` : `(类型${type})`;
}

// 主函数
async function main() {
  loadEnv();
  
  console.log('========================================');
  console.log('=== 飞书多维表格结构检查 ===');
  console.log('========================================\n');
  
  let TARGET_BITABLE_TOKEN = process.env.FEISHU_BITABLE_TOKEN;
  if (!TARGET_BITABLE_TOKEN && process.env.FEISHU_BITABLE_URL) {
    const m = process.env.FEISHU_BITABLE_URL.match(/base\/([^?/]+)/);
    if (m) TARGET_BITABLE_TOKEN = m[1];
  }
  TARGET_BITABLE_TOKEN = TARGET_BITABLE_TOKEN || 'DQM2bgAKGagm8IsEqZrcfI4tnHh';
  
  console.log(`目标多维表格：${TARGET_BITABLE_TOKEN}`);
  console.log(`URL: https://bcnkfk6ai293.feishu.cn/base/${TARGET_BITABLE_TOKEN}\n`);
  
  // 获取 Token
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. 获取 tenant_access_token');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  let token;
  try {
    token = await getTenantAccessToken();
    console.log('✅ Token 获取成功\n');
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
    const tables = await listTables(token, TARGET_BITABLE_TOKEN);
    
    if (tables.length === 0) {
      console.log('   没有找到数据表\n');
      return;
    }
    
    console.log(`✅ 找到 ${tables.length} 个数据表\n`);
    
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
  }
}

main().catch(error => {
  console.error('\n❌ 执行失败:', error.message);
  process.exit(1);
});
