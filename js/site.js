/* Maat — page behaviour: smooth scroll, scroll scenes, the four 3D arms and the live demos. */
{
const $ = id => document.getElementById(id), E = window.MaatEngine;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t), band = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const fmt = (v, d = 0) => (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toFixed(d);
const HOME = [0, .6, 0, -1.4, 0, 1.0, 0];

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!still && window.Lenis) lenis = new Lenis({ lerp: .085, wheelMultiplier: .95, touchMultiplier: 1.15 });
const goTo = (el, instant) => { if (lenis && !instant) lenis.scrollTo(el, { duration: 1.6, easing: t => 1 - Math.pow(1 - t, 4) }); else el.scrollIntoView() };
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const t = document.querySelector(a.getAttribute('href')); if (!t) return;
  e.preventDefault(); goTo(t); history.replaceState(null, '', a.getAttribute('href'));
});

/* ---------- geometry cache, so scroll frames never measure layout ---------- */
const G = {}; const geo = () => { for (const id of ['top', 'method', 'push', 'replay', 'proof']) { const el = $(id); G[id] = { top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight } } G.vh = innerHeight };
const prog = id => clamp((scrollY - G[id].top) / Math.max(1, G[id].h - G.vh), 0, 1);
const near = (id, m = 200) => scrollY + G.vh > G[id].top - m && scrollY < G[id].top + G[id].h + m;

/* ---------- reveal on scroll ---------- */
const rv = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); e.target.dispatchEvent(new Event('reveal')) } }), { threshold: .14, rootMargin: '0px 0px -6% 0px' });
document.querySelectorAll('[data-r]').forEach(el => rv.observe(el));

/* ---------- nav ---------- */
let lastY = 0; const nav = $('nav');
function navTick() { const y = scrollY; nav.classList.toggle('small', y > G.vh * .55); if (Math.abs(y - lastY) > 4) { nav.classList.toggle('up', y > lastY && y > G.vh * 1.2 && !nav.contains(document.activeElement)); lastY = y } }

/* ---------- 3D arms, made one at a time so the page never stalls ---------- */
const A = {};
function arm(key, id, theme, extra) {
  if (A[key] !== undefined) return A[key];
  let a = null; try { a = window.MaatArm && window.MaatArm.create($(id), Object.assign({ theme, maxPixelRatio: 1.75 }, extra)) } catch (e) { a = null }
  if (a) { a.setTheme(theme); a.resize() } else $(id).style.display = 'none';
  A[key] = a; return a;
}
const idle = f => (window.requestIdleCallback || (g => setTimeout(g, 60)))(f, { timeout: 1500 });

/* ---------- hero ---------- */
const HV = [{ az: -1, el: .02, dist: 1.16, tx: .06, ty: -.02, tz: .6 }, { az: .85, el: .3, dist: 1.9, tx: .1, ty: 0, tz: .6 }];
let heroP = -1, heroDraw = 0;
function hero(now) {
  const p = prog('top'), a = A.hero, t = ease(p), drift = still ? 0 : Math.sin(now / 2800) * .03, moved = p !== heroP;
  if (!moved && now - heroDraw < 33) return; heroDraw = now;
  if (moved) {
    const out = clamp(1 - p * 3.4, 0, 1), inn = band(p, .4, .62) * (1 - band(p, .9, 1));
    $('hTitle').style.opacity = out; $('hTitle').style.transform = `translate3d(0,${-p * 120}px,0)`;
    $('hFoot').style.opacity = clamp(1 - p * 4.5, 0, 1); $('hFoot').style.visibility = p > .24 ? 'hidden' : 'visible';
    $('cue').style.opacity = clamp(1 - p * 8, 0, 1);
    $('hSecond').style.opacity = inn; $('hSecond').style.transform = `translate3d(0,${(1 - band(p, .4, .62)) * 30}px,0)`;
    heroP = p;
  }
  if (!a) return;
  const v = {}; for (const k in HV[0]) v[k] = mix(HV[0][k], HV[1][k], t);
  if (G.vh > innerWidth) { v.dist *= 1.55; v.tx += mix(.12, 0, t) }
  const glow = band(p, .42, .7);
  a.setView(v); a.setPose([mix(0, .9, t) + drift, mix(.6, .25, t), 0, mix(-1.4, -1.9, t) + drift, 0, mix(1, 1.3, t), 0]);
  a.setLoads(HOME.map((_, i) => glow * (.35 + .65 * Math.abs(Math.sin(i * 1.7 + now / 900 * !still))))); a.render();
}

