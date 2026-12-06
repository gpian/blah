import { App } from "aws-cdk-lib";
import { EbayListingsStack } from "./stack.ts";

const app = new App();
const ebayEnv = String(app.node.tryGetContext("ebayEnv") ?? "sandbox");
if (ebayEnv !== "sandbox" && ebayEnv !== "production") {
  throw new Error(`context ebayEnv must be sandbox or production, got ${ebayEnv}`);
}
const allowProductionWrites = String(app.node.tryGetContext("allowProductionWrites")) === "true";

const title = ebayEnv[0]!.toUpperCase() + ebayEnv.slice(1);
new EbayListingsStack(app, `EbayListings-${title}`, {
  ebayEnv,
  allowProductionWrites,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  description: `eBay LEGO listings service (${ebayEnv})`,
});
