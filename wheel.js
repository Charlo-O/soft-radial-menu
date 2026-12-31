/* Soft radial menu. Angles are degrees, clockwise from 12 o'clock. */
(() => {
'use strict';

/* ---------- content ---------- */
// `subs` are listed in clockwise order around the ring.
const ITEMS = [
  { name:'Mail',     icon:'mail',   big:'3',    small:'unread messages',    subs:[['Inbox','3','unread messages'],['Drafts','2','not sent yet'],['Write','New','empty message']] },
  { name:'Calendar', icon:'cal',    big:'12m',  small:'until standup',      subs:[['Today','12m','until standup'],['Week','17','events this week'],['Book','30m','next free slot']] },
  { name:'Tasks',    icon:'task',   big:'2',    small:'due today',          subs:[['Later','9','still waiting'],['Today','2','due today'],['Add','New','task for today']] },
  { name:'Notes',    icon:'note',   big:'5',    small:'pinned notes',       subs:[['Pinned','5','pinned notes'],['Recent','8','edited this week'],['Write','New','empty page']] },
  { name:'Files',    icon:'file',   big:'6',    small:'shared with you',    subs:[['Shared','6','shared with you'],['Recent','14','opened this week'],['Upload','Add','from this device']] },
  { name:'People',   icon:'people', big:'4',    small:'online now',         subs:[['Invite','Add','someone new'],['Message','1','waiting on you'],['Call','4','can pick up']] },
  { name:'Focus',    icon:'focus',  big:'25m',  small:'ready to start',     subs:[['Short','25m','ready to start'],['Long','50m','then a walk'],['Silent','90m','nobody gets in']] },
  { name:'Search',   icon:'search', big:'Find', small:'anything, anywhere', subs:[['Files','212','in your folders'],['People','38','in your team'],['Web','Out','to the internet']] },
];
const N = ITEMS.length, STEP = 360 / N;
const WEIGHT = [84, 54, 39, 30, 28];         // arc width by distance from the active tool
const flipped = i => { const c = (i + .5) * STEP; return c > 90 && c < 270; };

/* ---------- geometry ---------- */
const PILL_H = 56, CORE = 87, GAP = 7, THICK = 61, SUB_T = 44;
const FONT = getComputedStyle(document.documentElement).getPropertyValue('--font');
const INK = '#2b3137', MUTED = '#808a97', ACCENT = '#ff7440';

const D = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const px = (th, r) => Math.sin(th * D) * r, py = (th, r) => -Math.cos(th * D) * r;

/* ---------- critically damped spring, exact step: same curve at 60, 120 or 240 Hz ---------- */
class Spring {
  constructor(x, w) { this.x = x; this.t = x; this.v = 0; this.w = w; }
  step(dt) {
    const d = this.x - this.t, k = (this.v + this.w * d) * dt, e = Math.exp(-this.w * dt);
    this.x = this.t + (d + k) * e; this.v = (this.v - this.w * k) * e;
    if (Math.abs(this.x - this.t) < 1e-4 && Math.abs(this.v) < 1e-3) { this.x = this.t; this.v = 0; return false; }
    return true;
  }
  jump(x) { this.x = this.t = x; this.v = 0; }
}

/* ---------- state ---------- */
const S = { open:false, active:null, sub:null, picked:0, kbd:false, dir:1 };
let chosen = false;                          // closing with a tool picked, not just dismissed
const grow  = new Spring(0, 20);             // pill → dish, ring radius
const sweep = new Spring(0, 12);             // how far round the ring has unrolled
const pillW = new Spring(182, 20);
const press = new Spring(0, 30), lift = new Spring(0, 18);   // button down / button hovered
const bounds = Array.from({ length:N + 1 }, (_, i) => new Spring(i * STEP, 16));
const hi = [new Spring(0, 18), new Spring(0, 18)];     // both edges of the accent sweep
const shi = [new Spring(0, 18), new Spring(0, 18)];    // same, on the outer ring
const bumpC = new Spring(0, 18), bumpA = new Spring(0, 16);
const act = ITEMS.map(() => new Spring(0, 9)), lab = ITEMS.map(() => new Spring(0, 13));
const subA = ITEMS.map(() => new Spring(0, 17)), ext = ITEMS.map(() => new Spring(0, 18));   // outer ring, key standing proud
const roll = new Spring(0, 15);
const note = new Spring(1, 26);              // status line, 0 = swapped out
let nextText = null;
const since = ITEMS.map(() => 0);
let panels = [{ slot:0, kind:'pill', item:0 }], lastKey = 'p0', closing = 0, clock = 0;
const springs = () => [grow, sweep, pillW, press, lift, ...bounds, ...hi, ...shi, bumpC, bumpA, ...act, ...lab, ...subA, ...ext, roll, note];

/* target layout for a given active tool: its centre stays put, neighbours give way */
function layout(a) {
  if (a == null) return bounds.map((_, i) => i * STEP);
  const w = ITEMS.map((_, i) => { const d = Math.abs(i - a); return WEIGHT[Math.min(d, N - d)]; });
  const b = Array(N + 1); b[a] = (a + .5) * STEP - w[a] / 2;
  for (let i = a; i < N; i++) b[i + 1] = b[i] + w[i];
  for (let i = a - 1; i >= 0; i--) b[i] = b[i + 1] - w[i];
  return b;
}
const near = (x, ref) => x + 360 * Math.round((ref - x) / 360);   // same angle, closest turn to ref

function aim(pair, from, to, fresh, at) {
  if (fresh) { const p = near(at, (from + to) / 2); pair[0].jump(p); pair[1].jump(p); }
  const mid = (pair[0].x + pair[1].x) / 2, shift = near((from + to) / 2, mid) - (from + to) / 2;
  const fwd = from + shift + to + shift > pair[0].x + pair[1].x;
  // the leading edge runs ahead and the trailing one drags, so the fill stretches between tools
  pair[0].w = fresh ? 19 : fwd ? 21 : 27; pair[1].w = fresh ? 19 : fwd ? 27 : 21;
  pair[0].t = from + shift; pair[1].t = to + shift;
}
function collapse(pair, at) { const m = near(at, (pair[0].x + pair[1].x) / 2); for (const s of pair) { s.w = 20; s.t = m; } }

/* apply {open, active, sub}; every spring is retargeted mid-flight, nothing restarts */
function set(open, active, sub, angle) {
  const was = { open:S.open, active:S.active, sub:S.sub };
  if (!open) { active = null; sub = null; }
  if (active == null) sub = null;
  if (was.open === open && was.active === active && was.sub === sub) return;
  const b = layout(active);
  b.forEach((v, i) => bounds[i].t = v);

  if (open !== was.open) {
    if (open) { closing = 0; grow.w = 20; grow.t = 1; sweep.w = 12; sweep.t = 1; pillW.t = CORE * 2; }
    else { closing = 1e-9; grow.w = 18; sweep.w = 20; pillW.t = widthFor(S.picked); }
    stage.classList.toggle('open', open); trigger.setAttribute('aria-expanded', open);
  }
  if (active != null) {
    const c = (active + .5) * STEP, fresh = was.active == null && Math.abs(hi[1].x - hi[0].x) < 12;
    aim(hi, b[active], b[active + 1], fresh, angle ?? c);
    if (fresh && bumpA.x < .05) bumpC.jump(c);
    bumpC.t = near(c, bumpC.x); bumpA.t = 1;
  } else if (was.active != null) { collapse(hi, (was.active + .5) * STEP); bumpA.t = 0; }

  if (sub != null) {
    const w = (b[active + 1] - b[active]) / 3, f = b[active] + w * sub;
    aim(shi, f, f + w, was.sub == null && Math.abs(shi[1].x - shi[0].x) < 8, angle ?? f + w / 2);
  } else if (was.sub != null) collapse(shi, (shi[0].t + shi[1].t) / 2);

  ITEMS.forEach((_, i) => {
    lab[i].t = ext[i].t = +(i === active); lab[i].w = !open ? 34 : i === active ? 13 : 22;
    if (i !== active) { act[i].t = 0; act[i].w = 17; } subA[i].t = +(i === active && sub != null);
    if (i === active && i !== was.active) since[i] = 0;
  });

  // centre read-out: panels ride one big dial, turning the way you moved
  let dir = 1;
  if (was.open !== open) dir = open ? 1 : -1;
  else if (active == null) dir = -1;
  else if (was.active != null && active !== was.active) dir = Math.sign(wrap((active - was.active) * STEP)) || 1;
  else if (active === was.active) dir = sub == null ? -1 : was.sub == null ? 1 : Math.sign(sub - was.sub);
  const key = !open ? 'p' + S.picked : active == null ? 'w' : 'i' + active + (sub ?? '');
  if (key !== lastKey) {
    lastKey = key; roll.t += dir;
    panels = panels.filter(p => p.slot !== roll.t);
    panels.push(!open ? { slot:roll.t, kind:'pill', item:S.picked }
      : active == null ? { slot:roll.t, kind:'ask' }
      : { slot:roll.t, kind:'read', big:sub == null ? ITEMS[active].big : ITEMS[active].subs[sub][1], small:sub == null ? ITEMS[active].small : ITEMS[active].subs[sub][2] });
  }
  Object.assign(S, { open, active, sub });
  window.WheelSound?.(                       // sound.js, when the page has it
    open !== was.open ? (open ? 'open' : chosen ? 'pick' : 'drop') : active == null ? 'home' : active !== was.active ? (was.active == null ? 'first' : 'item')
      : sub == null ? 'subclose' : was.sub == null ? 'subopen' : 'sub',
    active ?? was.active ?? S.picked, px(angle ?? ((active ?? was.active ?? 0) + .5) * STEP, active == null ? 0 : sub == null ? .22 : .37));
  wake();
}

/* ---------- canvas ---------- */
const stage = document.getElementById('stage'), trigger = document.getElementById('trigger');
const status = document.getElementById('status'), cv = document.getElementById('c'), g = cv.getContext('2d');
let K = 1;
function fit() {
  const phone = matchMedia('(max-width:620px) and (orientation:portrait)').matches;       // no card around the dial there, so it can run to the edges
  const s = Math.min(1.6, innerWidth / (phone ? 500 : 620), innerHeight / 690);
  stage.style.setProperty('--fit', s);
  K = Math.min(3, (window.devicePixelRatio || 1) * s);
  cv.width = cv.height = Math.round(520 * K); wake();
}
function widthFor(i) { g.font = `600 17px ${FONT}`; return Math.round(142 + g.measureText(ITEMS[i].name).width); }

/* distance from centre to the edge of the pill / dish along an angle */
function coreBase(th) {
  const h = lerp(PILL_H, CORE * 2, grow.x) - press.x * 1.5, r = h / 2, a = Math.max(0, (pillW.x - press.x * 2) / 2 - r);
  const dx = Math.abs(Math.sin(th * D)), dy = Math.abs(Math.cos(th * D));
  if (dy > 1e-6 && dx * r / dy <= a) return r / dy;
  return a * dx + Math.sqrt(Math.max(0, r * r - a * a * dy * dy));
}
const bump = th => bumpA.x * (1 - smooth(24, 84, Math.abs(wrap(th - bumpC.x))));
const rCore = th => coreBase(th) + 8 * bump(th);
const rIn = th => rCore(th) + GAP;
const rOut = (th, i = -1) => coreBase(th) + GAP + THICK * grow.x + 5 * bump(th) + (i < 0 ? 0 : 11 * ext[i].x);

/* ring sector with an even gap to its neighbours and soft corners */
function sector(p, a0, a1, ri, ro, rad, gap = GAP) {
  const mid = (a0 + a1) / 2, half = r => Math.asin(clamp(gap / 2 / Math.max(r, 1))) / D;
  const Ro = ro(mid), Ri = ri(mid), o0 = a0 + half(Ro), o1 = a1 - half(Ro), i0 = a0 + half(Ri), i1 = a1 - half(Ri);
  if (o1 - o0 < .3 || Ro - Ri < .6) return;
  const iw = Math.max(0, i1 - i0), I0 = iw ? i0 : mid, I1 = iw ? i1 : mid;
  const c = Math.min(rad, (Ro - Ri) * .42, (o1 - o0) * D * Ro * .42), ci = Math.min(rad * .85, (Ro - Ri) * .42, iw * D * Ri * .42);
  const pt = (th, r) => [px(th, r), py(th, r)];
  const A = pt(o0, ro(o0)), B = pt(o1, ro(o1)), C = pt(I1, ri(I1)), E = pt(I0, ri(I0));
  const to = (P, Q, d) => { const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1; return [P[0] + (Q[0] - P[0]) * d / l, P[1] + (Q[1] - P[1]) * d / l]; };
  const arc = (s, e, f) => { const n = Math.max(2, Math.ceil(Math.abs(e - s) / 2.5)); for (let k = 0; k <= n; k++) { const t = s + (e - s) * k / n; p.lineTo(px(t, f(t)), py(t, f(t))); } };
  const co = c / Ro / D, cn = ci / Math.max(Ri, 1) / D;
  let q = to(A, E, c); p.moveTo(q[0], q[1]);
  p.quadraticCurveTo(A[0], A[1], px(o0 + co, ro(o0 + co)), py(o0 + co, ro(o0 + co)));
  arc(o0 + co, o1 - co, ro);
  q = to(B, C, c); p.quadraticCurveTo(B[0], B[1], q[0], q[1]);
  q = to(C, B, ci); p.lineTo(q[0], q[1]);
  p.quadraticCurveTo(C[0], C[1], px(I1 - cn, ri(I1 - cn)), py(I1 - cn, ri(I1 - cn)));
  arc(I1 - cn, I0 + cn, ri);
  q = to(E, A, ci); p.quadraticCurveTo(E[0], E[1], q[0], q[1]);
  p.closePath();
}
function corePath() {
  const p = new Path2D(), n = 200;
  for (let i = 0; i < n; i++) { const t = i * 360 / n, r = rCore(t); p[i ? 'lineTo' : 'moveTo'](px(t, r), py(t, r)); }
  p.closePath(); return p;
}

/* ---------- material: light from the upper left ---------- */
function shadow(color, d, blur) { g.shadowColor = color; g.shadowOffsetX = g.shadowOffsetY = d * K; g.shadowBlur = blur * K; }
const noShadow = () => { g.shadowColor = 'transparent'; };
function grad(r, stops) { const q = g.createLinearGradient(-r * .7, -r * .7, r * .7, r * .7); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; }
function raised(path, face, lift = 1, r = 170) {
  g.fillStyle = '#e4e8ec';
  shadow('rgba(255,255,255,.95)', -6 * lift, 13 * lift); g.fill(path);
  shadow('rgba(150,163,186,.62)', 6 * lift, 13 * lift); g.fill(path);
  noShadow();
  g.save(); g.translate(-.8, -.8); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(path); g.restore();
  g.save(); g.translate(.8, .8); g.fillStyle = 'rgba(168,180,200,.55)'; g.fill(path); g.restore();
  g.fillStyle = grad(r, face); g.fill(path);
}
const FACE = ['#f1f3f5', '#e7ebee', '#dee4e9'];
function sunken(path, alpha) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha *= alpha;
  g.save(); g.translate(1, 1); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(path); g.restore();
  g.fillStyle = grad(90, ['#d9dfe7', '#dee3ea', '#e3e7ed']); g.fill(path);
  g.clip(path);
  const frame = new Path2D(); frame.rect(-260, -260, 520, 520); frame.addPath(path);
  g.fillStyle = '#d5dbe4';
  shadow('rgba(255,255,255,.95)', -6, 13); g.fill(frame, 'evenodd');
  shadow('rgba(146,160,184,.72)', 7, 15); g.fill(frame, 'evenodd');
  noShadow(); g.restore();
}

/* ---------- icons, 24px box, a = how awake (0..1), t = seconds awake ---------- */
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const ln = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const part = (a, i, n) => clamp(a * (1 + .35 * (n - 1)) - .35 * i);   // staggered reveal
const ICON = {
  mail(fg, bg, a) {
    const top = -7 - 5 * a, y = -7 + 2 * a;
    g.beginPath(); g.moveTo(-10, y + 1.5); g.quadraticCurveTo(-10, y, -8.6, y - .6 * a); g.lineTo(-1.2, top); g.quadraticCurveTo(0, top - .5 * a, 1.2, top);
    g.lineTo(8.6, y - .6 * a); g.quadraticCurveTo(10, y, 10, y + 1.5); g.lineTo(10, 5.5); g.quadraticCurveTo(10, 8, 7.5, 8); g.lineTo(-7.5, 8); g.quadraticCurveTo(-10, 8, -10, 5.5);
    g.closePath(); g.fillStyle = fg; g.fill();
    g.strokeStyle = bg; g.lineWidth = 1.9;
    const v = clamp(1 - a * 2.2), l = clamp(a * 2 - 1);
    if (v > 0) { g.globalAlpha *= v; ln(-9, -5, 0, lerp(-5, 1.6, v), 9, -5); g.globalAlpha /= v; }
    if (l > 0) { ln(-4.5, -1.5, -4.5 + 9 * l, -1.5); }
  },
  cal(fg, bg, a) {
    g.fillStyle = fg; rr(-9.5, -7.5, 19, 17, 4); g.fill(); rr(-6.4, -10.5, 2.8, 5, 1.4); g.fill(); rr(3.6, -10.5, 2.8, 5, 1.4); g.fill();
    g.strokeStyle = bg; g.lineWidth = 1.7; ln(-9.5, -2.4, 9.5, -2.4); g.fillStyle = bg;
    for (let i = 0; i < 6; i++) { const s = i === 0 ? 1 : part(a, i - 1, 5); if (s <= 0) continue; g.beginPath(); g.arc(-4.6 + (i % 3) * 4.6, 1.6 + (i / 3 | 0) * 4, 1.25 * s, 0, 7); g.fill(); }
  },
  task(fg, bg, a) {
    const r = lerp(4.6, 9, Math.sin(Math.PI * clamp(a)) * .9); g.fillStyle = fg; rr(-9, -9, 18, 18, r); g.fill();
    const p = a < .4 ? 1 - a / .4 : (a - .4) / .6; if (p < .02) return;     // unticks, then ticks again
    g.strokeStyle = bg; g.lineWidth = 2.2; const k = .34;
    p < k ? ln(-4.2, .3, -4.2 + 3 * p / k, .3 + 3 * p / k) : ln(-4.2, .3, -1.2, 3.3, -1.2 + 5.6 * (p - k) / (1 - k), 3.3 - 6.6 * (p - k) / (1 - k));
  },
  note(fg, bg, a) {
    g.fillStyle = fg; rr(-8, -9.5, 16, 19, 3.8); g.fill(); g.strokeStyle = bg; g.lineWidth = 1.8;
    const w = [8.6, 8.6, 5]; for (let i = 0; i < 3; i++) { const p = a < .35 ? 1 - a / .35 : part((a - .35) / .65, i, 3); if (p > .03) ln(-4.3, -4.4 + i * 4.3, -4.3 + w[i] * p, -4.4 + i * 4.3); }
  },
  file(fg, bg, a) {
    g.fillStyle = fg; g.beginPath(); g.moveTo(-9.5, 6); g.lineTo(-9.5, -6); g.quadraticCurveTo(-9.5, -8.2, -7.4, -8.2); g.lineTo(-3, -8.2); g.lineTo(-.6, -5.8); g.lineTo(6.6, -5.8); g.quadraticCurveTo(8.6, -5.8, 8.6, -3.8); g.lineTo(8.6, 6); g.closePath(); g.fill();
    if (a > .02) { g.save(); g.fillStyle = fg; g.strokeStyle = bg; g.lineWidth = 1.3; rr(-5.8, -4.5 - 5.5 * a, 12, 9, 1.6); g.fill(); g.stroke(); g.restore(); }
    const k = 1.2 + 3 * a, y = -2.6 + 2.4 * a;
    g.beginPath(); g.moveTo(-9.5 + k, y); g.lineTo(9.2 + k * .5, y); g.quadraticCurveTo(10.6 + k * .4, y, 10.2 + k * .3, y + 1.6); g.lineTo(8.8, 6.6); g.quadraticCurveTo(8.3, 8.6, 6.4, 8.6); g.lineTo(-7.6, 8.6); g.quadraticCurveTo(-9.9, 8.6, -9.5, 6.4); g.closePath();
    g.strokeStyle = bg; g.lineWidth = 2; g.stroke(); g.fillStyle = fg; g.fill();
  },
  people(fg, bg, a, t) {
    const body = (x, y, s) => { g.beginPath(); g.arc(x, y - 4.6 * s, 3.9 * s, 0, 7); g.moveTo(x - 6.7 * s, y + 7 * s); g.quadraticCurveTo(x - 6.7 * s, y + .8 * s, x, y + .8 * s); g.quadraticCurveTo(x + 6.7 * s, y + .8 * s, x + 6.7 * s, y + 7 * s); g.closePath(); };
    const nod = a * Math.sin(t * 5) * Math.exp(-t * 1.2) * .8;
    g.fillStyle = fg; body(4.4 + 1.1 * a, .2 - nod, .9); g.fill();
    body(-3.2 - 1.1 * a, .9 + nod, 1); g.strokeStyle = bg; g.lineWidth = 2.4; g.stroke(); g.fill();
  },
  focus(fg, bg, a, t) {
    g.strokeStyle = g.fillStyle = fg; g.lineWidth = 2.1; g.beginPath(); g.arc(0, 1.2, 8.2, 0, 7); g.stroke();
    g.lineWidth = 2.4; ln(-2.4, -10.6, 2.4, -10.6);
    const left = 1 - (Math.max(0, t - .5) / 9) % 1, f = lerp(.25, left, clamp(a));   // fills up, then counts down
    g.beginPath(); g.moveTo(0, 1.2); g.arc(0, 1.2, 5.3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.closePath(); g.fill();
  },
  search(fg, bg, a, t) {
    g.strokeStyle = g.fillStyle = fg; g.lineWidth = 2.2; g.beginPath(); g.arc(-1.6, -1.6, 7.3, 0, 7); g.stroke(); g.lineWidth = 2.6; ln(4, 4, 9, 9);
    g.beginPath(); g.arc(-1.6 + 2.2 * a * Math.sin(t * 2.6), -1.6 + 1.6 * a * Math.sin(t * 5.2), 2 + .5 * a, 0, 7); g.fill();
  },
};
function icon(i, x, y, scale, fg, bg, a, t) {
  g.save(); g.translate(x, y); g.scale(scale, scale); g.lineCap = g.lineJoin = 'round';
  ICON[ITEMS[i].icon](fg, bg, a, t); g.restore();
}

/* ---------- lettering ---------- */
const metrics = new Map();
function advance(text, font) {
  const k = font + text; if (metrics.has(k)) return metrics.get(k);
  g.font = font; const xs = [...text].map((c, i) => g.measureText(text.slice(0, i + 1)).width - g.measureText(c).width / 2);
  const m = { xs, w:g.measureText(text).width }; metrics.set(k, m); return m;
}
/* letters fan out along the arc one after another */
function arcText(text, font, size, th0, r, dir, p, color) {
  const { xs } = advance(text, font), n = xs.length; if (p < .01) return;
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; const base = g.globalAlpha;
  [...text].forEach((c, i) => {
    const e = clamp((p - .12) * 1.72 - .5 * i / n), q = e * (2 - e); if (q <= 0) return;
    const th = th0 + dir * xs[i] * lerp(.45, 1, q) / r / D;
    g.save(); g.translate(px(th, r), py(th, r)); g.rotate((th + (dir < 0 ? 180 : 0)) * D);
    g.globalAlpha = base * q; g.fillText(c, 0, size * .355); g.restore();
  });
  g.globalAlpha = base;
}

/* ---------- parts ---------- */
const wedge = (a, b) => { const p = new Path2D(); p.moveTo(0, 0); p.arc(0, 0, 400, (a - 90) * D, (b - 90) * D); p.closePath(); return p; };
/* where a highlight overlaps [a,b], in that segment's own turn */
function overlap(pair, a, b) {
  // compare before the unroll is applied, so whole turns still line up while the ring folds away
  const s = Math.max(sweep.x, 1e-3), h0 = Math.min(pair[0].x, pair[1].x), h1 = Math.max(pair[0].x, pair[1].x), m = (a + b) / 2 / s;
  if (h1 - h0 < .25) return null;
  const turn = 360 * Math.round((m - (h0 + h1) / 2) / 360);
  for (const k of [turn, turn - 360, turn + 360]) { const x = Math.max(a, (h0 + k) * s), y = Math.min(b, (h1 + k) * s); if (y - x > .05) return [x, y]; }
  return null;
}
function accent(path, a, b, full, draw) {
  // glow only (the shape itself is parked off-canvas), cut along the same radial line as the face
  // once an edge is about to dock, the cut opens up so the glow can wrap round the corner
  const free = d => 18 * (1 - smooth(0, 5, d));
  g.save(); g.clip(wedge(a - free(a - full[0]), b + free(full[1] - b)));
  g.shadowColor = 'rgba(247,104,48,.5)'; g.shadowBlur = 13 * K; g.shadowOffsetX = 2003 * K; g.shadowOffsetY = 4 * K;
  g.translate(-2000, 0); g.fillStyle = '#000'; g.fill(path); g.restore();
  g.save(); g.clip(wedge(a, b)); g.fillStyle = grad(190, ['#ff9364', '#ff7d49', '#fb7039']); g.fill(path); g.clip(path);
  const frame = new Path2D(); frame.rect(-270, -270, 540, 540); frame.addPath(path); g.fillStyle = ACCENT;
  shadow('rgba(255,214,193,.85)', .9, 1.6); g.fill(frame, 'evenodd');
  shadow('rgba(219,84,32,.5)', -1, 2.4); g.fill(frame, 'evenodd'); noShadow();
  draw(); g.restore();
}

function drawTicks(alpha) {
  const s = sweep.x; g.lineCap = 'round';
  const paint = (th, major, item) => {
    let r = rOut(th, item) + 8; const sa = item >= 0 ? subA[item].x : 0; r += sa * (SUB_T + GAP + 2);
    const len = major ? 7 : 3.6, x0 = px(th, r), y0 = py(th, r), x1 = px(th, r + len), y1 = py(th, r + len);
    const lit = !!overlap(hi, th - .1, th + .1) && item >= 0 && lab[item].x > .3;
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(x0 + .9, y0 + .9); g.lineTo(x1 + .9, y1 + .9); g.stroke();
    g.strokeStyle = lit ? '#ff8a5a' : major ? '#7f8b9b' : '#9ea9b8'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };
  g.globalAlpha = alpha;
  for (let i = 0; i < N; i++) for (let k = 0; k < 9; k++) paint(lerp(bounds[i].x, bounds[i + 1].x, k / 9) * s, k === 0, i);
  if (s < .997) paint(bounds[N].x * s, true, N - 1);
  g.globalAlpha = 1;
}

function drawRing() {
  const p = grow.x, s = sweep.x, alpha = smooth(.14, .42, p) * smooth(0, .12, s); if (alpha <= 0) return;
  drawTicks(alpha);
  const segs = [], subs = [], all = new Path2D();
  for (let i = 0; i < N; i++) {
    const a = bounds[i].x * s, b = bounds[i + 1].x * s, path = new Path2D(); sector(path, a, b, rIn, th => rOut(th, i), 13);
    segs.push({ i, a, b, path }); all.addPath(path);
    const o = subA[i].x; if (o < .07) continue;
    const ri = th => rOut(th, i) + GAP * Math.min(1, o * 2), ro = th => ri(th) + SUB_T * o;
    for (let j = 0; j < 3; j++) { const x = lerp(a, b, j / 3), y = lerp(a, b, (j + 1) / 3), q = new Path2D(); sector(q, x, y, ri, ro, 12); subs.push({ i, j, a:x, b:y, path:q, ri, ro, o }); all.addPath(q); }
  }
  g.globalAlpha = alpha; raised(all, FACE, lerp(.35, 1, p));

  for (const { i, a, b, path } of segs) {
    const mid = (a + b) / 2, ia = smooth(20, 36, (b - a) * D * rOut(mid)) * smooth(.3, .6, p), dir = flipped(i) ? -1 : 1, l = lab[i].x, font = `600 16px ${FONT}`, w = advance(ITEMS[i].name, font).w;
    const r = (rIn(mid) + rOut(mid, i)) / 2, at = mid - dir * (w + 11) / 2 / r / D * l, tx = at + dir * 24 / r / D;
    const glyphs = (fg, bg) => {
      g.save(); g.globalAlpha = alpha * ia; icon(i, px(at, r), py(at, r), lerp(.8, 1.14, ia), fg, bg, clamp(act[i].x), since[i]);
      arcText(ITEMS[i].name, font, 16, tx, r, dir, l, fg); g.restore();
    };
    glyphs(INK, '#e7ebee');
    const o = overlap(hi, a, b); if (o) accent(path, o[0], o[1], [a, b], () => glyphs('#fff', '#fc7843'));
  }
  for (const { i, j, a, b, path, ri, ro, o } of subs) {
    const mid = (a + b) / 2, r = (ri(mid) + ro(mid)) / 2, dir = flipped(i) ? -1 : 1, font = `600 15px ${FONT}`, name = ITEMS[i].subs[j][0];
    const w = advance(name, font).w, tp = smooth(.35, .95, o);
    const text = c => arcText(name, font, 15, mid - dir * w / 2 / r / D, r, dir, tp, c);
    g.globalAlpha = alpha; text(INK);
    const h = overlap(shi, a, b); if (h) accent(path, h[0], h[1], [a, b], () => text('#fff'));
  }
  g.globalAlpha = 1;
}

function drawCore() {
  const path = corePath(), sink = clamp(Math.max(smooth(0, .5, grow.x), press.x * .9));
  if (sink < 1) { g.globalAlpha = 1; raised(path, ['#f3f5f7', '#e8ecef', '#dfe4e9'], lerp(1.2 + .45 * lift.x, .1, sink), 80); }
  sunken(path, sink);

  if (document.activeElement === trigger && S.kbd && !S.open) {
    g.save(); g.globalAlpha = 1 - clamp(grow.x * 3); g.strokeStyle = ACCENT; g.lineWidth = 2;
    const h = PILL_H + 10, w = pillW.x + 10; rr(-w / 2, -h / 2, w, h, h / 2); g.stroke(); g.restore();
  }
  g.save(); g.clip(path); g.textAlign = 'center';
  const type = (t, x, y, size, weight, color) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(t, x, y + 1); g.fillStyle = color; g.fillText(t, x, y); };
  for (const p of panels) {
    const d = p.slot - roll.x; if (Math.abs(d) > 1.25) continue;
    g.save(); g.globalAlpha = 1 - smooth(.66, .9, Math.abs(d)); g.translate(0, 240); g.rotate(d * 40 * D); g.translate(0, -240);
    if (p.kind === 'ask') type('Where to?', 0, 7.5, 22, 600, INK);
    else if (p.kind === 'read') { g.letterSpacing = '-1.2px'; type(p.big, 0, 7, 48, 600, INK); g.letterSpacing = '0px'; type(p.small, 0, 37, 14.5, 400, MUTED); }
    else {
      const name = ITEMS[p.item].name, w = widthFor(p.item), L = -w / 2;
      icon(p.item, L + 30, 0, 1, ACCENT, '#e8ecef', 0, 0);
      g.textAlign = 'left'; type(name, L + 50, 6, 17, 600, INK);
      const kx = w / 2 - 76, key = new Path2D(); key.roundRect(kx, -14.5, 60, 29, 14.5);
      g.save(); g.fillStyle = 'rgba(255,255,255,.95)'; g.translate(.9, .9); g.fill(key); g.restore();
      g.save(); g.fillStyle = '#dce1e8'; g.fill(key); g.clip(key);
      const f = new Path2D(); f.rect(kx - 30, -50, 120, 100); f.addPath(key);
      shadow('rgba(255,255,255,.9)', -2, 4); g.fill(f, 'evenodd'); shadow('rgba(146,160,184,.7)', 2, 4); g.fill(f, 'evenodd'); noShadow(); g.restore();
      g.textAlign = 'center'; type('Space', kx + 30, 4.8, 13.5, 500, MUTED);
    }
    g.restore();
  }
  g.restore();
}

/* a page can load its own skin first (glass.js): it paints from the same live state, motion and input stay here */
const skin = window.WheelSkin?.({
  S, ITEMS, N, D, PILL_H, GAP, THICK, SUB_T, FONT, clamp, lerp, smooth, px, py, g, cv, trigger,
  grow, sweep, pillW, press, lift, bounds, hi, shi, bumpC, bumpA, act, lab, subA, ext, roll, since, panels:() => panels, clock:() => clock,
  rIn, rOut, corePath, flipped, overlap, widthFor, icon, advance, arcText, wake,
});

function draw() {
  if (skin) return skin(K);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(K, 0, 0, K, 260 * K, 260 * K); g.textBaseline = 'alphabetic';
  drawRing(); drawCore();
}

/* ---------- loop: sleeps when nothing moves ---------- */
let raf = 0, last = 0, manual = false;
function step(dt) {
  clock += dt;
  // closing: the ring folds first, the dish shrinks a beat later
  if (closing) { closing += dt; if (closing > .025) sweep.t = 0; if (closing > .095) { grow.t = 0; closing = 0; } }
  let busy = closing > 0;
  for (const s of springs()) busy = s.step(dt) || busy;
  if (S.active != null && since[S.active] > .09) { act[S.active].t = 1; act[S.active].w = 8; }   // icon wakes just after its key
  ITEMS.forEach((_, i) => { if (i === S.active || act[i].x > .001) since[i] += dt; });
  if (nextText != null && note.x < .06) { status.textContent = nextText; nextText = null; note.t = 1; busy = true; }
  status.style.opacity = clamp(note.x).toFixed(3); status.style.transform = `translateY(${((note.t ? 5 : -5) * (1 - note.x)).toFixed(2)}px)`;
  panels = panels.filter(p => p.slot === roll.t || Math.abs(p.slot - roll.x) < 1.3);
  return busy || S.active != null;
}
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  const busy = step(dt); draw(); raf = busy ? requestAnimationFrame(frame) : 0;
}
function wake() { if (!raf && !manual) { last = performance.now(); raf = requestAnimationFrame(frame); } }

