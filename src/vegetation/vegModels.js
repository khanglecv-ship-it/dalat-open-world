import * as THREE from 'three';
import { rng, STATE_DU } from './vegAtlas.js';

// Low-poly vegetation models, built once at load. Every model is modelled at unit height in "world-proportional"
// units (metres / tree height) and stored in model space with x/z divided by the nominal crown ratio K = w/h, so an
// instance matrix scale of (w, h, w) restores real proportions; instances vary w/h around K.
// Vertex attributes: position, normal (bent outward over the crown for soft canopy light), uv (shared atlas),
// color (linear tint / fake AO), aVeg = (bark-u or -1 for foliage, along-axis height, state kind 0/1 cherry/2 dã quỳ).

const srgb = (r, g, b) => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

class MB {
  constructor(K) { this.K = K; this.P = []; this.N = []; this.UV = []; this.C = []; this.V = []; this.I = []; }
  vert(p, n, u, v, c, bu, bv, st) {
    const K = this.K; this.P.push(p[0] / K, p[1], p[2] / K);
    const m = norm([n[0] * K, n[1], n[2] * K]); this.N.push(m[0], m[1], m[2]);
    this.UV.push(u, v); this.C.push(c[0], c[1], c[2]); this.V.push(bu, bv, st);
    return this.P.length / 3 - 1;
  }
  // tapered tube through pts (world-proportional), CCW outward winding; bark coords: around 0..1, along = y
  tube(pts, rad, sides, col, uvW) {
    const rings = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const ref = Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const d = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
      const N = norm([ref[0] - d * T[0], ref[1] - d * T[1], ref[2] - d * T[2]]), B = cross(T, N);
      const ring = [];
      for (let s = 0; s <= sides; s++) {
        const th = s / sides * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        const o = [N[0] * c + B[0] * sn, N[1] * c + B[1] * sn, N[2] * c + B[2] * sn];
        const shade = 0.9 + 0.1 * c;
        ring.push(this.vert(add(pts[i], o, rad[i]), o, uvW[0], uvW[1], [col[0] * shade, col[1] * shade, col[2] * shade], s / sides, pts[i][1], 0));
      }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
      const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s], d = rings[i + 1][s + 1];
      this.I.push(a, b, c, b, d, c);
    }
  }
  // quad card: bottom-centre P, horizontal half-axis U (full width), up axis V (full height)
  card(P, U, V, uv, col, st, nrm) {
    const c0 = add(P, U, -0.5), c1 = add(P, U, 0.5), c2 = add(c1, V), c3 = add(c0, V);
    const q = [[c0, uv[0], uv[1]], [c1, uv[2], uv[1]], [c2, uv[2], uv[3]], [c3, uv[0], uv[3]]].map(([p, u, v]) => this.vert(p, nrm(p), u, v, col, -1, 0, st));
    this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.UV, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aVeg', new THREE.Float32BufferAttribute(this.V, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.tris = this.I.length / 3; g.userData.K = this.K;
    return g;
  }
}

// bent canopy normal: outward from a crown ellipsoid centre, biased upward
const bent = (cy, rx, ry, up = 0.35) => (p) => norm([p[0] / rx, (p[1] - cy) / ry + up, p[2] / rx]);

