// [ONLY=webkit] node scripts/turn.mjs <url> [folder for pictures]: the light must run all the way round the closed object, in small steps, before it opens, and the way in must be drawn from start to end,
// also at 30 frames a second (iPhone Low Power Mode), 15 frames a second, with a slow processor, a slow network and without WebGL. Reads every value that is drawn. WebKit: set BROWSER_PATH if needed.
import { chromium, webkit, devices } from "playwright-core";
const [url, out] = process.argv.slice(2), gpu = ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"], phone = devices["Pixel 7"], iphone = devices["iPhone 14 Pro Max"];
const sets = [["chrome", chromium, phone, {}], ["chrome laptop", chromium, { viewport: { width: 1366, height: 629 } }, {}], ["chrome 30 fps", chromium, phone, { every: 33 }], ["chrome 15 fps", chromium, phone, { every: 66 }], ["chrome slow processor", chromium, phone, { cpu: 6 }], ["chrome slow scene", chromium, phone, { late: 2500 }], ["chrome, no WebGL", chromium, phone, { none: true }], ["webkit", webkit, iphone, {}], ["webkit 30 fps", webkit, iphone, { every: 33 }], ["webkit, no WebGL", webkit, iphone, { none: true }]];
let bad = 0;
for (const [name, engine, device, o] of sets.filter((s) => s[0].includes(process.env.ONLY ?? ""))) {
  const b = await engine.launch(engine === chromium ? { executablePath: "/usr/bin/google-chrome", args: gpu } : process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}), p = await (await b.newContext(device)).newPage();
  if (o.cpu) await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: o.cpu });
  if (o.late) await p.route(/scene-.*\.js/, async (r) => { await new Promise((done) => setTimeout(done, o.late)); await r.continue(); });
  await p.addInitScript((o) => {
    // V: [time, how far the light has run in laps, live]. Z: [time, size of the opening screen].
    window.V = []; window.Z = [];
    if (o.every) { const real = requestAnimationFrame.bind(window); let next = 0; window.requestAnimationFrame = (f) => real(function wait(now) { if (now < next - 4) return real(wait); setTimeout(() => { next = now + o.every; }); f(now); }); }
    let angle = null, laps = 0; const light = (a, live) => { if (angle !== null) laps += ((a - angle) % 1 + 1.5) % 1 - 0.5; angle = a; V.push([performance.now(), laps, live]); };
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) {
      if (o.none && /webgl/.test(type)) return null;
      const g = get.call(this, type, ...a);
      if (g && !g.seen && this.closest(".loader")) { g.seen = true; const find = g.getUniformLocation.bind(g), set = g.uniform3fv.bind(g); let S; g.getUniformLocation = (q, n) => { const u = find(q, n); if (n === "sweep") S = u; return u; }; g.uniform3fv = (u, v) => { if (u && u === S) light(-Math.atan2(v[1], v[0]) / Math.PI / 2, true); set(u, v); }; }
      return g;
    };
    let was = "";
    const watch = () => {
      const now = performance.now(), l = document.querySelector(".loader"), state = document.documentElement.dataset.loading;
      if (l?.matches(".flat")) { const a = l.querySelector(".lit").style.getPropertyValue("--at"); if (a && a !== was) { if (!was) angle = null; was = a; light(parseFloat(a) / 360, false); } }
      if (state === "open") { window.OPEN ??= now; const m = document.querySelector(".hero h1").style.transform.match(/[\d.]+/); if (m) Z.push([now, +m[0]]); }
      if (document.body && !state) window.DONE ??= now; else requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }, o);
  await p.goto(url);
  if (out) for (let i = 0; i < 14; i++) { await p.screenshot({ path: `${out}/${name.replace(/\W+/g, "-")}-${String(i).padStart(2, "0")}.png` }).catch(() => {}); await p.waitForTimeout(150); }
  await p.waitForFunction(() => window.DONE, null, { timeout: 30000 }).catch(() => {});
  const { v, z, open, done } = await p.evaluate(() => ({ v: V, z: Z, open: window.OPEN, done: window.DONE })), before = v.filter((x) => x[0] <= open), steps = before.slice(1).map((x, i) => x[1] - before[i][1]);
  const step = Math.max(...steps), gap = Math.max(...before.slice(1).map((x, i) => x[0] - before[i][0])), laps = before.at(-1)?.[1] ?? 0, flat = !v.at(-1)?.[2], grow = Math.max(...z.slice(1).map((x, i) => x[1] - z[i][1]));
  // A light that stands still between two frames would be a step of nothing.
  const good = laps > 0.94 && step < (flat ? 0.2 : 0.06) && steps.filter((s) => s < 0.0005).length < 4 && done && z.length > 10 && z[0][1] < 0.7 && z.at(-1)[1] > 0.99 && grow < (flat ? 0.2 : 0.06) && (!o.late || laps > 1.5);
  if (!good) bad++;
  console.log(good ? "ok  " : "FAIL", name, "|", `${before.length} frames, ${laps.toFixed(2)} laps, largest step ${step.toFixed(3)}, longest wait ${Math.round(gap)} ms | way in ${Math.round(done - open)} ms, ${z.length} frames, largest step ${grow.toFixed(3)} | starts ${Math.round(before[0]?.[0])}, page at ${Math.round(done)} ms${flat ? ", light version" : ""}`);
  await b.close();
}
process.exit(bad ? 1 : 0);
