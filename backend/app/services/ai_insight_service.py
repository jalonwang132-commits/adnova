from __future__ import annotations

import json
from datetime import datetime, timezone
from time import perf_counter
from typing import Any

import httpx

from app.models import (
    AIAgentStep,
    AIAnalysisContent,
    AIAnalysisResponse,
    MaterialSummary,
    NotificationDraft,
    TestResult,
)
from app.services.risk_engine import RISK_LABELS, recommended_actions_for
from app.services.settings_service import ai_provider, get_ai_settings_raw, update_ai_test_status


SYSTEM_PROMPT = (
    "你是一名智能广告投放产品中的 AI Agent，负责读取规则引擎输出的 30 天投放证据，"
    "为广告优化师生成分析建议。你只能基于输入数据判断，不能编造没有给出的信息。"
    "你必须回答：这条素材 30 天内经历了什么变化、什么时候开始衰退、哪些指标先变化、"
    "系统为什么在当前时间点触发预警、优化师下一步怎么处理、哪些动作必须人工确认。"
    "你不能建议系统直接自动暂停、自动关停、自动降预算或自动替换素材；这些动作必须由优化师确认。"
    "请只输出 JSON，不要输出 Markdown。"
)

HUMAN_CONFIRMATION_WARNING = "AI 不会自动执行降预算、暂停素材、替换素材等高风险操作。以上动作需优化师确认。"


def pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def settings_ready(ai_settings: dict[str, Any]) -> bool:
    return bool(
        ai_settings.get("base_url")
        and ai_settings.get("api_key")
        and ai_settings.get("model")
        and ai_settings.get("status") == "test_success"
    )


def duration_ms(start: float) -> int:
    return int((perf_counter() - start) * 1000)


def step(step_id: str, label: str, status: str = "success", detail: str | None = None) -> AIAgentStep:
    return AIAgentStep(step=step_id, label=label, status=status, detail=detail)  # type: ignore[arg-type]


def base_agent_steps(summary: MaterialSummary) -> list[AIAgentStep]:
    return [
        step("load_30d_data", "读取近 30 天投放数据", detail=f"{summary.material_name} · 30 条 daily records"),
        step("calculate_baseline", "计算稳定期指标", detail=f"{summary.baseline_period.get('start_date')} 至 {summary.baseline_period.get('end_date')}"),
        step("calculate_recent", "计算近 7 日指标", detail=f"{summary.recent_period.get('start_date')} 至 {summary.recent_period.get('end_date')}"),
        step("compare_metrics", "对比 CTR / CVR / CPA / 转化量变化"),
        step("risk_detection", "调用风险识别工具", detail=RISK_LABELS.get(summary.risk_status, summary.risk_status)),
        step("identify_risk_type", "识别异常类型", detail=summary.decay_reason),
    ]


