# Skill 1: 批量创建飞书多维表格字段

## 📋 功能说明

本技能用于批量创建飞书多维表格的字段，支持 PRD 定义的所有字段类型。

## 🎯 使用场景

- 初始化新的简历管理表格
- 批量添加字段到现有表格
- 根据 PRD 快速搭建表格结构

## 🚀 使用方法

### 命令行执行

```bash
cd c:\Users\K\project\feishu-resume-assistant
node .qwen/skills/skill1-bitable-fields/create-fields.js
```

### 程序化调用

```javascript
const { createBitableFields } = require('./create-fields');

const result = await createBitableFields({
  appToken: 'your_app_token',
  tableId: 'your_table_id',
  fields: [
    { field_name: '姓名', type: 1 },
    { field_name: '邮箱', type: 1 },
    { field_name: '状态', type: 3, options: ['待处理', '已处理'] }
  ]
});
```

## 📝 字段类型说明

| type | 字段类型 | 说明 |
|------|----------|------|
| 1 | 多行文本 | 单行或多行文本 |
| 2 | 数字 | 数值类型 |
| 3 | 单选 | 下拉单选 |
| 4 | 多选 | 多选标签 |
| 5 | 日期 | 日期选择 |
| 9 | 附件 | 文件上传 |
| 15 | 最后更新时间 | 自动更新时间 |

## 📤 输入参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| appToken | string | 是 | 多维表格 App Token |
| tableId | string | 是 | 数据表 ID |
| fields | array | 是 | 字段配置数组 |

## 📥 输出结果

```json
{
  "success": true,
  "created": 21,
  "failed": 1,
  "fields": [
    { "name": "姓名", "id": "fldxxx", "status": "success" }
  ]
}
```

---

**版本：** 1.0.0  
**最后更新：** 2026-02-26
