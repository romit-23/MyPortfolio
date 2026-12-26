// Full-page views of the ordinary sections and the still version.
import { chromium } from "playwright-core";
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
await Promise.all([["d", 1440, 860], ["m", 390, 844]].map(async ([n, width, height]) => {
  const p = await b.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto(url); await p.waitForSelector("html[data-static]");
  console.log(n, "overflowX", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  await p.addStyleTag({ content: ".top{position:absolute!important}" });
  await p.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode(); }))).catch((e) => console.log("IMAGE", e.message));
  await p.screenshot({ path: `${out}/static-${n}.png`, fullPage: true });
}));
await b.close();