/* ---------- push ---------- */
let F = [-25, 0, -60], pushDirty = true;
const PRE = [['Press down', [0, 0, -80]], ['Side knock', [0, 70, 0]], ['Pull forward', [75, 0, 0]], ['Let go', [0, 0, 0]]];
$('presets').innerHTML = PRE.map((p, i) => `<button class="chip" data-i="${i}" aria-pressed="false">${p[0]}</button>`).join('');
$('presets').onclick = e => { const b = e.target.closest('button'); if (!b) return; F = [...PRE[b.dataset.i][1]]; pushDirty = true; [...$('presets').children].forEach(c => c.setAttribute('aria-pressed', c === b)) };
$('bars').innerHTML = HOME.map((_, i) => `<div>Joint ${i + 1}<span><i></i></span><em>0.0 Nm</em></div>`).join('');
const PV = { az: -.95, el: .16, dist: 2.75, tx: .27, ty: 0, tz: .42 };
function pushDraw() {
  const tau = E.push(HOME, F), back = E.wrench(E.jac(E.kin(HOME)), tau, .001), m = E.norm(F), b = E.norm(back);
  [...$('bars').children].forEach((d, i) => { const w = clamp(Math.abs(tau[i]) / 70 * 50, 0, 50), bar = d.querySelector('i'); bar.style.width = w + '%'; bar.style.transform = tau[i] < 0 ? 'translateX(-100%)' : 'none'; d.querySelector('em').textContent = fmt(tau[i], 1) + ' Nm' });
  $('eqA').textContent = m < 1 ? '0 N' : `${m.toFixed(0)} N`; $('eqB').textContent = m < 1 ? 'No push. The joints carry only the arm.' : `pushed in. The seven joints add back up to ${b.toFixed(0)} N.`;
  const a = A.push; if (!a) { $('grab').hidden = $('hint').hidden = true; return }
  a.setView(PV); a.setPose(HOME); a.setForce(m < 1 ? null : F, .75); a.setLoads(tau.map(v => clamp(Math.abs(v) / 45, 0, 1))); a.render();
  const [x, y] = a.project(a.tip()); for (const id of ['grab', 'hint']) { $(id).style.left = x + 'px'; $(id).style.top = y + 'px' } $('hint').classList.toggle('flip', x + 190 > $('c2').clientWidth)
}
{ let from = null; const g = $('grab');
  g.onpointerdown = e => { from = [e.clientX, e.clientY]; g.setPointerCapture(e.pointerId); $('hint').style.opacity = 0 };
  g.onpointermove = e => { const a = A.push; if (!from || !a) return; const t = a.tip(), o = a.project(t), M = [0, 1, 2].map(i => { const q = [...t]; q[i] += .1; const s = a.project(q); return [s[0] - o[0], s[1] - o[1]] });
    const dx = e.clientX - from[0], dy = e.clientY - from[1], p = M.reduce((s, r) => s + r[0] * r[0], 0), q = M.reduce((s, r) => s + r[0] * r[1], 0), r = M.reduce((s, r) => s + r[1] * r[1], 0), D = p * r - q * q || 1, u = (r * dx - q * dy) / D, v = (p * dy - q * dx) / D;
    const d = M.map(z => z[0] * u + z[1] * v), n = Math.hypot(...d) || 1, N = Math.min(120, Math.hypot(dx, dy) * .6); F = d.map(z => z / n * N); pushDirty = true; [...$('presets').children].forEach(c => c.setAttribute('aria-pressed', false)) };
  g.onpointerup = g.onpointercancel = () => { from = null };
  g.onkeydown = e => { const k = { ArrowUp: [0, 0, 8], ArrowDown: [0, 0, -8], ArrowLeft: [0, -8, 0], ArrowRight: [0, 8, 0] }[e.key]; if (k) { e.preventDefault(); F = F.map((f, i) => clamp(f + k[i], -120, 120)); pushDirty = true } } }

