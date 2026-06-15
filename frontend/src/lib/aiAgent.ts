import type { AIAgentStep, AIAnalysisResponse } from "../types";

export const LLM_AGENT_STEPS: AIAgentStep[] = [
  { step: "load_30d_data", label: "读取素材近 30 天投放数据", status: "pending" },
  { step: "calculate_baseline", label: "计算稳定期指标", status: "pending" },
  { step: "calculate_recent", label: "计算近 7 日指标", status: "pending" },
  { step: "compare_metrics", label: "对比 CTR / CVR / CPA / 转化量变化", status: "pending" },
  { step: "risk_detection", label: "调用风险识别工具", status: "pending" },
  { step: "identify_risk_type", label: "识别异常类型", status: "pending" },
  { step: "llm_analysis", label: "调用 LLM API 生成原因分析", status: "pending" },
  { step: "generate_recommendations", label: "生成优化建议", status: "pending" },
  { step: "generate_notification", label: "生成通知文案", status: "pending" },
  { step: "human_boundary", label: "标注人工确认边界", status: "pending" }
];

export const FALLBACK_AGENT_STEPS: AIAgentStep[] = [
  { step: "load_30d_data", label: "读取素材近 30 天投放数据", status: "pending" },
  { step: "calculate_baseline", label: "计算稳定期指标", status: "pending" },
  { step: "calculate_recent", label: "计算近 7 日指标", status: "pending" },
  { step: "compare_metrics", label: "对比 CTR / CVR / CPA / 转化量变化", status: "pending" },
  { step: "risk_detection", label: "调用风险识别工具", status: "pending" },
  { step: "fallback_template", label: "使用本地规则模板生成预览", status: "pending" },
  { step: "human_boundary", label: "标注人工确认边界", status: "pending" }
];

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function runWithAgentProgress(
  steps: AIAgentStep[],
  setSteps: (steps: AIAgentStep[]) => void,
  request: Promise<AIAnalysisResponse>,
  minDurationMs = 1800
) {
  let finished = false;
  const start = Date.now();
  const animated = steps.map((item) => ({ ...item }));
  setSteps(animated.map((item, index) => ({ ...item, status: index === 0 ? "loading" : "pending" })));

  const resultPromise = request
    .then((result) => {
      finished = true;
      return result;
    })
    .catch((error) => {
      finished = true;
      throw error;
    });

  for (let index = 0; index < animated.length; index += 1) {
    const nextSteps = animated.map((item, stepIndex) => ({
      ...item,
      status: stepIndex < index ? "success" : stepIndex === index ? "loading" : "pending"
    })) as AIAgentStep[];
    setSteps(nextSteps);
    const remaining = Math.max(120, Math.floor(minDurationMs / animated.length));
    await sleep(remaining);
    if (finished && Date.now() - start >= minDurationMs && index >= Math.min(5, animated.length - 1)) break;
  }

  const result = await resultPromise;
  const elapsed = Date.now() - start;
  if (elapsed < minDurationMs) await sleep(minDurationMs - elapsed);
  setSteps(
    result.agent_steps.length
      ? result.agent_steps
      : animated.map((item) => ({ ...item, status: result.error_code ? "failed" : "success" }))
  );
  return result;
}
