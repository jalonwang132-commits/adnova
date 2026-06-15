# AdNova：AI 投放治理工作台

AdNova 是面向广告优化师的 AI 投放治理工作台，不只是数据看板。项目模拟的是广告投放数据，不是模拟系统能力：后端会真实读取 30 天连续投放数据、识别素材从稳定期进入衰退期的过程、生成预警、调用可配置的 OpenAI-compatible LLM API、预览和发送通知，并记录优化师确认动作。

当前系统支持真实 LLM API 和显式 fallback：未配置或未测试通过 LLM API 时，页面不会把本地模板包装成 AI 分析，而是提示前往设置中心配置 DeepSeek / OpenAI-compatible API；只有用户主动选择“使用本地模板预览”时，才会返回本地规则模板结果。

## 核心工作流

1. 系统读取模拟广告投放数据。
2. 风险识别引擎基于 30 天连续趋势识别稳定期、观察期、疑似衰退、严重衰退、空耗风险、转化链路异常等问题。
3. 工作台首页展示全素材近 30 天监控趋势，并自动弹出严重衰退 / 空耗风险预警。
4. 优化师点击预警进入素材详情。
5. 系统在 AI API 已配置且测试成功后调用真实 LLM API 生成 AI 分析建议；未配置或调用失败时不会静默 fallback，必须由用户主动选择本地模板预览。
6. 优化师查看 AI 生成的问题摘要、异常指标、可能原因、建议动作、风险提醒和通知文案。
7. 优化师在设置中心配置邮件和 Webhook 通知。
8. 优化师在预警中心选择发送站内通知、邮件通知或 Webhook 通知。
9. 优化师确认处理动作，例如继续观察、降预算、暂停素材、替换素材、发起 A/B 测试。
10. 系统只记录确认动作，不真实调用广告平台，不允许 AI 默认自动执行高风险操作。

## 技术栈

后端：FastAPI、Pydantic、Uvicorn、python-dotenv、httpx、pandas  
前端：React、TypeScript、Vite、Tailwind CSS、React Router、Recharts、lucide-react  
数据：本地 JSON 文件，第一版不依赖数据库

## 项目文档

- [产品设计说明](./docs/product-design.md)
- [API 设计说明](./docs/api-design.md)
- [通知与动作确认设计](./docs/notification-design.md)
- [模拟数据设计](./docs/data-generation.md)
- [公开模拟数据说明](./docs/data/README.md)
- [演示脚本](./docs/demo-script.md)
- [验收清单](./docs/validation-checklist.md)

## 启动方式

后端：

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/generate_mock_data.py
PYTHONPATH=. .venv/bin/uvicorn app.main:app --reload --port 8000
```

前端：

```bash
cd frontend
npm install
npm run dev
```

访问：

```text
http://localhost:5173
```

## 设置中心

路径：

- `/settings`
- `/settings/ai`
- `/settings/notifications`
- `/settings/policy`

AI 模型配置：

- LLM Base URL
- LLM API Key
- LLM Model Name
- Timeout
- 测试连接
- 保存配置
- 状态：未配置 / 已配置 / 测试成功 / 测试失败

后端只返回 masked key，例如 `sk-****abcd`，不会把完整 API Key 返回前端。

通知渠道配置：

- 站内通知：默认开启，不允许关闭
- 邮件 SMTP：Host、Port、User、Password、From、Use TLS、默认收件人、测试邮件
- Webhook：URL、可选 Header、可选 Secret、测试 Webhook

Webhook 可用于接入 OpenClaw / Hermes / 飞书 / 企业微信 / 钉钉等内部协作系统。系统不会写死某一个平台，而是通过通用 Webhook 方式推送预警事件。

通知策略配置：

- 严重衰退是否弹窗
- 空耗风险是否弹窗
- 疑似衰退是否弹窗
- 严重衰退是否发送邮件
- 空耗风险是否发送邮件
- 严重衰退是否发送 Webhook
- 空耗风险是否发送 Webhook
- 是否需要优化师确认后才发送外部通知

邮件和 Webhook 默认不自动发送，需要在设置中心配置。高风险广告操作永远不能自动执行。

## 关键 API

设置：

- `GET /api/settings/ai`
- `GET /api/settings/ai/status`
- `POST /api/settings/ai`
- `POST /api/settings/ai/test`
- `GET /api/settings/notifications`
- `POST /api/settings/notifications`
- `POST /api/settings/notifications/test-email`
- `POST /api/settings/notifications/test-webhook`
- `GET /api/settings/notification-policy`
- `POST /api/settings/notification-policy`

投放治理：

- `GET /api/dashboard/summary`
- `GET /api/dashboard/trends?days=30`
- `GET /api/materials`
- `GET /api/materials/{material_id}`
- `GET /api/materials/{material_id}/trend`
- `GET /api/alerts`
- `POST /api/alerts/regenerate`
- `POST /api/ai/analyze/{material_id}`
- `POST /api/ai/analyze/{material_id}?allow_fallback=true`
- `POST /api/notifications/preview/{alert_id}`
- `POST /api/notifications/send/{alert_id}`
- `POST /api/actions`
- `POST /api/actions/{action_id}/confirm`

## AI 分析返回结构

`POST /api/ai/analyze/{material_id}` 返回：

```json
{
  "source": "llm",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "duration_ms": 4200,
  "api_called": true,
  "fallback_used": false,
  "agent_steps": [],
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

`source` 为 `llm` 时表示来自真实 LLM API；为 `fallback` 时表示用户主动选择本地规则模板预览；为 `none` 时表示未调用成功。默认接口不会自动 fallback，只有显式传入 `allow_fallback=true` 才允许本地模板结果。

## 安全边界

- 不把 API Key 写死在代码里。
- 后端 GET 设置接口只返回脱敏密钥。
- 前端不打印 API Key。
- 邮件和 Webhook 未配置时会返回明确 skipped 原因，不会崩溃。
- 系统不会真实调用广告平台。
- AI 不允许默认自动暂停、关停、降预算或替换素材。
- 所有会影响客户投放结果的动作必须由优化师确认，并写入 `actions.json`。

## 模拟数据

项目来源于智能广告投放场景的产品设计练习，并将一个 7 天广告计划样例扩展为：

- 10 条素材
- 30 天数据
- 300 条记录

覆盖典型衰退、严重衰退、空耗风险、转化链路异常、冷启动、周末波动、曝光不足、点击质量差和优化后恢复等场景。

为了让读者不启动后端也能直接查看数据，仓库提供了公开模拟数据包：

- [日粒度 CSV](./docs/data/adnova_mock_daily_data.csv)：10 条素材、30 天、300 条记录，GitHub 可直接预览。
- [素材汇总 CSV](./docs/data/adnova_material_summary.csv)：按素材聚合 30 日/近 7 日表现和风险状态。
- [Excel 工作簿](./docs/data/adnova_mock_data.xlsx)：包含 Dashboard、素材汇总、日粒度数据和风险字典。
- [Dashboard 预览图](./docs/data/adnova_mock_data_dashboard_preview.png)：快速查看模拟数据结构。

前端会显性展示 30 天连续趋势：

- Dashboard：全素材每日总消耗、平均 CPA、异常素材数、严重衰退数趋势。
- 素材列表：每条素材 CTR、CVR、CPA、转化量 30 天 sparkline。
- 素材详情：30 天完整曲线、baseline 稳定期、衰退开始点、预警触发点、当前最新日期和衰退时间线。
