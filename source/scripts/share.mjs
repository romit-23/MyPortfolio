// Link preview image, public/share.jpg. node scripts/share.mjs <url>
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(process.argv[2]); await p.waitForSelector("html[data-ready]");
await p.addStyleTag({ content: ".top,.stops,.skip-flight,.actions{display:none!important}" }); await p.waitForTimeout(1200);
await p.screenshot({ path: "public/share.jpg", type: "jpeg", quality: 86 }); await b.close();