/* ---------- charts ---------- */
const step = max => { const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => max / k <= 4) };
const path = (t, y, X, Y) => y.map((v, i) => (i ? 'L' : 'M') + X(t[i]).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
function plot(svg, t, series, o = {}) {
  const w = svg.clientWidth || 600, h = svg.clientHeight || 190, L = 42, B = 24, all = series.flatMap(s => s.y);
  let lo = o.zero ? 0 : Math.min(...all), hi = Math.max(...all, o.zero ? 12 : -1e9); const pad = (hi - lo) * .08 || 1; hi += pad; if (!o.zero) lo -= pad;
  const T = t[t.length - 1] || 1, X = v => L + (w - L - 6) * v / T, Y = v => 6 + (h - B - 6) * (1 - (v - lo) / (hi - lo)), st = step(hi - lo), grid = o.pale ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.08)';
  let g = '';
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) g += `<path d="M${L} ${Y(v).toFixed(1)}H${w}" stroke="${grid}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`;
  const ts = step(T / 1000); for (let v = 0; v <= T / 1000 - ts * .3; v += ts) g += `<text x="${X(v * 1000)}" y="${h - 5}">${+v.toFixed(1)}s</text>`;
  g += series.map(s => `<path fill="none" stroke="${s.c}" stroke-width="${s.w || 1.6}" stroke-linejoin="round" stroke-linecap="round" d="${path(t, s.y, X, Y)}"/>`).join('');
  svg.innerHTML = g + (o.cursor === false ? '' : `<path class="cur" d="M0 6V${h - B}" stroke="#fff" stroke-opacity=".5"/>`);
  Object.assign(svg, { _x: X, _T: T, _L: L, _w: w });
}

/* ---------- data ---------- */
let runs = [];
const label = r => { const m = r.scene.match(/task_0*(\d+)_user_0*(\d+)_scene_0*(\d+)/); return `Task ${m[1]} · operator ${m[2]} · take ${m[3]}` };
const kAt = (t, time) => { let k = 0; while (k < t.length - 1 && t[k + 1] <= time) k++; return k };
const qAt = (r, time) => { const k = kAt(r.t, time), j = Math.min(k + 1, r.t.length - 1), f = j > k ? clamp((time - r.t[k]) / (r.t[j] - r.t[k]), 0, 1) : 0; return { k, q: r.q[k].map((v, i) => mix(v, r.q[j][i], f)) } };