class AIInsightService:
    def test_connection(self, ai_settings: dict[str, Any] | None = None) -> TestResult:
        settings = ai_settings or get_ai_settings_raw()
        if not (settings.get("base_url") and settings.get("api_key") and settings.get("model")):
            message = "LLM settings are not configured"
            update_ai_test_status(False, message)
            return TestResult(success=False, status="test_failed", message=message)
        try:
            self._chat_completion(
                settings,
                messages=[
                    {"role": "system", "content": "请按用户要求简短回复。"},
                    {"role": "user", "content": "请回复 ok"},
                ],
                response_format=None,
            )
        except Exception as exc:  # noqa: BLE001
            message = str(exc)
            update_ai_test_status(False, message)
            return TestResult(success=False, status="test_failed", message=message)
        update_ai_test_status(True)
        return TestResult(success=True, status="test_success", message="LLM API test succeeded")

    def analyze_material(
        self,
        summary: MaterialSummary,
        records: list[dict[str, Any]],
        allow_fallback: bool = False,
    ) -> AIAnalysisResponse:
        start = perf_counter()
        settings = get_ai_settings_raw()
        provider = ai_provider(settings)
        model = str(settings.get("model") or "")
        steps = base_agent_steps(summary)

        if not settings_ready(settings):
            if allow_fallback:
                return self._fallback_response(
                    summary=summary,
                    start=start,
                    steps=steps,
                    api_called=False,
                    error="AI API is not configured",
                )
            return AIAnalysisResponse(
                material_id=summary.material_id,
                source="none",
                provider="none",
                model="",
                duration_ms=duration_ms(start),
                api_called=False,
                fallback_used=False,
                agent_steps=steps
                + [step("llm_analysis", "调用 LLM API 生成分析建议", "failed", "AI API is not configured")],
                generated_at=datetime.now(timezone.utc),
                error_code="AI_NOT_CONFIGURED",
                message="AI API is not configured",
                error="AI API is not configured",
            )

        try:
            content = self._llm_analysis_content(summary, records, settings)
        except Exception as exc:  # noqa: BLE001
            if allow_fallback:
                return self._fallback_response(
                    summary=summary,
                    start=start,
                    steps=steps + [step("llm_analysis", "调用 LLM API 生成分析建议", "failed", str(exc))],
                    api_called=True,
                    error=str(exc),
                )
            return AIAnalysisResponse(
                material_id=summary.material_id,
                source="none",
                provider=provider,  # type: ignore[arg-type]
                model=model,
                duration_ms=duration_ms(start),
                api_called=True,
                fallback_used=False,
                agent_steps=steps + [step("llm_analysis", "调用 LLM API 生成分析建议", "failed", str(exc))],
                generated_at=datetime.now(timezone.utc),
                error_code="AI_CALL_FAILED",
                message="AI API call failed",
                error=str(exc),
            )

        return AIAnalysisResponse(
            material_id=summary.material_id,
            source="llm",
            provider=provider,  # type: ignore[arg-type]
            model=model,
            duration_ms=duration_ms(start),
            api_called=True,
            fallback_used=False,
            agent_steps=steps
            + [
                step("llm_analysis", "调用 LLM API 生成原因分析", "success", f"{provider} · {model}"),
                step("generate_recommendations", "生成优化建议"),
                step("generate_notification", "生成通知文案"),
                step("human_boundary", "标注人工确认边界", detail=HUMAN_CONFIRMATION_WARNING),
            ],
            analysis=content,
            generated_at=datetime.now(timezone.utc),
        )

    def _llm_analysis_content(
        self,
        summary: MaterialSummary,
        records: list[dict[str, Any]],
        settings: dict[str, Any],
    ) -> AIAnalysisContent:
        payload = self._analysis_payload(summary, records)
        user_prompt = (
            "请基于以下 JSON 数据输出结构化 JSON，字段必须包含："
            "summary、abnormal_metrics、possible_reasons、recommended_actions、risk_warning、"
            "human_confirmation_required、notification_draft。recommended_actions 为对象数组，"
            "每个对象包含 type、label、risk。notification_draft 包含 title、body。"
            "summary 必须概括 30 天完整变化过程，abnormal_metrics 必须包含稳定期、最近 7 天、"
            "变化率、衰退开始日期和预警触发日期。\n\n"
            f"{json.dumps(payload, ensure_ascii=False)}"
        )
        content = self._chat_completion(
            settings,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
        )
        parsed = parse_json_object(content)
        return AIAnalysisContent(
            summary=str(parsed.get("summary", "")) or self._fallback_summary(summary),
            abnormal_metrics=list_of_strings(parsed.get("abnormal_metrics")),
            possible_reasons=list_of_strings(parsed.get("possible_reasons")),
            recommended_actions=normalize_actions(parsed.get("recommended_actions"), summary.risk_status),
            notification_draft=normalize_draft(parsed.get("notification_draft"), summary),
            human_confirmation_required=bool(
                parsed.get("human_confirmation_required", parsed.get("requires_human_confirmation", True))
            ),
            risk_warning=str(parsed.get("risk_warning", "")) or HUMAN_CONFIRMATION_WARNING,
        )

    def _fallback_response(
        self,
        summary: MaterialSummary,
        start: float,
        steps: list[AIAgentStep],
        api_called: bool,
        error: str | None = None,
    ) -> AIAnalysisResponse:
        return AIAnalysisResponse(
            material_id=summary.material_id,
            source="fallback",
            provider="local-template",
            model="local-template",
            duration_ms=duration_ms(start),
            api_called=api_called,
            fallback_used=True,
            agent_steps=steps
            + [
                step("fallback_template", "使用本地规则模板生成预览", "success"),
                step("human_boundary", "标注人工确认边界", detail=HUMAN_CONFIRMATION_WARNING),
            ],
            analysis=self._fallback_content(summary),
            generated_at=datetime.now(timezone.utc),
            error=error,
        )

    def _fallback_content(self, summary: MaterialSummary) -> AIAnalysisContent:
        return AIAnalysisContent(
            summary=self._fallback_summary(summary),
            abnormal_metrics=[
                summary.trend_summary,
                f"稳定期：{summary.baseline_period.get('start_date')} 至 {summary.baseline_period.get('end_date')}，CTR {pct(float(summary.baseline_metrics.get('ctr', 0)))}，CVR {pct(float(summary.baseline_metrics.get('cvr', 0)))}，CPA {float(summary.baseline_metrics.get('cpa', 0)):.0f} 元。",
                f"最近 7 天：{summary.recent_period.get('start_date')} 至 {summary.recent_period.get('end_date')}，CTR {pct(float(summary.recent_metrics.get('ctr', 0)))}，CVR {pct(float(summary.recent_metrics.get('cvr', 0)))}，CPA {float(summary.recent_metrics.get('cpa', 0)):.0f} 元。",
                f"变化率：CTR {pct(float(summary.change_rates.get('ctr_change', 0)))}，CVR {pct(float(summary.change_rates.get('cvr_change', 0)))}，CPA {pct(float(summary.change_rates.get('cpa_change', 0)))}。",
                f"衰退开始日期：{summary.decay_start_date or '暂未识别'}；预警触发日期：{summary.alert_trigger_date or '暂未触发'}。",
                f"近 30 天消耗 {summary.total_cost_30d:.0f} 元；最近 7 天消耗 {summary.total_cost_7d:.0f} 元，转化 {summary.last_7d_conversions} 个。",
            ],
            possible_reasons=self._fallback_reasons(summary),
            recommended_actions=recommended_actions_for(summary.risk_status),
            notification_draft=NotificationDraft(
                title=f"{summary.material_name}：{RISK_LABELS.get(summary.risk_status, summary.risk_status)}预警",
                body=(
                    f"{summary.material_name} 当前判断为{RISK_LABELS.get(summary.risk_status, summary.risk_status)}。"
                    f"{summary.trend_summary} 最近 7 天消耗 {summary.last_7d_cost:.0f} 元，CPA {summary.last_7d_cpa:.0f} 元。"
                    f"建议：{summary.suggestion} 高风险动作需优化师确认。"
                ),
            ),
            human_confirmation_required=True,
            risk_warning=HUMAN_CONFIRMATION_WARNING,
        )

    def _fallback_summary(self, summary: MaterialSummary) -> str:
        label = RISK_LABELS.get(summary.risk_status, summary.risk_status)
        return (
            f"{summary.material_name} 当前判断为{label}。"
            f"系统基于 30 天连续趋势识别到：{summary.trend_summary}"
            f"当前最近 7 天消耗 {summary.last_7d_cost:.0f} 元，CPA {summary.last_7d_cpa:.0f} 元。"
            "这是本地规则模板预览，不代表真实 LLM 分析。"
        )

    def _fallback_reasons(self, summary: MaterialSummary) -> list[str]:
        if summary.risk_status == "conversion_anomaly":
            return [
                "CTR 仍能维持但 CVR 下滑，可能是点击质量下降。",
                "落地页、下载/注册流程或转化回传可能存在异常。",
                "人群扩量后可能引入低转化流量。",
            ]
        if summary.risk_status == "waste_risk":
            return [
                "素材或人群当前无法带来有效转化，继续消耗会放大预算浪费。",
                "需要先排除转化回传延迟和落地页故障。",
            ]
        if summary.risk_status == "severe_decay":
            return [
                "目标用户反复看到同类素材后点击意愿下降。",
                "素材卖点或开场吸引力失效，导致 CTR 与 CVR 同时走弱。",
            ]
        if summary.risk_status == "suspected_decay":
            return [
                "素材可能进入疲劳期，但仍保留部分转化能力。",
                "短期波动与真实衰退并存，需要继续观察。",
            ]
        return ["当前风险较低，重点关注样本量、平台波动和后续趋势。"]

    def _analysis_payload(self, summary: MaterialSummary, records: list[dict[str, Any]]) -> dict[str, Any]:
        daily_summary = [
            {
                "date": item.get("date"),
                "cost": item.get("cost"),
                "ctr": item.get("ctr"),
                "cvr": item.get("cvr"),
                "cpa": item.get("cpa"),
                "conversions": item.get("conversions"),
            }
            for item in records[-30:]
        ]
        return {
            "rule_engine_output": {
                "material": summary.model_dump(mode="json"),
                "last_30d_daily_data_summary": daily_summary,
                "baseline_period": summary.baseline_period,
                "baseline_metrics": summary.baseline_metrics,
                "recent_period": summary.recent_period,
                "recent_metrics": summary.recent_metrics,
                "change_rates": summary.change_rates,
                "decay_start_date": summary.decay_start_date.isoformat() if summary.decay_start_date else None,
                "alert_trigger_date": summary.alert_trigger_date.isoformat() if summary.alert_trigger_date else None,
                "system_risk_judgement": {
                    "risk_status": summary.risk_status,
                    "risk_label": RISK_LABELS.get(summary.risk_status, summary.risk_status),
                    "risk_level": summary.risk_level,
                    "reason": summary.decay_reason,
                    "trend_summary": summary.trend_summary,
                    "decay_timeline": summary.decay_timeline,
                },
            },
            "risk_boundary": HUMAN_CONFIRMATION_WARNING,
            "allowed_action_types": [
                "observe",
                "lower_budget",
                "pause_material",
                "replace_material",
                "start_ab_test",
                "check_landing_page",
                "check_tracking",
                "adjust_audience",
            ],
        }

    def _chat_completion(
        self,
        settings: dict[str, Any],
        messages: list[dict[str, str]],
        response_format: dict[str, str] | None,
    ) -> str:
        url = f"{settings['base_url'].rstrip('/')}/chat/completions"
        payload: dict[str, Any] = {
            "model": settings["model"],
            "messages": messages,
            "temperature": 0.2,
        }
        if response_format:
            payload["response_format"] = response_format
        headers = {"Authorization": f"Bearer {settings['api_key']}", "Content-Type": "application/json"}
        with httpx.Client(timeout=int(settings.get("timeout") or 30)) as client:
            response = client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()
        choices = data.get("choices") or []
        if not choices:
            raise ValueError("LLM response has no choices")
        content = choices[0].get("message", {}).get("content", "")
        if not content:
            raise ValueError("LLM response content is empty")
        return content


