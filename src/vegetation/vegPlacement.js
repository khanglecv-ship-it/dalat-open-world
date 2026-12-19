import { rng } from './vegAtlas.js';
import { llToGame } from '../geography/projection.js';

// Hand-placed (rule-placed) vegetation from the reference notes. Every position here is INFERRED from OSM geometry
// (road centrelines, lake and park polygons) plus the notes below; none of it is a surveyed tree inventory.
//   - Hồ Xuân Hương shore (refs/20_social_refs §3, refs/19_youtube_vlogs): trees on the grass verge of the lake ring road
//     (Trần Quốc Toản); mai anh đào "line the shore"; mature pines by the lake. Whitewashed trunks (1.2-1.5 m) only
//     on the verge row of selected ~150 m stretches (coordinator fact-check: local, not every tree). Verge width
//     comes from the lake polygon (4-20 m in reality). Species mix (65 % cherry / 35 % pine) is an assumption.
//   - mai anh đào streets (refs/11_recent_streetscape_2025 §2e): Trần Hưng Đạo, Lê Đại Hành, Hùng Vương, Cô Giang,
//     Yersin, Tương Phố (Vạn Kiếp is not in the OSM extract); sparse on Đèo Prenn (ref 11 says the 100 mature trees were
//     planned for Nov 2026, ref 12 says planted: placed at low density) and around Hồ Tuyền Lâm; young trees in the parks
//     around Hồ Xuân Hương (200 new trees, Jan 2026).
//   - dã quỳ clumps (ref 11): Phù Đổng Thiên Vương, Triệu Việt Vương, Đèo Prenn, Quốc lộ 20, Phạm Hồng Thái, Vạn Thành;
//     only on non-urban verges (WorldCover not built-up / water).
//   - Trương Công Định: no street trees (refs/21_truong_cong_dinh §6), so nothing is placed within 14 m of it.

export const MODEL = { PINE_A: 0, PINE_B: 1, CHERRY_A: 2, CHERRY_B: 3, BROAD: 4, DAQUY: 5 };
export const FLAG = { WASH: 1, SMOOTH: 2 };
const CHERRY_STREETS = new Set(['Trần Hưng Đạo', 'Lê Đại Hành', 'Hùng Vương', 'Cô Giang', 'Yersin', 'Tương Phố', 'Vạn Kiếp']);
const DAQUY_ROADS = new Set(['Phù Đổng Thiên Vương', 'Triệu Việt Vương', 'Đèo Prenn', 'Quốc lộ 20', 'Phạm Hồng Thái', 'Vạn Thành']);
const NO_TREE_ROADS = new Set(['Trương Công Định']);

function pipRing(x, z, ring) {   // ring: [[x,z],...]
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function pipFlat(x, z, p) {      // p: [x,z,x,z,...]
  let inside = false; const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

export class Lake {
  constructor(L) {
    this.name = L.name; this.level = L.level; this.outer = L.outer; this.inner = L.inner || [];
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const r of this.outer) for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
    this.bb = [a, b, c, d];
  }
  contains(x, z) { return this.outer.some(r => pipRing(x, z, r)) && !this.inner.some(r => pipRing(x, z, r)); }
  // signed distance to the shoreline (negative = in the water); `far` returned when clearly away from the lake
  signed(x, z, far = 1e4) {
    const [a, b, c, d] = this.bb, m = 150;
    if (x < a - m || x > c + m || z < b - m || z > d + m) return far;
    let best = 1e9;
    for (const r of [...this.outer, ...this.inner]) for (let i = 0; i < r.length - 1; i++) best = Math.min(best, segDist(x, z, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]));
    return this.contains(x, z) ? -best : best;
  }
}

// call cb(x, z, tx, tz) at arc-length steps given by spacing()
function walk(r, spacing, start, cb) {
  const p = r.p, n = p.length / 3; let s = start, acc = 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    while (s <= acc + L) { const t = (s - acc) / L; cb(ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / L, (bz - az) / L); s += spacing(); }
    acc += L;
  }
}

