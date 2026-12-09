# Apps Script Backend Setup

The Apps Script source for this system lives in this folder. It is designed to be bound to one private Google Sheet.

## One-time setup

1. Create a new blank Google Spreadsheet and keep it private.
2. Open Extensions → Apps Script.
3. Replace the default Code.gs contents with the repository's apps-script/Code.gs.
4. Open Project Settings and enable “Show appsscript.json manifest file”.
5. Replace the manifest with apps-script/appsscript.json.
6. Save the project and return to the spreadsheet.
7. Reload the spreadsheet. The Guest Operations menu should appear.
8. Run Guest Operations → Setup / verify database tabs.
9. Authorize the requested Google Sheets and Drive permissions.
10. Copy the gateway secret shown in the setup alert. Put it in Netlify as GUEST_GAS_GATEWAY_SECRET. Do not paste it into frontend code or commit it to GitHub.

Setup creates the required tabs and stores the spreadsheet ID and HMAC signing secret in Script Properties. It does not overwrite existing rows. If a database tab already exists with a mismatched header, setup stops and reports the tab; resolve the schema deliberately rather than allowing silent data loss.

## Deploy the website to Netlify first

The current public invitation URL is a GitHub Pages project URL. GitHub Pages does not execute Netlify Functions and does not apply this branch's `netlify.toml` redirects. The personalized route and backend gateway therefore require a Netlify deployment.

Create a Netlify site connected to this repository and deploy `feat/guest-operations-foundation` as a preview first. Confirm that `/i/test-token`, `/station/check-in`, `/station/souvenir`, `/api/guest`, and `/api/station` resolve as expected before configuring real secrets. The page's `<base href="/">` assumes the site is deployed from the host root. Keep the GitHub Pages URL intact until the Netlify preview is accepted.

## Deploy the Web App

1. In Apps Script, choose Deploy → New deployment.
2. Select Web app.
3. Execute as the deploying user.
4. Access: anyone, including anonymous users, if the Google account's policy permits it.
5. Deploy and copy the production URL ending in /exec. Do not use the /dev test URL for the public site.
6. Add the URL to Netlify as GAS_WEB_APP_URL.
7. Add the secret from step 10 as GUEST_GAS_GATEWAY_SECRET.
8. Redeploy the Netlify site after setting environment variables.

The web app must be able to execute as its deploying account because it reads and writes the private event spreadsheet. Its public entry point is protected by the gateway secret; it still exposes only the allowlisted guest and station operations in Code.gs.

Some Google Workspace administrators may disable anonymous Web App deployments. If the account does not permit the required access mode, stop and revisit the backend architecture; do not weaken spreadsheet access controls.

## Configure the event

In CONFIG, set:

- SITE_URL: the exact public HTTPS Netlify site URL or final custom domain.
- CHECKIN_START_ISO and CHECKIN_END_ISO.
- SOUVENIR_START_ISO and SOUVENIR_END_ISO.
- RSVP_CUTOFF_ISO if a cutoff is required.
- CHALLENGE_TTL_SECONDS (default 60).

Use ISO 8601 timestamps with an explicit Jakarta offset, for example 2027-08-14T14:30:00+07:00. Do not leave the operational windows blank in production; the API intentionally fails closed when these windows are missing.

## Import and generate invitation links

1. Paste/import the required CSV columns into IMPORT_STAGING.
2. Run Validate import staging.
3. Review validation_status and validation_error. Every row must have a unique external_ref.
4. Run Import valid guests.
5. Set CONFIG.SITE_URL.
6. Run Generate missing invitation links.
7. Keep the generated Drive CSV private. It contains the raw invitation links.
8. To replace one lost or compromised link, run Reissue one invitation link and enter its invitation_id. The old token is revoked immediately and a new one-time CSV is created.

Raw invitation tokens are stored only as SHA-256 hashes in INVITATIONS. If a link must be reissued, rotate that invitation's token and distribute the new URL; the previous URL must stop working.

## Pair a venue display device

1. Run Guest Operations → Create station pairing code.
2. Choose CHECK_IN or SOUVENIR.
3. Open the corresponding /station/check-in or /station/souvenir page on the display device.
4. Enter the one-time code before it expires.
5. The device stores its revocable token locally and begins showing rotating QR challenges.
6. Revoke a lost or replaced device from the spreadsheet menu.

The device bearer token is not a guest token. Do not copy it into the invitation page.

## Admin dashboard and moderation

The DASHBOARD tab summarizes invitation totals, RSVP, expected and checked-in attendance, souvenir quota/claims, and guestbook moderation counts. Run Guest Operations → Refresh dashboard to rebuild the formulas. The GUESTBOOK tab is the moderation queue: change `moderation_status` to APPROVED or HIDDEN. Only APPROVED messages are returned to guest pages.

## Current implementation status

This source is an initial backend implementation scaffold on a feature branch. It has not yet been deployed against a real spreadsheet, tested with real browsers, or load-tested. Do not use it for the wedding until the integrated prototype passes review.
