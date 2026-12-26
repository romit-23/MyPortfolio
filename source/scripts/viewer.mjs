// Opens every screenshot, checks it loads, closes it, and checks the keyboard returns. node scripts/viewer.mjs <url> <out>
import { chromium } from "playwright-core";
const [url, out] = process.argv.slice(2), b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
await Promise.all([["d", 1366, 650], ["m", 390, 780]].map(async ([n, width, height]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on("pageerror", (e) => console.log("PAGEERROR", e.message)); await p.goto(url); await p.waitForSelector("html[data-ready]");
  for (let i = 0; i < await p.locator("a[data-note]").count(); i++) {
    const a = p.locator("a[data-note]").nth(i); await a.focus(); await p.waitForTimeout(500); const y = await p.evaluate(() => scrollY);
    await p.keyboard.press("Enter"); await p.waitForTimeout(700);
    const s = await p.evaluate(() => { const v = document.querySelector(".viewer"), i = v.querySelector("img"), r = i.getBoundingClientRect(); return [v.open, i.naturalWidth, Math.round(r.width), Math.round(r.height), v.scrollHeight > v.clientHeight + 1]; });
    if (i < 3) await p.screenshot({ path: `${out}/view-${n}${i}.png` });
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    console.log(n, i, s.join(" "), await p.evaluate((y) => [!document.querySelector(".viewer").open, document.activeElement.matches("a[data-note]"), Math.abs(scrollY - y) < 2].join(" "), y));
  }
}));
await b.close();
