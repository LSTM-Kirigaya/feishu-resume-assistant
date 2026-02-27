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
   * 基于简历与邮件全文 + 所有数据表，在同一个上下文中由大模型判断应录入哪张表或拒绝
   * 不再依赖「应聘岗位」字段，而是综合 PDF 内容、邮件内容与数据表语义进行匹配
   * @param content 简历与邮件全文
   * @param tables 所有可选数据表（表名通常对应招聘岗位）
   * @returns 匹配的表信息，或拒绝原因
   */
  async matchTableForResume(
    content: { pdfText: string; emailSubject: string; emailBody: string },
    tables: { tableId: string; tableName: string; description?: string }[]
  ): Promise<{ tableId: string; tableName: string; reason: string } | { reject: true; reason: string }> {
    if (tables.length === 0) {
      return { reject: true, reason: '多维表格中没有可用的数据表' };
    }

    // 表名与描述分开展示，避免大模型返回带描述导致匹配失败
    const tableList = tables
      .map(t => `- 表名：${t.tableName}${t.description ? ` | 说明：${t.description}` : ''}`)
      .join('\n');
    const pdfSnippet = (content.pdfText || '').trim().substring(0, 6000);

    const systemPrompt = `你是一个招聘数据表匹配助手。你需要根据求职者的简历内容、邮件主题和正文，综合判断应将此简历录入哪一张数据表，或拒绝录入。

数据表通常代表不同的招聘岗位或职位类型。请结合以下信息做出判断：
1. 简历中的技能、经历、学历、自我描述
2. 邮件主题和正文中可能透露的应聘意向（如「应聘XX岗位」）
3. 若简历未明确写明岗位，可根据技能和经历推断最匹配的表

严格按以下 JSON 格式返回（不要添加其他内容）：
- action: "accept" 或 "reject"
- tableName: 当 action 为 "accept" 时，必须填写下方「可选数据表」中某一项的【表名】（仅表名，不要包含「说明」部分）；为 "reject" 时省略
- reason: 简要说理由（如：技能与「前端工程师」匹配；或：未找到匹配岗位，拒绝录入）`;

    const userPrompt = `【可选数据表】
${tableList}

【简历内容（PDF 解析）】
${pdfSnippet || '（无 PDF 内容）'}

【邮件主题】
${content.emailSubject || '（无）'}

【邮件正文】
${content.emailBody ? content.emailBody.substring(0, 2000) : '（无）'}

请根据上述简历与邮件的整体内容，判断应录入哪张表，或是否拒绝。若录入，tableName 仅填「表名」列的值，不要加说明。`;

    try {
      const response = await this.callLLM(systemPrompt, userPrompt) as {
        action?: string;
        tableName?: string;
        reason?: string;
      };

      if (response.action === 'reject' || !response.tableName) {
        const reason = (response.reason || '未找到匹配的数据表').trim();
        logger.info(`大模型判定拒绝录入：${reason}`);
        return { reject: true, reason };
      }

      const trimmedName = (response.tableName || '').trim().replace(/[（(].*[）)]$/, '').trim();
      const matched = tables.find(t => t.tableName === response.tableName || t.tableName === trimmedName);
      if (!matched) {
        logger.warn(`大模型返回的表名 "${response.tableName}" 不在候选列表中，拒绝录入`);
        return { reject: true, reason: `返回的表名 "${response.tableName}" 与现有数据表不匹配` };
      }

      logger.info(`大模型匹配到数据表：${matched.tableName}，理由：${response.reason || '-'}`);
      return { tableId: matched.tableId, tableName: matched.tableName, reason: response.reason || '' };
    } catch (error) {
      logger.error(`大模型表匹配失败：${error}`);
      return { reject: true, reason: `表匹配调用失败：${error}` };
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
