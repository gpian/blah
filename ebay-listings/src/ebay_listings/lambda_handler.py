"""AWS Lambda entry point.

Event shapes:
  {"action": "plan",    "listings": [...], "defaults": {...}}
  {"action": "stage",   "listings": [...], "defaults": {...}}
  {"action": "publish", "skus": ["..."], "approved": true}

Settings come from environment variables. In AWS, populate the secret ones
(EBAY_CLIENT_SECRET, EBAY_REFRESH_TOKEN) from SSM Parameter Store / Secrets Manager.
"""

from __future__ import annotations

import logging

import httpx

from . import listings
from .auth import TokenProvider
from .client import EbayClient
from .config import Settings

logging.getLogger().setLevel(logging.INFO)


def handler(event: dict, context=None) -> dict:
    settings = Settings.from_env()
    action = event.get("action")
    if action in ("plan", "stage"):
        defaults = event.get("defaults") or {}
        specs = [listings.ListingSpec.from_dict(x, defaults) for x in event.get("listings") or []]
        if action == "plan":
            return {"env": settings.env, "plan": listings.plan(specs, settings)}
    elif action != "publish":
        raise ValueError(f"unknown action {action!r}")

    with httpx.Client(timeout=30) as http:
        client = EbayClient(settings, http, TokenProvider(settings, http))
        if action == "stage":
            return {"env": settings.env, "results": listings.stage(specs, settings, client)}
        return {"env": settings.env,
                "results": listings.publish(event.get("skus") or [], settings, client,
                                            approved=event.get("approved") is True)}
