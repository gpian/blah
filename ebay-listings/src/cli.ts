#!/usr/bin/env -S npx tsx
/** Command line entry point: npm run cli -- <command> [...] */
import { parseArgs } from "node:util";
import { consentUrl, exchangeCode, TokenProvider } from "./auth.ts";
import { EbayClient } from "./client.ts";
import { checkWriteAllowed, readDotenv, SECRET_KEYS, SETTING_KEYS, settingsFrom, type Settings } from "./config.ts";
import { loadSpecs, plan, publish, stage } from "./listings.ts";
import { defaultPrefix, loadSsmParameters, putSsmParameters } from "./ssm.ts";

const USAGE = `Usage: npm run cli -- <command> [options]

Commands:
  auth-url                         Print the seller consent URL
  auth-exchange <code>             Exchange a consent code for a refresh token
  policies                         List business policy IDs
  create-location <key> --postal-code <zip> [--country US] [--name Home]
  plan <spec.yaml>                 Validate specs and print payloads (no API calls)
  stage <spec.yaml>                Create inventory items + UNPUBLISHED offers
  publish <sku...> --approve       Publish staged offers (makes them live)
  push-ssm [prefix]                Copy the eBay settings from --settings into SSM
                                   (secrets as SecureString) for the Lambda to read

Options:
  --settings <path>                Settings file (default .env)
  --ssm [prefix]                   Also read settings from SSM Parameter Store
                                   (default prefix /ebay-listings/<EBAY_ENV>/)`;

const print = (o: unknown) => console.log(JSON.stringify(o, null, 2));

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      settings: { type: "string", default: ".env" },
      ssm: { type: "string" },
      approve: { type: "boolean", default: false },
      "postal-code": { type: "string" },
      country: { type: "string", default: "US" },
      name: { type: "string", default: "Home" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, ...args] = positionals;
  if (!cmd || values.help) {
    console.log(USAGE);
    return cmd ? 0 : 1;
  }

  let vars: Record<string, string | undefined> = { ...readDotenv(values.settings!), ...process.env };
  if (values.ssm !== undefined) {
    const prefix = values.ssm || defaultPrefix(vars.EBAY_ENV ?? "sandbox");
    const params = await loadSsmParameters(prefix);
    delete params.EBAY_ENV;
    delete params.EBAY_ALLOW_PRODUCTION_WRITES;
    vars = { ...vars, ...params };
  }
  const s: Settings = settingsFrom(vars);
  console.error(`[env: ${s.env}]`);
  const client = () => new EbayClient(s, new TokenProvider(s));
  const arg = (i: number, what: string) => {
    const v = args[i];
    if (!v) throw new Error(`${cmd}: missing ${what}\n\n${USAGE}`);
    return v;
  };

  switch (cmd) {
    case "auth-url":
      console.log(consentUrl(s));
      break;
    case "auth-exchange": {
      const body = await exchangeCode(s, arg(0, "<code>"));
      const name = `${defaultPrefix(s.env)}${SECRET_KEYS[1]}`;
      console.log("Refresh token (keep it secret):");
      console.log(body.refresh_token);
      console.error(`Expires in ${body.refresh_token_expires_in} s. Store it with:`);
      console.error(`  aws ssm put-parameter --name ${name} --type SecureString --overwrite --value '<token>'`);
      break;
    }
    case "policies":
      print(await client().getPolicies());
      break;
    case "create-location": {
      checkWriteAllowed(s);
      const key = arg(0, "<key>");
      if (!values["postal-code"]) throw new Error("create-location: --postal-code is required");
      await client().createLocation(key, {
        location: { address: { postalCode: values["postal-code"], country: values.country } },
        locationTypes: ["WAREHOUSE"],
        name: values.name,
        merchantLocationStatus: "ENABLED",
      });
      console.log(`Created location ${key}; set EBAY_MERCHANT_LOCATION_KEY=${key}`);
      break;
    }
    case "plan":
      print(plan(loadSpecs(arg(0, "<spec.yaml>")), s));
      break;
    case "stage":
      print(await stage(loadSpecs(arg(0, "<spec.yaml>")), s, client()));
      break;
    case "publish":
      if (!args.length) throw new Error("publish: name the SKUs to publish");
      print(await publish(args, s, client(), { approved: values.approve === true }));
      break;
    case "push-ssm": {
      const prefix = args[0] ?? defaultPrefix(s.env);
      const fromFile = readDotenv(values.settings!);
      const keys: string[] = Object.values(SETTING_KEYS);
      const picked = Object.fromEntries(Object.entries(fromFile).filter(([k]) => keys.includes(k)));
      print(await putSsmParameters(prefix, picked, SECRET_KEYS));
      break;
    }
    default:
      console.error(`Unknown command: ${cmd}\n\n${USAGE}`);
      return 1;
  }
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
