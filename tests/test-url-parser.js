#!/usr/bin/env node
/**
 * 测试 URL 解析功能
 */

const { parseBitableUrl } = require('../src/utils/bitable-url-parser');

console.log('=== 测试多维表格 URL 解析 ===\n');

// 测试用例
const testUrls = [
  'https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47&view=vewxjx9LTa',
  'https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh',
  'https://feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47',
];

testUrls.forEach((url, index) => {
  console.log(`测试 ${index + 1}:`);
  console.log(`  输入 URL: ${url}`);
  
  try {
    const result = parseBitableUrl(url);
    console.log(`  ✅ 解析成功:`);
    console.log(`     - Bitable Token: ${result.bitableToken}`);
    console.log(`     - Table ID: ${result.tableId || '(未指定)'}`);
    console.log(`     - View ID: ${result.viewId || '(未指定)'}`);
    console.log(`     - 访问 URL: ${result.accessUrl}`);
  } catch (error) {
    console.log(`  ❌ 解析失败：${error.message}`);
  }
  console.log('');
});

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('💡 提示：');
console.log('  只需在 .env 文件中配置 FEISHU_BITABLE_URL');
console.log('  系统会自动提取 Token 和 Table ID');
console.log('');
