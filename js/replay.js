/* Replay studio: any recorded run, force recovered live, the real sensor hidden until the visitor switches it on.
   Turn the arm, scrub on the charts, jump between contact moments, then reveal the sensor and grade the run. */
{
const { $, E, still, clamp, mix, ease, goTo, near, A, arm, step, path, kAt, qAt, runs, on } = window.Maat;
const TH = 25, RV = { az: -.95, el: .16, dist: 3, tx: .25, ty: 0, tz: .4 }, EL = [-.12, 1.2], DIST = [2.15, 5.2];
const TEAL = '#2fe0c8', FAC = '#7a8081', OWN = '#5d6364';
const sec = $('replay'), cv = $('c3'), view = cv.parentElement, sv = $('scrub'), ftag = $('ftag');

let cur = null, res = null, idx = -1, rk = 0, clock = 0, playing = !still, speed = 1, joint = 1, showS = false;
let sM = [], vM = [], sc = null, vc = null, ev = [], order = [], evOn = -2, resume = false;
let guess = null, gMax = 200, dirty = false, from = null, tw0 = 0, shown = null, count = null, hovK = null, hovId = null, tagOn = null;
const last = {}, put = (el, k, v) => { if (last[k] !== v) { last[k] = v; el.textContent = v } };
const s1 = ms => (ms / 1000).toFixed(1), end = () => cur.t[cur.t.length - 1];
const nearK = tt => { let k = kAt(cur.t, tt); if (k < cur.t.length - 1 && tt - cur.t[k] > cur.t[k + 1] - tt) k++; return k };

/* ---------- contact moments: stretches where the recovered force passes 25 N ---------- */
function events(t, m) {
  const out = []; let s = -1;
  for (let i = 0; i <= m.length; i++) {
    const up = i < m.length && m[i] > TH;
    if (up && s < 0) s = i;
    if (!up && s >= 0) { const p = out[out.length - 1]; if (p && t[s] - t[p.b] < 400) p.b = i - 1; else out.push({ a: s, b: i - 1 }); s = -1 }
  }
  for (const e of out) { e.p = e.a; for (let i = e.a; i <= e.b; i++) if (m[i] > m[e.p]) e.p = i; e.peak = m[e.p] }
  return out;
}

/* ---------- controls ---------- */
$('jj').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => `<button type="button" data-j="${i}" aria-label="Joint ${i + 1}" aria-pressed="${i === joint}">${i + 1}</button>`).join('');
$('jj').onclick = e => { const b = e.target.closest('button'); if (!b) return; joint = +b.dataset.j; for (const c of $('jj').children) c.setAttribute('aria-pressed', c === b); charts('log') };
$('rSpeed').onclick = e => { const b = e.target.closest('button'); if (!b) return; speed = +b.dataset.s; for (const c of $('rSpeed').children) c.setAttribute('aria-pressed', c === b) };
const setPlay = v => { playing = v; $('pp').innerHTML = `<svg aria-hidden="true"><use href="#${v ? 'pause' : 'play'}"/></svg>`; $('pp').setAttribute('aria-label', v ? 'Pause' : 'Play') };
const toggle = () => { if (!cur) return; if (!playing && rk >= cur.t.length - 1) seek(0); setPlay(!playing) };
$('pp').onclick = toggle; setPlay(playing);
function seek(k) { if (!cur) return; rk = clamp(k, 0, cur.t.length - 1); clock = cur.t[rk]; tick() }
sv.addEventListener('input', () => { if (playing) { resume = true; setPlay(false) } seek(+sv.value) });
sv.addEventListener('change', () => { if (resume) { resume = false; setPlay(true) } });
$('rev').onclick = () => sensor(!showS);
$('prevRun').onclick = () => go(-1); $('nextRun').onclick = () => go(1);
$('rEvents').onclick = e => { const b = e.target.closest('button'); if (!b) return; setPlay(false); seek(ev[+b.dataset.e].p) };
function go(d) { if (!order.length) return; const p = order.indexOf(idx); load(order[(p + d + order.length) % order.length]); setPlay(true) }
function jump(d) { const e = d > 0 ? ev.find(e => e.p > rk) : [...ev].reverse().find(e => e.p < rk); if (e) { setPlay(false); seek(e.p) } }
function sensor(v) {
  showS = v; $('rev').setAttribute('aria-checked', v); $('skey').classList.toggle('off', !v);
  $('nSw').classList.toggle('lit', v); charts(v ? 'sen' : false); verdict(v); tick();
}

