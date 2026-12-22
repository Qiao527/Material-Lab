/* Your log: paste or drop a CSV, recover force locally, list the contacts. */
{
const { $, E, plot, runs } = window.Maat;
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

Maat.on('resize', drawMine);
}
