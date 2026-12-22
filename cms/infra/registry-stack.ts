import { CfnOutput, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";
import { REGISTRY_PARAMETER } from "../src/tenants.ts";

/** Deployed once per operator account and region: the bucket that holds every tenant's configuration. */
export class RegistryStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    const bucket = new s3.Bucket(this, "Tenants", {
      versioned: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new ssm.StringParameter(this, "BucketName", { parameterName: REGISTRY_PARAMETER, stringValue: bucket.bucketName });
    new CfnOutput(this, "RegistryBucket", { value: bucket.bucketName });
  }
}