/* ---------- load a run ---------- */
function load(i) {
  if (!runs[i]) return;
  if (shown && !still) { from = shown.slice(); tw0 = performance.now() }
  idx = i; guess = null; cur = runs[i]; res = E.recover(cur); $('run').value = i; sv.max = cur.t.length - 1;
  vM = cur.vendor.map(E.norm); sM = cur.sensor.map(E.norm); sc = E.score(res.mag, sM); vc = E.score(vM, sM);
  ev = events(cur.t, res.mag); evOn = -2; put($('rDur'), 'dur', s1(end()));
  const n = Math.max(1, cur.t.length - 1);
  $('rMarks').innerHTML = ev.map(e => `<span style="left:calc(9px + (100% - 18px) * ${(e.a / n).toFixed(4)});width:max(3px, calc((100% - 18px) * ${((e.b - e.a) / n).toFixed(4)}))"></span>`).join('');
  const list = ev.length > 6 ? [...ev].sort((a, b) => b.peak - a.peak).slice(0, 6).sort((a, b) => a.a - b.a) : ev;
  $('rEvents').innerHTML = list.length ? list.map(e => `<button type="button" class="chip" data-e="${ev.indexOf(e)}" aria-current="false" aria-label="Jump to ${s1(cur.t[e.p])} seconds, ${e.peak.toFixed(0)} newtons">${s1(cur.t[e.p])} s · ${e.peak.toFixed(0)} N</button>`).join('')
    : `<span class="rnone">No contact above ${TH} N in this run.</span>`;
  const pk = res.mag.indexOf(Math.max(...res.mag)); rk = Math.max(0, pk - 25); clock = cur.t[rk];
  unhover(); charts(true); verdict(showS); tick();
}

