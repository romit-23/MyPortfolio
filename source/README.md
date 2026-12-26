# Romit Addagatla: 3D portfolio

A scroll-driven flight through a city, from midnight to sunrise, with one real project at each stop. The city dims while a visitor reads and lights up in flight. Two sections (`.between`) are read during the flight: a statement and a closer look at a blocked AgentGate run. Three.js, TypeScript, Vite.

- `npm run dev`, `npm run build` (output in `dist/`)
- Text: `index.html`. Style: `src/style.css`. Camera and city: `src/world/`. One file per scene: `src/world/stations/`.
- Reduced motion or no WebGL shows a still version with images from `public/stills/`. After changing a scene, run `node scripts/stills.mjs <dev url>`.
- Checks: `scripts/shots.mjs`, `scripts/page.mjs`, `scripts/behave.mjs` (need Google Chrome).
- Fonts: Newsreader and Hanken Grotesk (SIL Open Font License).
