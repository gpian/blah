"""eBay OAuth (authorization code grant) for a seller user token."""

from __future__ import annotations

import base64
import time
from urllib.parse import urlencode

import httpx

from .config import SCOPES, Settings


class AuthError(RuntimeError):
    pass


def _basic(settings: Settings) -> str:
    raw = f"{settings.client_id}:{settings.client_secret}".encode()
    return "Basic " + base64.b64encode(raw).decode()


def consent_url(settings: Settings, state: str = "") -> str:
    """URL the seller opens once to grant this app access."""
    settings.require("client_id", "runame")
    params = {
        "client_id": settings.client_id,
        "redirect_uri": settings.runame,
        "response_type": "code",
        "scope": " ".join(SCOPES),
    }
    if state:
        params["state"] = state
    return f"{settings.auth_base}/oauth2/authorize?{urlencode(params)}"


def _token_request(settings: Settings, data: dict, http: httpx.Client) -> dict:
    settings.require("client_id", "client_secret")
    resp = http.post(
        f"{settings.api_base}/identity/v1/oauth2/token",
        headers={
            "Authorization": _basic(settings),
            "Content-Type": "application/x-www-form-urlencoded",
        },
        data=data,
    )
    if resp.status_code != 200:
        raise AuthError(f"Token request failed ({resp.status_code}): {resp.text}")
    return resp.json()


def exchange_code(settings: Settings, code: str, http: httpx.Client) -> dict:
    """Swap the consent code for an access token + long-lived refresh token."""
    settings.require("runame")
    return _token_request(
        settings,
        {"grant_type": "authorization_code", "code": code, "redirect_uri": settings.runame},
        http,
    )


class TokenProvider:
    """Mints and caches access tokens from the refresh token."""

    def __init__(self, settings: Settings, http: httpx.Client):
        self.settings = settings
        self.http = http
        self._token: str | None = None
        self._expires_at = 0.0

    def token(self) -> str:
        if self._token and time.time() < self._expires_at - 60:
            return self._token
        self.settings.require("refresh_token")
        body = _token_request(
            self.settings,
            {
                "grant_type": "refresh_token",
                "refresh_token": self.settings.refresh_token,
                "scope": " ".join(SCOPES),
            },
            self.http,
        )
        self._token = body["access_token"]
        self._expires_at = time.time() + int(body.get("expires_in", 7200))
        return self._token
