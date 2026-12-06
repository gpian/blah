"""Listing specs -> Inventory API payloads, and the plan / stage / publish workflow.

- plan:    validate specs and build payloads. No API calls.
- stage:   create/replace the inventory item and an UNPUBLISHED offer. Nothing goes live.
- publish: publish staged offers. Requires explicit approval and named SKUs.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

import yaml

from .client import EbayClient
from .config import Settings

log = logging.getLogger("ebay_listings")

TITLE_MAX = 80  # Product.title max length per the Inventory API contract
KINDS = {"set", "minifig"}


class SpecError(ValueError):
    pass


@dataclass
class ListingSpec:
    sku: str
    kind: str
    item_number: str  # BrickLink-style number, e.g. 75192-1 or sw0001
    title: str
    description: str
    condition: str  # Inventory API ConditionEnum, e.g. NEW, USED_EXCELLENT
    price: Decimal
    category_id: str
    images: list[str]
    quantity: int = 1
    condition_description: str = ""
    aspects: dict[str, list[str]] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, raw: dict, defaults: dict | None = None) -> "ListingSpec":
        data = {**(defaults or {}), **raw}
        sku = str(data.get("sku", "")).strip()
        where = f"listing {sku or '(no sku)'}"

        def need(key: str) -> Any:
            v = data.get(key)
            if v in (None, "", []):
                raise SpecError(f"{where}: missing '{key}'")
            return v

        kind = str(need("kind")).lower()
        if kind not in KINDS:
            raise SpecError(f"{where}: kind must be one of {sorted(KINDS)}")
        title = str(need("title")).strip()
        if len(title) > TITLE_MAX:
            raise SpecError(f"{where}: title is {len(title)} chars, max {TITLE_MAX}")
        try:
            price = Decimal(str(need("price")))
        except InvalidOperation:
            raise SpecError(f"{where}: price is not a number") from None
        if price <= 0:
            raise SpecError(f"{where}: price must be > 0")
        quantity = int(data.get("quantity", 1))
        if quantity < 1:
            raise SpecError(f"{where}: quantity must be >= 1")
        images = need("images")
        if not isinstance(images, list) or not all(str(u).startswith("https://") for u in images):
            raise SpecError(f"{where}: images must be a list of https:// URLs")
        aspects = {str(k): [str(x) for x in (v if isinstance(v, list) else [v])]
                   for k, v in (data.get("aspects") or {}).items()}
        aspects.setdefault("Brand", ["LEGO"])
        return cls(
            sku=str(need("sku")),
            kind=kind,
            item_number=str(need("item_number")),
            title=title,
            description=str(need("description")),
            condition=str(need("condition")).upper(),
            price=price,
            category_id=str(need("category_id")),
            images=[str(u) for u in images],
            quantity=quantity,
            condition_description=str(data.get("condition_description", "")),
            aspects=aspects,
        )

    def inventory_item(self) -> dict:
        item: dict[str, Any] = {
            "availability": {"shipToLocationAvailability": {"quantity": self.quantity}},
            "condition": self.condition,
            "product": {
                "title": self.title,
                "description": self.description,
                "imageUrls": self.images,
                "aspects": self.aspects,
                "brand": "LEGO",
            },
        }
        if self.condition_description:
            item["conditionDescription"] = self.condition_description
        return item

    def offer(self, settings: Settings) -> dict:
        return {
            "sku": self.sku,
            "marketplaceId": settings.marketplace_id,
            "format": "FIXED_PRICE",
            "availableQuantity": self.quantity,
            "categoryId": self.category_id,
            "listingDescription": self.description,
            "listingPolicies": {
                "fulfillmentPolicyId": settings.fulfillment_policy_id,
                "paymentPolicyId": settings.payment_policy_id,
                "returnPolicyId": settings.return_policy_id,
            },
            "merchantLocationKey": settings.merchant_location_key,
            "pricingSummary": {"price": {"value": f"{self.price:.2f}",
                                         "currency": settings.currency}},
        }


def load_specs(path: str | Path) -> list[ListingSpec]:
    raw = yaml.safe_load(Path(path).read_text()) or {}
    defaults = raw.get("defaults") or {}
    specs = [ListingSpec.from_dict(x, defaults) for x in raw.get("listings") or []]
    skus = [s.sku for s in specs]
    dupes = {s for s in skus if skus.count(s) > 1}
    if dupes:
        raise SpecError(f"duplicate SKUs: {sorted(dupes)}")
    return specs


LISTING_SETTINGS = ("fulfillment_policy_id", "payment_policy_id",
                    "return_policy_id", "merchant_location_key")


def plan(specs: list[ListingSpec], settings: Settings) -> list[dict]:
    return [{"sku": s.sku, "inventory_item": s.inventory_item(), "offer": s.offer(settings)}
            for s in specs]


def stage(specs: list[ListingSpec], settings: Settings, client: EbayClient) -> list[dict]:
    """Create/replace inventory items and unpublished offers. Never publishes."""
    settings.check_write_allowed()
    settings.require(*LISTING_SETTINGS)
    results = []
    for s in specs:
        existing = client.get_offers(s.sku)
        published = [o for o in existing if o.get("status") == "PUBLISHED"]
        if published:
            results.append({"sku": s.sku, "action": "skipped",
                            "reason": "already has a published offer",
                            "offer_id": published[0].get("offerId")})
            log.warning("stage skip %s: already published", s.sku)
            continue
        client.put_inventory_item(s.sku, s.inventory_item())
        log.info("inventory item saved sku=%s", s.sku)
        if existing:
            offer_id = existing[0]["offerId"]
            action = "staged (offer already existed; inventory item updated)"
        else:
            offer_id = client.create_offer(s.offer(settings))
            action = "staged"
        log.info("offer ready sku=%s offer_id=%s", s.sku, offer_id)
        results.append({"sku": s.sku, "action": action, "offer_id": offer_id})
    return results


def publish(skus: list[str], settings: Settings, client: EbayClient, *,
            approved: bool) -> list[dict]:
    """Publish the unpublished offers for the given SKUs. This makes listings live."""
    if not approved:
        raise PermissionError("Publishing needs explicit approval (--approve).")
    if not skus:
        raise ValueError("Name the SKUs to publish.")
    settings.check_write_allowed()
    results = []
    for sku in skus:
        offers = client.get_offers(sku)
        unpublished = [o for o in offers if o.get("status") == "UNPUBLISHED"]
        if not unpublished:
            results.append({"sku": sku, "action": "skipped",
                            "reason": "no unpublished offer (stage it first?)"})
            continue
        offer_id = unpublished[0]["offerId"]
        listing_id = client.publish_offer(offer_id)
        log.info("PUBLISHED sku=%s offer_id=%s listing_id=%s env=%s",
                 sku, offer_id, listing_id, settings.env)
        results.append({"sku": sku, "action": "published",
                        "offer_id": offer_id, "listing_id": listing_id})
    return results
