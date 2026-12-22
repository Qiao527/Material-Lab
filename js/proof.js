/* Proof: the 40-run benchmark runs in idle time in the visitor's browser.
   The big numbers, the bars and the scatter follow it live, and a setup filter re-cuts all three. */
{
const { $, E, still, clamp, near, idle, label, runs } = window.Maat;
const NS = 'http://www.w3.org/2000/svg', NAME = { 6: 'Setup A', 7: 'Setup B' };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const sec = $('proof'), big = sec.querySelector('.big'), sc = $('sc'), tip = $('scTip'), card = sc.closest('.card'), barCard = $('hbb').closest('.card');
let pts = [], benched = false, benching = false, paced = false, busy = 0, filt = 0, bigShown = false, grown = false;

/* ---------- numbers: eased tweens on the shared frame loop (text only, no layout reads) ---------- */
const tw = new Map();
function setNum(el, to, dur) {
  if (!Number.isFinite(to)) { tw.delete(el); el._v = NaN; el.textContent = '–'; return }
  if (still || !dur) { tw.delete(el); el._v = to; el.textContent = to.toFixed(1); return }
  tw.set(el, { a: Number.isFinite(el._v) ? el._v : 0, b: to, t0: performance.now(), dur });
}
Maat.on('frame', now => {
  for (const [el, s] of tw) { const k = clamp((now - s.t0) / s.dur, 0, 1); el._v = s.a + (s.b - s.a) * (1 - Math.pow(1 - k, 4)); el.textContent = el._v.toFixed(1); if (k === 1) tw.delete(el) }
  if (!benched && !benching && near('proof', 900)) bench();
});

/* ---------- statistics, always computed from the runs scored so far ---------- */
const inF = (p, c) => p.us !== null && (!c || p.cfg === c);
function stats(c) { const a = pts.filter(p => inF(p, c)); return { n: a.length, us: mean(a.map(p => p.us)), fac: mean(a.map(p => p.fac)), none: mean(a.map(p => p.none)), win: a.filter(p => p.us < p.fac).length } }

/* ---------- benchmark: fast on first view, paced run by run when asked again ---------- */
function bench(force) {
  if (benching || (benched && !force) || !runs.length) return;
  benching = true; paced = !!force; busy = 0; pts = []; if (!S) axes();
  const b = $('bench'); b.disabled = true; b.querySelector('span').textContent = 'Running…'; sec.classList.add('running');
  if (paced) { bigShown = true; hide(true); clearDots(); $('prLive').textContent = `Scoring all ${runs.length} runs again.`; update(300) }
  progress(0);
  let i = 0;
  const one = dl => {
    do {
      const a = performance.now(), r = runs[i], y = r.sensor.map(E.norm), out = E.recover(r);
      const p = { i, cfg: r.cfg, us: E.score(out.mag, y).hit, fac: E.score(r.vendor.map(E.norm), y).hit, none: E.score(y.map(() => 0), y).hit, mag: out.mag, y };
      busy += performance.now() - a; pts.push(p); i++;
      if (paced && p.us !== null) addDot(p, true);
    } while (!paced && i < runs.length && dl && dl.timeRemaining && dl.timeRemaining() > 18);
    progress(i); if (paced) update(450);
    if (i < runs.length) { if (paced && !still) setTimeout(() => idle(one), 45); else idle(one) } else done();
  };
  idle(one);
}
function progress(i) { $('bt').textContent = `Scoring run ${Math.min(i + 1, runs.length)} of ${runs.length}`; $('pbar').style.transform = `scaleX(${i / runs.length})` }
function done() {
  benching = false; benched = true;
  const b = $('bench'); b.disabled = false; b.querySelector('span').textContent = 'Run all 40 again'; sec.classList.remove('running');
  $('bt').textContent = `${runs.length} runs, ${runs.reduce((s, r) => s + r.t.length, 0).toLocaleString('en-US')} samples, ${(busy / 1000).toFixed(1)} s of computing on this device`;
  const all = stats(0); $('hitN').textContent = all.n; $('allN').textContent = runs.length;
  if (!paced) { for (const p of pts) if (p.us !== null && !dots.has(p.i)) addDot(p, false); revealDots() }
  update(paced ? 900 : 0); showBig();
  if (paced) $('prLive').textContent = `Done. Maat was closer than the factory reading in ${all.win} of ${all.n} runs with contact.`;
  paced = false;
}
function showBig() { if (bigShown || !benched || !big.classList.contains('in')) return; bigShown = true; const s = stats(filt); for (const k of ['us', 'fac', 'none']) setNum(big.querySelector(`[data-n=${k}]`), s[k], 1400) }
big.addEventListener('reveal', showBig);

/* ---------- everything that depends on the filter ---------- */
function update(dur = 700) {
  const s = stats(filt), live = benching, nm = filt ? NAME[filt] + ' ' : '', pl = n => n === 1 ? 'run' : 'runs';
  if (bigShown) for (const k of ['us', 'fac', 'none']) setNum(big.querySelector(`[data-n=${k}]`), s[k], dur);
  if (live) $('bigN').textContent = `average error in contact, ${s.n} ${nm}${pl(s.n)} with contact so far`;
  else if (benched) $('bigN').textContent = `average error in contact, ${filt ? `the ${s.n} ${nm}runs` : `all ${s.n} runs`} with contact`;
  for (const b of $('pfl').querySelectorAll('button')) b.querySelector('.ct').textContent = pts.length ? stats(+b.dataset.c).n : '';
  bars();
  $('scNote').textContent = live ? `Scoring… so far Maat was closer than the factory reading in ${s.win} of ${s.n} ${nm}${pl(s.n)}.`
    : `Teal dots: Maat was closer than the factory reading, in ${s.win} of ${s.n} ${nm}runs. Hover or tap a dot for detail; select it to replay that run.`;
  for (const [i, c] of dots) { const off = !!filt && runs[i].cfg !== filt; c.classList.toggle('off', off); c.setAttribute('tabindex', off ? '-1' : '0'); c.setAttribute('aria-hidden', off) }
  if (hot >= 0 && filt && runs[hot].cfg !== filt) hide(true);
}
$('pfl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || +b.dataset.c === filt) return; filt = +b.dataset.c; for (const x of $('pfl').querySelectorAll('button')) x.setAttribute('aria-pressed', x === b); update(700) });

/* ---------- bars: built once, widths eased by CSS ---------- */
function bars() {
  const hb = $('hbb');
  if (!hb.firstChild) hb.innerHTML = [6, 7].map(c => `<div class="setup" data-c="${c}"><div class="setup-h"><span class="label">${NAME[c]}</span><span class="label sn tab"></span></div>`
    + [['none', 'Assume zero force'], ['fac', 'Factory reading'], ['us', 'Maat']].map(([k, n]) => `<div class="hb ${k}" data-k="${k}"><span class="nm">${n}</span><span class="tr"><i></i></span><em class="tab">–</em></div>`).join('') + '</div>').join('');
  for (const el of hb.querySelectorAll('.setup')) {
    const c = +el.dataset.c, s = stats(c); el.classList.toggle('dim', !!filt && filt !== c); el.querySelector('.sn').textContent = s.n ? `${s.n} runs with contact` : '';
    for (const r of el.querySelectorAll('.hb')) { const x = s[r.dataset.k]; r.querySelector('em').textContent = Number.isFinite(x) ? x.toFixed(1) : '–'; r.querySelector('i').style.width = grown && Number.isFinite(x) && s.none > 0 ? Math.min(100, x / s.none * 100) + '%' : '0' }
  }
}
bars(); barCard.addEventListener('reveal', () => { grown = true; bars() });

/* ---------- scatter: axes rebuilt on size change, dots added as runs finish ---------- */
sc.innerHTML = '<g class="ax"></g><path class="guide"/><g class="dg"></g><circle class="halo" r="10"/>';
const halo = sc.querySelector('.halo'), ax = sc.querySelector('.ax'), guide = sc.querySelector('.guide'), dg = sc.querySelector('.dg'), dots = new Map(), lo = Math.log(.8), hi = Math.log(45);
let S = null, hot = -1, pin = false, ptype = 'mouse';
function axes() {
  const w = sc.clientWidth || 500, h = sc.clientHeight || 400, L = 40, B = 40, T = 10, R = 12, f = v => (Math.log(clamp(v, .8, 45)) - lo) / (hi - lo);
  const X = v => L + (w - L - R) * f(v), Y = v => T + (h - B - T) * (1 - f(v)); S = { w, h, L, B, T, X, Y };
  ax.innerHTML = `<path class="win-zone" d="M${X(.8)} ${Y(.8)}L${X(45)} ${Y(45)}V${Y(.8)}Z"/>`
    + [1, 3, 10, 30].map(v => `<path d="M${L} ${Y(v)}H${w - 8}M${X(v)} ${T}V${h - B}" class="gl"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text><text x="${X(v)}" y="${h - B + 18}" text-anchor="middle">${v}</text>`).join('')
    + `<path class="diag" d="M${X(.8)} ${Y(.8)}L${X(45)} ${Y(45)}"/><text x="${w - 8}" y="${h - 4}" text-anchor="end">factory error, N</text><text x="${L + 8}" y="24">Maat error, N</text>`
    + `<text class="zone us" x="${w - R - 6}" y="${h - B - 12}" text-anchor="end">Maat closer</text><text class="zone" x="${L + 10}" y="${(Y(30) + Y(10)) / 2 + 4}">Factory closer</text>`;
  for (const [i, c] of dots) pos(c, pts.find(p => p.i === i));
}
function pos(c, p) { if (!p || !S) return; c._x = S.X(p.fac); c._y = S.Y(p.us); c.setAttribute('cx', c._x.toFixed(1)); c.setAttribute('cy', c._y.toFixed(1)) }
function addDot(p, on) {
  const c = document.createElementNS(NS, 'circle'), r = runs[p.i];
  c.setAttribute('class', 'dot ' + (p.us < p.fac ? 'win' : 'lose') + (filt && r.cfg !== filt ? ' off' : '')); c.setAttribute('r', 7); c.dataset.i = p.i;
  c.setAttribute('tabindex', filt && r.cfg !== filt ? '-1' : '0'); c.setAttribute('role', 'button');
  c.setAttribute('aria-label', `${label(r)}, ${NAME[r.cfg]}: Maat error ${p.us.toFixed(1)} N, factory error ${p.fac.toFixed(1)} N. Press Enter to replay.`);
  pos(c, p); dg.appendChild(c); dots.set(p.i, c);
  if (on) requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('on')));
}
function clearDots() { for (const [, c] of dots) { c.classList.remove('on'); setTimeout(() => c.remove(), 420) } dots.clear() }
function revealDots() {
  if (!card.classList.contains('in')) return; let k = 0;
  for (const [, c] of dots) if (!c.classList.contains('on')) { c.style.transitionDelay = still ? '0s' : (k++ * 24) + 'ms'; c.classList.add('on') }
  setTimeout(() => dots.forEach(c => { c.style.transitionDelay = '' }), 1600);
}
card.addEventListener('reveal', revealDots);

