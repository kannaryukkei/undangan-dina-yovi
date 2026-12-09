# Dina & Zulfan — Guest Operations System

Status: architecture blueprint, not implementation.
Target repository: undangan-dina-yovi.
Working branch: feat/guest-operations-foundation.

## Objective

Add a practical guest-operations system to the existing wedding invitation without replacing its current visual experience or rebuilding the invitation as a separate application.

The system must support:

- Importing a guest list from CSV/Google Sheets.
- Generating one private invitation link per invitation unit.
- Personalizing the existing invitation with the recipient or family name.
- RSVP and attendance counts.
- A QR scanner embedded in the invitation website.
- Venue QR stations for check-in and souvenir collection.
- A digital guestbook linked to the invitation identity.
- Operational records and summary reports.

The current repository already contains a guestbook/RSVP form in the WebGL fallback. Its current data is stored in browser localStorage, so it is not a shared event-wide guestbook. The system must connect that existing interface to the backend rather than create a duplicate form.

## Recommended architecture

1. **Netlify** hosts the existing invitation website and a small set of serverless API gateway functions.
2. **Google Apps Script (GAS)** contains business rules, token validation, QR challenge validation, and controlled spreadsheet operations.
3. **Google Sheets** is the database and the initial admin workspace.
4. The existing Three.js invitation remains the guest-facing experience. Guest features are added as isolated modules and must not be mixed into the 3D scene engine.

The browser must not call the Apps Script Web App directly. It calls a same-origin Netlify Function. The function forwards the request to GAS using a server-side shared secret. This avoids exposing the secret in frontend code and avoids relying on browser CORS behavior for Apps Script Content Service redirects.

## Product decisions

| Decision | Initial choice |
|---|---|
| Invitation URL | One opaque, high-entropy token per invitation unit |
| Invitation unit | One person or one household/group; configurable guest quota |
| Admin interface | Google Sheets + bound Apps Script custom menu |
| Guest interface | Existing Netlify invitation website |
| Scanner | Browser camera scanner embedded in the invitation |
| Venue QR | Separate check-in and souvenir stations |
| QR security | Time-limited signed challenge displayed at each station; static printed fallback is lower security |
| Check-in | One check-in transaction per invitation unit, with an attending quantity |
| Souvenir | Quantity-based claims up to the invitation's configured quota |
| Guestbook | Public submission tied to a valid invitation token; entries require moderation before public display |
| Backend storage | Google Sheets, with all writes controlled by GAS |
| Public backend access | Narrow allowlisted operations only; no generic spreadsheet read/write endpoint |

## Important operating model

The QR at the venue identifies the **station and action**. The invitation token identifies the **guest**. The guest's browser scans the venue QR and submits both to the backend.

There are not hundreds of guest-specific QR printouts. The venue displays one Check-in QR and one Souvenir QR. A guest-specific invitation token remains in the personalized URL.

For better replay resistance, the preferred venue QR rotates on a short expiry (for example, every 60 seconds) and is displayed on a phone, tablet, laptop, or venue screen. A static printed QR can be offered as an emergency fallback, but it cannot prove that the scan happened physically at the venue.

## Scope boundaries

Included in the first complete version:

- Guest import and validation.
- Invitation token generation and revocation.
- Personalized invitation loading.
- RSVP.
- Check-in and souvenir transactions.
- Embedded scanner and manual-code fallback.
- Guestbook submission and moderation.
- Admin summary and CSV export.
- Deployment configuration and operational runbook.

Not included unless explicitly approved later:

- Payment collection.
- WhatsApp/SMS delivery automation.
- Public guest accounts or passwords.
- Multi-event/multi-customer SaaS features.
- Per-person biometric identity checks.
- Guaranteed physical-presence detection from a static QR or browser geolocation.

## Existing invitation integration finding

The current main branch has an existing recipient-name placeholder (`#env-guest-name`) and a fallback guestbook form (`#fb-rsvp-form`) with name, attendance choice, and message fields. In `app.js`, those submissions are written to localStorage and rendered from localStorage. That means entries are local to a visitor's browser, not centrally shared. The form currently lives inside the WebGL fallback section, so the normal Three.js path also needs a deliberate guestbook entry point. Preserve the existing labels and content; connect the current form to the shared backend and render submitted text safely.

## Non-negotiable rules

- Do not edit the current production main branch while implementing this system.
- Do not change, remove, or rewrite existing invitation sections or Three.js behavior as part of guest-system work.
- Keep guest-system code isolated from the 3D engine.
- Never expose GAS shared secrets, spreadsheet IDs with write access, or raw admin credentials in frontend files.
- Store invitation tokens as hashes in the database. Raw tokens are returned only during link generation/export; reissuing a token revokes the previous token.
- All state-changing operations must be validated on the server and protected against duplicate submissions.
- Treat the Google Sheet as private. Never publish it or grant guest access to it.
- Do not describe the system as production-ready until end-to-end and concurrent-use tests have passed.

## Architecture references

- [Apps Script Web Apps](https://developers.google.com/apps-script/guides/web)
- [Apps Script Content Service](https://developers.google.com/apps-script/guides/content)
- [Apps Script quotas and limits](https://developers.google.com/apps-script/guides/services/quotas)
- [Apps Script Lock Service](https://developers.google.com/apps-script/reference/lock)
- [MDN: MediaDevices.getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
