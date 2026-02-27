<p align="center">
  <img src="https://img.shields.io/badge/飞书简历助手-AI 自动化招聘-brightgreen?style=for-the-badge" alt="飞书简历助手" />
</p>

<p align="center">
  <a href="#-快速开始"><img src="https://img.shields.io/badge/快速开始-5 分钟上手-blue?style=flat-square" alt="快速开始"></a>
  <a href="#-功能特性"><img src="https://img.shields.io/badge/功能-邮箱监控 + AI 识别 + 飞书同步-9cf?style=flat-square" alt="功能"></a>
  <a href="#-环境要求"><img src="https://img.shields.io/badge/Node.js-18+-green?style=flat-square" alt="Node"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="License"></a>
</p>

<p align="center">
  <strong>基于 AI 的自动化简历处理系统 | 让 HR 从重复劳动中解放</strong>
</p>

<p align="center">
  <a href="#-产品简介">简介</a> •
  <a href="#-快速开始">快速开始</a> •
  <a href="#-功能特性">功能</a> •
  <a href="#-配置说明">配置</a> •
  <a href="#-常见问题">FAQ</a>
</p>

---

## 📖 产品简介

**飞书简历助手** 是一款智能招聘工具，可 **24 小时自动处理简历投递**，无需人工筛选邮件、录入信息。

```
📧 投递邮箱  →  🤖 AI 识别  →  📋 结构化提取  →  📊 自动录入飞书
   邮件监控       判断是否为简历      提取姓名/电话/经历        多维表格同步
```

**适用场景：** 中小企业招聘、HR 团队、猎头公司、校园招聘等需要批量处理简历的场景。

---

## ✨ 功能特性

| 功能 | 说明 |
|------|------|
| 📧 **邮箱监控** | 支持 IMAP/POP3，可配置轮询间隔（默认 30 秒） |
| 🤖 **AI 识别** | 使用大模型判断是否为简历邮件，过滤垃圾邮件 |
| 📄 **多格式解析** | 支持 PDF、Word（.doc/.docx）简历附件 |
| 📋 **智能提取** | 自动提取姓名、电话、邮箱、学历、工作经历等 |
| 📊 **飞书同步** | 一键写入飞书多维表格，支持岗位分表管理 |
| ⚙️ **灵活配置** | 环境变量配置，支持 QQ 邮箱、163、企业邮箱等 |

---

## 🚀 快速开始

### 环境要求

- **Node.js** >= 18
- **npm** 或 **yarn**

### 三步启动

```bash
# 1️⃣ 安装依赖
npm install

# 2️⃣ 配置环境（复制模板并填入你的配置）
# Windows: copy .env.example .env
# Mac/Linux: cp .env.example .env
cp .env.example .env

# 3️⃣ 启动服务
npm run dev
```

### ⏱️ 配置清单（5 分钟搞定）

编辑 `.env` 文件，**至少配置以下 3 项**：

