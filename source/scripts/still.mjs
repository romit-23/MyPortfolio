// node scripts/still.mjs <url> <folder for frames>: draws public/still/ and writes src/still.json (where each sphere is), the spheres of the opening and the contact screen for browsers without WebGL. Needs ffmpeg.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const list = [["wide", 1440, 720, 1.25], ["tall", 412, 860, 2]].flatMap(([shape, width, height, scale]) => [["hero", "light"], ["hero", "dark"], ["contact", "dark"]].map(([place, theme]) => ({ name: place === "hero" ? `hero-${theme}-${shape}` : `contact-${shape}`, place, theme, width, height, scale })));
const places = {};
await Promise.all(list.map(async (s) => {
  const p = await (await b.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale, colorScheme: s.theme })).newPage();
  await p.goto(`${url}#${s.place === "hero" ? "top" : "contact"}`); await p.waitForTimeout(1500);
  if (s.place === "contact") await p.evaluate(() => scrollTo({ top: 1e7, behavior: "instant" }));
  await p.addStyleTag({ content: "html,body{background:none!important}main,.top,.spine,.skip-link{visibility:hidden!important}#scene{mask-image:none!important}" });
  await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/${s.name}.png`, omitBackground: true });
  const at = await p.evaluate(() => new Promise((done) => document.querySelector("#scene").dispatchEvent(new CustomEvent("where", { detail: done }))));
  places[`${s.place}-${s.name.split("-").at(-1)}`] = { w: s.width, h: s.height, at: at.map((b) => [+b.x.toFixed(1), +b.y.toFixed(1), +b.r.toFixed(1)]) };
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", `${out}/${s.name}.png`, "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", `public/still/${s.name}.webp`]);
}));
writeFileSync("src/still.json", JSON.stringify(places, Object.keys(places).sort().concat("w", "h", "at")) + "\n");
await b.close();
