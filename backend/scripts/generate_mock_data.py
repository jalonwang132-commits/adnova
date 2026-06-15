from __future__ import annotations

import json
import math
import random
import sys
from datetime import date, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.services.risk_engine import annotate_records, safe_cpa, safe_rate  # noqa: E402


random.seed(42)
START_DATE = date(2026, 5, 16)
DAYS = 30

MATERIALS = [
    {
        "material_id": "M001",
        "material_name": "传奇福利开场-版本A",
        "scenario": "classic_decay",
        "platform": "巨量引擎",
        "creative_type": "福利开场",
        "target_audience": "传奇类高付费男性用户",
    },
    {
        "material_id": "M002",
        "material_name": "角色战力展示-版本B",
        "scenario": "stable",
        "platform": "腾讯广告",
        "creative_type": "角色展示",
        "target_audience": "MMO 与 RPG 泛游戏用户",
    },
    {
        "material_id": "M003",
        "material_name": "限时礼包口播-版本C",
        "scenario": "waste",
        "platform": "快手磁力引擎",
        "creative_type": "口播福利",
        "target_audience": "价格敏感型福利用户",
    },
    {
        "material_id": "M004",
        "material_name": "剧情反转开场-版本D",
        "scenario": "conversion_anomaly",
        "platform": "巨量引擎",
        "creative_type": "剧情反转",
        "target_audience": "短剧/剧情向游戏用户",
    },
    {
        "material_id": "M005",
        "material_name": "新手村爽点混剪-版本E",
        "scenario": "cold_start",
        "platform": "腾讯广告",
        "creative_type": "爽点混剪",
        "target_audience": "新用户冷启动人群",
    },
    {
        "material_id": "M006",
        "material_name": "周末活动福利-版本F",
        "scenario": "weekend_wave",
        "platform": "快手磁力引擎",
        "creative_type": "活动福利",
        "target_audience": "周末活动活跃用户",
    },
    {
        "material_id": "M007",
        "material_name": "老素材复投-版本G",
        "scenario": "severe_decay",
        "platform": "巨量引擎",
        "creative_type": "老素材复投",
        "target_audience": "历史付费相似人群",
    },
    {
        "material_id": "M008",
        "material_name": "高质量CG展示-版本H",
        "scenario": "low_exposure",
        "platform": "腾讯广告",
        "creative_type": "CG展示",
        "target_audience": "高画质偏好用户",
    },
    {
        "material_id": "M009",
        "material_name": "夸张福利标题-版本I",
        "scenario": "bad_click_quality",
        "platform": "巨量引擎",
        "creative_type": "夸张标题",
        "target_audience": "泛流量点击人群",
    },
    {
        "material_id": "M010",
        "material_name": "福利开场优化-版本J",
        "scenario": "recovered",
        "platform": "快手磁力引擎",
        "creative_type": "优化开场",
        "target_audience": "传奇类回流用户",
    },
]

M001_FIRST_WEEK = [
    {"cost": 500, "impressions": 50000, "clicks": 1000, "conversions": 10},
    {"cost": 480, "impressions": 45000, "clicks": 945, "conversions": 8},
    {"cost": 550, "impressions": 52000, "clicks": 1092, "conversions": 9},
    {"cost": 620, "impressions": 60000, "clicks": 1320, "conversions": 7},
    {"cost": 580, "impressions": 53000, "clicks": 1113, "conversions": 5},
    {"cost": 420, "impressions": 38000, "clicks": 722, "conversions": 4},
    {"cost": 380, "impressions": 33000, "clicks": 594, "conversions": 3},
]


