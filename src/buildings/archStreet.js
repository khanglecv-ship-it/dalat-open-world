import * as THREE from 'three';

// Street surfaces of the hero block (kerbs, private terraces, steps, ramps, junction asphalt), replacing roads.js
// sidewalks for every road segment whose midpoint lies inside the hero zone (roads.js skips exactly those).
//
// Every band cell is CLIPPED, not just centre-tested: against other carriageways (and against roads.js sidewalks
// of segments it still owns), against non-adjacent segments of its own road, against junction asphalt patches,
// against building footprints (convex hulls), and split along the Voronoi bisector with neighbouring bands.
// Clip edges facing a carriageway get a kerb face down to THAT road's rendered surface, so nothing can stand proud
// into a junction any more. Terrace levels are per plot (cross-slope: raised with risers + a scooter ramp on the
// uphill side, near road level on the downhill side), following NOTES §1/§10 of references/21_truong_cong_dinh.
// Plot levels and tile choice are INFERRED (not surveyed).

const KERB = 0.17, RUN = 0.28, RISE = 0.16;
// Terraces follow the road in sub-steps along the frontage (structure audit C2, references/29_structure_audit/AUDIT.md):
// a plot's terrace is cut into flat sub-steps whose levels differ by <= STEP (or, ~1 plot in 4 on the downhill side, a
// tiled forecourt that slopes with the road), each sub-step LIP above the road at its uphill end. Uphill-side plots add
// 2-3 risers across the depth, capped at CAP above the road (NOTES §1 Cross-slope / §10: right + 0.3-0.9 m, left
// + 0.1-0.3 m). Kerb faces are stone, risers and sub-step faces are the plot's own tile. INFERRED, not surveyed.
const STEP = 0.18, LIP = 0.10, CAP = 0.9, SUBMAX = 3.0, LCAP = 0.27;   // LCAP: downhill-side top above the road (left + 0.1-0.3; was 0.32 -> ~10 % of left lots > 0.3, 18:37 queue)
// Video QEwy90 11:00-12:40 (Aug 2026): on the filmed crest stretch (s < CREST_S, both sides, incl. the TBH-link mouth) the
// shop floors sit one low step (~0.1-0.2 m) above the pavement: no risers / ramps / tall plinths there.
const CREST_S = 70;
const KERBC = [0.8, 0.79, 0.76], OUTC = [0.7, 0.68, 0.64];
// Khu Hòa Bình forecourt, W and SW edges (loop road 99661196 east side, 407703277 north side): the hero band there was a
// 2.6 m raised sidewalk strip (road + 0.17) standing between the road and the road-level cinema apron. Video QEwy90 13:00
// shows the plaza as open paving running straight into the road, so bands whose centre falls in this box are laid FLUSH
// (road + 0.02, no kerb face) in a dark asphalt-grey finish (hoabinh-fix REQUEST_market_ground.md item 1).
const FLUSH_BOX = [-133.9, -85.5, -112.0, -66.0], FLUSHFIN = ['concrete', [0.46, 0.46, 0.47], 2.5];
// Open flush asphalt square south of the KHB forecourt (owner correction via khb-square, 2026-12-15: no island; terrain / gclass
// are asphalt there and roads.js has no kerbs inside). Any band touching this polygon (x, z) is laid FLUSH as well.
const KHB_SQUARE = [[-137, -66], [-103.5, -59.5], [-111, -28], [-114, -28]];   // = roads.js NO_SIDEWALK square (khb-square: apex z -33 -> -28)
function inSquare(x, z) { let c = false; const P = KHB_SQUARE; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
// roads whose frontage is built as per-plot private terraces (TCĐ ×2, TBH, TBH link, TBH connector)
export const PLOT_ROADS = new Set([99661165, 1073349601, 99660934, 99661293, 407703283]);
// patchwork of private terrace finishes (NOTES §1 width, §9 item 10): [accumulator, tint, tile m]
const FINISH = [['side', [1.0, 0.95, 0.84], 1.6], ['side', [1.0, 0.92, 0.66], 1.2], ['concrete', [0.78, 0.77, 0.74], 2.0], ['brick', [1, 1, 1], 1.3],
  ['stone', [0.92, 0.9, 0.86], 1.6], ['side', [0.86, 0.86, 0.86], 1.6], ['side', [0.95, 0.78, 0.7], 0.9], ['concrete', [0.62, 0.6, 0.58], 2.5]];
// ARCH-TRAMMEN (gate g3 c, lot ownership granted for this lot only): MIYAEN No. 67 front edge (QA.arch.miyDbg.e) + its concrete sidewalk finish
const FORKFIN = ['concrete', [0.7, 0.69, 0.66], 2.0];
const MIY_FRONT = { ax: -293.47, az: -206.16, dx: 0.12824, dz: 0.99174, nx: 0.99174, nz: -0.12824, L: 11.7 }, MIYFIN = ['concrete', [0.74, 0.73, 0.7], 2.0];

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
function area2(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p.x * q.z - q.x * p.z; } return a / 2; }
function hull(pts) {   // [[x,z]] -> CCW convex hull [[x,z]]
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
// convex polygon -> half-plane functions g(x,z) >= 0 inside, plus bbox
function convex(Q, ref) {
  let cx = 0, cz = 0; for (const q of Q) { cx += q[0]; cz += q[1]; } cx /= Q.length; cz /= Q.length;
  const gs = [];
  for (let i = 0; i < Q.length; i++) {
    const a = Q[i], b = Q[(i + 1) % Q.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); if (l < 1e-4) continue;
    const ux = ex / l, uz = ez / l; let sg = ux * (cz - a[1]) - uz * (cx - a[0]) >= 0 ? 1 : -1;
    gs.push((x, z) => sg * (ux * (z - a[1]) - uz * (x - a[0])));
  }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of Q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  return { gs, bb: [x0, z0, x1, z1], ref, Q };
}
// Sutherland–Hodgman: keep f >= 0; vertex.l = label of the edge leaving that vertex
function clipKeep(P, f, lab) {
  const out = [], n = P.length; if (n < 3) return out;
  const F = P.map(p => f(p.x, p.z));
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], fa = F[i], fb = F[(i + 1) % n];
    if (fa >= 0) { out.push(a); if (fb < 0) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, l: lab }); } }
    else if (fb >= 0) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, l: a.l }); }
  }
  return out;
}
function subtract(P, C, lab) {   // P \ convex C  -> list of convex pieces
  const gs = C.gs; let allIn = true;
  for (const g of gs) { let mx = -1e9; for (const p of P) mx = Math.max(mx, g(p.x, p.z)); if (mx <= 1e-6) return [P]; }
  for (const p of P) for (const g of gs) if (g(p.x, p.z) < -1e-6) { allIn = false; break; }
  if (allIn) return [];
  const out = [];
  for (let k = 0; k < gs.length; k++) {
    let q = clipKeep(P, (x, z) => -gs[k](x, z), lab);
    for (let j = 0; j < k && q.length >= 3; j++) q = clipKeep(q, gs[j], SEAM);
    if (q.length >= 3 && Math.abs(area2(q)) > 0.003) out.push(q);
  }
  return out;
}
const SEAM = { k: 'seam' }, BLD = { k: 'bld' }, OUT = { k: 'out' }, VSTEP = { k: 'step' }, SUBB = { k: 'sub' };

