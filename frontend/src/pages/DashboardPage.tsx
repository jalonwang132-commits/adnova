import { AlertTriangle, BarChart3, Bell, Bot, Coins, Eye, Gauge, Layers, Send, Target, TrendingUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { LoadingState } from "../components/LoadingState";
import { MetricCard } from "../components/MetricCard";
import { PageHeader } from "../components/PageHeader";
import { PriorityBadge, RiskBadge, RiskLevelText } from "../components/RiskBadge";
import { SectionCard } from "../components/SectionCard";
import { compactDate, money, percent, riskStatusLabel } from "../lib/format";
import type { Alert, DashboardSummary, DashboardTrends, MaterialSummary, NotificationPreview, NotificationRecord } from "../types";

type DashboardTrendMetric = "total_cost" | "avg_cpa" | "abnormal_material_count" | "severe_decay_count";

const dashboardTrendOptions: Array<{ key: DashboardTrendMetric; label: string; color: string; formatter: (value: number) => string }> = [
  { key: "total_cost", label: "总消耗", color: "#0f766e", formatter: money },
  { key: "avg_cpa", label: "平均 CPA", color: "#b45309", formatter: money },
  { key: "abnormal_material_count", label: "异常素材数", color: "#2563eb", formatter: (value) => `${Math.round(value)} 条` },
  { key: "severe_decay_count", label: "严重衰退数", color: "#dc2626", formatter: (value) => `${Math.round(value)} 条` }
];

export function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [dashboardTrends, setDashboardTrends] = useState<DashboardTrends | null>(null);
  const [materials, setMaterials] = useState<MaterialSummary[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [popupAlert, setPopupAlert] = useState<Alert | null>(null);
  const [preview, setPreview] = useState<NotificationPreview | null>(null);
  const [message, setMessage] = useState("");
  const [trendMetric, setTrendMetric] = useState<DashboardTrendMetric>("total_cost");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.dashboard(),
      api.dashboardTrends(30),
      api.materials(),
      api.alerts(),
      api.notificationPolicy(),
      api.notifications()
    ])
      .then(([dashboard, trendItems, materialItems, alertItems, policy, notificationItems]) => {
        setSummary(dashboard);
        setDashboardTrends(trendItems);
        setMaterials(materialItems);
        setAlerts(alertItems);
        setNotifications(notificationItems);
        const dismissed = sessionStorage.getItem("adnova-dashboard-alert-dismissed") === "1";
        const candidate = alertItems.find((item) => {
          if (item.risk_status === "severe_decay") return policy.popup_severe_decay;
          if (item.risk_status === "waste_risk") return policy.popup_waste_risk;
          if (item.risk_status === "suspected_decay") return policy.popup_suspected_decay;
          return false;
        });
        if (!dismissed && candidate) setPopupAlert(candidate);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !summary || !dashboardTrends) return <LoadingState label="正在读取投放治理数据" />;

  const materialById = new Map(materials.map((material) => [material.material_id, material]));
  const selectedTrend = dashboardTrendOptions.find((item) => item.key === trendMetric) ?? dashboardTrendOptions[0];
  const dashboardTrendData = dashboardTrends.dates.map((date, index) => ({
    date,
    label: compactDate(date),
    value: dashboardTrends[trendMetric][index] ?? 0
  }));
  const riskData = Object.entries(summary.risk_distribution).map(([name, value]) => ({
    name: riskStatusLabel[name as keyof typeof riskStatusLabel] ?? name,
    value
  }));
  const highRiskAlerts = alerts.filter((alert) => ["critical", "high"].includes(alert.risk_level)).slice(0, 4);
  const todayTasks = alerts
    .map((alert) => ({ alert, material: materialById.get(alert.material_id), priority: priorityOf(alert) }))
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
    .slice(0, 6);
  const currentDate = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });

  const dismissPopup = () => {
    sessionStorage.setItem("adnova-dashboard-alert-dismissed", "1");
    setPopupAlert(null);
  };

  const previewNotification = async (alert: Alert) => {
    const result = await api.previewNotification(alert.alert_id);
    setPreview(result);
  };

  const sendNotification = async (alert: Alert) => {
    const result = await api.sendNotification(alert.alert_id, ["in_app"]);
    const first = result.results[0];
    setMessage(first.status === "sent" ? "站内通知已发送。" : first.reason ?? "通知发送失败。");
  };

  return (
    <div className="space-y-6">
      {popupAlert && (
        <div className="fixed inset-0 z-30 flex items-start justify-center bg-slate-900/30 px-4 py-8 backdrop-blur-sm">
          <section className="w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-white shadow-panel">
            <div className="border-b border-red-100 bg-red-50/80 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge status={popupAlert.risk_status} />
                    <PriorityBadge level={popupAlert.risk_level} />
                  </div>
                  <h2 className="mt-3 text-lg font-semibold text-ink">工作台预警：{popupAlert.material_name}</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{popupAlert.summary}</p>
                </div>
                <button onClick={dismissPopup} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white focus-ring" title="关闭">
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <Evidence label="当前消耗" value={money(Number(popupAlert.evidence.last_7d_cost ?? 0))} />
                <Evidence label="AI 分析状态" value={preview ? "已生成通知文案" : "待生成"} />
                <Evidence label="建议动作" value={popupAlert.recommended_actions[0]?.label ?? "继续观察"} />
              </div>
              {preview && (
                <div className="mt-4 rounded-xl border border-line bg-field p-3">
                  <p className="text-sm font-semibold text-ink">{preview.title}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{preview.body}</p>
                </div>
              )}
              {message && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Link to={`/materials/${popupAlert.material_id}`} className="btn-primary">
                  <Eye size={16} aria-hidden="true" />
                  查看详情
                </Link>
                <button onClick={dismissPopup} className="btn-secondary">稍后处理</button>
                <button onClick={() => previewNotification(popupAlert)} className="btn-secondary">预览通知</button>
                <button onClick={() => sendNotification(popupAlert)} className="btn-secondary">
                  <Send size={16} aria-hidden="true" />
                  发送通知
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      <PageHeader
        eyebrow="Optimizer Workspace"
        title="今日投放治理工作台"
        description="自动识别素材衰退、空耗与转化异常，辅助优化师优先处理高风险素材。"
        icon={Target}
        actions={
          <>
            <Link to="/alerts" className="btn-primary">
              <AlertTriangle size={17} aria-hidden="true" />
              处理预警
            </Link>
            <Link to="/materials" className="btn-secondary">
              <TrendingUp size={17} aria-hidden="true" />
              查看素材池
            </Link>
          </>
        }
        meta={
          <>
            <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-xs font-semibold text-slate-600">{currentDate}</span>
            <span className="inline-flex h-8 items-center rounded-full border border-red-100 bg-red-50 px-3 text-xs font-semibold text-red-700">待处理预警 {alerts.length}</span>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <MetricCard label="今日消耗" value={money(summary.today_cost)} hint="用于估算持续浪费风险" icon={Coins} tone="brand" />
        <MetricCard label="待处理预警" value={alerts.length} hint="需要优化师进入处置" icon={Bell} tone="warning" />
        <MetricCard label="严重衰退" value={summary.severe_decay_count} hint="优先检查素材疲劳" icon={AlertTriangle} tone="risk" />
        <MetricCard label="空耗风险" value={summary.waste_risk_count} hint="关注消耗和转化断层" icon={Target} tone="warning" />
        <MetricCard label="平均 CPA" value={money(summary.average_cpa)} hint="按今日消耗与转化聚合" icon={Gauge} tone="purple" />
        <MetricCard label="AI 分析已生成" value={notifications.length} hint="站内通知/文案记录数" icon={Bot} tone="blue" />
      </div>

      <SectionCard
        title="严重预警"
        description="优先处理高消耗、高风险且可能影响客户投放结果的素材。"
        icon={AlertTriangle}
        action={<Link to="/alerts" className="text-sm font-semibold text-brand focus-ring">查看全部</Link>}
      >
        <div className="grid gap-3 xl:grid-cols-2">
          {highRiskAlerts.map((alert) => {
            const material = materialById.get(alert.material_id);
            return (
              <article key={alert.alert_id} className="rounded-xl border border-line bg-white p-4 shadow-subtle transition hover:border-brand/30 hover:shadow-panel">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge status={alert.risk_status} />
                      <PriorityBadge level={alert.risk_level} />
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-ink">{alert.material_name}</h3>
                    <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{alert.summary}</p>
                  </div>
                  <RiskLevelText level={alert.risk_level} />
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <Evidence label="近 7 日消耗" value={money(Number(alert.evidence.last_7d_cost ?? material?.last_7d_cost ?? 0))} />
                  <Evidence label="CPA 变化" value={material ? percent(material.change_rates.cpa_change) : "-"} />
                  <Evidence label="建议动作" value={alert.recommended_actions[0]?.label ?? "继续观察"} />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to={`/materials/${alert.material_id}`} className="btn-soft">查看详情</Link>
                  <Link to={`/materials/${alert.material_id}`} className="btn-secondary">生成 AI 分析</Link>
                  <button onClick={() => previewNotification(alert)} className="btn-secondary">预览通知</button>
                </div>
              </article>
            );
          })}
        </div>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.85fr]">
        <SectionCard
          title="全素材近 30 天监控趋势"
          description="从素材池层面观察总消耗、平均 CPA、异常素材数和严重衰退素材数的连续变化。"
          icon={BarChart3}
          action={
            <div className="flex flex-wrap gap-2">
              {dashboardTrendOptions.map((option) => (
                <button
                  key={option.key}
                  onClick={() => setTrendMetric(option.key)}
                  className={`h-8 rounded-lg border px-3 text-xs font-semibold focus-ring ${
                    trendMetric === option.key ? "border-brand bg-teal-50 text-brand" : "border-line text-slate-600 hover:border-brand/40 hover:text-brand"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dashboardTrendData} margin={{ top: 10, right: 18, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value) => [selectedTrend.formatter(Number(value)), selectedTrend.label]}
                  labelFormatter={(_, payload) => `日期 ${payload?.[0]?.payload?.date ?? ""}`}
                  contentStyle={{ borderRadius: 10, borderColor: "#d9e2ec" }}
                />
                <Line type="monotone" dataKey="value" stroke={selectedTrend.color} strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="今日处理任务" description="按 P0/P1/P2 排序，先处理外溢成本最高的素材。" icon={Layers}>
          <div className="space-y-3">
            {todayTasks.map(({ alert, material, priority }) => (
              <Link key={alert.alert_id} to={`/materials/${alert.material_id}`} className="block rounded-xl border border-line bg-white p-3 shadow-subtle transition hover:border-brand/40 hover:bg-teal-50/50 focus-ring">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap gap-2">
                      <span className={`inline-flex h-6 items-center rounded-full px-2 text-[11px] font-bold ${priorityClass(priority)}`}>{priority}</span>
                      <RiskBadge status={alert.risk_status} />
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-ink">{alert.material_name}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{alert.summary}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-500">{material ? money(material.last_7d_cost) : "-"}</span>
                </div>
              </Link>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
        <SectionCard title="风险分布" description={`${materials.length} 条素材当前风险状态`} icon={Layers}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0f766e" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="最近操作记录" description="用于证明优化师确认后的治理闭环。" icon={Layers}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(summary.recent_actions ?? []).slice(0, 6).map((action) => (
              <div key={action.action_id} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
                <p className="text-sm font-semibold text-ink">{action.proposed_change}</p>
                <p className="mt-1 text-xs text-slate-500">{action.material_id} · {action.status}</p>
                <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">{action.reason}</p>
              </div>
            ))}
            {(!summary.recent_actions || summary.recent_actions.length === 0) && (
              <p className="text-sm text-slate-500">暂无操作记录，可从预警中心或素材详情确认处理动作。</p>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

function Evidence({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-field px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function priorityOf(alert: Alert) {
  if (alert.risk_level === "critical") return "P0";
  if (alert.risk_level === "high") return "P1";
  if (alert.risk_level === "medium") return "P2";
  return "P3";
}

function priorityRank(value: string) {
  return value === "P0" ? 0 : value === "P1" ? 1 : value === "P2" ? 2 : 3;
}

function priorityClass(value: string) {
  if (value === "P0") return "bg-red-600 text-white";
  if (value === "P1") return "bg-orange-100 text-orange-800";
  if (value === "P2") return "bg-amber-100 text-amber-800";
  return "bg-sky-100 text-sky-700";
}
