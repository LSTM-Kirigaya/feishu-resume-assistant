# Mock 简历数据测试指南

## 📁 Mock 数据位置

```
mock/
└── resumes/
    ├── resume_001.json          # 张三 - 前端工程师简历数据
    ├── resume_002.json          # 李四 - 后端工程师简历数据
    ├── resume_003.json          # 王五 - 产品经理简历数据
    ├── resume_001.pdf           # 张三简历 PDF
    ├── resume_002.pdf           # 李四简历 PDF
    └── resume_003.pdf           # 王五简历 PDF
```

---

## 📋 Mock 数据结构

每份简历包含以下信息：

```json
{
  "id": "resume_001",
  "email_info": {
    "subject": "应聘前端工程师 - 张三 - 5 年经验",
    "from": "zhangsan.dev@gmail.com",
    "to": "zhelonghuang@qq.com",
    "received_time": "2026-02-26T09:30:00+08:00"
  },
  "candidate_info": {
    "name": "张三",
    "gender": "男",
    "age": "28",
    "email": "zhangsan.dev@gmail.com",
    "phone": "13800138000",
    "location": "北京市朝阳区",
    "position": "前端工程师",
    "self_introduction": "...",
    "education": [...],
    "work_experience": [...],
    "project_experience": [...],
    "skills": "...",
    "expected_salary": "25-35k",
    "available_date": "2026-03-15"
  },
  "attachments": [
    {
      "filename": "张三 - 前端工程师简历.pdf",
      "local_path": "mock/resumes/zhangsan_resume.pdf"
    }
  ]
}
```

---

## 🧪 测试步骤

### 步骤 1：确认多维表格字段已添加

在写入数据之前，请先在飞书界面添加 PRD 定义的字段：

1. 打开表格：https://bcnkfk6ai293.feishu.cn/base/POQzbpAGGaYKiMsI9yhc1TvSnZL?table=tblUpO6xVdOuku9p
2. 添加以下字段（至少添加核心字段）：

| 字段名 | 类型 | 必填 |
|--------|------|------|
| 姓名 | 文本 | ✅ |
| 性别 | 单选 | - |
| 年龄 | 数字 | - |
| 投递邮箱 | 邮箱 | ✅ |
| 联系电话 | 电话 | - |
| 现居地 | 文本 | - |
| 应聘岗位 | 文本 | ✅ |
| 自我介绍 | 长文本 | - |
| 最高学历 | 单选 | - |
| 毕业院校 | 文本 | - |
| 专业 | 文本 | - |
| 工作年限 | 数字 | - |
| 当前公司 | 文本 | - |
| 当前职位 | 文本 | - |
| 期望薪资 | 文本 | - |
| 到岗时间 | 日期 | - |
| 技能特长 | 长文本 | - |
| 投递时间 | 日期时间 | - |
| 邮件主题 | 文本 | - |
| 处理状态 | 单选 | ✅ |
| 备注 | 长文本 | - |

### 步骤 2：运行测试

```bash
cd c:\Users\K\project\feishu-resume-assistant
npx ts-node tests/test-write-mock-resumes.ts
```

### 步骤 3：验证结果

测试完成后：

1. 打开表格查看数据是否写入成功
2. 检查字段映射是否正确
3. 确认数据格式是否符合预期

---

## 📊 预期结果

成功的测试应该：

1. ✅ 3 份简历全部写入成功
2. ✅ 字段映射正确
3. ✅ 数据格式符合飞书多维表格要求
4. ✅ 可以在表格中看到完整的候选人信息

---

## 🔧 常见问题

### Q: FieldNameNotFound 错误

**原因**：表格中缺少对应的字段

**解决**：在飞书界面添加缺失的字段

### Q: 数据类型不匹配

**原因**：字段类型与数据格式不匹配

**解决**：检查字段类型设置，确保与 PRD 定义一致

### Q: 写入成功但数据显示异常

**原因**：可能是单选字段选项不匹配

**解决**：检查单选字段的选项配置

---

## 📝 下一步

测试通过后，可以继续实现：

1. 邮箱监控模块
2. 大模型简历识别模块
3. PDF 简历解析模块
4. 完整的端到端流程

---

**最后更新：** 2026-02-26
