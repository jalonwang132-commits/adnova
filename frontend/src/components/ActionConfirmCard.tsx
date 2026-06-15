import { CheckCircle2, ShieldAlert } from "lucide-react";
import { actionTypeLabel } from "../lib/format";
import type { RecommendedAction } from "../types";

interface ActionConfirmCardProps {
  action: RecommendedAction;
  onConfirm: () => void;
}

export function ActionConfirmCard({ action, onConfirm }: ActionConfirmCardProps) {
  const highRisk = ["lower_budget", "pause_material", "replace_material", "start_ab_test"].includes(action.type);
  return (
    <button
      onClick={onConfirm}
      className="group flex w-full items-start justify-between gap-3 rounded-xl border border-line bg-white p-3 text-left shadow-subtle transition hover:border-brand/40 hover:bg-teal-50/60 focus-ring"
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{action.label}</span>
        <span className="mt-1 block text-xs text-slate-500">动作类型：{actionTypeLabel[action.type] ?? action.type}</span>
        <span className={`mt-3 inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold ${highRisk ? "border-amber-200 bg-amber-50 text-amber-800" : "border-teal-200 bg-teal-50 text-brand"}`}>
          {highRisk ? <ShieldAlert size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
          {highRisk ? "需优化师确认" : "低风险记录"}
        </span>
      </span>
      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-brand opacity-70 transition group-hover:opacity-100" aria-hidden="true" />
    </button>
  );
}
