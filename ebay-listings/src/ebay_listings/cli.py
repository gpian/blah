"""Command line entry point: ebay-listings <command>."""

from __future__ import annotations

import argparse
import json
import logging
import sys

import httpx

from . import listings
from .auth import TokenProvider, consent_url, exchange_code
from .client import EbayClient
from .config import Settings, load_dotenv


def _client(settings: Settings, http: httpx.Client) -> EbayClient:
    return EbayClient(settings, http, TokenProvider(settings, http))


def _print(obj) -> None:
    print(json.dumps(obj, indent=2, default=str))


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="ebay-listings")
    p.add_argument("--env-file", default=".env")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("auth-url", help="Print the seller consent URL")
    ex = sub.add_parser("auth-exchange", help="Exchange a consent code for a refresh token")
    ex.add_argument("code")
    sub.add_parser("policies", help="List business policy IDs")

    loc = sub.add_parser("create-location", help="Create the inventory location")
    loc.add_argument("key")
    loc.add_argument("--name", default="Home")
    loc.add_argument("--postal-code", required=True)
    loc.add_argument("--country", default="US")

    for name, helptext in (("plan", "Validate specs and show payloads (no API calls)"),
                           ("stage", "Create inventory items + UNPUBLISHED offers")):
        sp = sub.add_parser(name, help=helptext)
        sp.add_argument("spec")

    pub = sub.add_parser("publish", help="Publish staged offers (goes live)")
    pub.add_argument("skus", nargs="+")
    pub.add_argument("--approve", action="store_true",
                     help="Required: confirms you approve making these listings live")

    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    load_dotenv(args.env_file)
    settings = Settings.from_env()
    print(f"[env: {settings.env}]", file=sys.stderr)

    if args.cmd == "auth-url":
        print(consent_url(settings))
        return 0
    if args.cmd == "plan":
        _print(listings.plan(listings.load_specs(args.spec), settings))
        return 0

    with httpx.Client(timeout=30) as http:
        if args.cmd == "auth-exchange":
            body = exchange_code(settings, args.code, http)
            print("Put this in EBAY_REFRESH_TOKEN (keep it secret):")
            print(body["refresh_token"])
            print(f"(expires in {body.get('refresh_token_expires_in')} s)", file=sys.stderr)
        elif args.cmd == "policies":
            pol = _client(settings, http).get_policies()
            _print({k: [{"id": x.get(k.split("_")[0] + "PolicyId"), "name": x.get("name")}
                        for x in v] for k, v in pol.items()})
        elif args.cmd == "create-location":
            settings.check_write_allowed()
            _client(settings, http).create_location(args.key, {
                "location": {"address": {"postalCode": args.postal_code,
                                         "country": args.country}},
                "locationTypes": ["WAREHOUSE"],
                "name": args.name,
                "merchantLocationStatus": "ENABLED",
            })
            print(f"Created location {args.key}; set EBAY_MERCHANT_LOCATION_KEY={args.key}")
        elif args.cmd == "stage":
            specs = listings.load_specs(args.spec)
            _print(listings.stage(specs, settings, _client(settings, http)))
        elif args.cmd == "publish":
            _print(listings.publish(args.skus, settings, _client(settings, http),
                                    approved=args.approve))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
