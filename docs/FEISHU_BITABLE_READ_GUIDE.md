# 飞书多维表格读取指南

本文档记录正确读取飞书多维表格（Bitable）的相关内容，供后续开发与维护参考。

---

## 一、配置与 URL 解析

### 1.1 环境变量

在 `.env` 中配置：

```env
FEISHU_APP_ID=你的应用ID
FEISHU_APP_SECRET=你的应用Secret
FEISHU_BITABLE_URL=https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47&view=vewxjx9LTa
```

### 1.2 URL 格式说明

支持的 URL 格式：

| 格式 | 示例 |
|------|------|
| 完整 URL | `https://xxx.feishu.cn/base/{app_token}?table={table_id}&view={view_id}` |
| 仅表格 | `https://xxx.feishu.cn/base/{app_token}?table={table_id}` |
| 仅多维表 | `https://xxx.feishu.cn/base/{app_token}` |

- **app_token（bitableToken）**：多维表格唯一标识，从 `/base/` 后提取
- **table_id**：数据表 ID，从 `table=` 参数提取
- **view_id**：视图 ID，从 `view=` 参数提取（可选）

### 1.3 项目中的解析方式

`src/utils/bitable-url-parser.ts` 提供 `parseBitableUrl(url)`，从 `FEISHU_BITABLE_URL` 自动解析：

```typescript
import { parseBitableUrl } from '../utils/bitable-url-parser';

const info = parseBitableUrl(process.env.FEISHU_BITABLE_URL);
// info.bitableToken, info.tableId, info.viewId
```

`src/config/index.ts` 会在启动时解析 URL 并填充 `config.feishu`。

---

## 二、API 认证

### 2.1 获取 tenant_access_token

**接口：** `POST https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal`

```json
{
  "app_id": "cli_xxx",
  "app_secret": "xxx"
}
```

响应中的 `tenant_access_token` 用于后续所有 API 请求的 `Authorization: Bearer {token}` 头。

### 2.2 所需权限

- `bitable:app` 或 `base:table:read`：读取多维表格
- `base:table:write`：写入记录

---

## 三、核心读取 API

### 3.1 列出所有数据表

**接口：** `GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables`

分页参数：`page_size`, `page_token`

返回字段：`table_id`, `name`, `revision`, `description` 等。

### 3.2 获取数据表字段

**接口：** `GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields`

返回字段：`field_id`, `field_name`, `type`, `is_primary` 等。

### 3.3 获取数据表视图

**接口：** `GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/views`

### 3.4 查询记录列表

**接口：** `GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records`

支持过滤：`filter` 参数（JSON 格式，如按字段值查询）。

### 3.5 获取单条记录

**接口：** `GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/{record_id}`

---

## 四、字段类型对照

飞书 API 中字段 `type` 与含义：

| type | 含义 |
|------|------|
| 1 | 文本 |
| 2 | 数字 |
| 3 | 单选 |
| 4 | 多选 |
| 5 | 日期 |
| 6 | 复选框 |
| 7 | 人员 |
| 8 | 超链接 |
| 9 | 附件 |
| 10 | 单向关联 |
| 11 | 双向关联 |
| 12 | 查找引用 |
| 13 | 创建时间 |
| 14 | 最后更新时间 |
| 15 | 创建人 |
| 16 | 修改人 |
| 17 | 公式 |
| 18 | 长文本 |

---

## 五、项目中的使用方式

### 5.1 FeishuService（src/services/feishu.ts）

- `listAllTables()`：列出所有数据表
- `getTableFields()`：获取指定表格字段
- `listRecords(filter?)`：查询记录
- `getRecord(recordId)`：获取单条记录
- `createRecord(fields, tableId?)`：创建记录
- `findMatchingTable(position, threshold)`：按岗位名称匹配数据表

### 5.2 结构检查脚本

```bash
node .qwen/skills/inspect-bitable-structure.js
```

脚本会：

1. 从 `.env` 加载配置（支持项目根目录 `.env`）
2. 从 `FEISHU_BITABLE_URL` 解析 app_token（若未配置 `FEISHU_BITABLE_TOKEN`）
3. 列出所有数据表、视图、字段

