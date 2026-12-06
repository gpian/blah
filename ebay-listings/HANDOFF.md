# Handoff: eBay LEGO Listing Manager + Market Pricing

## Goal
Build a tool that manages my eBay listings of LEGO sets and minifigures through the API and suggests (later: applies) prices from market data.

## Decisions so far
- Use eBay's official APIs, not browser automation.
- Pricing source: **BrickLink API price guide** as the main signal (6-month sold average, new/used), cross-checked against **current eBay asking prices via the Browse API**.
- BrickEconomy: reference only (API limit is ~100 requests/day on Premium, one item per request, too small for bulk repricing).
- Do NOT plan around eBay's Marketplace Insights API (sold data): it's a limited release and production access is effectively unavailable.
- Build on modern eBay APIs (REST / GraphQL), not the legacy XML Trading API, which eBay is phasing out.

## Resolved (2026-12-06)
- **Listing API: Inventory API** (`/sell/inventory/v1`). There are only 12 existing listings (created on eBay.com); they will be recreated through the new tool, not migrated or kept on GraphQL.
- **First priority: creating new listings.** Repricing comes after.
- **Hosting: AWS Lambda.** eBay calls need no fixed IP. The BrickLink pricing calls will need a VPC + NAT with an Elastic IP; a NAT Gateway costs about $32+/month, a NAT instance much less. Decide when pricing is built.
- **Workflow:** plan (no API calls) -> stage (inventory item + UNPUBLISHED offer) -> publish (needs explicit approval and named SKUs).
- **Language: TypeScript** (Node 22). **Deployment: AWS CDK.** **Settings and secrets: SSM Parameter Store** under `/ebay-listings/<env>/`, created outside CDK so secrets stay out of templates.

## Open questions (original; resolved above)
1. Were my existing listings created on eBay.com (Trading-model) or through the Inventory API? This decides which listing API to use:
   - Listings made on the site -> **GraphQL Listing API** (`sell/listing`): `sellerListingSearch`, `sellerListings`, `updateListing`, `bulkUpdateInventory`, `relistListing`, `endListing`, `createListing`.
   - Fresh start / code-created listings -> **Inventory API** (`/sell/inventory/v1`). `bulkMigrateListing` can convert existing listings, but check the docs for whether that conversion can be reversed before running it on the whole store.
   - Note: GraphQL Listing API works only on listings created through the Trading API; Inventory API listings must stay on the Inventory API.
2. Roughly how many listings, and which tasks matter most (repricing, relisting, creating listings)?
3. Where it runs: probably my home server (BrickLink needs registered static IPs for API tokens).

## Constraints to design around
- eBay: an active listing can be revised at most **250 times per calendar day** (any API).
- eBay bulk price/qty: Inventory API `bulkUpdatePriceQuantity` = up to 25 SKUs/call; GraphQL `bulkUpdateInventory` = up to 4 fixed-price items/call.
- Some revisions are blocked on auctions ending within 12 hours, listings with pending Best Offers, or fixed-price listings that already have sales.
- BrickLink API: OAuth 1.0 style (consumer key/secret + token/secret issued per registered IP). Base URL `https://api.bricklink.com/api/store/v1`. Price guide endpoint supports `guide_type=sold|stock`, `new_or_used`, region, currency. Data refreshes roughly weekly; cache it.
- Verify every API detail above against current docs before relying on it; some of this was gathered from search snippets.

## Suggested phases
1. **Setup:** eBay developer account + keysets, sandbox first; OAuth user token with sell scopes. BrickLink consumer key + IP-bound tokens. All secrets via env / `.env` (gitignored), never committed.
2. **Read-only inventory:** pull all my active listings into a local store (SQLite is fine): listing ID, SKU, title, price, qty, condition, set/minifig number.
3. **Item mapping:** map each listing to a BrickLink item number + type (SET like `75192-1`, MINIFIG like `sw0001`) and condition. Flag anything that can't be mapped confidently for me to fix by hand.
4. **Pricing:** fetch BrickLink sold + stock guides (cached), fetch eBay Browse API comps, compute a suggested price with a clear rule (e.g., BrickLink 6-mo sold avg, adjusted toward eBay active median; configurable floor/ceiling per item).
5. **Report:** CSV/table of current vs. suggested price with the inputs behind each number.
6. **Apply (later):** push price updates only after I approve a report. Default to **dry-run**. Respect the 250/day revision limit and batch sizes. Log every change.

## Guardrails
- Never publish, end, relist, or change prices without an explicit approval step from me.
- Sandbox first; production writes only behind a flag.
- No scraping of BrickLink/BrickEconomy pages; official APIs only.

## Docs
- eBay listing management guide: https://developer.ebay.com/develop/guides/sell/listing-management
- eBay Inventory API: https://developer.ebay.com/api-docs/sell/inventory/resources/methods
- eBay modern APIs migration guide (GraphQL Listing API): https://developer.ebay.com/develop/guides/sell/modern-apis-migration-guide
- eBay API deprecation status: https://developer.ebay.com/develop/get-started/api-deprecation-status
- BrickLink API manual: https://www.bricklink.com/v3/api.page
- BrickLink Get Price Guide: https://www.bricklink.com/v3/api.page?page=get-price-guide
- BrickEconomy API (reference): https://www.brickeconomy.com/api-reference
