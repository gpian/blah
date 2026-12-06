"""Thin clients for the eBay Sell Inventory and Account APIs.

Paths, required headers and scopes checked against eBay's OpenAPI contracts
(sell_inventory_v1_oas3.json v1.18.5, sell_account_v1_oas3.json).
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote

import httpx

from .auth import TokenProvider
from .config import Settings


class EbayApiError(RuntimeError):
    def __init__(self, method: str, path: str, status: int, body: Any):
        self.status = status
        self.body = body
        super().__init__(f"{method} {path} -> {status}: {body}")


class EbayClient:
    def __init__(self, settings: Settings, http: httpx.Client, tokens: TokenProvider):
        self.settings = settings
        self.http = http
        self.tokens = tokens

    def _request(self, method: str, path: str, *, json: Any = None,
                 params: dict | None = None, content_language: bool = False) -> Any:
        headers = {
            "Authorization": f"Bearer {self.tokens.token()}",
            "Accept": "application/json",
        }
        if json is not None:
            headers["Content-Type"] = "application/json"
        if content_language:
            headers["Content-Language"] = self.settings.content_language
        resp = self.http.request(method, self.settings.api_base + path,
                                 headers=headers, json=json, params=params)
        if resp.status_code >= 400:
            try:
                body = resp.json()
            except ValueError:
                body = resp.text
            raise EbayApiError(method, path, resp.status_code, body)
        if resp.status_code == 204 or not resp.content:
            return None
        return resp.json()

    # --- Inventory API: /sell/inventory/v1 ---
    INV = "/sell/inventory/v1"

    def put_inventory_item(self, sku: str, item: dict) -> None:
        self._request("PUT", f"{self.INV}/inventory_item/{quote(sku, safe='')}",
                      json=item, content_language=True)

    def get_inventory_item(self, sku: str) -> dict:
        return self._request("GET", f"{self.INV}/inventory_item/{quote(sku, safe='')}")

    def create_offer(self, offer: dict) -> str:
        body = self._request("POST", f"{self.INV}/offer", json=offer, content_language=True)
        return body["offerId"]

    def get_offers(self, sku: str) -> list[dict]:
        try:
            body = self._request("GET", f"{self.INV}/offer",
                                 params={"sku": sku, "marketplace_id": self.settings.marketplace_id})
        except EbayApiError as e:
            if e.status == 404:
                return []
            raise
        return body.get("offers", [])

    def publish_offer(self, offer_id: str) -> str:
        body = self._request("POST", f"{self.INV}/offer/{offer_id}/publish")
        return body["listingId"]

    def withdraw_offer(self, offer_id: str) -> dict:
        return self._request("POST", f"{self.INV}/offer/{offer_id}/withdraw")

    def create_location(self, key: str, location: dict) -> None:
        self._request("POST", f"{self.INV}/location/{quote(key, safe='')}", json=location)

    # --- Account API: /sell/account/v1 (business policies) ---
    ACC = "/sell/account/v1"

    def get_policies(self) -> dict[str, list[dict]]:
        params = {"marketplace_id": self.settings.marketplace_id}
        out = {}
        for kind, key in (("fulfillment_policy", "fulfillmentPolicies"),
                          ("payment_policy", "paymentPolicies"),
                          ("return_policy", "returnPolicies")):
            body = self._request("GET", f"{self.ACC}/{kind}", params=params) or {}
            out[kind] = body.get(key, [])
        return out
