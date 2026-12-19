// ARCH-MIYAEN-INT: MIYAEN (No. 67 Trương Công Định) ground-floor interior. Report: references/21_truong_cong_dinh/miyaen_interior/MIYAEN_INTERIOR_BUILD.md
// Sources (research only, never textures): V1 = TikTok @dienodalat.py 7582828594594909460 (12/12/2025), stills in
//   references/21_truong_cong_dinh/miyaen_interior/tt_dienodalat_..._tXX.X_*.png ; owner/miyaen_vid_t*.png ; MIYAEN_VIDEO_SURVEY.md §0.
// No logos: the mizuhiki knot (wall emblem, noren print) is NOT reproduced -> plain panel / plain navy noren.
// Lot frame (probe 17/12, footprint 1304439931): front edge e (u 0..11.70 to the viewer's LEFT seen from the street), lot depth 12.18 m.
// Local frame of this module: X = u, Y = height above floor0, Z = d = depth INTO the lot (d = -o). All sizes in metres.
// PLAN (ground floor; H = seen, M = scaled, INF = inferred). Orientation of the rooms is INFERRED from the camera directions of the stills:
//   front zone d 0.25-4.7: door u 4.30-5.55 (facade) -> terrazzo counter straight ahead (t02.0 H), parallel to the street, u 4.9-7.5, d 2.6-3.2,
//     lattice washi ceiling over it (t02.0/t03.25/t09.0 H), yellow back wall d 4.7 with blue tile splash + 2 floating shelves (t09.0 H).
//   cubby display niche on the hall side of the bar wall u 7.4 (6 x 4 lit cells over a dark base cabinet, t03.5 H; facing INF), oak return (t04.5).
//   window-seat strip d 0.25-2.1 at the street window (threads img1 H: linear LED ceiling).
//   dining hall u 7.4-11.48, d 2.1-11.95 (t05.5/t05.65 H): beam grid on cream ceiling, 4 square paper lanterns in a row, navy banquette with LED
//     wash on the left wall (u 11.48), dark posts 0.3 m, stair at the back-right with a quarter winder at the bottom + white half-height stringer
//     wall (t05.5 H), navy noren doorway beside it (u 7.4) to the Zen room.
//   Zen room u 1.3-7.3, d 4.8-8.9 (path ALONG u; t06.5 looks -u, t07.0 looks +u: shōji on the d 4.8 side in both = consistent): white gravel,
//     flat stepping slabs + planted strip, raised timber platforms 0.38 with zaisu + low tables, indoor kawara eaves, black ceiling, 2 noren at u 1.3.
//   back-of-house (u 0.22-2.5 front; u 0.22-7.3 d 9-11.95; corridor u 0.22-1.3): NO SOURCE, closed (INF).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MIY } from './miyaenFacade.js';   // door / window / front plane stay in sync with the facade (circular import is safe: MIY is read only at build time)

const D_LOT = 12.18, CEIL = 3.0, FILLK = 1.9;   // FILLK: emissive fill standing in for the room's lamp light (the shell gets no sun)
// colours (hex sampled / read from the survey tables)
const C = {
  floor: 0x7a766f,     // warm grey seamless floor (t05.5 H; gate g3: was too blue)
  cream: 0xdcc893, yellow: 0xe2b562,   // gate g3: hall walls warm beige-yellow, counter room golden yellow (were too white / too bright)
  ceilCream: 0xf1ead8, white: 0xf3f1ea,
  beam: 0x2b2019, oak: 0xc89a63, walnut: 0x3a2a20, dark: 0x1c1714,
  terrazzo: 0xece8e1, onyx: 0x7f8a78, tile: 0x2d4a6e, shelf: 0x2a2320,
  navy: 0x24497e, navyDk: 0x1c2f5e, chairNavy: 0x2f5f9e,
  gravel: 0xe8e6e0, slab: 0x8a8e8c, honey: 0xc48a52, black: 0x121212, kawara: 0x3c4048, plaster: 0xe9e7e2,
  leaf: 0x3f6e33, leaf2: 0x5b8a3e, pot: 0x6b625a, ceramic: 0xb59b7a,
};
let _reg = null;   // physics entries of the previous build (arch rebuilds call us again)

