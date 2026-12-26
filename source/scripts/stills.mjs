// Renders public/stills/*.webp from the live scene, for the still version. node scripts/stills.mjs <url>
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { tmpdir } from "node:os";
mkdirSync("public/stills", { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(process.argv[2]); await p.waitForSelector("html[data-ready]");
await p.addStyleTag({ content: "body>*:not(canvas):not(main){visibility:hidden!important} main{visibility:hidden}" });
for (const n of ["hero", "agentgate", "prooffit", "reader", "guardnet", "fraud", "experience", "decides", "paper", "skills", "contact"]) {
  await p.evaluate((n) => { const s = document.getElementById(n); scrollTo({ top: s.offsetTop + (n === "hero" ? 0 : (s.offsetHeight - innerHeight) * (n === "experience" ? 0.15 : 0.97)), behavior: "instant" }); }, n);
  await p.waitForTimeout(1300); const f = `${tmpdir()}/still-${process.pid}.png`; await p.screenshot({ path: f });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", f, "-quality", "78", `public/stills/${n === "experience" ? "career" : n}.webp`]);
}
await b.close();
