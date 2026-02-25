/**
 * 大模型服务测试 (DeepSeek)
 */

import { LLMService } from '../../src/services/llm';

// Mock fetch
global.fetch = jest.fn();

describe('LLMService', () => {
  let llmService: LLMService;

  const mockAPIResponse = {
    id: 'chatcmpl-mock123',
    choices: [
      {
        message: {
          role: 'assistant',
          content: '',
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 50,
      total_tokens: 150,
    },
  };

  beforeEach(() => {
    llmService = new LLMService();
    jest.clearAllMocks();
  });

  describe('isResumeEmail', () => {
    it('应正确识别简历投递邮件', async () => {
      const resumeEmailResponse = {
        ...mockAPIResponse,
        choices: [
          {
            ...mockAPIResponse.choices[0],
            message: {
              ...mockAPIResponse.choices[0].message,
              content: `{
  "isResume": true,
  "confidence": 0.95,
  "reason": "邮件包含明确的求职意向和简历信息"
}`,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => resumeEmailResponse,
      });

      const result = await llmService.isResumeEmail(
        '应聘前端工程师 - 张三',
        '您好，我对贵公司的前端工程师职位很感兴趣。附件是我的简历，请查收。'
      );

      expect(result.isResume).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.9);
    });

    it('应正确识别非简历邮件', async () => {
      const nonResumeResponse = {
        ...mockAPIResponse,
        choices: [
          {
            ...mockAPIResponse.choices[0],
            message: {
              ...mockAPIResponse.choices[0].message,
              content: `{
  "isResume": false,
  "confidence": 0.9,
  "reason": "邮件内容为广告推广，无求职意向"
}`,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => nonResumeResponse,
      });

      const result = await llmService.isResumeEmail(
        '合作推广邀请',
        '您好，我们是一家营销公司，希望能与贵公司合作推广产品...'
      );

      expect(result.isResume).toBe(false);
    });

    it('API 失败时应降级到关键词匹配', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await llmService.isResumeEmail(
        '应聘软件工程师 - 简历投递',
        '您好，我对贵公司的软件工程师职位很感兴趣，附件是我的简历。'
      );

      // 降级后应基于关键词判断
      expect(result.isResume).toBe(true);
      expect(result.reason).toContain('关键词');
    });
  });

  describe('extractCandidateInfo', () => {
    it('应从邮件中提取候选人信息', async () => {
      const extractResponse = {
        ...mockAPIResponse,
        choices: [
          {
            ...mockAPIResponse.choices[0],
            message: {
              ...mockAPIResponse.choices[0].message,
              content: `{
  "name": "张三",
  "email": "zhangsan@example.com",
  "phone": "13800138000",
  "position": "前端工程师",
  "selfIntroduction": "您好，我对贵公司的前端工程师职位很感兴趣。我有 5 年前端开发经验。",
  "gender": "男",
  "age": "28",
  "location": "北京"
}`,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => extractResponse,
      });

      const result = await llmService.extractCandidateInfo(
        '应聘前端工程师 - 张三',
        `您好，

我叫张三，今年 28 岁，现居北京。我对贵公司的前端工程师职位很感兴趣。

我有 5 年前端开发经验，熟悉 React、Vue 等框架。
联系电话：13800138000
邮箱：zhangsan@example.com

期待您的回复！`
      );

      expect(result.isSuccess).toBe(true);
      expect(result.data?.name).toBe('张三');
      expect(result.data?.email).toBe('zhangsan@example.com');
      expect(result.data?.phone).toBe('13800138000');
      expect(result.data?.position).toBe('前端工程师');
    });

    it('缺少必要字段时应返回失败', async () => {
      const incompleteResponse = {
        ...mockAPIResponse,
        choices: [
          {
            ...mockAPIResponse.choices[0],
            message: {
              ...mockAPIResponse.choices[0].message,
              content: `{
  "email": "unknown@example.com",
  "position": "工程师"
}`,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => incompleteResponse,
      });

      const result = await llmService.extractCandidateInfo(
        '求职',
        '您好，我想找工作。'
      );

      expect(result.isSuccess).toBe(false);
      expect(result.error).toContain('必要字段');
    });

    it('无法解析 JSON 时应返回失败', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...mockAPIResponse,
          choices: [
            {
              message: {
                content: '这是一个无效的响应，不是 JSON 格式',
              },
            },
          ],
        }),
      });

      const result = await llmService.extractCandidateInfo(
        '应聘工程师',
        '邮件内容'
      );

      expect(result.isSuccess).toBe(false);
      expect(result.error).toContain('无法解析');
    });
  });

  describe('parseResumeFromPDF', () => {
    it('应从 PDF 文本中提取结构化简历信息', async () => {
      const pdfResponse = {
        ...mockAPIResponse,
        choices: [
          {
            ...mockAPIResponse.choices[0],
            message: {
              ...mockAPIResponse.choices[0].message,
              content: `{
  "name": "李四",
  "email": "lisi@example.com",
  "phone": "13900139000",
  "gender": "女",
  "age": "26",
  "location": "上海",
  "education": [
    {
      "school": "复旦大学",
      "major": "软件工程",
      "degree": "硕士",
      "startDate": "2019-09",
      "endDate": "2022-06"
    }
  ],
  "workExperience": [
    {
      "company": "某某科技公司",
      "position": "前端开发工程师",
      "startDate": "2022-07",
      "endDate": "至今",
      "description": "负责公司核心产品开发"
    }
  ],
  "skills": "React, Vue, TypeScript, Node.js"
}`,
            },
          },
        ],
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => pdfResponse,
      });

      const pdfText = `
李四
邮箱：lisi@example.com | 电话：13900139000
现居地：上海

教育背景
复旦大学 | 软件工程 | 硕士 | 2019.09 - 2022.06

工作经历
某某科技公司 | 前端开发工程师 | 2022.07 - 至今
- 负责公司核心产品开发
- 使用 React 和 TypeScript 构建前端应用

专业技能
React, Vue, TypeScript, Node.js
      `;

      const result = await llmService.parseResumeFromPDF(pdfText);

      expect(result.isSuccess).toBe(true);
      expect(result.data?.name).toBe('李四');
      expect(result.data?.education?.[0]?.school).toBe('复旦大学');
      expect(result.data?.education?.[0]?.degree).toBe('硕士');
      expect(result.data?.workExperience?.[0]?.company).toBe('某某科技公司');
    });
  });

  describe('chat API 调用', () => {
    it('API 请求超时应抛出异常', async () => {
      (global.fetch as jest.Mock).mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Timeout')), 10000);
          })
      );

      await expect(
        llmService.isResumeEmail('主题', '内容')
      ).rejects.toThrow('超时');
    });

    it('API 返回错误状态码时应抛出异常', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Invalid API key',
      });

      await expect(
        llmService.isResumeEmail('主题', '内容')
      ).rejects.toThrow('401');
    });
  });
});
