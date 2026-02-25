# 岗位管理母表格系统使用指南

## 📋 系统概述

岗位管理母表格系统用于统一管理公司所有招聘岗位及其对应的简历收集表格。

### 核心功能

1. **岗位管理母表格** - 集中管理所有招聘岗位信息
2. **自动岗位匹配** - 收到简历后自动匹配到对应岗位
3. **定向简历收集** - 简历自动写入对应岗位的收集表格
4. **动态创建岗位** - 支持快速创建新岗位及简历收集表格

---

## 🚀 快速开始

### 步骤 1：创建岗位管理母表格

```bash
npm run skill:create-job-master
```

执行后会：
- 创建岗位管理母表格
- 创建 2 个示例岗位（前端工程师、后端工程师）
- 为每个岗位创建对应的简历收集表格
- 输出配置信息

### 步骤 2：配置环境变量

在 `.env` 文件中配置：

```bash
# 岗位管理母表格配置
JOB_MASTER_BITABLE_TOKEN=上一步输出的 app_token
JOB_MASTER_TABLE_ID=上一步输出的 table_id
```

### 步骤 3：重启服务

```bash
# 停止当前服务（Ctrl+C）
npm run dev
```

---

## 📊 数据结构

### 岗位管理母表格

| 字段 | 说明 | 示例 |
|------|------|------|
| 岗位名称 | 招聘岗位名称 | 前端工程师 |
| 所属部门 | 所属部门 | 技术部 |
| 岗位类型 | 全职/兼职/实习 | 全职 |
| 工作地点 | 工作地点 | 北京 |
| 薪资范围 | 薪资范围 | 20-40k |
| 岗位要求 | 岗位要求描述 | 3 年以上经验... |
| 岗位职责 | 岗位职责描述 | 负责前端开发... |
| 招聘状态 | 招聘中/已关闭/暂停 | 招聘中 |
| 简历收集表格 Token | 对应简历表格 Token | appxxx |
| 简历收集表格 ID | 对应简历表格 ID | tblxxx |
| 招聘人数 | 计划招聘人数 | 2 |
| 发布日期 | 岗位发布日期 | 2026-02-26 |
| 截止日期 | 招聘截止日期 | 2026-03-26 |
| 招聘负责人 | 负责人姓名 | 张三 |
| 负责人联系方式 | 负责人联系方式 | zhangsan@company.com |

### 简历收集表格（每个岗位一个）

每个岗位会自动创建一个独立的简历收集表格，包含标准简历字段：
- 姓名、性别、年龄
- 联系电话、投递邮箱
- 应聘岗位、自我介绍
- 教育背景、工作经历
- 技能特长、期望薪资
- 处理状态、备注

---

## 🔄 工作流程

### 简历自动处理流程

```
1. 收到新邮件
       ↓
2. 大模型判断是否为简历邮件
       ↓
3. 从邮件主题/正文提取岗位名称
       ↓
4. 在岗位管理母表格中匹配岗位
       ↓
   ┌──┴──┐
   │匹配成功│匹配失败
   ↓       ↓
5a. 找到对应  5b. 跳过处理
    简历收集表格
   ↓
6. 解析简历（PDF/正文）
   ↓
7. 写入对应岗位的简历收集表格
   ↓
8. 完成
```

### 岗位匹配规则

1. **精确匹配** - 岗位名称完全一致
2. **模糊匹配** - 关键词匹配度 ≥ 50%

示例：
- "前端工程师" → 匹配 "前端工程师" ✅
- "高级前端" → 匹配 "前端工程师" ✅（包含"前端"）
- "产品经理" → 无匹配 ❌

---

## 📝 使用示例

### 添加新岗位

#### 方式 1：在飞书界面手动添加

1. 打开岗位管理母表格
2. 添加新行，填写岗位信息
3. 系统会自动创建对应的简历收集表格

#### 方式 2：通过 API 创建

```javascript
const { jobPositionService } = require('./src/services/job-position');

await jobPositionService.createPosition({
  positionName: 'AI 算法工程师',
  department: '研发部',
  jobType: '全职',
  workLocation: '北京',
  salaryRange: '30-60k',
  requirements: '硕士以上学历，3 年以上经验',
  responsibilities: '负责 AI 算法研发',
  status: 'recruiting',
  openPositions: 2,
  recruiterName: '李四',
  recruiterContact: 'lisi@company.com',
});
```

### 查看岗位列表

```javascript
const positions = await jobPositionService.getPositions();
console.log(positions);
```

### 匹配岗位

```javascript
const position = await jobPositionService.matchPosition('前端开发');
if (position) {
  console.log('匹配到岗位:', position.positionName);
  console.log('简历表格:', position.resumeBitableToken);
} else {
  console.log('未匹配到岗位');
}
```

---

## ⚙️ 配置说明

### 环境变量

| 变量 | 说明 | 示例 |
|------|------|------|
| `JOB_MASTER_BITABLE_TOKEN` | 岗位管理母表格 Token | `appxxxxxxxxx` |
| `JOB_MASTER_TABLE_ID` | 岗位管理母表格 ID | `tblxxxxxxxxx` |

### 缓存配置

- 岗位列表缓存时间：5 分钟
- 缓存自动刷新：获取岗位时检查过期时间

---

## 🔧 高级功能

### 关闭岗位

```javascript
await jobPositionService.closePosition(recordId);
```

### 更新岗位信息

```javascript
await jobPositionService.updatePosition(recordId, {
  status: 'closed',
  openPositions: 0,
});
```

### 获取岗位详情

```javascript
const positions = await jobPositionService.getPositions();
const position = positions.find(p => p.positionName === '前端工程师');
```

---

## 📊 统计报表

可以在岗位管理母表格中使用飞书的统计功能：

1. **招聘进度统计** - 各岗位收到的简历数量
2. **状态分布** - 待处理/已查看/已联系/已录用/已淘汰
3. **来源分析** - 邮件来源统计

---

## ⚠️ 注意事项

1. **权限配置**
   - 确保应用有「多维表格」编辑权限
   - 岗位管理母表格需要共享给应用

2. **岗位命名**
   - 使用清晰、规范的岗位名称
   - 避免使用特殊字符
   - 便于大模型匹配

3. **简历收集表格**
   - 每个岗位自动创建独立的简历收集表格
   - 表格结构与标准简历字段一致
   - 不要手动修改表格结构

4. **匹配失败处理**
   - 未匹配到岗位的简历会被跳过
   - 可以在日志中查看未匹配的岗位名称
   - 手动在母表格中添加对应岗位

---

## 🐛 故障排查

### 问题 1：未匹配到岗位

**原因**：岗位管理母表格中没有对应岗位

**解决**：
1. 检查母表格中是否有该岗位
2. 确认岗位状态为「招聘中」
3. 尝试使用更通用的岗位名称

### 问题 2：简历未写入表格

**原因**：岗位配置不完整

**解决**：
1. 检查「简历收集表格 Token」和「简历收集表格 ID」是否为空
2. 确认飞书配置正确
3. 查看日志中的错误信息

### 问题 3：岗位列表为空

**原因**：缓存或配置问题

**解决**：
1. 检查环境变量配置
2. 清除缓存（重启服务）
3. 确认母表格中有数据

---

**最后更新：** 2026-02-26
