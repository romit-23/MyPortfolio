import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
// index.html is assembled from sections/*.html, one file per section.
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  plugins: [{
    name: "sections",
    transformIndexHtml: { order: "pre", handler: (html) => html.replace(/<!-- section:(\w+) -->/g, (_, n) => readFileSync(new URL(`./sections/${n}.html`, import.meta.url), "utf8")) },
    handleHotUpdate({ file, server }) { if (file.includes("/sections/")) server.ws.send({ type: "full-reload" }); },
  }],
});
