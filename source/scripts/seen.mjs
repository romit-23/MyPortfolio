// node scripts/seen.mjs <url>: scrolls the page and reports any deck or experience text that is never fully visible and uncovered.
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
let bad = 0;
try {
  await Promise.all([[1366, 629], [390, 844], [390, 664], [820, 1180]].map(async ([width, height]) => {
    const p = await b.newPage({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 });
    await p.goto(process.argv[2]); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1200);
    const missed = await p.evaluate(async () => {
      const els = [...document.querySelectorAll(":is(#decides,#shipped,#prooffit,#reader,#guardnet,#fraud,#experience,#skills) :is(h2,h3,p,li,dt,dd,a)")].filter((e) => e.textContent.trim() && !e.closest(".sr-only"));
      const seen = new Set(), root = document.documentElement, jobs = document.querySelector("#experience").getBoundingClientRect().top + scrollY; // jobs fade in and out, so wait there
      for (let y = document.querySelector(".blocked").offsetTop; y < root.scrollHeight; y += innerHeight * 0.07) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((r) => setTimeout(r, y > jobs - innerHeight * 0.3 && y < jobs + innerHeight * 1.2 ? 500 : 40));
        for (const e of els) if (!seen.has(e)) {
          const r = e.getBoundingClientRect(), lines = [...e.getClientRects()], a = lines[0], z = lines.at(-1);
          if (!r.width || r.top < 60 || r.bottom > innerHeight) continue;
          let o = 1; for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity;
          const hit = (x, y) => { const h = document.elementFromPoint(x, y); return h && (e.contains(h) || h.contains(e)); };
          if (o > 0.85 && hit(a.left + 3, a.top + 5) && hit(z.left + 3, z.bottom - 5)) seen.add(e);
        }
      }
      return els.filter((e) => !seen.has(e) && !(innerHeight < 700 && innerWidth < 700 && e.closest(".jobs"))) // short phones: jobs change by tap
        .map((e) => `${e.closest("section").className}: ${e.textContent.trim().slice(0, 40)}`);
    });
    bad += missed.length; console.log(`${width}x${height}`, missed.length ? missed : "everything is seen");
  }));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
