// MIYAEN (No. 67 Trương Công Định) façade — owned by ARCH-MIYAEN (references/21_truong_cong_dinh/MIYAEN_ARCH.md).
// Called from ArchBuilder._miyaenGF / _miyaenUp with T = the builder (T.A accumulators, T._P, T.signs, T.pl, T.glows ...).
// Pass a3 (17/12, structure first). Precedence: owner/OWNER_miyaen_day2_front.webp (Y2, frontal day) > owner video V1
// (owner/miyaen_vid_t*.png, MIYAEN_VIDEO_SURVEY.md §0) > OWNER_miyaen_dusk.png (D) > OWNER_miyaen_day.png (Y).
// u runs to the viewer's LEFT along the frontage, u 0 = the right corner (arch side). Y2 scale: 620 px = 11.7 m (53 px/m).
//   GF, viewer left -> right (Y2 x 45..600 / V1 t26 / D): dark timber grid window u 9.15-11.6 | horizontal lap-board louvre
//   u 6.6-9.1 | deep timber door recess u 5.0-6.6 (clear 1.2 x 2.15) | split-stone pier with "67" u 3.8-5.0 | round
//   stone arch u 2.2-3.8 (crown 2.4) | stone to u 0.9 | dark side passage u 0-0.9 (Y2 x 600-660).
//   Kawara S-pan pent roof u 1.0-11.7, wall line 3.1 m, eave 2.55 m, 1.2 m deep, hipped at both ends (Y2, V1 t00/t23).
//   Upper: recessed LOGGIA u 4.3-9.7 (2 timber posts, head beam, white back wall + glazed door) behind a split-stone
//   parapet with a dark steel frame carrying the MIYAEN letters (u 3.5-7.7, cap 0.8 m, base 3.45 m); white half-timbered
//   right wing u 0-4.3 with 2 round windows + a grid window; one big steep dark HIP roof (ridge ~9.75 m, front eave
//   6.6 m, deep white soffit), 2 white chimneys (Y2 x 403 / 573).
// INFERRED: the front plane of the whole frontage is built F = 1.0 m in front of the footprint wall line (arch.js walls
//   stay at o 0 and become the loggia back wall / the recess back / the arch passage back): the footprint has no setback,
//   the survey needs a ~1.2 m deep loggia and a 0.6-0.8 m door recess. The left 2 m (u 9.7-11.7) is single-storey in Y2/D;
//   arch.js still builds the upper floor there (request in MIYAEN_ARCH.md).
import { buildMiyaenProps } from './miyaenProps.js';   // chairs, tables, bench, tōrō, bamboo spout, pebbles, pots, easel, lamps
import { buildMiyaenInterior } from './miyaenInterior.js';   // ARCH-MIYAEN-INT
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
const PINE = [0.98, 0.76, 0.5], KAWARA = [0.5, 0.51, 0.5], KAWARA2 = [0.68, 0.69, 0.68], DKT = [0.42, 0.24, 0.13], HONEY = [1.35, 0.95, 0.52];
const WHITE = [1.18, 1.2, 1.17], CREAM = [1.15, 1.11, 1.02], SOFFIT = [1.1, 1.1, 1.08], STEEL = [0.12, 0.13, 0.15];
const sc = (k) => [0.62, 0.62, 0.6].map(v => v * (0.82 + 0.36 * ((k * 0.618) % 1)));   // grey split stone #b1ac9d (V1 sun) per-block shade
export const MIY = { F: 1.0, passage: [0, 0.9], arch: [2.2, 3.8], archCrown: 2.4, pier: [3.8, 5.1], rec: [5.1, 6.85], recClear: [5.2, 6.75], recH: 2.15,
  louv: [6.85, 9.25], win: [9.3, 11.55], winSill: 0.75, winHead: 2.45, pent: [2.0, 11.3], pentWall: 3.35, pentEave: 2.65, pentO: 0.6,
  wing: [0, 4.3], loggia: [4.3, 9.3], posts: [4.6, 9.0], parTop: 3.7, letters: [3.5, 8.05], capH: 0.83, letBase: 3.7,
  eave: 6.5, eaveO: 0.9, ridge: 10.6, roofU: [0, 9.25], emb: { u: 8.9, y: 4.37, s: 1.42 }, ridgeU: [8.9, 9.25], roofRun: 3.0 };

export function miyaenGF(T, e, ou0, ou1, oy0, oy1, st) {
  st.miyArch = MIY.arch.slice();   // the whole frontage is built in miyaenUp (pass a3); the arch.js shop opening (ou0..ou1) is hidden behind it
}

