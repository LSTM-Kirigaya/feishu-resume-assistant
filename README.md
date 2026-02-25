# 飞书简历助手 (Feishu Resume Assistant)

基于 AI 的自动化简历处理系统，通过大模型智能识别邮箱中的简历投递邮件，自动提取求职者信息并结构化存储至飞书多维表格。

## 📋 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [配置说明](#配置说明)
- [开发指南](#开发指南)
- [测试](#测试)
- [相关文档](#相关文档)

## ✨ 功能特性

- 📧 **邮箱自动监控** - 定期轮询指定邮箱，自动获取新邮件
- 🤖 **AI 智能识别** - 使用大模型精准识别简历投递邮件
- 📄 **PDF 简历解析** - 自动解析 PDF 附件，提取结构化信息
- 📊 **飞书集成** - 自动同步数据至飞书多维表格
- 🔄 **去重检测** - 智能判断重复投递，自动更新记录
- 📎 **附件管理** - 自动上传简历附件至飞书云文档

## 🛠️ 技术栈

| 类别 | 技术 |
|------|------|
| 开发语言 | TypeScript 5.x |
| 运行时 | Node.js 18+ |
| 大模型 | 豆包/通义千问等 |
| PDF 解析 | pdf-parse |
| 飞书集成 | 飞书开放平台 API |
| 邮箱协议 | IMAP4 |
| 测试框架 | Jest |
| 环境变量 | dotenv |

## 📁 项目结构

```
feishu-resume-assistant/
├── .qwen/
│   └── skills/             # 可复用技能目录
│       ├── SKILL.md        # 技能说明
│       ├── skill1-bitable-fields/      # 创建多维表格字段
│       ├── skill2-bitable-records/     # 写入记录
│       └── skill3-resume-filter/       # 简历筛选
├── docs/                    # 文档目录
│   └── PRD.md              # 产品需求文档
├── src/                     # 源代码目录
│   ├── config/             # 配置文件
│   ├── modules/            # 功能模块
│   ├── services/           # 服务层
│   ├── types/              # 类型定义
│   ├── utils/              # 工具函数
│   └── index.ts            # 入口文件
├── tests/                   # 测试文件目录
│   ├── modules/            # 模块测试
│   ├── services/           # 服务测试
│   └── utils/              # 工具测试
├── logs/                    # 日志目录 (自动创建)
├── temp/                    # 临时文件目录 (自动创建)
├── .env.example            # 环境变量示例
├── .gitignore              # Git 忽略配置
├── jest.config.js          # Jest 测试配置
├── package.json            # 项目依赖配置
├── tsconfig.json           # TypeScript 配置
└── README.md               # 项目说明
```

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
# 复制环境变量示例文件
cp .env.example .env

# 编辑 .env 文件，填入实际配置
```

### 3. 运行项目

```bash
# 开发模式（推荐）
npm run dev

# 构建项目
npm run build

# 生产环境运行
npm start
```

### 4. 测试简历自动处理

1. 启动服务后，系统会自动连接邮箱并开始轮询
2. 从另一个邮箱发送简历到配置的邮箱账号
3. 系统会自动：
   - 检测新邮件
   - 使用大模型判断是否为简历投递
   - 提取简历结构化信息
   - 写入飞书多维表格
4. 查看日志输出确认处理结果

## ⚙️ 配置说明

### 环境变量

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `EMAIL_HOST` | 邮箱服务器 | imap.qq.com |
| `EMAIL_USERNAME` | 邮箱账号 | hr@company.com |
| `EMAIL_PASSWORD` | 邮箱密码/授权码 | your_password |
| `LLM_API_KEY` | 大模型 API 密钥 | your_api_key |
| `FEISHU_APP_ID` | 飞书 App ID | cli_xxx |
| `FEISHU_APP_SECRET` | 飞书 App Secret | your_secret |
| `FEISHU_BITABLE_TOKEN` | 飞书多维表格 Token | your_token |

详细配置请参考 `.env.example` 文件。

## 🎯 技能脚本

项目提供了可复用的技能脚本，用于快速执行常见任务：

### 创建多维表格字段

```bash
# 使用 npm 脚本
npm run skill:fields

# 或直接运行
node .qwen/skills/skill1-bitable-fields/create-fields.js
```

### 批量写入记录

```bash
# 从 JSON 文件加载数据
npm run skill:records -- --data=./data.json

# 程序化调用
const { writeRecords } = require('./.qwen/skills/skill2-bitable-records/write-records');
await writeRecords({ records: [...] });
```

### 简历筛选并写入

```bash
# 从 Mock 目录加载简历
npm run skill:filter:mock

# 带筛选规则（最少 5 年经验）
npm run skill:filter -- --source=mock --minExperience=5

# 预览模式（不实际写入）
npm run skill:filter:preview

# 关键词筛选
npm run skill:filter -- --source=mock --keywords="React,Vue" --excludeKeywords="兼职"
```

详细文档请查看 [`.qwen/skills/SKILL.md`](.qwen/skills/SKILL.md)。

---

## 💻 开发指南

### 代码规范

- 使用 ESLint 进行代码检查
- 遵循 TypeScript 严格模式
- 使用路径别名导入模块

```bash
# 运行代码检查
npm run lint
```

### 路径别名

```typescript
// 推荐方式 - 使用路径别名
import { EmailService } from '@services/email';
import { ResumeParser } from '@modules/resume-parser';

// 不推荐 - 使用相对路径
import { EmailService } from '../../../services/email';
```

## 🧪 测试

```bash
# 运行所有测试
npm test

# 监听模式 (开发推荐)
npm run test:watch

# 生成覆盖率报告
npm run test:coverage
```

### 测试文件命名规范

测试文件应与源文件同名，添加 `.test.ts` 后缀：

```
src/services/email.ts    →  tests/services/email.test.ts
src/modules/parser.ts    →  tests/modules/parser.test.ts
```

### AI 迭代开发

本项目设计用于 AI 辅助开发，测试文件夹用于收集 AI 生成代码的反馈：

1. AI 生成代码后运行测试
2. 将测试结果反馈给 AI
3. AI 根据测试失败信息迭代优化代码

## 📖 相关文档

- [产品需求文档 (PRD)](./docs/PRD.md)
- [飞书开放平台文档](https://open.feishu.cn/document/)

## 📝 开发流程

```
1. 阅读 PRD 了解需求
   ↓
2. AI 生成代码实现
   ↓
3. 编写/运行测试
   ↓
4. 根据测试结果迭代
   ↓
5. 重复步骤 2-4 直到通过
```

## 📄 License

MIT
