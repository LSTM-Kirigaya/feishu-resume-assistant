# Skill 3: 简历筛选并写入飞书多维表格

## 📋 功能说明

本技能将简历筛选流程封装为可复用的操作，支持从 Mock 数据文件或邮件中提取简历信息，并自动写入飞书多维表格。

## 🎯 使用场景

### 场景 1：批量导入 Mock 简历数据

当你有一批结构化的简历数据（JSON 格式）需要导入到飞书多维表格时：

```bash
node .qwen/skills/skill3-resume-filter/filter-resumes.js --source=mock
```

### 场景 2：处理单个简历文件

当你需要处理单个简历文件时：

```bash
node .qwen/skills/skill3-resume-filter/filter-resumes.js --file=./resume.json
```

### 场景 3：集成到自动化流程

在 CI/CD 或定时任务中自动处理新收到的简历：

```javascript
const { filterResumes } = require('./filter-resumes');

// 从邮件系统获取简历
const resumes = await emailService.getNewResumes();

// 筛选并写入多维表格
const result = await filterResumes({
  records: resumes,
  dataType: 'resume',
  filterRules: {
    minExperience: 3,  // 最少工作年限
    keywords: ['React', 'Vue'],  // 关键词匹配
    excludeKeywords: ['兼职', '实习']  // 排除关键词
  }
});
```

## 🚀 使用方法

### 命令行执行

```bash
# 从 Mock 目录加载简历
node .qwen/skills/skill3-resume-filter/filter-resumes.js --source=mock

# 从指定文件加载
node .qwen/skills/skill3-resume-filter/filter-resumes.js --file=./data/resumes.json

# 带筛选规则
node .qwen/skills/skill3-resume-filter/filter-resumes.js --source=mock --minExperience=5
```

### 程序化调用

```javascript
const { filterResumes } = require('./filter-resumes');

const result = await filterResumes({
  appToken: 'your_app_token',
  tableId: 'your_table_id',
  records: [...],  // 简历数据数组
  filterRules: {
    minExperience: 3,
    keywords: ['React', 'TypeScript'],
    excludeKeywords: ['兼职']
  }
});
```

## 📤 输入参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| source | string | mock | 数据来源 (mock/file) |
| file | string | - | 数据文件路径 |
| records | array | - | 简历数据数组 |
| filterRules | object | - | 筛选规则 |
| filterRules.minExperience | number | 0 | 最少工作年限 |
| filterRules.keywords | array | [] | 必须包含的关键词 |
| filterRules.excludeKeywords | array | [] | 排除的关键词 |
| dryRun | boolean | false | 仅预览不写入 |

## 📥 输出结果

```json
{
  "success": true,
  "total": 10,
  "filtered": 8,
  "written": 8,
  "failed": 0,
  "skipped": 2,
  "details": [
    {
      "name": "张三",
      "position": "前端工程师",
      "experience": 5,
      "matched": true,
      "written": true,
      "recordId": "recxxx"
    }
  ]
}
```

## 🔧 筛选规则说明

### 工作年限筛选

```javascript
filterRules: {
  minExperience: 3  // 只筛选工作年限 >= 3 年的候选人
}
```

### 关键词匹配

```javascript
filterRules: {
  keywords: ['React', 'Vue', 'TypeScript']  // 技能特长必须包含至少一个关键词
}
```

### 排除关键词

```javascript
filterRules: {
  excludeKeywords: ['兼职', '实习', '外包']  // 排除包含这些词的简历
}
```

## ⚠️ 注意事项

1. **数据格式**：输入的简历数据需要符合 PRD 定义的格式
2. **字段映射**：自动将简历字段映射到多维表格字段
3. **去重处理**：根据邮箱自动去重，避免重复写入
4. **频控限制**：单次最多写入 500 条，自动处理频控

## 📝 简历数据格式示例

```json
{
  "candidate_info": {
    "name": "张三",
    "gender": "男",
    "age": "28",
    "email": "zhangsan@example.com",
    "phone": "13800138000",
    "location": "北京",
    "position": "前端工程师",
    "self_introduction": "5 年前端开发经验...",
    "education": [
      {
        "school": "北京大学",
        "major": "计算机科学与技术",
        "degree": "本科",
        "start_date": "2014-09",
        "end_date": "2018-06"
      }
    ],
    "work_experience": [
      {
        "company": "某某科技",
        "position": "高级前端工程师",
        "start_date": "2021-03",
        "end_date": "2026-02",
        "description": "负责前端架构设计"
      }
    ],
    "skills": "React, Vue, TypeScript",
    "expected_salary": "25-35k",
    "available_date": "2026-03-15"
  },
  "email_info": {
    "subject": "应聘前端工程师 - 张三",
    "from": "zhangsan@example.com",
    "received_time": "2026-02-26T09:30:00+08:00"
  }
}
```

---

**版本：** 1.0.0  
**最后更新：** 2026-02-26
