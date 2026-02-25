/**
 * 岗位管理服务
 * 管理所有招聘岗位及其对应的简历收集表格
 */

import { feishuService } from './feishu';
import { logger } from '../utils/logger';

/**
 * 岗位信息
 */
export interface JobPosition {
  recordId?: string;
  positionName: string;           // 岗位名称
  department: string;             // 所属部门
  jobType: string;                // 岗位类型（全职/兼职/实习）
  workLocation: string;           // 工作地点
  salaryRange: string;            // 薪资范围
  requirements: string;           // 岗位要求
  responsibilities: string;       // 岗位职责
  status: 'recruiting' | 'closed' | 'paused';  // 招聘状态
  resumeBitableToken: string;     // 简历收集表格 Token
  resumeTableId: string;          // 简历收集表格 ID
  openPositions: number;          // 招聘人数
  publishDate: string;            // 发布日期
  deadline: string;               // 截止日期
  recruiterName?: string;         // 招聘负责人
  recruiterContact?: string;      // 招聘负责人联系方式
  notes?: string;                 // 备注
}

/**
 * 岗位管理配置
 */
export interface JobManagerConfig {
  masterBitableToken: string;     // 岗位管理母表格 Token
  masterTableId: string;          // 岗位管理母表格 ID
}

/**
 * 岗位管理服务类
 */
export class JobPositionService {
  private config: JobManagerConfig | null = null;
  private positionCache: JobPosition[] = [];
  private cacheExpireTime: number = 0;

  constructor() {}

  /**
   * 初始化配置
   */
  initConfig(masterBitableToken: string, masterTableId: string): void {
    this.config = {
      masterBitableToken,
      masterTableId,
    };
    logger.info(`岗位管理初始化：${masterBitableToken} / ${masterTableId}`);
  }

  /**
   * 检查配置是否已初始化
   */
  isConfigured(): boolean {
    return this.config !== null;
  }

  /**
   * 获取所有岗位列表
   */
  async getPositions(refresh: boolean = false): Promise<JobPosition[]> {
    // 检查缓存
    if (!refresh && this.positionCache.length > 0 && Date.now() < this.cacheExpireTime) {
      return this.positionCache;
    }

    if (!this.config) {
      throw new Error('岗位管理未配置');
    }

    logger.debug('获取岗位列表...');

    try {
      const records = await feishuService.listRecords();
      
      this.positionCache = records.map((record: any) => this.convertToJobPosition(record));
      this.cacheExpireTime = Date.now() + 5 * 60 * 1000; // 5 分钟缓存

      logger.info(`获取到 ${this.positionCache.length} 个岗位`);
      return this.positionCache;
    } catch (error) {
      logger.error(`获取岗位列表失败：${error}`);
      throw error;
    }
  }

  /**
   * 根据岗位名称匹配岗位
   */
  async matchPosition(positionName: string): Promise<JobPosition | null> {
    const positions = await this.getPositions();
    
    // 只匹配招聘中的岗位
    const recruitingPositions = positions.filter(p => p.status === 'recruiting');
    
    // 精确匹配
    let matched = recruitingPositions.find(p => 
      p.positionName.toLowerCase() === positionName.toLowerCase()
    );

    if (matched) {
      logger.info(`精确匹配到岗位：${matched.positionName}`);
      return matched;
    }

    // 模糊匹配（包含关键词）
    const keywords = positionName.split(/[\s_-]+/).filter(k => k.length > 1);
    
    for (const position of recruitingPositions) {
      const positionKeywords = position.positionName.split(/[\s_-]+/).filter(k => k.length > 1);
      
      // 计算匹配度
      const matchCount = keywords.filter(k => 
        positionKeywords.some(pk => pk.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(pk.toLowerCase()))
      ).length;

      if (matchCount >= Math.max(1, keywords.length * 0.5)) {
        logger.info(`模糊匹配到岗位：${position.positionName} (匹配度：${matchCount}/${keywords.length})`);
        return position;
      }
    }

    logger.warn(`未匹配到岗位：${positionName}`);
    return null;
  }

