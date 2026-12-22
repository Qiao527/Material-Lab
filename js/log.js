/* Your log: paste or drop a CSV, recover force on this device, explore the contacts. Nothing is sent anywhere. */
{
const { $, E, still, clamp, idle, label, step, runs } = window.Maat;
const LIM = 25, COLS = ['time', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
const ta = $('csv'), drop = $('drop'), svg = $('p4'), chart = $('chart'), ctip = $('ctip'), evb = $('ev'), msg = $('msg'), errB = $('lgErr');
let mine = null, job = 0, C = null, evs = [], pinK = -1, curK = -1, src = null;
const nf = n => n.toLocaleString('en-US'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const toCSV = r => COLS.join(',') + '\n' + r.t.map((t, i) => [(t / 1000).toFixed(3), ...r.q[i], ...r.tau[i]].join(',')).join('\n');
const countRows = text => { let n = 0, first = true; for (const l of text.split('\n')) { if (!l.trim()) continue; if (first) { first = false; if (/[a-df-z]/i.test(l)) continue } n++ } return n };

/* ---------- source chip: what is in the box, and how many rows ---------- */
function setSrc(name, rows, kind) {
  src = name ? { name, kind } : null; $('src').hidden = !name; drop.classList.toggle('has', !!ta.value);
  if (!name) return; $('srcName').textContent = name; $('srcRows').textContent = rows ? `${nf(rows)} row${rows === 1 ? '' : 's'}` : ''; $('src').dataset.kind = kind;
}

/* ---------- parsing, with the exact line of any problem ---------- */
function parse(text) {
  const lines = text.split('\n'), rows = []; let first = true;
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li].replace(/\r$/, ''); if (!raw.trim()) continue;
    const cells = raw.split(/[,;\t]/).map(s => s.trim());
    if (first) { first = false; if (/[a-df-z]/i.test(raw) && cells.some(s => s !== '' && !Number.isFinite(+s))) continue }
    const ln = li + 1, bad = (m, col) => ({ ok: false, line: ln, col, msg: m, raw, cells });
    if (cells.length !== 15) return bad(`Line ${ln} has ${cells.length} value${cells.length === 1 ? '' : 's'}; 15 are needed: time, 7 joint angles, 7 joint torques.`);
    const v = cells.map(s => s === '' ? NaN : +s), c = v.findIndex(x => !Number.isFinite(x));
    if (c >= 0) return bad(`Line ${ln}, column ${c + 1} (${COLS[c]}): “${cells[c] || 'empty'}” is not a number.`, c);
    if (rows.length && v[0] <= rows[rows.length - 1][0]) return bad(`Line ${ln}: time ${cells[0]} is not later than the row before it. Time must increase on every row.`, 0);
    const d = v.findIndex((x, j) => j >= 1 && j <= 7 && Math.abs(x) > 6.3);
    if (d >= 0) return bad(`Line ${ln}: ${COLS[d]} is ${cells[d]}, which looks like degrees. Joint angles must be in radians.`, d);
    rows.push(v); if (rows.length > 20000) return { ok: false, msg: 'Please keep a log under 20,000 rows in this version.' };
  }
  if (!rows.length) return { ok: false, msg: 'There is nothing to read yet. Paste a log, choose a file or open a recorded run.' };
  if (rows.length < 60) return { ok: false, msg: `This log has ${rows.length} rows. At least 60 are needed to learn the arm’s own weight.` };
  return { ok: true, n: rows.length, run: { t: rows.map(r => (r[0] - rows[0][0]) * 1000), q: rows.map(r => r.slice(1, 8)), tau: rows.map(r => r.slice(8)) } };
}

/* ---------- run: a short reading state, heavy work in idle time ---------- */
function busy(on, n) {
  chart.classList.toggle('busy', on); $('go').classList.toggle('busy', on); $('go').setAttribute('aria-busy', on);
  $('go').querySelector('span').textContent = on ? 'Reading…' : 'Recover force'; if (on) $('scanT').textContent = n ? `Reading ${nf(n)} rows` : 'Reading';
}
function analyse(text) {
  const id = ++job, t0 = performance.now(); busy(true, countRows(text));
  requestAnimationFrame(() => idle(() => {
    if (id !== job) return;
    const res = parse(text); let out = null, ms = 0;
    if (res.ok) { const a = performance.now(); out = E.recover(res.run); ms = performance.now() - a }
    setTimeout(() => { if (id !== job) return; if (res.ok) ok(res, out, ms); else fail(res); busy(false) }, still ? 0 : Math.max(0, 560 - (performance.now() - t0)));
  }));
}
function ok(res, out, ms) {
  mine = { run: res.run, out }; pinK = -1; curK = -1;
  msg.classList.remove('bad'); ta.removeAttribute('aria-invalid'); errB.hidden = true;
  msg.textContent = `${nf(res.n)} rows read in ${(ms / 1000).toFixed(2)} s, on this device. Fast free motion can cause false spikes, so only contacts above ${LIM} N are listed.`;
  setSrc(src ? src.name : 'Pasted text', res.n, src ? src.kind : 'paste');
  $('copy').disabled = false; contacts(); draw(true); list();
}
function fail(res) {
  mine = null; evs = []; pinK = -1;
  msg.textContent = res.msg; msg.classList.add('bad'); ta.setAttribute('aria-invalid', 'true');
  if (res.line) {
    const code = res.col == null ? esc(res.raw) : res.cells.map((s, j) => j === res.col ? `<mark>${esc(s || ' ')}</mark>` : esc(s)).join('<i>,</i>');
    errB.innerHTML = `<div class="lg-err-c"><span class="ln tab" aria-hidden="true">${res.line}</span><code>${code}</code></div><button type="button" class="lg-err-go" data-line="${res.line}">Show line ${res.line} in the box</button>`;
    errB.hidden = false; const m = errB.querySelector('mark'), cd = errB.querySelector('code'); if (m) cd.scrollLeft = Math.max(0, m.offsetLeft - cd.clientWidth / 2);
  } else errB.hidden = true;
  clearChart(res.line ? 'Fix the marked line and try again.' : 'Fix the log and try again.');
}
errB.addEventListener('click', e => {
  const b = e.target.closest('.lg-err-go'); if (!b) return;
  const ln = +b.dataset.line, lines = ta.value.split('\n'); let s = 0; for (let i = 0; i < ln - 1; i++) s += lines[i].length + 1;
  ta.focus({ preventScroll: true }); ta.setSelectionRange(s, s + (lines[ln - 1] || '').replace(/\r$/, '').length);
  ta.scrollTop = Math.max(0, (ln - 3) * (parseFloat(getComputedStyle(ta).lineHeight) || 20));
});

/* ---------- contacts above the limit ---------- */
function contacts() {
  const { run, out } = mine, m = out.mag; evs = []; let s = -1;
  for (let i = 0; i < m.length; i++) {
    if (m[i] > LIM && s < 0) s = i;
    if (s >= 0 && (m[i] <= LIM || i === m.length - 1)) { const e = m[i] > LIM ? i + 1 : i; let pk = s; for (let k = s; k < e; k++) if (m[k] > m[pk]) pk = k; evs.push({ s, e: e - 1, pk, t0: run.t[s], t1: run.t[e - 1], peak: m[pk] }); s = -1 }
  }
}
function list() {
  const top = evs.map((e, k) => ({ e, k })).sort((a, b) => b.e.peak - a.e.peak).slice(0, 5);
  evb.innerHTML = evs.length ? `<div class="ev-h label"><span>#</span><span>Starts</span><span>Lasts</span><span>Peak</span></div><ol class="ev-l">`
    + top.map(({ e, k }, r) => `<li><button type="button" class="ev-r" data-k="${k}" aria-pressed="false" aria-label="Contact ${r + 1}: starts at ${(e.t0 / 1000).toFixed(1)} s, lasts ${((e.t1 - e.t0) / 1000).toFixed(1)} s, peak ${e.peak.toFixed(0)} N. Show it on the chart."><span class="rk tab">${r + 1}</span><span class="tab">${(e.t0 / 1000).toFixed(1)} s</span><span class="tab">${((e.t1 - e.t0) / 1000).toFixed(1)} s</span><span class="tab"><b>${e.peak.toFixed(0)}</b> N</span></button></li>`).join('')
    + `</ol><p class="note ev-n">${evs.length > 5 ? `The five strongest of ${evs.length} contacts. ` : ''}Hover or select a contact to find it on the chart.</p>`
    : `<p class="note empty">No contact above ${LIM} N in this log.</p>`;
}

/* ---------- chart: rebuilt only when the data or the size change ---------- */
function draw(anim) {
  if (!mine) return;
  const { run, out } = mine, t = run.t, y = out.mag, n = t.length, w = svg.clientWidth || 600, h = svg.clientHeight || 260, L = 42, R = 10, T = 12, B = 26, Tn = t[n - 1] || 1;
  let mx = LIM * 1.2; for (let i = 0; i < n; i++) if (y[i] > mx) mx = y[i]; const top = mx * 1.08;
  const X = v => L + (w - L - R) * v / Tn, Y = v => T + (h - B - T) * (1 - v / top), P = i => X(t[i]).toFixed(1) + ' ' + Y(y[i]).toFixed(1); C = { X, Y, L, R, T, B, w, h, Tn };
  let g = ''; const st = step(top), ts = step(Tn / 1000);
  for (let v = 0; v <= top; v += st) g += `<path class="gl" d="M${L} ${Y(v).toFixed(1)}H${w - R}"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${+v.toFixed(1)}</text>`;
  for (let v = 0; v <= Tn / 1000 - ts * .3; v += ts) g += `<text x="${X(v * 1000).toFixed(1)}" y="${h - 6}" text-anchor="${v ? 'middle' : 'start'}">${+v.toFixed(1)}s</text>`;
  const bands = evs.map((e, k) => `<rect class="band" data-k="${k}" x="${X(e.t0).toFixed(1)}" y="${T}" width="${Math.max(3, X(e.t1) - X(e.t0)).toFixed(1)}" height="${h - B - T}" rx="3"/>`).join('');
  let d = ''; const px = Math.max(1, Math.round(w - L - R)), per = n / px;
  if (per > 2) for (let b = 0; b < px; b++) { const s = Math.floor(b * per), e = Math.min(n, Math.floor((b + 1) * per)); let il = s, ih = s; for (let k = s; k < e; k++) { if (y[k] < y[il]) il = k; if (y[k] > y[ih]) ih = k } d += (d ? 'L' : 'M') + P(Math.min(il, ih)) + 'L' + P(Math.max(il, ih)) }
  else for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + P(i);
  const a = anim && !still ? ' draw' : '';
  svg.innerHTML = `<defs><linearGradient id="lgFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12b5a0" stop-opacity=".24"/><stop offset="1" stop-color="#12b5a0" stop-opacity="0"/></linearGradient></defs>${g}<g class="bands">${bands}</g>`
    + `<path class="lim" d="M${L} ${Y(LIM).toFixed(1)}H${w - R}"/><text class="lim-t" x="${w - R}" y="${(Y(LIM) - 6).toFixed(1)}" text-anchor="end">${LIM} N</text>`
    + `<path class="area${a}" d="${d}L${X(Tn).toFixed(1)} ${Y(0).toFixed(1)}L${X(0).toFixed(1)} ${Y(0).toFixed(1)}Z"/><path class="ln${a}" pathLength="1" d="${d}"/>`
    + `<g class="xh"><path class="xh-l"/><circle class="xh-d" r="4.5"/></g>`;
  svg.setAttribute('tabindex', '0'); svg.setAttribute('aria-label', `Recovered force for your log: ${evs.length} contact${evs.length === 1 ? '' : 's'} above ${LIM} N. Use the left and right arrow keys to read values.`);
  chart.classList.add('has'); $('emp').classList.add('gone');
  if (pinK >= 0) mark(pinK);
}
function clearChart(t) {
  C = null; svg.innerHTML = ''; svg.setAttribute('tabindex', '-1'); chart.classList.remove('has'); ctip.classList.remove('show'); evb.innerHTML = ''; $('copy').disabled = true;
  const em = $('emp'); em.classList.remove('gone'); em.classList.toggle('bad', !!t); em.querySelector('.emp-t').textContent = t || 'Your recovered force will draw here.';
}

/* ---------- crosshair and tooltip ---------- */
function at(k) {
  if (!mine || !C) return; const { run, out } = mine; k = clamp(k, 0, run.t.length - 1); curK = k;
  const x = C.X(run.t[k]), y = C.Y(out.mag[k]), g = svg.querySelector('.xh'), ek = evs.findIndex(e => k >= e.s && k <= e.e);
  g.classList.add('on'); g.firstChild.setAttribute('d', `M${x.toFixed(1)} ${C.T}V${C.h - C.B}`); g.lastChild.setAttribute('cx', x.toFixed(1)); g.lastChild.setAttribute('cy', y.toFixed(1));
  ctip.innerHTML = `<span class="label tab">${(run.t[k] / 1000).toFixed(2)} s</span><b class="tab">${out.mag[k].toFixed(1)}<small>N</small></b>${ek >= 0 ? '<span class="ctag">In contact</span>' : ''}`;
  const w = ctip.offsetWidth, h = ctip.offsetHeight; let tx = x + 14; if (tx + w > C.w - 2) tx = x - 14 - w;
  ctip.style.setProperty('--x', Math.max(0, tx).toFixed(0) + 'px'); ctip.style.setProperty('--y', clamp(y - h - 12, 0, C.h - C.B - h).toFixed(0) + 'px'); ctip.classList.add('show');
  for (const r of evb.querySelectorAll('.ev-r')) r.classList.toggle('near', +r.dataset.k === ek);
}
function off() { const g = svg.querySelector('.xh'); if (g) g.classList.remove('on'); ctip.classList.remove('show'); curK = -1; evb.querySelectorAll('.ev-r.near').forEach(r => r.classList.remove('near')) }
const rest = () => pinK >= 0 && evs[pinK] ? at(evs[pinK].pk) : off();
function kOf(e) {
  const b = svg.getBoundingClientRect(), tm = clamp((e.clientX - b.left - C.L) / (C.w - C.L - C.R), 0, 1) * C.Tn, t = mine.run.t; let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] < tm) lo = m; else hi = m } return tm - t[lo] < t[hi] - tm ? lo : hi;
}
svg.addEventListener('pointermove', e => { if (mine && C) at(kOf(e)) });
svg.addEventListener('pointerdown', e => { if (mine && C) at(kOf(e)) });
svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') rest() });
svg.addEventListener('keydown', e => {
  if (!mine) return; const n = mine.run.t.length, s = e.shiftKey ? 10 : 1, k = curK < 0 ? 0 : curK, m = { ArrowRight: k + s, ArrowLeft: k - s, Home: 0, End: n - 1 }[e.key];
  if (m !== undefined) { e.preventDefault(); at(m) } else if (e.key === 'Escape') off();
});
svg.addEventListener('focus', () => { if (mine && curK < 0) at(evs.length ? evs.reduce((a, b) => b.peak > a.peak ? b : a).pk : 0) });
svg.addEventListener('blur', rest);

