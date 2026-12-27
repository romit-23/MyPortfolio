// node scripts/iris/render.cjs <folder for frames>: draws public/loader/iris.avif (the ring turning) and ring.webp (the ring alone).
const { chromium } = require("playwright-core"), fs = require("fs"), { execFileSync } = require("child_process");
(async () => {
  const out = process.argv[2], FRAMES = 114, SIZE = 1080, blades = fs.readFileSync("src/iris.ts", "utf8").match(/BLADES = \/\* glsl \*\/ `([\s\S]*?)`;/)[1];
  const src = fs.readFileSync(__dirname + "/iris.glsl", "utf8").replace("//BLADES", blades);
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] }), p = await b.newPage();
  p.on("console", (m) => console.log(m.text().slice(0, 500))); p.on("pageerror", (e) => console.log(e.message));
  await p.exposeFunction("save", (n, d) => fs.writeFileSync(`${out}/${n}.png`, Buffer.from(d, "base64")));
  await p.evaluate(async ([src, FRAMES, SIZE]) => {
    const c = document.createElement("canvas"), gl = c.getContext("webgl2", { preserveDrawingBuffer: true }), d = document.createElement("canvas"), x = d.getContext("2d"), pr = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1,0,1);}"], [gl.FRAGMENT_SHADER, src]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(h)); gl.attachShader(pr, h); }
    gl.linkProgram(pr); gl.useProgram(pr); x.imageSmoothingQuality = "high";
    const u = (n) => gl.getUniformLocation(pr, n), ease = (t) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2,
      // Even, then settling over the last quarter, so the light does not stop dead where the live drawing takes over.
      settle = (t) => (t < .75 ? t : t - (t - .75) ** 2 * 2) / .875;
    const shot = async (name, l, part, size) => {
      c.width = c.height = size * 2; d.width = d.height = size; x.imageSmoothingQuality = "high"; gl.viewport(0, 0, size * 2, size * 2);
      gl.uniform2f(u("R"), size * 2, size * 2); gl.uniform1f(u("L"), ease(l) * .4 + settle(l) * .6); gl.uniform1f(u("O"), 0); gl.uniform1f(u("D"), 5.2); gl.uniform1f(u("CY"), 0); gl.uniform1f(u("T"), 1.25 / 5.2); gl.uniform1i(u("PART"), part);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); x.clearRect(0, 0, size, size); x.drawImage(c, 0, 0, size, size); await save(name, d.toDataURL("image/png").split(",")[1]);
    };
    for (let i = 0; i < FRAMES; i++) await shot(String(i).padStart(3, "0"), i / (FRAMES - 1), 0, SIZE);
    await shot("ring", 1, 1, 1400);
  }, [src, FRAMES, SIZE]);
  await b.close();
  // On pure black, like the loader itself, so no edge shows.
  // An animated picture, not a video: phones may refuse to start a video, and a broken video decoder takes the 3D scene down with it.
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "60", "-i", `${out}/%03d.png`, "-vf", "premultiply=inplace=1,scale=out_color_matrix=bt709:out_range=pc,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "pc", "-c:v", "libaom-av1", "-crf", "22", "-b:v", "0", "-cpu-used", "5", "-row-mt", "1", "-tiles", "2x2", "-loop", "1", "public/loader/iris.avif"]);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", `${out}/ring.png`, "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "84", "public/loader/ring.webp"]);
})();
