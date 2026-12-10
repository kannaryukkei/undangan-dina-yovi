# 04 — User Flows, Security, and Failure Handling

## 1. Admin import and link generation

1. Admin opens the private Google Sheet.
2. Admin imports a CSV into IMPORT_STAGING.
3. Apps Script validates required fields, counts, and duplicate references.
4. Admin sees a preview with accepted, rejected, and flagged rows.
5. Admin confirms the import.
6. Apps Script creates invitation records and high-entropy raw tokens.
7. Only the SHA-256 token hash is stored in INVITATIONS.
8. The raw invitation links are included in a one-time export file.
9. Admin distributes the links.
10. Reissuing a link creates a new token version and invalidates the old token.

Required CSV columns:

    recipient_name,invited_count,souvenir_quota,category,external_ref

Example:

    Ahmad,2,2,Family,AHMAD-001
    Budi,1,1,Friend,BUDI-001
    Keluarga Hasan,4,4,Family,HASAN-001

Do not silently merge rows with identical names. external_ref is required as the stable unique key for safe re-importing.

## 2. Personalized invitation

1. Guest opens /i/{token}.
2. Frontend sends the token to resolveInvitation through the Netlify Function.
3. Backend hashes the token and finds the active invitation.
4. Backend returns only safe display fields.
5. Frontend personalizes the existing invitation and guest-name element.
6. Guest can submit RSVP or open Check-in, Souvenir, and Guestbook features according to the event state.

If the token is invalid or revoked, show a clear invalid-link page without exposing whether another guest exists.

## 3. Self check-in

1. Guest opens their own invitation on their phone.
2. Guest taps Check-in.
3. Website explains the camera permission request.
4. Guest grants camera access.
5. Browser scanner reads the current CHECK_IN station QR.
6. Guest confirms the number of attendees if needed.
7. Frontend submits token, signed challenge, count, and idempotency key.
8. GAS verifies gateway secret, token, station signature, expiry, event window, count, and duplicate state.
9. A short LockService critical section protects the final read/validate/write.
10. Backend appends the transaction and updates the invitation counters.
11. Website displays success or a specific recovery message.

The scanner stops its camera stream after success, cancellation, navigation, or error.

## 4. Self-service souvenir claim

1. Guest opens the Souvenir section from their invitation.
2. Guest taps Claim Souvenir.
3. Website scans the current SOUVENIR station QR.
4. Guest chooses a quantity not exceeding the remaining quota.
5. Backend validates the signed challenge, invitation, event window, idempotency key, and remaining quota.
6. Backend records the accepted claim.
7. Website displays the quantity claimed and remaining.

This records a claim; it cannot physically verify that the correct number of items was handed over. Use a clearly marked self-service pickup point and keep a minimal human fallback for exceptions or guests without a working phone.

## 5. Dynamic station QR

Preferred operating setup:

- One display device at the entrance showing the CHECK_IN QR.
- One display device at the souvenir table showing the SOUVENIR QR.
- Admin pairs each display once using a short-lived pairing code from the private spreadsheet.
- The display receives a revocable bearer token, stored only on that controlled device.
- The station challenge endpoint requires the paired device token; guests and anonymous callers cannot request a fresh challenge.
- Each display loads its station page and refreshes the challenge automatically.
- Initial challenge lifetime: 60 seconds, configurable.
- The QR is a signed station/time challenge, not a guest identity.
- The same valid challenge can be scanned by many guests before expiry.
- The station also displays a six-digit manual code with the same expiry. The embedded invitation scanner accepts either the QR payload or this code.

If venue displays or internet fail, a static printed station QR can be used as an emergency fallback. The fallback must be treated as lower security because it can be photographed and shared. The system should record which mode was used.

## 6. Security model

### Invitation tokens

- Generate long random tokens.
- Store SHA-256 digests, not raw tokens.
- Reissue by rotating the token and incrementing token_version.
- Use constant, generic error messages for invalid/revoked links.
- Never log raw tokens.

### Gateway

