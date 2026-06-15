# 模拟数据设计

## 1. 数据来源

项目以智能广告投放场景中的 7 天广告计划样例为基础：

- 转化量从 10 下降到 3
- CPA 从 50 上升到 127
- CTR 前期稳定，后期下降
- 周四点击和 CTR 较高，但转化没有同步提升

这些趋势被用于 `M001：传奇福利开场-版本A` 的前 7 天数据。

## 2. 数据规模

- 10 条素材
- 每条素材 30 天
- 共 300 条记录
- 存储在 `backend/app/data/mock_ad_performance.json`

## 3. 素材场景

| ID | 素材名称 | 场景 |
| --- | --- | --- |
| M001 | 传奇福利开场-版本A | 典型素材衰退 |
| M002 | 角色战力展示-版本B | 正常稳定素材 |
| M003 | 限时礼包口播-版本C | 空耗风险素材 |
| M004 | 剧情反转开场-版本D | 转化链路异常素材 |
| M005 | 新手村爽点混剪-版本E | 新素材冷启动 |
| M006 | 周末活动福利-版本F | 周末波动素材 |
| M007 | 老素材复投-版本G | 严重衰退素材 |
| M008 | 高质量CG展示-版本H | 曝光不足素材 |
| M009 | 夸张福利标题-版本I | 点击质量差素材 |
| M010 | 福利开场优化-版本J | 优化后恢复素材 |

冷启动素材 `M005` 的前 23 天为未投放日期，`cost`、`impressions`、`clicks`、`ctr`、`conversions`、`cvr`、`cpa` 使用 `null`，最近 7 天才生成真实投放数据，`days_since_launch` 从 1 到 7。前端图表应跳过这些 null，而不是画成 0 线。

严重衰退素材 `M007` 使用分阶段趋势生成：

- 第 1-10 天：稳定期，小幅波动。
- 第 11-17 天：轻微下降。
- 第 18-24 天：明显恶化。
- 第 25-30 天：严重衰退，同时保留日常波动和短暂反弹。

## 4. 字段

每条记录包含：

- `date`
- `material_id`
- `material_name`
- `product_type`
- `platform`
- `creative_type`
- `target_audience`
- `cost`
- `impressions`
- `clicks`
- `ctr`
- `conversions`
- `cvr`
- `cpa`
- `baseline_ctr`
- `baseline_cvr`
- `baseline_cpa`
- `risk_level`
- `risk_status`
- `decay_reason`
- `suggestion`
- `is_cold_start`
- `days_since_launch`

## 5. 重新生成

```bash
cd backend
.venv/bin/python scripts/generate_mock_data.py
```

脚本会重写：

- `mock_ad_performance.json`

如果需要同步预警文件，可在生成后调用 `/api/alerts/regenerate` 或使用后端风险引擎重新生成 `alerts.json`。
