// node scripts/spine.mjs <url> <outDir>: in both themes and in the stacked layout, presses every mark of the section navigation, checks it is the current one and the stack is on it and closed after the move, and takes a picture.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [url, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
let bad = 0;
const visit = async ([theme, width, height]) => {
  const p = await b.newPage({ viewport: { width, height }, colorScheme: theme });
  p.on("pageerror", (e) => { bad++; console.log("PAGEERROR", e.message); });
  await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1000);
  for (const h of await p.$$eval(".spine a", (as) => as.filter((a) => a.getClientRects().length).map((a) => a.hash).reverse())) {
    await p.click(`.spine a[href="${h}"]`);
    await p.evaluate(() => new Promise((done) => { let y = -1, n = 0; const t = setInterval(() => { n = scrollY === y ? n + 1 : 0; y = scrollY; if (n >= 5) { clearInterval(t); done(); } }, 60); }));
    await p.waitForTimeout(900);
    const now = await p.$$eval(".spine a[aria-current]", (as) => as.map((a) => a.hash).join());
    const off = await p.evaluate((h) => { const mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }; return Math.round(Math.abs(mid(document.querySelector(".spine-stack")) - mid(document.querySelector(`.spine a[href="${h}"]`)))); }, h);
    const open = await p.$eval(".spine-stack", (e) => +e.style.getPropertyValue("--open")), good = now === h && off <= 2 && open < .05; if (!good) bad++; console.log(good ? "ok  " : "FAIL", width, theme, h, now, `stack ${off}px off, open ${open}`);
    await p.screenshot({ path: `${out}/${width}-${theme}-${h.slice(1)}.jpg`, type: "jpeg", quality: 80 });
  }
  await p.setViewportSize({ width: 390, height: 844 }); const hidden = !(await p.isVisible(".spine")); if (!hidden) bad++; console.log(hidden ? "ok  " : "FAIL", "hidden on phones");
};
try { await Promise.all([["light", 1366, 629], ["dark", 1366, 629], ["light", 1024, 1000], ["dark", 640, 440]].map(visit)); } finally { await b.close(); }
process.exit(bad ? 1 : 0);
