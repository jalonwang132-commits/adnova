from __future__ import annotations

from fastapi import Body, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.models import (
    AISettingsUpdate,
    ActionConfirmRequest,
    ActionCreateRequest,
    ActionDismissRequest,
    ActionObserveRequest,
    ActionPlanUpdateRequest,
    NotificationPolicy,
    NotificationSendRequest,
    NotificationSettingsUpdate,
)
from app.services.action_service import confirm_action, create_action, dismiss_action, observe_action, update_action_plan
from app.services.ai_insight_service import AIInsightService
from app.services.data_service import (
    get_actions,
    get_alerts,
    get_notifications,
    get_performance_records,
    validate_records,
)
from app.services.notification_service import (
    build_notification_preview,
    find_alert,
    send_alert_notifications,
    send_test_email,
    send_test_webhook,
)
from app.services.risk_engine import build_dashboard, build_dashboard_trends, summarize_materials
from app.services.settings_service import (
    get_ai_settings_public,
    get_ai_settings_raw,
    get_ai_settings_status,
    get_notification_policy,
    get_notification_settings_public,
    save_ai_settings,
    save_notification_policy,
    save_notification_settings,
)


settings = get_settings()
app = FastAPI(title="AdNova API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/dashboard/summary")
def dashboard_summary() -> dict:
    summary = build_dashboard(get_performance_records())
    summary["recent_actions"] = sorted(get_actions(), key=lambda item: item.get("created_at", ""), reverse=True)[:6]
    return summary


@app.get("/api/dashboard/trends")
def dashboard_trends(days: int = Query(default=30, ge=7, le=90)) -> dict:
    return build_dashboard_trends(get_performance_records(), days=days)


@app.get("/api/materials")
def materials(
    risk_status: str | None = Query(default=None),
    platform: str | None = Query(default=None),
    creative_type: str | None = Query(default=None),
) -> list[dict]:
    summaries = summarize_materials(get_performance_records())
    filtered = []
    for summary in summaries:
        if risk_status and summary.risk_status != risk_status:
            continue
        if platform and summary.platform != platform:
            continue
        if creative_type and summary.creative_type != creative_type:
            continue
        filtered.append(summary.model_dump(mode="json"))
    return filtered


@app.get("/api/materials/{material_id}")
def material_detail(material_id: str) -> dict:
    summaries = summarize_materials(get_performance_records())
    for summary in summaries:
        if summary.material_id == material_id:
            payload = summary.model_dump(mode="json")
            payload["daily_data"] = [
                record.model_dump(mode="json")
                for record in validate_records()
                if record.material_id == material_id
            ]
            return payload
    raise HTTPException(status_code=404, detail="material not found")


@app.get("/api/materials/{material_id}/trend")
def material_trend(material_id: str) -> list[dict]:
    records = [r for r in validate_records() if r.material_id == material_id]
    if not records:
        raise HTTPException(status_code=404, detail="material not found")
    return [record.model_dump(mode="json") for record in records]


@app.get("/api/alerts")
def alerts() -> list[dict]:
    return get_alerts(regenerate=False)


@app.post("/api/alerts/regenerate")
def regenerate_alerts() -> list[dict]:
    return get_alerts(regenerate=True)


@app.get("/api/notifications")
def notifications() -> list[dict]:
    return get_notifications()


@app.get("/api/actions")
def actions() -> list[dict]:
    return get_actions()


@app.get("/api/materials/{material_id}/actions")
def material_actions(material_id: str) -> list[dict]:
    return [
        item
        for item in sorted(get_actions(), key=lambda action: action.get("created_at", ""), reverse=True)
        if item.get("material_id") == material_id
    ]


@app.post("/api/actions")
def create_action_endpoint(payload: ActionCreateRequest) -> dict:
    return create_action(payload).model_dump(mode="json")


@app.post("/api/actions/create")
def create_action_v2_endpoint(payload: ActionCreateRequest) -> dict:
    return create_action(payload).model_dump(mode="json")


@app.post("/api/actions/update-plan")
def update_action_plan_endpoint(payload: ActionPlanUpdateRequest) -> dict:
    action = update_action_plan(payload)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    return action.model_dump(mode="json")


@app.post("/api/actions/confirm")
def confirm_action_v2_endpoint(payload: ActionConfirmRequest) -> dict:
    action = confirm_action(payload)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    return action.model_dump(mode="json")