export class StreetBands {
  constructor(arch) { this.a = arch; this.tris = new Map(); this.TS = 2; }

  // rendered height of road o's carriageway at (x,z) near segment j (roads.js: profile + lift, edges >= terrain + 0.04)
  roadY(o, j, x, z) {
    const p = o.p, ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), y = p[j * 3 + 1] + (p[j * 3 + 4] - p[j * 3 + 1]) * t;
    if (o.alley) return Math.max(y, this.a.hf.height(x, z) + 0.02);
    return this.a.roads._surfY(o, j, t, x, z);   // single source of truth: roads.js raises carriageways to the terrain mesh
  }
  // ---------------------------------------------------------------- ground lookup (terraces, steps, kerbs)
  _addTri(a, b, c) {
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]), S = this.TS;
    const t = [a, b, c];
    for (let gx = Math.floor(x0 / S); gx <= Math.floor(x1 / S); gx++) for (let gz = Math.floor(z0 / S); gz <= Math.floor(z1 / S); gz++) {
      const k = gx * 100003 + gz; let L = this.tris.get(k); if (!L) this.tris.set(k, L = []); L.push(t);
    }
  }
  groundAt(x, z) {
    const L = this.tris.get(Math.floor(x / this.TS) * 100003 + Math.floor(z / this.TS)); if (!L) return null;
    let best = null;
    for (const [a, b, c] of L) {
      const v0x = b[0] - a[0], v0z = b[2] - a[2], v1x = c[0] - a[0], v1z = c[2] - a[2], v2x = x - a[0], v2z = z - a[2];
      const den = v0x * v1z - v1x * v0z; if (Math.abs(den) < 1e-9) continue;
      const u = (v2x * v1z - v1x * v2z) / den, v = (v0x * v2z - v2x * v0z) / den;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      const y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v; if (best === null || y > best) best = y;
    }
    return best;
  }

  // ---------------------------------------------------------------- main
  build({ inZone, buildings, lots, seed = 7 }) {
    const A = this.a.A, hf = this.a.hf, roads = this.a.roads, R = rng(seed);
    this.tris = new Map(); this.plots = [];
    const zb = this.a.zoneBB, pad = 40;
    const nearZ = (x, z) => x > zb[0] - pad && x < zb[2] + pad && z > zb[1] - pad && z < zb[3] + pad;
    const all = roads.list.filter(r => r.n3 >= 2 && !r.b && r.xm === undefined && !(r.b === 0 && r.c === 'construction'));
    const cand = all.filter(r => { const p = r.p; for (let i = 0; i < r.n3; i++) if (nearZ(p[i * 3], p[i * 3 + 2])) return true; return false; });
    const major = (r) => !r.alley && r.kind === 0;
    const owned = (r, i) => { const p = r.p; return major(r) && r.hasSide !== false && inZone((p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 2] + p[i * 3 + 5]) / 2); };
    this.owned = owned;
    // ---- clipper rectangles: every carriageway segment nearby; segments NOT owned here keep their roads.js sidewalk
    const rects = [];
    for (const o of cand) {
      const p = o.p, hw = o.w / 2;
      for (let j = 0; j < o.n3 - 1; j++) {
        const ax = p[j * 3], az = p[j * 3 + 2], bx = p[j * 3 + 3], bz = p[j * 3 + 5], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const dx = (bx - ax) / L, dz = (bz - az) / L;
        const keepSide = major(o) && o.hasSide && !owned(o, j), h = hw + (keepSide ? (o.rank >= 5 ? 2.6 : 1.6) + 0.05 : 0.02);
        const C = convex([[ax - dz * h, az + dx * h], [bx - dz * h, bz + dx * h], [bx + dz * h, bz - dx * h], [ax + dz * h, az - dx * h]], { k: keepSide ? 'xside' : 'kerb', o, j });
        C.o = o; C.j = j; rects.push(C);
      }
    }
    // ---- junction asphalt patches (gaps between ribbon ends of major roads)
    const patches = this._junctions(cand.filter(major), inZone);
    // ---- building hulls
    const blds = [];
    for (const b of buildings) { const xs = b.xs || b.p; if (!xs) continue; const pts = []; for (let i = 0; i < xs.length; i += 2) pts.push([xs[i], xs[i + 1]]); const H = hull(pts); if (H.length >= 3) blds.push(convex(H, BLD)); }
    // ---- owned segments (Voronoi split between neighbouring bands)
    const ownSegs = [];
    for (const r of cand) if (major(r)) for (let i = 0; i < r.n3 - 1; i++) if (owned(r, i)) ownSegs.push({ r, i });
    // ---- bands
    let cells = 0;
    for (const r of cand) {
      if (!major(r)) continue;
      const p = r.p, n = r.n3, hw = r.w / 2, plotRoad = PLOT_ROADS.has(r.id);
      const DMAX = plotRoad ? 3.2 : (r.rank >= 5 ? 2.6 : 1.6);
      const S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]));
      for (const side of [-1, 1]) {
        const off = (k, o) => {   // mitred offset of vertex k
          const kx = p[k * 3], kz = p[k * 3 + 2]; let tx = 0, tz = 0;
          if (k > 0) { const l = Math.hypot(kx - p[k * 3 - 3], kz - p[k * 3 - 1]) || 1; tx += (kx - p[k * 3 - 3]) / l; tz += (kz - p[k * 3 - 1]) / l; }
          if (k < n - 1) { const l = Math.hypot(p[k * 3 + 3] - kx, p[k * 3 + 5] - kz) || 1; tx += (p[k * 3 + 3] - kx) / l; tz += (p[k * 3 + 5] - kz) / l; }
          const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          // segment normal for the cos correction
          const kk = Math.min(k, n - 2), sx = p[kk * 3 + 3] - p[kk * 3], sz = p[kk * 3 + 5] - p[kk * 3 + 2], sl = Math.hypot(sx, sz) || 1;
          const cosA = Math.max(0.6, (-tz * side) * (-sz / sl * side) + (tx * side) * (sx / sl * side));
          return [kx - tz * side * o / cosA, kz + tx * side * o / cosA];
        };
        // plots along the owned runs of this side
        const plots = this._plots(r, side, S, owned, lots, R, plotRoad);
        for (const pl of plots) {
          this._levels(r, side, pl, S, off, hw, R, plotRoad);
          if (pl.drop) continue;
          this.plots.push(pl);
          const fin = pl.finArr || FINISH[pl.fin];
          for (let i = pl.i0; i <= pl.i1; i++) {
            const segL = S[i + 1] - S[i]; if (segL < 0.05) continue;
            const ua = Math.max(pl.u0, S[i]), ub = Math.min(pl.u1, S[i + 1]); if (ub - ua < 0.02) continue;
            const ax = p[i * 3], az = p[i * 3 + 2], dx = (p[i * 3 + 3] - ax) / segL, dz = (p[i * 3 + 5] - az) / segL, nx = -dz * side, nz = dx * side;
            // cells never straddle a sub-step boundary (pl.cuts): each cell takes ONE sub-step level
            const cutU = [ua]; for (const b of pl.cuts || []) if (b > ua + 0.02 && b < ub - 0.02) cutU.push(b); cutU.push(ub);
            const cells2 = [];
            for (let q = 0; q < cutU.length - 1; q++) { const ca = cutU[q], cb = cutU[q + 1], m = Math.max(1, Math.ceil((cb - ca) / 1.2)); for (let c = 0; c < m; c++) cells2.push([ca + (cb - ca) * c / m, ca + (cb - ca) * (c + 1) / m]); }
            const isCut = (u) => (pl.cuts || []).some(b => Math.abs(b - u) < 1e-6);
            for (const [u0, u1] of cells2) {
              const t0 = (u0 - S[i]) / segL, t1 = (u1 - S[i]) / segL, um = (u0 + u1) / 2;
              const sb = pl.subs ? (pl.subs.find(s => um >= s.u0 - 1e-6 && um <= s.u1 + 1e-6) || pl.subs[pl.subs.length - 1]) : null;
              const L2 = (A0, A1, t) => [A0[0] + (A1[0] - A0[0]) * t, A0[1] + (A1[1] - A0[1]) * t];
              const oa = off(i, hw), ob = off(i + 1, hw), Oa = off(i, hw + DMAX), Ob = off(i + 1, hw + DMAX);
              const i0 = L2(oa, ob, t0), i1 = L2(oa, ob, t1), o0 = L2(Oa, Ob, t0), o1 = L2(Oa, Ob, t1);
              const e0 = Math.abs(u0 - pl.u0) < 1e-6 ? { k: 'pb' } : isCut(u0) ? SUBB : SEAM, e1 = Math.abs(u1 - pl.u1) < 1e-6 ? { k: 'pb' } : isCut(u1) ? SUBB : SEAM;
              // split across into the plot's level strips (risers / ramp / terrace)
              const fr = pl.strips;   // [[oFrom, oTo, labelInner]]
              for (const [sA, sB, inner, kStrip] of fr) {
                const fa = (sA - 0) / DMAX, fb = Math.min(1, sB / DMAX); if (fa >= 1) continue;
                const P0 = L2(i0, o0, fa), P1 = L2(i1, o1, fa), Q1 = L2(i1, o1, fb), Q0 = L2(i0, o0, fb);
                let pieces = [[{ x: P0[0], z: P0[1], l: inner }, { x: P1[0], z: P1[1], l: e1 }, { x: Q1[0], z: Q1[1], l: fb >= 1 ? OUT : SEAM }, { x: Q0[0], z: Q0[1], l: e0 }]];
                const bb = (P) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of P) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } return [x0, z0, x1, z1]; };
                const hitBB = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
                const sub = (list, C, lab) => { const out = []; for (const P of list) { if (!hitBB(bb(P), C.bb)) { out.push(P); continue; } for (const q of subtract(P, C, lab)) out.push(q); } return out; };
                for (const C of rects) { if (!pieces.length) break; if (C.o === r && Math.abs(C.j - i) <= 1) continue; pieces = sub(pieces, C, C.ref); }
                for (const C of patches) { if (!pieces.length) break; pieces = sub(pieces, C, C.ref); }
                for (const C of blds) { if (!pieces.length) break; pieces = sub(pieces, C, BLD); }
                // Voronoi split against neighbouring owned bands (nearest kerb wins)
                const cxm = (i0[0] + o1[0]) / 2, czm = (i0[1] + o1[1]) / 2;
                for (const { r: o, i: j } of ownSegs) {
                  if (!pieces.length) break;
                  if (o === r && Math.abs(j - i) <= 1) continue;
                  const q = o.p, bx = q[j * 3], bz = q[j * 3 + 2], ex = q[j * 3 + 3] - bx, ez = q[j * 3 + 5] - bz, l = Math.hypot(ex, ez); if (l < 0.05) continue;
                  const ux = ex / l, uz = ez / l, tt = (cxm - bx) * ux + (czm - bz) * uz; if (tt < -2 || tt > l + 2) continue;
                  const f2c = ux * (czm - bz) - uz * (cxm - bx); if (Math.abs(f2c) > o.w / 2 + DMAX + 3) continue;
                  const s2 = f2c >= 0 ? 1 : -1, hwo = o.w / 2;
                  const g = (x, z) => (s2 * (ux * (z - bz) - uz * (x - bx)) - hwo) - ((x - ax) * nx + (z - az) * nz - hw);
                  const out = []; for (const P of pieces) { const c = clipKeep(P, g, VSTEP); if (c.length >= 3 && Math.abs(area2(c)) > 0.003) out.push(c); } pieces = out;
                }
                for (const P of pieces) { this._emit(P, pl, kStrip, r, i, ax, az, nx, nz, hw, fin, sb, S[i], dx, dz); cells++; }
              }
            }
          }
        }
      }
    }
    this._patchMesh(patches);
    return { cells, patches: patches.length, plots: this.plots.length };
  }

  // plots along owned runs: lot frontages first (one terrace per lot), gaps cut into 4–6.5 m plots
  _plots(r, side, S, owned, lots, R, plotRoad) {
    const n = r.n3, out = [];
    let i = 0;
    while (i < n - 1) {
      if (!owned(r, i)) { i++; continue; }
      let j = i; while (j + 1 < n - 1 && owned(r, j + 1)) j++;
      const U0 = S[i], U1 = S[j + 1];
      const cuts = new Set([U0, U1]);
      if (plotRoad) {
        for (const L of lots) if (L.road === r && L.side === side) { if (L.u0 > U0 && L.u0 < U1) cuts.add(L.u0); if (L.u1 > U0 && L.u1 < U1) cuts.add(L.u1); }
        const cs = [...cuts].sort((a, b) => a - b);
        for (let k = 0; k < cs.length - 1; k++) { let a = cs[k]; const b = cs[k + 1]; while (b - a > 7.5) { a += 4 + R() * 2.5; cuts.add(a); } }
      } else { for (let u = U0 + 8; u < U1 - 4; u += 8) cuts.add(u); }
      const cs = [...cuts].sort((a, b) => a - b);
      for (let k = 0; k < cs.length - 1; k++) {
        const u0 = cs[k], u1 = cs[k + 1]; if (u1 - u0 < 0.05) continue;
        let a = i; while (a < j && S[a + 1] <= u0) a++;
        let b = a; while (b < j && S[b + 1] < u1) b++;
        out.push({ road: r, side, u0, u1, i0: a, i1: b, lot: lots.find(L => L.road === r && L.side === side && Math.abs(L.u0 - u0) < 0.01) || null });
      }
      i = j + 1;
    }
    return out;
  }
  // terrace levels + strips of one plot (INFERRED cross-slope treatment, NOTES §1 Cross-slope / §10; audit C2)
  // pl.subs = flat sub-steps along the frontage [{u0, u1, L0 (kerb-side level), T (top level), E (road max)}], pl.cuts =
  // their inner boundaries, pl.T = highest top (the ground-floor level of an inferred lot), pl.Tmin = lowest top.
  _levels(r, side, pl, S, off, hw, R, plotRoad) {
    const hf = this.a.hf, p = r.p;
    const at = (u) => { let i = pl.i0; while (i < pl.i1 && S[i + 1] < u) i++; const L = S[i + 1] - S[i] || 1, t = Math.min(1, Math.max(0, (u - S[i]) / L)); return { i, t }; };
    const lineAt = (u, o) => { const { i, t } = at(u), A = off(i, o), B = off(i + 1, o); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, i, t]; };
    // road (kerb line) and terrain 2.4 m out, sampled every <= 0.4 m along the frontage
    const len = Math.max(1e-3, pl.u1 - pl.u0), ns = Math.max(2, Math.ceil(len / 0.4)), U = [], E = [], TO = [];
    for (let k = 0; k <= ns; k++) {
      const u = pl.u0 + len * k / ns, [x, z, i] = lineAt(u, hw), [x2, z2] = lineAt(u, hw + 2.4);
      U.push(u); E.push(this.roadY(r, i, x, z)); TO.push(hf.height(x2, z2));
    }
    let cross = 0, ns2 = 0;
    for (let k = 0; k <= 4; k++) {
      const u = pl.u0 + len * k / 4, { i, t } = at(u), [x3, z3] = lineAt(u, hw + 12), yc = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * t + r.lift;
      cross += hf.height(x3, z3) - yc; ns2++;
    }
    cross /= ns2;
    const Emax = Math.max(...E), Emin = Math.min(...E);
    pl.Emax = Emax; pl.Emin = Emin; pl.cross = cross; pl.fin = Math.floor(R() * FINISH.length);
    { const [fx2, fz2] = lineAt((pl.u0 + pl.u1) / 2, hw + 1.0), fa2 = (fx2 + 268.86) * -0.56 + (fz2 + 176.15) * -0.8285, fo2 = (fx2 + 268.86) * 0.8285 + (fz2 + 176.15) * -0.56; if (fa2 > -6 && fa2 < 21 && fo2 > -1 && fo2 < 21.5 && (FINISH[pl.fin][0] === 'brick' || FINISH[pl.fin][1][2] < 0.75)) pl.finArr = FORKFIN; }   // ARCH-TRAMMEN: TikTok 12/11/2026 shows plain grey sidewalk + steps round TRẠM MEN, no red pavers
    { const M = MIY_FRONT, [mx, mz] = lineAt((pl.u0 + pl.u1) / 2, hw + 1.0), u = (mx - M.ax) * M.dx + (mz - M.az) * M.dz, o = (mx - M.ax) * M.nx + (mz - M.az) * M.nz; if (u > -0.5 && u < M.L + 0.5 && o > -1 && o < 7) { pl.finArr = MIYFIN; pl.miy = true; } }   // ARCH-TRAMMEN (gate g3 c): concrete sidewalk in front of MIYAEN, not decking
    pl.Eu = (u) => { const f = Math.min(ns, Math.max(0, (u - pl.u0) / len * ns)), k = Math.min(ns - 1, Math.floor(f)); return E[k] + (E[k + 1] - E[k]) * (f - k); };
    const DMAX = plotRoad ? 3.2 : (r.rank >= 5 ? 2.6 : 1.6);
    { const [lx, lz] = lineAt((pl.u0 + pl.u1) / 2, hw + 1.0), la = (lx + 268.86) * -0.56 + (lz + 176.15) * -0.8285, lo = (lx + 268.86) * 0.8285 + (lz + 176.15) * -0.56;   // ARCH-TRAMMEN: LaSay (44 TCĐ) pavement = one kerb riser, flat along the road (lasay_vid2_f01), its own terrace sits on top
      if (la > 22.5 && la < 30 && lo > -2 && lo < 9) { pl.lasay = true; pl.finArr = FORKFIN; pl.mode = 'slope'; pl.T = Emax + KERB; pl.L0 = pl.T; pl.strips = [[0, DMAX, { k: 'in' }, 0]]; pl.fin = 0; pl.subs = null; pl.cuts = []; return; } }
    const sq = [[pl.u0, 0], [pl.u1, 0], [(pl.u0 + pl.u1) / 2, DMAX / 2], [pl.u0, DMAX], [pl.u1, DMAX]].some(([u, o]) => { const q = lineAt(u, hw + o); return inSquare(q[0], q[1]); });
    // khb-square request: strips whose middle lies inside the square are dropped (roads.js _squareFill is the surface there;
    // a flat 'flush' strip at Emax left a 0.15-0.24 m edge on the sloping square, e.g. (-129.5,-62)->(-126.5,-60))
    { const [cx, cz] = lineAt((pl.u0 + pl.u1) / 2, hw + DMAX / 2); if (inSquare(cx, cz)) { pl.drop = true; return; } }
    if (!plotRoad || sq) {
      const [mx, mz] = lineAt((pl.u0 + pl.u1) / 2, hw + DMAX / 2), B = FLUSH_BOX;
      if (sq || (mx > B[0] && mx < B[2] && mz > B[1] && mz < B[3])) { pl.mode = 'flush'; pl.T = Emax + 0.02; pl.L0 = pl.T; pl.strips = [[0, DMAX, SEAM, 0]]; pl.fin = 0; pl.finArr = FLUSHFIN; pl.subs = null; pl.cuts = []; return; }
      pl.mode = 'slope'; pl.T = Emax + KERB; pl.L0 = pl.T; pl.strips = [[0, DMAX, { k: 'in' }, 0]]; pl.fin = 0; pl.subs = null; pl.cuts = []; return;
    }
    const lotDepth = pl.lot ? pl.lot.setback : 2.2;
    // ---- sub-steps along u: equal lengths, each spanning <= STEP of road fall (min 1.0 m long)
    let n = Math.max(1, Math.ceil((Emax - Emin) / STEP - 1e-6), Math.ceil(len / SUBMAX - 1e-6));   // <= STEP of fall and <= SUBMAX long
    const range = (a, b) => { let lo = 1e9, hi = -1e9; for (let k = 0; k <= ns; k++) if (U[k] >= a - 1e-6 && U[k] <= b + 1e-6) { lo = Math.min(lo, E[k]); hi = Math.max(hi, E[k]); } return [lo, hi]; };
    for (let it = 0; it < 6; it++) {
      n = Math.min(n, Math.max(1, Math.floor(len / 1.0)));
      let ok = true; for (let q = 0; q < n; q++) { const [lo, hi] = range(pl.u0 + len * q / n, pl.u0 + len * (q + 1) / n); if (hi - lo > STEP + 0.01) ok = false; }
      if (ok || n >= Math.floor(len / 1.0)) break; n++;
    }
    const mid0 = lineAt((pl.u0 + pl.u1) / 2, hw), tq = this.a.tcd(mid0[0], mid0[1]), crest = (r.id === 99661165 || r.id === 99661293) && tq.s < CREST_S && tq.d < 30;
    const uphill = cross > 0.3 && !crest;
    // uphill side: 2-3 risers across the depth (from the cross-slope); otherwise flat sub-steps, ~1 in 4 a sloped forecourt
    let nR = 0, mode;
    if (uphill) {
      nR = Math.max(2, Math.min(3, Math.round(Math.min(0.75, Math.max(0.3, cross * 0.45)) / RISE)));
      while (nR > 1 && nR * RUN > lotDepth - 0.7) nR--;
      mode = (R() < 0.33 || len < 2.2) ? 'ramp' : 'steps';
    } else mode = R() < 0.25 && len > 2.5 ? 'fslope' : 'flat';
    pl.mode = mode; pl.nR = nR;
    pl.subs = []; pl.cuts = [];
    for (let q = 0; q < n; q++) {
      const a = pl.u0 + len * q / n, b = pl.u0 + len * (q + 1) / n, [lo, hi] = range(a, b);
      let tout = -1e9; for (let k = 0; k <= ns; k++) if (U[k] >= a - 1e-6 && U[k] <= b + 1e-6) tout = Math.max(tout, TO[k]);
      const L0 = hi + LIP; let T = L0 + nR * RISE, k2 = nR;
      if (uphill) { while (T < tout + 0.04 && k2 < 4 && L0 + (k2 + 1) * RISE - lo <= CAP) { k2++; T = L0 + k2 * RISE; } }
      else if (T < tout + 0.04) T = Math.max(T, Math.min(tout + 0.04, lo + LCAP));   // terrain behind sits higher: lift a little, capped (left side stays road + 0.1-0.3)
      pl.subs.push({ u0: a, u1: b, L0, T, E: hi, nR: k2 });
      if (q > 0) pl.cuts.push(a);
    }
    if (mode === 'fslope') pl.cuts = [];   // one continuous sloped forecourt (sub-steps only set the floor level)
    pl.T = Math.max(...pl.subs.map(s => s.T)); pl.Tmin = Math.min(...pl.subs.map(s => s.T)); pl.L0 = pl.subs[0].L0;
    pl.maxProud = Math.max(...pl.subs.map(s => s.T - range(s.u0, s.u1)[0]));
    if (mode === 'steps') {
      const nRm = Math.max(...pl.subs.map(s => s.nR)); pl.nR = nRm;
      pl.strips = [];
      for (let k = 0; k < nRm; k++) pl.strips.push([k * RUN, (k + 1) * RUN, k === 0 ? { k: 'in' } : { k: 'riser' }, k + 1]);
      pl.strips.push([nRm * RUN, DMAX, { k: 'riser' }, nRm + 1]);
    } else if (mode === 'ramp') {
      const d = Math.max(...pl.subs.map(s => s.T - s.L0));
      pl.rampD = Math.max(1.0, Math.min(lotDepth - 0.4, d / 0.3));
      pl.strips = [[0, pl.rampD, { k: 'in' }, -1], [pl.rampD, DMAX, SEAM, 99]];
    } else pl.strips = [[0, DMAX, { k: 'in' }, 0]];
  }
  _levelAt(pl, kStrip, o, x, z, r, i, sb, u) {   // o = offset from the kerb line (m), u = chainage of the vertex
    if (pl.miy) return this.roadY(r, i, x, z) + 0.02;   // ARCH-TRAMMEN g6: the MIYAEN sidewalk is at street level, no kerb face
    if (pl.mode === 'slope') return this.roadY(r, i, x, z) + KERB;
    if (pl.mode === 'flush') return this.roadY(r, i, x, z) + 0.02;
    if (!sb) sb = pl.subs ? pl.subs[0] : { L0: pl.L0, T: pl.T, nR: pl.nR || 0 };
    if (pl.mode === 'fslope') return pl.Eu(Math.min(pl.u1, Math.max(pl.u0, u))) + LIP + Math.max(0, sb.T - sb.L0);   // tiled forecourt parallel to the road
    if (pl.mode === 'steps') { const nR = sb.nR; return kStrip > nR ? sb.T : sb.L0 + (kStrip - 1) * RISE; }
    if (pl.mode === 'ramp') return kStrip === 99 ? sb.T : sb.L0 + (sb.T - sb.L0) * Math.min(1, Math.max(0, o / pl.rampD));
    return sb.T;
  }
  _emit(P, pl, kStrip, r, i, ax, az, nx, nz, hw, fin, sb, Si = 0, sdx = 0, sdz = 0) {
    const A = this.a.A, hf = this.a.hf;
    const uOf = (q) => Si + (q.x - ax) * sdx + (q.z - az) * sdz;
    const ys = P.map(q => this._levelAt(pl, kStrip, (q.x - ax) * nx + (q.z - az) * nz - hw, q.x, q.z, r, i, sb, uOf(q)));
    const acc = A[fin[0]], tint = fin[1], tile = fin[2];
    // tcd-stageC wet hook: walking-surface tops go to the terrace twin material (A_terrace_*, archWet.js), risers keep acc
    const accTop = A['t' + fin[0]] || acc;
    // top (convex fan) — winding fixed by the up hint
    const V = P.map((q, k) => [q.x, ys[k], q.z]);
    for (let k = 1; k < P.length - 1; k++) {
      const a = V[0], b = V[k], c = V[k + 1];
      accTop.tri(a, b, c, [a, b, c].map(v => [v[0] / tile, v[2] / tile]), tint, [0, 1, 0]);
      this._addTri(a, b, c);
    }
    let cx = 0, cz = 0; for (const q of P) { cx += q.x; cz += q.z; } cx /= P.length; cz /= P.length;
    const riserTint = tint.map(v => v * 0.9);
    for (let k = 0; k < P.length; k++) {
      const a = P[k], b = P[(k + 1) % P.length], lab = a.l, ya = ys[k], yb = ys[(k + 1) % P.length];
      if (!lab || lab.k === 'seam' || lab.k === 'bld') continue;
      const ex = b.x - a.x, ez = b.z - a.z, el = Math.hypot(ex, ez); if (el < 0.01) continue;
      let hx = ez, hz = -ex; if (hx * ((a.x + b.x) / 2 - cx) + hz * ((a.z + b.z) / 2 - cz) < 0) { hx = -hx; hz = -hz; }
      let ba, bb2;
      if (lab.k === 'in' || lab.k === 'pb' || lab.k === 'step' || lab.k === 'sub') { ba = this.roadY(r, i, a.x, a.z) - 0.04; bb2 = this.roadY(r, i, b.x, b.z) - 0.04; }
      else if (lab.k === 'kerb' || lab.k === 'xside') { if (lab.patch) { ba = lab.patch.y(a.x, a.z) - 0.04; bb2 = lab.patch.y(b.x, b.z) - 0.04; } else { ba = this.roadY(lab.o, lab.j, a.x, a.z) - 0.04; bb2 = this.roadY(lab.o, lab.j, b.x, b.z) - 0.04; } }
      else if (lab.k === 'riser') { ba = ya - RISE - 0.01; bb2 = yb - RISE - 0.01; if (kStrip > (sb ? sb.nR : pl.nR)) { const L0 = sb ? sb.L0 : pl.L0, nR = sb ? sb.nR : pl.nR; ba = bb2 = L0 + (nR - 1) * RISE - 0.01; } }
      else if (lab.k === 'out') { ba = hf.height(a.x, a.z) - 0.35; bb2 = hf.height(b.x, b.z) - 0.35; if (pl.mode === 'flush') { ba = Math.max(ba, ya - 0.25); bb2 = Math.max(bb2, yb - 0.25); } }
      else continue;
      if (ya - ba < 0.01 && yb - bb2 < 0.01) continue;
      // stone kerb faces toward carriageways, rubble-stone backs, tiled risers / sub-step faces in the plot's own finish (audit C2)
      const kerbFace = lab.k === 'in' || lab.k === 'kerb' || lab.k === 'xside', stoneFace = kerbFace || lab.k === 'out';
      const accK = stoneFace ? A.stone : acc, tl = stoneFace ? 1.5 : tile, col = lab.k === 'out' ? OUTC : kerbFace ? KERBC : riserTint;
      accK.quad([a.x, Math.min(ba, ya), a.z], [b.x, Math.min(bb2, yb), b.z], [b.x, yb, b.z], [a.x, ya, a.z], [[0, 0], [el / tl, 0], [el / tl, (yb - bb2) / tl], [0, (ya - ba) / tl]], col, [hx, 0, hz]);
      // bull-nose lip on kerb / riser edges: a thin lighter stone band on the top 4 cm (reads as a cut kerb stone)
      if (kerbFace && Math.min(ya - ba, yb - bb2) > 0.08) { const ox = hx / el * 0.008, oz = hz / el * 0.008; A.stone.quad([a.x + ox, ya - 0.045, a.z + oz], [b.x + ox, yb - 0.045, b.z + oz], [b.x + ox, yb + 0.002, b.z + oz], [a.x + ox, ya + 0.002, a.z + oz], [[0, 0], [el / 1.5, 0], [el / 1.5, 0.03], [0, 0.03]], [0.9, 0.89, 0.86], [hx, 0, hz]); }
    }
  }

  // ---------------------------------------------------------------- junctions
  _junctions(majors, inZone) {
    const nodes = [];
    const segNear = (o, x, z) => { const p = o.p; let best = null; for (let j = 0; j < o.n3 - 1; j++) { const ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (!best || d < best.d) best = { d, j, t }; } return best; };
    for (const r of majors) for (const k of [0, r.n3 - 1]) {
      const p = r.p, x = p[k * 3], z = p[k * 3 + 2]; if (!inZone(x, z)) continue;
      let N = nodes.find(N => Math.hypot(N.x - x, N.z - z) < 2.5); if (!N) { N = { x, z, arms: [] }; nodes.push(N); }
      const addArm = (o, j, dir) => { const p2 = o.p, sx = p2[j * 3], sz = p2[j * 3 + 2], ex = p2[(j + dir) * 3], ez = p2[(j + dir) * 3 + 2]; let dx = ex - sx, dz = ez - sz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (!N.arms.some(a => a.o === o && a.dx * dx + a.dz * dz > 0.95)) N.arms.push({ o, j: dir > 0 ? j : j - 1, dx, dz, hw: o.w / 2, len: l }); };
      addArm(r, k, k === 0 ? 1 : -1);
      for (const o of majors) {
        if (o === r) continue; const q = segNear(o, x, z); if (!q || q.d > 0.8) continue;
        const v = q.t < 0.01 ? q.j : q.t > 0.99 ? q.j + 1 : -1;
        if (v >= 0) { if (v > 0) addArm(o, v, -1); if (v < o.n3 - 1) addArm(o, v, 1); }
        else { // passes through mid-segment
          const p2 = o.p, j = q.j, dx = p2[j * 3 + 3] - p2[j * 3], dz = p2[j * 3 + 5] - p2[j * 3 + 2], l = Math.hypot(dx, dz) || 1;
          N.arms.push({ o, j, dx: dx / l, dz: dz / l, hw: o.w / 2, len: l * (1 - q.t) }, { o, j, dx: -dx / l, dz: -dz / l, hw: o.w / 2, len: l * q.t });
        }
      }
    }
    const out = [];
    for (const N of nodes) {
      if (N.arms.length < 2) continue;
      const hwM = Math.max(...N.arms.map(a => a.hw));
      const pts = [];
      for (const a of N.arms) {
        const La = Math.min(a.len, hwM + 1.2), nx = -a.dz, nz = a.dx;
        pts.push([N.x + nx * a.hw, N.z + nz * a.hw], [N.x - nx * a.hw, N.z - nz * a.hw], [N.x + a.dx * La + nx * a.hw, N.z + a.dz * La + nz * a.hw], [N.x + a.dx * La - nx * a.hw, N.z + a.dz * La - nz * a.hw]);
      }
      const H = hull(pts); if (H.length < 3) continue;
      const arms = N.arms, self = this;
      const patch = {
        N, H, y(x, z) {
          let w = 0, s = 0;
          for (const a of arms) {
            const p = a.o.p, j = a.j, ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9;
            const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
            const wt = 1 / (0.3 + d * d); s += (p[j * 3 + 1] + (p[j * 3 + 4] - p[j * 3 + 1]) * t + a.o.lift) * wt; w += wt;
          }
          return Math.max(s / w - 0.015, self.a.hf.height(x, z) + 0.03);
        },
      };
      const C = convex(H, { k: 'kerb', patch }); C.patch = patch; patch.C = C;
      out.push(C);
    }
    this.junctionNodes = nodes.filter(N => N.arms.length >= 2).map(N => ({ x: N.x, z: N.z, arms: N.arms.length }));
    return out;
  }
  _patchMesh(patches) {
    const pos = [], road = [], idx = [];
    const add = (x, z, y) => { pos.push(x, y, z); road.push(0, x * 0.37 + z * 0.61, 0, 0.99); return pos.length / 3 - 1; };
    for (const C of patches) {
      const P = C.patch, H = [];
      for (let k = 0; k < P.H.length; k++) { const a = P.H[k], b = P.H[(k + 1) % P.H.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / 2)); for (let q = 0; q < m; q++) H.push([a[0] + (b[0] - a[0]) * q / m, a[1] + (b[1] - a[1]) * q / m]); }
      let cx = 0, cz = 0; for (const h of H) { cx += h[0]; cz += h[1]; } cx /= H.length; cz /= H.length;
      const rings = [0.34, 0.67, 1], c0 = add(cx, cz, P.y(cx, cz)), ids = rings.map(f => H.map(h => { const x = cx + (h[0] - cx) * f, z = cz + (h[1] - cz) * f; return add(x, z, P.y(x, z)); }));
      for (let k = 0; k < H.length; k++) {
        const k1 = (k + 1) % H.length;
        idx.push(c0, ids[0][k1], ids[0][k]);
        for (let q = 0; q < rings.length - 1; q++) idx.push(ids[q][k], ids[q][k1], ids[q + 1][k1], ids[q][k], ids[q + 1][k1], ids[q + 1][k]);
      }
    }
    // zebra crossings (NOTES §1/§7: at the bend, at the TBH-link corner, beside the fork house)
    for (const z of this.a.zebras || []) {
      const { r, i, t, len = 3.0 } = z, p = r.p, ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az, l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l, cx = ax + dx * t, cz = az + dz * t, hw = r.w / 2 - 0.15;
      const yA = (o, a) => this.roadY(r, i, cx + ux * a - uz * o, cz + uz * a + ux * o) + 0.012;
      const base = pos.length / 3;
      for (const [o, a] of [[-hw, -len / 2], [hw, -len / 2], [hw, len / 2], [-hw, len / 2]]) { pos.push(cx + ux * a - uz * o, yA(o, a), cz + uz * a + ux * o); road.push(a, o + hw, 8, len / 2 / 100); }
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    if (!idx.length) return;
    // make all triangles face up
    for (let k = 0; k < idx.length; k += 3) { const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3; const ny = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]); if (ny < 0) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 4));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.a.roads.mat); m.receiveShadow = true; m.name = 'arch:junctions'; this.a.group.add(m);
    for (let k = 0; k < idx.length; k += 3) { const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3; this._addTriRoad([pos[a], pos[a + 1], pos[a + 2]], [pos[b], pos[b + 1], pos[b + 2]], [pos[c], pos[c + 1], pos[c + 2]]); }
  }
  _addTriRoad() { /* junction asphalt is below the roads.query surface (+0.1); walking uses the road query there */ }
}
