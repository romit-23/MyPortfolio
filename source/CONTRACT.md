# Build contract
Vanilla TypeScript, Three.js, Vite. No other runtime libraries. No network assets.

World: each station's origin is its subject centre. During the hold the camera sits at local (0, 1.5, 26) looking at the origin, 42 degree FOV, with a slow drift.
Keep the subject in a box 15 wide, 11 high, 12 deep. The core shifts the picture sideways (up on phones) to clear the copy, so centre the subject.
Red fog world, bloom threshold about 1: only `light()`/`glow()` colours above 1 bloom. Use kit.ts colours. Use InstancedMesh for anything repeated. No per-frame allocation.
Stations export `const create: StationFactory`. Files: src/world/stations/{hero,agentgate,prooffit,reader,guardnet,fraud}.ts

DOM: canvas#world is fixed behind everything. `main#flight` holds `section.stop[data-stop=<station>]` in the order hero, agentgate, prooffit, reader, guardnet, fraud.
Each .stop is 200svh tall (hero 160svh) with one child `.stop-copy`, sticky, 100svh. The core sets `--show` (0 to 1) on every .stop for copy opacity.
`data-side="left|right"` on .stop says where the copy sits; the core moves the subject to the other side.
After it, `div#after` holds the ordinary sections on an opaque ground. `a.skip-flight[href="#experience"]` is fixed, shown while html[data-flying].
`nav.stops` holds one link per stop; the core sets aria-current="true" on the current one.
html[data-static] = reduced motion or no WebGL: stops become normal height, --show is 1, everything readable.
Copy in the HTML is complete without JavaScript.
