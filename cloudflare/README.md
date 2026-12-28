# Private Cloudflare staging

Use this folder from the trust's own Cloudflare account. It is a separate Worker for testing, without production routes. It shares the repository's HTML, public assets, backend and SQL migrations. Its authentication is independent of the hosted Sites gateway. It does not copy existing records, contacts or uploaded objects.

## Prepare

Use Node 22.13+ and run commands from this directory. Keep test data fictional.

1. Sign in to the new trust account. Verify the account ID in the dashboard and with `npx wrangler whoami` after installing dependencies and signing in via `npx wrangler login`. Set `CLOUDFLARE_ACCOUNT_ID` in the environment to the trust's account ID before creating resources. Stop if it does not match.
2. Create a new D1 database called `sanjeevini-staging` and set the environment variable `STAGING_D1_ID` to its UUID. Create a private R2 bucket called `sanjeevini-staging-media` after reviewing any activation or billing prompts. Do not enable public bucket URLs.
3. Run these checks before deployment.

```sh
npm ci
node test.mjs
node prepare.mjs
npx wrangler deploy --dry-run --outdir generated/bundle
```

The generated configuration is ignored by Git. Rerun prepare after any source, asset or account change. Use the whole repository as the checkout, with `cloudflare` as the working directory.

## First deployment

Apply migrations only to the new staging database. Confirm the account and database in the generated config first.

```sh
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

The Worker denies requests until configured. In the Worker dashboard, protect its entire workers.dev hostname with Cloudflare Access. Allow only approved tester emails. Use a single application covering every path, with no bypass policies. Configure these Worker secrets through the dashboard and deploy the saved settings.

- `ACCESS_TEAM` is the team slug alone, without the cloudflareaccess.com suffix.
- `ACCESS_AUD` is the exact audience tag for this staging application.
- `TRUST_EDITOR_EMAIL` is the one approved owner's email, also allowed by the Access policy.

Test signed-out access, non-owner denial at /admin and /api/draft, owner login, saved drafts, draft media, enquiries and fake applications. Razorpay opens the existing live checkout after a warning on staging. Cancel at the warning during tests. The owner draft disables the checkout and proof submissions. Never test with real money or beneficiary information.

## Direct transfer verification

1. Open Donate on the private staging site. Choose UPI or bank transfer. Test ₹99,999 and ₹1,00,000 using a fictional transaction ID or a sample JPG, PNG, WebP or PDF up to 5 MB. The staging site labels submissions as tests.
2. In the trust office, open Transfer proofs. Check the amount, method, donor contact, reference and receipt. Only an owner can review, download or delete a report. Receipts are untrusted uploads. Review them in a protected viewer.
3. Reports start as pending. In production, match the payment against the trust's bank records before marking it verified. This queue neither captures funds nor issues receipts. Delete test reports after checking them.

Report metadata and optional documents use separate private R2 prefixes. No additional database migration is required.

## GitHub deployment settings

| Setting | Staging value |
| --- | --- |
| Worker name | `sanjeevini-charitable-trust` |
| Production branch for this Worker | `cloudflare-staging` |
| Root directory | `/cloudflare` |
| Build command | `node test.mjs && node prepare.mjs` |
| Deploy command | `npx wrangler deploy` |
| Build variables | `CLOUDFLARE_ACCOUNT_ID` and `STAGING_D1_ID` |

Keep the GitHub connection and build token active. Keep previews and non-production branch deployments disabled. Check the commit and branch in Deployments after each push. A successful build alone does not initialize D1 or configure Access. Apply the migrations separately to the staging database and verify the access policy before testing forms.

## Before public launch

Keep this preview private. A production deployment needs separate resources, guest access for browsing and donations, public member login, continued owner-only checks for private data, approved content and a tested migration plan. Keep the existing domain untouched until that review.

[Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Access verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
