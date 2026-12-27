// node scripts/behave.mjs <url>: behaviour checks on a production build. Exits 1 if any fail.
import { chromium } from "playwright-core";
const url = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(pass ? "ok  " : "FAIL", name, info); };
const open = async (o = {}) => { const p = await (await b.newContext({ viewport: { width: 1366, height: 629 }, ...o })).newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message)); p.on("console", (m) => m.type() === "error" && p.errors.push(m.text())); await p.goto(url); if (o.javaScriptEnabled !== false) await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1500); return p; };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

// Smooth scrolling takes a while: wait until the page has stood still for 200 ms.
const still = (p) => p.evaluate(() => new Promise((done) => { let y = -1, n = 0; const t = setInterval(() => { n = scrollY === y ? n + 1 : 0; y = scrollY; if (n >= 4) { clearInterval(t); done(); } }, 50); }));

const checks = [
  async () => {
    const p = await open();
    const links = await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
    const missing = await p.evaluate(async (l) => { const r = []; for (const h of new Set(l)) { if (h.startsWith("#") && !document.querySelector(h)) r.push(h); if (h.startsWith("./") && !(await fetch(h, { method: "HEAD" })).ok) r.push(h); } return r; }, links);
    ok("local links and files exist", !missing.length, missing.join(" "));
    ok("one h1, no duplicate ids", await p.evaluate(() => document.querySelectorAll("h1").length === 1 && new Set([...document.querySelectorAll("[id]")].map((e) => e.id)).size === document.querySelectorAll("[id]").length));
    ok("no image without alt", await p.$$eval("img:not([alt])", (x) => !x.length));
    for (const h of ["#agentgate", "#prooffit", "#reader", "#guardnet", "#fraud", "#experience", "#contact"]) { await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await p.waitForTimeout(300); if (await p.$(`.panel a[href="${h}"]`)) { await p.click(".work-button"); await p.waitForTimeout(600); } await p.click(`.menu a[href="${h}"]`); await p.waitForTimeout(1800); const t = await p.evaluate((h) => { const e = document.querySelector(h); const h2 = (e.matches(".stop") ? document.querySelector(`section.${h.slice(1)}`) : e).querySelector("h2") ?? e.nextElementSibling.querySelector("h2"), r = h2.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth ? r.top : -1; }, h); ok(`menu goes to ${h}`, t >= 40 && t < 450, Math.round(t)); }
    ok("no page errors", !p.errors.length, p.errors.join(" | "));
  },
  async () => {
    const p = await open(); let lost = [];
    for (let i = 0; i < 40; i++) { await p.keyboard.press("Tab"); await still(p); const f = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const r = e.getBoundingClientRect(), o = getComputedStyle(e); return { n: (e.textContent || e.tagName).trim().slice(0, 30), seen: r.bottom > 0 && r.top < innerHeight && r.width > 0 && r.right > 0 && r.left < innerWidth, ring: o.outlineStyle !== "none" }; }); if (!f) break; if (!f.seen || !f.ring) lost.push(f.n); }
    ok("keyboard focus is always visible", !lost.length, lost.join(", "));
  },
  ...[{}, phone].map((o) => async () => {
    const p = await open(o), n = o.isMobile ? "phone" : "desktop";
    for (const sel of ["#blocked a[data-view]", ".shipped a[data-view]", ".prooffit a[data-view]", ".reader a[data-view]"]) {
      await p.locator(sel).scrollIntoViewIfNeeded(); await p.waitForTimeout(600); await p.locator(sel).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(700);
      const s = await p.evaluate(() => { const d = document.querySelector(".viewer"), i = d.querySelector("img"); return d.open && !!i?.naturalWidth && !!i.alt; });
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      ok(`${n} viewer ${sel}`, s && await p.evaluate((s) => !document.querySelector(".viewer").open && document.activeElement === document.querySelector(s), sel));
    }
    if (o.isMobile) { await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await p.waitForTimeout(500); await p.tap(".menu-button"); await p.waitForTimeout(500); ok("phone menu opens", await p.isVisible(".menu a[href='#contact']")); await p.tap(".menu a[href='#contact']"); await still(p); const m = await p.evaluate(() => ({ open: document.querySelector("#menu").matches(":popover-open"), top: Math.round(document.querySelector("#contact").getBoundingClientRect().top) })); ok("phone menu closes and scrolls", !m.open && Math.abs(m.top) <= 1, JSON.stringify(m)); }
  }),
  async () => {
    const p = await open({ colorScheme: "light" }), dark = () => p.evaluate(() => document.documentElement.dataset.theme === "dark" && document.querySelector(".switch").ariaChecked === "true");
    const first = await dark(); await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200);
    ok("theme follows the system until chosen", !first && await dark());
    await p.click(".switch"); await p.waitForTimeout(1200); const chosen = !(await dark());
    await p.reload(); await p.waitForTimeout(800); const kept = !(await dark());
    await p.emulateMedia({ colorScheme: "light" }); await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200);
    ok("a chosen theme stays after reload", chosen && kept && !(await dark()));
    await p.focus(".switch"); await p.keyboard.press("Space"); await p.waitForTimeout(1200); ok("switch works by keyboard", await dark());
  },
  async () => {
    const p = await open(), seen = () => p.evaluate(() => document.querySelector(".work-button").ariaExpanded === "true" && getComputedStyle(document.querySelector(".panel")).visibility === "visible");
    await p.focus(".work-button"); await p.keyboard.press("Enter"); await p.waitForTimeout(700); const opened = await seen();
    await p.keyboard.press("Tab"); const inside = await p.evaluate(() => document.activeElement.hash === "#agentgate");
    await p.keyboard.press("Escape"); await p.waitForTimeout(700);
    ok("Work opens by key, Escape closes it and returns focus", opened && inside && !(await seen()) && await p.evaluate(() => document.activeElement === document.querySelector(".work-button")));
    await p.keyboard.press("Enter"); for (let i = 0; i < 6; i++) await p.keyboard.press("Tab"); await p.waitForTimeout(700); ok("Work closes when focus leaves", !(await seen()));
    await p.hover(".work-button"); await p.waitForTimeout(900); const hovered = await seen(); await p.click(".work-button"); await p.mouse.move(600, 600); await p.waitForTimeout(1000); const pinned = await seen(); await p.mouse.click(600, 600); await p.waitForTimeout(700);
    ok("Work opens on hover, a click keeps it, outside closes it", hovered && pinned && !(await seen()));
  },
  ...[{}, phone].map((o) => async () => {
    const p = await open(o), n = o.isMobile ? "phone" : "desktop", now = () => p.evaluate(() => [...document.querySelectorAll(".job")].findIndex((j) => j.classList.contains("now") && getComputedStyle(j.querySelector("ul")).opacity === "1"));
    const got = [];
    for (const i of [0, 1, 2, 0]) { await p.evaluate((i) => document.querySelectorAll(".job button")[i].click(), i); await still(p); await p.waitForTimeout(700); got.push(await now()); }
    const fits = await p.evaluate(() => { const r = document.querySelector(".jobs").getBoundingClientRect(); return r.top >= 72 && r.bottom <= innerHeight; });
    await p.evaluate(() => scrollBy({ top: innerHeight * 0.4, behavior: "instant" })); await p.waitForTimeout(700);
    ok(`${n} jobs change by click and by scroll, card fully shown`, got.join() === "0,1,2,0" && await now() === 2 && fits, got.join());
  }),
  ...[{ javaScriptEnabled: false }, { reducedMotion: "reduce" }, { javaScriptEnabled: false, ...phone }].map((o) => async () => { const p = await open(o); const n = await p.locator(".job li").evaluateAll((l) => { const b = l.map((e) => e.getBoundingClientRect()); return b.filter((r, i) => r.height && getComputedStyle(l[i].parentElement).opacity === "1" && !b.some((q, k) => k < i && q.bottom > r.top + 1 && q.top < r.bottom - 1 && q.right > r.left + 1 && q.left < r.right - 1)).length; }); ok(`all nine points open ${JSON.stringify(o).slice(0, 40)}`, n === 9, n); }),
  ...[{}, phone].map((o) => async () => { const p = await open(o), lost = []; for (const f of [0, .3, .6, .9, 1.1]) { await p.evaluate((f) => scrollTo({ top: scrollY + document.querySelector("#agentgate").getBoundingClientRect().top + f * innerHeight, behavior: "instant" }), f); await p.waitForTimeout(2500);
    if (!await p.$$eval(".gate-stage .actions a", (as) => as.length === 2 && as.every((a) => { const r = a.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return a.contains(h) && +getComputedStyle(a.parentElement).opacity > .95; }))) lost.push(f); } ok(`${o.isMobile ? "phone" : "desktop"} AgentGate links stay through the gate run`, !lost.length, lost.join()); }),
  async () => {
    const c = await b.newContext({ viewport: { width: 1366, height: 629 } }), p = await c.newPage(), loading = () => p.evaluate(() => document.documentElement.dataset.loading ?? "done");
    // Times from the first moving frame of the ring to the end, and any change of width on the way.
    await p.addInitScript(() => { window.L = { wide: new Set() }; new MutationObserver(() => { const l = document.querySelector(".loader"); if (l?.matches(".turn, .live")) L.from ??= performance.now(); if (document.body) L.wide.add(document.documentElement.clientWidth); if (L.from && !document.documentElement.dataset.loading) L.to ??= performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "data-loading"] }); });
    await p.goto(url); const first = await loading();
    await p.waitForFunction(() => L.from);
    for (let i = 0; i < 9; i++) { await p.mouse.wheel(0, 300); await p.keyboard.press(["Space", "End", "Tab"][i % 3]); await p.mouse.click(400, 300); await p.waitForTimeout(200); }
    await p.waitForFunction(() => L.to); const l = await p.evaluate(() => ({ ms: Math.round(L.to - L.from), y: scrollY, widths: L.wide.size, inert: document.querySelectorAll("[inert]").length, loader: !!document.querySelector(".loader") }));
    ok("nothing shortens the loader, and the page has not moved under it", first === "wait" && l.ms >= 2300 && !l.y && l.widths === 1 && !l.inert && !l.loader, JSON.stringify(l));
    await p.mouse.wheel(0, 300); await p.waitForTimeout(900); const wheel = await p.evaluate(() => scrollY); await p.keyboard.press("End"); await still(p); const key = await p.evaluate(() => scrollY); ok("the page scrolls after the loader", wheel === 300 && key > 1000, [wheel, key].join());
    await p.reload(); const again = await loading(); const q = await (await b.newContext()).newPage(); await q.goto(url + "#experience"); const link = await q.evaluate(() => document.documentElement.dataset.loading ?? "done");
    ok("loader plays once, direct links have none", again === "done" && link === "done", [again, link].join());
  },
  async () => {
    const c = await b.newContext(), p = await c.newPage(); await p.route(/index-.*\.js/, (r) => r.abort()); await p.goto(url); await p.waitForTimeout(8000);
    ok("page and bar appear even if the script never loads", await p.evaluate(() => getComputedStyle(document.querySelector(".loader")).visibility === "hidden" && getComputedStyle(document.querySelector(".top")).visibility === "visible"));
  },
  async () => {
    const p = await open(), on = () => p.evaluate(() => !!document.querySelector(".sideways")), fits = (n) => p.evaluate((n) => { const r = document.querySelector(`section.${n} h2`).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 40 && r.bottom < innerHeight; }, n);
    const first = await on(); await p.evaluate(() => document.querySelector("#reader").scrollIntoView({ behavior: "instant" })); await p.waitForTimeout(400); const wideFit = await fits("reader");
    await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(500); const narrow = !(await on()) && await fits("reader") && await p.evaluate(() => document.querySelector("#reader").matches("section"));
    await p.setViewportSize({ width: 1366, height: 629 }); await p.waitForTimeout(500);
    ok("sideways run switches off and on with the window and keeps its place", first && wideFit && narrow && await on() && await fits("reader"), [first, wideFit, narrow].join());
    for (const n of ["prooffit", "reader", "guardnet", "fraud"]) { const q = await (await b.newContext({ viewport: { width: 1366, height: 629 } })).newPage(); await q.goto(`${url}#${n}`); await q.waitForTimeout(1500); ok(`direct link to #${n}`, await q.evaluate((n) => { const r = document.querySelector(`section.${n} h2`).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 40 && r.bottom < innerHeight; }, n)); await q.close(); }
    await p.focus(".guardnet .button"); await p.keyboard.press("Shift+Tab"); await still(p); ok("tabbing back brings Research Reader back", await fits("reader") && await p.evaluate(() => !!document.activeElement.closest(".reader")));
  },
  ...[{ reducedMotion: "reduce" }, phone].map((o) => async () => { const p = await open(o); ok(`projects stay stacked ${JSON.stringify(o).slice(0, 26)}`, await p.evaluate(() => !document.querySelector(".sideways"))); }),
  ...[{}, { reducedMotion: "reduce" }].map((o) => async () => {
    const p = await open(o); await p.mouse.move(600, 300);
    const go = (dy) => p.evaluate(() => { window.ys = []; const t0 = performance.now(), f = () => { ys.push(scrollY); if (performance.now() - t0 < 1400) requestAnimationFrame(f); }; f(); }).then(() => p.mouse.wheel(0, dy)).then(() => p.waitForTimeout(1500)).then(() => p.evaluate(() => ys));
    const down = await go(240), steps = new Set(down.map(Math.round)).size, up = await go(-240);
    // The glide must give way to a link pressed in the middle of it.
    await p.mouse.wheel(0, 480); await p.waitForTimeout(60); await p.click(".place[href='#contact']"); await still(p); const link = await p.evaluate(() => Math.abs(document.querySelector("#contact").getBoundingClientRect().top) <= 1);
    ok(`wheel moves the page the right distance and gives way to links ${JSON.stringify(o)}`, Math.round(down.at(-1)) === 240 && Math.round(up.at(-1)) === 0 && down.every((y, i) => !i || y >= down[i - 1]) && link, [down.at(-1), up.at(-1), steps + " steps", link].join());
  }),
  async () => { const p = await open({ javaScriptEnabled: false }); ok("complete without script", (await p.locator("main").innerText()).includes("5 of 5") && await p.locator("#contact .email a").isVisible()); },
  async () => { const p = await open({ reducedMotion: "reduce" }); ok("reduced motion has no errors", !p.errors.length, p.errors.join(" | ")); },
  ...[320, 390, 820, 1366, 1440, 1920].map((w) => async () => { const p = await open({ viewport: { width: w, height: w < 600 ? 844 : 800 } }); const r = await p.evaluate(async () => { const over = document.documentElement.scrollWidth - innerWidth; scrollTo({ top: 1e7, behavior: "instant" }); await new Promise((r) => setTimeout(r, 900)); return { over, gap: Math.round(document.querySelector("#contact").getBoundingClientRect().bottom - innerHeight) }; }); ok(`${w} wide: no sideways scroll, ends at contact`, r.over <= 0 && Math.abs(r.gap) <= 1, JSON.stringify(r)); }),
];
// Four at a time: the next one starts as soon as one ends.
try { await Promise.all(Array.from({ length: 4 }, async () => { for (let c; (c = checks.shift());) await c().catch((e) => ok("check crashed", false, e.message.slice(0, 200))); })); } finally { await b.close(); }
process.exit(bad ? 1 : 0);
