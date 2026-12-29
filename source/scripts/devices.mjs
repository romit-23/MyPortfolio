// node scripts/devices.mjs <url> <outDir> <chromium|firefox|webkit>: the whole page on real device sizes. Fails on errors, sideways scroll, a missing 3D scene, dead links or a stuck loader. Firefox and WebKit: npx playwright-core install firefox webkit
import { chromium, firefox, webkit, devices } from "playwright-core";
import { mkdirSync } from "node:fs";
const [url, out, engine] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await { chromium, firefox, webkit }[engine].launch(engine === "chromium" ? { executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] } : process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
const names = { chromium: ["Galaxy S9+", "Pixel 7", "Pixel 7 landscape", "Galaxy Tab S4"], firefox: [], webkit: ["iPhone SE", "iPhone 14", "iPhone 14 Pro Max", "iPhone 14 landscape", "iPad Mini", "iPad Pro 11 landscape"] }[engine];
const list = [...names.map((n) => [n, devices[n]]), ["laptop", { viewport: { width: 1366, height: 629 } }], ["desktop", { viewport: { width: 1920, height: 1000 } }], ...(engine === "firefox" ? [["narrow", { viewport: { width: 390, height: 844 } }]] : [])];
const places = ["#top", "#why+0.3", "#agentgate", "#agentgate+1", "#blocked+0.1", "#shipped", "#experience", "#prooffit", "#reader", "#guardnet", "#fraud", "#contact"];
let bad = 0;
const visit = async ([name, o]) => {
  const c = await b.newContext({ ...o, colorScheme: name.length % 2 ? "dark" : "light" }), p = await c.newPage(), wrong = [];
  p.on("pageerror", (e) => wrong.push(e.message)); p.on("console", (m) => m.type() === "error" && wrong.push(m.text()));
  await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading, null, { timeout: 15000 }).catch(() => wrong.push("loader stuck")); await p.waitForTimeout(1500);
  if (await p.evaluate(() => "static" in document.documentElement.dataset || !("scene" in document.documentElement.dataset))) wrong.push("no 3D scene");
  for (const [i, place] of places.entries()) {
    const [s, f = 0] = place.split("+");
    await p.evaluate(([s, f]) => scrollTo({ top: scrollY + document.querySelector(s).getBoundingClientRect().top + f * innerHeight, behavior: "instant" }), [s, f]); await p.waitForTimeout(place === "#agentgate+1" ? 2600 : 900);
    if (s === "#agentgate" && !await p.$$eval(".gate-stage .actions a", (as) => as.every((a) => { const r = a.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight || a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }))) wrong.push(`dead link at ${place}`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) wrong.push(`${over}px sideways at ${place}`);
    await p.screenshot({ path: `${out}/${name.replace(/\W+/g, "-")}-${String(i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 75, scale: "css" });
  }
  if (wrong.length) bad++; console.log(wrong.length ? "FAIL" : "ok  ", engine, name, [...new Set(wrong)].slice(0, 4).join(" | ")); await c.close();
};
await Promise.all([0, 1].map(async () => { for (let d; (d = list.shift());) await visit(d).catch((e) => { bad++; console.log("FAIL", engine, d[0], e.message.slice(0, 200)); }); }));
await b.close(); process.exit(bad ? 1 : 0);
