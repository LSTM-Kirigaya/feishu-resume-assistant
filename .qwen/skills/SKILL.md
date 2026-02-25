# Skills

本目录包含可复用的技能脚本，每个技能都是一个独立的功能模块，可以通过命令行或 API 调用执行特定任务。

## 📁 目录结构

```
skills/
├── SKILL.md              # 技能说明文档
├── skill1-bitable-fields/
│   ├── SKILL.md          # 技能 1 说明
│   └── create-fields.js  # 创建多维表格字段脚本
├── skill2-bitable-records/
│   ├── SKILL.md          # 技能 2 说明
│   └── write-records.js  # 写入记录脚本
└── skill3-resume-filter/
    ├── SKILL.md          # 技能 3 说明
    └── filter-resumes.js # 简历筛选脚本
```

## 🚀 使用方式

### 方式 1：命令行执行

```bash
# 进入项目目录
cd c:\Users\K\project\feishu-resume-assistant

# 运行技能脚本
node .qwen/skills/skill1-bitable-fields/create-fields.js
```

### 方式 2：通过 npm 脚本

```bash
# 在 package.json 中添加脚本后
npm run skill:fields
npm run skill:records
npm run skill:filter
```

### 方式 3：程序化调用

```javascript
const { createBitableFields } = require('./.qwen/skills/skill1-bitable-fields/create-fields');

await createBitableFields({
  appToken: 'your_app_token',
  tableId: 'your_table_id',
  fields: [...]
});
```

## 📋 技能列表

| 技能 | 说明 | 使用场景 |
|------|------|----------|
| skill1-bitable-fields | 批量创建飞书多维表格字段 | 初始化表格结构 |
| skill2-bitable-records | 批量写入记录到多维表格 | 数据同步 |
| skill3-resume-filter | 简历筛选并写入多维表格 | 自动化简历处理 |

## 🔧 配置说明

所有技能脚本都需要以下环境变量：

```bash
FEISHU_APP_ID=cli_xxx
FEISHU_APP_SECRET=xxx
FEISHU_BITABLE_TOKEN=xxx
FEISHU_TABLE_ID=xxx
```

请确保 `.env` 文件已正确配置。

---

**最后更新：** 2026-02-26
