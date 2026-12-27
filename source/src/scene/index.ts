import { Vector3 } from "three";
import { createView, type Ball } from "./render";
import { BROKEN, RUN, TOTAL, clamp, clock, layout, onLane, ramp, roll, type Layout } from "./poses";
import { calm, onCalm } from "../calm";
import { onTheme, theme } from "../theme";
import { opened, waiting } from "../loader";
import { run } from "../sideways";
import { onTap } from "../tap";

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const TEN = Array.from({ length: TOTAL }, (_, i) => i).filter((i) => !BROKEN.includes(i));
const ALL = Array.from({ length: TOTAL }, (_, i) => i);

export function initScene() {
  const canvas = $<HTMLCanvasElement>("#scene");
  const hero = $("#top"), why = $("#why"), gate = $("#agentgate"), copy = $(".gate-copy"), links = $(".gate-stage .actions"), stage = $(".gate-end"), blocked = $("#blocked"), contact = $("#contact");
  const dot = $(".interval .dot"), frames = $(".frames"), roller = $(".roller"), orb = $(".orb"), reader = $(".reader"), stackText = document.createRange();
  stackText.selectNodeContents(reader.querySelector(".stack")!);
  document.documentElement.dataset.scene = "";
  const words = splitWords(why.querySelector("p")!);
  const view = createView(canvas);

  let W = 1, H = 1, poses!: Layout, ratio = Math.min(devicePixelRatio, 2);
  function measure() {
    W = canvas.clientWidth; H = stage.offsetHeight;
    view.resize(W, H, canvas.clientHeight, ratio);
    blank = false;
    const from = blocked.getBoundingClientRect().top;
    if (from > 0) titleTop = blocked.querySelector("h2")!.getBoundingClientRect().top - from;
    else titleTop ||= 0.24 * H;
    poses = layout(view, W, H, hero.querySelector("h1")!.offsetTop, why.querySelector("p")!.getBoundingClientRect().bottom - why.firstElementChild!.getBoundingClientRect().top, contact.getBoundingClientRect().bottom - contact.querySelector(".reach")!.getBoundingClientRect().bottom);
  }

  const push = ALL.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  const hop = ALL.map(() => ({ y: 0, v: 0 }));
  const tested = ALL.map(() => 0), shown = ALL.map(() => 0);
  let act = "", p = 0, ink = 0, dusk = theme() === "dark" ? 1 : 0, lamp = 0, shift = 0, radius = 1, flooded = false, blank = false;
  let intro = calm.matches || scrollY > innerHeight * 0.3 ? 1 : 0;
  let live: { id: number; ball: Ball }[] = [], titleTop = 0, busy = 0;

  function settle(dt: number, rest: Vector3[]) {
    let moving = false;
    for (let n = 0; n < 2; n++) {
      const h = dt / 2;
      for (let i = 0; i < rest.length; i++) {
        const a = push[i];
        a.vx += (-21 * a.x - 4.4 * a.vx) * h; a.vz += (-21 * a.z - 4.4 * a.vz) * h;
        a.x += a.vx * h; a.z += a.vz * h;
        for (let j = 0; j < i; j++) {
          const b = push[j];
          const dx = rest[i].x + a.x - rest[j].x - b.x, dz = rest[i].z + a.z - rest[j].z - b.z, d = Math.hypot(dx, dz);
          if (d >= 2.02) continue;
          const nx = dx / d, nz = dz / d, gap = (2.02 - d) / 2, hit = Math.min(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz) * 0.85;
          a.x += nx * gap; a.z += nz * gap; b.x -= nx * gap; b.z -= nz * gap;
          a.vx -= hit * nx; a.vz -= hit * nz; b.vx += hit * nx; b.vz += hit * nz;
        }
        if (Math.abs(a.x) + Math.abs(a.z) + Math.abs(a.vx) + Math.abs(a.vz) > 0.004) moving = true;
        else a.x = a.z = a.vx = a.vz = 0;
      }
    }
    return moving;
  }

  /** A tapped ball leaves the floor, lands, bounces once and lies still. Its landing moves the ones beside it a little. */
  function hops(dt: number) {
    let moving = false;
    for (const { id, ball } of live) {
      const a = hop[id];
      if (!a.y && !a.v) continue;
      a.v -= 26 * dt; a.y += a.v * dt;
      if (a.y <= 0) {
        const hit = -a.v;
        a.y = 0; a.v = hit > 2 ? hit * 0.34 : 0;
        if (hit > 2 && playable()) for (const l of live) {
          const dx = l.ball.p.x - ball.p.x, dz = l.ball.p.z - ball.p.z, d = Math.hypot(dx, dz);
          if (l.id === id || d > 3.6) continue;
          const b = push[slotOf(l.id)], s = 0.13 * hit * (1 - d / 3.6) / d;
          b.vx += dx * s; b.vz += dz * s;
        }
      }
      if (ball.red <= 1) ball.p.y += a.y;
      moving = true;
    }
    return moving;
  }

  /** Draw the current scroll position. Returns true while something is still settling. */
  function paint(dt: number) {
    const top = (el: HTMLElement) => el.getBoundingClientRect().top;
    const quiet = calm.matches, heroTop = top(hero), gateTop = top(gate), blockedTop = top(blocked), gateEnd = gateTop + gate.offsetHeight, end = contact.getBoundingClientRect();
    const whyTop = top(why), hold = why.offsetHeight - H;
    // The statement's sphere follows the hero's and stays until the arch is about to appear.
    const leave = 0.6 * H, arrive = 0.64 * H, whyFrom = whyTop - heroTop - leave, whyTo = arrive - (gateTop - whyTop);
    if (!quiet) light(words, (0.35 * H - whyTop) / (0.35 * H + 0.7 * hold));

    const next = -heroTop < (quiet ? H : leave) ? "hero" : !quiet && gateTop > arrive ? "why" : gateTop < H * 1.2 && blockedTop > -0.25 * H ? "gate" : end.top < 0.52 * H ? "contact" : inView(dot) ? "dot" : inView(frames) ? "frames" : inView(orb) ? "rest" : inView(roller) ? "trail" : run.on && run.t > 0 && run.first < 1 ? "seam" : "";
    const target = next === "hero" ? -heroTop / H
      : next === "why" ? (whyFrom - whyTop) / (whyFrom - whyTo)
      : next === "gate" ? -gateTop / H
      : next === "contact" ? (0.52 * H - end.top) / (0.52 * H - (end.top - (document.documentElement.scrollHeight - innerHeight - scrollY)))
      : 0;
    if (next !== act || quiet) p = target;
    if (next !== act) for (const a of hop) a.y = a.v = 0;
    canvas.dataset.act = act = next;
    // The gate run has a top speed, so every catch is seen even when the page is flicked past it.
    const step = (target - p) * (1 - Math.exp(-dt * 11)), most = act === "gate" ? 0.75 * dt : 9;
    p += Math.max(-most, Math.min(most, step));
    if (Math.abs(target - p) < 0.0004) p = target;
    let moving = p !== target;

    // Paper is light in both themes, and the steel on it is lit to match.
    const night = theme() === "dark" && document.body.dataset.ground !== "paper" ? 1 : 0;
    dusk = quiet || Math.abs(night - dusk) < 0.004 ? night : dusk + (night - dusk) * (1 - Math.exp(-dt * 5.5));
    if (dusk !== night) moving = true;

    live = [];
    let flat = false;
    if (act === "hero" || act === "contact") {
      const isHero = act === "hero", pose = poses[isHero ? "hero" : "contact"], ids = isHero ? ALL : TEN;
      radius = pose.radius;
      shift = isHero ? heroTop : end.bottom - H;
      if (!quiet) moving = settle(dt, pose.p) || moving;
      const inkTo = isHero ? 0 : 1;
      ink = quiet || isHero ? inkTo : ink + (1 - ink) * (1 - Math.exp(-dt * 6));
      if (inkTo - ink > 0.004) moving = true; else ink = inkTo;
      if (isHero && intro < 1 && !waiting()) { intro = Math.min(1, intro + dt / 1.4); moving = true; }
      lamp = isHero ? 0.38 * (1 - ramp(0.3, 0.6, p)) * ramp(0, 0.6, intro) : 0;
      pose.p.forEach((rest, k) => {
        const id = ids[k], a = push[k];
        let x = 0;
        if (isHero && intro < 1) {
          const s = clamp((intro - Math.max(0, rest.x / pose.span + 0.5) * 0.2) / 0.8);
          x = (1 - s) ** 3 * Math.cos(s * 2.3) * pose.span * 1.05;
        }
        if (!quiet) {
          const across = rest.x / pose.span + 0.5;
          if (isHero) x += ramp(0.14 + (1 - across) * 0.1, 0.6, p) * pose.span * 1.15;
          else x = (1 - clamp((p - Math.max(0, across - 0.5) * 0.36) / 0.6)) ** 3 * pose.span * 0.95;
        }
        if (Math.abs(tested[id] - shown[id]) > 0.002) { shown[id] += (tested[id] - shown[id]) * (quiet ? 1 : 1 - Math.exp(-dt * 7)); moving = true; } else shown[id] = tested[id];
        live.push({ id, ball: { p: new Vector3(rest.x + x + a.x, 1, rest.z + a.z), red: isHero ? shown[id] : 0, q: roll(id, x + a.x, a.z) } });
      });
    } else if (act === "why") {
      // It rolls in looking whole, turns, and shows what was wrong with it.
      const { p: [rest], radius: r, away } = poses.why, id = BROKEN[2];
      radius = r; ink = 0; shift = top(why.firstElementChild as HTMLElement);
      // On tall screens it lies under the words, where AgentGate comes up, so it leaves sooner.
      const gone = poses.gate.tall ? 1 - ramp(0.76 * H, 0.98 * H, gateTop) : 1 - ramp(arrive, 0.88 * H, gateTop);
      const x = 0.35 * (1 - ramp(0.24, 0.5, p)) + away * (1 - ramp(0, 0.14, p) + gone);
      lamp = 0.4 * ramp(0, 0.14, p) * (1 - gone);
      live.push({ id, ball: { p: new Vector3(rest.x + x, 1, rest.z), red: ramp(0.3, 0.5, p), q: roll(id, x, 0) } });
    } else if (act === "gate") {
      const g = poses.gate;
      radius = g.radius; ink = 0;
      const time = quiet ? RUN : -1.7 + (p < -0.3 ? (p + 0.3) * 6 : clamp((p + 0.3) / 1.02) * (RUN + 1.7));
      const { u, caught } = clock(time);
      lamp = 0.34 * (quiet ? 1 : 1 - ramp(0.1 * H, 0.9 * H, gateTop));
      // The red is complete exactly as the next heading comes into view, and never later.
      const last = H - titleTop, begin = gate.offsetHeight - 1.38 * H;
      const flood = quiet ? 0 : gateEnd <= last ? 1 : clamp((p * H - begin) / (gate.offsetHeight - last - begin));
      // Past the gate the lamp is off, so no light shows behind the cards.
      if (gateEnd <= (quiet ? H * 0.5 : last)) lamp = 0;
      const name = quiet ? 1 : 1 - ramp(12, 13.6, u), words = g.tall && !quiet ? 1 - ramp(7, 8.6, u) : name;
      shift = quiet ? top(stage) : Math.max(0, gateTop) + Math.max(0, copy.offsetHeight + 124 - g.roof) * words;
      copy.style.setProperty("--copy", `${words}`);
      copy.style.setProperty("--name", `${name}`);
      flat = flood >= 1;
      const left = 1 - ramp(0.34, 0.6, flood);
      links.style.setProperty("--links", `${left}`);
      links.classList.toggle("gone", left < 0.05);
      stage.style.setProperty("--blocked", `${ramp(14.2, 15.4, u) * left}`);
      stage.style.setProperty("--passed", `${ramp(16, 17.2, u) * left}`);
      view.frame(radius, shift);
      for (const id of ALL) {
        const k = BROKEN.indexOf(id), at = onLane(g, id, u, caught[k]), { slot } = g.lane[id];
        const ball: Ball = { p: at, red: k < 0 ? 0 : ramp(0, 0.45, caught[k]), q: roll(id, at.x - slot.x, at.z - slot.z) };
        if (id === BROKEN[4] && flood > 0) approach(ball, id, flood);
        live.push({ id, ball });
      }
    } else if (act) moving = stand(end.top) || moving;
    else lamp = 0;

    moving = hops(dt) || moving;
    blocked.classList.toggle("shown", quiet || flat || blockedTop < 0);
    if (flat !== flooded) { flooded = flat; document.body.toggleAttribute("data-flood", flat); canvas.style.background = flat ? "#e8401c" : ""; }
    view.frame(radius, shift);
    const m = 5 * radius, h = canvas.clientHeight;
    const seen = !flat && (dusk * lamp * (1 - ink) > 0.002 || live.some(({ ball }) => { const s = view.screen(ball.p); return s.x > -m && s.x < W + m && s.y > -m && s.y < h + m; }));
    if (seen) { blank = false; view.draw(live.map((l) => l.ball), act === "gate" ? poses.gate.arch : null, { ink, dusk, lamp, ...(act === "gate" ? poses.gate : act === "why" ? poses.why : act in poses ? poses.hero : { pool: live[0]?.ball.p ?? poses.hero.pool, wide: W * 0.3 / radius }) }); }
    else if (!blank) { blank = true; view.clear(); }
    return moving && act !== "";
  }

  const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > -40 && r.top < H + 40 && r.right > -40 && r.left < W + 40; };
  const middle = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };

  /** After the gate a sphere stands wherever the page leaves a place for it. Returns true while that place is moving. */
  let stood = 0, inked = 0;
  function stand(endTop: number) {
    const quiet = calm.matches;
    shift = 0; ink = 0; lamp = 0.26;
    let at = middle(dot);
    const put = (id: number, x: number, y: number, red = 0, turn = 0) => live.push({ id, ball: { p: view.ground(x, y), red, q: roll(id, turn, 0) } });
    if (act === "dot") {
      radius = at.r;
      view.frame(radius, 0);
      const line = dot.parentElement!.getBoundingClientRect();
      put(BROKEN[2], at.x, at.y, 1, (at.x - line.left - line.width / 2) / radius);
    } else if (act === "seam") {
      // Half in view beside ProofFit, then it drops into the free lane under Research Reader's words and rolls along it, under the screen.
      const over = stackText.getBoundingClientRect().bottom, under = reader.querySelector(".actions")!.getBoundingClientRect().top;
      radius = Math.max(8, Math.min(0.1 * H, 0.07 * W, (under - over) * 0.4)); lamp = 0;
      view.frame(radius, 0);
      const x = W * (1 - 0.48 * run.first) + 1.6 * radius * (1 - ramp(0.02, 0.26, run.t));
      at = { ...at, x, y: 0.47 * H + ((over + under) / 2 - 0.47 * H) * ramp(0, 0.12, run.first) };
      put(TEN[0], x, at.y, 0, (x - W + run.x) / radius);
    } else if (act === "frames") {
      // One sphere rolls through a clip and leaves its earlier frames standing.
      const box = frames.getBoundingClientRect(), n = 7, y = box.top + box.height / 2, tall = W < H || run.on;
      radius = Math.min(box.height * 0.42, box.width * (tall ? 0.064 : 0.042));
      view.frame(radius, 0);
      // In the run the first sphere already shows on Research Reader's paper.
      const dark = document.body.dataset.ground === "ink" ? 1 : 0;
      ink = !run.on || Math.abs(dark - inked) < 0.01 ? dark || +!run.on : inked + (dark - inked) * 0.12;
      if (run.on) lamp *= ink;
      inked = ink; at = { ...at, x: 0, y: y + ink };
      const spot = (i: number) => box.left + radius + (box.width - 2 * radius) * (i / (n - 1)) ** (tall ? 1 : 1.12), go = quiet ? 1 : (run.on ? clamp(run.second * 1.08) : clamp((H * 0.92 - y) / (H * 0.5))) * (n - 1);
      const head = quiet ? n - 1 : go;
      for (let i = 0; i < Math.floor(head) + (head === n - 1 ? 1 : 0); i++) put(i, spot(i), y);
      if (head < n - 1 && y < H) { const x = Math.max(spot(head), Math.floor(head) ? spot(Math.floor(head) - 1) + 2.1 * radius : 0); put(n, x, y, 0, run.on ? (x - spot(0)) / radius : 0); }
    } else {
      // Small beside the open job; large beside Skills, where it rolls in from the edge and out again.
      const rest = act === "rest", away = !rest || quiet ? 0 : Math.max(1 - ramp(H * 1.02, H * 0.56, middle(orb).y), ramp(H * 0.7, H * 0.53, endTop));
      at = middle(rest ? orb : roller);
      radius = Math.max(4, at.r);
      view.frame(radius, 0);
      const out = away * (at.x + 2.5 * radius);
      at.x -= out;
      put(TEN[0], at.x, at.y, 0, -out / radius);
      lamp *= 1 - away;
    }
    const sum = at.x + at.y * 3 + radius, moved = Math.abs(sum - stood) > 0.05;
    stood = sum;
    return moved || performance.now() < busy;
  }

  /** One broken ball comes to the lens until its red is the ground of the next section. */
  function approach(ball: Ball, id: number, f: number) {
    const eye = view.camera.position, from = ball.p.clone().sub(eye), d0 = from.length();
    const dir = from.normalize().lerp(view.camera.getWorldDirection(new Vector3()), ramp(0, 0.9, f)).normalize();
    const e = f * f * (2 - f);
    ball.p = eye.clone().addScaledVector(dir, d0 ** (1 - e) * view.cover ** e);
    const turn = 3.3 * ramp(0, 0.8, f);
    ball.q = roll(id, -0.78 * turn, 0.62 * turn);
    ball.red = 1 + ramp(0.5, 0.88, f);
  }

  let frame = 0, last = 0, slow = 0;
  function tick(now: number) {
    const gap = last ? now - last : 16.7;
    // Drop resolution only when frames stay slow while animating.
    if (last && !document.documentElement.dataset.loading) slow = Math.max(0, slow + (gap > 24 && gap < 200 ? 1 : -1));
    if (slow > 20 && ratio > 0.8) { slow = 0; ratio *= 0.8; measure(); }
    last = now;
    const more = paint(Math.min(gap, 40) / 1000);
    frame = more && !document.hidden ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  }
  const wake = () => { if (!frame && !document.hidden && !("static" in document.documentElement.dataset)) frame = requestAnimationFrame(tick); };

  // The place beside the open job slides by itself after a click.
  roller.addEventListener("transitionrun", () => { busy = performance.now() + 700; wake(); });

  /** The ball under a point: the front one, or for a finger the nearest within reach. */
  const pick = (x: number, y: number, reach = 0) => {
    let best: (typeof live)[number] | undefined, most = -Infinity;
    if (!flooded) for (const l of live) {
      const s = view.screen(l.ball.p), d = Math.hypot(s.x - x, s.y - y), score = d < radius ? 1e4 + l.ball.p.z : -d;
      if (d < Math.max(radius, reach) && score > most) { best = l; most = score; }
    }
    return best;
  };
  const playable = () => act === "hero" || act === "contact";
  const onControl = (e: Event) => (e.target as Element).closest?.("a, button, dialog, [popover]");
  const slotOf = (id: number) => (act === "hero" ? id : TEN.indexOf(id));

  let hand: { p: Vector3; t: number } | null = null;
  addEventListener("pointermove", (e) => {
    if (!act || e.pointerType !== "mouse") { if (canvas.dataset.over) document.body.style.cursor = canvas.dataset.over = ""; hand = null; return; }
    const over = (!calm.matches || act === "hero") && !onControl(e) && pick(e.clientX, e.clientY) ? "pointer" : "";
    if (over !== (canvas.dataset.over ?? "")) document.body.style.cursor = canvas.dataset.over = over;
    if (calm.matches || !playable()) { hand = null; return; }
    const at = view.ground(e.clientX, e.clientY), t = e.timeStamp;
    if (hand && t > hand.t && t - hand.t < 100) {
      const mx = at.x - hand.p.x, mz = at.z - hand.p.z;
      for (const { id, ball } of live) {
        const a = push[slotOf(id)], near = Math.max(0, 1 - Math.hypot(ball.p.x - at.x, ball.p.z - at.z) / 2.3);
        const s = near * 1.7;
        a.vx = Math.max(-4, Math.min(4, a.vx + mx * s)); a.vz = Math.max(-4, Math.min(4, a.vz + mz * s));
      }
      wake();
    }
    hand = { p: at, t };
  }, { passive: true });

  onTap((x, y, touch) => {
    const hit = pick(x, y, touch ? 22 : 0);
    if (!hit) return;
    if (act === "hero" && BROKEN.includes(hit.id)) tested[hit.id] = 1;
    if (!calm.matches) {
      // Half a radius high, less for the very large ones. A second tap in the air does nothing.
      const a = hop[hit.id];
      if (a.y < 0.12) a.v = Math.sqrt(2 * 26 * Math.min(0.5, 44 / radius));
      if (playable()) {
        const at = view.ground(x, y), b = push[slotOf(hit.id)], dx = hit.ball.p.x - at.x, dz = hit.ball.p.z - at.z, d = Math.max(1, Math.hypot(dx, dz));
        b.vx += (dx / d) * 1.5; b.vz += (dz / d) * 1.5;
      }
    }
    wake();
  });
  // For the scripts: where the balls are on the screen now, and how large.
  canvas.addEventListener("where", (e) => (e as CustomEvent).detail(live.map(({ id, ball }) => ({ id, red: ball.red, r: view.screen(new Vector3(1, 0, 0).add(ball.p)).x - view.screen(ball.p).x, ...view.screen(ball.p) })), radius));

  // The browser may take the GPU away. If it does not come back, show the layout made for no canvas.
  let lost = 0;
  canvas.addEventListener("webglcontextlost", () => { lost = window.setTimeout(() => { document.documentElement.dataset.static = ""; canvas.style.background = ""; }, 3000); });
  canvas.addEventListener("webglcontextrestored", () => { clearTimeout(lost); refit(); });

  // Reached with the keyboard after it has faded: go back to where it can be read.
  links.addEventListener("focusin", () => { if (links.classList.contains("gone")) scrollTo({ top: scrollY + gate.getBoundingClientRect().top, behavior: "instant" }); });

  const refit = () => { measure(); wake(); };
  onTheme(wake);
  document.fonts.ready.then(refit);
  addEventListener("scroll", wake, { passive: true });
  new ResizeObserver(refit).observe(document.body);
  addEventListener("resize", refit);
  document.addEventListener("visibilitychange", wake);
  onCalm(() => { light(words, 1); for (const a of push) a.x = a.z = a.vx = a.vz = 0; for (const a of hop) a.y = a.v = 0; refit(); });
  if (calm.matches) light(words, 1);
  measure();
  // One hidden picture with everything in it, so the graphics card has built what it needs before the page opens.
  view.frame(1, 0);
  view.draw([{ p: new Vector3(0, 1, 0), red: 1, q: roll(0, 0, 0) }], poses.gate.arch, { ink: 0, dusk: 1, lamp: 0, wide: 1, pool: new Vector3() });
  view.clear();
  opened.then(wake);
  wake();
  document.dispatchEvent(new Event("sceneready"));
}

function splitWords(p: HTMLElement) {
  const spans: HTMLElement[] = [], texts: Text[] = [], walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) texts.push(walk.currentNode as Text);
  for (const t of texts) t.replaceWith(...t.data.split(/(\s+)/).filter(Boolean).map((w) => {
    if (!w.trim()) return " ";
    spans.push(Object.assign(document.createElement("span"), { textContent: w }));
    return spans.at(-1)!;
  }));
  return spans;
}
function light(words: HTMLElement[], t: number) {
  words.forEach((w, i) => {
    const on = clamp(t * (words.length + 5) / 5 - i / 5);
    w.style.opacity = `${0.16 + 0.84 * on}`;
    w.closest(".hl")?.classList.toggle("wait", on < 0.9);
  });
}
