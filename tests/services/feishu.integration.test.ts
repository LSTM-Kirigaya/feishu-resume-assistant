/**
 * 飞书多维表格集成测试
 * 
 * 此测试直接调用飞书 API，验证真实的 CRUD 操作
 * 需要配置有效的飞书凭证才能运行
 * 
 * 运行方式：
 * 1. 确保 .env 文件中已配置飞书凭证
 * 2. 运行：npm test -- --testPathPattern=integration.feishu
 */

// 首先加载环境变量
import * as dotenv from 'dotenv';
dotenv.config();

import { FeishuService } from '../../src/services/feishu';
import { config } from '../../src/config';

// 检查是否配置了飞书凭证
const isConfigured =
  config.feishu.appId &&
  config.feishu.appSecret &&
  config.feishu.bitableToken &&
  config.feishu.tableId &&
  config.feishu.appId !== 'cli_a1b2c3d4e5f6g7h8' &&
  config.feishu.bitableToken !== 'your_feishu_bitable_token';

console.log('=== 飞书配置检查 ===');
console.log('App ID:', config.feishu.appId);
console.log('App Secret:', config.feishu.appSecret ? '***' + config.feishu.appSecret.slice(-4) : 'undefined');
console.log('Bitable Token:', config.feishu.bitableToken || '未配置');
console.log('Table ID:', config.feishu.tableId || '未配置');
console.log('配置状态:', isConfigured ? '✅ 已配置' : '❌ 未配置');

// 如果未配置，输出警告
if (!isConfigured) {
  console.warn('\n⚠️  飞书凭证未配置，跳过集成测试');
  console.warn('请在 .env 文件中配置 FEISHU_APP_ID, FEISHU_APP_SECRET, FEISHU_BITABLE_TOKEN, FEISHU_TABLE_ID\n');
}

