# AdNova 验收清单

本清单面向开源读者和作品集展示，用于检查 AdNova 是否跑通“素材衰退预警与智能应对”的完整闭环。

## 项目启动检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 后端依赖安装 | `requirements.txt` 可正常安装 | `cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt` | 待检查 |
| 模拟数据生成 | 可生成 10 条素材、30 天、300 条记录 | `cd backend && .venv/bin/python scripts/generate_mock_data.py` | 待检查 |
| 后端服务启动 | FastAPI 服务监听 8000 端口 | `PYTHONPATH=. .venv/bin/uvicorn app.main:app --reload --port 8000` | 待检查 |
| 前端依赖安装 | `npm install` 成功 | `cd frontend && npm install` | 待检查 |
| 前端服务启动 | Vite 服务可访问 | `cd frontend && npm run dev`，打开 `http://localhost:5173` | 待检查 |
| 前端生产构建 | TypeScript 与 Vite build 通过 | `cd frontend && npm run build` | 待检查 |

## 后端 API 检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 健康检查 | 返回 `status=ok` | `GET /api/health` | 待检查 |
| Dashboard 摘要 | 返回素材数、风险分布、今日消耗和最近动作 | `GET /api/dashboard/summary` | 待检查 |
| Dashboard 趋势 | 返回 30 天日期、总消耗、平均 CPA、异常素材数、严重衰退数 | `GET /api/dashboard/trends?days=30` | 待检查 |
| 素材列表 | 返回每条素材的近 7 日聚合与 `trend_30d` | `GET /api/materials` | 待检查 |
| 素材详情 | 返回完整 `daily_data`、baseline、recent、change、时间线 | `GET /api/materials/M007` | 待检查 |
| 预警列表 | 返回严重衰退、空耗风险、转化链路异常等预警 | `GET /api/alerts` | 待检查 |
| 通知预览 | 可基于预警生成通知标题和正文 | `POST /api/notifications/preview/{alert_id}` | 待检查 |
| 动作列表 | 返回动作确认队列和已确认记录 | `GET /api/actions` | 待检查 |

## 前端页面检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 工作台首页 | 能看到 30 天全局趋势、风险提醒、重点预警和最近动作 | `/` | 待检查 |
| 素材监控页 | 每条素材展示 30 天 sparkline 和风险状态 | `/materials` | 待检查 |
| 素材详情页 | 展示完整 30 天趋势、baseline、衰退开始点和预警触发点 | `/materials/M007` | 待检查 |
| 预警中心 | 每条预警支持详情、AI 分析、通知预览、通知发送和动作确认 | `/alerts` | 待检查 |
| 设置中心 | AI、通知渠道、通知策略三个配置区域可用 | `/settings/ai`、`/settings/notifications`、`/settings/policy` | 待检查 |
| 动作确认页 | 能看到待确认、已确认和本地记录说明 | `/actions` | 待检查 |
| 导航结构 | 左侧只保留业务主流程，设置入口在右上角 | 任意前端页面 | 待检查 |

## 模拟数据检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 原始 JSON 数据 | `mock_ad_performance.json` 包含 300 条记录 | `backend/app/data/mock_ad_performance.json` | 待检查 |
| 公开 CSV 数据 | 日粒度 CSV 可直接预览，包含 300 条记录 | `docs/data/adnova_mock_daily_data.csv` | 待检查 |
| 公开 Excel 数据 | Excel 包含 Dashboard、素材汇总、日粒度数据和风险字典 | `docs/data/adnova_mock_data.xlsx` | 待检查 |
| M005 冷启动空值 | 前 23 天未投放字段为空值，不是 0 | CSV 或 `/materials/M005` | 待检查 |
| M007 非线性衰退 | CTR/CVR 整体下降但有波动，CPA 整体上升但不是机械直线 | CSV、Excel 或 `/materials/M007` | 待检查 |
| CPA 计算合理 | CPA 与 cost/conversions 基本一致，0 转化场景不导致页面异常 | CSV 或素材详情页 | 待检查 |

## 风险识别检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| M007 严重衰退 | 风险状态为 `severe_decay` | `/materials` 或 `GET /api/materials/M007` | 待检查 |
| M003 空耗风险 | 风险状态为 `waste_risk` | `/materials` 或 `GET /api/materials/M003` | 待检查 |
| M004 转化链路异常 | 风险状态为 `conversion_anomaly` | `/materials` 或 `GET /api/materials/M004` | 待检查 |
| M005 冷启动观察 | 风险状态为 `cold_start`，并展示样本不足 | `/materials` 或 `GET /api/materials/M005` | 待检查 |
| baseline 指标 | 详情接口返回稳定期指标 | `GET /api/materials/M007` | 待检查 |
| 近 7 日指标 | 详情接口返回 recent metrics 和变化率 | `GET /api/materials/M007` | 待检查 |
| 关键日期 | 返回衰退开始日期和预警触发日期 | `GET /api/materials/M007` | 待检查 |

