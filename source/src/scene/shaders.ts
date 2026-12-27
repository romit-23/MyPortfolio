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
// What polished steel sees: a window of light, a darker horizon, the floor and the other balls (uS.w says if one is red).
vec3 room(vec3 d) {
  float dark = max(uDusk, uInk);
  vec3 c = mix(mix(vec3(.40, .415, .45), vec3(.93, .94, .955), smoothstep(-.1, .8, d.y)), mix(vec3(.050, .052, .060), vec3(.150, .156, .175), smoothstep(-.1, .8, d.y)), dark);
  vec3 x = normalize(cross(vec3(0., 1., 0.), L)), y = cross(L, x);
  float f = dot(d, L);
  if (f > 0.) { vec2 q = abs(vec2(dot(d, x), dot(d, y)) / f); c += smoothstep(.56, .40, q.x) * smoothstep(.64, .46, q.y) * mix(1., 1.9, dark); }
  return max(c + smoothstep(.16, .06, abs(d.x - .84)) * smoothstep(-.1, .25, d.y) * mix(-.42, .5, dark), 0.);
}
vec3 seen(vec3 p, vec3 d, int self) {
  float near = 1e3; int hit = -1;
  for (int i = 0; i < ${COUNT}; i++) {
    if (i >= uN) break;
    if (i == self) continue;
    vec3 o = p - uS[i].xyz;
    float b = dot(o, d), h = b * b - dot(o, o) + 1.;
    if (h > 0. && b < 0.) { float t = -b - sqrt(h); if (t > 0. && t < near) { near = t; hit = i; } }
  }
  if (hit >= 0) {
    vec3 n = p + d * near - uS[hit].xyz;
    return room(reflect(d, n)) * mix(vec3(.62, .63, .66), vec3(.95, .12, .045), clamp(uS[hit].w, 0., 1.));
  }
  if (d.y > -.002) return room(d);
  vec3 q = p - d * (p.y / d.y);
  float open = openness(q, vec3(0., 1., 0.), -1), key = keyShadow(q, -1);
  vec3 ground = mix(vec3(.80, .81, .83) * (.35 + .35 * key + .30 * open) * open, mix(vec3(.066, .069, .078), vec3(.012), uInk) * open * (.4 + .6 * key), max(uDusk, uInk));
  return mix(ground, room(d), smoothstep(14., 45., length(q - p)));
}
vec3 steel(vec3 p, vec3 n, vec3 v, vec3 tint, float brush, int self) {
  vec3 r = reflect(-v, n), t = normalize(cross(n, vec3(.3, 1., .2)));
  vec3 c = seen(p, r, self) * .6 + room(normalize(r + t * .09)) * .2 + room(normalize(r - t * .09)) * .2;
  float edge = pow(1. - max(dot(n, v), 0.), 5.);
  return c * mix(tint, vec3(1.), edge * .7) * brush * mix(.72, 1., openness(p, n, self));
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

// Two dents, in the ball's own space with the damage around +Z.
const vec4 DENT[2] = vec4[2](vec4(-.22, .26, 1.40, .72), vec4(.50, -.36, 1.26, .55));
float dent(vec3 p, int k) { return length(p - DENT[k].xyz * (1. + (1. - min(vRed, 1.)) * .3)) - DENT[k].w; }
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
  vec3 n = normalize(hit), tint = vec3(.80, .81, .835), body = vec3(0.);
  vec4 qi = vec4(-vQ.xyz, vQ.w);
  vec3 p = spin(qi, hit);
  // Faint turning marks, so a rolling ball can be seen to roll. They fade out before they are finer than a pixel.
  float lines = sin(p.y * 74.) * .5 + sin(p.y * 171. + 1.3) * .5;
  float brush = 1. + .028 * lines * clamp(1.6 - px * 90., 0., 1.);
  if (vRed > 0.) {
    vec3 r = spin(qi, rd);
    float wipe = smoothstep(-.25, .25, min(vRed, 1.) * 3.7 - .3 - acos(clamp(p.z, -1., 1.)));
    tint = mix(tint, vec3(1., .125, .045), wipe);
    body = vec3(.42, .026, .007) * wipe;
    float c = crack(normalize(p), px);
    // A dent is the far side of a round hollow, so its reflections turn upside down.
    for (int pass = 0; pass < 2; pass++) for (int k = 0; k < 2; k++) {
      float d = dent(p, k);
      if (d >= -.0005) continue;
      vec3 m = DENT[k].xyz * (1. + (1. - min(vRed, 1.)) * .3), o = p - m;
      float b2 = dot(o, r), t = -b2 + sqrt(max(b2 * b2 - dot(o, o) + DENT[k].w * DENT[k].w, 0.));
      vec3 q = p + r * t;
      if (dot(q, q) > 1.0) continue;
      p = q; hit += rd * t;
      n = normalize(mix(n, spin(vQ, (m - q) / DENT[k].w), smoothstep(0., .05, 1. - length(q))));
      c = 0.;
    }
    tint *= 1. - .93 * c; body *= 1. - .93 * c;
  }
  vec3 w = hit + vC;
  vec3 col = steel(w, n, -rd, tint, brush, vI);
  if (vRed > 0.) col += light(w, n, -rd, body, 0., vI);
  return vec4(col, 1.) * cover;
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
  o = vec4(encode(light(vWorld, normalize(vN), normalize(uCam - vWorld), vec3(.42, .43, .45), 1., -1) + room(reflect(normalize(vWorld - uCam), normalize(vN))) * .34), 1.);
}`;
