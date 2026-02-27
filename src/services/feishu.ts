/**
 * 飞书多维表格服务
 * 
 * 提供飞书多维表格的 CRUD 操作
 * API 文档：https://open.feishu.cn/document/ukTMukTMukTM/uEjNwUjLxYDM14SM2ATN
 */

import { config } from '../config';
import { logger } from '../utils/logger';
import { structuredExtractor } from './structured-extractor';
import { CandidateInfo, ResumeRecord } from '../types';
import { PRD_FIELDS, type PrdFieldDef } from '../config/prd-fields';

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
 * 数据表信息
 */
export interface TableInfo {
  tableId: string;
  tableName: string;
  description?: string;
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
  private personalAccessToken?: string;
  private fetchFn: FetchLike;

  constructor(fetchFn?: FetchLike) {
    // 使用飞书开放平台 API 地址
    this.baseUrl = 'https://open.feishu.cn';
    this.bitableToken = config.feishu.bitableToken;
    this.tableId = config.feishu.tableId;
    // 优先使用个人访问令牌
    this.personalAccessToken = process.env.FEISHU_PERSONAL_ACCESS_TOKEN;
    // 支持依赖注入 fetch，便于测试
    this.fetchFn = fetchFn || global.fetch;
  }

  /**
   * 获取租户访问 Token（或使用个人访问令牌）
   */
  async getTenantAccessToken(): Promise<string> {
    // 如果配置了个人访问令牌，直接使用
    if (this.personalAccessToken) {
      logger.debug('使用个人访问令牌');
      return this.personalAccessToken;
    }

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
   * @param tableId 表格 ID（可选，默认使用配置的 tableId）
   */
  async getTableFields(tableId?: string): Promise<any[]> {
    const targetTableId = tableId || this.tableId;
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${targetTableId}/fields`;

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
   * 创建字段
   * @param tableId 表格 ID
   * @param field 字段定义
   */
  async createField(
    tableId: string,
    field: { field_name: string; type: number; options?: string[] }
  ): Promise<string> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${tableId}/fields`;

    const body: Record<string, any> = {
      field_name: field.field_name,
      type: field.type,
    };
    if (field.type === 3 && field.options?.length) {
      body.single_select = {
        options: field.options.map((opt) => ({ name: opt })),
      };
    }
    // type 9 附件：飞书 API 可能不支持通过接口创建，失败时需在飞书 UI 手动添加

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const result = await response.json() as FeishuResponse<{ field: { field_id: string } }>;

    if (result.code !== 0) {
      throw new Error(`创建字段失败：${result.msg}`);
    }

    return result.data?.field?.field_id || '';
  }

  /**
   * 确保数据表字段与 PRD 一致，缺失则创建
   * @param tableId 表格 ID
   * @param prdFields 可选，默认使用 PRD_FIELDS
   * @returns 新增的字段数量
   */
  async ensureTableFieldsMatchPrd(
    tableId: string,
    prdFields: PrdFieldDef[] = PRD_FIELDS
  ): Promise<number> {
    const existing = await this.getTableFields(tableId);
    const existingNames = new Set(existing.map((f: any) => f.field_name));
    let created = 0;

    for (const field of prdFields) {
      if (existingNames.has(field.field_name)) continue;

      try {
        await this.createField(tableId, field);
        created++;
        logger.info(`创建字段：${field.field_name} (表格：${tableId})`);
        existingNames.add(field.field_name);
        await new Promise((r) => setTimeout(r, 200));
      } catch (err) {
        logger.warn(`创建字段 ${field.field_name} 失败：${err}`);
      }
    }

    return created;
  }

  /**
   * 获取所有数据表列表
   * @returns 数据表列表
   */
  async listAllTables(): Promise<TableInfo[]> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables`;

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<{ items: Array<{ table_id: string; name: string; description?: string }> }>;

    if (result.code !== 0) {
      throw new Error(`获取数据表列表失败：${result.msg}`);
    }

    return (result.data?.items || []).map(item => ({
      tableId: item.table_id,
      tableName: item.name,
      description: item.description,
    }));
  }

  /**
   * 计算两个字符串的相似度（使用编辑距离）
   * @param str1 字符串 1
   * @param str2 字符串 2
   * @returns 相似度 (0-1)
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();

    // 完全匹配
    if (s1 === s2) return 1;

    // 包含关系 - 提高包含关系的相似度分数
    if (s1.includes(s2) || s2.includes(s1)) {
      const ratio = Math.min(s1.length, s2.length) / Math.max(s1.length, s2.length);
      return 0.75 + ratio * 0.25;
    }

    // 关键词重叠：表格名包含岗位中的连续子串（至少2字），如「技术工程师」与「技术类型岗位招聘」共享「技术」
    for (let len = Math.min(s1.length, s2.length); len >= 2; len--) {
      for (let i = 0; i <= s1.length - len; i++) {
        const substr = s1.substring(i, i + len);
        if (s2.includes(substr)) {
          const ratio = len / Math.max(s1.length, s2.length);
          return 0.5 + ratio * 0.4;
        }
      }
    }

    // 编辑距离算法
    const matrix: number[][] = [];
    for (let i = 0; i <= s1.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= s2.length; j++) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= s1.length; i++) {
      for (let j = 1; j <= s2.length; j++) {
        if (s1[i - 1] === s2[j - 1]) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    const editDistance = matrix[s1.length][s2.length];
    const maxLength = Math.max(s1.length, s2.length);
    
    // 使用更平滑的相似度计算
    return 1 - (editDistance / maxLength) * 0.8;
  }

  /**
   * 根据岗位名称查找最匹配的数据表
   * 必须先获取所有数据表，再找出与应聘岗位最相关的表；无匹配时拒绝录入
   * @param position 岗位名称（应聘岗位）
   * @param threshold 匹配阈值 (默认 0.6)
   * @returns 匹配的数据表信息，未找到返回 null
   */
  async findMatchingTable(position: string, threshold: number = 0.6): Promise<TableInfo | null> {
    // 岗位为空时不予匹配，拒绝录入
    const trimmedPosition = (position || '').trim();
    if (!trimmedPosition) {
      logger.warn('应聘岗位为空，无法进行数据表匹配');
      return null;
    }

    const tables = await this.listAllTables();
    logger.debug(`获取到 ${tables.length} 个数据表：${tables.map(t => t.tableName).join(', ')}`);

    if (tables.length === 0) {
      return null;
    }

    // 计算每个表格与岗位名称的相似度，选出最相关的表
    const matches = tables
      .map(table => ({
        table,
        similarity: this.calculateSimilarity(trimmedPosition, table.tableName),
      }))
      .filter(match => match.similarity >= threshold)
      .sort((a, b) => b.similarity - a.similarity);

    if (matches.length === 0) {
      return null;
    }

    logger.info(`岗位 "${trimmedPosition}" 匹配到数据表 "${matches[0].table.tableName}" (相似度：${matches[0].similarity.toFixed(2)})`);
    return matches[0].table;
  }

  /**
   * 基于简历与邮件全文在 LLM 上下文中匹配数据表
   * 将 PDF 内容、邮件内容与所有数据表放在同一上下文中，由大模型综合判断应录入哪张表或拒绝
   * 不再依赖「应聘岗位」字段，避免因未提取到岗位而误拒
   * @param pdfText 简历 PDF 解析后的全文
   * @param emailSubject 邮件主题
   * @param emailBody 邮件正文
   * @returns 匹配的数据表，或拒绝信息（含原因）
   */
  async findMatchingTableByContent(
    pdfText: string,
    emailSubject: string,
    emailBody: string
  ): Promise<TableInfo | { skipReason: string }> {
    const tables = await this.listAllTables();
    logger.debug(`获取到 ${tables.length} 个数据表：${tables.map(t => t.tableName).join(', ')}`);

    if (tables.length === 0) {
      return { skipReason: '多维表格中没有可用的数据表' };
    }

    const result = await structuredExtractor.matchTableForResume(
      { pdfText, emailSubject, emailBody },
      tables
    );

    if ('reject' in result && result.reject) {
      logger.warn(`数据表匹配拒绝：${result.reason}`);
      return { skipReason: result.reason };
    }

    const matched = result as { tableId: string; tableName: string; reason: string };
    return { tableId: matched.tableId, tableName: matched.tableName, description: matched.reason };
  }

  /**
   * 上传文件到飞书云文档，供多维表格附件字段使用
   * @param filePath 本地文件路径
   * @returns file_token
   */
  async uploadMedia(filePath: string): Promise<string> {
    const fs = await import('fs');
    const path = await import('path');
    const https = await import('https');
    const FormData = (await import('form-data')).default;

    if (!fs.existsSync(filePath)) {
      throw new Error(`文件不存在：${filePath}`);
    }

    const token = await this.getTenantAccessToken();
    const fileName = path.basename(filePath);
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;

    const form = new FormData();
    form.append('file_name', fileName);
    form.append('parent_type', 'bitable_file');
    form.append('parent_node', this.bitableToken);
    form.append('size', String(fileSize));
    form.append('file', fs.createReadStream(filePath), {
      filename: fileName,
      contentType: 'application/pdf',
    });

    const text = await new Promise<string>((resolve, reject) => {
      const url = new URL(`${this.baseUrl}/open-apis/drive/v1/medias/upload_all`);
      const req = https.request(
        {
          hostname: url.hostname,
          path: url.pathname,
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            ...form.getHeaders(),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => resolve(data));
        }
      );
      req.on('error', reject);
      form.pipe(req);
    });

    let result: FeishuResponse<{ file_token: string }>;
    try {
      result = JSON.parse(text) as FeishuResponse<{ file_token: string }>;
    } catch {
      logger.debug(`上传响应(非JSON)：${text.substring(0, 500)}`);
      throw new Error(`上传文件失败：API 返回非 JSON 格式`);
    }

    if (result.code !== 0) {
      throw new Error(`上传文件失败：${result.msg}`);
    }

    const fileToken = result.data?.file_token;
    if (!fileToken) {
      throw new Error(`上传成功但未返回 file_token`);
    }

    logger.info(`文件上传成功：${fileName} -> ${fileToken}`);
    return fileToken;
  }

  /**
   * 从 Buffer 上传文件到飞书云文档
   * @param buffer 文件内容
   * @param fileName 文件名
   * @returns file_token
   */
  async uploadMediaFromBuffer(buffer: Buffer, fileName: string): Promise<string> {
    const https = await import('https');
    const FormData = (await import('form-data')).default;

    const token = await this.getTenantAccessToken();

    const form = new FormData();
    form.append('file_name', fileName);
    form.append('parent_type', 'bitable_file');
    form.append('parent_node', this.bitableToken);
    form.append('size', String(buffer.length));
    form.append('file', buffer, {
      filename: fileName,
      contentType: 'application/pdf',
    });

    const text = await new Promise<string>((resolve, reject) => {
      const url = new URL(`${this.baseUrl}/open-apis/drive/v1/medias/upload_all`);
      const req = https.request(
        {
          hostname: url.hostname,
          path: url.pathname,
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            ...form.getHeaders(),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => resolve(data));
        }
      );
      req.on('error', reject);
      form.pipe(req);
    });

    let result: FeishuResponse<{ file_token: string }>;
    try {
      result = JSON.parse(text) as FeishuResponse<{ file_token: string }>;
    } catch {
      logger.debug(`上传响应(非JSON)：${text.substring(0, 500)}`);
      throw new Error(`上传文件失败：API 返回非 JSON 格式`);
    }

    if (result.code !== 0) {
      throw new Error(`上传文件失败：${result.msg}`);
    }

    const fileToken = result.data?.file_token;
    if (!fileToken) {
      throw new Error(`上传成功但未返回 file_token`);
    }

    logger.info(`文件上传成功：${fileName} -> ${fileToken}`);
    return fileToken;
  }

  /**
   * 下载消息中的附件文件
   * API: GET /open-apis/im/v1/messages/{message_id}/resources/{file_key}?type=file
   * @param messageId 消息 ID
   * @param fileKey 文件 key（来自消息 content.file_key）
   */
  async downloadMessageFile(messageId: string, fileKey: string): Promise<Buffer> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/im/v1/messages/${messageId}/resources/${fileKey}?type=file`;

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`下载消息附件失败 (${response.status}): ${text}`);
    }

    const resp = response as { arrayBuffer?: () => Promise<ArrayBuffer>; buffer?: () => Promise<Buffer> };
    if (resp.arrayBuffer) {
      const arrayBuffer = await resp.arrayBuffer();
      return Buffer.from(arrayBuffer);
    }
    if (typeof (resp as any).buffer === 'function') {
      return await (resp as any).buffer();
    }
    throw new Error('无法获取响应二进制内容');
  }

  /**
   * 创建记录
   * @param fields 记录字段
   * @param tableId 目标表格 ID（可选，默认使用配置的表格）
   * @param options.filterToExistingFields 若为 true，仅写入表中已存在的字段
   * @returns 记录 ID
   */
  async createRecord(
    fields: Record<string, any>,
    tableId?: string,
    options?: { filterToExistingFields?: boolean }
  ): Promise<string> {
    const token = await this.getTenantAccessToken();
    const targetTableId = tableId || this.tableId;
    let fieldsToWrite = fields;

    if (options?.filterToExistingFields) {
      const tableFields = await this.getTableFields(targetTableId);
      const fieldMap = new Map<string, { type: number }>();
      tableFields.forEach((f: any) => fieldMap.set(f.field_name, { type: f.type }));
      fieldsToWrite = {};
      for (const [key, value] of Object.entries(fields)) {
        if (!fieldMap.has(key)) {
          logger.debug(`跳过不存在的字段：${key}`);
          continue;
        }
        let val = value;
        const fieldType = fieldMap.get(key)!.type;
        if (fieldType === 15 && typeof value === 'string') {
          val = { text: value, link: value.startsWith('http') ? value : '' };
        }
        fieldsToWrite[key] = val;
      }
    }

    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${targetTableId}/records`;

    logger.debug(`创建记录 URL: ${url}`);
    logger.debug(`创建记录字段：${JSON.stringify(fieldsToWrite)}`);

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: fieldsToWrite,
      }),
    });

    const result = await response.json() as FeishuResponse<{ record_id: string }>;

    logger.debug(`飞书响应：${JSON.stringify(result)}`);

    if (result.code !== 0) {
      throw new Error(`创建记录失败：${result.msg}`);
    }

    // 飞书 API 返回格式可能是：{ code: 0, data: { record: { record_id: 'xxx' } } }
    // 或：{ code: 0, data: { record_id: 'xxx' } }
    // 或：{ code: 0, record_id: 'xxx' } (直接在根级别)
    const data = result.data as { record_id?: string; record?: { record_id?: string } } | undefined;
    const recordId = data?.record?.record_id || data?.record_id || (result as any).record_id;

    logger.info(`飞书多维表格记录创建成功：${recordId} (表格：${targetTableId})`);
    return recordId;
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
   * 在指定表格中按字段查询记录
   */
  async listRecordsInTable(
    tableId: string,
    filter?: { fieldName: string; fieldValue: string }
  ): Promise<BitableRecord[]> {
    const token = await this.getTenantAccessToken();
    let url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${tableId}/records`;
    const params = new URLSearchParams();
    if (filter?.fieldName && filter?.fieldValue) {
      params.append('filter', JSON.stringify({
        conjunction: 'and',
        conditions: [{ field_name: filter.fieldName, operator: 'is', value: filter.fieldValue }],
      }));
    }
    if (params.toString()) url += `?${params.toString()}`;
    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const result = await response.json() as FeishuResponse<BitableRecordList>;
    if (result.code !== 0) throw new Error(`查询记录失败：${result.msg}`);
    return result.data?.items || [];
  }

  /**
   * 在所有数据表中按姓名查找候选人记录
   */
  async findRecordByName(candidateName: string): Promise<{
    recordId: string;
    tableId: string;
    tableName: string;
    fields: Record<string, any>;
    email?: string;
  } | null> {
    const tables = await this.listAllTables();
    const name = (candidateName || '').trim();
    if (!name) return null;
    for (const t of tables) {
      const items = await this.listRecordsInTable(t.tableId, {
        fieldName: '姓名',
        fieldValue: name,
      });
      if (items.length > 0) {
        const rec = items[0];
        const email = (rec.fields?.['投递邮箱'] as string) || (Array.isArray((rec.fields as any)?.['投递邮箱']) ? (rec.fields as any)['投递邮箱']?.[0]?.text : undefined);
        return {
          recordId: rec.record_id,
          tableId: t.tableId,
          tableName: t.tableName,
          fields: rec.fields || {},
          email: (() => {
          const v = rec.fields?.['投递邮箱'];
          if (typeof v === 'string') return v;
          if (v?.text) return v.text;
          if (Array.isArray(v) && v[0]?.text) return v[0].text;
          return undefined;
        })(),
        };
      }
    }
    return null;
  }

  /**
   * 在指定表格中更新记录
   */
  async updateRecordInTable(
    recordId: string,
    tableId: string,
    fields: Record<string, any>
  ): Promise<string> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${tableId}/records/${recordId}`;
    const response = await this.fetchFn(url, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    const result = await response.json() as FeishuResponse<{ record_id: string }>;
    if (result.code !== 0) throw new Error(`更新记录失败：${result.msg}`);
    logger.info(`飞书记录更新成功：${recordId} (表：${tableId})`);
    return result.data!.record_id;
  }

  /**
   * 获取应用主日历 ID（用于创建日程）
   * 需开通 calendar:calendar:readonly 权限
   */
  async getPrimaryCalendar(): Promise<string | null> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/calendar/v4/calendars/primary`;
    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const result = await response.json() as FeishuResponse<{ calendars?: Array<{ calendar_id: string }> }>;
    if (result.code !== 0) {
      logger.warn(`获取主日历失败：${result.msg}`);
      return null;
    }
    const id = result.data?.calendars?.[0]?.calendar_id;
    return id || null;
  }

  /**
   * 创建日程（带飞书视频会议）
   * 需开通 calendar:calendar:readwrite_as_manager 等权限
   * @param calendarId 日历 ID
   * @param options 日程参数
   * @returns 日程 ID 与会议链接
   */
  async createCalendarEvent(
    calendarId: string,
    options: {
      summary: string;
      startTime: number; // Unix 秒
      endTime: number;
      description?: string;
    }
  ): Promise<{ eventId: string; meetingUrl?: string }> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/calendar/v4/calendars/${calendarId}/events`;
    const startTs = String(options.startTime);
    const endTs = String(options.endTime);
    const body = {
      summary: options.summary,
      description: options.description || '',
      start_time: { timestamp: startTs, timezone: 'Asia/Shanghai' },
      end_time: { timestamp: endTs, timezone: 'Asia/Shanghai' },
      vchat: { vc_type: 'vc' as const }, // 飞书视频会议
    };
    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json() as FeishuResponse<{
      event?: {
        event_id?: string;
        meeting_settings?: { meeting_url?: string };
        vchat?: { meeting_url?: string };
        app_link?: string;
      };
    }>;
    if (result.code !== 0) {
      throw new Error(`创建日程失败：${result.msg}`);
    }
    const event = result.data?.event;
    const eventId = event?.event_id || '';
    const meetingUrl =
      event?.meeting_settings?.meeting_url ||
      event?.vchat?.meeting_url ||
      (event?.app_link ? `https://meetings.feishu.cn/s/${event.app_link}` : undefined);
    logger.info(`日程创建成功：${eventId}，会议链接：${meetingUrl || '(待飞书生成)'}`);
    return { eventId, meetingUrl };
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
   * 通过邮箱获取用户 open_id
   * 需开通 contact:user.id:readonly 权限
   * @param email 飞书账号绑定的邮箱
   * @returns open_id，未找到返回 null
   */
  async getOpenIdByEmail(email: string): Promise<string | null> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/contact/v3/users/batch_get_id?user_id_type=open_id`;

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mobiles: [], emails: [email] }),
    });

    const result = await response.json() as FeishuResponse<{
      user_list?: Array<{ user_id: string }>;
    }>;

    if (result.code !== 0) {
      throw new Error(`通过邮箱获取用户ID失败：${result.msg}`);
    }

    const list = result.data?.user_list || [];
    return list.length > 0 ? list[0].user_id : null;
  }

  /**
   * 通过部门获取用户列表（用于查找 open_id）
   * 需开通 contact:user.base:readonly 等通讯录权限
   * @param departmentId 部门 ID，0 表示根部门
   */
  async listUsersByDepartment(departmentId = '0'): Promise<Array<{ open_id: string; name: string; email?: string }>> {
    const token = await this.getTenantAccessToken();
    const all: Array<{ open_id: string; name: string; email?: string }> = [];
    let pageToken = '';
    let hasMore: boolean;

    do {
      const params = new URLSearchParams({
        department_id: departmentId,
        user_id_type: 'open_id',
        page_size: '50',
      });
      if (pageToken) params.set('page_token', pageToken);

      const url = `${this.baseUrl}/open-apis/contact/v3/users/find_by_department?${params}`;
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json() as FeishuResponse<{
        items?: Array<{ open_id: string; name: string; emails?: Array<{ email: string }> }>;
        page_token?: string;
        has_more?: boolean;
      }>;

      if (result.code !== 0) {
        throw new Error(`获取部门用户列表失败：${result.msg}`);
      }

      const items = result.data?.items || [];
      for (const u of items) {
        all.push({
          open_id: u.open_id,
          name: u.name,
          email: u.emails?.[0]?.email,
        });
      }
      pageToken = result.data?.page_token || '';
      hasMore = result.data?.has_more ?? false;
    } while (hasMore);

    return all;
  }

  /**
   * 获取应用在企业内的可用范围（机器人可见性配置）
   * 对应飞书开放平台「机器人 → 可用性」中的配置
   * API：GET /open-apis/application/v2/app/visibility
   * @param appId 应用 ID，不传则使用当前配置的 appId
   * @returns 可用范围信息：用户、部门、用户组等
   */
  async getAppVisibility(appId?: string): Promise<{
    isVisibleToAll: boolean;
    users: Array<{ open_id: string; user_id?: string }>;
    departments: Array<{ id: string }>;
    groups: Array<{ id: string }>;
    invisibleUsers: Array<{ open_id: string; user_id?: string }>;
    invisibleDepartments: Array<{ id: string }>;
    invisibleGroups: Array<{ id: string }>;
  }> {
    const targetAppId = appId || config.feishu.appId;
    if (!targetAppId) {
      throw new Error('未配置 FEISHU_APP_ID，无法获取应用可用范围');
    }

    const token = await this.getTenantAccessToken();
    const allUsers: Array<{ open_id: string; user_id?: string }> = [];
    let pageToken = '';
    let hasMore = true;
    let departments: Array<{ id: string }> = [];
    let groups: Array<{ id: string }> = [];
    let invisibleUsers: Array<{ open_id: string; user_id?: string }> = [];
    let invisibleDepartments: Array<{ id: string }> = [];
    let invisibleGroups: Array<{ id: string }> = [];
    let isVisibleToAll = false;

    while (hasMore) {
      const params = new URLSearchParams({
        app_id: targetAppId,
        user_page_size: '1000',
      });
      if (pageToken) params.set('user_page_token', pageToken);

      const url = `${this.baseUrl}/open-apis/application/v2/app/visibility?${params}`;
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json() as FeishuResponse<{
        departments?: Array<{ id: string }>;
        invisible_departments?: Array<{ id: string }>;
        users?: Array<{ open_id: string; user_id?: string }>;
        invisible_users?: Array<{ open_id: string; user_id?: string }>;
        groups?: Array<{ id: string }>;
        invisible_groups?: Array<{ id: string }>;
        is_visible_to_all?: number;
        has_more_users?: number;
        user_page_token?: string;
      }>;

      if (result.code !== 0) {
        throw new Error(`获取应用可用范围失败：${result.msg}`);
      }

      const data = result.data || {};
      allUsers.push(...(data.users || []));
      if (departments.length === 0) departments = data.departments || [];
      if (groups.length === 0) groups = data.groups || [];
      if (invisibleUsers.length === 0) invisibleUsers = data.invisible_users || [];
      if (invisibleDepartments.length === 0) invisibleDepartments = data.invisible_departments || [];
      if (invisibleGroups.length === 0) invisibleGroups = data.invisible_groups || [];
      isVisibleToAll = (data.is_visible_to_all ?? 0) === 1;

      pageToken = data.user_page_token || '';
      hasMore = (data.has_more_users ?? 0) === 1;
    }

    return {
      isVisibleToAll,
      users: allUsers,
      departments,
      groups,
      invisibleUsers,
      invisibleDepartments,
      invisibleGroups,
    };
  }

  /**
   * 获取机器人加入的群列表
   * 需开通 im:chat 权限
   * @returns 群列表 [{ chat_id, name }]
   */
  async listChats(): Promise<Array<{ chat_id: string; name: string }>> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/im/v1/chats?page_size=50`;

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json() as FeishuResponse<{
      items?: Array<{ chat_id: string; name?: string }>;
      has_more?: boolean;
    }>;

    if (result.code !== 0) {
      throw new Error(`获取群列表失败：${result.msg}`);
    }

    const items = result.data?.items || [];
    return items.map((c) => ({ chat_id: c.chat_id, name: c.name || c.chat_id }));
  }

  /**
   * 发送飞书消息（IM/群聊）
   * @param message 消息内容
   * @param receiveId 接收者 ID（群聊 chat_id、用户 open_id 等）
   * @param receiveIdType 接收者类型：chat_id|open_id|user_id|email
   * @returns 消息 ID
   */
  async sendMessage(
    message: string,
    receiveId: string,
    receiveIdType: 'chat_id' | 'open_id' | 'user_id' | 'email' = 'chat_id'
  ): Promise<string> {
    const token = await this.getTenantAccessToken();
    const url = `${this.baseUrl}/open-apis/im/v1/messages?receive_id_type=${receiveIdType}`;

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        receive_id: receiveId,
        msg_type: 'text',
        content: JSON.stringify({ text: message }),
      }),
    });

    const result = await response.json() as FeishuResponse<{ message_id: string }>;

    if (result.code !== 0) {
      const ext = (result as any).error?.message || '';
      throw new Error(`发送飞书消息失败：${result.msg}${ext ? ` (${ext})` : ''}`);
    }

    const messageId = result.data?.message_id;
    logger.info(`飞书消息发送成功：${messageId}`);
    return messageId || '';
  }

  /**
   * 根据邮箱查找记录（用于去重）
   * @param email 邮箱地址
   * @param tableId 目标表格 ID（可选，默认使用配置的表格）
   * @returns 记录列表
   */
  async findRecordByEmail(email: string, tableId?: string): Promise<BitableRecord[]> {
    const targetTableId = tableId || this.tableId;
    const token = await this.getTenantAccessToken();

    let url = `${this.baseUrl}/open-apis/bitable/v1/apps/${this.bitableToken}/tables/${targetTableId}/records`;
    const params = new URLSearchParams();

    params.append('filter', JSON.stringify({
      conjunction: 'and',
      conditions: [{
        field_name: '投递邮箱',
        operator: 'is',
        value: email,
      }],
    }));

    url += `?${params.toString()}`;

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
