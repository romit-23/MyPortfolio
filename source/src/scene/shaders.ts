export const COUNT = 15;

const common = /* glsl */ `
precision highp float;
uniform vec4 uS[${COUNT}];
uniform int uN;
uniform float uInk;  // contact: one low lamp in the dark
uniform float uDusk; // dark theme
uniform vec3 uCam;
const vec3 L = vec3(-.600, .768, .224);

float keyShadow(vec3 p, int self) {
  float s = 1.;
  for (int i = 0; i < ${COUNT}; i++) {
    if (i >= uN) break;
    if (i == self) continue;
    vec3 d = uS[i].xyz - p;
    float b = dot(d, L);
    if (b < 0.) continue;
    float w = .16 + b * .34, h = sqrt(max(dot(d, d) - b * b, 0.));
    float x = clamp((1. + w - h) / (2. * w), 0., 1.);
    s *= 1. - x * x * (3. - 2. * x) * min(1., 1.25 / (1. + .22 * b * b)) * smoothstep(0., .5, b);
  }
  return s;
}
float openness(vec3 p, vec3 n, int self) {
  float s = 1.;
  for (int i = 0; i < ${COUNT}; i++) {
    if (i >= uN) break;
    if (i == self) continue;
    vec3 d = uS[i].xyz - p;
    float r2 = dot(d, d);
    s *= 1. - clamp((dot(n, d) / sqrt(r2) + .25) / 1.25, 0., 1.) / max(r2, 1.) * .92;
  }
  return s;
}
vec3 light(vec3 p, vec3 n, vec3 v, vec3 albedo, float gloss, int self) {
  float x = clamp((dot(n, L) + .38) / 1.38, 0., 1.);
  float key = x * x * (1.6 - .6 * x) * keyShadow(p, self);
  float open = openness(p, n, self);
  float near = smoothstep(-.2, 1.4, p.y);
  vec3 sky = vec3(.95, .98, 1.04) * (.5 + .5 * n.y);
  vec3 bounce = vec3(1., .985, .96) * (.5 - .5 * n.y) * near;
  vec3 day = key * vec3(.70, .69, .67) + (sky * .40 + bounce * .40) * open;
  vec3 night = key * x * vec3(.98, .965, .94) + (sky * .016 + bounce * .006) * open;
  vec3 dusk = key * vec3(.80, .785, .76) + (sky * .085 + bounce * .075) * open;
  vec3 c = albedo * mix(mix(day, dusk, uDusk), night, uInk);
  float spec = pow(max(dot(n, normalize(L + v)), 0.), 22.) * key;
  float rim = pow(1. - max(dot(n, v), 0.), 4.) * open * near;
  return c + gloss * (spec * mix(.10, .07, uInk) + rim * mix(.07, .006, uInk));
}
vec3 encode(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
// Under one 8-bit step: it only stops the soft shadows from banding.
float dither(vec2 p) { return (fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5) / 255.; }
`;

