/* Second robot: a low-cost OpenManipulator-X servo arm from the public NAD dataset, force read from motor current alone.
   Six held-out pushes. Each draws as three stacked lanes (x, y, z) on one canvas: the fixture sensor as a soft area, Maat as a line.
   Hover, drag or tap to read a moment, or play a sweep through the push. The data loads as the section nears the viewport. */
{
const { $, still, clamp, near, on } = window.Maat;
const sec = $('arms'), cv = $('c5'), card = sec.querySelector('.a-demo'), tabs = $('aTabs'), sv = $('aScrub'), msg = $('aMsg'), play = $('aPlay');
const btns = [...tabs.querySelectorAll('[role=tab]')], rows = [...$('aRead').querySelectorAll('.a-row')].map(r => ({ s: r.querySelector('.s b'), m: r.querySelector('.m b'), g: r.querySelector('.g b') }));
const AX = ['x', 'y', 'z'], TEAL = '#0f9d8b', INK = '#202121', PAPER = '#f3f4f3', SPEED = 1.5, T = 10, B = 28, G = 16; /* T, B, G match .a-read in arms.css */
const root = getComputedStyle(document.documentElement), MONO = root.getPropertyValue('--mono').trim() || 'monospace', SERIF = root.getPropertyValue('--serif').trim() || 'serif';
let P = [], DT = 3 / 58.8, seg = 0, S = null, pos = 0, playing = false, asked = false, dirty = false, seen = false, was = false;
let rv = still ? 1 : 0, g0 = -1, ctx = null, W = 0, H = 0, lastI = -1;
const last = {}, put = (el, k, v) => { if (last[k] !== v) { last[k] = v; el.textContent = v } };
const sg = (v, d = 2) => { const r = +v.toFixed(d); return (r < 0 ? '−' : '') + Math.abs(r).toFixed(d) };
const dur = () => (S.n - 1) * DT;

/* ---------- data: the drawn sensor is a centred 5-sample mean; every error uses the raw readings ---------- */
const smooth = a => a.map((_, i) => { const o = [0, 0, 0], s = Math.max(0, i - 2), e = Math.min(a.length - 1, i + 2); for (let j = s; j <= e; j++) for (let k = 0; k < 3; k++) o[k] += a[j][k]; return o.map(v => v / (e - s + 1)) });
const mae = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) for (let k = 0; k < 3; k++) s += Math.abs(a[i][k] - (b ? b[i][k] : 0)); return s / (3 * a.length) };
function prep(g) {
  const raw = g.sensor, sen = smooth(raw), n = raw.length; let pk = 0, big = -1, lo = 0, hi = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) if (Math.abs(sen[i][k]) > big) { big = Math.abs(sen[i][k]); pk = i }
  for (const a of [sen, g.maat]) for (const r of a) for (const v of r) { if (v < lo) lo = v; if (v > hi) hi = v }
  const pad = (hi - lo) * .08;
  return { name: g.name.replace(/^push\s*/i, ''), raw, sen, maat: g.maat, n, pk, lo: lo - pad, hi: hi + pad, err: mae(raw, g.maat), zero: mae(raw) };
}
const at = (a, k) => { const i = Math.min(Math.floor(pos), S.n - 1), j = Math.min(i + 1, S.n - 1), f = pos - i; return a[i][k] + (a[j][k] - a[i][k]) * f };

/* ---------- numbers: eased tweens on the shared frame loop ---------- */
const tw = new Map();
function setNum(el, to, dur = 700) {
  if (still || !dur) { tw.delete(el); el._v = to; el.textContent = to.toFixed(2); return }
  tw.set(el, { a: Number.isFinite(el._v) ? el._v : 0, b: to, t0: performance.now(), dur });
}
const big = sec.querySelector('.a-big');
big.addEventListener('reveal', () => { if (still) return; for (const el of big.querySelectorAll('[data-v]')) { el._v = 0; el.textContent = '0.00'; setNum(el, +el.dataset.v, 1400) } });

/* ---------- canvas: sized at device pixel ratio, drawn only when something changed ---------- */
function size() {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const r = Math.min(window.devicePixelRatio || 1, 2); W = w; H = h;
  cv.width = Math.round(w * r); cv.height = Math.round(h * r); ctx = cv.getContext('2d'); ctx.setTransform(r, 0, 0, r, 0, 0); dirty = true;
}
const nice = (r, m) => { const p = 10 ** Math.floor(Math.log10(r)) / 10; return [1, 2, 5, 10, 20, 50, 100].map(k => k * p).find(k => r / k <= m) };
function geom() {
  const L = W < 520 ? 46 : 58, R = 10, lh = (H - T - B - 2 * G) / 3, { lo, hi, n } = S;
  return { L, R, lh, x1: W - R, st: nice(hi - lo, 4), X:i => L + (W - L - R) * i / (n - 1), Y: (k, v) => T + k * (lh + G) + lh * (1 - (v - lo) / (hi - lo)) };
}
const rr = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h) };
const seg2 = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke() };
const dot = (x, y, r, c) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = PAPER; ctx.stroke() };
const tick = v => Math.abs(v) < 1e-9 ? '0' : sg(v, Number.isInteger(+v.toFixed(6)) ? 0 : 1);

