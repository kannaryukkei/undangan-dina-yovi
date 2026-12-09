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

The current static fallback section contains:

- #fb-rsvp-form
- #fb-rsvp-name
- #fb-rsvp-status
- #fb-rsvp-wish
- #fb-wishes-list

Its attendance options are:

- Hadir (Akad & Resepsi)
- Hadir (Resepsi)
- Berhalangan Hadir

The form is inside #webgl-fallback. app.js only reveals that section through activateStaticFallback(), when the WebGL experience cannot run. Therefore, the guestbook currently is not a general entry point in the normal Three.js path.

## Current persistence limitations

The current app.js implementation:

- reads guestbook entries from localStorage key dina_zulfan_wishes_v1;
- writes new entries back to that same browser's localStorage;
- derives a local owner ID from localStorage;
- renders up to ten entries from the local device.

This is not a shared guestbook. Different guests use different browser storage, so their entries are not visible to one another or to the event admin.

The current renderer interpolates guest-supplied name, status, and message values into innerHTML. When messages become centrally shared, rendering must use textContent or another safe escaping strategy. Do not carry this pattern into the new backend integration.

## Integration requirements derived from this audit

1. Preserve all existing invitation content, scene sequencing, camera keyframes, and interactions.
2. Use #env-guest-name for the personal recipient name.
3. Rewire the existing fallback form to the shared API; do not create a second fallback form.
4. Preserve the current attendance choices and map them to BOTH, RECEPTION_ONLY, and NONE.
5. Add an equivalent Guestbook entry point to the normal Three.js experience. It should reuse the same backend operation and data model as the fallback form.
6. Replace localStorage as the source of truth for RSVP and guestbook records. Local storage may be used only for non-sensitive UI state or retry continuity.
7. Render guest-submitted text safely; never interpolate it directly into innerHTML.
8. Keep all guest-system modules separate from the Three.js scene engine. The guest integration must not require rewriting the existing tour state machine.
9. Add Netlify redirects and Functions configuration in the feature branch; do not assume these files already exist on main.
10. Test the existing fallback and normal WebGL experience separately after integration.

## Current scope boundary

No production frontend file has been modified by this blueprint branch. This document records what should be preserved and how the future implementation should integrate.
