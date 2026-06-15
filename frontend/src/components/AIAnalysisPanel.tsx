import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { actionTypeLabel, analysisSourceLabel, durationLabel, providerLabel } from "../lib/format";
import type { AIAgentStep, AIAnalysisResponse } from "../types";

export function AgentStepsPanel({
  title,
  materialName,
  steps,
  running
}: {
  title?: string;
  materialName?: string;
  steps: AIAgentStep[];
  running?: boolean;
}) {
  if (steps.length === 0) return null;
  return (
    <section className="rounded-xl border border-teal-100 bg-white p-4 shadow-subtle">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">{title ?? "AI Agent 执行过程"}</h3>
          {materialName && <p className="mt-1 text-sm text-slate-500">AI Agent 正在分析「{materialName}」</p>}
        </div>
        {running && (
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-brand">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            执行中
          </span>
        )}
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {steps.map((item) => (
          <div key={item.step} className="flex items-start gap-2 rounded-xl border border-line/70 bg-field px-3 py-2">
            <StepIcon status={item.status} />
            <div>
              <p className="text-sm font-semibold text-ink">{item.label}</p>
              {item.detail && <p className="mt-1 text-xs leading-5 text-slate-500">{item.detail}</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AIAnalysisPanel({ result, compact = false }: { result: AIAnalysisResponse; compact?: boolean }) {
  if (result.source === "none" || !result.analysis) {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm font-semibold text-red-800">{result.message ?? "AI API 调用失败"}</p>
        {result.error && <p className="mt-2 text-sm leading-6 text-red-700">{result.error}</p>}
      </section>
    );
  }

  const analysis = result.analysis;
  return (
    <section className="overflow-hidden rounded-xl border border-teal-100 bg-white shadow-subtle">
      <div className="border-b border-teal-100 bg-gradient-to-r from-teal-50 via-white to-white px-4 py-3">
        <p className="text-sm font-semibold text-ink">AI Copilot 输出</p>
        <p className="mt-1 text-xs text-slate-500">结构化分析、建议动作、通知文案和人工确认边界</p>
      </div>

      <div className="p-4">
        {result.source === "fallback" && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            当前结果来自本地规则模板，仅用于无 API 配置时的 Demo 预览，不代表真实 LLM 分析。
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Info label="来源" value={analysisSourceLabel(result.source, result.provider)} />
          <Info label="模型名称" value={result.model || "-"} />
          <Info label="是否真实调用 API" value={result.api_called ? "是" : "否"} />
          <Info label="耗时" value={durationLabel(result.duration_ms)} />
        </div>
        {!compact && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Info label="Provider" value={providerLabel(result.provider)} />
            <Info label="生成时间" value={result.generated_at ? new Date(result.generated_at).toLocaleString("zh-CN") : "-"} />
          </div>
        )}

        <div className="mt-4">
          <AgentStepsPanel title="Agent 执行步骤" steps={result.agent_steps} />
        </div>

        <div className="mt-4 rounded-xl border border-line bg-field p-3">
          <h3 className="text-sm font-semibold text-ink">问题摘要</h3>
          <p className="mt-2 text-sm leading-6 text-slate-700">{analysis.summary}</p>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ListBlock title="异常指标" items={analysis.abnormal_metrics} />
          <ListBlock title="可能原因假设" items={analysis.possible_reasons} />
        </div>

        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-ink">建议动作</h3>
          <div className="grid gap-2 md:grid-cols-2">
            {analysis.recommended_actions.map((action) => (
              <div key={`${action.type}-${action.label}`} className="rounded-xl border border-line bg-white p-3 shadow-subtle">
                <p className="text-sm font-semibold text-ink">{action.label}</p>
                <p className="mt-1 text-xs text-slate-500">{actionTypeLabel[action.type] ?? action.type} · 风险：{action.risk}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
          {analysis.risk_warning || "AI 不会自动执行降预算、暂停素材、替换素材等高风险操作。以上动作需优化师确认。"}
        </div>

        <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3">
          <h3 className="text-sm font-semibold text-ink">通知文案草稿</h3>
          <p className="mt-2 text-sm font-semibold text-ink">{analysis.notification_draft.title}</p>
          <p className="mt-1 text-sm leading-6 text-slate-700">{analysis.notification_draft.body}</p>
          <p className="mt-2 text-xs font-semibold text-brand">可复用于邮件 / Webhook 通知</p>
        </div>
      </div>
    </section>
  );
}

function StepIcon({ status }: { status: AIAgentStep["status"] }) {
  if (status === "success") return <CheckCircle2 size={17} className="mt-0.5 text-emerald-600" aria-hidden="true" />;
  if (status === "failed") return <XCircle size={17} className="mt-0.5 text-red-600" aria-hidden="true" />;
  if (status === "loading") return <Loader2 size={17} className="mt-0.5 animate-spin text-brand" aria-hidden="true" />;
  return <Clock size={17} className="mt-0.5 text-slate-400" aria-hidden="true" />;
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-field p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">{title}</h3>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="rounded-xl border border-line/70 bg-field px-3 py-2 text-sm leading-6 text-slate-700">
            {item}
          </li>
        ))}
        {items.length === 0 && (
          <li className="rounded-xl border border-line/70 bg-field px-3 py-2 text-sm leading-6 text-slate-500">暂无输出。</li>
        )}
      </ul>
    </div>
  );
}