/* ---------- method: scroll replays a real run ---------- */
let M = null, mP = -1;
const MV = { az: -1.05, el: .14, dist: 2.2, tx: .3, ty: 0, tz: .45 };
function mBuild() {
  if (!M) return; const s = $('mChart'), w = s.clientWidth, h = s.clientHeight, T = M.T, r = M.run;
  const raw = r.tau.map(x => x[1]), self = M.res.self.map(x => x[1]); let lo = Math.min(...raw, ...self), hi = Math.max(...raw, ...self); const pad = (hi - lo) * .12; lo -= pad; hi += pad;
  const X = t => 4 + (w - 8) * t / T, Y = v => 18 + (h - 38) * (1 - (v - lo) / (hi - lo));
  const area = path(r.t, raw, X, Y) + self.map((v, i) => [v, i]).reverse().map(([v, i]) => 'L' + X(r.t[i]).toFixed(1) + ' ' + Y(v).toFixed(1)).join('') + 'Z';
  let ticks = ''; for (let v = 0; v <= T / 1000 - 1; v += 2) ticks += `<text x="${X(v * 1000)}" y="${h - 3}">${v}s</text>`;
  s.innerHTML = `<defs><clipPath id="mclip"><rect id="mrect" x="0" y="0" width="0" height="${h}"/></clipPath></defs>
  <text x="4" y="11">Joint 2 torque, Nm</text><path d="${path(r.t, raw, X, Y)}" fill="none" stroke="#1e1f1f" stroke-opacity=".12" stroke-width="1.2"/><g clip-path="url(#mclip)">
  <g id="mDots">${raw.map((v, i) => `<circle cx="${X(r.t[i]).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.3" fill="${M.res.used[i] ? '#1e1f1f' : '#12b5a0'}"/>`).join('')}</g>
  <path id="mFill" d="${area}" fill="#12b5a0" fill-opacity=".3" opacity="0"/>
  <path id="mRaw" d="${path(r.t, raw, X, Y)}" fill="none" stroke="#1e1f1f" stroke-width="1.2" opacity="0"/>
  <path id="mSelf" d="${path(r.t, self, X, Y)}" fill="none" stroke="#7b8080" stroke-width="2.8" stroke-linecap="round" opacity="0"/></g>
  <path id="mCur" d="M0 16V${h - 18}" stroke="#1e1f1f" stroke-opacity=".45"/>${ticks}`;
  M.X = X; mP = -1;
}
const tMap = p => { const P = [.03, .67, .74, .9, .97], T = [0, Math.max(0, M.tPeak - 2500), Math.max(0, M.tPeak - 1000), Math.min(M.T, M.tPeak + 800), M.T]; if (p <= P[0]) return 0; for (let i = 1; i < 5; i++) if (p <= P[i]) return mix(T[i - 1], T[i], (p - P[i - 1]) / (P[i] - P[i - 1])); return M.T };
function method() {
  const p = prog('method'); if (p === mP || !M) return; mP = p;
  const time = tMap(p), w1 = band(p, .31, .37), w2 = band(p, .64, .7), s = p < .34 ? 0 : p < .67 ? 1 : 2, x = M.X(time);
  const set = (id, k, v) => { const e = $(id); if (e) e.setAttribute(k, v) };
  set('mrect', 'width', x.toFixed(1)); set('mCur', 'transform', `translate(${x.toFixed(1)} 0)`);
  set('mDots', 'opacity', (1 - .8 * w1).toFixed(2)); set('mSelf', 'opacity', w1.toFixed(2)); set('mRaw', 'opacity', w2.toFixed(2)); set('mFill', 'opacity', w2.toFixed(2));
  document.querySelectorAll('.m-step').forEach((e, i) => e.classList.toggle('on', i === s));
  [...$('rail').children].forEach((e, i) => { e.style.setProperty('--f', clamp((p - i / 3) * 3, 0, 1) * 100 + '%'); e.classList.toggle('on', i <= s) });
  const { k, q } = qAt(M.run, time), mag = M.res.mag[k];
  $('mClock').textContent = `Recorded run · ${(time / 1000).toFixed(1)} s`; $('mRead').style.opacity = w2;
  const kp = time > M.tPeak ? M.run.t.indexOf(M.tPeak) : k; $('mP').textContent = M.res.mag[kp].toFixed(0); $('mS').textContent = E.norm(M.run.sensor[kp]).toFixed(0);
  const a = A.method; if (!a) return;
  a.setView(Object.assign({}, MV, { az: MV.az + p * .55 })); a.setPose(q); a.setForce(w2 > .5 && mag > 8 ? M.res.force[k] : null, .8);
  a.setLoads(M.res.contact[k].map(v => w2 * clamp(Math.abs(v) / 30, 0, 1))); a.render();
}