/* ---------- charts: rebuilt only when the run, joint, sensor or size changes ---------- */
function chart(svg, series, o, draw) {
  const t = cur.t, w = svg.clientWidth || 600, h = svg.clientHeight || 190, L = 44, R = 10, B = 24, P = 8, T = end() || 1, f = v => v.toFixed(1);
  const all = series.flatMap(s => s.y); let lo = o.zero ? 0 : Math.min(...all), hi = Math.max(...all, o.zero ? TH * 1.4 : -Infinity);
  const pad = (hi - lo) * .08 || 1; hi += pad; if (!o.zero) lo -= pad;
  const X = v => L + (w - L - R) * v / T, Y = v => P + (h - B - P) * (1 - (v - lo) / (hi - lo)), st = step(hi - lo);
  let g = '';
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) g += `<path class="gr" d="M${L} ${f(Y(v))}H${w - R}"/><text x="${L - 8}" y="${f(Y(v) + 4)}" text-anchor="end">${+v.toFixed(1)}</text>`;
  const ts = [1, 2, 5, 10, 20].find(k => T / 1000 / k <= (w < 520 ? 5 : 8)) || 50; for (let v = 0; v <= T / 1000 - ts * .3; v += ts) g += `<text x="${f(X(v * 1000))}" y="${h - 5}" text-anchor="${v ? 'middle' : 'start'}">${+v.toFixed(1)}s</text>`;
  g += `<g class="bands${draw === true ? ' fade' : ''}">${ev.map(e => `<rect x="${f(X(t[e.a]))}" y="${P}" width="${f(Math.max(2, X(t[e.b]) - X(t[e.a])))}" height="${h - B - P}" rx="3"/>`).join('')}</g>`;
  if (o.zero) g += `<path class="thr" d="M${L} ${f(Y(TH))}H${w - R}"/><text class="thr-l" x="${w - R - 2}" y="${f(Y(TH) - 6)}" text-anchor="end">${TH} N</text>`;
  g += series.map((s, i) => `<path class="ln ${s.k}${draw === true || draw === s.k ? ' draw' : ''}" pathLength="1" stroke="${s.c}" stroke-width="${s.w}" style="--d:${(i * .08).toFixed(2)}s" d="${path(t, s.y, X, Y)}"/>`).join('');
  g += `<g class="cur"><path d="M0 ${P}V${h - B}"/><circle r="4" fill="${o.dot.c}"/></g><g class="hov"><path d="M0 ${P}V${h - B}"/>${series.map(s => `<circle r="3.5" stroke="${s.c}"/>`).join('')}</g>`;
  svg.innerHTML = g;
  svg._m = { X, Y, L, R, w, T, series, dot: o.dot, cur: svg.querySelector('.cur'), cd: svg.querySelector('.cur circle'), hov: svg.querySelector('.hov'), hd: [...svg.querySelectorAll('.hov circle')] };
}
function charts(draw) {
  if (!cur) return;
  const log = { k: 'log', y: cur.tau.map(r => r[joint]), c: '#fff', w: 1.4 }, us = { k: 'us', y: res.mag, c: TEAL, w: 2.2 };
  chart($('p1'), [{ k: 'own', y: res.self.map(r => r[joint]), c: OWN, w: 3 }, log], { dot: log }, draw);
  chart($('p2'), [{ k: 'fac', y: vM, c: FAC, w: 1.3 }, ...(showS ? [{ k: 'sen', y: sM, c: '#fff', w: 1.4 }] : []), us], { zero: true, dot: us }, draw);
  cursor(); if (hovK !== null) hover(hovK, hovId);
}
function cursor() {
  for (const id of ['p1', 'p2']) { const m = $(id)._m; if (!m) continue; m.cur.setAttribute('transform', `translate(${m.X(cur.t[rk]).toFixed(1)} 0)`); m.cd.setAttribute('cy', m.Y(m.dot.y[rk]).toFixed(1)) }
}
const row = (c, l, v) => `<div><s style="--c:${c}"></s><span>${l}</span><b>${v}</b></div>`;
function hover(k, id) {
  hovK = k; hovId = id;
  for (const sid of ['p1', 'p2']) { const m = $(sid)._m; if (!m) continue; m.hov.setAttribute('transform', `translate(${m.X(cur.t[k]).toFixed(1)} 0)`); m.hov.classList.add('on'); m.series.forEach((s, i) => m.hd[i].setAttribute('cy', m.Y(s.y[k]).toFixed(1))) }
  const m = $(id)._m, x = m.X(cur.t[k]), tp = $(id === 'p1' ? 't1' : 't2'), other = $(id === 'p1' ? 't2' : 't1');
  tp.innerHTML = id === 'p1'
    ? `<p>${(cur.t[k] / 1000).toFixed(2)} s · joint ${joint + 1}</p>` + row('#fff', 'Logged', `${cur.tau[k][joint].toFixed(1)} Nm`) + row(OWN, 'Arm’s own', `${res.self[k][joint].toFixed(1)} Nm`) + row(TEAL, 'Left for contact', `${res.contact[k][joint].toFixed(1)} Nm`)
    : `<p>${(cur.t[k] / 1000).toFixed(2)} s</p>` + row(TEAL, 'Maat', `${res.mag[k].toFixed(1)} N`) + row('#fff', 'Real sensor', showS ? `${sM[k].toFixed(1)} N` : 'hidden') + row(FAC, 'Factory reading', `${vM[k].toFixed(1)} N`);
  const tw = tp.offsetWidth; let tx = x + 14; if (tx + tw > m.w) tx = x - 14 - tw; tp.style.setProperty('--x', clamp(tx, 0, Math.max(0, m.w - tw)).toFixed(1) + 'px'); tp.classList.add('on'); other.classList.remove('on');
}
function unhover() { hovK = hovId = null; for (const id of ['p1', 'p2']) { const m = $(id)._m; if (m) m.hov.classList.remove('on') } $('t1').classList.remove('on'); $('t2').classList.remove('on') }

