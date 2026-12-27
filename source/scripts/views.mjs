import { chromium } from "playwright-core";
// node scripts/views.mjs <outDir> <WxH> <light or dark> <"0,#why+0.5,#contact"> [url]: one view per place, + is in screens.
import { mkdirSync } from "node:fs";
const [out, size, theme, list, url = "http://localhost:5190/"] = process.argv.slice(2), [width, height] = size.split("x").map(Number), phone = width < 600;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
mkdirSync(out, { recursive: true });
try { const p = await b.newPage({ viewport: { width, height }, colorScheme: theme, isMobile: phone, hasTouch: phone });
p.on("pageerror", (e) => console.log("PAGEERROR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1800);
console.log(size, "screens", await p.evaluate(() => (document.documentElement.scrollHeight / innerHeight).toFixed(1) + " over " + (document.documentElement.scrollWidth - innerWidth)));
let i = 0; for (const item of list.split(",")) { const [s, f = "0"] = item.split("+");
 await p.evaluate(([s, f]) => { const t = isNaN(+s) ? scrollY + document.querySelector(s).getBoundingClientRect().top : +s * innerHeight; scrollTo({ top: t + +f * innerHeight, behavior: "instant" }); }, [s, f]);
 await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${size}-${theme}-${String(i++).padStart(2, "0")}.jpg`, type: "jpeg", quality: 88 }); }
} finally { await b.close(); }
