// node scripts/closed.mjs <folder for frames>: draws public/loader/closed.webp (the loader's first frame) and lit.webp (the same with light on the whole edge) with src/opening.ts. Needs ffmpeg.
// Prints UP, RADIUS and FLAT for createFlat in src/opening.ts: where the hole of the top layer is.
import { chromium } from "playwright-core";
import { build } from "vite";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const out = process.argv[2], entry = `${process.argv[2]}/closed.js`, here = process.cwd();
writeFileSync(entry, `export { createOpening } from ${JSON.stringify(here + "/src/opening.ts")}; export * from ${JSON.stringify(here + "/src/scene/parts.ts")};`);
const made = await build({ configFile: false, publicDir: false, logLevel: "error", build: { write: false, lib: { entry, formats: ["iife"], name: "K" } } });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
try {
  const p = await b.newPage({ viewport: { width: 720, height: 720 }, deviceScaleFactor: 2.25 });
  p.on("console", (m) => console.log(m.text().slice(0, 300))); p.on("pageerror", (e) => console.log(e.message));
  await p.setContent("<style>body{margin:0;background:#000}canvas{position:fixed;inset:0;width:100%;height:100%}</style>");
  await p.addScriptTag({ content: [made].flat()[0].output[0].code });
  for (const [name, round, quality] of [["closed", false, 76], ["lit", true, 70]]) {
    await p.evaluate((round) => { document.querySelector("canvas")?.remove(); const c = document.createElement("canvas"); document.body.append(c); const o = K.createOpening(c, round); if (!o) throw Error("no WebGL"); o.turn(0); }, round);
    writeFileSync(`${out}/${name}.png`, await p.screenshot());
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", `${out}/${name}.png`, "-c:v", "libwebp", "-pix_fmt", "yuv420p", "-quality", String(quality), `public/loader/${name}.webp`]);
  }
  console.log(await p.evaluate(() => {
    const s = 0.29 * 720, stack = K.GOOD.map((i) => K.layers[i]), t = 0.8, z = s * (K.closed(stack)[0] + stack[0].h), r = K.HOLE * s;
    const at = (x, y) => { const Y = y * Math.cos(t) + z * Math.sin(t) + 0.17 * s, Z = -y * Math.sin(t) + z * Math.cos(t), k = K.EYE / (K.EYE - Z); return [x * k, Y * k]; };
    const top = at(0, r)[1], low = at(0, -r)[1], side = at(r, 0)[0]; return { UP: (top + low) / 2 / 720, RADIUS: side / 720, FLAT: (top - low) / 2 / side };
  }));
} finally { await b.close(); }
