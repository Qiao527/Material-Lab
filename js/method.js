/* Method: scrolling replays one real run in three steps: ignore, learn, subtract. */
{
const { $, E, clamp, mix, band, prog, near, A, arm, path, qAt } = window.Maat;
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

Maat.warm(() => { arm('method', 'c4', 'light', { maxPixelRatio: 1.5 }); mP = -1 });
Maat.on('data', d => { const mi = d.findIndex(r => r.cfg === 7 && r.id === 'T1-U14-S4'); M = { run: d[mi], res: E.recover(d[mi]), T: d[mi].t[d[mi].t.length - 1] }; M.tPeak = M.run.t[M.res.mag.indexOf(Math.max(...M.res.mag))]; mBuild() });
Maat.on('frame', () => { if (near('method')) { if (A.method === undefined) { arm('method', 'c4', 'light', { maxPixelRatio: 1.5 }); mP = -1 } method() } });
Maat.on('resize', mBuild);
}