// ---------------------------------------------------------------- Pinus kesiya (thông ba lá)
// Tall straight bole, self-pruned in stands; whorled ascending branches in the upper ~45 %; brush tufts at the tips.
// lod 0: near model (~500 tris: 8-sided trunk, 3-sided branch tubes, crossed tuft cards);
// lod 1: mid model from the SAME seed/whorl layout (~80 tris: one fan card per branch + one flat card per whorl),
// so the silhouette does not change when a tree crosses the near/mid boundary.
export function pine(seed, A, lod = 0) {
  const K = 0.36, r = rng(seed), r2 = rng(seed * 7919 + 13), mb = new MB(K);   // r: layout (shared by both LODs), r2: tuft detail
  const bark = srgb(112 + 12 * r(), 78, 58), bark2 = srgb(96, 72, 56);
  const lean = [(r() - 0.5) * 0.012, (r() - 0.5) * 0.012];
  const trunkAt = (y) => [lean[0] * y + Math.sin(y * 3.1 + seed) * 0.0028, y, lean[1] * y + Math.cos(y * 2.3 + seed) * 0.0024];
  const tp = [], tr = [], segs = lod ? 3 : 7;
  for (let i = 0; i <= segs; i++) { const t = i / segs, y = t * 0.975; tp.push(trunkAt(y)); tr.push(0.0105 * (1 - 0.82 * t) + (lod ? 0.002 : 0.0065) * Math.exp(-t * 28)); }
  mb.tube(tp, tr, lod ? 4 : 8, bark, A.woodUV);
  // package E (2026-12-15): denser crown. Evidence r2 gap #5 read the old crown (6-8 whorls of 3 short branches with
  // 2-3 small tuft cards) as sparse "maple leaves" on poles. P. kesiya in Đà Lạt stands: crown in the upper ~40 %,
  // 8-10 whorls of 4-5 branches, each branch ending in a dense brush of needle tufts, crown irregular and somewhat
  // flat-topped in old trees, dark grey-green. Bigger, more numerous tuft cards; tris ~500 -> ~700 (near LOD only).
  const cb = 0.56 + 0.08 * r(), cy = (cb + 1) / 2;
  const nuv = A.uv('needle', 3), cuv = A.uv('crown', 4), nrm = bent(cy, 0.15, 0.26, 0.3);
  const tuft = (P, d, size, bright, upness) => {
    const V = norm(add(add([0, 0, 0], d, 1 - upness), [0, 1, 0], upness + 0.35));
    const side = norm([-d[2], 0, d[0]]);
    const U1 = norm(cross(V, side));
    const col = [bright * 0.92, bright, bright * 0.9];
    mb.card(add(P, V, -size * 0.25), [U1[0] * size, U1[1] * size, U1[2] * size], [V[0] * size, V[1] * size, V[2] * size], nuv, col, 0, nrm);
    mb.card(add(P, V, -size * 0.25), [side[0] * size, side[1] * size, side[2] * size], [V[0] * size * 0.95, V[1] * size * 0.95, V[2] * size * 0.95], nuv, [col[0] * 0.95, col[1] * 0.95, col[2] * 0.95], 0, nrm);
  };
  const nW = 8 + ((r() * 3) | 0);
  for (let k = 0; k < nW; k++) {
    const t = k / (nW - 1), y = cb + t * (0.95 - cb) + (r() - 0.5) * 0.02;
    const nb = 4 + (r() < 0.3 ? 1 : 0) - (t > 0.8 ? 1 : 0), a0 = r() * 6.283;
    let Lmax = 0;
    for (let j = 0; j < nb; j++) {
      const a = a0 + j / nb * 6.283 + (r() - 0.5) * 0.8;
      const L = (0.11 + 0.08 * r()) * (1 - 0.55 * t) + 0.025, rise = L * (0.2 + 0.4 * r());
      const d = [Math.cos(a), 0, Math.sin(a)], p0 = trunkAt(y);
      const p1 = add(add(p0, d, L * 0.5), [0, 1, 0], rise * 0.45), p2 = add(add(p0, d, L), [0, 1, 0], rise);
      const nt = 2 + (r() < 0.6 ? 1 : 0);
      const bright = 0.74 + 0.3 * t + (r() - 0.5) * 0.14, up = 0.3 + 0.35 * r();
      Lmax = Math.max(Lmax, L);
      if (lod) {
        // one fan card per branch: base near the trunk, spreading outward/up over the branch
        const V = norm(add(d, [0, 1, 0], 0.55 + rise / L)), side = norm([-d[2], 0, d[0]]), s = L * 1.35 + 0.05;
        mb.card(add(p0, d, L * 0.08), [side[0] * s, 0, side[2] * s], [V[0] * s, V[1] * s, V[2] * s], cuv, [bright, bright, bright], 0, nrm);
        continue;
      }
      mb.tube([p0, p2], [0.0019, 0.0008], 3, bark2, A.woodUV);
      for (let q = 0; q < nt; q++) {
        const s = q === nt - 1 ? 1 : 0.4 + 0.45 * r2();
        const P = s < 0.5 ? lerp3(p0, p1, s * 2) : lerp3(p1, p2, (s - 0.5) * 2);
        const size = (0.07 + 0.035 * r2()) * (0.8 + 0.35 * s);
        tuft(P, norm(add(d, [0, rise / L, 0])), size, bright + 0.1 * s, up + 0.1 * (r2() - 0.5));
      }
    }
    if (lod) {   // flat card for the whorl, so the crown reads from above
      const R = Lmax * 1.05 + 0.03, a = a0 + 0.4, ux = Math.cos(a) * 2 * R, uz = Math.sin(a) * 2 * R, c = trunkAt(y + 0.012);
      mb.card([c[0] + uz * 0.5, c[1], c[2] - ux * 0.5], [ux, 0, uz], [-uz, 0, ux], cuv, [0.9, 0.9, 0.9], 0, nrm);
    }
  }
  // leader
  if (lod) { const a = r() * 6.283; for (let j = 0; j < 2; j++) { const b = a + j * 1.5708; mb.card(trunkAt(0.9), [Math.cos(b) * 0.09, 0, Math.sin(b) * 0.09], [0, 0.11, 0], nuv, [1.05, 1.05, 1.0], 0, nrm); } }
  else for (let q = 0; q < 3; q++) { const a = r2() * 6.283; tuft(trunkAt(0.93 + q * 0.015), [Math.cos(a), 0, Math.sin(a)], 0.065 + 0.025 * r2(), 1.05, 0.85); }
  return mb.build();
}

