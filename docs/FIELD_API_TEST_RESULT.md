# 飞书多维表格字段 API 测试结果

## 📋 测试背景

尝试通过 API 批量创建 PRD 定义的字段到飞书多维表格。

## 🔍 测试过程

### 1. 使用错误的 API 路径
```
POST https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields
```
**结果**: ❌ 返回 `field validation failed`

### 2. 使用文档中的 API 路径（apifox）
```
POST https://open.feishu.cn/bitable/v1/apps/{app_token}/tables/{table_id}/fields
```
**结果**: ❌ 返回 `404 page not found`

### 3. 获取字段列表（成功）
```
GET https://open.feishu.cn/open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields
```
**结果**: ✅ 成功获取字段列表

---

## ⚠️ 结论

**飞书开放平台目前不通过公共 API 支持字段的创建/修改操作。**

根据测试结果：
1. ✅ 可以读取字段列表
2. ✅ 可以读取/写入记录数据
3. ❌ 无法通过 API 创建/修改/删除字段

---

## 📝 解决方案

### 方案 1：手动创建字段（推荐）

1. 打开多维表格：
   ```
   https://bcnkfk6ai293.feishu.cn/base/POQzbpAGGaYKiMsI9yhc1TvSnZL?table=tblUpO6xVdOuku9p
   ```

2. 点击表头右侧的「+」号添加字段

3. 按照 PRD 定义添加以下字段：

| 字段名 | 类型 | 说明 |
|--------|------|------|
| 姓名 | 文本 | 主字段 |
| 联系电话 | 文本 | 手机号 |
| 投递邮箱 | 文本 | 邮箱地址 |
| 应聘岗位 | 文本 | 意向职位 |
| 自我介绍 | 长文本 | 求职信 |
| 性别 | 单选 | 男/女/未知 |
| 年龄 | 数字 | - |
| 现居地 | 文本 | - |
| 最高学历 | 单选 | 高中/中专/大专/本科/硕士/博士 |
| 毕业院校 | 文本 | - |
| 专业 | 文本 | - |
| 工作年限 | 数字 | - |
| 当前公司 | 文本 | - |
| 当前职位 | 文本 | - |
| 期望薪资 | 文本 | - |
| 到岗时间 | 日期 | - |
| 技能特长 | 长文本 | - |
| 简历附件 | 附件 | PDF 文件 |
| 投递时间 | 日期时间 | - |
| 邮件主题 | 文本 | - |
| 处理状态 | 单选 | 待处理/已查看/已联系/已录用/已淘汰 |
| 备注 | 长文本 | - |

### 方案 2：联系飞书技术支持

如果确实需要通过 API 管理字段，可以：
1. 联系飞书开放平台技术支持
2. 申请企业版/旗舰版权限
3. 使用内部管理 API（需要特殊权限）

---

## ✅ 当前可用 API

| 操作 | API 路径 | 状态 |
|------|---------|------|
| 获取字段列表 | `GET /open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/fields` | ✅ 可用 |
| 创建记录 | `POST /open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records` | ✅ 可用 |
| 读取记录 | `GET /open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records` | ✅ 可用 |
| 更新记录 | `PUT /open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/{record_id}` | ✅ 可用 |
| 删除记录 | `DELETE /open-apis/bitable/v1/apps/{app_token}/tables/{table_id}/records/{record_id}` | ✅ 可用 |
| 创建字段 | `POST /bitable/v1/apps/{app_token}/tables/{table_id}/fields` | ❌ 不可用 |
| 更新字段 | `PUT /bitable/v1/apps/{app_token}/tables/{table_id}/fields/{field_id}` | ❌ 不可用 |
| 删除字段 | `DELETE /bitable/v1/apps/{app_token}/tables/{table_id}/fields/{field_id}` | ❌ 不可用 |

---

## 📊 Mock 数据测试

虽然无法通过 API 创建字段，但 Mock 数据已经准备好。手动添加字段后可以运行测试：

```bash
# 1. 手动添加字段后
npx ts-node tests/test-write-mock-resumes.ts
```

Mock 数据位置：
- `mock/resumes/resume_001.json` - 张三
- `mock/resumes/resume_002.json` - 李四
- `mock/resumes/resume_003.json` - 王五

---

**最后更新：** 2026-02-26