| 配置项 | 说明 | 获取方式 |
|--------|------|----------|
| `EMAIL_USERNAME` | 收简历的邮箱 | 如 `hr@qq.com` |
| `EMAIL_PASSWORD` | 邮箱授权码 | QQ 邮箱：设置→账户→IMAP 服务→授权码 |
| `LLM_API_KEY` | 大模型 API Key | [DeepSeek 平台](https://platform.deepseek.com) 注册获取 |
| `FEISHU_BITABLE_URL` | 飞书多维表格地址 | 浏览器打开表格，复制地址栏完整 URL |

> 💡 **提示**：`FEISHU_BITABLE_URL` 填写后，系统会自动解析 Token 和 Table ID，无需额外配置。

### 验证运行

1. 用另一个邮箱向配置的收件邮箱发送一封「应聘」主题的邮件（可带 PDF 简历附件）
2. 等待 30–60 秒
3. 打开飞书多维表格，查看是否自动录入新记录

---

## 📊 飞书多维表格配置

### 基础模式（单表）

所有简历写入**同一个**多维表格，适合单一岗位或小团队。

**必需字段示例：**

| 字段名 | 说明 |
|--------|------|
| 姓名 | 候选人姓名 |
| 投递邮箱 | 联系邮箱 |
| 联系电话 | 手机号码 |
| 应聘岗位 | 意向职位 |
| 自我介绍 | 求职信 / 自我描述 |
| 最高学历 | 学历信息 |
| 毕业院校 | 学校名称 |
| 工作年限 | 工作年数 |
| 技能特长 | 专业技能 |
| 处理状态 | 待处理 / 已查看 / 已联系 / 已录用 / 已淘汰 |

**操作步骤：**
1. 在飞书云文档新建多维表格
2. 按上表添加字段（字段名需与系统匹配）
3. 复制表格 URL 到 `FEISHU_BITABLE_URL`

### 进阶模式（岗位分表）

多岗位招聘时，可为每个岗位配置独立简历表，实现自动分流。

```
岗位管理母表格
├── 前端工程师 → 简历收集表 A
├── 后端工程师 → 简历收集表 B
└── 产品经理   → 简历收集表 C
```

创建命令：`npm run skill:create-job-master`，并在 `.env` 中配置 `JOB_MASTER_BITABLE_TOKEN` 与 `JOB_MASTER_TABLE_ID`。

---

## ⚙️ 配置说明

### 环境变量速查

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `EMAIL_PROTOCOL` | `imap` | 邮箱协议：imap 或 pop3 |
| `EMAIL_HOST` | `imap.qq.com` | 邮箱服务器 |
| `EMAIL_PORT` | `993` | 端口（IMAP: 993, POP3: 995） |
| `EMAIL_POLL_INTERVAL` | `30` | 轮询间隔（秒） |
| `LLM_MODEL_NAME` | `deepseek-chat` | 大模型名称 |
| `LOG_LEVEL` | `debug` | 日志级别：debug/info/warn/error |

### 常用邮箱配置示例

| 邮箱类型 | EMAIL_HOST | EMAIL_PORT |
|----------|-------------|------------|
| QQ 邮箱 | imap.qq.com | 993 |
| 163 邮箱 | imap.163.com | 993 |
| 126 邮箱 | imap.126.com | 993 |
| 企业微信邮箱 | imap.exmail.qq.com | 993 |

---

## 🚢 部署

### 一键部署

运行 `npm run deploy` 可自动完成：构建 → 打包 tar.gz（含 dist、.env、生产依赖）→ 上传到指定服务器。

```bash
# 1. 在 .env 中配置部署目标
# DEPLOY_HOST=192.168.1.100
# DEPLOY_USER=root
# DEPLOY_PATH=/opt/feishu-resume-assistant

# 2. 执行部署（构建 + 打包 + 上传）
npm run deploy

# 仅打包不上传（用于手动传输）
npm run deploy:pack
```

### 部署配置项

| 变量 | 说明 |
|------|------|
| `DEPLOY_HOST` | 目标服务器地址（IP 或域名） |
| `DEPLOY_USER` | SSH 登录用户，默认 `root` |
| `DEPLOY_PATH` | 服务器上的目标路径（tar.gz 将上传到此目录） |
| `DEPLOY_SSH_KEY` | 可选，SSH 私钥路径 |
| `DEPLOY_SSH_PORT` | 可选，SSH 端口，默认 `22` |

### 服务器端解压与运行

上传完成后，在服务器上执行：

```bash
cd /opt/feishu-resume-assistant
tar -xzf feishu-resume-assistant-*.tar.gz -C .
mv feishu-resume-assistant-*.tar.gz ../backup/   # 可选：备份
npm run start    # 或使用 pm2 start dist/index.js
```

---

## 📁 项目结构

```
feishu-resume-assistant/
├── src/
│   ├── index.ts           # 入口
│   ├── config/            # 配置
│   ├── services/          # 核心服务
│   │   ├── email.ts       # 邮件监控
│   │   ├── llm.ts         # 大模型调用
│   │   ├── resume-parser.ts
│   │   ├── resume-pipeline.ts
│   │   └── feishu.ts      # 飞书 API
│   └── utils/
├── .env.example           # 环境变量模板
├── package.json
└── README.md
```

---

## ❓ 常见问题

<details>
<summary><b>Q: 飞书多维表格的 Token 和 Table ID 在哪？</b></summary>

打开多维表格，URL 格式如下：
```
https://xxx.feishu.cn/base/POQzbpAGGaYKiMsI9yhc1TvSnZL?table=tblUpO6xVdOuku9p
                                    ↑ app_token           ↑ table_id
```
只需填写完整 URL 到 `FEISHU_BITABLE_URL`，程序会自动解析，无需单独配置。
</details>

<details>
<summary><b>Q: QQ 邮箱授权码怎么获取？</b></summary>

QQ 邮箱 → 设置 → 账户 → 开启 IMAP/SMTP 服务 → 生成授权码。**注意**：使用的是授权码，不是登录密码。
</details>

<details>
<summary><b>Q: 支持哪些简历格式？</b></summary>

支持 PDF、Word（.doc、.docx）。可在 `.env` 中通过 `SUPPORTED_FORMATS` 配置。
</details>

<details>
<summary><b>Q: 如何修改邮件检查频率？</b></summary>

在 `.env` 中设置 `EMAIL_POLL_INTERVAL=60`（单位：秒）。
</details>

<details>
<summary><b>Q: 如何停止服务？</b></summary>

在终端按 `Ctrl + C`。
</details>

---

## 📚 文档

| 文档 | 说明 |
|------|------|
| [docs/PRD.md](docs/PRD.md) | 产品需求文档 |
| [docs/FEISHU_BITABLE_READ_GUIDE.md](docs/FEISHU_BITABLE_READ_GUIDE.md) | 飞书多维表格配置与 API 指南 |
| [docs/TABLE_MATCHING_FEATURE.md](docs/TABLE_MATCHING_FEATURE.md) | 岗位匹配功能说明 |

---

## 📜 开发与脚本

| 命令 | 说明 |
|------|------|
| `npm run dev` | 开发模式启动 |
| `npm run build` | 编译 TypeScript |
| `npm run start` | 生产模式运行 |
| `npm run verify:pipeline` | 验证简历解析流程 |
| `npm run test:full-flow` | 端到端测试 |

---

## 📄 许可证

[MIT](LICENSE) License

---

<p align="center">
  <sub>如有问题或建议，欢迎提交 Issue 或 Pull Request</sub>
</p>
