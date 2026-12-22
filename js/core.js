/* Maat core: shared helpers, smooth scroll, layout cache, reveal, nav, 3D arms, charts, data and the one frame loop.
   Each page section lives in its own file (hero.js, push.js, method.js, proof.js, arms.js, replay.js, log.js) and plugs in with Maat.on(). */
window.Maat = (() => {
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
const G = {}; const geo = () => { for (const el of document.querySelectorAll('main > section[id]')) { G[el.id] = { top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight } } G.vh = innerHeight };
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
const runs = [];
const label = r => { const m = r.scene.match(/task_0*(\d+)_user_0*(\d+)_scene_0*(\d+)/); return `Task ${m[1]} · operator ${m[2]} · take ${m[3]}` };
const kAt = (t, time) => { let k = 0; while (k < t.length - 1 && t[k + 1] <= time) k++; return k };
const qAt = (r, time) => { const k = kAt(r.t, time), j = Math.min(k + 1, r.t.length - 1), f = j > k ? clamp((time - r.t[k]) / (r.t[j] - r.t[k]), 0, 1) : 0; return { k, q: r.q[k].map((v, i) => mix(v, r.q[j][i], f)) } };

/* ---------- events: sections register here ---------- */
const evs = {}; const on = (n, f) => (evs[n] = evs[n] || []).push(f); const emit = (n, ...a) => (evs[n] || []).forEach(f => { try { f(...a) } catch (e) { console.error(e) } });
const warmQ = []; const warm = f => warmQ.push(f); const runWarm = () => { const f = warmQ.shift(); if (f) idle(() => { f(); runWarm() }) };
const api = { $, E, still, clamp, mix, ease, band, fmt, HOME, lenis, goTo, G, geo, prog, near, A, arm, idle, warm, step, path, plot, label, kAt, qAt, runs, on, emit };

/* ---------- one loop for everything ---------- */
let last = 0;
function size() { geo(); for (const k in A) if (A[k]) A[k].resize(); emit('resize') }
let rz, lw = innerWidth; addEventListener('resize', () => { if (innerWidth === lw && Math.abs(innerHeight - G.vh) < 140) { geo(); return } lw = innerWidth; clearTimeout(rz); rz = setTimeout(size, 120) });
function frame(now) {
  const dt = Math.min(100, now - (last || now)); last = now;
  if (lenis) lenis.raf(now);
  navTick(); emit('frame', now, dt);
  requestAnimationFrame(frame);
}

/* ---------- start, once every section script has registered ---------- */
document.addEventListener('DOMContentLoaded', () => {
  geo(); new ResizeObserver(() => geo()).observe(document.querySelector('main'));
  if (!window.THREE || !window.MaatArm) for (const c of document.querySelectorAll('canvas:not(.c2d)')) c.style.display = 'none';
  const begin = () => { document.body.classList.add('ready'); emit('ready'); requestAnimationFrame(frame); setTimeout(runWarm, 1600) };
  (document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]) : Promise.resolve()).then(begin);
  fetch('data/runs.json').then(r => { if (!r.ok) throw 0; return r.json() }).then(d => { runs.push(...d); emit('data', runs); geo() })
    .catch(() => emit('dataError'));
});
return api;
})();
