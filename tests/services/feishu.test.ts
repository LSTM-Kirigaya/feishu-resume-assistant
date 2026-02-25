/**
 * 飞书多维表格服务测试
 * 
 * 测试飞书服务的 CRUD 操作
 */

import { FeishuService } from '../../src/services/feishu';
import { CandidateInfo } from '../../src/types';

describe('FeishuService', () => {
  let feishuService: FeishuService;
  let mockFetch: jest.Mock;

  // 模拟的飞书 API 响应
  const mockTenantToken = 'mock_tenant_access_token';
  const mockRecordId = 'recMockRecordId123';
  
  // 模拟的候选人数据
  const mockCandidate: CandidateInfo = {
    name: '张三',
    email: 'zhangsan@example.com',
    phone: '13800138000',
    position: '前端工程师',
    selfIntroduction: '您好，我对贵公司的前端工程师职位很感兴趣。我有 5 年前端开发经验，熟悉 React、Vue 等框架。',
    gender: '男',
    age: '28',
    location: '北京',
    education: [
      {
        school: '北京大学',
        major: '计算机科学与技术',
        degree: '本科',
        startDate: '2014-09',
        endDate: '2018-06',
      },
    ],
    workExperience: [
      {
        company: '某某科技有限公司',
        position: '高级前端工程师',
        startDate: '2020-03',
        endDate: '2024-12',
        description: '负责公司核心产品的前端开发',
      },
    ],
    skills: 'React, Vue, TypeScript, Node.js',
    expectedSalary: '25-35k',
    availableDate: '2026-03-15',
  };

  const mockEmailSubject = '应聘前端工程师 - 张三 - 5 年经验';

  beforeEach(() => {
    // 创建 mock fetch 函数
    mockFetch = jest.fn();
    feishuService = new FeishuService(mockFetch as any);
    jest.clearAllMocks();
  });

  describe('getTenantAccessToken', () => {
    it('应成功获取租户访问 Token', async () => {
      // Mock API 响应
      mockFetch.mockResolvedValueOnce({
        json: async () => ({
          code: 0,
          msg: 'success',
          data: {
            tenant_access_token: mockTenantToken,
            expire: 7200,
          },
        }),
      });

      const token = await feishuService.getTenantAccessToken();

      expect(token).toBe(mockTenantToken);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/open-apis/auth/v3/tenant_access_token/internal'),
        expect.objectContaining({
          method: 'POST',
        })
      );
    });

    it('Token 未过期时应复用缓存 Token', async () => {
      // 第一次调用
      mockFetch.mockResolvedValueOnce({
        json: async () => ({
          code: 0,
          msg: 'success',
          data: {
            tenant_access_token: mockTenantToken,
            expire: 7200,
          },
        }),
      });

      await feishuService.getTenantAccessToken();
      
      // 第二次调用，不应再请求 API
      const token2 = await feishuService.getTenantAccessToken();
      
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(token2).toBe(mockTenantToken);
    });

    it('API 返回错误时应抛出异常', async () => {
      mockFetch.mockResolvedValueOnce({
        json: async () => ({
          code: 99991663,
          msg: 'app access token invalid',
        }),
      });

      await expect(feishuService.getTenantAccessToken()).rejects.toThrow(
        '获取飞书 Token 失败'
      );
    });
  });

  describe('createRecord', () => {
    it('应成功创建记录', async () => {
      // Mock Token 获取
      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        // Mock 创建记录
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { record_id: mockRecordId },
          }),
        });

      const fields = { '姓名': '张三', '投递邮箱': 'zhangsan@example.com' };
      const recordId = await feishuService.createRecord(fields);

      expect(recordId).toBe(mockRecordId);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/records'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ fields }),
        })
      );
    });
  });

  describe('getRecord', () => {
    it('应成功获取记录', async () => {
      const mockFields = {
        '姓名': '张三',
        '投递邮箱': 'zhangsan@example.com',
        '应聘岗位': '前端工程师',
      };

      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: {
              record_id: mockRecordId,
              fields: mockFields,
            },
          }),
        });

      const fields = await feishuService.getRecord(mockRecordId);

      expect(fields).toEqual(mockFields);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(`/records/${mockRecordId}`),
        expect.objectContaining({ method: 'GET' })
      );
    });
  });

  describe('listRecords', () => {
    it('应成功查询记录列表', async () => {
      const mockRecords = [
        {
          record_id: 'rec1',
          fields: { '姓名': '张三', '投递邮箱': 'zhangsan@example.com' },
        },
        {
          record_id: 'rec2',
          fields: { '姓名': '李四', '投递邮箱': 'lisi@example.com' },
        },
      ];

      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: {
              items: mockRecords,
              page_token: '',
              has_more: false,
            },
          }),
        });

      const records = await feishuService.listRecords();

      expect(records).toEqual(mockRecords);
    });

    it('应支持根据条件过滤记录', async () => {
      const mockRecords = [
        {
          record_id: 'rec1',
          fields: { '姓名': '张三', '投递邮箱': 'zhangsan@example.com' },
        },
      ];

      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: {
              items: mockRecords,
              page_token: '',
              has_more: false,
            },
          }),
        });

      const records = await feishuService.listRecords({
        fieldName: '投递邮箱',
        fieldValue: 'zhangsan@example.com',
      });

      expect(records).toEqual(mockRecords);
      // 验证 URL 包含 filter 参数
      const callArgs = mockFetch.mock.calls[1];
      expect(callArgs[0]).toContain('filter=');
    });
  });

  describe('updateRecord', () => {
    it('应成功更新记录', async () => {
      const updateFields = { '联系电话': '13900139000', '处理状态': 'contacted' };

      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { record_id: mockRecordId },
          }),
        });

      const recordId = await feishuService.updateRecord(mockRecordId, updateFields);

      expect(recordId).toBe(mockRecordId);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(`/records/${mockRecordId}`),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ fields: updateFields }),
        })
      );
    });
  });

  describe('deleteRecord', () => {
    it('应成功删除记录', async () => {
      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
          }),
        });

      await feishuService.deleteRecord(mockRecordId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(`/records/${mockRecordId}`),
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  describe('findRecordByEmail', () => {
    it('应成功根据邮箱查找记录', async () => {
      const mockRecords = [
        {
          record_id: 'rec1',
          fields: { '姓名': '张三', '投递邮箱': 'zhangsan@example.com' },
        },
      ];

      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: {
              items: mockRecords,
              page_token: '',
              has_more: false,
            },
          }),
        });

      const records = await feishuService.findRecordByEmail('zhangsan@example.com');

      expect(records).toEqual(mockRecords);
    });
  });

  describe('convertToFeishuFields', () => {
    it('应将候选人信息转换为飞书表格字段', () => {
      const fields = feishuService.convertToFeishuFields(mockCandidate, mockEmailSubject);

      expect(fields).toHaveProperty('姓名', '张三');
      expect(fields).toHaveProperty('投递邮箱', 'zhangsan@example.com');
      expect(fields).toHaveProperty('应聘岗位', '前端工程师');
      expect(fields).toHaveProperty('联系电话', '13800138000');
      expect(fields).toHaveProperty('性别', '男');
      expect(fields).toHaveProperty('年龄', 28);
      expect(fields).toHaveProperty('现居地', '北京');
      expect(fields).toHaveProperty('最高学历', '本科');
      expect(fields).toHaveProperty('毕业院校', '北京大学');
      expect(fields).toHaveProperty('专业', '计算机科学与技术');
      expect(fields).toHaveProperty('工作年限', 5);
      expect(fields).toHaveProperty('当前公司', '某某科技有限公司');
      expect(fields).toHaveProperty('当前职位', '高级前端工程师');
      expect(fields).toHaveProperty('期望薪资', '25-35k');
      expect(fields).toHaveProperty('技能特长', 'React, Vue, TypeScript, Node.js');
      expect(fields).toHaveProperty('邮件主题', '应聘前端工程师 - 张三 - 5 年经验');
      expect(fields).toHaveProperty('处理状态', 'pending');
    });

    it('应过滤掉空值字段', () => {
      const minimalCandidate: CandidateInfo = {
        name: '王五',
        email: 'wangwu@example.com',
        position: '后端工程师',
      };

      const fields = feishuService.convertToFeishuFields(minimalCandidate, '应聘后端工程师');

      expect(fields).not.toHaveProperty('联系电话');
      expect(fields).not.toHaveProperty('性别');
      expect(fields).not.toHaveProperty('年龄');
      expect(fields['姓名']).toBe('王五');
      expect(fields['投递邮箱']).toBe('wangwu@example.com');
    });

    it('应正确提取最高学历', () => {
      const candidateWithMultipleEducation: CandidateInfo = {
        name: '赵六',
        email: 'zhaoliu@example.com',
        position: '算法工程师',
        education: [
          { school: '清华大学', major: '计算机', degree: '博士', startDate: '2018-09', endDate: '2023-06' },
          { school: '清华大学', major: '计算机', degree: '本科', startDate: '2014-09', endDate: '2018-06' },
        ],
      };

      const fields = feishuService.convertToFeishuFields(candidateWithMultipleEducation, '应聘算法工程师');

      expect(fields['最高学历']).toBe('博士');
    });
  });

  describe('syncCandidate', () => {
    it('候选人不存在时应创建新记录', async () => {
      // Mock: Token 获取、查找邮箱（无结果）、创建记录（Token 缓存命中）
      mockFetch
        // 1. Token for findRecordByEmail
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        // 2. listRecords (find by email, no results)
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { items: [], page_token: '', has_more: false },
          }),
        })
        // 3. createRecord (Token cached, so only create API call)
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { record_id: mockRecordId },
          }),
        });

      const result = await feishuService.syncCandidate(mockCandidate, mockEmailSubject);

      expect(result.isUpdate).toBe(false);
      expect(result.recordId).toBe(mockRecordId);
    });

    it('候选人已存在时应更新记录', async () => {
      const existingRecord = {
        record_id: mockRecordId,
        fields: { '姓名': '张三', '投递邮箱': 'zhangsan@example.com' },
      };

      // Mock: Token 获取、查找邮箱（有结果）、更新记录
      mockFetch
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { items: [existingRecord], page_token: '', has_more: false },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { tenant_access_token: mockTenantToken, expire: 7200 },
          }),
        })
        .mockResolvedValueOnce({
          json: async () => ({
            code: 0,
            msg: 'success',
            data: { record_id: mockRecordId },
          }),
        });

      const result = await feishuService.syncCandidate(mockCandidate, mockEmailSubject);

      expect(result.isUpdate).toBe(true);
      expect(result.recordId).toBe(mockRecordId);
    });
  });
});