/* ---------- contact rows light up their stretch ---------- */
function mark(k) { svg.classList.toggle('focus', k >= 0); svg.querySelectorAll('.band').forEach(b => b.classList.toggle('on', +b.dataset.k === k)); if (k >= 0 && evs[k]) at(evs[k].pk) }
evb.addEventListener('pointerover', e => { const r = e.target.closest('.ev-r'); if (r && pinK < 0) mark(+r.dataset.k) });
evb.addEventListener('pointerout', e => { const r = e.target.closest('.ev-r'); if (r && !r.contains(e.relatedTarget) && pinK < 0) { mark(-1); off() } });
evb.addEventListener('focusin', e => { const r = e.target.closest('.ev-r'); if (r && pinK < 0) mark(+r.dataset.k) });
evb.addEventListener('focusout', e => { if (pinK < 0 && !evb.contains(e.relatedTarget)) { mark(-1); off() } });
evb.addEventListener('click', e => {
  const r = e.target.closest('.ev-r'); if (!r) return; const k = +r.dataset.k; pinK = pinK === k ? -1 : k;
  for (const b of evb.querySelectorAll('.ev-r')) b.setAttribute('aria-pressed', +b.dataset.k === pinK); mark(pinK >= 0 ? pinK : k);
});

/* ---------- inputs: paste, file, drop, recorded runs ---------- */
function loadRun(i) { const r = runs[i]; if (!r) return; ta.value = toCSV(r); setSrc(label(r), r.t.length, 'run'); analyse(ta.value) }
function fillEx() {
  const sel = $('ex'); if (!runs.length || sel.options.length > 1) return; sel.options[0].textContent = innerWidth < 520 ? 'Example run' : 'Load an example run';
  sel.insertAdjacentHTML('beforeend', [6, 7].map(c => `<optgroup label="${c === 6 ? 'Setup A' : 'Setup B'}">` + runs.map((r, i) => r.cfg === c ? `<option value="${i}">${esc(label(r))}${r.sensor.some(f => Math.hypot(f[0], f[1], f[2]) > 10) ? ' · contact' : ''}</option>` : '').join('') + '</optgroup>').join(''));
}
Maat.on('data', fillEx); fillEx();
$('ex').addEventListener('change', e => { if (e.target.value !== '') loadRun(+e.target.value) });
$('try').onclick = () => { $('ex').value = '2'; loadRun(2) };
$('go').onclick = () => analyse(ta.value);
ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); analyse(ta.value) } });
let it; ta.addEventListener('input', () => {
  drop.classList.toggle('has', !!ta.value); $('ex').value = ''; clearTimeout(it);
  it = setTimeout(() => { const keep = src && src.kind !== 'paste'; setSrc(ta.value.trim() ? (keep ? src.name.replace(/, edited$/, '') + ', edited' : 'Pasted text') : null, countRows(ta.value), keep ? 'edit' : 'paste') }, 200);
});
async function readFile(f) {
  if (!f) return; $('ex').value = '';
  if (!/\.(csv|txt|tsv)$/i.test(f.name) && f.type && !/^text\//.test(f.type)) return fail({ msg: `“${f.name}” is not a CSV or text file.` });
  if (f.size > 8e6) return fail({ msg: `“${f.name}” is ${(f.size / 1e6).toFixed(1)} MB. Please keep a log under 8 MB in this version.` });
  const t = await f.text(); ta.value = t; setSrc(f.name, countRows(t), 'file'); analyse(t);
}
$('pick').onclick = () => $('file').click();
$('file').onchange = e => { readFile(e.target.files[0]); e.target.value = '' };
{ let dn = 0; const files = e => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
  drop.addEventListener('dragenter', e => { if (!files(e)) return; e.preventDefault(); dn++; drop.classList.add('over') });
  drop.addEventListener('dragover', e => { if (!dn) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy' });
  drop.addEventListener('dragleave', () => { if (dn && --dn === 0) drop.classList.remove('over') });
  drop.addEventListener('drop', e => { if (!dn) return; e.preventDefault(); dn = 0; drop.classList.remove('over'); readFile(e.dataTransfer.files[0]) }) }
$('clr').onclick = () => {
  job++; busy(false); ta.value = ''; $('ex').value = ''; setSrc(null); mine = null; evs = []; pinK = -1;
  msg.textContent = ''; msg.classList.remove('bad'); errB.hidden = true; ta.removeAttribute('aria-invalid'); clearChart(); ta.focus();
};
$('copy').onclick = async () => {
  if (!mine) return; const { run, out } = mine, b = $('copy');
  try { await navigator.clipboard.writeText('time,fx,fy,fz,force\n' + run.t.map((t, i) => [(t / 1000).toFixed(3), ...out.force[i].map(v => v.toFixed(2)), out.mag[i].toFixed(2)].join(',')).join('\n')); b.textContent = 'Copied'; b.classList.add('done') }
  catch (e) { b.textContent = 'Copy was blocked' }
  setTimeout(() => { b.textContent = 'Copy as CSV'; b.classList.remove('done') }, 1800);
};
ta.setAttribute('data-lenis-prevent', '');
Maat.on('resize', () => { if (mine) { off(); draw(false) } });
}