/* scrub on either chart: mouse at once, touch only once the finger moves sideways or taps, so the page still scrolls */
for (const id of ['p1', 'p2']) {
  const s = $(id); let drag = 0, was = false, x0 = 0;
  const at = e => { const r = s.getBoundingClientRect(), m = s._m; return nearK(clamp((e.clientX - r.left - m.L) / (m.w - m.L - m.R), 0, 1) * m.T) };
  const start = e => { drag = 2; was = playing || resume; resume = false; setPlay(false); const k = at(e); seek(k); hover(k, id) };
  s.addEventListener('pointerdown', e => { if (!cur || !s._m || e.button > 0) return; try { s.setPointerCapture(e.pointerId) } catch (_) {} if (e.pointerType === 'mouse') start(e); else { drag = 1; x0 = e.clientX } });
  s.addEventListener('pointermove', e => { if (!cur || !s._m) return; if (drag === 1 && Math.abs(e.clientX - x0) > 4) start(e); const k = at(e); if (drag === 2) { seek(k); hover(k, id) } else if (e.pointerType === 'mouse') hover(k, id) });
  const up = e => { if (drag === 1 && e.type === 'pointerup') start(e); if (drag === 2 && was) setPlay(true); drag = 0; if (e.pointerType !== 'mouse') unhover() };
  s.addEventListener('pointerup', up); s.addEventListener('pointercancel', e => { drag = 0; up(e); unhover() });
  s.addEventListener('pointerleave', e => { if (!drag && e.pointerType === 'mouse') unhover() });
}

/* ---------- the verdict, only once the sensor is on ---------- */
function verdict(animate) {
  const box = $('rVerdict');
  if (!showS) { count = null; box.className = 'verdict'; box.innerHTML = `<p class="v-off">The sensor is hidden. Watch the teal line, make your call, then switch the sensor on to grade this run.</p>
    <div class="vguess"><label for="rGuess">Your guess: how hard does the real sensor peak?</label><div><input id="rGuess" class="range" type="range" min="0" max="${gMax}" step="1" value="${guess ?? 0}" style="--p:${(guess ?? 0) / gMax * 100}%" aria-valuetext="${guess === null ? 'No guess yet' : guess + ' newtons'}"><output id="rGuessV" for="rGuess">${guess === null ? '–' : guess + ' N'}</output></div></div>`;
    const g = $('rGuess'); g.oninput = () => { guess = +g.value; g.style.setProperty('--p', guess / gMax * 100 + '%'); $('rGuessV').textContent = guess + ' N'; g.setAttribute('aria-valuetext', guess + ' newtons') }; return }
  if (!cur) return;
  const hit = sc.hit !== null, a = hit ? sc.hit : sc.all, b = hit ? vc.hit : vc.all, mx = Math.max(a, b, 1e-9), go = animate && !still;
  const head = !hit ? 'Almost nothing touches the arm in this run' : a.toFixed(1) === b.toFixed(1) ? 'Maat and the factory reading <i>tie</i> here' : a < b ? 'Maat <i>closer</i> than the factory reading' : 'Factory reading <i>closer</i> on this run';
  const bar = (k, l, v) => `<div class="vbar ${k}"><span>${l}</span><span class="vtr"><span class="vfill" style="--w:${go ? 0 : (v / mx).toFixed(3)}" data-w="${(v / mx).toFixed(3)}"></span></span><b><span data-v="${v}">${go ? '0.0' : v.toFixed(1)}</span> N</b></div>`;
  box.className = 'verdict on';
  box.innerHTML = `<p class="v-h">${head}</p><div class="vbars">${bar('us', 'Maat error', a)}${bar('fac', 'Factory error', b)}</div>
    <div class="vpeak"><span>Peak</span><span>sensor <b>${Math.max(...sM).toFixed(0)} N</b></span><span class="us">Maat <b>${Math.max(...res.mag).toFixed(0)} N</b></span>${guess === null ? '' : `<span>your guess <b>${guess} N</b> · ${Math.abs(guess - Math.max(...sM)).toFixed(0)} N off</span>`}</div>
    <p class="note">${hit ? `Average gap to the real sensor while it reads over 10 N (${sc.n} of ${sM.length} samples).` : 'The sensor never reads over 10 N, so this is the average gap over the whole run.'}</p>`;
  if (go) { count = { t0: performance.now(), els: [...box.querySelectorAll('[data-v]')] }; requestAnimationFrame(() => requestAnimationFrame(() => box.querySelectorAll('.vfill').forEach(f => f.style.setProperty('--w', f.dataset.w)))) }
}