- Keep GAS Web App URL and shared gateway secret in Netlify environment variables.
- Keep the matching secret in GAS Script Properties.
- Never commit secrets into GitHub.
- GAS rejects all requests without a valid gateway secret.
- Public API actions are allowlisted and narrowly scoped.
- Admin import, token creation, export, configuration, and moderation functions are not exposed through the public guest API.

### Station devices and challenges

- Pair each venue display through a one-time admin-generated code.
- Store only the hash of the device bearer token in STATION_DEVICES.
- Require the active device token to fetch a station challenge.
- Allow admins to revoke a device immediately.
- Sign payloads using HMAC-SHA256.
- Keep the HMAC key in Script Properties.
- Validate station, signature, issue time, expiry, and event window on the backend.
- Do not consume a challenge globally after one scan; many invited guests must be able to use the same live station QR.
- Challenge replay resistance is time-bounded, not absolute physical-presence proof.

### Transactions

- Use client-generated idempotency keys that survive retries even when the venue QR rotates.
- Resolve a repeated key before checking current challenge expiry, so a response-lost retry can retrieve an accepted result.
- Reject a key reused with a conflicting action, invitation, or quantity.
- Reconcile invitation counters from that invitation's accepted transaction rows after a repeated request.
- Reject duplicate check-ins per invitation unit.
- Cap souvenir claims at the stored quota.
- Use LockService around only the critical validation/write section.
- Append a transaction record and audit result.
- Avoid holding a lock while generating images, sending email, or performing network calls.
- If a lock cannot be acquired quickly, return TEMPORARILY_BUSY and let the guest retry with the same idempotency key.

### Guestbook

- Plain text only.
- Enforce message length and per-invitation rate limits.
- Escape output before rendering.
- Default moderation status to PENDING.
- Never expose private guest list data through public guestbook endpoints.

### Google Sheets

- Keep the spreadsheet private.
- Protect database tabs from accidental editing.
- Never share the database spreadsheet with guests.
- Do not put secrets in cells.
- Admins should use filter views rather than sorting raw database tabs.
- Treat Sheets as a small-event data store, not a multi-tenant database.

## 7. Existing guestbook migration

The current main branch has a primary RSVP/guestbook form in the normal WebGL end-sheet (`#rsvp-form`) and a duplicate fallback form (`#fb-rsvp-form`). `app.js` reads and writes WISHES_KEY in localStorage for both paths, so entries are browser-local, not shared. The primary renderer escapes message values, but the fallback renderer interpolates submitted values into innerHTML without escaping. The new renderer must use safe text nodes for both paths.

Migration rules:

- Preserve the current form fields and Indonesian attendance labels.
- Map “Hadir (Akad & Resepsi)” to BOTH, “Hadir (Resepsi)” to RECEPTION_ONLY, and “Berhalangan Hadir” to NONE.
- Replace localStorage persistence with submitGuestbook/submitRsvp API calls for both the normal end-sheet and fallback forms.
- Use the invitation token to associate the entry with the correct invitation; prefill the recipient name rather than trusting a free-form identity as proof.
- Render messages with textContent or a proven escaping strategy, not raw innerHTML interpolation.
- Provide the same guestbook action in the normal WebGL experience while retaining the static fallback form.

## 8. Failure and manual fallback

| Failure | User-facing fallback |
|---|---|
| Camera permission denied | Manual station code entry |
| Camera unavailable | Manual station code entry |
| QR expired | Ask the guest to scan the refreshed station QR |
| Weak internet | Retry with the same idempotency key; do not create a new claim |
| Backend busy | Show retry message; do not show success until server confirms |
| Invitation link lost | Admin reissues a new link |
| Guest phone unavailable | Minimal manual lookup by authorized helper |
| Station display unavailable | Use the documented static fallback QR |
| Souvenir mismatch | Authorized admin correction with audit record |

## 9. Operational policy

- Keep at least one phone or laptop available for station display.
- Test the exact venue Wi-Fi/mobile signal before the event.
- Keep a downloaded guest list and quota report for emergency manual lookup.
- Do not rely on geolocation as proof of attendance.
- Do not mark an action successful until the backend has persisted it.
- Use Asia/Jakarta in all guest-facing displays.
