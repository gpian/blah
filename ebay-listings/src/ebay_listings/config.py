"""Settings loaded from environment variables (a local .env file, or Lambda env/SSM)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

# Hosts per environment. Production hosts come from eBay's OpenAPI contracts;
# sandbox hosts follow eBay's standard sandbox naming.
HOSTS = {
    "sandbox": {
        "api": "https://api.sandbox.ebay.com",
        "auth": "https://auth.sandbox.ebay.com",
    },
    "production": {
        "api": "https://api.ebay.com",
        "auth": "https://auth.ebay.com",
    },
}

SCOPES = (
    "https://api.ebay.com/oauth/api_scope",
    "https://api.ebay.com/oauth/api_scope/sell.inventory",
    "https://api.ebay.com/oauth/api_scope/sell.account",
)


class ConfigError(RuntimeError):
    pass


def load_dotenv(path: str | os.PathLike = ".env") -> None:
    """Minimal .env loader: KEY=VALUE lines; existing env vars win."""
    p = Path(path)
    if not p.is_file():
        return
    for line in p.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Settings:
    env: str = "sandbox"
    allow_production_writes: bool = False
    client_id: str = ""
    client_secret: str = field(default="", repr=False)
    runame: str = ""
    refresh_token: str = field(default="", repr=False)
    marketplace_id: str = "EBAY_US"
    content_language: str = "en-US"
    currency: str = "USD"
    fulfillment_policy_id: str = ""
    payment_policy_id: str = ""
    return_policy_id: str = ""
    merchant_location_key: str = ""

    @property
    def api_base(self) -> str:
        return HOSTS[self.env]["api"]

    @property
    def auth_base(self) -> str:
        return HOSTS[self.env]["auth"]

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    def require(self, *names: str) -> None:
        missing = [n for n in names if not getattr(self, n)]
        if missing:
            env_names = ", ".join("EBAY_" + n.upper() for n in missing)
            raise ConfigError(f"Missing settings: {env_names}")

    def check_write_allowed(self) -> None:
        """Gate for anything that makes or changes a live listing."""
        if self.is_production and not self.allow_production_writes:
            raise ConfigError(
                "Production writes are disabled. Set EBAY_ALLOW_PRODUCTION_WRITES=true to enable."
            )

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ.get("EBAY_ENV", "sandbox").strip().lower()
        if env not in HOSTS:
            raise ConfigError(f"EBAY_ENV must be one of {sorted(HOSTS)}, got {env!r}")
        g = lambda k, d="": os.environ.get(k, d).strip()  # noqa: E731
        return cls(
            env=env,
            allow_production_writes=g("EBAY_ALLOW_PRODUCTION_WRITES").lower() == "true",
            client_id=g("EBAY_CLIENT_ID"),
            client_secret=g("EBAY_CLIENT_SECRET"),
            runame=g("EBAY_RUNAME"),
            refresh_token=g("EBAY_REFRESH_TOKEN"),
            marketplace_id=g("EBAY_MARKETPLACE_ID", "EBAY_US"),
            content_language=g("EBAY_CONTENT_LANGUAGE", "en-US"),
            currency=g("EBAY_CURRENCY", "USD"),
            fulfillment_policy_id=g("EBAY_FULFILLMENT_POLICY_ID"),
            payment_policy_id=g("EBAY_PAYMENT_POLICY_ID"),
            return_policy_id=g("EBAY_RETURN_POLICY_ID"),
            merchant_location_key=g("EBAY_MERCHANT_LOCATION_KEY"),
        )
