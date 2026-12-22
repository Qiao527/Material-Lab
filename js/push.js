/* Push: drag the gripper and feel one push spread into seven joints (physics model, not a recording).
   Two modes: push freely, or "Read the joints", where the push is hidden and only the torques are shown. */
{
const { $, E, still, clamp, HOME, G, near, A, arm, on, warm } = window.Maat;
const root = $('push'), stage = root.querySelector('.stage'), grab = $('grab'), tag = $('hint'), tagIn = tag.firstElementChild;
const fx = $('pFx'), tether = $('pTether'), anchor = $('pAnchor'), arrowG = $('pArrow'), shaft = $('pShaft'), halo = $('pHalo'), head = $('pHead');
const labT = $('pLabT'), labG = $('pLabG'), pulse = $('pPulse'), trSvg = $('pTr'), trA = $('pTrA'), trB = $('pTrB'), trF = $('pTrF'), arc = $('pArc'), arcT = $('pArcT');
const act = $('pAct'), live = $('pLive'), eqA = $('eqA'), eqB = $('eqB');

const PV = { az: -.95, el: .16, dist: 2.75, tx: .27, ty: 0, tz: .42 };
const MAXF = 120, STIFF = 1800, TMAX = 80, LOAD = 45, SPAN = 3000, ARROW = .75;
const PRE = [['Press down', [0, 0, -80]], ['Side knock', [0, 70, 0]], ['Pull forward', [75, 0, 0]], ['Let go', [0, 0, 0]]];
const SPRING = { drag: [30, .9], back: [13, .46], glide: [8.5, .8] };   // [stiffness rad/s, damping ratio]
const len = v => Math.hypot(v[0], v[1], v[2]), r0 = v => Math.round(v);
const vib = p => { try { if (navigator.vibrate) navigator.vibrate(p) } catch (e) { /* not supported */ } };

let mode = 'push', F = [0, 0, 0], V = [0, 0, 0], T = [0, 0, 0], spring = SPRING.glide, moving = false, dirty = true, started = false, drag = null;
let W = 0, H = 0, B = null, gain = .5, tw = 200, th = 44, lastChange = 0, kCss = -1, tagS = '', aS = '', bS = '', ringOff = false;
const trace = [];
const game = { hidden: null, revealed: false, round: 0, streak: 0, best: null, tween: null };
try { const b = +localStorage.getItem('maat-push-best'); if (b > 0) game.best = b } catch (e) { /* storage blocked */ }

/* ---------- markup built once ---------- */
$('presets').innerHTML = PRE.map((p, i) => `<button class="chip" type="button" data-i="${i}" aria-pressed="false">${p[0]}</button>`).join('');
$('bars').innerHTML = HOME.map((_, i) => `<div class="bar"><span class="bn">Joint ${i + 1}</span><span class="bt"><span class="bf"><i></i></span><u></u></span><em>0.0 Nm</em></div>`).join('');
const rows = [...$('bars').children].map(d => ({ fill: d.querySelector('i'), tick: d.querySelector('u'), num: d.querySelector('em'), s: '', f: NaN, k: NaN }));
const chips = [...$('presets').children], segs = [...root.querySelectorAll('.p-mode button')];
const unpress = () => chips.forEach(c => c.setAttribute('aria-pressed', 'false'));

/* ---------- screen <-> force ---------- */
function basis() {   // screen px per 0.1 m along x, y, z at the gripper, from the fixed camera
  const a = A.push; if (!a) return; a.setPose(HOME); const t = a.tip(), o = a.project(t);
  B = [0, 1, 2].map(i => { const q = [...t]; q[i] += .1; const s = a.project(q); return [s[0] - o[0], s[1] - o[1]] });
  gain = MAXF / Math.max(120, Math.min(W, H) * .34);
}
function toForce(sx, sy) {   // the smallest 3D direction whose picture on screen points along the drag; size grows with the drag
  const n = Math.hypot(sx, sy); if (!B || n < .5) return [0, 0, 0];
  const p = B.reduce((s, r) => s + r[0] * r[0], 0), q = B.reduce((s, r) => s + r[0] * r[1], 0), r = B.reduce((s, r) => s + r[1] * r[1], 0), D = p * r - q * q || 1;
  const u = (r * sx - q * sy) / D, v = (p * sy - q * sx) / D, d = B.map(z => z[0] * u + z[1] * v), m = len(d) || 1, N = Math.min(MAXF, n * gain);
  return d.map(z => z / m * N);
}
function toScreen(f) {   // where the ring sits, relative to the gripper, for a force
  const m = len(f); if (!B || m < .01) return [0, 0];
  const x = B.reduce((s, r, i) => s + r[0] * f[i], 0), y = B.reduce((s, r, i) => s + r[1] * f[i], 0), n = Math.hypot(x, y);
  return n < 1e-6 ? [0, 0] : [x / n * m / gain, y / n * m / gain];
}
function words(f) {
  const m = len(f); if (m < 1) return '';
  const c = [Math.cos(PV.el) * Math.cos(PV.az), Math.cos(PV.el) * Math.sin(PV.az), Math.sin(PV.el)], rt = [-Math.sin(PV.az), Math.cos(PV.az), 0];
  const dot = v => (v[0] * f[0] + v[1] * f[1] + v[2] * f[2]) / m;
  return [[f[2] / m, 'up', 'down'], [dot(rt), 'right', 'left'], [dot(c), 'toward you', 'away']].filter(w => Math.abs(w[0]) > .36)
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map(w => w[0] > 0 ? w[1] : w[2]).join(' · ');
}

/* ---------- spring ---------- */
function aim(t, kind) { T = t.map(v => +v || 0); spring = SPRING[kind]; moving = true; if (still) { F = [...T]; V = [0, 0, 0] } }
function step(dt) {
  if (!moving) return false;
  if (still) { F = [...T]; V = [0, 0, 0]; moving = false; return true }
  const [w, z] = spring; let t = Math.min(dt, 64) / 1000;
  while (t > 1e-6) { const h = Math.min(t, 1 / 240); t -= h; for (let i = 0; i < 3; i++) { V[i] += (w * w * (T[i] - F[i]) - 2 * z * w * V[i]) * h; F[i] += V[i] * h } }
  if (len(V) < .04 && Math.hypot(T[0] - F[0], T[1] - F[1], T[2] - F[2]) < .04) { F = [...T]; V = [0, 0, 0]; moving = false }
  return true;
}

/* ---------- drawing ---------- */
function bar(r, v, g) {
  const k = clamp(v / TMAX, -1, 1); if (!(Math.abs(k - r.f) < .0004)) { r.fill.style.transform = `scaleX(${k.toFixed(4)})`; r.f = k }
  if (g == null) { if (r.k === r.k) { r.tick.classList.remove('on'); r.k = NaN } }
  else { const gk = clamp(g / TMAX, -1, 1); if (!(Math.abs(gk - r.k) < .0004)) { r.tick.style.transform = `translateX(${(gk * 50).toFixed(2)}%)`; if (r.k !== r.k) r.tick.classList.add('on'); r.k = gk } }
  const s = (Math.abs(v) < .05 ? 0 : v).toFixed(1) + ' Nm'; if (s !== r.s) { r.num.textContent = s; r.s = s }
}
const put = (el, x, y) => { el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` };
const text = (a, b) => { if (a !== aS) { eqA.textContent = a; aS = a } if (b !== bS) { eqB.textContent = b; bS = b } };
let tagW = 120;
function label(s) { if (s !== tagS) { tagIn.innerHTML = s; tagS = s; tagW = s.replace(/<[^>]+>/g, '').length * 6.6 + 34 } }

function draw() {
  const a = A.push, push = mode === 'push', m = len(F), hid = game.hidden || [0, 0, 0];
  const t0 = E.push(HOME, push ? F : hid), q = push ? HOME.map((v, i) => v + t0[i] / STIFF) : HOME;   // the joints give a little under load
  const tau = push ? E.push(q, F) : t0, back = E.norm(E.wrench(E.jac(E.kin(q)), tau, .001)), guess = push ? null : E.push(HOME, F);
  rows.forEach((r, i) => bar(r, tau[i], guess && guess[i]));
  if (push) text(m < 1 ? '0 N' : `${r0(m)} N`, m < 1 ? 'No push. The joints carry only the arm.' : `pushed in. The seven joints add back up to ${r0(back)} N.`);
  else if (!game.revealed) text('? N', m < 1 ? 'A hidden push. Drag your guess until each tick sits on its bar.' : `your guess. Line each tick up with its bar, then reveal.`);
  else if (!game.tween) text(`${r0(game.err)} N`, `off, ${r0(game.ang)}° apart. The hidden push was ${r0(len(hid))} N.`);
  const k = m / MAXF; if (Math.abs(k - kCss) > .004) { grab.style.setProperty('--k', k.toFixed(3)); kCss = k }
  stage.classList.toggle('idle', !drag && m < 1 && !(game.revealed && !push));
  if (!a) { grab.hidden = tag.hidden = fx.hidden = true; return }
  a.setPose(q); a.setForce(m < 1 ? null : F, ARROW); a.setLoads(tau.map(v => clamp(Math.abs(v) / LOAD, 0, 1))); a.render();
  const tp = a.project(a.tip()), s = toScreen(F), x = clamp(tp[0] + s[0], 36, W - 36), y = clamp(tp[1] + s[1], 36, H - 36), far = Math.hypot(x - tp[0], y - tp[1]) > 22;
  put(grab, x, y); put(tag, x, y);
  anchor.setAttribute('cx', tp[0].toFixed(1)); anchor.setAttribute('cy', tp[1].toFixed(1));
  tether.setAttribute('d', `M${tp[0].toFixed(1)} ${tp[1].toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);
  if (far !== ringOff) { stage.classList.toggle('far', far); ringOff = far }
  const w = words(F);
  if (push) label(m < 1 ? 'Drag to push' : `<b>${r0(m)} N</b><span>${drag ? w : (w ? w + ' · drag me' : 'drag me')}</span>`);
  else label(m < 1 ? 'Drag your guess' : `<b>${r0(m)} N</b><span>your guess${w ? ' · ' + w : ''}</span>`);
  const right = x + 46 + tagW < W - 8, left = !right && x - 46 - tagW > 8;   // the side with room, else below or above the ring
  tag.classList.toggle('flip', left); tag.classList.toggle('below', !right && !left && y < H - 90); tag.classList.toggle('above', !right && !left && y >= H - 90);
}

/* ---------- live trace: pushed vs read back, last 3 s ---------- */
function drawTrace(now) {
  const X = t => (tw - (now - t) / SPAN * tw).toFixed(1), Y = v => (th - 3 - clamp(v / MAXF, 0, 1) * (th - 8)).toFixed(1);
  let a = '', b = '';
  for (let i = 0; i < trace.length; i += 3) { const c = i ? 'L' : 'M'; a += c + X(trace[i]) + ' ' + Y(trace[i + 1]); b += c + X(trace[i]) + ' ' + Y(trace[i + 2]) }
  a += `L${tw} ${Y(trace[trace.length - 2])}`; b += `L${tw} ${Y(trace[trace.length - 1])}`;
  trA.setAttribute('d', a); trB.setAttribute('d', b); trF.setAttribute('d', `${a}L${tw} ${th}L${X(trace[0])} ${th}Z`);
}
function sample(now) {
  const m = len(F), t0 = E.push(HOME, F), q = HOME.map((v, i) => v + t0[i] / STIFF), back = m < .01 ? 0 : E.norm(E.wrench(E.jac(E.kin(q)), E.push(q, F), .001));
  trace.push(now, m, back); while (trace.length > 6 && trace[3] < now - SPAN - 50) trace.splice(0, 3);
}

/* ---------- game: read the joints ---------- */
const best = () => { $('pBest').textContent = game.best == null ? '–' : `${r0(game.best)} N` };
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
function newRound() {
  game.round++; game.revealed = false; game.tween = null;
  const th = Math.random() * Math.PI * 2, mag = 35 + Math.random() * 70, d = toForce(Math.cos(th) * 100, Math.sin(th) * 100), n = len(d);
  game.hidden = n > .1 ? d.map(v => v / n * mag) : [0, 0, -mag];
  aim([0, 0, 0], 'glide'); stage.classList.remove('revealed', 'good', 'miss'); arrowG.classList.remove('show');
  act.textContent = 'Reveal the push'; act.setAttribute('aria-disabled', 'true'); grab.removeAttribute('aria-disabled');
  $('pRound').textContent = game.round; $('pVword').textContent = `Round ${game.round}`; $('pVline').textContent = 'Seven torques, one hidden push.';
  live.textContent = `Round ${game.round}. A hidden push. Read the seven joint torques and drag your guess.`; dirty = true;
}
function placeArrow() {
  const a = A.push, h = game.hidden; if (!a || !h || !game.revealed) return;
  a.setPose(HOME); const t = a.tip(), p0 = a.project(t);
  const end = (f, gap) => { const n = len(f); if (n < 1) return null; const L = Math.min(.42, .045 * Math.sqrt(n) * ARROW), p = a.project(t.map((v, i) => v + f[i] / n * L)), dx = p[0] - p0[0], dy = p[1] - p0[1], dl = Math.hypot(dx, dy) || 1;
    return { p, ux: dx / dl, uy: dy / dl, lx: p[0] + dx / dl * (gap + Math.abs(dx / dl) * 40), ly: p[1] + dy / dl * (gap + 10) } };
  const e = end(h, 18); if (!e) return;
  const hx = e.p[0] - e.ux * 13, hy = e.p[1] - e.uy * 13, px = -e.uy * 6.5, py = e.ux * 6.5, d = `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)}L${hx.toFixed(1)} ${hy.toFixed(1)}`;
  shaft.setAttribute('d', d); halo.setAttribute('d', d);
  head.setAttribute('d', `M${e.p[0].toFixed(1)} ${e.p[1].toFixed(1)}L${(hx + px).toFixed(1)} ${(hy + py).toFixed(1)}L${(hx - px).toFixed(1)} ${(hy - py).toFixed(1)}Z`);
  const lab = (el, s, o) => { el.textContent = s; const w = s.length * 6.7 + 24, x = clamp(o.lx, w / 2 + 8, W - w / 2 - 8), y = clamp(o.ly, 22, H - 22); el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)` };
  lab(labT, `Hidden · ${r0(len(h))} N`, e);
  const g = end(F, 18); if (g) lab(labG, `You · ${r0(len(F))} N`, g); labG.classList.toggle('none', !g); put(pulse, p0[0], p0[1]);
  // the angle between the two arrows, drawn as a small arc at the gripper
  const a1 = Math.atan2(e.uy, e.ux), a2 = g ? Math.atan2(g.uy, g.ux) : a1; let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const R = clamp(Math.min(Math.hypot(e.p[0] - p0[0], e.p[1] - p0[1]), g ? Math.hypot(g.p[0] - p0[0], g.p[1] - p0[1]) : 0) * .55, 18, 46), pt = (an, r) => [p0[0] + Math.cos(an) * r, p0[1] + Math.sin(an) * r];
  const show = g && Math.abs(da) > .07, [sx, sy] = pt(a1, R), [ex, ey] = pt(a2, R), [tx, ty] = pt(a1 + da / 2, R + 17);
  arc.setAttribute('d', show ? `M${sx.toFixed(1)} ${sy.toFixed(1)}A${R.toFixed(1)} ${R.toFixed(1)} 0 0 ${da > 0 ? 1 : 0} ${ex.toFixed(1)} ${ey.toFixed(1)}` : 'M0 0');
  arcT.setAttribute('x', tx.toFixed(1)); arcT.setAttribute('y', ty.toFixed(1)); arcT.textContent = show ? `${r0(game.ang)}°` : '';
}
function reveal() {
  const h = game.hidden; if (game.revealed || !h) return;
  if (len(T) < 1) { bump(tag); live.textContent = 'Drag a guess first.'; return }
  F = [...T]; V = [0, 0, 0]; moving = false; drag = null; stage.classList.remove('dragging');
  const mh = len(h), mg = len(F), err = Math.hypot(h[0] - F[0], h[1] - F[1], h[2] - F[2]);
  const ang = Math.acos(clamp((h[0] * F[0] + h[1] * F[1] + h[2] * F[2]) / (mh * mg), -1, 1)) * 180 / Math.PI;
  const lvl = err < 12 && ang < 10 ? 2 : err < 25 && ang < 22 ? 1 : 0;
  Object.assign(game, { revealed: true, err, ang, tween: { t0: performance.now(), d: still ? 0 : 900, to: err } });
  game.streak = lvl ? game.streak + 1 : 0;
  if (game.best == null || err < game.best) { game.best = err; try { localStorage.setItem('maat-push-best', err.toFixed(2)) } catch (e) { /* storage blocked */ } bump($('pBest')) }
  text('0 N', `off, ${r0(ang)}° apart. The hidden push was ${r0(mh)} N.`);
  best(); $('pStreak').textContent = game.streak; if (lvl) bump($('pStreak'));
  $('pVword').textContent = ['Not quite.', 'Close.', 'Spot on.'][lvl]; $('pVline').textContent = `${r0(err)} N off · ${r0(ang)}° apart`;
  placeArrow(); stage.classList.add('revealed', lvl ? 'good' : 'miss');
  bump($('pVerdict')); pulse.classList.remove('go'); void pulse.offsetWidth; pulse.classList.add('go');
  requestAnimationFrame(() => arrowG.classList.add('show'));
  act.textContent = 'Next push'; act.removeAttribute('aria-disabled'); grab.setAttribute('aria-disabled', 'true');
  vib(lvl === 2 ? [12, 60, 18] : lvl ? [14] : [30]);
  live.textContent = `${['Not quite', 'Close', 'Spot on'][lvl]}. The hidden push was ${r0(mh)} newtons. Your guess was ${r0(err)} newtons off and ${r0(ang)} degrees apart.`;
  dirty = true;
}
act.onclick = () => { if (game.revealed) newRound(); else reveal() };

function setMode(m) {
  if (m === mode) return; mode = m; const g = m === 'game';
  root.classList.toggle('is-game', g); segs.forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('presets').hidden = g; $('pGame').hidden = !g; $('pTrace').hidden = g; $('pVerdict').hidden = !g;
  drag = null; stage.classList.remove('dragging', 'revealed', 'good', 'miss'); arrowG.classList.remove('show'); unpress();
  grab.setAttribute('aria-label', g ? 'Your guess: drag, or use the arrow keys. Enter reveals.' : 'Push the gripper: drag, or use the arrow keys. Escape lets go.');
  if (g) { F = [0, 0, 0]; V = [0, 0, 0]; newRound(); best() }
  else { trace.length = 0; game.hidden = null; game.revealed = false; game.tween = null; grab.removeAttribute('aria-disabled'); aim([0, 0, 0], 'glide'); live.textContent = 'Push freely.' }
  dirty = true;
}
segs.forEach(b => b.onclick = () => setMode(b.dataset.m));

/* ---------- input ---------- */
const locked = () => mode === 'game' && game.revealed;
$('presets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const p = PRE[b.dataset.i];
  aim(p[1], 'glide'); chips.forEach(c => c.setAttribute('aria-pressed', c === b));
  live.textContent = len(p[1]) < 1 ? 'Let go. No push.' : `${p[0]}: ${r0(len(p[1]))} newtons.`;
};
grab.addEventListener('pointerdown', e => {
  if (locked() || !A.push || (e.pointerType === 'mouse' && e.button)) return;
  e.preventDefault(); grab.focus({ preventScroll: true }); try { grab.setPointerCapture(e.pointerId) } catch (er) { /* pointer gone */ }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, s: toScreen(F), touch: e.pointerType !== 'mouse', band: Math.min(4, Math.floor(len(F) / 30)) };
  stage.classList.add('dragging'); if (mode === 'push') unpress(); dirty = true;
});
grab.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const f = toForce(drag.s[0] + e.clientX - drag.x, drag.s[1] + e.clientY - drag.y), band = Math.min(4, Math.floor(len(f) / 30));
  aim(f, 'drag'); if (band !== drag.band && drag.touch) vib(band === 4 ? 18 : 8); drag.band = band;
});
const end = e => {
  if (!drag || e.pointerId !== drag.id) return; drag = null; stage.classList.remove('dragging');
  if (mode === 'push') aim([0, 0, 0], 'back'); else if (len(T) >= 1) act.removeAttribute('aria-disabled');
  dirty = true;
};
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => grab.addEventListener(n, end));
grab.addEventListener('keydown', e => {
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (d) {
    e.preventDefault(); if (locked()) return; const s = toScreen(T), k = (e.shiftKey ? 2 : 8) / gain;
    aim(toForce(s[0] + d[0] * k, s[1] + d[1] * k), 'drag'); unpress(); if (mode === 'game' && len(T) >= 1) act.removeAttribute('aria-disabled');
    clearTimeout(grab._t); grab._t = setTimeout(() => { live.textContent = len(T) < 1 ? 'No push.' : `${r0(len(T))} newtons, ${words(T) || 'into the screen'}.` }, 450);
  } else if (e.key === 'Escape' && !locked()) { e.preventDefault(); aim([0, 0, 0], 'back'); unpress() }
  else if (e.key === 'Enter' && mode === 'game') { e.preventDefault(); act.onclick() }
});

/* ---------- loop ---------- */
function size() {
  W = stage.clientWidth; H = stage.clientHeight; fx.setAttribute('viewBox', `0 0 ${W} ${H}`); fx.setAttribute('width', W); fx.setAttribute('height', H);
  tw = trSvg.clientWidth || tw; th = trSvg.clientHeight || th; trSvg.setAttribute('viewBox', `0 0 ${tw} ${th}`);
  if (A.push) { A.push.setView(W / H < .95 ? Object.assign({}, PV, { dist: 3.2, tx: .4, tz: .4 }) : PV); basis(); placeArrow() } dirty = true;
}
warm(() => { arm('push', 'c2', 'light'); size() });
on('resize', size);
on('frame', (now, dt) => {
  if (!near('push')) return;
  if (A.push === undefined) { arm('push', 'c2', 'light'); size() }
  if (!started && near('push', -Math.min(320, G.vh * .4))) { started = true; if (mode === 'push' && !drag && len(T) < 1) aim([-25, 0, -60], 'glide') }
  const changed = step(dt);
  if (game.tween) { const g = game.tween, k = g.d ? clamp((now - g.t0) / g.d, 0, 1) : 1; text(`${r0(g.to * (1 - Math.pow(1 - k, 3)))} N`, bS); if (k >= 1) { game.tween = null; dirty = true } }
  if (changed || dirty) { draw(); dirty = false; lastChange = now }
  if (mode === 'push' && (now - lastChange < SPAN + 200 || !trace.length)) { sample(now); drawTrace(now) }
});
}
