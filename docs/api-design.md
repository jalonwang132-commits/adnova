# API 设计说明

## 1. 健康检查

`GET /api/health`

```json
{ "status": "ok" }
```

## 2. 设置接口

### AI 模型配置

`GET /api/settings/ai`

返回脱敏后的 AI 配置状态，不返回完整 API Key。

`POST /api/settings/ai`

```json
{
  "base_url": "https://api.openai.com/v1",
  "api_key": "sk-xxxx",
  "model": "gpt-4o-mini",
  "timeout": 30
}
```

`POST /api/settings/ai/test`

调用 OpenAI-compatible `/chat/completions` 接口，Prompt 为“请回复 ok”。失败时返回失败原因，不让后端崩溃。

### 通知渠道配置

`GET /api/settings/notifications`

返回站内通知、SMTP、Webhook 配置状态。敏感字段脱敏。

`POST /api/settings/notifications`

保存 SMTP 和 Webhook 配置。

`POST /api/settings/notifications/test-email`

发送测试邮件。

`POST /api/settings/notifications/test-webhook`

发送测试 Webhook。

### 通知策略配置

`GET /api/settings/notification-policy`

`POST /api/settings/notification-policy`

策略字段：

- `popup_severe_decay`
- `popup_waste_risk`
- `popup_suspected_decay`
- `email_severe_decay`
- `email_waste_risk`
- `webhook_severe_decay`
- `webhook_waste_risk`
- `require_confirmation_before_external`

## 3. 投放治理接口

`GET /api/dashboard/summary`

返回素材总数、风险数量、今日消耗、平均 CPA、风险分布、重点预警和最近操作记录。

`GET /api/dashboard/trends?days=30`

返回全素材近 30 天趋势：

```json
{
  "dates": [],
  "total_cost": [],
  "avg_cpa": [],
  "abnormal_material_count": [],
  "severe_decay_count": []
}
```

`GET /api/materials`

支持 query：

- `risk_status`
- `platform`
- `creative_type`

列表每条素材返回 `trend_30d`，包含 30 天 `dates`、`cost`、`ctr`、`cvr`、`cpa`、`conversions`，同时保留最近 7 天聚合字段。

`GET /api/materials/{material_id}`

返回素材聚合表现、风险原因、建议和证据，并返回完整 `daily_data`、`baseline_metrics`、`recent_metrics`、`change_rates`、`decay_start_date`、`alert_trigger_date`、`trend_summary` 和 `decay_timeline`。

`GET /api/materials/{material_id}/trend`

返回近 30 日趋势数据。

`GET /api/materials/{material_id}/actions`

返回该素材的操作记录。

`GET /api/alerts`

返回当前预警。如果预警文件为空，后端会自动重新扫描风险并生成预警。

`POST /api/alerts/regenerate`

重新扫描素材风险。

## 4. AI 分析接口

`POST /api/ai/analyze/{material_id}`

逻辑：

1. 读取该素材近 30 天数据。
2. 读取近 7 天核心指标。
3. 读取历史稳定期指标。
4. 读取指标变化率、衰退开始日期、预警触发日期。
5. 读取风险识别结果。
6. 读取用户配置的 LLM API。
7. 如果已配置且测试通过，调用真实 LLM API。
8. 如果未配置或调用失败，默认返回错误，不自动 fallback。
9. 只有显式传入 `allow_fallback=true` 时，才返回本地规则模板预览。

`GET /api/settings/ai/status`

返回 AI 配置状态，供前端决定按钮文案和交互：

```json
{
  "configured": true,
  "tested": true,
  "provider": "deepseek",
  "base_url": "https://api.deepseek.com",
  "model": "deepseek-chat",
  "masked_api_key": "sk-****abcd",
  "last_test_status": "success",
  "last_test_time": "2026-06-14T10:00:00+00:00"
}
```

返回：

```json
{
  "source": "llm",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "duration_ms": 4200,
  "api_called": true,
  "fallback_used": false,
  "agent_steps": [
    {
      "step": "load_30d_data",
      "label": "读取近 30 天投放数据",
      "status": "success"
    }
  ],
  "analysis": {
    "summary": "",
    "abnormal_metrics": [],
    "possible_reasons": [],
    "recommended_actions": [],
    "notification_draft": {
      "title": "",
      "body": ""
    },
    "human_confirmation_required": true
  }
}
```

## 5. 通知接口

`GET /api/notifications`

返回通知发送记录。

`POST /api/notifications/preview/{alert_id}`

基于 AI 分析结果生成通知文案。

`POST /api/notifications/send/{alert_id}`

请求：

```json
{
  "channels": ["in_app", "email", "webhook"]
}
```

返回：

```json
{
  "results": [
    { "channel": "in_app", "status": "sent" },
    { "channel": "email", "status": "skipped", "reason": "SMTP is not configured" },
    { "channel": "webhook", "status": "sent" }
  ]
}
```

## 6. 动作接口

`GET /api/actions`

返回所有动作记录。

`POST /api/actions`

创建优化师确认动作。

`POST /api/actions/{action_id}/confirm`

确认动作。Demo 只记录为 `executed_in_demo`，不调用真实广告平台。
