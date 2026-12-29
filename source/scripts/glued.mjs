// node scripts/glued.mjs <url> [outDir]: a finger flicks a phone whose scripts run at 30 frames a second (Low Power Mode) while the browser scrolls at 60.
// Films the opening and measures the tower (3D) against the paragraph under it (page) in every picture. Fails if they part by more than 3 px. Needs python3 with OpenCV.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
const [url, out = mkdtempSync(`${tmpdir()}/glued-`)] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
let n = 0;
try {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" })).newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.addInitScript(() => { sessionStorage.opened = "1"; const real = requestAnimationFrame.bind(window); let odd = 0; const tick = () => { odd ^= 1; real(tick); }; real(tick); window.requestAnimationFrame = (f) => real(function again(t) { odd ? f(t) : real(again); }); });
  await p.goto(url); await p.waitForTimeout(3500);
  const cdp = await p.context().newCDPSession(p), shots = [];
  cdp.on("Page.screencastFrame", (f) => { shots.push(f.data); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
  const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
  for (const [from, step] of [[640, -9], [380, 9], [640, -16], [380, 16]]) {
    await touch("touchStart", from);
    for (let i = 1; i <= Math.round(250 / Math.abs(step)); i++) { await touch("touchMove", from + i * step); await p.waitForTimeout(12); }
    await p.waitForTimeout(120); await touch("touchEnd"); await p.waitForTimeout(250);
  }
  await p.waitForTimeout(300); await cdp.send("Page.stopScreencast");
  for (const s of shots) writeFileSync(`${out}/${String(n++).padStart(4, "0")}.jpg`, Buffer.from(s, "base64"));
} finally { await b.close(); }
const py = `
import cv2,sys,glob
f=sorted(glob.glob(sys.argv[1]+'/*.jpg')); g=[cv2.imread(x,0) for x in f]; a=g[0]
import numpy as np
def find(img,t):
    _,v,_,p=cv2.minMaxLoc(cv2.matchTemplate(img,t,cv2.TM_CCOEFF_NORMED)); return p[1],v
top,left=[int(v) for v in sys.argv[2:4]]
text=a[top:top+45,left:left+190]; tiles=a[top-110:top-40,120:250]; r=[]
for img in g:
    (y,v),(z,w)=find(img,text),find(img,tiles)
    if v>.85 and w>.85: r.append((y-top,z-(top-110)))
d=[z-y for y,z in r]; m=[(a[0]!=b[0],a[1]!=b[1]) for a,b in zip(r,r[1:])]
print(f'{len(r)} of {len(g)} pictures measured, page moved in {sum(x for x,_ in m)}, 3D in {sum(x for _,x in m)}, apart: most {max(map(abs,d))} px, in {sum(abs(x)>3 for x in d)} pictures')
sys.exit(1 if len(r)<20 or sum(x for x,_ in m)<15 or max(map(abs,d))>3 else 0)`;
try { console.log("ok  ", execFileSync("python3", ["-c", py, out, process.env.TOP ?? "657", "20"]).toString().trim()); } catch (e) { console.log("FAIL", e.stdout?.toString().trim(), e.stderr?.toString().slice(-300)); process.exit(1); }
