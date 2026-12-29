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

Test signed-out access, non-owner denial at /admin and /api/draft, owner login, saved drafts, draft media, enquiries and fake applications. Without test keys, Razorpay opens the existing live checkout after a warning on staging. Cancel at the warning during tests. The owner draft disables the checkout and proof submissions. Never test with real money or beneficiary information.

## Direct transfer verification

1. Open Donate on the private staging site. Choose UPI or bank transfer. Test ₹99,999 and ₹1,00,000 using a fictional transaction ID or a sample JPG, PNG, WebP or PDF up to 5 MB. The staging site labels submissions as tests.
2. In the trust office, open Transfer proofs. Check the amount, method, donor contact, reference and receipt. Only an owner can review, download or delete a report. Receipts are untrusted uploads. Review them in a protected viewer.
3. Reports start as pending. In production, match the payment against the trust's bank records before marking it verified. Enter the matching bank reference. Verification generates a unique receipt. An already verified reference cannot be reused. Deleting a proof preserves a verified donation and its receipt.

Report metadata and optional documents use separate private R2 prefixes. The donation ledger and delivery queue are added automatically to D1. The original account and request migration is still required.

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

## Payments and notifications

Set these in the Worker's **Runtime variables and secrets** and deploy the saved settings. Keep secrets out of source, build variables, screenshots and chat.

| Binding | Purpose |
| --- | --- |
| `RAZORPAY_KEY_ID` | Public key ID. Staging accepts test keys and production accepts live keys. |
| `RAZORPAY_KEY_SECRET` | Secret, matching the key ID |
| `RAZORPAY_WEBHOOK_SECRET` | Separate secret matching the webhook in Razorpay |
| `EMAIL_FROM` | Example sender `receipts@notify.sanjeevinicharitabletrust.in` after verifying the sending domain |
| `RESEND_API_KEY` | Secret with sending access to that domain |
| `TRUST_EDITOR_EMAIL` | Owner, office notifications and reply address. Keep this set to the trust Gmail. |

