import json
from decimal import Decimal
from pathlib import Path

import httpx
import pytest

from ebay_listings import listings
from ebay_listings.auth import TokenProvider, consent_url
from ebay_listings.client import EbayClient
from ebay_listings.config import ConfigError, Settings

EXAMPLE = Path(__file__).parent.parent / "examples" / "listings.yaml"


def settings(**kw):
    base = dict(client_id="cid", client_secret="sec", runame="ru", refresh_token="rt",
                fulfillment_policy_id="F1", payment_policy_id="P1", return_policy_id="R1",
                merchant_location_key="home")
    return Settings(**{**base, **kw})


class FakeEbay:
    """Records requests; serves a tiny in-memory offer store."""

    def __init__(self, offers=None):
        self.calls = []
        self.offers = offers or {}

    def __call__(self, req: httpx.Request) -> httpx.Response:
        path = req.url.path
        self.calls.append((req.method, path, req))
        if path.endswith("/oauth2/token"):
            return httpx.Response(200, json={"access_token": "AT", "expires_in": 7200})
        if req.method == "GET" and path.endswith("/offer"):
            found = self.offers.get(req.url.params["sku"])
            return httpx.Response(200, json={"offers": found}) if found else httpx.Response(404)
        if req.method == "PUT" and "/inventory_item/" in path:
            return httpx.Response(204)
        if req.method == "POST" and path.endswith("/offer"):
            return httpx.Response(201, json={"offerId": "O-" + json.loads(req.content)["sku"]})
        if path.endswith("/publish"):
            return httpx.Response(200, json={"listingId": "L-1"})
        return httpx.Response(500, json={"unexpected": path})


def client_for(fake, s):
    http = httpx.Client(transport=httpx.MockTransport(fake))
    return EbayClient(s, http, TokenProvider(s, http))


def test_example_spec_loads_and_plans():
    specs = listings.load_specs(EXAMPLE)
    assert [s.sku for s in specs] == ["SET-10305-1-NEW", "MINIFIG-SW0001-USED"]
    assert specs[1].category_id == "19001"  # per-listing override beats defaults
    p = listings.plan(specs, settings())
    offer = p[0]["offer"]
    assert offer["pricingSummary"]["price"] == {"value": "399.99", "currency": "USD"}
    assert offer["format"] == "FIXED_PRICE"
    assert p[0]["inventory_item"]["product"]["aspects"]["Brand"] == ["LEGO"]


@pytest.mark.parametrize("patch,msg", [
    ({"title": "x" * 81}, "max 80"),
    ({"price": 0}, "price must be > 0"),
    ({"images": ["http://insecure.jpg"]}, "https://"),
    ({"kind": "bucket"}, "kind must be"),
    ({"condition": ""}, "missing 'condition'"),
])
def test_spec_validation(patch, msg):
    raw = dict(sku="A", kind="set", item_number="1-1", title="t", description="d",
               condition="NEW", price=1, category_id="1", images=["https://x/y.jpg"])
    with pytest.raises(listings.SpecError, match=msg):
        listings.ListingSpec.from_dict({**raw, **patch})


def test_stage_creates_unpublished_offer_and_never_publishes():
    fake = FakeEbay()
    s = settings()
    res = listings.stage(listings.load_specs(EXAMPLE), s, client_for(fake, s))
    assert [r["action"] for r in res] == ["staged", "staged"]
    assert not any(p.endswith("/publish") for _, p, _ in fake.calls)
    put = next(r for m, p, r in fake.calls if m == "PUT")
    assert put.headers["Content-Language"] == "en-US"
    assert put.headers["Authorization"] == "Bearer AT"
    assert fake.calls[0][1].startswith("/identity/v1/oauth2/token")


def test_stage_skips_already_published():
    fake = FakeEbay({"SET-10305-1-NEW": [{"offerId": "9", "status": "PUBLISHED"}]})
    s = settings()
    res = listings.stage(listings.load_specs(EXAMPLE)[:1], s, client_for(fake, s))
    assert res[0]["action"] == "skipped"
    assert not any(m == "PUT" for m, _, _ in fake.calls)


def test_publish_requires_approval():
    fake = FakeEbay({"A": [{"offerId": "1", "status": "UNPUBLISHED"}]})
    s = settings()
    with pytest.raises(PermissionError):
        listings.publish(["A"], s, client_for(fake, s), approved=False)
    assert fake.calls == []
    res = listings.publish(["A"], s, client_for(fake, s), approved=True)
    assert res == [{"sku": "A", "action": "published", "offer_id": "1", "listing_id": "L-1"}]


def test_production_writes_blocked_without_flag():
    s = settings(env="production")
    fake = FakeEbay({"A": [{"offerId": "1", "status": "UNPUBLISHED"}]})
    with pytest.raises(ConfigError, match="Production writes are disabled"):
        listings.publish(["A"], s, client_for(fake, s), approved=True)
    with pytest.raises(ConfigError):
        listings.stage(listings.load_specs(EXAMPLE), s, client_for(fake, s))
    assert fake.calls == []


def test_sandbox_is_default_and_consent_url():
    s = settings()
    assert s.api_base == "https://api.sandbox.ebay.com"
    url = consent_url(s)
    assert url.startswith("https://auth.sandbox.ebay.com/oauth2/authorize?")
    assert "sell.inventory" in url and "redirect_uri=ru" in url
