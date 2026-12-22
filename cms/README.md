# cms

A lightweight CMS that publishes plain static HTML, CSS and JavaScript. It runs entirely on serverless AWS: S3 is the database and the web host, one Lambda function does the work, and CloudFront serves the result. Every tenant gets its own isolated stack, described by one small JSON document in a tenant registry.

## Try it locally

No AWS account needed:

```sh
cd cms
npm install
npm run dev     # admin http://localhost:4000, site http://localhost:4001
```

Data is kept in `.data/`; delete that directory to start over.

## What it does

- **Pages and posts**: create, edit, delete, preview, publish and unpublish, in Markdown or HTML. Editing a live page changes nothing for visitors until it is published again. Every save can be restored from History.
- **HTML, CSS and JavaScript**: each page can carry its own CSS and JavaScript, or be a complete HTML document (template "None").
- **Blog**: list with pages, tag pages, RSS feed.
- **Themes**: three built in (Starter, Midnight, Journal) with adjustable settings. Copy one in the admin to edit its templates and styles.
- **Media library**: files upload straight to S3. The CMS warns before deleting a file that is in use.
- **Site**: menus, SEO and social tags, sitemap, robots.txt, custom 404 page (publish a page at `404`), redirects (added automatically when a published page moves), custom code in head and footer.
- **Users**: admins manage everything; editors manage pages, posts and media.

Not included: scheduled publishing, forms, comments, site search, image resizing, multi-factor sign-in.

## Deploying tenants

You need AWS credentials (`AWS_PROFILE`, `AWS_REGION`) and `npx cdk bootstrap` once per account and region you deploy to.

```sh
npm run cms -- init                                                   # once: creates the tenant registry
npm run cms -- add acme siteName="Acme Inc" adminEmail=owner@acme.com
npm run cms -- deploy acme                                            # prints SiteUrl and AdminUrl
```

The address in `adminEmail` receives an invitation with a temporary password. The new site starts with a few sample pages.

```sh
npm run cms -- list
npm run cms -- set acme maxUploadMb=200      # change the config, then deploy again
npm run cms -- put acme.json                 # or manage configs as files
npm run cms -- diff acme
npm run cms -- deploy --all -- --concurrency 4 --require-approval never
npm run cms -- help
```

Run `deploy --all` after upgrading the CMS code. Each deployment also rebuilds the tenant's site, so changes to built-in themes go live. If a site no longer renders, its deployment fails and rolls back.

### Tenant configuration

| Key | Meaning |
|---|---|
| `id` | Lowercase name; the stack is `Cms-<id>` |
| `siteName`, `theme` | Starting title and theme. Later changes are made in the admin |
| `adminEmail` | First admin user. Changing it later replaces that user |
| `account`, `region` | Where to deploy. Default: those of your credentials |
| `domainName` | Address of the site. Without it, a `cloudfront.net` address is used |
| `redirectDomains` | Extra names, such as `["www.acme.com"]`, that redirect to `domainName` |
| `adminDomainName` | Address of the admin |
| `hostedZoneId`, `hostedZoneName` | Route 53 zone: DNS records and the certificate are created for you. The certificate needs `region` to be `us-east-1` |
| `certificateArn` | Existing certificate in us-east-1, for other regions or DNS hosted elsewhere |
| `retainData` | Default `true`: `destroy` keeps content, media and users |
| `maxUploadMb` | Default 50 |
| `tags` | AWS tags for every resource |

[`tenants/example.json`](tenants/example.json) shows a tenant with custom domains. With DNS hosted elsewhere, point your names at the `SiteCdnDomain` and `AdminCdnDomain` outputs.

The registry is a versioned S3 bucket with one `tenants/<id>.json` per tenant. To deploy from files instead, for example in CI, set `CMS_TENANTS_DIR=path/to/dir`.

### Removing a tenant

`npm run cms -- destroy acme`, then `npm run cms -- remove acme`. With `retainData` on, the content bucket, media bucket and user pool stay in the account. To delete them too, set `retainData=false` and deploy before you destroy.

## How it works

```
visitors -> CloudFront (site)  -> site bucket (generated files), media bucket
editors  -> CloudFront (admin) -> admin files
                               -> /api/* -> API Gateway (Cognito sign-in check) -> Lambda -> buckets
```

**S3 as the database.** The content bucket holds one JSON document per page, theme and settings object. Conditional writes (`If-Match`, `If-None-Match`) stop editors from overwriting each other and keep page addresses unique. Bucket versioning is the page history.

| Key | Content |
|---|---|
| `pages/<id>.json` | Working copy |
| `published/<id>.json` | What is live |
| `paths/<path>.json` | Which page owns an address |
| `themes/<id>.json`, `settings.json` | Tenant's own themes, site settings |
| `locks/publish.json` | Held while publishing |

**Publishing** renders the whole site from `published/`, uploads only the files that changed, removes stale ones and clears the CDN. It runs under a lock, and rendering happens before anything is saved, so a broken theme is rejected instead of published. An interrupted publish is repaired by the next one, or by *Settings > Rebuild site*. The site bucket holds nothing that cannot be regenerated.

**Limits.** A publish must finish within Lambda's 29 seconds and reads every live page on a cold start, so this design suits sites of up to a few thousand pages.

**Security.** Editors can publish any HTML and JavaScript; treat them as trusted authors of the site. The admin has its own domain and a strict content security policy, so scripts on the site cannot reach admin sessions. Themes are Liquid templates and cannot run code on the server. Drafts are never public, except that a preview gets an unguessable address that stops working within about two days. A removed user's session ends within 15 minutes.

## Writing a theme

Copy one in the admin, or add a directory to `themes/` to ship it to every tenant.

| File | Purpose |
|---|---|
| `theme.json` | Name, description, settings, and optionally `extends` with a built-in theme to inherit from |
| `layout.liquid` | Page frame. Must output `{{ head \| raw }}`, `{{ content \| raw }}` and `{{ foot \| raw }}` |
| `page.liquid`, `post.liquid`, `list.liquid`, `404.liquid` | Page types |
| `page.<name>.liquid` | Extra templates authors can choose |
| `partials/*.liquid`, `assets/*` | Includes; CSS, JavaScript and SVG files |

Templates use [Liquid](https://liquidjs.com). Available values: `site` (`title`, `tagline`, `logo`, `menus.main`, `menus.footer`, ...), `settings` (from `theme.json`), `posts`, and `page` or `list`. Output is escaped unless you add `| raw`. Link to assets with `{{ 'style.css' | asset_url }}` and to tags with `{{ tag | tag_url }}`.

## Development

```
src/      model, S3 store, renderer, CMS logic, API, Lambda handler, dev server, tenant registry
admin/    admin UI: plain JavaScript modules, no build step
themes/   built-in themes
infra/    CDK app, tenant and registry stacks, CloudFront router
cli/      operator commands
test/     vitest
```

```sh
npm test
npm run typecheck
CMS_TENANTS_DIR=tenants npm run cms -- synth example     # templates without AWS credentials
```
