import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { EbayListingsStack } from "../infra/stack.ts";

describe("EbayListingsStack", () => {
  const app = new App();
  const stack = new EbayListingsStack(app, "Test", { ebayEnv: "sandbox", allowProductionWrites: false });
  const t = Template.fromStack(stack);

  it("deploys one Node 22 function with the gate in its environment", () => {
    t.resourceCountIs("AWS::Lambda::Function", 1);
    t.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs22.x",
      Environment: { Variables: {
        EBAY_ENV: "sandbox", EBAY_ALLOW_PRODUCTION_WRITES: "false", EBAY_SSM_PREFIX: "/ebay-listings/sandbox/",
      } },
    });
    expect(JSON.stringify(t.toJSON())).not.toContain("VpcConfig");
  });

  it("can read only its own SSM path and creates no parameters", () => {
    t.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: { Statement: Match.arrayWith([Match.objectLike({
        Action: "ssm:GetParametersByPath",
        Resource: Match.arrayWith([Match.objectLike({
          "Fn::Join": Match.arrayWith([Match.arrayWith([":parameter/ebay-listings/sandbox/*"])]),
        })]),
      })]) },
    });
    t.resourceCountIs("AWS::SSM::Parameter", 0);
  });
});