1. Verify the sending subdomain in [Resend](https://resend.com/domains) with the exact records they provide. Preserve any existing mail records. Staging redirects all messages to the owner with a test label. Until the sender, key and owner are configured, emails are disabled and earlier submissions are not queued retroactively. New submissions and donation updates alert the office and the submitter. Application updates respect the member's request preference. The queue retries delivery up to eight attempts. Check the dashboard for failures and the provider log for bounces.
2. Check the [Razorpay dashboard](https://dashboard.razorpay.com/) capture setting. Test the checkout with test keys on staging. The existing standalone link remains available when keys are missing. It has no automatic attribution or receipt. Never pay through it in a staging test. Only site-created orders matching a captured INR payment count. Browser callbacks and webhook deliveries share the same receipt. Unfinished orders are rechecked for up to 24 hours. Access protects the entire staging host, so external webhooks cannot reach that host.
3. For production configure a webhook for `payment.captured`, `order.paid` and `refund.processed` at `https://www.sanjeevinicharitabletrust.in/api/razorpay/webhook`. Use the matching secret. Check delivery logs and reconcile against the provider statement. The office reports net amounts after recorded refunds. Refunds invalidate the original receipt. The site does not initiate refunds or capture authorized charges.
4. Signed-in gifts are linked using the authenticated account at submission time. Guest payments remain separate even if an email matches. Receipts are payment acknowledgements. The dashboard and office support printing or saving as PDF. Guest transfer donors need email delivery or manual follow-up.
5. In staging, submit a fictional application, update its status, verify a fake transfer and check the owner inbox. Test a signed-in checkout, a guest checkout and the same callback twice. Confirm the test watermark and one receipt per verified payment. Reconcile totals against the register.

## Production deployment

Keep the existing staging Worker and Access policy intact. Use the complete repository on a reviewed commit. Production has a separate entry point, generated assets, database and private bucket. The public switch defaults to closed. The build does not change DNS.

1. In the trust Cloudflare account create D1 `sanjeevini-production` and private R2 `sanjeevini-production-media`. Keep public R2 access disabled. Leave the private staging Worker connected to its own branch.
2. For the new Worker connect the same repository using the settings below. Disable non-production branch builds. The deploy command runs the checks and build, checks D1 names and the approved production ID, bundles the Worker, applies pending D1 migrations, then deploys. The build token needs access to D1 and the private R2 bindings. If Wrangler cannot select the trust account, set `CLOUDFLARE_ACCOUNT_ID` as a build variable. Never add runtime credentials as build variables.

| Setting | Initial production deployment |
| --- | --- |
| Worker name | `sanjeevini-production` |
| Production branch | `cloudflare-production` |
| Root directory | `/cloudflare` |
| Build command | Leave empty |
| Deploy command | `node deploy.mjs` for normal deployments. Use `node deploy.mjs --import` only for the initial content import. |

If the first build says **root directory not found**, check the branch on the failed build first. The deployment folder exists on `cloudflare-production`. In Settings → Builds, save that branch and set the root path to `/cloudflare`. Start a fresh build of the latest production commit. [Retry](https://developers.cloudflare.com/api/builds/methods/retry/) uses the original branch and commit, even after a settings change. The deploy log should show the production preflight before database discovery.

For an offline build from the cloudflare directory, install dependencies with `npm ci`, set `PRODUCTION_D1_ID` and `STAGING_D1_ID` in the shell and run `node deploy.mjs --dry-run --import`. No remote migration or deploy runs in this mode. The production ID fingerprint is in deploy.mjs. Update it only after reviewing a database replacement.

3. Create a separate Cloudflare Access application for the entire `admin.sanjeevinicharitabletrust.in` hostname, restricted to the owner. Configure production runtime `ACCESS_TEAM`, this application's `ACCESS_AUD` and `TRUST_EDITOR_EMAIL`. Add just the admin hostname as a Worker custom domain once DNS is active. Check signed-out access, then open `https://admin.sanjeevinicharitabletrust.in/admin`. Public hostnames ignore Access identities and cannot act as the owner.
4. Configure Firebase runtime `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` and `FIREBASE_API_KEY`. Authorize the public hostnames in Firebase Authentication. Configure `PICKER_KEY`, `GOOGLE_CLIENT_ID` and `PICKER_APP_ID` for office Drive imports and allow the admin HTTPS origin in Google settings. No OAuth client secret is used. Configure payments and email above.
5. Approve photos and publish reviewed edits inside private staging first. With empty production storage, use **Overview → Import published staging content as a draft**. This copies referenced media, public documents, QR and website settings. It skips sample entries, pending photos, private reports, applications, payments and accounts. A changed source or existing draft stops the import. Review the private draft, verify bank details, figures, documents, contacts, quotes and permissions. Publish it in the office, change the deploy command to `node deploy.mjs` and redeploy to detach the staging source. Confirm the production homepage has published content before opening it.

### Check production after the import

Keep the production deploy command at `node deploy.mjs`. Check the latest successful build on `cloudflare-production` and open the Worker bindings. Confirm that `DB` points to `sanjeevini-production`, `BUCKET` points to `sanjeevini-production-media` and `STAGING_SOURCE` is absent. The import button also disappears when a draft exists, so its absence alone cannot confirm that staging was detached.

Open the production office and check a published photo. Under Overview → Service settings, “Email configured” confirms the presence of the required settings. Verify actual delivery separately in Resend. Keep the public launch switch off until the domain cutover.

## Domain switch and rollback

Keep GoDaddy as registrar. Back up its current DNS zone and check for any newer records. In the trust Cloudflare account add the domain, review scanned records and preserve the old host with DNS-only records initially. The migration snapshot shows `A @ 75.2.60.5` and `CNAME www sanjeevinicharitabletrust.netlify.app`. The registrar's old NS and SOA are managed separately. Preserve all mail and verification records. Follow [Cloudflare full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/) for DNSSEC and nameserver changes. Confirm Netlify still serves both addresses after activation.

When ready, set `PUBLIC_ENABLED=yes` on the production Worker and deploy the settings. At cutover, replace only the conflicting website records in Cloudflare with [Worker custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) for www first and the apex second. Leave the public hosts outside Access. Check HTTPS, redirects, guest browsing, sign-in, proof submission, webhook delivery, receipt emails and denied guest access to office APIs. Keep the old hosting available. For rollback remove the two public custom domains, restore the previous DNS-only records in the active zone, and reconcile outstanding payments. Preserve D1, R2 and the office.

## One-paste setup for the production Worker

After both builds are ready, sign in to the staging Worker as the owner and open `/admin/setup/<production-AUD>`. Only the pinned production Access audience is accepted. The page copies ten allowlisted settings for Cloudflare Access, the trust contact and sender, Firebase web sign-in and Google Picker. Review any missing values. Save the copied text as one **Secret** called `TRUST_CONFIG` under the production Worker's runtime settings. Do not paste that text into an issue or commit it. If the Access application is replaced, review the new audience and update its SHA-256 fingerprint in settings.mjs.

Individual runtime settings still take precedence. Use dedicated secrets for Resend, Razorpay's key secret and the webhook secret. The export excludes them, the Razorpay key ID, all OAuth client secrets, storage bindings and the public launch switch. Authorize the production origins in Firebase and Google Cloud separately. The scheduled handler uses the same sender configuration as incoming requests.
