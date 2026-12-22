// Maat engine: reads contact force from joint angles and joint torques.
// 1. learn the arm's own weight, offset and friction from the log itself (robust fit, no force sensor)
// 2. subtract it   3. turn what is left into a force at the wrist with the arm's geometry
(function (root) {
  // LBR iiwa joint frames (metres, radians), from the RH20T robot description. Every axis is local z.
  const CHAIN = [
    [[0,0,0.1575],[0,0,0]],
    [[0,0,0.2025],[1.57079632679,0,3.14159265359]],
    [[0,0.2045,0],[1.57079632679,0,3.14159265359]],
    [[0,0,0.2155],[1.57079632679,0,0]],
    [[0,0.1845,0],[-1.57079632679,3.14159265359,0]],
    [[0,0,0.2155],[1.57079632679,0,0]],
    [[0,0.081,0],[-1.57079632679,3.14159265359,0]]
  ];
  const N = 42, SC = [1, 1, 1, 1, .5, .5, .2];
  const mul = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r };
  const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const rpy = (r, p, y) => { const cr = Math.cos(r), sr = Math.sin(r), cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
    return [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr, sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr, -sp, cp * sr, cp * cr] };
  const rz = t => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1] };
  const C0 = CHAIN.map(([x, r]) => [x, rpy(...r)]);
  function kin(q) {
    let R = [1, 0, 0, 0, 1, 0, 0, 0, 1], p = [0, 0, 0]; const P = [], A = [], M = [];
    for (let i = 0; i < 7; i++) { const d = app(R, C0[i][0]); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; R = mul(R, C0[i][1]); P.push(p); A.push([R[2], R[5], R[8]]); R = mul(R, rz(q[i])); M.push(R) }
    return { P, A, M };
  }
  // 6x7 Jacobian at the flange, row-major
  function jac(k) { const J = []; for (let r = 0; r < 6; r++) J.push(new Array(7)); for (let i = 0; i < 7; i++) { const v = cross(k.A[i], sub(k.P[6], k.P[i])); for (let r = 0; r < 3; r++) { J[r][i] = v[r]; J[r + 3][i] = k.A[i][r] } } return J }
  function rows(k, dq) {
    const G = new Float64Array(7 * N);
    for (let i = 0; i < 7; i++) {
      const a = k.A[i], o = i * N;
      for (let l = i; l < 7; l++) { const d = sub(k.P[l], k.P[i]); G[o + 4 * l] = a[0] * d[1] - a[1] * d[0]; const m = k.M[l]; for (let c = 0; c < 3; c++) G[o + 4 * l + 1 + c] = a[0] * m[3 + c] - a[1] * m[c] }
      G[o + 28 + i] = 1; G[o + 35 + i] = Math.tanh(dq[i] / .02);
    } return G;
  }
  function solveLin(A, b, n) { // Cholesky, A symmetric positive definite
    const L = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * n + j] }
    const y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i] }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k]; y[i] = s / L[i * n + i] } return y;
  }
  function wrench(J, tau, damp = .2) { const s = [1, 1, 1, .2, .2, .2], A = new Float64Array(36), b = new Float64Array(6);
    for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) { let v = 0; for (let k = 0; k < 7; k++) v += J[i][k] * J[j][k]; A[i * 6 + j] = v * s[i] * s[j] + (i === j ? damp * damp : 0) } for (let k = 0; k < 7; k++) b[i] += s[i] * J[i][k] * tau[k] }
    return Array.from(solveLin(A, b, 6), (v, i) => v * s[i]) }
  const norm = v => Math.hypot(v[0], v[1], v[2]);
  function recover(run, keep = .7) {
    const n = run.q.length, { t, q, tau } = run, K = q.map(kin);
    const T = i => Math.max(0, Math.min(n - 1, i)), step = t.map((_, i) => Math.max((i === 0 ? t[1] - t[0] : i === n - 1 ? t[i] - t[i - 1] : (t[i + 1] - t[i - 1]) / 2) / 1000, .02));
    const G = K.map((k, i) => rows(k, q[i].map((_, j) => { const g = i === 0 ? q[1][j] - q[0][j] : i === n - 1 ? q[i][j] - q[i - 1][j] : (q[i + 1][j] - q[i - 1][j]) / 2; return g / step[i] })));
    let use = new Uint8Array(n).fill(1), th;
    const pred = i => { const o = new Array(7); for (let r = 0; r < 7; r++) { let s = 0; for (let c = 0; c < N; c++) s += G[i][r * N + c] * th[c]; o[r] = s } return o };
    let self;
    for (let it = 0; it < 12; it++) {
      const A = new Float64Array(N * N), b = new Float64Array(N);
      for (let i = 0; i < n; i++) if (use[i]) for (let r = 0; r < 7; r++) { const w = 1 / (SC[r] * SC[r]), o = r * N; for (let c = 0; c < N; c++) { const g = G[i][o + c]; if (!g) continue; b[c] += w * g * tau[i][r]; for (let d = 0; d <= c; d++) A[c * N + d] += w * g * G[i][o + d] } }
      for (let c = 0; c < N; c++) { A[c * N + c] += .01; for (let d = 0; d < c; d++) A[d * N + c] = A[c * N + d] }
      th = solveLin(A, b, N); self = q.map((_, i) => pred(i));
      const e = self.map((s, i) => Math.sqrt(s.reduce((a, v, r) => a + ((tau[i][r] - v) / SC[r]) ** 2, 0))), so = [...e].sort((a, b) => a - b), x = keep * (n - 1), f = Math.floor(x), cut = so[f] + (so[Math.min(f + 1, n - 1)] - so[f]) * (x - f);
      const nx = Uint8Array.from(e, v => v <= cut ? 1 : 0); if (nx.every((v, i) => v === use[i])) break; use = nx;
    }
    const contact = tau.map((a, i) => a.map((v, r) => v - self[i][r])), force = contact.map((c, i) => wrench(jac(K[i]), c).slice(0, 3));
    return { self, contact, force, mag: force.map(norm), used: use };
  }
  function score(pred, truth, split = 10) { let a = 0, h = 0, hn = 0; truth.forEach((y, i) => { const e = Math.abs(pred[i] - y); a += e; if (y > split) { h += e; hn++ } }); return { all: a / truth.length, hit: hn ? h / hn : null, n: hn } }
  // what each joint feels when the gripper tip, `reach` metres past the flange, is pushed with force f (N)
  function push(q, f, reach = .192) { const k = kin(q), z = k.A[6], p = k.P[6].map((v, i) => v + z[i] * reach); return q.map((_, i) => { const v = cross(k.A[i], sub(p, k.P[i])); return v[0] * f[0] + v[1] * f[1] + v[2] * f[2] }) }
  root.MaatEngine = { recover, score, push, kin, jac, wrench, norm };
})(typeof window === 'undefined' ? globalThis : window);
