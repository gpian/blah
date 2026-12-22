import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Annotations, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as route53 from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import { BucketDeployment, CacheControl, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Trigger } from "aws-cdk-lib/triggers";
import type { Construct } from "constructs";
import type { TenantConfig } from "../src/tenants.ts";

export interface TenantStackProps extends StackProps {
  tenant: TenantConfig;
}

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/**
 * Everything one tenant needs, shared with no other tenant.
 *
 *   visitors -> CloudFront (site)  -> site bucket, media bucket
 *   editors  -> CloudFront (admin) -> admin bucket, /api/* -> API Gateway -> Lambda -> buckets
 *
 * The admin has its own distribution, and so its own origin, because pages may contain
 * scripts written by editors. Those must not run where admin sign-ins are stored.
 */
export class TenantStack extends Stack {
  constructor(scope: Construct, id: string, props: TenantStackProps) {
    super(scope, id, props);
    const { tenant } = props;
    if (!existsSync(path(`../themes/${tenant.theme}/theme.json`))) {
      throw new Error(`tenant ${tenant.id}: there is no built-in theme named ${tenant.theme}`);
    }
    const { ViewerProtocolPolicy, CachePolicy, OriginRequestPolicy, ResponseHeadersPolicy } = cloudfront;

    // ---- storage -------------------------------------------------------------
    const bucketDefaults = {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    };
    const disposable = { ...bucketDefaults, removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true };
    const precious = { ...(tenant.retainData ? { ...bucketDefaults, removalPolicy: RemovalPolicy.RETAIN } : disposable), versioned: true };

    const content = new s3.Bucket(this, "Content", {
      ...precious,
      lifecycleRules: [
        // Page history: the newest 50 revisions always stay, older ones for a year.
        { noncurrentVersionExpiration: Duration.days(365), noncurrentVersionsToRetain: 50, expiredObjectDeleteMarker: true },
        { prefix: "locks/", noncurrentVersionExpiration: Duration.days(1) },
      ],
    });
    const media = new s3.Bucket(this, "Media", {
      ...precious,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(30), expiredObjectDeleteMarker: true }],
      // Browsers upload straight to the bucket. The signed form is the permission, so any origin may send it.
      cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ["*"], allowedHeaders: ["*"], maxAge: 3000 }],
    });
    const site = new s3.Bucket(this, "Site", {
      ...disposable,
      lifecycleRules: [{ prefix: "_preview/", expiration: Duration.days(1) }],
    });
    const adminFiles = new s3.Bucket(this, "AdminFiles", disposable);

    // ---- domains -------------------------------------------------------------
    const siteDomains = [tenant.domainName, ...tenant.redirectDomains].filter((d) => d !== undefined);
    const adminDomains = tenant.adminDomainName ? [tenant.adminDomainName] : [];
    const allDomains = [...siteDomains, ...adminDomains];
    const zone =
      tenant.hostedZoneId && tenant.hostedZoneName
        ? route53.HostedZone.fromHostedZoneAttributes(this, "Zone", { hostedZoneId: tenant.hostedZoneId, zoneName: tenant.hostedZoneName })
        : undefined;
    const certificate = tenant.certificateArn
      ? acm.Certificate.fromCertificateArn(this, "Certificate", tenant.certificateArn)
      : zone && allDomains.length
        ? new acm.Certificate(this, "Certificate", {
            domainName: allDomains[0]!,
            subjectAlternativeNames: allDomains.slice(1),
            validation: acm.CertificateValidation.fromDns(zone),
          })
        : undefined;
    const withDomains = (domainNames: string[]) => (domainNames.length ? { domainNames, certificate } : {});

    // ---- public site -----------------------------------------------------------
    const router = new cloudfront.Function(this, "SiteRouter", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        readFileSync(path("site-router.js"), "utf8")
          .replace("__PRIMARY_HOST__", tenant.domainName ?? "")
          .replace("__REDIRECT_HOSTS__", tenant.redirectDomains.join(",") || "-"),
      ),
    });
    const siteOrigin = origins.S3BucketOrigin.withOriginAccessControl(site);
    const siteBehavior = {
      origin: siteOrigin,
      viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
      functionAssociations: [{ function: router, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
    };
    const siteCdn = new cloudfront.Distribution(this, "SiteCdn", {
      comment: `${tenant.id} site`,
      ...withDomains(siteDomains),
      defaultRootObject: "index.html",
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: siteBehavior,
      additionalBehaviors: {
        "/media/*": { ...siteBehavior, origin: origins.S3BucketOrigin.withOriginAccessControl(media), functionAssociations: [] },
        // The admin shows previews in a frame, so these go without X-Frame-Options.
        "/_preview/*": {
          origin: siteOrigin,
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: CachePolicy.CACHING_DISABLED,
          responseHeadersPolicy: new ResponseHeadersPolicy(this, "PreviewHeaders", {
            customHeadersBehavior: { customHeaders: [{ header: "X-Robots-Tag", value: "noindex", override: true }] },
          }),
        },
      },
      // S3 answers 403 for a missing object when the caller may not list the bucket.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: "/404.html",
        ttl: Duration.seconds(10),
      })),
    });
    const siteUrl = `https://${tenant.domainName ?? siteCdn.distributionDomainName}`;

    // ---- admin ---------------------------------------------------------------
    const api = new apigw.HttpApi(this, "Api", { apiName: `cms-${tenant.id}`, createDefaultStage: false });
    api.addStage("Live", { stageName: "$default", autoDeploy: true, throttle: { rateLimit: 50, burstLimit: 100 } });

    const csp = [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' https: data:",
      `connect-src 'self' https://cognito-idp.${this.region}.amazonaws.com https://${media.bucketRegionalDomainName}`,
      `frame-src ${siteUrl}`,
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
    const adminCdn = new cloudfront.Distribution(this, "AdminCdn", {
      comment: `${tenant.id} admin`,
      ...withDomains(adminDomains),
      defaultRootObject: "index.html",
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(adminFiles),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: new ResponseHeadersPolicy(this, "AdminHeaders", {
          securityHeadersBehavior: {
            contentSecurityPolicy: { contentSecurityPolicy: csp, override: true },
            contentTypeOptions: { override: true },
            referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.SAME_ORIGIN, override: true },
            strictTransportSecurity: { accessControlMaxAge: Duration.days(365), override: true },
          },
        }),
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.HttpOrigin(`${api.apiId}.execute-api.${this.region}.${this.urlSuffix}`),
          viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: CachePolicy.CACHING_DISABLED,
          originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });
    const adminUrl = `https://${tenant.adminDomainName ?? adminCdn.distributionDomainName}`;

    // ---- users -----------------------------------------------------------------
    const users = new cognito.UserPool(this, "Users", {
      signInAliases: { email: true },
      signInCaseSensitive: false,
      selfSignUpEnabled: false,
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      passwordPolicy: { minLength: 12, requireDigits: false, requireLowercase: false, requireSymbols: false, requireUppercase: false },
      userInvitation: {
        emailSubject: "Your website account",
        emailBody:
          `<p>You can now edit the website. Sign in at <a href="${adminUrl}">${adminUrl}</a> with your email address ` +
          "and this temporary password (valid for 7 days):</p><p><code>{####}</code></p><p>Account: {username}</p>",
      },
      removalPolicy: tenant.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: tenant.retainData,
    });
    const client = users.addClient("AdminClient", {
      authFlows: { userPassword: true },
      preventUserExistenceErrors: true,
      idTokenValidity: Duration.minutes(15), // how long a removed user or old role can linger
      accessTokenValidity: Duration.minutes(15),
      refreshTokenValidity: Duration.hours(12),
      disableOAuth: true,
    });
    const adminGroup = users.addGroup("AdminGroup", { groupName: "admin" });
    users.addGroup("EditorGroup", { groupName: "editor" });
    const firstAdmin = new cognito.CfnUserPoolUser(this, "FirstAdmin", {
      userPoolId: users.userPoolId,
      username: tenant.adminEmail,
      desiredDeliveryMediums: ["EMAIL"],
      userAttributes: [
        { name: "email", value: tenant.adminEmail },
        { name: "email_verified", value: "true" },
      ],
    });
    new cognito.CfnUserPoolUserToGroupAttachment(this, "FirstAdminRole", {
      userPoolId: users.userPoolId,
      groupName: adminGroup.groupName,
      username: firstAdmin.ref,
    });

    // ---- API function ------------------------------------------------------------
    const fn = new NodejsFunction(this, "ApiFn", {
      entry: path("../src/lambda.ts"),
      projectRoot: path(".."),
      depsLockFilePath: path("../package-lock.json"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1024,
      // API Gateway gives up after 30 seconds. Must stay below the publish lock's 60-second lease.
      timeout: Duration.seconds(29),
      logGroup: new logs.LogGroup(this, "ApiLogs", {
        retention: logs.RetentionDays.THREE_MONTHS,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        CONTENT_BUCKET: content.bucketName,
        MEDIA_BUCKET: media.bucketName,
        SITE_BUCKET: site.bucketName,
        SITE_URL: siteUrl,
        SITE_DISTRIBUTION_ID: siteCdn.distributionId,
        USER_POOL_ID: users.userPoolId,
        MAX_UPLOAD_MB: String(tenant.maxUploadMb),
        SITE_NAME: tenant.siteName,
        DEFAULT_THEME: tenant.theme,
      },
      bundling: {
        format: OutputFormat.ESM,
        target: "node24",
        minify: true,
        externalModules: [], // pin the SDK: conditional S3 deletes need a recent one
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
        commandHooks: {
          beforeBundling: () => [],
          beforeInstall: () => [],
          afterBundling: (input, output) => [`cp -R "${input}/themes" "${output}/themes"`],
        },
      },
    });
    const allow = (actions: string[], ...resources: string[]) => fn.addToRolePolicy(new iam.PolicyStatement({ actions, resources }));
    // Listing also makes S3 answer 404 instead of 403 for objects that do not exist.
    allow(["s3:ListBucket"], content.bucketArn, media.bucketArn, site.bucketArn);
    allow(["s3:ListBucketVersions"], content.bucketArn);
    allow(["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], content.arnForObjects("*"), site.arnForObjects("*"));
    allow(["s3:GetObjectVersion"], content.arnForObjects("*"));
    allow(["s3:PutObject", "s3:DeleteObject"], media.arnForObjects("media/*"));
    allow(["cloudfront:CreateInvalidation"], siteCdn.distributionArn);
    allow(
      [
        "cognito-idp:ListUsersInGroup", "cognito-idp:AdminCreateUser", "cognito-idp:AdminDeleteUser",
        "cognito-idp:AdminAddUserToGroup", "cognito-idp:AdminRemoveUserFromGroup", "cognito-idp:AdminUserGlobalSignOut",
      ],
      users.userPoolArn,
    );

    api.addRoutes({
      path: "/api/{proxy+}",
      methods: [apigw.HttpMethod.ANY],
      integration: new HttpLambdaIntegration("ApiIntegration", fn),
      authorizer: new HttpUserPoolAuthorizer("Authorizer", users, { userPoolClients: [client] }),
    });

    // About callers that use a Qualifier; the trigger gets its own grant on the version it calls.
    Annotations.of(fn).acknowledgeWarning("@aws-cdk/aws-lambda:addPermissionsToVersionOrAlias");

    // Seeds a new site, and republishes when the code, a built-in theme or a domain changed.
    new Trigger(this, "Publish", { handler: fn, timeout: Duration.minutes(1) });

    new BucketDeployment(this, "AdminDeployment", {
      destinationBucket: adminFiles,
      sources: [
        Source.asset(path("../admin")),
        Source.jsonData("config.json", { region: this.region, clientId: client.userPoolClientId }),
      ],
      cacheControl: [CacheControl.noCache()],
      logGroup: new logs.LogGroup(this, "AdminDeploymentLogs", {
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });

    // ---- DNS and outputs -------------------------------------------------------
    if (zone) {
      const point = (names: string[], cdn: cloudfront.Distribution) => {
        const target = route53.RecordTarget.fromAlias(new CloudFrontTarget(cdn));
        for (const name of names) {
          new route53.ARecord(this, `A-${name}`, { zone, recordName: `${name}.`, target });
          new route53.AaaaRecord(this, `AAAA-${name}`, { zone, recordName: `${name}.`, target });
        }
      };
      point(siteDomains, siteCdn);
      point(adminDomains, adminCdn);
    }
    new CfnOutput(this, "SiteUrl", { value: siteUrl });
    new CfnOutput(this, "AdminUrl", { value: adminUrl });
    new CfnOutput(this, "SiteCdnDomain", { value: siteCdn.distributionDomainName, description: "DNS target for the site's domains" });
    new CfnOutput(this, "AdminCdnDomain", { value: adminCdn.distributionDomainName, description: "DNS target for the admin domain" });
    new CfnOutput(this, "ContentBucket", { value: content.bucketName });
    new CfnOutput(this, "MediaBucket", { value: media.bucketName });
    new CfnOutput(this, "UserPoolId", { value: users.userPoolId });
  }
}