@app.post("/api/actions/dismiss")
def dismiss_action_endpoint(payload: ActionDismissRequest) -> dict:
    action = dismiss_action(payload)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    return action.model_dump(mode="json")


@app.post("/api/actions/observe")
def observe_action_endpoint(payload: ActionObserveRequest) -> dict:
    action = observe_action(payload)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    return action.model_dump(mode="json")


@app.post("/api/actions/{action_id}/confirm")
def confirm_action_endpoint(action_id: str) -> dict:
    action = confirm_action(action_id)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    return action.model_dump(mode="json")


def analyze_material_payload(material_id: str, allow_fallback: bool = False) -> dict:
    summaries = summarize_materials(get_performance_records())
    summary = next((item for item in summaries if item.material_id == material_id), None)
    if not summary:
        raise HTTPException(status_code=404, detail="material not found")
    records = [record.model_dump(mode="json") for record in validate_records() if record.material_id == material_id]
    insight = AIInsightService().analyze_material(summary, records, allow_fallback=allow_fallback)
    return insight.model_dump(mode="json")


@app.post("/api/ai/analyze/{material_id}")
def analyze_material(material_id: str, allow_fallback: bool = Query(default=False)) -> dict:
    return analyze_material_payload(material_id, allow_fallback=allow_fallback)


@app.get("/api/ai/analyze/material/{material_id}")
def analyze_material_legacy(material_id: str, allow_fallback: bool = Query(default=False)) -> dict:
    return analyze_material_payload(material_id, allow_fallback=allow_fallback)


@app.get("/api/settings/ai")
def get_ai_settings() -> dict:
    return get_ai_settings_public().model_dump(mode="json")


@app.get("/api/settings/ai/status")
def get_ai_status() -> dict:
    return get_ai_settings_status().model_dump(mode="json")


@app.post("/api/settings/ai")
def post_ai_settings(payload: AISettingsUpdate) -> dict:
    return save_ai_settings(payload).model_dump(mode="json")


@app.post("/api/settings/ai/test")
def test_ai_settings(payload: AISettingsUpdate | None = Body(default=None)) -> dict:
    if payload is not None:
        save_ai_settings(payload)
    result = AIInsightService().test_connection(get_ai_settings_raw())
    return result.model_dump(mode="json")


@app.get("/api/settings/notifications")
def get_notification_settings() -> dict:
    return get_notification_settings_public().model_dump(mode="json")


@app.post("/api/settings/notifications")
def post_notification_settings(payload: NotificationSettingsUpdate) -> dict:
    return save_notification_settings(payload).model_dump(mode="json")


@app.post("/api/settings/notifications/test-email")
def test_email_settings() -> dict:
    success, message = send_test_email()
    return {"success": success, "status": "test_success" if success else "test_failed", "message": message}


@app.post("/api/settings/notifications/test-webhook")
def test_webhook_settings() -> dict:
    success, message = send_test_webhook()
    return {"success": success, "status": "test_success" if success else "test_failed", "message": message}


@app.get("/api/settings/notification-policy")
def get_policy() -> dict:
    return get_notification_policy().model_dump(mode="json")


@app.post("/api/settings/notification-policy")
def post_policy(payload: NotificationPolicy) -> dict:
    return save_notification_policy(payload).model_dump(mode="json")


@app.post("/api/notifications/preview/{alert_id}")
def preview_notification(alert_id: str) -> dict:
    alert = find_alert(alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="alert not found")
    analysis = analyze_material_payload(alert["material_id"], allow_fallback=True)
    preview = build_notification_preview(alert, AIInsightServiceResponseAdapter(analysis))
    return preview.model_dump(mode="json")


@app.post("/api/notifications/send/{alert_id}")
def send_notification(alert_id: str, payload: NotificationSendRequest) -> dict:
    alert = find_alert(alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="alert not found")
    analysis = analyze_material_payload(alert["material_id"], allow_fallback=True)
    preview = build_notification_preview(alert, AIInsightServiceResponseAdapter(analysis))
    response = send_alert_notifications(alert, preview, payload.channels)
    return response.model_dump(mode="json")


def AIInsightServiceResponseAdapter(payload: dict):
    from app.models import AIAnalysisResponse

    return AIAnalysisResponse.model_validate(payload)
