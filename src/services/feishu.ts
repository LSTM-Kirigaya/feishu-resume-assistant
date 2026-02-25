/**
 * 飞书多维表格服务
 * 
 * 提供飞书多维表格的 CRUD 操作
 * API 文档：https://open.feishu.cn/document/ukTMukTMukTM/uEjNwUjLxYDM14SM2ATN
 */

import { config } from '../config';
import { logger } from '../utils/logger';
import { CandidateInfo, ResumeRecord } from '../types';

/**
 * Fetch 函数类型
 */
interface FetchLike {
  (url: string, init?: RequestInit): Promise<ResponseLike>;
}

interface ResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<any>;
  text(): Promise<string>;
}

/**
 * 飞书 API 响应类型
 */
interface FeishuResponse<T> {
  code: number;
  msg: string;
  data?: T;
}

/**
 * 多维表格记录结构
 */
interface BitableRecord {
  record_id: string;
  fields: Record<string, any>;
}

/**
 * 多维表格记录列表响应
 */
interface BitableRecordList {
  items: BitableRecord[];
  page_token: string;
  has_more: boolean;
}

/**
 * 飞书服务类
 */
export class FeishuService {
  private baseUrl: string;
  private bitableToken: string;
  private tableId: string;
  private tenantAccessToken?: string;
  private tokenExpireTime?: number;
  private fetchFn: FetchLike;

  constructor(fetchFn?: FetchLike) {
    this.baseUrl = config.feishu.baseUrl || 'https://open.feishu.cn';
    this.bitableToken = config.feishu.bitableToken;
    this.tableId = config.feishu.tableId;
    // 支持依赖注入 fetch，便于测试
    this.fetchFn = fetchFn || global.fetch;
  }

