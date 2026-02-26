# 飞书多维表格结构查看指南

## 📊 当前多维表格

**表格 URL:** https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh

---

## 🔍 如何查看数据表和视图

### 方法 1：飞书界面查看（推荐）

1. **打开多维表格**
   ```
   https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh
   ```

2. **查看数据表**
   - 在表格底部或左侧，你会看到所有数据表的标签
   - 点击标签可以切换不同的数据表

3. **查看视图**
   - 切换到某个数据表后
   - 在表格上方或左侧可以看到不同的视图
   - 常见视图类型：
     - 📊 表格视图（默认）
     - 📈 看板视图
     - 📅 日历视图
     - 🖼️ 画廊视图
     - 📝 表单视图

4. **复制 Table ID**
   - 切换到某个数据表
   - 查看浏览器 URL
   - `table=` 后面的部分就是 Table ID
   ```
   https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tblxxxxxxxxx
                                                                       ↑ 这就是 Table ID
   ```

---

### 方法 2：使用 API 脚本

```bash
node .qwen/skills/inspect-bitable-structure.js
```

**注意：** 需要正确的 App Secret 才能调用 API。

---

## 📋 已知的数据表

根据之前的操作记录，这个多维表格中应该有：

| 序号 | 数据表名称 | Table ID | 说明 |
|------|------------|----------|------|
| 1 | **数据表**（默认） | `tbl1BraGdrws4Y47` | 最初创建时的默认表 |
| 2 | **待处理简历** | `tblaAi4hv55xRtDZ` | 刚刚创建的 |
| 3 | **已处理简历** | `tbl7iOOy1waIrxGJ` | 刚刚创建的 |

---

## 🔧 修复 API 认证

如果需要修复 API 认证，请按以下步骤操作：

### 1. 检查应用状态

访问飞书开放平台：
```
https://open.feishu.cn/app/cli_a9146a4a2ef85bc6
```

确认：
- ✅ 应用已发布
- ✅ 应用已启用
- ✅ 有多维表格权限

### 2. 重新获取 App Secret

1. 进入应用管理页面
2. 点击「凭证管理」
3. 点击「查看」App Secret
4. 复制新的 App Secret
5. 更新到 `.env` 文件：
   ```bash
   FEISHU_APP_SECRET=新的 Secret
   ```

### 3. 测试 API

```bash
node .qwen/skills/inspect-bitable-structure.js
```

---

## 📊 视图类型说明

| 视图类型 | 说明 | 适用场景 |
|----------|------|----------|
| 📊 表格视图 | 传统表格形式 | 数据录入、编辑 |
| 📈 看板视图 | 卡片式展示 | 任务管理、状态跟踪 |
| 📅 日历视图 | 日历形式展示 | 日期相关数据 |
| 🖼️ 画廊视图 | 卡片墙展示 | 图片展示、产品目录 |
| 📝 表单视图 | 表单形式 | 数据收集、报名 |
| 🗂️ 甘特图 | 时间轴展示 | 项目进度管理 |
| 📊 仪表盘 | 图表统计 | 数据分析、报表 |

---

**最后更新：** 2026-02-26
