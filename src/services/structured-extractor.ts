/**
 * 大模型结构化数据提取服务
 * 使用原生 https 模块，避免 ESM 问题
 */

import * as https from 'https';
import { config } from '../config';
import { logger } from '../utils/logger';
import type { Resume, EmailInfo } from './resume-parser';

/**
 * 使用大模型提取结构化数据
 */
export class StructuredExtractor {
  private baseUrl: string;
  private apiKey: string;
  private modelName: string;
  private temperature: number;
  private timeout: number;

  constructor() {
    this.baseUrl = config.llm.baseUrl || 'https://api.deepseek.com/v1';
    this.apiKey = config.llm.apiKey;
    this.modelName = config.llm.modelName;
    this.temperature = config.llm.temperature;
    this.timeout = config.llm.timeout;
  }

  /**
   * 从文本中提取简历信息
   */
  async extractResume(text: string): Promise<Resume> {
    const systemPrompt = `你是一个专业的简历解析助手。请从以下文本中提取求职者的简历信息。

要求：
1. 严格按照 JSON 格式返回数据
2. 如果某些信息不存在，留空或返回空数组
3. 不要添加任何额外说明，只返回 JSON 数据

返回的 JSON 包含以下字段：
- name: 姓名（必填）
- gender: 性别
- age: 年龄
- email: 邮箱
- phone: 电话
- location: 现居地
- position: 应聘岗位
- expectedSalary: 期望薪资
- availableDate: 到岗时间
- selfIntroduction: 自我介绍
- education: 教育背景数组
- workExperience: 工作经历数组
- projectExperience: 项目经历数组
- skills: 技能特长
- languages: 语言能力
- certificates: 证书资质
- summary: 个人总结`;

    const userPrompt = `请从以下简历文本中提取结构化信息：

${text.substring(0, 8000)}`;

    try {
      const response = await this.callLLM(systemPrompt, userPrompt);
      
      if (!response.name) {
        throw new Error('无法提取姓名');
      }

      logger.debug(`简历提取成功：${response.name}`);
      return response;
    } catch (error) {
      logger.error(`简历提取失败：${error}`);
      throw error;
    }
  }

  /**
   * 判断邮件是否为简历投递
   */
  async isResumeEmail(subject: string, body: string): Promise<{
    isResume: boolean;
    confidence: number;
    reason: string;
  }> {
    const systemPrompt = `请判断以下邮件是否为简历投递邮件。

返回 JSON 格式：
{
  "isResume": true/false,
  "confidence": 0-1 之间的数字，
  "reason": "判断理由"
}`;

    const userPrompt = `邮件主题：${subject}

邮件正文：
${body.substring(0, 2000)}`;

    try {
      const response = await this.callLLM(systemPrompt, userPrompt);
      return response as any;
    } catch (error) {
      logger.error(`邮件判断失败：${error}`);
      return this.keywordBasedJudge(subject, body);
    }
  }

  /**
   * 基于关键词的降级判断
   */
  private keywordBasedJudge(subject: string, body: string): {
    isResume: boolean;
    confidence: number;
    reason: string;
  } {
    const resumeKeywords = ['应聘', '简历', '求职', '申请', 'position', 'apply', 'resume', 'CV'];
    const excludeKeywords = ['广告', '推广', '合作', '营销', 'spam'];

    const content = (subject + body).toLowerCase();
    
    for (const keyword of excludeKeywords) {
      if (content.includes(keyword.toLowerCase())) {
        return { isResume: false, confidence: 0.9, reason: `包含排除词：${keyword}` };
      }
    }

    const matchCount = resumeKeywords.filter(k => content.includes(k.toLowerCase())).length;
    return {
      isResume: matchCount >= 2,
      confidence: matchCount / resumeKeywords.length,
      reason: `匹配 ${matchCount}/${resumeKeywords.length} 个关键词`,
    };
  }

  /**
   * 调用大模型
   */
  private async callLLM(systemPrompt: string, userPrompt: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`);
      
      const body = JSON.stringify({
        model: this.modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: this.temperature,
        response_format: { type: 'json_object' },
      });

      const options: https.RequestOptions = {
        hostname: url.hostname,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'Authorization': `Bearer ${this.apiKey}`,
        },
        timeout: this.timeout,
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.choices?.[0]?.message?.content) {
              const content = JSON.parse(parsed.choices[0].message.content);
              resolve(content);
            } else {
              reject(new Error('AI 返回内容为空'));
            }
          } catch (e) {
            reject(new Error(`响应解析失败：${data}`));
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`请求超时 (${this.timeout}ms)`));
      });

      req.write(body);
      req.end();
    });
  }
}

export const structuredExtractor = new StructuredExtractor();
export default structuredExtractor;
