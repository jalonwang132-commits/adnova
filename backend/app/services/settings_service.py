from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from typing import Any

from app.models import (
    AISettingsPublic,
    AISettingsStatus,
    AISettingsUpdate,
    NotificationPolicy,
    NotificationSettingsPublic,
    NotificationSettingsUpdate,
    SMTPSettingsPublic,
    WebhookSettingsPublic,
)
from app.services.data_service import get_settings_store, save_settings_store


DEFAULT_SETTINGS: dict[str, Any] = {
    "ai": {
        "base_url": "",
        "api_key": "",
        "model": "",
        "timeout": 30,
        "status": "unconfigured",
        "last_test_error": None,
        "last_test_time": None,
    },
    "notifications": {
        "in_app_enabled": True,
        "smtp": {
            "host": "",
            "port": 587,
            "user": "",
            "password": "",
            "from_email": "",
            "use_tls": True,
            "email_to": "",
            "status": "unconfigured",
            "last_test_error": None,
        },
        "webhook": {
            "url": "",
            "header_key": "",
            "header_value": "",
            "secret": "",
            "status": "unconfigured",
            "last_test_error": None,
        },
    },
    "notification_policy": NotificationPolicy().model_dump(),
}


def merged_settings() -> dict[str, Any]:
    settings = deepcopy(DEFAULT_SETTINGS)
    stored = get_settings_store()
    deep_update(settings, stored)
    return settings


def deep_update(base: dict[str, Any], updates: dict[str, Any]) -> None:
    for key, value in updates.items():
        if isinstance(value, dict) and isinstance(base.get(key), dict):
            deep_update(base[key], value)
        else:
            base[key] = value


def save_all(settings: dict[str, Any]) -> None:
    save_settings_store(settings)


def mask_secret(value: str) -> str:
    if not value:
        return ""
    if len(value) <= 8:
        return f"{value[:2]}****"
    return f"{value[:3]}****{value[-4:]}"


def is_masked(value: str) -> bool:
    return "****" in value


def ai_is_configured(ai: dict[str, Any]) -> bool:
    return bool(ai.get("base_url") and ai.get("api_key") and ai.get("model"))


def ai_provider(ai: dict[str, Any]) -> str:
    base_url = str(ai.get("base_url") or "").lower()
    if "deepseek" in base_url:
        return "deepseek"
    if ai_is_configured(ai):
        return "openai-compatible"
    return "none"


def smtp_is_configured(smtp: dict[str, Any]) -> bool:
    return bool(smtp.get("host") and smtp.get("port") and smtp.get("from_email") and smtp.get("email_to"))


def webhook_is_configured(webhook: dict[str, Any]) -> bool:
    return bool(webhook.get("url"))


def get_ai_settings_raw() -> dict[str, Any]:
    return merged_settings()["ai"]


def get_ai_settings_public() -> AISettingsPublic:
    ai = get_ai_settings_raw()
    status = ai.get("status") or ("configured" if ai_is_configured(ai) else "unconfigured")
    if not ai_is_configured(ai):
        status = "unconfigured"
    return AISettingsPublic(
        base_url=ai.get("base_url", ""),
        api_key_masked=mask_secret(ai.get("api_key", "")),
        model=ai.get("model", ""),
        timeout=int(ai.get("timeout") or 30),
        status=status,
        last_test_error=ai.get("last_test_error"),
    )


def get_ai_settings_status() -> AISettingsStatus:
    ai = get_ai_settings_raw()
    configured = ai_is_configured(ai)
    status = str(ai.get("status") or "")
    tested = configured and status == "test_success"
    if not configured:
        last_test_status = "unconfigured"
    elif status == "test_success":
        last_test_status = "success"
    elif status == "test_failed":
        last_test_status = "failed"
    else:
        last_test_status = "untested"
    return AISettingsStatus(
        configured=configured,
        tested=tested,
        provider=ai_provider(ai),  # type: ignore[arg-type]
        base_url=ai.get("base_url", "") if configured else "",
        model=ai.get("model", "") if configured else "",
        masked_api_key=mask_secret(ai.get("api_key", "")) if configured else "",
        last_test_status=last_test_status,  # type: ignore[arg-type]
        last_test_time=ai.get("last_test_time"),
    )


def save_ai_settings(payload: AISettingsUpdate) -> AISettingsPublic:
    settings = merged_settings()
    current = settings["ai"]
    current["base_url"] = payload.base_url.strip()
    if payload.api_key and not is_masked(payload.api_key):
        current["api_key"] = payload.api_key.strip()
    current["model"] = payload.model.strip()
    current["timeout"] = payload.timeout
    current["status"] = "configured" if ai_is_configured(current) else "unconfigured"
    current["last_test_error"] = None
    current["last_test_time"] = None
    save_all(settings)
    return get_ai_settings_public()


