# 05 — Implementation Plan

This plan builds one integrated prototype before the formal review. It does not authorize changes to the production main branch.

## Phase 1 — Foundation

Deliverables:

- Confirmed spreadsheet and tab schema.
- Apps Script project bound to the private spreadsheet.
- Script Properties for gateway and HMAC secrets.
- Apps Script Web App skeleton with doGet/doPost.
- Netlify Function gateway.
- Environment-variable and deployment instructions.
- Health-check operation.

Exit condition: Netlify Function can reach GAS through the server-side gateway; no secret appears in browser assets or Git history.

## Phase 2 — Guest import and identity

Deliverables:

- CSV import staging.
- Validation preview and import log.
- Invitation record generation.
- Opaque invitation token generation and SHA-256 storage.
- One-time link export.
- Token rotation/revocation.

Exit condition: an admin can import sample guests and export valid unique invitation links without creating duplicates.

## Phase 3 — Personal invitation integration

Deliverables:

- /i/{token} route fallback.
- Token resolution through the gateway.
- Recipient name personalization through the existing `#env-guest-name` hook.
- Rewire both existing forms: `#rsvp-form` in the normal WebGL end-sheet and `#fb-rsvp-form` in the static fallback.
- Preserve their current attendance options and map them to BOTH, RECEPTION_ONLY, or NONE.
- Replace localStorage-only persistence with backend persistence and safe text rendering for both paths.
- Add the QR scanner and check-in/souvenir actions to the normal end-sheet.
- RSVP and attending-count flow.
- Clear invalid/revoked/disabled link states.

Exit condition: multiple sample tokens render different invitee names while all existing invitation sections and Three.js behavior remain intact.

## Phase 4 — QR station and embedded scanner

Deliverables:

- CHECK_IN and SOUVENIR station display pages.
- Admin one-time pairing and revocable station-device tokens.
- Signed, rotating station challenges; only paired displays can fetch them.
- Mobile camera scanner module.
- Manual-code fallback.
- Scanner start/stop lifecycle and permission/error states.

Exit condition: a guest can scan the correct station QR from inside their invitation and the wrong station QR is rejected.

## Phase 5 — Transaction engine

Deliverables:

- Check-in validation and transaction log.
- Souvenir claim validation and quota enforcement.
- Idempotency handling, including retries after response loss.
- Explicit ContentService 302 handling in the Netlify gateway.
- LockService critical sections with invitation-scoped transaction reads.
- Duplicate and over-quota responses.
- Admin correction workflow with audit trail.

Exit condition: duplicate check-in is rejected and souvenir claims cannot exceed the configured quota.

## Phase 6 — Digital guestbook

Deliverables:

- Guestbook submission tied to invitation identity.
- Migrate the existing fallback guestbook UI; do not duplicate it.
- Plain-text validation and length/rate limits.
- Pending/approved/hidden moderation.
- Admin review and export.

Exit condition: valid invitations can submit messages and public output only displays approved entries.

## Phase 7 — Admin reporting and deployment

Deliverables:

- Dashboard tab with guest totals, RSVP, check-in, remaining souvenir quota, and guestbook moderation counts.
- CSV exports.
- Production Netlify environment variables.
- Production GAS deployment.
- Domain and HTTPS validation.
- Operations and fallback runbook.

Exit condition: the complete workflow works on mobile HTTPS using production-like configuration.

## Phase 8 — System review and correction

Review the integrated prototype against:

- Functional correctness.
- Mobile camera/browser compatibility.
- Peak-period concurrency and latency.
- Double-submit and replay behavior.
- Quota integrity.
- Data privacy and access control.
- Guest usability and fallback procedures.
- Recovery from Apps Script/Google Sheets/network failures.

No production launch until critical failures are resolved.

## Engineering rules

- Keep guest-system code isolated from app.js and the Three.js scene engine.
- Do not modify or remove invitation content, camera keyframes, or existing interactions as incidental cleanup.
- Use a separate branch for all guest-system work.
- Prefer small modules with explicit input/output contracts.
- Do not expose Apps Script secrets in frontend code.
- Do not claim concurrency readiness without measured tests.
- Keep a documented manual fallback because the wedding operation must continue if the internet or a guest phone fails.

## Feasibility constraints to validate

Apps Script currently documents a six-minute maximum execution time, 30 simultaneous executions per user, and 1,000 per script. Quotas can change without notice. Keep request handlers short and monitor execution history.

For this system, the important risk is not a single operation taking six minutes. It is burst traffic reaching the same Apps Script owner and serialized writes competing for the spreadsheet. The first integrated prototype must measure response time and successful writes under a realistic burst before the system is approved for event use.

Use LockService only around the critical read/validate/write sequence. Avoid remote calls, image generation, or other slow work while holding the lock.

References:
- https://developers.google.com/apps-script/guides/services/quotas
- https://developers.google.com/apps-script/reference/lock
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/guides/content