export const floorVert = /* glsl */ `
uniform mat4 uInv;
out vec3 vNear, vFar;
void main() {
  vec4 a = uInv * vec4(position.xy, -1., 1.), b = uInv * vec4(position.xy, 1., 1.);
  vNear = a.xyz / a.w; vFar = b.xyz / b.w;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

export const floorFrag = common + /* glsl */ `
in vec3 vNear, vFar;
uniform vec4 uPool;     // x, z, width, brightness
uniform vec4 uArch;     // x, z, direction, visible
uniform vec4 uArchSize; // half width, leg, thickness, depth
out vec4 o;
void main() {
  vec3 d = vFar - vNear;
  vec3 p = vNear - d * (vNear.y / d.y);
  float key = keyShadow(p, -1), open = 1.;
  for (int i = 0; i < ${COUNT}; i++) {
    if (i >= uN) break;
    vec3 q = uS[i].xyz - p;
    float r2 = dot(q, q);
    open *= 1. - .94 * min(1., q.y / (r2 * sqrt(r2)));
  }
  if (uArch.w > 0.) {
    vec3 a = vec3(uArch.x, 0., uArch.y), n = vec3(cos(uArch.z), 0., -sin(uArch.z)), w = vec3(-n.z, 0., n.x);
    float most = 0., half_ = uArchSize.x + uArchSize.z * .5;
    for (int i = 0; i < 6; i++) {
      float t = (dot(a - p, n) + uArchSize.w * (float(i) / 5. - .5)) / dot(L, n);
      vec3 h = p + L * t;
      vec2 q = vec2(abs(dot(h - a, w)), h.y);
      float e = q.y > uArchSize.y ? abs(length(q - vec2(0., uArchSize.y)) - half_) : abs(q.x - half_);
      float s = uArchSize.z * .8 + max(t, 0.) * .10;
      most = max(most, uArchSize.z * .8 / s * exp(-e * e / (s * s)) * smoothstep(-.2, .1, t));
    }
    key *= 1. - .8 * most;
    vec2 f = vec2(abs(dot(p - a, w)) - half_, max(abs(dot(p - a, n)) - uArchSize.w * .5, 0.));
    open *= 1. - .5 * exp(-dot(f, f) * 22.);
  }
  float grain = dither(gl_FragCoord.xy);
  float alpha = clamp((1. - .46 * key - .54 * open) * .80 + grain, 0., 1.);
  vec4 day = vec4(vec3(.055, .065, .095) * (1. - uInk) * alpha, alpha);
  // On a dark ground the floor cannot get darker, so a wide lamp lights it and the shadows sit inside that light.
  vec2 r = (p.xz - uPool.xy) / uPool.z;
  float lamp = uPool.w * exp(-dot(r, r)) * (.25 + .75 * key) * open;
  float deep = (1. - open) * .7;
  vec3 pool = vec3(.60, .615, .66) * lamp * (1. - deep) + grain;
  vec4 dusk = vec4(max(pool, 0.), clamp(1. - (1. - lamp) * (1. - deep) + 1. / 255., 0., 1.));
  o = mix(day, dusk, uDusk * (1. - uInk));
}`;

export const ballVert = /* glsl */ `
uniform vec3 uCam;
in vec3 aPos;
in float aRed;
in vec4 aQuat;
out vec3 vWorld;
flat out vec3 vC;
flat out float vRed;
flat out vec4 vQ;
flat out int vI;
void main() {
  vec3 z = uCam - aPos;
  float d = length(z); z /= d;
  vec3 x = normalize(cross(vec3(0., 1., 0.), z)), y = cross(z, x);
  float r = d / sqrt(d * d - 1.) * 1.03;
  vWorld = aPos + (x * position.x + y * position.y) * r;
  vC = aPos; vRed = aRed; vQ = aQuat; vI = gl_InstanceID;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

export const ballFrag = common + /* glsl */ `
in vec3 vWorld;
flat in vec3 vC;
flat in float vRed; // 0 whole, 1 broken and shown, 1..2 dissolving into the flat signal red
flat in vec4 vQ;
flat in int vI;
uniform mat4 uVP;
uniform float uPx;  // one pixel, in ball radii, at the floor
out vec4 o;

vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float tri(float x) { return abs(fract(x) - .5) * 4. - 1.; }

// The missing piece, in the ball's own space with the damage around +Z.
float cutter(vec3 p) {
  float a = atan(p.y, p.x) / 6.28318, r = length(p.xy);
  float facet = r * r * (.15 * tri(a * 3. + .13) + .05 * tri(a * 4. + .62));
  float ripple = .0009 * sin(length(p.xy - vec2(.30, .34)) * 46.);
  float bowl = length(p - vec3(.03, .02, 2.05)) - 1.25;
  float flake = length(p - vec3(-.62, -.52, 1.86)) - 1.20;
  return min(bowl, flake) + facet + ripple + (1. - min(vRed, 1.)) * .34;
}
vec3 cutterNormal(vec3 p) {
  vec2 e = vec2(.004, 0.);
  return normalize(vec3(cutter(p + e.xyy) - cutter(p - e.xyy), cutter(p + e.yxy) - cutter(p - e.yxy), cutter(p + e.yyx) - cutter(p - e.yyx)));
}
float crack(vec3 p, float px) {
  float th = acos(clamp(p.z, -1., 1.)), ph = atan(p.y, p.x), hit = 0.;
  for (int k = 0; k < 3; k++) {
    float a = k == 0 ? .55 : k == 1 ? 2.75 : -1.75, len = k == 0 ? 1.45 : k == 1 ? .95 : .78;
    len = .3 + (len - .3) * min(vRed, 1.) + .001;
    float line = a + .10 * sin(th * 5.1 + a) + .045 * tri(th * 2.9 + a * 2.) + .018 * tri(th * 7.7);
    float e = abs(mod(ph - line + 3.14159, 6.28318) - 3.14159) * sin(th);
    float w = .011 * clamp((len - th) / (len - .3), 0., 1.);
    hit = max(hit, (1. - smoothstep(w, w + px * 1.3, e)) * smoothstep(0., .004, w));
  }
  return hit;
}

vec4 trace(vec3 rd, float px) {
  vec3 oc = uCam - vC;
  float b = dot(oc, rd), h = length(oc - b * rd);
  float cover = clamp((1. - h) / px + .5, 0., 1.);
  if (cover <= 0.) return vec4(0.);
  vec3 hit = oc + rd * (-b - sqrt(max(1. - h * h, 0.)));
  vec3 n = normalize(hit), albedo = vec3(.865, .855, .835);
  float gloss = 1.;
  if (vRed > 0.) {
    vec4 qi = vec4(-vQ.xyz, vQ.w);
    vec3 p = spin(qi, hit), r = spin(qi, rd);
    float wipe = smoothstep(-.25, .25, min(vRed, 1.) * 3.7 - .3 - acos(clamp(p.z, -1., 1.)));
    albedo = mix(albedo, vec3(.80, .048, .012), wipe);
    float d = cutter(p);
    if (d < 0.) {
      float t = .001;
      for (int i = 0; i < 20; i++) { d = -cutter(p + r * t); if (d < .001) break; t += d * .9; }
      p += r * t;
      if (dot(p, p) > 1.002) return vec4(0.);
      hit += rd * t;
      n = spin(vQ, -cutterNormal(p));
      albedo = vec3(.90, .875, .84) * mix(1., .66, smoothstep(0., .22, 1. - length(p)));
      gloss = .15;
    } else {
      float c = crack(normalize(p), px);
      gloss *= 1. - c;
      albedo = mix(albedo, vec3(.92, .80, .74), (1. - smoothstep(.0, .010 + px, d)) * .75 * clamp(2. - vRed, 0., 1.));
      albedo = mix(albedo, vec3(.07, .006, .004), c * .92);
    }
  }
  return vec4(light(hit + vC, n, -rd, albedo, gloss, vI), 1.) * cover;
}

void main() {
  vec3 rd = normalize(vWorld - uCam);
  float px = uPx;
  vec4 c;
  if (vRed > 1.) px = max(length(dFdx(vWorld)), 1e-5);
  if (vRed > 0. && vRed <= 1.) {
    vec3 dx = dFdx(vWorld) * .25, dy = dFdy(vWorld) * .25;
    c = .25 * (trace(normalize(vWorld + dx * .5 + dy * 1.5 - uCam), px) + trace(normalize(vWorld - dx * 1.5 + dy * .5 - uCam), px)
      + trace(normalize(vWorld - dx * .5 - dy * 1.5 - uCam), px) + trace(normalize(vWorld + dx * 1.5 - dy * .5 - uCam), px));
  } else c = trace(rd, px);
  if (c.a <= 0.) discard;
  vec4 clip = uVP * vec4(vC - rd * .2, 1.);
  gl_FragDepth = clip.z / clip.w * .5 + .5;
  vec3 col = encode(c.rgb / c.a) + dither(gl_FragCoord.xy);
  o = vec4(mix(col, vec3(232., 64., 28.) / 255., max(vRed - 1., 0.)) * c.a, c.a);
}`;

export const archVert = /* glsl */ `
out vec3 vWorld, vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz; vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const archFrag = common + /* glsl */ `
in vec3 vWorld, vN;
out vec4 o;
void main() {
  o = vec4(encode(light(vWorld, normalize(vN), normalize(uCam - vWorld), vec3(.865, .855, .835), 1., -1)), 1.);
}`;