  /**
   * 获取租户访问 Token
   */
  async getTenantAccessToken(): Promise<string> {
    // 如果 token 存在且未过期，直接返回
    if (this.tenantAccessToken && this.tokenExpireTime && Date.now() < this.tokenExpireTime) {
      return this.tenantAccessToken;
    }

    const url = `${this.baseUrl}/open-apis/auth/v3/tenant_access_token/internal`;
    
    logger.debug(`请求飞书 Token: ${url}`);
    logger.debug(`App ID: ${config.feishu.appId}`);
    
    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        app_id: config.feishu.appId,
        app_secret: config.feishu.appSecret,
      }),
    });

    logger.debug(`飞书响应状态：${response.status}`);
    
    const result = await response.json() as FeishuResponse<{ tenant_access_token: string; expire: number }>;
    
    logger.debug(`飞书响应数据：${JSON.stringify(result)}`);
    
    if (result.code !== 0) {
      throw new Error(`获取飞书 Token 失败 (code=${result.code}): ${result.msg}`);
    }
    
    // 飞书内部应用返回格式：code, expire, msg, tenant_access_token (没有 data 包装)
    // 标准应用返回格式：code, msg, data: { tenant_access_token, expire }
    let token: string;
    let expire: number;
    
    if (result.data && result.data.tenant_access_token) {
      // 标准应用格式
      token = result.data.tenant_access_token;
      expire = result.data.expire;
    } else if ((result as any).tenant_access_token) {
      // 内部应用格式
      token = (result as any).tenant_access_token;
      expire = (result as any).expire;
    } else {
      throw new Error(`获取飞书 Token 失败：响应格式异常`);
    }

    this.tenantAccessToken = token;
    // 提前 5 分钟过期
    this.tokenExpireTime = Date.now() + (expire - 300) * 1000;
    
    logger.debug('飞书 Tenant Access Token 获取成功');
    return this.tenantAccessToken;
  }

  /**
   * 获取表格字段信息
   */
  async getTableFields(): Promise<any[]> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/fields`;

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<{ items: any[] }>;
    
    if (result.code !== 0) {
      throw new Error(`获取表格字段失败：${result.msg}`);
    }

    return result.data?.items || [];
  }

  /**
   * 创建记录
   * @param fields 记录字段
   * @returns 记录 ID
   */
  async createRecord(fields: Record<string, any>): Promise<string> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/records`;

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields,
      }),
    });

    const result = await response.json() as FeishuResponse<{ record_id: string }>;
    
    if (result.code !== 0) {
      throw new Error(`创建记录失败：${result.msg}`);
    }

    logger.info(`飞书多维表格记录创建成功：${result.data!.record_id}`);
    return result.data!.record_id;
  }

  /**
   * 读取记录
   * @param recordId 记录 ID
   * @returns 记录字段
   */
  async getRecord(recordId: string): Promise<Record<string, any>> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/records/${recordId}`;

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<BitableRecord>;
    
    if (result.code !== 0) {
      throw new Error(`获取记录失败：${result.msg}`);
    }

    return result.data!.fields;
  }

  /**
   * 查询记录列表
   * @param filter 过滤条件
   * @returns 记录列表
   */
  async listRecords(filter?: {
    fieldName?: string;
    fieldValue?: string;
  }): Promise<BitableRecord[]> {
    const token = await this.getTenantAccessToken();
    
    let url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/records`;
    const params = new URLSearchParams();
    
    if (filter?.fieldName && filter?.fieldValue) {
      params.append('filter', JSON.stringify({
        conjunction: 'and',
        conditions: [{
          field_name: filter.fieldName,
          operator: 'is',
          value: filter.fieldValue,
        }],
      }));
    }
    
    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<BitableRecordList>;
    
    if (result.code !== 0) {
      throw new Error(`查询记录失败：${result.msg}`);
    }

    return result.data?.items || [];
  }

  /**
   * 更新记录
   * @param recordId 记录 ID
   * @param fields 更新字段
   * @returns 记录 ID
   */
  async updateRecord(recordId: string, fields: Record<string, any>): Promise<string> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/records/${recordId}`;

    const response = await this.fetchFn(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields,
      }),
    });

    const result = await response.json() as FeishuResponse<{ record_id: string }>;
    
    if (result.code !== 0) {
      throw new Error(`更新记录失败：${result.msg}`);
    }

    logger.info(`飞书多维表格记录更新成功：${result.data!.record_id}`);
    return result.data!.record_id;
  }

  /**
   * 删除记录
   * @param recordId 记录 ID
   */
  async deleteRecord(recordId: string): Promise<void> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${this.tableId}/records/${recordId}`;

    const response = await this.fetchFn(url, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<null>;
    
    if (result.code !== 0) {
      throw new Error(`删除记录失败：${result.msg}`);
    }

    logger.info(`飞书多维表格记录删除成功：${recordId}`);
  }

  /**
   * 根据邮箱查找记录（用于去重）
   * @param email 邮箱地址
   * @returns 记录列表
   */
  async findRecordByEmail(email: string): Promise<BitableRecord[]> {
    return this.listRecords({
      fieldName: '投递邮箱',
      fieldValue: email,
    });
  }

  /**
   * 将候选人信息转换为飞书表格字段
   * @param candidate 候选人信息
   * @param emailSubject 邮件主题
   * @returns 飞书表格字段
   */
  convertToFeishuFields(
    candidate: CandidateInfo,
    emailSubject: string
  ): Record<string, any> {
    const fields: Record<string, any> = {
      '姓名': candidate.name,
      '投递邮箱': candidate.email,
      '应聘岗位': candidate.position,
      '自我介绍': candidate.selfIntroduction || '',
      '联系电话': candidate.phone || '',
      '性别': candidate.gender || '',
      '年龄': candidate.age ? parseInt(candidate.age) : undefined,
      '现居地': candidate.location || '',
      '最高学历': this.extractHighestDegree(candidate.education),
      '毕业院校': candidate.education?.[0]?.school || '',
      '专业': candidate.education?.[0]?.major || '',
      '工作年限': this.calculateWorkYears(candidate.workExperience),
      '当前公司': candidate.workExperience?.[0]?.company || '',
      '当前职位': candidate.workExperience?.[0]?.position || '',
      '期望薪资': candidate.expectedSalary || '',
      '到岗时间': candidate.availableDate || '',
      '技能特长': candidate.skills || '',
      '投递时间': new Date().toISOString(),
      '邮件主题': emailSubject,
      '处理状态': 'pending',
    };

    // 过滤掉空值
    Object.keys(fields).forEach(key => {
      if (fields[key] === undefined || fields[key] === null || fields[key] === '') {
        delete fields[key];
      }
    });

    return fields;
  }

  /**
   * 提取最高学历
   */
  private extractHighestDegree(education?: any[]): string {
    if (!education || education.length === 0) return '';
    
    const degreeOrder = ['博士', '硕士', '本科', '专科'];
    const degrees = education.map(e => e.degree).filter(Boolean);
    
    for (const degree of degreeOrder) {
      if (degrees.includes(degree)) return degree;
    }
    
    return degrees[0] || '';
  }

  /**
   * 计算工作年限
   */
  private calculateWorkYears(workExperience?: any[]): number | undefined {
    if (!workExperience || workExperience.length === 0) return undefined;
    
    let totalMonths = 0;
    workExperience.forEach(exp => {
      if (exp.startDate && exp.endDate) {
        const start = new Date(exp.startDate);
        const end = new Date(exp.endDate);
        const months = (end.getFullYear() - start.getFullYear()) * 12 + 
                       (end.getMonth() - start.getMonth());
        totalMonths += Math.max(0, months);
      }
    });
    
    return Math.round(totalMonths / 12);
  }

  /**
   * 同步候选人信息到飞书多维表格
   * @param candidate 候选人信息
   * @param emailSubject 邮件主题
   * @returns 记录 ID
   */
  async syncCandidate(
    candidate: CandidateInfo,
    emailSubject: string
  ): Promise<{ recordId: string; isUpdate: boolean }> {
    // 先检查是否已存在（根据邮箱去重）
    const existingRecords = await this.findRecordByEmail(candidate.email);
    
    const fields = this.convertToFeishuFields(candidate, emailSubject);
    
    if (existingRecords.length > 0) {
      // 更新已有记录
      const recordId = existingRecords[0].record_id;
      await this.updateRecord(recordId, fields);
      logger.info(`更新已有候选人记录：${candidate.email}`);
      return { recordId, isUpdate: true };
    } else {
      // 创建新记录
      const recordId = await this.createRecord(fields);
      logger.info(`创建新候选人记录：${candidate.email}`);
      return { recordId, isUpdate: false };
    }
  }
}

export const feishuService = new FeishuService();
export default feishuService;
