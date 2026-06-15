# 通知与动作确认设计

## 1. 通知目标

通知不是简单提醒“素材衰退了”，而是帮助优化师快速知道：

- 哪条素材有风险
- 风险等级是什么
- 哪些指标异常
- 当前仍在消耗多少预算
- AI 判断的可能原因是什么
- 下一步建议动作是什么

## 2. 渠道

### 站内通知

- 默认开启
- 不允许关闭
- 用于工作台弹窗和预警中心
- 不依赖外部服务

### 邮件通知

通过 SMTP 配置：

- SMTP Host
- SMTP Port
- SMTP User
- SMTP Password
- SMTP From
- SMTP Use TLS
- 默认收件人 email_to

未配置时，点击发送邮件会提示：

> 邮件通知未配置，请先前往设置中心配置 SMTP。

### Webhook 通知

通过通用 Webhook 推送预警事件：

- Webhook URL
- 可选 Header Key
- 可选 Header Value
- 可选 Secret

Webhook 可用于接入 OpenClaw / Hermes / 飞书 / 企业微信 / 钉钉等内部协作系统。系统不会写死某一个平台，而是通过通用 Webhook 方式推送预警事件。

未配置时，点击发送 Webhook 会提示：

> Webhook 未配置，请先前往设置中心配置 Webhook URL。

## 3. 通知策略

默认策略：

- 严重衰退弹窗：开启
- 空耗风险弹窗：开启
- 疑似衰退弹窗：关闭
- 严重衰退邮件：关闭
- 空耗风险邮件：关闭
- 严重衰退 Webhook：关闭
- 空耗风险 Webhook：关闭
- 外部通知需要优化师确认：开启

工作台站内弹窗可以自动出现；邮件和 Webhook 默认不自动发。

## 4. 通知文案来源

通知文案来自 AI 分析结果中的 `notification_draft`：

```json
{
  "title": "",
  "body": ""
}
```

如果 LLM API 未配置或调用失败，系统不会静默冒充 AI 生成通知文案；只有用户主动选择本地模板预览时，才会使用 fallback 模板生成通知文案。

页面会显示：

- AI 分析来源：LLM API
- 分析来源：本地规则模板预览

## 5. 发送结果

发送接口按渠道逐个返回结果：

- `sent`
- `skipped`
- `failed`

例如：

```json
{
  "channel": "email",
  "status": "skipped",
  "reason": "SMTP is not configured"
}
```

## 6. 动作确认边界

通知可以提醒优化师，但不能替优化师执行高风险广告动作。

支持记录的动作：

- 继续观察
- 建议降预算
- 暂停素材
- 替换素材
- 发起 A/B 测试
- 检查落地页
- 检查转化回传
- 调整人群

页面必须显示：

> 该动作会影响客户投放结果，系统仅记录优化师确认，不会自动执行广告操作。