// ---------------------------------------------------------------- deciduous crowns (mai anh đào, garden broadleaf)
function deciduousNear(seed, A, o) {
  const r = rng(seed), mb = new MB(o.K);
  const bark = o.bark, C = [0, o.cy, 0], nrm = bent(o.cy, o.rx, o.ry, 0.4);
  const tt = o.trunkH, lean = [(r() - 0.5) * 0.04, (r() - 0.5) * 0.04];
  const tp = [[0, 0, 0], [lean[0] * 0.5, tt * 0.5, lean[1] * 0.5], [lean[0], tt, lean[1]]];
  mb.tube(tp, [o.r0 * 1.15, o.r0, o.r0 * 0.85], 7, bark, A.woodUV);
  const cardPts = [];
  const n1 = 3 + (r() < 0.5 ? 1 : 0), a0 = r() * 6.283;
  for (let i = 0; i < n1; i++) {
    const a = a0 + i / n1 * 6.283 + (r() - 0.5) * 0.6, d = [Math.cos(a), 0, Math.sin(a)];
    const base = tp[2], reach = o.reach1 * (0.85 + 0.3 * r()), rise = o.rise1 * (0.85 + 0.3 * r());
    const mid = add(add(base, d, reach * 0.45), [0, 1, 0], rise * 0.6), end = add(add(base, d, reach), [0, 1, 0], rise);
    mb.tube([base, mid, end], [o.r0 * 0.62, o.r0 * 0.45, o.r0 * 0.32], 5, bark, A.woodUV);
    cardPts.push([lerp3(mid, end, 0.5), d, 0.75]);
    const n2 = 2 + (r() < 0.5 ? 1 : 0);
    for (let j = 0; j < n2; j++) {
      const a2 = a + (j - (n2 - 1) / 2) * 0.7 + (r() - 0.5) * 0.3, d2 = [Math.cos(a2), 0, Math.sin(a2)];
      const e2 = add(add(end, d2, o.reach2 * (0.7 + 0.5 * r())), [0, 1, 0], o.rise2 * (0.6 + 0.6 * r()));
      mb.tube([end, e2], [o.r0 * 0.28, o.r0 * 0.1], 4, bark, A.woodUV);
      cardPts.push([e2, d2, 1], [lerp3(end, e2, 0.5), d2, 0.85]);
    }
  }
  for (let i = 0; i < o.fill; i++) {           // fill the dome so the crown is not hollow from above
    const a = r() * 6.283, el = 0.25 + 0.9 * r();
    cardPts.push([[Math.cos(a) * o.rx * 0.75 * Math.cos(el), o.cy + o.ry * 0.8 * Math.sin(el), Math.sin(a) * o.rx * 0.75 * Math.cos(el)], [Math.cos(a), 0, Math.sin(a)], 0.9]);
  }
  for (const [P, d, s] of cardPts) {
    const out = norm([P[0] - C[0], (P[1] - C[1]) * 0.6, P[2] - C[2]]);
    const V = norm(add(out, [0, 1, 0], 0.7)), U = norm([-V[2], 0, V[0]].map((v, k) => v + (k === 1 ? 0 : 0)));
    const W = norm(cross(V, U));
    const size = o.card * (0.8 + 0.4 * r()) * s;
    const b = (0.86 + 0.2 * ((P[1] - o.trunkH) / (1 - o.trunkH)) + (r() - 0.5) * 0.1);
    const col = [b, b, b];
    const bp = add(P, V, -size * 0.35);
    mb.card(bp, [U[0] * size, U[1] * size, U[2] * size], [V[0] * size, V[1] * size, V[2] * size], o.uv, col, o.st, nrm);
    mb.card(bp, [W[0] * size, W[1] * size, W[2] * size], [V[0] * size, V[1] * size, V[2] * size], o.uv, [b * 0.94, b * 0.94, b * 0.94], o.st, nrm);
  }
  return mb.build();
}

