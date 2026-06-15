from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


RiskLevel = Literal["normal", "low", "medium", "high", "critical"]
RiskStatus = Literal[
    "normal",
    "suspected_decay",
    "severe_decay",
    "waste_risk",
    "conversion_anomaly",
    "cold_start",
    "insufficient_exposure",
    "recovered",
    "observe",
]


class AdPerformanceRecord(BaseModel):
    date: date
    material_id: str
    material_name: str
    product_type: str
    platform: str
    creative_type: str
    target_audience: str
    cost: float | None
    impressions: int | None
    clicks: int | None
    ctr: float | None
    conversions: int | None
    cvr: float | None
    cpa: float | None
    baseline_ctr: float
    baseline_cvr: float
    baseline_cpa: float
    risk_level: RiskLevel
    risk_status: RiskStatus
    decay_reason: str
    suggestion: str
    is_cold_start: bool
    days_since_launch: int


class MaterialSummary(BaseModel):
    material_id: str
    material_name: str
    platform: str
    creative_type: str
    target_audience: str
    product_type: str
    launch_date: date | None
    total_cost_30d: float
    total_cost_7d: float
    current_ctr: float
    current_cvr: float
    current_cpa: float
    current_conversions: int
    last_7d_cost: float
    last_7d_ctr: float
    last_7d_cvr: float
    last_7d_cpa: float
    last_7d_conversions: int
    baseline_period: dict[str, Any]
    recent_period: dict[str, Any]
    baseline_metrics: dict[str, Any]
    recent_metrics: dict[str, Any]
    change_rates: dict[str, Any]
    decay_start_date: date | None
    alert_trigger_date: date | None
    trend_summary: str
    trend_30d: dict[str, list[Any]]
    decay_timeline: list[dict[str, Any]] = Field(default_factory=list)
    daily_data: list[dict[str, Any]] = Field(default_factory=list)
    risk_level: RiskLevel
    risk_status: RiskStatus
    decay_reason: str
    suggestion: str
    evidence: dict[str, Any]


class DashboardSummary(BaseModel):
    material_count: int
    severe_decay_count: int
    suspected_decay_count: int
    waste_risk_count: int
    conversion_anomaly_count: int
    today_cost: float
    average_cpa: float
    risk_distribution: dict[str, int]
    today_focus_alerts: list[dict[str, Any]]
    recent_actions: list[dict[str, Any]] = Field(default_factory=list)


class DashboardTrends(BaseModel):
    dates: list[str]
    total_cost: list[float]
    avg_cpa: list[float]
    abnormal_material_count: list[int]
    severe_decay_count: list[int]


class Alert(BaseModel):
    alert_id: str
    material_id: str
    material_name: str
    risk_status: RiskStatus
    risk_level: RiskLevel
    title: str
    summary: str
    evidence: dict[str, Any]
    suggestion: str
    recommended_actions: list[dict[str, str]]
    notification_channels: list[str]
    status: Literal["unread", "read", "action_created", "closed"] = "unread"
    created_at: datetime


class InsightResponse(BaseModel):
    material_id: str
    provider: str
    diagnosis: str
    evidence: list[str]
    hypotheses: list[str]
    recommendations: list[str]
    risk_boundary: str
    suggested_actions: list[dict[str, str]]


ActionType = Literal[
    "observe",
    "lower_budget",
    "pause_material",
    "replace_material",
    "start_ab_test",
    "check_landing_page",
    "check_tracking",
    "adjust_audience",
]

ActionStatus = Literal[
    "pending_confirmation",
    "edited_pending",
    "executed_in_demo",
    "observing",
    "dismissed",
    "confirmed",
    "rejected",
]


class NotificationDraft(BaseModel):
    title: str = ""
    body: str = ""


class AIAgentStep(BaseModel):
    step: str
    label: str
    status: Literal["pending", "loading", "success", "failed"] = "pending"
    detail: str | None = None


class AIAnalysisContent(BaseModel):
    summary: str
    abnormal_metrics: list[str]
    possible_reasons: list[str]
    recommended_actions: list[dict[str, str]]
    notification_draft: NotificationDraft
    human_confirmation_required: bool = True
    risk_warning: str = ""


class AIAnalysisResponse(BaseModel):
    material_id: str
    source: Literal["llm", "fallback", "none"]
    provider: Literal["deepseek", "openai-compatible", "local-template", "none"] = "none"
    model: str = ""
    duration_ms: int = 0
    api_called: bool = False
    fallback_used: bool = False
    agent_steps: list[AIAgentStep] = Field(default_factory=list)
    analysis: AIAnalysisContent | None = None
    generated_at: datetime | None = None
    error_code: str | None = None
    message: str | None = None
    error: str | None = None


class AISettingsUpdate(BaseModel):
    base_url: str = ""
    api_key: str = ""
    model: str = ""
    timeout: int = Field(default=30, ge=1, le=180)


class AISettingsPublic(BaseModel):
    base_url: str = ""
    api_key_masked: str = ""
    model: str = ""
    timeout: int = 30
    status: Literal["unconfigured", "configured", "test_success", "test_failed"] = "unconfigured"
    last_test_error: str | None = None


