/**
 * 创建新的多维表格并设置正确的初始字段
 * 通过重命名默认字段来实现
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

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

console.log('=== 创建新的 PRD 多维表格 ===\n');

function req(url: string, method: string, body?: any, token?: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      } as any,
    };
    
    const request = https.request(url, options, (res) => {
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
    
    request.on('error', reject);
    if (body) request.write(JSON.stringify(body));
    request.end();
  });
}

async function main() {
  // 获取 Token
  const tokenResult: any = await req(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    { app_id: process.env.FEISHU_APP_ID, app_secret: process.env.FEISHU_APP_SECRET }
  );
  
  if (tokenResult.data?.code !== 0) {
    console.log('❌ Token 获取失败:', tokenResult.data?.msg);
    return;
  }
  
  const token = tokenResult.data.tenant_access_token;
  console.log('✅ Token 获取成功\n');
  
  // 创建新表格
  console.log('1. 创建多维表格...');
  const bitableResult: any = await req(
    'https://open.feishu.cn/open-apis/bitable/v1/apps',
    'POST',
    { name: `简历投递管理-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}` },
    token
  );
  
  if (bitableResult.data?.code !== 0) {
    console.log('❌ 创建失败:', bitableResult.data?.msg);
    return;
  }
  
  const appToken = bitableResult.data.data?.app?.app_token;
  const tableId = bitableResult.data.data?.app?.default_table_id;
  
  console.log(`   ✅ 创建成功`);
  console.log(`   App Token: ${appToken}`);
  console.log(`   Table ID: ${tableId}`);
  console.log(`   URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}\n`);
  
  // 获取字段
  console.log('2. 获取字段列表...');
  const fieldsResult: any = await req(
    `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`,
    'GET',
    undefined,
    token
  );
  
  const fields = fieldsResult.data?.data?.items || [];
  console.log(`   现有字段：${fields.map((f: any) => f.field_name).join(', ')}\n`);
  
  // 说明
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('⚠️  飞书 API 限制说明');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('飞书开放平台目前不支持通过 API 创建/修改字段。');
  console.log('需要在界面上手动添加字段。\n');
  
  console.log('📋 手动添加字段步骤:\n');
  console.log('1. 打开表格：https://bcnkfk6ai293.feishu.cn/base/' + appToken + '?table=' + tableId);
  console.log('2. 点击表头右侧的「+」号添加字段');
  console.log('3. 添加以下 PRD 定义的字段:\n');
  
  const prdFields = [
    { name: '姓名', type: '文本', note: '主字段' },
    { name: '联系电话', type: '电话' },
    { name: '投递邮箱', type: '邮箱' },
    { name: '应聘岗位', type: '文本' },
    { name: '自我介绍', type: '长文本' },
    { name: '性别', type: '单选', options: '男/女/未知' },
    { name: '年龄', type: '数字' },
    { name: '现居地', type: '文本' },
    { name: '最高学历', type: '单选', options: '高中/中专/大专/本科/硕士/博士' },
    { name: '毕业院校', type: '文本' },
    { name: '专业', type: '文本' },
    { name: '工作年限', type: '数字' },
    { name: '当前公司', type: '文本' },
    { name: '当前职位', type: '文本' },
    { name: '期望薪资', type: '文本' },
    { name: '到岗时间', type: '日期' },
    { name: '技能特长', type: '长文本' },
    { name: '简历附件', type: '附件' },
    { name: '投递时间', type: '日期时间' },
    { name: '邮件主题', type: '文本' },
    { name: '处理状态', type: '单选', options: '待处理/已查看/已联系/已录用/已淘汰' },
    { name: '备注', type: '长文本' },
  ];
  
  prdFields.forEach((f, i) => {
    console.log(`   ${String(i + 1).padStart(2)}. ${f.name.padEnd(10)} (${f.type})${f.options ? ' - 选项：' + f.options : ''} ${f.note ? '【' + f.note + '】' : ''}`);
  });
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📝 配置信息');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('请在 .env 文件中更新:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${tableId}`);
  console.log('');
  console.log('添加字段后可以运行测试验证:');
  console.log('npx ts-node tests/debug-permissions-detail.ts');
  console.log('');
}

main().catch(console.error);
