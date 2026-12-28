# Sanjeevini Charitable Trust

A responsive charity website with an owner-only editor, a private inbox Cloudflare D1 and R2 storage. The app runs on the Vinext and Cloudflare Workers runtime. The homepage and editor are served by app routes. A static file host alone cannot run them.

## Local setup

Use Node 22.13 or later with npm. Run `npm ci`, then `npm run dev`. Open the URL printed by the development server. On a portable localhost checkout the bundled development identity is `seedy@sites.test`. To test the editor locally, add `TRUST_EDITOR_EMAIL=seedy@sites.test` to an untracked `.dev.vars` and use the local sign-in link at `/admin`. Never use this test identity on a hosted site.

Run `node check.mjs`, `node test-community.mjs`, `node test-backend.mjs`, `npx tsc --noEmit` and `npm run build`. The backend tests use a disposable Miniflare R2 bucket and synthetic users. Build output lives in `dist` and is ignored by Git.

## Trust office

1. Open `/admin` with the owner account. In **Impact map**, choose **Add location**, enter the project details, tap the map and apply. Pin positions are approximate percentages of the illustrated map. Use the two numeric fields for fine adjustments.
2. Save the draft, preview it, then publish to update this site's content. Edits stay in the current tab until saved. A saved draft is shared across the owner's sessions. A conflicting write prompts a reload. Export JSON saves the current text and media references, excluding image bytes and enquiries.
3. Events use India time. Verified events show a registration enquiry and a one-hour Google Calendar link. The dashboard can remove all labelled sample locations, articles and events in one edit.
4. Documents without attachments accept requests. Add approved PDFs to enable downloads. Photos support JPEG, WebP and PNG. Upload limit is 10 MB per file. Unlinking a file removes visitor access when published, but keeps the stored object for recovery. An operator must purge unused files separately.
5. Contact messages and document requests appear under **Enquiries**. Volunteer applications go to **Applications**. Mark handled, reopen, delete or reply through your mail app. WhatsApp and external email drafts are separate. No automatic emails are sent.
6. The donation button opens the trust's existing live Razorpay page. The payment destination stays fixed in the source. Payment confirmations, donor accounting and receipts stay with the payment provider.

## Hosting and launch

- Deploy the generated worker with its client assets, a D1 database bound as `DB`, an R2 bucket bound as `BUCKET`, and the owner email set as a server-side secret named `TRUST_EDITOR_EMAIL`. Keep the bucket private. Drafts, published JSON, media and enquiries are stored separately. The starter content in `public/content.js` is used until the first publication.
- The hosted app relies on the Sites identity gateway to strip untrusted headers and inject authenticated user details. Do not expose a raw worker endpoint with these identity headers enabled. Replace the authentication adapter with verified server sessions for another host. Never commit secrets, uploaded records or enquiries.
- Publishing content does not change the site's audience or DNS. Before public release, remove samples, check image and quote permissions, replace dated figures and confirm contacts, locations, policies and document validity with trustees. Historical statistics, quotations and the Bengaluru and Mysuru listings came from the previous website. No registration or tax certificates are bundled.
- Add public abuse protection and a retention policy for messages and uploaded files before a broad rollout. The dashboard has a member role and an owner role. Automated payment reconciliation is outside this release.

## Running the community features

- Apply the generated SQL in `drizzle/` to local D1 after building. Run `node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_ambitious_umar.sql` once for a clean checkout. The hosting service applies production migrations.
- Visitors can browse, donate and apply without joining. Members see requests tied to their sign-in ID, with optional alerts inside their dashboard. A matching email does not grant access to guest submissions or another login provider's history. Site deletion removes the profile and its linked requests. It leaves general inbox messages and the underlying Google or ChatGPT account intact.
- In **Applications**, open a request, write a response, then save. For a certificate, letter or report, select the document, verify participation or delivery, enter the approved wording and mark completed. Signed-in applicants can print or save the result as PDF. For guests, use Reply by email and attach the saved PDF manually. These printable records carry no digital signature. Verify guest identity before sharing a document.
- In **Donation methods**, attach the trust QR image for amounts below ₹1,00,000 and complete all four bank fields for ₹1,00,000 and above. Check the account and payee independently, then save and publish. Payment details are public once published. Never upload private credentials. Transfers are manual. The site does not verify payment or generate receipts.
- In **Photo gallery** or **Review photos**, enter an album name and select multiple images. The browser resizes the longest side to at most 2048 px and encodes WebP. Review captions, consent and album names, approve and publish. Reuse that exact album name in an event and its blog article. Images used by a page directly must be removed from those references before returning them to review.

## Optional Google setup

The default sign-in uses the hosting gateway. The two optional integrations below work independently. Configure public app identifiers as hosting environment variables and redeploy. Never put OAuth client secrets, private keys or service-account files in the site.

1. Create a project in [Firebase](https://console.firebase.google.com/), register a web app and enable Google plus email-link sign-in in Authentication. Authorize the deployed hostname, and any later custom domain, in Authentication settings. Set `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` and `FIREBASE_API_KEY` using that web app's configuration. The member SDK uses Google sign-in or a single-use link sent by Firebase. The server checks Firebase ID tokens with Identity Toolkit. Verify that the API key configuration allows those server requests. Firebase accounts never grant editor access.
2. In the same project in [Google Cloud](https://console.cloud.google.com/), enable Drive API and Google Picker API. Configure OAuth consent for the owner and create a Web client with the exact HTTPS site origin. Set `GOOGLE_CLIENT_ID`, `PICKER_APP_ID` (numeric project number) and `PICKER_KEY` (browser key restricted to Picker and approved origins). For a project in testing, add the owner as a test user. The picker requests `drive.file` separately when opened from the owner panel. The import reads selected images into the browser and sends WebP copies to the review queue.
3. Test Google popup, email link, sign-out, deletion and a small Drive import with a test account before rollout. Email-link delivery and Google OAuth depend on the configured project and provider limits.

Provider references: [Firebase email link](https://firebase.google.com/docs/auth/web/email-link-auth), [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), [Google Picker](https://developers.google.com/workspace/drive/picker/guides/sample).

## Assets and sources
- Sunset photo by Chloe, https://unsplash.com/photos/YkGeGP4HxbY
- Trust and trustee photos from the existing website, originally hosted at https://github.com/ipranayy/SanjeeviniCharitable
- Meadow photo by Bryan White, https://unsplash.com/photos/PKv7eyhy26M
- Forest photo from Unsplash, https://images.unsplash.com/photo-1441974231531-c6227db76b6e
- Map adapted for this site from the Survey of India public domain boundaries at https://commons.wikimedia.org/wiki/File:States_of_India_(Survey_of_India).svg
- DM Sans and DM Serif Display are self-hosted with their open font licenses in `public/fonts/`.
