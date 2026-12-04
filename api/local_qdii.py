"""Opt-in local QDII snapshots; never a production cache or public writer."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path


def read_local_qdii(request, *, now=None):
    if getattr(getattr(request,"url",None),"hostname",None) not in {"127.0.0.1", "localhost", "::1"}:
        return None
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or os.environ.get("APP_ENV", "").strip().lower() in {"production", "prod"}:
        return None
    configured = os.environ.get("WISEETF_LOCAL_QDII_SNAPSHOT", "").strip()
    if not configured:
        return None
    try:
        payload = json.loads(Path(configured).read_text())
        snapshot = payload["valuations"]
        if not isinstance(payload.get("holdings"),dict) or not isinstance(payload["holdings"].get("portfolios"),dict):
            return None
        if not isinstance(snapshot,dict) or snapshot.get("schema_version") != "3" or not isinstance(snapshot.get("funds"), list) or not snapshot["funds"]:
            return None
        updated = datetime.fromisoformat(snapshot["updated_at"].replace("Z", "+00:00"))
        age = ((now or datetime.now(timezone.utc)) - updated).total_seconds()
        if age < 0 or snapshot.get("status") not in {"fresh", "partial"}:
            return None
        return {**payload, "valuations": {**snapshot, "status": snapshot["status"] if age <= 900 else "stale"}}
    except (OSError, ValueError, TypeError, KeyError):
        return None
