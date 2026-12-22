/* Proof: the 40-run benchmark runs in idle time in the visitor's browser, then the numbers count up. */
{
const { $, E, still, clamp, near, idle, label, runs } = window.Maat;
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
{ const go = e => { const c = e.target.closest('circle'); if (c && (e.type === 'click' || e.key === 'Enter')) Maat.emit('replay', +c.dataset.i) }; $('sc').onclick = go; $('sc').onkeydown = go }

Maat.on('frame', () => { if (near('proof', 900)) bench() });
Maat.on('resize', drawScatter);
}
