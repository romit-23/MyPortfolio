// node scripts/zoom.mjs <url>: the loader on many devices. The opening screen must grow all the way, never fade, and be done in time. WebKit: set BROWSER_PATH.
import { chromium, webkit, devices } from "playwright-core";
const url = process.argv[2], gpu = ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"], laptop = { viewport: { width: 1366, height: 629 } };
const phones = ["Galaxy S9+", "Pixel 7", "Pixel 7 landscape", "Galaxy Tab S4"], apple = ["iPhone SE", "iPhone 14", "iPhone 14 landscape", "iPhone 14 Pro Max", "iPad Mini", "iPad Pro 11 landscape"];
const small = [["tiny phone", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["folded phone", { viewport: { width: 280, height: 653 }, isMobile: true, hasTouch: true }], ["laptop", laptop], ["large screen", { viewport: { width: 2560, height: 1300 } }]];
const sets = [
  ["chrome", chromium, gpu, [...phones.map((n) => [n, devices[n]]), ...small]],
  ["chrome, slow processor", chromium, gpu, [["Pixel 7", devices["Pixel 7"], 6]]],
  ["chrome, no graphics chip", chromium, ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], [["laptop", laptop], ["Pixel 7", devices["Pixel 7"]]]],
  ["chrome, no WebGL", chromium, ["--disable-gpu", "--disable-software-rasterizer"], [["Pixel 7", devices["Pixel 7"]], ["laptop", laptop]]],
  ["webkit", webkit, null, [...apple.map((n) => [n, devices[n]]), ["iPhone too old for AVIF", devices["iPhone SE"], 0, true]]],
];
let bad = 0;
const one = async (b, set, [name, o, cpu, old]) => {
  const p = await (await b.newContext(o)).newPage();
  if (cpu) await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
  if (old) await p.route(/iris\.avif/, (r) => r.fulfill({ body: "not a picture this browser knows", contentType: "image/avif" }));
  await p.addInitScript(() => { window.Z = []; const f = (now) => { const l = document.querySelector(".loader"), h = document.querySelector(".hero h1"); if (l && h && document.documentElement.dataset.loading === "open") Z.push([now, +(h.style.transform.match(/[\d.]+/)?.[0] ?? 1), +getComputedStyle(l).opacity, l.matches(".flat")]); else if (Z.length) window.END ??= now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await p.goto(url); await p.waitForFunction(() => window.END, null, { timeout: 30000 }).catch(() => {});
  const { z, end } = await p.evaluate(() => ({ z: Z, end: window.END ?? 0 })), size = z.map((x) => x[1]), ms = Math.round(end - (z[0]?.[0] ?? 0));
  const good = z.length > 4 && size[0] < .7 && size.at(-1) > .9 && size.every((s, i) => !i || s >= size[i - 1] - .001) && z.every((x) => x[2] === 1) && end && ms < 4000;
  if (!good) bad++; console.log(good ? "ok  " : "FAIL", set, "|", name, "|", `zoom ${ms} ms, ${z.length} frames, done at ${Math.round(end)} ms${z.at(-1)?.[3] ? ", light version" : ""}`); await p.context().close();
};
// The slow sets run by themselves, or they would slow the others down.
const run = async ([set, engine, args, list], wide) => { const b = await engine.launch(args ? { executablePath: "/usr/bin/google-chrome", args } : process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}); try { const todo = [...list]; await Promise.all(Array.from({ length: wide }, async () => { for (let d; (d = todo.shift());) await one(b, set, d).catch((e) => { bad++; console.log("FAIL", set, d[0], e.message.slice(0, 120)); }); })); } finally { await b.close(); } };
await Promise.all([run(sets[0], 2), run(sets[4], 2)]);
for (const s of sets.slice(1, 4)) await run(s, 1);
process.exit(bad ? 1 : 0);
