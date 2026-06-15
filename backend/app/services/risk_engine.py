from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
from statistics import mean
from typing import Any
from uuid import uuid4

from app.models import Alert, MaterialSummary, RiskLevel, RiskStatus


RISK_LABELS: dict[RiskStatus, str] = {
    "normal": "正常",
    "suspected_decay": "疑似衰退",
    "severe_decay": "严重衰退",
    "waste_risk": "空耗风险",
    "conversion_anomaly": "转化链路异常",
    "cold_start": "冷启动观察",
    "insufficient_exposure": "曝光不足",
    "recovered": "优化后恢复",
    "observe": "继续观察",
}

ALERTABLE_STATUSES: set[RiskStatus] = {"suspected_decay", "severe_decay", "waste_risk", "conversion_anomaly"}


def safe_rate(numerator: float, denominator: float) -> float:
    return round(numerator / denominator, 4) if denominator else 0.0


def safe_cpa(cost: float, conversions: int) -> float:
    return round(cost / conversions, 2) if conversions else round(cost, 2)


def nfloat(value: Any) -> float:
    return float(value) if value is not None else 0.0


def nint(value: Any) -> int:
    return int(value) if value is not None else 0


def round_or_none(value: Any, digits: int) -> float | None:
    return round(float(value), digits) if value is not None else None


def weighted_ctr(records: list[dict[str, Any]]) -> float:
    return safe_rate(sum(nint(r.get("clicks")) for r in records), sum(nint(r.get("impressions")) for r in records))


def weighted_cvr(records: list[dict[str, Any]]) -> float:
    return safe_rate(sum(nint(r.get("conversions")) for r in records), sum(nint(r.get("clicks")) for r in records))


def aggregate_cpa(records: list[dict[str, Any]]) -> float:
    return safe_cpa(sum(nfloat(r.get("cost")) for r in records), sum(nint(r.get("conversions")) for r in records))


def active_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [r for r in records if nint(r.get("impressions")) > 0 or nfloat(r.get("cost")) > 0]


