import { ASK, BROKEN, COUNT, FONT, HEIGHT, build, clamp, layers, letter, mix, seg, ship, soft, solid, unit, wave, wide, type Layer, type Part } from "./parts";
import { Carry, Follow, LAND, LONE, RUN, START, beside, dot as dotPose, finished, focus, frames as framesPose, gateRun, layout, lone, pick, screen, seam, stack, statement, tower, type Box, type Group, type Layout } from "./poses";
import { calm, onCalm } from "../calm";
import { onTheme, theme } from "../theme";
import { opened, waiting } from "../loader";
import { settle, sharpness } from "../sharp";
import { run as side } from "../sideways";
import { onTap } from "../tap";

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const ramp = (a: number, b: number, x: number) => { const t = seg(x, a, b); return t * t * (3 - 2 * t); };
const ALL = Array.from({ length: COUNT }, (_, i) => i), FRAMES = 7, SUN = unit([-.42, .72, .55]);

export function initScene() {
  const canvas = $<HTMLCanvasElement>("#scene"), root = document.documentElement;
  const hero = $("#top"), why = $("#why"), whyStage = $(".why-stage"), gate = $("#agentgate"), copy = $(".gate-copy"), links = $(".gate-stage .actions"), stage = $(".gate-end"), blocked = $("#blocked"), contact = $("#contact");
  const dot = $(".interval .dot"), frames = $(".frames"), roller = $(".roller"), orb = $(".orb"), reader = $(".reader"), names = $(".names"), stackText = document.createRange();
  stackText.selectNodeContents(reader.querySelector(".stack")!);
  let draw = solid(canvas);
  if (!draw) throw new Error("no WebGL2");
  root.dataset.scene = "";
  const words = splitWords(why.querySelector("p")!);

  /* ---------- sizes ---------- */
  const text = (el: Element): Box => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  const from = (b: Box, top: number): Box => ({ left: b.left, right: b.right, top: b.top - top, bottom: b.bottom - top });
  const around = (...b: Box[]): Box => ({ left: Math.min(...b.map((x) => x.left)), right: Math.max(...b.map((x) => x.right)), top: Math.min(...b.map((x) => x.top)), bottom: Math.max(...b.map((x) => x.bottom)) });
  const top = (el: Element) => el.getBoundingClientRect().top;
  const note = names.querySelector("p")!, pointer = names.querySelector("line")!, wire = names.querySelector(".wire")!, tip = names.querySelector(".tip")!, room = $(".hero-room");
  // On a screen larger than a laptop the scene is laid out as on a laptop and drawn U times larger, so the parts are always seen from the same distance.
  let W = 1, H = 1, U = 1, full = 1, tallest = 0, L!: Layout, ratio = 1, titleTop = 0;
  /** The canvas reaches past the screen by this much above and below, and starts at `start` on the page (or is pinned to the screen). `lift`: from its top to the top of the screen. */
  let spare = 0, start = 0, lift = 0, pinned = false;
  const strip = $(".run"), jobs = roller.closest<HTMLElement>(".jobs");
  /** Between two of our frames the browser scrolls by itself, on a phone often twice (Low Power Mode draws scripts at 30 a second). What belongs to the page must go with it, what is pinned must not. */
  function ride(pin: boolean) {
    // Never past the end of the page, or the page would grow.
    const y = scrollY, to = pin ? 0 : clamp(y - spare, 0, Math.max(0, document.body.offsetHeight - tallest));
    lift = pin ? spare : y - to;
    if (pin !== pinned) { pinned = pin; canvas.toggleAttribute("data-pin", pin); }
    if (to !== start) { start = to; canvas.style.translate = to ? `0 ${to}px` : ""; }
  }
  /** The line runs down the margin of the page. */
  const wireAt = () => { const edge = parseFloat(getComputedStyle(hero).paddingRight); return W - (W / H < .95 ? edge * .45 : edge); };
  /** The empty place at the end of the sentence: its right end and its middle. Not where it is seen, because the words may be moving. */
  const gap = { x: 0, y: 0 };
  function findGap() {
    const el = hero.querySelector<HTMLElement>(".gap")!; gap.x = el.offsetWidth; gap.y = el.offsetHeight / 2;
    for (let e: HTMLElement | null = el; e && e !== hero; e = e.offsetParent as HTMLElement | null) { gap.x += e.offsetLeft; gap.y += e.offsetTop; }
  }
  /** During the way in the loader makes the whole page smaller, so nothing can be measured. */
  const shrunk = () => !!root.dataset.loading && Math.abs(canvas.getBoundingClientRect().width - canvas.clientWidth) > 1;
  function measure() {
    if (shrunk() && W > 1) return;
    // Not when only the address bar comes or goes: the canvas keeps its size then, and its sharpness too.
    if (W !== canvas.clientWidth || tallest !== canvas.clientHeight) { W = canvas.clientWidth; tallest = canvas.clientHeight; full = tallest / 1.3; spare = (tallest - full) / 2; ratio = sharpness(); }
    H = stage.offsetHeight; U = Math.max(1, Math.min(W / 1366, H / 629));
    const quiet = calm.matches, above = top(blocked), h = top(hero), w = top(whyStage), g = top(stage), end = contact.getBoundingClientRect().bottom - H, p = why.querySelector("p")!, result = (n: string) => from(around(...[...stage.querySelectorAll(`[data-result="${n}"] > *`)].map(text)), g);
    if (above > 0) titleTop = top(blocked.querySelector("h2")!) - above; else titleTop ||= .24 * H;
    const pBox = from(text(p), w);
    const sized = <T,>(o: T): T => (typeof o === "number" ? o / U : o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sized(v)]))) as T;
    L = layout(sized({
      W, H, rem: parseFloat(getComputedStyle(root).fontSize), edge: parseFloat(getComputedStyle(hero).paddingLeft),
      room: from(room.getBoundingClientRect(), h), name: text(hero.querySelector("h1")!).right, wire: wireAt(), note: note.offsetWidth,
      words: pBox, wordsMiddle: (pBox.top + pBox.bottom) / 2,
      copy: quiet ? null : from(around(...[...copy.children].map(text)), g), links: quiet ? null : from(links.getBoundingClientRect(), g),
      blocked: result("blocked"), passed: result("passed"),
      // The heading slides in, so its own box is measured and not its words.
      hello: from(around(contact.querySelector("h2")!.getBoundingClientRect(), ...[...contact.querySelectorAll(".lead, .reach a")].map(text)), end), reach: from(text(contact.querySelector(".reach")!), end),
    }));
    findGap();
    if (!canvas.dataset.act) blank = false;
  }

  /* ---------- state ---------- */
  // Everything that scrolling drives goes through one of these: it follows softly, by time, with a top speed.
  const story = new Follow(2.1), line = new Follow(12.5, 5, START, .002), red = new Follow(4.5, 14), come = new Follow(1.7), air = new Follow(1.6), head = new Follow(9, 6), airy = new Follow(4, 6), slide = new Follow(2400, 9, 0, .2);
  const carry = new Carry();
  const tested = ALL.map(() => false), poked = ALL.map(() => 0);
  let act = "", time = 4, dusk = theme() === "dark" ? 1 : 0, arrive = calm.matches || scrollY > innerHeight * .3 ? 1 : 0, flooded = false, blank = false, busy = 0, stood = 0, lazy = false;
  let groups: Group[] = [], hop = 0, hopped = 0, hopOn = "", gateSeen = false;
  const mouse = { x: 0, y: 0, on: false }; let held = -1, over = false;
  const kept = new Map<string, string>();
  const css = (el: HTMLElement, name: string, v: number) => { const s = v.toFixed(3); if (kept.get(name) !== s) { kept.set(name, s); el.style.setProperty(name, s); } };
  const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > -60 && r.top < full + 60 && r.right > -60 && r.left < W + 60; };
  const middle = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };

  /** The word on the tower. After a press it turns over to a question mark, and at ANSWER seconds to the answer. The words and the line take that long to come in (scene.css). */
  const ANSWER = 1.75, TURN = .4, word = { t: -1, from: 0, to: 0 };
  function turnWord() {
    const { t, from, to } = word; if (t < 0) { ship.row = to; return 0; }
    ship.row = t < TURN / 2 ? from : t < ANSWER + TURN / 2 ? ASK : to;
    const u = soft(seg(t, 0, TURN)) + soft(seg(t, ANSWER, ANSWER + TURN));
    return (u % 1 < .5 ? u % 1 : u % 1 - 1) * Math.PI;
  }
  document.addEventListener("newword", (e) => { word.from = word.t < 0 ? word.to : ship.row!; word.to = (e as CustomEvent<number>).detail; word.t = calm.matches ? -1 : 0; findGap(); wake(); });

  /** Draw the page as it is now. Returns true while something still has to move. */
  function paint(dt: number) {
    const quiet = calm.matches, small = shrunk(), heroTop = small ? 0 : top(hero), heroBottom = heroTop + hero.offsetHeight, whyTop = top(whyStage), whySection = top(why), gateTop = top(gate), blockedTop = top(blocked), gateEnd = gateTop + gate.offsetHeight, end = contact.getBoundingClientRect(), k = 1 - Math.exp(-dt / .13);
    let moving = false;
    const go = (f: Follow, to: number, seen = true) => { if (quiet || !seen) f.snap(to); else { f.step(to, dt); if (!f.still(to)) moving = true; } return f.x; };
    if (!quiet) light(words, (.35 * H - whySection) / (.35 * H + .7 * (why.offsetHeight - H)));

    const heroOn = heroBottom > -.1 * H, whyOn = !small && quiet ? !L.tall && whyTop < full && whyTop + whyStage.offsetHeight > 0 : !small && whyTop < full && whyTop + H > 0;
    const gateOn = gateTop < full * 1.05 && blockedTop > -.6 * H, contactOn = end.top < full * .98;
    act = -heroTop < (quiet ? H : .6 * H) ? "hero" : !quiet && gateTop > .64 * H ? "why" : gateTop < H * 1.2 && blockedTop > -.25 * H ? "gate" : end.top < .52 * H ? "contact" : inView(dot) ? "dot" : inView(frames) ? "frames" : inView(orb) ? "rest" : inView(roller) ? "trail" : side.on && side.t > 0 && side.first < 1 ? "seam" : "";
    if (canvas.dataset.act !== act) canvas.dataset.act = act;

    // Paper is light in both themes, black is dark in both, and the parts are lit to match.
    const ground = document.body.dataset.ground, night = ground === "ink" || (theme() === "dark" && ground !== "paper") ? 1 : 0;
    dusk = quiet || Math.abs(night - dusk) < .004 ? night : dusk + (night - dusk) * (1 - Math.exp(-dt * 5.5));
    if (dusk !== night) moving = true;

    const idle = !quiet && !lazy && !waiting() && ((heroOn && heroTop > -H) || contactOn);
    if (idle) { time += dt; moving = true; }
    wave.time = quiet || lazy ? 0 : time;
    hopped -= hop * 420 * dt; hopped *= Math.exp(-dt * 15); hop += hopped * dt;
    if (Math.abs(hop) + Math.abs(hopped) > .02) moving = true; else hop = hopped = 0;
    if (word.t >= 0) { word.t += dt; moving = true; if (word.t > ANSWER + TURN || quiet) word.t = -1; }
    groups = [];

    const scrolled = -heroTop / H, told = quiet ? 2 : go(story, clamp(scrolled, 0, 1.6), heroOn || whyOn);
    if (heroOn || (whyOn && !quiet && told < .7)) {
      if (arrive < 1 && !waiting()) { arrive = quiet ? 1 : Math.min(1, arrive + dt / 1.5); moving = true; }
      const mine = L.tall || quiet ? layers : layers.map((m, i) => (i === LONE ? lone : m)), hover = !quiet && over && held >= 0;
      focus.at = quiet && !hover ? 3 : mix(focus.at, hover ? held - (held ? .1 : -.5) : 3.5 + 3 * Math.sin(time / 4.2), k * (hover ? .7 : .2)); focus.open = quiet && !hover ? .45 : mix(focus.open, hover ? 1.5 : .45, k * .6);
      for (const m of mine) {
        const on = (hover && m.index === held) || poked[m.index] > time ? 1 : 0; if (poked[m.index] > time && !idle) { poked[m.index] -= dt; moving = true; }
        m.touch = quiet ? on : mix(m.touch, on, k * .8); if (Math.abs(m.touch - on) < .003) m.touch = on; else moving = true;
        m.swell = quiet ? on : mix(m.swell, on, k);
        const to = tested[m.index] ? 1 : 0; m.hurt = m.broken ? Math.max(m.touch, to && quiet ? 1 : Math.min(to, mix(m.hurt, to, k * .8) + .002)) : 0;
        if (to && m.broken && m.hurt < 1) moving = true;
      }
      const settle = arrive >= 1 ? 1 : 1 - (1 - arrive) ** 3, g = tower(L, mine, heroTop / U, time, quiet || lazy, mix(.72, 1, settle), dusk, turnWord());
      if (mine[LONE] === lone && told > .04) g.list.splice(g.list.indexOf(lone), 1);
      if (heroOn) { groups.push(g); css(names, "opacity", quiet ? 1 : 1 - seg(told, .04, .2)); names.hidden = false; if (quiet || told < .2) label(g.ship, mine[0]); }
    }
    if (whyOn && (told > .04 || L.tall)) { if (L.tall || quiet) lone.hurt = 0; groups.push(statement(L, told, whyTop / U, dusk, quiet, carry, dt)); if (carry.moving) moving = true; } else carry.snap(heroTop / U);

    // The gate. It runs by time towards where the scroll is, so every flight is seen even when the page is flicked past it.
    line.most = L.gate.pace / Math.sqrt(U);
    const p = -gateTop / H, last = H - titleTop, begin = gate.offsetHeight - 1.38 * H, seen = gateSeen && gateOn;
    const flood0 = red.x, run = go(line, quiet ? RUN : mix(START, RUN, seg(p, .05, Math.max(.6, begin / H - .1))), seen && flood0 < .999);
    // The red is complete as the next heading comes into view. In the gate itself it waits for the last piece to land.
    const past = gateEnd <= last, scrolledRed = seg(p * H, begin, gate.offsetHeight - last - .09 * H), flood = quiet ? 0 : go(red, past ? 1 : scrolledRed * soft(seg(run, LAND, RUN)), seen);
    const flat = !quiet && flood >= .999 && gateTop < H && blockedTop > -.25 * H;
    gateSeen = gateOn;
    if (gateOn) {
      const tall = L.gate.tall && !quiet, name = quiet ? 1 : 1 - ramp(tall ? .2 : 9.4, tall ? 1.7 : 11, run), left = 1 - ramp(.34, .6, flood);
      css(copy, "--copy", name); css(copy, "--name", name); css(links, "--links", left); links.classList.toggle("gone", left < .05);
      css(stage, "--blocked", ramp(11, 12.4, run) * left); css(stage, "--passed", ramp(LAND - .9, LAND + .4, run) * left);
      if (flood < .999 && blockedTop > -.25 * H) groups.push(gateRun(L, run, (quiet ? top(stage) : Math.max(0, gateTop)) / U, name, flood, full / U, dusk));
    }
    blocked.classList.toggle("shown", quiet || flat || blockedTop < 0);
    if (flat !== flooded) { flooded = flat; document.body.toggleAttribute("data-flood", flat); canvas.style.background = flat ? "#e8401c" : ""; }
    canvas.toggleAttribute("data-near", flood > 0 && gateOn);

    moving = stand(go, dusk) || moving;
    const box = side.on ? strip.getBoundingClientRect() : null, stuck = !!jobs && inView(roller) && getComputedStyle(jobs).position === "sticky" && Math.abs(top(jobs) - parseFloat(getComputedStyle(jobs).top)) < 1;
    ride(!small && !quiet && ((whyTop <= .5 && whySection + why.offsetHeight >= H && whyOn) || (gateTop <= .5 && blockedTop > -.25 * H) || flood > 0 && gateOn || (!!box && box.top <= .5 && box.bottom >= innerHeight) || stuck));

    if (contactOn) {
      const t = go(come, seg(.94 * H - end.top, 0, .94 * H - Math.max(0, full - H) - 2)), touch = go(airy, over && held >= 0 && act === "contact" ? 1 : 0);
      groups.push(finished(L, t, (end.bottom - H) / U, time, quiet || lazy, Math.max(0, touch + hop * (hopOn === "contact" ? .09 : 0))));
    } else come.snap(0);
    if (hop && hopOn !== "contact") for (const g of groups) if (g.name === hopOn) for (const m of g.list) m.by = [m.by![0], m.by![1] - hop];

    // What is under the mouse shows in the next frame.
    moving = point() || moving;
    render(flat);
    return moving && !waiting();
  }

  /** Where a part is on the screen. */
  const on = (m: Part, local?: number[]) => { const c = screen(L, m, local); return { x: c.x * U, y: c.y * U, r: c.r * U }; };
  function render(flat: boolean) {
    const near = (m: Part) => { const c = on(m), r = c.r * 2.2 + 40; return c.x > -r && c.x < W + r && c.y > -r - spare && c.y < full + r + spare; };
    const list = flat ? [] : groups.flatMap((g) => (g.name === "gate" ? g.list : g.list.filter((m) => m.index >= COUNT && m.index < 30 ? true : near(m)))).slice(0, 28);
    if (!list.length && blank) return;
    blank = !list.length;
    put(list, flat ? [] : groups, dusk);
  }
  function put(list: Part[], from: Group[], night: number) {
    build(list);
    draw!(list, { night, sun: SUN, patches: from.flatMap((g) => g.patches), size: { w: W / U, h: tallest / U, stage: H / U, ratio: ratio * U, lift: lift / U } });
  }

  /** Draws every act once, unseen, so nothing is built or loaded while somebody scrolls, and settles the sharpness by the heaviest one. False if the device is too slow for all of it. */
  async function rehearse() {
    const quiet = calm.matches, w = W / U, h = H / U, r = Math.min(w, h) * .1, gl = canvas.getContext("webgl2")!, pixel = new Uint8Array(4);
    const acts: [() => Group[], number][] = [
      [() => [tower(L, layers, 0, 4, quiet, 1, 0)], 0], [() => [tower(L, layers, 0, 4, quiet, 1, 1)], 1],
      [() => [statement(L, 1.2, 0, 0, true, new Carry(), 0)], 0],
      [() => [gateRun(L, 7, 0, 0, 0, full / U, 0)], 0], [() => [gateRun(L, RUN, 0, 0, .55, full / U, 1)], 1], [() => [gateRun(L, RUN, 0, 0, .9, full / U, 0)], 0],
      [() => [finished(L, 1, 0, 4, quiet, 0)], 1], [() => [stack(L, w / 2, h / 2, r * 2, 0, .1, 0)], 0],
      [() => [dotPose(L, r, r, r, 0, 0), beside(L, w - r, r, r, 0), seam(L, r, h - r, r, 0, 0), framesPose(L, { left: r, right: w - r, top: h * .4, bottom: h * .6 }, FRAMES - 1, FRAMES, 0)!], 0],
    ];
    const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const time = async ([pose, night]: typeof acts[0]) => {
      await new Promise(requestAnimationFrame);
      if (gl.isContextLost()) return 0;
      finish(); const from = performance.now(), all = pose();
      put(all.flatMap((g) => g.list).slice(0, 28), all, night); finish();
      const ms = performance.now() - from; lone.hurt = 0;
      // The next picture anybody can see is the right one.
      if (!waiting()) { blank = false; paint(0); }
      return ms;
    };
    const start = performance.now(); let heavy = acts[0], most = 0;
    for (const a of acts) {
      let ms = await time(a);
      // The first time a device may still be building something.
      if (ms > 400) { ms = await time(a); while (ms > 400) { if (!settle(ms)) return false; ratio = sharpness(); ms = await time(a); } }
      if (ms > most) { most = ms; heavy = a; }
      // Nobody waits longer than this for a slow device: as few pixels as allowed, or the pictures if that is no use.
      if (performance.now() - start > 2500) { while (settle(most)); ratio = sharpness(); return most < 120; }
    }
    let ms: number;
    do { ratio = sharpness(); ms = [await time(heavy), await time(heavy), await time(heavy)].sort((a, b) => a - b)[1]; } while (settle(ms));
    canvas.dataset.rehearsed = `${acts.indexOf(heavy)}: ${ms.toFixed(1)} ms at ${ratio.toFixed(2)}x, ${Math.round(performance.now() - start)} ms in all`;
    return true;
  }

  /** After the gate a layer stands wherever the page leaves a place for it. */
  function stand(go: (f: Follow, to: number, seen?: boolean) => number, night: number) {
    let sum = 0;
    if (inView(dot)) {
      const at = middle(dot), r = dot.parentElement!.getBoundingClientRect(); sum += at.x;
      const slid = go(slide, at.x - r.left - r.width / 2);
      groups.push(dotPose(L, (r.left + r.width / 2 + slid) / U, at.y / U, at.r / U, slid / U, night));
    } else slide.snap(0);
    if (inView(roller)) { const at = middle(roller); sum += at.y; groups.push(beside(L, at.x / U, at.y / U, at.r / U, night)); }
    if (side.on && side.t > -.5 && side.first < 1 && side.t < 1.6) {
      // Half in view beside ProofFit, then it comes down into the free lane under Research Reader's words and slides along it, under the screen.
      const over = stackText.getBoundingClientRect().bottom, under = top(reader.querySelector(".actions")!), r = Math.max(8, Math.min(.1 * H, .07 * W, (under - over) * .44)), rail = top(reader);
      const x = W * (1 - .48 * side.first) + 1.6 * r * (1 - ramp(.02, .26, side.t)), y = .47 * H + rail + ((over + under) / 2 - .47 * H - rail) * ramp(0, .12, side.first);
      groups.push(seam(L, x / U, y / U, r / U, (x - W + side.x) / U, night));
    }
    if (inView(frames)) {
      // It waits until the glass around it is dark, so in the run the first frame already shows beside Research Reader.
      const box = frames.getBoundingClientRect(), y = (box.top + box.bottom) / 2, to = (side.on ? clamp(side.second * 1.08) : clamp((H * .92 - y) / (H * .5))) * (FRAMES - 1);
      groups.push(framesPose(L, { left: box.left / U, right: box.right / U, top: box.top / U, bottom: box.bottom / U }, calm.matches ? FRAMES - 1 : go(head, to), FRAMES, night)!);
    } else head.snap(0);
    if (inView(orb)) {
      const at = middle(orb), t = go(air, seg(at.y, H * .55, H * 1.02));
      groups.push(stack(L, at.x / U, at.y / U, at.r / U, calm.matches ? 0 : (at.y - H / 2) / H * 1.5, calm.matches ? 0 : .16 * t, night));
    } else air.snap(1);
    const moved = Math.abs(sum - stood) > .05; stood = sum;
    return moved || performance.now() < busy;
  }

  /** The label of the top layer, and the line from the missing word to its place on the tower. */
  function label(tile: Part, first: Layer) {
    const rem = L.rem * U, up = tile.by![1] * U, end = on(tile, [tile.w! + .3, 0, .2]), at = on(first, [.98, -.55, HEIGHT[0]]), x = wireAt(), y = end.y - up, r = Math.min(rem, (x - gap.x) / 2), k = .4 * rem;
    const ny = Math.max(at.y - up, y + 1.3 * rem), nx = at.x + (L.tall ? .9 : 1.8) * rem, n = (v: number) => v.toFixed(1);
    note.style.transform = `translate(${n(nx + .5 * rem)}px, ${n(ny)}px) translateY(-.6em)`;
    for (const [name, v] of [["x1", at.x], ["y1", at.y - up], ["x2", nx], ["y2", ny]] as const) pointer.setAttribute(name, n(v));
    wire.setAttribute("d", `M${n(gap.x)} ${n(gap.y)}H${n(x - r)}Q${n(x)} ${n(gap.y)} ${n(x)} ${n(gap.y - r)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x - r)} ${n(y)}H${n(end.x)}`);
    tip.setAttribute("d", `M${n(end.x + k)} ${n(y - k)}L${n(end.x)} ${n(y)}L${n(end.x + k)} ${n(y + k)}`);
  }

  /* ---------- frames ---------- */
  let frame = 0, before = 0, slow = 0, ready = false;
  function tick(now: number) {
    const gap = before ? now - before : 16.7;
    if (before && !root.dataset.loading && gap < 200) slow = Math.max(0, slow + (gap > 45 ? 1 : -1));
    // Slow is under 22 frames a second: a phone in Low Power Mode draws a steady 30, and keeps its motion.
    // Frames stay slow: no more motion by itself. The picture stays as sharp as it is.
    if (slow > 24) lazy = true;
    before = now;
    const more = paint(Math.min(gap, 40) / 1000);
    frame = more && !document.hidden ? requestAnimationFrame(tick) : 0;
    if (!frame) before = 0;
  }
  const wake = () => { if (!frame && (ready || !waiting()) && !document.hidden && !("static" in root.dataset)) frame = requestAnimationFrame(tick); };
  // The place beside the open job slides by itself after a click.
  roller.addEventListener("transitionrun", () => { busy = performance.now() + 700; wake(); });

  /* ---------- pointer ---------- */
  const onControl = (e: Event) => (e.target as Element).closest?.("a, button, dialog, [popover]");
  const under = (x: number, y: number, reach = 0) => { if (!flooded) for (const g of groups) { const hit = pick(L, g.list, x / U, y / U, g.name === "hero" ? held : -1, reach / U); if (hit) return { g, ...hit }; } return null; };
  /** What the mouse is on now: the parts also move under a mouse that lies still. */
  function point() {
    const hit = mouse.on && (act === "hero" || act === "contact") ? under(mouse.x, mouse.y) : null; over = !!hit; const was = held;
    if (hit) { held = hit.m.index; if (hit.g.name !== "contact") { wave.x = mix(wave.x, hit.x, .18); wave.y = mix(wave.y, hit.y, .18); } } else held = -1;
    const to = over ? "pointer" : ""; if (to !== (canvas.dataset.over ?? "")) document.body.style.cursor = canvas.dataset.over = to;
    return held !== was;
  }
  addEventListener("pointermove", (e) => { mouse.on = e.pointerType === "mouse" && !onControl(e); mouse.x = e.clientX; mouse.y = e.clientY; if (act === "hero" || act === "contact" || over) wake(); }, { passive: true });
  root.addEventListener("pointerleave", () => { mouse.on = false; wake(); });
  onTap((x, y, touch) => {
    const hit = under(x, y) ?? (touch ? under(x, y, 14) : null);
    if (!hit) return;
    if (hit.g.name === "hero") { if (hit.m.broken) tested[hit.m.index] = true; if (touch && !calm.matches) poked[hit.m.index] = time + .55; }
    if (!calm.matches && hit.g.name !== "hero" && hit.g.name !== "gate") { hopOn = hit.g.name; if (Math.abs(hop) < 2) hopped = hopOn === "contact" ? 210 : 40 * Math.sqrt(Math.min(64, hit.g.r)); }
    wake();
  });

  // For the scripts: every layer on the screen now, its middle, its half width, how red it is, and how far the page itself has moved it (none for the one that leaves the tower).
  canvas.addEventListener("where", (e) => (e as CustomEvent).detail(groups.flatMap((g) => (g.list as Layer[]).filter((m) => m.studs).map((m) => ({ id: m.index, name: g.name, red: m.hurt, page: m === lone && story.x < .67 ? null : g.y * U, ...on(m, [0, 0, m.h / 2]) }))), (groups[0]?.r ?? 0) * U));

  // The browser may take the graphics chip away. If it does not come back, show the pictures made for no canvas.
  const giveUp = () => { root.dataset.static = ""; canvas.style.background = ""; document.body.removeAttribute("data-flood"); blocked.classList.add("shown"); };
  let lost = 0;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 1; lost = window.setTimeout(giveUp, 3000); });
  canvas.addEventListener("webglcontextrestored", () => { clearTimeout(lost); frame = before = 0; draw = solid(canvas); if (!draw) return giveUp(); delete root.dataset.static; blank = false; refit(); });

  // Reached with the keyboard after it has faded: go back to where it can be read.
  links.addEventListener("focusin", () => { if (links.classList.contains("gone")) scrollTo({ top: scrollY + gate.getBoundingClientRect().top, behavior: "instant" }); });

  const refit = () => { measure(); wake(); }, write = () => { letter(); refit(); };
  onTheme(wake);
  document.fonts.ready.then(write);
  addEventListener("scroll", wake, { passive: true });
  new ResizeObserver(refit).observe(document.body);
  addEventListener("resize", refit);
  document.addEventListener("visibilitychange", wake);
  onCalm(() => { light(words, 1); hop = hopped = 0; arrive = 1; refit(); });
  if (calm.matches) light(words, 1);
  letter(); measure();
  if (!waiting()) paint(0);
  opened.then(wake);
  new MutationObserver(() => { if (!root.dataset.loading) refit(); }).observe(root, { attributeFilter: ["data-loading"] });
  wake();
  Promise.race([document.fonts.load(FONT), new Promise((done) => setTimeout(done, 3000))]).catch(() => {}).then(() => { letter(); measure(); return rehearse(); }).then((can) => { if (!can) giveUp(); }).finally(() => {
    ready = true;
    if (!("static" in root.dataset)) { blank = false; paint(0); wake(); }
    document.dispatchEvent(new Event("sceneready"));
  });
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
    const on = clamp(t * (words.length + 5) / 5 - i / 5), v = `${.16 + .84 * on}`;
    if (w.style.opacity === v) return;
    w.style.opacity = v;
    w.closest(".hl")?.classList.toggle("wait", on < .9);
  });
}