/* ---------- tooltip card: run name, both errors, and the run's force as a sparkline ---------- */
function spark(p) {
  if (p.sp) return p.sp;
  const n = p.y.length, B = Math.min(110, n), W = 220, H = 48; let mx = 12; for (let k = 0; k < n; k++) mx = Math.max(mx, p.y[k], p.mag[k]); mx *= 1.06;
  const line = a => { let d = ''; for (let b = 0; b < B; b++) { const s = Math.floor(b * n / B), e = Math.max(s + 1, Math.floor((b + 1) * n / B)); let m = 0; for (let k = s; k < e; k++) m = Math.max(m, a[k]); d += (b ? 'L' : 'M') + (b / Math.max(1, B - 1) * W).toFixed(1) + ' ' + (H + 3 - m / mx * H).toFixed(1) } return d };
  return (p.sp = { s: line(p.y), m: line(p.mag), z: (H + 3 - 10 / mx * H).toFixed(1) });
}
function show(i, o = {}) {
  const p = pts.find(q => q.i === i), c = dots.get(i); if (!p || !c || !S) return;
  const r = runs[i], sp = spark(p), d = p.fac - p.us, was = tip.classList.contains('show');
  if (hot !== i || pin !== !!o.pin || !was) {
    tip.innerHTML = `<div class="tip-h"><b>${label(r)}</b><span class="label">${NAME[r.cfg]}</span></div>`
      + `<div class="tip-n"><div class="us"><span class="label">Maat error</span><b class="tab">${p.us.toFixed(1)}<small>N</small></b></div><div><span class="label">Factory error</span><b class="tab">${p.fac.toFixed(1)}<small>N</small></b></div></div>`
      + `<p class="tip-v ${d > 0 ? 'us' : ''}">${d > 0 ? `Maat closer by ${d.toFixed(1)} N` : `Factory closer by ${(-d).toFixed(1)} N`}</p>`
      + `<svg class="spark" viewBox="0 0 220 54" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 ${sp.z}H220"/><path class="s" d="${sp.s}"/><path class="m" d="${sp.m}"/></svg>`
      + `<div class="tip-k"><span class="m">Maat</span><span class="s">Real sensor</span><span class="tab">${(r.t[r.t.length - 1] / 1000).toFixed(0)} s</span></div>`
      + (o.pin ? '<button type="button" class="tip-go">Replay this run<svg><use href="#arr"/></svg></button>' : `<p class="tip-hint">${o.kb ? 'Press Enter' : 'Click'} to replay</p>`);
  }
  if (hot >= 0 && hot !== i && dots.get(hot)) dots.get(hot).classList.remove('hot');
  hot = i; pin = !!o.pin; c.classList.add('hot'); halo.setAttribute('cx', c._x.toFixed(1)); halo.setAttribute('cy', c._y.toFixed(1)); halo.setAttribute('class', 'halo on ' + (d > 0 ? 'win' : 'lose'));
  guide.setAttribute('d', `M${c._x.toFixed(1)} ${c._y.toFixed(1)}V${S.h - S.B}M${c._x.toFixed(1)} ${c._y.toFixed(1)}H${S.L}`); guide.classList.add('on');
  const cb = card.getBoundingClientRect(), sb = sc.getBoundingClientRect(), cw = cb.width, ch = cb.height, w = tip.offsetWidth, h = tip.offsetHeight, x0 = sb.left - cb.left + c._x, y0 = sb.top - cb.top + c._y, g = 20; let x, y;
  if (x0 + g + w <= cw - 10) { x = x0 + g; y = y0 - h / 2 } else if (x0 - g - w >= 10) { x = x0 - g - w; y = y0 - h / 2 } else { x = x0 - w / 2; y = y0 - g - h >= 10 ? y0 - g - h : y0 + g }
  x = clamp(x, 10, cw - w - 10); y = clamp(y, 10, ch - h - 10);
  if (!was) tip.classList.add('snap');
  tip.style.setProperty('--x', x.toFixed(0) + 'px'); tip.style.setProperty('--y', y.toFixed(0) + 'px');
  if (!was) { void tip.offsetWidth; tip.classList.remove('snap') }
  tip.classList.add('show'); tip.classList.toggle('pin', pin); tip.setAttribute('aria-hidden', 'false'); c.setAttribute('aria-describedby', 'scTip');
}
function hide(force) {
  if (pin && !force) return; pin = false;
  if (hot >= 0 && dots.get(hot)) { dots.get(hot).classList.remove('hot'); dots.get(hot).removeAttribute('aria-describedby') }
  hot = -1; halo.setAttribute('class', 'halo'); tip.classList.remove('show', 'pin'); tip.setAttribute('aria-hidden', 'true'); guide.classList.remove('on');
}
function nearest(e, R) {
  const b = sc.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, bd = R * R;
  for (const [i, c] of dots) { if (!c.classList.contains('on') || c.classList.contains('off')) continue; const q = (c._x - x) ** 2 + (c._y - y) ** 2; if (q < bd) { bd = q; best = i } }
  return best;
}
const replay = i => { hide(true); Maat.emit('replay', i) };
sc.addEventListener('pointerdown', e => { ptype = e.pointerType });
sc.addEventListener('pointermove', e => { if (e.pointerType === 'touch' || pin) return; const i = nearest(e, 26); if (i >= 0) show(i); else hide(); sc.classList.toggle('aim', i >= 0) });
sc.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { hide(); sc.classList.remove('aim') } });
sc.addEventListener('click', e => {
  const touch = ptype === 'touch', i = nearest(e, touch ? 32 : 26);
  if (i < 0) return hide(true);
  if (touch) { if (pin && hot === i) replay(i); else show(i, { pin: true }) } else replay(i);
});
sc.addEventListener('focusin', e => { const c = e.target.closest('circle'); if (c && !pin) show(+c.dataset.i, { kb: true }) });
sc.addEventListener('focusout', () => { if (!pin) hide() });
sc.addEventListener('keydown', e => { const c = e.target.closest('circle'); if (!c) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); replay(+c.dataset.i) } else if (e.key === 'Escape') hide(true) });
tip.addEventListener('click', e => { if (e.target.closest('.tip-go') && hot >= 0) replay(hot) });
document.addEventListener('pointerdown', e => { if (pin && !card.contains(e.target)) hide(true) });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && pin) hide(true) });

$('bench').onclick = () => bench(true);
Maat.on('resize', () => { if (S) { hide(true); axes() } });
}
