/* Glass skin for the radial menu. State, motion and input stay in wheel.js; this file only paints.
   The backdrop is painted in code (scene, below). Blur and glass are the Glass Wheel's own, with its own proportions. */
window.WheelSkin = w => {
'use strict';
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { alpha:false, antialias:false, depth:false, stencil:false });
if (!gl) { location.replace('index.html'); return null; }      // no WebGL 2: the soft version runs anywhere

/* ---------- shaders ---------- */
const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uBg;
uniform vec4 uCover;       // cover mapping of the backdrop: scale, and the screen point its middle sits on
uniform vec2 uDrift;
vec3 bgAt(vec2 s) {        // s: screen position 0..1 from the top left
  vec2 i = .5 + (s - uCover.zw) * uCover.xy + uDrift;
  return texture(uBg, vec2(i.x, 1. - i.y)).rgb;
}
out vec4 frag;`;

const SCENE = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes, uSpan;  // picture size in px, and how much of the scene it shows
out vec4 frag;
// q: 0,0 is the hub, y down
uint hash(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v.x; }
float rnd(ivec2 i) { return float(hash(uvec2(i + 32768))) / 4294967295.; }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 k = ivec2(i);
  return mix(mix(rnd(k), rnd(k + ivec2(1, 0)), f.x), mix(rnd(k + ivec2(0, 1)), rnd(k + ivec2(1, 1)), f.x), f.y) * 2. - 1.;
}
float spot(vec2 q, vec2 c, vec2 r, float turn) { q -= c; float s = sin(turn), k = cos(turn); q = vec2(q.x * k + q.y * s, q.y * k - q.x * s) / r; return exp(-dot(q, q)); }
vec3 hex(int c) { return vec3(float(c >> 16 & 255), float(c >> 8 & 255), float(c & 255)) / 255.; }

vec3 scene(vec2 q) {
  vec2 w = q + .060 * vec2(noise(q * 1.5 + 3.1), noise(q * 1.5 + 9.4)) + .014 * vec2(noise(q * 4.3 + 1.7), noise(q * 4.3 + 6.2));
  w += .20 * vec2(noise(q * .75 + 21.), noise(q * .75 + 33.)) * smoothstep(.55, 1.5, length(q));       // looser the further out
  // the lower half turns round the hub: radius and angle (0 right, 1.57 down, 3.14 left), wound into a loose spiral
  vec2 h = w - vec2(.02, -.06); float r = length(h), a = atan(h.y, h.x); if (a < -1.57) a += 6.2832;
  float o = log(r + .12) * 2.6, sweep = noise(vec2(o - 1.0 * a, a * .8 + 2.)), grain = noise(vec2(o * 2.7 - 2.1 * a, a * 1.1)) * smoothstep(1.25, .7, r), v = r + .10 * (a - 1.5) + .06 * sweep;

  // mist: grey-lilac above, milk in the middle
  vec3 c = mix(hex(0xb3bdc9), hex(0xdae3ed), smoothstep(-1.05, .22, w.y + .12 * w.x));
  c = mix(c, hex(0xcdd6e1), .8 * smoothstep(.35, 1.0, w.x) * smoothstep(.25, -.2, w.y));
  c *= 1. + .035 * noise(vec2(dot(q, vec2(.64, .77)) * 4., dot(q, vec2(.77, -.64)) * .8)) * smoothstep(.3, -.3, q.y);
  // water: blue gathering on the right, a pale crescent, deeper blue beyond it
  float down = smoothstep(.02, .34, w.y - .06 * w.x);
  c = mix(c, hex(0x9db8cb), .95 * down * smoothstep(2.75, 1.55, a) * smoothstep(.10, .42, v));
  c = mix(c, hex(0x87a9bf), .75 * down * smoothstep(2.0, .9, a) * smoothstep(.34, .60, v) * smoothstep(1.02, .72, v));
  c = mix(c, hex(0xc4d2e0), .75 * down * smoothstep(.72, .88, v) * smoothstep(1.16, .96, v) * smoothstep(.55, 1.35, a));
  c = mix(c, hex(0x5f7f98), .92 * smoothstep(.80, 1.62, v + .16 * smoothstep(1.2, .3, a)) * smoothstep(1.75, .55, a) * smoothstep(-.25, .42, w.y));
  c = mix(c, hex(0x8fb3cc), .90 * smoothstep(1.06, 1.32, v) * smoothstep(1.55, 2.0, a) * smoothstep(.40, .75, w.y));
  c = mix(c, hex(0x7ba3c0), .60 * smoothstep(1.30, 1.90, v) * smoothstep(1.6, 2.2, a) * smoothstep(.45, .95, w.y));
  c *= 1. + (.050 * sweep + .018 * grain) * down * smoothstep(.25, .7, r);

  // one broad arm of shade winds into the hub: a clear, lit edge inside, a long soft fall outside
  float wind = log(r + .10) * 1.05 - (a - 1.57) * .42 + .30, arm = wind - floor((wind + 1.32) / 2.6389) * 2.6389;
  float shade = smoothstep(-.64, -.28, arm) * smoothstep(1.05, .02, arm) * smoothstep(1.55, .50, r) * smoothstep(.05, .30, r);
  c = mix(c, mix(hex(0x23394f), hex(0x7192ae), smoothstep(-.30, .72, arm)), .94 * shade);
  c = mix(c, hex(0xe8eff6), .62 * smoothstep(-1.02, -.64, arm) * smoothstep(-.42, -.64, arm) * smoothstep(1.7, .7, r) * smoothstep(.26, .52, r));
  // the water is deeper under the dial, so that white lettering holds; shade it, don't flatten it
  c *= mix(vec3(1.), vec3(.545, .665, .770), exp(-pow(length(w - vec2(0., .01)) / .86, 5.)));
  c = mix(c, hex(0x2f4960), .45 * spot(w, vec2(-.03, .02), vec2(.32, .25), -.1));
  return c;
}
void main() {
  vec2 v = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  frag = vec4(scene((v - .5) * uSpan) + (dither - .5) / 255., 1.);
}`;

