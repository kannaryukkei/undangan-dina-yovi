# 03 — API Contract

Status: proposed contract for implementation. Do not treat these routes as deployed until implementation exists.

## Conventions

- Browser requests go to the same-origin Netlify Function, never directly to GAS.
- All state-changing requests use POST with JSON.
- All timestamps returned by the API are ISO 8601 UTC.
- The API returns a stable envelope:

    {
      "ok": true,
      "code": "OK",
      "message": "Request completed.",
      "data": {}
    }

- Errors use the same envelope with ok=false and a machine-readable code.
- The browser must not retry a state-changing request with a new idempotency key if the result is uncertain. It should retry with the same key.
- The Netlify gateway handles Apps Script ContentService redirects explicitly: POST to /exec with manual redirect handling, then GET the one-time script.googleusercontent.com Location URL. It never automatically follows the POST 302.

## Gateway endpoints

### POST /.netlify/functions/guest-api

The function accepts an allowlisted action in the JSON body and forwards the constrained request to GAS.

Supported actions:

| Action | Purpose | Requires invitation token |
|---|---|---|
| resolveInvitation | Resolve and return safe display data | Yes |
| submitRsvp | Save RSVP and attending count | Yes |
| checkIn | Record check-in quantity using a valid venue challenge | Yes |
| claimSouvenir | Record souvenir quantity using a valid venue challenge | Yes |
| submitGuestbook | Submit a guestbook message | Yes |
| getApprovedGuestbook | Read the latest approved guestbook entries | Yes |

No generic spreadsheet query, update, delete, import, admin-login, or configuration action is exposed through this endpoint.

### POST /.netlify/functions/station-api?action=pair

Pairs a venue display device using a short-lived, one-time pairing code created by an admin in the private spreadsheet. On success, the endpoint returns a random device bearer token once. The display stores that token locally; GAS stores only its hash in STATION_DEVICES.

### GET /.netlify/functions/station-api?station=CHECK_IN

Requires the paired display device bearer token in the Authorization header. Returns a current signed challenge for that device's assigned station only. Allowed station values are CHECK_IN and SOUVENIR. Anonymous requests must not receive a station challenge.

The station display page refreshes the challenge before it expires. The QR payload is generated from the returned signed challenge. The same response includes a short-lived six-digit manualCode for camera-failure fallback; only its hash is stored server-side.

## Request contracts

### resolveInvitation

    {
      "action": "resolveInvitation",
      "token": "<opaque-invitation-token>"
    }

Returns only fields needed by the guest interface:

    {
      "invitation": {
        "recipientName": "Ahmad",
        "invitedCount": 2,
        "souvenirQuota": 2,
        "rsvpStatus": "PENDING",
        "attendanceScope": "NONE",
        "rsvpCount": null,
        "phoneNumber": "+6281234567890",
        "whatsappOptIn": false
      }
    }

Never return token hashes, raw internal IDs, spreadsheet row numbers, other guests, admin settings, or logs.

### submitRsvp

    {
      "action": "submitRsvp",
      "token": "<opaque-invitation-token>",
      "attendanceScope": "BOTH",
      "attendingCount": 2,
      "phoneNumber": "+6281234567890",
      "whatsappOptIn": true,
      "idempotencyKey": "<client-generated-uuid>"
    }

Rules:

- attendanceScope must be BOTH, RECEPTION_ONLY, or NONE.
- attendingCount must be an integer between zero and invitedCount.
- BOTH and RECEPTION_ONLY require attendingCount greater than zero.
- NONE requires attendingCount equal to zero.
- The current fallback form's labels map as follows: “Hadir (Akad & Resepsi)” → BOTH; “Hadir (Resepsi)” → RECEPTION_ONLY; “Berhalangan Hadir” → NONE.
- A valid invitation can update its RSVP until the configured cutoff.
- Updates are audited.
- phoneNumber and whatsappOptIn are optional. When present, phoneNumber
  must be 8–15 digits (optional leading +; an Indonesian 0-prefix is
  normalized to +62) and whatsappOptIn must be true for the number to
  be stored — a phone without opt-in is rejected with INVALID_INPUT.
- When whatsappOptIn is true, a valid phoneNumber is required.
- When whatsappOptIn is false, the stored opt-in is cleared; a
  previously stored number is kept but never used for reminders.
- When neither field is sent, existing phone fields are left untouched,
  so an RSVP without phone data never erases a stored number.
