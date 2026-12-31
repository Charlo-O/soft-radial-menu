/* Interaction sounds, synthesised in the page: the two films' recipes (sfx.py, sfx-glass.py), played live.
   wheel.js reports what just happened through WheelSound(kind, item, pan); <html data-sound> picks the set. */
(() => {
'use strict';
const SR = 48000, TAU = Math.PI * 2;
const D5 = 587.33, E5 = 659.25, FS5 = 739.99, A5 = 880, B5 = 987.77;
const NOTE = [D5, E5, FS5, A5, B5, A5, FS5, E5];      // D pentatonic, up one side of the dial and down the other

/* ---------- synthesis: every voice is rendered once, then replayed ---------- */
function voice(render) {
  const made = new Map();
  return (...args) => {
    const key = args.join();
    if (!made.has(key)) { const x = norm(render(...args)), b = new AudioBuffer({ length:x.length, sampleRate:SR }); b.copyToChannel(x, 0); made.set(key, b); }
    return made.get(key);
  };
}
const fill = (d, f) => { const x = new Float32Array(Math.round(d * SR)); for (let i = 0; i < x.length; i++) x[i] = f(i / SR, i); return x; };
const noise = d => fill(d, () => Math.random() * 2 - 1);
function norm(x) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= m; return x; }
function soften(x, a) {                                // rounded attack, clean tail
  const n = Math.round(a * SR), m = Math.round(.004 * SR);
  for (let i = 0; i < n; i++) x[i] *= .5 - .5 * Math.cos(Math.PI * i / n);
  for (let i = 0; i < m; i++) x[x.length - 1 - i] *= i / m;
  return x;
}
function biquad(x, high, f, q) {
  const c = Math.cos(TAU * f / SR), al = Math.sin(TAU * f / SR) / 2 / q, a0 = 1 + al, b1 = (high ? -1 - c : 1 - c) / a0, b0 = Math.abs(b1) / 2, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * (v + x2) + b1 * x1 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
}
function band(x, lo, hi) {                             // 12 dB/oct below, 18 above
  biquad(x, true, lo, Math.SQRT1_2); biquad(x, false, hi, 1);
  const k = 1 - Math.exp(-TAU * hi / SR); let y = 0; for (let i = 0; i < x.length; i++) x[i] = y += k * (x[i] - y);
  return x;
}
const modes = (t, parts) => { let s = 0; for (const [f, a, k] of parts) s += a * Math.exp(-t / k) * Math.sin(TAU * f * t); return s; };
const puff = (d, k, lo, hi) => { const n = band(noise(d), lo, hi); return norm(n.map((v, i) => v * Math.exp(-i / SR / k))); };
const glide = f => { let ph = 0; return t => Math.sin(ph += TAU * f(t) / SR); };

/* soft: felted keys, a button, breath */
const detent = voice((f, bright) => {                  // one notch of the dial, with a hint of pitch
  const n = puff(.13, .0022, 1200, 5200 * bright), parts = [[f, .55, .026], [f * 2.76, .22 * bright, .01], [f * 5.4, .07 * bright, .005], [210, .5, .016]];
  return soften(fill(.13, (t, i) => modes(t, parts) + n[i] * .32), .0008);
});
const thock = voice((f, click) => {                    // button bottoming out
  const n = puff(.2, .003, 700, 3600), low = glide(t => f * (1 + .7 * Math.exp(-t / .012))), parts = [[f * 2.4, .34, .022], [f * 4.3, .2, .012], [f * 7.3, .1, .006]];
  return soften(fill(.2, (t, i) => low(t) * Math.exp(-t / .034) + modes(t, parts) + n[i] * click), .0012);
});
const bloop = voice((f0, f1, d) => {                   // outer keys sliding out or back
  const n = norm(band(noise(d), 900, 4200)), tone = glide(t => f0 + (f1 - f0) * (1 - Math.exp(-t / d / .28)));
  return soften(fill(d, (t, i) => (tone(t) + .18 * n[i]) * Math.sin(Math.PI * (t / d) ** .55) ** 1.5), .003);
});
const air = voice((d, rising, peak) => {               // breath of the ring opening or folding
  const n = noise(d), a = band(n.slice(), 250, 900), b = band(n, 900, 3200);
  return fill(d, (t, i) => { const k = t / d, w = rising ? k : 1 - k; return (a[i] * (1 - w * .6) + b[i] * w * .8) * (k < peak ? (k / peak) ** 1.6 : ((1 - k) / (1 - peak)) ** 2); });
});
const mallet = voice(f => soften(fill(.5, t => modes(t, [[f, 1, .11], [f * 2, .18, .06], [f * 3.93, .12, .022]])), .002));

/* glass: ratio, level, seconds to -60 dB */
const RING = [[1, 1, .62], [1.007, .28, .44], [2.32, .26, .22], [4.25, .08, .1], [6.63, .03, .05]];
const MUTED = [[1, 1, .26], [2.32, .14, .09], [4.25, .03, .04]];
const CLICK = [[1, 1, .024], [1.71, .42, .016], [3.1, .16, .009]];
function strike(f, d, parts, body, contact) {
  const all = parts.map(([r, a, k]) => [f * r, a, k / 6.908]); if (body) all.push([f / 2, body, .1 / 6.908]);      // an octave down, gone at once: thickness
  const m = SR * .004; let lp = 0;
  return soften(fill(d, (t, i) => modes(t, all) + (i < m ? contact * (lp += .35 * (Math.random() * 2 - 1 - lp)) * (1 - i / m) : 0)), .0015);
}
const ring = voice(f => strike(f, .75, RING, .3, .14)), tap = voice(f => strike(f, .32, MUTED, .22, .1)), tick = voice(() => strike(2300, .05, CLICK, 0, .3));
const LOW = 493.88, HIGH = E5;

/* ---------- scores: [voice, seconds from now, dB, pan, pitch wobble] ---------- */
const unroll = k => { let a = 0, b = 2; for (let i = 0; i < 30; i++) { const t = (a + b) / 2; 1 - (1 + 12 * t) * Math.exp(-12 * t) < k ? a = t : b = t; } return a; };    // when the ring's spring has opened to k
const LAND = NOTE.map((_, i) => .03 + unroll((i + .6) / 8 * .97)), SIDE = NOTE.map((_, i) => Math.sin((i + .5) * Math.PI / 4) * .4);
const FOLD = [.05, .085, .112, .134, .152];
const SETS = {
  soft: {
    level:1.4, room:.141, tail:() => { const x = band(noise(.32), 300, 3800); return x.map((v, i) => v * Math.exp(-i / SR / .055) * Math.min(1, i / SR / .006)); },
    open:() => [[thock(128, .3), 0, -7], [air(.55, true, .28), .02, -25], ...NOTE.map((f, i) => [detent(f * 1.5, .7), LAND[i], -23 + i * .35, SIDE[i], .015])],
    first:(i, p) => [[detent(NOTE[i], 1), 0, -13.5, p, .015], [thock(170, .1), 0, -20, p]],
    item:(i, p) => [[detent(NOTE[i], 1), 0, -13.5, p, .015]],
    sub:(i, p) => [[detent(NOTE[i] * 1.5, 1.15), 0, -14, p, .015]],
    subopen:(i, p) => [[bloop(330, 640, .12), 0, -19.5, p], [detent(NOTE[i] * 1.5, 1.15), .012, -17.5, p, .015]],
    subclose:(i, p) => [[bloop(560, 300, .1), 0, -22, p]],
    home:(i, p) => [[bloop(420, 250, .11), 0, -21, p], [thock(150, .1), 0, -20, p]],
    pick:i => [[detent(NOTE[i] * 1.5, 1.2), 0, -12.5], [mallet(NOTE[i] / 2), .012, -17], [mallet(NOTE[i] * .75), .095, -18], ...SETS.soft.drop()],      // a small rising fifth, then the ring folds
    drop:() => [[air(.3, false, .35), .02, -25], ...FOLD.map((at, i) => [detent(NOTE[6 - i] * 1.5, .6), at, -26, .3 - i * .08, .015]), [thock(118, .16), .3, -11.5]],
  },
  glass: {
    level:1.26, room:.16, tail:() => { let lp = 0; return noise(.55).map((v, i, x) => (lp += .25 * (v - lp)) * .001 ** (i / x.length)); },
    open:() => [[tap(LOW), 0, -9], ...LAND.map((at, i) => [tick(), at, -25 + i * .4, SIDE[i], .04])],
    first:(i, p) => SETS.glass.item(i, p),
    item:(i, p) => [[ring(NOTE[i]), 0, -12, p]],
    sub:(i, p) => [[tap(NOTE[i] * 1.5), 0, -13.5, p]],
    subopen:(i, p) => [[tap(NOTE[i] * 1.5), 0, -13.5, p], ...[0, 1, 2].map(k => [tick(), .03 + k * .035, -25, p, .04])],
    subclose:(i, p) => [[tap(NOTE[i] * .75), 0, -18, p]],
    home:(i, p) => [[tap(LOW), 0, -16, p]],
    pick:() => [[tap(LOW), 0, -11], [ring(HIGH), .065, -12], ...FOLD.map((at, i) => [tick(), at, -27, .3 - i * .08, .04])],
    drop:() => [[tap(LOW), 0, -15], ...FOLD.map((at, i) => [tick(), at, -27, .3 - i * .08, .04])],
  },
};
const set = SETS[document.documentElement.dataset.sound], FRAMES = new Set(['open', 'pick', 'drop']);
// render everything while the page is idle, so the first touch has nothing to wait for
(window.requestIdleCallback || setTimeout)(() => { for (const kind in set) if (typeof set[kind] === 'function' && kind !== 'tail') NOTE.forEach((_, i) => set[kind](i, 0)); });

/* ---------- playback ---------- */
const button = document.getElementById('sound'), KEY = 'radial-menu-sound';
let on = true, ctx = null, master, late = null, last = -1, ahead = [];
try { on = localStorage.getItem(KEY) !== 'off'; } catch {}

function start() {                                     // browsers only let sound begin inside a click, a key press or the end of a touch
  if (!on) return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC({ latencyHint:'interactive' }); master = ctx.createGain(); master.gain.value = set.level; master.connect(ctx.destination);
    const ir = ctx.createBuffer(2, set.tail().length, ctx.sampleRate), room = ctx.createConvolver(), wet = ctx.createGain();       // a very small room, so the pieces share one space
    for (const c of [0, 1]) { const x = set.tail(); let e = 0; for (const v of x) e += v * v; ir.copyToChannel(x.map(v => v / Math.sqrt(e)), c); }
    room.normalize = false; room.buffer = ir; wet.gain.value = set.room; master.connect(room).connect(wet).connect(ctx.destination);
    ctx.onstatechange = () => { show(); if (ctx.state === 'running' && late && performance.now() - late.t < 250) play(...late.args); if (ctx.state === 'running') late = null; };
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
function play(kind, item, pan) {
  const now = ctx.currentTime, move = !FRAMES.has(kind);
  // a new step replaces one still waiting; opening or closing also calls off whatever the last one had left to say
  ahead = ahead.filter(h => { if (h.at <= now) return false; if (move && !h.move) return true; h.src.stop(); return false; });
  const at = !move ? now : last > now ? last : Math.max(now, last + .03), hush = move && at - last < .16 ? -3 : 0;     // quick passes sit back and never rattle
  if (move) last = at;
  for (const [buffer, wait, db, side = 0, wobble = 0] of set[kind](item, pan)) {
    const src = ctx.createBufferSource(), gain = ctx.createGain(); let end = src.connect(gain);
    src.buffer = buffer; src.playbackRate.value = 1 + (Math.random() * 2 - 1) * wobble; gain.gain.value = 10 ** ((db + hush) / 20);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = side; gain.gain.value *= Math.SQRT2; end = end.connect(p); }
    end.connect(master); src.start(at + wait); ahead.push({ src, at:at + wait, move });
  }
}
window.WheelSound = (kind, item = 0, pan = 0) => {
  if (!on) return;
  if (ctx?.state === 'running') play(kind, item, pan); else late = { args:[kind, item, pan], t:performance.now() };
};
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, start, true);
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : start(); });

/* ---------- the switch ---------- */
const touch = matchMedia('(pointer:coarse)').matches; let asked = false;
const waiting = () => on && touch && ctx?.state !== 'running';                                                       // a first touch cannot sound until it lifts, so say so
function show() { button.setAttribute('aria-pressed', on); button.title = on ? 'Sound on' : 'Sound off'; button.classList.toggle('waiting', waiting()); }
button.addEventListener('pointerdown', e => { asked = waiting(); e.stopPropagation(); });
button.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); });
button.addEventListener('click', e => {
  if (!asked) { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} }
  asked = false; start(); master?.gain.setTargetAtTime(on ? set.level : 0, ctx.currentTime, .012);
  WheelSound('item', 2); show(); if (e.detail) button.blur();                                                          // leave Space to the menu
});
show();
})();
