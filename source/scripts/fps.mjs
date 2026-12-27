// node scripts/fps.mjs <light or dark> <url>: frame times while scrolling. Run it alone: anything else running spoils it.
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: 1366, height: 629 }, colorScheme: process.argv[2] }); await p.goto(process.argv[3]); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1500);
for (const [n, a, z] of [["statement", 0, 2.7], ["gate", "#agentgate", 2.4], ["dashboard", "#shipped", 0.8], ["guardnet", "#guardnet", 0.8], ["jobs", "#experience", 1.8]]) console.log(process.argv[2], n, await p.evaluate(async ([a, z]) => {
  const s = typeof a === "string" ? scrollY + document.querySelector(a).getBoundingClientRect().top - innerHeight : a; const g = []; let l = performance.now(), t0 = l;
  await new Promise((r) => { const f = (t) => { g.push(t - l); l = t; scrollTo({ top: s + (t - t0) / 4000 * (z + (s ? 1 : 0)) * innerHeight, behavior: "instant" }); t - t0 < 4000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
  g.sort((x, y) => x - y); return `median ${g[g.length >> 1].toFixed(1)} ms, p95 ${g[Math.floor(g.length * .95)].toFixed(1)}, worst ${g.at(-1).toFixed(0)}`; }, [a, z]));
await b.close();
