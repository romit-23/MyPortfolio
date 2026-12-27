// node scripts/audit.mjs <width> <height> <light or dark> <url>: load on a slow connection, contrast under 4.5, small targets, words and screens per section.
import { chromium } from "playwright-core";
const [w, h, theme] = [+process.argv[2], +process.argv[3], process.argv[4]];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, isMobile: w < 600, hasTouch: w < 600 }), p = await c.newPage();
let bytes = 0; const cdp = await c.newCDPSession(p); await cdp.send("Network.enable"); cdp.on("Network.loadingFinished", (e) => bytes += e.encodedDataLength);
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 100, downloadThroughput: 1.2e6, uploadThroughput: 5e5 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await p.addInitScript(() => { window.L = 0; window.C = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.L = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.C += e.value; }).observe({ type: "layout-shift", buffered: true }); });
await p.goto(process.argv[5]); await p.waitForFunction(() => "scene" in document.documentElement.dataset, null, { timeout: 15000 }).catch(() => {});
const load = await p.evaluate(() => ({ LCPms: Math.round(window.L), sceneReadyMs: Math.round(performance.now()), shift: +window.C.toFixed(3) })); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
const out = await p.evaluate(async () => {
  const lum = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const low = {}, tap = new Set(), secs = {}; const H = innerHeight;
  for (const s of document.querySelectorAll("main > section")) { const r = s.getBoundingClientRect(); secs[s.id] = { at: +((r.top + scrollY) / H).toFixed(1), screens: +(r.height / H).toFixed(1), words: s.innerText.split(/\s+/).length }; }
  for (const s of document.querySelectorAll("main > section")) { scrollTo({ top: s.offsetTop - H * .2, behavior: "instant" }); await new Promise((r) => setTimeout(r, 850)); const bg = rgb(getComputedStyle(document.body).backgroundColor).slice(0, 3);
    for (const e of s.querySelectorAll("p,li,dt,dd,a,span,h3,td,th")) { const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); if (!own || e.closest(".hl,mark,.lens,.why-stage,button")) continue; const st = getComputedStyle(e), a = lum(rgb(st.color).slice(0, 3)), z = lum(bg), k = (Math.max(a, z) + .05) / (Math.min(a, z) + .05); if (k < 4.5) low[s.id + ":" + e.textContent.trim().slice(0, 25)] = +k.toFixed(2); }
    for (const a of s.querySelectorAll("a,button")) { const r = a.getBoundingClientRect(); if (r.height && r.height < 44) tap.add(a.textContent.trim() + " " + Math.round(r.height)); } }
  return { secs, low, smallTargets: [...tap] };
});
console.log(JSON.stringify({ view: `${w} ${theme}`, load, KB: Math.round(bytes / 1024), ...out })); await b.close();
