export type RiskLevel = "normal" | "low" | "medium" | "high" | "critical";

export type RiskStatus =
  | "normal"
  | "suspected_decay"
  | "severe_decay"
  | "waste_risk"
  | "conversion_anomaly"
  | "cold_start"
  | "insufficient_exposure"
  | "recovered"
  | "observe";

export interface DashboardSummary {
  material_count: number;
  severe_decay_count: number;
  suspected_decay_count: number;
  waste_risk_count: number;
  conversion_anomaly_count: number;
  today_cost: number;
  average_cpa: number;
  risk_distribution: Record<string, number>;
  today_focus_alerts: FocusAlert[];
  recent_actions: ActionRecord[];
}

export interface DashboardTrends {
  dates: string[];
  total_cost: number[];
  avg_cpa: number[];
  abnormal_material_count: number[];
  severe_decay_count: number[];
}

export interface FocusAlert {
  material_id: string;
  material_name: string;
  risk_status: RiskStatus;
  risk_level: RiskLevel;
  reason: string;
  suggestion: string;
  last_7d_cost: number;
  last_7d_cpa: number;
}

export interface Trend30D {
  dates: string[];
  cost: Array<number | null>;
  ctr: Array<number | null>;
  cvr: Array<number | null>;
  cpa: Array<number | null>;
  conversions: Array<number | null>;
}

export interface PeriodInfo {
  start_date: string | null;
  end_date: string | null;
  days: number;
}

export interface PeriodMetrics {
  cost: number;
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number;
  cvr: number;
  cpa: number;
  avg_daily_cost: number;
}

export interface ChangeRates {
  ctr_change: number;
  cvr_change: number;
  cpa_change: number;
  ctr_drop: number;
  cvr_drop: number;
  cpa_lift: number;
}

export interface DecayTimelineStage {
  stage_name: string;
  date_range: string;
  description: string;
  key_metrics: PeriodMetrics;
  system_judgement: string;
}

export interface MaterialSummary {
  material_id: string;
  material_name: string;
  platform: string;
  creative_type: string;
  target_audience: string;
  product_type: string;
  launch_date: string | null;
  total_cost_30d: number;
  total_cost_7d: number;
  current_ctr: number;
  current_cvr: number;
  current_cpa: number;
  current_conversions: number;
  last_7d_cost: number;
  last_7d_ctr: number;
  last_7d_cvr: number;
  last_7d_cpa: number;
  last_7d_conversions: number;
  baseline_period: PeriodInfo;
  recent_period: PeriodInfo;
  baseline_metrics: PeriodMetrics;
  recent_metrics: PeriodMetrics;
  change_rates: ChangeRates;
  decay_start_date: string | null;
  alert_trigger_date: string | null;
  trend_summary: string;
  trend_30d: Trend30D;
  decay_timeline: DecayTimelineStage[];
  daily_data?: PerformanceRecord[];
  risk_level: RiskLevel;
  risk_status: RiskStatus;
  decay_reason: string;
  suggestion: string;
  evidence: Record<string, number | string>;
}

export interface PerformanceRecord {
  date: string;
  material_id: string;
  material_name: string;
  cost: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  conversions: number | null;
  cvr: number | null;
  cpa: number | null;
  baseline_ctr: number;
  baseline_cvr: number;
  baseline_cpa: number;
  risk_level: RiskLevel;
  risk_status: RiskStatus;
  days_since_launch: number;
}

export interface Alert {
  alert_id: string;
  material_id: string;
  material_name: string;
  risk_status: RiskStatus;
  risk_level: RiskLevel;
  title: string;
  summary: string;
  evidence: Record<string, number | string>;
  suggestion: string;
  recommended_actions: RecommendedAction[];
  notification_channels: string[];
  status: string;
  created_at: string;
}

export interface RecommendedAction {
  type: ActionType;
  label: string;
  risk: string;
}

export type ActionType =
  | "observe"
  | "lower_budget"
  | "pause_material"
  | "replace_material"
  | "start_ab_test"
  | "check_landing_page"
  | "check_tracking"
  | "adjust_audience";

export interface NotificationDraft {
  title: string;
  body: string;
}

export type AIAgentStepStatus = "pending" | "loading" | "success" | "failed";

export interface AIAgentStep {
  step: string;
  label: string;
  status: AIAgentStepStatus;
  detail?: string | null;
}

