# 飞书消息验证指南

通过本应用的「飞书消息验证」功能，可向指定用户（如黄哲龙）发送测试消息，验证应用连接是否正常。

## 前置条件

### 开通飞书应用权限

在 [飞书开放平台](https://open.feishu.cn/app) 中，为应用开通以下权限：

| 权限标识 | 权限名称 | 说明 |
|----------|----------|------|
| `im:message` | 发送消息 | 向用户发送消息（必选） |
| `contact:user.id:readonly` | 获取用户 user ID | 通过邮箱解析用户 open_id（必选） |

**开通路径**：开发者后台 → 选择应用 → 权限管理 → 搜索上述权限 → 申请并提交审核。

此外需在「机器人」→「可用性」中配置应用对目标用户可见（如「全部成员」或指定部门/用户）。

## 使用方式

### 配置接收者

在 `.env` 中设置接收者的飞书账号邮箱：

```
FEISHU_RECEIVE_EMAIL=zhelonghuang@qq.com
```

未配置时，将使用 `EMAIL_USERNAME`。

### 运行验证

```bash
npm run verify:feishu-message
```

脚本会通过邮箱获取 open_id，再向该用户发送验证消息。

### 自定义消息

```bash
npm run verify:feishu-message -- --message="自定义验证消息"
```

## 常见问题

**Q: 报错「contact:user.id:readonly」**  
A: 应用尚未开通「获取用户 user ID」权限，请在权限管理中申请并提交审核。

**Q: 报错「invalid receive_id」或发送失败**  
A: 检查应用「可用性」是否包含目标用户，以及是否已开通 `im:message` 权限。

**Q: 报错「未找到该邮箱对应的飞书用户」**  
A: 该邮箱未绑定飞书企业账号，请确认邮箱为飞书通讯录中的注册邮箱。
