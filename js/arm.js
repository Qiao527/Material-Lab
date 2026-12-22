/*
 * MaatArm: a sculptural 7-joint arm for three.js r149 (global THREE, no add-ons).
 *
 * The body is one continuous serpentine limb. Every link is a signed-distance
 * field (a swept tube cut by its two joint planes), meshed once in the browser
 * with surface nets, so there are no visible primitives. The joint chain is the
 * recorded robot's chain (metres, z up), so joint logs drive it exactly.
 */
(function () {
  'use strict';

  var TEAL = 0x12b5a0;

  // ---------------------------------------------------------------- kinematics

  var HALF_PI = 1.57079632679;
  var PI = 3.14159265359;

  // Fixed parent-to-joint transforms: xyz (m), rpy (rad). Every axis is local +z.
  var JOINTS = [
    { xyz: [0, 0, 0.1575], rpy: [0, 0, 0] },
    { xyz: [0, 0, 0.2025], rpy: [HALF_PI, 0, PI] },
    { xyz: [0, 0.2045, 0], rpy: [HALF_PI, 0, PI] },
    { xyz: [0, 0, 0.2155], rpy: [HALF_PI, 0, 0] },
    { xyz: [0, 0.1845, 0], rpy: [-HALF_PI, PI, 0] },
    { xyz: [0, 0, 0.2155], rpy: [HALF_PI, 0, 0] },
    { xyz: [0, 0.081, 0], rpy: [-HALF_PI, PI, 0] }
  ];

  var TIP_Z = 0.192;                       // gripper tip, along the flange z axis

  // --------------------------------------------------------------------- shape

  var SEAM_R = [0.074, 0.073, 0.055, 0.064, 0.047, 0.050, 0.035]; // body radius at each joint
  var GAP = 0.0024;                        // half the width of a seam

  // Links 1..6 share one form. "pitch" is the centre of the elbow joint, "along"
  // points from there to the wrist-roll joint at distance len, and "side" is the
  // side of the elbow plane on which the link lies. Sides alternate up the arm.
  var LINKS = [
    { pitch: [0, 0, 0.2025], along: [0, 0, -1], side: [0, -1, 0], len: 0.2025, jp: 1, jr: 0, swing: 0.200, waist: 0.011, cell: 0.0072, fillet: 0.026 },
    { pitch: [0, 0, 0],      along: [0, 1, 0],  side: [0, 0, 1],  len: 0.2045, jp: 1, jr: 2, swing: 0.190, waist: 0.010, cell: 0.0070, fillet: 0.026 },
    { pitch: [0, 0, 0.2155], along: [0, 0, -1], side: [0, -1, 0], len: 0.2155, jp: 3, jr: 2, swing: 0.180, waist: 0.010, cell: 0.0070, fillet: 0.026 },
    { pitch: [0, 0, 0],      along: [0, 1, 0],  side: [0, 0, -1], len: 0.1845, jp: 3, jr: 4, swing: 0.170, waist: 0.008, cell: 0.0066, fillet: 0.026 },
    { pitch: [0, 0, 0.2155], along: [0, 0, -1], side: [0, 1, 0],  len: 0.2155, jp: 5, jr: 4, swing: 0.155, waist: 0.008, cell: 0.0066, fillet: 0.026 },
    { pitch: [0, 0, 0],      along: [0, 1, 0],  side: [0, 0, 1],  len: 0.081,  jp: 5, jr: 6, swing: 0.125, waist: 0.000, cell: 0.0054, fillet: 0.004 }
  ];

  function smoothMax(a, b, k) {
    var h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  }

  function smoothMin(a, b, k) {
    return -smoothMax(-a, -b, k);
  }

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function smoothstep(a, b, x) {
    var t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  // Samples a planar cubic Bezier at even arc length: [x0, y0, r0, x1, y1, r1, ...].
  // Both ends run on along their tangents by "extend" metres.
  function samplePath(p, radius, n, extend) {
    function at(t) {
      var m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
      return [
        a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0],
        a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]
      ];
    }
    var fine = 400, lengths = [0], previous = at(0), i;
    for (i = 1; i <= fine; i++) {
      var q = at(i / fine);
      lengths.push(lengths[i - 1] + Math.hypot(q[0] - previous[0], q[1] - previous[1]));
      previous = q;
    }
    var step = lengths[fine] / n, extra = Math.round(extend / step), out = [], cursor = 0;
    function run(from, towards, distance, r) {
      var dx = from[0] - towards[0], dy = from[1] - towards[1], l = Math.hypot(dx, dy);
      out.push(from[0] + dx / l * distance, from[1] + dy / l * distance, r);
    }
    for (i = extra; i > 0; i--) run(p[0], at(0.002), i * step, radius(0));
    for (i = 0; i <= n; i++) {
      while (cursor < fine - 1 && lengths[cursor + 1] < i * step) cursor++;
      var t = Math.min(1, (cursor + (i * step - lengths[cursor]) / (lengths[cursor + 1] - lengths[cursor])) / fine);
      out.push(at(t)[0], at(t)[1], radius(t));
    }
    for (i = 1; i <= extra; i++) run(p[3], at(0.998), i * step, radius(1));
    out.step = step;
    out.meanRadius = (radius(0) + radius(1)) / 2;
    return out;
  }

  // Distance from (x, y, z) to a tube of varying radius around a path in z = 0.
  // A soft minimum over the samples: k sets how far tight inner bends are filled.
  var sampleDistance = new Float64Array(128);
  function tubeDistance(path, x, y, z, k) {
    var n = path.length / 3, best = 1e9, i, d;
    for (i = 0; i < n; i++) {
      var dx = x - path[3 * i], dy = y - path[3 * i + 1];
      d = sampleDistance[i] = Math.sqrt(dx * dx + dy * dy + z * z) - path[3 * i + 2];
      if (d < best) best = d;
    }
    if (best > 0.05) return best;
    var sum = 0;
    for (i = 0; i < n; i++) {
      d = (sampleDistance[i] - best) / k;
      if (d < 12) sum += Math.exp(-d);
    }
    // A straight tube would sum to about sqrt(2 pi k r) / step; take that out.
    return best - k * Math.log(sum * path.step / Math.sqrt(6.2832 * k * path.meanRadius));
  }

  // One link as { f(x,y,z), min, max, cell, seams } in its own joint frame.
  function linkField(L) {
    var Rp = SEAM_R[L.jp], Rr = SEAM_R[L.jr];
    var path = samplePath(
      [[0, 0], [0, L.swing], [L.len * 0.45, 0], [L.len, 0]],      // (along, side)
      function (t) {
        var s = Math.sin(Math.PI * t);
        return Rp + (Rr - Rp) * smoothstep(0, 1, t) - L.waist * s * s;
      },
      36, 0.03
    );
    var clearance = Rp + 0.005;
    var normal = [
      L.along[1] * L.side[2] - L.along[2] * L.side[1],
      L.along[2] * L.side[0] - L.along[0] * L.side[2],
      L.along[0] * L.side[1] - L.along[1] * L.side[0]
    ];

    function f(x, y, z) {
      var p = [x - L.pitch[0], y - L.pitch[1], z - L.pitch[2]];
      var u = dot3(p, L.along), s = dot3(p, L.side), n = dot3(p, normal);
      var d = tubeDistance(path, u, s, n, 0.008);
      // Room for the neighbouring link's half of the elbow.
      var radial = Math.sqrt(u * u + n * n);
      var room = smoothMax(s - GAP, radial - clearance, 0.010);
      // Crisp at the seam itself, a soft fillet where the body runs past it.
      d = smoothMax(d, -room, 0.013 + L.fillet * smoothstep(0.92, 1.12, radial / Rp));
      // Flat face at the roll joint.
      return smoothMax(d, u - (L.len - GAP), 0.016);
    }

    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (var i = 0; i < path.length; i += 3) {
      for (var a = 0; a < 3; a++) {
        var c = L.pitch[a] + path[i] * L.along[a] + path[i + 1] * L.side[a];
        lo[a] = Math.min(lo[a], c - path[i + 2]);
        hi[a] = Math.max(hi[a], c + path[i + 2]);
      }
    }
    return {
      f: f, min: lo, max: hi, cell: L.cell,
      seams: [
        { joint: L.jp, at: L.pitch, axis: L.side, r: Rp },
        { joint: L.jr, at: [0, 1, 2].map(function (k) { return L.pitch[k] + L.len * L.along[k]; }), axis: L.along, r: Rr }
      ]
    };
  }

  // Foot: a flared bell that rises into the first joint.
  function baseField() {
    var top = JOINTS[0].xyz[2] - GAP;
    function f(x, y, z) {
      var h = Math.min(1, z / top);
      var r = SEAM_R[0] + 0.052 * Math.pow(1 - h, 2.6);
      var d = (Math.sqrt(x * x + y * y) - r) * 0.8;
      d = smoothMax(d, z - top, 0.016);
      return smoothMax(d, 0.001 - z, 0.024);
    }
    return {
      f: f, min: [-0.135, -0.135, 0], max: [0.135, 0.135, top], cell: 0.0080,
      seams: [{ joint: 0, at: JOINTS[0].xyz, axis: [0, 0, 1], r: SEAM_R[0] }]
    };
  }

  // Hand: a soft palm that divides into two curved fingers, opening along x.
  function handField() {
    var finger = samplePath(
      [[0.024, 0.052], [0.078, 0.082], [0.062, 0.140], [0.0125, TIP_Z - 0.006]],
      function (t) { return 0.0165 - 0.0085 * smoothstep(0, 1, t); },
      40, 0
    );
    var R = SEAM_R[6];
    function f(x, y, z) {
      // Mirrored in x; rounded off at the palm so the two halves meet without a ridge.
      var soft = 0.012 * (1 - smoothstep(0.075, 0.12, z));
      var ax = Math.sqrt(x * x + soft * soft);
      var over = Math.max(z - 0.026, 0);
      var neck = Math.sqrt(x * x + y * y + over * over) - (R - 0.011 * smoothstep(0, 0.045, z));
      var qx = Math.max(ax - 0.018, 0);
      var palm = Math.sqrt(qx * qx + y * y + (z - 0.045) * (z - 0.045)) - 0.0235;
      var d = smoothMin(neck, palm, 0.034);
      var claw = tubeDistance(finger, ax, z, y * 0.74, 0.003);
      claw = smoothMax(claw, 0.0052 - ax, 0.006);                // flat gripping faces
      d = smoothMin(d, claw, 0.036);
      return smoothMax(d, GAP - z, 0.012);
    }
    return {
      f: f, min: [-0.078, -0.045, 0], max: [0.078, 0.045, TIP_Z + 0.004], cell: 0.0040,
      seams: [{ joint: 6, at: [0, 0, 0], axis: [0, 0, 1], r: R }]
    };
  }

  // ------------------------------------------------------------------- meshing

  // Naive surface nets; vertices are then pulled onto the exact surface and get
  // the field's own gradient as normal, so shading is smooth at any distance.
  function meshField(field) {
    var f = field.f, h = field.cell, pad = 2 * h;
    var ox = field.min[0] - pad, oy = field.min[1] - pad, oz = field.min[2] - pad;
    var nx = Math.ceil((field.max[0] + pad - ox) / h) + 1;
    var ny = Math.ceil((field.max[1] + pad - oy) / h) + 1;
    var nz = Math.ceil((field.max[2] + pad - oz) / h) + 1;
    var grid = new Float32Array(nx * ny * nz);
    var B = 4, reach = B * h * 1.1;
    var i, j, k, c;

    function id(x, y, z) { return x + nx * (y + ny * z); }

    // Fill block by block; a block far from the surface needs only its sign.
    for (k = 0; k < nz; k += B) for (j = 0; j < ny; j += B) for (i = 0; i < nx; i += B) {
      var centre = f(ox + (i + 1.5) * h, oy + (j + 1.5) * h, oz + (k + 1.5) * h);
      var far = Math.abs(centre) > reach;
      for (var kk = k; kk < Math.min(k + B, nz); kk++)
        for (var jj = j; jj < Math.min(j + B, ny); jj++)
          for (var ii = i; ii < Math.min(i + B, nx); ii++)
            grid[id(ii, jj, kk)] = far ? centre : f(ox + ii * h, oy + jj * h, oz + kk * h);
    }

    var cellVertex = new Int32Array(nx * ny * nz).fill(-1);
    var pos = [];
    var corner = new Float64Array(8);
    for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      var inside = 0;
      for (c = 0; c < 8; c++) {
        corner[c] = grid[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
        if (corner[c] < 0) inside++;
      }
      if (inside === 0 || inside === 8) continue;
      var sx = 0, sy = 0, sz = 0, count = 0;
      for (c = 0; c < 8; c++) for (var b = 1; b < 8; b <<= 1) {
        if (c & b) continue;
        var v0 = corner[c], v1 = corner[c | b];
        if ((v0 < 0) === (v1 < 0)) continue;
        var t = v0 / (v0 - v1);
        sx += (c & 1) + (b === 1 ? t : 0);
        sy += ((c >> 1) & 1) + (b === 2 ? t : 0);
        sz += (c >> 2) + (b === 4 ? t : 0);
        count++;
      }
      cellVertex[id(i, j, k)] = pos.length / 3;
      pos.push(ox + (i + sx / count) * h, oy + (j + sy / count) * h, oz + (k + sz / count) * h);
    }

    var index = [];
    function dist2(a, b) {
      var x = pos[3 * a] - pos[3 * b], y = pos[3 * a + 1] - pos[3 * b + 1], z = pos[3 * a + 2] - pos[3 * b + 2];
      return x * x + y * y + z * z;
    }
    function quad(a, b, c2, d, flip) {
      if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
      if (flip) { var s = b; b = d; d = s; }
      if (dist2(a, c2) <= dist2(b, d)) index.push(a, b, c2, a, c2, d);
      else index.push(a, b, d, b, c2, d);
    }
    for (k = 1; k < nz - 1; k++) for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) {
      var g = grid[id(i, j, k)] < 0;
      if (g !== grid[id(i + 1, j, k)] < 0)
        quad(cellVertex[id(i, j - 1, k - 1)], cellVertex[id(i, j, k - 1)], cellVertex[id(i, j, k)], cellVertex[id(i, j - 1, k)], !g);
      if (g !== grid[id(i, j + 1, k)] < 0)
        quad(cellVertex[id(i - 1, j, k - 1)], cellVertex[id(i - 1, j, k)], cellVertex[id(i, j, k)], cellVertex[id(i, j, k - 1)], !g);
      if (g !== grid[id(i, j, k + 1)] < 0)
        quad(cellVertex[id(i - 1, j - 1, k)], cellVertex[id(i, j - 1, k)], cellVertex[id(i, j, k)], cellVertex[id(i - 1, j, k)], !g);
    }

    var n = pos.length / 3;
    var normals = new Float32Array(3 * n), occlusion = new Float32Array(n), glow = new Float32Array(2 * n);
        for (var v = 0; v < n; v++) {
      var x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2], gx, gy, gz, len;
      for (var pass = 0; pass < 5; pass++) {
        var e = pass < 4 ? 0.0010 : 0.0030;        // wider for the shading normal
        gx = f(x + e, y, z) - f(x - e, y, z);
        gy = f(x, y + e, z) - f(x, y - e, z);
        gz = f(x, y, z + e) - f(x, y, z - e);
        len = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        gx /= len; gy /= len; gz /= len;
        if (pass === 4) break;
        var move = f(x, y, z) / Math.max(len / (2 * e), 0.5);
        move = Math.max(-0.6 * h, Math.min(0.6 * h, move));
        x -= gx * move; y -= gy * move; z -= gz * move;
      }
      pos[3 * v] = x; pos[3 * v + 1] = y; pos[3 * v + 2] = z;
      normals[3 * v] = gx; normals[3 * v + 1] = gy; normals[3 * v + 2] = gz;

      var shade = 0, weight = 1;
      for (var a = 1; a <= 5; a++) {
        var step = 0.011 * a;
        shade += weight * Math.max(0, step - f(x + gx * step, y + gy * step, z + gz * step)) / step;
        weight *= 0.75;
      }
      occlusion[v] = Math.max(0.25, 1 - 0.42 * shade);

      // Distance to the rim of each seam: light from the ring spills over it.
      field.seams.forEach(function (seam, si) {
        var p = [x - seam.at[0], y - seam.at[1], z - seam.at[2]];
        var along = dot3(p, seam.axis);
        var radial = Math.sqrt(Math.max(0, dot3(p, p) - along * along));
        var d = Math.sqrt(along * along + (radial - seam.r) * (radial - seam.r));
        glow[2 * v + si] = Math.exp(-d / 0.0085);
        occlusion[v] *= 1 - 0.35 * Math.exp(-d / 0.007);
      });
    }
    return { position: new Float32Array(pos), normal: normals, occlusion: occlusion, glow: glow, index: index };
  }

  // Meshing takes a moment, so all instances on a page share the arrays.
  var bodyCache = null;
  function bodyMeshes() {
    if (!bodyCache) {
      var fields = [baseField()].concat(LINKS.map(linkField), [handField()]);
      bodyCache = fields.map(function (field) {
        var mesh = meshField(field);
        mesh.joints = field.seams.map(function (s) { return s.joint; });
        return mesh;
      });
    }
    return bodyCache;
  }

  // ------------------------------------------------------------------ lighting

  // Studio light rigs. Panels: [direction, width, height, brightness].
  var THEMES = {
    light: {
      exposure: 0.98, color: 0xcdcfcf, metalness: 0.55, roughness: 0.45, envIntensity: 1.0,
      surround: 0.62, seam: 0x1b1e1f,
      panels: [
        [[0.1, 0.1, 1.0], 9, 9, 1.75],
        [[1.0, -0.25, 0.25], 4.5, 12, 1.45],
        [[-1.0, 0.25, 0.25], 4.5, 12, 1.45],
        [[0.35, -1.0, 0.0], 5.0, 12, 0.16],
        [[-0.35, 1.0, 0.0], 5.0, 12, 0.16],
        [[0, 0, -1.0], 12, 12, 0.36]
      ],
      key: 0.45, fill: 0.10, rim: 0.0, shadow: 0.30, glowColor: TEAL
    },
    dark: {
      exposure: 1.18, color: 0xd9dbdc, metalness: 0.52, roughness: 0.44, envIntensity: 1.0,
      surround: 0.02, seam: 0x050606,
      panels: [
        [[0.2, 0.1, 1.0], 5, 5, 2.4],
        [[1.0, -0.5, 0.2], 2.6, 12, 2.2],
        [[-1.0, 0.5, 0.2], 2.6, 12, 2.6],
        [[0.2, 1.0, 0.1], 1.4, 10, 1.2],
        [[-0.3, -1.0, 0.0], 5, 10, 0.06]
      ],
      key: 0.32, fill: 0.015, rim: 0.25, shadow: 0, glowColor: 0x2fe0c8
    }
  };

  function linear(THREE, hex) {
    return new THREE.Color(hex).convertSRGBToLinear();
  }

  function makeEnvironment(THREE, renderer, theme) {
    var scene = new THREE.Scene();
    var box = new THREE.BoxGeometry(30, 30, 30);
    var plane = new THREE.PlaneGeometry(1, 1);
    var materials = [];
    function flat(level, side) {
      var m = new THREE.MeshBasicMaterial({ side: side });
      m.color.setScalar(level);
      materials.push(m);
      return m;
    }
    scene.add(new THREE.Mesh(box, flat(theme.surround, THREE.BackSide)));
    theme.panels.forEach(function (p) {
      var mesh = new THREE.Mesh(plane, flat(p[3], THREE.DoubleSide));
      mesh.position.fromArray(p[0]).normalize().multiplyScalar(8);
      mesh.up.set(0, 0, 1);
      if (Math.abs(p[0][2]) > 0.95) mesh.up.set(0, 1, 0);
      mesh.lookAt(0, 0, 0);
      mesh.scale.set(p[1], p[2], 1);
      scene.add(mesh);
    });
    var pmrem = new THREE.PMREMGenerator(renderer);
    var target = pmrem.fromScene(scene, 0.04, 0.1, 100);
    pmrem.dispose();
    box.dispose();
    plane.dispose();
    materials.forEach(function (m) { m.dispose(); });
    return target;
  }

  function radialTexture(THREE, stops) {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(function (s) { g.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  // ------------------------------------------------------------------ instance

  function build(THREE, canvas, opts) {
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxPixelRatio || 2, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = opts.shadows !== false;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(opts.fov || 28, 1, 0.05, 30);
    camera.up.set(0, 0, 1);

    var disposables = [];
    function own(x) { disposables.push(x); return x; }

    // Joint tree
    var links = [new THREE.Group()];
    scene.add(links[0]);
    JOINTS.forEach(function (j, i) {
      var fixed = new THREE.Group();
      fixed.position.fromArray(j.xyz);
      fixed.quaternion.setFromEuler(new THREE.Euler(j.rpy[0], j.rpy[1], j.rpy[2], 'ZYX'));
      var turning = new THREE.Group();
      fixed.add(turning);
      links[i].add(fixed);
      links.push(turning);
    });

    // Porcelain body
    var loadUniforms = JOINTS.map(function () { return { value: 0 }; });
    var glowUniform = { value: new THREE.Color() };
    var bodyMaterials = [];

    function bodyMaterial(joints) {
      var m = own(new THREE.MeshPhysicalMaterial({ clearcoat: 0.25, clearcoatRoughness: 0.45 }));
      m.onBeforeCompile = function (shader) {
        shader.uniforms.uLoadA = loadUniforms[joints[0]];
        shader.uniforms.uLoadB = joints.length > 1 ? loadUniforms[joints[1]] : { value: 0 };
        shader.uniforms.uGlow = glowUniform;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float occlusion;\nattribute vec2 seamGlow;\nvarying float vOcclusion;\nvarying vec2 vSeamGlow;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcclusion = occlusion;\nvSeamGlow = seamGlow;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uLoadA;\nuniform float uLoadB;\nuniform vec3 uGlow;\nvarying float vOcclusion;\nvarying vec2 vSeamGlow;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * (uLoadA * vSeamGlow.x + uLoadB * vSeamGlow.y);')
          .replace('#include <aomap_fragment>', [
            'reflectedLight.indirectDiffuse *= vOcclusion;',
            'reflectedLight.indirectSpecular *= vOcclusion;',
            'reflectedLight.directDiffuse *= mix(1.0, vOcclusion, 0.6);',
            'reflectedLight.directSpecular *= vOcclusion;'
          ].join('\n'));
      };
      bodyMaterials.push(m);
      return m;
    }

    bodyMeshes().forEach(function (data, i) {
      var g = own(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
      g.setAttribute('occlusion', new THREE.BufferAttribute(data.occlusion, 1));
      g.setAttribute('seamGlow', new THREE.BufferAttribute(data.glow, 2));
      g.setIndex(data.index);
      var mesh = new THREE.Mesh(g, bodyMaterial(data.joints));
      mesh.castShadow = mesh.receiveShadow = true;
      links[i].add(mesh);
    });

    // Dark core and light ring inside each seam
    var seamMaterial = own(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }));
    var ringMaterials = SEAM_R.map(function (r, i) {
      var core = new THREE.Mesh(own(new THREE.CylinderGeometry(r - 0.0075, r - 0.0075, i === 6 ? 0.009 : 0.020, 48, 1)), seamMaterial);
      core.rotation.x = Math.PI / 2;
      var m = own(new THREE.MeshBasicMaterial({ toneMapped: false }));
      var ring = new THREE.Mesh(own(new THREE.CylinderGeometry(r - 0.007, r - 0.007, 2 * GAP + 0.004, 72, 1, true)), m);
      ring.rotation.x = Math.PI / 2;
      links[i + 1].add(core, ring);
      return m;
    });

    // Dark gripping pads
    var padGeometry = own(new THREE.CapsuleGeometry(0.0042, 0.018, 4, 12));
    [-1, 1].forEach(function (s) {
      var pad = new THREE.Mesh(padGeometry, seamMaterial);
      pad.position.set(s * 0.0072, 0, TIP_Z - 0.016);
      pad.rotation.x = Math.PI / 2;
      pad.scale.set(0.75, 1, 1.5);
      links[7].add(pad);
    });

    // Force arrow: solid where in front of the arm, faint where the arm hides it
    var arrow = new THREE.Group();
    var shaftGeometry = own(new THREE.CylinderGeometry(1, 1, 1, 20, 1));
    shaftGeometry.translate(0, 0.5, 0);
    var headGeometry = own(new THREE.LatheGeometry(
      [[0, 0], [0.8, 0.0], [0.96, 0.05], [1, 0.14], [0.94, 0.26], [0.16, 1.9], [0.08, 1.98], [0, 2]]
        .map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 28));
    var solid = own(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, emissiveIntensity: 0.62, envMapIntensity: 0.25, toneMapped: false }));
    var ghost = own(new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.2, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false
    }));
    var shafts = [], heads = [];
    [ghost, solid].forEach(function (m, order) {
      var shaft = new THREE.Mesh(shaftGeometry, m), head = new THREE.Mesh(headGeometry, m);
      shaft.renderOrder = head.renderOrder = order === 0 ? 3 : 1;
      shafts.push(shaft);
      heads.push(head);
      arrow.add(shaft, head);
    });
    arrow.visible = false;
    scene.add(arrow);

    var glowTexture = own(radialTexture(THREE, [[0, 1], [0.12, 0.72], [0.3, 0.3], [0.6, 0.07], [1, 0]]));
    var glowMaterial = own(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    var glow = new THREE.Sprite(glowMaterial);
    glow.renderOrder = 4;
    glow.visible = false;
    scene.add(glow);

    // Soft contact shadow under the foot (pale ground only)
    var contactTexture = own(radialTexture(THREE, [[0, 1], [0.42, 0.9], [0.6, 0.34], [0.8, 0.08], [1, 0]]));
    var contactMaterial = own(new THREE.MeshBasicMaterial({ map: contactTexture, color: 0x000000, transparent: true, depthWrite: false, toneMapped: false }));
    var contact = new THREE.Mesh(own(new THREE.PlaneGeometry(0.52, 0.52)), contactMaterial);
    contact.position.z = -0.001;
    scene.add(contact);

    // Lights
    var key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(1.6, -1.5, 3.0);
    key.target.position.set(0.1, 0, 0.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 7;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.006;
    var sc = key.shadow.camera;
    sc.left = sc.bottom = -1.05; sc.right = sc.top = 1.05; sc.near = 1; sc.far = 6;
    var rim = new THREE.DirectionalLight(0xffffff, 0);
    rim.position.set(-2, 2, 1.2);
    var fill = new THREE.AmbientLight(0xffffff, 0);
    scene.add(key, key.target, rim, fill);

    // State
    var theme = null, environments = {}, loads = [0, 0, 0, 0, 0, 0, 0];
    var view = { az: -0.9, el: 0.12, dist: 3.1, tx: 0.15, ty: 0, tz: 0.62 };
    var width = 1, height = 1;
    var tipPoint = new THREE.Vector3(), scratch = new THREE.Vector3();
    var UP = new THREE.Vector3(0, 1, 0);
    var forceDirection = new THREE.Vector3(), forceAmount = 0;
    var dead = false;

    function paintLoads() {
      var off = linear(THREE, theme.seam), on = linear(THREE, theme.glowColor);
      for (var i = 0; i < 7; i++) {
        loadUniforms[i].value = loads[i];
        ringMaterials[i].color.copy(off).lerp(on, Math.pow(loads[i], 0.7));
      }
    }

    function placeTip() {
      links[0].updateMatrixWorld(true);
      tipPoint.set(0, 0, TIP_Z).applyMatrix4(links[7].matrixWorld);
      arrow.position.copy(tipPoint);
      glow.position.copy(tipPoint);
    }

    var api = {
      setPose: function (q) {
        for (var i = 0; i < 7; i++) links[i + 1].rotation.z = +q[i] || 0;
        placeTip();
      },

      setForce: function (v, scale) {
        var n = v ? Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) : 0;
        forceAmount = n >= 1 && isFinite(n) ? n : 0;
        arrow.visible = glow.visible = forceAmount > 0;
        if (!forceAmount) return;
        var appear = 0.25 + 0.75 * smoothstep(1, 4, n);
        var length = Math.min(0.42, 0.045 * Math.sqrt(n) * (scale > 0 ? scale : 1)) * appear;
        var r = 0.0026 + 0.0125 * length;
        var headR = r * 2.7;
        var shaftLength = Math.max(length - 2 * headR, 0.001);
        forceDirection.set(v[0], v[1], v[2]).divideScalar(n);
        arrow.quaternion.setFromUnitVectors(UP, forceDirection);
        shafts.forEach(function (s) { s.scale.set(r, shaftLength + 0.001, r); });
        heads.forEach(function (h) { h.position.y = shaftLength; h.scale.setScalar(headR); });
        glow.scale.setScalar(0.10 + 0.30 * length);
        glowMaterial.opacity = appear * (0.40 + 0.9 * length);
      },

      setLoads: function (a) {
        for (var i = 0; i < 7; i++) loads[i] = clamp01(a ? +a[i] || 0 : 0);
        paintLoads();
      },

      setView: function (v) {
        for (var name in view) if (v && typeof v[name] === 'number' && isFinite(v[name])) view[name] = v[name];
        var c = Math.cos(view.el);
        camera.position.set(
          view.tx + view.dist * c * Math.cos(view.az),
          view.ty + view.dist * c * Math.sin(view.az),
          view.tz + view.dist * Math.sin(view.el)
        );
        camera.lookAt(view.tx, view.ty, view.tz);
        camera.updateMatrixWorld(true);
      },

      setTheme: function (name) {
        name = name === 'dark' ? 'dark' : 'light';
        theme = THEMES[name];
        if (!environments[name]) environments[name] = own(makeEnvironment(THREE, renderer, theme));
        scene.environment = environments[name].texture;
        renderer.toneMappingExposure = theme.exposure;
        bodyMaterials.forEach(function (m) {
          m.color.copy(linear(THREE, theme.color));
          m.metalness = theme.metalness;
          m.roughness = theme.roughness;
          m.envMapIntensity = theme.envIntensity;
        });
        seamMaterial.color.copy(linear(THREE, theme.seam));
        key.intensity = theme.key;
        rim.intensity = theme.rim;
        fill.intensity = theme.fill;
        contactMaterial.opacity = theme.shadow;
        contact.visible = theme.shadow > 0;
        var teal = linear(THREE, theme.glowColor);
        glowUniform.value.copy(teal).multiplyScalar(1.5);
        solid.color.copy(teal);
        solid.emissive.copy(teal);
        ghost.color.copy(teal);
        glowMaterial.color.copy(teal);
        paintLoads();
      },

      resize: function () {
        width = canvas.clientWidth || width;
        height = canvas.clientHeight || height;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      },

      render: function () {
        if (!dead) renderer.render(scene, camera);
      },

      tip: function () {
        return tipPoint.toArray();
      },

      project: function (p) {
        scratch.set(p[0], p[1], p[2]).project(camera);
        return [(scratch.x + 1) * 0.5 * width, (1 - scratch.y) * 0.5 * height];
      },

      dispose: function () {
        if (dead) return;
        dead = true;
        disposables.forEach(function (x) { x.dispose(); });
        if (key.shadow.map) key.shadow.map.dispose();
        renderer.dispose();
      },

      // Read-only extra: triangles drawn in the last frame, shadow pass excluded.
      triangles: function () {
        var n = 0;
        scene.traverseVisible(function (o) {
          if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        });
        return n;
      }
    };

    api.resize();
    api.setTheme(opts.theme);
    api.setView(opts.view || view);
    api.setPose(opts.pose || [0, 0.6, 0, -1.4, 0, 1.0, 0]);
    return api;
  }

  window.MaatArm = {
    create: function (canvas, opts) {
      try {
        if (!window.THREE || !canvas) return null;
        return build(window.THREE, canvas, opts || {});
      } catch (error) {
        if (window.console) console.warn('MaatArm: 3D view unavailable.', error);
        return null;
      }
    }
  };
})();
