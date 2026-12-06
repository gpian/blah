# ebay-listings

Creates and manages eBay listings for LEGO sets and minifigures through eBay's **Sell Inventory API**. TypeScript on Node 22, deployed to AWS Lambda with CDK, with settings and secrets in SSM Parameter Store. Market-based pricing comes later. See [HANDOFF.md](HANDOFF.md) for goals and decisions.

## How listing creation works

Listings are described in a YAML spec (see [`examples/listings.yaml`](examples/listings.yaml)) and go through three steps:

| Step | CLI | What happens on eBay |
|---|---|---|
| plan | `npm run cli -- plan spec.yaml` | Nothing. Validates the spec and prints the API payloads. |
| stage | `npm run cli -- stage spec.yaml` | Creates or replaces the inventory item and an **unpublished** offer. Nothing goes live. |
| publish | `npm run cli -- publish SKU... --approve` | Publishes the named SKUs' offers. **This makes the listings live.** |

Guardrails:
- `EBAY_ENV` defaults to `sandbox`.
- Every write in `production` (stage, publish, create-location) is refused unless `EBAY_ALLOW_PRODUCTION_WRITES=true`. In Lambda this comes from the CDK deployment, never from SSM.
- `publish` requires explicit approval and named SKUs; there is no "publish everything".
- Each stage and publish is logged as JSON with SKU, offer ID, listing ID and environment.

## Layout

```
src/        config, OAuth, eBay API client, listing workflow, SSM loader, CLI, Lambda handler
infra/      CDK app and stack
test/       vitest tests (fake eBay server, SSM mock, CDK template assertions)
examples/   sample listing spec
```

## Local setup

```sh
cd ebay-listings
npm install
cp .env.example .env   # fill in; .env is gitignored
```

One-time eBay setup, sandbox first:

1. Create an eBay developer keyset (sandbox). Put the App ID, Cert ID and RuName into `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` and `EBAY_RUNAME`.
2. `npm run cli -- auth-url`: open the URL, sign in as the seller and grant access. Copy the `code` from the redirect.
3. `npm run cli -- auth-exchange <code>`: put the printed refresh token into `EBAY_REFRESH_TOKEN`.
4. The account needs business policies (shipping, payment, returns). `npm run cli -- policies` lists their IDs for `EBAY_*_POLICY_ID`.
5. `npm run cli -- create-location home --postal-code 12345` creates the ship-from location; set `EBAY_MERCHANT_LOCATION_KEY=home`.

CLI options: `--settings <path>` picks another settings file (default `.env`). `--ssm [prefix]` also reads settings from SSM.

## Deploying to AWS

Settings live in SSM Parameter Store under `/ebay-listings/<env>/`, one parameter per setting, named like the env var. `EBAY_CLIENT_SECRET` and `EBAY_REFRESH_TOKEN` are `SecureString`; the rest are `String`. CDK does not create them, so secret values never appear in CloudFormation templates.

```sh
# 1. Copy settings from .env into SSM (needs AWS credentials with ssm:PutParameter)
npm run cli -- push-ssm                       # -> /ebay-listings/sandbox/...

# 2. Deploy (first time per account/region: npx cdk bootstrap)
npm run deploy                                # stack EbayListings-Sandbox
npm run deploy -- -c ebayEnv=production       # stack EbayListings-Production, writes blocked
npm run deploy -- -c ebayEnv=production -c allowProductionWrites=true   # only when ready

# 3. Invoke
aws lambda invoke --function-name <FunctionName output> \
  --cli-binary-format raw-in-base64-out \
  --payload '{"action":"publish","skus":["SET-10305-1-NEW"],"approved":true}' out.json
```

The function accepts:

```json
{"action": "plan",    "defaults": {...}, "listings": [...]}
{"action": "stage",   "defaults": {...}, "listings": [...]}
{"action": "publish", "skus": ["SET-10305-1-NEW"], "approved": true}
```

The stack has one ARM Node 22 function, no VPC (eBay needs no fixed IP), a log group kept for six months, and read access to its own SSM path only. Settings are cached for 5 minutes per Lambda instance, so SSM changes apply within that time. The later BrickLink pricing calls will need a static IP (VPC + NAT with an Elastic IP).

## Development

```sh
npm test           # vitest
npm run typecheck  # tsc --noEmit
npx cdk synth      # build the CloudFormation template locally
```

## Still to verify before production

- Category IDs for LEGO sets (example uses `19006`) and minifigures (`19001`), and which item aspects each requires. Check with the Taxonomy API.
- Allowed `condition` values per category. Check with the Metadata API's `getItemConditionPolicies`.
- Sandbox OAuth hosts (`auth.sandbox.ebay.com`, `api.sandbox.ebay.com`) follow eBay's standard naming. Production hosts, paths, headers and scopes were checked against eBay's OpenAPI contracts.
