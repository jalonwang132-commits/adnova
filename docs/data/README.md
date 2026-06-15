# AdNova 公开模拟数据

这个目录用于让读者在不启动后端的情况下，直接查看 AdNova 使用的模拟广告投放数据。

## 文件说明

- `adnova_mock_daily_data.csv`：日粒度原始模拟数据，共 10 条素材、30 天、300 条记录。GitHub 可以直接预览。
- `adnova_material_summary.csv`：素材粒度汇总数据，包含近 30 日消耗、近 7 日消耗、最新 CTR/CVR/CPA、风险状态和建议。
- `adnova_mock_data.xlsx`：Excel 工作簿，包含 Dashboard、Material Summary、Daily Data、Risk Dictionary 四个 Sheet。
- `adnova_mock_data_dashboard_preview.png`：Excel Dashboard 预览图，便于快速查看数据结构。

## 注意事项

- 这些数据是公开可提交的模拟广告投放数据，不包含 API Key、邮箱密码、Webhook 地址或个人信息。
- 冷启动素材 `M005` 在未投放日期中保留空值，而不是填 0。
- 模拟的是广告投放数据；AI API 调用、通知发送、动作确认等系统能力仍通过前后端工作流体现。
