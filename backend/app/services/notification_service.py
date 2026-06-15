from __future__ import annotations

import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any
from uuid import uuid4

import httpx

from app.models import (
    AIAnalysisResponse,
    NotificationPreview,
    NotificationSendResponse,
    NotificationSendResult,
)
from app.services.data_service import get_alerts, get_notifications, save_notifications
from app.services.settings_service import (
    get_notification_settings_raw,
    smtp_is_configured,
    update_smtp_test_status,
    update_webhook_test_status,
    webhook_is_configured,
)


def find_alert(alert_id: str) -> dict[str, Any] | None:
    for alert in get_alerts(regenerate=False):
        if alert.get("alert_id") == alert_id:
            return alert
    for alert in get_alerts(regenerate=True):
        if alert.get("alert_id") == alert_id:
            return alert
    return None


def build_notification_preview(alert: dict[str, Any], analysis: AIAnalysisResponse) -> NotificationPreview:
    content = analysis.analysis
    draft = content.notification_draft if content else None
    title = (draft.title if draft else "") or alert.get("title", "")
    body = (draft.body if draft else "") or (
        f"{alert.get('material_name')} 出现{alert.get('risk_status')}。\n"
        f"{content.summary if content else alert.get('summary', '')}\n"
        f"建议：{'；'.join(item.get('label', '') for item in (content.recommended_actions if content else alert.get('recommended_actions', [])))}"
    )
    preview_source = "llm" if analysis.source == "llm" else "fallback"
    return NotificationPreview(alert_id=alert["alert_id"], source=preview_source, title=title, body=body)


def append_notification_record(
    alert: dict[str, Any],
    channel: str,
    title: str,
    body: str,
    status: str,
    reason: str | None = None,
    auto_sent: bool = False,
) -> None:
    notifications = get_notifications()
    notifications.append(
        {
            "notification_id": f"NTF-{uuid4().hex[:8].upper()}",
            "alert_id": alert["alert_id"],
            "material_id": alert["material_id"],
            "title": title,
            "message": body,
            "channels": [channel],
            "delivery_status": {channel: status},
            "reason": reason,
            "auto_sent": auto_sent,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    save_notifications(notifications)


def send_test_email() -> tuple[bool, str]:
    settings = get_notification_settings_raw()["smtp"]
    if not smtp_is_configured(settings):
        message = "SMTP is not configured"
        update_smtp_test_status(False, message)
        return False, message
    try:
        _send_email(
            settings,
            subject="AdNova 测试邮件",
            body="这是一封来自 AdNova AI 投放治理工作台的测试邮件。",
        )
    except Exception as exc:  # noqa: BLE001
        message = str(exc)
        update_smtp_test_status(False, message)
        return False, message
    update_smtp_test_status(True)
    return True, "Email test sent"


def send_test_webhook() -> tuple[bool, str]:
    settings = get_notification_settings_raw()["webhook"]
    if not webhook_is_configured(settings):
        message = "Webhook is not configured"
        update_webhook_test_status(False, message)
        return False, message
    try:
        _send_webhook(
            settings,
            {
                "event": "adnova.test",
                "title": "AdNova 测试 Webhook",
                "body": "这是一条来自 AdNova AI 投放治理工作台的测试 Webhook。",
            },
        )
    except Exception as exc:  # noqa: BLE001
        message = str(exc)
        update_webhook_test_status(False, message)
        return False, message
    update_webhook_test_status(True)
    return True, "Webhook test sent"


def send_alert_notifications(
    alert: dict[str, Any],
    preview: NotificationPreview,
    channels: list[str],
) -> NotificationSendResponse:
    settings = get_notification_settings_raw()
    results: list[NotificationSendResult] = []
    for channel in channels:
        if channel == "in_app":
            append_notification_record(alert, channel, preview.title, preview.body, "sent")
            results.append(NotificationSendResult(channel=channel, status="sent"))
            continue

        if channel == "email":
            smtp = settings["smtp"]
            if not smtp_is_configured(smtp):
                reason = "SMTP is not configured"
                results.append(NotificationSendResult(channel=channel, status="skipped", reason=reason))
                continue
            try:
                _send_email(smtp, preview.title, preview.body)
                append_notification_record(alert, channel, preview.title, preview.body, "sent")
                results.append(NotificationSendResult(channel=channel, status="sent"))
            except Exception as exc:  # noqa: BLE001
                results.append(NotificationSendResult(channel=channel, status="failed", reason=str(exc)))
            continue

        if channel == "webhook":
            webhook = settings["webhook"]
            if not webhook_is_configured(webhook):
                reason = "Webhook is not configured"
                results.append(NotificationSendResult(channel=channel, status="skipped", reason=reason))
                continue
            try:
                _send_webhook(
                    webhook,
                    {
                        "event": "adnova.alert",
                        "alert_id": alert["alert_id"],
                        "material_id": alert["material_id"],
                        "risk_status": alert["risk_status"],
                        "risk_level": alert["risk_level"],
                        "title": preview.title,
                        "body": preview.body,
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
                append_notification_record(alert, channel, preview.title, preview.body, "sent")
                results.append(NotificationSendResult(channel=channel, status="sent"))
            except Exception as exc:  # noqa: BLE001
                results.append(NotificationSendResult(channel=channel, status="failed", reason=str(exc)))

    return NotificationSendResponse(alert_id=alert["alert_id"], results=results)


def _send_email(settings: dict[str, Any], subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings["from_email"]
    msg["To"] = settings["email_to"]
    msg.set_content(body)

    host = settings["host"]
    port = int(settings.get("port") or 587)
    user = settings.get("user") or ""
    password = settings.get("password") or ""
    use_tls = bool(settings.get("use_tls", True))
    with smtplib.SMTP(host, port, timeout=12) as smtp:
        if use_tls:
            smtp.starttls()
        if user:
            smtp.login(user, password)
        smtp.send_message(msg)


def _send_webhook(settings: dict[str, Any], payload: dict[str, Any]) -> None:
    headers: dict[str, str] = {"Content-Type": "application/json"}
    if settings.get("header_key") and settings.get("header_value"):
        headers[settings["header_key"]] = settings["header_value"]
    if settings.get("secret"):
        headers["X-AdNova-Secret"] = settings["secret"]
    with httpx.Client(timeout=12) as client:
        response = client.post(settings["url"], json=payload, headers=headers)
        response.raise_for_status()