class AISettingsStatus(BaseModel):
    configured: bool
    tested: bool
    provider: Literal["deepseek", "openai-compatible", "none"] = "none"
    base_url: str = ""
    model: str = ""
    masked_api_key: str = ""
    last_test_status: Literal["success", "failed", "unconfigured", "untested"] = "unconfigured"
    last_test_time: str | None = None


class TestResult(BaseModel):
    success: bool
    status: Literal["test_success", "test_failed"]
    message: str


class SMTPSettingsUpdate(BaseModel):
    host: str = ""
    port: int = Field(default=587, ge=1, le=65535)
    user: str = ""
    password: str = ""
    from_email: str = ""
    use_tls: bool = True
    email_to: str = ""


class WebhookSettingsUpdate(BaseModel):
    url: str = ""
    header_key: str = ""
    header_value: str = ""
    secret: str = ""


class NotificationSettingsUpdate(BaseModel):
    smtp: SMTPSettingsUpdate = Field(default_factory=SMTPSettingsUpdate)
    webhook: WebhookSettingsUpdate = Field(default_factory=WebhookSettingsUpdate)


class SMTPSettingsPublic(BaseModel):
    host: str = ""
    port: int = 587
    user: str = ""
    password_masked: str = ""
    from_email: str = ""
    use_tls: bool = True
    email_to: str = ""
    status: Literal["unconfigured", "configured", "test_success", "test_failed"] = "unconfigured"
    last_test_error: str | None = None


class WebhookSettingsPublic(BaseModel):
    url: str = ""
    header_key: str = ""
    header_value_masked: str = ""
    secret_masked: str = ""
    status: Literal["unconfigured", "configured", "test_success", "test_failed"] = "unconfigured"
    last_test_error: str | None = None


class NotificationSettingsPublic(BaseModel):
    in_app_enabled: bool = True
    smtp: SMTPSettingsPublic = Field(default_factory=SMTPSettingsPublic)
    webhook: WebhookSettingsPublic = Field(default_factory=WebhookSettingsPublic)


class NotificationPolicy(BaseModel):
    popup_severe_decay: bool = True
    popup_waste_risk: bool = True
    popup_suspected_decay: bool = False
    email_severe_decay: bool = False
    email_waste_risk: bool = False
    webhook_severe_decay: bool = False
    webhook_waste_risk: bool = False
    require_confirmation_before_external: bool = True


class NotificationPreview(BaseModel):
    alert_id: str
    source: Literal["llm", "fallback"]
    title: str
    body: str


class NotificationSendRequest(BaseModel):
    channels: list[Literal["in_app", "email", "webhook"]]


class NotificationSendResult(BaseModel):
    channel: str
    status: Literal["sent", "skipped", "failed"]
    reason: str | None = None


class NotificationSendResponse(BaseModel):
    alert_id: str
    results: list[NotificationSendResult]


class ActionCreateRequest(BaseModel):
    material_id: str
    action_type: ActionType
    proposed_change: str
    reason: str
    alert_id: str | None = None
    material_name: str | None = None
    risk_status: RiskStatus | None = None
    source: str = "ai_suggestion"


class ActionCreateResponse(BaseModel):
    created: bool
    duplicated: bool = False
    message: str
    action: dict[str, Any] | None = None
    existing_action: dict[str, Any] | None = None


class ActionPlanUpdateRequest(BaseModel):
    action_id: str
    final_action_type: ActionType
    adjustment_value: str = ""
    observe_hours: int = Field(default=24, ge=1, le=168)
    decision_note: str = ""
    operator: str = "优化师"


class ActionConfirmRequest(BaseModel):
    action_id: str
    final_action_type: ActionType | None = None
    adjustment_value: str = ""
    observe_hours: int = Field(default=24, ge=1, le=168)
    decision_note: str = ""
    operator: str = "优化师"


class ActionDismissRequest(BaseModel):
    action_id: str
    dismiss_reason: str
    operator: str = "优化师"


class ActionObserveRequest(BaseModel):
    action_id: str
    observe_hours: int = Field(default=24, ge=1, le=168)
    decision_note: str = ""
    operator: str = "优化师"


class Action(BaseModel):
    action_id: str
    alert_id: str | None = None
    material_id: str
    material_name: str = ""
    risk_status: RiskStatus | None = None
    source: str = "ai_suggestion"
    original_action_type: ActionType | None = None
    original_action_label: str = ""
    original_suggestion: str = ""
    final_action_type: ActionType | None = None
    final_action_label: str = ""
    adjustment_value: str = ""
    observe_hours: int = 24
    reason: str
    confirmation_required: bool = True
    status: ActionStatus = "pending_confirmation"
    created_at: datetime
    updated_at: datetime | None = None
    confirmed_at: datetime | None = None
    operator: str | None = None
    decision_note: str = ""
    dismiss_reason: str = ""
    action_type: ActionType | None = None
    proposed_change: str = ""