/* ---------- replay ---------- */
let cur = null, res = null, rk = 0, clock = 0, playing = !still, joint = 1, showS = false, last = 0, grade = '';
const RV = { az: -.95, el: .16, dist: 3, tx: .25, ty: 0, tz: .4 };
$('jj').innerHTML = HOME.map((_, i) => `<button data-j="${i}" aria-label="Joint ${i + 1}" aria-pressed="${i === 1}">${i + 1}</button>`).join('');
$('jj').onclick = e => { const b = e.target.closest('button'); if (!b) return; joint = +b.dataset.j; [...$('jj').children].forEach((c, i) => c.setAttribute('aria-pressed', i === joint)); charts() };
$('rev').onclick = () => { showS = !showS; $('rev').setAttribute('aria-checked', showS); gradeText(); charts(); tick() };
const gradeText = () => { $('err').textContent = showS ? grade : 'Turn the sensor on to grade this run.' };
const setPlay = v => { playing = v; $('pp').innerHTML = `<svg><use href="#${v ? 'pause' : 'play'}"/></svg>`; $('pp').setAttribute('aria-label', v ? 'Pause' : 'Play') };
$('pp').onclick = () => { if (!playing && cur && rk >= cur.t.length - 1) { rk = 0; clock = 0 } setPlay(!playing) };
$('scrub').oninput = e => { setPlay(false); rk = +e.target.value; clock = cur.t[rk]; tick() };
function load(i) {
  cur = runs[i]; res = E.recover(cur); $('run').value = i; $('scrub').max = cur.t.length - 1;
  const y = cur.sensor.map(E.norm), s = E.score(res.mag, y), v = E.score(cur.vendor.map(E.norm), y);
  grade = s.hit === null ? 'Almost nothing touches the arm in this run.' : `Error in contact: Maat ${s.hit.toFixed(1)} N, factory ${v.hit.toFixed(1)} N`; gradeText();
  const pk = res.mag.indexOf(Math.max(...res.mag)); rk = Math.max(0, pk - 25); clock = cur.t[rk]; charts(); tick();
}
function charts() {
  if (!cur) return;
  plot($('p1'), cur.t, [{ y: res.self.map(r => r[joint]), c: '#6f7576', w: 3 }, { y: cur.tau.map(r => r[joint]), c: '#fff', w: 1.3 }]);
  plot($('p2'), cur.t, [...(showS ? [{ y: cur.sensor.map(E.norm), c: '#fff', w: 1.3 }] : []), { y: res.mag, c: '#2fe0c8', w: 2.2 }], { zero: true }); cursor();
}
function cursor() { for (const id of ['p1', 'p2']) { const s = $(id), c = s.querySelector('.cur'); if (c) c.setAttribute('transform', `translate(${s._x(cur.t[rk]).toFixed(1)} 0)`) } }
function tick() {
  if (!cur) return; const m = res.mag[rk], sc = $('scrub');
  sc.value = rk; sc.style.setProperty('--p', rk / Math.max(1, cur.t.length - 1) * 100 + '%'); $('clock').textContent = (cur.t[rk] / 1000).toFixed(1) + ' s';
  $('nP').textContent = m.toFixed(0); $('nS').textContent = showS ? E.norm(cur.sensor[rk]).toFixed(0) : '··'; $('nV').textContent = E.norm(cur.vendor[rk]).toFixed(0); cursor();
  const a = A.replay; if (!a) return; const { q } = qAt(cur, playing ? clock : cur.t[rk]);
  a.setView(RV); a.setPose(q); a.setForce(m > 6 ? res.force[rk] : null, .8); a.setLoads(res.contact[rk].map(v => clamp(Math.abs(v) / 30, 0, 1))); a.render();
}
for (const id of ['p1', 'p2']) { const s = $(id), go = e => { if (!cur || !(e.buttons || e.type === 'pointerdown')) return; const r = s.getBoundingClientRect(), t = clamp((e.clientX - r.left - s._L) / (s._w - s._L - 6), 0, 1) * s._T; rk = kAt(cur.t, t); clock = cur.t[rk]; setPlay(false); tick() }; s.onpointerdown = s.onpointermove = go }

