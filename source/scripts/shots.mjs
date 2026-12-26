// node scripts/shots.mjs <url> <outDir> <desktop|phone> <comma list of flight positions, e.g. 0,0.5,1,after>
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [url, out, kind, list] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const phone = kind === "phone";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: +(process.env.W ?? 1440), height: +(process.env.H ?? 860) }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 });
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 200)));
p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await p.goto(url); await p.waitForSelector("html[data-ready],html[data-static]", { timeout: 40000 });
console.log(await p.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"), e = g?.getExtension("WEBGL_debug_renderer_info"); return `${g?.getParameter(e.UNMASKED_RENDERER_WEBGL)} static=${"static" in document.documentElement.dataset} overflowX=${document.documentElement.scrollWidth - innerWidth}`; }));
for (const v of list.split(",")) {
  await p.evaluate((v) => {
    const s = [...document.querySelectorAll(".stop")], vh = innerHeight, i = Math.floor(+v), a = s[i], n = s[i + 1];
    scrollTo({ behavior: "instant", top: v === "after" ? document.querySelector("#experience").offsetTop
      : +v % 1 ? a.offsetTop + a.offsetHeight - vh + (+v % 1) * (n.offsetTop - a.offsetTop - a.offsetHeight + vh) : a.offsetTop + (i ? (a.offsetHeight - vh) * +(new URLSearchParams(location.hash.slice(1)).get('at') ?? 0.7) : 0) });
  }, v);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${kind}-${v}.png` });
}
await b.close();
