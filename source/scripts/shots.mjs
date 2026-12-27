// node scripts/shots.mjs <url> <outDir> <selector[@fraction],...> [WxH,...]
// THEME=dark for the dark theme. Fraction 0..1 = how far the viewport has moved through a section (default 0). One browser, sizes in parallel.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [url, out, list, sizes = "1366x629,390x844"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
try {
  await Promise.all(sizes.split(",").map(async (s) => {
    const [width, height] = s.split("x").map(Number), phone = width < 600;
    const p = await b.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone, colorScheme: process.env.THEME ?? "light", reducedMotion: process.env.REDUCED ? "reduce" : "no-preference" });
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(s, m.type(), m.text().slice(0, 200)));
    p.on("pageerror", (e) => console.log(s, "PAGEERROR", e.message));
    await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1500);
    console.log(s, "overflowX", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    for (const item of list.split(",")) {
      const [sel, f = "0"] = item.split("@");
      await p.evaluate(([sel, f]) => { const r = document.querySelector(sel).getBoundingClientRect(); scrollTo({ behavior: "instant", top: scrollY + r.top + Math.max(0, r.height - innerHeight) * +f }); }, [sel, f]);
      await p.waitForTimeout(1300);
      await p.screenshot({ path: `${out}/${width}-${sel.replace(/\W/g, "")}-${f}.png` });
    }
  }));
} finally { await b.close(); }