  /**
   * 创建新岗位及对应的简历收集表格
   */
  async createPosition(position: Omit<JobPosition, 'recordId' | 'resumeBitableToken' | 'resumeTableId'>): Promise<JobPosition> {
    if (!this.config) {
      throw new Error('岗位管理未配置');
    }

    logger.info(`创建新岗位：${position.positionName}`);

    // 1. 创建简历收集表格
    logger.debug('步骤 1: 创建简历收集表格...');
    const resumeTableInfo = await this.createResumeTable(position.positionName);

    // 2. 在母表格中创建岗位记录
    logger.debug('步骤 2: 在母表格中创建岗位记录...');
    const recordData = this.convertToRecordData({
      ...position,
      resumeBitableToken: resumeTableInfo.appToken,
      resumeTableId: resumeTableInfo.tableId,
    });

    const recordId = await feishuService.createRecord(recordData);

    const newPosition: JobPosition = {
      ...position,
      recordId,
      resumeBitableToken: resumeTableInfo.appToken,
      resumeTableId: resumeTableInfo.tableId,
    };

    // 清除缓存
    this.positionCache = [];

    logger.info(`岗位创建成功：${position.positionName} (${resumeTableInfo.appToken})`);
    return newPosition;
  }

  /**
   * 创建简历收集表格
   */
  private async createResumeTable(positionName: string): Promise<{ appToken: string; tableId: string }> {
    // 调用飞书 API 创建新的多维表格
    const tableName = `简历收集-${positionName}-${new Date().toISOString().slice(0, 10)}`;
    
    const url = `https://open.feishu.cn/open-apis/bitable/v1/apps`;
    const token = await feishuService.getTenantAccessToken();
    
    const result = await this.httpPost(url, { name: tableName }, token);
    
    if (result.code !== 0) {
      throw new Error(`创建表格失败：${result.msg}`);
    }

    return {
      appToken: result.data.app.app_token,
      tableId: result.data.app.default_table_id,
    };
  }

