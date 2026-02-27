/**
 * PRD 定义的多维表格字段配置
 * 与 docs/PRD.md 3.5.2 节保持一致
 */

export interface PrdFieldDef {
  field_name: string;
  type: number;
  /** 单选/多选时的选项 */
  options?: string[];
}

/** 飞书字段类型: 1单行文本 2数字 3单选 5日期 9附件 (15=关联非长文本，长文本用1) */
export const PRD_FIELDS: PrdFieldDef[] = [
  { field_name: '姓名', type: 1 },
  { field_name: '联系电话', type: 1 },
  { field_name: '投递邮箱', type: 1 },
  { field_name: '应聘岗位', type: 3, options: ['待补充'] },
  { field_name: '自我介绍', type: 1 },
  { field_name: '性别', type: 3, options: ['男', '女', '未知'] },
  { field_name: '年龄', type: 2 },
  { field_name: '现居地', type: 1 },
  { field_name: '最高学历', type: 3, options: ['高中', '中专', '大专', '本科', '硕士', '博士'] },
  { field_name: '毕业院校', type: 1 },
  { field_name: '专业', type: 1 },
  { field_name: '工作年限', type: 2 },
  { field_name: '当前公司', type: 1 },
  { field_name: '当前职位', type: 1 },
  { field_name: '期望薪资', type: 1 },
  { field_name: '到岗时间', type: 5 },
  { field_name: '技能特长', type: 1 },
  { field_name: '简历附件', type: 9 },
  { field_name: '投递时间', type: 5 },
  { field_name: '邮件主题', type: 1 },
  { field_name: '处理状态', type: 3, options: ['待处理', '已查看', '已联系', '已录用', '已淘汰'] },
  { field_name: '备注', type: 1 },
  { field_name: '面试会议链接', type: 1 }, // 单行文本存储链接，支持 URL
];
