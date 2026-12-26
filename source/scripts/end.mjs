// The true bottom of the page: no empty scroll after the last section. node scripts/end.mjs <url> <out>
import { chromium } from "playwright-core";
const [url, out] = process.argv.slice(2), b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu","--ignore-gpu-blocklist","--use-angle=gl"] });
await Promise.all([["lap",1366,625],["big",1920,1080],["tab",820,1180],["ph",390,780]].map(async ([n, width, height]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on("pageerror", e => console.log("PAGEERROR", e.message)); await p.goto(url); await p.waitForSelector("html[data-ready]");
  await p.evaluate(() => scrollTo({ top: 1e7, behavior: "instant" })); await p.waitForTimeout(2200);
  console.log(n, await p.evaluate(() => { const c = document.querySelector("#contact").getBoundingClientRect(), h = document.querySelector("#contact h2").getBoundingClientRect(), t = document.querySelector(".top").getBoundingClientRect(); return `section ${Math.round(c.top)}-${Math.round(c.bottom)} of ${innerHeight}, heading ${Math.round(h.top)} below menu ${Math.round(t.bottom)}: ${h.top >= t.bottom}`; }));
  await p.screenshot({ path: `${out}/end-${n}.png` });
  if (n === "lap") { await p.mouse.move(960, 200, { steps: 10 }); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/end-cursor.png` }); }
})); await b.close();