/* ---------- input ---------- */
let down = null, latched = false;
function polar(e) {
  const r = cv.getBoundingClientRect(), k = 520 / r.width, x = (e.clientX - r.left) * k - 260, y = (e.clientY - r.top) * k - 260;
  return { r:Math.hypot(x, y), th:Math.atan2(x, -y) / D };
}
function hover(r, th) {
  const inner = S.active == null ? 70 : 62;
  if (r < inner) return set(true, null, null, th);
  // tools own their resting eighth of the ring; the active one holds on for 10 degrees more,
  // or for its whole arc once its actions are out, so every action stays reachable
  let i = Math.floor(((th % 360 + 360) % 360) / STEP) % N;
  if (S.active != null && Math.abs(wrap(th - (S.active + .5) * STEP)) < (S.sub != null && r > 168 ? WEIGHT[0] / 2 + 3 : STEP / 2 + 10)) i = S.active;
  let sub = null;
  if (r > (S.sub == null ? 176 : 168)) {
    const b = layout(i), w = (b[i + 1] - b[i]) / 3, f = (near(th, (b[i] + b[i + 1]) / 2) - b[i]) / w;
    sub = clamp(Math.floor(f), 0, 2);
    if (i === S.active && S.sub != null && Math.abs(f - S.sub - .5) < .6) sub = S.sub;
  }
  set(true, i, sub, th);
}
function say(text) { nextText = text; note.t = 0; wake(); }
function choose() {
  const i = S.active, j = S.sub; if (i == null) return close();
  S.picked = i; trigger.textContent = ITEMS[i].name; say(j == null ? ITEMS[i].name : `${ITEMS[i].name} · ${ITEMS[i].subs[j][0]}`);
  chosen = true; close(); chosen = false;
}
function open() { set(true, null, null); }
function close() { latched = false; down = null; press.t = 0; set(false, null, null); wake(); }

