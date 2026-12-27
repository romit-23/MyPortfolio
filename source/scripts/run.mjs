// node scripts/run.mjs <outDir> <url> [WxH:theme,...]: the sideways run, one picture at each step.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [out, url, list = "1366x629:light"] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
await Promise.all(list.split(",").map(async (v) => {
  const [size, theme] = v.split(":"), [width, height] = size.split("x").map(Number), p = await b.newPage({ viewport: { width, height }, colorScheme: theme });
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1200);
  console.log(v, await p.evaluate(() => JSON.stringify({ sideways: !!document.querySelector(".sideways"), screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(1), over: document.documentElement.scrollWidth - innerWidth, heights: [...document.querySelectorAll(".run section")].map((s) => s.scrollHeight) })));
  for (const t of [-.4, 0, .28, .6, .9, 1.35, 1.8, 2.2, 2.5, 2.9, 3.2]) { await p.evaluate((t) => scrollTo({ top: scrollY + document.querySelector(".run").getBoundingClientRect().top + t * innerHeight, behavior: "instant" }), t); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}/${size}-${theme}-${(t + 1).toFixed(2)}.jpg`, type: "jpeg", quality: 85, scale: "css" }); }
}));
await b.close();