export function cherryNear(seed, A) {
  return deciduousNear(seed, A, { K: 1.05, cy: 0.68, rx: 0.42, ry: 0.27, trunkH: 0.3, r0: 0.03, reach1: 0.2, rise1: 0.26, reach2: 0.16, rise2: 0.2,
    card: 0.2, fill: 8, uv: A.uv('cherry', 3), st: 1, bark: srgb(96, 72, 66) });
}
export function broadNear(seed, A) {
  return deciduousNear(seed, A, { K: 0.85, cy: 0.66, rx: 0.36, ry: 0.3, trunkH: 0.34, r0: 0.026, reach1: 0.16, rise1: 0.26, reach2: 0.14, rise2: 0.22,
    card: 0.22, fill: 14, uv: A.uv('broad', 3), st: 0, bark: srgb(92, 80, 68) });
}

function deciduousMid(A, o) {
  const mb = new MB(o.K), nrm = bent(o.cy, o.rx, o.ry, 0.4);
  mb.tube([[0, 0, 0], [0, o.trunkH, 0], [0, o.cy, 0]], [o.r0, o.r0 * 0.8, o.r0 * 0.4], 5, o.bark, A.woodUV);
  const y0 = o.trunkH - 0.04, H = 1 - y0;
  for (let j = 0; j < 3; j++) { const a = j * Math.PI / 3 + 0.3; mb.card([0, y0, 0], [Math.cos(a) * 2 * o.rx, 0, Math.sin(a) * 2 * o.rx], [0, H, 0], o.uv, [1, 1, 1], o.st, nrm); }
  for (const [y, s] of [[o.cy - 0.04, 1.6], [o.cy + o.ry * 0.55, 1.1]]) { const R = o.rx * s * 0.5; mb.card([0, y, -R], [2 * R, 0, 0], [0, 0, 2 * R], o.uv, [0.92, 0.92, 0.92], o.st, nrm); }
  return mb.build();
}
export function cherryMid(A) { return deciduousMid(A, { K: 1.05, cy: 0.66, rx: 0.42, ry: 0.27, trunkH: 0.3, r0: 0.03, uv: A.uv('cherry', 3), st: 1, bark: srgb(96, 72, 66) }); }
export function broadMid(A) { return deciduousMid(A, { K: 0.85, cy: 0.64, rx: 0.36, ry: 0.3, trunkH: 0.34, r0: 0.026, uv: A.uv('broad', 3), st: 0, bark: srgb(92, 80, 68) }); }

// ---------------------------------------------------------------- dã quỳ (Tithonia diversifolia) roadside shrub
export function daquyNear(seed, A) {
  const K = 0.8, r = rng(seed), mb = new MB(K), nrm = bent(0.55, 0.32, 0.4, 0.5);
  const fl = A.uv('daquy', 3), gr = [fl[0] + STATE_DU, fl[1], fl[2] + STATE_DU, fl[3]];
  const ns = 6 + ((r() * 2) | 0);
  for (let i = 0; i < ns; i++) {
    const a = r() * 6.283, d = [Math.cos(a), 0, Math.sin(a)], top = 0.62 + 0.38 * r();
    const b = add([0, 0, 0], d, 0.04 * r()), m = add(add(b, d, 0.1 + 0.08 * r()), [0, 1, 0], top * 0.5), e = add(add(b, d, 0.2 + 0.15 * r()), [0, 1, 0], top);
    mb.tube([b, e], [0.011, 0.004], 3, srgb(92, 104, 60), A.woodUV);
    for (let q = 0; q < 3; q++) {
      const s = 0.35 + q * 0.3 + 0.1 * r(), P = s < 0.5 ? lerp3(b, m, s * 2) : lerp3(m, e, (s - 0.5) * 2);
      const size = 0.28 + 0.12 * r(), aa = a + (r() - 0.5) * 1.5, U = [Math.cos(aa + 1.57) * size, 0, Math.sin(aa + 1.57) * size];
      const V = norm(add([Math.cos(aa) * 0.4, 1, Math.sin(aa) * 0.4], [0, 0, 0]));
      const upper = P[1] > 0.5;
      mb.card(add(P, V, -size * 0.3), U, [V[0] * size, V[1] * size, V[2] * size], upper ? fl : gr, [1, 1, 1], upper ? 2 : 0, nrm);
    }
  }
  return mb.build();
}
export function daquyMid(A) {
  const K = 0.8, mb = new MB(K), nrm = bent(0.5, 0.32, 0.4, 0.5), fl = A.uv('daquy', 3);
  for (let j = 0; j < 3; j++) { const a = j * Math.PI / 3; mb.card([0, 0, 0], [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7], [0, 1, 0], fl, [1, 1, 1], 2, nrm); }
  return mb.build();
}