def parse_json_object(content: str) -> dict[str, Any]:
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        start = content.find("{")
        end = content.rfind("}")
        if start >= 0 and end > start:
            return json.loads(content[start : end + 1])
        raise


def list_of_strings(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def normalize_actions(value: Any, risk_status: str) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return recommended_actions_for(risk_status)  # type: ignore[arg-type]
    actions: list[dict[str, str]] = []
    allowed = {
        "observe",
        "lower_budget",
        "pause_material",
        "replace_material",
        "start_ab_test",
        "check_landing_page",
        "check_tracking",
        "adjust_audience",
    }
    for item in value:
        if not isinstance(item, dict):
            continue
        action_type = str(item.get("type", "observe"))
        if action_type not in allowed:
            action_type = "observe"
        actions.append(
            {
                "type": action_type,
                "label": str(item.get("label") or action_type),
                "risk": str(item.get("risk") or "medium"),
            }
        )
    return actions or recommended_actions_for(risk_status)  # type: ignore[arg-type]


def normalize_draft(value: Any, summary: MaterialSummary) -> NotificationDraft:
    if isinstance(value, dict):
        title = str(value.get("title") or "").strip()
        body = str(value.get("body") or "").strip()
        if title and body:
            return NotificationDraft(title=title, body=body)
    return NotificationDraft(
        title=f"{summary.material_name} 风险预警",
        body=f"{summary.material_name}：{summary.decay_reason} 建议：{summary.suggestion}",
    )
