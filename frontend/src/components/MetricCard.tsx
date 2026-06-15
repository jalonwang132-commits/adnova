import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type MetricTone = "neutral" | "brand" | "risk" | "warning" | "good" | "purple" | "blue";

const toneClass: Record<MetricTone, string> = {
  neutral: "border-slate-200 bg-slate-50 text-slate-600",
  brand: "border-teal-200 bg-teal-50 text-brand",
  risk: "border-red-200 bg-red-50 text-red-700",
  warning: "border-orange-200 bg-orange-50 text-orange-700",
  good: "border-emerald-200 bg-emerald-50 text-emerald-700",
  purple: "border-violet-200 bg-violet-50 text-violet-700",
  blue: "border-sky-200 bg-sky-50 text-sky-700"
};

interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: MetricTone;
  footer?: ReactNode;
}

export function MetricCard({ label, value, hint, icon: Icon, tone = "brand", footer }: MetricCardProps) {
  return (
    <section className="surface-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-normal text-ink">{value}</p>
        </div>
        {Icon && (
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${toneClass[tone]}`}>
            <Icon size={19} aria-hidden="true" />
          </span>
        )}
      </div>
      {hint && <p className="mt-3 min-h-5 text-xs leading-5 text-slate-500">{hint}</p>}
      {footer && <div className="mt-3">{footer}</div>}
    </section>
  );
}
