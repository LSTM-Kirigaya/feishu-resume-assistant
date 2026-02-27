# 飞书机器人私聊上传简历 - 配置指南

通过飞书私聊机器人，用户可直接上传 PDF 简历，系统自动解析并录入多维表格。

## 前置要求

- 企业自建应用（飞书开放平台创建）
- 应用已配置 `FEISHU_APP_ID`、`FEISHU_APP_SECRET`
- 应用已配置 `FEISHU_BITABLE_URL`（多维表格地址）

## 一、飞书开放平台配置

### 1. 应用凭证

在 [飞书开放平台](https://open.feishu.cn/app) 进入你的应用 → **凭证与基础信息**，复制：

- `App ID` → 填入 `.env` 的 `FEISHU_APP_ID`
- `App Secret` → 填入 `.env` 的 `FEISHU_APP_SECRET`

### 2. 权限配置

在 **权限管理** 中开通：

| 权限 | 说明 |
|------|------|
| `im:message` | 接收与发送消息 |
| `im:message.resource:readonly` | 获取消息中的资源文件（下载附件）|
| `calendar:calendar:readonly` | 读取日历（预约会议功能，可选）|
| `calendar:calendar:readwrite_as_manager` | 创建日程（预约会议功能，可选）|

保存后，在 **版本管理与发布** 中发布新版本并让管理员通过。

### 3. 事件订阅（长连接模式）

**重要**：必须先启动本应用，再在控制台配置事件订阅。

1. 在项目根目录执行 `npm run dev` 或 `npm start`，保持运行
2. 打开 **事件订阅** 配置页
3. 订阅方式选择 **「使用长连接接收事件」**，点击保存  
   - 若提示「应用未建立长连接」，说明应用未启动或长连接未建立成功
4. 在 **添加事件** 中添加：`im.message.receive_v1`（接收消息）
5. 保存配置

### 4. 启用机器人能力

在 **应用功能** → **机器人** 中：

- 启用机器人
- 如需仅私聊使用，可不勾选「加入群聊」

## 二、本地配置

在 `.env` 中新增或确认：

```env
FEISHU_APP_ID=cli_xxxxxxxx
FEISHU_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
FEISHU_BITABLE_URL=https://xxx.feishu.cn/base/xxx?table=xxx
```

## 三、使用方式

1. 启动应用：`npm run dev` 或 `npm start`
2. 在飞书中搜索应用名称，进入与机器人的私聊或群聊
3. **录入简历**：直接上传 PDF，或发送「录入」后连续上传多个 PDF
4. **批量录入**：一次发送多个 PDF 并说「录入这些 PDF」，会逐一解析并写入多维表格
5. **预约面试**：发送「为 XXX 预约面试」或「帮 XXX 预约会议」，机器人会：
   - 在多维表格中查找该候选人
   - 创建飞书日程（默认明天 14:00-15:00）
   - 将会议链接写入「面试会议链接」列
   - 向候选人邮箱发送面试提醒

## 四、常见问题

**Q: 提示「应用未建立长连接」**  
A: 先启动应用（`npm run dev`），确保长连接建立后再去事件订阅页保存配置。

**Q: 上传 PDF 后无回复**  
A: 检查是否已添加 `im.message.receive_v1` 事件，以及权限是否已开通并发布。

**Q: 下载附件失败**  
A: 确认已开通 `im:message.resource:readonly` 权限，且文件小于 100MB。