const COVER = HEAD + `
uniform vec2 uRes;
void main() { frag = vec4(bgAt(vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uRes.y)), 1.); }`;

const BLUR = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uDir, uRes;   // one texel along the axis; buffer size
out vec4 frag;
void main() {
  vec2 v = gl_FragCoord.xy / uRes;
  vec3 c = texture(uTex, v).rgb * .2270270;
  c += texture(uTex, v + uDir * 1.3846154).rgb * .3162162;
  c += texture(uTex, v - uDir * 1.3846154).rgb * .3162162;
  c += texture(uTex, v + uDir * 3.2307692).rgb * .0702703;
  c += texture(uTex, v - uDir * 3.2307692).rgb * .0702703;
  frag = vec4(c, 1.);
}`;

const MAIN = HEAD + `
const int N = ${w.N};
const float PI = 3.14159265, TAU = 6.28318531, GAP = ${w.GAP.toFixed(1)}, SUB_T = ${w.SUB_T.toFixed(1)};
uniform sampler2D uBlur, uInk;
uniform vec2 uSize;        // CSS px
uniform float uDpr;
uniform vec3 uMap;         // wheel centre in CSS px, CSS px per stage unit
uniform vec4 uCore;        // pill half length, pill radius, 0 pill .. 1 open dish, how lit
uniform vec4 uRing;        // opacity, key length, direction of the bulge, bulge
uniform float uB[N + 1];   // boundaries between keys
uniform vec4 uKey[N];      // stands proud, outer keys out, lit arc
uniform vec2 uOut[N];      // lit arc on the outer keys
uniform vec3 uSpark;       // the point of light between hub and lit key: where, how bright

vec3 blurAt(vec2 p) { vec2 s = p / uSize; return texture(uBlur, vec2(s.x, 1. - s.y)).rgb; }
float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }

/* shapes, in stage units, as distance to the edge; the 5, 8 and 11 are those of rCore and rOut in wheel.js */
float wrapPi(float a) { return a - TAU * floor((a + PI) / TAU); }
float ang(vec2 q) { return atan(q.x, abs(q.y) < 1e-4 ? 1e-4 : -q.y); }   // clockwise from 12 o'clock; Metal's atan breaks on an exact zero
vec2 dir(float a) { return vec2(sin(a), -cos(a)); }
float capsule(vec2 q) { return length(vec2(max(abs(q.x) - uCore.x, 0.), q.y)) - uCore.y; }
float bulge(vec2 q) { return uRing.w * (1. - smoothstep(24., 84., degrees(abs(wrapPi(ang(q) - uRing.z))))); }
float core(vec2 q) { return capsule(q) - 8. * bulge(q); }
struct Key { float a0, a1, r0, r1, k; };                   // angles, distance from the pill, corner
float key(vec2 q, Key s) {
  float c = capsule(q), b = bulge(q);
  float d = smax(GAP * .5 - dot(q, vec2(cos(s.a0), sin(s.a0))), GAP * .5 + dot(q, vec2(cos(s.a1), sin(s.a1))), s.k);
  d = smax(d, s.r0 + (s.r0 > GAP + .5 ? 5. : 8.) * b - c, s.k * .85);
  return max(smax(d, c - s.r1 - 5. * b, s.k), -dot(q, dir(.5 * (s.a0 + s.a1))));      // nothing on the far side of the hub
}
Key cut(float a0, float a1, float r0, float r1, float k) {  // small keys get small corners, so they start out as beads
  return Key(a0, a1, r0, r1, max(min(k, 1.1 * min((a1 - a0) * (uCore.y + .5 * (r0 + r1)) - GAP, r1 - r0)), .5));
}
Key inner(int i) { return cut(uB[i], uB[i + 1], GAP, GAP + uRing.y + 11. * uKey[i].x, 20.); }
Key outer(int i, float f0, float f1) {
  float o = uKey[i].y, r = GAP + uRing.y + 11. * uKey[i].x + GAP * min(1., o * 2.);
  return cut(mix(uB[i], uB[i + 1], f0), mix(uB[i], uB[i + 1], f1), r, r + SUB_T * o, 18.);
}

