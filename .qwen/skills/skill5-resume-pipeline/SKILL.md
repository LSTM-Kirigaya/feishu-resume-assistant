# Skill 5: 简历解析管线

## 📋 功能说明

本技能从 PDF 简历和邮件内容中提取结构化信息，并自动写入飞书多维表格。

## 🎯 使用场景

### 场景 1：解析单个 PDF 简历

```bash
node .qwen/skills/skill5-resume-pipeline/parse-resume.js \
  --pdf=./mock/real_resumes/黄哲龙.pdf \
  --subject="应聘前端工程师" \
  --from="candidate@example.com"
```

### 场景 2：使用邮件内容文件

```bash
node .qwen/skills/skill5-resume-pipeline/parse-resume.js \
  --pdf=./resume.pdf \
  --email-content=./email.txt
```

### 场景 3：程序化调用

```javascript
const { parseResume } = require('./parse-resume');

const result = await parseResume({
  pdfPath: './resume.pdf',
  subject: '应聘职位',
  from: 'candidate@example.com',
  writeToFeishu: true
});
```

## 🚀 使用方法

### 命令行参数

| 参数 | 说明 | 示例 |
|------|------|------|
| --pdf | PDF 简历文件路径 | `--pdf=./resume.pdf` |
| --subject | 邮件主题 | `--subject="应聘前端工程师"` |
| --from | 发件人邮箱 | `--from="candidate@example.com"` |
| --body | 邮件正文 | `--body="你好..."` |
| --email-content | 邮件内容文件 | `--email-content=./email.txt` |

### 环境变量

| 变量 | 说明 |
|------|------|
| LLM_API_KEY | 大模型 API 密钥 |
| LLM_MODEL_NAME | 大模型名称 |
| FEISHU_BITABLE_TOKEN | 飞书多维表格 Token |
| FEISHU_TABLE_ID | 飞书表格 ID |

## 📤 提取字段

| 字段 | 说明 |
|------|------|
| name | 姓名 |
| email | 邮箱 |
| phone | 电话 |
| location | 现居地 |
| position | 应聘岗位 |
| expectedSalary | 期望薪资 |
| availableDate | 到岗时间 |
| selfIntroduction | 自我介绍 |
| education | 教育背景 |
| workExperience | 工作经历 |
| projectExperience | 项目经历 |
| skills | 技能特长 |
| summary | 个人总结 |

## 📥 输出结果

```json
{
  "resume": {
    "name": "张三",
    "email": "zhangsan@example.com",
    "phone": "13800138000",
    "education": [...],
    "workExperience": [...]
  },
  "email": {
    "subject": "应聘前端工程师",
    "from": "zhangsan@example.com",
    "body": "..."
  }
}
```

## 🔧 技术实现

- **PDF 解析**: pdf-parse
- **大模型**: DeepSeek API
- **结构化输出**: JSON 格式
- **飞书集成**: 飞书开放平台 API

---

**版本：** 1.0.0  
**最后更新：** 2026-02-26