---

## 六、当前多维表格结构（示例）

**App Token：** `DQM2bgAKGagm8IsEqZrcfI4tnHh`  
**访问地址：** https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh

| 数据表名称 | Table ID | 说明 |
|------------|----------|------|
| 数据表 | tbl1BraGdrws4Y47 | 主简历数据表 |
| 技术类型岗位招聘 | tblaBRhVfyYd3fdZ | 技术类岗位 |

主表字段包括：姓名、投递邮箱、联系电话、应聘岗位、自我介绍、性别、年龄、现居地、最高学历、毕业院校、专业、工作年限、当前公司、当前职位、期望薪资、到岗时间、技能特长、**简历附件**（PDF 上传）、投递时间、邮件主题、处理状态、备注等。

---

## 七、常见问题

1. **Token 获取失败**：检查 `FEISHU_APP_ID`、`FEISHU_APP_SECRET` 是否正确。
2. **403/权限错误**：在飞书开放平台确认应用已开通多维表格相关权限。
3. **URL 解析失败**：`FEISHU_BITABLE_URL` 需为完整 URL，且包含 `/base/{app_token}`。
4. **字段类型不匹配**：写入时需符合飞书字段类型（如日期为时间戳、单选为选项值等）。

---

## 八、管线验证

### 8.1 验证命令

```bash
# 使用 mock/real_resumes 中的 PDF 验证完整管线（含岗位匹配）
npm run verify:pipeline

# 使用默认表格验证（跳过岗位匹配，确保能写入）
npm run verify:pipeline:default

# 指定 PDF 路径
npx ts-node scripts/verify-pipeline.ts --pdf=./mock/real_resumes/xxx.pdf
```

### 8.2 管线流程

1. **PDF 解析**：提取文本
2. **LLM 提取**：使用 DeepSeek 提取结构化简历信息
3. **岗位匹配**（可选）：根据应聘岗位查找最匹配的数据表
4. **飞书写入**：将结构化数据写入匹配的表格

### 8.3 数据表匹配逻辑（必选步骤）

管线**必须先**完成以下步骤，才允许录入：

1. **获取所有数据表**：调用飞书 API 列出多维表格中的全部数据表
2. **匹配最相关岗位**：根据简历中的「应聘岗位」与各数据表名称计算相似度
3. **有匹配则写入**：找到最匹配的数据表后，将信息录入该表
4. **无匹配则拒绝**：若应聘岗位为空或与任何数据表均不匹配，**拒绝录入**，不写入任何表

- 启用时（默认）：按岗位名称与数据表名称的相似度匹配（阈值默认 0.6）
- 应聘岗位为空：拒绝录入
- 未匹配时：拒绝录入，返回 `skipReason`
- 使用 `--no-matching` 时（仅用于测试）：直接写入默认表格，跳过岗位匹配

---

## 九、驱动机器人发信息脚本

### 9.1 命令

```bash
npm run drive:feishu
```

### 9.2 功能

| 参数 | 说明 |
|------|------|
| `--message="内容"` | 发送文本消息到飞书（群聊或私聊） |
| `--resume=path` | 处理简历并录入飞书多维表格 |
| `--resume=auto` | 自动使用 mock/real_resumes 中的 PDF |
| `--no-matching` | 简历模式：使用默认表格（跳过岗位匹配） |

### 9.3 发消息配置

在 `.env` 中添加：

```env
FEISHU_RECEIVE_ID=oc_xxx          # 群聊 chat_id 或用户 open_id
FEISHU_RECEIVE_ID_TYPE=chat_id    # chat_id | open_id | user_id | email
```

飞书应用需开通 **im:message**（发送消息）权限。

### 9.4 示例

```bash
# 发送消息
npm run drive:feishu -- --message="新简历已入库"

# 处理简历并录入
npm run drive:feishu -- --resume=auto --no-matching

# 同时发消息 + 处理简历
npm run drive:feishu -- --message="正在处理新简历" --resume=auto --no-matching
```

---

**文档版本：** 1.0  
**最后更新：** 2026-02-27
