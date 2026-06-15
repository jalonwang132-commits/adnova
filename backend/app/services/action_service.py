from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.models import (
    Action,
    ActionConfirmRequest,
    ActionCreateRequest,
    ActionCreateResponse,
    ActionDismissRequest,
    ActionObserveRequest,
    ActionPlanUpdateRequest,
    ActionType,
)
from app.services.data_service import get_actions, get_alerts, save_actions


PENDING_ACTION_STATUSES = {"pending_confirmation", "edited_pending", "observing"}

ACTION_LABELS: dict[str, str] = {
    "observe": "继续观察",
    "lower_budget": "降低预算",
    "pause_material": "暂停素材",
    "replace_material": "替换素材",
    "start_ab_test": "发起 A/B 测试",
    "check_landing_page": "检查落地页",
    "check_tracking": "检查转化回传",
    "adjust_audience": "调整人群",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def action_label(action_type: str | None) -> str:
    if not action_type:
        return ""
    return ACTION_LABELS.get(action_type, action_type)


def enrich_from_alert(payload: ActionCreateRequest) -> dict[str, Any]:
    alerts = get_alerts(regenerate=False)
    alert = None
    if payload.alert_id:
        alert = next((item for item in alerts if item.get("alert_id") == payload.alert_id), None)
    if alert is None:
        alert = next((item for item in alerts if item.get("material_id") == payload.material_id), None)
    return {
        "material_name": payload.material_name or (alert or {}).get("material_name", ""),
        "risk_status": payload.risk_status or (alert or {}).get("risk_status"),
        "alert_id": payload.alert_id or (alert or {}).get("alert_id"),
    }


def normalized_action_type(item: dict[str, Any]) -> str | None:
    return item.get("final_action_type") or item.get("action_type") or item.get("original_action_type")


def duplicate_matches(existing: dict[str, Any], incoming: dict[str, Any]) -> bool:
    if existing.get("status") not in PENDING_ACTION_STATUSES:
        return False
    if existing.get("material_id") != incoming.get("material_id"):
        return False
    if normalized_action_type(existing) != incoming.get("final_action_type"):
        return False
    same_alert = existing.get("alert_id") and incoming.get("alert_id") and existing.get("alert_id") == incoming.get("alert_id")
    same_risk = existing.get("risk_status") and incoming.get("risk_status") and existing.get("risk_status") == incoming.get("risk_status")
    legacy_missing_context = not existing.get("risk_status") or not incoming.get("risk_status")
    return bool(same_alert or same_risk or (not existing.get("alert_id") and not incoming.get("alert_id")) or legacy_missing_context)


def create_action(payload: ActionCreateRequest) -> ActionCreateResponse:
    enriched = enrich_from_alert(payload)
    current_time = now_iso()
    incoming = {
        "material_id": payload.material_id,
        "material_name": enriched["material_name"],
        "alert_id": enriched["alert_id"],
        "risk_status": enriched["risk_status"],
        "source": payload.source,
        "original_action_type": payload.action_type,
        "original_action_label": payload.proposed_change or action_label(payload.action_type),
        "original_suggestion": payload.reason,
        "final_action_type": payload.action_type,
        "final_action_label": payload.proposed_change or action_label(payload.action_type),
        "adjustment_value": default_adjustment(payload.action_type),
        "observe_hours": 24,
        "reason": payload.reason,
        "confirmation_required": True,
        "status": "pending_confirmation",
        "created_at": current_time,
        "updated_at": current_time,
        "confirmed_at": None,
        "operator": None,
        "decision_note": default_decision_note(payload.action_type),
        "dismiss_reason": "",
        "action_type": payload.action_type,
        "proposed_change": payload.proposed_change,
    }

    actions = get_actions()
    existing = next((item for item in actions if duplicate_matches(item, incoming)), None)
    if existing:
        return ActionCreateResponse(
            created=False,
            duplicated=True,
            message="该建议动作已在确认队列中，请先处理已有动作。",
            existing_action=normalize_action(existing),
        )

    incoming["action_id"] = f"ACT-{uuid4().hex[:8].upper()}"
    actions.append(incoming)
    save_actions(actions)
    return ActionCreateResponse(
        created=True,
        duplicated=False,
        message="动作已加入确认队列。",
        action=normalize_action(incoming),
    )


def default_adjustment(action_type: str) -> str:
    if action_type == "lower_budget":
        return "30%"
    if action_type == "observe":
        return "24h"
    if action_type == "start_ab_test":
        return "20%"
    return ""


def default_decision_note(action_type: str) -> str:
    if action_type == "lower_budget":
        return "先降低预算 30%，观察 24 小时。如果仍连续 0 转化，再考虑暂停素材。"
    if action_type == "observe":
        return "继续观察 24 小时，复查 CTR、CVR、CPA 和转化量变化。"
    if action_type == "start_ab_test":
        return "先发起小流量 A/B 测试，观察新素材表现后再扩大流量。"
    return "确认记录该处理方案，当前 Demo 不会真实修改广告平台。"


def normalize_action(item: dict[str, Any]) -> dict[str, Any]:
    original_type = item.get("original_action_type") or item.get("action_type")
    final_type = item.get("final_action_type") or item.get("action_type") or original_type
    original_label = item.get("original_action_label") or item.get("proposed_change") or action_label(original_type)
    final_label = item.get("final_action_label") or item.get("proposed_change") or action_label(final_type)
    normalized = {
        **item,
        "material_name": item.get("material_name", ""),
        "risk_status": item.get("risk_status"),
        "source": item.get("source", "ai_suggestion"),
        "original_action_type": original_type,
        "original_action_label": original_label,
        "original_suggestion": item.get("original_suggestion") or item.get("reason", ""),
        "final_action_type": final_type,
        "final_action_label": final_label,
        "adjustment_value": item.get("adjustment_value", ""),
        "observe_hours": int(item.get("observe_hours") or 24),
        "updated_at": item.get("updated_at") or item.get("created_at"),
        "decision_note": item.get("decision_note", ""),
        "dismiss_reason": item.get("dismiss_reason", ""),
        "action_type": item.get("action_type") or original_type,
        "proposed_change": item.get("proposed_change") or original_label,
    }
    return normalized


def find_action(actions: list[dict[str, Any]], action_id: str) -> dict[str, Any] | None:
    return next((item for item in actions if item.get("action_id") == action_id), None)


def update_action_plan(payload: ActionPlanUpdateRequest) -> Action | None:
    actions = get_actions()
    item = find_action(actions, payload.action_id)
    if not item:
        return None
    apply_plan_fields(item, payload.final_action_type, payload.adjustment_value, payload.observe_hours, payload.decision_note, payload.operator)
    item["status"] = "edited_pending"
    save_actions(actions)
    return Action.model_validate(normalize_action(item))


def confirm_action(payload: ActionConfirmRequest | str, operator: str = "优化师") -> Action | None:
    actions = get_actions()
    if isinstance(payload, str):
        action_id = payload
        request = ActionConfirmRequest(action_id=action_id, operator=operator)
    else:
        action_id = payload.action_id
        request = payload
    item = find_action(actions, action_id)
    if not item:
        return None
    final_type = request.final_action_type or normalized_action_type(item) or "observe"
    apply_plan_fields(item, final_type, request.adjustment_value or item.get("adjustment_value", ""), request.observe_hours, request.decision_note or item.get("decision_note", ""), request.operator)
    item["status"] = "executed_in_demo"
    item["confirmed_at"] = now_iso()
    item["operator"] = request.operator
    item["updated_at"] = now_iso()
    save_actions(actions)
    return Action.model_validate(normalize_action(item))


def dismiss_action(payload: ActionDismissRequest) -> Action | None:
    actions = get_actions()
    item = find_action(actions, payload.action_id)
    if not item:
        return None
    item.update(
        {
            "status": "dismissed",
            "dismiss_reason": payload.dismiss_reason,
            "operator": payload.operator,
            "updated_at": now_iso(),
        }
    )
    save_actions(actions)
    return Action.model_validate(normalize_action(item))


def observe_action(payload: ActionObserveRequest) -> Action | None:
    actions = get_actions()
    item = find_action(actions, payload.action_id)
    if not item:
        return None
    apply_plan_fields(item, "observe", f"{payload.observe_hours}h", payload.observe_hours, payload.decision_note, payload.operator)
    item["status"] = "observing"
    item["updated_at"] = now_iso()
    save_actions(actions)
    return Action.model_validate(normalize_action(item))


def apply_plan_fields(
    item: dict[str, Any],
    final_action_type: ActionType | str,
    adjustment_value: str,
    observe_hours: int,
    decision_note: str,
    operator: str,
) -> None:
    item["final_action_type"] = final_action_type
    item["final_action_label"] = action_label(str(final_action_type))
    item["adjustment_value"] = adjustment_value
    item["observe_hours"] = observe_hours
    item["decision_note"] = decision_note
    item["operator"] = operator
    item["updated_at"] = now_iso()
    item["action_type"] = item.get("action_type") or item.get("original_action_type") or final_action_type
    item["proposed_change"] = item.get("proposed_change") or item.get("original_action_label") or action_label(str(final_action_type))
