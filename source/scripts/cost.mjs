// node scripts/cost.mjs <url> [light or dark]: scrolls the whole page once and says where the time goes, part by part. Run it alone.
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: 1366, height: 629 }, colorScheme: process.argv[3] ?? "light" }), cdp = await p.context().newCDPSession(p);
await cdp.send("Performance.enable"); await p.goto(process.argv[2]); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(800);
const read = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const total = await p.evaluate(() => document.documentElement.scrollHeight / innerHeight - 1); let all = 0, slow = 0;
for (let s = 0; s < total; s++) {
  const a = await read(), g = await p.evaluate((s) => new Promise((r) => { const g = []; let l = performance.now(); const t0 = l, f = (t) => { g.push(t - l); l = t; scrollTo({ top: Math.min(s + (t - t0) / 1000, s + 1) * innerHeight, behavior: "instant" }); t - t0 < 1000 ? requestAnimationFrame(f) : r(g.slice(1)); }; requestAnimationFrame(f); }), s), z = await read(), ms = (k) => ((z[k] - a[k]) * 1000 / g.length).toFixed(1);
  const bad = g.filter((x) => x > 25).length; all += g.length; slow += bad;
  console.log(`${String(s).padStart(2)}  ${(await p.evaluate(() => [...document.querySelectorAll("main section")].filter((e) => { const r = e.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.left <= innerWidth / 2; }).at(-1).className.split(" ")[0])).padEnd(11)} slow ${String(bad).padStart(2)}/${g.length} worst ${Math.max(...g).toFixed(0).padStart(3)}  per frame: script ${ms("ScriptDuration")} style ${ms("RecalcStyleDuration")} layout ${ms("LayoutDuration")} all ${ms("TaskDuration")}`);
}
console.log(`slow frames ${slow} of ${all}`); await b.close();
