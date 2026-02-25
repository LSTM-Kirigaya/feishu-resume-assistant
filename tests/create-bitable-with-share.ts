/**
 * 创建多维表格并设置组织共享权限
 * 
 * 运行：npx ts-node tests/create-bitable-with-share.ts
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

console.log('=== 创建多维表格并设置组织共享 ===\n');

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

async function createBitable(token: string, name: string) {
  console.log(`1. 创建多维表格：${name}...`);
  
  const url = 'https://open.feishu.cn/open-apis/bitable/v1/apps';
  
  const result: any = await request(url, 'POST', { name }, token);
  
  if (result.data?.code === 0) {
    const appToken = result.data.data?.app?.app_token;
    const defaultTableId = result.data.data?.app?.default_table_id;
    console.log(`   ✅ 创建成功!`);
    console.log(`   App Token: ${appToken}`);
    console.log(`   Table ID: ${defaultTableId}`);
    console.log(`   URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
    return { appToken, defaultTableId };
  } else {
    console.log(`   ❌ 创建失败：${result.data?.msg}`);
    return null;
  }
}

async function shareToOrganization(token: string, appToken: string) {
  console.log('\n2. 设置组织共享权限...');
  
  // 使用云文档 API 设置共享
  // 注意：多维表格的共享需要通过云文档 API 或手动在界面设置
  const url = `https://open.feishu.cn/open-apis/drive/v1/permissions/ba${appToken}`;
  
  console.log('   说明：多维表格的共享权限建议通过界面设置');
  console.log('   以下是推荐的设置步骤:\n');
  
  console.log('   📋 手动设置步骤:');
  console.log('   1. 打开多维表格：https://bcnkfk6ai293.feishu.cn/base/' + appToken);
  console.log('   2. 点击右上角「分享」按钮');
  console.log('   3. 点击「权限设置」或「分享设置」');
  console.log('   4. 选择「组织内获得链接的人」');
  console.log('   5. 设置为「可编辑」权限');
  console.log('   6. 保存设置\n');
  
  console.log('   ⚙️  或者通过应用 API 设置（需要额外权限）:');
  console.log('   - 需要「云文档」权限');
  console.log('   - 需要「管理组织成员」权限\n');
  
  return true;
}

async function addFieldsManually(token: string, appToken: string, tableId: string) {
  console.log('3. 关于添加字段...');
  
  console.log('   说明：通过 API 添加字段需要特定的参数格式\n');
  
  console.log('   📋 推荐手动添加字段:');
  console.log('   1. 打开多维表格');
  console.log('   2. 点击表头右侧的「+」添加字段');
  console.log('   3. 添加以下字段:\n');
  
  const fields = [
    { name: '姓名', type: '文本' },
    { name: '联系电话', type: '电话' },
    { name: '投递邮箱', type: '邮箱' },
    { name: '应聘岗位', type: '文本' },
    { name: '自我介绍', type: '长文本' },
    { name: '性别', type: '单选', options: '男/女/未知' },
    { name: '年龄', type: '数字' },
    { name: '最高学历', type: '单选', options: '专科/本科/硕士/博士' },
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
  
  fields.forEach((field, index) => {
    console.log(`      ${index + 1}. ${field.name} (${field.type})${field.options ? ` - 选项：${field.options}` : ''}`);
  });
  
  console.log('\n   💡 提示：可以先添加几个测试字段（如姓名、邮箱、岗位）来验证 API 写入');
}

async function testApiWrite(token: string, appToken: string, tableId: string) {
  console.log('\n4. 测试 API 写入权限...');
  
  // 先获取现有字段
  const fieldsUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;
  const fieldsResult: any = await request(fieldsUrl, 'GET', undefined, token);
  
  if (fieldsResult.data?.code !== 0) {
    console.log('   ❌ 无法读取字段，请检查应用权限');
    console.log(`   错误：${fieldsResult.data?.msg}`);
    return false;
  }
  
  const existingFields = fieldsResult.data.data?.items || [];
  console.log(`   现有字段：${existingFields.map((f: any) => f.field_name).join(', ') || '无'}`);
  
  if (existingFields.length === 0) {
    console.log('   ⚠️  表格没有字段，请先手动添加字段');
    return false;
  }
  
  // 找到第一个文本字段用于测试
  const textField = existingFields.find((f: any) => f.type === 1 || f.ui_type === 'Text');
  
  if (!textField) {
    console.log('   ⚠️  没有找到文本字段，无法测试');
    return false;
  }
  
  console.log(`   使用字段测试：${textField.field_name}`);
  
  const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/records`;
  const testFields: any = {};
  testFields[textField.field_name] = `测试记录-${Date.now()}`;
  
  const result: any = await request(url, 'POST', { fields: testFields }, token);
  
  if (result.data?.code === 0) {
    const recordId = result.data.data?.record_id;
    console.log(`   ✅ API 写入成功!`);
    console.log(`   记录 ID: ${recordId}`);
    
    // 清理测试记录
    if (recordId) {
      await request(`${url}/${recordId}`, 'DELETE', undefined, token);
      console.log('   ✅ 已清理测试记录');
    }
    
    return true;
  } else {
    console.log(`   ❌ API 写入失败：${result.data?.msg}`);
    console.log('\n   可能原因:');
    console.log('   1. 应用没有多维表格编辑权限');
    console.log('   2. 多维表格没有授权给应用');
    console.log('   3. 字段类型不匹配');
    return false;
  }
}

async function main() {
  console.log('正在获取 Token...\n');
  
  const tokenResult: any = await request(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    'POST',
    {
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }
  );
  
  if (tokenResult.data?.code !== 0) {
    console.log('❌ Token 获取失败');
    return;
  }
  
  const token = tokenResult.data.tenant_access_token;
  console.log('✅ Token 获取成功\n');
  
  // 创建多维表格
  const bitableName = `简历投递管理-${new Date().toISOString().slice(0, 10)}`;
  const result = await createBitable(token, bitableName);
  
  if (!result) {
    console.log('\n❌ 无法创建多维表格');
    return;
  }
  
  const { appToken, defaultTableId } = result;
  
  // 说明共享设置
  await shareToOrganization(token, appToken);
  
  // 说明字段添加
  await addFieldsManually(token, appToken, defaultTableId);
  
  // 测试 API 写入
  const canWrite = await testApiWrite(token, appToken, defaultTableId);
  
  // 输出配置信息
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 创建完成 - 配置信息');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`多维表格名称：${bitableName}`);
  console.log(`访问 URL: https://bcnkfk6ai293.feishu.cn/base/${appToken}`);
  console.log('');
  console.log('请在 .env 文件中更新:');
  console.log(`FEISHU_BITABLE_TOKEN=${appToken}`);
  console.log(`FEISHU_TABLE_ID=${defaultTableId}`);
  console.log('');
  
  console.log('✅ 下一步操作:');
  console.log('1. 打开上面的 URL');
  console.log('2. 点击「分享」→ 设置「组织内可编辑」');
  console.log('3. 手动添加需要的字段');
  console.log('4. 运行测试验证 API 写入');
  console.log('');
  
  if (canWrite) {
    console.log('🎉 API 写入测试成功！可以开始使用了！');
  } else {
    console.log('⚠️  API 写入测试失败，请检查:');
    console.log('   - 应用是否有「多维表格 - 编辑」权限');
    console.log('   - 是否将多维表格授权给了应用');
  }
  
  console.log('\n=== 完成 ===\n');
}

main().catch(console.error);
