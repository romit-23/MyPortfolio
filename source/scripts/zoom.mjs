// node scripts/zoom.mjs <url>: the loader on many devices. The opening screen must grow all the way, never fade, and be done in time. The closed object and the name must fit on the screen.
// [ONLY=firefox] runs one set. WebKit and Firefox: set WEBKIT_PATH and FIREFOX_PATH if playwright does not find them (BROWSER_PATH still works for WebKit).
import { chromium, firefox, webkit, devices } from "playwright-core";
const url = process.argv[2], gpu = ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"], laptop = { viewport: { width: 1366, height: 629 } };
const phones = ["Galaxy S9+", "Pixel 7", "Pixel 7 landscape", "Galaxy Tab S4"], apple = ["iPhone SE", "iPhone 14", "iPhone 14 landscape", "iPhone 14 Pro Max", "iPad Mini", "iPad Pro 11 landscape"];
const small = [["tiny phone", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["folded phone", { viewport: { width: 280, height: 653 }, isMobile: true, hasTouch: true }], ["laptop", laptop], ["phone held sideways", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }], ["large screen", { viewport: { width: 2560, height: 1300 } }]];
const sets = [
  ["chrome", chromium, gpu, [...phones.map((n) => [n, devices[n]]), ...small]],
  ["chrome, slow processor", chromium, gpu, [["Pixel 7", devices["Pixel 7"], 6]]],
  ["chrome, no graphics chip", chromium, ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"], [["laptop", laptop], ["Pixel 7", devices["Pixel 7"]]]],
  ["chrome, no WebGL", chromium, ["--disable-gpu", "--disable-software-rasterizer"], [["Pixel 7", devices["Pixel 7"]], ["laptop", laptop]]],
  ["webkit", webkit, null, [...apple.map((n) => [n, devices[n]])]],
  ["firefox", firefox, null, [["phone", { viewport: { width: 390, height: 844 } }], ["laptop", laptop]]],
].filter((s) => s[0].includes(process.env.ONLY ?? "")), path = { [webkit.name()]: process.env.WEBKIT_PATH ?? process.env.BROWSER_PATH, [firefox.name()]: process.env.FIREFOX_PATH };
let bad = 0;
const one = async (b, set, [name, o, cpu]) => {
  const p = await (await b.newContext(o)).newPage();
  if (cpu) await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await p.addInitScript(() => { window.Z = []; const f = (now) => { const n = document.querySelector(".loader-name"), film = document.querySelector(".film"); if (!window.FIT && n && film?.offsetWidth && document.documentElement.dataset.loading === "wait" && getComputedStyle(n).opacity === "1") { const a = n.getBoundingClientRect(), i = film.getBoundingClientRect(), s = i.width; window.FIT = [i.left + s * 0.13 >= 0 && i.right - s * 0.12 <= innerWidth && i.top + s * 0.15 >= 0, a.top >= i.top + s * 0.79 && a.bottom <= innerHeight - 4, document.documentElement.scrollWidth <= innerWidth]; } const l = document.querySelector(".loader"), h = document.querySelector(".hero h1"); if (l && h && document.documentElement.dataset.loading === "open") Z.push([now, +(h.style.transform.match(/[\d.]+/)?.[0] ?? 1), +getComputedStyle(l).opacity, l.matches(".flat")]); else if (Z.length) return console.log("ZOOM" + JSON.stringify({ z: Z, end: now, fit: window.FIT ?? [] })); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  // The page tells its result itself: asking a page does not work with every pair of playwright and Firefox.
  const told = p.waitForEvent("console", { predicate: (m) => m.text().startsWith("ZOOM"), timeout: 30000 }).then((m) => JSON.parse(m.text().slice(4)), () => ({ z: [], end: 0, fit: [] }));
  await p.goto(url); const { z, end, fit } = await told, size = z.map((x) => x[1]), ms = Math.round(end - (z[0]?.[0] ?? 0));
  const good = z.length > 4 && size[0] < .7 && size.at(-1) > .9 && size.every((s, i) => !i || s >= size[i - 1] - .001) && z.every((x) => x[2] === 1) && end && ms < 4000 && fit.length && fit.every(Boolean);
  if (!good) bad++; console.log(good ? "ok  " : "FAIL", set, "|", name, "|", `zoom ${ms} ms, ${z.length} frames, done at ${Math.round(end)} ms${z.at(-1)?.[3] ? ", light version" : ""}${fit.length && fit.every(Boolean) ? "" : `, object fits, name fits, page fits: ${fit}`}`); await p.context().close();
};
// The slow sets run by themselves, or they would slow the others down.
const run = async ([set, engine, args, list], wide) => { const b = await engine.launch(args ? { executablePath: "/usr/bin/google-chrome", args } : { executablePath: path[engine.name()] }); try { const todo = [...list]; await Promise.all(Array.from({ length: wide }, async () => { for (let d; (d = todo.shift());) await one(b, set, d).catch((e) => { bad++; console.log("FAIL", set, d[0], e.message.slice(0, 120)); }); })); } finally { await b.close(); } };
for (const s of sets) await run(s, s[3].length > 2 ? 2 : 1);
process.exit(bad ? 1 : 0);
