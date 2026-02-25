/**
 * 大模型服务 (支持 DeepSeek、豆包等 OpenAI 兼容 API)
 */

import fetch from 'node-fetch';
import { config } from '../config';
import { logger } from '../utils/logger';
import { CandidateInfo, LLMParseResult, ResumeEmailCheck } from '../types';

/**
 * OpenAI 兼容的聊天消息
 */
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * OpenAI 兼容的 API 响应
 */
interface ChatCompletionResponse {
  id: string;
  choices: Array<{
    message: ChatMessage;
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * 大模型服务类
 */
export class LLMService {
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
   * 判断邮件是否为简历投递
   * @param subject 邮件主题
   * @param body 邮件正文
   */
  async isResumeEmail(subject: string, body: string): Promise<ResumeEmailCheck> {
    const systemPrompt = `你是一个专业的招聘助手，请判断以下邮件是否为简历投递邮件。
请根据邮件的主题和正文内容判断，关注是否包含：
- 求职意向表达
- 个人简历信息
- 附件简历提及

请返回 JSON 格式：
{
  "isResume": true/false,
  "confidence": 0-1 之间的数字,
  "reason": "判断理由"
}`;

    const userPrompt = `邮件主题：${subject}

邮件正文：
${body.substring(0, 2000)}`;

    try {
      const response = await this.chat(systemPrompt, userPrompt);
      
      // 尝试解析 JSON 响应
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]) as ResumeEmailCheck;
        logger.debug(`邮件判断结果：${JSON.stringify(result)}`);
        return result;
      }
      
      // 如果无法解析 JSON，基于关键词简单判断
      const resumeKeywords = ['应聘', '简历', '求职', '申请', 'position', 'apply', 'resume', 'CV'];
      const content = (subject + body).toLowerCase();
      const matchCount = resumeKeywords.reduce((count, keyword) => 
        count + (content.includes(keyword.toLowerCase()) ? 1 : 0), 0);
      
      return {
        isResume: matchCount >= 2,
        confidence: matchCount / resumeKeywords.length,
        reason: '无法解析 AI 响应，基于关键词判断',
      };
    } catch (error) {
      logger.error(`判断邮件类型失败：${error}`);
      return {
        isResume: false,
        confidence: 0,
        reason: `分析失败：${error}`,
      };
    }
  }

  /**
   * 从邮件内容中提取求职信息
   * @param subject 邮件主题
   * @param body 邮件正文
   */
  async extractCandidateInfo(subject: string, body: string): Promise<LLMParseResult> {
    const systemPrompt = `你是一个专业的简历信息提取助手，请从以下邮件内容中提取求职者的关键信息。

请提取以下字段（如果信息不存在则留空）：
- name: 姓名
- email: 邮箱地址
- phone: 联系电话
- position: 应聘岗位
- selfIntroduction: 自我介绍/求职信
- gender: 性别（男/女/未知）
- age: 年龄（数字）
- location: 现居地
- education: 教育背景数组，每项包含 school(学校), major(专业), degree(学历), startDate(开始时间), endDate(结束时间)
- workExperience: 工作经历数组，每项包含 company(公司), position(职位), startDate(开始时间), endDate(结束时间), description(描述)
- skills: 专业技能
- expectedSalary: 期望薪资
- availableDate: 到岗时间

请直接返回 JSON 格式，不要包含其他说明文字。`;

    const userPrompt = `邮件主题：${subject}

邮件正文：
${body.substring(0, 3000)}`;

    try {
      const response = await this.chat(systemPrompt, userPrompt);
      
      // 尝试解析 JSON 响应
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const candidateInfo = JSON.parse(jsonMatch[0]) as CandidateInfo;
        
        // 验证必要字段
        if (!candidateInfo.name || !candidateInfo.email) {
          return {
            isSuccess: false,
            error: '缺少必要字段（姓名或邮箱）',
          };
        }
        
        logger.debug(`候选人信息提取成功：${candidateInfo.name}`);
        return {
          isSuccess: true,
          data: candidateInfo,
        };
      }
      
      return {
        isSuccess: false,
        error: '无法解析 AI 响应为 JSON 格式',
      };
    } catch (error) {
      logger.error(`提取候选人信息失败：${error}`);
      return {
        isSuccess: false,
        error: `提取失败：${error}`,
      };
    }
  }

  /**
   * 从 PDF 文本内容中提取结构化简历信息
   * @param pdfText PDF 解析后的文本
   */
  async parseResumeFromPDF(pdfText: string): Promise<LLMParseResult> {
    const systemPrompt = `你是一个专业的简历解析助手，请从以下 PDF 简历文本中提取结构化的求职者信息。

请提取以下字段（如果信息不存在则留空）：
- name: 姓名
- email: 邮箱地址
- phone: 联系电话
- gender: 性别（男/女/未知）
- age: 年龄（数字字符串）
- location: 现居地
- education: 教育背景数组，每项包含 school(学校), major(专业), degree(学历), startDate(开始时间), endDate(结束时间)
- workExperience: 工作经历数组，每项包含 company(公司), position(职位), startDate(开始时间), endDate(结束时间), description(描述)
- projectExperience: 项目经历数组，每项包含 name(项目名称), description(描述), startDate(开始时间), endDate(结束时间)
- skills: 专业技能
- languages: 语言能力
- certificates: 证书资质
- expectedSalary: 期望薪资
- availableDate: 到岗时间
- summary: 个人总结

请直接返回 JSON 格式，不要包含其他说明文字。`;

    const userPrompt = `简历内容：
${pdfText.substring(0, 5000)}`;

    try {
      const response = await this.chat(systemPrompt, userPrompt, 0.1);
      
      // 尝试解析 JSON 响应
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const candidateInfo = JSON.parse(jsonMatch[0]) as CandidateInfo;
        
        if (!candidateInfo.name) {
          return {
            isSuccess: false,
            error: '无法从 PDF 中提取姓名',
          };
        }
        
        logger.debug(`PDF 简历解析成功：${candidateInfo.name}`);
        return {
          isSuccess: true,
          data: candidateInfo,
        };
      }
      
      return {
        isSuccess: false,
        error: '无法解析 AI 响应为 JSON 格式',
      };
    } catch (error) {
      logger.error(`解析 PDF 简历失败：${error}`);
      return {
        isSuccess: false,
        error: `解析失败：${error}`,
      };
    }
  }

  /**
   * 通用聊天方法
   * @param systemPrompt 系统提示词
   * @param userPrompt 用户输入
   * @param temperature 温度参数
   */
  private async chat(
    systemPrompt: string,
    userPrompt: string,
    temperature?: number
  ): Promise<string> {
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    const url = `${this.baseUrl.replace(/\/$/, '')}/chat/completions`;
    
    logger.debug(`调用大模型 API: ${url}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelName,
          messages,
          temperature: temperature ?? this.temperature,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API 请求失败 (${response.status}): ${errorText}`);
      }

      const data = await response.json() as ChatCompletionResponse;
      const content = data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('AI 返回内容为空');
      }

      logger.debug(`大模型响应：${content.substring(0, 200)}...`);
      return content;
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error).name === 'AbortError') {
        throw new Error(`大模型 API 请求超时 (${this.timeout}ms)`);
      }
      throw error;
    }
  }
}

export const llmService = new LLMService();
export default llmService;
