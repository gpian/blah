/** Operator CLI: manages tenant configuration and runs CDK for the chosen tenants. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openRegistry, openTenants, stackName, type TenantRegistry } from "../src/tenants.ts";

const HELP = `Usage: npm run cms -- <command>

Setup
  init                          create the tenant registry (once per AWS account and region)

Tenant configuration
  list                          all tenants
  show <id>                     one tenant's configuration
  add <id> key=value ...        new tenant; needs siteName and adminEmail
  set <id> key=value ...        change settings; "key=" removes one
  put <file.json>               create or replace a tenant from a file
  remove <id>                   forget a tenant (run destroy first; this deletes no AWS resources)

Deployment
  deploy <id>... | --all        create or update
  diff <id>... | --all          show what deploy would change
  synth <id>... | --all         write CloudFormation templates to cdk.out/
  destroy <id>                  delete a tenant's stack

Arguments after a second -- go to CDK:
  npm run cms -- deploy --all -- --concurrency 4 --require-approval never

AWS_PROFILE and AWS_REGION choose the account and the registry. Set CMS_TENANTS_DIR to deploy
from a directory of JSON files instead of the registry.`;

class UsageError extends Error {}
const print = (v: unknown) => console.log(JSON.stringify(v, null, 2));

/** key=value pairs; values that parse as JSON are used as such, so true, 100 and ["a"] work. */
function applyPairs(raw: Record<string, unknown>, pairs: string[]) {
  const next = { ...raw };
  for (const pair of pairs) {
    const at = pair.indexOf("=");
    if (at < 1) throw new UsageError(`expected key=value, got ${pair}`);
    const key = pair.slice(0, at);
    const text = pair.slice(at + 1);
    if (key === "id") throw new UsageError("the id cannot be set; add a new tenant instead");
    if (text === "") delete next[key];
    else next[key] = parseValue(key, text);
  }
  return next;
}
function parseValue(key: string, text: string): unknown {
  if (key === "account") return text; // digits, but a string
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function existing(registry: TenantRegistry, id: string) {
  const found = await registry.get(id);
  if (!found) throw new Error(`no tenant ${id}`);
  return found;
}

function cdk(args: string[]): number {
  const r = spawnSync("npx", ["cdk", ...args], { stdio: "inherit", cwd: fileURLToPath(new URL("..", import.meta.url)) });
  if (r.error) throw r.error;
  return r.status ?? 1;
}

async function forTenants(command: string, args: string[], extra: string[]) {
  const all = args.includes("--all");
  const flags = args.filter((a) => a.startsWith("-") && a !== "--all");
  if (flags.length) throw new UsageError(`put CDK options after --: ${flags.join(" ")}`);
  const known = (await (await openTenants()).list()).map((t) => t.id);
  const ids = all ? known : args;
  if (!ids.length) throw new UsageError(all ? "there are no tenants yet" : `${command} needs tenant ids or --all`);
  const unknown = ids.filter((id) => !known.includes(id));
  if (unknown.length) throw new Error(`no tenant ${unknown.join(", ")}`);
  return cdk([command, ...ids.map(stackName), "-c", `tenants=${ids.join(",")}`, ...extra]);
}

async function main(argv: string[]): Promise<number> {
  const split = argv.indexOf("--");
  const [command, ...args] = split < 0 ? argv : argv.slice(0, split);
  const extra = split < 0 ? [] : argv.slice(split + 1);
  const need = (what: string) => {
    if (!args[0]) throw new UsageError(`${command} needs ${what}`);
    return args[0];
  };

  switch (command) {
    case "init":
      return cdk(["deploy", "CmsRegistry", "-c", "registry=true", ...extra]);
    case "list": {
      const tenants = await (await openTenants()).list();
      if (tenants.length) console.table(tenants.map((t) => ({ id: t.id, siteName: t.siteName, domain: t.domainName ?? "", region: t.region ?? "(default)" })));
      else console.log("no tenants yet");
      return 0;
    }
    case "show":
      print((await existing(await openRegistry(), need("a tenant id"))).raw);
      return 0;
    case "add": {
      const id = need("a tenant id");
      const raw = applyPairs({ id }, args.slice(1));
      await (await openRegistry()).put(raw, undefined);
      print(raw);
      console.log(`\nNext: npm run cms -- deploy ${id}`);
      return 0;
    }
    case "set": {
      const registry = await openRegistry();
      const { raw, etag } = await existing(registry, need("a tenant id"));
      const next = applyPairs(raw, args.slice(1));
      await registry.put(next, etag);
      print(next);
      console.log(`\nTo apply: npm run cms -- deploy ${args[0]}`);
      return 0;
    }
    case "put": {
      const raw = JSON.parse(readFileSync(need("a JSON file"), "utf8")) as Record<string, unknown>;
      const registry = await openRegistry();
      const before = typeof raw.id === "string" ? await registry.get(raw.id) : undefined;
      await registry.put(raw, before?.etag);
      console.log(`${before ? "replaced" : "added"} ${raw.id}`);
      return 0;
    }
    case "remove": {
      const registry = await openRegistry();
      const id = need("a tenant id");
      await existing(registry, id);
      await registry.remove(id);
      console.log(`${id} removed from the registry. Its stack ${stackName(id)}, if deployed, is untouched.`);
      return 0;
    }
    case "destroy":
      if (args.length !== 1 || args[0] === "--all") throw new UsageError("destroy takes exactly one tenant id");
      return forTenants(command, args, extra);
    case "deploy":
    case "diff":
    case "synth":
      return forTenants(command, args, extra);
    case undefined:
    case "help":
    case "--help":
      console.log(HELP);
      return 0;
    default:
      throw new UsageError(`unknown command ${command}`);
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  if (e instanceof UsageError) console.error("Run `npm run cms -- help` for usage.");
  process.exitCode = 1;
}
