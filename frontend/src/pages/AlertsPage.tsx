import { AlertTriangle, BellRing, Bot, CheckCircle2, Clock3, Eye, Mail, RefreshCw, Send, ShieldAlert, Webhook, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { ActionConfirmCard } from "../components/ActionConfirmCard";
import { AgentStepsPanel, AIAnalysisPanel } from "../components/AIAnalysisPanel";
import { LoadingState } from "../components/LoadingState";
import { MetricCard } from "../components/MetricCard";
import { PageHeader } from "../components/PageHeader";
import { PriorityBadge, RiskBadge } from "../components/RiskBadge";
import { SectionCard } from "../components/SectionCard";
import { StatusBadge } from "../components/StatusBadge";
import { FALLBACK_AGENT_STEPS, LLM_AGENT_STEPS, runWithAgentProgress } from "../lib/aiAgent";
import { actionTypeLabel, analysisSourceLabel, money, riskStatusLabel } from "../lib/format";
import type { AIAgentStep, AISettingsStatus, Alert, AIAnalysisResponse, NotificationPreview, NotificationRecord, RecommendedAction } from "../types";

export function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [aiStatus, setAiStatus] = useState<AISettingsStatus | null>(null);
  const [analysisMap, setAnalysisMap] = useState<Record<string, AIAnalysisResponse>>({});
  const [previewMap, setPreviewMap] = useState<Record<string, NotificationPreview>>({});
  const [agentSteps, setAgentSteps] = useState<AIAgentStep[]>([]);
  const [agentRunning, setAgentRunning] = useState(false);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [configPromptAlert, setConfigPromptAlert] = useState<Alert | null>(null);
  const [fallbackPrompt, setFallbackPrompt] = useState<{ alert: Alert; reason: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = async () => {
    const [alertItems, notificationItems, statusItem] = await Promise.all([api.alerts(), api.notifications(), api.aiStatus()]);
    setAlerts(alertItems);
    setNotifications(notificationItems);
    setAiStatus(statusItem);
  };

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  const regenerate = async () => {
    setLoading(true);
    const alertItems = await api.regenerateAlerts();
    const notificationItems = await api.notifications();
    setAlerts(alertItems);
    setNotifications(notificationItems);
    setAnalysisMap({});
    setPreviewMap({});
    setLoading(false);
    setMessage("已重新扫描素材风险。");
  };

  const generateAnalysis = async (alert: Alert, allowFallback = false) => {
    setFallbackPrompt(null);
    if (!allowFallback && !aiStatus?.tested) {
      setConfigPromptAlert(alert);
      return;
    }
    setActiveAlert(alert);
    setAgentRunning(true);
    try {
      const analysis = await runWithAgentProgress(
        allowFallback ? FALLBACK_AGENT_STEPS : LLM_AGENT_STEPS,
        setAgentSteps,
        api.analyzeMaterial(alert.material_id, { allowFallback }),
        allowFallback ? 1500 : 2200
      );
      if (analysis.source === "none") {
        if (analysis.error_code === "AI_CALL_FAILED") {
          setFallbackPrompt({ alert, reason: analysis.error ?? analysis.message ?? "AI API 调用失败" });
          setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
        } else {
          setConfigPromptAlert(alert);
          setMessage("当前未配置 AI API，无法生成真实 AI 分析。");
        }
        return;
      }
      setAnalysisMap((prev) => ({ ...prev, [alert.alert_id]: analysis }));
      setMessage(analysis.source === "llm" ? "已通过真实 LLM API 生成分析。" : "已生成本地规则模板预览。");
    } catch (error) {
      setFallbackPrompt({ alert, reason: error instanceof Error ? error.message : "AI API 调用失败" });
      setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
    } finally {
      setAgentRunning(false);
    }
  };

  const previewNotification = async (alert: Alert) => {
    const preview = await api.previewNotification(alert.alert_id);
    setPreviewMap((prev) => ({ ...prev, [alert.alert_id]: preview }));
    setMessage("已生成通知预览。");
  };

  const sendNotification = async (alert: Alert, channel: "in_app" | "email" | "webhook") => {
    const response = await api.sendNotification(alert.alert_id, [channel]);
    const result = response.results[0];
    await load();
    if (result.status === "sent") {
      setMessage(`${channelLabel[channel]}已发送。`);
      return;
    }
    if (channel === "email" && result.status === "skipped") {
      setMessage("邮件通知未配置，请先前往设置中心配置 SMTP。");
      return;
    }
    if (channel === "webhook" && result.status === "skipped") {
      setMessage("Webhook 未配置，请先前往设置中心配置 Webhook URL。");
      return;
    }
    setMessage(result.reason ?? `${channelLabel[channel]}发送失败。`);
  };

  const createAction = async (alert: Alert, action: RecommendedAction) => {
    const created = await api.createAction({
      alert_id: alert.alert_id,
      material_id: alert.material_id,
      action_type: action.type,
      proposed_change: action.label,
      reason: alert.summary
    });
    if (created.duplicated) {
      setMessage("该动作已在确认队列中，请先处理已有动作。");
      return;
    }
    setMessage(`已创建动作 ${created.action?.action_id ?? ""}，请到动作确认页处理。`);
  };

  if (loading) return <LoadingState label="正在加载预警中心" />;
  const today = new Date().toISOString().slice(0, 10);
  const unresolvedCount = alerts.filter((alert) => !["handled", "resolved", "closed"].includes(alert.status)).length;
  const observingCount = alerts.filter((alert) => alert.status === "observing" || alert.status === "observe").length;
  const handledCount = alerts.filter((alert) => ["handled", "resolved", "closed"].includes(alert.status)).length;
  const p0Count = alerts.filter((alert) => alert.risk_level === "critical").length;
  const todayNewCount = alerts.filter((alert) => alert.created_at?.slice(0, 10) === today).length;

  return (
    <div className="space-y-5">
      {configPromptAlert && (
        <div className="fixed inset-0 z-40 flex items-start justify-center bg-slate-900/25 px-4 py-10">
          <section className="w-full max-w-lg rounded-lg border border-line bg-white p-5 shadow-panel">
            <h2 className="text-lg font-semibold text-ink">需要先配置 AI API</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              当前未配置 AI API，无法生成真实 AI 分析。请前往设置中心配置 DeepSeek / OpenAI-compatible API。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">去配置 AI</Link>
              <button onClick={() => { const alert = configPromptAlert; setConfigPromptAlert(null); generateAnalysis(alert, true); }} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">使用本地模板预览</button>
              <button onClick={() => setConfigPromptAlert(null)} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">稍后再说</button>
            </div>
          </section>
        </div>
      )}

      <PageHeader
        eyebrow="Alert Operations"
        title="预警中心"
        description="集中管理严重衰退、空耗风险、转化异常等告警，并进入 AI 分析、通知发送和人工动作确认。"
        icon={BellRing}
        actions={
          <button onClick={regenerate} className="btn-secondary">
            <RefreshCw size={17} aria-hidden="true" />
            重新扫描
          </button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard label="未处理" value={unresolvedCount} hint="需要优化师跟进" icon={AlertTriangle} tone="warning" />
        <MetricCard label="观察中" value={observingCount} hint="进入持续跟踪" icon={Clock3} tone="blue" />
        <MetricCard label="已处理" value={handledCount} hint="完成确认或关闭" icon={CheckCircle2} tone="good" />
        <MetricCard label="P0 高风险" value={p0Count} hint="优先外部通知" icon={ShieldAlert} tone="risk" />
        <MetricCard label="今日新增" value={todayNewCount || alerts.length} hint="本轮扫描新增预警" icon={BellRing} tone="brand" />
      </div>

      {message && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {fallbackPrompt && (
        <section className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
          <p className="font-semibold">AI API 调用失败，是否使用本地规则模板生成预览？</p>
          <p className="mt-1">{fallbackPrompt.reason}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => generateAnalysis(fallbackPrompt.alert, true)} className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">使用本地模板预览</button>
            <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink focus-ring">检查 AI 配置</Link>
          </div>
        </section>
      )}
      {agentSteps.length > 0 && <AgentStepsPanel materialName={activeAlert?.material_name} steps={agentSteps} running={agentRunning} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_0.78fr]">
        <section className="space-y-4">
          {alerts.map((alert) => {
            const analysis = analysisMap[alert.alert_id];
            const preview = previewMap[alert.alert_id];
            return (
              <article key={alert.alert_id} className="surface-card overflow-hidden">
                <div className={`h-1.5 ${alert.risk_level === "critical" ? "bg-red-500" : alert.risk_level === "high" ? "bg-orange-400" : alert.risk_level === "medium" ? "bg-amber-400" : "bg-sky-400"}`} />
                <div className="p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge status={alert.risk_status} />
                      <PriorityBadge level={alert.risk_level} />
                      <StatusBadge status={alert.status || "unconfigured"} label={alert.status || "未处理"} />
                    </div>
                    <h2 className="mt-3 text-lg font-semibold text-ink">{alert.title}</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{alert.summary}</p>
                  </div>
                  <Link
                    to={`/materials/${alert.material_id}`}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-field px-3 text-sm font-semibold text-ink hover:text-brand focus-ring"
                  >
                    <Eye size={16} aria-hidden="true" />
                    查看详情
                  </Link>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <Evidence label="状态" value={riskStatusLabel[alert.risk_status]} />
                  <Evidence label="最近 7 天消耗" value={money(Number(alert.evidence.last_7d_cost ?? 0))} />
                  <Evidence label="最近 7 天 CPA" value={money(Number(alert.evidence.last_7d_cpa ?? 0))} />
                </div>

                <div className="mt-4 grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
                  <p className="rounded-xl border border-line bg-field p-3 text-sm leading-6 text-ink">{alert.suggestion}</p>
                  <div className="rounded-xl border border-line bg-white p-3">
                    <p className="text-xs font-semibold text-slate-500">通知状态</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {alert.notification_channels.map((channel) => (
                        <Channel key={channel} icon={channelIcon[channel] ?? Send} label={`${channelName(channel)} 可用`} />
                      ))}
                    </div>
                  </div>
                </div>

                {analysis && (
                  <div className="mt-4">
                    <AIAnalysisPanel result={analysis} compact />
                  </div>
                )}

                {preview && (
                  <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50 p-3">
                    <p className="text-sm font-semibold text-ink">{preview.title}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-700">{preview.body}</p>
                    <p className="mt-2 text-xs font-semibold text-brand">{analysisSourceLabel(preview.source)}</p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => generateAnalysis(alert)} className="btn-secondary"><Bot size={16} />{aiStatus?.tested ? "生成 AI 分析" : "配置 AI 后生成"}</button>
                  <button onClick={() => previewNotification(alert)} className="btn-secondary"><Eye size={16} />预览通知</button>
                  <button onClick={() => sendNotification(alert, "in_app")} className="btn-secondary"><BellRing size={16} />发送站内通知</button>
                  <button onClick={() => sendNotification(alert, "email")} className="btn-secondary"><Mail size={16} />发送邮件通知</button>
                  <button onClick={() => sendNotification(alert, "webhook")} className="btn-secondary"><Webhook size={16} />发送 Webhook</button>
                </div>

                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-sm font-semibold text-amber-900">确认处理动作</p>
                  <p className="mt-1 text-xs leading-5 text-amber-900">该动作会影响客户投放结果，系统仅记录优化师确认，不会自动执行广告操作。</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {alert.recommended_actions.map((action) => (
                      <ActionConfirmCard
                        key={action.type}
                        action={{ ...action, label: actionTypeLabel[action.type] ?? action.label }}
                        onConfirm={() => createAction(alert, action)}
                      />
                    ))}
                  </div>
                </div>
                </div>
              </article>
            );
          })}
        </section>

        <SectionCard title="通知记录" description="站内、邮件、Webhook 的发送结果会沉淀在这里。" icon={BellRing}>
          <div className="space-y-3">
            {notifications.map((item) => (
              <div key={item.notification_id} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{item.message}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {item.channels.map((channel) => (
                    <Channel key={channel} icon={channelIcon[channel] ?? Send} label={`${channelName(channel)}：${item.delivery_status[channel] ?? "recorded"}`} />
                  ))}
                </div>
              </div>
            ))}
            {notifications.length === 0 && <p className="text-sm text-slate-500">暂无通知记录。</p>}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

const channelLabel = {
  in_app: "站内通知",
  email: "邮件通知",
  webhook: "Webhook"
};

const channelIcon: Record<string, LucideIcon> = {
  in_app: BellRing,
  email: Mail,
  webhook: Webhook
};

function channelName(channel: string) {
  if (channel === "in_app") return "站内";
  if (channel === "email") return "邮件";
  if (channel === "webhook") return "Webhook";
  return channel;
}

function Evidence({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-field p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function Channel({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full border border-line px-2 text-slate-600">
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}
