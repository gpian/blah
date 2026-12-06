import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import { fileURLToPath } from "node:url";

export interface EbayListingsStackProps extends StackProps {
  ebayEnv: "sandbox" | "production";
  allowProductionWrites: boolean;
}

/**
 * One Lambda function that runs plan / stage / publish.
 *
 * Settings and secrets live in SSM Parameter Store under /ebay-listings/<env>/ and are
 * created outside CloudFormation (`npm run cli -- push-ssm`), so secret values never
 * appear in templates. No VPC: the eBay APIs need no fixed IP.
 */
export class EbayListingsStack extends Stack {
  readonly fn: NodejsFunction;

  constructor(scope: Construct, id: string, props: EbayListingsStackProps) {
    super(scope, id, props);
    const ssmPath = `/ebay-listings/${props.ebayEnv}`;

    const logGroup = new logs.LogGroup(this, "Logs", {
      retention: logs.RetentionDays.SIX_MONTHS,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    this.fn = new NodejsFunction(this, "ListingsFn", {
      entry: fileURLToPath(new URL("../src/lambda.ts", import.meta.url)),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.minutes(2),
      logGroup,
      environment: {
        EBAY_ENV: props.ebayEnv,
        EBAY_ALLOW_PRODUCTION_WRITES: String(props.allowProductionWrites),
        EBAY_SSM_PREFIX: `${ssmPath}/`,
      },
      bundling: {
        format: OutputFormat.ESM,
        target: "node22",
        // The AWS SDK v3 ships with the runtime and stays external by default.
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
    });

    this.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParametersByPath"],
        resources: [
          this.formatArn({ service: "ssm", resource: "parameter", resourceName: ssmPath.slice(1) }),
          this.formatArn({ service: "ssm", resource: "parameter", resourceName: `${ssmPath.slice(1)}/*` }),
        ],
      }),
    );
    // SecureStrings use the AWS managed key alias/aws/ssm, which needs no extra KMS grant.

    new CfnOutput(this, "FunctionName", { value: this.fn.functionName });
    new CfnOutput(this, "SsmPrefix", { value: `${ssmPath}/` });
  }
}