/* ---------- proof: benchmark runs in idle time, then numbers count up ---------- */
let pts = [], benched = false, benching = false;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function bench(force) {
  if (benching || (benched && !force) || !runs.length) return; benching = true; $('bench').disabled = true; pts = [];
  let i = 0, busy = 0; const one = dl => { do { const a = performance.now(), r = runs[i], y = r.sensor.map(E.norm); pts.push({ i, cfg: r.cfg, us: E.score(E.recover(r).mag, y).hit, fac: E.score(r.vendor.map(E.norm), y).hit, none: E.score(y.map(() => 0), y).hit }); busy += performance.now() - a; i++ } while (i < runs.length && dl && dl.timeRemaining && dl.timeRemaining() > 18);
    $('bt').textContent = `Running ${i} of ${runs.length}`; $('bench').textContent = 'Running…'; if (i < runs.length) idle(one); else { benching = false; benched = true; $('bench').disabled = false; $('bench').textContent = 'Run all 40 again'; $('bt').textContent = `${runs.length} runs, ${runs.reduce((s, r) => s + r.t.length, 0).toLocaleString('en-US')} samples, ${(busy / 1000).toFixed(1)} s of computing on this device`; drawBench() } };
  idle(one);
}
function stats(c) { const a = pts.filter(p => p.us !== null && (c === 0 || p.cfg === c)); return { us: mean(a.map(p => p.us)), fac: mean(a.map(p => p.fac)), none: mean(a.map(p => p.none)) } }
function count(el, to, d = 1) { if (still) { el.textContent = to.toFixed(d); return } const t0 = performance.now(), f = n => { const k = clamp((n - t0) / 1400, 0, 1), e = 1 - Math.pow(1 - k, 4); el.textContent = (to * e).toFixed(d); if (k < 1) requestAnimationFrame(f) }; requestAnimationFrame(f) }
let bigShown = false;
function showBig() { if (bigShown || !benched || !document.querySelector('.big').classList.contains('in')) return; bigShown = true; const s = stats(0); for (const [k, v] of [['us', s.us], ['fac', s.fac], ['none', s.none]]) count(document.querySelector(`[data-n=${k}]`), v) }
document.querySelector('.big').addEventListener('reveal', showBig);
function drawBench() {
  $('hbb').innerHTML = [6, 7].map(c => { const s = stats(c), v = [['Assume zero force', s.none, ''], ['Factory reading', s.fac, ''], ['Maat', s.us, 'us']];
    return `<div class="setup"><span class="label" style="margin-bottom:8px">${c === 6 ? 'Setup A' : 'Setup B'}</span>${v.map(([n, x, k]) => `<div class="hb ${k}">${n}<span data-w="${x / s.none * 100}"></span><em>${x.toFixed(1)}</em></div>`).join('')}</div>` }).join('');
  const grow = () => $('hbb').querySelectorAll('span[data-w]').forEach(e => { e.style.width = e.dataset.w + '%' });
  $('hbb').closest('.card').classList.contains('in') ? requestAnimationFrame(() => requestAnimationFrame(grow)) : $('hbb').closest('.card').addEventListener('reveal', grow, { once: true });
  const hit = pts.filter(p => p.us !== null); $('scNote').textContent = `Teal dots: Maat was closer than the factory reading, in ${hit.filter(p => p.us < p.fac).length} of ${hit.length} runs. Select a dot to replay that run.`;
  drawScatter(); showBig();
}
function drawScatter() {
  if (!pts.length) return; const hit = pts.filter(p => p.us !== null), s = $('sc'), w = s.clientWidth || 500, h = 400, L = 40, B = 40, lo = Math.log(.8), hi = Math.log(45);
  const X = v => L + (w - L - 12) * (Math.log(v) - lo) / (hi - lo), Y = v => 10 + (h - B - 10) * (1 - (Math.log(v) - lo) / (hi - lo));
  s.innerHTML = [1, 3, 10, 30].map(v => `<path d="M${L} ${Y(v)}H${w - 8}M${X(v)} 10V${h - B}" stroke="rgba(255,255,255,.07)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text><text x="${X(v)}" y="${h - B + 18}" text-anchor="middle">${v}</text>`).join('')
    + `<path d="M${X(.8)} ${Y(.8)}L${X(45)} ${Y(45)}" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 4"/><text x="${w - 8}" y="${h - 4}" text-anchor="end">factory error, N</text><text x="${L + 8}" y="24">Maat error, N</text>`
    + hit.map(p => `<circle data-i="${p.i}" tabindex="0" role="button" aria-label="Replay ${label(runs[p.i])}" cx="${X(p.fac).toFixed(1)}" cy="${Y(p.us).toFixed(1)}" r="7" fill="${p.us < p.fac ? '#2fe0c8' : '#6f7576'}" stroke="#121315" stroke-width="2"><title>${label(runs[p.i])}: Maat ${p.us.toFixed(1)} N, factory ${p.fac.toFixed(1)} N</title></circle>`).join('');
}
$('bench').onclick = () => bench(true);
{ const go = e => { const c = e.target.closest('circle'); if (c && (e.type === 'click' || e.key === 'Enter')) { load(+c.dataset.i); setPlay(true); goTo($('replay')) } }; $('sc').onclick = go; $('sc').onkeydown = go }

