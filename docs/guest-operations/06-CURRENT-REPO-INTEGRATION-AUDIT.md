# 06 — Current Repository Integration Audit

Audit target: main
Audited base commit: 026b4f65e91522e1d475fe423fd0be321eaf27e2
Audit date: 2026-12-09

This audit is limited to the files inspected on the current main branch. It is a code-integration note, not a full visual or runtime QA report.

## Existing frontend structure

- The root page is index.html.
- The root page loads three.min.js followed by app.js, both with defer.
- The existing Three.js experience and its camera/tour logic live in app.js.
- The envelope recipient placeholder already exists as #env-guest-name.
- No package.json, netlify.toml, or root _redirects file was found at the inspected paths on main. The current repository is a static site; Netlify routing and Functions configuration must be added for the guest-system deployment.

Inspected files:

| File | SHA on audited main |
|---|---|
| index.html | 697c558449e87b60de0cd179dae73e90b18b636d |
| app.js | de62fdfab8103d58e03d6e34595ad6cc6cc5ae33 |

## Existing recipient-name hook

index.html contains:

    <span id="env-guest-name">Nama</span>

This is the integration point for the recipient name. The guest-system module should resolve the invitation token before or during the envelope stage and update this element without changing the envelope animation or the Three.js camera timeline.

## Existing RSVP and guestbook implementation

The normal WebGL end-sheet already contains the primary form:

- #rsvp-form
- #rsvp-name
- #rsvp-status
- #rsvp-wish
- #wishes-list
- #wishes-pager

It also has a separate fallback copy inside #webgl-fallback:

- #fb-rsvp-form
- #fb-rsvp-name
- #fb-rsvp-status
- #fb-rsvp-wish
- #fb-wishes-list

Both forms use the same attendance options:

- Hadir (Akad & Resepsi)
- Hadir (Resepsi)
- Berhalangan Hadir

The primary form is inside the normal end-sheet and is reachable through the existing “Konfirmasi Kehadiran” CTA. The fallback copy is inside #webgl-fallback and is revealed only when WebGL cannot run. Both are wired to localStorage today.

## Current persistence limitations

The current app.js implementation:

- reads guestbook entries from localStorage key dina_zulfan_wishes_v1;
- writes new entries back to that same browser's localStorage;
- derives a local owner ID from localStorage;
- renders the primary end-sheet list with escaped HTML;
- renders the fallback list with direct innerHTML interpolation of guest-provided name, status, and message.

This is not a shared guestbook. Different guests use different browser storage, so their entries are not visible to one another or to the event admin. The fallback's unsafe interpolation must not be reused. Both renderers must be replaced with safe rendering from the shared backend.

## Integration requirements derived from this audit

1. Preserve all existing invitation content, scene sequencing, camera keyframes, and interactions.
2. Use #env-guest-name for the personal recipient name.
3. Rewire the existing primary #rsvp-form and fallback #fb-rsvp-form to the shared API.
4. Preserve the current attendance choices and map them to BOTH, RECEPTION_ONLY, and NONE.
5. Add the embedded QR scanner and check-in/souvenir actions to the normal end-sheet; keep all operations linked to the same invitation identity.
6. Replace localStorage as the source of truth for RSVP and guestbook records. Local storage may be used only for non-sensitive UI state or retry continuity.
7. Render guest-submitted text safely; never interpolate it directly into innerHTML.
8. Keep all guest-system modules separate from the Three.js scene engine. The guest integration must not require rewriting the existing tour state machine.
9. Add Netlify redirects and Functions configuration in the feature branch; do not assume these files already exist on main.
10. Test the existing fallback and normal WebGL experience separately after integration.

## Current scope boundary

No production frontend file has been modified by this blueprint branch. This document records what should be preserved and how the future implementation should integrate.
