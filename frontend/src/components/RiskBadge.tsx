import type { RiskLevel, RiskStatus } from "../types";
import { riskLevelLabel, riskStatusLabel } from "../lib/format";

const statusClass: Record<RiskStatus, string> = {
  normal: "border-emerald-200 bg-emerald-50 text-emerald-700",
  suspected_decay: "border-amber-200 bg-amber-50 text-amber-800",
  severe_decay: "border-red-200 bg-red-50 text-red-700",
  waste_risk: "border-orange-200 bg-orange-50 text-orange-800",
  conversion_anomaly: "border-violet-200 bg-violet-50 text-violet-700",
  cold_start: "border-sky-200 bg-sky-50 text-sky-700",
  insufficient_exposure: "border-slate-200 bg-slate-50 text-slate-700",
  recovered: "border-teal-200 bg-teal-50 text-teal-700",
  observe: "border-yellow-200 bg-yellow-50 text-yellow-800"
};

const levelClass: Record<RiskLevel, string> = {
  normal: "border-emerald-200 bg-emerald-50 text-emerald-700",
  low: "border-sky-200 bg-sky-50 text-sky-700",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  high: "border-red-200 bg-red-50 text-red-700",
  critical: "border-rose-200 bg-rose-50 text-rose-800"
};

export function RiskBadge({ status }: { status: RiskStatus }) {
  return (
    <span className={`inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-semibold shadow-subtle ${statusClass[status]}`}>
      {riskStatusLabel[status]}
    </span>
  );
}

export function RiskLevelText({ level }: { level: RiskLevel }) {
  return <span className={`text-sm font-semibold ${levelClass[level].split(" ").slice(-1).join(" ")}`}>{riskLevelLabel[level]}</span>;
}

export function PriorityBadge({ level }: { level: RiskLevel }) {
  const label = level === "critical" ? "P0 危急" : level === "high" ? "P1 高风险" : level === "medium" ? "P2 观察" : level === "low" ? "P3 冷启动" : "稳定";
  return (
    <span className={`inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-semibold shadow-subtle ${levelClass[level]}`}>
      {label}
    </span>
  );
}
