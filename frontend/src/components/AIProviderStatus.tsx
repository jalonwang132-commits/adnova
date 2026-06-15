import { Link } from "react-router-dom";
import type { AISettingsStatus } from "../types";

export function AIProviderStatus({ status, compact = false }: { status?: AISettingsStatus | null; compact?: boolean }) {
  const configured = Boolean(status?.configured);
  const tested = Boolean(status?.tested);
  const ready = configured && tested;
  const label = ready ? "AI 在线" : configured ? "AI 待测试" : "AI 未配置";
  const dotClass = ready ? "bg-emerald-500" : configured ? "bg-amber-500" : "bg-slate-400";
  const tooltip = ready
    ? "AI API 已配置并测试成功，fallback 仅失败后确认使用"
    : configured
      ? "AI API 已配置但尚未测试成功"
      : "AI API 未配置";
  const className =
    "inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink shadow-sm transition hover:border-brand/40 hover:text-brand focus-ring";

  if (compact) {
    return (
      <Link to="/settings/ai" className={className} title={tooltip} aria-label={label}>
        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <Link to="/settings/ai" className={className} title={tooltip} aria-label={label}>
      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
      <span>{label}</span>
    </Link>
  );
}