## AI API 检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 未配置状态 | 未配置时页面不直接生成“真实 AI 分析” | `/materials/M007` 或 `/alerts` | 待检查 |
| 配置状态接口 | 返回 configured、tested、provider、model 和脱敏 key | `GET /api/settings/ai/status` | 待检查 |
| 测试连接 | 配置有效 OpenAI-compatible API 后测试成功 | `/settings/ai` 或 `POST /api/settings/ai/test` | 待检查 |
| 真实调用 | 配置并测试成功后，分析结果 `source=llm`、`api_called=true` | `POST /api/ai/analyze/M007` | 待检查 |
| Agent 步骤 | 页面展示读取数据、计算指标、风险识别、调用 LLM、生成建议等步骤 | 素材详情页或预警中心 | 待检查 |
| fallback 边界 | fallback 必须由用户主动选择，并标识为本地模板预览 | `POST /api/ai/analyze/M007?allow_fallback=true` | 待检查 |
| 失败处理 | API 调用失败时显示失败原因，不静默冒充真实 AI | 素材详情页或预警中心 | 待检查 |

## 通知链路检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 通知配置读取 | 返回站内、SMTP、Webhook 的脱敏配置状态 | `GET /api/settings/notifications` | 待检查 |
| 站内通知 | 默认可发送并记录 | `POST /api/notifications/send/{alert_id}`，channels 包含 `in_app` | 待检查 |
| 邮件未配置提示 | 未配置 SMTP 时返回 skipped 或页面明确提示 | 预警中心发送邮件 | 待检查 |
| Webhook 未配置提示 | 未配置 Webhook 时返回 skipped 或页面明确提示 | 预警中心发送 Webhook | 待检查 |
| 测试邮件 | SMTP 配置后可发送测试邮件，失败时不崩溃 | `/settings/notifications` | 待检查 |
| 测试 Webhook | Webhook 配置后可发送测试请求，失败时不崩溃 | `/settings/notifications` | 待检查 |
| 通知策略 | 邮件和 Webhook 默认不自动发送，外部通知默认需要确认 | `/settings/policy` | 待检查 |

## 动作确认检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 创建动作 | 选择建议动作后写入待确认队列 | 素材详情页或预警中心 | 待检查 |
| 去重逻辑 | 同一素材同一建议不重复堆积未确认动作 | `/actions` | 待检查 |
| 确认动作 | 确认后状态更新并保留记录 | `/actions` 或 `POST /api/actions/{action_id}/confirm` | 待检查 |
| 人工边界提示 | 页面明确说明系统只记录确认，不自动执行广告操作 | 素材详情页、预警中心、动作页 | 待检查 |
| 高风险动作 | 降预算、暂停素材、替换素材等不会由 AI 自动执行 | 页面流程和动作记录 | 待检查 |
| 最近动作 | Dashboard 和素材详情页能看到最近动作记录 | `/`、`/materials/M007` | 待检查 |

## 安全与开源检查

| 检查项 | 验收标准 | 验证路径 | 是否通过 |
| --- | --- | --- | --- |
| 本地配置忽略 | `settings.json`、`actions.json`、`notifications.json` 不进入仓库 | `.gitignore` 和 `git status --ignored` | 待检查 |
| 环境变量忽略 | `.env`、`.env.*` 被忽略，`.env.example` 保留 | `.gitignore` | 待检查 |
| 依赖与构建产物忽略 | `node_modules`、`.venv`、`dist`、`__pycache__` 被忽略 | `.gitignore` | 待检查 |
| 文档材料清洁 | 仓库文档面向通用作品集展示，不包含私有材料 | `README.md` 和 `docs/` | 待检查 |
| 密钥扫描 | 不包含真实 API Key、SMTP 密码、Webhook 地址 | `rg` 或 secret scanning 工具 | 待检查 |
| 公开模拟数据 | CSV/Excel 仅包含模拟广告投放数据 | `docs/data/` | 待检查 |
| 开源许可证 | 仓库包含许可证 | `LICENSE` | 待检查 |

## 推荐快速检查命令

```bash
# 敏感信息扫描：建议使用 GitHub secret scanning、gitleaks、trufflehog 等工具复查
rg -n --hidden 'sk-[A-Za-z0-9_-]{12,}|SECRET|TOKEN|PASSWORD|WEBHOOK' .

# 后端健康检查
curl http://localhost:8000/api/health

# 核心数据检查
curl http://localhost:8000/api/materials | head
curl http://localhost:8000/api/materials/M007 | head
curl http://localhost:8000/api/dashboard/trends?days=30 | head

# 前端构建
cd frontend
npm run build
```
