// [ONLY=webkit] node scripts/turn.mjs <url> [folder for pictures]: the ring must turn all the way, in small steps, before the blades open, also at 30 frames a second (iPhone Low Power Mode),
// 15 frames a second, a slow processor and without WebGL. Reads every value of the turn that is drawn. WebKit: set BROWSER_PATH if needed.
import { chromium, webkit, devices } from "playwright-core";
const [url, out] = process.argv.slice(2), gpu = ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"], phone = devices["Pixel 7"], iphone = devices["iPhone 14 Pro Max"];
const sets = [["chrome", chromium, phone, {}], ["chrome laptop", chromium, { viewport: { width: 1366, height: 629 } }, {}], ["chrome 30 fps", chromium, phone, { every: 33 }], ["chrome 15 fps", chromium, phone, { every: 66 }], ["chrome slow processor", chromium, phone, { cpu: 6 }], ["chrome, no WebGL", chromium, phone, { none: true }], ["webkit", webkit, iphone, {}], ["webkit 30 fps", webkit, iphone, { every: 33 }], ["webkit, no WebGL", webkit, iphone, { none: true }]];
let bad = 0;
for (const [name, engine, device, o] of sets.filter((s) => s[0].includes(process.env.ONLY ?? ""))) {
  const b = await engine.launch(engine === chromium ? { executablePath: "/usr/bin/google-chrome", args: gpu } : process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}), p = await (await b.newContext(device)).newPage();
  if (o.cpu) await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: o.cpu });
  await p.addInitScript((o) => {
    window.V = [];
    if (o.every) { const real = requestAnimationFrame.bind(window); let next = 0; window.requestAnimationFrame = (f) => real(function wait(now) { if (now < next - 4) return real(wait); setTimeout(() => { next = now + o.every; }); f(now); }); }
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) {
      if (o.none && /webgl/.test(type)) return null;
      const g = get.call(this, type, ...a);
      if (g && this.closest(".loader")) { const find = g.getUniformLocation.bind(g), set = g.uniform1f.bind(g); let L; g.getUniformLocation = (q, n) => { const u = find(q, n); if (n === "L") L = u; return u; }; g.uniform1f = (u, v) => { if (u && u === L) V.push([performance.now(), v]); set(u, v); }; }
      return g;
    };
    const watch = () => { const f = document.querySelector(".loader.flat.turn:not(.live) .film"); if (f?.style.transform) V.push([performance.now(), +f.style.opacity]); if (document.documentElement.dataset.loading === "open") window.OPEN ??= performance.now(); if (document.body && !document.documentElement.dataset.loading) window.DONE ??= performance.now(); requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  }, o);
  await p.goto(url);
  if (out) for (let i = 0; i < 14; i++) { await p.screenshot({ path: `${out}/${name.replace(/\W+/g, "-")}-${String(i).padStart(2, "0")}.png` }).catch(() => {}); await p.waitForTimeout(150); }
  await p.waitForFunction(() => window.DONE, null, { timeout: 30000 }).catch(() => {});
  const { v, open, done } = await p.evaluate(() => ({ v: V, open: window.OPEN, done: window.DONE })), moving = v.filter((x) => x[1] > 0), l = moving.map((x) => x[1]);
  const step = Math.max(...l.map((x, i) => x - (l[i - 1] ?? 0))), gap = Math.max(...moving.slice(1).map((x, i) => x[0] - moving[i][0])), last = Math.max(...l), good = last > .97 && step < (o.none ? .2 : .08) && done && moving.at(-1)[0] <= open;
  if (!good) bad++;
  console.log(good ? "ok  " : "FAIL", name, "|", `${l.length} frames, ends at ${last.toFixed(3)}, largest step ${step.toFixed(3)}, longest wait ${Math.round(gap)} ms, turn ${Math.round(moving[0]?.[0])} to ${Math.round(moving.at(-1)?.[0])}, page at ${Math.round(done)} ms`);
  await b.close();
}
process.exit(bad ? 1 : 0);
