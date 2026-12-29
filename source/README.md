# Porcelain portfolio

A language model taken apart like a fine product: fifteen layers of white ceramic, smoked glass, brushed steel and brass. Five are broken. Scrolling sends them to a brass ring that finds the five; the ten that pass close into one object. That is AgentGate's published result.

Light and dark themes, and motion on or off. The theme follows the system until the visitor chooses; motion is on until the visitor switches it off.

- `npm install`, `npm run dev`, `npm run build` (output in `dist/`).
- One file per section in `sections/`, styles in `src/styles/`, 3D in `src/scene/` (`parts.ts` holds the shapes, materials and renderer), the loader in `src/loader.ts` and `src/opening.ts`. The design rules are in `CONTRACT.md`.
- Checks need Google Chrome: `scripts/walk.mjs` (whole page), `scripts/shots.mjs` (chosen sections), `scripts/seen.mjs` (nothing on a card stays covered), `scripts/behave.mjs` (links, keyboard, viewer, loader, no script, reduced motion), `scripts/spine.mjs` (side navigation), `scripts/devices.mjs` (phones, tablets and desktops in Chrome, Firefox and WebKit).
