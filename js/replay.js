/* Replay: any recorded run, force recovered live, the real sensor hidden until the visitor switches it on. */
{
const { $, E, still, clamp, mix, HOME, goTo, near, A, arm, plot, kAt, qAt, runs } = window.Maat;
/* ---------- replay ---------- */
let cur = null, res = null, rk = 0, clock = 0, playing = !still, joint = 1, showS = false, grade = '';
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

Maat.warm(() => { arm('replay', 'c3', 'dark'); tick() });
Maat.on('data', d => {
  for (const c of [7, 6]) { const g = document.createElement('optgroup'); g.label = c === 7 ? 'Setup B' : 'Setup A'; d.forEach((r, i) => { if (r.cfg === c) { const o = document.createElement('option'); o.value = i; o.textContent = `T${r.id.split('-')[0].slice(1)} · op ${r.id.split('-')[1].slice(1)} · take ${r.id.split('-')[2].slice(1)} · ${Math.max(...r.sensor.map(E.norm)).toFixed(0)} N peak`; g.append(o) } }); $('run').append(g) }
  $('run').onchange = e => { load(+e.target.value); setPlay(true) };
  load(d.findIndex(r => r.cfg === 7 && r.id === 'T1-U14-S4'));
});
Maat.on('dataError', () => { $('err').textContent = 'The recorded runs did not load. Reload the page to try again.' });
Maat.on('replay', i => { load(i); setPlay(true); goTo($('replay')) });
Maat.on('frame', (now, dt) => { if (!near('replay')) return; if (A.replay === undefined) { arm('replay', 'c3', 'dark'); tick() }
  if (cur && playing) { clock += dt; if (clock >= cur.t[cur.t.length - 1]) { clock = 0; rk = 0 } rk = kAt(cur.t, clock); tick() } });
Maat.on('resize', () => { charts(); tick() });
}
