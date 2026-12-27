// node scripts/wheel.mjs <url> [light or dark]: scrolls the whole page with real wheel notches and counts slow frames. Run it alone.
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: 1366, height: 629 }, colorScheme: process.argv[3] ?? "light" });
await p.goto(process.argv[2]); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(800); await p.mouse.move(600, 300);
await p.evaluate(() => { window.f = []; let l = performance.now(); const s = (n) => { f.push([n - l, scrollY]); l = n; requestAnimationFrame(s); }; requestAnimationFrame(s); });
const end = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight), t = Date.now();
while (Date.now() - t < 40000 && await p.evaluate(() => scrollY) < end - 2) { await p.mouse.wheel(0, 120); await p.waitForTimeout(90); }
const f = (await p.evaluate(() => f)).slice(1), g = f.map((x) => x[0]);
console.log(`slow frames ${g.filter((x) => x > 25).length} of ${g.length}, worst ${Math.max(...g).toFixed(0)} ms, backward steps ${f.filter((x, i) => i && x[1] < f[i - 1][1] - 1).length}, reached ${f.at(-1)[1].toFixed(0)} of ${end}`);
console.log("slowest", (await p.evaluate(() => f.slice(1).map(([ms, y], i) => ({ ms: Math.round(ms), screen: +(y / innerHeight).toFixed(1), second: Math.round(f.slice(1, i + 2).reduce((a, x) => a + x[0], 0) / 1000) })).sort((a, b) => b.ms - a.ms).slice(0, 4).filter((x) => x.ms > 25))).map((x) => `${x.ms} ms at screen ${x.screen}, second ${x.second}`).join("; "));
await b.close();