def update_ai_test_status(success: bool, error: str | None = None) -> AISettingsPublic:
    settings = merged_settings()
    settings["ai"]["status"] = "test_success" if success else "test_failed"
    settings["ai"]["last_test_error"] = None if success else error
    settings["ai"]["last_test_time"] = datetime.now(timezone.utc).isoformat()
    save_all(settings)
    return get_ai_settings_public()


def get_notification_settings_raw() -> dict[str, Any]:
    return merged_settings()["notifications"]


def get_notification_settings_public() -> NotificationSettingsPublic:
    data = get_notification_settings_raw()
    smtp = data["smtp"]
    webhook = data["webhook"]
    smtp_status = smtp.get("status") or ("configured" if smtp_is_configured(smtp) else "unconfigured")
    webhook_status = webhook.get("status") or ("configured" if webhook_is_configured(webhook) else "unconfigured")
    if not smtp_is_configured(smtp):
        smtp_status = "unconfigured"
    if not webhook_is_configured(webhook):
        webhook_status = "unconfigured"
    return NotificationSettingsPublic(
        in_app_enabled=True,
        smtp=SMTPSettingsPublic(
            host=smtp.get("host", ""),
            port=int(smtp.get("port") or 587),
            user=smtp.get("user", ""),
            password_masked=mask_secret(smtp.get("password", "")),
            from_email=smtp.get("from_email", ""),
            use_tls=bool(smtp.get("use_tls", True)),
            email_to=smtp.get("email_to", ""),
            status=smtp_status,
            last_test_error=smtp.get("last_test_error"),
        ),
        webhook=WebhookSettingsPublic(
            url=webhook.get("url", ""),
            header_key=webhook.get("header_key", ""),
            header_value_masked=mask_secret(webhook.get("header_value", "")),
            secret_masked=mask_secret(webhook.get("secret", "")),
            status=webhook_status,
            last_test_error=webhook.get("last_test_error"),
        ),
    )


def save_notification_settings(payload: NotificationSettingsUpdate) -> NotificationSettingsPublic:
    settings = merged_settings()
    smtp = settings["notifications"]["smtp"]
    smtp_payload = payload.smtp
    smtp["host"] = smtp_payload.host.strip()
    smtp["port"] = smtp_payload.port
    smtp["user"] = smtp_payload.user.strip()
    if smtp_payload.password and not is_masked(smtp_payload.password):
        smtp["password"] = smtp_payload.password
    smtp["from_email"] = smtp_payload.from_email.strip()
    smtp["use_tls"] = smtp_payload.use_tls
    smtp["email_to"] = smtp_payload.email_to.strip()
    smtp["status"] = "configured" if smtp_is_configured(smtp) else "unconfigured"
    smtp["last_test_error"] = None

    webhook = settings["notifications"]["webhook"]
    webhook_payload = payload.webhook
    webhook["url"] = webhook_payload.url.strip()
    webhook["header_key"] = webhook_payload.header_key.strip()
    if webhook_payload.header_value and not is_masked(webhook_payload.header_value):
        webhook["header_value"] = webhook_payload.header_value
    if webhook_payload.secret and not is_masked(webhook_payload.secret):
        webhook["secret"] = webhook_payload.secret
    webhook["status"] = "configured" if webhook_is_configured(webhook) else "unconfigured"
    webhook["last_test_error"] = None

    settings["notifications"]["in_app_enabled"] = True
    save_all(settings)
    return get_notification_settings_public()


def update_smtp_test_status(success: bool, error: str | None = None) -> NotificationSettingsPublic:
    settings = merged_settings()
    settings["notifications"]["smtp"]["status"] = "test_success" if success else "test_failed"
    settings["notifications"]["smtp"]["last_test_error"] = None if success else error
    save_all(settings)
    return get_notification_settings_public()


def update_webhook_test_status(success: bool, error: str | None = None) -> NotificationSettingsPublic:
    settings = merged_settings()
    settings["notifications"]["webhook"]["status"] = "test_success" if success else "test_failed"
    settings["notifications"]["webhook"]["last_test_error"] = None if success else error
    save_all(settings)
    return get_notification_settings_public()


def get_notification_policy() -> NotificationPolicy:
    return NotificationPolicy.model_validate(merged_settings()["notification_policy"])


def save_notification_policy(policy: NotificationPolicy) -> NotificationPolicy:
    settings = merged_settings()
    settings["notification_policy"] = policy.model_dump()
    save_all(settings)
    return policy
