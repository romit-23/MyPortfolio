// Every section at three moments, top to bottom: arriving, reading, leaving. node scripts/walk.mjs <url> <out> <desktop|phone> <from> <to>
import { chromium } from "playwright-core"; import { mkdirSync } from "node:fs";
const [url, out, kind, a, z] = process.argv.slice(2), phone = kind === "phone"; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1366, height: 650 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
p.on("pageerror", (e) => console.log("PAGEERROR", e.message)); await p.goto(url); await p.waitForSelector("html[data-ready]");
for (let i = +a; i <= +z; i++) for (const [n, k] of [["a", -0.3], ["b", 0.02], ["c", 0.95]]) {
  const ok = await p.evaluate(([i, k]) => { const s = document.querySelectorAll(".stop")[i], h = s.offsetHeight - innerHeight; const y = s.offsetTop + (k < 0 ? k * innerHeight : k * h); if (y < 0) return false; scrollTo({ top: y, behavior: "instant" }); return true; }, [i, k]);
  if (!ok) continue; await p.waitForTimeout(1100); await p.screenshot({ path: `${out}/${kind}-${String(i).padStart(2, "0")}${n}.png`, scale: "css" });
}
await b.close();
