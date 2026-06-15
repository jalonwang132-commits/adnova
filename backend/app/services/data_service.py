from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.models import Action, Alert, AdPerformanceRecord
from app.services.risk_engine import annotate_records, generate_alerts


settings = get_settings()
DATA_DIR = Path(settings.data_dir)
PERFORMANCE_FILE = DATA_DIR / "mock_ad_performance.json"
ALERTS_FILE = DATA_DIR / "alerts.json"
ACTIONS_FILE = DATA_DIR / "actions.json"
NOTIFICATIONS_FILE = DATA_DIR / "notifications.json"
SETTINGS_FILE = DATA_DIR / "settings.json"


def ensure_data_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def read_json(path: Path, default: Any) -> Any:
    ensure_data_dir()
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


def write_json(path: Path, payload: Any) -> None:
    ensure_data_dir()
    with path.open("w", encoding="utf-8") as file:
        json.dump(payload, file, ensure_ascii=False, indent=2, default=str)


def get_performance_records() -> list[dict[str, Any]]:
    raw = read_json(PERFORMANCE_FILE, [])
    return annotate_records(raw)


def validate_records() -> list[AdPerformanceRecord]:
    return [AdPerformanceRecord.model_validate(item) for item in get_performance_records()]


def get_alerts(regenerate: bool = False) -> list[dict[str, Any]]:
    stored = read_json(ALERTS_FILE, []) if ALERTS_FILE.exists() else []
    if regenerate or not ALERTS_FILE.exists() or not stored:
        alerts = [alert.model_dump(mode="json") for alert in generate_alerts(get_performance_records())]
        write_json(ALERTS_FILE, alerts)
        return alerts
    return stored


def save_alerts(alerts: list[dict[str, Any]]) -> None:
    write_json(ALERTS_FILE, alerts)


def get_actions() -> list[dict[str, Any]]:
    return read_json(ACTIONS_FILE, [])


def save_actions(actions: list[Action] | list[dict[str, Any]]) -> None:
    write_json(ACTIONS_FILE, [a.model_dump(mode="json") if hasattr(a, "model_dump") else a for a in actions])


def get_notifications() -> list[dict[str, Any]]:
    return read_json(NOTIFICATIONS_FILE, [])


def save_notifications(notifications: list[dict[str, Any]]) -> None:
    write_json(NOTIFICATIONS_FILE, notifications)


def get_settings_store() -> dict[str, Any]:
    return read_json(SETTINGS_FILE, {})


def save_settings_store(payload: dict[str, Any]) -> None:
    write_json(SETTINGS_FILE, payload)
