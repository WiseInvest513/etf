"""Compact learning exercises, available to the existing Wise ID audience.

The source course requires an account. Keep the questions off the public bundle;
only the authenticated endpoint serves them. Answers never leave the browser.
"""
import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse


@lru_cache(maxsize=1)
def learning_course():
    catalog = Path(__file__).resolve().parents[1] / "catalog"
    course = json.loads((catalog / "futures-learning.v1.json").read_text(encoding="utf-8"))
    course["history"] = json.loads((catalog / "futures-btc-history.v1.json").read_text(encoding="utf-8"))
    return course


def create_crypto_learning_router(require_user):
    router = APIRouter()

    @router.get("/api/crypto/learning/futures")
    def futures_learning(request: Request):
        require_user(request)
        return JSONResponse(learning_course(), headers={"Cache-Control": "private, no-store", "Vary": "Cookie"})

    return router