trigger.addEventListener('pointerdown', e => {
  if (e.button) return; S.kbd = false; if (S.open) return;
  e.stopPropagation(); try { trigger.setPointerCapture(e.pointerId); } catch {}
  down = { x:e.clientX, y:e.clientY, moved:false }; press.t = 1; open();
});
addEventListener('pointermove', e => {
  if (!S.open) return;
  if (down && !down.moved) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) return; down.moved = true; }
  S.kbd = false; const p = polar(e); hover(p.r, p.th);
});
addEventListener('pointerdown', e => { if (S.open && latched) { const p = polar(e); hover(p.r, p.th); down = { x:e.clientX, y:e.clientY, moved:true, again:true }; } });
addEventListener('pointerup', () => {
  press.t = 0; wake(); if (!S.open || !down) return;
  if (S.active != null) return choose();
  if (!down.moved && !down.again) { latched = true; down = null; return; }    // plain click: stay open
  close();
});
addEventListener('pointercancel', () => { if (S.open) close(); });
addEventListener('blur', () => { if (S.open) close(); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key, go = k === ' ' || k === 'Enter';
  if (!S.open) {
    if (k === 'Tab') { S.kbd = true; setTimeout(wake); }
    if (go && (k === ' ' || document.activeElement === trigger)) { e.preventDefault(); if (!e.repeat) { S.kbd = true; latched = true; trigger.focus({ preventScroll:true }); open(); } }
    return;
  }
  const turn = { ArrowRight:1, ArrowLeft:-1 }[k];
  if (go) { e.preventDefault(); if (!e.repeat) choose(); }
  else if (k === 'Escape') close();
  else if (turn) {
    e.preventDefault(); S.kbd = true;
    if (S.active == null) set(true, turn > 0 ? 0 : N - 1, null);
    else if (S.sub != null && S.sub + turn >= 0 && S.sub + turn < 3) set(true, S.active, S.sub + turn);
    else { const n = (S.active + turn + N) % N; set(true, n, S.sub == null ? null : turn > 0 ? 0 : 2); }
  }
  else if (k === 'ArrowUp') { e.preventDefault(); set(true, S.active ?? 0, S.active == null ? null : S.sub ?? 1); }
  else if (k === 'ArrowDown') { e.preventDefault(); set(true, S.sub == null ? null : S.active, null); }
});
trigger.addEventListener('pointerenter', () => { lift.t = 1; wake(); });
trigger.addEventListener('pointerleave', () => { lift.t = 0; wake(); });
trigger.addEventListener('keyup', e => { if (e.key === ' ') e.preventDefault(); });
trigger.addEventListener('focus', wake); trigger.addEventListener('blur', wake);

addEventListener('resize', fit);
// Motion is the point of this piece, so it plays in full. Set data-motion="auto" on #stage to follow the system's Reduce Motion.
if (stage.dataset.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches) { Spring.prototype.step = function () { const m = this.x !== this.t; this.x = this.t; this.v = 0; return m; }; }
pillW.jump(widthFor(0)); fit();

/* frame-by-frame driver, used to compare against the reference video */
window.__wheel = {
  manual() { document.documentElement.classList.add('film'); manual = true; cancelAnimationFrame(raf); raf = 0; }, step(dt, paint = true) { step(dt); if (paint) draw(); },
  open, close, choose, hover, state:S,
};
})();
