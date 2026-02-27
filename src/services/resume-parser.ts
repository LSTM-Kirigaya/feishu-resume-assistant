/**
 * 简历结构化数据类型定义
 * 使用 Zod 进行运行时验证
 */

import { z } from 'zod';

// 教育背景
export const EducationSchema = z.object({
  school: z.string().describe('学校名称'),
  major: z.string().describe('专业'),
  degree: z.string().describe('学历（高中/中专/大专/本科/硕士/博士）'),
  startDate: z.string().optional().describe('开始时间（YYYY-MM 或 YYYY）'),
  endDate: z.string().optional().describe('结束时间（YYYY-MM 或 YYYY）'),
});

// 工作经历
export const WorkExperienceSchema = z.object({
  company: z.string().describe('公司名称'),
  position: z.string().describe('职位'),
  startDate: z.string().optional().describe('开始时间'),
  endDate: z.string().optional().describe('结束时间'),
  description: z.string().optional().describe('工作描述'),
});

// 项目经历
export const ProjectExperienceSchema = z.object({
  name: z.string().describe('项目名称'),
  role: z.string().optional().describe('项目角色'),
  startDate: z.string().optional().describe('开始时间'),
  endDate: z.string().optional().describe('结束时间'),
  description: z.string().optional().describe('项目描述'),
});

// 完整的简历数据结构
export const ResumeSchema = z.object({
  // 基本信息
  name: z.string().describe('姓名'),
  gender: z.string().optional().describe('性别（男/女）'),
  age: z.string().optional().describe('年龄'),
  email: z.string().email().optional().or(z.literal('')).describe('邮箱'),
  phone: z.string().optional().describe('联系电话'),
  location: z.string().optional().describe('现居地'),
  
  // 求职意向
  position: z.string().describe('应聘岗位'),
  expectedSalary: z.string().optional().describe('期望薪资'),
  availableDate: z.string().optional().describe('到岗时间'),
  selfIntroduction: z.string().optional().describe('自我介绍/求职信'),
  
  // 教育背景
  education: z.array(EducationSchema).default([]).describe('教育背景'),
  
  // 工作经历
  workExperience: z.array(WorkExperienceSchema).default([]).describe('工作经历'),
  
  // 项目经历
  projectExperience: z.array(ProjectExperienceSchema).default([]).describe('项目经历'),
  
  // 技能
  skills: z.string().optional().describe('专业技能/技能特长'),
  languages: z.string().optional().describe('语言能力'),
  certificates: z.string().optional().describe('证书资质'),
  
  // 其他
  summary: z.string().optional().describe('个人总结'),
});

// 邮件信息
export const EmailInfoSchema = z.object({
  subject: z.string().describe('邮件主题'),
  from: z.string().email().optional().or(z.literal('')).describe('发件人'),
  body: z.string().describe('邮件正文'),
  receivedTime: z.string().optional().describe('接收时间'),
});

// 完整的简历投递数据
export const ResumeSubmissionSchema = z.object({
  email: EmailInfoSchema.describe('邮件信息'),
  candidate: ResumeSchema.describe('候选人信息'),
  attachments: z.array(z.object({
    filename: z.string(),
    size: z.number().optional(),
  })).default([]).describe('附件信息'),
});

// 类型导出
export type Education = z.infer<typeof EducationSchema>;
export type WorkExperience = z.infer<typeof WorkExperienceSchema>;
export type ProjectExperience = z.infer<typeof ProjectExperienceSchema>;
export type Resume = z.infer<typeof ResumeSchema>;
export type EmailInfo = z.infer<typeof EmailInfoSchema>;
export type ResumeSubmission = z.infer<typeof ResumeSubmissionSchema>;

// 转换为飞书多维表格字段
// fileToken 可选，上传 PDF 后传入以填充「简历附件」字段
export function convertToFeishuFields(
  resume: Resume,
  emailInfo: EmailInfo,
  fileToken?: string
): Record<string, any> {
  const fields: Record<string, any> = {};
  
  // 基本信息
  fields['姓名'] = resume.name;
  if (resume.gender) fields['性别'] = resume.gender;
  if (resume.age) fields['年龄'] = parseInt(resume.age) || 0;
  fields['投递邮箱'] = resume.email || emailInfo.from || '';
  if (resume.phone) fields['联系电话'] = resume.phone;
  if (resume.location) fields['现居地'] = resume.location;
  fields['应聘岗位'] = resume.position;
  if (resume.selfIntroduction) fields['自我介绍'] = resume.selfIntroduction;
  
  // 教育背景（取最高学历）
  if (resume.education.length > 0) {
    const edu = resume.education[0];
    fields['最高学历'] = edu.degree;
    fields['毕业院校'] = edu.school;
    fields['专业'] = edu.major;
  }
  
  // 工作经历
  if (resume.workExperience.length > 0) {
    const work = resume.workExperience[0];
    fields['当前公司'] = work.company;
    fields['当前职位'] = work.position;
    fields['工作年限'] = calculateWorkYears(resume.workExperience);
  }
  
  // 其他字段
  if (resume.expectedSalary) fields['期望薪资'] = resume.expectedSalary;
  if (resume.availableDate) {
    const date = new Date(resume.availableDate);
    if (!isNaN(date.getTime())) {
      fields['到岗时间'] = date.getTime();
    }
  }
  if (resume.skills) fields['技能特长'] = resume.skills;
  
  // 邮件信息
  fields['邮件主题'] = emailInfo.subject;
  fields['处理状态'] = '待处理';
  fields['备注'] = emailInfo.from ? `来自 ${emailInfo.from} 的简历投递` : '';
  if (fileToken) {
    fields['简历附件'] = [{ file_token: fileToken }];
  }
  fields['投递时间'] = emailInfo.receivedTime
    ? new Date(emailInfo.receivedTime).getTime()
    : Date.now();
  
  // 过滤空值
  Object.keys(fields).forEach(key => {
    if (fields[key] === null || fields[key] === undefined || fields[key] === '') {
      delete fields[key];
    }
  });
  
  return fields;
}

// 计算工作年限
function calculateWorkYears(experiences: WorkExperience[]): number {
  let totalMonths = 0;
  experiences.forEach(exp => {
    if (exp.startDate && exp.endDate) {
      const start = new Date(exp.startDate);
      const end = new Date(exp.endDate);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
        totalMonths += Math.max(0, months);
      }
    }
  });
  return Math.round(totalMonths / 12);
}
