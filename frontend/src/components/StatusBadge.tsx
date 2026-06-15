import { CheckCircle2, CircleAlert, CircleDashed, Clock3, XCircle } from "lucide-react";

interface StatusBadgeProps {
  status: string;
  label?: string;
}

const statusStyles: Record<string, string> = {
  test_success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  configured: "border-teal-200 bg-teal-50 text-brand",
  sent: "border-emerald-200 bg-emerald-50 text-emerald-700",
  executed_in_demo: "border-emerald-200 bg-emerald-50 text-emerald-700",
  confirmed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  pending_confirmation: "border-amber-200 bg-amber-50 text-amber-800",
  skipped: "border-slate-200 bg-slate-50 text-slate-600",
  unconfigured: "border-slate-200 bg-slate-50 text-slate-600",
  untested: "border-slate-200 bg-slate-50 text-slate-600",
  test_failed: "border-red-200 bg-red-50 text-red-700",
  failed: "border-red-200 bg-red-50 text-red-700",
  rejected: "border-red-200 bg-red-50 text-red-700"
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const Icon = status.includes("failed") || status === "rejected" ? XCircle : status.includes("pending") ? Clock3 : status === "unconfigured" || status === "untested" ? CircleDashed : status === "skipped" ? CircleAlert : CheckCircle2;
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${statusStyles[status] ?? statusStyles.unconfigured}`}>
      <Icon size={13} aria-hidden="true" />
      {label ?? status}
    </span>
  );
}
