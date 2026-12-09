# 01 — System Architecture

## 1. Runtime topology

    Guest mobile browser
      |
      | HTTPS — existing invitation website
      v
    Netlify static site
      |
      | same-origin request
      v
    Netlify Function: guest-api
      |
      | server-to-server POST + gateway secret
      v
    Google Apps Script Web App
      |
      | controlled reads/writes
      v
    Private Google Sheets database

    Admin
      |
      | Google account with spreadsheet access
      v
    Private Google Sheets + bound Apps Script menu

    Venue display device
      |
      | requests a fresh station challenge
      v
    Netlify Function -> GAS -> signed QR challenge

The existing Three.js invitation remains the main guest interface. The guest system is a separate module loaded by the page and uses the invitation token from the URL. The current main branch already has `#env-guest-name`, a primary `#rsvp-form` in the normal WebGL end-sheet, and a duplicate `#fb-rsvp-form` inside `#webgl-fallback`. Both currently persist to localStorage in `app.js`. Preserve both interfaces and their attendance labels, but replace local-only persistence with the shared API. Add the QR scanner and guest operations controls to the normal end-sheet; do not create a second independent guestbook implementation.

## 2. Components and responsibilities

### A. Existing invitation frontend (Netlify)

Responsibilities:

- Keep the existing invitation and its visual/story sequence.
- Resolve the private invitation token.
- Display the recipient's name in the existing guest-name element.
- Display RSVP, Check-in, Souvenir, and Guestbook actions at the appropriate stage.
- Open the browser camera only after an explicit user action.
- Scan a venue challenge QR.
- Submit the invitation token, scanned challenge, and requested quantity to the same-origin API.
- Display clear success, duplicate, expired-challenge, quota, and retry states.

The scanner must not run automatically on page load. The guest must tap a button and grant camera permission.

### B. Netlify Functions gateway

Responsibilities:

- Expose a small allowlist of guest API operations under the same site origin.
- Validate request method, action name, content type, and body size.
- Forward requests to the GAS Web App.
- Attach the server-side gateway secret; never send it to browser JavaScript.
- Normalize upstream responses and errors for the frontend.
- Apply conservative rate limiting or abuse controls where practical.

The browser must not receive spreadsheet credentials, GAS deployment secrets, or admin-only operations.

### C. Google Apps Script

Responsibilities:

- Serve the controlled JSON API through doGet/doPost.
- Verify the gateway secret.
- Resolve invitation tokens by SHA-256 hash.
- Enforce RSVP, event-window, challenge, guest-count, and souvenir rules.
- Sign venue challenges with a secret stored in Script Properties.
- Validate signed challenges and their expiry.
- Serialize critical state-changing operations with LockService.
- Append immutable transaction/audit records.
- Provide spreadsheet-bound admin menus for imports, token generation/reissue, exports, and reports.

GAS Web Apps support doGet/doPost and can run as the deploying user. The guest API is intentionally narrow because a public deployment that runs as its owner has authority to access the owner's spreadsheet.

### D. Google Sheets

The spreadsheet is both the initial database and the admin workspace. It is private and only accessible to trusted administrators.

Use one tab per entity. Avoid merged cells and decorative formatting inside database tabs. The first row contains immutable column headers. Admins must not sort database tabs manually while the event is operating; use filter views or a separate dashboard tab.

## 3. Public routes

| Route | Purpose |
|---|---|
| /i/{token} | Load the personalized invitation |
| /station/check-in | Venue display page for rotating check-in QR |
| /station/souvenir | Venue display page for rotating souvenir QR |
| /api/guest | Netlify Function gateway |
| /api/station | Netlify Function gateway for station challenge display |

The invitation route must fall back to the existing index.html through Netlify redirects. The existing root URL continues to work.

The station pages are display-only. They do not grant administrative access.

## 4. API request path

1. The browser calls a same-origin Netlify Function.
2. The Function validates the incoming request and forwards a constrained payload to GAS.
3. The Function adds a gateway secret from its server-side environment variables.
4. GAS verifies that secret before processing the action.
5. GAS performs the minimum required spreadsheet operation.
6. GAS returns a structured JSON result.
7. Netlify Function normalizes the result and returns it to the browser.

Apps Script Content Service responses redirect to a one-time script.googleusercontent.com URL. The gateway must capture the initial 302 manually and GET that one-time URL; it must not automatically follow the POST redirect because Fetch can change the redirected request to GET against the /exec endpoint. A bounded retry applies only to transient 404s on the one-time response URL, never by replaying the original POST.

## 5. Admin model

Do not build a separate admin web application in the first version.

The initial admin workflow is:

1. Open the private Google Sheet.
2. Import/paste a CSV into an import staging tab.
3. Run the Apps Script menu action to validate rows.
4. Confirm the import summary.
5. Generate or reissue invitation tokens.
6. Export the invitation-link list and print-ready QR assets if needed.
7. Monitor the dashboard and export reports.

Administrative methods run from the spreadsheet-bound Apps Script project and are not exposed through the public guest API.

## 6. QR station model

There are two logical station actions:

- CHECK_IN
- SOUVENIR

Preferred mode: each station has a paired display device that shows a QR challenge refreshed on a short interval. Pairing is performed by an admin from the private spreadsheet; the display device receives a revocable device token once. Only a paired device can request fresh challenges. The guest scans the visible challenge from the scanner embedded in their personal invitation. The guest-facing API cannot issue or retrieve station challenges.

A station challenge contains:

- protocol version;
- station/action identifier;
- challenge identifier;
- issue timestamp;
- expiry timestamp;
- random nonce;
- HMAC signature.

The signing secret stays in Apps Script Script Properties. The QR payload is not a guest identity; it is a short-lived proof that the browser scanned a valid station challenge. The station display also shows a six-digit manual fallback code with the same expiry; only its hash is stored server-side.

A static printed station QR can be used only as a documented fallback. It is easier to operate but can be photographed and shared, so it cannot offer the same replay resistance. The paired display device token is stored only on the controlled display device and is revocable; never place it in the guest invitation frontend or public source code.

## 7. Browser camera requirements

The scanner uses the browser camera API. Camera access requires a secure context (HTTPS or localhost) and explicit user permission. Netlify provides HTTPS for the deployed site. The interface must include:

- a clear explanation before requesting camera permission;
- a start/stop scanner control;
- a rear-camera preference on mobile;
- a visible camera error state;
- manual code entry as a fallback;
- proper stream shutdown when the scanner closes or the page changes state.

Reference: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