describe('FeishuService Integration', () => {
  let feishuService: FeishuService;
  
  // 用于测试的记录 ID，创建后会在测试结束时删除
  const createdRecordIds: string[] = [];

  beforeAll(() => {
    feishuService = new FeishuService();
  });

  afterAll(async () => {
    // 清理测试数据
    for (const recordId of createdRecordIds) {
      try {
        await feishuService.deleteRecord(recordId);
        console.log(`清理测试记录：${recordId}`);
      } catch (error) {
        console.warn(`删除测试记录失败 ${recordId}:`, error);
      }
    }
  });

  describe('getTenantAccessToken', () => {
    it('应成功获取真实的租户访问 Token', async () => {
      if (!isConfigured) {
        console.warn('跳过：飞书凭证未配置');
        return;
      }
      
      const token = await feishuService.getTenantAccessToken();
      
      expect(token).toBeDefined();
      expect(token.length).toBeGreaterThan(0);
      console.log('✅ Token 获取成功:', token.substring(0, 20) + '...');
    }, 10000);
  });

  describe('getTableFields', () => {
    it('应成功获取表格字段信息', async () => {
      if (!isConfigured) {
        console.warn('跳过：飞书凭证未配置');
        return;
      }
      
      const fields = await feishuService.getTableFields();
      
      expect(Array.isArray(fields)).toBe(true);
      expect(fields.length).toBeGreaterThan(0);
      
      console.log('表格字段:');
      fields.forEach(field => {
        console.log(`  - ${field.field_name} (${field.type})`);
      });
    }, 10000);
  });

  describe('CRUD 操作', () => {
    const testCandidate = {
      name: `测试用户-${Date.now()}`,
      email: `test_${Date.now()}@example.com`,
      phone: '13800138000',
      position: '测试工程师',
      selfIntroduction: '这是一个自动化测试创建的记录',
      gender: '男',
      age: '25',
      location: '测试城市',
    };

    it('应成功创建记录', async () => {
      const fields = feishuService.convertToFeishuFields(
        testCandidate,
        '集成测试 - 应聘测试工程师'
      );

      const recordId = await feishuService.createRecord(fields);

      expect(recordId).toBeDefined();
      expect(recordId.length).toBeGreaterThan(0);

      createdRecordIds.push(recordId);
      console.log('✅ 创建记录成功:', recordId);
    }, 10000);

    it('应成功读取记录', async () => {
      // 先创建记录
      const fields = feishuService.convertToFeishuFields(
        testCandidate,
        '集成测试 - 读取测试'
      );
      const recordId = await feishuService.createRecord(fields);
      createdRecordIds.push(recordId);

      // 读取记录
      const retrievedFields = await feishuService.getRecord(recordId);

      expect(retrievedFields).toBeDefined();
      expect(retrievedFields['姓名']).toBe(testCandidate.name);
      expect(retrievedFields['投递邮箱']).toBe(testCandidate.email);

      console.log('✅ 读取记录成功:', retrievedFields['姓名']);
    }, 15000);

    it('应成功更新记录', async () => {
      // 先创建记录
      const fields = feishuService.convertToFeishuFields(
        testCandidate,
        '集成测试 - 更新测试'
      );
      const recordId = await feishuService.createRecord(fields);
      createdRecordIds.push(recordId);

      // 更新记录
      const updateFields = {
        '联系电话': '13900139000',
        '处理状态': 'contacted',
        '备注': '已更新测试',
      };

      const updatedId = await feishuService.updateRecord(recordId, updateFields);

      expect(updatedId).toBe(recordId);

      // 验证更新
      const retrievedFields = await feishuService.getRecord(recordId);

      expect(retrievedFields['联系电话']).toBe('13900139000');
      expect(retrievedFields['处理状态']).toBe('contacted');
      expect(retrievedFields['备注']).toBe('已更新测试');

      console.log('✅ 更新记录成功');
    }, 20000);

    it('应成功查询记录列表', async () => {
      // 先创建一条带唯一邮箱的记录
      const uniqueEmail = `query_test_${Date.now()}@example.com`;
      const fields = feishuService.convertToFeishuFields(
        { ...testCandidate, email: uniqueEmail },
        '集成测试 - 查询测试'
      );
      const recordId = await feishuService.createRecord(fields);
      createdRecordIds.push(recordId);

      // 查询记录
      const records = await feishuService.listRecords({
        fieldName: '投递邮箱',
        fieldValue: uniqueEmail,
      });

      expect(records.length).toBeGreaterThan(0);
      expect(records[0].record_id).toBe(recordId);

      console.log('✅ 查询记录成功，找到', records.length, '条记录');
    }, 15000);

    it('应成功删除记录', async () => {
      // 先创建记录
      const fields = feishuService.convertToFeishuFields(
        testCandidate,
        '集成测试 - 删除测试'
      );
      const recordId = await feishuService.createRecord(fields);

      // 删除记录
      await feishuService.deleteRecord(recordId);

      // 从清理列表中移除，因为已经删除了
      const index = createdRecordIds.indexOf(recordId);
      if (index > -1) {
        createdRecordIds.splice(index, 1);
      }

      // 验证删除
      await expect(feishuService.getRecord(recordId)).rejects.toThrow();

      console.log('✅ 删除记录成功:', recordId);
    }, 15000);
  });

  describe('syncCandidate 去重功能', () => {
    const testEmail = `sync_test_${Date.now()}@example.com`;

    it('候选人不存在时应创建新记录', async () => {
      const candidate = {
        name: '同步测试用户',
        email: testEmail,
        phone: '13800138000',
        position: '同步测试工程师',
        selfIntroduction: '测试同步功能',
      };

      const result = await feishuService.syncCandidate(
        candidate,
        '集成测试 - 同步测试'
      );

      expect(result.isUpdate).toBe(false);
      expect(result.recordId).toBeDefined();

      createdRecordIds.push(result.recordId);
      console.log('✅ 创建新记录成功:', result.recordId);
    }, 15000);

    it('候选人已存在时应更新记录', async () => {
      // 先创建一条记录
      const candidate1 = {
        name: '同步测试用户',
        email: testEmail,
        phone: '13800138000',
        position: '初级工程师',
      };

      await feishuService.syncCandidate(candidate1, '第一次投递');

      // 再次同步（模拟重复投递）
      const candidate2 = {
        name: '同步测试用户',
        email: testEmail,
        phone: '13900139000', // 更新了电话
        position: '高级工程师', // 更新了岗位
      };

      const result = await feishuService.syncCandidate(candidate2, '第二次投递');

      expect(result.isUpdate).toBe(true);
      console.log('✅ 更新已有记录成功');

      // 验证更新
      const updatedFields = await feishuService.getRecord(result.recordId);
      expect(updatedFields['联系电话']).toBe('13900139000');
      expect(updatedFields['应聘岗位']).toBe('高级工程师');
    }, 20000);
  });
});