/* ---------- the playhead: readouts, cursor, contact chips, arm ---------- */
function tick(now = performance.now()) {
  if (!cur) return; const n = Math.max(1, cur.t.length - 1), m = res.mag[rk];
  sv.value = rk; sv.style.setProperty('--p', (rk / n * 100).toFixed(2) + '%');
  const c = s1(cur.t[rk]); if (last.clock !== c) { put($('rClock'), 'clock', c); sv.setAttribute('aria-valuetext', `${c} of ${s1(end())} seconds`) }
  put($('nP'), 'nP', m.toFixed(0)); put($('nS'), 'nS', showS ? sM[rk].toFixed(0) : '··'); put($('nV'), 'nV', vM[rk].toFixed(0));
  const on = ev.findIndex(e => rk >= e.a && rk <= e.b);
  if (on !== evOn) { evOn = on; [...$('rMarks').children].forEach((s, i) => s.classList.toggle('on', i === on)); for (const b of $('rEvents').querySelectorAll('button')) b.setAttribute('aria-current', +b.dataset.e === on) }
  cursor(); armSync(now);
}
function armSync(now) {
  const a = A.replay; if (!a || !cur) return;
  let q = playing ? qAt(cur, clock).q : cur.q[rk];
  if (from) { const p = (now - tw0) / 750; if (p >= 1) from = null; else { const e = ease(p); q = q.map((v, i) => mix(from[i], v, e)) } }
  shown = q; const m = res.mag[rk];
  a.setPose(q); a.setForce(m > 6 ? res.force[rk] : null, .8); a.setLoads(res.contact[rk].map(v => clamp(Math.abs(v) / 30, 0, 1)));
  dirty = true; placeTag();
}
function placeTag() {
  const a = A.replay; if (!a || !cur) return; const m = res.mag[rk], show = m > 6;
  if (show !== tagOn) { tagOn = show; ftag.classList.toggle('on', show) }
  if (!show) return; const p = a.project(a.tip());
  ftag.style.transform = `translate3d(${(p[0] + 18).toFixed(1)}px,${(p[1] - 34).toFixed(1)}px,0)`; put($('ftagN'), 'tag', m.toFixed(0));
}

/* ---------- turn and zoom the arm, with a little inertia ---------- */
const vw = { ...RV }, vt = { ...RV }, P = new Map(); let vaz = 0, vel = 0, tMv = 0, pinch0 = 0, dist0 = 0, homeOff = false, hinted = false;
const seen = () => { if (!hinted) { hinted = true; $('rHint').classList.add('gone') } };
const spread = () => { const [p, q] = [...P.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]) };
const zoom = k => { vt.dist = clamp(vt.dist * k, ...DIST); seen() };
function homeView() { const d = vw.az - RV.az; vw.az = RV.az + d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI; Object.assign(vt, RV); vaz = vel = 0 }
$('rHome').onclick = homeView; cv.addEventListener('dblclick', homeView);
cv.addEventListener('pointerdown', e => {
  if (e.button > 0) return; P.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId) } catch (_) {}
  vaz = vel = 0; tMv = e.timeStamp; if (P.size === 2) { pinch0 = spread(); dist0 = vt.dist } view.classList.add('grab'); seen();
});
cv.addEventListener('pointermove', e => {
  const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]);
  if (P.size === 1) { const dt = Math.max(8, e.timeStamp - tMv), a = -dx * .0085, b = dy * .006; tMv = e.timeStamp; vt.az += a; vt.el = clamp(vt.el + b, ...EL); vaz = mix(vaz, a / dt, .6); vel = mix(vel, b / dt, .6) }
  else if (P.size === 2) vt.dist = clamp(dist0 * pinch0 / Math.max(20, spread()), ...DIST);
});
const lift = e => { if (!P.delete(e.pointerId)) return; if (P.size < 2) pinch0 = 0; if (!P.size) { view.classList.remove('grab'); if (still || e.timeStamp - tMv > 90 || e.type === 'pointercancel') vaz = vel = 0 } };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('lostpointercapture', lift);
/* wheel zooms inside the view; at the zoom limit the page scrolls on as usual */
view.addEventListener('wheel', e => {
  const k = Math.exp(e.deltaY * (e.deltaMode ? .06 : .0016)), nd = clamp(vt.dist * k, ...DIST);
  if (Math.abs(nd - vt.dist) < 1e-4 && Math.abs(vw.dist - vt.dist) < .02) return;
  e.preventDefault(); vt.dist = nd; seen();
}, { passive: false });
function orbit(dt) {
  if (!P.size && (vaz || vel)) {
    vt.az += vaz * dt; vt.el = clamp(vt.el + vel * dt, ...EL); const f = Math.pow(.935, dt / 16); vaz *= f; vel *= f;
    if (Math.abs(vaz) < 2e-6 && Math.abs(vel) < 2e-6) vaz = vel = 0;
  }
  const k = still ? 1 : 1 - Math.pow(.74, dt / 16); let ch = false;
  for (const p of ['az', 'el', 'dist']) { const d = vt[p] - vw[p]; if (d) { vw[p] = Math.abs(d) < 1e-4 ? vt[p] : vw[p] + d * k; ch = true } }
  if (ch && A.replay) { A.replay.setView(vw); dirty = true; placeTag() }
  const off = Math.abs(vt.az - RV.az) + Math.abs(vt.el - RV.el) + Math.abs(vt.dist - RV.dist) > .01;
  if (off !== homeOff) { homeOff = off; $('rHome').disabled = !off }
}