export function buildSpecial({ roads, hf, lakes, areas }) {
  const r = rng(20261214), out = [], counts = { washed: 0, shore: 0, shoreWater: 0, shoreLand: 0, street: 0, prenn: 0, tuyenLam: 0, park: 0, daquy: 0, daquyClumps: 0, osmTree: 0, hoabinh: 0, core: 0 };
  const lakeObjs = lakes.filter(L => L.area >= 300).map(L => new Lake(L));
  const XH = lakeObjs.find(l => l.name === 'Hồ Xuân Hương'), TL = lakeObjs.find(l => l.name === 'Hồ Tuyền Lâm');
  // on land and at least m metres from every lake (WorldCover 'water' also covers parts of the grass verges, so the polygons decide)
  const dry = (x, z, m = 1.5) => hf.inside(x, z) && lakeObjs.every(l => l.signed(x, z) >= m);
  const cherry = () => (r() < 0.5 ? MODEL.CHERRY_A : MODEL.CHERRY_B);
  const pine = () => (r() < 0.5 ? MODEL.PINE_A : MODEL.PINE_B);
  const add = (x, z, m, h, v, f, tag) => { out.push({ x, z, m, h, v, f, tag }); counts[tag]++; if (f & FLAG.WASH) counts.washed++; };
  const sideW = (rd) => (rd.hasSide ? (rd.rank >= 5 ? 2.6 : 1.6) : 0);
  const named = (set) => roads.list.filter(rd => rd.n && set.has(rd.n) && !rd.alley);

  // --- Hồ Xuân Hương shore: verge rows along the lake ring road
  if (XH) for (const rd of roads.list) {
    if (rd.n !== 'Trần Quốc Toản') continue;
    const hw = rd.w / 2, sw = sideW(rd);
    let k = 0, arc = 0, washStretch = -1, wash = false;
    walk(rd, () => { const d = 9 + 5 * r(); arc += d; return d; }, 3 + 6 * r(), (x, z, tx, tz) => {
      k++;
      const st = Math.floor(arc / 150); if (st !== washStretch) { washStretch = st; wash = r() < 0.4; }
      if (XH.signed(x, z) > 45) return;
      const nx = -tz, nz = tx, sg = XH.signed(x + nx * 8, z + nz * 8) < XH.signed(x - nx * 8, z - nz * 8) ? 1 : -1;
      // lake side, on the grass verge behind the kerb / sidewalk
      let o = hw + sw + 1.2 + 1.6 * r(), qx = x + sg * nx * o, qz = z + sg * nz * o, dq = XH.signed(qx, qz);
      if (dq < 1.8) { o = hw + sw + 0.6; qx = x + sg * nx * o; qz = z + sg * nz * o; dq = XH.signed(qx, qz); }
      if (dq >= 1.5 && hf.height(qx, qz) > XH.level + 0.25) {
        const c = r() < 0.65;
        add(qx, qz, c ? cherry() : pine(), c ? 6 + 4 * r() : 18 + 12 * r(), c ? 0.95 + 0.3 * r() : 0.9 + 0.2 * r(), wash ? FLAG.WASH : 0, 'shore');
        // wide verge: a second, waterside row (mostly cherries) a few metres from the water
        if (dq > 11 && r() < 0.7) {
          const e = dq - 3.5 - 2 * r(), wx = qx + sg * nx * e, wz = qz + sg * nz * e;
          if (XH.signed(wx, wz) > 2.2 && hf.height(wx, wz) > XH.level + 0.2) { const c2 = r() < 0.8; add(wx, wz, c2 ? cherry() : pine(), c2 ? 5.5 + 4 * r() : 16 + 12 * r(), 0.95 + 0.3 * r(), 0, 'shoreWater'); }
        }
      }
      // land side: every other step, sidewalk tree pits / verge
      if (k % 2 === 0 && r() < 0.7) {
        const o2 = hw + (sw ? sw * 0.6 : 1.4) + 0.3 * r(), lx = x - sg * nx * o2, lz = z - sg * nz * o2;
        if (dry(lx, lz)) { const c = r() < 0.45; add(lx, lz, c ? cherry() : pine(), c ? 5.5 + 3.5 * r() : 16 + 10 * r(), 0.9 + 0.25 * r(), 0, 'shoreLand'); }
      }
    });
  }

  // --- mai anh đào streets (ref 11 §2e): both sides, tree pits in the sidewalk (or the verge)
  for (const rd of named(CHERRY_STREETS)) {
    const hw = rd.w / 2, sw = sideW(rd);
    for (const sg of [1, -1]) walk(rd, () => 14 + 10 * r(), 4 + 10 * r(), (x, z, tx, tz) => {
      const o = hw + (sw ? sw * 0.55 : 1.4), px = x - tz * sg * o, pz = z + tx * sg * o;
      if (!dry(px, pz)) return;
      if (r() < 0.85) add(px, pz, cherry(), 4.5 + 3.5 * r(), 0.9 + 0.25 * r(), 0, 'street');
      else add(px, pz, MODEL.BROAD, 7 + 4 * r(), 0.85 + 0.2 * r(), 0, 'street');
    });
  }

  // --- Đèo Prenn: mature cherries at low density, alternating sides
  for (const rd of named(new Set(['Đèo Prenn']))) {
    const hw = rd.w / 2; let s = 1;
    walk(rd, () => 60 + 20 * r(), 20 + 40 * r(), (x, z, tx, tz) => {
      s = -s; const o = hw + 2.2 + r(), px = x - tz * s * o, pz = z + tx * s * o;
      if (dry(px, pz)) add(px, pz, cherry(), 6 + 3 * r(), 1.0 + 0.25 * r(), 0, 'prenn');
    });
  }

  // --- Hồ Tuyền Lâm: sparse cherries on the lake side of roads that follow the shore
  if (TL) for (const rd of roads.list) {
    if (rd.alley || rd.rank < 2) continue;
    const hw = rd.w / 2;
    walk(rd, () => 30 + 12 * r(), 10 * r(), (x, z, tx, tz) => {
      const d = TL.signed(x, z); if (d > 40 || d < 0) return;
      const nx = -tz, nz = tx, sg = TL.signed(x + nx * 6, z + nz * 6) < TL.signed(x - nx * 6, z - nz * 6) ? 1 : -1;
      const o = hw + 2 + r(), px = x + sg * nx * o, pz = z + sg * nz * o;
      if (TL.signed(px, pz) > 2 && dry(px, pz)) add(px, pz, cherry(), 5 + 4 * r(), 0.95 + 0.25 * r(), 0, 'tuyenLam');
    });
  }

  // --- young cherries in the parks around Hồ Xuân Hương (sparse, at most 20 per park)
  if (XH) for (const a of areas) {
    if (a.k !== 'park' && a.k !== 'garden') continue;
    const p = a.p, n = p.length / 2; if (n < 3) continue;
    let cx = 0, cz = 0, ar = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0, j = n - 1; i < n; j = i++) { ar += p[j * 2] * p[i * 2 + 1] - p[i * 2] * p[j * 2 + 1]; cx += p[i * 2]; cz += p[i * 2 + 1]; x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]); z0 = Math.min(z0, p[i * 2 + 1]); z1 = Math.max(z1, p[i * 2 + 1]); }
    ar = Math.abs(ar) / 2; cx /= n; cz /= n;
    if (XH.signed(cx, cz) > 300) continue;
    const want = Math.min(20, Math.floor(ar / 600));
    for (let k = 0, tries = 0; k < want && tries < want * 12; tries++) {
      const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r();
      if (!pipFlat(x, z, p) || !dry(x, z, 2)) continue;
      add(x, z, cherry(), 2.5 + 2 * r(), 0.8 + 0.2 * r(), 0, 'park'); k++;
    }
  }

  // --- dã quỳ clumps on rural verges of the roads ref 11 names (bloom Oct-Dec)
  for (const rd of named(DAQUY_ROADS)) {
    const hw = rd.w / 2;
    walk(rd, () => 70 + 70 * r(), 30 * r(), (x, z, tx, tz) => {
      if (r() > 0.5) return;
      const sg = r() < 0.5 ? 1 : -1, o = hw + 2 + 2 * r(), cx = x - tz * sg * o, cz = z + tx * sg * o;
      const cv = hf.coverAt(cx, cz); if (cv === 50 || cv === 80 || cv === 0 || !dry(cx, cz)) return;
      const m = 3 + ((r() * 5) | 0); counts.daquyClumps++;
      for (let i = 0; i < m; i++) { const a = r() * 6.283, d = 3 * Math.sqrt(r()); add(cx + Math.cos(a) * d + tx * (r() - 0.5) * 4, cz + Math.sin(a) * d + tz * (r() - 0.5) * 4, MODEL.DAQUY, 1.8 + 1.4 * r(), 0.9 + 0.4 * r(), 0, 'daquy'); }
    });
  }

  // no-tree corridors (segments) for the generic garden-tree pass
  const noTree = [];
  for (const rd of roads.list) if (rd.n && NO_TREE_ROADS.has(rd.n)) { const q = rd.p; for (let i = 0; i < q.length / 3 - 1; i++) noTree.push([q[i * 3], q[i * 3 + 2], q[i * 3 + 3], q[i * 3 + 5]]); }
  const nearNoTree = (x, z, m = 14) => noTree.some(s => segDist(x, z, s[0], s[1], s[2], s[3]) < m);

  // --- core street trees (package E, 2026-12-15). Evidence r2 gap #5: "the city centre is almost treeless".
  // Off with ?streettrees=0. Sources, all weak, so every position is INFERRED:
  //   * OSM natural=tree nodes in data/raw/osm_pois.json (2 nodes; ODbL): placed as broadleaves.
  //   * Khu Hòa Bình: "conifers (cypress/pine) along the upper street edge", "big Thuja/cypress street trees"
  //     (refs/19_youtube_vlogs V8 03:41, 05:41); Apr 2026 kiosk clearance left "open space with planters, trees"
  //     (refs/11 §2 timeline). Narrow conifers (the pine model at ~half crown width) on the outer edge of the loop.
  //   * Other named main streets with a sidewalk within ~1.1 km of the market: sparse tree pits (25-40 m, alternating
  //     sides, ~55 %), broadleaf 70 % / pine 30 %. No street-by-street inventory exists in the references; density is
  //     kept low on purpose (Đà Lạt's core streets are mostly tree-less shop canyons, refs/11 §1 "shaded canyons").
  //     Trương Công Định stays tree-less (refs/21 §6), the mai anh đào streets above keep their own rows.
  if (!/[?&]streettrees=0/.test(typeof location !== 'undefined' ? location.search : '')) {
    for (const [lat, lon] of [[11.9389535, 108.4469759], [11.9386832, 108.4290627]]) {
      const [x, z] = llToGame(lat, lon);
      if (dry(x, z)) add(x, z, MODEL.BROAD, 9 + 3 * r(), 1.0 + 0.2 * r(), 0, 'osmTree');
    }
    const HB = [-119, -100];
    for (const rd of roads.list) {
      if (rd.n !== 'Khu Hòa Bình') continue;
      const hw = rd.w / 2, sw = sideW(rd);
      walk(rd, () => 9 + 5 * r(), 3 + 5 * r(), (x, z, tx, tz) => {
        if (r() > 0.6) return;
        const nx = -tz, nz = tx, sg = Math.hypot(x + nx * 5 - HB[0], z + nz * 5 - HB[1]) > Math.hypot(x - nx * 5 - HB[0], z - nz * 5 - HB[1]) ? 1 : -1;
        const o = hw + (sw ? sw * 0.6 : 1.2) + 0.3 * r(), px = x + sg * nx * o, pz = z + sg * nz * o;
        if (dry(px, pz) && !nearNoTree(px, pz, 8)) add(px, pz, pine(), 9 + 4 * r(), 0.45 + 0.1 * r(), 0, 'hoabinh');
      });
    }
    const MK = [-44, -59];
    for (const rd of roads.list) {
      if (!rd.n || !rd.hasSide || rd.rank < 4 || rd.alley || CHERRY_STREETS.has(rd.n) || NO_TREE_ROADS.has(rd.n) || rd.n === 'Khu Hòa Bình' || rd.n === 'Trần Quốc Toản') continue;
      const hw = rd.w / 2, sw = sideW(rd); let s = r() < 0.5 ? 1 : -1;
      walk(rd, () => 25 + 15 * r(), 8 + 20 * r(), (x, z, tx, tz) => {
        s = -s;
        if (Math.hypot(x - MK[0], z - MK[1]) > 1100 || r() > 0.55) return;
        const o = hw + sw * 0.55, px = x - tz * s * o, pz = z + tx * s * o;
        if (!dry(px, pz) || hf.coverAt(px, pz) !== 50 || nearNoTree(px, pz)) return;
        if (r() < 0.7) add(px, pz, MODEL.BROAD, 6.5 + 4.5 * r(), 0.8 + 0.25 * r(), 0, 'core');
        else add(px, pz, pine(), 13 + 6 * r(), 0.7 + 0.2 * r(), 0, 'core');
      });
    }
  }
  return { list: out, counts, lakes: lakeObjs, nearNoTree };
}