- whatsapp_opt_in_at is set server-side when opt-in flips from off to on.
- Phone numbers are never written to the audit log or transaction details.

### checkIn

    {
      "action": "checkIn",
      "token": "<opaque-invitation-token>",
      "challenge": "<signed-station-challenge>",
      "attendingCount": 2,
      "idempotencyKey": "<client-generated-uuid>"
    }

Rules:

- Challenge must be valid, unexpired, and for CHECK_IN.
- Request must fall within the event's check-in window.
- Invitation must be active.
- attendingCount must be an integer from one through the allowed guest count and must not exceed the RSVP count when RSVP is available.
- Only one accepted check-in is allowed per invitation unit in the first version.
- Duplicate idempotency keys return the original outcome and do not append another accepted transaction.

### claimSouvenir

    {
      "action": "claimSouvenir",
      "token": "<opaque-invitation-token>",
      "challenge": "<signed-station-challenge>",
      "quantity": 1,
      "idempotencyKey": "<client-generated-uuid>"
    }

Rules:

- Challenge must be valid, unexpired, and for SOUVENIR.
- Request must fall within the configured collection window.
- Invitation must be active.
- quantity must be an integer greater than zero.
- Current claimed quantity plus requested quantity must not exceed souvenirQuota.
- Repeated claims are allowed only while quota remains.
- Duplicate idempotency keys return the original outcome.

### getApprovedGuestbook

    {
      "action": "getApprovedGuestbook",
      "token": "<opaque-invitation-token>"
    }

Returns up to ten approved public messages. Each entry contains displayName, message, and createdAt. Only approved entries are returned.

### submitGuestbook

    {
      "action": "submitGuestbook",
      "token": "<opaque-invitation-token>",
      "displayName": "Ahmad",
      "message": "Semoga menjadi keluarga yang sakinah...",
      "idempotencyKey": "<client-generated-uuid>"
    }

Rules:

- Invitation token must be valid and active.
- Message length is bounded (initial target: 10–500 characters).
- Plain text only; HTML is escaped before display.
- Apply per-invitation rate limits.
- New entries start as PENDING unless moderation is explicitly disabled.

## Station device pairing

The spreadsheet-bound admin menu creates a short-lived one-time pairing code for a selected station. The display page exchanges this code through the gateway. GAS validates and consumes it, creates a random device token, stores only its hash in STATION_DEVICES, and returns the raw token once. The browser stores the token only on the controlled venue display device. Admins can revoke the device.

The station challenge GET operation requires this device token. This prevents a guest browser or arbitrary public caller from asking the API to mint a fresh venue QR remotely.

## Venue challenge payload

Conceptual payload:

    DZ1|CHECK_IN|challenge-id|issued-at|expires-at|nonce|signature

The signature is an HMAC generated server-side. The signing key never leaves Apps Script Script Properties.

The same unexpired station challenge can be used by multiple guests. It is not consumed globally after the first scan. Duplicate prevention is enforced per invitation/action and idempotency key.

## Error codes

| Code | Meaning |
|---|---|
| INVALID_TOKEN | Invitation token not recognized or revoked |
| INVITATION_DISABLED | Invitation is inactive |
| INVALID_CHALLENGE | Signature, payload, or manual station code is invalid |
| CHALLENGE_EXPIRED | Station QR has expired |
| WRONG_STATION | Check-in flow scanned souvenir QR or vice versa |
| EVENT_NOT_OPEN | Operation is outside the allowed time window |
| RSVP_REQUIRED | RSVP is required but not complete |
| ALREADY_CHECKED_IN | Invitation already has an accepted check-in |
| SOUVENIR_QUOTA_EXCEEDED | Requested amount exceeds remaining quota |
| DUPLICATE_REQUEST | Request idempotency key was already processed |
| RATE_LIMITED | Too many requests |
| TEMPORARILY_BUSY | Lock could not be acquired in the allowed wait period |
| RSVP_CONFLICT | RSVP quantity conflicts with an already recorded attendance count |
| RSVP_CLOSED | RSVP cutoff has passed |
| CHECKIN_REQUIRED | Check-in has not been recorded before souvenir collection |
| UPSTREAM_UNAVAILABLE | Gateway could not reach GAS |
| INVALID_INPUT | Payload failed validation |

Error messages must be understandable to guests. Technical details belong in server logs, not guest-facing messages.
