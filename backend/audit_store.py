"""Thread-safe local JSON persistence for completed SurakshaTrace audits."""

from __future__ import annotations

import json
import logging
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from uuid import uuid4

from backend.schemas import AuditResponse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
PAST_AUDITS_PATH = DATA_DIR / "past_audits.json"

logger = logging.getLogger("surakshatrace.audit_store")
_STORE_LOCK = threading.Lock()


def _read_store_locked() -> list[dict[str, Any]]:
    if not PAST_AUDITS_PATH.exists():
        return []
    try:
        raw = json.loads(PAST_AUDITS_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, list):
            return [item for item in raw if isinstance(item, dict) and item.get("audit_id")]
        logger.warning("past_audits.json had unexpected format; resetting to empty list.")
    except Exception as exc:
        logger.warning("Could not read past_audits.json (%s); starting with empty history.", exc)
    return []


def _write_store_locked(records: list[dict[str, Any]]) -> None:
    PAST_AUDITS_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = PAST_AUDITS_PATH.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(records, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp_path.replace(PAST_AUDITS_PATH)


def _derive_audit_title_and_summary(audit: AuditResponse, report_text: str) -> tuple[str, str]:
    meta = audit.incident_metadata
    lines = [ln.strip().lstrip("#").strip() for ln in (report_text or "").splitlines() if ln.strip()]
    first_line = lines[0] if lines else ""

    title = ""
    if first_line and len(first_line) >= 8:
        title = first_line[:88] + ("..." if len(first_line) > 88 else "")
    elif meta and (meta.train_no not in {"", "Unknown"} or meta.station not in {"", "Unknown"}):
        parts = [p for p in [meta.inquiry_classification, meta.train_no, meta.station] if p and p != "Unknown"]
        title = " • ".join(parts)
    elif audit.steps:
        title = audit.steps[0].step.action[:80]
    else:
        title = f"Incident Audit ({audit.summary.total} steps)"

    summary_text = ""
    if len(lines) > 1:
        summary_text = " ".join(lines[1:])[:160]
    elif first_line:
        summary_text = first_line[:160]
    elif audit.steps:
        summary_text = audit.steps[0].step.action[:160]

    return title, summary_text


def _to_summary_entry(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "audit_id": record["audit_id"],
        "timestamp": record["timestamp"],
        "incident_title": record.get("incident_title", "Untitled Audit"),
        "incident_summary": record.get("incident_summary", ""),
        "incident_metadata": record.get("incident_metadata") or {},
        "rulebooks_used": record.get("rulebooks_used") or [],
        "total_steps": int(record.get("total_steps", 0)),
        "counts": record.get("counts") or {
            "critical": 0,
            "warnings": 0,
            "compliant": 0,
            "no_sop": 0,
        },
    }


def save_past_audit(
    audit: AuditResponse,
    report_text: str = "",
    enabled_rulebooks: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Persist a completed audit run and return its summary metadata."""
    audit_id = f"aud_{int(time.time() * 1000)}_{uuid4().hex[:6]}"
    timestamp = datetime.now(timezone.utc).isoformat()
    title, snippet = _derive_audit_title_and_summary(audit, report_text)

    cited_books = sorted(
        {
            s.verdict.rulebook_name.strip()
            for s in audit.steps
            if getattr(s.verdict, "rulebook_name", "").strip()
        }
    )
    rulebooks_used = cited_books or list(enabled_rulebooks or [])

    record: dict[str, Any] = {
        "audit_id": audit_id,
        "timestamp": timestamp,
        "incident_title": title,
        "incident_summary": snippet,
        "incident_metadata": audit.incident_metadata.model_dump() if audit.incident_metadata else {},
        "rulebooks_used": rulebooks_used,
        "total_steps": int(audit.summary.total),
        "counts": {
            "critical": int(audit.summary.critical),
            "warnings": int(audit.summary.warnings),
            "compliant": int(audit.summary.compliant),
            "no_sop": int(audit.summary.no_sop),
        },
        "audit_result": audit.model_dump(),
    }

    with _STORE_LOCK:
        records = _read_store_locked()
        records.insert(0, record)
        _write_store_locked(records)

    return _to_summary_entry(record)


def list_past_audits() -> list[dict[str, Any]]:
    """Return all saved audit summaries sorted newest-first."""
    with _STORE_LOCK:
        records = _read_store_locked()
    records_sorted = sorted(records, key=lambda r: str(r.get("timestamp", "")), reverse=True)
    return [_to_summary_entry(r) for r in records_sorted]


def get_past_audit(audit_id: str) -> Optional[dict[str, Any]]:
    """Load a full saved audit record by ID, or None if not found."""
    with _STORE_LOCK:
        records = _read_store_locked()
    for rec in records:
        if rec.get("audit_id") == audit_id:
            return rec
    return None


def delete_past_audit(audit_id: str) -> list[dict[str, Any]]:
    """Delete a saved audit by ID and return the remaining summary list."""
    with _STORE_LOCK:
        records = _read_store_locked()
        remaining = [r for r in records if r.get("audit_id") != audit_id]
        if len(remaining) == len(records):
            raise FileNotFoundError(f"Past audit '{audit_id}' not found.")
        _write_store_locked(remaining)
    remaining_sorted = sorted(remaining, key=lambda r: str(r.get("timestamp", "")), reverse=True)
    return [_to_summary_entry(r) for r in remaining_sorted]
