/**
 * AWS Lambda entry point for one tenant.
 *
 * - Requests arrive through API Gateway, whose JWT authorizer has already verified the Cognito ID token.
 * - Any other invocation is the CDK deploy trigger: seed the site if it is new, then rebuild it.
 */
import { join } from "node:path";
import { CloudFrontClient, CreateInvalidationCommand } from "@aws-sdk/client-cloudfront";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { S3Client } from "@aws-sdk/client-s3";
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { createApi } from "./api.ts";
import { Cms } from "./cms.ts";
import { S3Media } from "./media.ts";
import { S3Store } from "./s3-store.ts";
import { seedContent } from "./seed.ts";
import { loadBuiltinThemes } from "./theme.ts";
import { CognitoUsers, type Role } from "./users.ts";

const env = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

const s3 = new S3Client({});
const cloudfront = new CloudFrontClient({});
const siteUrl = env("SITE_URL");

async function invalidate() {
  await cloudfront.send(
    new CreateInvalidationCommand({
      DistributionId: env("SITE_DISTRIBUTION_ID"),
      InvalidationBatch: {
        CallerReference: `${Date.now()}-${Math.random()}`,
        Paths: { Quantity: 1, Items: ["/*"] }, // a wildcard is billed as one path
      },
    }),
  );
}

const cms = new Cms({
  content: new S3Store(s3, env("CONTENT_BUCKET")),
  site: new S3Store(s3, env("SITE_BUCKET")),
  siteUrl,
  builtinThemes: loadBuiltinThemes(join(env("LAMBDA_TASK_ROOT"), "themes")),
  invalidate,
});
const api = createApi({
  cms,
  media: new S3Media(s3, env("MEDIA_BUCKET"), Number(env("MAX_UPLOAD_MB")) * 1024 * 1024),
  users: new CognitoUsers(new CognitoIdentityProviderClient({}), env("USER_POOL_ID")),
  siteUrl,
  invalidate,
});

/** API Gateway flattens the claim array to "[admin editor]". */
export function roleOf(groups: unknown): Role | undefined {
  const names = String(groups ?? "").replace(/^\[|\]$/g, "").split(/[\s,]+/);
  return names.includes("admin") ? "admin" : names.includes("editor") ? "editor" : undefined;
}

type HttpEvent = APIGatewayProxyEventV2WithJWTAuthorizer;

export async function handler(event: Partial<HttpEvent> | null): Promise<APIGatewayProxyStructuredResultV2 | object> {
  if (!event?.requestContext?.http) {
    const result = await cms.deploy(seedContent(env("SITE_NAME"), env("DEFAULT_THEME")));
    console.log(JSON.stringify({ level: "info", message: "site rebuilt", ...result }));
    return result;
  }
  const { requestContext, rawPath, queryStringParameters, body, isBase64Encoded } = event as HttpEvent;
  const claims = requestContext.authorizer.jwt.claims;
  const res = await api({
    method: requestContext.http.method,
    path: rawPath,
    query: queryStringParameters ?? {},
    body: body && isBase64Encoded ? Buffer.from(body, "base64").toString("utf8") : body,
    user: { id: String(claims["cognito:username"]), email: String(claims.email), role: roleOf(claims["cognito:groups"]) },
  });
  return {
    statusCode: res.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    body: JSON.stringify(res.body),
  };
}