def jitter(base: float, ratio: float = 0.04) -> float:
    return base * (1 + random.uniform(-ratio, ratio))


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def make_record(material: dict, idx: int, cost: float, impressions: int, ctr: float, cvr: float, conversions: int | None = None) -> dict:
    day = START_DATE + timedelta(days=idx)
    clicks = max(0, int(round(impressions * ctr)))
    if conversions is None:
        conversions = max(0, int(round(clicks * cvr)))
    actual_ctr = safe_rate(clicks, impressions)
    actual_cvr = safe_rate(conversions, clicks)
    return {
        "date": day.isoformat(),
        "material_id": material["material_id"],
        "material_name": material["material_name"],
        "product_type": "传奇/角色扮演手游",
        "platform": material["platform"],
        "creative_type": material["creative_type"],
        "target_audience": material["target_audience"],
        "cost": round(cost, 2),
        "impressions": impressions,
        "clicks": clicks,
        "ctr": actual_ctr,
        "conversions": conversions,
        "cvr": actual_cvr,
        "cpa": safe_cpa(cost, conversions),
        "baseline_ctr": 0.0,
        "baseline_cvr": 0.0,
        "baseline_cpa": 0.0,
        "risk_level": "normal",
        "risk_status": "normal",
        "decay_reason": "",
        "suggestion": "",
        "is_cold_start": False,
        "days_since_launch": idx + 1,
    }


def make_inactive_record(material: dict, idx: int) -> dict:
    day = START_DATE + timedelta(days=idx)
    return {
        "date": day.isoformat(),
        "material_id": material["material_id"],
        "material_name": material["material_name"],
        "product_type": "传奇/角色扮演手游",
        "platform": material["platform"],
        "creative_type": material["creative_type"],
        "target_audience": material["target_audience"],
        "cost": None,
        "impressions": None,
        "clicks": None,
        "ctr": None,
        "conversions": None,
        "cvr": None,
        "cpa": None,
        "baseline_ctr": 0.0,
        "baseline_cvr": 0.0,
        "baseline_cpa": 0.0,
        "risk_level": "normal",
        "risk_status": "normal",
        "decay_reason": "",
        "suggestion": "",
        "is_cold_start": True,
        "days_since_launch": 0,
    }