def material_groups(records: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for record in records:
        groups[record["material_id"]].append(record)
    return {key: sorted(value, key=lambda item: item["date"]) for key, value in groups.items()}


def date_value(record: dict[str, Any]) -> str:
    return str(record["date"])


def period_range(records: list[dict[str, Any]]) -> dict[str, Any]:
    if not records:
        return {"start_date": None, "end_date": None, "days": 0}
    return {"start_date": date_value(records[0]), "end_date": date_value(records[-1]), "days": len(records)}


def period_metrics(records: list[dict[str, Any]]) -> dict[str, Any]:
    cost = round(sum(nfloat(r.get("cost")) for r in records), 2)
    impressions = sum(nint(r.get("impressions")) for r in records)
    clicks = sum(nint(r.get("clicks")) for r in records)
    conversions = sum(nint(r.get("conversions")) for r in records)
    return {
        "cost": cost,
        "impressions": impressions,
        "clicks": clicks,
        "conversions": conversions,
        "ctr": weighted_ctr(records),
        "cvr": weighted_cvr(records),
        "cpa": aggregate_cpa(records),
        "avg_daily_cost": round(cost / len(records), 2) if records else 0.0,
    }


def change_rates(baseline: dict[str, Any], recent: dict[str, Any]) -> dict[str, Any]:
    baseline_ctr = float(baseline.get("ctr") or 0)
    baseline_cvr = float(baseline.get("cvr") or 0)
    baseline_cpa = float(baseline.get("cpa") or 0)
    recent_ctr = float(recent.get("ctr") or 0)
    recent_cvr = float(recent.get("cvr") or 0)
    recent_cpa = float(recent.get("cpa") or 0)
    return {
        "ctr_change": safe_rate(recent_ctr - baseline_ctr, baseline_ctr),
        "cvr_change": safe_rate(recent_cvr - baseline_cvr, baseline_cvr),
        "cpa_change": safe_rate(recent_cpa - baseline_cpa, baseline_cpa),
        "ctr_drop": safe_rate(baseline_ctr - recent_ctr, baseline_ctr),
        "cvr_drop": safe_rate(baseline_cvr - recent_cvr, baseline_cvr),
        "cpa_lift": safe_rate(recent_cpa - baseline_cpa, baseline_cpa),
    }


def build_trend_30d(records: list[dict[str, Any]]) -> dict[str, list[Any]]:
    window = sorted(records, key=lambda item: item["date"])[-30:]
    return {
        "dates": [date_value(r) for r in window],
        "cost": [round_or_none(r.get("cost"), 2) for r in window],
        "ctr": [round_or_none(r.get("ctr"), 4) for r in window],
        "cvr": [round_or_none(r.get("cvr"), 4) for r in window],
        "cpa": [round_or_none(r.get("cpa"), 2) for r in window],
        "conversions": [nint(r.get("conversions")) if r.get("conversions") is not None else None for r in window],
    }


def first_consecutive_decline_date(records: list[dict[str, Any]], field: str, min_days: int = 3) -> str | None:
    if len(records) < min_days:
        return None
    streak_start = 0
    for idx in range(1, len(records)):
        if float(records[idx][field]) < float(records[idx - 1][field]):
            if idx - streak_start + 1 >= min_days:
                return date_value(records[streak_start])
        else:
            streak_start = idx
    return None


def find_decay_start_date(records: list[dict[str, Any]]) -> str | None:
    active = active_records(records)
    ctr_date = first_consecutive_decline_date(active, "ctr")
    cvr_date = first_consecutive_decline_date(active, "cvr")
    candidates = [item for item in [ctr_date, cvr_date] if item]
    return min(candidates) if candidates else None


def find_alert_trigger_date(records: list[dict[str, Any]]) -> str | None:
    active = active_records(records)
    for end in range(8, len(active) + 1):
        status, _, _, _, _ = classify_material(active[:end])
        if status in ALERTABLE_STATUSES:
            return date_value(active[end - 1])
    return None


def pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def build_trend_summary(
    material_name: str,
    baseline_metrics: dict[str, Any],
    recent_metrics: dict[str, Any],
    rates: dict[str, Any],
    decay_start_date: str | None,
    alert_trigger_date: str | None,
) -> str:
    decay_text = f"衰退信号最早出现在 {decay_start_date}" if decay_start_date else "暂未发现连续下降起点"
    alert_text = f"系统在 {alert_trigger_date} 触发预警" if alert_trigger_date else "尚未达到明确预警触发点"
    return (
        f"{material_name} 近 30 天表现对比稳定期：CTR 从 {pct(float(baseline_metrics.get('ctr') or 0))}"
        f"到 {pct(float(recent_metrics.get('ctr') or 0))}，CVR 从 {pct(float(baseline_metrics.get('cvr') or 0))}"
        f"到 {pct(float(recent_metrics.get('cvr') or 0))}，CPA 从 {float(baseline_metrics.get('cpa') or 0):.0f} 元"
        f"到 {float(recent_metrics.get('cpa') or 0):.0f} 元；CTR 变化 {pct(float(rates.get('ctr_change') or 0))}，"
        f"CVR 变化 {pct(float(rates.get('cvr_change') or 0))}，CPA 变化 {pct(float(rates.get('cpa_change') or 0))}。"
        f"{decay_text}，{alert_text}。"
    )


def timeline_description(stage_name: str, status: RiskStatus, rates: dict[str, Any]) -> str:
    if stage_name == "稳定期":
        return "素材处于基线观察阶段，系统记录 CTR、CVR、CPA 作为后续风险判断参照。"
    if stage_name == "观察期":
        return "部分效率指标开始偏离基线，系统进入观察，不建议直接执行高风险投放操作。"
    if stage_name == "疑似衰退期":
        return (
            f"CTR 下降 {pct(max(float(rates.get('ctr_drop') or 0), 0))}，CVR 下降 "
            f"{pct(max(float(rates.get('cvr_drop') or 0), 0))}，CPA 上升 {pct(max(float(rates.get('cpa_lift') or 0), 0))}，"
            "系统开始判断是否进入素材疲劳或转化链路异常。"
        )
    return "最近阶段综合 CTR、CVR、CPA 与转化量变化，系统触发当前风险判断并提示优化师处理。"


def build_decay_timeline(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    active = active_records(records)
    if not active:
        return []
    baseline_window = active[: min(7, len(active))]
    baseline = period_metrics(baseline_window)
    segments = [
        ("稳定期", 0, min(10, len(active))),
        ("观察期", min(10, len(active)), min(17, len(active))),
        ("疑似衰退期", min(17, len(active)), min(24, len(active))),
        ("预警触发期", min(24, len(active)), len(active)),
    ]
    timeline: list[dict[str, Any]] = []
    for stage_name, start, end in segments:
        segment = active[start:end]
        if not segment:
            continue
        partial = active[:end]
        status, _, _, _, _ = classify_material(partial)
        metrics = period_metrics(segment)
        rates = change_rates(baseline, period_metrics(partial[-7:]))
        timeline.append(
            {
                "stage_name": stage_name,
                "date_range": f"{date_value(segment[0])} 至 {date_value(segment[-1])}",
                "description": timeline_description(stage_name, status, rates),
                "key_metrics": metrics,
                "system_judgement": RISK_LABELS.get(status, status),
            }
        )
    return timeline


def build_material_trend_context(records: list[dict[str, Any]]) -> dict[str, Any]:
    active = active_records(records)
    baseline_window = active[: min(7, len(active))]
    recent_window = active[-7:] if active else []
    baseline_metrics = period_metrics(baseline_window)
    recent_metrics = period_metrics(recent_window)
    rates = change_rates(baseline_metrics, recent_metrics)
    decay_start_date = find_decay_start_date(active)
    alert_trigger_date = find_alert_trigger_date(active)
    material_name = records[-1]["material_name"] if records else ""
    return {
        "baseline_period": period_range(baseline_window),
        "recent_period": period_range(recent_window),
        "baseline_metrics": baseline_metrics,
        "recent_metrics": recent_metrics,
        "change_rates": rates,
        "decay_start_date": decay_start_date,
        "alert_trigger_date": alert_trigger_date,
        "trend_summary": build_trend_summary(
            material_name,
            baseline_metrics,
            recent_metrics,
            rates,
            decay_start_date,
            alert_trigger_date,
        ),
        "trend_30d": build_trend_30d(records),
        "decay_timeline": build_decay_timeline(records),
    }


def classify_material(records: list[dict[str, Any]]) -> tuple[RiskStatus, RiskLevel, str, str, dict[str, Any]]:
    active = active_records(records)
    if not active:
        return (
            "cold_start",
            "low",
            "素材尚未正式起量，暂无足够样本判断。",
            "继续观察冷启动数据，暂不做高风险动作。",
            {},
        )

    last_7 = active[-7:]
    prev_7 = active[-14:-7] if len(active) >= 14 else active[: max(1, len(active) - 7)]
    baseline_window = active[: min(7, len(active))]
    active_days = len(active)

    last_cost = round(sum(nfloat(r.get("cost")) for r in last_7), 2)
    last_impressions = sum(nint(r.get("impressions")) for r in last_7)
    last_clicks = sum(nint(r.get("clicks")) for r in last_7)
    last_conversions = sum(nint(r.get("conversions")) for r in last_7)
    last_ctr = weighted_ctr(last_7)
    last_cvr = weighted_cvr(last_7)
    last_cpa = aggregate_cpa(last_7)
    baseline_ctr = weighted_ctr(baseline_window)
    baseline_cvr = weighted_cvr(baseline_window)
    baseline_cpa = aggregate_cpa(baseline_window)
    prev_cpa = aggregate_cpa(prev_7) if prev_7 else last_cpa
    prev_cvr = weighted_cvr(prev_7) if prev_7 else last_cvr

    ctr_drop = safe_rate(baseline_ctr - last_ctr, baseline_ctr)
    cvr_drop = safe_rate(baseline_cvr - last_cvr, baseline_cvr)
    cpa_lift = safe_rate(last_cpa - baseline_cpa, baseline_cpa)
    recent_zero_conversion_days = sum(1 for r in last_7[-4:] if nfloat(r.get("cost")) >= 80 and nint(r.get("conversions")) == 0)

    evidence = {
        "last_7d_cost": last_cost,
        "last_7d_impressions": last_impressions,
        "last_7d_clicks": last_clicks,
        "last_7d_conversions": last_conversions,
        "last_7d_ctr": last_ctr,
        "last_7d_cvr": last_cvr,
        "last_7d_cpa": last_cpa,
        "baseline_ctr": baseline_ctr,
        "baseline_cvr": baseline_cvr,
        "baseline_cpa": baseline_cpa,
        "ctr_drop": ctr_drop,
        "cvr_drop": cvr_drop,
        "cpa_lift": cpa_lift,
        "active_days": active_days,
    }

    if active_days <= 7:
        return (
            "cold_start",
            "low",
            "素材上线不足 7 天，样本量不足，暂不做衰退结论。",
            "继续观察，优先看点击质量和首批转化回传。",
            evidence,
        )

    if last_impressions < 70000 and last_cost < 1200:
        return (
            "insufficient_exposure",
            "low",
            "近 7 天曝光和消耗偏低，当前更像流量不足，不适合直接判定素材衰退。",
            "先检查预算、出价、人群包和平台学习状态，再决定是否扩量测试。",
            evidence,
        )

    if last_ctr >= 0.028 and last_cvr <= 0.0035 and last_cpa >= 110:
        return (
            "conversion_anomaly",
            "high",
            "CTR 偏高但 CVR 极低、CPA 偏高，存在点击质量差或承诺与落地页不匹配的问题。",
            "建议检查标题/福利承诺是否过度吸引低意向点击，并拆分流量来源验证转化质量。",
            evidence,
        )

    if recent_zero_conversion_days >= 3 or (last_cost >= 700 and last_conversions <= 1):
        return (
            "waste_risk",
            "critical",
            "近几天仍有消耗和点击，但转化极低或连续 0 转化，存在明显空耗。",
            "建议暂停扩量并人工确认是否降预算、降出价或暂停素材。",
            evidence,
        )

    if prev_cpa > 0 and last_cpa < prev_cpa * 0.78 and last_cvr > prev_cvr * 1.18 and last_conversions >= 5:
        return (
            "recovered",
            "normal",
            "素材近期 CVR 回升且 CPA 明显回落，疑似优化动作已生效。",
            "保留观察标签，继续监控 3 天，避免过早再次扩量。",
            evidence,
        )

    if ctr_drop >= 0.25 and cvr_drop >= 0.35 and cpa_lift >= 0.75:
        return (
            "severe_decay",
            "high",
            "CTR 和 CVR 同时下滑，CPA 大幅高于基线，素材吸引力和转化效率均在恶化。",
            "建议优先人工确认降预算或暂停，并发起新素材/新开场 A/B 测试。",
            evidence,
        )

    if last_ctr >= baseline_ctr * 0.9 and cvr_drop >= 0.35 and cpa_lift >= 0.45:
        return (
            "conversion_anomaly",
            "high",
            "CTR 未明显变差，但 CVR 下滑、CPA 上升，问题更可能出在点击质量、落地页或转化回传。",
            "建议先检查落地页、转化回传、人群分层和流量来源，再决定是否处理素材。",
            evidence,
        )

    if (cvr_drop >= 0.22 and cpa_lift >= 0.35) or (ctr_drop >= 0.18 and cpa_lift >= 0.3):
        return (
            "suspected_decay",
            "medium",
            "核心效率指标较基线变差，但仍有转化，适合进入观察和半自动处理。",
            "建议降低扩量节奏，补充新版本素材，并观察后续 2-3 天转化质量。",
            evidence,
        )

    if cpa_lift >= 0.18 or ctr_drop >= 0.12 or cvr_drop >= 0.15:
        return (
            "observe",
            "low",
            "指标有轻微波动，但未达到明确衰退阈值。",
            "继续观察，避免因短期波动误杀素材。",
            evidence,
        )

    return (
        "normal",
        "normal",
        "近 7 天表现相对稳定，未发现明显衰退或空耗。",
        "维持当前投放节奏，作为对照素材观察。",
        evidence,
    )


def annotate_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    updated: list[dict[str, Any]] = []
    for _, group in material_groups(records).items():
        status, level, reason, suggestion, _ = classify_material(group)
        active = active_records(group)
        baseline_window = active[: min(7, len(active))] if active else []
        baseline_ctr = weighted_ctr(baseline_window)
        baseline_cvr = weighted_cvr(baseline_window)
        baseline_cpa = aggregate_cpa(baseline_window)
        for record in group:
            copy = dict(record)
            copy["baseline_ctr"] = baseline_ctr
            copy["baseline_cvr"] = baseline_cvr
            copy["baseline_cpa"] = baseline_cpa
            copy["risk_level"] = level
            copy["risk_status"] = status
            copy["decay_reason"] = reason
            copy["suggestion"] = suggestion
            updated.append(copy)
    return sorted(updated, key=lambda item: (item["date"], item["material_id"]))


def summarize_materials(records: list[dict[str, Any]]) -> list[MaterialSummary]:
    summaries: list[MaterialSummary] = []
    for material_id, group in material_groups(records).items():
        active = active_records(group)
        last_7 = active[-7:] if active else []
        first = group[-1]
        status, level, reason, suggestion, evidence = classify_material(group)
        context = build_material_trend_context(group)
        trend_30d = context["trend_30d"]
        latest = active[-1] if active else first
        launch_dates = [r["date"] for r in active]
        enriched_evidence = {
            **evidence,
            "baseline_period": context["baseline_period"],
            "recent_period": context["recent_period"],
            "baseline_metrics": context["baseline_metrics"],
            "recent_metrics": context["recent_metrics"],
            "change_rates": context["change_rates"],
            "decay_start_date": context["decay_start_date"],
            "alert_trigger_date": context["alert_trigger_date"],
            "trend_summary": context["trend_summary"],
        }
        summaries.append(
            MaterialSummary(
                material_id=material_id,
                material_name=first["material_name"],
                platform=first["platform"],
                creative_type=first["creative_type"],
                target_audience=first["target_audience"],
                product_type=first["product_type"],
                launch_date=min(launch_dates) if launch_dates else None,
                total_cost_30d=round(sum(nfloat(r.get("cost")) for r in group[-30:]), 2),
                total_cost_7d=round(sum(nfloat(r.get("cost")) for r in last_7), 2),
                current_ctr=round(nfloat(latest.get("ctr")), 4),
                current_cvr=round(nfloat(latest.get("cvr")), 4),
                current_cpa=round(nfloat(latest.get("cpa")), 2),
                current_conversions=nint(latest.get("conversions")),
                last_7d_cost=round(sum(nfloat(r.get("cost")) for r in last_7), 2),
                last_7d_ctr=weighted_ctr(last_7),
                last_7d_cvr=weighted_cvr(last_7),
                last_7d_cpa=aggregate_cpa(last_7),
                last_7d_conversions=sum(nint(r.get("conversions")) for r in last_7),
                baseline_period=context["baseline_period"],
                recent_period=context["recent_period"],
                baseline_metrics=context["baseline_metrics"],
                recent_metrics=context["recent_metrics"],
                change_rates=context["change_rates"],
                decay_start_date=context["decay_start_date"],
                alert_trigger_date=context["alert_trigger_date"],
                trend_summary=context["trend_summary"],
                trend_30d=trend_30d,
                decay_timeline=context["decay_timeline"],
                risk_level=level,
                risk_status=status,
                decay_reason=reason,
                suggestion=suggestion,
                evidence=enriched_evidence,
            )
        )
    order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "normal": 4}
    return sorted(summaries, key=lambda item: (order[item.risk_level], item.material_id))


def build_dashboard(records: list[dict[str, Any]]) -> dict[str, Any]:
    summaries = summarize_materials(records)
    today = max(r["date"] for r in records)
    today_records = [r for r in records if r["date"] == today]
    status_counter = Counter(summary.risk_status for summary in summaries)
    total_cost = sum(nfloat(r.get("cost")) for r in today_records)
    total_conversions = sum(nint(r.get("conversions")) for r in today_records)
    focus = [
        {
            "material_id": s.material_id,
            "material_name": s.material_name,
            "risk_status": s.risk_status,
            "risk_level": s.risk_level,
            "reason": s.decay_reason,
            "suggestion": s.suggestion,
            "last_7d_cost": s.last_7d_cost,
            "last_7d_cpa": s.last_7d_cpa,
        }
        for s in summaries
        if s.risk_level in {"critical", "high", "medium"}
    ][:5]
    return {
        "material_count": len(summaries),
        "severe_decay_count": status_counter["severe_decay"],
        "suspected_decay_count": status_counter["suspected_decay"],
        "waste_risk_count": status_counter["waste_risk"],
        "conversion_anomaly_count": status_counter["conversion_anomaly"],
        "today_cost": round(total_cost, 2),
        "average_cpa": safe_cpa(total_cost, total_conversions),
        "risk_distribution": dict(status_counter),
        "today_focus_alerts": focus,
    }


def build_dashboard_trends(records: list[dict[str, Any]], days: int = 30) -> dict[str, Any]:
    sorted_records = sorted(records, key=lambda item: item["date"])
    all_dates = sorted({date_value(record) for record in sorted_records})[-days:]
    groups = material_groups(sorted_records)
    total_cost: list[float] = []
    avg_cpa: list[float] = []
    abnormal_counts: list[int] = []
    severe_counts: list[int] = []

    for current_date in all_dates:
        day_records = [record for record in sorted_records if date_value(record) == current_date]
        day_cost = round(sum(nfloat(record.get("cost")) for record in day_records), 2)
        day_conversions = sum(nint(record.get("conversions")) for record in day_records)
        total_cost.append(day_cost)
        avg_cpa.append(safe_cpa(day_cost, day_conversions))

        abnormal = 0
        severe = 0
        for group in groups.values():
            partial = [record for record in group if date_value(record) <= current_date]
            if not partial:
                continue
            status, _, _, _, _ = classify_material(partial)
            if status in ALERTABLE_STATUSES or status == "observe":
                abnormal += 1
            if status == "severe_decay":
                severe += 1
        abnormal_counts.append(abnormal)
        severe_counts.append(severe)

    return {
        "dates": all_dates,
        "total_cost": total_cost,
        "avg_cpa": avg_cpa,
        "abnormal_material_count": abnormal_counts,
        "severe_decay_count": severe_counts,
    }


def recommended_actions_for(status: RiskStatus) -> list[dict[str, str]]:
    if status == "waste_risk":
        return [
            {"type": "lower_budget", "label": "建议降预算 30%", "risk": "high"},
            {"type": "pause_material", "label": "人工确认后暂停素材", "risk": "high"},
            {"type": "check_tracking", "label": "检查转化回传", "risk": "low"},
        ]
    if status == "severe_decay":
        return [
            {"type": "start_ab_test", "label": "发起新开场 A/B 测试", "risk": "medium"},
            {"type": "lower_budget", "label": "建议降预算 20%", "risk": "high"},
            {"type": "replace_material", "label": "替换为候选素材", "risk": "high"},
        ]
    if status == "conversion_anomaly":
        return [
            {"type": "check_landing_page", "label": "检查落地页", "risk": "low"},
            {"type": "check_tracking", "label": "检查转化回传", "risk": "low"},
            {"type": "adjust_audience", "label": "调整人群定向", "risk": "medium"},
        ]
    if status == "suspected_decay":
        return [
            {"type": "observe", "label": "继续观察 3 天", "risk": "low"},
            {"type": "replace_material", "label": "准备替换素材版本", "risk": "high"},
        ]
    return [{"type": "observe", "label": "继续观察", "risk": "low"}]


def generate_alerts(records: list[dict[str, Any]]) -> list[Alert]:
    alerts: list[Alert] = []
    for summary in summarize_materials(records):
        if summary.risk_status in {"normal", "cold_start", "insufficient_exposure", "recovered", "observe"}:
            continue
        label = RISK_LABELS[summary.risk_status]
        alerts.append(
            Alert(
                alert_id=f"ALT-{uuid4().hex[:8].upper()}",
                material_id=summary.material_id,
                material_name=summary.material_name,
                risk_status=summary.risk_status,
                risk_level=summary.risk_level,
                title=f"{summary.material_name} 出现{label}",
                summary=summary.decay_reason,
                evidence=summary.evidence,
                suggestion=summary.suggestion,
                recommended_actions=recommended_actions_for(summary.risk_status),
                notification_channels=["in_app", "email_mock", "webhook_mock"],
                created_at=datetime.now(timezone.utc),
            )
        )
    return alerts
