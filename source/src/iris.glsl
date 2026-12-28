#version 300 es
// The loader's ring turning to face you. Drawn live by src/iris.ts; scripts/iris/render.cjs draws the two still pictures with it.
precision highp float;
// R: size in px. L: how far the turn is, 0 to 1. T: half the view, per unit of distance. S: looks per pixel. PART 1: the ring without blades, on nothing.
uniform vec2 R; uniform float L, T; uniform int S, PART; out vec4 o;
const float D = 5.2, DEEP = .131;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float map(vec3 p) { vec2 w = vec2(abs(length(p.xy) - 1.) - .05, abs(p.z) - .08); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .05; }
vec3 nor(vec3 p) { vec2 e = vec2(.0012, 0); return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }
// Only the thin slab the ring lies in is searched, so a phone can do this on every frame.
float march(vec3 ro, vec3 rd) {
  float t = (ro.z - DEEP) / -rd.z, far = (ro.z + DEEP) / -rd.z;
  for (int i = 0; i < 48; i++) { float d = map(ro + rd * t); if (d < .0007) return t; t += d * .9; if (t > far) break; }
  return -1.;
}
float shadow(vec3 p, vec3 l) { float t = .03, r = 1.; for (int i = 0; i < 26; i++) { float d = map(p + l * t); r = min(r, 7. * d / t); t += clamp(d, .02, .16); if (r < .005 || t > 3.) break; } return smoothstep(0., 1., clamp(r, 0., 1.)); }
//BLADES
vec4 look(vec2 at) {
  vec2 uv = (at * 2. - R) / min(R.x, R.y) * T;
  if (length(uv) * D > 1.4) return vec4(0.);
  float away = 1. - L, yaw = away * away * (3. - 2. * away) * .72, a = mix(2.35, .72, L);
  vec3 ro = vec3(0., 0., D), rd = normalize(vec3(uv, -1.)), l = normalize(vec3(-.62 * sin(a), .78 * sin(a), cos(a)));
  ro.xz = rot(-yaw) * ro.xz; rd.xz = rot(-yaw) * rd.xz;
  float t = march(ro, rd);
  if (t > 0.) {
    // Brushed steel, turned on a lathe: the light spreads in rays across the fine circles.
    vec3 p = ro + rd * t, n = nor(p), v = -rd, tg = normalize(vec3(-p.y, p.x, 0.)), l2 = normalize(vec3(.75, -.35, .7));
    float r = length(p.xy), sh = shadow(p + n * .01, l), g = grain(r * 150.) * .5 + grain(r * 390. + 3.) * .5;
    float a1 = dot(tg, normalize(l + v)), a2 = dot(tg, normalize(l2 + v)), nl = clamp((dot(n, l) + .14) / 1.14, 0., 1.);
    vec3 c = vec3(.34, .35, .375) * (nl * mix(.15, 1., sh) * .62 + .02 * L) * (.72 + .56 * g);
    c += vec3(.95, .97, 1.) * pow(max(1. - a1 * a1, 0.), 34.) * nl * mix(.2, 1., sh) * .62 * (.55 + .9 * g);
    c += vec3(.80, .88, 1.) * pow(max(1. - a2 * a2, 0.), 60.) * max(dot(n, l2), 0.) * .20 * (.5 + g) * L;
    c += vec3(.72, .82, 1.) * pow(max(dot(n, normalize(vec3(.75, -.1, -.6))) + .12, 0.), 1.5) * .20;
    c += pow(max(dot(reflect(rd, n), l), 0.), 10.) * .30 * sh;
    c *= smoothstep(0., .14, L);
    return vec4(encode(mix(c * .10, c, smoothstep(.925, .945, r))), 1.);
  }
  vec3 pp = ro - rd * (ro.z / rd.z);
  if (PART == 1 || length(pp.xy) > 1.05) return vec4(0.);
  float seam; vec2 dir; float h = blades(pp.xy, 0., seam, dir);
  return vec4(encode(bladeColour(pp.xy, rd, l, L, h, seam, dir)), 1.);
}
void main() {
  vec2 p = gl_FragCoord.xy;
  if (S == 2) o = (look(p + vec2(.25, .25)) + look(p - vec2(.25, .25))) * .5;
  else o = (look(p + vec2(.125, .375)) + look(p + vec2(-.375, .125)) + look(p + vec2(-.125, -.375)) + look(p + vec2(.375, -.125))) * .25;
  o.rgb = max(o.rgb + (hash(dot(p, vec2(.1298, .782))) - .5) / 255. * o.a, 0.);
  // On the page everything but the opening is covered, so the page can already wait behind it.
  if (PART == 0) o.a = 1.;
}