def scenario_values(material: dict, idx: int) -> dict:
    scenario = material["scenario"]
    wave = math.sin(idx / 2.8) * 0.03

    if scenario == "classic_decay":
        if idx < 7:
            base = M001_FIRST_WEEK[idx]
            return make_record(
                material,
                idx,
                cost=base["cost"],
                impressions=base["impressions"],
                ctr=base["clicks"] / base["impressions"],
                cvr=base["conversions"] / base["clicks"],
                conversions=base["conversions"],
            )
        decay = (idx - 6) / 23
        impressions = int(jitter(47000 - 9000 * decay, 0.07))
        ctr = max(0.012, jitter(0.020 - 0.006 * decay + wave * 0.01, 0.05))
        cvr = max(0.0028, jitter(0.008 - 0.0048 * decay, 0.08))
        cost = jitter(520 - 70 * decay, 0.09)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "stable":
        impressions = int(jitter(42000, 0.1))
        ctr = jitter(0.021, 0.04)
        cvr = jitter(0.009, 0.06)
        cost = jitter(460, 0.07)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "waste":
        impressions = int(jitter(36000, 0.12))
        ctr = jitter(0.020, 0.08)
        cvr = 0.006 if idx < 12 else 0.001
        conversions = None
        if idx >= 21:
            conversions = 0 if idx % 4 != 0 else 1
        cost = jitter(410 if idx < 18 else 360, 0.1)
        return make_record(material, idx, cost, impressions, ctr, cvr, conversions)

    if scenario == "conversion_anomaly":
        progress = idx / 29
        impressions = int(jitter(48000 + 4000 * progress, 0.08))
        ctr = jitter(0.023 + 0.001 * progress, 0.04)
        cvr = max(0.0022, jitter(0.010 - 0.0068 * progress, 0.09))
        cost = jitter(520 + 80 * progress, 0.08)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "cold_start":
        launch_idx = 23
        if idx < launch_idx:
            return make_inactive_record(material, idx)
        active_day = idx - launch_idx + 1
        impressions = int(jitter(12000 + 1200 * active_day, 0.15))
        ctr = jitter(0.019, 0.12)
        cvr = jitter(0.006, 0.18)
        cost = jitter(160 + 25 * active_day, 0.16)
        record = make_record(material, idx, cost, impressions, ctr, cvr)
        record["days_since_launch"] = active_day
        record["is_cold_start"] = True
        return record

    if scenario == "weekend_wave":
        day = START_DATE + timedelta(days=idx)
        is_weekend = day.weekday() >= 5
        impressions = int(jitter(39000 if not is_weekend else 34000, 0.1))
        ctr = jitter(0.021 if not is_weekend else 0.018, 0.05)
        cvr = jitter(0.0088 if not is_weekend else 0.0068, 0.08)
        cost = jitter(430 if not is_weekend else 360, 0.08)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "severe_decay":
        # Piecewise decay with natural day-to-day noise and occasional small rebounds.
        # This keeps the severe decay story, but avoids a mechanical straight line.
        if idx < 10:
            stage_progress = idx / 9
            ctr_base = 0.0252 - 0.0007 * stage_progress
            cvr_base = 0.0102 - 0.0004 * stage_progress
            impressions_base = 52000 + 1500 * math.sin(idx / 2.4)
            cost_base = 535 + 10 * math.sin(idx / 3.1)
        elif idx < 17:
            stage_progress = (idx - 10) / 6
            ctr_base = 0.0245 - 0.0032 * stage_progress
            cvr_base = 0.0098 - 0.0022 * stage_progress
            impressions_base = 51000 - 3500 * stage_progress
            cost_base = 545 + 18 * stage_progress
        elif idx < 24:
            stage_progress = (idx - 17) / 6
            ctr_base = 0.0212 - 0.0053 * stage_progress
            cvr_base = 0.0076 - 0.0028 * stage_progress
            impressions_base = 47500 - 4200 * stage_progress
            cost_base = 560 + 22 * stage_progress
        else:
            stage_progress = (idx - 24) / 5
            ctr_base = 0.0160 - 0.0044 * stage_progress
            cvr_base = 0.0048 - 0.0020 * stage_progress
            impressions_base = 44000 - 2800 * stage_progress
            cost_base = 585 + 18 * stage_progress

        rebound = 1.0
        if idx in {12, 20, 26}:
            rebound += random.uniform(0.035, 0.07)
        if idx in {15, 22, 28}:
            rebound -= random.uniform(0.025, 0.055)

        impressions = int(jitter(impressions_base, 0.07))
        ctr = clamp(jitter(ctr_base * rebound, 0.055), 0.0105, 0.028)
        cvr = clamp(jitter(cvr_base * rebound, 0.095), 0.0022, 0.0115)
        cost = jitter(cost_base, 0.075)
        conversions = max(1, int(round(max(1, impressions * ctr) * cvr)))
        return make_record(material, idx, cost, impressions, ctr, cvr, conversions=conversions)

    if scenario == "low_exposure":
        progress = idx / 29
        impressions = int(max(1200, jitter(26000 - 23000 * progress, 0.12)))
        ctr = jitter(0.023, 0.04)
        cvr = jitter(0.009, 0.06)
        cost = jitter(max(80, 330 - 240 * progress), 0.1)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "bad_click_quality":
        impressions = int(jitter(50000, 0.1))
        ctr = jitter(0.034, 0.08)
        cvr = jitter(0.0028, 0.15)
        cost = jitter(610, 0.08)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    if scenario == "recovered":
        if idx < 14:
            progress = idx / 13
            impressions = int(jitter(46000, 0.08))
            ctr = jitter(0.022 - 0.007 * progress, 0.05)
            cvr = jitter(0.009 - 0.005 * progress, 0.09)
            cost = jitter(520, 0.08)
            return make_record(material, idx, cost, impressions, ctr, cvr)
        progress = (idx - 14) / 15
        impressions = int(jitter(42000 + 3500 * progress, 0.08))
        ctr = jitter(0.016 + 0.0065 * progress, 0.05)
        cvr = jitter(0.0042 + 0.0048 * progress, 0.09)
        cost = jitter(420, 0.08)
        return make_record(material, idx, cost, impressions, ctr, cvr)

    raise ValueError(f"unknown scenario: {scenario}")


def main() -> None:
    records = []
    for material in MATERIALS:
        for idx in range(DAYS):
            records.append(scenario_values(material, idx))

    annotated = annotate_records(records)
    data_dir = ROOT / "app" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "mock_ad_performance.json").write_text(
        json.dumps(annotated, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (data_dir / "alerts.json").write_text("[]\n", encoding="utf-8")
    (data_dir / "actions.json").write_text("[]\n", encoding="utf-8")
    (data_dir / "notifications.json").write_text("[]\n", encoding="utf-8")
    print(f"generated {len(annotated)} records -> {data_dir / 'mock_ad_performance.json'}")


if __name__ == "__main__":
    main()
