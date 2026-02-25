# Skill 2: 批量写入记录到飞书多维表格

## 📋 功能说明

本技能用于批量写入数据记录到飞书多维表格，支持多种字段类型的数据转换。

## 🎯 使用场景

- 批量导入简历数据
- 同步外部数据到多维表格
- 数据迁移和备份

## 🚀 使用方法

### 命令行执行

```bash
cd c:\Users\K\project\feishu-resume-assistant
node .qwen/skills/skill2-bitable-records/write-records.js --data=./data.json
```

### 程序化调用

```javascript
const { writeRecords } = require('./write-records');

const result = await writeRecords({
  appToken: 'your_app_token',
  tableId: 'your_table_id',
  records: [
    { 姓名：'张三', 邮箱：'zhangsan@example.com', 岗位：'工程师' }
  ]
});
```

## 📤 输入参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| appToken | string | 是 | 多维表格 App Token |
| tableId | string | 是 | 数据表 ID |
| records | array | 是 | 记录数组 |
| dataType | string | 否 | 数据类型（resume/custom） |

## 📥 输出结果

```json
{
  "success": true,
  "written": 3,
  "failed": 0,
  "records": [
    { "name": "张三", "id": "recxxx", "status": "success" }
  ]
}
```

## ⚠️ 注意事项

1. 数字字段必须传入数字类型
2. 日期字段需要 Unix 时间戳
3. 单次最多写入 500 条记录

---

**版本：** 1.0.0  
**最后更新：** 2026-02-26
