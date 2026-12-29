// node scripts/smooth.mjs <url> [chromium|firefox|webkit] [WxH]: turns the wheel through the opening, the statement and the gate as a hand does, then flicks, forwards and back,
// and records every layer on every frame. Fails if one moves more than 90 px in a frame, or changes its speed by more than 30 px a frame, counted for 60 frames a second.
// Movement of the page itself is taken off. The layer that comes to the camera (redder than red) is left out: it has to fill the screen.
import { chromium, firefox, webkit } from "playwright-core";
const [url, engine = "chromium", size = "1366x629"] = process.argv.slice(2), [width, height] = size.split("x").map(Number);
const b = await { chromium, firefox, webkit }[engine].launch(engine === "chromium" ? { executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] } : process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width, height } }); p.on("pageerror", (e) => { bad++; console.log("PAGEERROR", e.message); });
  await p.addInitScript(() => { sessionStorage.opened = "1"; }); await p.goto(url); await p.waitForTimeout(1500);
  const cdp = engine === "chromium" ? await p.context().newCDPSession(p) : null; await cdp?.send("Performance.enable");
  const spent = async () => (await cdp?.send("Performance.getMetrics"))?.metrics.find((m) => m.name === "TaskDuration").value ?? 0;
  await p.evaluate(() => { const c = document.querySelector("#scene"); window.log = []; let last = 0; const f = (t) => { c.dispatchEvent(new CustomEvent("where", { detail: (l) => window.log.push({ t, y: scrollY, l: l.map((m) => [m.name + m.id, m.x, m.y, m.red, m.page]) }) })); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const place = (s, f = 0) => p.evaluate(([s, f]) => { scrollTo({ top: scrollY + document.querySelector(s).getBoundingClientRect().top + f * innerHeight, behavior: "instant" }); }, [s, f]);
  const wheel = async (n, d, wait) => { for (let i = 0; i < n; i++) { await p.mouse.wheel(0, d); if (wait) await p.waitForTimeout(wait); } };
  const runs = [
    ["opening and statement, by hand", "#top", 0, () => wheel(11, 100, 110)],
    ["gate, by hand", "#agentgate", -.3, () => wheel(15, 100, 110)],
    ["gate, by hand, back", "#agentgate", 1.35, () => wheel(16, -100, 110)],
    ["gate, one flick inside it", "#agentgate", 0, () => wheel(8, 100, 0)],
    ["gate, flick back", "#agentgate", 1.3, () => wheel(9, -100, 0)],
    ["gate, flicked right through", "#agentgate", -.1, () => wheel(16, 150, 0)],
    ["gate, flicked back from below", "#blocked", .6, () => wheel(14, -150, 0)],
    ["opening, one flick", "#top", 0, () => wheel(6, 150, 0)],
  ];
  await p.mouse.move(20, height - 60);
  for (const [name, sel, f, act] of runs.filter((r) => r[0].includes(process.env.ONLY ?? ""))) {
    await place(sel, f); await p.waitForTimeout(2600); await p.evaluate(() => { log.length = 0; }); const before = await spent();
    await act(); await p.waitForTimeout(2600);
    const cost = await spent() - before, log = await p.evaluate(() => log); let far = 0, jolt = 0, who = "", whoJolt = ""; const speed = new Map();
    for (let k = 1; k < log.length; k++) {
      const dt = Math.max(8, log[k].t - log[k - 1].t) / (1000 / 60), old = new Map(log[k - 1].l.map((m) => [m[0], m])), now = new Set();
      for (const [id, x, y, red, page] of log[k].l) {
        now.add(id); const o = old.get(id); if (!o || red > 1 || o[3] > 1 || x < -400 || x > width + 400) { speed.delete(id); continue; }
        const all = (y - o[2] - (page === null ? 0 : page - o[4])) / dt, own = page !== null ? all : all + (log[k].y - log[k - 1].y) / dt;
        // The movement of its section is taken off. The one that leaves the tower goes from the page to a place on the screen: the smaller of the two counts.
        const side = (x - o[1]) / dt, v = [side, all, own], d = Math.hypot(side, Math.min(Math.abs(all), Math.abs(own))), s = speed.get(id);
        if (d > far) { far = d; who = id; } if (s) { const j = Math.hypot(side - s[0], Math.min(Math.abs(all - s[1]), Math.abs(own - s[2]))) / Math.max(1, dt); if (j > jolt) { jolt = j; whoJolt = id; if (process.env.TRACE && j > 25) console.log(k, id, v.map((n) => n.toFixed(0)).join(), s.map((n) => n.toFixed(0)).join(), (log[k].y - log[k - 1].y).toFixed(0)); } } speed.set(id, v);
      }
      for (const id of speed.keys()) if (!now.has(id)) speed.delete(id);
    }
    const gaps = log.slice(1).map((l, i) => l.t - log[i].t).sort((a, c) => a - c), pass = far <= 90 && jolt <= 30; if (!pass) bad++;
    console.log(pass ? "ok  " : "FAIL", engine, name, `| most ${far.toFixed(0)} px a frame (${who}), change of speed ${jolt.toFixed(1)} (${whoJolt}), ${(1000 / gaps[gaps.length >> 1]).toFixed(0)} fps, slow frames ${gaps.filter((g) => g > 25).length} of ${gaps.length}` + (cdp ? `, ${(cost * 1000 / log.length).toFixed(1)} ms a frame` : ""));
  }
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