/* ---------- your log ---------- */
let mine = null;
const toCSV = r => 'time,q1,q2,q3,q4,q5,q6,q7,t1,t2,t3,t4,t5,t6,t7\n' + r.t.map((t, i) => [(t / 1000).toFixed(3), ...r.q[i], ...r.tau[i]].join(',')).join('\n');
function analyse(text) {
  const say = (m, bad) => { $('msg').textContent = m; $('msg').classList.toggle('bad', !!bad); if (bad) { mine = null; $('p4').innerHTML = ''; $('ev').innerHTML = '<p class="note empty">Fix the log above and try again.</p>' } };
  const rows = text.trim().split(/\r?\n/).map(l => l.split(/[,;\t]/).map(s => s.trim() === '' ? NaN : +s)).filter((r, i) => i || r.every(Number.isFinite));
  const bad = rows.findIndex(r => r.length !== 15 || !r.every(Number.isFinite));
  if (bad >= 0) return say(`Data row ${bad + 1} does not hold 15 numbers. Check the columns and try again.`, 1);
  if (rows.length < 60) return say(`This log has ${rows.length} rows. At least 60 are needed to learn the arm’s own weight.`, 1);
  if (rows.some((r, i) => i && r[0] <= rows[i - 1][0])) return say('Time must increase on every row.', 1);
  if (rows.some(r => r.slice(1, 8).some(v => Math.abs(v) > 6.3))) return say('Joint angles go past 6.3. They look like degrees; convert them to radians.', 1);
  if (rows.length > 20000) return say('Please keep a log under 20,000 rows in this version.', 1);
  const run = { t: rows.map(r => (r[0] - rows[0][0]) * 1000), q: rows.map(r => r.slice(1, 8)), tau: rows.map(r => r.slice(8)) }, a = performance.now(); mine = { run, out: E.recover(run) };
  say(`${rows.length} rows read in ${((performance.now() - a) / 1000).toFixed(2)} s. Fast free motion can cause false spikes, so only contacts above 25 N are listed.`); drawMine();
}
function drawMine() {
  if (!mine) return; const { run, out } = mine; plot($('p4'), run.t, [{ y: out.mag, c: '#0f9d8b', w: 2.2 }], { zero: true, pale: true, cursor: false });
  const ev = []; let s = -1; out.mag.forEach((m, i) => { if (m > 25 && s < 0) s = i; if (s >= 0 && (m <= 25 || i === out.mag.length - 1)) { const e = m > 25 ? i + 1 : i; ev.push([run.t[s], run.t[e - 1], Math.max(...out.mag.slice(s, e))]); s = -1 } });
  ev.sort((a, b) => b[2] - a[2]);
  $('ev').innerHTML = ev.length ? `<div class="label"><span>Starts</span><span>Lasts</span><span>Peak</span></div>` + ev.slice(0, 5).map(e => `<div><span>${(e[0] / 1000).toFixed(1)} s</span><span>${((e[1] - e[0]) / 1000).toFixed(1)} s</span><span>${e[2].toFixed(0)} N</span></div>`).join('') + (ev.length > 5 ? `<p class="note" style="margin-top:8px">The five strongest of ${ev.length} contacts.</p>` : '') : '<p class="note" style="margin-top:12px">No contact above 25 N in this log.</p>';
}
$('go').onclick = () => analyse($('csv').value); $('pick').onclick = () => $('file').click();
const readFile = async f => { if (!f) return; const t = await f.text(); $('csv').value = t; analyse(t) };
$('file').onchange = e => { readFile(e.target.files[0]); e.target.value = '' };
{ const d = $('drop'); d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over') }); d.addEventListener('dragleave', () => d.classList.remove('over')); d.addEventListener('drop', e => { e.preventDefault(); d.classList.remove('over'); readFile(e.dataTransfer.files[0]) }) }
$('ex').onclick = () => { if (!runs.length) return; $('csv').value = toCSV(runs[2]); analyse($('csv').value) };
$('copy').onclick = async () => { if (!mine) return; const { run, out } = mine, b = $('copy'); try { await navigator.clipboard.writeText('time,fx,fy,fz,force\n' + run.t.map((t, i) => [(t / 1000).toFixed(3), ...out.force[i].map(v => v.toFixed(2)), out.mag[i].toFixed(2)].join(',')).join('\n')); b.textContent = 'Copied' } catch (e) { b.textContent = 'Copy was blocked' } setTimeout(() => { b.textContent = 'Copy as CSV' }, 1800) };
$('csv').setAttribute('data-lenis-prevent', '');

/* ---------- one loop for everything ---------- */
function size() { geo(); for (const k in A) if (A[k]) A[k].resize(); pushDirty = true; heroP = -1; mBuild(); charts(); drawScatter(); drawMine(); tick() }
let rz, lw = innerWidth; addEventListener('resize', () => { if (innerWidth === lw && Math.abs(innerHeight - G.vh) < 140) { geo(); return } lw = innerWidth; clearTimeout(rz); rz = setTimeout(size, 120) });
new ResizeObserver(() => geo()).observe(document.querySelector('main'));
function frame(now) {
  const dt = Math.min(100, now - (last || now)); last = now;
  if (lenis) lenis.raf(now);
  navTick();
  if (near('top', 0)) hero(now);
  if (near('push') && pushDirty) { if (A.push === undefined) arm('push', 'c2', 'light'); pushDraw(); pushDirty = false }
  if (near('method')) { if (A.method === undefined) { arm('method', 'c4', 'light', { maxPixelRatio: 1.5 }); mP = -1 } method() }
  if (near('replay')) { if (A.replay === undefined) { arm('replay', 'c3', 'dark'); tick() }
    if (cur && playing) { clock += dt; if (clock >= cur.t[cur.t.length - 1]) { clock = 0; rk = 0 } rk = kAt(cur.t, clock); tick() } }
  if (near('proof', 900)) bench();
  requestAnimationFrame(frame);
}

/* ---------- start ---------- */
geo();
const begin = () => { document.body.classList.add('ready'); const a = arm('hero', 'c1', 'light', { maxPixelRatio: 1.5 }); if (a) { hero(performance.now()); requestAnimationFrame(() => $('c1').classList.add('on')) } requestAnimationFrame(frame);
  setTimeout(() => idle(() => { arm('push', 'c2', 'light'); pushDirty = true; idle(() => { arm('method', 'c4', 'light', { maxPixelRatio: 1.5 }); mP = -1; idle(() => { arm('replay', 'c3', 'dark'); tick() }) }) }), 1600) };
(document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]) : Promise.resolve()).then(begin);
if (!window.THREE || !window.MaatArm) for (const id of ['c1', 'c2', 'c3', 'c4']) $(id).style.display = 'none';
fetch('data/runs.json').then(r => { if (!r.ok) throw 0; return r.json() }).then(d => {
  runs = d;
  for (const c of [7, 6]) { const g = document.createElement('optgroup'); g.label = c === 7 ? 'Setup B' : 'Setup A'; d.forEach((r, i) => { if (r.cfg === c) { const o = document.createElement('option'); o.value = i; o.textContent = `T${r.id.split('-')[0].slice(1)} · op ${r.id.split('-')[1].slice(1)} · take ${r.id.split('-')[2].slice(1)} · ${Math.max(...r.sensor.map(E.norm)).toFixed(0)} N peak`; g.append(o) } }); $('run').append(g) }
  $('run').onchange = e => { load(+e.target.value); setPlay(true) };
  const mi = d.findIndex(r => r.cfg === 7 && r.id === 'T1-U14-S4'); M = { run: d[mi], res: E.recover(d[mi]), T: d[mi].t[d[mi].t.length - 1] }; M.tPeak = M.run.t[M.res.mag.indexOf(Math.max(...M.res.mag))]; mBuild();
  load(mi); geo();
}).catch(() => { $('err').textContent = 'The recorded runs did not load. Reload the page to try again.' });
}
