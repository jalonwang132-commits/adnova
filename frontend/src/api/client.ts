import type {
  ActionRecord,
  ActionCreateResponse,
  AIAnalysisResponse,
  AISettingsPublic,
  AISettingsStatus,
  AISettingsUpdate,
  Alert,
  DashboardSummary,
  DashboardTrends,
  MaterialSummary,
  NotificationPolicy,
  NotificationPreview,
  NotificationRecord,
  NotificationSendResponse,
  NotificationSettingsPublic,
  NotificationSettingsUpdate,
  PerformanceRecord,
  TestResult
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${await response.text()}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string }>("/health"),
  dashboard: () => request<DashboardSummary>("/dashboard/summary"),
  dashboardTrends: (days = 30) => request<DashboardTrends>(`/dashboard/trends?days=${days}`),
  materials: (params?: { risk_status?: string; platform?: string; creative_type?: string }) => {
    const query = new URLSearchParams();
    if (params?.risk_status) query.set("risk_status", params.risk_status);
    if (params?.platform) query.set("platform", params.platform);
    if (params?.creative_type) query.set("creative_type", params.creative_type);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request<MaterialSummary[]>(`/materials${suffix}`);
  },
  material: (id: string) => request<MaterialSummary>(`/materials/${id}`),
  trend: (id: string) => request<PerformanceRecord[]>(`/materials/${id}/trend`),
  alerts: () => request<Alert[]>("/alerts"),
  regenerateAlerts: () => request<Alert[]>("/alerts/regenerate", { method: "POST" }),
  notifications: () => request<NotificationRecord[]>("/notifications"),
  analyzeMaterial: (id: string, options?: { allowFallback?: boolean }) =>
    request<AIAnalysisResponse>(`/ai/analyze/${id}${options?.allowFallback ? "?allow_fallback=true" : ""}`, { method: "POST" }),
  actions: () => request<ActionRecord[]>("/actions"),
  materialActions: (id: string) => request<ActionRecord[]>(`/materials/${id}/actions`),
  createAction: (payload: {
    alert_id?: string;
    material_id: string;
    action_type: string;
    proposed_change: string;
    reason: string;
  }) =>
    request<ActionCreateResponse>("/actions/create", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateActionPlan: (payload: {
    action_id: string;
    final_action_type: string;
    adjustment_value: string;
    observe_hours: number;
    decision_note: string;
    operator?: string;
  }) =>
    request<ActionRecord>("/actions/update-plan", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  confirmAction: (payload: {
    action_id: string;
    final_action_type?: string;
    adjustment_value?: string;
    observe_hours?: number;
    decision_note?: string;
    operator?: string;
  }) =>
    request<ActionRecord>("/actions/confirm", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  dismissAction: (payload: { action_id: string; dismiss_reason: string; operator?: string }) =>
    request<ActionRecord>("/actions/dismiss", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  observeAction: (payload: { action_id: string; observe_hours: number; decision_note: string; operator?: string }) =>
    request<ActionRecord>("/actions/observe", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  aiSettings: () => request<AISettingsPublic>("/settings/ai"),
  aiStatus: () => request<AISettingsStatus>("/settings/ai/status"),
  saveAiSettings: (payload: AISettingsUpdate) =>
    request<AISettingsPublic>("/settings/ai", { method: "POST", body: JSON.stringify(payload) }),
  testAiSettings: (payload: AISettingsUpdate) =>
    request<TestResult>("/settings/ai/test", { method: "POST", body: JSON.stringify(payload) }),
  notificationSettings: () => request<NotificationSettingsPublic>("/settings/notifications"),
  saveNotificationSettings: (payload: NotificationSettingsUpdate) =>
    request<NotificationSettingsPublic>("/settings/notifications", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  testEmail: () =>
    request<TestResult>("/settings/notifications/test-email", {
      method: "POST"
    }),
  testWebhook: () =>
    request<TestResult>("/settings/notifications/test-webhook", {
      method: "POST"
    }),
  notificationPolicy: () => request<NotificationPolicy>("/settings/notification-policy"),
  saveNotificationPolicy: (payload: NotificationPolicy) =>
    request<NotificationPolicy>("/settings/notification-policy", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  previewNotification: (alertId: string) =>
    request<NotificationPreview>(`/notifications/preview/${alertId}`, { method: "POST" }),
  sendNotification: (alertId: string, channels: Array<"in_app" | "email" | "webhook">) =>
    request<NotificationSendResponse>(`/notifications/send/${alertId}`, {
      method: "POST",
      body: JSON.stringify({ channels })
    })
};
