# Skill 4: 飞书多维表格管理

## 📋 功能说明

本技能用于查看和管理飞书多维表格，支持列出所有表格和批量删除测试表格。

## 🎯 使用场景

### 场景 1：查看所有多维表格

查看当前企业/组织下的所有多维表格：

```bash
node .qwen/skills/skill4-manage-bitable/list-batables.js
```

### 场景 2：清理测试表格

删除所有名称包含"测试"、"简历"、"PRD"等关键词的测试表格：

```bash
node .qwen/skills/skill4-manage-bitable/list-batables.js --delete
```

### 场景 3：预览删除

预览将要删除的表格，不实际执行删除：

```bash
node .qwen/skills/skill4-manage-bitable/list-batables.js --delete --dryRun
```

## 🚀 使用方法

### 命令行执行

```bash
# 列出所有多维表格
node .qwen/skills/skill4-manage-bitable/list-batables.js

# 删除测试表格
node .qwen/skills/skill4-manage-bitable/list-batables.js --delete

# 预览删除
node .qwen/skills/skill4-manage-bitable/list-batables.js --delete --dryRun
```

### 程序化调用

```javascript
const { listBitables, deleteBitable } = require('./list-batables');

// 列出所有表格
const token = await getTenantAccessToken();
const bitables = await listBitables(token);

// 删除指定表格
await deleteBitable(token, 'app_token_xxx');
```

## ⚠️ 注意事项

1. **删除操作不可恢复**：删除多维表格后，数据无法恢复
2. **权限要求**：需要企业管理员权限或表格所有者权限
3. **API 限制**：飞书 API 对删除操作有频控限制

## 🔒 安全建议

1. 使用 `--dryRun` 参数先预览删除内容
2. 确认要删除的表格名称
3. 备份重要数据后再执行删除

---

**版本：** 1.0.0  
**最后更新：** 2026-02-26