export function buildMiyaenInterior(ctx) {
  const { e, floor0 } = ctx;
  const U1 = ctx.U1 ?? e.L, D = ctx.depth ?? lotDepth(ctx.xs, e) ?? D_LOT;
  const grp = new THREE.Group(); grp.name = 'miyaen:interior';
  // ---------------- geometry accumulators, one merged mesh per material
  const G = {}, M = {};
  const mat = (k, hex, o = {}) => { if (!M[k]) { const c = new THREE.Color(hex);
      M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide,
        emissive: o.glow ? new THREE.Color(o.glow) : c.clone(), emissiveIntensity: o.glow ? (o.gi ?? 1.4) : (o.fill ?? 0.22) * FILLK,   // fill = the room's own light (no lamps)
        transparent: !!o.opacity, opacity: o.opacity ?? 1, depthWrite: !o.opacity }); M[k].userData.base = M[k].emissiveIntensity; G[k] = []; }
    return k; };
  const push = (k, g) => { G[k].push(g); };
  // axis box: u0..u1, h0..h1, d0..d1
  const B = (k, u0, u1, h0, h1, d0, d1) => { if (u1 - u0 < 1e-4 || h1 - h0 < 1e-4 || d1 - d0 < 1e-4) return;
    push(k, new THREE.BoxGeometry(u1 - u0, h1 - h0, d1 - d0).translate((u0 + u1) / 2, (h0 + h1) / 2, (d0 + d1) / 2)); };
  // rotated box: centre, size, euler (rx about u, ry about up, rz about d)
  const R = (k, cu, ch, cd, su, sh, sd, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(su, sh, sd);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))); g.translate(cu, ch, cd); push(k, g); };
  const CY = (k, cu, ch, cd, r, h, seg = 14, rt = r, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, r, h, seg);
    if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); g.translate(cu, ch, cd); push(k, g); };
  const SPH = (k, cu, ch, cd, r, sy = 1) => { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, sy, 1); g.translate(cu, ch, cd); push(k, g); };

  // materials
  mat('floor', C.floor, { rough: 0.55, fill: 0.12 }); mat('cream', C.cream, { fill: 0.13 }); mat('yellow', C.yellow, { fill: 0.2 }); mat('ceil', C.ceilCream, { fill: 0.32 });
  mat('beam', C.beam, { rough: 0.6, fill: 0.12 }); mat('oak', C.oak, { fill: 0.25 }); mat('walnut', C.walnut, { rough: 0.5, fill: 0.15 }); mat('dark', C.dark, { fill: 0.1 });
  mat('terrazzo', C.terrazzo, { rough: 0.35, fill: 0.3 }); mat('onyx', 0x8c9883, { rough: 0.9, glow: 0x9aa58e, gi: 0.12 }); mat('tile', C.tile, { rough: 0.25, fill: 0.15 });   // onyx = grey-green rough stone counter front (V1 t03.25 H; gate g3)
  mat('shelf', C.shelf, { fill: 0.12 }); mat('navy', C.navy, { rough: 0.95, fill: 0.2 }); mat('noren', C.navyDk, { rough: 0.95, fill: 0.18, side: THREE.DoubleSide });
  mat('chairNavy', C.chairNavy, { rough: 0.95, fill: 0.2 }); mat('gravel', C.gravel, { rough: 1, fill: 0.3 }); mat('slab', C.slab, { rough: 0.9, fill: 0.2 });
  mat('honey', C.honey, { rough: 0.7, fill: 0.22 }); mat('black', C.black, { rough: 0.7, fill: 0.06 }); mat('kawara', C.kawara, { rough: 0.45, metal: 0.1, fill: 0.12 });
  mat('plaster', C.plaster, { fill: 0.25 }); mat('white', C.white, { fill: 0.3 }); mat('leaf', C.leaf, { fill: 0.15 }); mat('leaf2', C.leaf2, { fill: 0.15 });
  mat('pot', C.pot, { fill: 0.15 }); mat('ceramic', C.ceramic, { rough: 0.4, fill: 0.25 });
  // lights (emissive only)
  mat('washi', 0xf6e7c8, { glow: 0xffd9a0, gi: 1.25 }); mat('lantern', 0xf3e2c4, { glow: 0xffd39a, gi: 1.35 }); mat('cubby', 0xdfe6ee, { glow: 0xeef3ff, gi: 0.9 });
  mat('led', 0xffffff, { glow: 0xf2f6ff, gi: 2.2 }); mat('warmled', 0xffffff, { glow: 0xffe2b8, gi: 2.0 }); mat('shoji', 0xf3f1ea, { glow: 0xfff1d6, gi: 0.75 });
  mat('glass', 0xbcd0d8, { rough: 0.05, metal: 0.2, opacity: 0.16, fill: 0 });

  const W0 = 0.22, W1 = Math.min(U1 - 0.22, 11.48), F0 = 0.25, F1 = D - 0.23, T = 0.12;   // inner faces of the shell
  // ================= 1. STRUCTURE =================
  // floor slab + shell (inward faces). Front wall openings follow the a3 facade (miyaenFacade.js MIY): door = MIY.recClear (a4: u 5.3-6.6) x MIY.recH, window from MIY.win[0] (a4: 9.3) to the side wall, sill/head MIY.winSill/winHead
  // court behind the arch (miyaenFacade a4, ARCH-MIYAEN, INFERRED from V2 f02/f04/f05, V1 t00): u CU0-CU1, d up to CD1 belongs to the facade; nothing of the interior is built there
  const CU0 = 0.9, CU1 = 2.88, CD1 = 2.62;
  B('floor', W0, CU0, -0.1, 0, F0, F1); B('floor', CU1, W1, -0.1, 0, F0, F1); B('floor', CU0, CU1, -0.1, 0, CD1, F1);
  const dr = ctx.door || MIY.recClear, wn = ctx.win || [MIY.win[0], MIY.win[1], MIY.winSill, MIY.winHead];
  const dU0 = dr[0], dU1 = dr[1], dH = MIY.recH || 2.15, wU0 = wn[0], wH0 = wn[2], wH1 = wn[3];
  B('walnut', dU0, dU1, -0.1, 0.05, -0.005, F0);   // door sill in the wall thickness (+0.05; the facade draws the recess threshold +0.15 in front)
  B('cream', W0, CU0, 0, CEIL, F0 - T, F0); B('cream', CU1, dU0, 0, CEIL, F0 - T, F0); B('cream', dU1, wU0, 0, CEIL, F0 - T, F0); B('cream', dU0, dU1, dH, CEIL, F0 - T, F0);
  B('cream', wU0, W1, 0, wH0, F0 - T, F0); B('cream', wU0, W1, wH1, CEIL, F0 - T, F0);
  B('cream', W0 - T, W0, 0, CEIL, F0, F1); B('cream', W1, W1 + T, 0, CEIL, F0, F1); B('cream', W0, W1, 0, CEIL, F1, F1 + T);
  // door recess lining (dark-brown timber, t01.5/t02.0 H) + threshold
  B('honey', dU0 - 0.08, dU0, 0, dH, F0 - T, F0 + 0.02); B('honey', dU1, dU1 + 0.08, 0, dH, F0 - T, F0 + 0.02); B('honey', dU0 - 0.08, dU1 + 0.08, dH, dH + 0.08, F0 - T, F0 + 0.02);
  // window frame (timber) + glass handled by the facade
  B('honey', wU0 - 0.06, wU0, wH0, wH1, F0 - T, F0 + 0.03); B('honey', wU0, W1, wH0 - 0.05, wH0, F0 - T, F0 + 0.3);   // sill ledge (window bar, threads img1)

  // partitions (h 0..CEIL), thickness 0.12
  const P = (u0, u1, d0, d1, k = 'cream', h1 = CEIL) => B(k, u0, u1, 0, h1, d0, d1);
  // right block (behind the stone pier / arch, INF): wall u 3.0 = right wall of the counter room
  const xR = 3.0, bW = 4.7, hW = 7.4, NR0 = 4.92, NR1 = 6.12, NRH = 1.9, SD0 = 0.95, SD1 = 1.85;   // NR: noren doorway hall -> Zen, 1.2 m, spanning the shōji-side platform edge + the path (t07.0/t07.5 H: platform edge meets the end wall inside the doorway); stair starts just beyond it (t05.5 H)
  P(xR - T, xR, F0, bW, 'yellow');
  // bar back wall d 4.7 (yellow), service doorway u 3.1-3.8 at its right end (t02.0: dark opening right of the staff, M)
  P(xR - T, 3.1, bW, bW + T, 'yellow'); P(3.8, hW, bW, bW + T, 'yellow'); B('yellow', 3.1, 3.8, 2.1, CEIL, bW, bW + T); B('dark', 3.1, 3.8, 0, 2.1, bW + T, bW + T + 0.02);
  // hall right wall u 7.4: cubby niche d 2.1-4.7 (hall face), Zen wall d 4.7-8.9 with the noren opening d 5.4-6.6 (t05.5 H 1.2 x 2.2), stair wall to the back
  // bar side of this wall is yellow (t03.25 H: plain yellow wall with a switch left of the counter), hall side dark brown around the cubbies (t03.5 H)
  // + side doorway d 0.95-1.85 with a dark frame (V2 f08: seen through the street door; V2 f10 'door left of the counter') -> hall front / window seats
  for (const [a, b] of [[F0, SD0], [SD1, bW]]) { B('yellow', hW, hW + 0.06, 0, CEIL, a, b); B(b > 2 ? 'walnut' : 'cream', hW + 0.06, hW + T, 0, CEIL, a, b); }
  B('yellow', hW, hW + T, 2.1, CEIL, SD0, SD1); for (const d of [SD0, SD1]) B('beam', hW - 0.03, hW + T + 0.03, 0, 2.1, d - (d === SD0 ? 0.06 : 0), d + (d === SD1 ? 0.06 : 0)); B('beam', hW - 0.03, hW + T + 0.03, 2.1, 2.16, SD0 - 0.06, SD1 + 0.06); B('walnut', hW + 0.06, hW + T, 0, CEIL, bW, bW + T);
  P(hW, hW + T, bW + T, NR0); P(hW, hW + T, NR1, F1); B('cream', hW, hW + T, NRH, CEIL, NR0, NR1);
  // (r1 oak return wall removed: V2 f08 shows the low oak cabinet against the FRONT wall of the hall front, seen through the side doorway)
  // Zen room box u 1.3-7.3, d 4.8-8.9: walls at d 4.8 (shōji side) is the bar back wall; d 8.9 rear; u 1.3 end with 2 noren
  const zU0 = 1.3, zU1 = hW, zD0 = bW + T, zD1 = 8.3;   // 3.5 m wide (t07.0/t06.5: platforms ~0.95 m, path ~1.6 m; survey M said ~4 m)
  P(W0, hW, zD1, zD1 + T, 'plaster'); P(zU0 - T, zU0, zD0, zD0 + 0.2, 'plaster'); P(zU0 - T, zU0, zD0 + 1.25, zD0 + 2.85, 'plaster'); P(zU0 - T, zU0, zD1 - 0.2, zD1, 'plaster');
  B('plaster', zU0 - T, zU0, 2.15, CEIL, zD0, zD1);
  // corridor u 0.22-1.3 (INF): closed end walls
  P(W0, zU0 - T, zD0 - 0.02, zD0, 'dark');
  // ceilings: bar + hall cream, Zen black, back-of-house dark
  B('ceil', hW, W1, CEIL, CEIL + 0.05, F0, zD0); B('ceil', hW, W1, CEIL, CEIL + 0.05, zD0, F1); B('ceil', xR, hW, CEIL, CEIL + 0.05, bW, zD0);
  B('oak', xR, hW, CEIL - 0.02, CEIL, F0, bW); for (let u = xR + 0.15; u < hW; u += 0.15) B('beam', u - 0.006, u + 0.006, CEIL - 0.025, CEIL - 0.02, F0, bW);   // timber-plank ceiling over the counter room (t03.25 H top-left)
  B('black', zU0, hW, CEIL, CEIL + 0.05, zD0, zD1); B('dark', W0, CU0, CEIL, CEIL + 0.05, F0, zD0); B('dark', CU1, xR, CEIL, CEIL + 0.05, F0, zD0); B('dark', CU0, CU1, CEIL, CEIL + 0.05, CD1, zD0);
  B('dark', CU0, CU1, 0, CEIL, CD1 + 0.02, CD1 + 0.08); B('dark', CU0 - 0.06, CU0, 0, CEIL, F0, CD1 + 0.08);   // back-of-house faces behind the court walls (court side is the facade's) B('dark', W0, hW, CEIL, CEIL + 0.05, zD1, F1); B('dark', W0, zU0, CEIL, CEIL + 0.05, zD0, zD1);

  // ================= 2. FIXED ELEMENTS =================
  // ---- order counter: white terrazzo top 0.9 m (t03.25/t09.0 H), backlit grey-green onyx front (t03.25 H), toe LED
  const cU0 = 4.6, cU1 = 6.9, cD0 = 2.6, cD1 = 3.2;   // 2.3 m; 0.5 m passage to the left wall (t03.25 / V2 f10 H). Right end vs t02.0: see report
  // front: rough white rock-faced stone with a lit plinth slot (V2 f09/f10 H; V1 t03.25 reads grey-green under warm light)
  B('onyx', cU0, cU1, 0.08, 0.86, cD0, cD0 + 0.04); B('dark', cU0, cU1, 0, 0.86, cD0 + 0.04, cD1); B('onyx', cU0 - 0.04, cU0, 0.08, 0.86, cD0, cD1);
  B('terrazzo', cU0 - 0.06, cU1 + 0.03, 0.86, 0.9, cD0 - 0.06, cD1 + 0.02); B('warmled', cU0, cU1, 0.05, 0.08, cD0 - 0.01, cD0 + 0.02);
  // back: terrazzo prep counter + blue vertical tile splash + 2 floating dark shelves with LED (t09.0 H), fridge (t03.25 H)
  // seen from the counter, left -> right (V2 f13 / t03.25 / t09.0 H): plain yellow u 7.0-7.4 | white fridge u 6.25-6.9 under the shelves | green-blue tile splash +
  //   steel back counter u 3.9-6.2 | 2 long floating shelves u 3.9-7.0 | dark service doorway u 3.1-3.8
  const sh0 = 3.9, sh1 = 6.7;   // r3 layout kept: it fits t03.25 at RMS 20 px; the gate g3 'back wall faces camera' reading fits at RMS 42-98 px (see build doc)
  B('dark', sh0, sh1, 0, 0.88, bW - 0.6, bW); B('terrazzo', sh0, sh1, 0.88, 0.92, bW - 0.62, bW);
  B('tile', sh0, sh1, 0.92, 1.55, bW - 0.015, bW); for (let u = sh0 + 0.075; u < sh1; u += 0.075) B('dark', u, u + 0.006, 0.92, 1.55, bW - 0.02, bW - 0.012);
  for (const h of [1.65, 2.03]) { B('shelf', sh0, hW, h, h + 0.04, bW - 0.28, bW); B('led', sh0, hW, h - 0.006, h, bW - 0.27, bW - 0.25); }
  B('white', 6.75, hW - 0.02, 0, 1.03, bW - 0.6, bW - 0.05); B('dark', 6.77, hW - 0.04, 0.66, 0.68, bW - 0.61, bW - 0.6);   // white fridge in the corner against the wall u 7.4 (t03.25 point fit; V2 f13 H, M)
  B('white', hW - 0.012, hW, 1.15, 1.27, 2.05, 2.13);   // light switch plate on the wall u 7.4 just behind the side doorway (t03.25, V2 f10 H)
  for (let i = 0; i < 7; i++) { const u = sh0 + 0.2 + i * 0.38; CY('ceramic', u, 1.64 + 0.07, bW - 0.14, 0.07, 0.12, 10, 0.08); if (i % 2 === 0) CY('ceramic', u + 0.18, 2.09 + 0.09, bW - 0.14, 0.07, 0.17, 10, 0.05); }
  // ---- washi lattice light box over the WHOLE counter room (V2 f09/f10 H): 13 x 13 cells of 0.30 m (t03.25: fine cells), dark frame, glowing paper
  const lU0 = xR + 0.18, lD0 = F0 + 0.15, NCu = 13, NCd = 13, cs = 0.30, lU1 = lU0 + NCu * cs, lD1 = lD0 + NCd * cs, lH = CEIL - 0.35;   // dropped box 0.35 (gate g3)
  // a hung light box (t03.25 H): glowing paper bottom + glowing paper sides 0.3 m, thin dark lattice 0.03 on all faces
  const lt = 0.015, bxH = 0.3;
  B('washi', lU0, lU1, lH + 0.02, lH + 0.03, lD0, lD1);
  for (let i = 0; i <= NCu; i++) { const u = lU0 + i * cs; B('beam', u - lt, u + lt, lH, lH + 0.04, lD0, lD1); for (const d of [lD0, lD1]) B('beam', u - lt, u + lt, lH, lH + bxH, d - 0.02, d + 0.02); }
  for (let j = 0; j <= NCd; j++) { const d = lD0 + j * cs; B('beam', lU0, lU1, lH, lH + 0.04, d - lt, d + lt); for (const u of [lU0, lU1]) B('beam', u - 0.02, u + 0.02, lH, lH + bxH, d - lt, d + lt); }
  for (const d of [lD0, lD1]) { B('washi', lU0, lU1, lH, lH + bxH, d - 0.005, d + 0.005); B('beam', lU0 - 0.02, lU1 + 0.02, lH + bxH - 0.03, lH + bxH, d - 0.02, d + 0.02); }
  for (const u of [lU0, lU1]) { B('washi', u - 0.005, u + 0.005, lH, lH + bxH, lD0, lD1); B('beam', u - 0.02, u + 0.02, lH + bxH - 0.03, lH + bxH, lD0, lD1); }
  B('ceil', lU0, lU1, lH + bxH, CEIL, lD0, lD0 + 0.01);

  // ---- cubby display niche (t03.5 H): 2 glass leaves x 3 columns x 4 rows of lit cells over a dark base cabinet 0.85 m; dark-brown wall
  { const u0 = hW + T, d0 = 2.25, d1 = 4.55, h0 = 0.9, h1 = 2.35, dep = 0.32, nc = 6, nr = 4, fr = 0.04;
    B('walnut', u0, u0 + 0.45, 0, h0, d0, d1);                                   // base cabinet (doors)
    for (let i = 1; i < 4; i++) B('dark', u0 + 0.45, u0 + 0.452, 0.05, h0 - 0.05, d0 + i * (d1 - d0) / 4 - 0.004, d0 + i * (d1 - d0) / 4 + 0.004);
    B('dark', u0, u0 + dep, h0, h1, d0, d1 + 0.0); B('cubby', u0 + 0.005, u0 + 0.012, h0 + fr, h1 - fr, d0 + fr, d1 - fr);   // lit back
    const cw = (d1 - d0 - 2 * fr) / nc, ch = (h1 - h0 - 2 * fr) / nr;
    for (let i = 1; i < nc; i++) B(i === 3 ? 'black' : 'cubby', u0, u0 + dep, h0 + fr, h1 - fr, d0 + fr + i * cw - 0.012, d0 + fr + i * cw + 0.012);   // grey-lit fins
    for (let j = 0; j <= nr; j++) { const h = h0 + fr + j * ch; B('cubby', u0, u0 + dep, h - 0.012, h + 0.012, d0 + fr, d1 - fr); B('led', u0 + 0.02, u0 + dep - 0.02, h - 0.016, h - 0.012, d0 + fr, d1 - fr); }
    for (const d of [d0, d1 - fr, (d0 + d1) / 2 - fr / 2]) B('black', u0, u0 + dep + 0.02, h0, h1, d, d + fr);
    B('black', u0, u0 + dep + 0.02, h0, h0 + fr, d0, d1); B('black', u0, u0 + dep + 0.02, h1 - fr, h1, d0, d1);
    B('glass', u0 + dep + 0.005, u0 + dep + 0.01, h0, h1, d0, d1);
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) CY('ceramic', u0 + dep / 2, h0 + fr + j * ch + 0.06, d0 + fr + (i + 0.5) * cw, 0.055, 0.09, 10, 0.075);   // chawan
    // low oak cabinet + floating oak shelf + vase against the FRONT wall of the hall front, right of the window (t04.5 / V2 f08 H; position M)
    B('oak', hW + T + 0.05, 9.0, 0, 0.75, F0, F0 + 0.45); B('oak', hW + T + 0.05, 9.0, 0.75, 0.79, F0, F0 + 0.47);
    B('oak', hW + T + 0.15, 8.9, 1.35, 1.39, F0, F0 + 0.24); CY('ceramic', 8.7, 0.79 + 0.18, F0 + 0.25, 0.11, 0.36, 12, 0.07); }

  // ---- dining hall ceiling: dark-timber beam grid on cream (t05.5/t15.0 H): main beams 0.25 x 0.30 along d at u 8.6 / 10.3, cross beams every ~2.1 m
  const hU0 = hW + T, hU1 = W1;
  for (const u of [hU0 + 0.1, 9.25, 10.85]) B('beam', u - 0.12, u + 0.12, CEIL - 0.3, CEIL, F0, F1);
  for (let d = 2.75; d < F1; d += 2.3) B('beam', hU0, hU1, CEIL - 0.24, CEIL, d - 0.1, d + 0.1);
  for (const d of [F0 + 0.05]) { B('beam', W0, CU0, CEIL - 0.24, CEIL, d, d + 0.18); B('beam', CU1, hU1, CEIL - 0.24, CEIL, d, d + 0.18); }
  // oak coffers over the cubby niche (t03.5 H: light-oak planks between dark beams, track rail + spots)
  B('oak', hU0, 9.13, CEIL - 0.02, CEIL, 2.15, 4.65);
  B('black', 8.4, 8.44, CEIL - 0.06, CEIL - 0.02, 2.2, 4.6); for (const d of [2.6, 3.6, 4.4]) { CY('black', 8.32, CEIL - 0.17, d, 0.035, 0.14, 10); CY('warmled', 8.29, CEIL - 0.245, d, 0.028, 0.012, 10); }
  // square paper lanterns 1.0 x 1.0 x 0.35 hung flush between the beams: 2 rows along d (back-projected from t05.5: row A u ~10.1, row B u ~8.3)
  const LANTERNS = ctx.lanterns || [[9.25, 4.28], [8.08, 4.97], [10.13, 5.74], [10.94, 6.87], [10.1, 1.6], [8.3, 1.6]];   // first 4: back-projected from t05.5 (solved camera, h 2.8; M); d 1.6 pair over the window strip INF; 5th t05.5 lantern would sit beyond the lot (logged)
  for (const [cu, d] of LANTERNS) { const h0 = CEIL - 0.68, LS = 0.38;   // 0.76 m, hung 0.3 m lower on 4 rods (gate g3: near lantern 25 % too big, 0.3 m too high)
    B('lantern', cu - (LS - 0.02), cu + (LS - 0.02), h0 + 0.02, h0 + 0.33, d - (LS - 0.02), d + (LS - 0.02));
    for (const s of [-1, 0, 1]) { B('beam', cu + s * (LS - 0.01) - 0.025, cu + s * (LS - 0.01) + 0.025, h0, h0 + 0.05, d - LS, d + LS); B('beam', cu - LS, cu + LS, h0, h0 + 0.05, d + s * (LS - 0.01) - 0.025, d + s * (LS - 0.01) + 0.025);
      B('beam', cu - LS, cu + LS, h0 + 0.3, h0 + 0.34, d + s * (LS - 0.01) - 0.02, d + s * (LS - 0.01) + 0.02); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) B('beam', cu + a * (LS - 0.01) - 0.025, cu + a * (LS - 0.01) + 0.025, h0, h0 + 0.34, d + b * (LS - 0.01) - 0.025, d + b * (LS - 0.01) + 0.025);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B('black', cu + a * 0.25 - 0.006, cu + a * 0.25 + 0.006, h0 + 0.34, CEIL, d + b * 0.25 - 0.006, d + b * 0.25 + 0.006); }   // hanging rods
  // round downlights (t05.5 / t15.0 H)
  for (const [u, d] of [[8.4, 6.2], [8.4, 8.3], [11.1, 3.0], [11.1, 6.2], [11.1, 8.6], [8.4, 1.1], [10.4, 1.1]]) CY('warmled', u, CEIL - 0.005, d, 0.07, 0.01, 12);
  // window-seat strip: linear LED strips in the ceiling (threads img1 H)
  for (const d of [0.7, 1.3]) B('led', 8.4, W1 - 0.1, CEIL - 0.31, CEIL - 0.3, d - 0.02, d + 0.02);
  // dark square posts 0.3 m (t05.5 H): one at the stair corner, one at the cubby/hall corner (INF)
  B('walnut', 8.9, 9.2, 0, CEIL, 6.45, 6.75);   // t05.5: post in front of the stair half-wall start, hall side

  // ---- navy velvet banquette on the left wall u 11.48 (t15.0/t16.0 H): seat 0.45, back to 0.9, LED wash on the wall above
  { const bd0 = 2.4, bd1 = 8.6, u1 = W1, u0 = u1 - 0.58;
    B('dark', u0, u1, 0, 0.12, bd0, bd1); B('navy', u0, u1 - 0.12, 0.12, 0.45, bd0, bd1); B('navy', u1 - 0.16, u1, 0.42, 0.9, bd0, bd1);
    for (let d = bd0 + 0.75; d < bd1 - 0.1; d += 0.75) B('dark', u0 + 0.02, u1, 0.44, 0.9, d - 0.008, d + 0.008);   // cushion seams
    B('led', u1 - 0.12, u1 - 0.1, 0.9, 0.93, bd0, bd1); B('warmled', u1 - 0.003, u1, 0.93, 1.45, bd0, bd1);   // wash line + lit band on the wall
    B('walnut', u1 - 0.03, u1, 1.55, 2.45, 4.85, 5.75);   // plain panel in place of the knot emblem (logo not copied)
    // tables 0.7 x 0.6 (t15.0 H) against the banquette + loose chairs
    for (const d of [3.05, 4.4, 5.75, 7.1]) { table(u0 - 0.36, d, 0.6, 0.7); chair(u0 - 1.0, d, +1); }
    // second row (t05.5 H: middle row of tables with navy-seat chairs both sides)
    for (const d of [3.9, 5.6]) { table(8.75, d, 0.7, 0.7); chair(8.05, d, +1); chair(9.45, d, -1); } }
  function table(cu, cd, su, sd, h = 0.74) { B('walnut', cu - su / 2, cu + su / 2, h - 0.035, h, cd - sd / 2, cd + sd / 2); B('dark', cu - 0.05, cu + 0.05, 0, h - 0.035, cd - 0.05, cd + 0.05); B('dark', cu - 0.25, cu + 0.25, 0, 0.03, cd - 0.25, cd + 0.25); }
  function chair(cu, cd, face) { // navy-seat dark-frame chair; face = +1 -> sitter faces +u
    for (const a of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) B('dark', cu + a - 0.02, cu + a + 0.02, 0, 0.45, cd + b - 0.02, cd + b + 0.02);
    B('chairNavy', cu - 0.22, cu + 0.22, 0.42, 0.48, cd - 0.22, cd + 0.22);
    const bu = cu - face * 0.21; B('dark', bu - 0.02, bu + 0.02, 0.45, 0.88, cd - 0.22, cd - 0.18); B('dark', bu - 0.02, bu + 0.02, 0.45, 0.88, cd + 0.18, cd + 0.22);
    B('chairNavy', bu - 0.025, bu + 0.025, 0.62, 0.84, cd - 0.2, cd + 0.2); }
  // window bar stools (threads img1, INF count)
  for (const u of [9.85, 10.5, 11.1]) { CY('dark', u, 0.33, 0.95, 0.025, 0.66, 8); CY('chairNavy', u, 0.68, 0.95, 0.17, 0.05, 14); }

  // ---- STAIR (t05.5 H): back-right of the hall, quarter winder at the bottom, straight flight rising +d along the wall u 7.4, width 1.0,
  //      dark treads + dark-brown nosings, white half-height stringer wall ~1.0 m with a dark cap, slim honey post to the ceiling.
  const sU0 = hW + T, sU1 = sU0 + 1.0, sD0 = 7.75, rise = 0.179, go = 0.23, nStr = 15, wSt = 4;   // 4 winders + 15 straight = 19 risers -> 3.4 m
  { // winder square d sD0-1.0 .. sD0 : 4 steps turning from +u-facing approach to +d
    const wd0 = sD0 - 1.0;
    for (let i = 0; i < wSt; i++) { const h = (i + 1) * rise, a0 = i * Math.PI / 2 / wSt;
      const ww = 1.0; B('walnut', sU0 + i * 0.25, sU1, 0, h - 0.03, wd0, sD0); B('oak', sU0 + i * 0.25, sU1, h - 0.03, h, wd0, sD0); void a0; void ww; }   // bottom steps rise toward +u (t05.5 H: they climb to the left)
    for (let i = 0; i < nStr; i++) { const h = (wSt + i + 1) * rise, d0 = sD0 + i * go; if (d0 + go > F1 + 0.01) break;
      B('walnut', sU0, sU1, h - rise, h - 0.03, d0, d0 + go); B('oak', sU0, sU1, h - 0.03, h, d0 - 0.03, d0 + go); }
    B('cream', sU0, sU1 + 0.14, 2.05, CEIL, sD0 - 1.0, sD0 - 0.9);   // soffit wall over the stair start (t05.5 H, gate g3)
    B('cream', sU0, sU1, wSt * rise, CEIL, sD0, sD0 + 0.06);   // enclosure behind the bottom steps: the flight is hidden (t05.5 H); upper floor not built, so the stair is visual only (INF)
    // white half-height stringer wall on the hall side, following the pitch (blocks per step) + dark cap
    for (let i = -wSt; i < nStr; i++) { const d0 = sD0 + i * go, hTop = d0 >= sD0 + 0.36 ? CEIL : Math.max(1.0, (wSt + i + 1) * rise + 0.95);   // full-height side wall beyond the honey post (t05.5 H, gate g3)
      if (i < 0) continue; if (d0 + go > F1 + 0.01) break;
      B(hTop >= CEIL ? 'cream' : 'white', sU1, sU1 + 0.12, 0, hTop, d0, d0 + go); if (hTop < CEIL) B('beam', sU1 - 0.01, sU1 + 0.13, hTop, hTop + 0.05, d0, d0 + go); }
    B('white', sU1, sU1 + 0.12, 0, 1.0, sD0 - 1.0, sD0); B('beam', sU1 - 0.01, sU1 + 0.13, 1.0, 1.05, sD0 - 1.0, sD0);
    B('honey', sU1 + 0.02, sU1 + 0.08, 1.05, CEIL, sD0 + 0.3, sD0 + 0.36);   // slim honey post (t05.5 H)
    B('dark', sU1 - 0.02, sU1 + 0.14, 0, 0.12, sD0 - 1.0, F1);   // dark skirting (t05.5)
    // stairwell: ceiling opening over the flight is closed by a dark void box (upper floor NOT SEEN, INF)
    B('dark', sU0, sU1 + 0.14, CEIL + 0.05, CEIL + 2.4, sD0 + 2.0, F1); }

  // ---- noren doorway hall -> Zen room (t05.5 H): 1.2 x 2.2, dark timber frame, lintel shelf, plain navy noren (logo not copied)
  noren(hW + T + 0.005, NR0, NR1, +1, NRH);   // gate g3: 0.5 m toward the front, lintel 0.3 lower than r3
  function noren(uFace, d0, d1, s, H = 2.2) {   // on a wall plane u = uFace, s = which side faces the viewer
    B('beam', uFace - 0.08, uFace + 0.08, 0, H, d0 - 0.08, d0); B('beam', uFace - 0.08, uFace + 0.08, 0, H, d1, d1 + 0.08);
    B('beam', uFace - 0.08, uFace + 0.08, H, H + 0.12, d0 - 0.08, d1 + 0.08); B('beam', uFace - 0.02, uFace + s * 0.22, H + 0.12, H + 0.17, d0 - 0.2, d1 + 0.2);   // lintel shelf
    const nW = (d1 - d0) / 2; for (let k = 0; k < 2; k++) R('noren', uFace + s * 0.04, H - 0.75, d0 + nW * (k + 0.5), 0.012, 1.45, nW - 0.03);
    B('dark', uFace - 0.03, uFace + 0.03, H - 0.02, H + 0.01, d0, d1); }

  // ---- ZEN ROOM (t06.5 / t07.0 / t07.5 H) -----------------------------------------------------------
  const pH = 0.38, pa0 = zD0 + 1.3, pa1 = zD1 - 0.93,   // shōji-side platform 1.3, path 1.25, far platform 0.93 (t06.5 + t07.0 camera fits)
  pc = (pa0 + pa1) / 2;
  // gravel path + LED toe line under the platform edges (t07.0 H)
  B('gravel', zU0, zU1, 0, 0.04, pa0, pa1);
  for (let i = 0; i < 90; i++) { const r1 = hash(i * 7.1), r2 = hash(i * 3.3 + 1); SPH('gravel', zU0 + 0.1 + r1 * (zU1 - zU0 - 0.2), 0.04, pa0 + 0.05 + r2 * (pa1 - pa0 - 0.1), 0.035, 0.6); }
  // planted strip just +d of the path centre with LOW plants (t06.5: strip mid-path, gravel both sides); flat slabs on both sides of it (t07.0: -d side, t06.5: +d side)
  const pd = (u) => 6.55 + (u - zU0) / (zU1 - zU0) * 0.55;   // planted-strip centre line (diagonal)
  for (let i = 0, u = zU0 + 0.45; u < zU1 - 0.3; u += 0.62, i++) R('slab', u, 0.06, pd(u) + (i % 3 === 2 ? 0.4 : -0.42), 0.45, 0.05, 0.38, 0, 0.3 * (hash(i) - 0.5));
  // planted strip runs DIAGONALLY (t06.5: centred between the 2 end noren at u 1.3; t07.0/t07.5: on the +d side next to the hall noren): low leafy clumps, not spheres
  for (let i = 0, u = zU0 + 0.3; u < zU1 - 0.2; u += 0.3, i++) { const r = hash(i + 50), r2 = hash(i * 1.7 + 3), d = pd(u) + (r2 - 0.5) * 0.18;
    for (let k = 0; k < 4; k++) { const a = hash(i * 4 + k), b = hash(i * 4 + k + 0.5); SPH(k % 2 ? 'leaf' : 'leaf2', u + (a - 0.5) * 0.24, 0.05 + b * 0.08, d + (b - 0.5) * 0.22, 0.07 + a * 0.05, 0.55 + b * 0.35); }
    if (i % 4 === 1) SPH('slab', u + 0.1, 0.06, d + 0.12, 0.1, 0.6);   // round river stones (t07.0 H)
    if (i % 5 === 2) for (let k = 0; k < 5; k++) R('leaf', u + (hash(i + k) - 0.5) * 0.1, 0.18, d, 0.02, 0.32, 0.1, 0, 0, (k - 2) * 0.35); }   // spiky leaves
  SPH('leaf', zU0 + 0.9, 0.5, pd(zU0 + 0.9), 0.13, 2.6); SPH('leaf2', zU1 - 2.3, 0.4, pd(zU1 - 2.3), 0.11, 2.4);   // taller monstera / pine (t06.5 H)
  for (const [d0, d1, side] of [[zD0, pa0, -1], [pa1, zD1, 1]]) {
    B('honey', zU0, zU1, 0, pH, d0, d1); B('dark', zU0, zU1, 0, 0.06, side < 0 ? d1 - 0.04 : d0, side < 0 ? d1 + 0.02 : d0 + 0.04);
    B('warmled', zU0, zU1, 0.02, 0.05, side < 0 ? d1 + 0.02 : d0 - 0.025, side < 0 ? d1 + 0.025 : d0 - 0.02);
    // zaisu (legless chairs) + low tables (t07.0 H): 3 sets per side
    for (const u of [zU0 + 1.0, zU0 + 2.9, zU0 + 4.8]) { const tc = (d0 + d1) / 2;
      B('walnut', u - 0.3, u + 0.3, pH + 0.28, pH + 0.33, tc - 0.32, tc + 0.32); for (const a of [-1, 1]) B('walnut', u + a * 0.26 - 0.03, u + a * 0.26 + 0.03, pH, pH + 0.28, tc - 0.3, tc + 0.3);
      for (const a of [-1, 1]) { const cu = u + a * 0.62; B('navy', cu - 0.24, cu + 0.24, pH, pH + 0.09, tc - 0.24, tc + 0.24); const bu = cu + a * 0.22;
        for (const s of [-1, 1]) B('walnut', bu - 0.02, bu + 0.02, pH + 0.05, pH + 0.5, tc + s * 0.2 - 0.02, tc + s * 0.2 + 0.02);   // zaisu back: open dark frame (t07.0 H)
        B('walnut', bu - 0.02, bu + 0.02, pH + 0.44, pH + 0.5, tc - 0.22, tc + 0.22); B('walnut', bu - 0.015, bu + 0.015, pH + 0.25, pH + 0.29, tc - 0.2, tc + 0.2); } } }
  // shōji wall on the d 4.8 side (t07.0 H): lit paper behind a dark lattice of ~0.3 x 0.3 m panes, from the platform to 2.2 m
  { const d = zD0 + 0.005, h0 = pH + 0.1, h1 = 2.2;
    B('shoji', zU0 + 0.1, zU1 - 0.1, h0, h1, zD0, zD0 + 0.01);
    for (let u = zU0 + 0.1; u <= zU1 - 0.09; u += 0.3) B('walnut', u - 0.012, u + 0.012, h0, h1, d, d + 0.025);
    for (let h = h0 + 0.3; h <= h1 + 0.01; h += 0.27) B('walnut', zU0 + 0.1, zU1 - 0.1, h - 0.012, h + 0.012, d, d + 0.025);
    B('walnut', zU0, zU1, pH, h0 + 0.3, zD0, zD0 + 0.03);   // solid dark wainscot under the panes (t07.0 H)
    for (let u = zU0 + 0.1; u <= zU1; u += 1.8) B('beam', u - 0.05, u + 0.05, pH, CEIL, d, d + 0.08); }
  // slat screens on the +d side (t06.5 H): dark vertical slats on the platform edge + dark wall behind
  B('dark', zU0, zU1, pH, CEIL, zD1 - 0.02, zD1);
  for (const u0 of [zU0 + 1.95, zU0 + 3.85]) for (let d = pa1 + 0.1; d < zD1 - 0.05; d += 0.11) B('beam', u0 - 0.02, u0 + 0.02, pH, 2.15, d - 0.018, d + 0.018);
  // indoor kawara eaves both sides (t06.5/t07.0 H): from the wall at 2.6 m down to 2.25 m at the platform edge, on timber brackets + posts
  for (const side of [-1, 1]) { const dw = side < 0 ? zD0 : zD1, de = side < 0 ? pa0 + 0.15 : pa1 - 0.15, hw = 2.6, he = 2.25, run = Math.abs(de - dw), ang = Math.atan2(hw - he, run);
    const cd = (dw + de) / 2, chh = (hw + he) / 2, len = Math.hypot(run, hw - he);
    R('kawara', (zU0 + zU1) / 2, chh, cd, zU1 - zU0, 0.04, len, side < 0 ? -ang : ang);
    for (let u = zU0 + 0.08; u < zU1; u += 0.16) R('kawara', u, chh + 0.04, cd, 0.07, 0.05, len, side < 0 ? -ang : ang);   // round-tile rolls
    R('kawara', (zU0 + zU1) / 2, he - 0.02, de, zU1 - zU0, 0.07, 0.1);   // eave tile line
    B('beam', zU0, zU1, he - 0.2, he - 0.06, de - 0.06, de + 0.06);                                  // eave beam
    for (const u of [zU0 + 0.05, zU0 + 3.0, zU1 - 0.05]) { B('beam', u - 0.06, u + 0.06, pH, he - 0.06, de - 0.06, de + 0.06);   // posts on the platform edge
      R('beam', u, he - 0.25, (de + dw) / 2, 0.08, 0.1, Math.abs(de - dw), 0); } }
  // far end u 1.3 (t06.5 H): white centre panel with a raised ledge between 2 noren doorways (to the corridor, INF)
  B('plaster', zU0, zU0 + 0.25, 0, 0.45, pa0, pa1); B('honey', zU0, zU0 + 0.3, 0.45, 0.5, pa0, pa1);
  noren(zU0 + 0.005, zD0 + 0.2, zD0 + 1.25, +1); noren(zU0 + 0.005, zD1 - 1.25, zD1 - 0.2, +1);
  // Zen ceiling: black with track rails + black spots (t06.5 H)
  for (const d of [pa0 + 0.2, pa1 - 0.2]) { B('black', zU0 + 0.2, zU1 - 0.2, CEIL - 0.05, CEIL, d - 0.02, d + 0.02);
    for (let u = zU0 + 0.8; u < zU1; u += 1.5) { CY('black', u, CEIL - 0.15, d, 0.035, 0.14, 10); CY('warmled', u, CEIL - 0.225, d, 0.028, 0.01, 10); } }
  // far end of the hall (coordinator decision 17/12, INFERRED inside lot 67): transverse wall at d FW (back-projected from t05.5: shōji column seen face-on at ~u 11.3, d 9.1),
  // carrying a face-on shōji column + a shallow bay with the far window and a small table. Behind it: back-of-house. (Whether the hall continues into lot 65 is open: owner.)
  { const FW = 9.15, bU0 = 9.05, bU1 = 10.65, bD = 0.6, u0 = sU1 + 0.14;
    P(u0, bU0, FW, FW + T, 'cream'); P(bU1, W1, FW, FW + T, 'cream'); B('cream', bU0, bU1, 2.5, CEIL, FW, FW + T);
    B('cream', bU0 - 0.06, bU0, 0, 2.5, FW, FW + bD); B('cream', bU1, bU1 + 0.06, 0, 2.5, FW, FW + bD); B('cream', bU0, bU1, 0, 2.5, FW + bD, FW + bD + 0.06);
    B('glass', bU0 + 0.25, bU1 - 0.25, 0.9, 2.2, FW + bD - 0.01, FW + bD); B('cubby', bU0 + 0.25, bU1 - 0.25, 0.9, 2.2, FW + bD - 0.005, FW + bD - 0.001);
    B('beam', bU0 + 0.2, bU1 - 0.2, 0.86, 0.9, FW + bD - 0.04, FW + bD); B('beam', bU0 + 0.2, bU1 - 0.2, 2.2, 2.24, FW + bD - 0.04, FW + bD);
    table((bU0 + bU1) / 2, FW + 0.25, 0.6, 0.45); chair((bU0 + bU1) / 2 - 0.5, FW - 0.25, +1);
    const sc0 = 10.85, sc1 = 11.4;
    B('shoji', sc0, sc1, 0.4, 2.55, FW - 0.06, FW); for (let h = 0.4; h <= 2.56; h += 0.27) B('beam', sc0, sc1, h - 0.012, h + 0.012, FW - 0.08, FW - 0.05);
    for (const u of [sc0, (sc0 + sc1) / 2, sc1]) B('beam', u - 0.012, u + 0.012, 0.4, 2.55, FW - 0.08, FW - 0.05); }

  // ================= build meshes =================
  for (const k of Object.keys(G)) { if (!G[k].length) continue;
    const geo = mergeGeometries(G[k].map(g => g.index ? g.toNonIndexed() : g), false); G[k].forEach(g => g.dispose());
    const m = new THREE.Mesh(geo, M[k]); m.name = 'miyaenInt:' + k; m.receiveShadow = !M[k].transparent; m.castShadow = false; grp.add(m); }
  // world placement: local (u, h, d) -> world; basis (e.d, up, -e.n) is right-handed
  const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(e.dx, 0, e.dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-e.nx, 0, -e.nz));
  m4.setPosition(e.ax, floor0, e.az); m4.decompose(grp.position, grp.quaternion, grp.scale);
  // night: the room lights are on in both (open shop), a little brighter after dusk
  grp.userData.setNight = (n) => { for (const k in M) if (M[k].userData.base > 0.5) M[k].emissiveIntensity = M[k].userData.base * (1 + 0.25 * n); };
  if (ctx.getNight) { const first = grp.children.find(c => c.name === 'miyaenInt:washi'); if (first) first.onBeforeRender = () => grp.userData.setNight(ctx.getNight()); }

  // ================= colliders (walls + walkable floors) =================
  const Wp = (u, d) => [e.ax + e.dx * u - e.nx * d, e.az + e.dz * u - e.nz * d];
  const walls = [], y0 = floor0 - 0.2, y1 = floor0 + CEIL, FR = ctx.front != null ? ctx.front : MIY.F;   // FR: a3 street front plane (MIY.F)
  const wl = (u0, d0, u1, d1, h1 = y1) => { const a = Wp(u0, d0), b = Wp(u1, d1); walls.push([a[0], a[1], b[0], b[1], y0, h1]); };
  wl(W0, F0, CU0, F0); wl(CU1, F0, dU0, F0); wl(CU0, -0.3, CU0, CD1); wl(CU0, CD1, CU1, CD1); wl(dU1, F0, W1, F0);   // court: open to the arch only (u CU1 side = wall xR) wl(dU0, -FR, dU0, F0, floor0 + dH); wl(dU1, -FR, dU1, F0, floor0 + dH); wl(W1, F0, W1, F1); wl(W1, F1, W0, F1); wl(W0, F1, W0, F0);   // incl. recess linings
  wl(xR, F0, xR, bW); wl(xR, bW, 3.1, bW); wl(3.8, bW, hW, bW); wl(hW, F0, hW, SD0); wl(hW, SD1, hW, NR0); wl(hW, NR1, hW, F1);
  wl(W0, zD1, hW, zD1); wl(zU0, zD0, zU0, zD0 + 0.2); wl(zU0, zD0 + 1.25, zU0, zD1 - 1.25); wl(zU0, zD1 - 0.2, zU0, zD1);
  wl(cU0, cD0, cU1, cD0); wl(cU0, cD0, cU0, cD1); wl(sU1 + 0.06, sD0 - 1.0, sU1 + 0.06, F1); wl(sU0, sD0, sU1, sD0); wl(sU1 + 0.14, 9.15, W1, 9.15);   // counter, stair side wall, far transverse wall
  const floorAt = (u, d) => {   // walkable height above floor0 (null outside the lot)
    if (u < W0 - 0.05 || u > W1 + 0.05 || d < -FR - 0.05 || d > F1) return null;
    if (u >= CU0 && u <= CU1 && d >= -0.3 && d <= CD1) return 0.35;   // facade a4 court floor +0.35
    if (u >= 2.2 && u <= 3.8 && d >= -FR && d < -0.3) return 0.1 + 0.25 * (d + FR) / (FR - 0.3);   // arch reveal: 2 steps up to the court, walked as a ramp
    if (d < F0) {   // street strip (facade a3 front plane at o +FR): recess threshold +0.15 (miyaenFacade 'threshold step 0.15'), door sill +0.05, rest +0.1 (pavement +0.05..0.15, walk test 17/12)
      if (u >= dU0 && u <= dU1) return d < 0 ? 0.15 : 0.05;
      return 0.1; }
    if (u >= zU0 && u <= zU1 && d >= zD0 && d <= zD1 && (d < pa0 || d > pa1)) return pH;               // Zen platforms
    if (u >= sU0 && u <= sU1 && d >= sD0 - 1.0) { const t = d < sD0 ? Math.min(wSt, Math.floor((u - sU0) / 0.25) + 1) : wSt + Math.floor((d - sD0) / go) + 1; return Math.min(3.4, t * rise); }
    return 0; };
  const pts = [[W0, -FR - 0.05], [W1, -FR - 0.05], [W1, F1], [W0, F1]].map(([u, d]) => Wp(u, d)), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const toL = (x, z) => { const rx = x - e.ax, rz = z - e.az; return [rx * e.dx + rz * e.dz, -(rx * e.nx + rz * e.nz)]; };
  const vol = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), tag: 'miyaen:interior',
    fn: (x, z) => { const [u, d] = toL(x, z), h = floorAt(u, d); return h == null ? null : floor0 + h; } };
  grp.userData.colliders = { walls, volume: vol, footprintId: 1304439931 };
  if (ctx.phys) registerPhys(ctx.phys, walls, vol);
  grp.userData.plan = { W0, W1, F0, F1, door: [dU0, dU1], counter: [cU0, cU1, cD0, cD1], lattice: [lU0, lU1, lD0, lD1], zen: [zU0, zU1, zD0, zD1], stair: [sU0, sU1, sD0 - 1, F1], hall: [hU0, hU1, 2.1, F1], depth: D };
  grp.userData.local = (u, h, d) => new THREE.Vector3(u, h, d).applyMatrix4(m4);   // for poses / bookmarks
  return grp;
}

function hash(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function lotDepth(xs, e) { if (!xs || !xs.length) return null; let mx = 0;
  for (let i = 0; i < xs.length / 2; i++) { const o = (xs[i * 2] - e.ax) * e.nx + (xs[i * 2 + 1] - e.az) * e.nz; mx = Math.max(mx, -o); } return mx > 4 ? mx : null; }
function registerPhys(phys, walls, vol) {   // idempotent: drop what the previous build registered
  if (_reg) { const old = new Set(_reg.walls); phys.walls = phys.walls.filter(w => !old.has(w));
    for (const [k, a] of phys.wallHash) { const f = a.filter(w => !old.has(w)); if (f.length) phys.wallHash.set(k, f); else phys.wallHash.delete(k); }
    phys.volumes = phys.volumes.filter(v => v !== _reg.vol); }
  const before = phys.walls.length; for (const w of walls) phys.addWall(...w);
  _reg = { walls: phys.walls.slice(before), vol: phys.addVolume(vol) };
}