export interface AIAnalysisContent {
  summary: string;
  abnormal_metrics: string[];
  possible_reasons: string[];
  recommended_actions: RecommendedAction[];
  notification_draft: NotificationDraft;
  human_confirmation_required: boolean;
  risk_warning: string;
}

export interface AIAnalysisResponse {
  material_id: string;
  source: "llm" | "fallback" | "none";
  provider: "deepseek" | "openai-compatible" | "local-template" | "none";
  model: string;
  duration_ms: number;
  api_called: boolean;
  fallback_used: boolean;
  agent_steps: AIAgentStep[];
  analysis?: AIAnalysisContent | null;
  generated_at?: string | null;
  error_code?: string | null;
  message?: string | null;
  error?: string | null;
}

export interface ActionRecord {
  action_id: string;
  alert_id?: string | null;
  material_id: string;
  material_name?: string;
  risk_status?: RiskStatus | null;
  source?: string;
  original_action_type?: ActionType | null;
  original_action_label?: string;
  original_suggestion?: string;
  final_action_type?: ActionType | null;
  final_action_label?: string;
  adjustment_value?: string;
  observe_hours?: number;
  reason: string;
  confirmation_required: boolean;
  status: "pending_confirmation" | "edited_pending" | "executed_in_demo" | "observing" | "dismissed" | "confirmed" | "rejected";
  created_at: string;
  updated_at?: string | null;
  confirmed_at?: string | null;
  operator?: string | null;
  decision_note?: string;
  dismiss_reason?: string;
  action_type?: ActionType;
  proposed_change?: string;
}

export interface ActionCreateResponse {
  created: boolean;
  duplicated: boolean;
  message: string;
  action?: ActionRecord | null;
  existing_action?: ActionRecord | null;
}

export interface NotificationRecord {
  notification_id: string;
  alert_id: string;
  material_id: string;
  title: string;
  message: string;
  channels: string[];
  delivery_status: Record<string, string>;
  created_at: string;
}

export interface AISettingsPublic {
  base_url: string;
  api_key_masked: string;
  model: string;
  timeout: number;
  status: SettingStatus;
  last_test_error?: string | null;
}

export interface AISettingsStatus {
  configured: boolean;
  tested: boolean;
  provider: "deepseek" | "openai-compatible" | "none";
  base_url: string;
  model: string;
  masked_api_key: string;
  last_test_status: "success" | "failed" | "unconfigured" | "untested";
  last_test_time?: string | null;
}

export interface AISettingsUpdate {
  base_url: string;
  api_key: string;
  model: string;
  timeout: number;
}

export type SettingStatus = "unconfigured" | "configured" | "test_success" | "test_failed";

export interface TestResult {
  success: boolean;
  status: "test_success" | "test_failed";
  message: string;
}

export interface NotificationSettingsPublic {
  in_app_enabled: boolean;
  smtp: {
    host: string;
    port: number;
    user: string;
    password_masked: string;
    from_email: string;
    use_tls: boolean;
    email_to: string;
    status: SettingStatus;
    last_test_error?: string | null;
  };
  webhook: {
    url: string;
    header_key: string;
    header_value_masked: string;
    secret_masked: string;
    status: SettingStatus;
    last_test_error?: string | null;
  };
}

export interface NotificationSettingsUpdate {
  smtp: {
    host: string;
    port: number;
    user: string;
    password: string;
    from_email: string;
    use_tls: boolean;
    email_to: string;
  };
  webhook: {
    url: string;
    header_key: string;
    header_value: string;
    secret: string;
  };
}

export interface NotificationPolicy {
  popup_severe_decay: boolean;
  popup_waste_risk: boolean;
  popup_suspected_decay: boolean;
  email_severe_decay: boolean;
  email_waste_risk: boolean;
  webhook_severe_decay: boolean;
  webhook_waste_risk: boolean;
  require_confirmation_before_external: boolean;
}

export interface NotificationPreview {
  alert_id: string;
  source: "llm" | "fallback";
  title: string;
  body: string;
}

export interface NotificationSendResponse {
  alert_id: string;
  results: Array<{
    channel: "in_app" | "email" | "webhook" | string;
    status: "sent" | "skipped" | "failed";
    reason?: string | null;
  }>;
}
