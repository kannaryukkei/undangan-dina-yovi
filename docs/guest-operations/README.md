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

The current repository already contains an RSVP/guestbook form in the normal WebGL end-sheet and a second copy in the WebGL fallback. Both currently use browser localStorage, so entries are not shared across guests. The system must rewire both existing forms to the backend and add the scanner to the normal end-sheet rather than create another guestbook.

## Recommended architecture

1. **Netlify** hosts the invitation site for this feature because the guest API gateway and personalized-path rewrites require Netlify Functions and redirects. The current public GitHub Pages URL is not a compatible runtime for these features.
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

The current main branch has a recipient-name placeholder (`#env-guest-name`), a primary RSVP/guestbook form (`#rsvp-form`) in the normal WebGL end-sheet, and a duplicate fallback form (`#fb-rsvp-form`). Both forms currently save to localStorage in `app.js`; therefore, their messages are not shared event-wide. Preserve the existing fields and labels, replace local persistence with shared API calls, and render returned messages safely.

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
