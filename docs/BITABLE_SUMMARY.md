# 当前项目多维表格汇总

## 📊 表格列表

根据项目配置和创建记录，当前项目涉及以下多维表格：

---

## 1. 简历收集表格（正在使用）✅

**当前配置的表格，所有简历都会写入这里**

| 配置项 | 值 |
|--------|-----|
| **Token** | `POQzbpAGGaYKiMsI9yhc1TvSnZL` |
| **Table ID** | `tblUpO6xVdOuku9p` |
| **访问 URL** | https://bcnkfk6ai293.feishu.cn/base/POQzbpAGGaYKiMsI9yhc1TvSnZL?table=tblUpO6xVdOuku9p |
| **用途** | 存储所有收到的简历信息 |
| **状态** | ✅ 正在使用 |

**字段结构：**
| 字段 | 说明 |
|------|------|
| 姓名 | 候选人姓名 |
| 性别 | 性别 |
| 年龄 | 年龄 |
| 投递邮箱 | 联系邮箱 |
| 联系电话 | 手机号码 |
| 现居地 | 现居城市 |
| 应聘岗位 | 意向职位 |
| 自我介绍 | 求职信/自我描述 |
| 最高学历 | 学历信息 |
| 毕业院校 | 学校名称 |
| 专业 | 所学专业 |
| 工作年限 | 工作年数 |
| 当前公司 | 目前就职公司 |
| 当前职位 | 目前职位 |
| 期望薪资 | 期望薪资范围 |
| 到岗时间 | 可到岗日期 |
| 技能特长 | 专业技能 |
| 邮件主题 | 原始邮件主题 |
| 处理状态 | 待处理/已查看/已联系/已录用/已淘汰 |
| 备注 | HR 备注信息 |
| 投递时间 | 自动记录投递时间 |

---

## 2. 历史测试表格（已废弃）⚠️

以下表格是在开发过程中创建的测试表格，**已不再使用**：

| 名称 | Token | 说明 |
|------|-------|------|
| 简历投递管理 -2026-02-26 | `DQM2bgAKGagm8IsEqZrcfI4tnHh` | 用户手动创建的表格 |
| 简历投递管理 -PRD-2026-02-25 | `U98nbgwkNaedLXsS3y3cjKPRnKd` | PRD 测试表格 |
| 简历管理 | `NHDXbgjJUapYtlspD67cWCc3nGg` | 测试表格 |
| 简历管理 -2026-02-26-fmsk | `CN47btI7Lah6plsUGKmcH24Dnjb` | 测试表格 |
| 简历投递管理 -2026-02-25 | `EfB6b6ISGaQV3nsm5GVcXpvwndb` | 测试表格 |

**建议：** 这些表格可以手动删除，避免混淆。

---

## 3. 岗位管理母表格（未创建）⏳

**用于管理多个招聘岗位的母表格，每个岗位对应一个简历收集表格**

| 配置项 | 值 |
|--------|-----|
| **Token** | 未配置 |
| **Table ID** | 未配置 |
| **状态** | ⏳ 待创建 |

**创建方式：**
```bash
npm run skill:create-job-master
```

**创建后需要配置：**
```bash
JOB_MASTER_BITABLE_TOKEN=新创建的 token
JOB_MASTER_TABLE_ID=新创建的 table_id
```

---

## 🔍 如何查看所有多维表格

### 方法 1：飞书云文档界面（推荐）

1. 打开飞书云文档：https://bcnkfk6ai293.feishu.cn/drive/folder/
2. 在左侧筛选「多维表格」
3. 查看所有你创建的多维表格

### 方法 2：使用 API 脚本

```bash
node .qwen/skills/list-all-batables.js
```

**注意：** 需要申请云文档权限：
- 访问：https://open.feishu.cn/app/cli_a9146a4a2ef85bc6/auth
- 申请权限：`base:app`, `base:app:read`

---

## 📋 表格关系说明

### 不使用岗位管理（当前配置）

```
邮箱 → AI 解析 → 简历收集表格
                  ↓
         所有简历都在这里
```

**优点：** 简单，适合单一岗位
**缺点：** 所有岗位简历混在一起

### 使用岗位管理（可选）

```
邮箱 → AI 解析 → 岗位匹配 → 对应岗位的简历收集表格
                  ↓
        岗位管理母表格
        ├── 前端工程师 → 简历收集表 (前端)
        ├── 后端工程师 → 简历收集表 (后端)
        └── 产品经理   → 简历收集表 (产品)
```

**优点：** 按岗位分类，便于管理
**缺点：** 需要额外配置

---

## ⚙️ 配置说明

### 当前配置（`.env`）

```bash
# 简历收集表格（正在使用）
FEISHU_BITABLE_TOKEN=POQzbpAGGaYKiMsI9yhc1TvSnZL
FEISHU_TABLE_ID=tblUpO6xVdOuku9p

# 岗位管理母表格（未配置）
JOB_MASTER_BITABLE_TOKEN=
JOB_MASTER_TABLE_ID=
```

### 如何切换表格

如果需要切换到其他表格，修改 `.env` 中的配置后重启服务：

```bash
FEISHU_BITABLE_TOKEN=新的 Token
FEISHU_TABLE_ID=新的 Table ID
```

---

## 🧹 清理建议

### 可以删除的表格

以下表格可以安全删除：
- `DQM2bgAKGagm8IsEqZrcfI4tnHh`
- `U98nbgwkNaedLXsS3y3cjKPRnKd`
- `NHDXbgjJUapYtlspD67cWCc3nGg`
- `CN47btI7Lah6plsUGKmcH24Dnjb`
- `EfB6b6ISGaQV3nsm5GVcXpvwndb`

### 必须保留的表格

- `POQzbpAGGaYKiMsI9yhc1TvSnZL` ← 正在使用的简历收集表格

---

**最后更新：** 2026-02-26
