# Sanjeevini Charitable Trust

This is a standalone, responsive website for Sanjeevini Charitable Trust, Bengaluru. The complete public site lives in `dist/`. Serve that folder with any static web server. There is no build step, database, account requirement or private API key.

## Local development

Run `python3 -m http.server 8080 --directory dist` from this directory and open http://localhost:8080/. Run `node check.mjs` to check asset references and content before releasing changes.

## Updating the website

- Edit `dist/content.js` for programme slides, gallery captions, city details, historical statistics and stories. The images for the three homepage slides and the initial homepage copy are in `dist/index.html`.
- Replace the sample blog and event stories with approved copy. Set the sample flag to false only for approved material. All three current articles are illustrative.
- The participation, events and sponsor numbers come from the earlier site. Confirm reporting dates, the programmes, permissions to use images of children, and current locations with trustees before public launch. The map shows only the two cities in the previous event listings. The markers represent approximate city locations.
- The volunteer form prepares a draft in WhatsApp or email. It does not store applications. A visitor has to send the draft themselves. The donation link opens the existing live Razorpay page. Payment confirmation, donor tracking and receipt issuance stay outside this site.
- Contact details, trustees and policy links are in `dist/index.html`. The volunteer email and phone number are also in `dist/site.js`. Review all destinations before launch. No live donations are needed for link testing.
- Legacy links for /#/donate, /#/trustees, /#/gallery and /#/events open the matching section or dialog.
- Deploy only `dist/` as static assets. Do not commit credentials or personal donor data.

## Assets and sources

- Trust and trustee photos from the existing website, originally hosted at https://github.com/ipranayy/SanjeeviniCharitable
- Meadow photo by Bryan White, https://unsplash.com/photos/PKv7eyhy26M
- Forest photo from Unsplash, https://images.unsplash.com/photo-1441974231531-c6227db76b6e
- Map adapted for this site from the Survey of India public domain boundaries at https://commons.wikimedia.org/wiki/File:States_of_India_(Survey_of_India).svg
- DM Sans and DM Serif Display are self-hosted with their open font licenses in `dist/fonts/`.
