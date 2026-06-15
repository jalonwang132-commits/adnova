from __future__ import annotations

import json
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
ACTIONS_FILE = ROOT / "app" / "data" / "actions.json"
BACKUP_FILE = ROOT / "app" / "data" / "actions.backup.json"
PENDING_STATUSES = {"pending_confirmation", "edited_pending", "observing"}


def read_actions() -> list[dict[str, Any]]:
    if not ACTIONS_FILE.exists():
        return []
    return json.loads(ACTIONS_FILE.read_text(encoding="utf-8"))


def write_actions(actions: list[dict[str, Any]]) -> None:
    ACTIONS_FILE.write_text(json.dumps(actions, ensure_ascii=False, indent=2), encoding="utf-8")


def parse_time(value: str | None) -> datetime:
    if not value:
        return datetime.min
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return datetime.min


def action_type(item: dict[str, Any]) -> str:
    return str(item.get("final_action_type") or item.get("action_type") or item.get("original_action_type") or "")


def dedupe_key(item: dict[str, Any]) -> tuple[str, str, str]:
    risk_or_alert = item.get("alert_id") or item.get("risk_status") or ""
    return (str(item.get("material_id") or ""), action_type(item), str(risk_or_alert))


def main() -> None:
    actions = read_actions()
    before = len(actions)
    shutil.copyfile(ACTIONS_FILE, BACKUP_FILE)

    latest_by_key: dict[tuple[str, str, str], dict[str, Any]] = {}
    historical: list[dict[str, Any]] = []

    for item in actions:
        if item.get("status") not in PENDING_STATUSES:
            historical.append(item)
            continue
        key = dedupe_key(item)
        current = latest_by_key.get(key)
        if current is None or parse_time(item.get("created_at")) >= parse_time(current.get("created_at")):
            latest_by_key[key] = item

    cleaned = historical + list(latest_by_key.values())
    cleaned.sort(key=lambda item: parse_time(item.get("created_at")))
    write_actions(cleaned)

    after = len(cleaned)
    print(f"actions file: {ACTIONS_FILE}")
    print(f"backup file: {BACKUP_FILE}")
    print("dedupe strategy: keep latest pending/edited/observing action per material + action + alert/risk key")
    print(f"before: {before}")
    print(f"after: {after}")
    print(f"removed: {before - after}")


if __name__ == "__main__":
    main()
