import { chromium } from "playwright-core";
const url = process.argv[2], exe = "/usr/bin/google-chrome";
const b = await chromium.launch({ executablePath: exe, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: +(process.env.W ?? 1440), height: +(process.env.H ?? 860) } });
p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
const t0 = Date.now(); await p.goto(url); await p.waitForSelector("html[data-ready]"); console.log("ready ms", Date.now() - t0);
await p.waitForTimeout(1500);
// Scroll through the whole flight in 12 s and record frame times.
console.log("frames", await p.evaluate(() => new Promise((done) => {
  const end = document.documentElement.scrollHeight - innerHeight, ts = []; let s = 0;
  const f = (n) => { s ||= n; ts.push(n); scrollTo({ top: end * Math.min(1, (n - s) / 20000), behavior: "instant" }); n - s < 20000 ? requestAnimationFrame(f) : (() => { const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b); done({ fps: Math.round(1000 * d.length / 20000), medianMs: +d[d.length >> 1].toFixed(1), p95Ms: +d[Math.floor(d.length * .95)].toFixed(1), worstMs: +d.at(-1).toFixed(0), canvas: document.querySelector("#world").width }); })(); };
  requestAnimationFrame(f);
})));
await p.screenshot({ path: process.argv[3] + "/end-of-flight.png" });
await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await p.waitForTimeout(1500);
console.log("back at top", await p.evaluate(() => [getComputedStyle(document.querySelector("#hero")).getPropertyValue("--show"), document.querySelector("nav.stops [aria-current]")?.textContent.trim()]));
await p.click('.hero-row a.button'); await p.waitForTimeout(1500);
console.log("projects button ->", await p.evaluate(() => [document.querySelector("nav.stops [aria-current]")?.textContent.trim(), document.querySelector("#agentgate").style.getPropertyValue("--show")]));
await p.click(".skip-flight"); await p.waitForTimeout(500);
console.log("skip ->", await p.evaluate(() => [Math.round(document.querySelector("#experience").getBoundingClientRect().top), "flying" in document.documentElement.dataset]));
await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await p.reload(); await p.waitForSelector("html[data-ready]");
const seen = []; for (let i = 0; i < 36; i++) { await p.keyboard.press("Tab"); await p.waitForTimeout(120); seen.push(await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return (e.textContent.trim() || e.tagName).slice(0, 26) + (r.bottom < 0 || r.top > innerHeight ? " OFFSCREEN" : ""); })); }
console.log("tab order", seen.join(" | "));
await b.close();
const c = await chromium.launch({ executablePath: exe, args: ["--disable-gpu", "--disable-3d-apis"] }), q = await c.newPage();
await q.goto(url); await q.waitForSelector("html[data-static]", { timeout: 15000 }).then(() => console.log("no WebGL -> still version"), () => console.log("no WebGL: FAILED"));
const m = await c.newPage({ viewport: { width: 390, height: 844 } }); await m.goto(url); await m.click(".menu-button"); await m.click('#menu a[href="#contact"]'); await m.waitForTimeout(400);
console.log("phone menu ->", await m.evaluate(() => [document.querySelector("#menu").matches(":popover-open"), Math.round(document.querySelector("#contact").getBoundingClientRect().top)]));
await c.close();
