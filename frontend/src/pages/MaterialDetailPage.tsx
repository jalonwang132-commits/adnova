import { Activity, ArrowLeft, ClipboardPlus, Coins, Gauge, MousePointerClick, RefreshCcw, Sparkles, Target, TrendingDown, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
import { actionTypeLabel, compactDate, money, percent, providerLabel } from "../lib/format";
import type { ActionRecord, AIAgentStep, AIAnalysisResponse, AISettingsStatus, MaterialSummary, PerformanceRecord, RecommendedAction } from "../types";

type TrendMetricKey = "cost" | "ctr" | "cvr" | "cpa" | "conversions";

const trendMetricOptions: Array<{
  key: TrendMetricKey;
  label: string;
  color: string;
  formatter: (value: number) => string;
}> = [
  { key: "cost", label: "消耗", color: "#0f766e", formatter: money },
  { key: "ctr", label: "CTR", color: "#2563eb", formatter: (value) => `${value.toFixed(2)}%` },
  { key: "cvr", label: "CVR", color: "#7c3aed", formatter: (value) => `${value.toFixed(2)}%` },
  { key: "cpa", label: "CPA", color: "#b45309", formatter: money },
  { key: "conversions", label: "转化量", color: "#dc2626", formatter: (value) => `${Math.round(value)} 个` }
];

export function MaterialDetailPage() {
  const { id } = useParams();
  const [material, setMaterial] = useState<MaterialSummary | null>(null);
  const [trend, setTrend] = useState<PerformanceRecord[]>([]);
  const [insight, setInsight] = useState<AIAnalysisResponse | null>(null);
  const [aiStatus, setAiStatus] = useState<AISettingsStatus | null>(null);
  const [agentSteps, setAgentSteps] = useState<AIAgentStep[]>([]);
  const [agentRunning, setAgentRunning] = useState(false);
  const [configPromptOpen, setConfigPromptOpen] = useState(false);
  const [fallbackPrompt, setFallbackPrompt] = useState<string | null>(null);
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [message, setMessage] = useState("");
  const [selectedMetric, setSelectedMetric] = useState<TrendMetricKey>("cost");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.material(id), api.trend(id), api.materialActions(id), api.aiStatus()])
      .then(([materialItem, trendItems, actionItems, statusItem]) => {
        setMaterial(materialItem);
        setTrend(materialItem.daily_data?.length ? materialItem.daily_data : trendItems);
        setActions(actionItems);
        setAiStatus(statusItem);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const runAnalysis = async (allowFallback = false) => {
    if (!material) return;
    setMessage("");
    setFallbackPrompt(null);
    if (!allowFallback && !aiStatus?.tested) {
      setConfigPromptOpen(true);
      return;
    }
    setAgentRunning(true);
    const stepPlan = allowFallback ? FALLBACK_AGENT_STEPS : LLM_AGENT_STEPS;
    try {
      const result = await runWithAgentProgress(
        stepPlan,
        setAgentSteps,
        api.analyzeMaterial(material.material_id, { allowFallback }),
        allowFallback ? 1500 : 2200
      );
      if (result.source === "none") {
        if (result.error_code === "AI_CALL_FAILED") {
          setFallbackPrompt(result.error ?? result.message ?? "AI API 调用失败");
          setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
        } else {
          setConfigPromptOpen(true);
          setMessage("当前未配置 AI API，无法生成真实 AI 分析。");
        }
        return;
      }
      setInsight(result);
      setMessage(result.source === "llm" ? "已通过真实 LLM API 生成分析。" : "已生成本地规则模板预览。");
    } catch (error) {
      setFallbackPrompt(error instanceof Error ? error.message : "AI API 调用失败");
      setMessage("AI API 调用失败。你可以检查设置，或主动选择本地模板预览。");
    } finally {
      setAgentRunning(false);
    }
  };

  const createAction = async (action: RecommendedAction) => {
    if (!material) return;
    const created = await api.createAction({
      material_id: material.material_id,
      action_type: action.type,
      proposed_change: action.label,
      reason: material.decay_reason
    });
    setActions(await api.materialActions(material.material_id));
    if (created.duplicated) {
      setMessage("该动作已在确认队列中，请先处理已有动作。");
      return;
    }
    setMessage(`已创建动作 ${created.action?.action_id ?? ""}，请到动作确认页处理。`);
  };

  if (loading || !material || !aiStatus) return <LoadingState label="正在加载素材详情" />;

  const chartData = trend.map((record) => ({
    date: record.date,
    cost: record.cost,
    ctr: typeof record.ctr === "number" ? Number((record.ctr * 100).toFixed(2)) : null,
    cvr: typeof record.cvr === "number" ? Number((record.cvr * 100).toFixed(2)) : null,
    cpa: record.cpa,
    conversions: record.conversions
  }));
  const latestDate = trend[trend.length - 1]?.date;
  const selectedMetricConfig = trendMetricOptions.find((item) => item.key === selectedMetric) ?? trendMetricOptions[0];

  return (
    <div className="space-y-5">
      {configPromptOpen && (
        <div className="fixed inset-0 z-40 flex items-start justify-center bg-slate-900/25 px-4 py-10">
          <section className="w-full max-w-lg rounded-lg border border-line bg-white p-5 shadow-panel">
            <h2 className="text-lg font-semibold text-ink">需要先配置 AI API</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              当前未配置 AI API，无法生成真实 AI 分析。请前往设置中心配置 DeepSeek / OpenAI-compatible API。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">
                去配置 AI
              </Link>
              <button onClick={() => { setConfigPromptOpen(false); runAnalysis(true); }} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">
                使用本地模板预览
              </button>
              <button onClick={() => setConfigPromptOpen(false)} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand focus-ring">
                稍后再说
              </button>
            </div>
          </section>
        </div>
      )}

      <PageHeader
        eyebrow="Material Diagnosis"
        title={material.material_name}
        description="本页展示该素材 30 天完整投放曲线、衰退时间线、AI 分析建议和人工处理动作。"
        icon={Target}
        actions={
          <Link to="/materials" className="btn-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            返回素材列表
          </Link>
        }
        meta={
          <>
            <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-xs font-semibold text-slate-600">{material.material_id}</span>
            <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-xs font-semibold text-slate-600">{material.platform}</span>
            <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-xs font-semibold text-slate-600">{material.creative_type}</span>
            <RiskBadge status={material.risk_status} />
            <PriorityBadge level={material.risk_level} />
          </>
        }
      />

      <SectionCard title="素材信息" description="用于判断素材所属平台、创意类型、目标人群与当前处理优先级。" icon={Users}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <InfoTile label="素材 ID" value={material.material_id} />
          <InfoTile label="平台" value={material.platform} />
          <InfoTile label="创意类型" value={material.creative_type} />
          <InfoTile label="目标人群" value={material.target_audience} wide />
          <InfoTile label="处理优先级" value={material.risk_level === "critical" ? "P0 危急" : material.risk_level === "high" ? "P1 高风险" : "P2 观察"} />
        </div>
      </SectionCard>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <MetricCard label="近 30 日消耗" value={money(material.total_cost_30d)} hint="完整监控周期" icon={Coins} tone="brand" />
        <MetricCard label="近 7 日消耗" value={money(material.total_cost_7d)} hint="当前风险判断窗口" icon={Activity} tone="blue" />
        <MetricCard label="当前 CTR" value={percent(material.current_ctr)} hint={`较稳定期 ${percent(material.change_rates.ctr_change)}`} icon={MousePointerClick} tone="blue" />
        <MetricCard label="当前 CVR" value={percent(material.current_cvr)} hint={`较稳定期 ${percent(material.change_rates.cvr_change)}`} icon={Target} tone="purple" />
        <MetricCard label="当前 CPA" value={money(material.current_cpa)} hint={`较稳定期 ${percent(material.change_rates.cpa_change)}`} icon={Gauge} tone="warning" />
        <MetricCard label="当前转化量" value={`${material.current_conversions} 个`} hint="最新日期转化" icon={TrendingDown} tone="risk" />
      </div>

      <SectionCard
        title="30 天趋势分析"
        description="近 30 日趋势监控，结合近 7 日表现判断当前风险。主图支持切换指标，并标记 baseline、衰退开始、预警触发和最新日期。"
        icon={TrendingDown}
        action={
          <div className="flex flex-wrap gap-2">
            {trendMetricOptions.map((option) => (
              <button
                key={option.key}
                onClick={() => setSelectedMetric(option.key)}
                className={`h-9 rounded-lg border px-3 text-sm font-semibold focus-ring ${
                  selectedMetric === option.key ? "border-brand bg-teal-50 text-brand" : "border-line text-slate-600 hover:border-brand hover:text-brand"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      >
        <p className="mb-4 rounded-xl border border-line bg-field p-3 text-sm leading-6 text-slate-700">{material.trend_summary}</p>
        <TrendLineChart
          data={chartData}
          metric={selectedMetricConfig.key}
          label={selectedMetricConfig.label}
          color={selectedMetricConfig.color}
          formatter={selectedMetricConfig.formatter}
          baselineStart={material.baseline_period.start_date}
          baselineEnd={material.baseline_period.end_date}
          decayStartDate={material.decay_start_date}
          alertTriggerDate={material.alert_trigger_date}
          latestDate={latestDate}
          heightClass="h-80"
        />
        <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-5">
          {trendMetricOptions.map((option) => (
            <section key={option.key} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
              <h3 className="text-sm font-semibold text-ink">30 天{option.label}趋势图</h3>
              <TrendLineChart
                data={chartData}
                metric={option.key}
                label={option.label}
                color={option.color}
                formatter={option.formatter}
                baselineStart={material.baseline_period.start_date}
                baselineEnd={material.baseline_period.end_date}
                decayStartDate={material.decay_start_date}
                alertTriggerDate={material.alert_trigger_date}
                latestDate={latestDate}
                compact
                heightClass="h-44"
              />
            </section>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="衰退时间线" description="稳定期 -> 观察期 -> 疑似/严重衰退，展示系统如何基于 30 天数据形成判断。" icon={Activity}>
        <div className="mt-4 grid gap-3 xl:grid-cols-4">
          {material.decay_timeline.map((stage, index) => (
            <div key={`${stage.stage_name}-${stage.date_range}`} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">{index + 1}</span>
                <h3 className="text-sm font-semibold text-ink">{stage.stage_name}</h3>
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-500">{stage.date_range}</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">{stage.description}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <MetricPair label="CTR" value={percent(stage.key_metrics.ctr)} />
                <MetricPair label="CVR" value={percent(stage.key_metrics.cvr)} />
                <MetricPair label="CPA" value={money(stage.key_metrics.cpa)} />
                <MetricPair label="转化" value={`${stage.key_metrics.conversions} 个`} />
              </dl>
              <p className="mt-3 rounded-lg bg-field px-3 py-2 text-xs font-semibold text-slate-700">系统判断：{stage.system_judgement}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.75fr]">
        <SectionCard
          className="border-teal-100"
          title="AI Copilot 分析区"
          description="AI Agent 基于规则引擎输出和 30 天趋势证据生成原因分析、建议动作和通知文案。"
          icon={Sparkles}
          action={
            <button onClick={() => runAnalysis(false)} disabled={agentRunning} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-60 focus-ring">
              <RefreshCcw size={16} aria-hidden="true" />
              {aiStatus.tested ? (insight ? "重新生成 AI 分析" : "生成 AI 分析") : "配置 AI 后生成"}
            </button>
          }
        >
          <div className="rounded-xl border border-line bg-field p-3 text-sm leading-6 text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={aiStatus.tested ? "test_success" : "unconfigured"} label={aiStatus.tested ? "AI API 测试成功" : "未配置或未测试成功"} />
              <span className="text-xs font-semibold text-slate-500">Provider：{providerLabel(aiStatus.provider)} · Model：{aiStatus.model || "-"}</span>
            </div>
          </div>
          {!aiStatus.tested && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
              当前未配置 AI API，无法生成真实 AI 分析。请前往设置中心配置 DeepSeek / OpenAI-compatible API。
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">去配置 AI</Link>
                <button onClick={() => runAnalysis(true)} className="inline-flex h-9 items-center rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 focus-ring">使用本地模板预览</button>
              </div>
            </div>
          )}
          {fallbackPrompt && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
              <p className="font-semibold">AI API 调用失败，是否使用本地规则模板生成预览？</p>
              <p className="mt-1">{fallbackPrompt}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => runAnalysis(true)} className="inline-flex h-9 items-center rounded-lg bg-brand px-3 text-sm font-semibold text-white focus-ring">使用本地模板预览</button>
                <Link to="/settings/ai" className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink focus-ring">检查 AI 配置</Link>
              </div>
            </div>
          )}
          {agentSteps.length > 0 && <div className="mt-4"><AgentStepsPanel materialName={material.material_name} steps={agentSteps} running={agentRunning} /></div>}
          {insight && <div className="mt-4"><AIAnalysisPanel result={insight} /></div>}
        </SectionCard>

        <SectionCard title="人工确认动作" description="高风险动作只记录优化师确认，不会直接改预算或暂停广告。" icon={ClipboardPlus}>
          <div className="space-y-3">
            {(insight?.analysis?.recommended_actions ?? []).map((action) => (
              <ActionConfirmCard
                key={action.type}
                action={action}
                onConfirm={() => createAction(action)}
              />
            ))}
          </div>
          {!insight?.analysis && <p className="text-sm leading-6 text-slate-500">生成真实 AI 分析后，这里会展示可确认的建议动作。未配置 AI 时可主动使用本地模板预览。</p>}
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            该动作会影响客户投放结果，系统仅记录优化师确认，不会自动执行广告操作。
          </p>
          {message && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        </SectionCard>
      </div>

      <SectionCard title="最近操作记录" description="沉淀优化师确认动作，用于复盘治理效果。" icon={ClipboardPlus}>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {actions.map((action) => (
            <div key={action.action_id} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
              <p className="text-sm font-semibold text-ink">{action.proposed_change || action.final_action_label || action.original_action_label}</p>
              <p className="mt-1 text-xs text-slate-500">{actionTypeLabel[action.action_type ?? action.final_action_type ?? action.original_action_type ?? "observe"]} · {action.status}</p>
              <p className="mt-2 text-xs leading-5 text-slate-600">{action.reason}</p>
            </div>
          ))}
          {actions.length === 0 && <p className="text-sm text-slate-500">暂无操作记录。</p>}
        </div>
      </SectionCard>
    </div>
  );
}

function MetricPair({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-field px-2 py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-ink">{value}</dd>
    </div>
  );
}

function InfoTile({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`rounded-xl border border-line bg-white p-3 shadow-subtle ${wide ? "xl:col-span-2" : ""}`}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function TrendLineChart({
  data,
  metric,
  label,
  color,
  formatter,
  baselineStart,
  baselineEnd,
  decayStartDate,
  alertTriggerDate,
  latestDate,
  compact = false,
  heightClass
}: {
  data: Array<Record<string, string | number | null>>;
  metric: TrendMetricKey;
  label: string;
  color: string;
  formatter: (value: number) => string;
  baselineStart?: string | null;
  baselineEnd?: string | null;
  decayStartDate?: string | null;
  alertTriggerDate?: string | null;
  latestDate?: string | null;
  compact?: boolean;
  heightClass: string;
}) {
  return (
    <div className={`w-full ${heightClass}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: compact ? 12 : 22, right: compact ? 8 : 24, left: compact ? -28 : -8, bottom: 0 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={compactDate} tick={{ fontSize: 12 }} interval={compact ? 6 : 3} />
          <YAxis tick={{ fontSize: 12 }} tickFormatter={(value) => (compact ? "" : formatter(Number(value)))} domain={["auto", "auto"]} />
          <Tooltip
            formatter={(value) => [value === null || value === undefined ? "-" : formatter(Number(value)), label]}
            labelFormatter={(value) => `日期 ${value}`}
            contentStyle={{ borderRadius: 8, borderColor: "#d9e2ec" }}
          />
          {baselineStart && baselineEnd && (
            <ReferenceArea x1={baselineStart} x2={baselineEnd} fill="#ccfbf1" fillOpacity={0.35} label={compact ? undefined : "baseline 稳定期"} />
          )}
          {decayStartDate && (
            <ReferenceLine x={decayStartDate} stroke="#2563eb" strokeDasharray="4 4" label={compact ? undefined : "衰退开始"} />
          )}
          {alertTriggerDate && (
            <ReferenceLine x={alertTriggerDate} stroke="#dc2626" strokeDasharray="4 4" label={compact ? undefined : "预警触发"} />
          )}
          {latestDate && <ReferenceLine x={latestDate} stroke="#334155" strokeDasharray="2 3" label={compact ? undefined : "最新"} />}
          <Line connectNulls={false} type="monotone" dataKey={metric} stroke={color} strokeWidth={compact ? 2 : 2.5} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
