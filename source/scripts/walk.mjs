// node scripts/walk.mjs <url> <outDir> <WxH> [step in screens]: scrolls the whole page like a visitor and saves each view.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [url, out, size, step = "0.8"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const [width, height] = size.split("x").map(Number), phone = width < 600;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone, colorScheme: process.env.THEME ?? "light" });
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 200)));
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1500);
  const end = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  console.log(size, "screens:", (end / height + 1).toFixed(1), "overflowX:", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  for (let y = 0, i = 0; ; i++, y = Math.min(end, y + height * +step)) {
    await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/${String(i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 85 });
    if (y >= end) break;
  }
} finally { await b.close(); }