/* ---------- keyboard, whenever focus is inside the studio ---------- */
sec.addEventListener('keydown', e => {
  if (!cur || e.metaKey || e.ctrlKey || e.altKey) return;
  const tg = e.target.tagName, k = e.key; if (tg === 'SELECT' || tg === 'TEXTAREA') return;
  if (k === ' ') { if (tg === 'BUTTON') return; toggle() }
  else if (k === 'ArrowLeft' || k === 'ArrowRight') { if (tg === 'INPUT') return; const d = k === 'ArrowRight' ? 1 : -1; if (e.shiftKey) jump(d); else { setPlay(false); seek(nearK(clamp(cur.t[rk] + d * 500, 0, end()))) } }
  else if (k === 'n' || k === 'N') go(1);
  else if (k === 'p' || k === 'P') go(-1);
  else if (k === 's' || k === 'S') sensor(!showS);
  else if (k === 'r' || k === 'R') homeView();
  else if (k === '+' || k === '=') zoom(1 / 1.15);
  else if (k === '-' || k === '_') zoom(1.15);
  else return;
  e.preventDefault();
});

/* ---------- wiring ---------- */
const make = () => { if (arm('replay', 'c3', 'dark')) A.replay.setView(vw); armSync(performance.now()) };
Maat.warm(make);
on('data', d => {
  for (const c of [7, 6]) {
    const g = document.createElement('optgroup'); g.label = c === 7 ? 'Setup B' : 'Setup A';
    d.forEach((r, i) => { if (r.cfg !== c) return; const [a, b, s] = r.id.split('-'), o = document.createElement('option'); o.value = i; o.textContent = `T${a.slice(1)} · op ${b.slice(1)} · take ${s.slice(1)} · ${s1(r.t[r.t.length - 1])} s`; g.append(o); order.push(i) });
    $('run').append(g);
  }
  gMax = Math.ceil(Math.max(...d.map(r => Math.max(...r.sensor.map(E.norm)))) / 50) * 50 || 200;
  $('run').onchange = e => { load(+e.target.value); setPlay(true) };
  load(Math.max(0, d.findIndex(r => r.cfg === 7 && r.id === 'T1-U14-S4')));
});
on('dataError', () => { $('rVerdict').innerHTML = '<p class="v-off">The recorded runs did not load. Reload the page to try again.</p>' });
on('replay', i => { load(i); setPlay(true); goTo(sec) });
on('frame', (now, dt) => {
  if (!near('replay', 40)) return;
  if (A.replay === undefined) make();
  if (cur && playing) { clock += dt * speed; if (clock >= end()) clock = 0; rk = kAt(cur.t, clock); tick(now) }
  else if (from) armSync(now);
  orbit(dt);
  if (count) { const p = clamp((now - count.t0) / 1100, 0, 1), e = 1 - Math.pow(1 - p, 3); for (const el of count.els) el.textContent = (+el.dataset.v * e).toFixed(1); if (p >= 1) count = null }
  if (dirty && A.replay) { A.replay.render(); dirty = false }
});
on('resize', () => { unhover(); charts(false); placeTag(); dirty = true });
}
