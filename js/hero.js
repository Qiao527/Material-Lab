/* Hero: the arm turns as you scroll and the opening line hands over to the second statement. */
{
const { $, still, clamp, mix, ease, band, HOME, G, prog, near, A, arm } = window.Maat;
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

Maat.on('ready', () => { const a = arm('hero', 'c1', 'light', { maxPixelRatio: 1.5 }); if (a) { hero(performance.now()); requestAnimationFrame(() => $('c1').classList.add('on')) } });
Maat.on('frame', now => { if (near('top', 0)) hero(now) });
Maat.on('resize', () => { heroP = -1 });
}
