# 飞书多维表格管理指南

## 📋 查看多维表格

由于飞书 API 限制，列出所有多维表格需要**云文档权限**。

### 方法 1：在飞书界面查看（推荐）

1. 访问飞书云文档：https://bcnkfk6ai293.feishu.cn/drive/folder/
2. 查看所有多维表格

### 方法 2：使用 API（需要权限）

需要先在飞书开放平台申请以下权限之一：
- `drive:drive`
- `drive:drive:readonly`
- `space:document:retrieve`

申请链接：
```
https://open.feishu.cn/app/cli_a9146a4a2ef85bc6/auth?q=drive:drive,drive:drive:readonly,space:document:retrieve&op_from=openapi&token_type=tenant
```

## 🗑️ 删除多维表格

### 方法 1：在飞书界面删除（推荐）

1. 打开多维表格
2. 点击右上角「···」或「分享」
3. 选择「移动到回收站」或「删除」

### 方法 2：使用 API 删除

```bash
# 删除特定的多维表格
node .qwen/skills/skill4-manage-bitable/list-batables.js --delete --token=YOUR_APP_TOKEN
```

## 📊 当前项目创建的多维表格

| 名称 | App Token | 状态 |
|------|-----------|------|
| 简历投递管理 -2026-02-26 | POQzbpAGGaYKiMsI9yhc1TvSnZL | ✅ 正在使用 |
| 简历投递管理 -PRD-2026-02-25 | U98nbgwkNaedLXsS3y3cjKPRnKd | ⚠️ 可删除 |
| 简历管理 -2026-02-26 | NHDXbgjJUapYtlspD67cWCc3nGg | ⚠️ 可删除 |
| 简历管理 -2026-02-26-fmsk | CN47btI7Lah6plsUGKmcH24Dnjb | ⚠️ 可删除 |
| 简历投递管理 -2026-02-25 | EfB6b6ISGaQV3nsm5GVcXpvwndb | ⚠️ 可删除 |

## 🔧 清理建议

### 保留
- ✅ `POQzbpAGGaYKiMsI9yhc1TvSnZL` - 当前正在使用的表格，包含 PRD 定义的字段和测试数据

### 可删除
- ⚠️ 其他所有测试表格都可以删除

## 📝 手动删除步骤

1. 访问表格 URL，例如：
   ```
   https://bcnkfk6ai293.feishu.cn/base/U98nbgwkNaedLXsS3y3cjKPRnKd
   ```

2. 点击右上角「···」

3. 选择「移动到回收站」

4. 确认删除

---

**最后更新：** 2026-02-26
