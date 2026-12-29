// node scripts/share.mjs <url>: draws public/share.jpg (1200x630) from the opening screen.
import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light" });
await p.goto(process.argv[2]); await p.waitForFunction(() => !document.documentElement.dataset.loading); await p.addStyleTag({ content: ".top, .hero-next, .spine { visibility: hidden !important }" }); await p.waitForTimeout(2000);
await p.screenshot({ path: "public/share.jpg", type: "jpeg", quality: 88 });
await b.close();
