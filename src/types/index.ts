/**
 * 简历信息类型定义
 */

/**
 * 求职者基本信息
 */
export interface CandidateInfo {
  // 从邮件中提取的信息
  name: string;                    // 姓名
  email: string;                   // 投递邮箱
  phone?: string;                  // 联系电话
  position: string;                // 应聘岗位
  selfIntroduction?: string;       // 自我介绍/求职信
  
  // 从 PDF 简历中提取的信息
  gender?: string;                 // 性别
  age?: string;                    // 年龄
  location?: string;               // 现居地
  education?: EducationInfo[];     // 教育背景
  workExperience?: WorkExperienceInfo[];  // 工作经历
  projectExperience?: ProjectExperienceInfo[];  // 项目经历
  skills?: string;                 // 专业技能
  languages?: string;              // 语言能力
  certificates?: string;           // 证书资质
  expectedSalary?: string;         // 期望薪资
  availableDate?: string;          // 到岗时间
  summary?: string;                // 个人总结
}

/**
 * 教育背景信息
 */
export interface EducationInfo {
  school: string;                  // 学校名称
  major: string;                   // 专业
  degree: string;                  // 学历
  startDate?: string;              // 开始时间
  endDate?: string;                // 结束时间
}

/**
 * 工作经历信息
 */
export interface WorkExperienceInfo {
  company: string;                 // 公司名称
  position: string;                // 职位名称
  startDate?: string;              // 开始时间
  endDate?: string;                // 结束时间
  description?: string;            // 工作描述
}

/**
 * 项目经历信息
 */
export interface ProjectExperienceInfo {
  name: string;                    // 项目名称
  description?: string;            // 项目描述
  startDate?: string;              // 开始时间
  endDate?: string;                // 结束时间
  role?: string;                   // 项目角色
}

/**
 * 邮件信息
 */
export interface EmailInfo {
  id: string;                      // 邮件 ID
  subject: string;                 // 邮件主题
  from: string;                    // 发件人
  to: string;                      // 收件人
  date: Date;                      // 发送时间
  body: string;                    // 邮件正文
  htmlBody?: string;               // HTML 正文
  attachments: AttachmentInfo[];   // 附件列表
  isRead: boolean;                 // 是否已读
}

/**
 * 附件信息
 */
export interface AttachmentInfo {
  filename: string;                // 文件名
  mimeType: string;                // MIME 类型
  size: number;                    // 文件大小 (字节)
  content?: Buffer;                // 文件内容
}

/**
 * 简历投递记录 (用于飞书多维表格)
 */
export interface ResumeRecord {
  id?: string;                     // 记录 ID (飞书生成)
  name: string;                    // 姓名
  phone?: string;                  // 联系电话
  email: string;                   // 投递邮箱
  position: string;                // 应聘岗位
  selfIntroduction?: string;       // 自我介绍
  gender?: string;                 // 性别
  age?: number;                    // 年龄
  location?: string;               // 现居地
  highestDegree?: string;          // 最高学历
  university?: string;             // 毕业院校
  major?: string;                  // 专业
  workYears?: number;              // 工作年限
  currentCompany?: string;         // 当前公司
  currentPosition?: string;        // 当前职位
  expectedSalary?: string;         // 期望薪资
  availableDate?: string;          // 到岗时间
  skills?: string;                 // 技能特长
  resumeAttachment?: {             // 简历附件
    name: string;
    url: string;
  };
  submitTime: string;              // 投递时间
  emailSubject: string;            // 邮件主题
  status: 'pending' | 'viewed' | 'contacted' | 'hired' | 'rejected';  // 处理状态
  notes?: string;                  // 备注
}

/**
 * 大模型解析结果
 */
export interface LLMParseResult {
  isSuccess: boolean;              // 是否解析成功
  data?: CandidateInfo;            // 解析结果
  error?: string;                  // 错误信息
}

/**
 * 邮件是否为简历的判断结果
 */
export interface ResumeEmailCheck {
  isResume: boolean;               // 是否为简历邮件
  confidence: number;              // 置信度 (0-1)
  reason?: string;                 // 判断理由
}
