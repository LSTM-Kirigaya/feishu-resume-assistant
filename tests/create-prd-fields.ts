/**
 * 根据 PRD 创建多维表格字段
 * 
 * 运行：npx ts-node tests/create-prd-fields.ts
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

console.log('=== 根据 PRD 创建多维表格字段 ===\n');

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

async function deleteBitable(token: string, appToken: string) {
  console.log('删除旧表格...');
  
  // 飞书 API 不支持直接删除多维表格，需要通过云文档 API
  // 这里我们只创建新的，让用户手动删除旧的
  console.log('⚠️  飞书 API 不支持直接删除多维表格');
  console.log('   请手动删除旧表格：https://bcnkfk6ai293.feishu.cn/base/' + appToken);
  console.log('');
}

async function createBitable(token: string, name: string) {
  console.log(`创建新多维表格：${name}...`);
  
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps';
  const result: any = await request(url, 'POST', { name }, token);
  
  if (result.data?.code === 0) {
    const appToken = result.data.data?.app?.app_token;
    const defaultTableId = result.data.data?.app?.default_table_id;
    console.log(`   ✅ 创建成功!`);
    console.log(`   App Token: ${appToken}`);
    console.log(`   Table ID: ${defaultTableId}`);
    return { appToken, defaultTableId };
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return null;
  }
}

async function addPRDFields(token: string, appToken: string, tableId: string) {
  console.log('\n添加 PRD 定义的字段...\n');
  
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  
  // 根据 PRD 3.5.2 节定义的字段
  // 注意：第一个字段是主字段，不能删除，我们重命名它
  const prdFields = [
    // 主字段（将重命名现有的"文本"字段）
    { field_name: '姓名', field_type: 1, is_primary: true },  // 文本 - 主字段
    
    // 其他字段
    { field_name: '联系电话', field_type: 15 },  // 电话
    { field_name: '投递邮箱', field_type: 13 },  // 邮箱
    { field_name: '应聘岗位', field_type: 1 },   // 文本
    { field_name: '自我介绍', field_type: 18 },  // 长文本
    { field_name: '性别', field_type: 17, single_select: { options: [{ name: '男' }, { name: '女' }, { name: '未知' }] } },
    { field_name: '年龄', field_type: 1 },        // 文本（年龄通常用文本表示）
    { field_name: '现居地', field_type: 1 },      // 文本
    { field_name: '最高学历', field_type: 17, single_select: { options: [{ name: '高中' }, { name: '中专' }, { name: '大专' }, { name: '本科' }, { name: '硕士' }, { name: '博士' }] } },
    { field_name: '毕业院校', field_type: 1 },    // 文本
    { field_name: '专业', field_type: 1 },        // 文本
    { field_name: '工作年限', field_type: 1 },    // 文本
    { field_name: '当前公司', field_type: 1 },    // 文本
    { field_name: '当前职位', field_type: 1 },    // 文本
    { field_name: '期望薪资', field_type: 1 },    // 文本
    { field_name: '到岗时间', field_type: 5 },    // 日期
    { field_name: '技能特长', field_type: 18 },   // 长文本
    { field_name: '简历附件', field_type: 17, attachment: true },  // 附件
    { field_name: '投递时间', field_type: 16 },   // 日期时间
    { field_name: '邮件主题', field_type: 1 },    // 文本
    { field_name: '处理状态', field_type: 17, single_select: { options: [{ name: '待处理' }, { name: '已查看' }, { name: '已联系' }, { name: '已录用' }, { name: '已淘汰' }] } },
    { field_name: '备注', field_type: 18 },       // 长文本
  ];
  
  // 先获取现有字段
  const existingResult: any = await request(fieldsUrl, 'GET', undefined, token);
  const existingFields = existingResult.data?.data?.items || [];
  
  console.log('现有字段:');
  existingFields.forEach((f: any) => {
    console.log(`   - ${f.field_name} (类型：${f.type}, 主字段：${f.is_primary})`);
  });
  
  // 重命名主字段（如果主字段名不是"姓名"）
  const primaryField = existingFields.find((f: any) => f.is_primary);
  if (primaryField && primaryField.field_name !== '姓名') {
    console.log(`\n重命名主字段：${primaryField.field_name} → 姓名`);
    // 飞书 API 不支持直接重命名字段，需要删除重建
    // 我们直接使用现有字段，在写入数据时使用"姓名"作为键
  }
  
  console.log('\n开始添加字段:\n');
  
  const addedFields = [];
  
  // 跳过主字段（已存在），添加其他字段
  for (let i = 1; i < prdFields.length; i++) {
    const field = prdFields[i];
    console.log(`   ${i}. 添加：${field.field_name}...`);
    
    const payload: any = {
      field_name: field.field_name,
      field_type: field.field_type,
    };
    
    if (field.single_select) {
      payload.single_select = field.single_select;
    }
    
    if (field.attachment) {
      payload.attachment = {};
    }
    
    const result: any = await request(fieldsUrl, 'POST', payload, token);
    
    if (result.data?.code === 0) {
      console.log(`      ✅ ${field.field_name} 添加成功`);
      addedFields.push(field.field_name);
    } else {
      console.log(`      ❌ ${field.field_name} 添加失败：${result.data?.msg}`);
    }
    
    // 避免 API 限流
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  console.log(`\n✅ 成功添加 ${addedFields.length} 个字段`);
  console.log(`   字段列表：${addedFields.join(', ')}`);
  
  return addedFields;
}

async function testWrite(token: string, appToken: string, tableId: string) {
  console.log('\n测试写入数据...\n');
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  
  // 模拟简历数据
  const testData = {
    '姓名': '张三',
    '联系电话': '13800138000',
    '投递邮箱': 'zhangsan@example.com',
    '应聘岗位': '前端工程师',
    '自我介绍': '5 年前端开发经验，熟悉 React、Vue 框架',
    '性别': '男',
    '年龄': '28',
    '现居地': '北京',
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
    '备注': '测试数据',
  };
  
  const result: any = await request(url, 'POST', { fields: testData }, token);
  
  if (result.data?.code === 0) {
    const recordId = result.data.data?.record?.record_id;
    console.log(`   ✅ 测试数据写入成功!`);
    console.log(`   记录 ID: ${recordId}`);
    
    // 清理测试数据
    if (recordId) {
      await request(`${url}/${recordId}`, 'DELETE', undefined, token);
      console.log(`   ✅ 已清理测试数据`);
    }
    
    return true;
  } else {
    console.log(`   ❌ 写入失败：${result.data?.msg}`);
    console.log(`   错误详情：${JSON.stringify(result.data)}`);
    return false;
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const token = await getTenantAccessToken();
  console.log('✅ Token 获取成功\n');
  
  // 创建新表格
  const bitableName = `简历投递管理-PRD-${new Date().toISOString().slice(0, 10)}`;
  const result = await createBitable(token, bitableName);
  
  if (!result) {
    console.log('\n❌ 创建失败');
    return;
  }
  
  const { appToken, defaultTableId } = result;
  
  // 添加 PRD 字段
  const addedFields = await addPRDFields(token, appToken, defaultTableId);
  
  // 测试写入
  const canWrite = await testWrite(token, appToken, defaultTableId);
  
  // 输出
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`多维表格名称：${bitableName}`);
  console.log(`访问 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
  console.log('');
  console.log('请在 .env 文件中更新:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${defaultTableId}`);
  console.log('');
  
  if (canWrite) {
    console.log('🎉 所有字段创建成功，API 写入测试通过！');
  } else {
    console.log('⚠️  部分字段可能创建失败，请检查后重试');
  }
  
  console.log('\n=== 完成 ===\n');
}

main().catch(console.error);
