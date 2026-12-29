// node scripts/still.mjs <url> <folder for frames>: draws public/still/ and writes src/still.json (where each layer is), the tower of the opening and the finished object of the contact screen for browsers without WebGL. Needs ffmpeg.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const list = [["wide", 1440, 720, 2], ["tall", 430, 860, 3]].flatMap(([shape, width, height, scale]) => [["hero", "light"], ["hero", "dark"], ["contact", "dark"]].map(([place, theme]) => ({ name: place === "hero" ? `hero-${theme}-${shape}` : `contact-${shape}`, place, theme, width, height, scale })));
const places = {};
await Promise.all(list.map(async (s) => {
  const p = await (await b.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale, colorScheme: s.theme })).newPage();
  await p.goto(`${url}#${s.place === "hero" ? "top" : "contact"}`); await p.waitForTimeout(1500);
  if (s.place === "contact") await p.evaluate(() => scrollTo({ top: 1e7, behavior: "instant" }));
  // Only the part of the screen that is free of words.
  const clip = await p.evaluate(([place, tall]) => { const text = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); }; if (place === "hero") { const r = document.querySelector(".hero-room").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; } const top = 56; if (tall) { const y = text(".reach").bottom; return { x: 0, y, width: innerWidth, height: innerHeight - y }; } const x = innerWidth * .56; return { x, y: top, width: innerWidth - x, height: innerHeight - top }; }, [s.place, s.name.endsWith("tall")]);
  await p.addStyleTag({ content: "html,body{background:none!important}main,.top,.spine,.skip-link,.veil{visibility:hidden!important}#scene{mask-image:none!important}" });
  // The word can change, the picture cannot: it shows the question mark, and the answer is in the row of words.
  if (s.place === "hero") await p.evaluate(() => document.dispatchEvent(new CustomEvent("newword", { detail: 11 })));
  await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/${s.name}.png`, omitBackground: true, clip });
  const at = await p.evaluate(() => new Promise((done) => document.querySelector("#scene").dispatchEvent(new CustomEvent("where", { detail: done }))));
  places[`${s.place}-${s.name.split("-").at(-1)}`] = { w: Math.round(clip.width), h: Math.round(clip.height), at: (s.place === "hero" ? at.filter((b) => b.name === "hero").sort((a, b) => a.y - b.y).map((b) => [b.x - clip.x, b.y - clip.y, b.r * 1.3, b.r * .5]) : [[at.reduce((n, b) => n + b.x, 0) / at.length - clip.x, at.reduce((n, b) => n + b.y, 0) / at.length - clip.y, at[0].r * 1.4, at[0].r * 1.15]]).map((b) => b.map((v) => +v.toFixed(1))) };
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", `${out}/${s.name}.png`, "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", `public/still/${s.name}.webp`]);
}));
writeFileSync("src/still.json", JSON.stringify(places, Object.keys(places).sort().concat("w", "h", "at")) + "\n");
await b.close();
