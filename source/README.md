# Romit Addagatla: 3D portfolio

A scroll-driven flight through a red city, with one real project at each stop, then ordinary sections. Three.js, TypeScript, Vite.

- `npm run dev`, `npm run build` (output in `dist/`)
- Text: `index.html`. Style: `src/style.css`. Camera and city: `src/world/`. One file per scene: `src/world/stations/`.
- Reduced motion or no WebGL shows a still version with images from `public/stills/`. After changing a scene, run `node scripts/stills.mjs <dev url>`.
- Checks: `scripts/shots.mjs`, `scripts/page.mjs`, `scripts/behave.mjs` (need Google Chrome).
- Font: Archivo (SIL Open Font License).
