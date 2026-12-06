# ebay-listings

Creates and manages eBay listings for LEGO sets and minifigures through eBay's **Sell Inventory API**. Market-based pricing comes later. See [HANDOFF.md](HANDOFF.md) for goals and decisions.

## How listing creation works

Listings are described in a YAML spec (see [`examples/listings.yaml`](examples/listings.yaml)) and go through three steps:

| Step | Command | What happens on eBay |
|---|---|---|
| plan | `ebay-listings plan spec.yaml` | Nothing. Validates the spec and prints the API payloads. |
| stage | `ebay-listings stage spec.yaml` | Creates or replaces the inventory item and an **unpublished** offer. Nothing goes live. |
| publish | `ebay-listings publish SKU... --approve` | Publishes the named SKUs' offers. **This makes the listings live.** |

Guardrails:
- `EBAY_ENV` defaults to `sandbox`.
- Every write in `production` (stage, publish, create-location) is refused unless `EBAY_ALLOW_PRODUCTION_WRITES=true`.
- `publish` requires `--approve` and explicit SKUs; there is no "publish everything".
- Each publish is logged with SKU, offer ID, listing ID and environment.

## Setup

```sh
cd ebay-listings
uv sync
cp .env.example .env   # fill in; .env is gitignored
```

One-time setup, sandbox first:

1. Create an eBay developer keyset (sandbox). Put the App ID, Cert ID and RuName into `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` and `EBAY_RUNAME`.
2. `uv run ebay-listings auth-url`: open the URL, sign in as the seller and grant access. Copy the `code` from the redirect.
3. `uv run ebay-listings auth-exchange <code>`: put the printed refresh token into `EBAY_REFRESH_TOKEN`.
4. Business policies must exist on the account (shipping, payment, returns). `uv run ebay-listings policies` lists their IDs for `EBAY_*_POLICY_ID`.
5. `uv run ebay-listings create-location home --postal-code 12345` creates the ship-from location; set `EBAY_MERCHANT_LOCATION_KEY=home`.

## Lambda

`ebay_listings.lambda_handler.handler` accepts:

```json
{"action": "plan",    "defaults": {...}, "listings": [...]}
{"action": "stage",   "defaults": {...}, "listings": [...]}
{"action": "publish", "skus": ["SET-10305-1-NEW"], "approved": true}
```

Settings come from environment variables; secrets (`EBAY_CLIENT_SECRET`, `EBAY_REFRESH_TOKEN`) should come from SSM Parameter Store or Secrets Manager. Deployment templates are not written yet.

The eBay calls need no fixed IP, so these functions can run outside a VPC. Only the later BrickLink pricing calls need a static IP (VPC + NAT with an Elastic IP).

## Tests

```sh
uv run pytest
```

## Still to verify before production

- Category IDs for LEGO sets (example uses `19006`) and minifigures (`19001`), and which item aspects each requires. Check with the Taxonomy API.
- Allowed `condition` values per category. Check with the Metadata API's `getItemConditionPolicies`.
- Sandbox OAuth hosts (`auth.sandbox.ebay.com`, `api.sandbox.ebay.com`) follow eBay's standard naming. The production hosts, paths, headers and scopes were checked against eBay's OpenAPI contracts.
