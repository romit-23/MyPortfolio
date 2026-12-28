// node scripts/iris/render.cjs <folder for frames>: draws public/loader/ring.webp (the ring alone, for the opening) and iris.webp (the closed iris, for browsers without WebGL).
const { chromium } = require("playwright-core"), fs = require("fs"), { execFileSync } = require("child_process");
(async () => {
  const out = process.argv[2], blades = fs.readFileSync("src/iris.ts", "utf8").match(/BLADES = \/\* glsl \*\/ `([\s\S]*?)`;/)[1];
  const src = fs.readFileSync("src/iris.glsl", "utf8").replace("//BLADES", blades);
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] }), p = await b.newPage();
  p.on("console", (m) => console.log(m.text().slice(0, 500))); p.on("pageerror", (e) => console.log(e.message));
  for (const [name, part, size, quality] of [["ring", 1, 1400, 84], ["iris", 0, 1080, 88]]) {
    const data = await p.evaluate(([src, part, size]) => {
      const c = document.createElement("canvas"), gl = c.getContext("webgl2", { preserveDrawingBuffer: true }), d = document.createElement("canvas"), x = d.getContext("2d"), pr = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1,0,1);}"], [gl.FRAGMENT_SHADER, src]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(h)); gl.attachShader(pr, h); }
      gl.linkProgram(pr); gl.useProgram(pr);
      const u = (n) => gl.getUniformLocation(pr, n);
      c.width = c.height = size * 2; d.width = d.height = size; x.imageSmoothingQuality = "high"; gl.viewport(0, 0, size * 2, size * 2);
      gl.uniform2f(u("R"), size * 2, size * 2); gl.uniform1f(u("L"), 1); gl.uniform1f(u("T"), 1.25 / 5.2); gl.uniform1i(u("S"), 4); gl.uniform1i(u("PART"), part);
      gl.drawArrays(gl.TRIANGLES, 0, 3); x.drawImage(c, 0, 0, size, size); return d.toDataURL("image/png").split(",")[1];
    }, [src, part, size]);
    fs.writeFileSync(`${out}/${name}.png`, Buffer.from(data, "base64"));
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", `${out}/${name}.png`, "-c:v", "libwebp", "-pix_fmt", part ? "yuva420p" : "yuv420p", "-quality", String(quality), `public/loader/${name}.webp`]);
  }
  await b.close();
})();
