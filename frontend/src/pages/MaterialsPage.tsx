import { Activity, AlertTriangle, Bell, CheckCircle2, Coins, FileText, Filter, Layers, Search, Sparkles, Target, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { AgentStepsPanel, AIAnalysisPanel } from "../components/AIAnalysisPanel";
import { LoadingState } from "../components/LoadingState";
import { MetricCard } from "../components/MetricCard";
import { PageHeader } from "../components/PageHeader";
import { RiskBadge } from "../components/RiskBadge";
import { SectionCard } from "../components/SectionCard";
import { Sparkline } from "../components/Sparkline";
import { StatusBadge } from "../components/StatusBadge";
import { FALLBACK_AGENT_STEPS, LLM_AGENT_STEPS, runWithAgentProgress } from "../lib/aiAgent";
import { money, percent, riskStatusLabel } from "../lib/format";
import type { AIAgentStep, AIAnalysisResponse, AISettingsStatus, Alert, MaterialSummary, NotificationPreview } from "../types";

export function MaterialsPage() {
  const [materials, setMaterials] = useState<MaterialSummary[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [aiStatus, setAiStatus] = useState<AISettingsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [platform, setPlatform] = useState("");
  const [creativeType, setCreativeType] = useState("");
  const [onlyUnhandled, setOnlyUnhandled] = useState(false);
  const [onlyActive, setOnlyActive] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResponse | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<MaterialSummary | null>(null);
  const [agentSteps, setAgentSteps] = useState<AIAgentStep[]>([]);
  const [agentRunning, setAgentRunning] = useState(false);
  const [configPromptMaterial, setConfigPromptMaterial] = useState<MaterialSummary | null>(null);
  const [fallbackPrompt, setFallbackPrompt] = useState<{ material: MaterialSummary; reason: string } | null>(null);
  const [preview, setPreview] = useState<NotificationPreview | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([api.materials(), api.alerts(), api.aiStatus()])
      .then(([materialItems, alertItems, statusItem]) => {
        setMaterials(materialItems);
        setAlerts(alertItems);
        setAiStatus(statusItem);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const alertMaterialIds = new Set(alerts.map((alert) => alert.material_id));
    return materials.filter((item) => {
      const text = `${item.material_id}${item.material_name}${item.platform}${item.creative_type}${item.target_audience}`.toLowerCase();
      const keywordMatched = text.includes(keyword.trim().toLowerCase());
      const statusMatched = !status || item.risk_status === status;
      const platformMatched = !platform || item.platform === platform;
      const typeMatched = !creativeType || item.creative_type === creativeType;
      const unhandledMatched = !onlyUnhandled || alertMaterialIds.has(item.material_id);
      const activeMatched = !onlyActive || activeDays(item) > 0;
      return keywordMatched && statusMatched && platformMatched && typeMatched && unhandledMatched && activeMatched;
    });
  }, [materials, alerts, keyword, status, platform, creativeType, onlyUnhandled, onlyActive]);

  if (loading) return <LoadingState label="正在加载素材列表" />;

  const alertByMaterialId = new Map(alerts.map((alert) => [alert.material_id, alert]));
  const platformOptions = Array.from(new Set(materials.map((item) => item.platform))).sort();
  const creativeTypeOptions = Array.from(new Set(materials.map((item) => item.creative_type))).sort();
  const activeMaterialCount = materials.filter((item) => activeDays(item) > 0).length;
  const todayCost = materials.reduce((sum, item) => sum + (item.trend_30d.cost[item.trend_30d.cost.length - 1] ?? 0), 0);
  const countByStatus = (riskStatus: string) => materials.filter((item) => item.risk_status === riskStatus).length;

  const generateAi = async (item: MaterialSummary, allowFallback = false) => {
    setMessage("");
    setPreview(null);
    setFallbackPrompt(null);
    if (!allowFallback && !aiStatus?.tested) {
      setConfigPromptMaterial(item);
      return;
    }
    setActiveMaterial(item);
    setAgentRunning(true);
    try {
      const result = await runWithAgentProgress(
        allowFallback ? FALLBACK_AGENT_STEPS : LLM_AGENT_STEPS,
        setAgentSteps,
        api.analyzeMaterial(item.material_id, { allowFallback }),
        allowFallback ? 1500 : 2200
      );
      if (result.source === "none") {
        if (result.error_code === "AI_CALL_FAILED") {
          setFallbackPrompt({ material: item, reason: result.error ?? result.message ?? "AI API 调用失败" });
          setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
        } else {
          setConfigPromptMaterial(item);
          setMessage("当前未配置 AI API，无法生成真实 AI 分析。");
        }
        return;
      }
      setAiResult(result);
      setMessage(result.source === "llm" ? `${item.material_name} 已通过真实 LLM API 生成分析。` : `${item.material_name} 已生成本地规则模板预览。`);
    } catch (error) {
      setFallbackPrompt({ material: item, reason: error instanceof Error ? error.message : "AI API 调用失败" });
      setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
    } finally {
      setAgentRunning(false);
    }
  };

  const previewNotification = async (item: MaterialSummary) => {
    setMessage("");
    setAiResult(null);
    const alert = alertByMaterialId.get(item.material_id);
    if (!alert) {
      setPreview(null);
      setMessage("当前素材暂无未处理预警，暂不能生成通知预览。");
      return;
    }
    const result = await api.previewNotification(alert.alert_id);
    setPreview(result);
    setMessage(`${item.material_name} 已生成通知预览。`);
  };

  return (
    <div className="space-y-5">
      {configPromptMaterial && (
        <div className="fixed inset-0 z-40 flex items-start justify-center bg-slate-900/25 px-4 py-10">
          <section className="w-full max-w-lg rounded-lg border border-line bg-white p-5 shadow-panel">
            <h2 className="text-lg font-semibold text-ink">需要先配置 AI API</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              当前未配置 AI API，无法生成真实 AI 分析。请前往设置中心配置 DeepSeek / OpenAI-compatible API。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">去配置 AI</Link>
              <button onClick={() => { const item = configPromptMaterial; setConfigPromptMaterial(null); generateAi(item, true); }} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">使用本地模板预览</button>
              <button onClick={() => setConfigPromptMaterial(null)} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">稍后再说</button>
            </div>
          </section>
        </div>
      )}

      <PageHeader
        eyebrow="Material Monitoring"
        title="素材监控中心"
        description="基于近 30 天投放趋势，识别素材衰退、空耗、转化异常与冷启动状态。"
        icon={Layers}
        meta={
          <>
            <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-xs font-semibold text-slate-600">30 天连续监控</span>
            <StatusBadge status={aiStatus?.tested ? "test_success" : "unconfigured"} label={aiStatus?.tested ? "LLM API 已就绪" : "AI 待配置"} />
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-7">
        <MetricCard label="素材总数" value={materials.length} hint="覆盖 M001-M010" icon={Layers} tone="brand" />
        <MetricCard label="活跃素材" value={activeMaterialCount} hint="有实际投放数据" icon={Activity} tone="blue" />
        <MetricCard label="严重衰退" value={countByStatus("severe_decay")} hint="优先诊断素材疲劳" icon={AlertTriangle} tone="risk" />
        <MetricCard label="空耗风险" value={countByStatus("waste_risk")} hint="关注消耗与转化断层" icon={Target} tone="warning" />
        <MetricCard label="转化异常" value={countByStatus("conversion_anomaly")} hint="检查落地页/回传" icon={TrendingUp} tone="purple" />
        <MetricCard label="今日消耗" value={money(todayCost)} hint="素材池最新日期合计" icon={Coins} tone="brand" />
        <MetricCard label="待处理预警" value={alerts.length} hint="预警中心未关闭项" icon={Bell} tone="warning" />
      </div>

      <SectionCard title="筛选与检索" description="按风险、平台、创意类型和处理状态快速收敛素材池。" icon={Filter}>
        <div className="grid gap-3 lg:grid-cols-[1.3fr_0.8fr_0.8fr_0.8fr_auto_auto] lg:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索素材、平台或类型"
              className="h-10 w-full rounded-lg border border-line bg-field pl-9 pr-3 text-sm focus-ring"
            />
          </label>
          <label className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="h-10 w-full appearance-none rounded-lg border border-line bg-field pl-9 pr-8 text-sm focus-ring"
            >
              <option value="">全部风险状态</option>
              <option value="waste_risk">空耗风险</option>
              <option value="severe_decay">严重衰退</option>
              <option value="conversion_anomaly">转化异常</option>
              <option value="cold_start">冷启动</option>
              <option value="insufficient_exposure">曝光不足</option>
              <option value="normal">正常</option>
              <option value="recovered">已恢复</option>
            </select>
          </label>
          <select value={platform} onChange={(event) => setPlatform(event.target.value)} className="input">
            <option value="">全部平台</option>
            {platformOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <select value={creativeType} onChange={(event) => setCreativeType(event.target.value)} className="input">
            <option value="">全部创意类型</option>
            {creativeTypeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <Toggle checked={onlyUnhandled} label="只看未处理" onChange={setOnlyUnhandled} />
          <Toggle checked={onlyActive} label="只看活跃" onChange={setOnlyActive} />
        </div>
      </SectionCard>

      {(message || agentSteps.length > 0 || aiResult || preview || fallbackPrompt) && (
        <section className="rounded-lg border border-line bg-white p-4 shadow-panel">
          {message && <p className="text-sm font-semibold text-ink">{message}</p>}
          {fallbackPrompt && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
              <p className="font-semibold">AI API 调用失败，是否使用本地规则模板生成预览？</p>
              <p className="mt-1">{fallbackPrompt.reason}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => generateAi(fallbackPrompt.material, true)} className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">使用本地模板预览</button>
                <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink focus-ring">检查 AI 配置</Link>
              </div>
            </div>
          )}
          {agentSteps.length > 0 && <div className="mt-3"><AgentStepsPanel materialName={activeMaterial?.material_name} steps={agentSteps} running={agentRunning} /></div>}
          {aiResult && <div className="mt-3"><AIAnalysisPanel result={aiResult} compact /></div>}
          {preview && (
            <div className="mt-3 rounded-lg bg-field p-3">
              <p className="text-sm font-semibold text-ink">{preview.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-700">{preview.body}</p>
            </div>
          )}
        </section>
      )}

      <SectionCard
        title="30 天趋势监控表"
        description={`当前筛选结果 ${filtered.length} 条。趋势图保持固定宽度，冷启动素材不会将 null 绘制为 0。`}
        icon={TrendingUp}
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
        <table className="min-w-[1540px] divide-y divide-line text-sm">
          <thead className="table-head sticky top-0 z-[1]">
            <tr>
              <th className="w-[260px] px-4 py-3">素材信息</th>
              <th className="w-[150px] px-4 py-3">平台 / 类型</th>
              <th className="w-[110px] px-4 py-3 text-right">近 30 日消耗</th>
              <th className="w-[110px] px-4 py-3 text-right">近 7 日消耗</th>
              <th className="w-[170px] px-4 py-3">CTR 趋势</th>
              <th className="w-[170px] px-4 py-3">CVR 趋势</th>
              <th className="w-[170px] px-4 py-3">CPA 趋势</th>
              <th className="w-[170px] px-4 py-3">转化趋势</th>
              <th className="w-[140px] px-4 py-3">风险状态</th>
              <th className="w-[120px] px-4 py-3">AI 状态</th>
              <th className="w-[150px] px-4 py-3">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.map((item) => (
              <tr key={item.material_id} className="table-row align-middle">
                <td className="px-4 py-3">
                  <Link to={`/materials/${item.material_id}`} className="font-semibold text-ink hover:text-brand">
                    {item.material_name}
                  </Link>
                  <p className="mt-1 text-xs font-semibold text-slate-500">{item.material_id}</p>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">{item.target_audience}</p>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  <p className="font-medium text-ink">{item.platform}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.creative_type}</p>
                </td>
                <td className="px-4 py-3 text-right font-medium">{money(item.total_cost_30d)}</td>
                <td className="px-4 py-3 text-right font-medium">{money(item.total_cost_7d)}</td>
                <td className="px-4 py-3">
                  <TrendCell value={percent(item.current_ctr)} sparkline={<Sparkline dates={item.trend_30d.dates} values={toPercentSeries(item.trend_30d.ctr)} formatter={(value) => `${value.toFixed(2)}%`} />} />
                </td>
                <td className="px-4 py-3">
                  <TrendCell value={percent(item.current_cvr)} sparkline={<Sparkline dates={item.trend_30d.dates} values={toPercentSeries(item.trend_30d.cvr)} color="#2563eb" formatter={(value) => `${value.toFixed(2)}%`} />} />
                </td>
                <td className="px-4 py-3">
                  <TrendCell value={money(item.current_cpa)} sparkline={<Sparkline dates={item.trend_30d.dates} values={item.trend_30d.cpa} color="#b45309" formatter={(value) => money(value)} />} />
                </td>
                <td className="px-4 py-3">
                  <TrendCell value={`${item.current_conversions} 个`} sparkline={<Sparkline dates={item.trend_30d.dates} values={item.trend_30d.conversions} color="#7c3aed" formatter={(value) => `${Math.round(value)} 个`} />} />
                </td>
                <td className="px-4 py-3">
                  <RiskBadge status={item.risk_status} />
                  {item.risk_status === "cold_start" && (
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      投放 {activeDays(item)} 天 / 样本不足 / 冷启动观察
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={aiStatus?.tested ? "test_success" : "unconfigured"} label={aiStatus?.tested ? "LLM 就绪" : "待配置"} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex w-36 flex-col gap-2">
                    <Link to={`/materials/${item.material_id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2 text-xs font-semibold text-ink hover:border-brand hover:text-brand focus-ring">
                      <FileText size={14} aria-hidden="true" />
                      查看 30 天详情
                    </Link>
                    <button onClick={() => generateAi(item)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2 text-xs font-semibold text-ink hover:border-brand hover:text-brand focus-ring">
                      <Sparkles size={14} aria-hidden="true" />
                      {aiStatus?.tested ? "生成 AI 分析" : "配置 AI 后生成"}
                    </button>
                    <button onClick={() => previewNotification(item)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2 text-xs font-semibold text-ink hover:border-brand hover:text-brand focus-ring">
                      <Bell size={14} aria-hidden="true" />
                      预览通知
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </SectionCard>
    </div>
  );
}

function toPercentSeries(values: Array<number | null>) {
  return values.map((value) => (typeof value === "number" ? value * 100 : null));
}

function activeDays(item: MaterialSummary) {
  const evidenceDays = Number(item.evidence.active_days ?? 0);
  if (Number.isFinite(evidenceDays) && evidenceDays > 0) return evidenceDays;
  return item.trend_30d.cost.filter((value) => typeof value === "number").length;
}

function TrendCell({ value, sparkline }: { value: string; sparkline: ReactNode }) {
  return (
    <div className="flex w-40 items-center gap-2">
      <div className="w-12 shrink-0">
        <p className="mt-1 font-semibold text-ink">{value}</p>
      </div>
      {sparkline}
    </div>
  );
}

function Toggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition focus-ring ${
        checked ? "border-brand bg-teal-50 text-brand" : "border-line bg-white text-slate-600 hover:border-brand/40 hover:text-brand"
      }`}
    >
      <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${checked ? "border-brand bg-brand text-white" : "border-slate-300 bg-white"}`}>
        {checked && <CheckCircle2 size={12} aria-hidden="true" />}
      </span>
      {label}
    </button>
  );
}