function draw() {
  if (!ctx) return; ctx.clearRect(0, 0, W, H); if (!S) return;
  const { L, lh, x1, st, X, Y } = geom(), n = S.n, e = 1 - Math.pow(1 - rv, 3), xr = L + (x1 - L) * e, xc = X(pos);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const top = T + k * (lh + G), y0 = Y(k, 0);
    ctx.fillStyle = 'rgba(32,33,33,.035)'; rr(L, top, x1 - L, lh, 7); ctx.fill();
    ctx.font = `10.5px ${MONO}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1;
    for (let v = Math.ceil(S.lo / st) * st; v <= S.hi; v += st) {
      const y = Math.round(Y(k, v)) + .5, z = Math.abs(v) < 1e-9;
      ctx.strokeStyle = z ? 'rgba(32,33,33,.3)' : 'rgba(32,33,33,.08)'; seg2(L, y, x1, y);
      ctx.fillStyle = z ? '#54595a' : '#8a8f8e'; ctx.fillText(tick(v), L - 8, y);
    }
    ctx.font = `italic 23px ${SERIF}`; ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.fillText(AX[k], 4, top + lh / 2 - 2);
    ctx.save(); rr(L, top, x1 - L, lh, 7); ctx.clip(); ctx.beginPath(); ctx.rect(L, top, Math.max(0, xr - L), lh); ctx.clip();
    const pass = a => {
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.moveTo(X(0), y0); for (let i = 0; i < n; i++) ctx.lineTo(X(i), Y(k, S.sen[i][k])); ctx.lineTo(X(n - 1), y0); ctx.closePath(); ctx.fillStyle = 'rgba(32,33,33,.1)'; ctx.fill();
      ctx.beginPath(); for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(k, S.sen[i][k])); ctx.strokeStyle = 'rgba(32,33,33,.42)'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(k, S.maat[i][k])); ctx.strokeStyle = TEAL; ctx.lineWidth = 2; ctx.stroke();
    };
    if (playing) { pass(.3); ctx.beginPath(); ctx.rect(L, top, Math.max(0, xc - L), lh); ctx.clip(); pass(1) } else pass(1);
    ctx.restore();
  }
  /* time axis */
  ctx.font = `10.5px ${MONO}`; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#8a8f8e';
  const d = dur(), ts = [1, 2, 5].find(s => d / s <= (W < 520 ? 5 : 10)) || 10;
  for (let s = 0; s <= d + 1e-9; s += ts) { const x = L + (x1 - L) * s / d, lb = s + ' s', w = ctx.measureText(lb).width; ctx.textAlign = !s ? 'left' : x + w / 2 > x1 ? 'right' : 'center'; ctx.fillText(lb, !s ? L : Math.min(x, x1), H - 8) }
  /* the cursor: one line through all three lanes, a dot on each curve, the time in a chip */
  if (xc > xr + .5) return;
  const cx = Math.round(xc) + .5; ctx.strokeStyle = 'rgba(32,33,33,.55)'; ctx.lineWidth = 1; seg2(cx, T - 3, cx, H - B + 3);
  for (let k = 0; k < 3; k++) { dot(xc, Y(k, at(S.sen, k)), 3.4, INK); dot(xc, Y(k, at(S.maat, k)), 4.4, TEAL) }
  const lb = (pos * DT).toFixed(1) + ' s'; ctx.font = `500 10.5px ${MONO}`; const w = ctx.measureText(lb).width + 16, bx = clamp(xc - w / 2, L, x1 - w), by = H - B + 6;
  ctx.fillStyle = INK; rr(bx, by, w, 19, 9.5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lb, bx + w / 2, by + 10);
}

/* ---------- readout, scrubber and clock follow the cursor ---------- */
function sync() {
  if (!S) return; const i = Math.round(pos);
  sv.style.setProperty('--p', (pos / (S.n - 1) * 100).toFixed(2) + '%'); put($('aClock'), 'clk', (pos * DT).toFixed(1));
  const txt = AX.map((a, k) => { const s = at(S.sen, k), m = at(S.maat, k); put(rows[k].s, 's' + k, sg(s)); put(rows[k].m, 'm' + k, sg(m)); put(rows[k].g, 'g' + k, Math.abs(s - m).toFixed(2)); return `${a}: sensor ${sg(s)}, Maat ${sg(m)}` });
  if (i !== lastI) { lastI = i; sv.value = i; sv.setAttribute('aria-valuetext', `${(i * DT).toFixed(1)} of ${dur().toFixed(1)} seconds. ${txt.join('. ')} newtons`) }
  dirty = true;
}
const go = p => { if (!S) return; pos = clamp(p, 0, S.n - 1); sync() };
const setPlay = v => { playing = v; play.innerHTML = `<svg aria-hidden="true"><use href="#${v ? 'pause' : 'play'}"/></svg>`; play.setAttribute('aria-label', v ? 'Pause' : 'Play'); card.classList.toggle('playing', v); dirty = true };
const toggle = () => { if (!S) return; if (!playing && pos >= S.n - 1.01) pos = 0; setPlay(!playing) };
const grow = () => { if (still) { rv = 1; g0 = -1 } else { rv = 0; g0 = performance.now() } dirty = true };

/* ---------- tabs: one per push, arrow keys move between them ---------- */
function pick(i, o = {}) {
  seg = i;
  btns.forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1 });
  $('aPanel').setAttribute('aria-labelledby', btns[i].id); if (o.focus) btns[i].focus();
  const s = P[btns[i]._s]; if (!s) return; S = s; lastI = -1;
  setPlay(false); sv.max = S.n - 1; put($('aDur'), 'dur', dur().toFixed(1)); pos = S.pk; sync();
  setNum($('aMae'), S.err); setNum($('aZero'), S.zero);
  const sum = `Maat ${S.err.toFixed(2)} newtons average error per axis, against ${S.zero.toFixed(2)} for guessing zero.`;
  cv.setAttribute('aria-label', `Force on x, y and z during push ${S.name}, ${dur().toFixed(1)} seconds: the fixture sensor as a grey area, Maat as a teal line. ${sum}`);
  if (!o.quiet) $('aLive').textContent = `Push ${S.name}. ${sum}`;
  if (seen) grow();
}
tabs.addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) pick(btns.indexOf(b)) });
tabs.addEventListener('keydown', e => {
  const n = btns.length, m = { ArrowRight: seg + 1, ArrowLeft: seg - 1, Home: 0, End: n - 1 }[e.key];
  if (m === undefined) return; e.preventDefault(); pick((m + n) % n, { focus: true });
});

/* ---------- play, scrubber and keys ---------- */
play.onclick = toggle;
sv.addEventListener('input', () => { if (playing) setPlay(false); go(+sv.value) });
sv.addEventListener('keydown', e => {
  if (!S) return; if (e.key === ' ') { e.preventDefault(); toggle(); return }
  const st = e.shiftKey ? 10 : 2, m = { ArrowRight: st, ArrowUp: st, ArrowLeft: -st, ArrowDown: -st }[e.key];
  if (m === undefined) return; e.preventDefault(); if (playing) setPlay(false); go(Math.round(pos) + m);
});

/* scrub on the chart: the mouse reads on hover, touch only once the finger moves sideways or taps, so the page still scrolls */
{
  let drag = 0, x0 = 0;
  const x2p = e => { const r = cv.getBoundingClientRect(), g = geom(); return clamp((e.clientX - r.left - g.L) / (W - g.L - g.R), 0, 1) * (S.n - 1) };
  const start = e => { drag = 2; was = playing; setPlay(false); go(x2p(e)) };
  cv.addEventListener('pointerdown', e => { if (!S || !ctx || e.button > 0) return; try { cv.setPointerCapture(e.pointerId) } catch (_) {} if (e.pointerType === 'mouse') start(e); else { drag = 1; x0 = e.clientX } });
  cv.addEventListener('pointermove', e => { if (!S || !ctx) return; if (drag === 1 && Math.abs(e.clientX - x0) > 4) start(e); if (drag === 2 || (!drag && e.pointerType === 'mouse' && !playing)) go(x2p(e)) });
  cv.addEventListener('pointerup', e => { if (!S) return; if (drag === 1) start(e); if (drag === 2 && was) setPlay(true); drag = 0 });
  cv.addEventListener('pointercancel', () => { drag = 0 });
}

/* ---------- loading, reveal and the frame loop ---------- */
function load() {
  asked = true;
  fetch('data/omx_pushes.json').then(r => { if (!r.ok) throw 0; return r.json() }).then(d => {
    DT = d.step / d.hz; P = d.segments.map(prep);
    btns.forEach(b => { b._s = P.findIndex(p => p.name === b.dataset.p) });
    msg.classList.add('gone'); play.disabled = sv.disabled = false; card.classList.add('has');
    pick(seg, { quiet: true });
  }).catch(() => { asked = false; msg.textContent = 'The pushes did not load. Reload the page to try again.'; msg.classList.add('bad') });
}
card.addEventListener('reveal', () => { seen = true; if (S) grow() });
if (card.classList.contains('in')) seen = true;
new ResizeObserver(size).observe(cv);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true });

on('frame', (now, ms) => {
  for (const [el, s] of tw) { const k = clamp((now - s.t0) / s.dur, 0, 1); el._v = s.a + (s.b - s.a) * (1 - Math.pow(1 - k, 4)); el.textContent = el._v.toFixed(2); if (k === 1) tw.delete(el) }
  if (!asked && !msg.classList.contains('bad') && near('arms', 1600)) load();
  if (!near('arms', 80)) return;
  if (!ctx) size();
  if (S && playing) { pos += ms / 1000 * SPEED / DT; if (pos >= S.n - 1) { pos = S.n - 1; setPlay(false) } sync() }
  if (g0 >= 0 && rv < 1) { rv = clamp((now - g0) / 1100, 0, 1); dirty = true }
  if (dirty) { dirty = false; draw() }
});
}
