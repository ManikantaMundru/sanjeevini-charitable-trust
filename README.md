# Sanjeevini Charitable Trust

A responsive charity website with an owner-only editor, a private inbox and R2 storage. The app runs on the Vinext and Cloudflare Workers runtime. The homepage and editor are served by app routes. A static file host alone cannot run them.

## Local setup

Use Node 22.13 or later with npm. Run `npm ci`, then `npm run dev`. Open the URL printed by the development server. On a portable localhost checkout the bundled development identity is `seedy@sites.test`. To test the editor locally, add `TRUST_EDITOR_EMAIL=seedy@sites.test` to an untracked `.dev.vars` and use the local sign-in link at `/admin`. Never use this test identity on a hosted site.

Run `node check.mjs`, `node test-backend.mjs`, `npx tsc --noEmit` and `npm run build`. The backend tests use a disposable Miniflare R2 bucket and synthetic users. Build output lives in `dist` and is ignored by Git.

## Trust office

1. Open `/admin` with the owner account. In **Impact map**, choose **Add location**, enter the project details, tap the map and apply. Pin positions are approximate percentages of the illustrated map. Use the two numeric fields for fine adjustments.
2. Save the draft, preview it, then publish to update this site's content. Edits stay in the current tab until saved. A saved draft is shared across the owner's sessions. A conflicting write prompts a reload. Export JSON saves the current text and media references, excluding image bytes and enquiries.
3. Events use India time. Verified events show a registration enquiry and a one-hour Google Calendar link. The dashboard can remove all labelled sample locations, articles and events in one edit.
4. Documents without attachments accept requests. Add approved PDFs to enable downloads. Photos support JPEG, WebP and PNG. Upload limit is 10 MB per file. Unlinking a file removes visitor access when published, but keeps the stored object for recovery. An operator must purge unused files separately.
5. Contact messages, document requests and volunteer applications appear under **Enquiries**. Mark handled, reopen, delete or reply through your mail app. WhatsApp and external email drafts are separate. No automatic emails are sent.
6. The donation button opens the trust's existing live Razorpay page. The payment destination stays fixed in the source. Payment confirmations, donor accounting and receipts stay with the payment provider.

## Hosting and launch

- Deploy the generated worker with its client assets, an R2 bucket bound as `BUCKET`, and the owner email set as a server-side secret named `TRUST_EDITOR_EMAIL`. Keep the bucket private. Drafts, published JSON, media and enquiries are stored separately. The starter content in `public/content.js` is used until the first publication.
- The hosted app relies on the Sites identity gateway to strip untrusted headers and inject authenticated user details. Do not expose a raw worker endpoint with these identity headers enabled. Replace the authentication adapter with verified server sessions for another host. Never commit secrets, uploaded records or enquiries.
- Publishing content does not change the site's audience or DNS. Before public release, remove samples, check image and quote permissions, replace dated figures and confirm contacts, locations, policies and document validity with trustees. Historical statistics, quotations and the Bengaluru and Mysuru listings came from the previous website. No registration or tax certificates are bundled.
- Add public abuse protection and a retention policy for messages and uploaded files before a broad rollout. Staff roles, Google accounts and transaction processing are outside this release.

## Assets and sources
- Sunset photo by Chloe, https://unsplash.com/photos/YkGeGP4HxbY
- Trust and trustee photos from the existing website, originally hosted at https://github.com/ipranayy/SanjeeviniCharitable
- Meadow photo by Bryan White, https://unsplash.com/photos/PKv7eyhy26M
- Forest photo from Unsplash, https://images.unsplash.com/photo-1441974231531-c6227db76b6e
- Map adapted for this site from the Survey of India public domain boundaries at https://commons.wikimedia.org/wiki/File:States_of_India_(Survey_of_India).svg
- DM Sans and DM Serif Display are self-hosted with their open font licenses in `public/fonts/`.
