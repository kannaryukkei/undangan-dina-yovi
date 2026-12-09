# Invitation Alcove — Isolated 3D Proof

This is a standalone, non-integrated Three.js study built from the supplied **Intimate Draped Botanical** reference pack.

## Reference translation

- A compact shallow room, not a palace or ballroom.
- A central gathered ivory textile plane as the emotional focal point.
- Espresso/chocolate and muted olive drapery form the top and side framing.
- Lace is limited to the edges and scalloped lower hem.
- White blossoms, greenery and a small number of plum calla-like flowers sit low and asymmetrically.
- Warm, low practical lights support the scene without competing with the invitation plane.

## What is actually 3D

Curtains, swags, the central drape, plaque silhouette, floor, walls, leaves, stems, blossoms, candle holders and lights are Three.js geometry/materials. Cloth folds are generated from parametric meshes. Fabric and lace appearance use procedural canvas textures; the reference render itself is **not** used as a background plate.

The small invitation typography is generated on its own texture plane and is not part of the environment image.

## Preview

Open `index.html` in a static server from the repository root. It uses the repository's existing root `three.min.js`.

The browser capture workflow produces mobile (390×844) and desktop (1440×900) screenshots and uploads them as the `intimate-alcove-rendered-screenshots` artifact.

## Scope guardrail

This prototype is intentionally isolated. It does not modify `app.js`, `styles.css`, `index.html`, the production camera path, scene transitions, or any main-branch files. It is a visual feasibility test, not a claim that the room is production-ready.