/* Glass Wheel's glass, unchanged: a thick pane with a rounded edge. Clear in the middle; the depth comes from
   refraction and scatter at the rim, never from a lit side and a shaded side. All lengths in CSS px.
   k: rim width, refraction, reach of the milky edge */
vec3 glass(vec2 p, vec2 ctr, float d, vec2 g, float t, vec3 k) {
  float D = max(-d, 0.);
  float u = 1. - clamp(D / k.x, 0., 1.);
  vec2 bend = -g * u * u * (3. - 2. * u);
  vec2 sp = ctr + (p - ctr) * 1.2 + bend * k.y, cd = bend * 5.;
  vec3 c = vec3(blurAt(sp + cd).r, blurAt(sp).g, blurAt(sp - cd).b);
  float band = exp(-.5 * D * D / (k.z * k.z));
  c = mix(c, vec3(1.), .015 + .03 * t + band * mix(.03, .55, t));
  c *= mix(vec3(.985, .99, 1.), vec3(1.), t);
  c += exp(-abs(d + .5) / .45) * (.055 + .02 * t);
  return c;
}
// its proportions, from a petal .29 of the wheel's width deep, for a key this deep
vec3 rim(float depth) { return depth * vec3(.29, .517, .13); }

// how much of the lit arc covers this angle; its ends soften while they cross a key and firm up as they dock
float litAt(float th, float r, float a, float b, vec2 h) {
  if (h.y <= h.x || h.x > b || h.y < a) return 0.;
  float s = 26. / r;
  float w0 = clamp(min(h.x - a, b - h.x), 1e-4, s), w1 = clamp(min(b - h.y, h.y - a), 1e-4, s);
  return smoothstep(-w0, w0, th - h.x) * smoothstep(-w1, w1, h.y - th);
}
float turn(float th) { return uB[0] + mod(th - uB[0], TAU); }
float halo(vec2 q, Key s, vec2 arc, float reach) {         // glow round the lit part of a key, by distance to that part
  float lo = max(arc.x, s.a0), hi = min(arc.y, s.a1);
  if (arc.y <= arc.x || hi <= lo) return 0.;
  float r = length(q), past = max(abs(wrapPi(ang(q) - .5 * (lo + hi))) - .5 * (hi - lo), 0.) * r;
  return smoothstep(0., 14., (hi - lo) * r) * (1. - smoothstep(0., reach, length(vec2(max(key(q, s), 0.), past))));
}
// how deep a key is right now, so that thin ones on their way in get a thin rim
float depth(Key s, float full) { return clamp(min(s.r1 - s.r0, (s.a1 - s.a0) * (uCore.y + .5 * (s.r0 + s.r1)) - GAP), 2., full); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr, q = (p - uMap.xy) / uMap.z;
  float S = uMap.z, U = 155. * S / .42;                     // U: the Glass Wheel's width, for a wheel of this radius
  bool near = dot(q, q) < 280. * 280., ring = near && uRing.x > 0.;
  vec3 col = mix(bgAt(p / uSize), blurAt(p), .15);

  if (near) {                                               // faint shadow down to the right, faint glow round what is lit
    vec2 qs = q - vec2(.4, 1.) * U * .018 / S;
    float soft = U * .04, reach = U * .05;
    float sh = 1. - smoothstep(-soft, soft, core(qs) * S), glow = uCore.w * (1. - smoothstep(0., reach, core(q) * S));
    if (ring) for (int i = 0; i < N; i++) {
      Key s = inner(i);
      sh = max(sh, uRing.x * (1. - smoothstep(-soft, soft, key(qs, s) * S)));
      glow = max(glow, uRing.x * halo(q, s, uKey[i].zw, reach / S));
      if (uKey[i].y > .07) {
        s = outer(i, 0., 1.);
        sh = max(sh, uRing.x * (1. - smoothstep(-soft, soft, key(qs, s) * S)));
        glow = max(glow, uRing.x * halo(q, s, uOut[i], reach / S));
      }
    }
    col *= 1. - .08 * sh;
    col += glow * .08;
  }

  vec2 e = vec2(.6 / S, 0.);
  float lit = 0., onKey = 0., pane = 0.;                    // how lit this spot is, whether its lettering is a key's, whether it is glass at all
  if (ring) {
    float th = turn(ang(q));
    int i = -1;
    for (int k = 0; k < N; k++) if (th >= uB[k] && th < uB[k + 1]) i = k;
    if (i >= 0) {
      Key s = inner(i);
      vec2 arc = uKey[i].zw;
      bool far = uKey[i].y > .07 && capsule(q) - 5. * bulge(q) > s.r1 + 1.;
      if (far) { float j = min(floor((th - uB[i]) / (uB[i + 1] - uB[i]) * 3.), 2.); s = outer(i, j / 3., (j + 1.) / 3.); arc = uOut[i]; }
      float d = key(q, s) * S;
      if (d < 1.) {
        vec2 g = vec2(key(q + e.xy, s) - key(q - e.xy, s), key(q + e.yx, s) - key(q - e.yx, s));
        g /= max(length(g), 1e-4);
        float t = litAt(th, length(q), s.a0, s.a1, arc) * (far ? 1. : mix(1., .7, uKey[i].y));
        vec2 ctr = uMap.xy + S * dir(.5 * (s.a0 + s.a1)) * (uCore.y + .5 * (s.r0 + s.r1));
        float a = (1. - smoothstep(-.75, .75, d)) * uRing.x;
        col = mix(col, glass(p, ctr, d, g, t, rim(S * depth(s, far ? SUB_T : 61.))), a); lit = t * a; onKey = uRing.x; pane = a;
      }
    }
  }
  float d = near ? core(q) * S : 1.;
  if (d < 1.) {
    vec2 g = vec2(core(q + e.xy) - core(q - e.xy), core(q + e.yx) - core(q - e.yx));
    g /= max(length(g), 1e-4);
    float a = 1. - smoothstep(-.75, .75, d);
    col = mix(col, glass(p, uMap.xy, d, g, uCore.w, rim(S * mix(56., 107., uCore.z))), a); lit = mix(lit, uCore.w, a); onKey = mix(onKey, 0., a); pane = max(pane, a);
  }

  if (uSpark.z > 0.) {                                      // a small sun; its light spills over glass and picture alike
    float l = length(q - uSpark.xy);
    col = 1. - (1. - col) * (1. - vec3(.93, .97, 1.) * uSpark.z * min(1., .85 * exp(-l / 7.5) + .42 * exp(-l * l / 1300.)));
    col = mix(col, vec3(1.), uSpark.z * (1. - smoothstep(4.4, 6.8, l)));
  }
  vec2 uv = q / 520. + .5;
  if (max(abs(uv.x - .5), abs(uv.y - .5)) < .5) {           // lettering, with the same soft blue-grey shadow
    float z = log2(S * uDpr), dim = textureLod(uInk, uv - vec2(0., 1. / 520.), z + 2.4).r * mix(.6, .8, lit) + textureLod(uInk, uv, z + .9).r * .3;
    col = mix(col, vec3(.157, .220, .329), min(1., dim) * pane);
    vec4 tone = mix(vec4(.92, .96, .985, .96), vec4(1.), max(lit, 1. - onKey));     // resting keys whisper in ice, the lit one is white
    tone = mix(mix(tone, vec4(.30, .41, .52, .62), smoothstep(.60, .70, dot(col, vec3(.3, .59, .11)))), tone, pane);          // ticks turn slate on pale ground
    col = mix(col, tone.rgb, textureLod(uInk, uv, 0.).r * tone.a);
  }
  // the gradients are smooth enough to band in 8 bits; about one level of dither breaks that up
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  frag = vec4(col + (dither - .5) * 2. / 255., 1.);
}`;

/* ---------- setup ---------- */
const compile = (type, src) => {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
};
const program = frag => {
  const p = gl.createProgram(), u = {};
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
};
const texture = (unit, min = gl.LINEAR) => {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
};
const P = { scene:program(SCENE), cover:program(COVER), blur:program(BLUR), main:program(MAIN) };
gl.bindVertexArray(gl.createVertexArray());
const BG = 0, INK = 1, FROST = 2;                           // texture units
const bg = { tex:texture(BG), fb:gl.createFramebuffer() }; texture(INK, gl.LINEAR_MIPMAP_LINEAR);
const frost = [0, 1].map(() => ({ tex:texture(FROST), fb:gl.createFramebuffer() }));
// the typeface arrives when the network allows, and repaints
let FACE = w.FONT;
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400&display=swap';
new Promise(done => { css.onload = css.onerror = done; setTimeout(done, 3000); document.head.append(css); })
  .then(() => Promise.all(['300 48px Outfit', '400 16px Outfit'].map(f => document.fonts.load(f))))
  .then(sets => { if (sets.every(s => s.length)) { FACE = `Outfit,${w.FONT}`; w.wake(); } })
  .finally(() => { canvas.dataset.ready = ''; });                          // for frame-by-frame rendering

/* ---------- icons: fine lines, same gestures as the solid set. White is ink, black cuts it away ---------- */
const { S, ITEMS, N, D, PILL_H, GAP, SUB_T, THICK, clamp, lerp, smooth, px, py, g, cv, trigger } = w;
const { grow, sweep, pillW, press, lift, bounds, hi, shi, bumpC, bumpA, act, lab, subA, ext, roll, since } = w;
const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const box = (x, y, bw, h, r) => { g.beginPath(); g.roundRect(x, y, bw, h, r); };
const dot = (x, y, r) => { if (r > .02) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
const over = () => { g.fillStyle = '#000'; g.fill(); g.fillStyle = '#fff'; g.stroke(); };        // hides what is behind it
const part = (a, i, n) => clamp(a * (1 + .35 * (n - 1)) - .35 * i);
const ICON = {
  mail(a) {
    box(-9.2, -6.6, 18.4, 13.8, 2.6); g.stroke(); line(-8.5, -5.4, 0, lerp(1.6, -11.6, a), 8.5, -5.4);
    const l = clamp(a * 2 - 1); if (l > 0) { line(-4.6, -1.2, -4.6 + 9.2 * l, -1.2); line(-4.6, 2.4, -4.6 + 5.4 * l, 2.4); }
  },
  cal(a) {
    box(-8.6, -7, 17.2, 16, 3); g.stroke(); line(-8.6, -2.3, 8.6, -2.3); line(-4, -9.4, -4, -5); line(4, -9.4, 4, -5);
    for (let i = 0; i < 6; i++) dot(-4.3 + (i % 3) * 4.3, 1.5 + (i / 3 | 0) * 3.9, 1.05 * (i ? part(a, i - 1, 5) : 1));
  },
  task(a) {
    box(-8.6, -8.6, 17.2, 17.2, lerp(4.4, 8.6, Math.sin(Math.PI * clamp(a)) * .9)); g.stroke();
    const p = a < .4 ? 1 - a / .4 : (a - .4) / .6, k = .34; if (p < .02) return;             // unticks, then ticks again
    p < k ? line(-3.9, .4, -3.9 + 2.8 * p / k, .4 + 2.8 * p / k) : line(-3.9, .4, -1.1, 3.2, -1.1 + 5.2 * (p - k) / (1 - k), 3.2 - 6.2 * (p - k) / (1 - k));
  },
  note(a) {
    box(-7, -9, 14, 18, 3); g.stroke();
    [7.2, 7.2, 4.2].forEach((l, i) => { const p = a < .35 ? 1 - a / .35 : part((a - .35) / .65, i, 3); if (p > .03) line(-3.6, -4.2 + i * 4.2, -3.6 + l * p, -4.2 + i * 4.2); });
  },
  file(a) {
    g.beginPath(); g.moveTo(-9, 6); g.lineTo(-9, -5.8); g.quadraticCurveTo(-9, -7.8, -7, -7.8); g.lineTo(-3.2, -7.8); g.lineTo(-.8, -5.4); g.lineTo(6.4, -5.4); g.quadraticCurveTo(8.4, -5.4, 8.4, -3.4); g.lineTo(8.4, 6); g.stroke();
    if (a > .02) { box(-5.6, -4.4 - 5.4 * a, 11.6, 10, 1.6); over(); }
    const k = 2.8 * a, y = -2.2 + 2.2 * a;
    g.beginPath(); g.moveTo(-9 + k, y); g.lineTo(8.4 + k * .5, y); g.quadraticCurveTo(10 + k * .4, y, 9.6 + k * .3, y + 1.6); g.lineTo(8.5, 6.4); g.quadraticCurveTo(8, 8.2, 6.2, 8.2); g.lineTo(-7.2, 8.2); g.quadraticCurveTo(-9.4, 8.2, -9, 6); g.closePath(); over();
  },
  people(a, t) {
    const head = (x, y, s) => { g.beginPath(); g.arc(x, y - 4.8 * s, 3.6 * s, 0, 7); }, body = (x, y, s) => { g.beginPath(); g.moveTo(x - 6.6 * s, y + 7 * s); g.quadraticCurveTo(x - 6.6 * s, y + 1 * s, x, y + 1 * s); g.quadraticCurveTo(x + 6.6 * s, y + 1 * s, x + 6.6 * s, y + 7 * s); g.closePath(); };
    const nod = a * Math.sin(t * 5) * Math.exp(-t * 1.2) * .8, lw = g.lineWidth;
    for (const f of [head, body]) { f(4.6 + 1.1 * a, .2 - nod, .88); g.stroke(); }
    for (const f of [head, body]) { f(-3.2 - 1.1 * a, .9 + nod, 1); g.strokeStyle = '#000'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = lw; over(); }
  },
  focus(a, t) {
    g.beginPath(); g.arc(0, 1.2, 8, 0, 7); g.stroke(); line(-2.2, -10.2, 2.2, -10.2);
    const f = lerp(.25, 1 - (Math.max(0, t - .5) / 9) % 1, clamp(a)), h = -Math.PI / 2 + Math.PI * 2 * f;                  // fills up, then counts down
    g.beginPath(); g.moveTo(0, 1.2); g.lineTo(0, -3.6); g.arc(0, 1.2, 4.8, -Math.PI / 2, h); g.closePath(); g.stroke();
  },
  search(a, t) {
    g.beginPath(); g.arc(-1.6, -1.6, 7, 0, 7); g.stroke(); line(3.5, 3.5, 8.8, 8.8);
    dot(-1.6 + 2.2 * a * Math.sin(t * 2.6), -1.6 + 1.6 * a * Math.sin(t * 5.2), 1.2 + .4 * a);
  },
};
function icon(i, x, y, scale, a, t, weight) {
  g.save(); g.translate(x, y); g.scale(scale, scale); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = weight;
  ICON[ITEMS[i].icon](a, t); g.restore();
}

/* ---------- lettering ---------- */
function ticks(alpha) {
  const s = sweep.x; g.lineCap = 'round'; g.strokeStyle = '#fff';
  const paint = (th, k, i) => {
    const r = w.rOut(th, i) + 8 + subA[i].x * (SUB_T + GAP + 2), len = k ? 3.6 : 7, lit = lab[i].x > .3 && w.overlap(hi, th - .1, th + .1);
    g.globalAlpha = alpha * (lit ? 1 : k ? .5 : .85); g.lineWidth = k ? 1 : 1.3;
    g.beginPath(); g.moveTo(px(th, r), py(th, r)); g.lineTo(px(th, r + len), py(th, r + len)); g.stroke();
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < 9; k++) paint(lerp(bounds[i].x, bounds[i + 1].x, k / 9) * s, k, i);
  if (s < .997) paint(bounds[N].x * s, 0, N - 1);
}
function ringInk(alpha) {
  const p = grow.x, s = sweep.x; ticks(alpha * smooth(.1, .45, s));
  for (let i = 0; i < N; i++) {
    const a = bounds[i].x * s, b = bounds[i + 1].x * s, mid = (a + b) / 2, dir = w.flipped(i) ? -1 : 1, name = ITEMS[i].name, l = lab[i].x;
    const ia = smooth(20, 36, (b - a) * D * w.rOut(mid)) * smooth(.3, .6, p), font = `400 16.5px ${FACE}`;
    const r = (w.rIn(mid) + w.rOut(mid, i)) / 2, at = mid - dir * (w.advance(name, font).w + 11) / 2 / r / D * l;
    const size = lerp(.75, 1, ia), x = px(at, r), y = py(at, r);
    if (l < .98) { g.globalAlpha = alpha * ia * (1 - l); icon(i, x, y, size, clamp(act[i].x), since[i], 1.1); }
    if (l > .02) { g.globalAlpha = alpha * ia * l; w.icon(i, x, y, size, '#fff', '#000', clamp(act[i].x), since[i]); }           // the lit one fills in
    g.globalAlpha = alpha * ia;
    w.arcText(name, font, 16.5, at + dir * 21 / r / D, r, dir, l, '#fff');
    const o = subA[i].x; if (o < .07) continue;
    for (let j = 0; j < 3; j++) {
      const m = lerp(a, b, (j + .5) / 3), ro = w.rOut(m, i) + GAP * Math.min(1, o * 2) + SUB_T * o / 2, f = `400 15px ${FACE}`, t = ITEMS[i].subs[j][0];
      g.globalAlpha = alpha; w.arcText(t, f, 15, m - dir * w.advance(t, f).w / 2 / ro / D, ro, dir, smooth(.35, .95, o), '#fff');
    }
  }
}
function coreInk() {
  if (document.activeElement === trigger && S.kbd && !S.open) {
    const h = PILL_H + 12, l = pillW.x + 12; g.globalAlpha = 1 - clamp(grow.x * 3); g.strokeStyle = '#fff'; g.lineWidth = 1.8;
    g.beginPath(); g.roundRect(-l / 2, -h / 2, l, h, h / 2); g.stroke();
  }
  g.save(); g.clip(w.corePath()); g.fillStyle = '#fff';
  const type = (t, x, y, size, weight, alpha = 1) => { const was = g.globalAlpha; g.globalAlpha *= alpha; g.font = `${weight} ${size}px ${FACE}`; g.fillText(t, x, y); g.globalAlpha = was; };
  for (const p of w.panels()) {
    const d = p.slot - roll.x; if (Math.abs(d) > 1.25) continue;
    g.save(); g.globalAlpha = 1 - smooth(.66, .9, Math.abs(d)); g.translate(0, 240); g.rotate(d * 40 * D); g.translate(0, -240); g.textAlign = 'center';
    if (p.kind === 'ask') type('Where to?', 0, 7.5, 23, 300);
    else if (p.kind === 'read') { type(p.big, 0, 8, 52, 300); type(p.small, 0, 37, 14.5, 400, .88); }
    else {
      const l = w.widthFor(p.item), L = -l / 2, x = l / 2 - 76, was = g.globalAlpha;
      icon(p.item, L + 30, 0, .94, 0, 0, 1.35);
      g.textAlign = 'left'; type(ITEMS[p.item].name, L + 51, 6, 17.5, 400);
      g.beginPath(); g.roundRect(x + .5, -13.5, 58, 27, 13.5); g.globalAlpha = was * .5; g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); g.globalAlpha = was;
      g.textAlign = 'center'; type('Space', x + 29.5, 4.7, 13.5, 400, .92);
    }
    g.restore();
  }
  g.restore();
}

/* ---------- frame ---------- */
let stale = true, V = {};
const note = document.getElementById('status');
addEventListener('resize', () => { stale = true; });
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
function measure() {
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1, fit = +cv.parentNode.style.getPropertyValue('--fit') || 1, size = 520 * dpr * fit;
  const z = size / r.width;                                             // = dpr, or dpr x zoom where the box is reported before zoom
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  const d = Math.abs(size - cv.width) < 1 ? cv.width : size;            // lock ink pixels to screen pixels when they match
  V = { W:canvas.width / dpr, H:canvas.height / dpr, dpr, x:(Math.round(r.left * z) + d / 2) / dpr, y:(Math.round(r.top * z) + d / 2) / dpr, s:d / 520 / dpr };
  // the Glass Wheel blurs at a fifth of its size; these keys are shallower than its petals, so the grain is finer to match
  const cell = 3.2 * V.s; V.bw = Math.ceil(V.W / cell); V.bh = Math.ceil(V.H / cell);
  gl.activeTexture(gl.TEXTURE0 + FROST);
  for (const f of frost) {
    gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, V.bw, V.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0);
  }
  // paint the backdrop once for this window, a little larger than it, so that it can drift
  const k = Math.min(1, 1600 / V.W), bw = Math.ceil(V.W * k), bh = Math.ceil(V.H * k);
  gl.activeTexture(gl.TEXTURE0 + BG); gl.bindTexture(gl.TEXTURE_2D, bg.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, bg.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bg.tex, 0);
  gl.viewport(0, 0, bw, bh); gl.useProgram(P.scene.p); gl.uniform2f(P.scene.u.uRes, bw, bh);
  const unit = Math.max(290 * V.s, V.H / 2.5) * ZOOM;                   // on tall screens the picture grows with the height
  gl.uniform2f(P.scene.u.uSpan, V.W / unit, V.H / unit); tri();
  // the line below the dial takes slate or white, whichever reads on the spot it lands on
  const b = note.getBoundingClientRect(), n = 24, spot = new Uint8Array(n * n * 4), at = (v, c, size) => (.5 + (v * z / dpr - c) / size * ZOOM);
  gl.readPixels(at(b.left + b.width / 2, V.x, V.W) * bw - n / 2, (1 - at(b.top + b.height / 2, V.y, V.H)) * bh - n / 2, n, n, gl.RGBA, gl.UNSIGNED_BYTE, spot);
  let light = 0; for (let i = 0; i < spot.length; i += 4) light += .3 * spot[i] + .59 * spot[i + 1] + .11 * spot[i + 2];
  const pale = light / (n * n) > 128; note.style.color = pale ? 'rgb(38 58 79)' : '#fff'; note.style.textShadow = pale ? 'none' : '0 1px 10px rgb(20 36 52 / .5)';
  stale = false;
}
const ZOOM = .90, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
function framing(u, t) {                                               // the picture is hung on the hub and drifts a little
  const z = ZOOM * (1 - .008 * (1 + Math.sin(t * .09)));
  gl.uniform1i(u.uBg, BG); gl.uniform4f(u.uCover, z, z, V.x / V.W, V.y / V.H);
  gl.uniform2f(u.uDrift, Math.sin(t * .07) * .006, Math.cos(t * .05) * .006);
}
// the lit arc in this key's own turn; empty when it is elsewhere
function arc(pair, m, s) {
  const h0 = Math.min(pair[0].x, pair[1].x), h1 = Math.max(pair[0].x, pair[1].x), k = 360 * Math.round((m - (h0 + h1) / 2) / 360);
  return h1 - h0 < .25 ? [1, 0] : [(h0 + k) * s * D, (h1 + k) * s * D];
}

return K => {
  if (stale) measure();
  const t = w.clock(), p = grow.x, s = sweep.x, alpha = smooth(.14, .42, p) * smooth(0, .12, s), open = clamp(smooth(0, .5, p));
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(K, 0, 0, K, 260 * K, 260 * K); g.textBaseline = 'alphabetic';
  if (alpha > 0) ringInk(alpha);
  g.globalAlpha = 1; coreInk();
  gl.activeTexture(gl.TEXTURE0 + INK); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

  // 1. the backdrop, small   2. three rounds of gaussian blur   3. backdrop, shadow, glass, lettering
  const [A, B] = frost;
  gl.viewport(0, 0, V.bw, V.bh); gl.activeTexture(gl.TEXTURE0 + FROST);
  gl.useProgram(P.cover.p); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); framing(P.cover.u, t); gl.uniform2f(P.cover.u.uRes, V.bw, V.bh); tri();
  gl.useProgram(P.blur.p); gl.uniform1i(P.blur.u.uTex, FROST); gl.uniform2f(P.blur.u.uRes, V.bw, V.bh);
  for (let i = 0; i < 3; i++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb); gl.bindTexture(gl.TEXTURE_2D, A.tex); gl.uniform2f(P.blur.u.uDir, 1 / V.bw, 0); tri();
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.bindTexture(gl.TEXTURE_2D, B.tex); gl.uniform2f(P.blur.u.uDir, 0, 1 / V.bh); tri();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.bindTexture(gl.TEXTURE_2D, A.tex);
  const u = P.main.u, r = lerp(PILL_H, 174, p) / 2 - press.x * .75, mids = ITEMS.map((_, i) => (bounds[i].x + bounds[i + 1].x) / 2);
  gl.useProgram(P.main.p); framing(u, t); gl.uniform1i(u.uBlur, FROST); gl.uniform1i(u.uInk, INK);
  gl.uniform2f(u.uSize, V.W, V.H); gl.uniform1f(u.uDpr, V.dpr); gl.uniform3f(u.uMap, V.x, V.y, V.s);
  gl.uniform4f(u.uCore, Math.max(0, pillW.x / 2 - press.x - r), r, open, lerp(.62 + .38 * lift.x, 0, open));
  gl.uniform4f(u.uRing, alpha, THICK * p, bumpC.x * D, bumpA.x);
  const at = bumpC.x, ro = w.rIn(at) - GAP / 2; gl.uniform3f(u.uSpark, px(at, ro), py(at, ro), alpha * smooth(.1, .9, bumpA.x));
  gl.uniform1fv(u.uB, bounds.map(b => b.x * s * D));
  gl.uniform4fv(u.uKey, ITEMS.flatMap((_, i) => [ext[i].x, subA[i].x, ...arc(hi, mids[i], s)]));
  gl.uniform2fv(u.uOut, ITEMS.flatMap((_, i) => arc(shi, mids[i], s)));
  tri();
};
};
