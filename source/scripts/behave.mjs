// node scripts/behave.mjs <url>: behaviour checks on a production build. Exits 1 if any fail.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const url = process.argv[2], places = JSON.parse(readFileSync(new URL("../src/still.json", import.meta.url)));
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(pass ? "ok  " : "FAIL", name, info); };
const open = async (o = {}) => { const { calm, ...rest } = o, p = await (await b.newContext({ viewport: { width: 1366, height: 629 }, ...rest })).newPage(); p.errors = []; if (calm) await p.addInitScript(() => { localStorage.motion ??= "off"; }); p.on("pageerror", (e) => p.errors.push(e.message)); p.on("console", (m) => m.type() === "error" && p.errors.push(m.text())); await p.goto(url); if (o.javaScriptEnabled !== false) await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(1500); return p; };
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
    const p = await open({ colorScheme: "light" }), dark = () => p.evaluate(() => document.documentElement.dataset.theme === "dark" && document.querySelector(".switch.theme").ariaChecked === "true");
    const first = await dark(); await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200);
    ok("theme follows the system until chosen", !first && await dark());
    await p.click(".switch.theme"); await p.waitForTimeout(1200); const chosen = !(await dark());
    await p.reload(); await p.waitForTimeout(800); const kept = !(await dark());
    await p.emulateMedia({ colorScheme: "light" }); await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200);
    ok("a chosen theme stays after reload", chosen && kept && !(await dark()));
    await p.focus(".switch.theme"); await p.keyboard.press("Space"); await p.waitForTimeout(1200); ok("switch works by keyboard", await dark());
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
  ...[{ javaScriptEnabled: false }, { calm: true }, { javaScriptEnabled: false, ...phone }].map((o) => async () => { const p = await open(o); const n = await p.locator(".job li").evaluateAll((l) => { const b = l.map((e) => e.getBoundingClientRect()); return b.filter((r, i) => r.height && getComputedStyle(l[i].parentElement).opacity === "1" && !b.some((q, k) => k < i && q.bottom > r.top + 1 && q.top < r.bottom - 1 && q.right > r.left + 1 && q.left < r.right - 1)).length; }); ok(`all nine points open ${JSON.stringify(o).slice(0, 40)}`, n === 9, n); }),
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
  ...[["dark", {}], ["light", phone]].map(([theme, o]) => async () => {
    const c = await b.newContext({ viewport: { width: 1366, height: 629 }, ...o, colorScheme: theme }), p = await c.newPage(), got = []; p.on("response", (r) => r.url().includes("/still/") && got.push(r.status() + r.url().split("/").at(-1)));
    await p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; });
    await p.goto(url); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(500);
    const shown = await p.$$eval(".still", (s) => s.every((e) => e.offsetHeight > 300 && getComputedStyle(e).backgroundImage.includes("still/")));
    ok(`the object is there without WebGL, ${theme}`, shown && got.includes(`200hero-${theme}-${o.isMobile ? "tall" : "wide"}.webp`), got.join());
  }),
  // The motion button works at once, keeps the place, and leaves the page exactly as a fresh load would.
  ...[{}, phone].flatMap((o) => [0, 1].map((half) => async () => {
    const p = await open(o), n = o.isMobile ? "phone" : "desktop", shape = () => p.evaluate(() => JSON.stringify({ h: document.documentElement.scrollHeight, run: !!document.querySelector(".sideways"), jobs: document.querySelectorAll(".jobs.live, .experience.pinned").length, now: document.querySelectorAll(".job.now").length, over: document.documentElement.scrollWidth - innerWidth }));
    const press = async () => { await p.evaluate(() => document.querySelector(".switch.motion").click()); await p.waitForTimeout(700); }, full = await shape(), lost = [];
    const here = () => p.evaluate(() => { const l = [...document.querySelectorAll("main section")].filter((e) => { const r = e.getBoundingClientRect(); return r.top <= innerHeight / 2 + 1 && r.bottom > innerHeight / 2 && r.left <= innerWidth / 2 && r.right > innerWidth / 2; }); const n = l.at(-1)?.className.split(" ")[0]; return n === "fraud" && document.querySelector(".sideways") ? "guardnet" : n; }); // these two share a screen
    if (half) {
      for (const s of [".hero", ".blocked", ".shipped", ".experience", ".prooffit", ".reader", ".fraud", ".skills", ".contact"]) {
        const id = await p.$eval(s, (e) => e.id); await p.evaluate(([s, id]) => { const own = document.querySelector(s), e = (id && document.getElementById(id)) || own, el = own.closest(".sideways") ? { ".prooffit": "prooffit", ".reader": "reader", ".fraud": "guardnet" }[s] : 0; (el ? document.getElementById(el) : e).scrollIntoView({ behavior: "instant" }); }, [s, id]); await p.waitForTimeout(500);
        const a = await here(); await press(); const b2 = await here(); await press(); const c = await here(); if (a !== b2 || a !== c) lost.push([a, b2, c].join(">"));
      }
      return ok(`${n} motion button keeps the place on the page`, !lost.length && !p.errors.length, [...lost, ...p.errors].join(" "));
    }
    await press(); const off = await shape(), checked = await p.getAttribute(".switch.motion", "aria-checked");
    // Nothing may stay hidden: headings, jobs and results are all readable.
    const hidden = await p.evaluate(() => [...document.querySelectorAll("main h2, .job li, .gate-result dd, .blocked-in, .statement p span")].filter((e) => { if (e.closest("[popover]")) return false; const r = e.getBoundingClientRect(); let k = 1; for (let q = e; q && q.tagName !== "MAIN"; q = q.parentElement) { const c = getComputedStyle(q); k *= +c.opacity; if (c.clipPath !== "none" && c.clipPath !== "inset(0px)" || c.visibility === "hidden") k = 0; } return !r.height || k < .9; }).map((e) => e.className + e.textContent.slice(0, 20)));
    await p.reload(); await p.waitForTimeout(900); const fresh = await shape(); await press(); const on = await shape(); await p.reload(); await p.waitForTimeout(900); const again = await shape();
    ok(`${n} motion button: off and on match a fresh page`, off !== full && off === fresh && on === full && again === full && checked === "false" && !hidden.length && !p.errors.length, [full, off, fresh, on, again, ...hidden, ...p.errors].join(" "));
  })),
  async () => {
    const p = await open({ calm: true }), bad = [];
    for (let w = 280; w <= 2000; w += 40) {
      await p.setViewportSize({ width: w, height: 700 });
      bad.push(...await p.evaluate(() => {
        const menu = document.querySelector("#menu"), phone = innerWidth < 760; if (phone !== menu.matches(":popover-open")) phone ? menu.showPopover() : menu.hidePopover();
        const all = [...document.querySelectorAll(".top :is(.work-button, .place, .switch, .resume, .panel a)" + (phone ? "" : ", .top .name"))].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [e.className || e.textContent, e.getBoundingClientRect()]), r = [];
        all.forEach(([n, a], i) => { if (!phone && (a.top < 0 || a.bottom > 73)) r.push(`${innerWidth} ${n} off the bar`); for (const [m, c] of all.slice(i + 1)) if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) r.push(`${innerWidth} ${n} over ${m}`); });
        return r;
      }));
    }
    ok("nothing in the bar or the menu overlaps, from 280 to 2000 px", !bad.length, bad.slice(0, 4).join(", "));
  },
  async () => {
    const asked = await open({ reducedMotion: "reduce" }); ok("motion is on by default, also when the device asks for less", await asked.evaluate(() => !("calm" in document.documentElement.dataset) && document.querySelector(".switch.motion").ariaChecked === "true"));
    const p = await open({ calm: true }), state = () => p.evaluate(() => [document.querySelector(".switch.motion").ariaChecked, "calm" in document.documentElement.dataset].join()), first = await state();
    await p.click(".switch.motion"); const chosen = await state(); await p.reload(); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.waitForTimeout(500); const kept = await state();
    await p.focus(".switch.motion"); await p.keyboard.press("Space"); const key = await state(), q = await p.context().newPage(); await q.goto(url); const loader = await q.evaluate(() => document.documentElement.dataset.loading ?? "none");
    ok("motion switch stays as chosen, works by key, off has no loader", first === "false,true" && chosen === "true,false" && kept === chosen && key === first && loader === "none", [first, chosen, kept, key, loader].join(" "));
  },
  // A tapped layer hops and lies still again; a broken one also turns red. A finger that scrolls taps nothing.
  ...[["hero", {}], ["hero", phone], ["contact", {}], ["contact", phone], ["why", {}], ["hero", { calm: true }]].map(([place, o]) => async () => {
    const p = await open(o), quiet = !!o.calm;
    await p.evaluate((s) => scrollTo({ top: s === "hero" ? 0 : s === "contact" ? 1e7 : document.querySelector("#why").offsetTop + innerHeight * .25, behavior: "instant" }), place); await p.waitForTimeout(3000);
    await p.evaluate(() => { window.where = () => { let r; document.querySelector("#scene").dispatchEvent(new CustomEvent("where", { detail: (at, radius) => { r = { at, radius }; } })); return r; }; });
    const { at, radius } = await p.evaluate(() => where()), free = [];
    for (const a of at) if (await p.evaluate(({ x, y }) => x > 0 && x < innerWidth && y > 80 && y < innerHeight && !document.elementFromPoint(x, y)?.closest("a, button"), a)) free.push(a);
    // In the tower only the near edge of a layer can be seen: there a broken one is tapped, everywhere else the middle.
    const hit = place === "hero" ? free.map((a) => ({ ...a, y: a.y + a.r * .36 })).find((a) => [3, 5, 6, 8].includes(a.id)) : free[0];
    await p.evaluate((id) => { window.ys = []; const t0 = performance.now(), f = () => { ys.push(where().at.find((a) => a.id === id)); if (performance.now() - t0 < 2500) requestAnimationFrame(f); }; f(); }, hit.id);
    if (o.hasTouch) await p.touchscreen.tap(hit.x, hit.y); else { await p.mouse.click(hit.x, hit.y); await p.waitForTimeout(900); await p.mouse.move(5, 400); }
    await p.waitForTimeout(3000);
    const off = place === "hero" ? hit.r * .36 : 0, up = Math.round(Math.max(...(await p.evaluate(() => ys)).filter(Boolean).map((a) => Math.hypot(a.x - hit.x, a.y + off - hit.y)))), end = (await p.evaluate(() => where())).at.find((a) => a.id === hit.id);
    ok(`${place} layer answers a ${o.hasTouch ? "finger" : "mouse"}${quiet ? " with reduced motion" : ""}`, (quiet ? up < 1 : up > 4) && Math.hypot(end.x - hit.x, end.y + off - hit.y) < (place === "hero" && !quiet ? 30 : 14) && (place !== "hero" || end.red === 1) && !p.errors.length, `moved ${up} of radius ${Math.round(radius)}, red ${end.red}`);
  }),
  async () => {
    const p = await open(phone), cdp = await p.context().newCDPSession(p), red = () => p.evaluate(() => { let r; document.querySelector("#scene").dispatchEvent(new CustomEvent("where", { detail: (at) => { r = at; } })); return r; });
    const { x, y } = (await red()).find((a) => a.id === 7), send = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await send("touchStart", y); for (let i = 1; i <= 10; i++) { await send("touchMove", y - i * 12); await p.waitForTimeout(16); } await send("touchEnd"); await p.waitForTimeout(1200);
    ok("a finger that scrolls over a layer does not tap it", await p.evaluate(() => scrollY > 50) && (await red()).every((a) => a.red === 0));
  },
  ...[{}, phone].flatMap((o) => ["#top", "#contact"].map((place) => async () => {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 629 }, ...o })).newPage();
    await p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; });
    await p.goto(url + place); await p.waitForFunction(() => !document.documentElement.dataset.loading); if (place === "#contact") await p.evaluate(() => scrollTo({ top: 1e7, behavior: "instant" })); await p.waitForTimeout(1200);
    const from = places[`${place === "#top" ? "hero" : "contact"}-${o.isMobile ? "tall" : "wide"}`], box = await p.$eval(`${place} .still`, (e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
    const k = Math.min(box.w / from.w, box.h / from.h), across = o.isMobile ? 2 : 1, down = !o.isMobile && place === "#top" ? 1 : 2, at = from.at[Math.min(3, from.at.length - 1)];
    const x = box.right - box.w + (box.w - from.w * k) / across + at[0] * k, y = box.bottom - box.h + (box.h - from.h * k) / down + at[1] * k;
    if (o.hasTouch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); const hit = !!await p.$(".still-layer");
    await p.waitForTimeout(900); ok(`${place} picture of a layer answers a ${o.hasTouch ? "finger" : "mouse"} without WebGL`, hit && !await p.$(".still-layer"));
  })),
  // Whatever is missing, the camera flies in: the opening screen grows, and the loader never just fades.
  ...["nothing", "WebGL", "lit.webp", "closed.webp", "both pictures", "WebGL halfway"].map((what) => async () => {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 629 } })).newPage(), wrong = []; p.on("pageerror", (e) => /WebGL/.test(e.message) || wrong.push(e.message));
    await p.route(/loader\/(lit|closed)/, (r) => r.request().url().includes(what) || what === "both pictures" ? r.abort() : r.continue());
    await p.addInitScript((what) => {
      window.Z = []; const get = HTMLCanvasElement.prototype.getContext, all = [];
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { if (what === "WebGL" && /webgl/.test(type)) return null; const g = get.call(this, type, ...a); if (/webgl/.test(type) && this.closest(".loader")) all.push(g); return g; };
      const f = () => { const l = document.querySelector(".loader"), h = document.querySelector(".hero h1"); if (l && document.documentElement.dataset.loading === "open") { Z.push([+(h.style.transform.match(/[\d.]+/)?.[0] ?? 1), +getComputedStyle(l).opacity]); if (what === "WebGL halfway" && Z.length === 5) all[0].getExtension("WEBGL_lose_context")?.loseContext(); } requestAnimationFrame(f); }; requestAnimationFrame(f);
    }, what);
    await p.goto(url); await p.waitForFunction(() => window.Z.length && !document.documentElement.dataset.loading, null, { timeout: 15000 });
    const z = await p.evaluate(() => Z), sizes = z.map((x) => x[0]);
    ok(`loader zooms with ${what === "nothing" ? "everything there" : what + " missing"}`, !wrong.length && z.length > 20 && Math.min(...sizes) < .7 && sizes.at(-1) > .95 && sizes.every((s, i) => !i || s >= sizes[i - 1] - .001) && z.every((x) => x[1] === 1), [z.length + " frames", sizes[0], sizes.at(-1), ...wrong].join());
  }),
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
  ...[{ calm: true }, phone].map((o) => async () => { const p = await open(o); ok(`projects stay stacked ${JSON.stringify(o).slice(0, 26)}`, await p.evaluate(() => !document.querySelector(".sideways"))); }),
  ...[{}, { calm: true }].map((o) => async () => {
    const p = await open(o); await p.mouse.move(600, 300);
    const go = (dy) => p.evaluate(() => { window.ys = []; const t0 = performance.now(), f = () => { ys.push(scrollY); if (performance.now() - t0 < 1400) requestAnimationFrame(f); }; f(); }).then(() => p.mouse.wheel(0, dy)).then(() => p.waitForTimeout(1500)).then(() => p.evaluate(() => ys));
    const down = await go(240), steps = new Set(down.map(Math.round)).size, up = await go(-240);
    // The glide must give way to a link pressed in the middle of it.
    await p.mouse.wheel(0, 480); await p.waitForTimeout(60); await p.click(".place[href='#contact']"); await still(p); const link = await p.evaluate(() => Math.abs(document.querySelector("#contact").getBoundingClientRect().top) <= 1);
    ok(`wheel moves the page the right distance and gives way to links ${JSON.stringify(o)}`, Math.round(down.at(-1)) === 240 && Math.round(up.at(-1)) === 0 && down.every((y, i) => !i || y >= down[i - 1]) && link, [down.at(-1), up.at(-1), steps + " steps", link].join());
  }),
  async () => { const p = await open({ javaScriptEnabled: false }); ok("complete without script", (await p.locator("main").innerText()).includes("5 of 5") && await p.locator("#contact .email a").isVisible()); },
  async () => { const p = await open({ calm: true }); ok("reduced motion has no errors", !p.errors.length, p.errors.join(" | ")); },
  ...[320, 390, 820, 1366, 1440, 1920].map((w) => async () => { const p = await open({ viewport: { width: w, height: w < 600 ? 844 : 800 } }); const r = await p.evaluate(async () => { const over = document.documentElement.scrollWidth - innerWidth; scrollTo({ top: 1e7, behavior: "instant" }); await new Promise((r) => setTimeout(r, 900)); return { over, gap: Math.round(document.querySelector("#contact").getBoundingClientRect().bottom - innerHeight) }; }); ok(`${w} wide: no sideways scroll, ends at contact`, r.over <= 0 && Math.abs(r.gap) <= 1, JSON.stringify(r)); }),
];
// Four at a time: the next one starts as soon as one ends.
// ONLY=tap runs just the checks whose code has that word, SKIP=40 leaves out the first 40, TABS=1 one after the other, PART=1/2 every second one.
if (process.env.ONLY) checks.splice(0, Infinity, ...checks.filter((c) => c.toString().includes(process.env.ONLY)));
checks.splice(0, +(process.env.SKIP ?? 0)); if (process.env.PART) { const [k, of] = process.env.PART.split("/").map(Number); checks.splice(0, Infinity, ...checks.filter((_, i) => i % of === k - 1)); } console.log(`${checks.length} checks`);
try { await Promise.all(Array.from({ length: +(process.env.TABS ?? 4) }, async () => { for (let c; (c = checks.shift());) await c().catch((e) => ok("check crashed", false, e.message.slice(0, 200))); })); } finally { await b.close(); }
process.exit(bad ? 1 : 0);