export function miyaenUp(T, e, sp, st) {
  const A = T.A, P = (u, y, o) => T._P(e, U0 + u, g0 + y, o), ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
  const g0 = st.floor0, U0 = sp.U0, L = sp.U1 - sp.U0, M = MIY, F = M.F;
  T.miyDbg = { L: e.L, U0: sp.U0, U1: sp.U1, floor0: st.floor0, gH: st.gH, uH: st.uH, floors: st.floors, arch: st.miyArch, e: { ax: e.ax, az: e.az, dx: e.dx, dz: e.dz, nx: e.nx, nz: e.nz }, xs: st.b && st.b.xs ? Array.from(st.b.xs) : null };
  // hide arch.js modules (windows, shop front) on this frontage: the a3 façade stands in front of them (F = 1 m)
  for (const [, Lst] of T.pl.list) for (let i = Lst.length - 1; i >= 0; i--) { const m = Lst[i][0].elements, rx = m[12] - e.ax, rz = m[14] - e.az, u = rx * e.dx + rz * e.dz, o = rx * e.nx + rz * e.nz;
    if (u > U0 - 0.3 && u < U0 + L + 0.3 && o > -0.8 && o < 0.8 && m[13] > g0 - 0.5 && m[13] < g0 + 7.5) Lst.splice(i, 1); }
  const box = (acc, u, y, o, hu, hy, ho, col) => acc.obox(P(u, y, o), ex, ey, ez, hu, hy, ho, col, 1);
  const rect = (acc, u0, u1, y0, y1, o, col, tile = 1) => T._rect(acc, e, U0 + u0, U0 + u1, g0 + y0, g0 + y1, o, col, tile);
  const side = (acc, u, o0, o1, y0, y1, col, sgn) => acc.quad(P(u, y0, o0), P(u, y0, o1), P(u, y1, o1), P(u, y1, o0), [[0, 0], [o1 - o0, 0], [o1 - o0, y1 - y0], [0, y1 - y0]], col, ex.map(v => v * sgn));
  const tiltBox = (acc, u, y, o, hu, hy, ho, a, col) => { const c = Math.cos(a), s = Math.sin(a);   // rotated about the u axis; a > 0 leans the top out
    acc.obox(P(u, y, o), ex, [ez[0] * s, c, ez[2] * s], [ez[0] * c, -s, ez[2] * c], hu, hy, ho, col, 1); };
  const stones = (u0, u1, y0, y1, o, seed, skip, light = 1) => { const R = rng(seed); let k = seed;
    for (let y = y0, c = 0; y < y1 - 0.02; c++) { const h = 0.14 + R() * 0.12, yy = Math.min(y + h, y1);
      for (let u = u0 + (c % 2) * 0.1; u < u1 - 0.02;) { const w = 0.18 + R() * 0.3, u2 = Math.min(u + w, u1), m = (u + u2) / 2, ym = (y + yy) / 2;
        if (!(skip && skip(m, ym))) A.stone.obox(P(m, ym, o), ex, ey, ez, (u2 - u) / 2 - 0.012, (yy - y) / 2 - 0.012, 0.035 + R() * 0.025, sc(k++).map(v => v * light), 1);
        u = u2; }
      y = yy; } };

  // ================= GF (front plane o = F) =================
  const [a0, a1] = M.arch, ac = (a0 + a1) / 2, ar = (a1 - a0) / 2, aS = M.archCrown - ar;   // arch: semicircle on 1.6 m jambs
  const inArch = (u, y) => (u > a0 - 0.04 && u < a1 + 0.04 && (y < aS || Math.hypot(u - ac, y - aS) < ar + 0.05));
  { const MB = sc(5).map(v => v * 0.8);   // mortar backing with the arch opening left OPEN (a3g: the old full backing rect hid the arch)
    rect(A.stone, M.passage[1], a0 - 0.04, 0, 2.8, F - 0.02, MB); rect(A.stone, a1 + 0.04, M.pier[1], 0, 2.8, F - 0.02, MB); rect(A.stone, a0 - 0.04, a1 + 0.04, M.archCrown + 0.04, 2.8, F - 0.02, MB);
    for (let i = 0; i < 16; i++) { const ua = a0 + (a1 - a0) * i / 16, ub = a0 + (a1 - a0) * (i + 1) / 16, um = (ua + ub) / 2, ya = aS + Math.sqrt(Math.max(0, ar * ar - (um - ac) ** 2));
      rect(A.stone, ua, ub, ya, M.archCrown + 0.05, F - 0.02, MB); } }   // spandrel strips above the semicircle
  stones(M.passage[1], M.pier[1], 0, 2.8, F + 0.03, 6701, inArch);
  for (let j = 0; j <= 12; j++) { const t = Math.PI * j / 12, cu = ac + Math.cos(t) * (ar + 0.12), cy = aS + Math.sin(t) * (ar + 0.12), a = t + Math.PI / 2;   // voussoirs (D11, Y M13)
    A.stone.obox(P(cu, cy, F + 0.06), [e.dx * Math.cos(a), Math.sin(a), e.dz * Math.cos(a)], [-e.dx * Math.sin(a), Math.cos(a), -e.dz * Math.sin(a)], ez, 0.13, 0.08, 0.07, sc(j + 3).map(v => v * 1.1), 1); }
  // arch passage: thick reveal back to a honey plank door (V1 t26 / Y: timber door + side passage behind the arch)
  const oD = 0.35;
  for (let j = 0; j < 14; j++) { const t0 = Math.PI * j / 14, t1 = Math.PI * (j + 1) / 14;   // reveal soffit of the arch
    const q = (t, o) => P(ac + Math.cos(t) * ar, aS + Math.sin(t) * ar, o);
    A.stone.quad(q(t0, F), q(t1, F), q(t1, oD), q(t0, oD), [[0, 0], [0.3, 0], [0.3, 1], [0, 1]], sc(8).map(v => v * 0.7), [-Math.cos((t0 + t1) / 2) * e.dx, -Math.sin((t0 + t1) / 2), -Math.cos((t0 + t1) / 2) * e.dz]); }
  for (const s of [-1, 1]) side(A.stone, ac + s * ar, oD, F, 0, aS, sc(9).map(v => v * 0.7), -s);
  // a4 raised COURT behind the arch (V2 f02/f04/f05: 2 steps up, deep arch, honey timber on the left inside, white chair; V1 t00) -- INFERRED plan:
  //   court u cU0..cU1 (right of the interior counter-room wall u 3.0), o 0.3 .. cB; back wall with the round (disc) window; stone tōrō; ceiling 2.6
  { const cU0 = M.passage[1] + 0.05, cU1 = 2.86, cB = -2.6, cH = 2.6, s1 = 0.175, WH = [0.9, 0.89, 0.86];
    box(A.stone, ac, s1 / 2, (oD + 0.62) / 2 + 0.02, ar + 0.02, s1 / 2, (0.62 - oD) / 2 + 0.06, sc(2));   // step 1 (in the reveal)
    box(A.stone, (cU0 + a1) / 2, s1 * 1.5, (oD + cB) / 2, (a1 - cU0) / 2, s1 / 2, (oD - cB) / 2, sc(3).map(v => v * 0.9));   // step 2 + court floor at +0.35
    rect(A.wood, cU1, a1 + 0.05, 0, M.archCrown + 0.05, oD - 0.01, HONEY.map(v => v * 0.8));   // left half of the arch sees a honey timber panel (counter-room front)
    for (let u = cU1 + 0.1; u < a1; u += 0.16) box(A.wood, u, M.archCrown / 2, oD + 0.0, 0.006, M.archCrown / 2, 0.01, DKT);
    side(A.wood, cU1, cB, oD, 0.35, cH, HONEY.map(v => v * 0.75), -1);   // honey skin on the court side of the interior wall u 2.88-3.0
    side(A.stucco, cU0, cB, oD, 0.35, cH, WH.map(v => v * 0.8), 1);   // right wall (white render)
    A.wood.quad(P(cU0, cH, oD), P(cU1, cH, oD), P(cU1, cH, cB), P(cU0, cH, cB), [[0, 0], [1, 0], [1, 1], [0, 1]], DKT, [0, -1, 0]);   // dark timber ceiling
    for (let o = oD - 0.4; o > cB; o -= 0.5) box(A.wood, (cU0 + cU1) / 2, cH - 0.06, o, (cU1 - cU0) / 2, 0.06, 0.04, DKT.map(v => v * 0.8));
    // back wall with the round window (disc ~1.0 m, timber ring, warm glow behind the shoji: amberLate)
    const wc = cU0 + 0.5, wy = 1.55, wr = 0.38, wo = cB + 0.01, N = 24;   // g6: disc window moved to the right end of the back wall; a plank door + passage is what the arch frames from Y2
    rect(A.wood, 1.95, cU1 - 0.04, 0.35, 2.45, cB + 0.03, HONEY.map(v => v * 0.72)); for (let u = 2.05; u < cU1 - 0.05; u += 0.16) box(A.wood, u, 1.4, cB + 0.04, 0.006, 1.05, 0.01, DKT);   // honey plank door to the back passage (Y2 / V1 t26)
    for (let i = 0; i < N; i++) { const t0 = 2 * Math.PI * i / N, t1 = 2 * Math.PI * (i + 1) / N, c0 = [wc + Math.cos(t0) * wr, wy + Math.sin(t0) * wr], c1 = [wc + Math.cos(t1) * wr, wy + Math.sin(t1) * wr];
      A.amber.tri(P(wc, wy, wo - 0.02), P(c0[0], c0[1], wo - 0.02), P(c1[0], c1[1], wo - 0.02), [[0.5, 0.5], [0, 0], [1, 0]], [1, 1, 1], ez);
      const tm = (t0 + t1) / 2; A.wood.obox(P(wc + Math.cos(tm) * (wr + 0.04), wy + Math.sin(tm) * (wr + 0.04), wo + 0.03), [-Math.sin(tm) * e.dx, Math.cos(tm), -Math.sin(tm) * e.dz], [Math.cos(tm) * e.dx, Math.sin(tm), Math.cos(tm) * e.dz], ez, wr * Math.PI / N + 0.01, 0.05, 0.04, HONEY.map(v => v * 0.55), 1); }
    for (const k of [-1, 0, 1]) { box(A.wood, wc + k * 0.25, wy, wo + 0.01, 0.012, Math.sqrt(wr * wr - (k * 0.25) ** 2), 0.012, DKT); box(A.wood, wc, wy + k * 0.25, wo + 0.01, Math.sqrt(wr * wr - (k * 0.25) ** 2), 0.012, 0.012, DKT); }   // shoji lattice
    const ring = (u, y) => Math.hypot(u - wc, y - wy) < wr + 0.08;
    for (const [y0, y1] of [[0.35, cH]]) { const n = 8; for (let i = 0; i < n; i++) { const ua = cU0 + (cU1 - cU0) * i / n, ub = cU0 + (cU1 - cU0) * (i + 1) / n, um = (ua + ub) / 2, dy = Math.abs(um - wc) < wr + 0.08 ? Math.sqrt(Math.max(0, (wr + 0.08) ** 2 - (um - wc) ** 2)) : -1;
      if (dy < 0) rect(A.stucco, ua, ub, y0, y1, cB, WH); else { rect(A.stucco, ua, ub, y0, wy - dy, cB, WH); rect(A.stucco, ua, ub, wy + dy, y1, cB, WH); } } }
    box(A.stucco, wc, 0.45, cB + 0.06, (cU1 - cU0) / 2, 0.1, 0.06, [0.5, 0.5, 0.5]);   // dark plinth
    // stone tōrō (kasuga-style, 1.25 m, INFERRED: V2 'tōrō' read behind the arch)
    const tu = cU0 + 0.55, to = cB + 0.75, ST = [0.62, 0.61, 0.58], y0 = 0.35;
    box(A.stone, tu, y0 + 0.06, to, 0.22, 0.06, 0.22, ST.map(v => v * 0.85)); box(A.stone, tu, y0 + 0.4, to, 0.07, 0.28, 0.07, ST);
    box(A.stone, tu, y0 + 0.72, to, 0.2, 0.04, 0.2, ST); box(A.amber, tu, y0 + 0.88, to, 0.13, 0.12, 0.13, [1, 1, 1]);
    for (const [du, dd] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(A.stone, tu + du * 0.13, y0 + 0.88, to + dd * 0.13, 0.025, 0.12, 0.025, ST);
    { const yb = y0 + 1.0, r = 0.3, top = P(tu, yb + 0.2, to); for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) A.stone.tri(P(tu + a[0] * r, yb, to + a[1] * r), P(tu + b[0] * r, yb, to + b[1] * r), top, [[0, 0], [1, 0], [0.5, 1]], ST.map(v => v * 0.8), [0, 1, 0]);
      A.stone.quad(P(tu - r, yb, to - r), P(tu + r, yb, to - r), P(tu + r, yb, to + r), P(tu - r, yb, to + r), [[0, 0], [1, 0], [1, 1], [0, 1]], ST.map(v => v * 0.5), [0, -1, 0]);
      box(A.stone, tu, yb + 0.26, to, 0.04, 0.06, 0.04, ST); }
    T.glows.push({ p: P(tu, y0 + 0.88, to + 0.14), r: 0.08, mat: 'glow' });
    // planting strip along the back wall (dark green box) + gravel
    box(A.stone, (tu + 0.4 + cU1) / 2, 0.38, cB + 0.25, (cU1 - tu - 0.4) / 2, 0.03, 0.2, [0.86, 0.85, 0.82]);
    for (const [u, h] of [[tu + 0.6, 0.55], [tu + 0.95, 0.8], [cU1 - 0.25, 0.65]]) box(A.wood, u, 0.38 + h / 2, cB + 0.3, 0.13, h / 2, 0.13, [0.16, 0.3, 0.14]); }
  // dark side passage at the right corner (Y2 x 600-660: dark opening with a white board)
  rect(A.wood, M.passage[0], M.passage[1], 0, 2.8, 0.05, [0.25, 0.2, 0.17]);
  rect(A.stucco, M.passage[0] + 0.2, M.passage[1] - 0.2, 0.9, 1.9, 0.08, WHITE);
  side(A.stone, M.passage[0], 0, F, 0, 2.8, sc(4), -1);
  // house number "67" on the pier, bronze, ~0.2 m at ~2.0 m (V1 t01.5)
  T.signs.push({ e, u: U0 + (M.pier[0] + M.pier[1]) / 2 + 0.25, y: g0 + 1.9, w: 0.34, h: 0.22, entry: T._signEntry({ name: '67', sub: '', bg: 'transparent', fg: '#8a5a32', style: 'letters', fs: 1.6, font: '$px Bahnschrift, Arial', weight: '700' }, 0.34 / 0.22), style: 'letters', o: F + 0.07 });
  // deep timber-lined door recess (V1 t01.5: clear 1.2 x 2.15, lining 1.6, depth to the footprint wall), lit counter room behind
  { const [r0, r1] = M.rec, [c0, c1] = M.recClear, h = M.recH, LIN = PINE.map(v => v * 0.92);   // k1: light PINE portal (gm01), stucco albedo x tint (the wood texture reads red-brown)
    rect(A.stucco, r0, c0, 0, M.pentEave, F, LIN); rect(A.stucco, c1, r1, 0, M.pentEave, F, LIN); rect(A.stucco, c0, c1, h, M.pentEave, F, LIN);   // outer lining face
    const oJ = F - 0.3, YEL = [1.06, 1.02, 0.92],   /* k1: the room behind the open door is white/cream (gm01 / gm02), not yellow */ FLR = [0.5, 0.51, 0.53];   // a6 (g9 #1): honey portal only 0.3 deep (V1 f04); behind it the room starts (yellow walls, lit lattice ceiling, grey floor)
    side(A.stucco, c0, oJ, F, 0, h, PINE.map(v => v * 0.8), 1); side(A.stucco, c1, oJ, F, 0, h, PINE.map(v => v * 0.8), -1);
    side(A.stucco, c0, 0.02, oJ, 0, h, YEL, 1); side(A.stucco, c1, 0.02, oJ, 0, h, YEL, -1);
    A.wood.quad(P(c0, h, F), P(c1, h, F), P(c1, h, oJ), P(c0, h, oJ), [[0, 0], [1.2, 0], [1.2, 0.3], [0, 0.3]], HONEY.map(v => v * 0.7), [0, -1, 0]);   // portal head soffit
    A.stucco.quad(P(c0, h + 0.25, oJ), P(c1, h + 0.25, oJ), P(c1, h + 0.25, 0.02), P(c0, h + 0.25, 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], [1.1, 1.08, 1.0], [0, -1, 0]);   // room ceiling (higher than the portal head)
    rect(A.stucco, c0, c1, h, h + 0.25, oJ - 0.005, YEL);   // drop face behind the portal head (faces the street, visible under the ceiling)
    A.amber.quad(P(c0 + 0.1, h + 0.24, oJ - 0.05), P(c1 - 0.1, h + 0.24, oJ - 0.05), P(c1 - 0.1, h + 0.24, 0.06), P(c0 + 0.1, h + 0.24, 0.06), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], [0, -1, 0]);   // lit washi lattice ceiling (amberLate)
    for (let u = c0 + 0.1; u < c1 - 0.05; u += 0.15) box(A.wood, u, h + 0.225, (oJ + 0.06) / 2, 0.008, 0.012, (oJ - 0.06) / 2, DKT);
    for (let o = 0.1; o < oJ - 0.04; o += 0.15) box(A.wood, (c0 + c1) / 2, h + 0.225, o, (c1 - c0) / 2 - 0.1, 0.012, 0.008, DKT);
    box(A.concrete, (c0 + c1) / 2, 0.075, F - 0.15, (c1 - c0) / 2, 0.075, 0.17, [0.55, 0.56, 0.6]);   // threshold step 0.15 in the portal
    box(A.concrete, (c0 + c1) / 2, 0.075, (oJ + 0.02) / 2, (c1 - c0) / 2, 0.075, (oJ - 0.02) / 2, FLR);   // room floor (grey, V1 t01.5)
    box(A.concrete, (c0 + c1) / 2, 0.155, F - 0.2, 0.5, 0.006, 0.12, [0.12, 0.16, 0.3]); }   // navy mat
  // horizontal lap-board louvre wall (V1: ~11 boards x 0.22 m, honey; D: glowing amber through the gaps at dusk)
  { const [l0, l1] = M.louv, top = M.pentEave - 0.05, n = 11, bh = top / n;
    rect(A.amber, l0, l1, 0.05, top, F - 0.1, [1, 1, 1]);
    for (let i = 0; i < n; i++) tiltBox(A.stucco, (l0 + l1) / 2, bh * (i + 0.5), F + 0.02, (l1 - l0) / 2, bh * 0.4, 0.018, -0.2, PINE.map(v => v * (0.93 + 0.07 * Math.sin(i * 2.3))));   // k1: light natural PINE (gm01)
    for (const u of [l0 + 0.04, l1 - 0.04]) box(A.stucco, u, top / 2, F + 0.03, 0.05, top / 2, 0.06, PINE.map(v => v * 0.85));
    box(A.stucco, (l0 + l1) / 2 - 0.2, top / 2, F + 0.03, 0.04, top / 2, 0.05, PINE.map(v => v * 0.8)); }
  // timber post between louvre and window, and the corner post
  box(A.wood, (M.louv[1] + M.win[0]) / 2, M.pentEave / 2, F, 0.08, M.pentEave / 2, 0.1, HONEY.map(v => v * 0.6));
  box(A.wood, (M.win[1] + L) / 2, M.pentEave / 2, F, (L - M.win[1]) / 2 + 0.02, M.pentEave / 2, 0.1, HONEY.map(v => v * 0.6));
  // dark timber grid window (Y2 x 45-175: 4 x 3 lights, dark frame; V1: honey frame, cafe inside)
  { const [w0, w1] = M.win, y0 = M.winSill, y1 = M.winHead, FR = PINE.map(v => v * 0.85);   // k1: pine frame (gm02)
    A.glass.quad(P(w0, y0, F - 0.02), P(w1, y0, F - 0.02), P(w1, y1, F - 0.02), P(w0, y1, F - 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
    for (let i = 0; i <= 4; i++) box(A.stucco, w0 + (w1 - w0) * i / 4, (y0 + y1) / 2, F, i % 4 ? 0.025 : 0.05, (y1 - y0) / 2, 0.04, FR);
    for (let j = 0; j <= 5; j++) box(A.stucco, (w0 + w1) / 2, y0 + (y1 - y0) * j / 5, F, (w1 - w0) / 2, j % 5 ? 0.025 : 0.05, 0.04, FR);
    { const BW = [[0.85, 0.83, 0.78], [0.35, 0.45, 0.32], [0.25, 0.27, 0.35], [0.6, 0.42, 0.3]];   // k1 (gm02 night + threads_07): lit DISPLAY CUBBIES 4 x 5 with a tea bowl in each cell, warm-lit back (replaces the g12 dark kumiko; INFERRED depth 0.35)
      A.amber.quad(P(w0, y0, F - 0.36), P(w1, y0, F - 0.36), P(w1, y1, F - 0.36), P(w0, y1, F - 0.36), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const cu = w0 + (w1 - w0) * (i + 0.5) / 4, cy = y0 + (y1 - y0) * j / 5;
        box(A.stucco, cu, cy + 0.012, F - 0.18, (w1 - w0) / 8 - 0.02, 0.012, 0.17, PINE.map(v => v * 0.9));   // shelf
        box(A.stucco, cu, cy + 0.07, F - 0.2, 0.065, 0.045, 0.065, BW[(i + j * 3) % 4]); } }   // bowl
    rect(A.wood, w0, w1, 0, y0, F, HONEY.map(v => v * 0.6));   // boarded base under the sill
    side(A.wood, w0, 0.02, F, y0, y1, HONEY.map(v => v * 0.5), 1); side(A.wood, w1, 0.02, F, y0, y1, HONEY.map(v => v * 0.5), -1);
    A.wood.quad(P(w0, y1, F), P(w1, y1, F), P(w1, y1, 0.02), P(w0, y1, 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], HONEY.map(v => v * 0.45), [0, -1, 0]); }
  rect(A.wood, M.rec[0], L, M.pentEave - 0.1, M.pentWall, F - 0.01, HONEY.map(v => v * 0.55));   // wall behind the pent above the GF
  side(A.wood, L, 0, F, 0, M.pentWall, HONEY.map(v => v * 0.55), 1);   // left end return of the front plane

  // ================= kawara S-pan pent roof (V1 t23/t26, Y2: ~8 courses, hipped at both ends) =================
  { const [p0, p1] = M.pent, yW = M.pentWall, yE = M.pentEave, oE = F + M.pentO, run = M.pentO, sl = Math.hypot(run, yW - yE);
    const du = [0, (yE - yW) / sl, 0], dn = [ez[0] * (yW - yE) / sl, run / sl, ez[2] * (yW - yE) / sl];   // slope dir (down/out) and surface normal
    const sd = [ez[0] * run / sl, (yE - yW) / sl, ez[2] * run / sl];
    const pA = P(p0 - run, yE, oE), pB = P(p1 + run, yE, oE), pC = P(p1, yW, F), pD = P(p0, yW, F);
    A.stucco.quad(pA, pB, pC, pD, [[0, 0], [L, 0], [L, 1.3], [0, 1.3]], KAWARA2, dn);
    for (let u = p0 - run * 0.7; u < p1 + run * 0.7; u += 0.27) {   // S-pan rolls running down the slope; shortened over the hips
      const cut = Math.max(0, p0 - u, u - p1), f0 = cut / run, len = sl * (1 - f0); if (len < 0.15) continue;
      const mid = P(u, yE + (yW - yE) * (1 - f0) / 2, oE - run * (1 - f0) / 2);
      A.stucco.obox([mid[0] + dn[0] * 0.04, mid[1] + dn[1] * 0.04, mid[2] + dn[2] * 0.04], ex, dn, sd, 0.07, 0.04, len / 2, KAWARA, 1); }
    for (let c = 1; c <= 8; c++) { const f = c / 8.4, y = yW + (yE - yW) * f, o = F + run * f, ext = run * f;   // course lines (tile butts)
      A.stucco.obox([...P((p0 + p1) / 2 + 0, y, o)].map((v, i) => v + dn[i] * 0.07), ex, dn, sd, (p1 - p0) / 2 + ext, 0.025, 0.035, KAWARA2, 1); }
    for (const [uw, ue] of [[p0, p0 - run], [p1, p1 + run]]) {   // hip ends: closing triangles + hip ridge roll + the return back to the wall
      A.stucco.tri(P(uw, yW, F), P(ue, yE, oE), P(ue, yE, F - 0.02), [[0, 0], [1, 0], [1, 1]], KAWARA2, [Math.sign(ue - uw) * e.dx, 0.6, Math.sign(ue - uw) * e.dz]);
      const q0 = P(uw, yW + 0.05, F), q1 = P(ue, yE + 0.05, oE), d = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], dl = Math.hypot(...d);
      A.stucco.obox([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2 + 0.03, (q0[2] + q1[2]) / 2], d.map(v => v / dl), ey, [-d[2] / dl, 0, d[0] / dl], dl / 2, 0.06, 0.07, [0.5, 0.52, 0.55], 1); }
    { const u0 = M.loggia[1] + 0.05, u1 = p1, yT = 4.4, oT = -1.0, uE = p1 + run;   // single-storey left annex: the pent plane carries on up the slope (Y2 x 40-200: tiles rise to ~y 450 = ~4.4 m; INFERRED form)
      A.stucco.quad(P(u0, yW, F), P(u1, yW, F), P(u1, yT, oT), P(u0, yT, oT), [[0, 0], [2, 0], [2, 2], [0, 2]], KAWARA2, dn);
      for (let u = u0 + 0.1; u < u1; u += 0.27) { const a = P(u, yW, F), b = P(u, yT, oT), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...d);
        A.stucco.obox([(a[0] + b[0]) / 2 + dn[0] * 0.04, (a[1] + b[1]) / 2 + dn[1] * 0.04, (a[2] + b[2]) / 2 + dn[2] * 0.04], ex, dn, d.map(v => v / dl), 0.07, 0.04, dl / 2, KAWARA, 1); }
      A.stucco.tri(P(u1, yT, oT), P(u1, yW, F), P(uE, yE, oE), [[0, 0], [1, 0], [1, 1]], KAWARA2, [e.dx * 0.7, 0.7, e.dz * 0.7]);   // left hip, upper part
      A.stucco.tri(P(u1, yT, oT), P(uE, yE, oE), P(uE, yE, oT), [[0, 0], [1, 0], [1, 1]], KAWARA2, [e.dx * 0.7, 0.7, e.dz * 0.7]); }
    A.stucco.obox([...P((p0 + p1) / 2, yW + 0.03, F + 0.05)], ex, ey, ez, (p1 - p0) / 2, 0.06, 0.07, [0.55, 0.57, 0.6], 1);   // white-ish ridge mortar line at the wall (V1 t26 highlight)
    box(A.wood, (p0 + p1) / 2, yE - 0.12, oE - 0.08, (p1 - p0) / 2 + run, 0.1, 0.06, [0.9, 0.62, 0.42]);   // honey fascia beam #7a5641
    A.wood.quad(P(p0 - run, yE - 0.02, oE), P(p1 + run, yE - 0.02, oE), P(p1, yW - 0.25, F), P(p0, yW - 0.25, F), [[0, 0], [L, 0], [L, 1], [0, 1]], HONEY.map(v => v * 0.5), [0, -1, 0]);   // soffit
    for (let u = p0; u <= p1; u += 0.6) { const q0 = P(u, yW - 0.28, F), q1 = P(u, yE - 0.12, oE - 0.1), d = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], dl = Math.hypot(...d);
      A.wood.obox([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2 - 0.04, (q0[2] + q1[2]) / 2], ex, ey, d.map(v => v / dl), 0.035, 0.05, dl / 2, HONEY.map(v => v * 0.55), 1); } }   // rafters

  // ================= upper floor =================
  // white half-timbered right wing u 0-4.3 at the front plane (Y2: white render, dark timber, 2 round windows, grid window)
  { const [w0, w1] = M.wing, yb = M.pentWall - 0.3, yt = M.eave;
    rect(A.stucco, w0, w1, 2.75, yt, F, WHITE);
    side(A.stucco, w0, 0, F, 2.8, yt, WHITE, -1); side(A.stucco, w1, 0, F, M.parTop, yt, WHITE, 1);
    const rails = [2.85, 4.25, 5.75, yt - 0.15], studs = [w0 + 0.1, 0.45, 1.6, 2.0, 3.2, w1 - 0.1], rw = [[3.85, 5.0], [2.55, 5.0]], R0 = 0.38;
    const hole = (u, y) => rw.some(([cu, cy]) => Math.hypot(u - cu, y - cy) < R0 + 0.12) || (u > 1.25 && u < 2.1 && y > 4.35 && y < 5.65);
    for (const y of rails) for (let u = w0; u < w1; u += 0.2) if (!hole(u + 0.1, y)) box(A.wood, u + 0.1, y, F + 0.03, 0.1, 0.07, 0.03, DKT);
    for (const u of studs) for (let y = rails[0]; y < rails[3]; y += 0.2) if (!hole(u, y + 0.1)) box(A.wood, u, y + 0.1, F + 0.03, 0.075, 0.1, 0.03, DKT);
    for (const [cu, cy] of rw) {   // round windows with timber surrounds
      for (let j = 0; j < 20; j++) { const t = Math.PI * 2 * j / 20, a = t + Math.PI / 2;
        A.wood.obox(P(cu + Math.cos(t) * R0, cy + Math.sin(t) * R0, F + 0.05), [e.dx * Math.cos(a), Math.sin(a), e.dz * Math.cos(a)], [-e.dx * Math.sin(a), Math.cos(a), -e.dz * Math.sin(a)], ez, 0.07, 0.07, 0.05, HONEY.map(v => v * 0.55), 1); }
      for (let j = 0; j < 14; j++) { const t0 = Math.PI * 2 * j / 14, t1 = Math.PI * 2 * (j + 1) / 14;
        A.bay.tri(P(cu, cy, F + 0.01), P(cu + Math.cos(t0) * R0, cy + Math.sin(t0) * R0, F + 0.01), P(cu + Math.cos(t1) * R0, cy + Math.sin(t1) * R0, F + 0.01), [[0.5, 0.5], [0.5 + Math.cos(t0) / 2, 0.5 + Math.sin(t0) / 2], [0.5 + Math.cos(t1) / 2, 0.5 + Math.sin(t1) / 2]], [0.35, 0.3, 0.26], ez); }
      box(A.wood, cu, cy, F + 0.03, R0, 0.02, 0.02, DKT); box(A.wood, cu, cy, F + 0.03, 0.02, R0, 0.02, DKT); }
    { const g0u = 1.25, g1u = 2.1, gy0 = 4.35, gy1 = 5.65;   // black-framed 3 x 4 grid window (V1 t00 x620 y590; Y2 x 590-625)
      T._interior(e, U0 + g0u, U0 + g1u, g0 + gy0, g0 + gy1, F - 0.15, (st.b.id || 1) * 7 + 699);
      A.glass.quad(P(g0u, gy0, F - 0.03), P(g1u, gy0, F - 0.03), P(g1u, gy1, F - 0.03), P(g0u, gy1, F - 0.03), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
      for (let i = 0; i <= 3; i++) box(A.metal, g0u + (g1u - g0u) * i / 3, (gy0 + gy1) / 2, F, 0.02, (gy1 - gy0) / 2, 0.03, STEEL);
      for (let j = 0; j <= 4; j++) box(A.metal, (g0u + g1u) / 2, gy0 + (gy1 - gy0) * j / 4, F, (g1u - g0u) / 2, 0.02, 0.03, STEEL); } }
  // loggia u 4.3-9.7: white back wall (arch.js wall at o 0), glazed door, posts, head beam, floor slab
  { const [l0, l1] = M.loggia, yT = M.eave - 0.05;
    rect(A.stucco, l0, l1, M.parTop - 0.3, yT, 0.02, CREAM.map(v => v * 0.18));   // k1: darker (gate U1: deep dark loggia)   // g3: deep loggia reads DARK (Y2: shaded back wall)
    side(A.stucco, l1, 0, F, M.parTop, yT, CREAM.map(v => v * 0.5), -1); box(A.stucco, l1 + 0.08, (M.parTop + yT) / 2, F / 2, 0.08, (yT - M.parTop) / 2, F / 2, WHITE);   // g6: the outer face of this end wall is WHITE (Y2 x 185-240), was read as a dark block   // left end wall of the loggia (block edge in Y2 x 150-200)
    box(A.stucco, 9.65, 4.75, F - 0.1, 0.3, 1.75, 0.1, WHITE);   // a5 (g9 M1): white front-facing gable-end pier u 9.35-9.95 up to the eave (Y2 x 185-245 white strip; covers the dark strip block; INFERRED)
    A.concrete.quad(P(l0, M.parTop - 0.02, 0.02), P(l1, M.parTop - 0.02, 0.02), P(l1, M.parTop - 0.02, F), P(l0, M.parTop - 0.02, F), [[0, 0], [5, 0], [5, 1], [0, 1]], [0.7, 0.68, 0.64], [0, 1, 0]);   // loggia floor
    const dy0 = M.parTop + 0.5, dy1 = M.parTop + 1.6; for (const [d0, d1] of [[6.4, 7.5], [4.75, 5.55]]) {   // a4: 2nd dark window u 4.75-5.55 (survey: "2 dark windows"; position INFERRED)   // 2-pane black-framed window ~1.1 x 1.1 (Y2 x 345-400 y 360-420; V1 t26)
    T._interior(e, U0 + d0, U0 + d1, g0 + dy0, g0 + dy1, -0.15, (st.b.id || 1) * 7 + 711);
    A.glass.quad(P(d0, dy0, 0.05), P(d1, dy0, 0.05), P(d1, dy1, 0.05), P(d0, dy1, 0.05), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
    for (const u of [d0, (d0 + d1) / 2, d1]) box(A.metal, u, (dy0 + dy1) / 2, 0.06, 0.03, (dy1 - dy0) / 2, 0.03, STEEL);
    for (const y of [dy0, dy1]) box(A.metal, (d0 + d1) / 2, y, 0.06, (d1 - d0) / 2, 0.03, 0.03, STEEL); }
    box(A.metal, 7.5 + 0.45, dy0 + 1.7, 0.08, 0.06, 0.12, 0.06, [0.05, 0.05, 0.05]);   // small black wall lamp (V1 t26)
    T.glows.push({ p: P(7.5 + 0.45, dy0 + 1.6, 0.14), r: 0.06, mat: 'glow' });
    const PT = DKT.map(v => v * 0.75), oP = F - 0.15;
    for (const u of M.posts) box(A.wood, u, (M.parTop + yT) / 2, oP, 0.125, (yT - M.parTop) / 2, 0.125, PT);   // heavy timber posts 0.25 m
    for (const [u, o] of [[M.posts[0], oP + 0.14], [M.posts[1], oP + 0.14], [5.75, 0.08]]) {   // warm up/down wall washers on the posts + back wall (D x 280 / 440 / 515, #c2a045)
      box(A.metal, u, M.parTop + 1.75, o, 0.06, 0.1, 0.05, [0.08, 0.07, 0.06]);
      T.glows.push({ p: P(u, M.parTop + 1.75, o + 0.07), r: 0.04, mat: 'glow' }); /* g9: one small lamp head, not two globes */ }
    box(A.wood, (l0 + l1) / 2, yT - 0.175, oP, (l1 - l0) / 2 + 0.25, 0.175, 0.15, PT);   // head beam 0.3 x 0.35
    { const q0 = P(M.posts[1], yT - 1.0, oP), q1 = P(M.posts[1] + 0.95, yT - 0.2, oP), d = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], dl = Math.hypot(...d);   // knee brace, left (V1 t00/t26)
      A.wood.obox([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, (q0[2] + q1[2]) / 2], d.map(v => v / dl), [-d[1] / dl * e.dx, d[0] * e.dx / dl + d[2] * e.dz / dl, -d[1] / dl * e.dz], ez, dl / 2, 0.07, 0.07, PT, 1); } }
  // split-stone parapet + dark steel frame (V1 t01.5 / t23; Y2 dark frame x 160-470) across the loggia front and the wing base
  { const s0 = M.letters[0] - 0.1, s1 = M.loggia[1], y0 = M.pentWall - 0.35, y1 = M.parTop;
    stones(s0, s1, y0, y1, F + 0.03, 6767, null, 1.45);   // light cream split stone #928a7d-#b1ac9d (survey §2)
    rect(A.stone, s0, s1, y0, y1, F, sc(3).map(v => v * 0.8));
    box(A.stone, (s0 + s1) / 2, y1 + 0.04, F - 0.08, (s1 - s0) / 2, 0.04, 0.16, sc(1));   // coping
    side(A.stone, s1, 0, F + 0.05, y0, y1 + 0.08, sc(2), 1);
    const fo = F + 0.12, fy0 = M.letBase - 0.05, fy1 = M.letBase + M.capH + 0.25;
    for (const y of [fy0, fy1]) box(A.metal, (s0 + s1) / 2 - 0.3, y, fo, (s1 - s0) / 2 - 0.2, 0.035, 0.03, STEEL);
    for (let u = s0 + 0.1; u < s1 - 0.4; u += 1.1) box(A.metal, u, (fy0 + fy1) / 2, fo, 0.025, (fy1 - fy0) / 2, 0.025, STEEL); }
  // MIYAEN letters: white face (day) / gold (night), with navy returns as 3 stepped navy copies behind the face
  // (V1 §0.4: cap 0.75-0.8 m, word ~4.3 m, base ~3.45 m; Y2 x 250-472). Knot emblem = logo -> left blank (u 7.9-9.2).
  { const sw = M.letters[1] - M.letters[0], sh = M.capH / 0.9, su = U0 + (M.letters[0] + M.letters[1]) / 2, sy = g0 + M.letBase - 0.04;
    const base = { name: 'MIYAEN', sub: '', bg: 'transparent', style: 'letters', fs: 2.6, font: '$px "Bahnschrift SemiCondensed", Bahnschrift, "Segoe UI", Arial', weight: '700', tracking: 12 };   // a4: tracking 16 -> 8 = taller caps for the same word (Y2/f29/D: ref caps ~25 % taller than a3)
    const navy = T._signEntry({ ...base, fg: '#1E2A5C' }, sw / sh);
    for (const k of [1, 2, 3]) T.signs.push({ e, u: su - 0.012 * k, y: sy - 0.012 * k, w: sw, h: sh, entry: navy, style: 'letters', o: F + 0.3 - 0.035 * k });
    T.signs.push({ e, u: su, y: sy, w: sw, h: sh, entry: T._signEntry({ ...base, fg: '#E9ECF3', nightFg: '#F2C94C' }, sw / sh), style: 'letters', o: F + 0.3 }); }

  // ================= main roof: IRIMOYA (k1, 19/12; gm02 night 12/2025 + gm01 11/2026 + Y2 / D) =================
  // A low hipped tile SKIRT with white flared hip caps round the front, left end and back carries a steep upper GABLE roof. The white gable + barge
  // sit at the LEFT end (u 9.25 = Y2 x 230), set in 0.8 m from the skirt end. The RIGHT end is one long hip from the short ridge (u 8.9-9.5, as g13e; Y2 top line falls from the gable to the eave corner x 839) — D reads the hip from
  // x 600 to the eave corner x 760) down to the eave corner u 0. Under the front eave over the loggia + the left part there is a FLAT DARK
  // FASCIA BOX with a grey soffit (Y2 x 180-615 y 295-345; gm02) on bracketed posts.
  // INFERRED: skirt inset 1.2 m, skirt rise 0.85 m, ridge 10.6 m (kept), box depth 0.7 m.
  { const RM = A.stucco, col = [0.37, 0.4, 0.43], CR = col.map(v => v * 0.45), yE = M.eave, yR = M.ridge, uR = M.roofU[0], uG = M.roofU[1], uL = uG + 0.8;
    const oF = F + M.eaveO, oR = oF - M.roofRun, oB = oR - M.roofRun, dI = 1.2, yS = yE + 0.85, oFi = oF - dI, oBi = oB + dI, rR = M.ridgeU[0], uRi = uR + dI, uGo = uG + 0.25;
    const nrm = (a, b, c) => { const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1; return n[1] < 0 ? n.map(x => -x / l) : n.map(x => x / l); };
    const Q = (a, b, c, d, c2 = col) => RM.quad(a, b, c, d, [[0, 0], [3, 0], [3, 1], [0, 1]], c2, nrm(a, b, c));
    const beam = (a, b, w, h, c2, acc = RM) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), dd = d.map(v => v / l); let s = [-dd[2], 0, dd[0]]; const sl = Math.hypot(s[0], s[2]);
      s = sl > 1e-3 ? s.map(v => v / sl) : [ex[0], 0, ex[2]]; let n = [dd[1] * s[2] - dd[2] * s[1], dd[2] * s[0] - dd[0] * s[2], dd[0] * s[1] - dd[1] * s[0]]; if (n[1] < 0) n = n.map(v => -v);
      acc.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], dd, n, s, l / 2, h, w, c2, 1); };
    // skirt: front, left end, back, right end
    Q(P(uR, yE, oF), P(uL, yE, oF), P(uG, yS, oFi), P(uRi, yS, oFi)); Q(P(uL, yE, oF), P(uL, yE, oB), P(uG, yS, oBi), P(uG, yS, oFi));
    Q(P(uL, yE, oB), P(uR, yE, oB), P(uRi, yS, oBi), P(uG, yS, oBi)); Q(P(uR, yE, oB), P(uR, yE, oF), P(uRi, yS, oFi), P(uRi, yS, oBi));
    // upper gable roof + right upper hip
    Q(P(uRi, yS, oFi), P(uGo, yS, oFi), P(uGo, yR, oR), P(rR, yR, oR)); Q(P(uGo, yS, oBi), P(uRi, yS, oBi), P(rR, yR, oR), P(uGo, yR, oR));
    { const a = P(uRi, yS, oBi), b = P(uRi, yS, oFi), c = P(rR, yR, oR); RM.tri(a, b, c, [[0, 0], [2, 0], [1, 1]], col, nrm(a, b, c)); }
    // white gable face at uG (faces +u, the uphill / left end) + white barge boards (Y2 x 225-250 near-vertical white rake)
    A.stucco.tri(P(uG, yS - 0.02, oFi), P(uG, yS - 0.02, oBi), P(uG, yR - 0.05, oR), [[0, 0], [4, 0], [2, 3]], WHITE, ex);
    A.stucco.tri(P(uG - 0.02, yS - 0.02, oBi), P(uG - 0.02, yS - 0.02, oFi), P(uG - 0.02, yR - 0.05, oR), [[0, 0], [4, 0], [2, 3]], WHITE, ex.map(v => -v));
    for (const oE of [oFi, oBi]) beam(P(uGo + 0.02, yS - 0.05, oE), P(uGo + 0.02, yR + 0.06, oR), 0.05, 0.13, WHITE);
    beam(P(rR, yR + 0.05, oR), P(uGo, yR + 0.05, oR), 0.12, 0.07, [0.78, 0.79, 0.8]);   // ridge cap
    // hip caps: white on the skirt corners with an UPTURNED flare at the eave (gm02 zoom), grey on the upper right hips
    for (const [u0, o0, u1, o1, su, so] of [[uR, oF, uRi, oFi, -1, 1], [uL, oF, uG, oFi, 1, 1], [uL, oB, uG, oBi, 1, -1], [uR, oB, uRi, oBi, -1, -1]]) {
      beam(P(u0, yE + 0.06, o0), P(u1, yS + 0.06, o1), 0.09, 0.07, WHITE); beam(P(u0, yE + 0.06, o0), P(u0 + su * 0.32, yE + 0.3, o0 + so * 0.32), 0.08, 0.06, WHITE); }
    for (const oE of [oFi, oBi]) beam(P(uRi, yS + 0.04, oE), P(rR, yR + 0.04, oR), 0.08, 0.06, [0.6, 0.62, 0.65]);
    beam(P(uRi, yS + 0.03, oFi), P(uGo, yS + 0.03, oFi), 0.05, 0.05, [0.55, 0.57, 0.6]);   // skirt / upper junction line
    // tile courses (dark lap lines) on the front skirt and the front upper slope
    { const lines = (yA, oA, yB, oB2, ua0, ub0, ua1, ub1, n) => { for (let i = 1; i < n; i++) { const t = i / n, y = yA + (yB - yA) * t, o = oA + (oB2 - oA) * t, ua = ua0 + (ua1 - ua0) * t, ub = ub0 + (ub1 - ub0) * t;
        const a = P(ua, y, o + 0.02), b = P(ub, y, o + 0.02), c = P(ub, y + 0.05, o - 0.02), d = P(ua, y + 0.05, o - 0.02); RM.quad(a, b, c, d, [[0, 0], [4, 0], [4, 0.1], [0, 0.1]], CR, nrm(a, b, c)); } };
      lines(yE, oF, yS, oFi, uR + 0.05, uL - 0.05, uRi + 0.05, uG - 0.05, 5); lines(yS, oFi, yR, oR, uRi + 0.05, uGo - 0.03, rR + 0.05, uGo - 0.03, 12); }
    // soffits + dark fascia round the skirt eave
    A.stucco.quad(P(uR, yE, oF), P(uL, yE, oF), P(uL, yE, F), P(uR, yE, F), [[0, 0], [1, 0], [1, 1], [0, 1]], SOFFIT, [0, -1, 0]);
    A.stucco.quad(P(uG, yE - 0.01, oF), P(uL, yE - 0.01, oF), P(uL, yE - 0.01, oB), P(uG, yE - 0.01, oB), [[0, 0], [1, 0], [1, 1], [0, 1]], SOFFIT, [0, -1, 0]);
    for (const [a, b] of [[P(uR, yE - 0.1, oF), P(uL, yE - 0.1, oF)], [P(uL, yE - 0.1, oF), P(uL, yE - 0.1, oB)], [P(uL, yE - 0.1, oB), P(uR, yE - 0.1, oB)], [P(uR, yE - 0.1, oB), P(uR, yE - 0.1, oF)]]) beam(a, b, 0.04, 0.14, [0.2, 0.21, 0.23], A.metal);
    // flat dark porch fascia box over the loggia + left part (u 3.1-10.0) with a grey soffit, bracket capitals on the loggia posts (amber-lit at night)
    { const bu0 = 3.1, bu1 = uL - 0.05, by0 = yE - 0.72, bo0 = F - 0.15; box(A.metal, (bu0 + bu1) / 2, (by0 + yE) / 2, (bo0 + oF) / 2, (bu1 - bu0) / 2, (yE - by0) / 2, (oF - bo0) / 2, [0.15, 0.15, 0.16]);
      A.stucco.quad(P(bu0, by0 - 0.005, oF), P(bu1, by0 - 0.005, oF), P(bu1, by0 - 0.005, bo0), P(bu0, by0 - 0.005, bo0), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.6, 0.61, 0.63], [0, -1, 0]);
      for (const u of M.posts) { box(A.wood, u, by0 - 0.12, F - 0.15, 0.28, 0.08, 0.17, DKT.map(v => v * 0.85)); box(A.wood, u, by0 - 0.3, F - 0.15, 0.17, 0.1, 0.15, DKT.map(v => v * 0.85)); } }
    // white chimneys rising from the upper slope just above the skirt (gm02: one above the loggia's right post, one above the wing's grid window)
    for (const [cu, top, hw] of [[4.9, 8.9, 0.3], [1.85, 8.7, 0.17]]) { const oc = oFi - 0.3, yb = yS;
      box(A.stucco, cu, (yb + top) / 2, oc, hw, (top - yb) / 2, 0.3, WHITE); box(A.concrete, cu, top + 0.05, oc, hw + 0.06, 0.05, 0.36, [1.3, 1.3, 1.28]); } }
  // stone parapet: dark steel RAILING on top behind the letters (gm01), u 4.3-9.3
  { const y0 = M.parTop + 0.08, y1 = M.parTop + 1.0, o = F - 0.08; box(A.metal, (M.loggia[0] + M.loggia[1]) / 2, y1, o, (M.loggia[1] - M.loggia[0]) / 2, 0.025, 0.025, STEEL);
    box(A.metal, (M.loggia[0] + M.loggia[1]) / 2, y0 + 0.08, o, (M.loggia[1] - M.loggia[0]) / 2, 0.02, 0.02, STEEL);
    for (let u = M.loggia[0] + 0.1; u < M.loggia[1]; u += 0.14) box(A.metal, u, (y0 + y1) / 2, o, 0.012, (y1 - y0) / 2, 0.012, STEEL); }
  // arch: CLOSED slatted timber door with a carved emblem ring (gm02 night; INFERRED that it is a door/gate in the arch plane)
  { const [a0, a1] = M.arch, ac = (a0 + a1) / 2, ar = (a1 - a0) / 2, aS = M.archCrown - ar, oDr = F - 0.14, TB = [0.92, 0.62, 0.4];
    for (let u = a0 + 0.045; u < a1; u += 0.09) { const dx = Math.abs(u - ac), top = dx < ar ? aS + Math.sqrt(ar * ar - dx * dx) - 0.02 : aS; box(A.stucco, u, top / 2, oDr, 0.032, top / 2, 0.025, TB.map(v => v * (0.9 + 0.1 * Math.sin(u * 37)))); }
    rect(A.wood, a0, a1, 0, aS, oDr - 0.05, [0.12, 0.08, 0.06]);
    const ey0 = 1.45, R = 0.36; for (let j = 0; j < 22; j++) { const t = Math.PI * 2 * j / 22, a = t + Math.PI / 2;
      A.wood.obox(P(ac + Math.cos(t) * R, ey0 + Math.sin(t) * R, oDr + 0.03), [e.dx * Math.cos(a), Math.sin(a), e.dz * Math.cos(a)], [-e.dx * Math.sin(a), Math.cos(a), -e.dz * Math.sin(a)], ez, 0.06, 0.025, 0.012, DKT, 1); }
    for (const [du, dy] of [[0, 0.17], [0.17, 0], [0, -0.17], [-0.17, 0]]) for (let j = 0; j < 12; j++) { const t = Math.PI * 2 * j / 12, a = t + Math.PI / 2;
      A.wood.obox(P(ac + du + Math.cos(t) * 0.15, ey0 + dy + Math.sin(t) * 0.15, oDr + 0.03), [e.dx * Math.cos(a), Math.sin(a), e.dz * Math.cos(a)], [-e.dx * Math.sin(a), Math.cos(a), -e.dz * Math.sin(a)], ez, 0.04, 0.02, 0.012, DKT, 1); } }

  // g13 (ARCH-DRINKERY survey of OWNER_drinkery69_streetlevel_day.webp, older Street-View-like still: structure/widths only; vid2 f03/f05 dusk):
  // the DOWNHILL end of No. 67 is MIYAEN's own WHITE wing, abutting DRINKERY. The footprint stops 2.2 m short of the 69 corner
  // (SURROUNDINGS: frontage ends at (-294.6, -208.1)) and the generic shell showed a grey stucco block there. Wing u -2.2..0: stone GF
  // white GF with a lattice window (Y2, newest; f05 dusk shows stone only up to the passage), white upper storey with a porthole (Street-View still), white parapet at the eave; no HUNTERS sign
  // (absent in the dated photos). Depth = footprint (INFERRED).
  // j1 (19/12, gate g22 N15-L; refs OWNER1812_15 / _01 / _03 (41_drinkery/owner), 37 Street View, D): u -1.45..0 is a separate TALL plain
  // CREAM 3-storey house with GREEN-framed windows and green bands between MIYAEN and DRINKERY (photo 15: cream façade from the frame edge
  // to DRINKERY's pier, top y≈300 ≈ Drinkery box top + 2 m, MIYAEN not visible; 03: a white chimney on its roof). Front set 0.8 m PROUD of
  // MIYAEN's front plane so it hides MIYAEN's half-timber from DRINKERY's side (INFERRED). Lot WIDTH 1.45 m is the game slot only: the gate reads
  // ≥5 m -> main/owner decision (owner fact: DRINKERY = MIYAEN width). GF: shopfront with a dark shutter; the "HUNTERS" sign of the ≤2024 Street
  // View is an OPEN OWNER QUESTION, so no text (INFERRED shop opening). Heights INFERRED: GF 3.3, walls to 6.5 (= MIYAEN eave, D), roof falling to DRINKERY from 8.2 at u 0; j1b: NOT proud (a 0.8 m proud front hid MIYAEN's right bay in D) and not 9.7 m (D: roof top y 135-160).
  { let dB = 0; const xs = (st.b && st.b.xs) || []; for (let i = 0; i + 1 < xs.length; i += 2) dB = Math.max(dB, -((xs[i] - e.ax) * e.nx + (xs[i + 1] - e.az) * e.nz));
    const w0 = -1.45, w1 = 0, oFr = F - 0.04, oBk = -Math.max(6, dB), yT = 6.5, yP = 7.2, CRM = [1.12, 1.08, 0.96], GRN = [0.2, 0.42, 0.27], sN = ex.map(v => -v), sP = ex;
    box(A.stucco, (w0 + w1) / 2, yT / 2, (oFr + oBk) / 2, (w1 - w0) / 2, yT / 2, (oFr - oBk) / 2, CRM);   // cream body
    { const TL = [0.4, 0.42, 0.44], a = P(w0 - 0.3, yT - 0.25, oFr + 0.3), b = P(w1, yP, oFr + 0.3), c = P(w1, yP, oBk), d = P(w0 - 0.3, yT - 0.25, oBk), nr = [-ex[0] * 0.7, 0.7, -ex[2] * 0.7];   // j1b: dark tile roof FALLING toward DRINKERY (D x 700-960: roof top y 135 -> 162) over walls to MIYAEN's eave height (D: wall top ~y 200 = MIYAEN eave)
      A.stucco.quad(a, b, c, d, [[0, 0], [1.6, 0], [1.6, 7], [0, 7]], TL, nr);
      A.stucco.tri(P(w0, yT, oFr), P(w1, yT, oFr), P(w1, yP - 0.05, oFr), [[0, 0], [1.5, 0], [1.5, 1.7]], CRM, ez); }   // cream gable triangle on the street face
    // j2: no chimney and roof top 7.2 (Y2: only sky + a low brown roof right of MIYAEN's eave corner; the 03 chimney is not placed)
    for (const y of [3.3]) { box(A.wood, (w0 + w1) / 2, y, oFr + 0.03, (w1 - w0) / 2 + 0.01, 0.06, 0.04, GRN);   // green floor bands (gate g22: "green-framed openings/bands")
      A.wood.obox(P(w0 - 0.03, y, (oFr + oFr - 4) / 2), ex, ey, ez, 0.03, 0.06, 2, GRN, 1); }
    const gWin = (u0, u1, y0, y1, o) => {   // green-framed window on the street face
      A.glass.quad(P(u0, y0, o + 0.01), P(u1, y0, o + 0.01), P(u1, y1, o + 0.01), P(u0, y1, o + 0.01), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
      for (const u of [u0, (u0 + u1) / 2, u1]) box(A.wood, u, (y0 + y1) / 2, o + 0.03, 0.035, (y1 - y0) / 2 + 0.035, 0.03, GRN);
      for (const y of [y0, y1]) box(A.wood, (u0 + u1) / 2, y, o + 0.03, (u1 - u0) / 2 + 0.035, 0.035, 0.03, GRN); };
    const sWin = (o0, o1, y0, y1, uS, nrm) => {   // green-framed window in a side wall (uS: face plane, nrm: outward)
      const k = nrm === sN ? -1 : 1; A.glass.quad(P(uS + k * 0.005, y0, o1), P(uS + k * 0.005, y0, o0), P(uS + k * 0.005, y1, o0), P(uS + k * 0.005, y1, o1), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], nrm);
      for (const o of [o0, (o0 + o1) / 2, o1]) A.wood.obox(P(uS + k * 0.03, (y0 + y1) / 2, o), ex, ey, ez, 0.03, (y1 - y0) / 2 + 0.035, 0.035, GRN, 1);
      for (const y of [y0, y1]) A.wood.obox(P(uS + k * 0.03, y, (o0 + o1) / 2), ex, ey, ez, 0.03, 0.035, (o1 - o0) / 2 + 0.035, GRN, 1); };
    for (const y0 of [3.9]) { gWin(-1.2, -0.25, y0, y0 + 1.5, oFr); sWin(oFr - 1.6, oFr - 0.5, y0 + 0.1, y0 + 1.4, w0 - 0.01, sN); sWin(oFr - 0.75, oFr - 0.15, y0 + 0.1, y0 + 1.4, w1 + 0.01, sP); }
    sWin(oFr - 1.6, oFr - 0.5, 1.2, 2.4, w0 - 0.01, sN);   // GF window in the end wall facing DRINKERY (photo 15 x 0-25)
    rect(A.wood, -1.3, -0.15, 0.05, 2.7, oFr + 0.01, [0.33, 0.33, 0.34]);   // GF shop opening with a grey roller shutter (INFERRED)
    for (let y = 0.2; y < 2.7; y += 0.12) box(A.metal, -0.725, y, oFr + 0.025, 0.575, 0.012, 0.01, [0.22, 0.22, 0.23]);
    box(A.wood, -0.725, 2.85, oFr + 0.04, 0.6, 0.12, 0.04, GRN);   // green lintel band over the shop (no text: HUNTERS = owner question)
  }   // g17 W1/W3: no porthole and no lattice window (Y2 wins over the HUNTERS-era still)
  T.group.add(buildMiyaenProps({ e, U0: sp.U0, U1: sp.U1, floor0: st.floor0, gH: st.gH, uH: st.uH, floors: st.floors, arch: [U0 + M.arch[0], U0 + M.arch[1]], lay: MIY, signMats: () => T.signMats, gy: (x, z) => T._gy(x, z), getNight: () => T.atmo.uNight.value, getLate: () => T.venueNight(st.venue) }));
  T.group.add(buildMiyaenInterior({ e, U0: sp.U0, U1: sp.U1, floor0: st.floor0, gH: st.gH, uH: st.uH, floors: st.floors, xs: st.b.xs, gy: (x, z) => T._gy(x, z), getNight: () => T.venueNight(st.venue), phys: T.phys }));
}