  /**
   * 在简历收集表格中创建字段
   */
  async createResumeTableFields(appToken: string, tableId: string): Promise<void> {
    const token = await feishuService.getTenantAccessToken();
    const baseUrl = `https://open.feishu.cn/open-apis/bitable/v1/apps/${appToken}/tables/${tableId}/fields`;

    // 定义标准简历字段
    const fields = [
      { field_name: '姓名', field_type: 1 },
      { field_name: '联系电话', field_type: 1 },
      { field_name: '投递邮箱', field_type: 13 },
      { field_name: '应聘岗位', field_type: 1 },
      { field_name: '自我介绍', field_type: 18 },
      { field_name: '性别', field_type: 3 },
      { field_name: '年龄', field_type: 2 },
      { field_name: '现居地', field_type: 1 },
      { field_name: '最高学历', field_type: 3 },
      { field_name: '毕业院校', field_type: 1 },
      { field_name: '专业', field_type: 1 },
      { field_name: '工作年限', field_type: 2 },
      { field_name: '当前公司', field_type: 1 },
      { field_name: '当前职位', field_type: 1 },
      { field_name: '期望薪资', field_type: 1 },
      { field_name: '到岗时间', field_type: 5 },
      { field_name: '技能特长', field_type: 18 },
      { field_name: '简历附件', field_type: 17 },
      { field_name: '投递时间', field_type: 16 },
      { field_name: '邮件主题', field_type: 1 },
      { field_name: '处理状态', field_type: 3 },
      { field_name: '备注', field_type: 18 },
    ];

    for (const field of fields) {
      await this.httpPost(baseUrl, field, token);
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    logger.debug(`简历表格字段创建完成：${appToken}`);
  }

  /**
   * 更新岗位信息
   */
  async updatePosition(recordId: string, updates: Partial<JobPosition>): Promise<void> {
    if (!this.config) {
      throw new Error('岗位管理未配置');
    }

    const recordData: Record<string, any> = {};
    
    if (updates.positionName) recordData['岗位名称'] = updates.positionName;
    if (updates.department) recordData['所属部门'] = updates.department;
    if (updates.jobType) recordData['岗位类型'] = updates.jobType;
    if (updates.workLocation) recordData['工作地点'] = updates.workLocation;
    if (updates.salaryRange) recordData['薪资范围'] = updates.salaryRange;
    if (updates.requirements) recordData['岗位要求'] = updates.requirements;
    if (updates.responsibilities) recordData['岗位职责'] = updates.responsibilities;
    if (updates.status) recordData['招聘状态'] = updates.status;
    if (updates.openPositions) recordData['招聘人数'] = updates.openPositions;
    if (updates.deadline) recordData['截止日期'] = updates.deadline;
    if (updates.recruiterName) recordData['招聘负责人'] = updates.recruiterName;
    if (updates.recruiterContact) recordData['负责人联系方式'] = updates.recruiterContact;
    if (updates.notes) recordData['备注'] = updates.notes;

    await feishuService.updateRecord(recordId, recordData);
    
    // 清除缓存
    this.positionCache = [];

    logger.info(`岗位信息已更新：${recordId}`);
  }

  /**
   * 关闭岗位
   */
  async closePosition(recordId: string): Promise<void> {
    await this.updatePosition(recordId, { status: 'closed' });
    logger.info(`岗位已关闭：${recordId}`);
  }

  /**
   * 转换记录为岗位对象
   */
  private convertToJobPosition(record: any): JobPosition {
    const fields = record.fields || {};
    return {
      recordId: record.record_id,
      positionName: fields['岗位名称'] || '',
      department: fields['所属部门'] || '',
      jobType: fields['岗位类型'] || '全职',
      workLocation: fields['工作地点'] || '',
      salaryRange: fields['薪资范围'] || '',
      requirements: fields['岗位要求'] || '',
      responsibilities: fields['岗位职责'] || '',
      status: this.mapStatus(fields['招聘状态']),
      resumeBitableToken: fields['简历收集表格 Token'] || '',
      resumeTableId: fields['简历收集表格 ID'] || '',
      openPositions: parseInt(fields['招聘人数']) || 1,
      publishDate: fields['发布日期'] || '',
      deadline: fields['截止日期'] || '',
      recruiterName: fields['招聘负责人'] || '',
      recruiterContact: fields['负责人联系方式'] || '',
      notes: fields['备注'] || '',
    };
  }

  /**
   * 转换岗位对象为记录数据
   */
  private convertToRecordData(position: JobPosition): Record<string, any> {
    return {
      '岗位名称': position.positionName,
      '所属部门': position.department,
      '岗位类型': position.jobType,
      '工作地点': position.workLocation,
      '薪资范围': position.salaryRange,
      '岗位要求': position.requirements,
      '岗位职责': position.responsibilities,
      '招聘状态': this.mapStatusReverse(position.status),
      '简历收集表格 Token': position.resumeBitableToken,
      '简历收集表格 ID': position.resumeTableId,
      '招聘人数': position.openPositions,
      '发布日期': position.publishDate || new Date().toISOString().slice(0, 10),
      '截止日期': position.deadline,
      '招聘负责人': position.recruiterName,
      '负责人联系方式': position.recruiterContact,
      '备注': position.notes,
    };
  }

  /**
   * 映射状态值
   */
  private mapStatus(status: string): 'recruiting' | 'closed' | 'paused' {
    switch (status) {
      case 'recruiting':
      case '招聘中':
        return 'recruiting';
      case 'closed':
      case '已关闭':
        return 'closed';
      case 'paused':
      case '暂停':
        return 'paused';
      default:
        return 'recruiting';
    }
  }

  /**
   * 映射状态值（反向）
   */
  private mapStatusReverse(status: 'recruiting' | 'closed' | 'paused'): string {
    switch (status) {
      case 'recruiting':
        return '招聘中';
      case 'closed':
        return '已关闭';
      case 'paused':
        return '暂停';
      default:
        return '招聘中';
    }
  }

  /**
   * HTTP POST 请求
   */
  private async httpPost(url: string, body: any, token: string): Promise<any> {
    const https = await import('https');
    
    return new Promise((resolve, reject) => {
      const options: https.RequestOptions = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      };

      const req = https.request(url, options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`解析失败：${data}`));
          }
        });
      });

      req.on('error', reject);
      req.write(JSON.stringify(body));
      req.end();
    });
  }
}

export const jobPositionService = new JobPositionService();
export default jobPositionService;
