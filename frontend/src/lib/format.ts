import type { RiskLevel, RiskStatus } from "../types";

export const riskStatusLabel: Record<RiskStatus, string> = {
  normal: "正常",
  suspected_decay: "疑似衰退",
  severe_decay: "严重衰退",
  waste_risk: "空耗风险",
  conversion_anomaly: "转化异常",
  cold_start: "冷启动",
  insufficient_exposure: "曝光不足",
  recovered: "已恢复",
  observe: "观察"
};

export const riskLevelLabel: Record<RiskLevel, string> = {
  normal: "正常",
  low: "低",
  medium: "中",
  high: "高",
  critical: "危急"
};

export function money(value: number) {
  return `¥${Math.round(value).toLocaleString("zh-CN")}`;
}

export function percent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

export function compactDate(value: string) {
  return value.slice(5);
}

export const actionTypeLabel: Record<string, string> = {
  observe: "继续观察",
  lower_budget: "建议降预算",
  pause_material: "暂停素材",
  replace_material: "替换素材",
  start_ab_test: "发起 A/B 测试",
  check_landing_page: "检查落地页",
  check_tracking: "检查转化回传",
  adjust_audience: "调整人群"
};

export const settingStatusLabel: Record<string, string> = {
  unconfigured: "未配置",
  configured: "已配置",
  test_success: "测试成功",
  test_failed: "测试失败"
};

export function analysisSourceLabel(source: "llm" | "fallback" | "none", provider?: string) {
  if (source === "llm") {
    return provider === "deepseek" ? "AI 分析来源：DeepSeek API" : "AI 分析来源：OpenAI-compatible API";
  }
  if (source === "fallback") return "分析来源：本地规则模板预览";
  return "未调用 AI API";
}

export function providerLabel(provider: string) {
  if (provider === "deepseek") return "DeepSeek API";
  if (provider === "openai-compatible") return "OpenAI-compatible API";
  if (provider === "local-template") return "本地规则模板";
  return "未调用";
}

export function durationLabel(value: number) {
  if (!value) return "0 ms";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(1)} s`;
}
