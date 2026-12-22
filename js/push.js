/* Push: drag the gripper and see one push spread into seven joints (physics model, not a recording). */
{
const { $, E, clamp, fmt, HOME, lenis, near, A, arm } = window.Maat;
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

Maat.warm(() => { arm('push', 'c2', 'light'); pushDirty = true });
Maat.on('frame', () => { if (near('push') && pushDirty) { if (A.push === undefined) arm('push', 'c2', 'light'); pushDraw(); pushDirty = false } });
Maat.on('resize', () => { pushDirty = true });
}
