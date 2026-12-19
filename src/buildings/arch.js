import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { StreetBands, PLOT_ROADS } from './archStreet.js';
import { CATEGORIES, VENUES, BASEMENT_NAMES, FORK_HOUSE, BREAKFAST, TBH_ROADS, TBH_POINTS, CORNER_BAR, MURAL_LANE, PROP_DEFAULTS, LOTS, LASAY } from './tcdData.js';
import { rubbleTextures, RUBBLE_TILE_M } from './rubbleTex.js';
import { archWet } from './archWet.js';
import { BOOKMARKS } from '../core/bookmarks.js';
import { miyaenGF, miyaenUp } from './miyaenFacade.js';
import { buildLasayInterior } from './lasayInterior.js';   // ARCH-TRAMMEN g19: LaSay GF interior (walkIn)
import { buildNobarProps } from './nobarProps.js';   // fork-house terrace props (module name predates the owner's TRẠM MEN confirmation; kept)
import { NEIGH } from './tcdNeighbours.js';   // per-OSM-id neighbour overrides (ARCH-MIYAEN owns that file): NEIGH[id](T, st, e, sp, edges) === true skips the generic build
// ARCH-TRAMMEN neighbour overrides (see _building): N-F1 = the lit 1-storey shop row across TBH, right of the fork house in the
// owner night photo (grid x 675-817); the 2-storey with a sign beyond it (15840000065) already matches
const TM_NB = {
  15840000048: { floors: 1 }, 15840000049: { floors: 1 },
  990000038: { wall: [0.93, 0.92, 0.9] },   // g21 Y1: the 5-storey infill behind OTR / No. 71 (hit at s 209-210.6, d 15) read YELLOW; ref drk_day_right = white
  15840001025: { wall: [0.93, 0.91, 0.86] },   // g51: drk_day_right right neighbour white/cream (was red)
  990000051: { floors: 1, nosign: true },   // g48: auto lot left of TRAM MEN in trammen_night (fictional 'May Lanh Pub' on 4 storeys) -> 1 storey, no sign, so MIYAEN's gold letters show
  'tcd:an_nhan': { dark: true },   // N-F3 / An Nhàn: white walls, dark grey at night with about 1/4 of the windows lit
};
// owner-photo poses (tcd-stageC r9), registered here so bookmarks.js (another owner) stays untouched; QA.gridSbs reads `ref`
{ const bm = (x, z, tx, tz, pitch, fov, eye, hour, ref, label) => ({ label, x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch, fov, eye, hour, weather: 'clear', ref, look: false });
  const O = 'references/21_truong_cong_dinh/owner/';
  Object.assign(BOOKMARKS, {
    miyaen_67: bm(-286.71, -204.53, -292.64, -199.72, 0.37, 70, 1.5, 10, O + 'OWNER_miyaen_day.png', 'No. 67 MIYAEN, owner day photo (portrait photo: grid compare is approximate)'),
    miyaen_67_dusk: { ...bm(-281.66, -202.69, -286.61, -202.03, 0.095, 61.4, 3.25, 17.2, O + 'OWNER_miyaen_dusk.png', 'No. 67 MIYAEN, owner dusk photo (a4f solve, 1 m closer: view blocked at o 11.3)'), y: 1482.47, fly: true },   // ARCH-MIYAEN a4f: camera = floor0 + eye (street across is 0.56-0.72 above floor0); fly y clamps to the ground 1482.55, so eye 3.25 gives camera 1485.80
    // LaSay (ARCH-TRAMMEN 17/12): vid_f03/f04 = TikTok 04/12/2026 panel B, seated on LaSay terrace (3.2 m deep, behind 2 table rows) looking across
    // TCĐ at MIYAEN; 7-point solve with the camera pinned on the terrace (a 24.5, o 7.6) rms 9 px (free solve 8 px), camera 1484.90 abs
    // (MIYAEN floor0 + 2.43; seated 1.2 above the terrace). Depth and FOV are near-degenerate (facade plane + one kerb point): INFERRED
    miy_lasay_f03: { ...bm(-276.28, -200.71, -281.26, -200.24, -0.214, 67.5, 2.06, 21.5, O + 'lasay_vid_f03_t01.0_panelB_terrace_to_miyaen.png', 'MIYAEN from LaSay terrace (TikTok 04/12/2026, panel B)'), y: 1482.47, fly: true },
    miy_lasay_f04: { ...bm(-276.28, -200.71, -281.26, -200.24, -0.214, 67.5, 2.06, 21.5, O + 'lasay_vid_f04_t05.5_panelB_terrace_to_miyaen.png', 'MIYAEN from LaSay terrace (TikTok 04/12/2026, panel B t5.5)'), y: 1482.47, fly: true },
    lasay_ext: bm(-284.38, -196.44, -274.85, -202.88, 0.2, 68, 1.6, 21.5, O + 'lasay_vid2_f01_t17.0_front_night_straight.png', 'LaSay 44 TCĐ front at night (LaSay TikTok 27/10/2026, hand pose)'),
    miy_y2s: { ...bm(-279.44, -202.07, -284.40, -201.41, 0.21, 59.2, 0.70, 11, O + 'OWNER_miyaen_day2_front.webp', 'No. 67 MIYAEN, owner frontal day photo (a4f point-pair solve)'), y: 1482.47, fly: true },   // ARCH-MIYAEN a4f: camera 1483.88 = floor0 + 1.41; fly y is clamped to the street plot (1483.18) here, so eye 0.70
    miy_y2: bm(-280.32, -201.91, -292.71, -200.31, 0.15, 59, 1.6, 11, O + 'OWNER_miyaen_day2_front.webp', 'No. 67 MIYAEN, owner frontal day photo (a3 fit)'),   // ARCH-MIYAEN 17/12
    miy_day2: bm(-281.4, -197.4, -292.7, -200.7, 0.13, 57, 1.5, 11, O + 'OWNER_miyaen_day2_front.webp', 'MIYAEN owner day2 frontal (HEIGHT ref)'),   // surveyor 17/12
    miy_v1_f29: bm(-286.71, -197.09, -291.30, -199.07, 0.29, 105.5, 1.52, 9.5, O + 'miyaen_vid1_f29_t26.0_facade_full_end.png', 'MIYAEN V1 t26 ultra-wide low front-left (a4f solve)'),   // ARCH-MIYAEN a4f
    miy_v1_f04: bm(-289.36, -200.82, -294.32, -200.20, 0.124, 93.2, 1.63, 9.5, O + 'miyaen_vid1_f04_t01.5_door_recess_letters_arch.png', 'MIYAEN V1 t01.5 door recess (a4f solve)'),
    miy_v1_f21: bm(-287.43, -197.34, -292.21, -198.81, 0.075, 101, 1.88, 9.5, O + 'miyaen_vid1_f21_t22.5_facade_mid_bench.png', 'MIYAEN V1 t22.5 facade mid (a4f solve)'),
    miy_v1_f22: bm(-287.56, -197.40, -292.34, -198.84, 0.084, 102.7, 1.9, 9.5, O + 'miyaen_vid1_f22_t23.0_facade_letters_close.png', 'MIYAEN V1 t23 letters close (a4f solve)'),
    // t1 (ARCH-TRAMMEN): re-fit on the true 16:9 crop (the webp has black side bars: gridSbs had squeezed the photo to 0.82 width);
    // left face 150 px, drum 240 px; pitch -0.2 puts the eave at row 0.7 like the photo (negative pitch = camera looks up here)
    fork_nobar: bm(-276.0, -177.91, -270.51, -192.94, -0.2, 60, 3.3, 21,
      O + 'OWNER_fork_house_now_night_169.jpg', 'fork house = TRẠM MEN (owner confirmed 17/12), owner night photo (pose M)') });
  BOOKMARKS.fork_trammen = BOOKMARKS.fork_nobar;   // alias; id fork_nobar kept for old links
  // TikTok 12/11/2026 (not mirrored: TRẠM MEN / BRING ON THE NIGHT read normally): the point-pair solve (a -9.3) lands inside a
  // shop across TBH, so this is a hand pose on the TBH roadside (a -2.5, o 8), wider fov. Deviation table: NOBAR_ARCH.md t21.
  BOOKMARKS.fork_tt1112 = bm(-260.83, -178.56, -267.59, -193.91, 0.25, 62, 1.6, 21, 'references/21_truong_cong_dinh/img/2026/tt20261112_trammen_42tcd_fork_house_night.jpg', 'TRẠM MEN from the TBH side, TikTok 12/11/2026 (hand pose)');
  // g19 (ARCH-TRAMMEN 18/12): owner photos OWNER_trammen_day_front / night_front_2026-12-18 (newest TRẠM MEN refs, outrank the
  // NOBAR-era fork photo). Hand poses in the fork frame (night: TBH roadside a -3.5 o 11; day: at the junction), refined in NOBAR_ARCH.md g19
  // T2: trammen_night SOLVED (gable apex, bay eave at the junction, 3 balcony rail vertices; 748x994 half), rms 10.7 px, free eye 2.1 m
  BOOKMARKS.trammen_night = bm(-261.39, -183.48, -264.53, -187.37, 0.257, 72.5, 1.21, 21,   /* g51: re-solved with MIYAEN far points (M/N letter ends), rms 26.6 px over 10 pts (the near-only solve hid MIYAEN behind the fork house) */'references/21_truong_cong_dinh/owner/OWNER_trammen_night_front_2026-12-18.png', 'TRẠM MEN 42 TCĐ, owner night photo 18/12 (hand pose)');
  // T2 (ARCH-TRAMMEN2): trammen_day SOLVED from 8 landmarks (QA.arch.tmDbg; gable apex/eave/wall top, bay apex/eaves/balcony ends), rms 8.9 px at 960x720, eye fixed
  BOOKMARKS.trammen_day = bm(-260.68, -182.65, -264.08, -186.32, 0.293, 85, 1.63, 11,   /* g51: re-solved with 8 TM landmarks + MIYAEN M/N letter ends, fov fixed 85 (free fov 104.6 blew up the near GF), rms 15.2 px at 960x720 */'references/21_truong_cong_dinh/owner/OWNER_trammen_day_front_2026-12-18.webp', 'TRẠM MEN 42 TCĐ, owner day photo 18/12 (hand pose)');
  BOOKMARKS.lasay_int_bar = bm(-274.04, -204.94, -272.56, -200.2,   /* g44: the old pose sat inside a collider and the player was pushed to (-274.04, -204.94); the bookmark now holds that real spot (1.2 m nearer made the counter 2x big) */   /* g31: aimed at the shelves / mushroom lamp (a 22, o 10.4) */ 0.05, 70, 1.15, 21, 'references/21_truong_cong_dinh/owner/OWNER_lasay_bar_counter.png', 'LaSay interior, seated on the banquette facing the bar (owner photo, hand pose a 28.3 o 12.3)');
  // MIYAEN interior poses (ARCH-MIYAEN-INT, relayed 17/12): y = floor0 after the `pave` lift (QA.arch.miyDbg.floor0 = 1482.47)
  const MI = 'references/21_truong_cong_dinh/miyaen_interior/', MY = 1482.47;
  Object.assign(BOOKMARKS, {
    // solved from point pairs by ARCH-MIYAEN-INT (relayed 17/12, 2nd set)
    miyint_t06_5: { ...bm(-299.03, -198.3, -299.58, -203.27, 0.131, 71.4, 0.66, 10, MI + 'tt_dienodalat_7582828594594909460_2025-12-12_t06.5_zen_room_gravel_path_platforms.png', 'MIYAEN-INT miyint_t06_5'), y: MY, fly: true },   // round 4
    // round 3 (ARCH-MIYAEN-INT, relayed 17/12): t05_5 / t03_25 / t07_0 re-solved, t06_5 unchanged
    miyint_t05_5: { ...bm(-294.61, -196.4, -299.6, -196.26, 0.147, 95.3, 1.1, 10, MI + 'tt_dienodalat_7582828594594909460_2025-12-12_t05.5_dining_lanterns_stair_noren_best.png', 'MIYAEN-INT miyint_t05_5'), y: MY, fly: true },
    miyint_t03_25: { ...bm(-294.9, -199.84, -297.36, -195.49, 0.127, 107.9, 1.43, 10, MI + 'tt_dienodalat_7582828594594909460_2025-12-12_t03.25_counter_wide_lattice_ceiling.png', 'MIYAEN-INT miyint_t03_25'), y: MY, fly: true },
    miyint_t07_0: { ...bm(-299.74, -203.38, -297.6, -198.86, 0.026, 85, 0.87, 10, MI + 'tt_dienodalat_7582828594594909460_2025-12-12_t07.0_zen_room_shoji_side.png', 'MIYAEN-INT miyint_t07_0'), y: MY, fly: true },
  }); }
// tcd-stageC (AGREED_LOOK_PLAN stage C, 2026-12-15): ?interior=0 = the stage-B state (sparse shop rooms, bay glow 0.08, no
// light pools) for the gate A/B; default on = dressed lit shop interiors + light pools (references/21_truong_cong_dinh/STAGEC_RESULT.md)
const INTERIOR = typeof location === 'undefined' || new URLSearchParams(location.search).get('interior') !== '0';
// A/B tunables for the stage-C night tuning (tcd-stageC): ?baykb= room glow (night x kb), ?poolk= light-pool strength factor
const _QP = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
const BAY_KB = parseFloat(_QP.get('baykb')) || 0.2, POOL_K = parseFloat(_QP.get('poolk')) || 1.5;   // tuned on vm_1215 / vm_1125 grids (0.14 / 1.0 read too dim vs 12-15, 11-25; no white blocks at 0.22 / 1.6)

// Hero-detail architecture ("tier 0"). Replaces the shader-faked extruded boxes for footprints inside
// a hero region with real geometry assembled from the Blender kit (blender/scripts/build_kit.py):
// real wall openings with reveals, framed windows/doors/shutters, balconies, cornices, plinths,
// hip/gable/flat roofs with eaves, fascia, gutters, ridge tiles, rooftop tanks, plus a street pass
// (curbs, sidewalks, poles + cable bundles, lights, parked motorbikes, signs, plants, fences).
//
// Footprints, base elevations and levels come unchanged from the geo data. What is INFERRED here:
// architectural type, facade composition, colours, roof form, details. None of it is a surveyed facade.

const KIT_URL = 'public/models/kit/dalat_kit.gltf';
const TEXDIR = 'public/models/kit/tex/';
const UP = new THREE.Vector3(0, 1, 0);
// poles moved onto positions seen in photos / video: On The Rocks 69/71 line (SURROUNDINGS.md req. 4: OWNER photo, V1 474 s)
// g22 (owner decision 18/12, DRINKERY widened to 11.70 m): everything downhill of DRINKERY moves with ON THE ROCKS by OTR-local x -3.4723 m
// = world (dx, dz) below (onTheRocks.js OTR_SHIFT, QA.landmarks.otr.frame.fx0/fz0 -> fx/fz). Applied rigidly to No. 71 / An Nhàn, MEXICAN, the fence, Y1 and the pole.
const OTR71_SH = [0.11306, -3.02021];   // g30 #1 (main): OTR_SHIFT -3.4723 -> -3.0223, same direction, 0.45 m less downhill (was [0.1299, -3.4699])
// g25: the green KHÁCH SẠN 24/24 AN NHÀN fascia is only in the OLD Street View day photo; the Dec 2026 owner photos (OWNER1812_06 night,
// 41_drinkery/owner/OWNER1812_15 dusk) show no board over the lit white garage. Kept switchable.
const AN_NHAN_BOARD = false;
const OPTIC_FIX = { h: 3.0, w: 3.6, dy: 1.3, du: 2.0, over: 1.7 };   // g27: +0.1 m toward the 08 camera's frame-left   // g26: Kính ANH LỢI board (see _opticFix)
// g25: added kerb poles [x, z, meter box] (see _street): MIYAEN uphill end (miy_y2s ref x 0-70), DRINKERY uphill pier (drk 04 / 15)
const EXTRA_POLES = [[-286.11, -197.55, true], [-289.16, -206.85, true]];
// [match x, z (generated pole within 4 m), placed x, z]
const POLE_PIN = [[-290.88, -219.75, -290.88 + OTR71_SH[0] - 0.117, -219.75 + OTR71_SH[1] + 0.435]];   // g27b: +0.45 m along the An Nhàn front toward OTR (with an_nhan.at s0 209.85)   // g21: 1.5 m past the OTR cage edge (s 210.65), ARCH-OTR OWNER1812_06/_08
const LEFT_ORIGIN = { rail_iron: 1, rail_ornate: 1, gutter_1m: 1, ridge_1m: 1, drain_1m: 1, fence_2_5: 2.5 };

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
function signedArea(xs) { let a = 0; for (let i = 0, n = xs.length / 2; i < n; i++) { const j = (i + 1) % n; a += xs[i * 2] * xs[j * 2 + 1] - xs[j * 2] * xs[i * 2 + 1]; } return a / 2; }
function obb(xs) {
  const n = xs.length / 2; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let dx = xs[j * 2] - xs[i * 2], dz = xs[j * 2 + 1] - xs[i * 2 + 1]; const l = Math.hypot(dx, dz); if (l < 0.5) continue; dx /= l; dz /= l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < n; k++) { const x = xs[k * 2], z = xs[k * 2 + 1], a = x * dx + z * dz, b = -x * dz + z * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, dx, dz, a0, a1, b0, b1 };
  }
  return best;
}
function pip(x, z, xs) {
  let c = false; const n = xs.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = xs[i * 2], zi = xs[i * 2 + 1], xj = xs[j * 2], zj = xs[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  return c;
}

function hexRGB(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0.3, 0.3, 0.3]; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

// ------------------------------------------------------------------ palettes (from the photo study, see ART_DIRECTION.md)
// TCĐ palette (NOTES §2 colour mix): cream / white ~40 %, ochre / yellow ~20 %, maroon ~10 %, mint/pink <= 5 %.
const WALL = {
  villa: [[0.95, 0.88, 0.70], [0.93, 0.80, 0.50], [0.96, 0.93, 0.85], [0.62, 0.24, 0.20], [0.90, 0.74, 0.46], [0.94, 0.90, 0.80]],
  town: [[0.96, 0.94, 0.88], [0.95, 0.90, 0.76], [0.97, 0.96, 0.92], [0.94, 0.84, 0.58], [0.92, 0.78, 0.48], [0.90, 0.88, 0.82],
    [0.96, 0.92, 0.80], [0.88, 0.70, 0.42], [0.66, 0.28, 0.22], [0.85, 0.84, 0.80], [0.97, 0.95, 0.90], [0.80, 0.90, 0.84]],
  old: [[0.92, 0.86, 0.70], [0.90, 0.80, 0.56], [0.94, 0.90, 0.82], [0.62, 0.26, 0.21]],
  modern: [[0.94, 0.94, 0.92], [0.78, 0.77, 0.74], [0.90, 0.86, 0.78]],
};
const SHUTTER = [[0.22, 0.42, 0.30], [0.22, 0.36, 0.52], [0.40, 0.25, 0.16], [0.92, 0.92, 0.88], [0.15, 0.30, 0.25], [0.45, 0.20, 0.14]];
const MOTO = [[0.70, 0.05, 0.05], [0.05, 0.05, 0.06], [0.85, 0.85, 0.85], [0.10, 0.22, 0.55], [0.55, 0.55, 0.58], [0.85, 0.65, 0.10], [0.18, 0.40, 0.25], [0.92, 0.92, 0.9], [0.25, 0.25, 0.27]];
const PLASTIC = [[0.55, 0.12, 0.10], [0.14, 0.26, 0.50], [0.16, 0.40, 0.26], [0.62, 0.50, 0.16]];
// modern scooters parked nose-in (NOTES §5); vintage Cubs kept rare
const SCOOTERS = ['scooter_modern', 'scooter_modern', 'scooter_sport', 'motorbike', 'escooter'];
// GF cladding of converted bar / café fronts (NOTES §2 table): [accumulator, tint]
const FRONTS = { charred: ['wood', [0.13, 0.12, 0.11]], timber: ['wood', [0.62, 0.42, 0.26]], oxblood: ['brick', [0.62, 0.16, 0.13]], stone: ['stone', [0.82, 0.78, 0.72]],
  ochreTimber: ['wood', [0.78, 0.52, 0.28]], steel: ['concrete', [0.16, 0.16, 0.17]] };
const BAR_S = [120, 210];
// Opening hours per shop category (audit C1): the open-bay state (shutter rolled up, lit interior, goods / seating) shows
// inside these hours, the roller shutter outside them. From NOTES §3 (OSM opening_hours: restaurants 07-23, bars
// 18:30-02) and §4 (shops shut by 22:00); per-venue hours in tcdData.js win. Ends > 24 run past midnight. APPROXIMATE.
// barDay = eatery-bars / café-bars that also trade by day (Gemination-type); lodging fronts have no shutter.
const SIGN_ROWS = 40, SIGN_SLOTS = SIGN_ROWS * 4;   // sign atlas 2048 x 5120 (r7: 128 slots were full at 127) (was 64, then 96 slots: full at 95 after the stone-corner posters, tcd-stageC)
const HOURS = { cafe: [7, 22.5], restaurant: [7, 22.5], souvenir: [8, 22], tour: [8, 22], other: [8, 22], bar: [17, 26], barDay: [9.5, 26] };   // few distinct groups = few shutter meshes

// ------------------------------------------------------------------ geometry accumulator (one per material)
// Sutherland-Hodgman: keep the part of a convex/simple polygon where f(p) >= 0 (p = [x, y, z, ...attributes], interpolated)
function clipPoly(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push(a.map((v, k) => v + (b[k] - v) * t)); }
  }
  return out;
}
class Acc {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; }
  quad(a, b, c, d, uv, col, hint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let pts = [a, b, c, d], uvs = uv;
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { pts = [a, d, c, b]; uvs = [uv[0], uv[3], uv[2], uv[1]]; nx = -nx; ny = -ny; nz = -nz; }
    const i0 = this.P.length / 3;
    for (let k = 0; k < 4; k++) { this.P.push(pts[k][0], pts[k][1], pts[k][2]); this.N.push(nx, ny, nz); this.U.push(uvs[k][0], uvs[k][1]); this.C.push(col[0], col[1], col[2]); }
    this.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  // quad with one colour per corner (a, b, c, d order): baked light gradients on the lit shop rooms (tcd-stageC)
  quadC(a, b, c, d, uv, cols, hint) {
    const i0 = this.P.length / 3; this.quad(a, b, c, d, uv, [1, 1, 1], hint);
    const flipped = this.P[i0 * 3 + 3] !== b[0] || this.P[i0 * 3 + 4] !== b[1] || this.P[i0 * 3 + 5] !== b[2];
    const order = flipped ? [0, 3, 2, 1] : [0, 1, 2, 3];
    for (let k = 0; k < 4; k++) { const c0 = cols[order[k]]; this.C[(i0 + k) * 3] = c0[0]; this.C[(i0 + k) * 3 + 1] = c0[1]; this.C[(i0 + k) * 3 + 2] = c0[2]; }
  }
  tri(a, b, c, uv, col, hint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let pts = [a, b, c], uvs = uv;
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { pts = [a, c, b]; uvs = [uv[0], uv[2], uv[1]]; nx = -nx; ny = -ny; nz = -nz; }
    const i0 = this.P.length / 3;
    for (let k = 0; k < 3; k++) { this.P.push(pts[k][0], pts[k][1], pts[k][2]); this.N.push(nx, ny, nz); this.U.push(uvs[k][0], uvs[k][1]); this.C.push(col[0], col[1], col[2]); }
    this.I.push(i0, i0 + 1, i0 + 2);
  }
  // axis-free box from centre, half extents along (ex, ey, ez) unit vectors
  obox(c, ex, ey, ez, hx, hy, hz, col, tile = 1) {
    const P = (sx, sy, sz) => [c[0] + ex[0] * hx * sx + ey[0] * hy * sy + ez[0] * hz * sz, c[1] + ex[1] * hx * sx + ey[1] * hy * sy + ez[1] * hz * sz, c[2] + ex[2] * hx * sx + ey[2] * hy * sy + ez[2] * hz * sz];
    const F = [[ez, [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], hx, hy], [ez.map(v => -v), [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], hx, hy],
      [ex, [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], hz, hy], [ex.map(v => -v), [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], hz, hy],
      [ey, [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], hx, hz], [ey.map(v => -v), [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], hx, hz]];
    for (const [n, a, b, cc, d, w, h] of F) this.quad(P(...a), P(...b), P(...cc), P(...d), [[0, 0], [2 * w / tile, 0], [2 * w / tile, 2 * h / tile], [0, 2 * h / tile]], col, n);
  }
  geometry() {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

// ------------------------------------------------------------------ materials
// CC0 texture set (Poly Haven, installed 2026-12-15). kit.json: "textures" = real size (m) of one texture tile,
// "textures_uv_baked" = tile size the dalat_kit.gltf UVs were baked at (build_kit.py TEXINFO), "textures_tint" = per-set
// albedo multiplier (CC0 linear mean -> old procedural mean, per channel) so the vertex/instance palettes keep value and hue.
const KIT_JSON = 'public/models/kit/kit.json';
// metres per UV unit that the arch.js / archStreet.js geometry mostly uses per set (walls 2.0 / aged walls 2.5, plinth + stair
// obox 1.5, fronts 1.2 + terrace brick 1.3, terrace finishes 1.6, small obox parts 1.0); texture repeat = this / real size
const ARCH_UV = { stucco: 2.0, stucco_old: 2.5, concrete: 2.0, roof_tile: 2.0, roof_metal: 2.0, stone: 1.5, brick: 1.25, sidewalk: 1.6, wood: 1.0 };
function setRepeat(m, r) {
  const seen = new Set();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap']) { const t = m[k]; if (t && !seen.has(t)) { seen.add(t); t.repeat.set(r, r); } }
}
// optional albedo contrast cut around the set's linear mean (kit.json textures_contrast[slot] = { k, mean }) for sets whose stains
// swamp the vertex palette at full strength (stucco_old: moss / damp covers whole walls). Mean colour is unchanged.
function contrastPatch(m, c) {
  if (!c || !c.mean || !(c.k < 1)) return m;
  const prev = m.onBeforeCompile, mean = new THREE.Vector3(...c.mean), k = c.k;
  m.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.uTexMean = { value: mean }; sh.uniforms.uTexK = { value: k };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTexMean; uniform float uTexK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuse * uTexMean, diffuseColor.rgb, uTexK);');
  };
  // three.js keys programs by onBeforeCompile.toString(): wetPatch() may wrap this later with the same wrapper text as every
  // other wet material, so mark the key or M_stucco and M_stucco_old would share one program (and one of them lose / gain the cut)
  m.customProgramCacheKey = function () { return this.onBeforeCompile.toString() + '|texContrast'; };
  return m;
}
const TL = new THREE.TextureLoader();
const texCache = new Map();
function tex(file, srgb) {
  const k = file + srgb; if (texCache.has(k)) return texCache.get(k);
  const t = TL.load(TEXDIR + file); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(k, t); return t;
}
function wetPatch(mat, env, amount = 1) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.uWet = env.uWet;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor*0.35, uWet*${amount.toFixed(2)});`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.35*uWet*${amount.toFixed(2)};`);
  };
  return mat;
}
function pbrMat(name, env, { metal = false, color = 0xffffff, alpha = false, side = THREE.FrontSide } = {}) {
  const orm = tex(name + '_orm.jpg', false);
  const m = new THREE.MeshStandardMaterial({
    color, map: tex(name + (alpha ? '_albedo.png' : '_albedo.jpg'), true), normalMap: tex(name + '_normal.png', false),
    roughnessMap: orm, aoMap: orm, metalnessMap: metal ? orm : null, roughness: 1, metalness: metal ? 1 : 0, vertexColors: true, side,
  });
  m.name = 'A_' + name;
  return wetPatch(m, env);
}

// Fake interiors ("interior mapping"): each window backing quad ray-casts a small room so windows read as
// rooms with depth, walls, floor, ceiling and curtains instead of black holes; lit warm at night per seed.
function interiorMaterial(env) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNight: { value: 0 }, uDay: { value: 1 } }]),
    fog: true,
    vertexShader: /* glsl */`
      attribute vec4 aRoom; attribute vec3 aAx; attribute vec2 aLoc;
      varying vec4 vRoom; varying vec3 vAx; varying vec2 vLoc; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vRoom=aRoom; vAx=aAx; vLoc=aLoc; vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz;
        vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uNight, uDay; varying vec4 vRoom; varying vec3 vAx; varying vec2 vLoc; varying vec3 vW;
      #include <fog_pars_fragment>
      float h1(float n){ return fract(sin(n*91.7)*43758.5453); }
      void main(){
        // room frame: x along wall (vAx), y up, z into the building
        vec3 ax = normalize(vAx), nz = normalize(cross(ax, vec3(0.0,1.0,0.0))); // into the room
        vec3 rd = normalize(vW - cameraPosition);
        // tcd-stageC: edges come in both handednesses (aAx from -d), so nz pointed OUT of the room on about half the
        // facades -> r.z < 0, the back wall at 1/1e-3 m and the floor stripes fract(q.x*1.2) sampled kilometres away ->
        // per-pixel sparkle. The camera is always outside: make the room axis point away from the viewer.
        if (dot(rd, nz) < 0.0) nz = -nz;
        vec3 r = vec3(dot(rd, ax), rd.y, dot(rd, nz));
        float W = vRoom.x, H = vRoom.y, D = vRoom.z, seed = floor(vRoom.w + 0.5); float dk = step(50.0, D); D -= dk * 100.0;   // tcd-stageC: the interpolated seed differs by ~1e-5 per pixel and h1() (sin x 43758) amplifies it -> per-pixel random lit/unlit rooms = the window sparkle. Integer seed.
        vec3 p = vec3(vLoc.x, vLoc.y, 0.0);            // metres in room frame; opening spans x 0..W, y 0..H
        float x0 = -1.6, x1 = W + 1.6, y0 = -0.95, y1 = H + 0.45;
        vec3 tm = vec3(r.x > 0.0 ? (x1 - p.x)/r.x : (x0 - p.x)/r.x, r.y > 0.0 ? (y1 - p.y)/r.y : (y0 - p.y)/r.y, (D - p.z)/max(r.z, 1e-3));
        float t = min(min(tm.x, tm.y), tm.z); vec3 q = p + r*t;
        float s1 = h1(seed), s2 = h1(seed+3.1), s3 = h1(seed+7.7);
        vec3 wallC = mix(vec3(0.75,0.70,0.62), vec3(0.62,0.70,0.72), s2) * (0.85 + 0.15*s3);
        vec3 c;
        if (t == tm.z) { c = wallC * 0.9;                                              // back wall + a picture / shelf
          vec2 f = vec2(q.x - (W*0.5 + (s1-0.5)*1.2), q.y - 1.3);
          if (abs(f.x) < 0.45 && abs(f.y) < 0.32) c = mix(vec3(0.3,0.25,0.2), vec3(0.55,0.45,0.35), s3);
          if (q.y < 0.9 && s2 > 0.5 && abs(q.x - W*0.3) < 0.7) c = vec3(0.32,0.2,0.12);
        } else if (t == tm.y) { c = r.y > 0.0 ? vec3(0.82,0.80,0.76) : mix(vec3(0.38,0.26,0.17), vec3(0.55,0.53,0.5), step(0.5, s1)) * (0.8 + 0.2*step(0.5, fract(q.x*1.2)));
        } else { c = wallC * 0.75; }
        float depthShade = exp(-t*0.18);
        float lit = step(0.45 + dk * 0.33, s1) * uNight;   // dk: ARCH-TRAMMEN neighbour flag nbDark (about 1/4 of the rooms lit)
        vec3 lamp = vec3(1.0, 0.72, 0.42);
        float day = 0.20 * uDay;
        vec3 col = c * (day * depthShade + lit * 1.6 * lamp * (r.y > 0.0 && t == tm.y ? 1.6 : 1.0));
        // curtains: two panels near the glass, coverage per window
        float cov = 0.15 + 0.6 * s3;
        float u = vLoc.x / W;
        float curtain = step(u, cov*0.5) + step(1.0 - cov*0.5, u);
        vec3 cc = mix(vec3(0.85,0.82,0.74), mix(vec3(0.55,0.15,0.12), vec3(0.25,0.35,0.45), s2), step(0.6, s1));
        cc *= 0.8 + 0.2*sin(vLoc.x*28.0);
        col = mix(col, cc * (day*1.1 + lit*1.3*lamp), clamp(curtain, 0.0, 1.0) * step(0.25, s2));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// Glass: reflection kept at full strength (premultiplied-style blend) while the interior shows through.
function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0d0e, roughness: 0.14, metalness: 0.0, transparent: true, depthWrite: false, envMapIntensity: 1.6 });   // roughness 0.03 -> 0.14 (tcd-stageC): mirror-sharp env reflected the night star field as white pixel sparkle in every window; 0.14 picks a blurred PMREM level
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      // tcd-stageC fix: was dot(view, -normal) -> 0 for a pane facing the camera, so fres = 1 and alpha 0.92 at normal
      // incidence: every glazed front read near-opaque black (gate A+B "shops still deep black"). abs(): either winding.
      float fres = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 5.0);
      float a = mix(0.18, 0.92, fres);
      gl_FragColor = vec4(outgoingLight, a);`);
  };
  m.name = 'A_glass';
  return m;
}

// Open shop rooms (audit C1 bays) glow warm at night from their own vertex colour, independent of the view angle (the
// 18:37 "night interiors too dark at oblique angles" item): emissive = vertex colour x warm tint x uBay.
function bayMaterial(tint = [1.0, 0.8, 0.58], name = 'A_bay_room') {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const u = { value: 0 }; m.userData.uBay = u;
  const t = tint.map(v => v.toFixed(3)).join(', ');
  m.onBeforeCompile = (sh) => { sh.uniforms.uBay = u; sh.fragmentShader = 'uniform float uBay;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * vec3(${t}) * uBay;`); };
  m.customProgramCacheKey = () => 'bay|' + t;
  m.name = name; return m;
}
// rubble stone of the Hoa Sữa / tyna corner (procedural maps, rubbleTex.js); vertex colour tints as on the other sets
function rubbleMaterial(env) {
  const T = rubbleTextures();
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.orm, aoMap: T.orm, roughness: 1, metalness: 0, vertexColors: true });
  m.normalScale.set(1.0, 1.0); m.name = 'A_rubble';
  return wetPatch(m, env);
}
// Fake light spill on the pavement in front of open shops (ChatGPT plan P0: warm pool decal instead of point lights).
// One additive mesh; aG = opening-hours group, uOpen[g] = 1 while that group is open.
function poolMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: { value: 0 }, uOpen: { value: new Array(32).fill(0) } },
    // tcd-stageC: per-vertex colour x strength aC; shape = the bay's spill (wide at the facade, fading out over ~3 m) with a
    // soft core under the opening; uNight already ~0.85 at the blue-hour preset (17.95 h), so pools show then too, weaker
    // against the brighter ambient. Never brighter than ~0.45 linear at the core (no white floor).
    vertexShader: 'attribute float aG; attribute vec3 aC; uniform float uOpen[32]; varying vec2 vUv; varying float vO; varying vec3 vC;\nvoid main(){ vUv = uv; vC = aC; vO = uOpen[int(aG + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uNight; varying vec2 vUv; varying float vO; varying vec3 vC;\nvoid main(){ vec2 c = (vUv - vec2(0.5, 0.0)) * vec2(2.0, 1.0); float d = clamp(1.0 - length(c * vec2(1.0, 1.0 + 0.6 * abs(c.x))), 0.0, 1.0); float core = smoothstep(0.62, 0.15, abs(c.x)) * (1.0 - smoothstep(0.0, 0.55, vUv.y)); float a = (d * d + 0.5 * core * d) * uNight * vO; gl_FragColor = vec4(vC * a, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
}

// ------------------------------------------------------------------ the kit (instanced modules)
class Kit {
  async load(env) {
    const kj = fetch(KIT_JSON).then(r => r.ok ? r.json() : null).catch(() => null);
    const g = await new GLTFLoader().loadAsync(KIT_URL);
    const kit = await kj; if (!kit) console.warn('[arch] kit.json missing: kit textures at UV scale 1, no tint');
    const T = this.texInfo = { size: (kit && kit.textures) || {}, baked: (kit && (kit.textures_uv_baked || kit.textures)) || {}, tint: (kit && kit.textures_tint) || {},
      contrast: (kit && kit.textures_contrast) || {} };
    this.mods = {}; this.mats = {};
    const glass = glassMaterial();
    const fix = (m) => {
      if (this.mats[m.name]) return this.mats[m.name];
      let out = m;
      if (m.name === 'M_glass') out = glass;
      else {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap']) if (m[k]) { m[k].anisotropy = 8; m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; }
        // kit set M_<slot> (M_terracotta uses roof_tile): UVs baked at the old tile size -> scale to the CC0 real size; palette tint
        const slot = m.name === 'M_terracotta' ? 'roof_tile' : m.name.slice(2);
        if (m.map && T.size[slot] && T.baked[slot]) setRepeat(m, T.baked[slot] / T.size[slot]);
        if (m.map && T.tint[slot]) m.color.multiply(new THREE.Color().fromArray(T.tint[slot]));
        if (m.map) contrastPatch(m, T.contrast[slot]);
        if (m.name === 'M_foliage') { m.alphaTest = 0.45; m.transparent = false; m.side = THREE.DoubleSide; m.alphaToCoverage = true; }
        if (m.name === 'M_lamp') { m.emissive = new THREE.Color(1, 0.8, 0.55); m.emissiveIntensity = 0; }
        if (m.name === 'M_sign') { m.color.set(0x5a4a3a); }
        if (/stucco|concrete|stone|brick|sidewalk|roof|wood|bark|terracotta/.test(m.name)) wetPatch(m, env);
      }
      this.mats[m.name] = out; return out;
    };
    for (const node of [...g.scene.children]) {
      node.position.set(0, 0, 0); node.rotation.set(0, 0, 0); node.scale.set(1, 1, 1); node.updateMatrixWorld(true);
      const parts = [];
      node.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); parts.push({ geo, mat: fix(o.material) }); } });
      this.mods[node.name] = parts;
    }
    // separately built hero props override kit placeholders; the light kit placeholder stays as their far LOD
    if (this.mods.motorbike) this.mods['motorbike@far'] = this.mods['underbone@far'] = this.mods.motorbike;
    // parked vehicles: LOD0 near set (0-22 m), _lod1 far set (22-70 m). Head/tail-light materials are emissive for
    // traffic; parked bikes are switched off (these material instances belong to this loader only).
    const veh = (m) => { if (m.emissive && /LED|Tail|Lamp|Light/i.test(m.name)) { m.emissiveIntensity = 0; } return fix(m); };
    const V = 'public/models/vehicles/';
    const list = { motorbike: 'scooter', underbone: 'underbone', scooter_modern: 'scooter_modern', scooter_sport: 'scooter_sport', escooter: 'escooter' };
    await Promise.all(Object.entries(list).map(async ([name, file]) => {
      for (const [key, url] of [[name, V + file + '.glb'], [name + '@far', V + file + '_lod1.glb']]) {
        try {
          const s = await new GLTFLoader().loadAsync(url); s.scene.updateMatrixWorld(true);
          const parts = []; s.scene.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); parts.push({ geo, mat: veh(o.material) }); } });
          this.mods[key] = parts;
        } catch (e) { console.warn('prop override failed', key, e); }
      }
    }));
    // dressing request (tcd-stageC): plastic stools from the street prop kit (props_street_kit.py, 0.30 x 0.28 m, SP_plastic_tint
    // tinted per instance) instead of the crude kit block. Geometry scaled 1/0.85: the crowd placements pass scale 0.85.
    try {
      const s = await new GLTFLoader().loadAsync('public/models/props/street/stool.glb'); s.scene.updateMatrixWorld(true);
      const parts = []; s.scene.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.scale(1 / 0.85, 1 / 0.85, 1 / 0.85); parts.push({ geo, mat: fix(o.material) }); } });
      if (parts.length) this.mods.stool = parts;
    } catch (e) { console.warn('stool override failed', e); }
    return this;
  }
}

// Perf package C: merge the parts of ONE kit module that share a material into one geometry, so a module draws
// once per material instead of once per glTF primitive (the parked-bike models have ~45 primitives but ~15
// materials). Same geometry, same material, same instance matrices/colours -> identical image. Parts are only
// merged with parts that take the same small-prop cull decision (bounding radius < 1.6, see Placer.build), so
// distance culling / LOD ranges are unchanged. Attributes are rewritten as plain Float32 (de-normalised) so
// quantised and non-quantised primitives merge; on any mismatch the parts stay separate. Cached per module.
// ?archmerge=0 turns both merges off (A/B benchmark of the same build; QA only).
const NO_MERGE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('archmerge') === '0';
const BAKE_MATS = /^(Scooter|UB)/;
const MERGED = new WeakMap();
function mergeParts(parts) {
  if (NO_MERGE) return parts;
  let out = MERGED.get(parts); if (out) return out;
  const groups = new Map();
  for (const p of parts) {
    if (!p.geo.boundingSphere) p.geo.computeBoundingSphere();
    const small = p.geo.boundingSphere.radius < 1.6, k = p.mat.uuid + '|' + small;
    let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(p);
  }
  out = [];
  for (const g of groups.values()) {
    if (g.length === 1 || g.some(p => Object.keys(p.geo.morphAttributes).length)) { out.push(...g); continue; }
    const names = Object.keys(g[0].geo.attributes).sort();
    if (!g.every(p => { const k = Object.keys(p.geo.attributes).sort(); return k.join() === names.join() && names.every(n => p.geo.attributes[n].itemSize === g[0].geo.attributes[n].itemSize); })) { out.push(...g); continue; }
    const geos = g.map(p => floatIndexed(p.geo));
    const m = mergeGeometries(geos, false); geos.forEach(x => x.dispose());
    if (!m) { out.push(...g); continue; }
    m.computeBoundingSphere(); m.computeBoundingBox();
    out.push({ geo: m, mat: g[0].mat, merged: g.length, small: g[0].geo.boundingSphere.radius < 1.6 });   // keep the parts' cull class
  }
  MERGED.set(parts, out); return out;
}
// plain Float32, indexed copy of a geometry (de-normalises quantised glTF attributes)
function floatIndexed(geo) {
  const s = new THREE.BufferGeometry();
  for (const n of Object.keys(geo.attributes)) {
    const A = geo.attributes[n], it = A.itemSize, arr = new Float32Array(A.count * it);
    for (let i = 0; i < A.count; i++) for (let c = 0; c < it; c++) arr[i * it + c] = A.getComponent(i, c);
    s.setAttribute(n, new THREE.BufferAttribute(arr, it));
  }
  const I = geo.index, idx = new Uint32Array(I ? I.count : geo.attributes.position.count);
  if (I) for (let i = 0; i < I.count; i++) idx[i] = I.getX(i); else for (let i = 0; i < idx.length; i++) idx[i] = i;
  s.setIndex(new THREE.BufferAttribute(idx, 1));
  return s;
}
const attrSig = (geo) => Object.keys(geo.attributes).sort().map(n => n + geo.attributes[n].itemSize).join();

const CRATE = [[0.55, 0.08, 0.06], [0.1, 0.32, 0.16], [0.1, 0.22, 0.5], [0.75, 0.6, 0.12]];
class Placer {
  constructor(kit) { this.kit = kit; this.list = new Map(); }
  // frame: origin o, x axis ex (unit), z axis ez (unit, horizontal); scale (sx, sy, sz); tint per-part predicate
  add(name, o, ex, ez, s = [1, 1, 1], tint = null) {
    if (!this.kit.mods[name]) return;
    let L = this.list.get(name); if (!L) this.list.set(name, L = []);
    // modules are authored right-handed (x right, y up, z out). If ex x up != ez the caller gave a mirrored
    // frame: flip x and, for modules whose origin is their left end, move the origin to keep the same span.
    if ((ex[1] * 0 - ex[2] * 1) * ez[0] + (ex[0] * 1 - ex[1] * 0) * ez[2] < 0) {
      const len = LEFT_ORIGIN[name]; if (len) o = [o[0] + ex[0] * s[0] * len, o[1], o[2] + ex[2] * s[0] * len];
      ex = [-ex[0], -ex[1], -ex[2]];
    }
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...ex).multiplyScalar(s[0]), UP.clone().multiplyScalar(s[1]), new THREE.Vector3(...ez).multiplyScalar(s[2]));
    m.setPosition(o[0], o[1], o[2]); L.push([m, tint]);
  }
  addYaw(name, x, y, z, yaw, s = 1, tint = null) {
    const c = Math.cos(yaw), si = Math.sin(yaw);
    this.add(name, [x, y, z], [c, 0, -si], [si, 0, c], [s, s, s], tint);
  }
  build(group, tinted = /M_stucco|M_wood_paint|M_paint|M_plastic_color|M_fabric|M_foliage|M_roof_metal|M_shutter|ScooterPaint|SP_plastic_tint/) {
    let draws = 0, inst = 0; const bake = new Map();
    const jobs = [];
    for (const [name, L] of this.list) {
      const far = this.kit.mods[name + '@far'];
      if (far) { jobs.push([name, L, this.kit.mods[name], 0, 22]); jobs.push([name + '@far', L, far, 22, 70]); }
      else jobs.push([name, L, this.kit.mods[name], 0, 70]);
    }
    for (const [name, L, parts, R0, R1] of jobs) {
      for (const p of mergeParts(parts)) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, L.length);
        const tint = tinted.test(p.mat.name);
        L.forEach(([m, t], i) => { im.setMatrixAt(i, m); if (tint) im.setColorAt(i, new THREE.Color(...(t || [1, 1, 1]))); });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.castShadow = !/glass|lamp/.test(p.mat.name); im.receiveShadow = true; im.name = 'kit:' + name;
        im.computeBoundingSphere(); group.add(im); draws++; inst += L.length;
        // small props (parked bikes, pots, chairs…) are unreadable past ~70 m but were ~9 M triangles per pass:
        // keep the full instance list and draw only the instances near the camera (see ArchBlock.update)
        if (!p.geo.boundingSphere) p.geo.computeBoundingSphere();
        if ((p.small ?? p.geo.boundingSphere.radius < 1.6) && (L.length > 4 || R0 > 0))
          im.userData.cull = { m: im.instanceMatrix.array.slice(), c: im.instanceColor ? im.instanceColor.array.slice() : null, n: L.length, R0, R: R1 };
        if (R0 > 0) im.castShadow = false;
        // always-drawn, untinted, opaque parked-bike parts: candidates for the static per-material bake below. Only free-
        // standing bike materials: building-attached parts (shop-bay frames) sit coplanar with signs, and a CPU-baked copy
        // rounds differently from the GPU instance transform, which changed the existing z-fight pattern on lightboxes.
        if (!NO_MERGE && !im.userData.cull && !im.instanceColor && !p.mat.transparent && BAKE_MATS.test(p.mat.name)) {
          const k = p.mat.uuid + '|' + im.castShadow + '|' + attrSig(p.geo); let B = bake.get(k); if (!B) bake.set(k, B = []); B.push(im);
        }
      }
    }
    // Perf package C, step 2: the always-drawn instanced parts above that share a material (e.g. ScooterTrim of the
    // 3 bike models with <= 4 parked copies, shop-bay frames + street-light frames) are baked into ONE static mesh per
    // material: same triangles in the same world positions, same material -> same image, fewer draw calls.
    let baked = 0;
    for (const B of bake.values()) {
      if (B.length < 2) continue;
      const geos = [], m4 = new THREE.Matrix4();
      for (const im of B) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); geos.push(floatIndexed(im.geometry).applyMatrix4(m4)); }
      const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); if (!g) continue;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, B[0].material); mesh.castShadow = B[0].castShadow; mesh.receiveShadow = true; mesh.name = 'kit:baked:' + B[0].material.name;
      for (const im of B) { group.remove(im); im.dispose(); }
      group.add(mesh); draws += 1 - B.length; baked += B.length;
    }
    return { draws, inst, baked };
  }
}

// ------------------------------------------------------------------ main
export class ArchBlock {
  constructor({ scene, hf, roads, buildings, atmo, veg, dressing, phys }, hero) {
    Object.assign(this, { scene, hf, roads, buildings, atmo, veg, dressing, phys });
    this.hero = hero; // {x, z, r, name}
    this.lastError = null;   // QA clean-load check (gate g2): null until a rebuild throws
    // hero ZONE: the corridor polygon from rules.json hero.poly (loaded by roads.js) or, without one, the circle.
    const rh = roads.hero;
    this.poly = rh && Array.isArray(rh.poly) && rh.poly.length >= 3 ? rh.poly.map(p => [p[0], p[1]]) : null;
    if (this.poly) { const xs = []; for (const p of this.poly) xs.push(p[0], p[1]); this.polyXs = xs; }
    let x0 = hero.x - hero.r, x1 = hero.x + hero.r, z0 = hero.z - hero.r, z1 = hero.z + hero.r;
    if (this.poly) { x0 = z0 = 1e9; x1 = z1 = -1e9; for (const [x, z] of this.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
    this.zoneBB = [x0, z0, x1, z1];
    this.group = new THREE.Group(); this.group.name = 'arch:' + hero.name; scene.add(this.group);
    this.set = new Map(); this.dirty = false; this.stats = {};
    // buildings.js keeps its circle test (fallback extrusion + hand-off); arch collects zone buildings itself
    buildings.hero = hero;
    buildings.onHero = () => { if (!this.dirty) this.dirtyT = performance.now(); this.dirty = true; };
    if (veg) {
      if (this.poly) { // clearings along the corridor (vegetation.js clears circles): one every 8 m inside the zone
        for (let x = x0; x <= x1; x += 8) for (let z = z0; z <= z1; z += 8) if (this.inZone(x, z)) veg.clear.push({ x, z, r: 9 });
      } else veg.clear.push({ x: hero.x, z: hero.z, r: hero.r + 10 });
    }
    if (dressing) dressing.skip = this.poly ? { x: hero.x, z: hero.z, r: hero.r, poly: this.poly } : hero;
  }
  inZone(x, z, pad = 0) {
    if (!this.poly) return Math.hypot(x - this.hero.x, z - this.hero.z) < this.hero.r - pad;
    if (x < this.zoneBB[0] || x > this.zoneBB[2] || z < this.zoneBB[1] || z > this.zoneBB[3] || !pip(x, z, this.polyXs)) return false;
    if (pad > 0) { const P = this.poly; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9; const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < pad) return false; } }
    return true;
  }
  async init() {
    const env = this.atmo;
    this.kit = await new Kit().load(env);
    this.M = {
      stucco: pbrMat('stucco', env), stuccoOld: pbrMat('stucco_old', env), concrete: pbrMat('concrete', env), tile: pbrMat('roof_tile', env),
      metal: pbrMat('roof_metal', env, { metal: true }), stone: pbrMat('stone', env), brick: pbrMat('brick', env), side: pbrMat('sidewalk', env),
      forkDoor: new THREE.MeshStandardMaterial({ color: 0x6c5255, emissive: new THREE.Color(0.95, 0.5, 0.2), emissiveIntensity: 0, roughness: 0.7, vertexColors: true }),   // gate g11 L1: brown timber door (#6c5255), only a faint glow; the warm spot at the crown is a forkWash pool   // TRẠM MEN arched door: amber #ffb070 room glow (gate g3 #3), not the near-white A.amber
      forkTimber: new THREE.MeshStandardMaterial({ color: 0x9a6a40, emissive: new THREE.Color(0.62, 0.36, 0.17), emissiveIntensity: 0, roughness: 0.7, vertexColors: true }),   // ARCH-TRAMMEN: honey timber box frames lit by the rooms (photo #9c7c73 / #b4937c at night)
      wood: pbrMat('wood', env), interior: interiorMaterial(env), forkRoom: new THREE.MeshStandardMaterial({ color: 0x3a2414, emissive: new THREE.Color(1.0, 0.56, 0.24), emissiveIntensity: 0, roughness: 0.6 }),   // r14: Trạm Men warm amber rooms (photo: amber/orange, not white)
      fork: pbrMat('stucco', env), glass: glassMaterial(), bay: bayMaterial(), amber: new THREE.MeshStandardMaterial({ color: 0x2a1a0c, emissive: new THREE.Color(1.0, 0.62, 0.25), emissiveIntensity: 0, roughness: 0.3 }),
      lasayPaint: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62 }), lasayGlow: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: new THREE.Color(1.0, 0.48, 0.18), emissiveIntensity: 0, roughness: 0.7 }), lasayWash: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: new THREE.Color(0.46, 0.38, 0.26),   /* g44: beige, not white */ emissiveIntensity: 0, roughness: 0.8 }),   // LaSay (ARCH-TRAMMEN): flat paint (green fascia, grilles, awning) + warm room surfaces lit from venue opening
      amberLate: new THREE.MeshStandardMaterial({ color: 0x2a1a0c, emissive: new THREE.Color(1.0, 0.62, 0.25), emissiveIntensity: 0, roughness: 0.3 }),   // amber of venues with venue.lightsFrom (MIYAEN dusk photo: lit at 17.2)
      // tcd-stageC: shop rooms lit neutral warm-white (video 11-25 Góc Của Nhỏ, 12-15 Thiên Long: white LED shop light), café /
      // bar rooms keep the warm bay; ceiling LED panels / strips of the shops; rubble stone of the Hoa Sữa corner; terrace twins
      bayN: bayMaterial([1.0, 0.93, 0.82], 'A_bay_room_shop'), led: new THREE.MeshStandardMaterial({ color: 0xf4f0e8, emissive: new THREE.Color(1.0, 0.93, 0.8), emissiveIntensity: 0, roughness: 0.4 }),
      rubble: rubbleMaterial(env),
      tside: pbrMat('sidewalk', env), tconcrete: pbrMat('concrete', env), tbrick: pbrMat('brick', env), tstone: pbrMat('stone', env),
    };
    { // gate g11 L2 / M1 (TRẠM MEN): warm uplight washes (additive, ~2700 K) and base grime (dark alpha), one shared vertical gradient
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'), rg = g.createRadialGradient(32, 128, 0, 32, 128, 128);
      rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.45, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 128);
      const tx = new THREE.CanvasTexture(cv);
      this.M.forkWash = new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(1.55, 1.2, 0.85), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      this.M.forkGrime = new THREE.MeshBasicMaterial({ alphaMap: tx, color: new THREE.Color(0.16, 0.17, 0.13), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      this.M.forkWash.name = 'A_fork_uplight'; this.M.forkGrime.name = 'A_fork_grime';
    }
    { // T2 (ARCH-TRAMMEN2, gate g19d M1): TRẠM MEN sandstone ASHLAR, procedural (no photo): 1 UV unit = 2 m; courses 0.33 m, blocks
      // 0.4-0.6 m, staggered; per-block colour #c49a68..#e0c08c with a soft rough grain and slightly darker sunk joints (owner day 18/12)
      const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); let sd = 917; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      // g31 #3: RANDOM sandstone (owner day: irregular courses 0.15-0.45 m, blocks 0.15-0.7 m, some tall stones over 2 courses), not a tile grid
      const c0 = [0xc6, 0xbf, 0xae], c1 = [0xd6, 0xcf, 0xbe];   /* g44: neutral cream-grey */   // g42: even cream-grey sandstone, low contrast (night read as an orange/red patchwork)
      g.fillStyle = '#c3bba8'; g.fillRect(0, 0, S, S);   // g36: pale low-contrast joints, irregular jittered stones of very mixed size (it read as brick)
      let y = 0; while (y < S - 1) { let rh = 30 + rn() * 80; if (S - y - rh < 34) rh = S - y; let x = -rn() * 120;
        while (x < S) { const w = 40 + rn() * 180, tall = rn() < 0.25 && y + rh * 2 < S, hh = tall ? rh * (1.5 + rn() * 0.5) : rh, t = rn(), c = c0.map((v, k) => Math.round(v + (c1[k] - v) * t + (rn() - 0.5) * 8)), j = () => (rn() - 0.5) * 6;
          const q = [[x + 1.5 + j(), y + 1.5 + j()], [x + w - 1.5 + j(), y + 1.5 + j()], [x + w - 1.5 + j(), y + hh - 1.5 + j()], [x + 1.5 + j(), y + hh - 1.5 + j()]];
          for (const dx of [-S, 0, S]) { g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.beginPath(); q.forEach(([px, py], k2) => k2 ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)); g.closePath(); g.fill();
            const gr = g.createLinearGradient(x, y, x + w, y + hh); gr.addColorStop(0, 'rgba(255,240,210,0.12)'); gr.addColorStop(1, 'rgba(70,45,20,0.12)'); g.fillStyle = gr; g.fill(); }
          x += w; }
        y += rh; }
      for (let k = 0; k < 4200; k++) { const a = rn() * 0.1; g.fillStyle = rn() < 0.5 ? `rgba(60,40,20,${a})` : `rgba(255,245,220,${a})`; g.fillRect(rn() * S, rn() * S, 1 + rn() * 6, 1 + rn() * 3); }
      const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      this.M.forkAshlar = new THREE.MeshStandardMaterial({ map: tx, vertexColors: true, roughness: 0.92 }); this.M.forkAshlar.name = 'A_fork_ashlar';
    }
    { // g31 #1: TRẠM MEN night badge (ice-blue / white lit lightbox), drawn on canvas (no photo)
      const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), cx = S / 2, r = S * 0.47, N = 16;
      g.beginPath(); for (let i = 0; i <= N * 8; i++) { const t = i / (N * 8) * Math.PI * 2, rr = r * (0.93 + 0.07 * Math.cos(t * N)); g.lineTo(cx + Math.cos(t) * rr, cx + Math.sin(t) * rr); } g.closePath(); g.fillStyle = '#bfe2ff'; g.fill();
      g.beginPath(); g.arc(cx, cx, r * 0.82, 0, Math.PI * 2); g.fillStyle = '#f2faff'; g.fill();
      g.fillStyle = '#5a9be0'; g.beginPath(); g.moveTo(cx - r * 0.5, cx + r * 0.12); g.lineTo(cx - r * 0.15, cx - r * 0.42); g.lineTo(cx + r * 0.02, cx - r * 0.18); g.lineTo(cx + r * 0.18, cx - r * 0.5); g.lineTo(cx + r * 0.52, cx + r * 0.12); g.closePath(); g.fill();
      g.fillStyle = '#2f6fb8'; g.fillRect(cx - r * 0.78, cx + r * 0.16, r * 1.56, r * 0.34); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = `800 ${Math.round(r * 0.24)}px "Segoe UI", Arial`; g.fillText('TRẠM MEN', cx, cx + r * 0.42);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      this.M.tmBadgeN = new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); this.M.tmBadgeN.name = 'A_tm_badge_night';
    }
    { // T2 (gate g20a M): LaSay interior 'lit room' material: vertex colour drives the emissive too, so ochre walls / brown timber / bottles
      // read warm-lit at night instead of black props on a uniformly washed (white) wall
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.75 }), u = { value: 0 }; m.userData.uRoom = u;
      m.onBeforeCompile = (sh) => { sh.uniforms.uRoom = u; sh.fragmentShader = 'uniform float uRoom;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * vec3(1.0, 0.8, 0.58) * uRoom;'); };
      m.name = 'A_lasay_room'; this.M.lasayRoom = m;
    }
    this.M.fork.name = 'A_fork_render'; this.forkMat = this.M.fork; this.M.amber.name = 'A_bay_glow'; this.M.led.name = 'A_ceiling_led';
    for (const k of ['tside', 'tconcrete', 'tbrick', 'tstone']) this.M[k].name = 'A_terrace_' + k.slice(1);
    { // CC0 set: tile scale (ARCH_UV / real size) + palette tint per set (kit.json); the fork-house paint is re-set every frame
      const T = this.kit.texInfo;
      for (const [key, slot] of [['stucco', 'stucco'], ['stuccoOld', 'stucco_old'], ['concrete', 'concrete'], ['tile', 'roof_tile'], ['metal', 'roof_metal'],
        ['stone', 'stone'], ['brick', 'brick'], ['side', 'sidewalk'], ['wood', 'wood'], ['fork', 'stucco'],
        ['tside', 'sidewalk'], ['tconcrete', 'concrete'], ['tbrick', 'brick'], ['tstone', 'stone']]) {
        const m = this.M[key]; setRepeat(m, T.size[slot] ? ARCH_UV[slot] / T.size[slot] : 1); if (T.tint[slot]) m.color.fromArray(T.tint[slot]);
        contrastPatch(m, T.contrast[slot]);
      }
      this.forkTint = new THREE.Color().fromArray(T.tint.stucco || [1, 1, 1]);
    }
    this.M.stone.normalScale.set(0.55, 0.55); this.M.tstone.normalScale.set(0.55, 0.55);
    for (const k of ['side', 'tside']) { const m = this.M[k]; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    // wet hook (archWet.js): the terrace twins are the walking-surface materials wet-D1 may patch; registered after the
    // contrast / wet patches so the hook chains last
    for (const k of ['tside', 'tconcrete', 'tbrick', 'tstone']) archWet.register(this.M[k]);
    this.wet = archWet;
    // festoon globes / lanterns / LED lines: NOT named *lamp* (NightLights pools PointLights only at lamp meshes)
    this.glowMat = new THREE.MeshStandardMaterial({ color: 0xfff2d8, emissive: new THREE.Color(1.0, 0.78, 0.45), emissiveIntensity: 0, roughness: 0.4 }); this.glowMat.name = 'A_festoon';
    this.ledMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, emissive: new THREE.Color(1.0, 0.86, 0.66), emissiveIntensity: 0, roughness: 0.5 }); this.ledMat.name = 'A_ledline';
    this.redMat = new THREE.MeshStandardMaterial({ color: 0xc0281c, emissive: new THREE.Color(1.0, 0.22, 0.12), emissiveIntensity: 0, roughness: 0.6, side: THREE.DoubleSide }); this.redMat.name = 'A_lantern_red';
    this.street = new StreetBands(this);
    // keep-out areas for inferred plots: landmark polygons (keepout.json), the Khu Hòa Bình island (closed road
    // loop) incl. the cinema forecourt, and gen_infill's r 42 m Rạp Hòa Bình zone (coordinator bug report)
    this.keep = []; this.keepCircles = [{ x: -112, z: -113, r: 42 }];
    // On The Rocks (No. 69): entrance gap + stair + sunken garden behind the footprint stay free of arch infill
    // (references/05_on_the_rocks/SURROUNDINGS.md req. 6; box INFERRED from its coordinates, +0.3 m margin downhill)
    this.keep.push([-294.0, -207.6, -315.0, -207.6, -315.0, -219.6, -294.0, -219.6]);
    // ... and the inferred 2-storey villa that stood between the gap and No. 71 is removed (coordinator / OWNER photo: right of
    // the gap only the pole, shrubs, then No. 71's open GF). Its old footprint (infill 990000041) +0.5 m stays free.
    this.keep.push([-306.3, -232.9, -298.8, -238.3, -292.4, -228.3, -299.9, -222.9]);
    try { const k = await (await fetch('public/models/landmarks/keepout.json')).json(); for (const e of k.keepout || []) for (const P of e.polys || []) { const xs = []; for (const q of P) xs.push(q[0], q[1]); this.keep.push(xs); } } catch (e) { console.warn('[arch] no keepout.json', e); }
    const loop = [99661196, 407703277, 308440895, 99661224].map(id => this.roads.list.find(r => r.id === id));
    if (loop.every(Boolean)) { const xs = []; for (const r of loop) for (let i = 0; i < r.n3; i++) xs.push(r.p[i * 3], r.p[i * 3 + 2]); this.keep.push(xs); }
    if (this.phys) this.vol = this.phys.addVolume({ minX: this.zoneBB[0] - 10, maxX: this.zoneBB[2] + 10, minZ: this.zoneBB[1] - 10, maxZ: this.zoneBB[3] + 10, tag: 'arch:terraces', fn: (x, z) => this.street.groundAt(x, z) });
    return this;
  }
  _cullSmall(cam) {
    for (const im of this.group.children) {
      const C = im.userData.cull; if (!C) continue;
      const R2 = C.R * C.R, R02 = (C.R0 || 0) ** 2, A = im.instanceMatrix.array, K = im.instanceColor && C.c ? im.instanceColor.array : null;
      const sel = []; let sig = 0;
      for (let i = 0; i < C.n; i++) {
        const dx = C.m[i * 16 + 12] - cam.x, dz = C.m[i * 16 + 14] - cam.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= R2 && d2 >= R02) { sel.push(i); sig = (sig * 31 + i + 1) | 0; }
      }
      if (sig === C.sig && sel.length === im.count) continue;
      C.sig = sig;
      sel.forEach((i, k) => { A.set(C.m.subarray(i * 16, i * 16 + 16), k * 16); if (K) K.set(C.c.subarray(i * 3, i * 3 + 3), k * 3); });
      im.count = sel.length; im.instanceMatrix.needsUpdate = true; if (K) im.instanceColor.needsUpdate = true;
      im.visible = sel.length > 0;
    }
  }
  update(cam) {
    const M = this.M; if (!M) return;
    const now = performance.now();
    if (!this._cullT || now - this._cullT > 300) { this._cullT = now; this._cullSmall(cam); }
    const night = this.atmo.uNight.value;
    M.interior.uniforms.uNight.value = night;
    M.interior.uniforms.uDay.value = 1 - night * 0.9;
    if (this.kit.mats.M_lamp) this.kit.mats.M_lamp.emissiveIntensity = night * 8;
    // signs light at night (NOTES §9 item 2 / §10): lightbox 0.8, neon 4, gold letters 1.2; festoons / LED lines / lanterns
    // lightbox 0.8 -> 0.55 (ChatGPT plan P0: white-background boxes burnt out to blank white under bloom; text must stay readable)
    // proportions pass: pale (light-background) lightboxes 0.3 and front-lit painted boards 0.12 so a white / cream fascia reads as a
    // lit sign, not a white block (AGREED_LOOK_PLAN: emissive limit, text readable)
    if (this.signMats) { const S = this.signMats; S.lightbox.emissiveIntensity = night * 0.5; S.pale.emissiveIntensity = night * 0.3; S.board.emissiveIntensity = night * 0.12; S.letters.emissiveIntensity = night * 0.45; S.neon.emissiveIntensity = night * 3.2; S.gold.emissiveIntensity = night * 1.2; if (S.lettersNF) { const nNF = this.venueNight(this._nfVenue, night); S.lettersNF.emissiveIntensity = nNF * 0.9; if (this.signNightFg) S.lettersNF.color.setRGB(1, 1, 1).lerp(this.signNightFg, nNF); } }
    // tcd-stageC: lit shop rooms (video 11-25 / 12-15: interiors are the brightest surfaces in the street at 21:00, walls
    // near white, goods saturated). Bay glow 0.08 -> 0.14 (room surfaces, goods and furniture all in the bay materials, so
    // emission ~ albedo x interior light); ceiling LED panels 2.2. Pools: see poolMaterial / _pool.
    const kb = INTERIOR ? BAY_KB : 0.08;
    M.bay.userData.uBay.value = night * kb; M.bayN.userData.uBay.value = night * kb; M.led.emissiveIntensity = 0.1 + night * 2.2;
    if (this.poolMat) this.poolMat.uniforms.uNight.value = night;
    this.M.amber.emissiveIntensity = 0.15 + night * 1.6; this.M.amberLate.emissiveIntensity = 0.15 + this.venueNight({ lightsFrom: this._lateFrom }, night) * 1.6; if (this.M.forkTimber) this.M.forkTimber.emissiveIntensity = night * 0.45; if (this.M.forkDoor) this.M.forkDoor.emissiveIntensity = night * 0.04; if (this.M.forkWash) { this.M.forkWash.opacity = night * 0.95; this.M.forkWash.visible = night > 0.02; } if (this.M.forkRoom) this.M.forkRoom.emissiveIntensity = 0.05 + night * 0.55; if (this.M.tmBadgeN) { this.M.tmBadgeN.opacity = Math.min(1, night * 1.2); this.M.tmBadgeN.visible = night > 0.05; } if (this.M.lasayGlow) { const nL = this.venueNight(LASAY, night); this.M.lasayGlow.emissiveIntensity = 0.04 + nL * 0.42; this.M.lasayWash.emissiveIntensity = nL * 0.55; if (this.M.lasayRoom) this.M.lasayRoom.userData.uRoom.value = 0.04 + nL * 0.35; } this.glowMat.emissiveIntensity = night * 3.2; this.ledMat.emissiveIntensity = night * 2.5; this.redMat.emissiveIntensity = night * 1.6;
    if (this.bk && this.bk.size) {   // breakfast strip opening hours + morning stove smoke
      const hr = this.atmo.hour ?? 12; for (const g of this.bk.values()) this._bkApply(g, hr);
      if (this.smokeMat) { const U = this.smokeMat.uniforms; U.uTime.value = now / 1000; U.uLight.value = 1 - night * 0.75; U.uAmt.value = hr < 11 ? 1 : 0.35; }
    }
    if (this.forkMat) { this.forkMat.color.setRGB(...FORK_HOUSE.day.map((v, i) => v + (FORK_HOUSE.night[i] - v) * night)); if (this.forkTint) this.forkMat.color.multiply(this.forkTint); if (FORK_HOUSE.tramMen && FORK_HOUSE.tramMen.warmLit) { this.forkMat.emissive.setRGB(0.5, 0.48, 0.38); this.forkMat.emissiveIntensity = night * 0.16; } }   // r14c: 0.62 burnt to white; photo cream ~#cdbf9f. NOBAR: facade washed warm by its interior / wall lamps (owner photo); g11 L2: flat fill cut 0.5 -> 0.16 (it read as uniform light grey #c5bcae), the gradients come from the forkWash uplights
    // new building cells inside the zone streamed in -> rebuild
    const cs = this.buildings.cells.size; if (cs !== this._cellN) { this._cellN = cs; if (!this.dirty) this.dirtyT = now; this.dirty = true; }
    // rebuild once streaming is idle — or after 1.2 s, since a moving camera can keep the loader busy indefinitely
    if (this.dirty && (!this.buildings.loading.size || now - this.dirtyT > 1200)) {
      this.dirty = false;
      const sig = this._collect();
      if (sig !== this._sig) { this._sig = sig; try { this.rebuild(); } catch (e) { this.lastError = e.stack; console.error('[arch] rebuild failed', e); } }
    }
  }
  // zone buildings: centroid inside the zone (rules.json hero contract), mapped only (gen_infill lots excluded)
  _collect() {
    this.set = new Map(); this.occupied = [];
    for (const [, c] of this.buildings.cells) for (const b of c.list) {
      const xs = b.xs || b.p; if (!xs || xs.length < 6) continue;
      let cx = 0, cz = 0; const n = xs.length / 2; for (let i = 0; i < n; i++) { cx += xs[i * 2]; cz += xs[i * 2 + 1]; } cx /= n; cz /= n;
      if (!this.inZone(cx, cz)) continue;
      if (b.inf) continue;
      if (b.skip) { this.occupied.push(b); continue; }   // landmark-replaced footprints (OTR) still occupy their plot
      if (b.xs) this.set.set(b.id || b, b);
    }
    return [...this.set.keys()].sort().join(',') + '|' + this.occupied.length;
  }
  _gy(x, z) {
    const s = this.street && this.street.groundAt(x, z); if (s != null) return s;
    return Math.max(this.hf.height(x, z), (this.roads.query(x, z, 0)?.y ?? -1e9) - 0.04);
  }
  // s along TCĐ (0 = Khu Hòa Bình, 319.6 = PĐP) and side R/L facing downhill (NOTES §11.0)
  tcd(x, z) {
    if (!this._tcd) {
      const ways = [99661165, 1073349601].map(id => this.roads.list.find(r => r.id === id)).filter(Boolean); const pts = [];
      ways.forEach((r, k) => { for (let i = k ? 1 : 0; i < r.n3; i++) pts.push([r.p[i * 3], r.p[i * 3 + 2]]); });
      const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      this._tcd = { pts, S };
    }
    const { pts, S } = this._tcd; let best = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (!best || d < best.d) best = { d, s: S[i - 1] + t * Math.sqrt(L2), side: ((x - a[0]) * (-dz) + (z - a[1]) * dx) > 0 ? 'R' : 'L' };
    }
    return best || { d: 1e9, s: -1, side: 'R' };
  }
  rebuild() {
    const t0 = performance.now();
    for (const o of [...this.group.children]) { this.group.remove(o); if (!o.isInstancedMesh) o.geometry?.dispose(); }
    this.A = {}; for (const k of Object.keys(this.M)) this.A[k] = new Acc();
    this.IA = { P: [], R: [], X: [], L: [], I: [] }; // interior quads
    this.pl = new Placer(this.kit);
    this.signs = []; this.signEntries = new Map(); this.signList = []; this.festoons = []; this.glows = []; this.murals = [];
    this.fronts = []; // shopfront positions for street life
    this.frontEdges = []; this.lotDbg = []; this.lotEdges = [];   // QA: street-front edges, per-lot proportions, lot party walls (proportion grid)
    this.catCount = {}; this.venueUsed = new Set(); this.festElig = 0; this.festCount = 0; this.bkIdx = 0; this.bkUsed = new Set(); this.tpUsed = new Set(); this.bk = new Map(); this.bkVenueHours = {}; this.bkStove = new Set(); this.lanePanels = 0; this.openBays = 0;
    // OSM 1314373899 (VIETNAM CHOCOLAND, across from MIYAEN): setback trimmed to match the owner photo vantage (gate g7, owner
    // photos miy_y2s / miyaen_67_dusk were taken where the OSM front stood). Front edge moved 1.5 m back (east) along its normal.
    { const b = this.set.get(1314373899); if (b && b.xs && !b._trim) {
      const Ax = -281.61, Az = -202.45, nx = -0.955, nz = 0.298, pts = []; for (let i = 0; i < b.xs.length; i += 2) pts.push([b.xs[i], b.xs[i + 1]]);
      const k = clipPoly(clipPoly(pts, p => -1.5 - ((p[0] - Ax) * nx + (p[1] - Az) * nz)), p => -0.5 - ((p[0] + 280.18) * 0.2945 + (p[1] + 202.89) * 0.9557));   // g9 D1: north side wall also 0.5 m back (solved dusk camera at -281.66, -202.69)
      if (k.length >= 3) { const xs = k.flat(); b.xs = xs; if (b.p) b.p = xs; if (b.bb) { const X = k.map(p => p[0]), Z = k.map(p => p[1]); b.bb = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; } if (b.cx != null) { b.cx = k.reduce((s, p) => s + p[0], 0) / k.length; b.cz = k.reduce((s, p) => s + p[1], 0) / k.length; } b._trim = true; } } }
    const real = [...this.set.values()].filter(b => b.xs && !b.skip).sort((a, b) => (a.id || 0) - (b.id || 0));
    this.fork = this._forkSite();
    this.infill = this._infill(real);
    const list = real.concat(this.infill);
    this._assignVenues(list);
    // street surfaces first: plot terraces decide the ground-floor level of the inferred plots
    this.zebras = this._zebraSites();
    const clipB = list.concat(this.occupied); if (this.fork) clipB.push({ xs: this.fork.clip });
    this.streetStats = this.street.build({ inZone: (x, z) => this.inZone(x, z), buildings: clipB, lots: this.lots, seed: 99 });
    for (const L of this.lots) {
      const pl = this.street.plots.find(p => p.road === L.road && p.side === L.side && Math.abs(p.u0 - L.u0) < 0.01);
      const b = L.b, fy = pl ? pl.T : null;
      if (fy != null) { b.b = fy; b.g = 0.02; L.plot = pl; }
      b.floor0 = b.b + b.g; b.top = b.floor0 + b.h + 1;
    }
    this.types = {};
    // proportions pass (PROPORTIONS_FIX.md): TCĐ / TBH frontages cut into nhà ống lots (tcdData LOTS + PROP_DEFAULTS);
    // ?lots=0 builds the footprints whole as before (A/B)
    let blist = list;
    if (new URLSearchParams(location.search).get('lots') !== '0') { try { blist = this._splitLots(list); } catch (e) { console.warn('arch lot split failed', e); blist = list; } }
    this.blist = blist;
    for (const b of blist) { try { this._building(b); } catch (e) { console.warn('arch building failed', b.id, e); } }
    this._nbDark = false;
    for (const b of blist) if (b.venue && b.venue.key === 'an_nhan' && b._top) { try { this._anNhanDress(b); } catch (e) { console.warn('an_nhan dress failed', e); } }
    try { this._opticFix(); } catch (e) { console.warn('optic fix failed', e); }
    for (const b of blist) if (b.venue && b.venue.key === 'chocoland' && b._top) { try { this._chocoDress(b); } catch (e) { console.warn('chocoland dress failed', e); } }
    if (this.fork) { try { this._forkHouse(this.fork); } catch (e) { console.warn('arch fork house failed', e); } }
    this._street(list);
    try { this._muralLane(); } catch (e) { console.warn('arch mural lane failed', e); }
    try { this._bkFinish(); } catch (e) { console.warn('arch breakfast strip failed', e); }
    try { this._poolMesh(); } catch (e) { console.warn('arch light pools failed', e); }
    // flush
    for (const [k, acc] of Object.entries(this.A)) {
      const g = acc.geometry(); if (!g) continue;
      const m = new THREE.Mesh(g, this.M[k]); m.castShadow = k !== 'side' && k !== 'tside' && k !== 'glass' && k !== 'led' && k !== 'forkWash' && k !== 'forkGrime'; if (k === 'forkWash' || k === 'forkGrime') m.renderOrder = 2; m.receiveShadow = k !== 'glass'; m.name = 'arch:' + k; this.group.add(m);
    }
    const I = this.IA;
    if (I.I.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(I.P, 3)); g.setAttribute('aRoom', new THREE.Float32BufferAttribute(I.R, 4));
      g.setAttribute('aAx', new THREE.Float32BufferAttribute(I.X, 3)); g.setAttribute('aLoc', new THREE.Float32BufferAttribute(I.L, 2)); g.setIndex(I.I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.M.interior); m.name = 'arch:interiors'; this.group.add(m);
    }
    this._signMesh();
    this._muralMesh();
    this._glowMesh();
    this._wires();
    const r = this.pl.build(this.group);
    this.stats = { buildings: real.length, inferredInfill: this.infill.length, types: this.types, kitDraws: r.draws, kitBaked: r.baked, kitInstances: r.inst, street: this.streetStats,
      junctions: this.street.junctionNodes, signs: this.signs.length, categories: this.catCount, venues: [...this.venueUsed], b21: this.b21 || null, muralPanels: this.lanePanels, breakfast: this.bkIdx, openBays: this.openBays, bkGroups: this.bk ? [...this.bk.values()].map(g => g.key + ':' + g.smoke.length + (g.isOpen ? ' open' : ' shut')) : null, festoonFronts: this.festCount + '/' + this.festElig, festoonGlobes: this.festGlobes || 0, lanternGlows: this.glows.length, lots: { pieces: this.lotPieces || 0, split: this.lotSplit || 0, fascias: this.lotDbg.length }, venueDbg: this.venueDbg, ms: +(performance.now() - t0).toFixed(1) };
    console.log('[arch]', JSON.stringify(this.stats));
  }

  // ---------------------------------------------------------------- one building
  _type(b, area, ob, front) {
    const r = hash((b.id || 7) | 0); const s = ob ? Math.min(ob.a1 - ob.a0, ob.b1 - ob.b0) : 10, l = ob ? Math.max(ob.a1 - ob.a0, ob.b1 - ob.b0) : 10;
    const rect = ob ? area / ob.area : 0;
    if (b.forceType) return b.forceType;
    if (area < 45 && !b.inferred) return 'kiosk';
    if (b.t === 'greenhouse') return 'greenhouse';
    if (b.l <= 2 && area < 160 && rect > 0.8 && r < 0.45) return 'old';
    if (front && front.len < 9.5 && b.l >= 2) return 'town';
    if (rect > 0.82 && area > 80 && area < 460 && b.l <= 3 && r < 0.7) return 'villa';
    if (b.l >= 4 || area > 400) return 'shop';
    return 'town';
  }
  _building(b) {
    // ARCH-TRAMMEN neighbour pass (gate RULE CHANGE: frames' neighbours must match). TM_NB: per-id storeys / wall / dark-window
    // overrides fitted to the owner fork photo (OWNER_fork_house_now_night_169) and the day ref anNhan_mexican; ids are lot-piece ids
    this._nbDark = false; this._nbNoSign = false;
    { const o = TM_NB[b.id] || (b.venue && TM_NB['tcd:' + b.venue.key]);
      if (o) { if (o.floors) { b.l = o.floors; if (b.lotP) b.lotP.floors = o.floors; if (b.h) b.h = 3.6 + (o.floors - 1) * 3.2; } if (o.wall) b.wall = o.wall; if (o.wallMat) b.wallMat = o.wallMat; this._nbDark = !!o.dark; this._nbNoSign = !!o.nosign; } }
    const hf = this.hf, xs = b.xs, n = xs.length / 2;
    const area = Math.abs(signedArea(xs)), ob = obb(xs);
    const R = rng((b.id || 99) * 2654435761);
    // which edges face a street?
    const edges = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx;
      let road = null; for (const o of [4, 7, 10, 14]) { road = this.roads.query((ax + bx) / 2 + nx * o, (az + bz) / 2 + nz * o, 0.5); if (road) { road.off = o; break; } }
      edges.push({ ax, az, bx, bz, L, dx, dz, nx, nz, road });
    }
    let front = null; for (const e of edges) if (e.road && (!front || e.road.off < front.road.off || (e.road.off === front.road.off && e.L > front.L))) front = e;
    if (b.tcdFront) {   // hand-placed / re-pinned OTR-block lots (r7): the front is the edge facing TCĐ, not the lane behind
      const tid = [99661165, 1073349601], t = edges.filter(e => e.road && e.road.road && tid.includes(e.road.road.id)).sort((a, c) => a.road.off - c.road.off || c.L - a.L)[0];
      if (t) front = t;
      else { let best = -1e9; for (const e of edges) { const mx = (e.ax + e.bx) / 2, mz = (e.az + e.bz) / 2, g = (this.tcd(mx, mz).d - this.tcd(mx + e.nx * 2, mz + e.nz * 2).d) * Math.min(e.L, 8); if (g > best) { best = g; front = e; } } }
    }
    if (b.lotP && b.frontHint) {   // lot piece: its front is the part of the split street edge (_splitLots)
      const h = b.frontHint, m = edges.filter(e => e.dx * h.dx + e.dz * h.dz > 0.99 && Math.abs(((e.ax + e.bx) / 2 - h.ax) * h.nx + ((e.az + e.bz) / 2 - h.az) * h.nz) < 0.05).sort((a, c) => c.L - a.L)[0];
      if (m) { if (!m.road) m.road = h.road; front = m; }
    }
    if (front) front.len = front.L;
    let type = this._type(b, area, ob, front);
    if (b.venue && type !== 'town' && type !== 'shop' && !(b.venue.keepType && (type === 'villa' || type === 'old'))) type = 'town';   // venues need a shop ground floor
    // keepType venues (colonial houses converted to a café / bar, e.g. Gu Coffee 02, Last Stop Bar 08): the house keeps its
    // villa / old grammar (hip roof, shuttered upper windows) and only the street ground floor opens up (_span venueGF)
    this.types[type] = (this.types[type] || 0) + 1;
    b.archType = type;
    const pal = WALL[type === 'shop' ? 'modern' : type === 'kiosk' || type === 'greenhouse' ? 'modern' : type] || WALL.town;
    const wall = (b.venue && b.venue.wall) || b.wall || pal[Math.floor(R() * pal.length)];   // venue.wall: colour read off video QEwy90 (approximate)
    const shutter = SHUTTER[Math.floor(R() * SHUTTER.length)];
    const aged = type === 'old' || R() < 0.35;
    const wallMat = b.wallMat || (aged ? 'stuccoOld' : 'stucco');
    const LP = b.lotP || null;   // nhà ống lot proportions (_splitLots / tcdData LOTS)
    const floors = Math.max(1, (LP && LP.floors) || (b.venue && b.venue.levels) || (b.l | 0));   // lot table / venue.levels: storeys counted in video QEwy90 (win over OSM levels)
    // lot GF: opening head opH, fascia on top of it; the storey holds both up to 4.4 m, a taller fascia overlaps the 1F front
    const gH = LP ? Math.min(4.4, Math.max(3.6, LP.opH + (LP.sign.gap || 0) + LP.sign.h + 0.2)) : b.gH || (type === 'villa' || type === 'old' ? 3.4 : 3.6);
    const uH = LP ? LP.uH : type === 'villa' ? 3.3 : 3.2;
    if (b.venue && b.venue.facade === 'miyaen') b.walkIn = true;   // ARCH-MIYAEN-INT: enterable lot (needs buildings.collide to honour b.walkIn; the interior registers its own walls)
    const plV = b.venue && (b.venue.plinth || b.venue.pave);   // pave (ARCH-MIYAEN req. 3): lift the GF to the pavement level only, without the B21 steps / railing / neon of plinth
    if (plV && front) {   // B21-style corner: GF on a 0.8 m plinth above the street (§11.2 #8)
      const q = this._P(front, front.L / 2, 0, 1.0), gy = this._gy(q[0], q[2]);
      if (Number.isFinite(gy) && Number.isFinite(b.b + b.g) && b.b + b.g < gy + plV) { if (b._g0 === undefined) b._g0 = b.g; b.g = gy + plV - b.b; }
    }
    const floor0 = b.b + b.g;
    if (b.venue && b.venue.pave && front) {   // MIYAEN-INT walk test r3: paving + walkable ground from the a3 front plane (o 1.0) out to the pavement (o 2.6) at floor0 + 0.15
      const o0 = 0.95, o1 = 2.6, yT = floor0 + 0.15, Pv = (u, o) => this._P(front, u, yT, o);
      const gys = [[0, o0], [front.L, o0], [0, o1], [front.L, o1]].map(([u, o]) => { const q = this._P(front, u, 0, o); return this._gy(q[0], q[2]); }).filter(Number.isFinite);
      const yB = Math.min(yT - 0.3, ...gys) - 0.2;
      this.A.stone.obox(this._P(front, front.L / 2, (yT + yB) / 2, (o0 + o1) / 2), [front.dx, 0, front.dz], [0, 1, 0], [front.nx, 0, front.nz], front.L / 2 + 0.05, (yT - yB) / 2, (o1 - o0) / 2, [0.62, 0.61, 0.58], 1);
      const pa = Pv(-0.05, o0), pb = Pv(front.L + 0.05, o0), pc = Pv(front.L + 0.05, o1), pd = Pv(-0.05, o1);
      this.street._addTri(pa, pb, pc); this.street._addTri(pa, pc, pd);
    }
    const top = floor0 + gH + (floors - 1) * uH; b._top = top; b._floor0 = floor0; b._gH = gH; b._uH = uH;
    const flat = type === 'town' || type === 'shop';
    // street address along TCĐ (for venue / category placement; NOT by house-number parity, NOTES §1)
    const fm = front ? [(front.ax + front.bx) / 2, (front.az + front.bz) / 2] : [b.cx || xs[0], b.cz || xs[1]];
    const ad = this.tcd(fm[0], fm[1]);
    const venue = b.venue || null;   // assigned once per rebuild by _assignVenues
    const st = { b, type, wall, wallMat, shutter, floors, gH, uH, floor0, top, R, front, flat, s: ad.d < 30 ? ad.s : -1, side: ad.side, venue, LP };
    const NF = NEIGH[b.id] || (b.venue && NEIGH['tcd:' + b.venue.key]);   // neighbour override hook (OSM id, or 'tcd:' + tcdData venue key for infill / assigned lots) (ARCH-MIYAEN tcdNeighbours.js): returns true to skip the generic build
    if (NF && front) {
      let done = false;
      try { done = NF(this, st, front, { U0: 0, U1: front.L, col: st.wall, wallMat: st.wallMat }, edges) === true; } catch (err) { console.warn('tcdNeighbours override failed', b.id, err); }
      if (done) return;
    }
    if (venue && venue.build === 'stoneCorner') { this._stoneCorner(st, edges); this._flatRoof(xs, edges, st.top, st); return; }
    // MIYAEN left strip u > venue.upU is single-storey (owner frontal Y2: sky above the tiled annex roof); see _cutFlush
    const cutU = venue && venue.upU && front && floors > 1 ? venue.upU : 0;
    if (cutU) { let oMin = 0; for (let i = 0; i < xs.length; i += 2) oMin = Math.min(oMin, (xs[i] - front.ax) * front.nx + (xs[i + 1] - front.az) * front.nz); this._cut = { e: front, u: cutU, y: floor0 + gH, oMin, mark: this._cutMarks() }; }
    // ----- walls per edge
    let uAcc = 0;
    for (const e of edges) {
      const yb = Math.min(hf.height(e.ax, e.az), hf.height(e.bx, e.bz)) - 0.4;
      const isFront = e === front || (e.road && e.road.off <= 7);
      // downhill plots: the ground falls behind the frontage -> 1-2 lower storeys show on rear / side walls (NOTES §9 item 3)
      const nLow = !isFront && type !== 'kiosk' ? Math.min(2, Math.floor((floor0 - yb - 0.6) / 3.0)) : 0;
      if (nLow > 0) this._lowerFloors(e, st, nLow, uAcc);
      this._plinth(e, yb, floor0 - Math.max(0, nLow) * 3.0, st, uAcc);
      this._facade(e, st, uAcc, isFront);
      uAcc += e.L;
    }
    let xr = xs, obr = ob;
    if (cutU) {
      this._cutFlush(); this._cut = null;
      const Uf = (p) => (p[0] - front.ax) * front.dx + (p[2] - front.az) * front.dz, pts = [];
      for (let i = 0; i < xs.length; i += 2) pts.push([xs[i], 0, xs[i + 1]]);
      const keep = clipPoly(pts, p => cutU - Uf(p)), strip = clipPoly(pts, p => Uf(p) - cutU);
      xr = keep.flatMap(p => [p[0], p[2]]); obr = obb(xr);
      const yC = floor0 + gH, on = keep.filter(p => Math.abs(Uf(p) - cutU) < 1e-4);
      if (on.length === 2) {   // new upper side wall on the cut line, facing the low strip
        const [p, q] = on, ex = [front.dx, 0, front.dz], Lw = Math.hypot(q[0] - p[0], q[2] - p[2]);
        this.A[wallMat].quad([p[0], yC, p[2]], [q[0], yC, q[2]], [q[0], top + 0.05, q[2]], [p[0], top + 0.05, p[2]], [[0, yC / 2], [Lw / 2, yC / 2], [Lw / 2, (top + 0.05) / 2], [0, (top + 0.05) / 2]], wall, ex);
        this.A.concrete.obox([(p[0] + q[0]) / 2, top - 0.05, (p[2] + q[2]) / 2], ex, [0, 1, 0], [(q[0] - p[0]) / Lw, 0, (q[2] - p[2]) / Lw], 0.08, 0.12, Lw / 2, [0.75, 0.74, 0.7], 2);
      }
      for (let i = 1; i < strip.length - 1; i++) {   // flat roof slab over the single-storey strip (its front 3 m is under ARCH-MIYAEN's annex pent)
        const a = strip[0], b2 = strip[i], c2 = strip[i + 1];
        this.A.concrete.tri([a[0], yC + 0.04, a[2]], [b2[0], yC + 0.04, b2[2]], [c2[0], yC + 0.04, c2[2]], [[a[0] / 2, a[2] / 2], [b2[0] / 2, b2[2] / 2], [c2[0] / 2, c2[2] / 2]], [0.5, 0.49, 0.47], [0, 1, 0]);
      }
    }
    // ----- roof
    if (st.venue && st.venue.roofKind) this._pitched(xr, obr, top, st, st.venue.roofKind);   // venue.roofKind override (MIYAEN: hip)
    else if (type === 'villa' || type === 'old') this._pitched(xs, ob, top, st, type === 'villa' ? 'hip' : 'gable');
    else if (type === 'kiosk' || type === 'greenhouse') this._mono(xs, ob, top, st);
    else this._flatRoof(xs, edges, top, st);
  }

  _P(e, u, y, o = 0) { return [e.ax + e.dx * u + e.nx * o, y, e.az + e.dz * u + e.nz * o]; }
  _rect(acc, e, u0, u1, y0, y1, o, col, tile, uBase = 0, hint = null) {
    const P = this._P.bind(this);
    acc.quad(P(e, u0, y0, o), P(e, u1, y0, o), P(e, u1, y1, o), P(e, u0, y1, o),
      [[(uBase + u0) / tile, y0 / tile], [(uBase + u1) / tile, y0 / tile], [(uBase + u1) / tile, y1 / tile], [(uBase + u0) / tile, y1 / tile]], col, hint || [e.nx, 0, e.nz]);
  }
  _band(acc, e, y, h, d, col, ext = 0.0) {
    // projecting horizontal band (cornice / slab edge) along the edge: front, top, bottom faces + end caps
    const P = this._P.bind(this), u0 = -ext, u1 = e.L + ext;
    acc.quad(P(e, u0, y, d), P(e, u1, y, d), P(e, u1, y + h, d), P(e, u0, y + h, d), [[u0, 0], [u1, 0], [u1, h], [u0, h]], col, [e.nx, 0, e.nz]);
    acc.quad(P(e, u0, y + h, 0), P(e, u1, y + h, 0), P(e, u1, y + h, d), P(e, u0, y + h, d), [[u0, 0], [u1, 0], [u1, d], [u0, d]], col, [0, 1, 0]);
    acc.quad(P(e, u0, y, 0), P(e, u1, y, 0), P(e, u1, y, d), P(e, u0, y, d), [[u0, 0], [u1, 0], [u1, d], [u0, d]], col, [0, -1, 0]);
  }
  _lowerFloors(e, st, nLow, uAcc) {
    const wallAcc = this.A[st.wallMat], col = st.wall.map(v => v * 0.96), tile = 2.0;
    for (let f = 1; f <= nLow; f++) {
      const y0 = st.floor0 - f * 3.0, y1 = y0 + 3.0, nb = Math.max(1, Math.round(e.L / 3.4)), w = e.L / nb;
      for (let k = 0; k < nb; k++) {
        const u0 = k * w, u1 = u0 + w, uc = (u0 + u1) / 2, q = this._P(e, uc, 0, 0.6), g = this.hf.height(q[0], q[2]);
        if (w < 1.8 || g > y0 + 0.75 || st.R() < 0.2) { this._rect(wallAcc, e, u0, u1, y0, y1, 0, col, tile, uAcc); continue; }
        const W = Math.min(1.2, w - 0.8), ou0 = uc - W / 2, ou1 = uc + W / 2, oy0 = y0 + 0.9, oy1 = y0 + 2.3;
        this._rect(wallAcc, e, u0, ou0, y0, y1, 0, col, tile, uAcc); this._rect(wallAcc, e, ou1, u1, y0, y1, 0, col, tile, uAcc);
        this._rect(wallAcc, e, ou0, ou1, y0, oy0, 0, col, tile, uAcc); this._rect(wallAcc, e, ou0, ou1, oy1, y1, 0, col, tile, uAcc);
        this.pl.add('win_plain', this._P(e, uc, oy0, 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [W / 1.2, 1.4 / 1.4, 1], st.shutter);
        this._interior(e, ou0, ou1, oy0, oy1, -0.2, (st.b.id || 1) * 3 + f * 71 + Math.round(uc * 13));
      }
      this._bandSpan(this.A.concrete, e, 0, e.L, y1 - 0.12, 0.24, 0.08, col.map(v => v * 0.97), 0.08);
    }
  }
  _plinth(e, yb, floor0, st, uAcc) {
    if (floor0 - yb < 0.05) return;
    const mat = st.type === 'villa' || st.type === 'old' ? 'stone' : st.R() < 0.5 ? 'stone' : 'concrete';
    const col = mat === 'stone' ? [1, 1, 1] : st.wall.map(v => v * 0.8);
    this._rect(this.A[mat], e, 0, e.L, yb, floor0, 0.03, col, mat === 'stone' ? 0.85 : 2, uAcc);
    // top coping of the plinth
    this._band(this.A.concrete, e, floor0 - 0.08, 0.08, 0.09, [0.85, 0.84, 0.8], 0.09);
  }
  _facade(e, st, uAcc, isFront) {
    const R = st.R;
    e.spans = [];
    if (isFront) this.frontEdges.push({ e, id: st.b.id, venue: st.venue ? st.venue.key : null, type: st.type, floor0: st.floor0, top: st.top, s: st.s, side: st.side });   // QA: proportion grid (tcd-proportions)
    if (isFront && e === st.front && st.LP) {   // one nhà ống lot (_splitLots): full-width GF opening + fascia, party-wall pilasters
      const LP = st.LP, sp = { U0: 0, U1: e.L, col: st.wall, wallMat: st.wallMat, scheme: R(), ph: LP.key !== null || LP.sliver ? 0.95 : 0.95 + (R() < 0.3 ? 0.5 + R() * 0.8 : 0), lot: true };
      if (LP.sliver) { sp.sliver = true; e.spans.push(sp); this._span(e, sp, st, uAcc, true); }
      else this._plotSpans(e, sp, st, uAcc);
      for (const [u, w] of [[0, LP.wallA], [e.L, LP.wallB]]) {
        if (!w) continue;
        this.A.concrete.obox(this._P(e, u, (st.floor0 + st.top) / 2 + 0.2, 0.04), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], 0.12, (st.top - st.floor0) / 2 + 0.6, 0.05, [0.75, 0.74, 0.7], 2);
        const q = this._P(e, u, st.floor0, 0); this.lotEdges.push({ x: q[0], y: q[1], z: q[2], id: st.b.lotOf, key: LP.key });
      }
    } else if (isFront && e === st.front && st.venue && st.venue.pair && !this.venueUsed.has(st.venue.key)) { this._pairSpans(e, st, uAcc); return; }
    else if (isFront && (st.type === 'town' || st.type === 'shop') && e.L > 7.5 && !(st.venue && st.venue.facade && e === st.front)) {   // MIYAEN: one façade over the whole frontage (V2 318 s)
      // a street frontage is a row of individual plots (nhà ống): own width, colour, render, upper-floor scheme
      const cuts = [0]; let u = 0;
      while (e.L - u > 9) { u += 3.8 + R() * 2.4; cuts.push(u); }
      cuts.push(e.L);
      let prev = -1;
      for (let i = 0; i < cuts.length - 1; i++) {
        let ci; do { ci = Math.floor(R() * WALL.town.length); } while (ci === prev); prev = ci;
        const sp = { U0: cuts[i], U1: cuts[i + 1], col: WALL.town[ci], wallMat: R() < 0.4 ? 'stuccoOld' : 'stucco', scheme: R(), ph: 0.95 + (R() < 0.35 ? 0.6 + R() * 1.2 : 0) };
        this._plotSpans(e, sp, st, uAcc);
        if (i > 0) this.A.concrete.obox(this._P(e, cuts[i], (st.floor0 + st.top) / 2 + 0.2, 0.04), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], 0.12, (st.top - st.floor0) / 2 + 0.6, 0.05, [0.75, 0.74, 0.7], 2);
      }
    } else {
      const sp = { U0: 0, U1: e.L, col: st.wall, wallMat: st.wallMat, scheme: R(), ph: 0.95 };
      if (isFront && (st.type === 'town' || st.type === 'shop')) this._plotSpans(e, sp, st, uAcc);
      else if (isFront && e === st.front && st.venue && st.venue.keepType && !this.venueUsed.has(st.venue.key)) { sp.sign = this._pickSign(st, sp, e); sp.venueGF = true; e.spans.push(sp); this._span(e, sp, st, uAcc, isFront); }
      else { e.spans.push(sp); this._span(e, sp, st, uAcc, isFront); }
    }
    const townSide = (st.type === 'town' || st.type === 'shop') && !isFront && !(e.road && e.road.off <= 10);
    if (townSide && e.blank && R() < 0.6) { if (!(st.venue && st.venue.noBalc)) {   // g22: An Nhàn flank is clad dark brown (No. 71 strip), no brick patch
      const y0 = st.floor0 + st.gH + 0.4, y1 = st.top - 0.3; if (y1 > y0 + 1) this._rect(this.A.brick, e, e.L * 0.15, e.L * 0.75, y0, y1, 0.015, [1, 1, 1], 1, 0); }
    } else if (townSide && e.blank && e.L > 4 && R() < 0.3) { // original invented mural on a blank party wall
      const y0 = st.floor0 + 0.6, y1 = Math.min(st.top - 0.4, y0 + Math.min(6, e.L * 0.7)); if (y1 > y0 + 1.5) this.murals.push({ e, u0: e.L * 0.12, u1: e.L * 0.88, y0, y1, o: 0.02, id: Math.floor(R() * 4) });
    }
    if (R() < 0.6) for (let y = st.floor0; y < st.top - 0.5; y += 1) this.pl.add('downpipe_1m', this._P(e, 0.25, y, 0.08), [e.dx, 0, e.dz], [e.nx, 0, e.nz]);
  }
  // two real shopfronts on one footprint (video QEwy90: NGỦ + The Choco, Hoa Hạnh + Tinh Dầu): the pair venue takes the
  // uphill half (smaller s), the footprint's own venue the downhill half. Split at the middle (INFERRED, M).
  _pairSpans(e, st, uAcc) {
    const v = st.venue, v2 = VENUES.find(q => q.key === v.pair), R = st.R;
    const sA = this.tcd(e.ax, e.az).s, sB = this.tcd(e.bx, e.bz).s, um = e.L * 0.5;
    const halves = v2 ? (sA <= sB ? [[0, um, v2], [um, e.L, v]] : [[0, um, v], [um, e.L, v2]]) : [[0, e.L, v]];
    for (const [U0, U1, vv] of halves) {
      this.venueUsed.add(vv.key); this.catCount[vv.kind] = (this.catCount[vv.kind] || 0) + 1;
      const sign = vv.kind === 'shuttered' ? { cat: 'shuttered', name: vv.name, sub: vv.sub, bg: vv.bg, fg: vv.fg, style: vv.style, venue: vv.key, grille: vv.grille } :
        { cat: vv.kind, name: vv.name, sub: vv.sub, bg: vv.bg, fg: vv.fg, style: vv.style, venue: vv.key, hours: vv.hours, goods: vv.goods };
      const sp = { U0, U1, col: vv.wall || st.wall, wallMat: st.wallMat, scheme: R(), ph: 0.95, sign, front: vv.front };
      if (st.type !== 'town' && st.type !== 'shop') sp.venueGF = true;
      e.spans.push(sp); this._span(e, sp, st, uAcc, true);
    }
  }
  // one street plot: pick its business (venue table or category shares), maybe split off a basement stair bay
  _plotSpans(e, sp, st, uAcc) {
    const R = st.R;
    sp.sign = this._pickSign(st, sp, e);
    if (st.venue && st.venue.front) sp.front = st.venue.front;
    else if (sp.sign && sp.sign.cat === 'bar' && R() < 0.6) sp.front = ['charred', 'timber', 'steel', 'oxblood'][Math.floor(R() * 4)];
    else if (sp.sign && sp.sign.cat === 'cafe' && R() < 0.25) sp.front = ['timber', 'stone'][Math.floor(R() * 2)];
    const W = sp.U1 - sp.U0;
    // downhill side: ~1 plot in 6 has a basement stair (black frame, 1.2 m, lit sign), NOTES §1 / §10
    const down = (st.b.lot && st.b.lot.plot && st.b.lot.plot.cross < -0.8) || (st.b.downhill);
    if (down && W > 4.2 && R() < 0.22 && !st.venue) {
      const sb = { U0: sp.U0, U1: sp.U0 + 1.7, col: sp.col, wallMat: sp.wallMat, scheme: sp.scheme, ph: sp.ph, basement: true };
      const rest = Object.assign({}, sp, { U0: sp.U0 + 1.7 });
      e.spans.push(sb, rest); this._basement(e, sb, st, uAcc); this._span(e, sb, st, uAcc, true); this._span(e, rest, st, uAcc, true);
      return;
    }
    e.spans.push(sp); this._span(e, sp, st, uAcc, true);
  }
  _pickSign(st, sp, e) {
    const R = st.R, s = st.s;
    if (st.venue && !this.venueUsed.has(st.venue.key) && (!(st.LP || st.b.tcdFront) || !e || e === st.front)) { this.venueUsed.add(st.venue.key); const v = st.venue; this.catCount[v.kind] = (this.catCount[v.kind] || 0) + 1; return v.kind === 'shuttered' ? (v.name && !v.graffiti && (st.LP || v.shutter) ? { cat: 'shuttered', name: v.name, sub: v.sub, bg: v.bg, fg: v.fg, style: v.style, venue: v.key, grille: v.grille } : { cat: 'shuttered', grille: v.grille }) : { cat: v.kind, name: v.name, sub: v.sub, bg: v.bg, fg: v.fg, style: v.style, venue: v.key, hours: v.hours, goods: v.goods, room: v.room, layout: v.layout }; }
    // TBH breakfast strip (§11.2 #11): a plot facing TBH / the connector takes the real shop whose OSM point lies in
    // its frontage (along-edge within the plot ±1 m, up to 14 m back); plots with no POI fall through to the shares
    if (e && e.road && e.road.road && TBH_ROADS.includes(e.road.road.id) && sp) {
      this.bkUsed = this.bkUsed || new Set();
      for (let q = 0; q < BREAKFAST.length; q++) {
        if (this.bkUsed.has(q)) continue;
        const n = BREAKFAST[q], rx = n.x - e.ax, rz = n.z - e.az, u = rx * e.dx + rz * e.dz, o = rx * e.nx + rz * e.nz;
        if (u >= sp.U0 - 1 && u <= sp.U1 + 1 && Math.abs(o) <= 14) {
          this.bkUsed.add(q); this.bkIdx++;
          return { cat: 'breakfast', name: n.name, sub: n.sub, bg: n.bg, fg: n.fg, style: n.style, venue: 'bk' + q };
        }
      }
      this.tpUsed = this.tpUsed || new Set();
      for (let q = 0; q < TBH_POINTS.length; q++) {   // other verified TBH fronts (tcdData TBH_POINTS)
        if (this.tpUsed.has(q)) continue;
        const n = TBH_POINTS[q], rx = n.x - e.ax, rz = n.z - e.az, u = rx * e.dx + rz * e.dz, o = rx * e.nx + rz * e.nz;
        if (u >= sp.U0 - 1 && u <= sp.U1 + 1 && Math.abs(o) <= 14) { this.tpUsed.add(q); this.venueUsed.add('tp' + q); return { cat: n.kind, name: n.name, sub: n.sub, bg: n.bg, fg: n.fg, style: n.style, venue: 'tp' + q, hours: n.hours }; }
      }
    }
    // filmed crest (video QEwy90 11:00-12:40, s < 66 on TCĐ): every open front there is a named venue in tcdData; the
    // remaining unnamed fronts were shut grilles / shutters at ~21:00 -> no invented business names on this stretch
    if (s >= 0 && s < 66 && !(e && e.road && e.road.road && TBH_ROADS.includes(e.road.road.id))) { this.catCount.shuttered = (this.catCount.shuttered || 0) + 1; return { cat: 'shuttered' }; }
    // shares (NOTES §9 item 1); bars concentrate at s 120-210 and the PĐP corner
    const inBar = s >= BAR_S[0] && s <= BAR_S[1] || s > 295;
    const w = {}; for (const [k, c] of Object.entries(CATEGORIES)) w[k] = c.share;
    if (inBar) w.bar = 0.45; else if (s >= 0) w.bar = 0.04; else w.bar = 0.08;
    if (s < 0) { w.restaurant += 0.1; w.tour = 0.02; }
    let tot = 0; for (const k in w) tot += w[k]; let x = R() * tot, cat = 'cafe';
    for (const k in w) { x -= w[k]; if (x <= 0) { cat = k; break; } }
    this.catCount[cat] = (this.catCount[cat] || 0) + 1;
    if (cat === 'shuttered') return { cat };
    const L = CATEGORIES[cat].names, n = L[Math.floor(R() * L.length)];
    return { cat, name: n[0], sub: n[1], bg: n[2], fg: n[3], style: n[4] };
  }
  _signEntry(sg, aspect = 4) {
    const ab = Math.round(aspect * 2) / 2, key = [sg.name, sg.sub || '', sg.style, ab, sg.fg || '', sg.nightFg || '', sg.font || '', sg.bg || '', sg.layout || '', sg.outline || ''].join('|'); let id = this.signEntries.get(key);
    if (id === undefined) { id = this.signEntries.size; if (id >= SIGN_SLOTS - 1) return SIGN_SLOTS - 1; this.signEntries.set(key, id); (this.signList || (this.signList = []))[id] = Object.assign({}, sg, { aspect: ab }); }
    return id;
  }
  // night material of a sign: neon / gold as styled, painted boards front-lit (low glow), light-background lightboxes 'pale'
  _signStyle(sg, type) {
    if (sg.style === 'neon' || sg.style === 'gold') return sg.style;
    if (type === 'board' || sg.style === 'board') return 'board';
    const c = hexRGB(sg.bg || '#000000'); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.6 ? 'pale' : 'lightbox';
  }
  // lot fascia (PROPORTIONS_FIX sec. 2 / 5): a box on the GF opening head, lot width - 0.2, LOTS sign.h / depth; sg null = plain board
  _fascia(e, sp, st, y, sg) {
    if (this._nbNoSign) return;   // g48: TM_NB nosign lots
    const LP = st.LP, S = LP.sign, W = sp.U1 - sp.U0, w = Math.max(0.8, W - 0.2), h = S.h, uc = (sp.U0 + sp.U1) / 2, ys = y + (S.gap || 0);   // gap: plain wall band under the box (LOTS sign.gap)
    let entry = -1, style = 'board', body;
    if (sg) { entry = this._signEntry(sg, w / h); style = this._signStyle(sg, S.type); body = hexRGB(sg.bg || '#333333').map(v => v * 0.62); }
    else body = sp.col.map(v => v * 0.42 + 0.05);
    this.signs.push({ e, u: uc, y: ys, w, h, entry, style, box: Math.max(0.08, S.d), body });
    this.lotDbg.push({ venue: (sg && sg.venue) || (st.venue && st.venue.key) || LP.key, key: LP.key, e, U0: sp.U0, U1: sp.U1, floor0: st.floor0, gfHead: y, signBot: ys, signTop: ys + h, top: st.top, named: !!sg, s0: LP.s0, s1: LP.s1, floors: st.floors, gH: +st.gH.toFixed(2), conf: LP.conf });
  }
  _basement(e, sp, st) {
    // stair down into the building: opening 1.2 m, 10 risers to -1.9 m, black steel frame, dark well, lit sign above
    const A = this.A, P = this._P.bind(this), uc = (sp.U0 + sp.U1) / 2, W = 1.2, y0 = st.floor0, nR = 10, h = 1.9 / nR, run = 0.27;
    const ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz], dark = [0.07, 0.07, 0.075];
    for (let k = 0; k < nR; k++) { const top = y0 - (k + 1) * h, d = -(k + 0.5) * run - 0.05; A.concrete.obox(P(e, uc, top - 0.1, d), ex, ey, ez, W / 2, 0.1, run / 2, [0.35, 0.35, 0.36], 1); }
    const D = nR * run + 0.3;
    for (const sg of [-1, 1]) A.concrete.obox(P(e, uc + sg * (W / 2 + 0.05), y0 - 0.6, -D / 2), ex, ey, ez, 0.05, 1.5, D / 2, dark, 2);
    A.concrete.obox(P(e, uc, y0 - 0.95, -D - 0.05), ex, ey, ez, W / 2 + 0.1, 1.2, 0.05, dark, 2);
    A.concrete.obox(P(e, uc, y0 + 2.3, -D / 2), ex, ey, ez, W / 2 + 0.1, 0.05, D / 2, dark, 2);
    // black frame
    for (const sg of [-1, 1]) A.concrete.obox(P(e, uc + sg * (W / 2 + 0.04), y0 + 1.15, 0.03), ex, ey, ez, 0.05, 1.2, 0.06, [0.05, 0.05, 0.05], 2);
    A.concrete.obox(P(e, uc, y0 + 2.36, 0.03), ex, ey, ez, W / 2 + 0.09, 0.06, 0.06, [0.05, 0.05, 0.05], 2);
    const name = BASEMENT_NAMES[Math.floor(st.R() * BASEMENT_NAMES.length)];
    this.signs.push({ e, u: uc, y: y0 + 2.5, w: 1.5, h: 0.42, entry: this._signEntry({ name, sub: 'basement bar ↓', bg: '#0c0c0e', fg: '#ffcf7a', style: 'neon' }), style: 'neon', o: 0.1 });
    sp.basementDone = true;
  }
  _span(e, sp, st, uAcc, isFront) {
    const A = this.A, R = st.R, wallAcc = A[sp.wallMat], col = sp.col, W = sp.U1 - sp.U0;
    const plot = isFront && (st.type === 'town' || st.type === 'shop' || !!sp.lot), vgf = isFront && !!sp.venueGF;
    const LP = sp.lot ? st.LP : null, lotGF = !!LP && !sp.sliver;   // nhà ống lot: one full-width GF opening under a fascia (PROPORTIONS_FIX §2)
    const signTop = LP ? st.floor0 + LP.opH + (LP.sign.gap || 0) + LP.sign.h : -1e9;   // sign.gap: wall band between opening head and fascia (tcd-stageC, Góc 11-20 / 11-25)
    const bayW = isFront ? (st.type === 'villa' ? 3.0 : 3.4) : 3.8;
    const nb = plot ? (W < (LP ? 7 : 5.4) ? 1 : 2) : Math.max(1, Math.round(W / bayW)), w = W / nb;
    const townSide = (st.type === 'town' || st.type === 'shop') && !isFront && !(e.road && e.road.off <= 10);
    const blankSide = townSide && R() < 0.75; e.blank = blankSide;
    const tile = sp.wallMat === 'stuccoOld' ? 2.5 : 2.0;
    const doorBay = Math.floor(nb / 2);
    const balcPlot = plot && !(st.venue && st.venue.noBalc) && (sp.scheme < 0.65 || !!(st.venue && st.venue.balcony));
    const redGlass = (vgf || lotGF) && st.venue && st.venue.front === 'redGlass';   // 08 TCĐ Saigon Chill: red-framed, fully glazed GF (video 12:30)
    for (let f = 0; f < st.floors; f++) {
      const y0 = st.floor0 + (f === 0 ? 0 : st.gH + (f - 1) * st.uH), y1 = y0 + (f === 0 ? st.gH : st.uH);
      if (isFront && f === 1 && st.venue && st.venue.glaze1) {   // MEXICAN 1F: one dark-green glazed front over the full width (V1 474 / 478 s, V2 331 s)
        const g0 = sp.U0 + 0.25, g1 = sp.U1 - 0.25, ya = y0 + 0.45, yb = y1 - 0.75;
        this._rect(wallAcc, e, sp.U0, g0, y0, y1, 0, col, tile, uAcc); this._rect(wallAcc, e, g1, sp.U1, y0, y1, 0, col, tile, uAcc);
        this._rect(wallAcc, e, g0, g1, y0, ya, 0, col, tile, uAcc); this._rect(wallAcc, e, g0, g1, yb, y1, 0, col, tile, uAcc);
        this._interior(e, g0, g1, ya, yb, -0.2, (st.b.id || 1) * 7 + 131);
        this._glazing(e, g0, g1, ya, yb, 0.03, 1.0, st.venue.glaze1);
      } else
      for (let k = 0; k < nb; k++) {
        const u0 = sp.U0 + k * w, u1 = u0 + w, uc = (u0 + u1) / 2;
        let op = null;
        if (f === 0 && sp.basement) { // opening is cut for the stair: walls above / beside only
          const ou0 = (sp.U0 + sp.U1) / 2 - 0.65, ou1 = ou0 + 1.3;
          this._rect(wallAcc, e, u0, Math.max(u0, ou0), y0, y1, 0, col, tile, uAcc); this._rect(wallAcc, e, Math.min(u1, ou1), u1, y0, y1, 0, col, tile, uAcc);
          this._rect(wallAcc, e, ou0, ou1, y0 + 2.4, y1, 0, col, tile, uAcc); continue;
        }
        if (blankSide || w < 1.6 || (f === 0 && sp.sliver)) op = null;
        else if (f === 0 && lotGF) op = { mod: 'shop_bay', W: Math.max(1.2, w - (nb === 1 ? 2 * PROP_DEFAULTS.pier : 0.3)), H: LP.opH, sill: 0, shop: true, red: redGlass };
        else if (f === 0 && redGlass) op = { mod: 'shop_bay', W: w - 0.3, H: Math.min(st.gH - 0.5, 2.9), sill: 0, shop: true, red: true };
        else if (f === 0 && vgf && w >= 2) op = { mod: 'shop_bay', W: Math.min(w - 0.7, 3.0), H: 2.6, sill: 0, shop: true };   // converted colonial: open GF bays
        else if (f === 0 && plot) op = (nb === 2 && k === 1 && R() < 0.5) ? { mod: 'door_wood', W: 1.3, H: 2.5, sill: 0, door: true } : { mod: 'shop_bay', W: Math.min(w - 0.6, 3.8), H: 2.65, sill: 0, shop: true };
        else if (f === 0 && isFront && k === doorBay) op = { mod: st.type === 'villa' ? 'door_french' : 'door_wood', W: 1.3, H: st.type === 'villa' ? 2.4 : 2.5, sill: 0, door: true };
        else if (f > 0 && balcPlot && !(LP && y0 < signTop + 0.1)) op = { mod: 'door_french', W: Math.min(w - 0.9, nb === 1 ? 2.2 : 1.6), H: 2.4, sill: 0, balc: k === 0 || nb === 1 };
        else if (!isFront && R() < 0.25) op = { mod: 'win_small', W: 0.6, H: 0.6, sill: 1.5 };
        else if (!isFront && R() < 0.2) op = null;
        else {
          const mod = st.type === 'villa' ? 'win_villa' : st.type === 'old' ? 'win_old' : st.type === 'shop' ? 'win_modern' : (sp.scheme > 0.85 ? 'win_old' : sp.scheme > 0.75 ? 'win_plain' : 'win_modern');
          const Wd = mod === 'win_modern' ? Math.min(1.8, w - 0.8) : Math.min(1.1, w - 0.9), H = mod === 'win_modern' ? 1.5 : 1.45;
          op = { mod, W: Wd, H, sill: f === 0 ? 0.95 : 0.85 };
        }
        if (op && LP && f > 0 && y0 < signTop + 0.1) { op.sill = Math.max(op.sill, signTop - y0 + 0.15); op.balc = false; if (op.sill + 0.8 > st.uH - 0.25) op = null; else op.H = Math.min(op.H, st.uH - 0.25 - op.sill); }   // 1F window above a tall fascia
        if (op && op.W < 0.5) op = null;
        if (op && (op.mod === 'win_villa' || op.mod === 'win_old') && w < op.W * 2.05 + 0.2) op.mod = 'win_plain';
        // converted bar / café fronts: GF (and for charred timber also the 1st floor) clad (NOTES §2)
        const fr = redGlass && f === 0 ? ['concrete', [0.42, 0.06, 0.07]] : sp.front && (plot || vgf) && (f === 0 || (f === 1 && sp.front === 'charred')) ? FRONTS[sp.front] : null;
        const wA = fr ? this.A[fr[0]] : wallAcc, wC = fr ? fr[1] : col, wT = fr ? 1.2 : tile;
        if (!op) { this._rect(wA, e, u0, u1, y0, y1, 0, wC, wT, uAcc); continue; }
        const ou0 = uc - op.W / 2, ou1 = uc + op.W / 2, oy0 = y0 + op.sill, oy1 = Math.min(oy0 + op.H, y1 - 0.25);
        this._rect(wA, e, u0, ou0, y0, y1, 0, wC, wT, uAcc); this._rect(wA, e, ou1, u1, y0, y1, 0, wC, wT, uAcc);
        if (oy0 > y0) this._rect(wA, e, ou0, ou1, y0, oy0, 0, wC, wT, uAcc);
        this._rect(wA, e, ou0, ou1, oy1, y1, 0, wC, wT, uAcc);
        if (op.shop && sp.sign && sp.sign.cat === 'shuttered') { // closed plot: roller shutter down (some carry murals)
          const P0 = this._P.bind(this), oh0 = oy1 - oy0;
          const sg0 = sp.sign, grille = sg0.grille || (st.venue && st.venue.front === 'grille'), graf = st.venue && st.venue.graffiti;
          this.A.metal.quad(P0(e, ou0, oy0, 0.02), P0(e, ou1, oy0, 0.02), P0(e, ou1, oy1, 0.02), P0(e, ou0, oy1, 0.02), [[0, 0], [op.W / 2, 0], [op.W / 2, oh0 / 2], [0, oh0 / 2]], grille ? [0.3, 0.31, 0.33] : graf ? [0.6, 0.61, 0.62] : (st.venue && st.venue.shutter) || (R() < 0.5 ? [0.85, 0.7, 0.25] : [0.55, 0.56, 0.56]), [e.nx, 0, e.nz]);   // venue.shutter: MEXICAN green roller shutter (V1 474 s)
          if (!grille && (graf || R() < 0.5) && !(st.venue && st.venue.shutter && e === st.front)) this.murals.push({ e, u0: ou0 + 0.1, u1: ou1 - 0.1, y0: oy0 + 0.1, y1: oy1 - 0.1, o: 0.035, id: Math.floor(R() * 4) });
          if (lotGF) { this.A.metal.obox(P0(e, uc, oy1 - 0.17, 0.08), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], op.W / 2 + 0.05, 0.17, 0.14, [0.55, 0.56, 0.57], 1); if (!sp.signDone) { sp.signDone = true; this._fascia(e, sp, st, oy1, sg0.name ? sg0 : null); } }   // shutter housing + fascia (named board, or a plain one: no invented name)
          else if (sg0.name && !sp.signDone) { sp.signDone = true; this.signs.push({ e, u: (sp.U0 + sp.U1) / 2, y: oy1 + 0.1, w: Math.min(W - 0.2, 3.2), h: 0.55, entry: this._signEntry(sg0), style: 'lightbox' }); }   // name board over a shut front (video)
          if (sg0.venue) this._upperBoard(e, sp, st, VENUES.find(q => q.key === sg0.venue));   // upper board also over a shut GF (MEXICAN / CAFETERIA, V1 474 s)
          continue;
        }
        const D = 0.22, P = this._P.bind(this), rc = (fr ? wC : col).map(v => v * 0.92), c = this.A.concrete, oh = oy1 - oy0;
        c.quad(P(e, ou0, oy0, 0), P(e, ou0, oy0, -D), P(e, ou0, oy1, -D), P(e, ou0, oy1, 0), [[0, 0], [D, 0], [D, oh], [0, oh]], rc, [e.dx, 0, e.dz]);
        c.quad(P(e, ou1, oy0, 0), P(e, ou1, oy0, -D), P(e, ou1, oy1, -D), P(e, ou1, oy1, 0), [[0, 0], [D, 0], [D, oh], [0, oh]], rc, [-e.dx, 0, -e.dz]);
        c.quad(P(e, ou0, oy1, 0), P(e, ou1, oy1, 0), P(e, ou1, oy1, -D), P(e, ou0, oy1, -D), [[0, 0], [op.W, 0], [op.W, D], [0, D]], rc, [0, -1, 0]);
        if (oy0 > y0 + 0.01) c.quad(P(e, ou0, oy0, 0), P(e, ou1, oy0, 0), P(e, ou1, oy0, -D), P(e, ou0, oy0, -D), [[0, 0], [op.W, 0], [op.W, D], [0, D]], rc, [0, 1, 0]);
        const kitW = { win_villa: 1.0, win_old: 1.0, win_plain: 1.2, win_modern: 1.5, win_small: 0.6, door_wood: 1.3, door_french: 1.3, shop_bay: 3.2 }[op.mod];
        const kitH = { win_villa: 1.5, win_old: 1.35, win_plain: 1.4, win_modern: 1.5, win_small: 0.6, door_wood: 2.5, door_french: 2.4, shop_bay: 2.9 }[op.mod];
        const shutterCol = plot ? SHUTTER[Math.floor(sp.scheme * 97) % SHUTTER.length] : st.shutter;
        const tint = op.shop ? [0.75 + sp.scheme * 0.25, 0.8, 0.85] : shutterCol;
        if (op.shop && sp.sign && sp.sign.cat === 'breakfast') this._bkBay(e, ou0, ou1, oy0, oy1, sp.sign);   // time-of-day shop (see _bkBay)
        else if (op.shop && sp.sign && sp.sign.cat) {
          if (!(f === 0 && st.venue && st.venue.facade === 'miyaen')) this._openBay(e, ou0, ou1, oy0, oy1, sp, (st.b.id || 1) * 7 + f * 131 + Math.round(uc * 17));   // audit C1; MIYAEN GF: no fake 3.2 m room (ARCH-MIYAEN-INT: the real interior is miyaenInterior.js)
          // Ấp (front 'grille'): folding grille drawn across the left ~45 % while the right part stays open on the lit room
          // (video QEwy90 12-37_5, ~21:00: grille x 470-610 of 960, open bay with lanterns / "ẤP ... & BIÈRE" lettering 610-810)
          if (st.venue && st.venue.front === 'grille' && f === 0) {
            const gw = (ou1 - ou0) * 0.45, gu0 = ou1 - gw, gu1 = ou1, P0 = this._P.bind(this);   // the downhill (u1) end: left in 12-37_5
            this.A.metal.quad(P0(e, gu0, oy0, 0.05), P0(e, gu1, oy0, 0.05), P0(e, gu1, oy1 - 0.3, 0.05), P0(e, gu0, oy1 - 0.3, 0.05), [[0, 0], [gw / 2, 0], [gw / 2, (oy1 - 0.3 - oy0) / 2], [0, (oy1 - 0.3 - oy0) / 2]], [0.3, 0.31, 0.33], [e.nx, 0, e.nz]);
            for (let k = 0; k <= Math.round(gw / 0.11); k++) this.A.metal.obox(P0(e, gu0 + k * 0.11, (oy0 + oy1 - 0.3) / 2, 0.07), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], 0.012, (oy1 - 0.3 - oy0) / 2, 0.02, [0.22, 0.23, 0.25], 1);   // folding grille bars
          }
          if (op.red) this._glazing(e, ou0, ou1, oy0 + 0.02, oy1 - 0.3, 0.06, 0.62, [0.62, 0.06, 0.07], 2.15);   // red small-pane glazed doors (video 12:30)
        }
        else this.pl.add(op.mod, P(e, uc, oy0, 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [op.W / kitW, oh / kitH, 1], tint);
        if (!op.shop) this._interior(e, ou0, ou1, oy0, oy1, -0.2, (st.b.id || 1) * 7 + f * 131 + Math.round(uc * 17));
        if (op.shop) { const sd = this._steps(e, uc, st, Math.max(1.2, op.W - 0.5)) || 0; this.fronts.push({ p: P(e, uc, st.floor0, 0), e, W: op.W, type: st.type, y: st.floor0, sd, cat: sp.sign ? sp.sign.cat : null, s: st.s, venue: sp.sign && sp.sign.venue }); }
        if (op.balc) this._balcony(e, Math.max(sp.U0 + 0.15, ou0 - (nb === 1 ? 0.6 : 0.25)), Math.min(sp.U1 - 0.15, ou1 + (nb === 1 ? 0.6 : 0.25)), y0, st);
        if (f === 0 && op.shop && st.venue && st.venue.facade === 'miyaen' && !st.miyGF) { st.miyGF = true; this._miyaenGF(e, ou0, ou1, oy0, oy1, st); }
        // fixed timber / steel canopies instead of striped fabric awnings, ~0.25 (NOTES §3 Awnings)
        const vAw = op.shop && sp.sign && sp.sign.venue ? VENUES.find(q => q.key === sp.sign.venue) : null;
        if (vAw && vAw.awning) {   // video awnings: red/white striped window awning (Mellow), dark fabric awning (Tinh Dầu)
          let k2 = 0; for (let a = ou0 + 0.5; a < ou1; a += 1, k2++) this.pl.add('awning_1m', P(e, a, oy1 + (lotGF ? -0.05 : 0.02), 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [1, 1, 1], vAw.awning === 'stripe' ? (k2 % 2 ? [0.95, 0.93, 0.9] : [0.78, 0.12, 0.12]) : [0.08, 0.1, 0.09]);
        } else if (op.shop && R() < (lotGF ? 0.12 : 0.25) && !(st.venue && st.venue.noAwning)) { const ac = R() < 0.5 ? [0.36, 0.26, 0.18] : [0.2, 0.2, 0.22]; for (let a = ou0 + 0.5; a < ou1; a += 1) this.pl.add('awning_1m', P(e, a, oy1 + (lotGF ? -0.05 : 0.02), 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [1, 1, 1], ac); }
        if (op.shop && sp.sign && sp.sign.name && !sp.signDone && !(st.venue && st.venue.facade === 'miyaen')) {
          sp.signDone = true; const sg = sp.sign, ent = this._signEntry(sg);
          if (lotGF) this._fascia(e, sp, st, oy1, sg);   // framed fascia box on the opening head, lot width - 0.2 (PROPORTIONS_FIX §2/§5)
          else {
            const fw = Math.min(vgf ? 6.5 : 1e9, W - 0.2, Math.max(op.W + 0.3, W * 0.85)), fh = Math.min(0.85, st.gH - op.H - 0.2);
            this.signs.push({ e, u: (sp.U0 + sp.U1) / 2, y: oy1 + 0.1, w: fw, h: Math.max(0.5, fh), entry: ent, style: sg.style === 'blade' ? 'lightbox' : sg.style === 'board' ? 'lightbox' : sg.style });
          }
          if (st.venue && st.venue.plinth && !st.plinthDone) { st.plinthDone = true; this._b21Plinth(e, st); }
          // vertical blade lightbox at first-floor level for hostels / tours / some bars (0.45 x 1.6-2.4 m, 0.6 m out)
          if ((sg.style === 'blade' || (sg.cat === 'bar' && R() < 0.35) || (sg.cat === 'lodging' && R() < 0.6)) && st.floors >= 2) this.signs.push({ e, u: sp.U1 - 0.35, y: Math.max(st.floor0 + st.gH + 0.5, signTop + 0.25), w: 0.45, h: 1.6 + R() * 0.8, entry: ent, style: 'lightbox', blade: true });
          // festoon strings on ~60 % of bar / café fronts in the cluster (NOTES §4, §10)
          const clus = st.s >= BAR_S[0] && st.s <= BAR_S[1] || (st.venue && st.venue.festoon) || st.s > 295;
          if ((sg.cat === 'bar' || sg.cat === 'cafe') && clus) {
            const k = this.festElig++;
            if (Math.floor((k + 1) * 0.6) > Math.floor(k * 0.6) || (st.venue && st.venue.festoon)) {   // every eligible front in a 3-of-5 pattern = 60 %
              const um = (sp.U0 + sp.U1) / 2, half = Math.min(6, Math.max(4, (sp.U1 - sp.U0) / 2 + 2)), u0 = Math.max(0.2, um - half), u1 = Math.min(e.L - 0.2, um + half);
              { // dressing request: a string at (-284,-207) hung 3.6 m over the carriageway. Over a road: >= 4.75 m clear above it, else pull it to the facade (o 0.35)
                let o = 0.7 + R() * 0.5, y = st.floor0 + 2.6 + R() * 0.5;
                const over = (oo) => [u0, u1, (u0 + u1) / 2].map(u => this._P(e, u, 0, oo)).map(([x, , z]) => this.roads.query(x, z, 0)).filter(Boolean);
                let hit = over(o); if (hit.length) { o = 0.35; hit = over(o); }
                if (hit.length) y = Math.max(y, Math.max(...hit.map(q => q.y)) + 4.75 + 0.31);   // + sag and globe drop
                this.festoons.push({ e, u0, u1, y, o }); this.festCount++; }
            }
          }
          if (sg.venue && st.venue && st.venue.lanterns === 'rattan') for (const a of [0.3, 0.7]) this.glows.push({ p: P(e, ou0 + (ou1 - ou0) * a, oy1 - 0.35, 0.35), r: 0.22, mat: 'glow' });
          if (sg.venue && st.venue && st.venue.lanterns === 'paper') for (const a of [0.2, 0.4, 0.6, 0.8]) this.glows.push({ p: P(e, ou0 + (ou1 - ou0) * a, oy1 + 0.55, 0.45), r: 0.16, mat: 'glow' });   // Ấp: hanging paper lanterns (video 12:35)
          const vS = sg.venue ? VENUES.find(q => q.key === sg.venue) : null;
          this._upperBoard(e, sp, st, vS);
          if (vS && vS.blade) this.signs.push({ e, u: sp.U1 - 0.35, y: st.floor0 + st.gH + 0.3, w: 0.5, h: 2.2, entry: this._signEntry(vS.blade), style: 'lightbox', blade: true });   // Quán Hoa Sữa yellow blade
        }
        if (op.door) { const q = P(e, uc, 0, 0.6); if (st.floor0 - this._gy(q[0], q[2]) > 0.12) this._steps(e, uc, st); }
        if (!isFront && op.mod !== 'win_small' && R() < 0.25 && f > 0) this.pl.add('ac_unit', P(e, uc + op.W / 2 + 0.6, y0 + 0.3, 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz]);
      }
      if (f < st.floors - 1) this._bandSpan(this.A.concrete, e, sp.U0, sp.U1, y1 - 0.12, 0.24, st.type === 'villa' ? 0.14 : 0.1, col.map(v => v * 0.97), 0.1);
    }
    if (isFront && st.venue && st.venue.facade === 'miyaen' && !st.miyUp && W > 4) { st.miyUp = true; this._miyaenUp(e, sp, st); }
  }
  _miyaenGF(...a) { if (this._cut) this._cutFlush(); const sw = this._lateOn(a[a.length - 1]), r = miyaenGF(this, ...a); this._lateOff(sw); if (this._cut) this._cut.mark = this._cutMarks(); return r; }   // ARCH-MIYAEN output is never cut
  _miyaenUp(...a) { if (this._cut) this._cutFlush(); const sw = this._lateOn(a[a.length - 1]), r = miyaenUp(this, ...a); this._lateOff(sw); if (this._cut) this._cut.mark = this._cutMarks(); return r; }
  // opening hours (venue.lightsFrom, h): the venue's amber is drawn into A.amberLate, lit at max(night, 0.6) from that hour on
  venueNight(v, night = this.atmo.uNight.value) { const h = this.atmo.hour ?? 12; return Math.max(night, v && v.lightsFrom != null && h >= v.lightsFrom ? 0.6 : 0); }
  _lateOn(st) { const v = st && st.venue; if (!v || v.lightsFrom == null) return null; this._lateFrom = v.lightsFrom; const s = this.A.amber; this.A.amber = this.A.amberLate; return s; }
  _lateOff(s) { if (s) this.A.amber = s; }
  // single-storey strip (venue.upU, MIYAEN left 2.4 m, ARCH-MIYAEN gate blocker 17/12): everything the generic wall code drew since
  // the last mark is clipped away where u > cut.u (along the front edge) AND y > cut.y (top of the GF); kit placements there go too
  _cutMarks() { const m = {}; for (const k in this.A) m[k] = this.A[k].I.length; return m; }
  _cutFlush() {
    const c = this._cut, e = c.e, uC = c.u, yC = c.y, Uf = (p) => (p[0] - e.ax) * e.dx + (p[2] - e.az) * e.dz;
    for (const k in this.A) {
      const A = this.A[k], s = c.mark[k] || 0; if (A.I.length <= s) continue;
      const tris = A.I.splice(s);
      const V = (i) => [A.P[i * 3], A.P[i * 3 + 1], A.P[i * 3 + 2], A.N[i * 3], A.N[i * 3 + 1], A.N[i * 3 + 2], A.U[i * 2], A.U[i * 2 + 1], A.C[i * 3], A.C[i * 3 + 1], A.C[i * 3 + 2]];
      for (let t = 0; t < tris.length; t += 3) {
        const ids = [tris[t], tris[t + 1], tris[t + 2]], P3 = ids.map(V);
        let um = -1e9, ym = -1e9; for (const p of P3) { um = Math.max(um, Uf(p)); ym = Math.max(ym, p[1]); }
        if (um <= uC + 1e-4 || ym <= yC + 1e-4) { A.I.push(ids[0], ids[1], ids[2]); continue; }
        for (const poly of [clipPoly(P3, p => uC - Uf(p)), clipPoly(clipPoly(P3, p => Uf(p) - uC), p => yC - p[1])]) {
          if (poly.length < 3) continue;
          const i0 = A.P.length / 3;
          for (const p of poly) { A.P.push(p[0], p[1], p[2]); A.N.push(p[3], p[4], p[5]); A.U.push(p[6], p[7]); A.C.push(p[8], p[9], p[10]); }
          for (let q = 1; q < poly.length - 1; q++) A.I.push(i0, i0 + q, i0 + q + 1);
        }
      }
      c.mark[k] = A.I.length;
    }
    for (const [, Lst] of this.pl.list) for (let i = Lst.length - 1; i >= 0; i--) {
      const m = Lst[i][0].elements, rx = m[12] - e.ax, rz = m[14] - e.az, u = rx * e.dx + rz * e.dz, o = rx * e.nx + rz * e.nz;
      if (u > uC + 0.05 && u < e.L + 0.3 && o > c.oMin - 1.0 && o < 1.5 && m[13] > yC + 0.3) Lst.splice(i, 1);
    }
  }
  // second board on an upper floor (Last Stop Bar over Saigon Chill, Jolie Hotel, CAFETERIA over MEXICAN); U.dy: height above that floor
  _upperBoard(e, sp, st, vS) {
    if (!vS || !vS.upper || st.floors < 2 || st.upperDone) return;
    st.upperDone = true; const U = vS.upper, fl = Math.min(st.floors - 1, U.floor || 1);
    this.signs.push({ e, u: U.at !== undefined ? Math.max(U.w / 2 + 0.1, e.L * U.at + U.w / 2) : (sp.U0 + sp.U1) / 2, y: st.floor0 + st.gH + (fl - 1) * st.uH + (U.dy !== undefined ? U.dy : st.uH * 0.62), w: Math.min(U.w, sp.U1 - sp.U0 - 0.2), h: U.h, entry: this._signEntry(U), style: U.style === 'board' ? 'lightbox' : U.style, o: 0.08 });
  }
  // glass pane + frame (mullions every `mull` m, a transom at `tr` m above ya if given) in the opening plane
  _glazing(e, u0, u1, ya, yb, o, mull, col, tr) {
    const A = this.A, P = this._P.bind(this), ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
    A.glass.quad(P(e, u0, ya, o), P(e, u1, ya, o), P(e, u1, yb, o), P(e, u0, yb, o), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez);
    const n = Math.max(1, Math.round((u1 - u0) / mull));
    for (let k = 0; k <= n; k++) A.metal.obox(P(e, u0 + (u1 - u0) * k / n, (ya + yb) / 2, o + 0.025), ex, ey, ez, 0.035, (yb - ya) / 2, 0.035, col, 1);
    for (const y of tr ? [ya, ya + tr, yb] : [ya, yb]) if (y <= yb + 1e-3) A.metal.obox(P(e, (u0 + u1) / 2, y, o + 0.025), ex, ey, ez, (u1 - u0) / 2 + 0.035, 0.035, 0.035, col, 1);
  }
  _reveal(e, u0, u1, y0, y1, D, col) {
    const c = this.A.concrete, P = this._P.bind(this), h = y1 - y0, W = u1 - u0;
    c.quad(P(e, u0, y0, 0), P(e, u0, y0, -D), P(e, u0, y1, -D), P(e, u0, y1, 0), [[0, 0], [D, 0], [D, h], [0, h]], col, [e.dx, 0, e.dz]);
    c.quad(P(e, u1, y0, 0), P(e, u1, y0, -D), P(e, u1, y1, -D), P(e, u1, y1, 0), [[0, 0], [D, 0], [D, h], [0, h]], col, [-e.dx, 0, -e.dz]);
    c.quad(P(e, u0, y1, 0), P(e, u1, y1, 0), P(e, u1, y1, -D), P(e, u0, y1, -D), [[0, 0], [W, 0], [W, D], [0, D]], col, [0, -1, 0]);
    c.quad(P(e, u0, y0, 0), P(e, u1, y0, 0), P(e, u1, y0, -D), P(e, u0, y0, -D), [[0, 0], [W, 0], [W, D], [0, D]], col, [0, 1, 0]);
  }
  // Tyna / Hoa Sữa corner (video QEwy90 11:35-11:52, H for the look; proportions INFERRED): GF + 1F rough grey-brown rubble
  // stone round the curved corner, mint-framed glazed GF (open café bay behind), big glazed 1F windows, a white slab edge,
  // 2F white render with large windows; signs: white "tyna" over the GF glazing near the corner, GrabFood light box
  // further down the link face, gold "Hoa Sữa" neon on the stone at 1F. Storey heights 3.8 / 3.3 / 3.1 m are estimates.
  _stoneCorner(st, edges) {
    const v = st.venue, A = this.A, P = this._P.bind(this), hf = this.hf;
    const stoneC = v.stone || [0.66, 0.6, 0.53], white = [0.95, 0.94, 0.9], frame = v.glazing || [0.46, 0.68, 0.52];
    // Heights from video QEwy90 11-37_5 / 11-40 / 11-45 scaled by the standing people (1.6-1.7 m) in front of the link face
    // (PROPORTIONS_RESULT.md): GF opening head ~3.0-3.2, "tyna" letters / GrabFood box bottom on that head, box top ~4.2,
    // rubble stone up to the white slab at ~7.0-7.4 (the grid "cornice"), 2F above it mostly out of frame (stone parapet band
    // then white render: 11-37_5 top edge). OBSERVED: storey count, stone extent, curved corner, sign set. INFERRED: 2F detail.
    const gH = 3.8, uH = 3.4, f0 = st.floor0, y1 = f0 + gH, y2 = y1 + uH, top = y2 + 3.2, oy1 = f0 + 3.05;
    st.top = top; st.wall = white; st.wallMat = 'stucco'; st.floors = 3; st.gH = gH; st.uH = uH;
    const rid = (e) => e.road && e.road.road ? e.road.road.id : 0;
    const street = (e) => (e.road && e.road.off <= 7) || e.L < 1.7;
    const linkE = edges.filter(e => rid(e) === 99661293 && e.road.off <= 10).sort((a, b) => b.L - a.L)[0];
    const tcdE = edges.filter(e => rid(e) === 99661165 && e.road.off <= 10).sort((a, b) => b.L - a.L)[0];
    const nearA = linkE ? this.tcd(linkE.ax, linkE.az).d < this.tcd(linkE.bx, linkE.bz).d : true;
    const LU = (a) => nearA ? a : linkE.L - a;   // link face: distance from the corner end -> u
    // link face bays from the corner (11-45): tyna glazing (mint frame) | stone pier | GrabFood bay (door + cream awning) | end pier
    let bays = null;
    if (linkE) { const L = linkE.L, b1 = Math.min(2.8, L * 0.33); bays = [[0.05, b1], [b1 + 0.55, L - 0.35]]; }   // 11-40 px: tyna bay ~1/3, GrabFood bay to the end pier
    this.venueUsed.add(v.key); this.catCount.cafe = (this.catCount.cafe || 0) + 1;
    let uAcc = 0; const yp = y2 + 1.0, runE = [];   // yp: top of the 2F stone parapet (slab top + 0.6, 11-35)
    for (const e of edges) {
      const yb0 = Math.min(hf.height(e.ax, e.az), hf.height(e.bx, e.bz)) - 0.4;
      this._plinth(e, yb0, f0, st, uAcc);
      // tcd-stageC: irregular rubble stone (procedural, rubbleTex.js; 1.6 m tile -> 15-35 cm rounded field stones, dark joints,
      // video 11-37_5 / 11-40 / 11-45) instead of the coursed CC0 stone set (read brick-like). ?interior=0 does not affect it.
      const S = (u0, u1, ya, yb) => this._rect(A.rubble, e, u0, u1, ya, yb, 0, stoneC, RUBBLE_TILE_M, uAcc);
      const Wr = (u0, u1, ya, yb) => this._rect(A.stucco, e, u0, u1, ya, yb, 0, white, 2, uAcc);
      const big = street(e) && e.L >= 2.4;
      if (street(e)) this.frontEdges.push({ e, id: st.b.id, venue: v.key, type: 'stoneCorner', floor0: f0, top, s: st.s, side: st.side });
      if (e === linkE) {
        const ops = bays.map(([a, b]) => [Math.min(LU(a), LU(b)), Math.max(LU(a), LU(b))]).sort((p, q) => p[0] - q[0]);
        let u = 0; for (const [a, b] of ops) { if (a > u) S(u, a, f0, oy1); u = b; } if (u < e.L) S(u, e.L, f0, oy1);
        S(0, e.L, oy1, y1);
        ops.forEach(([a, b], k) => {
          this._openBay(e, a, b, f0, oy1, { sign: { cat: 'cafe', hours: v.hours, venue: v.key }, scheme: 0.5 }, 4242 + k * 31);
          this._glazing(e, a, b, f0 + 0.03, oy1 - 0.3, 0.05, 1.15, frame, 2.3);
        });
        this.fronts.push({ p: P(e, e.L / 2, f0, 0), e, W: e.L - 0.9, type: 'shop', y: f0, sd: 0, cat: 'cafe', s: st.s, venue: v.key, face: 'link' });
      } else if (big) {   // TCD face: one long mint-framed glazed front
        const ou0 = 0.45, ou1 = e.L - 0.45;
        S(0, ou0, f0, y1); S(ou1, e.L, f0, y1); S(ou0, ou1, oy1, y1);
        this._openBay(e, ou0, ou1, f0, oy1, { sign: { cat: 'cafe', hours: v.hours, venue: v.key }, scheme: 0.5 }, 4242 + Math.round(e.L * 10));
        this._glazing(e, ou0, ou1, f0 + 0.03, oy1 - 0.3, 0.05, 1.15, frame, 2.3);
        this.fronts.push({ p: P(e, e.L / 2, f0, 0), e, W: ou1 - ou0, type: 'shop', y: f0, sd: 0, cat: 'cafe', s: st.s, venue: v.key, face: e === tcdE ? 'tcd' : 'other' });
      } else S(0, e.L, f0, y1);
      // tcd-stageC (gate "Hoa Sữa structure"): dark grey GF/1F floor-edge ledge projecting over the "tyna" letters, following
      // the curve (video 11-42_5 y~178, 11-45 y~130-145: a thin dark band with a shadowed soffit between the tyna letters and
      // the 1F stone). Depth 0.28 / height 0.18 read off 11-45 against the 0.62 m letters (±0.05, INFERRED depth).
      // On the link face it stops at the end of the tyna bay: the GrabFood box sits across that line (11-42_5 x 540, 11-45 x 445).
      if (e === linkE) { const a = LU(0), b = LU(bays[0][1] + 0.3); this._bandSpan(A.concrete, e, Math.min(a, b), Math.max(a, b), y1 - 0.18, 0.18, 0.28, [0.36, 0.36, 0.37], 0.02); }
      else if (street(e)) this._band(A.concrete, e, y1 - 0.18, 0.18, 0.28, [0.36, 0.36, 0.37], e.L < 1.7 ? 0.02 : 0);
      if (e === linkE) {   // 1F link face, 11-42_5 / 11-45: two tall poster windows ("matcha", "latte") over the tyna bay, the gold
        // "Hoa Sữa" script on the stone over the GrabFood box, then one open casement window; windows ~1.1 x 2.2 m (11-35 px)
        const wy0 = y1 + 0.75, wy1 = y2 - 0.3, win = [[0.35, 1.4, 'matcha'], [1.8, 2.9, 'latte'], [5.05, 6.15, null]].filter(w => w[1] < e.L - 0.4).map(([a, b, t]) => [Math.min(LU(a), LU(b)), Math.max(LU(a), LU(b)), t]).sort((p, q) => p[0] - q[0]);
        let u = 0; for (const [c0, c1, t] of win) {
          if (c0 > u) S(u, c0, y1, y2); S(c0, c1, y1, wy0); S(c0, c1, wy1, y2); u = c1;
          this._reveal(e, c0, c1, wy0, wy1, 0.25, [0.88, 0.87, 0.84]);
          if (t) {   // backlit poster filling the window (white, text only; video 11-42_5 "matcha" / "... latte"), pale lightbox at night
            // blank pale upper panel + a text strip at the bottom (the word sits low on the poster in 11-42_5)
            const w = c1 - c0 - 0.1, hs = 0.34, ya = wy0 + 0.05, yb = wy1 - 0.05, uc = (c0 + c1) / 2;
            this.signs.push({ e, u: uc, y: ya + hs, w, h: yb - ya - hs, entry: this._signEntry({ name: '', sub: '', bg: '#f3f0e6', fg: '#f3f0e6', style: 'lightbox' }, w / (yb - ya - hs)), style: 'pale', o: -0.12 });
            this.signs.push({ e, u: uc, y: ya, w, h: hs, entry: this._signEntry({ name: t, sub: '', bg: '#f3f0e6', fg: t === 'matcha' ? '#4f7d3a' : '#6b4a2e', style: 'lightbox' }, w / hs), style: 'pale', o: -0.12 });
          } else this._interior(e, c0, c1, wy0, wy1, -0.25, 5151 + Math.round(c0 * 13));
          this._glazing(e, c0, c1, wy0, wy1, -0.08, 1.0, [0.93, 0.93, 0.9]);
        }
        if (u < e.L) S(u, e.L, y1, y2);
      } else if (big) {   // 1F TCĐ face: big glazed windows in the stone (11-35: tall windows over the TCĐ-side glazing)
        const nW = Math.max(1, Math.floor((e.L - 0.6) / 2.7)), w = e.L / nW;
        for (let k = 0; k < nW; k++) {
          const a = k * w, b = a + w, ww = Math.min(1.3, w - 0.9), c0 = (a + b) / 2 - ww / 2, c1 = c0 + ww, wy0 = y1 + 0.75, wy1 = y2 - 0.3;
          S(a, c0, y1, y2); S(c1, b, y1, y2); S(c0, c1, y1, wy0); S(c0, c1, wy1, y2);
          this._reveal(e, c0, c1, wy0, wy1, 0.25, [0.88, 0.87, 0.84]);
          this._interior(e, c0, c1, wy0, wy1, -0.25, 5151 + k * 13 + Math.round(e.L * 7));
          this._glazing(e, c0, c1, wy0, wy1, -0.08, 1.0, [0.93, 0.93, 0.9]);
        }
      } else S(0, e.L, y1, y2);
      // white slab over the 1F with a lit soffit, curved with the corner: fascia ~0.5 m, projecting ~0.75 m
      // (11-35: white band y 95-115 = 0.58 m at 34 px/m; 11-37_5 / 11-42_5 lit soffit). Was 0.32 m.
      this._band(A.concrete, e, y2 - 0.1, 0.5, street(e) ? 0.75 : 0.3, white, e.L < 1.7 ? 0.04 : 0.05);   // ext was 0.7: stuck out past the run ends
      if (big) for (let a = 0.8; a < e.L - 0.5; a += 1.6) this.glows.push({ p: P(e, a, y2 - 0.14, 0.5), r: 0.07, mat: 'glow' });   // soffit downlights that wash the stone (video 11:40)
      if (street(e)) {
        // 2F (11-35 / 11-37_5 top edge): stone parapet ~0.6 m on the slab, a black baluster railing ~1.0 m on it, and the
        // 2F wall SET BACK behind that curved balcony, ochre-yellow render with a white-framed window (built after the loop
        // on an inset outline). Setback depth 1.1 m INFERRED (the balcony floor is not visible from the street).
        S(0, e.L, y2 + 0.4, yp); this._band(A.concrete, e, yp - 0.04, 0.06, 0.08, [0.8, 0.79, 0.76], e.L < 1.7 ? 0.02 : 0);   // parapet + coping
        const nb = Math.max(1, Math.round(e.L / 0.14));
        for (let k = 0; k <= nb; k++) A.metal.obox(P(e, e.L * k / nb, yp + 0.5, 0), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], 0.012, 0.5, 0.012, [0.07, 0.07, 0.075], 1);
        for (const yy of [yp + 0.08, yp + 0.98]) A.metal.obox(P(e, e.L / 2, yy, 0), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], e.L / 2 + 0.01, 0.022, 0.03, [0.07, 0.07, 0.075], 1);
        runE.push(e);
      } else {
        S(0, e.L, y2 + 0.4, yp); Wr(0, e.L, yp, top);
      }
      e.spans = [{ U0: 0, U1: e.L, col: white, wallMat: 'stucco', ph: 0.5 }];
      uAcc += e.L;
    }
    // 2F set back behind the curved balcony (11-35: ochre-yellow wall + window behind the black railing; 11-37_5 top edge).
    // Inset outline of the contiguous street run (link face, curve, TCĐ face) with mitred joints, plus end returns.
    {
      const n = edges.length, isS = edges.map(street), s0 = isS.findIndex((v, i) => v && !isS[(i - 1 + n) % n]);
      if (s0 >= 0 && runE.length) {
        const run = []; for (let k = 0; k < n && isS[(s0 + k) % n]; k++) run.push(edges[(s0 + k) % n]);
        const t = 1.1, ochre = [0.86, 0.72, 0.42], fr = [0.93, 0.92, 0.88];   // ochre read off 11-35 under the soffit light (INFERRED tint)
        const Ro = (ie, u0, u1, ya, yb) => this._rect(A.stucco, ie, u0, u1, ya, yb, 0, ochre, 2);
        const mkE = (p, q, nx, nz) => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1e-6; return { ax: p[0], az: p[1], bx: q[0], bz: q[1], dx: dx / L, dz: dz / L, nx, nz, L }; };
        const pts = [[run[0].ax - run[0].nx * t, run[0].az - run[0].nz * t]];
        for (let k = 0; k < run.length - 1; k++) { const a = run[k], b = run[k + 1], dd = 1 + a.nx * b.nx + a.nz * b.nz; pts.push([a.bx - t * (a.nx + b.nx) / dd, a.bz - t * (a.nz + b.nz) / dd]); }
        const l = run[run.length - 1]; pts.push([l.bx - l.nx * t, l.bz - l.nz * t]);
        const y0w = y2 + 0.4;
        run.forEach((e0, k) => {
          const ie = mkE(pts[k], pts[k + 1], e0.nx, e0.nz); if (ie.L < 0.03) return;
          if (ie.L >= 2.4) {   // one white-framed window per ~2.6 m (11-35: one window visible right of the curve)
            const nW = Math.max(1, Math.floor(ie.L / 2.6)), w = ie.L / nW;
            for (let j = 0; j < nW; j++) {
              const a = j * w, b = a + w, c0 = (a + b) / 2 - 0.6, c1 = c0 + 1.2, wy0 = y0w + 0.9, wy1 = top - 0.45;
              Ro(ie, a, c0, y0w, top); Ro(ie, c1, b, y0w, top); Ro(ie, c0, c1, y0w, wy0); Ro(ie, c0, c1, wy1, top);
              this._reveal(ie, c0, c1, wy0, wy1, 0.18, fr);
              this._interior(ie, c0, c1, wy0, wy1, -0.18, 6161 + j * 17 + Math.round(ie.L * 5));
              this._glazing(ie, c0, c1, wy0, wy1, -0.05, 0.6, fr);
            }
          } else Ro(ie, 0, ie.L, y0w, top);
          A.concrete.quad([pts[k][0], y0w, pts[k][1]], [pts[k + 1][0], y0w, pts[k + 1][1]], [e0.bx, y0w, e0.bz], [e0.ax, y0w, e0.az], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.55, 0.54, 0.52], [0, 1, 0]);   // balcony floor
        });
        const r0 = run[0];   // end returns (side walls of the setback) at both ends of the run
        Ro(mkE(pts[0], [r0.ax, r0.az], -r0.dx, -r0.dz), 0, t, y0w, top);
        Ro(mkE([l.bx, l.bz], pts[pts.length - 1], l.dx, l.dz), 0, t, y0w, top);
      }
    }
    if (linkE) {   // signs on the link face (11-40 / 11-45); text only, no logos
      const e = linkE, [b1, b2] = bays, c1 = LU((b1[0] + b1[1]) / 2 - 0.25), c2 = LU((b2[0] + b2[1]) / 2), w1 = Math.min(2.3, b1[1] - b1[0]), w2 = Math.min(4.2, b2[1] - b2[0] + 0.3);
      // white lower-case "tyna" (+ "Coffee Club") straight on the stone over the tyna bay: cut-out letters, no panel
      this.signs.push({ e, u: c1, y: oy1 + 0.04, w: w1, h: 0.62, entry: this._signEntry({ name: v.name, sub: "Coffee Club", bg: "transparent", fg: "#f6f3ec", style: "letters" }, w1 / 0.62), style: 'letters', o: 0.03 });
      // GrabFood light box ("tyna gần bạn hơn") over the second bay: a framed box, bottom on the opening head
      if (v.grab) { const h = 1.15, bg = hexRGB(v.grab.bg); this.signs.push({ e, u: c2, y: oy1 - 0.02, w: w2, h, entry: this._signEntry(v.grab, w2 / h), style: this._signStyle(v.grab, 'lightbox'), box: 0.18, body: bg.map(x => x * 0.62) }); }
      // gold "Hoa Sữa" script on the stone above the left part of the GrabFood box, round white lamp over it
      if (v.neon) { const u = LU(b2[0] + 0.7); this.signs.push({ e, u, y: oy1 + 2.05, w: 1.7, h: 0.72, entry: this._signEntry(v.neon, 1.7 / 0.72), style: 'neon', o: 0.05 }); this.glows.push({ p: P(e, u, oy1 + 3.15, 0.18), r: 0.17, mat: 'glow' }); }
      this.lotDbg.push({ venue: v.key, key: v.key, e, U0: 0, U1: e.L, floor0: f0, gfHead: oy1, signBot: oy1 + 0.04, signTop: oy1 + 0.66, top: y2 + 0.22, named: true, floors: 3, gH });
    }
  }
  _bandSpan(acc, e, U0, U1, y, h, d, col, ext) {
    const P = this._P.bind(this), u0 = U0 - (U0 < 0.01 ? ext : 0), u1 = U1 + (U1 > e.L - 0.01 ? ext : 0);
    acc.quad(P(e, u0, y, d), P(e, u1, y, d), P(e, u1, y + h, d), P(e, u0, y + h, d), [[u0, 0], [u1, 0], [u1, h], [u0, h]], col, [e.nx, 0, e.nz]);
    acc.quad(P(e, u0, y + h, 0), P(e, u1, y + h, 0), P(e, u1, y + h, d), P(e, u0, y + h, d), [[u0, 0], [u1, 0], [u1, d], [u0, d]], col, [0, 1, 0]);
    acc.quad(P(e, u0, y, 0), P(e, u1, y, 0), P(e, u1, y, d), P(e, u0, y, d), [[u0, 0], [u1, 0], [u1, d], [u0, d]], col, [0, -1, 0]);
    acc.quad(P(e, u0, y, 0), P(e, u0, y, d), P(e, u0, y + h, d), P(e, u0, y + h, 0), [[0, 0], [d, 0], [d, h], [0, h]], col, [-e.dx, 0, -e.dz]);
    acc.quad(P(e, u1, y, 0), P(e, u1, y, d), P(e, u1, y + h, d), P(e, u1, y + h, 0), [[0, 0], [d, 0], [d, h], [0, h]], col, [e.dx, 0, e.dz]);
  }
  _interior(e, u0, u1, y0, y1, o, seed) {
    const I = this.IA, i0 = I.P.length / 3, W = u1 - u0, H = y1 - y0;
    const pts = [this._P(e, u0, y0, o), this._P(e, u1, y0, o), this._P(e, u1, y1, o), this._P(e, u0, y1, o)], loc = [[0, 0], [W, 0], [W, H], [0, H]];
    // aAx is the direction that, crossed with +y, points INTO the building: cross(ax, up) = (-az, 0, ax.x)... we want (-nx,-nz)
    // cross((ax,0,az),(0,1,0)) = (-az, 0, ax) ; for ax = -d: (dz, 0, -dx) = n (outward) -> use ax = d and flip x
    for (let k = 0; k < 4; k++) { I.P.push(...pts[k]); I.R.push(W, H, 3.2 + (seed % 7) * 0.25 + (this._nbDark ? 100 : 0), seed % 997); I.X.push(-e.dx, 0, -e.dz); I.L.push(W - loc[k][0], loc[k][1]); }
    I.I.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
  }
  _balcony(e, u0, u1, y0, st) {
    const D = 1.0 + st.R() * 0.3, c = this.A.concrete, col = st.wall.map(v => v * 0.95), P = this._P.bind(this), t = 0.16;
    const a = P(e, u0, y0 - t, 0), b = P(e, u1, y0 - t, 0), cc = P(e, u1, y0 - t, D), d = P(e, u0, y0 - t, D);
    // slab: top, bottom, front, sides
    const up = (p) => [p[0], p[1] + t, p[2]];
    c.quad(up(a), up(b), up(cc), up(d), [[0, 0], [u1 - u0, 0], [u1 - u0, D], [0, D]], col, [0, 1, 0]);
    c.quad(a, b, cc, d, [[0, 0], [u1 - u0, 0], [u1 - u0, D], [0, D]], col.map(v => v * 0.8), [0, -1, 0]);
    this._rect(c, e, u0, u1, y0 - t, y0, D, col, 2);
    c.quad(a, d, up(d), up(a), [[0, 0], [D, 0], [D, t], [0, t]], col, [-e.dx, 0, -e.dz]); c.quad(b, cc, up(cc), up(b), [[0, 0], [D, 0], [D, t], [0, t]], col, [e.dx, 0, e.dz]);
    const ornate = st.type === 'villa' || (st.venue && st.venue.balcony === 'ornate') || st.R() < 0.3;
    const mod = ornate ? 'rail_ornate' : 'rail_iron';
    const L = u1 - u0, nseg = Math.max(1, Math.round(L));
    for (let i = 0; i < nseg; i++) this.pl.add(mod, P(e, u0 + i * L / nseg, y0, D - 0.04), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [L / nseg, 1, 1]);
    // side railings: x axis = outward normal
    for (const uu of [u0 + 0.03, u1 - 0.03]) this.pl.add(mod, P(e, uu, y0, 0), [e.nx, 0, e.nz], [-e.dx, 0, -e.dz], [D - 0.04, 1, 1]);
    if (st.R() < 0.6) this.pl.add('pot_plant', P(e, u0 + 0.4 + st.R() * (L - 0.8), y0, D - 0.35), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [1, 1, 1], [0.9, 1, 0.9]);
    if (st.R() < 0.35) this.pl.add('ac_unit', P(e, u1 - 0.5, y0 + 0.02, 0.05), [e.dx, 0, e.dz], [e.nx, 0, e.nz]);
  }
  // ---------------------------------------------------------------- TBH breakfast strip: time of day (§11.2 #11)
  // Self-contained: each breakfast front belongs to an opening-hours group (from the sign's "5h–12h" text, else
  // 06–11). A group = a closed roller-shutter mesh + an "open" group (steel tables, plastic stools, charcoal stove with
  // clay-mould tray, ember glow, smoke sprites). update() swaps them on atmo.hour. No lights. Hours are APPROXIMATE.
  _bkHours(sign) { const m = /(\d{1,2})\s*h\s*[–-]\s*(\d{1,2})\s*h/.exec((sign && sign.sub) || ''); return m ? [+m[1], +m[2]] : [6, 11]; }
  _bkGroupFor(h) {
    const key = h.join('-'); this.bk = this.bk || new Map(); let g = this.bk.get(key);
    if (!g) { g = { key, h, idx: this.bk.size, shut: new Acc(), stove: new Acc(), tray: new Acc(), pl: new Placer(this.kit), embers: [], smoke: [] }; this.bk.set(key, g); }
    return g;
  }
  // open bay with the shutter rolled fully into its housing (static), folded steel grilles at the jambs, a shallow
  // lit interior with counter and shelves; the closed shutter goes to the hours group
  _bkBay(e, ou0, ou1, oy0, oy1, sign) {
    const A = this.A, P = this._P.bind(this), D = 2.6, W = ou1 - ou0, uc = (ou0 + ou1) / 2, ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
    const wall = [0.93, 0.88, 0.78];
    A.metal.obox(P(e, uc, oy1 - 0.17, 0.08), ex, ey, ez, W / 2 + 0.05, 0.17, 0.16, [0.62, 0.63, 0.64], 1);   // shutter housing
    this._rect(A.concrete, e, ou0, ou1, oy0, oy1 - 0.34, -D, wall, 2);                                       // back wall
    A.concrete.quad(P(e, ou0, oy0, -0.22), P(e, ou0, oy0, -D), P(e, ou0, oy1, -D), P(e, ou0, oy1, -0.22), [[0, 0], [D, 0], [D, oy1 - oy0], [0, oy1 - oy0]], wall, ex);
    A.concrete.quad(P(e, ou1, oy0, -0.22), P(e, ou1, oy0, -D), P(e, ou1, oy1, -D), P(e, ou1, oy1, -0.22), [[0, 0], [D, 0], [D, oy1 - oy0], [0, oy1 - oy0]], wall, ex.map(v => -v));
    A.concrete.quad(P(e, ou0, oy1 - 0.34, 0), P(e, ou1, oy1 - 0.34, 0), P(e, ou1, oy1 - 0.34, -D), P(e, ou0, oy1 - 0.34, -D), [[0, 0], [W, 0], [W, D], [0, D]], [0.8, 0.78, 0.74], [0, -1, 0]);
    A.side.quad(P(e, ou0, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, -D), P(e, ou0, oy0 + 0.01, -D), [[0, 0], [W, 0], [W, D], [0, D]], [0.85, 0.82, 0.78], [0, 1, 0]);
    A.wood.obox(P(e, ou0 + W * 0.3, oy0 + 0.45, -1.9), ex, ey, ez, W * 0.22, 0.45, 0.25, [0.55, 0.42, 0.3], 1);           // counter (back half)
    for (let k = 0; k < 3; k++) A.wood.obox(P(e, uc, oy0 + 0.8 + k * 0.5, -D + 0.2), ex, ey, ez, W / 2 - 0.2, 0.02, 0.18, [0.5, 0.38, 0.26], 1);
    for (const u of [ou0 + 0.1, ou1 - 0.1]) A.metal.obox(P(e, u, (oy0 + oy1 - 0.34) / 2, -0.06), ex, ey, ez, 0.07, (oy1 - 0.34 - oy0) / 2, 0.05, [0.35, 0.36, 0.38], 1);   // folded grilles
    const g = this._bkGroupFor(this._bkHours(sign));
    g.shut.quad(P(e, ou0, oy0, 0.04), P(e, ou1, oy0, 0.04), P(e, ou1, oy1 - 0.3, 0.04), P(e, ou0, oy1 - 0.3, 0.04), [[0, 0], [W / 2, 0], [W / 2, (oy1 - oy0) / 2], [0, (oy1 - oy0) / 2]], [0.6, 0.61, 0.62], ez);
    (this.bkVenueHours || (this.bkVenueHours = {}))[sign.venue] = g.h;
  }
  // ---------------------------------------------------------------- open shop bay by category and hour (audit C1)
  // Shutter rolled up into its housing, folding glazed / grille leaves parked at the jambs, a 2.8 m deep room with
  // tiled floor, ceiling light strip (A_bay_glow, lit at night) and two warm pendant globes, dressed per category:
  // café / restaurant tables and stools, bar counter + back-bar shelf glow, shop shelves with goods, lodging desk.
  // The closed roller shutter goes to the opening-hours group (same mechanism as the breakfast strip). All static
  // geometry goes into the existing per-material accumulators: the only new draw calls are one shutter mesh per hours
  // group. Interiors and goods are INFERRED (NOTES §3 / v2 frames), not copies of real shops.
  _shopHours(sg, sp) {
    if (sg.hours) return sg.hours;
    if (sg.cat === 'bar') return (sp.scheme * 1000 | 0) % 2 ? HOURS.barDay : HOURS.bar;
    return HOURS[sg.cat] || HOURS.other;
  }
  _openBay(e, ou0, ou1, oy0, oy1, sp, seed) {
    const A = this.A, P = this._P.bind(this), sg = sp.sign, cat = sg.cat, W = ou1 - ou0, ez = [e.nx, 0, e.nz], R = rng((seed * 2654435761) >>> 0);
    if (INTERIOR && cat !== 'bar' && cat !== 'lodging') this._roomC(e, ou0, ou1, oy0, oy1, sp, R);
    else this._roomB(e, ou0, ou1, oy0, oy1, sp, R);
    // closed state: roller shutter in the opening-hours group (lodging fronts never close)
    const gH = cat !== 'lodging' ? this._bkGroupFor(this._shopHours(sg, sp)) : null;
    if (INTERIOR) this._pool(e, ou0, ou1, oy0, gH ? gH.idx : 31, cat);
    if (cat !== 'lodging') {
      const g = gH, Ws = W + 0.04;
      g.shut.quad(P(e, ou0 - 0.02, oy0, 0.04), P(e, ou1 + 0.02, oy0, 0.04), P(e, ou1 + 0.02, oy1 - 0.29, 0.04), P(e, ou0 - 0.02, oy1 - 0.29, 0.04), [[0, 0], [Ws / 2, 0], [Ws / 2, (oy1 - oy0) / 2], [0, (oy1 - oy0) / 2]], [0.6, 0.61, 0.62], ez);
    }
    this.openBays = (this.openBays || 0) + 1;
  }
  // ---------------------------------------------------------------- stage C lit shop room (tcd-stageC, AGREED_LOOK_PLAN C)
  // A 3.2 m deep room behind the open GF bay, dressed by category from the video (QEwy90, research only):
  //   shops (souvenir / chocolate / tour / other): floor-to-ceiling shelving on the back and side walls packed with goods,
  //     a centre display island, low front crates for souvenir shops, two white LED ceiling strips
  //     (11-20 / 11-25 Góc Của Nhỏ: plush-toy shelving to the ceiling, crates at the front, white linear lights;
  //      12-15 / 12-20 Thiên Long Farm: tall packed shelving, fluorescent white; 12-15 Mellow: shelving + display);
  //   cafés / restaurants: lit back counter with cup / jar shelves and a warm menu board, a cluster of pendant globes,
  //     2-3 small tables with stools, a potted plant at the front (12-15 NGỰ: counter, pendant cluster, tables; 11-40 tyna).
  // Room surfaces, furniture and goods all use the bay materials: their night emission = vertex colour x interior light,
  // so they read as lit by the room (baked vertical gradient on the walls, floor darker toward the street) without any
  // light source. Goods are front / side quads (2 triangles each). Layout and goods are INFERRED per category; colours of
  // the goods per venue come from tcdData VENUES[].goods (read off the frames).
  _roomC(e, ou0, ou1, oy0, oy1, sp, R) {
    const A = this.A, P = this._P.bind(this), sg = sp.sign, cat = sg.cat, W = ou1 - ou0, uc = (ou0 + ou1) / 2;
    const ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz], mx = ex.map(v => -v);
    const shop = !(cat === 'cafe' || cat === 'restaurant'), Bm = shop ? A.bayN : A.bay;
    const D = 3.2, top = oy1 - 0.3, H = top - oy0;
    const wall = shop ? [0.86, 0.84, 0.79] : cat === 'cafe' ? [0.8, 0.68, 0.52] : [0.86, 0.78, 0.64];
    const g = (c, k) => c.map(v => v * k);
    A.metal.obox(P(e, uc, oy1 - 0.15, 0.08), ex, ey, ez, W / 2 + 0.05, 0.15, 0.14, [0.6, 0.61, 0.62], 1);   // shutter housing (shutter rolled up)
    A.concrete.quad(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, oy1, 0), P(e, ou0, oy1, 0), [[0, 0], [W, 0], [W, 0.3], [0, 0.3]], [0.5, 0.5, 0.5], ez);   // housing soffit face
    // room shell with baked light gradient (walls brighter toward the ceiling lights, floor darker toward the street)
    const lo = g(wall, 0.72), hi = wall, uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    Bm.quadC(P(e, ou0, oy0, -D), P(e, ou1, oy0, -D), P(e, ou1, oy1, -D), P(e, ou0, oy1, -D), uv, [lo, lo, hi, hi], ez);   // back wall
    for (const [u, n] of [[ou0, ex], [ou1, mx]]) Bm.quadC(P(e, u, oy0, -0.22), P(e, u, oy0, -D), P(e, u, oy1, -D), P(e, u, oy1, -0.22), uv, [g(lo, 0.9), g(lo, 0.9), g(hi, 0.92), g(hi, 0.92)], n);
    const ceil = [0.9, 0.88, 0.84];
    Bm.quadC(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, top, -D), P(e, ou0, top, -D), uv, [g(ceil, 0.8), g(ceil, 0.8), ceil, ceil], [0, -1, 0]);
    const fl = shop ? [0.78, 0.76, 0.72] : [0.62, 0.5, 0.38];   // light tiles (shops) / warm timber-tone floor (cafés)
    Bm.quadC(P(e, ou0, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, -D), P(e, ou0, oy0 + 0.01, -D), uv, [g(fl, 0.7), g(fl, 0.7), fl, fl], [0, 1, 0]);
    // folding leaves parked at the jambs
    for (const s of [-1, 1]) A.metal.obox(P(e, uc + s * (W / 2 - 0.12), (oy0 + top) / 2, -0.12), ex, ey, ez, 0.1, H / 2, 0.05, shop ? [0.36, 0.37, 0.39] : [0.2, 0.2, 0.21], 1);
    const box = (acc, u, y, o, hx, hy, hz, col) => acc.obox(P(e, u, y, o), ex, ey, ez, hx, hy, hz, col, 1);
    const front = (acc, u0, u1, y0, y1, o, col) => acc.quad(P(e, u0, y0, o), P(e, u1, y0, o), P(e, u1, y1, o), P(e, u0, y1, o), uv, col, ez);   // goods face (street side)
    const sideQ = (acc, u, o0, o1, y0, y1, col, n) => acc.quad(P(e, u, y0, o0), P(e, u, y0, o1), P(e, u, y1, o1), P(e, u, y1, o0), uv, col, n);
    const jit = (c) => c.map(v => Math.min(1, v * (0.82 + 0.3 * R())));
    const pack = (len, w0, w1, fill = 0.9) => { const out = []; let s = 0.04; for (;;) { const w = w0 + R() * (w1 - w0); if (s + w > len - 0.03) break; if (R() < fill) out.push([s, s + w]); s += w + 0.012 + R() * 0.025; } return out; };
    const GOODS = sg.goods || (cat === 'souvenir' ? [[0.55, 0.3, 0.15], [0.85, 0.65, 0.3], [0.7, 0.15, 0.12], [0.35, 0.5, 0.25], [0.9, 0.85, 0.7]] : cat === 'tour' ? [[0.95, 0.8, 0.1], [0.2, 0.45, 0.7], [0.9, 0.9, 0.88]] : [[0.3, 0.3, 0.35], [0.75, 0.55, 0.3], [0.85, 0.85, 0.85], [0.55, 0.2, 0.15]]);
    const pick = () => jit(GOODS[Math.floor(R() * GOODS.length)]);
    const wood = R() < 0.5 ? [0.62, 0.45, 0.3] : [0.5, 0.36, 0.24];
    if (shop) {
      const shelf = R() < 0.5 ? [0.9, 0.88, 0.84] : [0.66, 0.5, 0.34];   // white or timber shelving
      const y0s = oy0 + 0.22, y1s = top - 0.2, nT = Math.max(4, Math.min(7, Math.floor((y1s - y0s) / 0.38))), tg = (y1s - y0s) / nT;
      // back wall: full-height shelving, uprights every ~1.1 m
      const bu0 = ou0 + 0.06, bu1 = ou1 - 0.06, bo = -D + 0.17;
      for (let t = 0; t <= nT; t++) {
        const y = y0s + t * tg; box(Bm, uc, y, bo, (bu1 - bu0) / 2, 0.012, 0.15, shelf);
        if (t < nT) for (const [a, b] of pack(bu1 - bu0, 0.07, 0.24)) front(Bm, bu0 + a, bu0 + b, y + 0.012, y + 0.012 + tg * (0.4 + 0.45 * R()), -D + 0.1 + R() * 0.14, pick());
      }
      const nU = Math.max(1, Math.round((bu1 - bu0) / 1.1)); for (let k = 0; k <= nU; k++) box(Bm, bu0 + (bu1 - bu0) * k / nU, (y0s + y1s) / 2, bo, 0.02, (y1s - y0s) / 2, 0.15, g(shelf, 0.85));
      // side walls: shelving along the depth, goods facing into the room
      const sides = W >= 2.2 ? [[ou0 + 0.17, ex], [ou1 - 0.17, mx]] : [[ou0 + 0.17, ex]];
      const o0 = -0.55, o1 = -D + 0.38;
      for (const [u, n] of sides) {
        const s = n === ex ? 1 : -1;
        for (let t = 0; t <= nT; t++) {
          const y = y0s + t * tg; box(Bm, u, y, (o0 + o1) / 2, 0.15, 0.012, (o0 - o1) / 2, shelf);
          if (t < nT) for (const [a, b] of pack(o0 - o1, 0.07, 0.22)) sideQ(Bm, u + s * (0.02 + R() * 0.1), o0 - a, o0 - b, y + 0.012, y + 0.012 + tg * (0.4 + 0.45 * R()), pick(), n);
        }
      }
      // centre display island with goods on top (wide rooms) and low crates at the front (souvenir: Góc 11-25)
      if (W >= 2.6) {
        const iw = Math.min(0.6, W * 0.16); box(Bm, uc, oy0 + 0.42, -D * 0.52, iw, 0.42, 0.38, g(shelf, 0.95));
        for (let j = 0; j < 6; j++) box(Bm, uc - iw + 0.12 + (2 * iw - 0.24) * (j % 3) / 2, oy0 + 0.9 + R() * 0.04, -D * 0.52 + (j < 3 ? -0.18 : 0.18), 0.07, 0.06 + R() * 0.05, 0.08, pick());
      }
      if (cat === 'souvenir' && W >= 2.0) for (const u of [ou0 + 0.55, ou1 - 0.55]) {
        box(Bm, u, oy0 + 0.17, -0.55, 0.32, 0.17, 0.24, wood);
        for (let j = 0; j < 5; j++) box(Bm, u - 0.22 + j * 0.11, oy0 + 0.4 + R() * 0.06, -0.55 + (R() - 0.5) * 0.25, 0.06, 0.07 + R() * 0.05, 0.06, pick());
      }
      // white LED ceiling strips
      for (const o of [-0.9, -D + 0.9]) box(A.led, uc, top - 0.018, o, Math.min(W * 0.42, 1.6), 0.015, 0.05, [1, 1, 1]);
    } else {
      // café / restaurant: back counter, cup / jar shelves and a warm menu board, pendant cluster, tables, a plant
      const cw = Math.min(W * 0.62, 2.4), cu = uc + (R() - 0.5) * Math.max(0, W - cw - 0.4) * 0.5;
      box(Bm, cu, oy0 + 0.5, -D + 0.62, cw / 2, 0.5, 0.26, wood);
      box(Bm, cu, oy0 + 1.02, -D + 0.62, cw / 2 + 0.03, 0.02, 0.3, [0.86, 0.84, 0.8]);   // counter top
      if (cat === 'cafe') box(A.metal, cu + cw * 0.25, oy0 + 1.2, -D + 0.62, 0.18, 0.16, 0.14, [0.55, 0.55, 0.56]);   // espresso machine
      for (let t = 0; t < 2; t++) {
        const y = oy0 + 1.45 + t * 0.42; box(Bm, uc, y, -D + 0.12, W / 2 - 0.3, 0.012, 0.1, wood);
        for (const [a, b] of pack(W - 0.6, 0.05, 0.13, 0.8)) front(Bm, ou0 + 0.3 + a, ou0 + 0.3 + b, y + 0.012, y + 0.012 + 0.1 + R() * 0.14, -D + 0.07 + R() * 0.08, pick());
      }
      box(A.amber, uc + (R() - 0.5) * W * 0.3, oy0 + 2.45, -D + 0.03, Math.min(0.55, W * 0.18), 0.22, 0.01, [1, 1, 1]);   // lit menu board
      const nG = 3 + Math.floor(R() * 3);   // pendant globe cluster over the counter (NGỰ 12-15)
      for (let k = 0; k < nG; k++) this.glows.push({ p: P(e, cu + (R() - 0.5) * cw * 0.8, top - 0.35 - R() * 0.35, -D + 0.9 + R() * 0.6), r: 0.08 + R() * 0.04, mat: 'glow' });
      A.amber.obox(P(e, uc, top - 0.025, -1.0), ex, ey, ez, Math.min(W * 0.35, 1.2), 0.02, 0.06, [1, 1, 1], 1);   // ceiling strip
      const nT = Math.max(1, Math.min(3, Math.floor((W - 0.5) / 1.25)));
      for (let k = 0; k < nT; k++) {
        const u = ou0 + W * (k + 0.5) / nT, o = -1.05 - R() * 0.35, ty = cat === 'cafe' && R() < 0.5 ? 0.45 : 0.74;
        box(Bm, u, oy0 + ty, o, 0.3, 0.025, 0.3, g(wood, 1.15)); box(A.metal, u, oy0 + ty / 2, o, 0.03, ty / 2, 0.03, [0.2, 0.2, 0.2]);
        for (const s of [-1, 1]) box(Bm, u + s * 0.46, oy0 + ty * 0.3, o + (R() - 0.5) * 0.2, 0.14, ty * 0.3, 0.14, g(wood, 0.8));
      }
      if (W >= 2.0) { const u = R() < 0.5 ? ou0 + 0.35 : ou1 - 0.35; box(Bm, u, oy0 + 0.22, -0.5, 0.17, 0.22, 0.17, [0.62, 0.34, 0.22]); box(Bm, u, oy0 + 0.75, -0.5, 0.26, 0.33, 0.24, [0.22, 0.42, 0.2]); }
    }
  }
  // stage-B room (before tcd-stageC; also bars / lodging fronts): kept unchanged
  _roomB(e, ou0, ou1, oy0, oy1, sp, R) {
    const A = this.A, P = this._P.bind(this), sg = sp.sign, cat = sg.cat, W = ou1 - ou0, uc = (ou0 + ou1) / 2;
    const ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
    const D = 2.8, top = oy1 - 0.3, H = top - oy0;
    // room 'garage' (No. 71 An Nhàn, OWNER_entrance_bluehour.webp + V1 474 s): open garage / lobby bay, dark-brown walls, grey
    // concrete floor, one recessed round ceiling downlight, small framed pictures on the back wall (parked car: traffic, on hold)
    if (sg.room === 'garage') {
      // g26 (gate g26 #1; Dec 2026 owner night photo 05_on_the_rocks/img/OWNER1812_06): the garage is now a DEEP, brightly lit
      // white-painted brick room with ceiling downlights and a red SUV parked nose-out (the r6 dark-brown look came from the
      // older blue-hour photo). Room depth 5.6 m and the car proportions: INFERRED. Car = low-poly boxes (body, glasshouse, wheels).
      const Dg = 5.6, wb = [0.95, 0.95, 0.93], B = A.bay, C = A.concrete, ln = [0.85, 0.85, 0.83];
      this.garageDbg = { ou0: +ou0.toFixed(2), ou1: +ou1.toFixed(2), oy0: +oy0.toFixed(2), oy1: +oy1.toFixed(2), L: +e.L.toFixed(2), ax: +e.ax.toFixed(2), az: +e.az.toFixed(2), dx: +e.dx.toFixed(3), dz: +e.dz.toFixed(3) };
      A.metal.obox(P(e, uc, oy1 - 0.15, 0.08), ex, ey, ez, W / 2 + 0.05, 0.15, 0.14, [0.85, 0.85, 0.84], 1);
      this._rect(B, e, ou0, ou1, oy0, oy1, -Dg, wb, 2);
      for (const [u, n] of [[ou0, ex], [ou1, ex.map(v => -v)]]) B.quad(P(e, u, oy0, -0.22), P(e, u, oy0, -Dg), P(e, u, oy1, -Dg), P(e, u, oy1, -0.22), [[0, 0], [Dg, 0], [Dg, oy1 - oy0], [0, oy1 - oy0]], wb.map(v => v * 0.93), n);
      for (let y = oy0 + 0.15; y < top - 0.05; y += 0.15) for (const [u, s] of [[ou0 + 0.006, 1], [ou1 - 0.006, -1]]) C.obox(P(e, u, y, -(Dg + 0.22) / 2), ex, ey, ez, 0.004, 0.006, (Dg - 0.22) / 2, ln, 1);   // brick courses on the side walls
      for (let y = oy0 + 0.3; y < top - 0.05; y += 0.3) C.obox(P(e, uc, y, -Dg + 0.006), ex, ey, ez, W / 2, 0.005, 0.004, ln, 1);   // and the back wall (sparser: 0.15 m read as a roller shutter)
      B.quad(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, top, -Dg), P(e, ou0, top, -Dg), [[0, 0], [W, 0], [W, Dg], [0, Dg]], [0.97, 0.97, 0.96], [0, -1, 0]);   // ceiling
      C.quad(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, oy1, 0), P(e, ou0, oy1, 0), [[0, 0], [W, 0], [W, 0.3], [0, 0.3]], [0.8, 0.8, 0.78], ez);
      const fy = oy0 + 0.4;   // g31 #9: the garage floor sits ~0.2 m up behind a concrete threshold (06 ref floor line y 555 vs game 590)
      C.quad(P(e, ou0, fy, 0), P(e, ou1, fy, 0), P(e, ou1, fy, -Dg), P(e, ou0, fy, -Dg), [[0, 0], [W / 2, 0], [W / 2, Dg / 2], [0, Dg / 2]], [0.55, 0.55, 0.54], [0, 1, 0]);
      C.obox(P(e, uc, oy0 + 0.2, -0.2), ex, ey, ez, W / 2, 0.2, 0.22, [0.72, 0.72, 0.7], 1); C.obox(P(e, uc, oy0 + 0.1, 0.15), ex, ey, ez, W / 2, 0.1, 0.15, [0.62, 0.62, 0.6], 1);   // 2-step threshold C.obox(P(e, uc, fy + 0.005, -0.03), ex, ey, ez, W / 2, 0.006, 0.05, [0.85, 0.85, 0.83], 1);   // threshold + pale nosing
      for (const k of [0.2, 0.45, 0.7, 0.92]) for (const fu of [0.3, 0.7]) this.glows.push({ p: P(e, ou0 + W * fu, top - 0.02, -Dg * k), r: 0.08, mat: 'glow' });   // ceiling downlights (06)
      if (W > 2.4) { const cu = W > 4.5 ? ou1 - 1.4 : uc + Math.min(0.5, (W - 2.2) / 2) * 0.5, co = -Dg * 0.5,   /* g29 #3: the SUV sits at the POLE end of the 6.5 m opening (06 ref x 610-720 just right of the pole), was mid-room off-frame */ RD = [0.62, 0.07, 0.06], M = A.metal;   // red SUV, nose to the street
        // g31 #9: a real SUV silhouette: body + bonnet, dark glass band all round (windscreen raked), slim red roof, black lower trim,
        // round 8-sided wheels in arches, silver grille + lamps. Car sits on the raised floor fy. INFERRED 4.6 x 1.85 x 1.7 m.
        const y0 = fy, GL = [0.06, 0.08, 0.1], TR = [0.05, 0.05, 0.05], SV = [0.7, 0.7, 0.72];
        M.obox(P(e, cu, y0 + 0.62, co), ex, ey, ez, 0.92, 0.3, 2.3, RD, 1);   // body
        C.obox(P(e, cu, y0 + 0.36, co), ex, ey, ez, 0.94, 0.08, 2.32, TR, 1);   // black lower trim / sills
        M.obox(P(e, cu, y0 + 0.95, co - 0.35), ex, ey, ez, 0.86, 0.04, 1.55, RD, 1);   // belt line
        A.glass.obox(P(e, cu, y0 + 1.25, co - 0.4), ex, ey, ez, 0.85, 0.27, 1.3, GL, 1);   // side glass band (g36: roof +0.2 m)
        for (const k of [-0.42, 0.3]) M.obox(P(e, cu, y0 + 1.25, co + k), ex, ey, ez, 0.865, 0.27, 0.05, [0.1, 0.1, 0.1], 1);   // B / C pillars
        M.obox(P(e, cu, y0 + 1.56, co - 0.45), ex, ey, ez, 0.84, 0.04, 1.3, RD.map(v => v * 0.85), 1);   // roof
        { const a = 0.75, oz = co + 0.9 + 0.25 * Math.sin(a) * 0.5, ey2 = [ez[0] * -Math.sin(a), Math.cos(a), ez[2] * -Math.sin(a)], ez2 = [ez[0] * Math.cos(a), Math.sin(a), ez[2] * Math.cos(a)];
          A.glass.obox(P(e, cu, y0 + 1.17, co + 1.05), ex, ey2, ez2, 0.82, 0.36, 0.02, GL, 1); M.obox(P(e, cu, y0 + 1.17, co + 1.03), ex, ey2, ez2, 0.85, 0.38, 0.012, [0.1, 0.1, 0.1], 1); }   // raked windscreen (black surround)
        { const b = 0.14, eyb = [ez[0] * -Math.sin(b), Math.cos(b), ez[2] * -Math.sin(b)], ezb = [ez[0] * Math.cos(b), Math.sin(b), ez[2] * Math.cos(b)]; M.obox(P(e, cu, y0 + 0.93, co + 1.72), ex, eyb, ezb, 0.9, 0.05, 0.62, RD, 1); }   // g33: bonnet sloping to the nose
        C.obox(P(e, cu, y0 + 0.62, co + 2.31), ex, ey, ez, 0.4, 0.13, 0.01, [0.15, 0.15, 0.16], 1); C.obox(P(e, cu, y0 + 0.62, co + 2.315), ex, ey, ez, 0.42, 0.015, 0.01, SV, 1);   // grille + chrome bar
        for (const du of [-0.7, 0.7]) C.obox(P(e, cu + du, y0 + 0.75, co + 2.305), ex, ey, ez, 0.16, 0.04, 0.01, [0.95, 0.95, 0.92], 1);   // head lamps
        for (const du of [-0.86, 0.86]) for (const dz of [-1.45, 1.45]) { C.obox(P(e, cu + du * 1.06, y0 + 0.58, co + dz), ex, ey, ez, 0.03, 0.16, 0.48, TR, 1);   // arch liners
          for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4, ey3 = [ez[0] * Math.sin(a), Math.cos(a), ez[2] * Math.sin(a)], ez3 = [ez[0] * Math.cos(a), -Math.sin(a), ez[2] * Math.cos(a)];
            C.obox(P(e, cu + du, y0 + 0.36, co + dz), ex, ey3, ez3, 0.12, 0.15, 0.36, TR, 1); }   // 8-sided tyre
          C.obox(P(e, cu + du * 1.15, y0 + 0.36, co + dz), ex, ey, ez, 0.01, 0.2, 0.2, SV, 1); }   // alloy rim
        for (const du of [-0.65, 0.65]) this.glows.push({ p: P(e, cu + du, y0 + 0.75, co + 2.32), r: 0.05, mat: 'glow' }); }   // head-lamp reflections
      return;
    }
    const dark = cat === 'bar', wall = dark ? [0.42, 0.33, 0.27] : cat === 'cafe' ? [0.8, 0.68, 0.52] : cat === 'restaurant' ? [0.86, 0.78, 0.64] : [0.82, 0.78, 0.7];   // was near-white 0.93-0.96: shop rooms burnt to white blocks at night (look plan)
    A.metal.obox(P(e, uc, oy1 - 0.15, 0.08), ex, ey, ez, W / 2 + 0.05, 0.15, 0.14, [0.6, 0.61, 0.62], 1);   // shutter housing (shutter rolled up)
    this._rect(A.bay, e, ou0, ou1, oy0, oy1, -D, wall, 2);                                                     // back wall (glows warm at night)
    for (const [u, n] of [[ou0, ex], [ou1, ex.map(v => -v)]]) A.bay.quad(P(e, u, oy0, -0.22), P(e, u, oy0, -D), P(e, u, oy1, -D), P(e, u, oy1, -0.22), [[0, 0], [D, 0], [D, oy1 - oy0], [0, oy1 - oy0]], wall.map(v => v * 0.92), n);
    A.bay.quad(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, top, -D), P(e, ou0, top, -D), [[0, 0], [W, 0], [W, D], [0, D]], dark ? [0.45, 0.36, 0.3] : [0.88, 0.86, 0.82], [0, -1, 0]);   // ceiling
    A.concrete.quad(P(e, ou0, top, 0), P(e, ou1, top, 0), P(e, ou1, oy1, 0), P(e, ou0, oy1, 0), [[0, 0], [W, 0], [W, 0.3], [0, 0.3]], [0.5, 0.5, 0.5], ez);   // housing soffit face
    A.side.quad(P(e, ou0, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, 0), P(e, ou1, oy0 + 0.01, -D), P(e, ou0, oy0 + 0.01, -D), [[0, 0], [W / 0.6, 0], [W / 0.6, D / 0.6], [0, D / 0.6]], dark ? [0.45, 0.4, 0.36] : [0.92, 0.88, 0.82], [0, 1, 0]);   // tiled floor
    A.amber.obox(P(e, uc, top - 0.025, -D * 0.45), ex, ey, ez, Math.min(W * 0.38, 1.2), 0.02, 0.07, [1, 1, 1], 1);   // ceiling light strip
    for (const a of [0.3, 0.7]) this.glows.push({ p: P(e, ou0 + W * a, top - 0.45, -D * 0.6), r: 0.09, mat: 'glow' });   // pendant globes
    // folding leaves parked at the jambs: glazed aluminium (café / bar / restaurant) or steel grilles (shops)
    const leaf = cat === 'cafe' || cat === 'bar' || cat === 'restaurant' || cat === 'lodging';
    for (const s of [-1, 1]) A.metal.obox(P(e, uc + s * (W / 2 - 0.12), (oy0 + top) / 2, -0.12), ex, ey, ez, 0.1, H / 2, 0.05, leaf ? [0.2, 0.2, 0.21] : [0.36, 0.37, 0.39], 1);
    const box = (acc, u, y, o, hx, hy, hz, col) => acc.obox(P(e, u, y, o), ex, ey, ez, hx, hy, hz, col, 1);
    const wood = R() < 0.5 ? [0.55, 0.38, 0.24] : [0.4, 0.28, 0.18];
    if (cat === 'cafe' || cat === 'restaurant') {
      box(A.wood, uc + (R() - 0.5) * W * 0.3, oy0 + 0.5, -D + 0.35, Math.min(W * 0.32, 1.1), 0.5, 0.28, wood);   // counter / sideboard at the back
      if (cat === 'cafe') box(A.metal, uc + W * 0.18, oy0 + 1.12, -D + 0.35, 0.18, 0.12, 0.14, [0.55, 0.55, 0.56]);   // espresso machine
      const nT = W > 2.6 ? 2 : 1;
      for (let k = 0; k < nT; k++) {
        const u = ou0 + W * (nT === 2 ? (k ? 0.72 : 0.28) : 0.5), o = -1.0 - R() * 0.3, ty = cat === 'cafe' && R() < 0.5 ? 0.45 : 0.74;
        box(A.wood, u, oy0 + ty, o, 0.32, 0.025, 0.32, wood); box(A.metal, u, oy0 + ty / 2, o, 0.03, ty / 2, 0.03, [0.2, 0.2, 0.2]);
        for (const s of [-1, 1]) box(A.wood, u + s * 0.5, oy0 + ty * 0.3, o, 0.15, ty * 0.3, 0.15, wood.map(v => v * 0.85));   // stools / chairs
      }
      if (R() < 0.6) box(A.amber, uc, oy0 + 1.55, -D + 0.03, Math.min(0.6, W * 0.2), 0.3, 0.01, [1, 1, 1]);   // lit menu board
    } else if (cat === 'bar') {
      box(A.wood, uc, oy0 + 0.55, -D + 0.9, W / 2 - 0.25, 0.55, 0.22, [0.22, 0.15, 0.1]);                      // bar counter
      for (let k = 0; k < 3; k++) box(A.wood, uc, oy0 + 1.25 + k * 0.38, -D + 0.12, W / 2 - 0.2, 0.015, 0.1, [0.3, 0.2, 0.12]);   // back-bar shelves
      box(A.amber, uc, oy0 + 1.6, -D + 0.02, W / 2 - 0.25, 0.42, 0.01, [1, 1, 1]);                                // back-bar glow
      const nb = Math.floor(W * 3);
      for (let k = 0; k < nb; k++) { const u = ou0 + 0.3 + (W - 0.6) * (k + 0.5) / nb, y = oy0 + 1.25 + (k % 3) * 0.38 + 0.12; box(A.metal, u, y, -D + 0.12, 0.035, 0.11, 0.035, [[0.2, 0.35, 0.22], [0.5, 0.32, 0.12], [0.75, 0.75, 0.72]][k % 3]); }
      for (let k = 0; k < Math.max(1, Math.floor((W - 0.4) / 0.9)); k++) box(A.metal, ou0 + 0.45 + k * 0.9, oy0 + 0.38, -D + 1.45, 0.16, 0.38, 0.16, [0.18, 0.18, 0.18]);   // bar stools
    } else if (cat === 'lodging') {
      box(A.wood, uc + W * 0.15, oy0 + 0.55, -D + 0.6, Math.min(0.9, W * 0.3), 0.55, 0.3, wood);              // reception desk
      box(A.concrete, uc - W * 0.3, oy0 + 0.25, -0.6, 0.2, 0.25, 0.2, [0.75, 0.4, 0.3]);                     // planter
    } else {   // souvenir / chocolate / tour / other: shelves with goods along the walls + a display table
      const GOODS = sg.goods || (cat === 'souvenir' ? [[0.55, 0.3, 0.15], [0.85, 0.65, 0.3], [0.7, 0.15, 0.12], [0.35, 0.5, 0.25], [0.9, 0.85, 0.7]] : cat === 'tour' ? [[0.95, 0.8, 0.1], [0.2, 0.45, 0.7], [0.9, 0.9, 0.88]] : [[0.3, 0.3, 0.35], [0.75, 0.55, 0.3], [0.85, 0.85, 0.85], [0.55, 0.2, 0.15]]);
      for (const side of [0, 1]) {
        const u = side ? ou1 - 0.22 : ou0 + 0.22;
        for (let k = 0; k < 3; k++) {
          const y = oy0 + 0.5 + k * 0.55; box(A.wood, u, y, -D / 2 - 0.2, 0.2, 0.015, D / 2 - 0.3, [0.85, 0.82, 0.76]);
          for (let j = 0; j < 4; j++) { const c = GOODS[Math.floor(R() * GOODS.length)]; box(A.side, u, y + 0.1, -0.7 - j * 0.48 - R() * 0.1, 0.12, 0.08 + R() * 0.05, 0.13, c); }
        }
      }
      for (let k = 0; k < 3; k++) box(A.wood, uc, oy0 + 0.6 + k * 0.5, -D + 0.12, W / 2 - 0.45, 0.015, 0.12, [0.85, 0.82, 0.76]);
      const ng = Math.floor(W * 2);
      for (let k = 0; k < ng; k++) { const c = GOODS[Math.floor(R() * GOODS.length)]; box(A.side, ou0 + 0.5 + (W - 1.0) * (k + 0.5) / ng, oy0 + 0.72 + (k % 3) * 0.5, -D + 0.14, 0.09, 0.1, 0.08, c); }
      box(A.wood, uc, oy0 + 0.4, -1.3, Math.min(0.55, W * 0.2), 0.4, 0.4, [0.5, 0.36, 0.24]);                // display table
      for (let j = 0; j < 4; j++) box(A.side, uc + (j - 1.5) * 0.22, oy0 + 0.86, -1.3 + (R() - 0.5) * 0.4, 0.08, 0.06, 0.1, GOODS[j % GOODS.length]);
    }
  }
  // Light pool on the ground in front of an open bay (ChatGPT plan P0 / AGREED_LOOK_PLAN C: additive decal, no light
  // source). tcd-stageC: a 7 x 5 vertex grid (was one quad whose 4 corners only followed the ground: on stepped terraces it
  // sank under the upper sub-step), 1.4 m wider than the bay, 3.4 m out onto the terrace and the road edge; colour and
  // strength per category in aC (shops neutral warm-white, cafés / restaurants / bars warmer). Video: 11-25 / 12-15 warm
  // spill on the wet pavement in front of every open shop at 21:00.
  _pool(e, u0, u1, y0, gi, cat = 'other') {
    const Q = this.poolQ || (this.poolQ = { P: [], U: [], G: [], C: [], I: [] }), P = this._P.bind(this), a = u0 - 0.7, b = u1 + 0.7, D = 3.4, NU = 6, NV = 4;
    const warm = cat === 'cafe' || cat === 'restaurant' || cat === 'bar' || cat === 'breakfast';
    const col = warm ? [1.0, 0.66, 0.36] : [1.0, 0.84, 0.62], k = POOL_K * (warm ? 0.42 : 0.4) * Math.min(1.2, 0.55 + (u1 - u0) * 0.15);
    { const pc = P(e, (u0 + u1) / 2, 0, 1.7); if (Math.hypot(pc[0] + 290.3, pc[2] + 221.6) < 4.5) return; }   // g33 A1: no pool on the An Nhàn / No. 71 forecourt (it rendered as a black slab in otr_06 / 15)
    const i0 = Q.P.length / 3;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const tu = i / NU, tv = j / NV, u = a + (b - a) * tu, o = 0.05 + (D - 0.05) * tv, p = P(e, u, 0, o);
      let y = this._gy(p[0], p[2]); if (!Number.isFinite(y) || y < y0 - 1.5) y = y0;
      Q.P.push(p[0], Math.min(y, y0 + 0.3) + 0.025, p[2]); Q.U.push(tu, tv); Q.G.push(gi); Q.C.push(col[0] * k, col[1] * k, col[2] * k);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = i0 + j * (NU + 1) + i; Q.I.push(q, q + 1, q + NU + 2, q, q + NU + 2, q + NU + 1); }
  }
  _poolMesh() {
    const Q = this.poolQ; this.poolQ = null; if (!Q || !Q.I.length) return;
    if (!this.poolMat) { this.poolMat = poolMaterial(); this.poolMat.uniforms.uOpen.value[31] = 1; }
    // bug fix (tcd-stageC): _bkFinish ran before this material existed, so _bkApply never set uOpen for groups that were
    // already open at build time -> most pools stayed dark. Sync every group's state now.
    if (this.bk) for (const gg of this.bk.values()) if (gg.idx < 31) this.poolMat.uniforms.uOpen.value[gg.idx] = gg.isOpen ? 1 : 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q.U, 2)); g.setAttribute('aG', new THREE.Float32BufferAttribute(Q.G, 1)); g.setAttribute('aC', new THREE.Float32BufferAttribute(Q.C, 3)); g.setIndex(Q.I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.poolMat); m.name = 'arch:light_pools'; m.renderOrder = 3; m.castShadow = false; m.receiveShadow = false; this.group.add(m);
  }
  // street side of an open breakfast shop: 2-3 low steel tables with plastic stools, stove + mould tray at the kerb side
  _bkShop(f, Rr, onGround) {
    const e = f.e, h = (this.bkVenueHours && this.bkVenueHours[f.venue]) || [6, 11], g = this._bkGroupFor(h);
    const P = (u, o) => [f.p[0] + e.dx * u + e.nx * o, f.p[2] + e.dz * u + e.nz * o], oP = Math.max(0.5, (f.sd || 0) + 0.3);
    const ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
    const col = PLASTIC[Math.floor(Rr() * PLASTIC.length)];
    // seats on the street terrace; shops raised behind a long stair (no terrace in front) seat inside the open bay
    const out = onGround(...P(0, oP + 0.6)) != null, oT = out ? oP + 0.6 : -0.8, gy = (x, z) => out ? onGround(x, z) : f.y + 0.02;
    for (let k = 0; k < (out ? 3 : 2); k++) { const [x, z] = P(-f.W / 2 + 0.55 + k * 1.1, oT); const y = gy(x, z); if (y == null) continue; g.pl.addYaw('table_low', x, y, z, Math.atan2(e.dx, e.dz), 1, [0.72, 0.73, 0.75]);
      for (let s = 0; s < 4; s++) { const a = s * 1.57 + 0.4, sx = x + Math.cos(a) * 0.45, sz = z + Math.sin(a) * 0.45, sy = gy(sx, sz); if (sy != null) g.pl.addYaw('stool', sx, sy, sz, Rr(), 0.85, col); } }
    if (this.bkStove.has(f.venue)) return; this.bkStove.add(f.venue);   // one stove per shop, even when it spans two bays
    let [x, z] = P(f.W / 2 - 0.45, oP + 0.25), y = onGround(x, z);
    if (y == null) { [x, z] = P(f.W / 2 - 0.45, 0.12); y = f.y; }   // stove on the top landing at the shutter line
    g.stove.obox([x, y + 0.33, z], ex, ey, ez, 0.32, 0.33, 0.24, [0.24, 0.21, 0.19], 1);                     // charcoal stove
    g.tray.obox([x, y + 0.7, z], ex, ey, ez, 0.36, 0.04, 0.28, [0.62, 0.36, 0.24], 1);                       // clay mould tray
    for (let i = -1; i <= 1; i++) g.embers.push([x + e.dx * i * 0.18, y + 0.6, z + e.dz * i * 0.18]);
    g.smoke.push([x, y + 0.8, z]);
  }
  _bkFinish() {
    if (!this.bk) return;
    if (!this.emberMat) { this.emberMat = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff5a14, emissiveIntensity: 2.4 }); this.emberMat.name = 'A_ember'; }
    if (!this.smokeMat) this.smokeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uLight: { value: 1 }, uAmt: { value: 1 } },
      vertexShader: 'attribute float aSeed; uniform float uTime, uScale; varying float vA;\n' +
        'void main() { float age = fract(uTime * 0.16 + aSeed);\n' +
        '  vec3 p = position + vec3(sin(aSeed * 37.0 + uTime * 0.6) * 0.2 * age + 0.6 * age * age, age * 2.6, cos(aSeed * 53.0 + uTime * 0.45) * 0.2 * age);\n' +
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;\n' +
        '  gl_PointSize = (0.3 + 1.1 * age) * uScale / max(0.5, -mv.z); vA = smoothstep(0.0, 0.15, age) * (1.0 - age); }',
      fragmentShader: 'uniform float uLight, uAmt; varying float vA;\n' +
        'void main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0; if (d > 1.0) discard;\n' +
        '  gl_FragColor = vec4(vec3(0.8, 0.8, 0.82) * uLight, (1.0 - d) * (1.0 - d) * vA * 0.42 * uAmt); }',
      transparent: true, depthWrite: false });
    const sz = new THREE.Vector2(), N = 16, sph = new THREE.SphereGeometry(1, 8, 6);
    const hour = this.atmo.hour ?? 12;
    // shop-front hours groups (no props of their own, audit C1): all their roller shutters live in ONE mesh; when a
    // group opens or closes only the index buffer changes (_shutIndex), so every opening-hours window costs no draw call
    const shops = [...this.bk.values()].filter(g => !g.pl.list.size && !g.smoke.length && !g.embers.length);
    this.shutAll = null;
    if (shops.length) {
      const geos = [], ranges = []; let off = 0;
      for (const g of shops) { const sg = g.shut.geometry(); if (!sg) continue; geos.push(sg); g.shared = true; g.range = [off, sg.index.count]; off += sg.index.count; }
      const mg = geos.length ? mergeGeometries(geos, false) : null; geos.forEach(x => x.dispose());
      if (mg) {
        this.shutIdxAll = mg.index.array.slice(); mg.setIndex(new THREE.BufferAttribute(new Uint32Array(this.shutIdxAll.length), 1)); mg.index.setUsage(THREE.DynamicDrawUsage);
        const m = new THREE.Mesh(mg, this.M.metal); m.name = 'arch:shop_shutters'; m.castShadow = true; m.receiveShadow = true; this.group.add(m); this.shutAll = m;
      }
    }
    for (const g of this.bk.values()) {
      if (g.shared) { g.isOpen = null; this._bkApply(g, hour); continue; }
      const sg = g.shut.geometry(); g.shutMesh = null;
      if (sg) { g.shutMesh = new THREE.Mesh(sg, this.M.metal); g.shutMesh.name = 'arch:bk_shutters:' + g.key; g.shutMesh.castShadow = true; this.group.add(g.shutMesh); }
      const og = new THREE.Group(); og.name = 'arch:bk_open:' + g.key; g.openGrp = og;
      g.pl.build(og);
      for (const [acc, mat] of [[g.stove, this.M.concrete], [g.tray, this.M.brick]]) { const geo = acc.geometry(); if (geo) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; og.add(m); } }
      if (g.embers.length) { const im = new THREE.InstancedMesh(sph, this.emberMat, g.embers.length), m4 = new THREE.Matrix4(); g.embers.forEach((p, i) => { m4.makeScale(0.07, 0.035, 0.07); m4.setPosition(p[0], p[1], p[2]); im.setMatrixAt(i, m4); }); im.computeBoundingSphere(); og.add(im); }
      if (g.smoke.length) {
        const pos = [], seed = []; for (const p of g.smoke) for (let i = 0; i < N; i++) { pos.push(p[0], p[1], p[2]); seed.push(i / N + (p[0] * 0.13 % 0.05)); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
        const pts = new THREE.Points(geo, this.smokeMat); pts.frustumCulled = false; pts.renderOrder = 5; pts.name = 'arch:bk_smoke';
        pts.onBeforeRender = (renderer, scene, camera) => { renderer.getDrawingBufferSize(sz); this.smokeMat.uniforms.uScale.value = sz.y * camera.projectionMatrix.elements[5] * 0.5; };
        og.add(pts);
      }
      this.group.add(og);
      g.isOpen = null; this._bkApply(g, hour);
    }
  }
  _bkApply(g, hour) {
    const h = ((hour % 24) + 24) % 24, open = g.h[1] > 24 ? (h >= g.h[0] || h < g.h[1] - 24) : (h >= g.h[0] && h < g.h[1]);
    if (open === g.isOpen) return; g.isOpen = open;
    if (this.poolMat && g.idx !== undefined && g.idx < 31) this.poolMat.uniforms.uOpen.value[g.idx] = open ? 1 : 0;
    if (g.openGrp) g.openGrp.visible = open; if (g.shutMesh) g.shutMesh.visible = !open;
    if (g.shared) this._shutIndex();
  }
  _shutIndex() {   // index buffer of the shared shop-shutter mesh = the closed groups' triangles
    const m = this.shutAll; if (!m) return;
    const I = m.geometry.index, A = I.array, src = this.shutIdxAll; let n = 0;
    for (const g of this.bk.values()) if (g.shared && g.range && g.isOpen === false) { A.set(src.subarray(g.range[0], g.range[0] + g.range[1]), n); n += g.range[1]; }
    m.geometry.setDrawRange(0, n); m.visible = n > 0; I.needsUpdate = true;
  }
  // B21-style plinth (APPROXIMATION, §11.2 #8): stone terrace at GF level, 4-5 full-width steps down to the street
  // terrace, black steel railing on the terrace ends, a generic red beer neon on the upper floor
  _b21Plinth(e, st) {
    const uc = e.L / 2, Wd = Math.max(3, e.L - 0.8), A = this.A;
    let K = 6; for (let o = 0.5; o < 8; o += 0.25) { const q = this._P(e, uc, 0, o); if (this.roads.query(q[0], q[2], 0)) { K = o; break; } }
    const q = this._P(e, uc, 0, Math.max(0.6, K - 0.4)); let gy = this._gy(q[0], q[2]);
    if (!Number.isFinite(gy)) gy = Math.max(this.hf.height(q[0], q[2]), (this.roads.query(q[0], q[2], 0.5)?.y ?? -1e9) - 0.04);
    const rise = st.floor0 - gy; this.b21 = { skipped: [+(+st.floor0).toFixed(2), +gy.toFixed(2), K, +e.L.toFixed(1), st.b.id] }; if (!(rise >= 0.3 && rise <= 1.6)) return;
    const n = Math.max(3, Math.min(6, Math.round(rise / 0.17))), h = rise / n, run = Math.min(0.3, Math.max(0.22, (K - 0.6) / (n + 3))), D = Math.max(0.6, K - 0.4 - n * run);
    const ax = [e.dx, 0, e.dz], ay = [0, 1, 0], az = [e.nx, 0, e.nz], tint = [0.82, 0.8, 0.76];
    A.stone.obox(this._P(e, uc, (gy - 0.3 + st.floor0) / 2, D / 2), ax, ay, az, Wd / 2, (rise + 0.3) / 2, D / 2, tint, 1.5);
    for (let i = 0; i < n - 1; i++) { const top = gy + h * (i + 1), o = D + (n - 1 - i) * run - run / 2; A.stone.obox(this._P(e, uc, (gy - 0.3 + top) / 2, o), ax, ay, az, Wd / 2, (top - gy + 0.3) / 2, run / 2, tint, 1.5); }
    for (const u of [uc - Wd / 2 + 0.05, uc + Wd / 2 - 0.05]) {   // railing on both terrace ends
      A.metal.obox(this._P(e, u, st.floor0 + 0.95, D / 2), ax, ay, az, 0.025, 0.025, D / 2, [0.08, 0.08, 0.09], 1);
      for (let o = 0.1; o <= D; o += 0.12) A.metal.obox(this._P(e, u, st.floor0 + 0.47, o), ax, ay, az, 0.01, 0.47, 0.01, [0.08, 0.08, 0.09], 1);
    }
    if (st.floors >= 2) this.signs.push({ e, u: e.L * 0.28, y: st.floor0 + st.gH + 0.9, w: 1.7, h: 0.55, entry: this._signEntry({ name: CORNER_BAR.neon[0], sub: CORNER_BAR.neon[1], bg: '#120404', fg: '#ff3a30', style: 'neon' }), style: 'neon', o: 0.1 });
    this.b21 = { id: st.b.id, rise: +rise.toFixed(2), steps: n - 1, D: +D.toFixed(2), K };
  }
  // Dốc Nhà Làng mural lane (§11.2 #4): stone retaining walls with ORIGINAL procedural murals (not copies of the real
  // 28 murals), potted flowers on top, a red LED string at night. Positions are approximate (alley polylines from OSM).
  _muralLane() {
    const R = rng(1311); let id = 0;
    for (const rid of MURAL_LANE.roads) {
      const r = this.roads.list.find(q => q.id === rid); if (!r) continue;
      const p = r.p, n = r.n3; let acc = 0, next = 2.5, red = 0;
      for (let j = 0; j < n - 1 && id < MURAL_LANE.panels; j++) {
        const ax = p[j * 3], az = p[j * 3 + 2], bx = p[j * 3 + 3], bz = p[j * 3 + 5], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.5) { acc += L; continue; }
        const dx = (bx - ax) / L, dz = (bz - az) / L;
        while (next < acc + L && id < MURAL_LANE.panels) {
          const t = next - acc, side = id % 2 ? 1 : -1, len = Math.min(4.5, 2.8 + R() * 1.8), hgt = 1.7 + R() * 0.7, off = r.w / 2 + 0.35;
          const ox = -dz * side, oz = dx * side, cx = ax + dx * t + ox * off, cz = az + dz * t + oz * off;
          next += len + 2.5 + R() * 4;
          const other = this.roads.query(cx + ox * 0.2, cz + oz * 0.2, 0); if (other && other.road.id !== rid) continue;
          // never stand in front of a house front: skip when a mapped building lies within 3 m behind the wall
          let blocked = false;
          for (const a of [-0.5, 0, 0.5]) for (const o of [0.3, 1.5, 3.0]) { const x = cx + dx * a * len + ox * o, z = cz + dz * a * len + oz * o; if (this.buildings.collide(x, z, 0.3)) blocked = true; }
          if (blocked) { next -= len + 1.5; continue; }
          const e = { ax: cx - dx * len / 2, az: cz - dz * len / 2, bx: cx + dx * len / 2, bz: cz + dz * len / 2, L: len, dx, dz, nx: -ox, nz: -oz };
          const y0 = Math.min(this.hf.height(e.ax, e.az), this.hf.height(e.bx, e.bz)) - 0.3, top = Math.max(this.hf.height(e.ax, e.az), this.hf.height(e.bx, e.bz)) + hgt;
          this.A.stone.obox(this._P(e, len / 2, (y0 + top) / 2, -0.15), [dx, 0, dz], [0, 1, 0], [e.nx, 0, e.nz], len / 2, (top - y0) / 2, 0.15, [0.78, 0.76, 0.7], 1.5);
          this.murals.push({ e, u0: 0.12, u1: len - 0.12, y0: top - hgt + 0.15, y1: top - 0.12, o: 0.012, id: id % 4 });
          for (let u = 0.4; u < len; u += 1.1) { const q = this._P(e, u, top, -0.15); this.pl.addYaw(R() < 0.5 ? 'pot_plant' : 'styro_planter', q[0], top, q[2], R() * 6, 0.9 + R() * 0.4, [0.9, 1, 0.9]); }
          if (red < 40) for (let u = 0.2; u < len; u += 0.6) { const q = this._P(e, u, top + 0.35, 0.05); this.glows.push({ p: q, r: 0.04, mat: 'red' }); red++; }
          id++;
        }
        acc += L;
      }
    }
    this.lanePanels = id;
  }
  _steps(e, uc, st, W = 1.5) {
    const q = this._P(e, uc, 0, 0.6), ground = this._gy(q[0], q[2]);
    const rise = st.floor0 - ground; if (rise < 0.12 || rise > 2.5) return 0;
    const nStep = Math.max(1, Math.round(rise / 0.17)), h = rise / nStep, run = nStep > 4 ? 0.26 : 0.3;
    for (let i = 0; i < nStep; i++) {
      const y = ground + h * (i + 0.5), o = (nStep - i) * run - run / 2 + 0.05;
      const c = this._P(e, uc, y - h * i / 2 - h / 2 + (h * (i + 1)) / 2, 0);
      // each step block spans from ground to its tread to avoid floating
      const top = ground + h * (i + 1), cen = this._P(e, uc, (ground + top) / 2, o);
      this.A.stone.obox(cen, [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], W / 2, (top - ground) / 2, run / 2, [0.95, 0.95, 0.95], 1.5);
    }
    return nStep * run;
  }

  // ---------------------------------------------------------------- roofs
  _flatRoof(xs, edges, top, st) {
    const c = this.A.concrete, n = xs.length / 2, col = [0.62, 0.6, 0.56];
    // slab (fan triangulation via ear clipping by THREE.ShapeUtils)
    const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(xs[i * 2], xs[i * 2 + 1]));
    const tris = THREE.ShapeUtils.triangulateShape(pts, []);
    for (const t of tris) { const p = t.map(i => [xs[i * 2], top, xs[i * 2 + 1]]); c.tri(p[0], p[1], p[2], p.map(q => [q[0] / 2, q[2] / 2]), col, [0, 1, 0]); }
    // parapet: outer face continues the wall, inner face, coping
    const ph = 0.95, tile = st.wallMat === 'stuccoOld' ? 2.5 : 2;
    let uAcc = 0;
    for (const e of edges) {
      for (const sp of (e.spans || [{ U0: 0, U1: e.L, col: st.wall, wallMat: st.wallMat, ph }])) {
        const h = sp.ph || ph, tl = sp.wallMat === 'stuccoOld' ? 2.5 : 2, P = this._P.bind(this);
        this._rect(this.A[sp.wallMat], e, sp.U0, sp.U1, top, top + h, 0, sp.col, tl, uAcc);
        this._rect(this.A[sp.wallMat], e, sp.U0, sp.U1, top, top + h, -0.2, sp.col.map(v => v * 0.85), tl, uAcc, [-e.nx, 0, -e.nz]);
        this._bandSpan(c, e, sp.U0, sp.U1, top + h, 0.08, 0.06, [0.8, 0.79, 0.75], 0.06);
        c.quad(P(e, sp.U0, top + h, -0.2), P(e, sp.U1, top + h, -0.2), P(e, sp.U1, top + h, 0), P(e, sp.U0, top + h, 0), [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], [0.8, 0.79, 0.75], [0, 1, 0]);
        // ends of a raised plot parapet
        for (const uu of [sp.U0, sp.U1]) c.quad(P(e, uu, top + ph, -0.2), P(e, uu, top + ph, 0), P(e, uu, top + h, 0), P(e, uu, top + h, -0.2), [[0, 0], [0.2, 0], [0.2, 1], [0, 1]], sp.col, [uu === sp.U0 ? -e.dx : e.dx, 0, uu === sp.U0 ? -e.dz : e.dz]);
        if (e === st.front) this._bandSpan(c, e, sp.U0, sp.U1, top - 0.35, 0.3, 0.18, sp.col, 0.15);
      }
      uAcc += e.L;
    }
    // rooftop: stainless tank + maybe solar heater + stair "tum" with a small tiled hip roof (very common)
    const R = st.R; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += xs[i * 2]; cz += xs[i * 2 + 1]; } cx /= n; cz /= n;
    const ob = obb(xs), ax = [ob.dx, 0, ob.dz], bz = [-ob.dz, 0, ob.dx];
    const at = (a, b) => [a * ob.dx - b * ob.dz, top, a * ob.dz + b * ob.dx];
    const am = (ob.a0 + ob.a1) / 2, bm = (ob.b0 + ob.b1) / 2, la = ob.a1 - ob.a0, lb = ob.b1 - ob.b0;
    const back = st.front ? Math.sign((st.front.ax + st.front.bx) / 2 * ob.dx + (st.front.az + st.front.bz) / 2 * ob.dz - am) || 1 : 1;
    const roofTile = R() < 0.5 ? 'tile' : 'metal';
    // ~1/3 of slabs carry a full low-pitch sheet-metal (tôn) or tile roof on posts above the parapet — very common
    // in Đà Lạt against rain; the rest keep the open terrace with tum / tank / solar heater.
    const rectness = (la * lb) > 0 ? Math.abs(signedArea(xs)) / (la * lb) : 0;
    if (rectness > 0.8 && la > 3 && lb > 3 && la * lb < 260 && R() < 0.36) {
      const capMat = R() < 0.72 ? 'metal' : 'tile', y = top + 1.25;
      this._hipRect(at(am, bm), ax, bz, la / 2 + 0.3, lb / 2 + 0.3, y, capMat === 'metal' ? 0.26 : 0.5, st, capMat);
      return;
    }
    if (la > 4 && lb > 3) {
      const p = at(am - back * la * 0.25, bm); if (R() < 0.6 && pip(p[0], p[2], xs)) {
        const hw = Math.min(1.6, lb * 0.3), hd = Math.min(1.8, la * 0.2), h = 2.6;
        this.A[st.wallMat].obox([p[0], top + h / 2, p[2]], ax, [0, 1, 0], bz, hd, h / 2, hw, st.wall, 2);
        this._hipRect(p, ax, bz, hd + 0.35, hw + 0.35, top + h, roofTile === 'tile' ? 0.75 : 0.35, st, roofTile);
        this.pl.add('water_tank', [...at(am - back * la * 0.25, bm + hw * 0.2)].map((v, i) => i === 1 ? top + h : v), bz, [-ax[0], 0, -ax[2]], [1, 1, 1]);
      }
      if (R() < 0.6) { const q = at(am + back * la * 0.1, bm + lb * 0.2); if (pip(q[0], q[2], xs)) this.pl.add('solar_heater', q, ax, bz); }
      else { const q = at(am + back * la * 0.1, bm - lb * 0.2); if (pip(q[0], q[2], xs)) this.pl.add('water_tank', q, bz, [-ax[0], 0, -ax[2]]); }
    }
  }
  _hipRect(c, ax, bz, ha, hb, y, pitch, st, mat = 'tile') {
    // hip roof over a rectangle centred c with half sizes (ha along ax, hb along bz) at eave height y
    const A = this.A[mat], s = Math.min(ha, hb), rise = s * pitch, ridge = Math.abs(ha - hb);
    const alongA = ha >= hb, L = (alongA ? ha : hb) - s;
    const P = (a, b, yy) => [c[0] + ax[0] * a + bz[0] * b, yy, c[2] + ax[2] * a + bz[2] * b];
    const r0 = alongA ? P(-L, 0, y + rise) : P(0, -L, y + rise), r1 = alongA ? P(L, 0, y + rise) : P(0, L, y + rise);
    const e = [P(-ha, -hb, y), P(ha, -hb, y), P(ha, hb, y), P(-ha, hb, y)];
    const col = (st && st.venue && st.venue.roofCol) || [1, 1, 1], slope = Math.hypot(s, rise);   // venue.roofCol: MIYAEN dark slate
    const face = (p0, p1, q1, q0, wlen) => A.quad(p0, p1, q1, q0, [[0, 0], [wlen / 2, 0], [wlen / 2 - 0.001, slope / 2], [0, slope / 2]], col, [0, 1, 0]);
    if (alongA) {
      face(e[0], e[1], r1, r0, 2 * ha); face(e[2], e[3], r0, r1, 2 * ha);
      A.tri(e[1], e[2], r1, [[0, 0], [2 * hb / 2, 0], [hb / 2, slope / 2]], col, [0, 1, 0]); A.tri(e[3], e[0], r0, [[0, 0], [2 * hb / 2, 0], [hb / 2, slope / 2]], col, [0, 1, 0]);
    } else {
      face(e[1], e[2], r1, r0, 2 * hb); face(e[3], e[0], r0, r1, 2 * hb);
      A.tri(e[0], e[1], r0, [[0, 0], [ha, 0], [ha / 2, slope / 2]], col, [0, 1, 0]); A.tri(e[2], e[3], r1, [[0, 0], [ha, 0], [ha / 2, slope / 2]], col, [0, 1, 0]);
    }
    // soffit (underside) + fascia board
    const cc = this.A.concrete; cc.quad(e[0], e[1], e[2], e[3], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.8, 0.78, 0.72], [0, -1, 0]);
    for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4]; this.A.wood.quad(p, q, [q[0], q[1] - 0.2, q[2]], [p[0], p[1] - 0.2, p[2]], [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], st.shutter.map(v => v * 0.8 + 0.15), [p[0] + q[0] - 2 * c[0], 0, p[2] + q[2] - 2 * c[2]]); }
    return { e, r0, r1, rise };
  }
  _pitched(xs, ob, top, st, kind) {
    const ax = [ob.dx, 0, ob.dz], bz = [-ob.dz, 0, ob.dx], am = (ob.a0 + ob.a1) / 2, bm = (ob.b0 + ob.b1) / 2;
    const c = [am * ob.dx - bm * ob.dz, top, am * ob.dz + bm * ob.dx];
    const ha = (ob.a1 - ob.a0) / 2 + 0.6, hb = (ob.b1 - ob.b0) / 2 + 0.6;
    const pitch = st.venue && st.venue.roofPitch ? st.venue.roofPitch : kind === 'hip' ? 0.95 : 0.7;   // venue.roofPitch: MIYAEN low main roof behind the porch gable (owner photos)
    // close the wall tops (the footprint may be non-rectangular under the rectangle roof): ceiling slab
    const n = xs.length / 2, pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(xs[i * 2], xs[i * 2 + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { const p = t.map(i => [xs[i * 2], top, xs[i * 2 + 1]]); this.A.concrete.tri(p[0], p[1], p[2], [[0, 0], [1, 0], [0, 1]], [0.5, 0.5, 0.5], [0, -1, 0]); }
    let r;
    if (kind === 'hip') r = this._hipRect(c, ax, bz, ha, hb, top, pitch, st);
    else r = this._gable(c, ax, bz, ha, hb, top, pitch, st, xs);
    // ridge + hip tiles, gutters on long eaves, chimney
    const ridgeLine = (p, q) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L < 0.3) return; const ex = d.map(v => v / L); const nzv = [-ex[2], 0, ex[0]]; const hzl = Math.hypot(nzv[0], nzv[2]) || 1;
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...ex).multiplyScalar(L), new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(...ex)).cross(new THREE.Vector3(...ex)).negate().normalize(), new THREE.Vector3(nzv[0] / hzl, 0, nzv[2] / hzl)); if (m.determinant() < 0) { const el = m.elements; el[8] = -el[8]; el[9] = -el[9]; el[10] = -el[10]; } m.setPosition(p[0], p[1] + 0.02, p[2]);
      let Lst = this.pl.list.get('ridge_1m'); if (!Lst) this.pl.list.set('ridge_1m', Lst = []); Lst.push([m, null]); };
    ridgeLine(r.r0, r.r1);
    if (kind === 'hip') { const e = r.e; for (let i = 0; i < 4; i++) ridgeLine(e[i], (i === 0 || i === 3) ? r.r0 : r.r1); }
    // gutters along the two long eaves
    const e = r.e, longA = ha >= hb;
    const eaves = kind === 'hip' ? (longA ? [[e[0], e[1]], [e[2], e[3]]] : [[e[1], e[2]], [e[3], e[0]]]) : [[r.e[0], r.e[1]], [r.e[2], r.e[3]]];
    for (const [p, q] of eaves) {
      const d = [q[0] - p[0], 0, q[2] - p[2]], L = Math.hypot(d[0], d[2]); const ex = [d[0] / L, 0, d[2] / L]; const out = [ex[2], 0, -ex[0]];
      const cxo = (p[0] + q[0]) / 2 - c[0], czo = (p[2] + q[2]) / 2 - c[2]; const sgn = out[0] * cxo + out[2] * czo > 0 ? 1 : -1;
      for (let a = 0; a < L - 0.01; a += 1) this.pl.add('gutter_1m', [p[0] + ex[0] * a, p[1] - 0.04, p[2] + ex[2] * a], ex, [out[0] * sgn, 0, out[2] * sgn], [Math.min(1, L - a), 1, 1]);
    }
    if ((kind === 'hip' || st.R() < 0.5) && !(st.venue && st.venue.facade === 'miyaen')) {   // MIYAEN: no generic brick chimney (photos: only its 2 white chimneys, miyaenFacade.js)
      const off = (longA ? ha : hb) * 0.35, cp = longA ? [c[0] + ax[0] * off, c[2] + ax[2] * off] : [c[0] + bz[0] * off, c[2] + bz[2] * off];
      this.pl.add('chimney', [cp[0], top + r.rise * 0.45, cp[1]], ax, bz, [1, 1.1 + r.rise * 0.25, 1]);
    }
  }
  _gable(c, ax, bz, ha, hb, top, pitch, st, xs) {
    const A = this.A.tile, longA = ha >= hb; const s = longA ? hb : ha, rise = s * pitch, slope = Math.hypot(s, rise);
    const P = (a, b, yy) => [c[0] + ax[0] * a + bz[0] * b, yy, c[2] + ax[2] * a + bz[2] * b];
    let e, r0, r1;
    if (longA) { e = [P(-ha, -hb, top), P(ha, -hb, top), P(ha, hb, top), P(-ha, hb, top)]; r0 = P(-ha, 0, top + rise); r1 = P(ha, 0, top + rise); }
    else { e = [P(ha, -hb, top), P(ha, hb, top), P(-ha, hb, top), P(-ha, -hb, top)]; r0 = P(0, -hb, top + rise); r1 = P(0, hb, top + rise); }
    const W = 2 * (longA ? ha : hb);
    A.quad(e[0], e[1], r1, r0, [[0, 0], [W / 2, 0], [W / 2, slope / 2], [0, slope / 2]], [1, 1, 1], [0, 1, 0]);
    A.quad(e[2], e[3], r0, r1, [[0, 0], [W / 2, 0], [W / 2, slope / 2], [0, slope / 2]], [1, 1, 1], [0, 1, 0]);
    // gable triangles (inset to the wall line = 0.6 m overhang removed) in wall stucco
    const inset = 0.6, wa = this.A[st.wallMat];
    const g0 = longA ? [P(-ha + inset, -hb + inset, top), P(-ha + inset, hb - inset, top), P(-ha + inset, 0, top + rise * (1 - inset / s))] : [P(-ha + inset, -hb + inset, top), P(ha - inset, -hb + inset, top), P(0, -hb + inset, top + rise * (1 - inset / s))];
    const g1 = longA ? [P(ha - inset, hb - inset, top), P(ha - inset, -hb + inset, top), P(ha - inset, 0, top + rise * (1 - inset / s))] : [P(ha - inset, hb - inset, top), P(-ha + inset, hb - inset, top), P(0, hb - inset, top + rise * (1 - inset / s))];
    for (const g of [g0, g1]) { const cen = [(g[0][0] + g[1][0]) / 2 - c[0], 0, (g[0][2] + g[1][2]) / 2 - c[2]]; wa.tri(g[0], g[1], g[2], [[0, 0], [1, 0], [0.5, 0.5]], st.wall, cen); }
    // soffit + fascia + barge boards
    this.A.concrete.quad(e[0], e[1], e[2], e[3], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.8, 0.78, 0.72], [0, -1, 0]);
    for (const [p, q] of [[e[0], r0], [r0, e[3]], [e[1], r1], [r1, e[2]], [e[0], e[1]], [e[2], e[3]]]) {
      const out = [p[0] + q[0] - 2 * c[0], 0, p[2] + q[2] - 2 * c[2]];
      this.A.wood.quad(p, q, [q[0], q[1] - 0.22, q[2]], [p[0], p[1] - 0.22, p[2]], [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], st.shutter.map(v => v * 0.6 + 0.2), out);
    }
    return { e, r0, r1, rise };
  }
  _mono(xs, ob, top, st) {
    const ax = [ob.dx, 0, ob.dz], bz = [-ob.dz, 0, ob.dx], am = (ob.a0 + ob.a1) / 2, bm = (ob.b0 + ob.b1) / 2;
    const ha = (ob.a1 - ob.a0) / 2 + 0.4, hb = (ob.b1 - ob.b0) / 2 + 0.4, c = [am * ob.dx - bm * ob.dz, top, am * ob.dz + bm * ob.dx];
    const P = (a, b, yy) => [c[0] + ax[0] * a + bz[0] * b, yy, c[2] + ax[2] * a + bz[2] * b];
    const fall = 2 * hb * 0.12;
    const q = [P(-ha, -hb, top), P(ha, -hb, top), P(ha, hb, top + fall), P(-ha, hb, top + fall)];
    this.A.metal.quad(q[0], q[1], q[2], q[3], [[0, 0], [2 * ha / 2, 0], [2 * ha / 2, 2 * hb / 2], [0, 2 * hb / 2]], [0.35 + st.R() * 0.5, 0.4, 0.45], [0, 1, 0]);
    this.A.metal.quad(q[0], q[1], q[2], q[3], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.4, 0.4, 0.4], [0, -1, 0]);
    // close the gap between wall top and sloped roof
    const n = xs.length / 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ya = top + fall * ((-xs[i * 2] * ob.dz + xs[i * 2 + 1] * ob.dx) - bm + hb) / (2 * hb), yb = top + fall * ((-xs[j * 2] * ob.dz + xs[j * 2 + 1] * ob.dx) - bm + hb) / (2 * hb);
      const dx = xs[j * 2] - xs[i * 2], dz = xs[j * 2 + 1] - xs[i * 2 + 1];
      this.A[st.wallMat].quad([xs[i * 2], top, xs[i * 2 + 1]], [xs[j * 2], top, xs[j * 2 + 1]], [xs[j * 2], yb, xs[j * 2 + 1]], [xs[i * 2], ya, xs[i * 2 + 1]], [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], st.wall, [dz, 0, -dx]); }
  }

  // ---------------------------------------------------------------- fork-apex house analogue (NOTES §10, §11.2 #3)
  // Hand-placed: there is NO OSM footprint at the apex wedge, so position, size and orientation are INFERRED from
  // the research frames and fitted between lower TCĐ and TBH at runtime. An approximation, not a reconstruction.
  // ---------------------------------------------------------------- TRẠM MEN, fork house at No. 42 TCĐ (OWNER CONFIRMED 18/12; 61-63 is NOBAR next door, held) (ARCH-TRAMMEN t1, 17/12/2026)
  // Rebuilt from the owner photo OWNER_fork_house_now_night.webp (H, highest precedence), TikTok 12/11/2026
  // (img/2026/tt20261112_*: polygon-ish bay with pilasters, hip roof, gable block with TRẠM MEN + neon) and YouTube A6BUxDgCI4Y
  // 854-884 s (scout_2026/yt_*: semicircular upper arches + timber boxes, solid balustrade band on a deep corbel, red-brown eave).
  // Survey + INFERRED list: references/21_truong_cong_dinh/NOBAR_ARCH.md (t1). One perimeter walk s (m): s = 0 at the left-face end
  // (a0+W, o0), along the left (TCĐ) face to the drum, round the drum (radius D/2) over the apex, the right face, the back wall.
  // Openings are spans of s, so the drum openings are curved (wall >= 48 segments on the drum).
  _tramMen(F, T) {
    const A = this.A, FH = FORK_HOUSE, TM = FH.tramMen, ey = [0, 1, 0], fa = A.fork, W1 = [1, 1, 1];
    const a0 = F.a0, o0 = F.o0, W = F.W, D = F.D, R = D / 2, Lf = W - R;
    const C = (a, o, y) => [F.fx + F.ux * a + F.vx * o, y, F.fz + F.uz * a + F.vz * o];
    const P = (e, u, y, o) => this._P(e, u, y, o);
    // storeys (gate g2: GF ~3.8 m in the photo; eave kept at the old parapet top): GF 3.8, upper 3.4 incl. the 1.0 band (g3)
    // t9 (TikTok 12/11/2026 pose solve, rms 12 px on the drum): the block runs on past the drum along the TBH street by X = TM.ext
    // (the flat face right of the drum carrying the steps), and one steep gable roof spans the whole depth with its cream
    // PEDIMENT standing on the drum's diameter line (owner photo top: the rake falling to the right of the drum, gate g3 #1)
    // g19: NF = 3 facets (half-hexagon). Owner day + night photos 18/12: GF timber box under the MIDDLE facet window in both views,
    // the GOOD BEER board under the right facet window, a narrow oblique left facet: 3 facets of ~4 m, one arched window each
    const G0 = 3.8, y1 = T + G0, top = T + 7.2, X = TM.ext || 3.0, NF = 3;
    // T2 (ARCH-TRAMMEN2): the bay is narrower than the gable face: diameter Db (TM.bayD), centred at (a0 + R, o0 + Rb); the gable
    // face runs on from o0 + Db to o0 + D + X (same total face length, F.D / lot footprint unchanged)
    const Db = Math.min(D, TM.bayD || D), Rb = Db / 2;
    const sD0 = Lf, sD1 = Lf + Math.PI * Rb, sX1 = sD1 + X + D - Db, sR1 = sX1 + Lf, sB1 = sR1 + D + X, sApex = (sD0 + sD1) / 2;
    const AO = (s, off = 0) => {
      if (s <= sD0) return [a0 + W - s, o0 - off];
      if (s <= sD1) {   // g19 (owner photos 18/12 OWNER_trammen_day/night_front): the corner bay is FACETED, a half-octagon (NF facets), not a round drum
        const f = Math.min(NF - 1e-9, (s - sD0) / (sD1 - sD0) * NF), i = Math.floor(f), u = f - i, rr = Rb + off;   // vertices on the bay circle, so both ends still meet the left face / gable plane
        const t0 = 1.5 * Math.PI - Math.PI * i / NF, t1 = 1.5 * Math.PI - Math.PI * (i + 1) / NF;
        return [a0 + R + rr * (Math.cos(t0) + (Math.cos(t1) - Math.cos(t0)) * u), o0 + Rb + rr * (Math.sin(t0) + (Math.sin(t1) - Math.sin(t0)) * u)]; }
      if (s <= sX1) return [a0 + R - off, o0 + Db + (s - sD1)];
      if (s <= sR1) return [a0 + R + (s - sX1), o0 + D + X + off];
      return [a0 + W + off, o0 + D + X - (s - sR1)];
    };
    const PT = (s, off = 0, y = 0) => { const [a, o] = AO(s, off); return C(a, o, y); };
    const edge = (sA, sB) => {   // outward normal = direction turned clockwise (the perimeter runs with the house on its left)
      const p = PT(sA), q = PT(sB), L = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1e-6, dx = (q[0] - p[0]) / L, dz = (q[2] - p[2]) / L;
      return { ax: p[0], az: p[2], bx: q[0], bz: q[2], L, dx, dz, nx: -dz, nz: dx };
    };
    const frameAt = (s) => { const e = edge(s - 0.05, s + 0.05); e.ax += e.dx * 0.05; e.az += e.dz * 0.05; return e; };   // u = 0 at s
    const wq = (acc, e, s0, c, col, hint) => acc.quad(P(e, ...c[0]), P(e, ...c[1]), P(e, ...c[2]), P(e, ...c[3]), c.map(q => [(s0 + q[0]) / 2, q[1] / 2]), col, hint);
    const fw = TM.ashlar !== false && A.forkAshlar ? A.forkAshlar : fa, ASH = fw !== fa;   // T2: sandstone ashlar walls (procedural block texture)
    const CREAM = [1.08, 0.86, 0.6], BAND = [1.3, 1.08, 0.78], SAND = [1.2, 1.05, 0.8], TIMBER = [1, 1, 1], TILE = [1.2, 0.44, 0.25], RT = A.fork;   /* g31: roofs on the plain fork material: the A.tile texture read dark brown */   // g31 #2/#3: RED terracotta tile (was dark red-brown), trims warm ochre like the wall (#b9804f), not grey-cream   // g8: brighter red-brown (read near-black at night from TBH)
    const base = [0, sD0, sD1, sX1, sR1, sB1]; for (let k = 1; k < 48; k++) base.push(sD0 + (sD1 - sD0) * k / 48);
    // ---- openings. GF (yA = T): arched door 1.8 x 3.0 glowing amber (gate g3 #3: full width), 2 GF timber boxes 2.0 x 1.6 x 0.4.
    // Upper (yA = y1): sill 0.5 (behind the 1.0 band), crown y1 + 3.12 (gate g3 #4: +27 % visible height), semicircular heads.
    // Drum slots (owner photo + TikTok): +2.2 small box, +4.7 BIG box (gate g3 #2), +7.1 small box, +9.5 plain arched window
    // (TikTok: no box, over BRING ON THE NIGHT), +11.6 plain; a small high window on the extension face (TikTok).
    const sDoor = sD0 - 2.35;   // g8: right jamb kept, opening widened to the left
    const fM = k => sD0 + (sD1 - sD0) * (k + 0.5) / NF;   // facet mid (g19)
    const GF = [
      { s: sDoor, w: 3.1, sill: 0, h: 3.2, semi: true, dp: 0.25, door: true },   // g6 #2: 1.8 read 48 % narrow from the owner pose (oblique face + 0.42 reveal)   // dp 0.42: the generic footprint box sits ~0.5 m inside and hid a deeper room
      { s: fM(1) + 0.3, w: 2.5, sill: 1.4, h: 1.1, dp: 0.7, box: { w: 2.5, h: 1.1, d: 0.45 } },   /* g44: box 1/1.6 the height (top kept), ~70 px frame-right */   // g19: ONE timber box window at the bay foot, middle facet (owner day x 270-350 / night x 95-170)
    ];
    // g19: upper windows = one tall arch per facet with a small timber PENT HOOD at the springing and red-brown timber frames
    // inside (owner day/night 18/12), not projecting glazed boxes; the main (gable) face right of the bay has one more arch
    const UH = 3.12, up = (s, w) => ({ s, w, sill: 0.5, h: UH - 0.5, semi: true, dp: 0.35, hood: true });
    const UP = [
      up(1.7, 1.0), up(3.8, 1.0),
      up(fM(0), 1.45), up(fM(1), 1.5), up(fM(2), 1.45),
      up(sD1 + 1.7, 1.2),
    ];
    const floorWall = (yA, yB, list, wc = W1) => {
      const b = base.slice(); for (const op of list) { b.push(op.s - op.w / 2, op.s + op.w / 2); if (op.semi) for (let k = 1; k < 12; k++) b.push(op.s - op.w / 2 + op.w * k / 12); }
      b.sort((p, q) => p - q);
      for (let i = 0; i + 1 < b.length; i++) {
        const sA = b[i], sB = b[i + 1]; if (sB - sA < 0.004) continue;
        const e = edge(sA, sB), L = e.L, sm = (sA + sB) / 2, op = list.find(q => Math.abs(sm - q.s) < q.w / 2), N = [e.nx, 0, e.nz];
        if (!op) { wq(fw, e, sA, [[0, yA, 0], [L, yA, 0], [L, yB, 0], [0, yB, 0]], wc, N); continue; }
        const r = op.w / 2, head = s => { const du = Math.min(r, Math.abs(s - op.s)); return yA + op.sill + op.h - (op.semi ? r - Math.sqrt(Math.max(0, r * r - du * du)) : 0); };
        const hA = head(sA), hB = head(sB), yS = yA + op.sill, dp = op.dp;
        if (op.sill > 0) wq(fw, e, sA, [[0, yA, 0], [L, yA, 0], [L, yS, 0], [0, yS, 0]], wc, N);
        wq(fw, e, sA, [[0, hA, 0], [L, hB, 0], [L, yB, 0], [0, yB, 0]], wc, N);
        if (!op.hood || !A.lasayRoom) wq(op.door ? A.forkDoor : A.forkRoom, e, sA, [[0, yS, -dp], [L, yS, -dp], [L, hB, -dp], [0, hA, -dp]], W1, N);   // g31: hood windows open into a deep lit room (see below)   // door: hot orange room (#ffb070, gate g2)
        wq(op.door ? A.forkDoor : fa, e, sA, [[0, hA, 0], [L, hB, 0], [L, hB, -dp], [0, hA, -dp]], op.door ? [0.8, 0.8, 0.8] : CREAM, [0, -1, 0]);
        if (op.sill > 0) wq(fa, e, sA, [[0, yS, 0], [L, yS, 0], [L, yS, -dp], [0, yS, -dp]], CREAM, [0, 1, 0]);
        if (op.door) wq(A.stone, e, sA, [[0, yS + 0.01, 0], [L, yS + 0.01, 0], [L, yS + 0.01, -dp], [0, yS + 0.01, -dp]], [0.55, 0.42, 0.32], [0, 1, 0]);
        if (Math.abs(sA - (op.s - r)) < 0.004) wq(op.door ? A.forkDoor : fa, e, sA, [[0, yS, 0], [0, yS, -dp], [0, hA, -dp], [0, hA, 0]], op.door ? [0.85, 0.85, 0.85] : CREAM, [e.dx, 0, e.dz]);
        if (Math.abs(sB - (op.s + r)) < 0.004) wq(op.door ? A.forkDoor : fa, e, sA, [[L, yS, 0], [L, yS, -dp], [L, hB, -dp], [L, hB, 0]], op.door ? [0.85, 0.85, 0.85] : CREAM, [-e.dx, 0, -e.dz]);
      }
      for (const op of list) {
        const e = frameAt(op.s), ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz], r = op.w / 2, ys = yA + op.sill + op.h - r;
        if (op.semi) {
          // archivolt: cream moulded ring + keystone (photo: thick cream arch mouldings, YT 854 s keystones)
          for (let q = 0; q <= 14; q++) { const t = Math.PI * q / 14; A.fork.obox(P(e, Math.cos(t) * (r + 0.09), ys + Math.sin(t) * (r + 0.09), 0.05), [-Math.sin(t) * e.dx, Math.cos(t), -Math.sin(t) * e.dz], [Math.cos(t) * e.dx, Math.sin(t), Math.cos(t) * e.dz], ez2, 0.1, 0.09, 0.06, CREAM, 1); }
          A.fork.obox(P(e, 0, ys + r + 0.1, 0.08), ex2, ey, ez2, 0.1, 0.11, 0.08, CREAM, 1);
          for (const sd of [-1, 1]) A.fork.obox(P(e, sd * (r + 0.09), ys - 0.04, 0.06), ex2, ey, ez2, 0.14, 0.05, 0.07, CREAM, 1);   // impost blocks
        }
        if (op.door) { this.glows.push({ p: P(e, 0, ys - 0.5, -0.9), r: 0.16, mat: 'glow' }); continue; }
        if (op.hood) {   // g31 #4/#5 (owner day/night 18/12): the arch's rectangular lower part has a TOP-HUNG timber casement swung OUT ~40 deg
          // on 2 props (orange-brown frame, 2 panes); behind it the room is lit warm with depth (back wall 1.6 m in, a pendant, seated
          // figures), not a flat glazed plane. INFERRED: leaf height 1.0 m, angle 40 deg, figures.
          const RB = [0.62, 0.36, 0.24], yS2 = yA + op.sill, hL = Math.min(1.05, ys - yS2 - 0.1), th = 0.7, cs = Math.cos(th), sn = Math.sin(th), hw = r - 0.04;
          const dn = [e.nx * sn, -cs, e.nz * sn], pn = [e.nx * cs, sn, e.nz * cs], up2 = dn.map(v => -v), at = (u, k, oo = 0) => { const q = P(e, u, ys, 0.04); return [q[0] + dn[0] * hL * k + pn[0] * oo, q[1] + dn[1] * hL * k + pn[1] * oo, q[2] + dn[2] * hL * k + pn[2] * oo]; };
          for (const k of [0.03, 0.97]) A.forkTimber.obox(at(0, k), ex2, up2, pn, hw, 0.035, 0.03, RB, 1);   // top / bottom rails
          for (const u of [-hw + 0.035, 0, hw - 0.035]) A.forkTimber.obox(at(u, 0.5), ex2, up2, pn, 0.035, hL / 2, 0.03, RB, 1);   // stiles + mullion
          A.glass.obox(at(0, 0.5, -0.01), ex2, up2, pn, hw - 0.05, hL / 2 - 0.05, 0.005, W1, 1);
          for (const sd of [-1, 1]) { const p0 = P(e, sd * (hw - 0.06), ys - hL * 0.95, 0.02), p1 = at(sd * (hw - 0.06), 0.95), m = p0.map((v, i) => (v + p1[i]) / 2), L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), dv = p1.map((v, i) => (v - p0[i]) / L2);
            const sx = [dv[1] * ez2[2] - dv[2] * ez2[1], dv[2] * ez2[0] - dv[0] * ez2[2], dv[0] * ez2[1] - dv[1] * ez2[0]]; A.forkTimber.obox(m, sx, dv, ex2, 0.015, L2 / 2, 0.015, RB, 1); }   // props
          A.forkTimber.obox(P(e, 0, ys, -0.06), ex2, ey, ez2, r, 0.04, 0.05, RB, 1);   // transom at the springing
          for (const ux of [-r + 0.04, r - 0.04]) A.forkTimber.obox(P(e, ux, (yS2 + ys) / 2, -0.06), ex2, ey, ez2, 0.04, (ys - yS2) / 2, 0.05, RB, 1);
          A.glass.quad(P(e, -r, ys + 0.02, -0.08), P(e, r, ys + 0.02, -0.08), P(e, r * 0.7, ys + r * 0.7, -0.08), P(e, -r * 0.7, ys + r * 0.7, -0.08), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, ez2);   // fanlight
          const RMm = A.lasayRoom || A.fork, dd = -op.dp - 1.1;   // room depth behind the reveal
          RMm.obox(P(e, 0, (yS2 + ys + r) / 2, dd), ex2, ey, ez2, r + 0.3, (ys + r - yS2) / 2 + 0.2, 0.02, [0.95, 0.62, 0.32], 1);   // warm back wall
          RMm.obox(P(e, 0, yS2 - 0.02, (dd - op.dp) / 2), ex2, ey, ez2, r + 0.3, 0.02, (op.dp - dd) / 2, [0.45, 0.26, 0.14], 1);   // floor
          for (const sd of [-1, 1]) RMm.obox(P(e, sd * (r + 0.3), (yS2 + ys + r) / 2, (dd - op.dp) / 2), ex2, ey, ez2, 0.02, (ys + r - yS2) / 2 + 0.2, (op.dp - dd) / 2, [0.85, 0.55, 0.3], 1);
          const k0 = Math.round(op.s * 7) % 3; for (let q = 0; q < 2; q++) { const ux = (q ? 0.28 : -0.3) * r * 1.6, oo = dd + 0.5 + q * 0.35, sk = [[0.12, 0.1, 0.12], [0.55, 0.16, 0.1], [0.2, 0.25, 0.32]][(k0 + q) % 3];
            RMm.obox(P(e, ux, yS2 + 0.55, oo), ex2, ey, ez2, 0.2, 0.3, 0.12, sk, 1); RMm.obox(P(e, ux, yS2 + 0.98, oo), ex2, ey, ez2, 0.1, 0.12, 0.1, [0.62, 0.44, 0.32], 1); RMm.obox(P(e, ux, yS2 + 1.08, oo), ex2, ey, ez2, 0.11, 0.05, 0.11, [0.08, 0.06, 0.05], 1); }   // seated figures
          this.glows.push({ p: P(e, 0, ys + 0.1, dd + 0.6), r: 0.1, mat: 'glow' }); continue; }        const bx = op.box; if (!bx) continue;
        // projecting timber-framed glazed box (photo: honey timber frames, warm room behind, sloped pent top)
        const yb0 = op.sill > 0.6 ? yA + op.sill : y1 + 1.12, yb1 = yb0 + bx.h, bm = (yb0 + yb1) / 2, d = bx.d, hw = bx.w / 2;
        A.forkTimber.obox(P(e, 0, yb0 - 0.05, d / 2), ex2, ey, ez2, hw + 0.06, 0.05, d / 2 + 0.02, TIMBER, 1);
        A.forkTimber.obox(P(e, 0, yb1 + 0.04, d / 2), ex2, ey, ez2, hw + 0.06, 0.04, d / 2, TIMBER, 1);
        for (const s2 of [-1, -1 / 3, 1 / 3, 1]) A.forkTimber.obox(P(e, s2 * hw, bm, d), ex2, ey, ez2, 0.035, bx.h / 2, 0.035, TIMBER, 1);
        for (const s2 of [-1, 1]) A.forkTimber.obox(P(e, s2 * hw, bm, d / 2), ex2, ey, ez2, 0.035, bx.h / 2, d / 2, TIMBER, 1);
        A.forkTimber.obox(P(e, 0, yb0 + bx.h * 0.62, d), ex2, ey, ez2, hw, 0.025, 0.03, TIMBER, 1);
        { // g31 #5 (owner night: the GF box is OPEN, timber casement leaves folded out, diners inside): 2 leaves per side hinged at the
          // box's outer posts, swung out ~70 deg; no glazing across the opening
          // g33: TOP-HUNG leaves (day + night ref: glazed dark-orange timber frames propped out at the bottom), 3 across the box
          const RB = [0.5, 0.24, 0.1], GZ = [0.22, 0.17, 0.13], lw = (2 * hw) * 0.62 / 3, Lh = bx.h * 0.45, ang = 0.45,   /* g42: leaf block -70 px */   /* g36: smaller leaves, less projecting */ sa = Math.sin(ang), ca = Math.cos(ang);
          const eUp = [-sa * e.nx, ca, -sa * e.nz], eN2 = [ca * e.nx, sa, ca * e.nz];
          for (let k = 0; k < 3; k++) { const cu = -hw * 0.62 + lw * (k + 0.5), yc = yb1 - Lh / 2 * ca, oc = d + 0.03 + Lh / 2 * sa, at = (du, dv) => { const p = P(e, cu + du, yc, oc); return [p[0] + eUp[0] * dv, p[1] + eUp[1] * dv, p[2] + eUp[2] * dv]; };
            for (const s2 of [-1, 1]) A.forkTimber.obox(at(s2 * (lw / 2 - 0.04), 0), ex2, eUp, eN2, 0.035, Lh / 2, 0.025, RB, 1);   // stiles
            for (const s2 of [-1, 0, 1]) A.forkTimber.obox(at(0, s2 * (Lh / 2 - 0.035)), ex2, eUp, eN2, lw / 2 - 0.04, 0.035, 0.025, RB, 1);   // rails
            A.glass.obox(at(0, 0), ex2, eUp, eN2, lw / 2 - 0.07, Lh / 2 - 0.06, 0.008, GZ, 1);
            const pb = at(0, -Lh / 2), pf = P(e, cu, yb0 + 0.05, d), pm = [(pb[0] + pf[0]) / 2, (pb[1] + pf[1]) / 2, (pb[2] + pf[2]) / 2], pv = [pb[0] - pf[0], pb[1] - pf[1], pb[2] - pf[2]], pl = Math.hypot(...pv) || 1;
            A.metal.obox(pm, ex2, pv.map(v => v / pl), ez2, 0.01, pl / 2, 0.01, [0.1, 0.08, 0.06], 1); }   // prop stay
          const RMm = A.lasayRoom || A.fork; for (let q = 0; q < 3; q++) { const ux = -hw * 0.6 + q * hw * 0.6, oo = -0.6 - (q % 2) * 0.4, sk = [[0.85, 0.85, 0.9], [0.2, 0.25, 0.35], [0.6, 0.15, 0.1]][q];
            RMm.obox(P(e, ux, yb0 + 0.1, oo), ex2, ey, ez2, 0.2, 0.3, 0.13, sk, 1); RMm.obox(P(e, ux, yb0 + 0.55, oo), ex2, ey, ez2, 0.1, 0.12, 0.1, [0.65, 0.46, 0.34], 1); } }   // diners
        // sloped pent top (timber boards falling outward, 0.25 m rise)
        A.forkTimber.quad(P(e, -hw - 0.1, yb1 + 0.33, -0.02), P(e, hw + 0.1, yb1 + 0.33, -0.02), P(e, hw + 0.1, yb1 + 0.08, d + 0.14), P(e, -hw - 0.1, yb1 + 0.08, d + 0.14), [[0, 0], [1, 0], [1, 1], [0, 1]], TIMBER.map(v => v * 0.85), [0, 1, 0]);
        A.forkTimber.quad(P(e, -hw - 0.1, yb1 + 0.3, -0.02), P(e, hw + 0.1, yb1 + 0.3, -0.02), P(e, hw + 0.1, yb1 + 0.05, d + 0.14), P(e, -hw - 0.1, yb1 + 0.05, d + 0.14), [[0, 0], [1, 0], [1, 1], [0, 1]], TIMBER.map(v => v * 0.6), [0, -1, 0]);
        this.glows.push({ p: P(e, 0, yb1 - 0.2, -0.3), r: 0.1, mat: 'glow' });
      }
    };
    floorWall(T, y1, GF, ASH ? [1, 1, 1] : SAND); floorWall(y1, top, UP, (ASH ? [1, 1, 1] : SAND).map(v => v * 0.96));   // g19: beige / sand stone-block walls (owner day 18/12), not the NOBAR-photo green-grey   // g16 L2: cooler green-grey (#998a6c read too yellow-brown; target #a8a294)   // g11 L2/M1: ~#a8a290 green-grey stucco (was #c5bcae flat light grey); the light comes from the uplight washes below
    // g11 L2: 5 warm uplights (3 at GF pier feet, 2 on the band ledge) as additive gradient washes, small dark fixtures at their
    // feet; L1: one warm pool at the arched door crown (~0.6 m); M1: dark grime gradient along the wall foot (TCĐ face + drum)
    { const WA = A.forkWash, GR = A.forkGrime, quadW = (acc, s, hw, ya, yb, o, flip) => { const e = frameAt(s); acc.quad(P(e, -hw, ya, o), P(e, hw, ya, o), P(e, hw, yb, o), P(e, -hw, yb, o), flip ? [[0, 1], [1, 1], [1, 0], [0, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [e.nx, 0, e.nz]); };
      for (const s of [sD0 + 0.0, sD0 + (sD1 - sD0) * 0.29, sD0 + (sD1 - sD0) * 0.59]) { quadW(WA, s, 0.42, T + 0.05, T + 1.5, 0.09);   /* g44: narrower, lower pools (the shorter GF box exposed a white block) */ const e = frameAt(s); A.metal.obox(P(e, 0, T + 0.06, 0.16), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.09, 0.06, 0.07, [0.08, 0.08, 0.08], 1); this.glows.push({ p: P(e, 0, T + 0.14, 0.18), r: 0.035, mat: 'glow' }); }
      for (const s of [sD0 - 1.0, sD0 + 3.45]) { quadW(WA, s, 0.7, y1 + 1.0, y1 + 3.0, 0.09); const e = frameAt(s); this.glows.push({ p: P(e, 0, y1 + 1.02, 0.2), r: 0.03, mat: 'glow' }); }
      { const e = frameAt(sDoor), yc = T + 3.2 - 0.12; quadW(WA, sDoor, 0.45, yc - 0.75, yc + 0.02, -0.2, true); this.glows.push({ p: P(e, 0, yc - 0.05, -0.12), r: 0.06, mat: 'glow' }); }
      for (let s = 0.25; s < sD1 - 0.2; s += 0.5) { if (Math.abs(s - sDoor) < 1.6) continue; quadW(GR, s, 0.26, T - 0.02, T + 0.85, 0.03); }
    }
    // ---- plinth / terrace platform following the drum (photo: curved plinth edge, terrace at street level on the left face)
    let gmin = 1e9; for (let s = 0; s <= sR1; s += 0.5) { const p = PT(s, 1.0); gmin = Math.min(gmin, this.hf.height(p[0], p[2])); }
    const off = s => (s <= sD0 || s >= sD1) ? 0.35 : 0.35 + 0.75 * Math.sin(Math.PI * (s - sD0) / (sD1 - sD0));
    const sSt0 = sApex - 1.2, sSt1 = sD1 + 2.6, STEP = 0.3, RISE = 0.17;
    const pb = base.filter(s => s <= sR1).concat([sSt0, sSt1]).sort((p, q) => p - q);
    for (let i = 0; i + 1 < pb.length; i++) {
      const sA = pb[i], sB = pb[i + 1]; if (sB - sA < 0.004) continue;
      const oA = off(sA), oB = off(sB), w0 = PT(sA, 0, T + 0.005), w1 = PT(sB, 0, T + 0.005), x0 = PT(sA, oA, T + 0.005), x1 = PT(sB, oB, T + 0.005);
      A.stone.quad(w0, w1, x1, x0, [w0, w1, x1, x0].map(p => [p[0] / 0.9, p[2] / 0.9]), [0.72, 0.7, 0.66], [0, 1, 0]);   // grey stone terrace (photo), not the red paver texture
      this.street._addTri(w0, w1, x1); this.street._addTri(w0, x1, x0);
      const steps = sA >= sSt0 - 0.001 && sB <= sSt1 + 0.001 ? 4 : 0;
      for (let k = 0; k <= steps; k++) {
        const yk = T - RISE * k, o1a = oA + STEP * k, o1b = oB + STEP * k, gy = Math.min(this._gy(...[PT(sA, o1a)[0], PT(sA, o1a)[2]]), this._gy(...[PT(sB, o1b)[0], PT(sB, o1b)[2]]));
        if (k > 0 && yk < gy + 0.03) break;
        const fA = PT(sA, o1a, yk), fB = PT(sB, o1b, yk), bA = PT(sA, o1a, Math.min(gmin - 0.3, yk - 0.2)), bB = PT(sB, o1b, Math.min(gmin - 0.3, yk - 0.2));
        const nrm = [fA[0] - PT(sA, 0)[0], 0, fA[2] - PT(sA, 0)[2]];
        A.stone.quad(bA, bB, fB, fA, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.86, 0.82, 0.74], nrm);
        if (k < steps) {
          const nA = PT(sA, o1a + STEP, yk - RISE), nB = PT(sB, o1b + STEP, yk - RISE), tA = PT(sA, o1a + STEP, yk - RISE + 0.005), tB = PT(sB, o1b + STEP, yk - RISE + 0.005);
          const qA = PT(sA, o1a, yk - RISE + 0.005), qB = PT(sB, o1b, yk - RISE + 0.005);
          A.stone.quad(qA, qB, tB, tA, [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], [0.88, 0.84, 0.76], [0, 1, 0]);
          this.street._addTri(qA, qB, tB); this.street._addTri(qA, tB, tA); void nA; void nB;
        }
      }
    }
    // ---- g6 #3: cream stepped landings up the TBH side (owner photo: white steps at the drum's right foot; TikTok: grey-white
    // steps climbing along the flat face). The street rises to +1.2 m over the GF there, so each landing sits one riser above
    // the ground at its outer edge and steps up along s. INFERRED: landing depth 1.8 m, riser 0.17.
    const landQ = [], toAO = p => [(p[0] - F.fx) * F.ux + (p[2] - F.fz) * F.uz, (p[0] - F.fx) * F.vx + (p[2] - F.fz) * F.vz];
    // T2 (gate g19d D2): the big stair blocks are OFF (TM.oldSteps); the owner day photo has only a low 2-3-step stoop along the gable-face foot (stoop below)
    if (TM.oldSteps) { const LD = 2.6, ds = 0.6; let yPrev = T;   // g8: the flight starts AT the drum foot (one riser over the GF) and climbs one riser per landing
      for (let sA = sD0 + 6.0; sA < sX1 - 1e-6; sA += ds) {
        const sB = Math.min(sX1, sA + ds), sm = (sA + sB) / 2, pO = PT(sm, LD), pI = PT(sm, 0.6);
        const h = Math.max(this.hf.height(pO[0], pO[2]), this.hf.height(pI[0], pI[2])) + 0.1 - T;
        const need = T + RISE * Math.max(1, Math.ceil(h / RISE));
        const yl = Math.max(need, Math.min(yPrev + RISE, need + 2 * RISE)), w0 = PT(sA, 0, yl), w1 = PT(sB, 0, yl), x1 = PT(sB, LD, yl), x0 = PT(sA, LD, yl);
        fa.quad(w0, w1, x1, x0, [w0, w1, x1, x0].map(p => [p[0] / 0.9, p[2] / 0.9]), [0.44, 0.44, 0.41], [0, 1, 0]);
        this.street._addTri(w0, w1, x1); this.street._addTri(w0, x1, x0);
        const nO = [PT(sm, 1)[0] - PT(sm, 0)[0], 0, PT(sm, 1)[2] - PT(sm, 0)[2]], yb = Math.min(gmin, T) - 0.3;
        fa.quad(PT(sA, LD, yb), PT(sB, LD, yb), x1, x0, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.33, 0.33, 0.31], nO);
        const y0 = sA === sD0 + 6.0 ? yb : yPrev;
        if (Math.abs(y0 - yl) > 0.01) { const sg = y0 < yl ? -1 : 1, eA = frameAt(sA); fa.quad(PT(sA, 0, y0), PT(sA, LD, y0), x0, w0, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.33, 0.33, 0.31], [sg * eA.dx, 0, sg * eA.dz]); }
        yPrev = yl; landQ.push([w0, w1, x1, x0].map(toAO));
      }
    }
    // g8 #3: white steps AT the drum's right foot (owner photo x 600-720 at pavement level): rows across the corner pavement in
    // front of the apex, each one riser up toward TBH (+o), from a0 - 3 to the drum wall. INFERRED: tread 0.4, riser 0.17.
    if (TM.oldSteps) { const aS = a0 - 3.0, st2 = 0.4, yb = Math.min(gmin, T) - 0.3; let yP2 = T;
      for (let o = o0 + 0.5; o < o0 + R + 0.3 - 1e-6; o += st2) {
        const aE = q => a0 + R - Math.sqrt(Math.max(0, R * R - (q - o0 - R) ** 2)) + 0.02, aE0 = aE(o), aE1 = aE(o + st2);
        let g = -1e9; for (let a = aS; a <= Math.max(aE0, aE1); a += 0.5) for (const oo of [o, o + st2]) { const p = C(a, oo, 0); g = Math.max(g, this.hf.height(p[0], p[2])); }
        const yt = Math.max(yP2 + 0.001, T + RISE * Math.max(1, Math.ceil((g + 0.1 - T) / RISE))), q0 = C(aS, o, yt), q1 = C(aE0, o, yt), q2 = C(aE1, o + st2, yt), q3 = C(aS, o + st2, yt);
        fa.quad(q0, q1, q2, q3, [q0, q1, q2, q3].map(p => [p[0] / 0.9, p[2] / 0.9]), [0.44, 0.44, 0.41], [0, 1, 0]);
        this.street._addTri(q0, q1, q2); this.street._addTri(q0, q2, q3);
        fa.quad(C(aS, o, o === o0 + 0.5 ? yb : yP2), C(aE0, o, o === o0 + 0.5 ? yb : yP2), q1, q0, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.33, 0.33, 0.31], [-F.vx, 0, -F.vz]);   // riser toward the junction
        fa.quad(C(aS, o + st2, yb), C(aS, o, yb), q0, q3, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.31, 0.31, 0.29], [-F.ux, 0, -F.uz]);   // open side toward TBH
        yP2 = yt; landQ.push([q0, q1, q2, q3].map(toAO));
      } }
    // ---- T2 (gate g19d D2; owner day crop x 430-870, y 470-560): a LOW stone stoop along the gable-face foot, from the bay junction to
    // the right end: one 1.0 m tread one riser over the street plus a 0.35 m lower step where the street falls away; it steps up
    // with the street (TBH climbs to the right). INFERRED: tread 1.0, riser 0.16, segment 0.8 m.
    if (TM.stoop !== false && !TM.oldSteps) { const SD = 1.0, RS = 0.16, ds = 0.8, STC = [0.9, 0.82, 0.66], RSC = [0.72, 0.64, 0.5];
      for (let sA = sD1 + 0.05; sA < sX1 - 0.15 - 1e-6; sA += ds) {
        const sB = Math.min(sX1 - 0.15, sA + ds), sm = (sA + sB) / 2; let g = -1e9;
        for (const ss of [sA, sm, sB]) for (const oo of [0.1, SD, SD + 0.4]) { const p = PT(ss, oo); g = Math.max(g, this._gy(p[0], p[2]), this.hf.height(p[0], p[2])); }
        const yl = Math.max(T + RS, T + RS * Math.ceil((g + 0.08 - T) / RS)), yb = Math.min(gmin, g) - 0.4;
        const w0 = PT(sA, 0, yl), w1 = PT(sB, 0, yl), x1 = PT(sB, SD, yl), x0 = PT(sA, SD, yl), eS = frameAt(sm), nS = [eS.nx, 0, eS.nz];
        A.stone.quad(w0, w1, x1, x0, [w0, w1, x1, x0].map(p => [p[0] / 0.9, p[2] / 0.9]), STC, [0, 1, 0]); this.street._addTri(w0, w1, x1); this.street._addTri(w0, x1, x0);
        A.stone.quad(PT(sA, SD, yb), PT(sB, SD, yb), x1, x0, [[0, 0], [1, 0], [1, 1], [0, 1]], RSC, nS);
        for (const [sE, sg] of [[sA, -1], [sB, 1]]) { const eE = frameAt(sE); A.stone.quad(PT(sE, 0, yb), PT(sE, SD, yb), PT(sE, SD, yl), PT(sE, 0, yl), [[0, 0], [1, 0], [1, 1], [0, 1]], RSC, [sg * eE.dx, 0, sg * eE.dz]); }
        if (yl - g > 0.24) { const y2 = yl - RS, a0q = PT(sA, SD, y2), b0q = PT(sB, SD, y2), b1q = PT(sB, SD + 0.35, y2), a1q = PT(sA, SD + 0.35, y2);
          A.stone.quad(a0q, b0q, b1q, a1q, [[0, 0], [1, 0], [1, 0.35], [0, 0.35]], STC, [0, 1, 0]); this.street._addTri(a0q, b0q, b1q); this.street._addTri(a0q, b1q, a1q);
          A.stone.quad(PT(sA, SD + 0.35, yb), PT(sB, SD + 0.35, yb), b1q, a1q, [[0, 0], [1, 0], [1, 1], [0, 1]], RSC, nS); }
      } }
    // ---- 1st-floor balcony band round the front face + drum (gate g3 #4: band 1.0 m, not 1.3; consoles under it; TikTok: the
    // band stops where the drum meets the extension face)
    const bb = base.filter(s => s <= sD1 + 0.001), BH = 1.0;
    for (let i = 0; i + 1 < bb.length; i++) {
      const e = edge(bb[i], bb[i + 1]);
      this._bandSpan(fa, e, 0, e.L, y1 - 0.3, 0.15, 0.2, CREAM, 0.03);
      this._bandSpan(fa, e, 0, e.L, y1 - 0.15, 0.15, 0.34, CREAM, 0.03);
      if (!(TM.balusters && bb[i] >= sD0 - 1e-6)) this._bandSpan(fa, e, 0, e.L, y1, BH, 0.36, BAND, 0.03);   // T2: the bay has an OPEN balustrade (below), the TCĐ face keeps the band
      this._bandSpan(fa, e, 0, e.L, y1 + BH, 0.1, 0.44, CREAM, 0.03);
      this._bandSpan(fa, e, 0, e.L, top - 0.18, 0.12, 0.28, CREAM, 0.03);
    }
    for (let s = 0.45; s < sD1 - 0.2; s += 1.05) {   // consoles (scroll brackets read as blocks) under the band
      const e = frameAt(s), ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz];
      A.fork.obox(P(e, 0, y1 - 0.55, 0.14), ex2, ey, ez2, 0.08, 0.25, 0.14, CREAM, 1);
      A.fork.obox(P(e, 0, y1 - 0.36, 0.24), ex2, ey, ez2, 0.09, 0.07, 0.1, CREAM, 1);
    }
    // pilasters between the upper openings + on the band (photo: cream piers between the arches; TikTok: square pilasters)
    const ups = UP.filter(q => q.s < sD1).sort((p, q) => p.s - q.s), pil = [sD0 - 0.02];
    for (let i = 0; i + 1 < ups.length; i++) { const g0 = ups[i].s + ups[i].w / 2, g1 = ups[i + 1].s - ups[i + 1].w / 2; if (g1 - g0 > 0.5) pil.push((g0 + g1) / 2); }
    pil.push(sD1 - 0.22);   // g19: pilaster at the bay's junction with the gable face too (owner day x ~420)
    for (const s of pil) {
      const e = frameAt(s), ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz];
      A.fork.obox(P(e, 0, (y1 + BH + 0.1 + top - 0.2) / 2, 0.06), ex2, ey, ez2, 0.22, (top - 0.2 - y1 - BH - 0.1) / 2, 0.08, CREAM, 1);
      A.fork.obox(P(e, 0, y1 + BH / 2, 0.42), ex2, ey, ez2, 0.2, BH / 2, 0.07, CREAM, 1);
      this.glows.push({ p: P(e, 0, y1 + BH + 0.18, 0.4), r: 0.07, mat: 'glow' });
    }
    // ---- T2 (ARCH-TRAMMEN2; owner day 18/12 crop x 345-590, gate g19d D1 + night "plinth with columns"): the bay balcony is an OPEN
    // balustrade (turned balusters ~0.17 m apart on a plinth rail, square posts at the facet vertices, the moulded rail = the
    // existing cap band); ROUND columns with capitals at the bay's inner vertices on the upper floor and the GF; a RUSTICATED
    // stone plinth round the bay foot (sunk joints). INFERRED: baluster pitch / sizes (scaled off the 1.0 m balcony band).
    if (TM.balusters) {
      const sv = k => sD0 + (sD1 - sD0) * k / NF, BC = [1.12, 1.02, 0.86], RAIL = 0.3;   /* g36: less orange (night #818074) */   /* g33: #caa57d */
      for (let k = 0; k < NF; k++) {
        const p0 = PT(sv(k), RAIL, 0), p1 = PT(sv(k + 1), RAIL, 0), Lk = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), d = [(p1[0] - p0[0]) / Lk, 0, (p1[2] - p0[2]) / Lk], ef = frameAt(fM(k)), n = [ef.nx, 0, ef.nz];
        const at = (t, y, o = 0) => [p0[0] + d[0] * Lk * t + n[0] * o, y, p0[2] + d[2] * Lk * t + n[2] * o];
        A.fork.obox(at(0.5, y1 + 0.07, 0), d, ey, n, Lk / 2, 0.07, 0.09, CREAM, 1);   // plinth rail
        A.fork.obox(at(0.5, y1 + BH - 0.04, 0), d, ey, n, Lk / 2, 0.05, 0.1, CREAM, 1);   // under-rail
        const nb2 = Math.max(4, Math.floor(Lk / 0.17)), hB = BH - 0.23, yb0 = y1 + 0.14;
        for (let i = 1; i < nb2; i++) { const t = i / nb2;
          if (t * Lk < 0.18 || (1 - t) * Lk < 0.18) continue;
          A.fork.obox(at(t, yb0 + hB / 2), d, ey, n, 0.028, hB / 2, 0.028, BC, 1);   // shaft
          A.fork.obox(at(t, yb0 + hB * 0.32), d, ey, n, 0.052, hB * 0.17, 0.052, BC, 1);   // belly (turned)
          A.fork.obox(at(t, yb0 + hB * 0.72), d, ey, n, 0.04, 0.025, 0.04, BC, 1);   // collar
          A.fork.obox(at(t, yb0 + 0.03), d, ey, n, 0.045, 0.03, 0.045, BC, 1); }   // foot
      }
      for (let k = 0; k <= NF; k++) { const e = frameAt(Math.min(sD1 - 0.01, Math.max(sD0 + 0.01, sv(k)))), q = PT(sv(k), RAIL, y1 + BH / 2);
        A.fork.obox(q, [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.13, BH / 2, 0.13, CREAM, 1); }   // posts at the vertices
      // round columns (octagonal prisms) at the inner vertices: upper floor (band top -> eave) and GF (plinth top -> consoles)
      const col = (s, ya, yb, r) => { const e = frameAt(s), c = PT(s, r + 0.02, (ya + yb) / 2), ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz], c45 = Math.SQRT1_2;
        const ex3 = [(e.dx + e.nx) * c45, 0, (e.dz + e.nz) * c45], ez3 = [(e.nx - e.dx) * c45, 0, (e.nz - e.dz) * c45];
        A.fork.obox(c, ex2, ey, ez2, r, (yb - ya) / 2, r, CREAM, 1); A.fork.obox(c, ex3, ey, ez3, r, (yb - ya) / 2, r, CREAM, 1);
        A.fork.obox(PT(s, r + 0.02, yb - 0.06), ex2, ey, ez2, r + 0.08, 0.06, r + 0.08, CREAM, 1); A.fork.obox(PT(s, r + 0.02, ya + 0.05), ex2, ey, ez2, r + 0.06, 0.05, r + 0.06, CREAM, 1); };   // capital + base
      for (let k = 1; k < NF; k++) { col(sv(k), y1 + BH + 0.1, top - 0.2, 0.16); col(sv(k), T + 0.62, y1 - 0.62, 0.15); }
      // rusticated plinth round the bay foot: two courses of rough blocks with sunk joints
      const PC = [0.98, 0.86, 0.66], JC = [0.5, 0.4, 0.3];
      for (let k = 0; k < NF; k++) {
        const p0 = PT(sv(k), 0, 0), p1 = PT(sv(k + 1), 0, 0), Lk = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), d = [(p1[0] - p0[0]) / Lk, 0, (p1[2] - p0[2]) / Lk], ef = frameAt(fM(k)), n = [ef.nx, 0, ef.nz];
        const at = (t, y, o) => [p0[0] + d[0] * Lk * t + n[0] * o, y, p0[2] + d[2] * Lk * t + n[2] * o];
        for (const [ya, yb, sh] of [[T - 0.35, T + 0.26, 0], [T + 0.28, T + 0.6, 0.3]]) {
          const nbk = Math.max(2, Math.round(Lk / 0.62));
          for (let i = 0; i < nbk; i++) { const t0 = (i + (sh ? 0.5 : 0)) / nbk, t1 = Math.min(1, (i + 1 + (sh ? 0.5 : 0)) / nbk), tt0 = Math.min(t0, 1); if (tt0 >= 1) continue;
            A.fork.obox(at((tt0 + t1) / 2, (ya + yb) / 2, 0.08), d, ey, n, Lk * (t1 - tt0) / 2 - 0.018, (yb - ya) / 2 - 0.01, 0.08, PC.map(v => v * (0.94 + ((i * 7 + k * 3) % 5) * 0.03)), 1); }
          if (sh) { A.fork.obox(at(0.25 / nbk, (ya + yb) / 2, 0.08), d, ey, n, Lk * 0.25 / nbk - 0.018, (yb - ya) / 2 - 0.01, 0.08, PC, 1); }
        }
        A.fork.obox(at(0.5, T + 0.27, 0.03), d, ey, n, Lk / 2, 0.015, 0.03, JC, 1);   // course joint shadow
        A.fork.obox(at(0.5, T + 0.63, 0.12), d, ey, n, Lk / 2 + 0.05, 0.035, 0.12, CREAM, 1);   // plinth cap
      }
    }
    // GF square pillar between the 2 GF boxes, with a BLANK round disc (the real disc is a logo: not reproduced, CRITIC N14)
    if (GF[2]) { const s = (GF[1].s + GF[2].s) / 2, e = frameAt(s), ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz];
      A.fork.obox(P(e, 0, (T + y1 - 0.5) / 2, 0.12), ex2, ey, ez2, 0.32, (y1 - 0.5 - T) / 2, 0.16, CREAM, 1);
      for (let q = 0; q < 16; q++) { const t0 = Math.PI * 2 * q / 16, t1 = Math.PI * 2 * (q + 1) / 16, cy = T + 2.35, rr = 0.24;
        A.wood.tri(P(e, 0, cy, 0.3), P(e, Math.cos(t0) * rr, cy + Math.sin(t0) * rr, 0.3), P(e, Math.cos(t1) * rr, cy + Math.sin(t1) * rr, 0.3), [[0, 0], [1, 0], [1, 1]], [0.16, 0.12, 0.1], ez2); } }
    // ---- drum: cream PARAPET (gate g6 #1: cream reads across the whole drum top in the owner photo) with the red-brown tile
    // half-cone behind it (TikTok: red drum roof under the gable rake). INFERRED: parapet height 0.72, hidden gutter.
    // g19 (owner photos 18/12): NO parapet on the bay; its own red-tile HIP roof with deep eaves (0.7 m) rising to the gable face
    const ov = 0.7, PH = 0.72, ovD = -0.12, ye = top + 0.05, yeD = top + PH - 0.1, pr = 0.85,   /* g33: steeper hip so the red tiles read from the street */ yr = ye + (Rb + ov) * pr, apex = C(a0 + R, o0 + Rb, yr);
    const parOn = () => false, parOnOld = s => { if (s < sD0 - 0.001) return false; const [pa2, po2] = toAO(PT(s, 0)), dlx = Math.hypot(0.53, 0.84), l = ((pa2 - a0 - R) * 0.84 - (po2 - o0 - R) * 0.53) / dlx, fF = (-(pa2 - a0 - R) * 0.53 - (po2 - o0 - R) * 0.84) / dlx; return fF > 0 && Math.abs(l) <= Math.sqrt(R * R - 9) + 0.05 && pa2 < a0 + R - 0.5; };   // g8: parapet only on the arc in front of the tympanum chord (it poked through the roofs from TBH)
    const EV = (s, on) => on ? (s < sD0 ? C(a0 + W - s, o0 - ovD, yeD) : PT(s, ovD, yeD)) : (s < sD0 ? C(a0 + W - s, o0 - ov, ye) : PT(s, ov, ye));
    for (let i = 0; i + 1 < bb.length; i++) {
      const sA = bb[i], sB = bb[i + 1], on = sA < sD0 - 0.001 || parOn((sA + sB) / 2), yy = on ? yeD : ye, eA = EV(sA, on), eB = EV(sB, on), wA = PT(sA, 0, yy), wB = PT(sB, 0, yy);
      A.wood.quad(wA, wB, eB, eA, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.55, 0.42, 0.32], [0, -1, 0]);   // soffit
      const fA = [eA[0], yy - 0.1, eA[2]], fB = [eB[0], yy - 0.1, eB[2]];
      A.wood.quad(fA, fB, eB, eA, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.17, 0.1], [eA[0] - wA[0], 0, eA[2] - wA[2]]);   // red-brown fascia
      if (sA >= sD0 - 0.001) RT.tri(eA, eB, apex, [[0, 0], [1, 0], [0.5, 1]], TILE, [0, 1, 0]);
    }
    for (let i = 0; i + 1 < bb.length; i++) if (parOn((bb[i] + bb[i + 1]) / 2)) {   // drum parapet (cream face + cap) in front of the cone eave; g8: only in front of the main roof (it poked through from TBH)
      const e = edge(bb[i], bb[i + 1]);
      this._bandSpan(fa, e, 0, e.L, top - 0.07, PH + 0.02, 0.05, CREAM, 0.03);
      this._bandSpan(fa, e, 0, e.L, top + PH - 0.1, 0.12, 0.14, CREAM, 0.03);
    }
    // ---- main block: a half storey higher than the drum (TikTok solve: rake feet ~2.2 m above the drum eave, apex ~3.3 m over
    // them; Instagram 27/11/2026: glazed room behind the red front eave). Attic walls from `top` to top2, set back SB from the
    // front face; one gable roof, ridge along the frontage, cream PEDIMENT on the drum's diameter line rising above the drum
    // roof (gate g3 #1; owner photo: rake falls to the right past the drum = right eave +0.7 m). INFERRED: SB, top2, rise.
    // T2 (pose solve trammen_day): the main block's eave sits ~1.1 m ABOVE the bay eave (ref gable right wall top y 320 vs bay eave 336-351)
    // and the gable apex stands over the bay's right junction (ref 586 vs 589): TM.topUp, TM.apexO (o from o0; asymmetric rakes)
    const SB = 0, top2 = top + (TM.topUp || 0), ye2 = top2 + 0.05, oL = o0 + SB - ov, oR = o0 + D + X + ov, oM = TM.apexO != null ? o0 + TM.apexO : (oL + oR) / 2, rise = 4.6,   // g19: steep gable ~37 deg (owner night 18/12: apex ~1.4 upper storeys over the bay eave, scaled off the 2.6 m gable-face arch)
 k = rise / (oM - oL), kR = rise / (oR - oM), yA = ye2 + rise;
    const aF = a0 + R - 0.45, aB = a0 + W + 0.45, RY = o => ye2 + Math.max(0, o <= oM ? (o - oL) * k : (oR - o) * kR), ex1 = [F.ux, 0, F.uz], ez1 = [F.vx, 0, F.vz];
    const uvo = p => [((p[0] - F.fx) * F.vx + (p[2] - F.fz) * F.vz) / 2, p[1] / 2], uva = p => [((p[0] - F.fx) * F.ux + (p[2] - F.fz) * F.uz) / 2, p[1] / 2];
    for (const [p0, p1] of [[oL, oM], [oM, oR]]) {
      const q = [C(aF, p0, RY(p0)), C(aB, p0, RY(p0)), C(aB, p1, RY(p1)), C(aF, p1, RY(p1))];
      RT.quad(...q, [[0, 0], [(aB - aF) / 2, 0], [(aB - aF) / 2, 3], [0, 3]], TILE, [0, 1, 0]);
      A.wood.quad(...q.map(p => [p[0], p[1] - 0.04, p[2]]), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.55, 0.42, 0.32], [0, -1, 0]);
      for (let o = p0 + 0.35; o < p1 - 0.2; o += 0.85) A.wood.obox(C((aF + a0 + R) / 2 - 0.02, o, RY(o) - 0.2), ex1, ey, ez1, (a0 + R - aF) / 2 + 0.02, 0.07, 0.05, [0.32, 0.16, 0.09], 1);   // g31 #2: purlin / rafter ends under the gable rake
      for (const [aE, sg] of [[aF, -1], [aB, 1]]) RT.quad(C(aE, p0, RY(p0) - 0.12), C(aE, p1, RY(p1) - 0.12), C(aE, p1, RY(p1) + 0.06), C(aE, p0, RY(p0) + 0.06), [[0, 0], [1, 0], [1, 1], [0, 1]], TILE.map(v => v * 0.9), [sg * F.ux, 0, sg * F.uz]);   // g33: red tile verges (was dark barge boards)
    }
    RT.obox(C((aF + aB) / 2, oM, yA + 0.07), ex1, ey, ez1, (aB - aF) / 2, 0.07, 0.14, TILE.map(v => v * 0.8), 1);
    for (const [oE, sg] of [[oL, -1], [oR, 1]]) A.wood.quad(C(aF, oE, ye2 - 0.2), C(aB, oE, ye2 - 0.2), C(aB, oE, ye2 + 0.02), C(aF, oE, ye2 + 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.17, 0.1], [sg * F.vx, 0, sg * F.vz]);
    const oa = o0 + SB, ob = o0 + D + X;
    for (const [aG, sg] of [[a0 + R, -1], [a0 + W, 1]]) {   // gable walls = pediments (the front one stands on the drum's diameter line)
      const Q1 = C(aG, oa, top - 0.02), Q2 = C(aG, ob, top - 0.02), Q3 = C(aG, ob, RY(ob) - 0.05), Q5 = C(aG, oa, RY(oa) - 0.05), Q4 = C(aG, oM, yA - 0.05);
      fw.quad(Q1, Q2, Q3, Q5, [Q1, Q2, Q3, Q5].map(uvo), ASH ? W1 : SAND, [sg * F.ux, 0, sg * F.uz]);
      fw.tri(Q5, Q3, Q4, [Q5, Q3, Q4].map(uvo), ASH ? W1 : SAND, [sg * F.ux, 0, sg * F.uz]);
      A.fork.obox(C(aG + sg * 0.1, (oa + ob) / 2, top2 - 0.1), ex1, ey, ez1, 0.12, 0.1, (ob - oa) / 2 + 0.1, CREAM, 1);   // pediment base cornice
    }
    for (const [oW, sg] of [[oa, -1], [ob, 1]]) {   // attic long walls (front one: glazed room, Instagram 27/11/2026)
      const q = [C(a0 + R, oW, top - 0.02), C(a0 + W, oW, top - 0.02), C(a0 + W, oW, top2 + 0.02), C(a0 + R, oW, top2 + 0.02)];
      if (sg < 0 && top2 - top > 1.6) {
        fa.quad(q[0], q[1], C(a0 + W, oW, top + 0.75), C(a0 + R, oW, top + 0.75), [q[0], q[1], C(a0 + W, oW, top + 0.75), C(a0 + R, oW, top + 0.75)].map(uva), W1, [sg * F.vx, 0, sg * F.vz]);
        A.glass.quad(C(a0 + R + 0.2, oW - 0.02, top + 0.75), C(a0 + W - 0.2, oW - 0.02, top + 0.75), C(a0 + W - 0.2, oW - 0.02, top2 - 0.25), C(a0 + R + 0.2, oW - 0.02, top2 - 0.25), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [sg * F.vx, 0, sg * F.vz]);
        A.forkRoom.quad(C(a0 + R + 0.2, oW + 0.6, top + 0.75), C(a0 + W - 0.2, oW + 0.6, top + 0.75), C(a0 + W - 0.2, oW + 0.6, top2 - 0.25), C(a0 + R + 0.2, oW + 0.6, top2 - 0.25), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [sg * F.vx, 0, sg * F.vz]);
        fa.quad(C(a0 + R, oW, top2 - 0.25), C(a0 + W, oW, top2 - 0.25), q[2], q[3], [C(a0 + R, oW, top2 - 0.25), C(a0 + W, oW, top2 - 0.25), q[2], q[3]].map(uva), W1, [sg * F.vx, 0, sg * F.vz]);
        for (let a = a0 + R + 0.2; a <= a0 + W - 0.19; a += (W - R - 0.4) / 4) A.forkTimber.obox(C(a, oW - 0.04, (top + 0.75 + top2 - 0.25) / 2), ex1, ey, ez1, 0.04, (top2 - top - 1.0) / 2, 0.04, TIMBER, 1);
      } else fw.quad(...q, q.map(uva), ASH ? W1 : SAND, [sg * F.vx, 0, sg * F.vz]);
    }
    // front lean-to: red tile from the front-face eave up to the attic wall
    if (SB > 0) RT.quad(C(a0 + R, o0 - ov, ye), C(a0 + W + 0.45, o0 - ov, ye), C(a0 + W + 0.45, oa, top + 0.6), C(a0 + R, oa, top + 0.6), [[0, 0], [3, 0], [3, 1], [0, 1]], TILE, [0, 1, 0]);
    if (SB > 0) A.wood.quad(C(a0 + W + 0.45, o0 - ov, ye - 0.2), C(a0 + W + 0.45, oa, top + 0.4), C(a0 + W + 0.45, oa, top + 0.6), C(a0 + W + 0.45, o0 - ov, ye), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.17, 0.1], ex1);
    for (let i = 0; i + 1 < base.length; i++) if (base[i] >= sD1 - 0.001 && base[i + 1] <= sB1 + 0.001) { const e = edge(base[i], base[i + 1]); this._bandSpan(fa, e, 0, e.L, top - 0.18, 0.12, 0.28, CREAM, 0.03); }
    // ---- cross gable over the drum, facing the junction bisector (gate g3 #1 + TikTok): the owner photo (from the TCĐ side) and
    // the TikTok frame (from the TBH side) both see one cream PEDIMENT nearly face-on above the drum roof, so it faces between
    // the two streets. Pediment on the drum's diameter chord, rise 3.2 m (TikTok solve), ridge running back into the main roof.
    // g19: REMOVED (if false), owner photos 18/12 show only the bay's own hip roof under the main gable (no cross gable)
    if (false) { const dl = Math.hypot(0.53, 0.84), da = -0.53 / dl, dO = -0.84 / dl, pa = 0.84 / dl, pO = -0.53 / dl, f0 = 3.0, hw = Math.sqrt(R * R - f0 * f0), tP = top + PH, k2 = 2.6 / hw, yP = tP + hw * k2, ovx = 0.8, Lb = 4.5;   // g6 #1: tympanum on a chord 3.0 m forward of the drum centre, standing on the parapet; right rake (sg -1) 0.6 m longer
      const Q = (l, f, y) => C(a0 + R + pa * l + da * f, o0 + R + pO * l + dO * f, y), nF = [da * F.ux + dO * F.vx, 0, da * F.uz + dO * F.vz];
      const uvp = p => [((p[0] - F.fx) * (pa * F.ux + pO * F.vx) + (p[2] - F.fz) * (pa * F.uz + pO * F.vz)) / 2, p[1] / 2];
      const t0 = [Q(-hw, f0, tP - 0.02), Q(hw, f0, tP - 0.02), Q(0, f0, yP - 0.05)];
      fa.tri(...t0, t0.map(uvp), W1, nF);
      A.fork.obox(Q(0, f0 + 0.12, tP + 0.08), [pa * F.ux + pO * F.vx, 0, pa * F.uz + pO * F.vz], ey, nF, hw + 0.1, 0.09, 0.14, CREAM, 1);   // pediment base cornice
      for (const sg of [-1, 1]) {
        const oX = sg < 0 ? ovx + 0.9 : ovx, e0 = Q(sg * (hw + oX), f0 + ovx, tP - oX * k2), e1 = Q(sg * (hw + oX), -Lb, tP - oX * k2), r1 = Q(0, -Lb, yP), r0 = Q(0, f0 + ovx, yP);
        RT.quad(e0, e1, r1, r0, [[0, 0], [2.5, 0], [2.5, 2.5], [0, 2.5]], TILE, [0, 1, 0]);
        A.wood.quad(...[e0, e1, r1, r0].map(p => [p[0], p[1] - 0.04, p[2]]), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.55, 0.42, 0.32], [0, -1, 0]);
        A.wood.quad([e0[0], e0[1] - 0.24, e0[2]], [r0[0], r0[1] - 0.24, r0[2]], [r0[0], r0[1] + 0.04, r0[2]], [e0[0], e0[1] + 0.04, e0[2]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.17, 0.1], nF);   // red-brown barge board (owner photo rake)
      }
      RT.obox(Q(0, (f0 + ovx - Lb) / 2, yP + 0.07), nF, ey, [pa * F.ux + pO * F.vx, 0, pa * F.uz + pO * F.vz], (f0 + ovx + Lb) / 2, 0.07, 0.14, TILE.map(v => v * 0.8), 1);
      this.glows.push({ p: Q(0, f0 + 0.2, tP + 0.9), r: 0.14, mat: 'glow' }); }
    // ---- signs, TEXT ONLY (no emblem). Fonts INFERRED (FONT_MATCH.md §4). Sign frames use the generic handedness n = (dz, -dx).
    const sf = (s) => { const e = frameAt(s); return { ax: e.ax, az: e.az, bx: e.ax - e.dx, bz: e.az - e.dz, L: 1, dx: -e.dx, dz: -e.dz, nx: e.nx, nz: e.nz }; };
    const oS = o0 + D + X, gP = { ax: C(a0 + R - 0.03, oS, 0)[0], az: C(a0 + R - 0.03, oS, 0)[2], bx: C(a0 + R - 0.03, oL, 0)[0], bz: C(a0 + R - 0.03, oL, 0)[2], L: oS - oL, dx: -F.vx, dz: -F.vz, nx: -F.ux, nz: -F.uz };
    const LIT = '#ffe7b8', DARK = '#120c08', oT = o0 + Db + 0.6 + (TM.signDo ?? 0.5);   // g31 #1: lettering + badge 0.5 m toward the apex / frame-right   // TikTok solve: letters centred at o ~ 11.6 on the pediment, under the apex-right rake
    // T2 (owner day/night 18/12 crops): white bold SANS channel letters with a dark edge (not serif), the round badge logo over them
    this.signs.push({ e: gP, u: oS - oT, y: top + 1.6, w: 3.6, h: 1.6, entry: this._signEntry({ name: TM.name, sub: '', bg: 'transparent', fg: '#fbf8f0', style: 'letters', outline: '#2a2018', outlineW: 8, fs: 1.25, font: '$px "Bahnschrift SemiBold Condensed", "Bahnschrift Condensed", "Arial Narrow", Arial', weight: '700', tracking: 1 }, 3.6 / 1.6 * 1.8)   /* g31: drawn wide then squeezed onto the 3.6 x 1.6 quad = tall condensed glyphs (~1.8x) */, style: 'neon', o: 0.05 });
    this.signs.push({ e: gP, u: oS - oT, y: top + 3.3, w: 2.6, h: 1.3, entry: this._signEntry({ name: 'TRẠM MEN', sub: '', bg: 'transparent', fg: '#b3201a', ring: '#5c1712', mark: '#f3e6c8', ribbon: '#1c1210', style: 'letters', layout: 'tmLogo' }, 2.0), style: 'neon', o: 0.06 });   // logo (drawn): ref day centre (608,275), ~1.3 m
    if (A.tmBadgeN) { // g31 #1: at night the real badge is a lit ICE-BLUE / white lightbox (owner night 18/12 x 510-555), not red: an overlay
      // quad faded in by night (M.tmBadgeN opacity = night), in front of the drawn red day badge
      const rt = [-F.uz, 0, F.ux], c = C(a0 + R - 0.1, oT, top + 3.3 + 0.65), q = (sx, sy) => [c[0] + rt[0] * 0.66 * sx, c[1] + 0.66 * sy, c[2] + rt[2] * 0.66 * sx];
      A.tmBadgeN.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [-F.ux, 0, -F.uz]); }
    { // g31 #4 (owner day x 715-745, y 315-355): a rectangular timber window with 2 closed louvred shutters on the gable face's right part,
      // under the right rake. INFERRED: 0.8 x 1.05 m, 1.5 m in from the face's right end, centre top + 0.55.
      const oS2 = o0 + D + X - 0.8, yS3 = top + 0.8,   /* g33: portrait 0.85 x 1.45 m, 0.7 m further right */ eo = [F.vx, 0, F.vz], en = [-F.ux, 0, -F.uz], aW = a0 + R, SH = [0.55, 0.3, 0.17];
      A.forkTimber.obox(C(aW - 0.03, oS2, yS3), eo, ey, en, 0.46, 0.76, 0.04, SH.map(v => v * 0.8), 1);
      for (const sd of [-1, 1]) { A.forkTimber.obox(C(aW - 0.07, oS2 + sd * 0.21, yS3), eo, ey, en, 0.19, 0.7, 0.03, SH, 1);
        for (let k = 0; k < 12; k++) A.forkTimber.obox(C(aW - 0.1, oS2 + sd * 0.21, yS3 - 0.6 + k * 0.11), eo, ey, en, 0.17, 0.012, 0.02, SH.map(v => v * 0.7), 1); }
      A.fork.obox(C(aW - 0.08, oS2, yS3 - 0.8), eo, ey, en, 0.52, 0.05, 0.09, CREAM, 1); }   // sill
    { // T2: small square window on the gable face over the bay roof, left of the logo, timber frame + pent hood (owner day x 530-555,
      // y 290-320); at night it reads as a BLUE lit tile panel (night x 385-435, y 270-330). INFERRED: 0.65 x 0.75 m, o0 + 4.6.
      const oW = o0 + (TM.smallWinO ?? 5.1), yW = top + 2.55, eo = [F.vx, 0, F.vz], en = [-F.ux, 0, -F.uz], aW = a0 + R;
      A.forkTimber.obox(C(aW - 0.04, oW, yW), eo, ey, en, 0.36, 0.42, 0.05, [0.62, 0.36, 0.24], 1);
      A.bay.obox(C(aW - 0.1, oW, yW), eo, ey, en, 0.29, 0.35, 0.012, [0.32, 0.55, 1.0], 1);
      A.forkTimber.obox(C(aW - 0.08, oW, yW), eo, ey, en, 0.025, 0.35, 0.03, [0.62, 0.36, 0.24], 1);
      A.forkTimber.obox(C(aW - 0.2, oW, yW + 0.5), eo, ey, en, 0.46, 0.04, 0.2, TIMBER.map(v => v * 0.8), 1); }
    this.signs.push({ e: gP, u: oS - oT, y: top + 1.02, w: 3.2, h: 0.52, entry: this._signEntry({ name: TM.sub, sub: '', bg: 'transparent', fg: '#ffffff', style: 'letters', outline: '#1e1610', outlineW: 4, font: '$px "Segoe UI", Arial', weight: '800', tracking: 5 }, 3.2 / 0.52), style: 'neon', o: 0.05 });
    { // gate g16 T1: the neon "C" is a large glowing white C-bracket (ref ~32 x 59 px, ~0.75x the visible arched-door height)
      // wrapping a small dark sign box; built as an emissive tube (A.led, #ffe9c0-ish at night), the gap on the viewer's right (-u)
      const e = frameAt(sDoor - 2.05), Hc = 1.7, Wc = 0.95, yc = T + 2.0, st = 0.075, N = 20, oo = 0.09;
      const at = (t, k) => [Math.cos(t) * (Wc / 2 - k), yc + Math.sin(t) * (Hc / 2 - k)];
      for (let i = 0; i < N; i++) { const t0 = -0.72 * Math.PI + 1.44 * Math.PI * i / N, t1 = -0.72 * Math.PI + 1.44 * Math.PI * (i + 1) / N;
        const [a0, b0] = at(t0, 0), [a1, b1] = at(t1, 0), [c1, d1] = at(t1, st), [c0, d0] = at(t0, st);
        A.led.quad(P(e, a0, b0, oo), P(e, a1, b1, oo), P(e, c1, d1, oo), P(e, c0, d0, oo), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], [e.nx, 0, e.nz]);
        A.led.quad(P(e, c0, d0, oo), P(e, c1, d1, oo), P(e, a1, b1, oo), P(e, a0, b0, oo), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], [e.nx, 0, e.nz]); }
      A.metal.obox(P(e, 0.05, yc, 0.05), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], 0.22, 0.3, 0.04, [0.09, 0.07, 0.05], 1);
      for (const t of [-0.5, 0, 0.5]) this.glows.push({ p: P(e, Math.cos(Math.PI * t) * Wc / 2, yc + Math.sin(Math.PI * t) * Hc / 2, oo + 0.04), r: 0.07, mat: 'glow' }); }
    { const eN = sf(sD1 + 1.15);   // g19: BRING / ON / THE / NIGHT stacked on the GABLE face right of the bay, under its arched window (owner day x 428-462, night x 270-315)
      ['BRING', 'ON', 'THE', 'NIGHT'].forEach((wd, i) => { const w = 0.12 + 0.24 * wd.length; this.signs.push({ e: eN, u: -0.6 + w / 2, y: T + 3.9 - i * 0.74, w, h: 0.66, entry: this._signEntry({ name: wd, sub: '', bg: 'transparent', fg: '#ffffff', style: 'letters', outline: '#2a2018', outlineW: 7, font: '$px Bahnschrift, "Segoe UI", Arial', weight: '700', tracking: 1 }, w / 0.66), style: 'neon', o: 0.06 }); });   // T2: bold white, dark edge (ref day x 605-650)
      const eM = sf(fM(2));   // g19: vertical dark board GOOD BEER / GOOD FOOD / GOOD PEOPLE / GOOD VIBES on the right facet GF (owner day x 365-395, night x 195-235)
      { const eF2 = frameAt(fM(2)), dX = [eF2.dx, 0, eF2.dz], nZ = [eF2.nx, 0, eF2.nz];   // g33: 4 stacked WOODEN ARROW boards (ref day 515-560, y 480-525), was one dark board
        for (let i = 0; i < 4; i++) { const yy = T + 2.0 + i * 0.3, sd = i % 2 ? 1 : -1, WB = [0.62, 0.38, 0.2].map(v => v * (0.9 + 0.05 * i));
          const UB = -0.5;   /* g51: boards x2.1 wider (ref 75 px), 55 px frame-left */ A.forkTimber.obox(P(eF2, UB - sd * 0.06, yy, 0.05), dX, ey, nZ, 0.84, 0.11, 0.025, WB, 1);
          A.forkTimber.tri(P(eF2, UB - sd * 0.06 + sd * 0.84, yy + 0.13, 0.076), P(eF2, UB - sd * 0.06 + sd * 0.84, yy - 0.13, 0.076), P(eF2, UB - sd * 0.06 + sd * 1.04, yy, 0.076), [[0, 0], [1, 0], [0.5, 1]], WB, nZ); }   // arrow tips
        A.metal.obox(P(eF2, -0.5, T + 1.5, 0.04), dX, ey, nZ, 0.02, 1.5 / 2 + 0.25, 0.02, [0.1, 0.08, 0.06], 1); }   // post
      ['GOOD VIBES', 'GOOD PEOPLE', 'GOOD FOOD', 'GOOD BEER'].forEach((wd, i) => this.signs.push({ e: eM, u: -0.5, y: T + 1.93 + i * 0.3, w: 1.47, h: 0.15, entry: this._signEntry({ name: wd, sub: '', bg: '#6b4325', fg: '#f6f1e6', style: 'lightbox', font: '$px Bahnschrift, "Segoe UI", Arial', weight: '600' }, 1.47 / 0.15), style: 'lightbox', o: 0.09 })); }
    // curved dark blade sign LEFT of the arched door (SCOUT 854 s + Instagram 27/11/2026: C-shaped dark blade, cream letters
    // ĐÀ LẠT / BEER / CRAFT). The crescent is modelled as a dark arc; the lettering as a straight blade inside it (INFERRED).
    { const sBl = sDoor - 2.55, e = frameAt(sBl), yc = T + 2.05, ez2 = [e.nx, 0, e.nz];
      this.signs.push({ e, u: 0, y: yc - 0.85, w: 0.4, h: 1.7, entry: this._signEntry({ name: 'ĐÀ LẠT  BEER  CRAFT', sub: '', bg: DARK, fg: '#f1e2c0', style: 'lightbox' }, 0.4 / 1.7), style: 'lightbox', blade: true });
      for (let q = 0; q < 12; q++) { const t0 = -1.35 + 2.7 * q / 12, t1 = -1.35 + 2.7 * (q + 1) / 12, rr = 1.05, oc = 0.05;
        const p0 = [oc + Math.cos(t0) * rr * 0.78, yc + Math.sin(t0) * rr], p1 = [oc + Math.cos(t1) * rr * 0.78, yc + Math.sin(t1) * rr], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const ta = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
        A.wood.obox(P(e, 0, m[1], m[0]), [e.dx, 0, e.dz], [ez2[0] * ta[0], ta[1], ez2[2] * ta[0]], [ez2[0] * ta[1], -ta[0], ez2[2] * ta[1]], 0.05, L / 2 + 0.01, 0.09, [0.1, 0.08, 0.07], 1); }
      A.wood.obox(P(e, 0, yc + 1.0, 0.12), [e.dx, 0, e.dz], ey, ez2, 0.04, 0.04, 0.12, [0.1, 0.08, 0.07], 1); }
    // ---- asphalt over the street-plot strip clipped away in front of the apex / left face (gate g2 #4: owner photo shows
    // asphalt there, not terrace decking); cells on a road or under the house / plinth are skipped
    { const st = 0.5, asp = [0.2, 0.21, 0.23];
      for (let a = a0 - F.terr - 5.0; a < a0 + W + 0.3 - 1e-6; a += st) for (let o = o0 - 2.8; o < o0 + D + X + 2.8 - 1e-6; o += st) {
        const am = a + st / 2, om = o + st / 2;
        if (am >= a0 + R - 0.1 ? om > o0 - 0.1 && om < o0 + D + X + 0.1 : Math.hypot(am - a0 - R, om - o0 - Rb) < Rb - 0.1) continue;   // only under the house: the plinth / steps sit above this fill (g3 #6: no bare red ground at the steps)
        { const g = this.street.groundAt(C(am, om, 0)[0], C(am, om, 0)[2]), p = C(am, om, 0); if (g != null && g > this.hf.height(p[0], p[2]) + 0.25) continue; }   // a raised street surface is already there (flat ones get covered)
        if (landQ.some(q => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [ai, oi] = q[i], [aj, oj] = q[j]; if ((oi > om) !== (oj > om) && am < (aj - ai) * (om - oi) / (oj - oi) + ai) c = !c; } return c; })) continue;   // under a g6 landing
        const cm = C(am, om, 0), onRd = !!this.roads.query(cm[0], cm[2], 0), lowT = onRd && this._gy(cm[0], cm[2]) > this.hf.height(cm[0], cm[2]) + 0.15; if (onRd && !lowT) continue;   // road cells: only a terrain-level patch where the road mesh leaves terrain showing (red ground at t17-t19)
        const V = [[a, o], [a + st, o], [a + st, o + st], [a, o + st]].map(([aa, oo]) => { const p = C(aa, oo, 0); p[1] = (lowT ? this.hf.height(p[0], p[2]) : Math.max(this._gy(p[0], p[2]), this.hf.height(p[0], p[2]))) + 0.12; return p; });   // +0.12: the terrain mesh sits up to 0.1 above hf.height
        if (V.some(p => !Number.isFinite(p[1]))) continue;
        A.concrete.quad(V[0], V[1], V[2], V[3], V.map(p => [p[0] / 2, p[2] / 2]), asp, [0, 1, 0]);
      } }
    // ---- g19 RIGHT NEIGHBOUR (owner day/night 18/12, x 765-910): a 1-storey shop with a BLACK fascia right after TRẠM MEN's gable
    // face along TBH (small white lettering, read as "motsu": INFERRED), glazed dark front; behind it a WHITE 2-storey house with a red
    // tile hip roof. The lot was empty in the game. Sizes scaled off the TRẠM MEN arch (INFERRED +-0.5 m).
    try { const ex = [F.ux, 0, F.uz], ez = [F.vx, 0, F.vz], o1 = o0 + D + X + 0.15, o2 = o1 + 6.5, aS = a0 + R + 0.6, aE = a0 + W + 2.0;
      const bx = (acc, a_0, a_1, b_0, b_1, y_0, y_1, col) => acc.obox(C((a_0 + a_1) / 2, (b_0 + b_1) / 2, (y_0 + y_1) / 2), ex, ey, ez, (a_1 - a_0) / 2, (y_1 - y_0) / 2, (b_1 - b_0) / 2, col, 1);
      let g = -1e9; for (const oo of [o1, o2]) for (const aa of [aS, aE]) { const p = C(aa, oo, 0); g = Math.max(g, this.hf.height(p[0], p[2])); }
      const gs = Number.isFinite(g) ? g : T, BK = [0.05, 0.05, 0.05], WHT = [0.95, 0.94, 0.92], yS = gs + 3.0, yF2 = gs + 3.9;
      bx(A.concrete, aS, aE, o1, o2, gs - 1.0, gs + 0.05, [0.6, 0.6, 0.58]);
      bx(A.metal, aS - 0.05, aS + 0.05, o1, o2, gs + 0.05, yS, BK.map(v => v * 2)); A.glass.quad(C(aS - 0.07, o1 + 0.3, gs + 0.1), C(aS - 0.07, o2 - 0.3, gs + 0.1), C(aS - 0.07, o2 - 0.3, yS - 0.1), C(aS - 0.07, o1 + 0.3, yS - 0.1), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [-F.ux, 0, -F.uz]);
      A.amber.quad(C(aS + 0.8, o1 + 0.3, gs + 0.1), C(aS + 0.8, o2 - 0.3, gs + 0.1), C(aS + 0.8, o2 - 0.3, yS - 0.1), C(aS + 0.8, o1 + 0.3, yS - 0.1), [[0, 0], [1, 0], [1, 1], [0, 1]], W1, [-F.ux, 0, -F.uz]);
      bx(A.metal, aS - 0.25, aS + 0.1, o1, o2, yS, yF2, BK);   // black fascia box
      bx(A.stucco, aS + 0.1, aE, o1, o2, gs + 0.05, yF2, WHT);
      const eN2 = { ax: C(aS - 0.26, o2, 0)[0], az: C(aS - 0.26, o2, 0)[2], dx: -F.vx, dz: -F.vz, nx: -F.ux, nz: -F.uz, L: o2 - o1 };
      this.signs.push({ e: eN2, u: (o2 - o1) / 2, y: yS + 0.3, w: 1.1, h: 0.35, entry: this._signEntry({ name: 'motsu', sub: '', bg: 'transparent', fg: '#f4f4f0', style: 'letters', font: '$px "Segoe UI", Arial', weight: '600' }, 1.1 / 0.35), style: 'letters', o: 0.01 });
      const aU = aS + 2.0, yU = yF2 + 3.0;   // white upper house set back, red hip roof
      bx(A.stucco, aU, aE, o1 + 0.3, o2 - 0.3, yF2, yU, WHT);
      for (const k of [0.3, 0.7]) bx(A.glass, aU - 0.03, aU, o1 + 0.3 + (o2 - o1 - 0.6) * k - 0.6, o1 + 0.3 + (o2 - o1 - 0.6) * k + 0.6, yF2 + 0.9, yF2 + 2.2, W1);
      const rp = [C(aU - 0.5, o1 - 0.2, yU), C(aU - 0.5, o2 + 0.2, yU), C(aE + 0.5, o2 + 0.2, yU), C(aE + 0.5, o1 - 0.2, yU)], rt = C((aU + aE) / 2, (o1 + o2) / 2, yU + 1.6);
      for (let i = 0; i < 4; i++) RT.tri(rp[i], rp[(i + 1) % 4], rt, [[0, 0], [1, 0], [0.5, 1]], TILE, [0, 1, 0]);
      this.tmRightNb = { o1, o2, aS, aE, gs };
    } catch (e) { console.warn('TRAM MEN right neighbour failed', e); }
    // ---- terrace props (nobarProps.js): tables, chairs, umbrellas, menus, planters, no-parking post
    if (TM.props) { try { this.group.add(buildNobarProps({ F, T, R, doorU: 2.35, groundY: (x, z) => this._gy(x, z), night: () => this.atmo.uNight.value, xmas: _QP.get('xmas') === '1' })); } catch (e) { console.warn('nobarProps failed', e); } }
    try { this._lasay(F, T); } catch (e) { console.warn('lasay failed', e); }
    try { if (this.veg && this.veg.addTrees && !this._nfTree) { this._nfTree = 1; const tx = F.fx + F.ux * 9 + F.vx * 27, tz = F.fz + F.uz * 9 + F.vz * 27, ty = this._gy(tx, tz); this.veg.addTrees([[tx, tz, Number.isFinite(ty) ? ty : undefined, 9]], 'broadleaf'); } } catch (e) { console.warn('N-F1 tree failed', e); }   // N-F1: big dark street tree (~9 m tall, ~10 m wide) in front of the lit 1-storey shop row across TBH (owner fork photo)
    try { if (!this._nfTree2) { this._nfTree2 = 1;   // N-F1: the big dark street tree (~9 m tall, ~10 m wide) as arch geometry (veg trees are cleared inside the arch zone)
      const ta = 9, to = 27, P0 = [F.fx + F.ux * ta + F.vx * to, F.fz + F.uz * ta + F.vz * to], gy0 = this._gy(P0[0], P0[1]), g = Number.isFinite(gy0) ? gy0 : T - 2;
      const eu = [F.ux, 0, F.uz], ev = [F.vx, 0, F.vz], ey = [0, 1, 0], Q = (a, o, y) => [F.fx + F.ux * (ta + a) + F.vx * (to + o), y, F.fz + F.uz * (ta + a) + F.vz * (to + o)];
      this.A.wood.obox(Q(0, 0, g + 2.2), eu, ey, ev, 0.2, 2.2, 0.2, [0.16, 0.12, 0.09], 1);
      for (const [a, o, y, r, h] of [[0, 0, 6.2, 3.2, 2.6], [-2.6, 0.5, 5.6, 2.4, 2.0], [2.5, -0.4, 5.8, 2.5, 2.2], [0.4, 2.0, 5.4, 2.2, 1.9], [-0.6, -2.1, 5.5, 2.2, 1.9], [0.2, 0.2, 8.0, 2.0, 1.3], [-1.4, -0.8, 4.6, 1.8, 1.0], [1.5, 1.0, 4.7, 1.7, 1.0]])
        this.A.lasayPaint.obox(Q(a, o, g + y), eu, ey, ev, r, h / 2, r * 0.92, [0.025, 0.05, 0.03], 1); } } catch (e) { console.warn('N-F1 tree failed', e); }
    // g20: landmark world points for the trammen_day / trammen_night point solves (QA.arch.tmDbg)
    { const sv = k => sD0 + (sD1 - sD0) * k / NF, r3 = p => p.map(v => +v.toFixed(3));
      this.tmDbg = { T, y1, top, ye, yr, yA, a0, o0, W, D, R, X,
        gApex: r3(C(aF, oM, yA + 0.04)), gEaveL: r3(C(aF, oL, ye2)), gEaveR: r3(C(aF, oR, ye2)), bApex: r3(apex),
        bEave: [0, 1, 2, 3].map(k => r3(PT(sv(k), ov, ye))), bBal: [0, 1, 2, 3].map(k => r3(PT(sv(k), 0.44, y1 + BH + 0.1))), bFoot: [0, 1, 2, 3].map(k => r3(PT(sv(k), 0, T))),
        gFootR: r3(C(a0 + R, ob, T)), gTopR: r3(C(a0 + R, ob, top2)), bring: r3(PT(sD1 + 1.15, 0, T + 3.9)), night: r3(PT(sD1 + 1.15, 0, T + 3.9 - 3 * 0.74)), tmSign: r3(C(a0 + R, oT, top + 1.65)) }; }
    this.types.forkHouse = 1; this.venueUsed.add('fork_house');
  }
  // ARCH-TRAMMEN (gate g15 N-D2, owner day ref anNhan_mexican): No. 71 An Nhàn reads white / light grey with BROWN cladding
  // (dark-brown slab bands and a brown fin on the OTR side) and a white roof balustrade; storeys and sign stay generic
  // gate g19 N-46 (lasay_vid2_f01 left edge, LaSay's left neighbour CHOCOLAND No. 46): white GF, DARK TIMBER-clad upper floor(s) with a
  // balcony (black rail) and warm lit windows. Overlay on the generic massing; window spots INFERRED
  _chocoDress(b) {
    const xs = b.xs, n = xs.length / 2; let best = null;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 2) continue;
      const d = this.tcd((ax + bx) / 2, (az + bz) / 2).d; if (!best || d < best.d) best = { ax, az, bx, bz, L, d }; }
    if (!best) return;
    const { ax, az, L } = best, dx = (best.bx - ax) / L, dz = (best.bz - az) / L; let nx = dz, nz = -dx;
    if (this.tcd((ax + best.bx) / 2 + nx * 2, (az + best.bz) / 2 + nz * 2).d > best.d) { nx = -nx; nz = -nz; }
    const P = (u, y, o) => [ax + dx * u + nx * o, y, az + dz * u + nz * o], eu = [dx, 0, dz], ey = [0, 1, 0], en = [nx, 0, nz];
    const box = (acc, u0, u1, y0, y1, o0, o1, col) => acc.obox(P((u0 + u1) / 2, (y0 + y1) / 2, (o0 + o1) / 2), eu, ey, en, (u1 - u0) / 2, (y1 - y0) / 2, (o1 - o0) / 2, col, 1);
    const TB = [0.2, 0.13, 0.08], WH = [0.95, 0.94, 0.91], BK = [0.03, 0.03, 0.03], f0 = b._floor0, top = b._top, gH = b._gH;
    box(this.A.concrete, -0.05, L + 0.05, f0 + gH - 0.35, f0 + gH, 0, 0.12, WH);   // white GF head band
    box(this.A.wood, -0.05, L + 0.05, f0 + gH, top, 0.02, 0.1, TB);   // dark timber cladding
    for (let u = 0.2; u < L; u += 0.18) box(this.A.wood, u - 0.015, u + 0.015, f0 + gH, top, 0.1, 0.12, TB.map(v => v * 0.7));
    for (const u of [L * 0.3, L * 0.72]) { box(this.A.amber, u - 0.55, u + 0.55, f0 + gH + 0.9, f0 + gH + 2.2, 0.1, 0.13, [1, 1, 1]); }
    box(this.A.concrete, 0.2, L - 0.2, f0 + gH + 0.1, f0 + gH + 0.22, 0.1, 1.0, [0.3, 0.27, 0.24]);   // balcony slab
    box(this.A.metal, 0.2, L - 0.2, f0 + gH + 1.12, f0 + gH + 1.16, 0.95, 1.0, BK);
    for (let u = 0.25; u < L - 0.2; u += 0.14) box(this.A.metal, u - 0.012, u + 0.012, f0 + gH + 0.22, f0 + gH + 1.12, 0.96, 0.99, BK);
    this.chocoDbg = { L: +L.toFixed(2), d: +best.d.toFixed(2), top: +top.toFixed(2) };
  }
  _anNhanDress(b) {
    const xs = b.xs, n = xs.length / 2; let best = null;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 2) continue;
      const d = this.tcd((ax + bx) / 2, (az + bz) / 2).d; if (!best || d < best.d) best = { ax, az, bx, bz, L, d }; }
    if (!best) return;
    const { ax, az, L } = best, dx = (best.bx - ax) / L, dz = (best.bz - az) / L; let nx = dz, nz = -dx;
    if (this.tcd((ax + best.bx) / 2 + nx * 2, (az + best.bz) / 2 + nz * 2).d > best.d) { nx = -nx; nz = -nz; }
    const P = (u, y, o) => [ax + dx * u + nx * o, y, az + dz * u + nz * o], eu = [dx, 0, dz], ey = [0, 1, 0], en = [nx, 0, nz];
    const box = (acc, u0, u1, y0, y1, o0, o1, col) => acc.obox(P((u0 + u1) / 2, (y0 + y1) / 2, (o0 + o1) / 2), eu, ey, en, (u1 - u0) / 2, (y1 - y0) / 2, (o1 - o0) / 2, col, 1);
    const BR = [0.3, 0.19, 0.12], WH = [0.93, 0.92, 0.9], f0 = b._floor0, top = b._top, gH = b._gH, uH = b._uH;
    for (let y = f0 + gH; y < top - 0.5; y += uH) box(this.A.wood, -0.05, L + 0.05, y - 0.12, y + 0.18, 0, 0.22, BR);
    const otrEnd = this.tcd(ax, az).s < this.tcd(best.bx, best.bz).s ? 0 : L;
    box(this.A.wood, otrEnd === 0 ? -0.05 : L - 0.55, otrEnd === 0 ? 0.55 : L + 0.05, f0 + gH - 0.1, top - 2.3, 0, 0.3, BR);   /* g48: stops at the No. 71 tower top (day_right: An Nhan's white top floor + terrace above) */
    box(this.A.concrete, -0.05, L + 0.05, top, top + 0.12, -0.05, 0.3, WH);
    box(this.A.concrete, -0.05, L + 0.05, top + 0.95, top + 1.08, 0.02, 0.22, WH);
    for (let u = 0.15; u < L; u += 0.24) box(this.A.concrete, u - 0.04, u + 0.04, top + 0.12, top + 0.95, 0.08, 0.16, WH);
    // g21 (ARCH-OTR request 18/12; refs 05_on_the_rocks/img/OWNER1812_05/06/08, 41_drinkery/owner/OWNER1812_15, anNhan_mexican):
    // (a) the An Nhàn GF is an OPEN GARAGE: light blue-white patterned tile floor, pale back wall, downlights, concrete slab edge
    // at ~3.0 m. The recess is modelled as 0.9 m deep jambs + slab + floor standing in front of the generic shutter face.
    // INFERRED: 0.9 m depth, the 0.45 m tile module.
    { const gu0 = 0.08, gu1 = L - 0.08, yS = f0 + 3.0, DP = 0.9, LB = [0.86, 0.91, 0.95], TB = [0.55, 0.68, 0.8];
      /* g26: no porch back wall: it covered the 5.6 m garage room (_roomB garage) */   // g25 #3 (OWNER1812_06, Dec 2026 night): WHITE-painted brick garage, brightly lit (g21 dark wall came from the older Street View day ref)
      if (false) { const um = L * 0.5; box(this.A.metal, um - 0.55, um + 0.55, f0, f0 + 2.5, 0.03, 0.06, [0.1, 0.1, 0.1]); box(this.A.glass, um - 0.5, um + 0.5, f0 + 0.05, f0 + 2.45, 0.06, 0.075, [1, 1, 1]); }   // glass door in a black frame
      // g27 (gate g27 P06/D06, OWNER1812_06): the 0.9 m porch jambs stood in the street beside the pole (pole + jamb read as one
      // 0.55 m pole) and a grey slab strip sat between pole and garage: OFF. The garage opening starts right after the pole. Over
      // it: a lit cream canopy soffit (ref x 570-720, y 140-280, downlights at its root) and a dark-brown 1F wall with one lit
      // window next to the pole (ref x 585-640, y 30-130). INFERRED: canopy depth 1.1 m, window 0.7 x 1.1 m, brown panel 2.4 m wide.
      const pin = POLE_PIN[0], uP = (pin[2] - ax) * dx + (pin[3] - az) * dz, ot = otrEnd !== 0;
      { const cu0 = ot ? 0.1 : uP + 0.22, cu1 = ot ? uP - 0.22 : L - 0.1, CD = 1.1,   /* g31 #9: the 2.6 m soffit filled 06 x 1300-1440 y 120-320 with white; the ref shows a brown 1F band there */   /* 06: soffit near edge y 140 from a 1.5 m eye -> ~2.6 m deep balcony slab */ DB2 = [0.2, 0.12, 0.07];
        box(this.A.concrete, cu0, cu1, yS + 0.03, yS + 0.3, -0.02, CD, [0.88, 0.85, 0.78]); box(this.A.metal, cu0, cu1, yS + 0.03, yS + 0.3, CD, CD + 0.02, DB2);   // canopy slab (g31: brown front edge)
        box(this.A.concrete, cu0 + 0.02, cu1 - 0.02, yS + 0.01, yS + 0.03, 0, CD - 0.02, [0.95, 0.9, 0.8]);   // cream soffit (A.led burnt to white)
        this.A.forkWash.quad(P(cu0 + 0.05, yS + 0.005, 0.02), P(cu1 - 0.05, yS + 0.005, 0.02), P(cu1 - 0.05, yS + 0.005, CD - 0.05), P(cu0 + 0.05, yS + 0.005, CD - 0.05), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], [0, -1, 0]);   // warm wash from the root downlights
        if (false) box(this.A.metal, ot ? uP + 0.1 : -0.3, ot ? L + 0.3 : uP - 0.1, f0, f0 + 4.35, -0.01, 0.13, DB2.map(v => v * 0.85));   // g33 A3: OFF (hid OTR's A-board)   // (+ the lot's 0.24 m grey corner return at L)   // brown pier between the pole and No. 71 (ref x 470-540: no white pier)
        for (let u = cu0 + 0.5; u < cu1 - 0.2; u += 1.1) this.glows.push({ p: P(u, yS - 0.01, 0.3), r: 0.06, mat: 'glow' });
        const bu0 = ot ? Math.max(0, cu0 - 0.1) : uP, bu1 = ot ? uP : Math.min(L, cu1 + 0.1), y2 = f0 + gH + uH - 0.14;   /* g31 #9: the brown 1F band runs over the WHOLE garage (06 ref x 570-720, y 130-280) */
        box(this.A.metal, bu0, bu1, yS + 0.3, y2, 0.02, 0.1, DB2);   // dark-brown 1F wall
        const wu1 = ot ? uP - 0.3 : uP + 0.8, wu0 = wu1 - 0.5, wy0 = yS + 1.25, wy1 = wy0 + 0.9;
        box(this.A.metal, wu0 - 0.06, wu1 + 0.06, wy0 - 0.06, wy1 + 0.06, 0.1, 0.13, [0.06, 0.06, 0.06]);
        box(this.A.bay, wu0, wu1, wy0, wy1, 0.13, 0.145, [0.45, 0.55, 0.66]);   // lit window (blue-white)
        this.garage27 = { uP: +uP.toFixed(2), cu0: +cu0.toFixed(2), cu1: +cu1.toFixed(2), bu0: +bu0.toFixed(2), bu1: +bu1.toFixed(2) }; }
      if (false) for (const uE of [gu0, gu1 - 0.22]) { box(this.A.concrete, uE, uE + 0.22, f0, yS, 0, DP, [0.96, 0.96, 0.95]); for (let y = f0 + 0.15; y < yS - 0.05; y += 0.15) box(this.A.concrete, uE - 0.004, uE + 0.224, y, y + 0.012, 0.03, DP + 0.004, [0.72, 0.72, 0.7]); }   // jambs (white-painted brick: course lines)
      if (false) { box(this.A.concrete, gu0 - 0.05, gu1 + 0.05, yS, yS + 0.28, -0.02, DP + 0.05, [0.82, 0.8, 0.75]);   // slab edge ~3 m (g27: replaced by the canopy above)
      for (let u = gu0 + 0.22, iu = 0; u < gu1 - 0.22 - 1e-3; u += 0.45, iu++) for (let o = 0.03, io = 0; o < DP - 1e-3; o += 0.45, io++)
        box(this.A.stone, u, Math.min(u + 0.45, gu1 - 0.22), f0 + 0.0, f0 + 0.03, o, Math.min(o + 0.45, DP), (iu + io) % 2 ? LB : TB);   // patterned tile floor
      box(this.A.concrete, gu0 + 0.22, gu1 - 0.22, yS - 0.02, yS, 0.03, DP, [1, 1, 1]);   // pale ceiling
      for (const k of [0.15, 0.32, 0.5, 0.68, 0.85]) this.glows.push({ p: P(L * k, yS - 0.04, DP * 0.5), r: 0.07, mat: "glow" }); }   // downlights
    }
    // g22 (refs OWNER_tcd_streetlevel_day_anNhan_mexican crop x 420-520 = dark-brown large-tile cladding over the FULL height of
    // An Nhàn's uphill flank + a flue above the roof; 05_on_the_rocks/img/OWNER1812_05: plate "71" on a dark wall SEEN THROUGH the
    // rebar cage): the strip's GF part is recessed behind the OTR No. 71 cage tower (onTheRocks T71: local z -0.45..1.8, cap 4.1 m),
    // the clad upper part (from yC) stands on the street line, runs 8 m deep (covers An Nhàn's blank side wall: it read as red brick)
    // and rises to the roof balustrade. INFERRED: recess depth (o -4.5), yC 4.3 m (clears the 4.1 m cage), depth 8 m.
    { const sw = 0.85, uA = otrEnd === 0 ? -0.72 : L - 0.13, uB = uA + sw, DB = [0.2, 0.12, 0.07], yC = f0 + 4.3, yT = top + 1.0, oR = -4.5, oD = -8;   // g22: 0.85 (gate g25: day_right ~0.85) widened DOWNHILL over the An Nhàn corner, the uphill edge stays at L+0.72 (OTR band x > -5.48)
      const uR = otrEnd === 0 ? uA - 0.5 : uB + 0.5;   // g27b: 0.95 -> 0.5 (the lot moved 0.45 m toward OTR; keep the recessed wall's edge out of the OTR passage, 08)   // g25: the recessed No. 71 wall reaches toward the passage, behind the T71 cage tower (edge at OTR-local x ~ -5.55, band starts -5.48)
      box(this.A.concrete, Math.min(uA, uR), Math.max(uB, uR), f0 - 0.3, yC, oD + 1, oR, [0.14, 0.09, 0.06], 1);   /* g44: matt */   // recessed GF wall (behind the cage tower)
      { const uP = otrEnd === 0 ? -0.03 : L; box(this.A.concrete, uP, uP + 0.03, f0 - 0.3, yC, oR, 0.08, [0.17, 0.11, 0.07], 1); }   /* g44: matt render (the corrugated A.metal side read as light slats in otr_05) */   // g25: brown, carries the 71 plate (OTR 05 ref x 640-690)   // dark flank under the overhang (An Nhàn's pale side read as a white wall)
      const tS = otrEnd === 0 ? 0.3 : -0.3, tA = uA + tS + (otrEnd === 0 ? sw - 0.7 : 0), tB = tA + 0.7, oTw = -3.0, yTw = top - 2.3;   /* g44: tower top at 1493.4 (projected: day_right ref top y ~45; -0.5 m still ran off the frame) (day_right ref top y ~45, chimney 10-40) */   // g36: shallow tower (its 8 m flank read 120 px wide in day_right)   // g36 #1: the clad No. 71 TOWER (upper storeys) stands ~1 m DOWNHILL (toward An Nhàn) and is 0.6 m wide (day_right ref 415-500)
      box(this.A.metal, tA, tB, yC, yTw, oTw, 0.08, DB.map(v => v * 0.8));   // g21 #5: plain dark brown (A.wood read as red brick)
      for (let y = yC + 0.6; y < yTw - 0.05; y += 0.6) { box(this.A.wood, tA - 0.01, tB + 0.01, y, y + 0.02, 0.08, 0.1, DB.map(v => v * 0.55));   // large-tile joints (front + flank)
        box(this.A.wood, otrEnd === 0 ? tA - 0.035 : tB + 0.03, otrEnd === 0 ? tA - 0.03 : tB + 0.035, y, y + 0.02, oTw, 0.08, DB.map(v => v * 0.55));
      }
      box(this.A.concrete, otrEnd === 0 ? tA - 0.03 : tB, otrEnd === 0 ? tA : tB + 0.03, yC, yTw, oTw, 0.08, DB.map(v => v * 0.8), 1);   // g42: uphill side face = the same DARK BROWN panel cladding (the 06 'light wall' was lamp light)
      for (let o = -1.2; o > oTw + 0.1; o -= 1.2) box(this.A.wood, otrEnd === 0 ? tA - 0.035 : tB + 0.03, otrEnd === 0 ? tA - 0.03 : tB + 0.035, yC, yTw, o - 0.01, o + 0.01, DB.map(v => v * 0.55));
      box(this.A.wood, tA - 0.03, tB + 0.03, yTw, yTw + 0.12, oTw, 0.14, DB.map(v => v * 0.8));   // coping
      box(this.A.metal, tA + 0.1, tA + 0.6, yTw - 0.2, yTw + 1.6, -2.95, -2.45, [0.82, 0.82, 0.8]);   /* g51: BIG silver flue at the BACK of the 3 m deep tower = frame-left in day_right (the flank reads 1380-1460; day_right ref x 427-455, y 0-60) */   /* g44: flue nearer the front so it shows above the coping */   // flue (galvanised, ref)
      box(this.A.metal, tA + 0.03, tA + 0.67, yTw + 1.6, yTw + 1.72, -3.02, -2.38, [0.7, 0.7, 0.68]);   // cap
      const um = (uA + uB) / 2, fwd = nx === dz && nz === -dx, e = fwd ? { ax, az, bx: best.bx, bz: best.bz, L, dx, dz, nx, nz } : { ax: best.bx, az: best.bz, bx: ax, bz: az, L, dx: -dx, dz: -dz, nx, nz };
      const uPp = (POLE_PIN[0][2] - ax) * dx + (POLE_PIN[0][3] - az) * dz, uPl = otrEnd === 0 ? uPp - 0.45 : uPp + 0.45,   /* g27b (06 r3g re-solved: plate ref x 495-515, y 380-390 = 0.45 m past the pole centre toward OTR, ~2.3 m up, on the brown front; the recessed-wall plate hid behind the lot's corner return) */ PL = { e, u: fwd ? uPl : L - uPl, o: 0.15, y: f0 + 2.2 };   // g25: plate on the recessed No. 71 wall at its OTR edge, ~3.9 m: ray of the ref pixel (05 x 665, y 405) through the gate-fitted pose hits there
      this.signs.push({ e: PL.e, u: PL.u, y: PL.y, w: 0.32, h: 0.22, entry: this._signEntry({ name: '71', sub: '', bg: '#243047', fg: '#ffffff', style: 'board', font: '$px Arial', weight: '700' }, 0.32 / 0.22), style: 'board', o: PL.o });   // g31: dark slate-navy, unlit
      { // g31 #8 (05 ref x 640-690, y 390-425): NO rod. The No. 71 strip's wall face comes FORWARD to o -3.0 over its OTR-side part (from
        // An Nhàn's side wall to uB), so from the 05 pose the plate sits FLAT on a real wall face; plate dark slate-navy, white border, unlit
        const u5 = uPp + 0.6, o5 = -3.0, y5 = yC - 1.32 - 0.11, W5 = (u, o, y) => [ax + dx * u + nx * o, y, az + dz * u + nz * o], uW0 = Math.max(uA + 0.1, uPp + 0.36), uW1 = uB, oBk = Math.min(-3.1, oR);
        const yb0 = y5 - 0.35, hb = (yC - yb0) / 2;   // g34: only a fascia BAND around the plate (the recessed wall below stays open: OTR's A-board + plants show)
        this.A.concrete.obox(W5((uW0 + uW1) / 2, (o5 - 0.02 + oBk) / 2, yb0 + hb), [dx, 0, dz], [0, 1, 0], [nx, 0, nz], (uW1 - uW0) / 2, hb, (o5 - 0.02 - oBk) / 2, [0.17, 0.11, 0.07], 1);   /* g44: matt dark-brown render, no slats */   // strip wall face, brought forward
      // g44: board joints removed (read as light wooden slats in otr_05)
        this.signs.push({ e: PL.e, u: fwd ? u5 : L - u5, y: y5 + 0.22, w: 0.16, h: 0.109, entry: this._signEntry({ name: '71', sub: '', bg: '#243047', fg: '#ffffff', style: 'board', font: '$px Arial', weight: '700' }, 0.16 / 0.109), style: 'board', o: o5 + 0.01 });   /* g48: the otr_05 plate 0.62x, 0.19 m higher */
        this.A.concrete.obox(W5(u5, o5 + 0.002, y5 + 0.22 + 0.0545), [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.09, 0.062, 0.006, [0.95, 0.95, 0.93], 1);   // white border
        this.A.concrete.obox(W5(fwd ? PL.u : L - PL.u, PL.o - 0.008, PL.y + 0.11), [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.18, 0.125, 0.006, [0.95, 0.95, 0.93], 1);   // white border (street plate)
        this.n71Dbg5 = { u5: +u5.toFixed(2), o5, y5: +y5.toFixed(2), ax, az, dx, dz, nx, nz, uPp, yC, uW0: +uW0.toFixed(2), uW1: +uW1.toFixed(2) }; }
      this.n71Dbg = { tA: +tA.toFixed(2), tB: +tB.toFixed(2), uA: +uA.toFixed(2), uB: +uB.toFixed(2), yC: +yC.toFixed(2), top: +yT.toFixed(2), oR, fwd };
    }
    // g22 (ref crop: long dark-green fascia "KHÁCH SẠN 24/24 AN NHÀN" over ~85 % of the white front, ~0.8 m tall, sitting on the
    // GF slab band; small KHÁCH SẠN top-left, yellow 24/24, white AN NHÀN). It was hidden: its centre sat at the slab edge (3.0 m).
    for (const s of this.signs) { const sg = this.signList && this.signList[s.entry]; if (!sg || !/AN NHÀN/.test(sg.name || '') || s.anFix) continue;
      const w = Math.min(5.5, L * 0.84), h = 0.8; s.anFix = 1; s.w = w; s.h = h; s.y = f0 + 3.28 + h / 2 + 0.04; s.o = 0.25; s.style = 'lightbox';
      s.entry = this._signEntry(Object.assign({}, sg, { name: 'KHÁCH SẠN 24/24 AN NHÀN', sub: '71 TRƯƠNG CÔNG ĐỊNH', bg: '#1d5a32', fg: '#ffffff', layout: 'annhan' }), w / h);
      const e = s.e, sa = this.tcd(e.ax, e.az).s, sb = this.tcd(e.ax + e.dx * e.L, e.az + e.dz * e.L).s; s.u = sa < sb ? 0.12 + w / 2 : e.L - 0.12 - w / 2; this.anNhanDbg2 = { u: s.u, L: e.L, w, y: s.y };
      if (!AN_NHAN_BOARD) { s.w = 0.01; s.h = 0.01; s.y = f0 - 1; this.anNhanDbg2.hidden = true; } }
    this.anNhanDbg = { L: +L.toFixed(2), d: +best.d.toFixed(2), top: +top.toFixed(2) };
  }
  // g26 (gate g26 #2, ref 05_on_the_rocks/img/OWNER1812_08 seen from the OTR stair foot): the Kính ANH LỢI optician board is a
  // LARGE lit board (~3x the generic 0.55 m fascia) right over the white shutter. OPTIC_FIX: h, bottom lift dy, slide du along
  // the front: calibrated by projecting the board into otr_o1812_08 (INFERRED sizes).
  _opticFix() {
    for (const s of this.signs) { const sg = this.signList && this.signList[s.entry]; if (!sg || sg.layout !== 'optic' || s.opFix) continue;
      const b0 = s.y - s.h / 2; s.opFix = 1; s.h = OPTIC_FIX.h; s.w = Math.min(s.e.L - 0.2, OPTIC_FIX.w); s.y = b0 + OPTIC_FIX.dy + s.h / 2;
      s.u = Math.max(s.w / 2 + 0.05, Math.min(s.e.L - s.w / 2 + OPTIC_FIX.over, s.u + OPTIC_FIX.du));   // may overhang the lot edge by .over (the real board is wider than this inferred lot) s.style = 'pale';
      s.entry = this._signEntry(Object.assign({}, sg), s.w / s.h); this.opticDbg = { u: +s.u.toFixed(2), y: +s.y.toFixed(2), w: s.w, h: s.h, L: +s.e.L.toFixed(2) };
      // g27 (gate g27 O08b, OWNER1812_08 x 235-380, y 490-560): a WHITE steel folding gate under the board (the GF read dark), and
      // no lit 1F window beside the board (ref: plain pale wall there; the generic win_modern at u ~1.8 is plastered over).
      // +u runs toward the 08 camera's frame-left. Gate span relative to the board: from 1.5 m past its frame-right end to 0.45 m
      // short of its frame-left end (ref px / board 110 px = 3.6 m). INFERRED: gate height to 0.15 m under the board, 0.1 m bars.
      const e = s.e, fe = (this.frontEdges || []).find(f => f.venue === 'kinh_anh'), uB0 = s.u - s.w / 2, uB1 = s.u + s.w / 2, yb = s.y;   // sign y = its BOTTOM edge (sign builder)
      const f0 = fe ? fe.floor0 : yb - 3.75, top = fe ? fe.top : yb + 3.5, eu = [e.dx, 0, e.dz], en = [e.nx, 0, e.nz], ey = [0, 1, 0];
      const bx = (acc, u0, u1, y0, y1, o0, o1, col) => acc.obox([e.ax + e.dx * (u0 + u1) / 2 + e.nx * (o0 + o1) / 2, (y0 + y1) / 2, e.az + e.dz * (u0 + u1) / 2 + e.nz * (o0 + o1) / 2], eu, ey, en, (u1 - u0) / 2, (y1 - y0) / 2, (o1 - o0) / 2, col, 1);
      bx(this.A.stucco, -0.02, uB0 - 0.01, yb - 0.2, top - 0.1, -0.02, 0.2, [0.86, 0.84, 0.8]);   // plaster over the 1F window beside the board
      const g0 = Math.max(0.05, uB0 - 1.5), g1 = uB1 - 0.45, gy1 = yb - 0.15, WG = [0.62, 0.62, 0.6], GM = this.A.bay;   // bars in the self-lit material: plain metal read black at night (ref: pale, street-lit)
      bx(this.A.metal, g0, g1, f0, gy1, 0.02, 0.05, [0.16, 0.16, 0.17]);   // dark shop behind the gate
      bx(GM, g0 - 0.05, g1 + 0.05, gy1 - 0.12, gy1, 0.05, 0.14, WG);   // top track
      for (let u = g0; u <= g1 + 1e-3; u += 0.1) bx(GM, u - 0.02, u + 0.02, f0, gy1 - 0.12, 0.06, 0.1, WG);   // vertical bars
      for (const yy of [f0 + 0.9, f0 + 1.9]) bx(GM, g0, g1, yy - 0.02, yy + 0.02, 0.07, 0.09, WG.map(v => v * 0.9));   // rails
      this.opticDbg.gate = [+g0.toFixed(2), +g1.toFixed(2), +f0.toFixed(2), +gy1.toFixed(2)]; }
  }
  // ---- LaSay wine bar, 44 TCĐ (owner Google listing; ARCH-TRAMMEN 17/12). Not an OSM way: the infill gap between TRẠM MEN's
  // TCĐ end (fork frame a0 + W) and VIETNAM CHOCOLAND (OSM 1314373899, its "ORGANIC CHOCOLATE ATELIER" sign is LaSay's LEFT
  // neighbour in lasay_vid2_f01). Structure from lasay_vid2_f01 (front, 2026-10-27), OWNER_lasay_front_door_night, the
  // exterior night photo and lasay_vid_f02/f03 (2026-12-04). Front width ~5.2 m and storey heights read off the grille
  // (~2.7 m) in vid2_f01: INFERRED +-0.4 m. Right of it a cream pilastered 3-storey bay closes the gap to TRẠM MEN (INFERRED).
  _lasay(F, T) {
    const A = this.A, L = LASAY, ey = [0, 1, 0], eu = [F.ux, 0, F.uz], ev = [F.vx, 0, F.vz];
    const C = (a, o, y) => [F.fx + F.ux * a + F.vx * o, y, F.fz + F.uz * a + F.vz * o];
    const box = (acc, a0, a1, o0, o1, y0, y1, col, tile = 1) => { if (a1 - a0 < 1e-3 || o1 - o0 < 1e-3 || y1 - y0 < 1e-3) return; acc.obox(C((a0 + a1) / 2, (o0 + o1) / 2, (y0 + y1) / 2), eu, ey, ev, (a1 - a0) / 2, (y1 - y0) / 2, (o1 - o0) / 2, col, tile); };
    const aB = F.a0 + F.W + 0.02, aL = L.aL, aR = L.aR, WL = aR - aL, oF = L.oF, oT = L.oT, oB = L.oB;
    const gys = []; for (const a of [aL, (aL + aR) / 2, aR]) for (const o of [oT, oF]) { const p = C(a, o, 0), g = this.hf.height(p[0], p[2]); if (Number.isFinite(g)) gys.push(g); }   // g19: terrain, not _gy (a raised street patch at the aL end lifted the terrace 0.5 m into the miy_y2s view)
    const pav = gys.length ? Math.max(...gys) : T - 0.5, yT = pav + L.terrH, yF = yT + L.stepH * 2;
    this.lasay = { aL, aR, oF, oT, oB, pav, yT, yF, aB };
    const GR = L.green, GRD = GR.map(v => v * 0.7), CRM = L.awning, WH = L.upper, DK = L.eave, TL = L.tile, pt = A.lasayPaint, gl = A.lasayGlow;
    // terrace (yellow / grey tiles) on a kerb, the 2 entry steps in the recessed middle
    box(A.stone, aL, aR, oT, oF, pav - 0.6, yT, TL, 1.3);
    box(A.stone, aL, aR, oT - 0.02, oT + 0.06, pav - 0.6, yT + 0.01, TL.map(v => v * 0.75), 1);
    const dA = L.doorA, dW = L.doorW, rec = L.recess;
    for (let k = 0; k < 2; k++) box(A.stone, dA - dW / 2, dA + dW / 2, oF - 0.32 + k * 0.32, oF + rec, yT, yT + L.stepH * (k + 1), [0.68, 0.27, 0.17], 1);   // g33: red-tiled steps
    // terrace furniture (gate g14 P / F1, vid_f03 / vid2_f01): wrought-iron chairs with a scroll back, round white-top bistro
    // tables (about 0.6 m), seated guests, potted plants and the potted pine at the CHOCOLAND end (aR). Spots INFERRED and kept
    // out of the owner photo cameras: miy_y2s (a 27.4, o 5.75, looks toward the street: no props at a 26.3-28.5, o < 6.4),
    // miy_lasay_f03 (a 24.5, o 7.6, seated) and miyaen_67_dusk (a 29.2, o 4.3)
    { const BLK = [0.025, 0.025, 0.025], WT = [0.92, 0.91, 0.88], POT = [0.55, 0.38, 0.26], LEAF = [0.05, 0.15, 0.05];
      const CL = [[0.55, 0.12, 0.1], [0.12, 0.13, 0.16], [0.85, 0.82, 0.75], [0.3, 0.33, 0.22], [0.4, 0.25, 0.15], [0.08, 0.08, 0.08]], SK = [0.78, 0.6, 0.47], HR = [0.06, 0.05, 0.04];
      const guest = (a, o, s, k) => { const c = CL[k % CL.length];   // seated: hips at 0.45, facing the table (s = side of the table it sits on)
        box(pt, a - 0.17, a + 0.17, o - 0.12, o + 0.12, yT + 0.45, yT + 0.98, c);
        box(pt, a - s * 0.25 - 0.08, a - s * 0.02 + 0.08, o - 0.12, o + 0.12, yT + 0.43, yT + 0.57, c.map(v => v * 0.6));
        box(pt, a - s * 0.27 - 0.06, a - s * 0.27 + 0.06, o - 0.11, o + 0.11, yT, yT + 0.45, c.map(v => v * 0.5));
        box(pt, a - 0.09, a + 0.09, o - 0.09, o + 0.09, yT + 1.0, yT + 1.22, SK);
        box(pt, a - 0.1, a + 0.1, o - 0.1, o + 0.1, yT + 1.17, yT + 1.27, HR); };
      const chair = (ca, o, s) => {   // s: +1 = back on the +a side
        box(A.metal, ca - 0.2, ca + 0.2, o - 0.2, o + 0.2, yT + 0.43, yT + 0.46, BLK);
        for (const [da, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) box(A.metal, ca + da - 0.012, ca + da + 0.012, o + dz - 0.012, o + dz + 0.012, yT, yT + 0.45, BLK);
        const bk = ca + s * 0.18;
        for (const dz of [-0.18, 0.18]) box(A.metal, bk - 0.013, bk + 0.013, o + dz - 0.013, o + dz + 0.013, yT + 0.45, yT + 0.92, BLK);
        for (const yy of [0.6, 0.9]) box(A.metal, bk - 0.012, bk + 0.012, o - 0.18, o + 0.18, yT + yy - 0.012, yT + yy + 0.012, BLK);
        for (let k = 0; k < 8; k++) { const t = Math.PI * 2 * k / 8, cy = yT + 0.75, cz = o; box(A.metal, bk - 0.011, bk + 0.011, cz + Math.cos(t) * 0.1 - 0.016, cz + Math.cos(t) * 0.1 + 0.016, cy + Math.sin(t) * 0.1 - 0.016, cy + Math.sin(t) * 0.1 + 0.016, BLK); } };
      const table = (a, o) => {
        box(A.concrete, a - 0.3, a + 0.3, o - 0.125, o + 0.125, yT + 0.72, yT + 0.75, WT, 0.5); box(A.concrete, a - 0.125, a + 0.125, o - 0.3, o + 0.3, yT + 0.72, yT + 0.75, WT, 0.5); box(A.concrete, a - 0.215, a + 0.215, o - 0.215, o + 0.215, yT + 0.72, yT + 0.75, WT, 0.5);
        box(A.metal, a - 0.02, a + 0.02, o - 0.02, o + 0.02, yT, yT + 0.72, BLK); box(A.metal, a - 0.2, a + 0.2, o - 0.025, o + 0.025, yT, yT + 0.03, BLK); box(A.metal, a - 0.025, a + 0.025, o - 0.2, o + 0.2, yT, yT + 0.03, BLK);
        this.glows.push({ p: C(a, o, yT + 0.83), r: 0.03, mat: 'glow' }); };
      const sets = [[aL + 0.6, oT + 1.0, 2], [aL + 0.6, oF - 1.2, 2], [aL + 2.0, oT + 1.6, 1], [aR - 1.6, oF - 0.95, 2]];   // 18/12: 5th set [aR - 0.5, oT + 2.75] dropped (clipped the miy_y2s right edge)
      sets.forEach(([a, o, n], i) => { table(a, o); for (const s of [-1, 1]) { const ca = a + s * 0.5; chair(ca, o, s); if (n === 2 || s > 0) guest(ca + s * 0.04, o, s, i * 2 + (s > 0 ? 1 : 0)); } });
      for (const [a, o, s] of [[aL + 1.25, oT + 0.25, 0.24], [dA + 1.25, oF - 0.45, 0.3], [aL + 0.25, oF - 0.45, 0.3]]) {
        box(A.concrete, a - 0.16, a + 0.16, o - 0.16, o + 0.16, yT, yT + 0.32, POT, 0.5);
        for (let k = 0; k < 3; k++) box(pt, a - s * 0.5 + k * s * 0.3, a - s * 0.2 + k * s * 0.3, o - s * 0.4, o + s * 0.4, yT + 0.32, yT + 0.32 + s * (1.3 + (k % 2)), LEAF); }
      { const a = aR - 0.35, o = 6.7;   // 18/12: o 6.7, behind the miy_y2s camera (a 27.4, o 5.75); gate g14 L5 / F1: potted pine at the CHOCOLAND end, a conifer silhouette (thin tiers on a trunk)
        box(A.concrete, a - 0.2, a + 0.2, o - 0.2, o + 0.2, yT, yT + 0.4, POT, 0.5); box(A.wood, a - 0.03, a + 0.03, o - 0.03, o + 0.03, yT + 0.4, yT + 2.3, [0.25, 0.17, 0.1], 1);
        for (let k = 0; k < 7; k++) { const r = 0.42 - k * 0.055, y = yT + 0.7 + k * 0.24; for (const q of [0, 1]) { const ra = q ? r * 0.45 : r, ro = q ? r : r * 0.45; box(pt, a - ra, a + ra, o - ro, o + ro, y, y + 0.06, [0.04, 0.13 + k * 0.01, 0.06]); } } } }
    // body: party walls + floors up to the eave, a set-back top floor; the front is built piecewise below
    // 18/12 fix: the 1st floor (upH 2.1) starts ABOVE the 1.85 m fascia (vid2_f01: fascia y 345-475, cream 1F wall y 200-345,
    // about 1.1x the fascia). It was measured from the GF head, so the cream wall was only 0.25 m tall and read dark at night
    const y1 = yF + L.gfH, y2 = y1 + L.fasH + L.upH, y3 = y2 + L.topH;
    box(pt, aL - 0.12, aL, oF, oB, pav - 0.5, y3, WH.map(v => v * 0.8));
    box(pt, aR, aR + 0.12, oF, oB, pav - 0.5, y3, WH.map(v => v * 0.8));
    box(pt, aL, aR, oB - 0.15, oB, pav - 0.5, y3, WH.map(v => v * 0.7));
    box(A.wood, aL, aR, oF + 0.04, oB - 0.15, yF - 0.3, yF, [0.36, 0.22, 0.13], 1.2);
    box(gl, aL, aR, oF, oF + 0.6, y1 - 0.12, y1, [0.6, 0.38, 0.2]); box(gl, aL, aR, oF + 0.6, oF + 0.62, y1 - 0.12, y1 + 0.7, [0.6, 0.38, 0.2]); box(gl, aL, aR, oF + 0.6, oB - 0.15, y1 + 0.58, y1 + 0.7, [0.6, 0.38, 0.2]);   /* g48: GF room ceiling raised 0.7 m behind a 0.6 m front soffit (lasayInterior ceil = y1 + 0.58) */
    box(gl, aR - 0.035, aR - 0.025, oF + 0.3, oB - 0.5, yF + 0.2, y1 - 0.25, [0.72, 0.4, 0.16]);   // g31 #6: warm-lit room seen through the open front (ref x 150-345 orange)
    if (false) box(gl, aL + 0.02, aR - 0.02, oB - 0.4, oB - 0.15, yF, y1 - 0.12, [0.62, 0.38, 0.19]);   // g19: placeholder room glows off (lasayInterior.js builds the room)
    if (false) box(gl, aL, aL + 0.06, oF + 0.1, oB - 0.4, yF, y1 - 0.12, [0.58, 0.35, 0.18]);
    if (false) box(gl, aR - 0.06, aR, oF + 0.1, oB - 0.4, yF, y1 - 0.12, [0.58, 0.35, 0.18]);
    // GF front: green piers at both ends, folding grilles (slatted green) on both side bays, the middle bay recessed with
    // green double doors (arched glazed tops) folded back against the reveals
    // gate g19 L7 (vid2_f01): from the CHOCOLAND pier (aR): grille stacked 0.8 m, the 2.9 m open front (doors folded), then a
    // CLOSED green grille bay up to the No. 42 pier (aL); dA / dW in tcdData
    const pierW = 0.28;
    box(pt, aL, aL + pierW, oF - 0.1, oF + 0.1, yT, y1, GRD);
    box(pt, aR - pierW, aR, oF - 0.1, oF + 0.1, yT, y1, GRD);
    for (const [g0, g1, side] of [[aL + pierW, dA - dW / 2 - 0.06, -1], [dA + dW / 2 + 0.06 - 0.9, aR - pierW - 0.4, 1]]) {   /* g33: the aR grille stack 0.4 m further in (ref x 95-155) */   // g31 #6: the aR grille stack reaches 0.5 m further into the opening (ref x 95-155)   // night: aR grille stacked at the pier, aL bay closed
      if (g1 - g0 < 0.05) continue;
      box(pt, g0, g1, oF - 0.02, oF + 0.04, yT, yF, GRD);
      const s0 = g0, s1 = side < 0 ? Math.min(g1, g0 + 1.2) : g1;   // T2 (owner lasay_ext): the closed grille bay is ~1.2 m (ref x 380-465), the rest a solid green leaf
      if (s1 < g1 - 0.02) { box(pt, s1, s1 + 0.16, oF - 0.12, oF + 0.04, yF, y1 - 0.3, GR); box(pt, s1 + 0.16, g1, oF - 0.02, oF + 0.04, yT, yF, GRD); }   // g31 #6: OPEN shop past the grille (no solid leaf): one green post (ref x 345-380)
      for (let a = s0; a <= s1 + 1e-6; a += 0.045) box(pt, a - 0.014, a + 0.014, oF - 0.12, oF - 0.02, yF, y1 - 0.3, GR);
      for (const yy of [yF + 0.1, yF + 1.3, y1 - 0.4]) box(pt, s0, s1, oF - 0.13, oF - 0.01, yy - 0.025, yy + 0.025, GR);
      box(pt, g0, g1, oF - 0.1, oF + 0.02, y1 - 0.32, y1 - 0.26, GRD);
    }
    box(pt, dA - dW / 2 - 0.08, dA + dW / 2 + 0.08, oF - 0.08, oF + 0.05, y1 - 0.35, y1, GRD);
    box(pt, dA - dW / 2 - 0.06, dA - dW / 2, oF, oF + rec, yT, y1 - 0.35, GR);
    box(pt, dA + dW / 2, dA + dW / 2 + 0.06, oF, oF + rec, yT, y1 - 0.35, GR);
    for (const sg of [-1, 1]) {
      const aj = dA + sg * (dW / 2 - 0.05), lw = Math.min(dW / 2 - 0.05, rec - 0.1), oo = oF + rec - 0.05;
      box(pt, aj - (sg > 0 ? 0.05 : 0), aj + (sg < 0 ? 0.05 : 0), oo - lw, oo, yF, y1 - 0.4, GR);
      box(A.glass, aj - (sg > 0 ? 0.07 : -0.02), aj + (sg < 0 ? 0.07 : -0.02), oo - lw + 0.08, oo - 0.08, yF + 0.9, y1 - 0.6, [1, 1, 1]);
    }
    box(gl, dA - dW / 2, dA + dW / 2, oF + rec - 0.02, oF + rec, y1 - 0.4, y1 - 0.35, [0.9, 0.8, 0.6]);
    // fascia: deep green box over the full front with the "Lasay" script (text only) and one gooseneck lamp
    const yA0 = y1, yA1 = y1 + L.fasH;
    box(pt, aL - 0.07, aR + 0.02, oF - 0.28, oF + 0.02, yA0, yA1, [0.5, 0.75, 0.62]);   /* g48: sage #59655b with the lamp wash (GR rendered #1e251d) */ if (false) box(A.lasayWash, aL - 0.02, aL + 0.3,   /* g44: back 0.37 m (450 -> 485) */ oF - 0.04, oF + 0.02, yA0, yA1, WH.map(v => v * 0.8));   // g42: green fascia ends 0.55 m short of No. 42 (ref 485)
    box(pt, aL - 0.04, aR + 0.04, oF - 0.34, oF - 0.24, yA1 - 0.06, yA1 + 0.02, GRD);
    const eF = { ax: C(aL, oF, 0)[0], az: C(aL, oF, 0)[2], dx: F.ux, dz: F.uz, nx: -F.vx, nz: -F.vz, L: WL };
    this.signs.push({ e: eF, u: 4.15, y: yA0 + 0.24, w: 1.85, h: 0.92,   /* T2 (owner): script ~1.6-1.7 m wide from ref x 120 (was 2.6 m), centred 0.3 m lower */ entry: this._signEntry({ name: 'Lasay', sub: '', bg: 'transparent', fg: '#eee6d2', style: 'letters', font: 'italic $px "Segoe Script", "Brush Script MT", cursive', weight: '400' }, 1.85 / 0.92), style: 'letters', o: 0.3 });   // gate g14 T1: about 2x, glyph ref x 120-235
    { const la = aL + WL * 0.7; box(A.metal, la - 0.02, la + 0.02, oF - 0.75, oF - 0.28, yA1 - 0.05, yA1 - 0.01, [0.08, 0.1, 0.08]); this.glows.push({ p: C(la, oF - 0.72, yA1 - 0.12), r: 0.09, mat: 'glow' }); }
    // scalloped cream awning with the black / white striped hem along its top and "coffee & wine" on the valance
    const oA = oF - L.awD, yAw0 = y1 - 0.16, yAw1 = y1 - 0.16 - L.awDrop, vH = 0.5, nS = Math.max(10, Math.round(WL / 0.42));
    { const p = (a, o, y) => C(a, o, y), q0 = p(aL, oF - 0.28, yAw0), q1 = p(aR, oF - 0.28, yAw0), q2 = p(aR, oA, yAw1), q3 = p(aL, oA, yAw1);
      pt.quad(q0, q1, q2, q3, [[0, 0], [1, 0], [1, 1], [0, 1]], CRM, [-F.vx, 1, -F.vz]);
      pt.quad(q3, q2, q1, q0, [[0, 0], [1, 0], [1, 1], [0, 1]], CRM.map(v => v * 0.8), [F.vx, -1, F.vz]);
      const nH = Math.round(WL / 0.12); for (let i = 0; i < nH; i++) { const a0 = aL + WL * i / nH, a1 = aL + WL * (i + 1) / nH; box(pt, a0, a1, oF - 0.33, oF - 0.29, y1 - 0.16, y1, i % 2 ? [0.85, 0.85, 0.82] : [0.02, 0.02, 0.02]); continue; const t0 = 0, t1 = 0.22;
        const r0 = [oF - 0.28 + (oA - oF + 0.28) * t0, yAw0 + (yAw1 - yAw0) * t0], r1 = [oF - 0.28 + (oA - oF + 0.28) * t1, yAw0 + (yAw1 - yAw0) * t1];
        pt.quad(p(a0, r0[0], r0[1] + 0.005), p(a1, r0[0], r0[1] + 0.005), p(a1, r1[0], r1[1] + 0.005), p(a0, r1[0], r1[1] + 0.005), [[0, 0], [1, 0], [1, 1], [0, 1]], i % 2 ? [0.85, 0.85, 0.82] : [0.02, 0.02, 0.02], [-F.vx, 1, -F.vz]); }
      for (let i = 0; i < nS; i++) { const a0 = aL + WL * i / nS, a1 = aL + WL * (i + 1) / nS, am = (a0 + a1) / 2, yb = yAw1 - vH;
        const fr = [p(a0, oA, yAw1), p(a1, oA, yAw1), p(a1, oA, yb + 0.06), p(a0, oA, yb + 0.06)];
        pt.quad(fr[0], fr[1], fr[2], fr[3], [[0, 0], [1, 0], [1, 1], [0, 1]], CRM, [-F.vx, 0, -F.vz]);
        pt.quad(fr[3], fr[2], fr[1], fr[0], [[0, 0], [1, 0], [1, 1], [0, 1]], CRM.map(v => v * 0.75), [F.vx, 0, F.vz]);
        for (let k = 0; k < 4; k++) { const t0 = Math.PI * k / 4, t1 = Math.PI * (k + 1) / 4, rr = (a1 - a0) / 2;
          const c0 = p(am, oA, yb + 0.06), b0 = p(am - Math.cos(t0) * rr, oA, yb + 0.06 - Math.sin(t0) * 0.06), b1 = p(am - Math.cos(t1) * rr, oA, yb + 0.06 - Math.sin(t1) * 0.06);
          pt.tri(c0, b0, b1, [[0, 0], [1, 0], [1, 1]], CRM, [-F.vx, 0, -F.vz]); pt.tri(c0, b1, b0, [[0, 0], [1, 0], [1, 1]], CRM.map(v => v * 0.75), [F.vx, 0, F.vz]); } }
      const eA = { ax: C(aL, oA, 0)[0], az: C(aL, oA, 0)[2], dx: F.ux, dz: F.uz, nx: -F.vx, nz: -F.vz, L: WL };
      this.signs.push({ e: eA, u: 1.41, y: yAw1 - vH + 0.08, w: 2.4, h: 0.33, entry: this._signEntry({ name: 'coffee & wine', sub: '', bg: 'transparent', fg: '#2e2721', style: 'letters', font: '$px Georgia, "Times New Roman", serif', weight: '400' }, 2.4 / 0.33), style: 'letters', o: 0.01 }); }   // T1: 1.5x, right-aligned (ref x 325-470)
    // gate g14 L2: the 1st floor is a FLUSH cream wall (no recessed balcony): a 0.3 m planter ledge on the fascia top with pots,
    // 2 white 6-light casements (1.1 x 0.9 and 0.7 x 0.8 m) and the small "Mari" sign box
    box(A.concrete, aL, aR, oF - 0.42, oF + 0.02, yA1, yA1 + 0.1, [0.62, 0.6, 0.55], 1);
    box(A.concrete, aL, aR, oF - 0.42, oF - 0.36, yA1 + 0.1, yA1 + 0.3, [0.55, 0.5, 0.42], 1);
    for (let i = 0; i < 8; i++) { const a = aL + 0.3 + (WL - 0.6) * i / 7, s = 0.12 + ((i * 37) % 5) * 0.03; box(A.concrete, a - 0.12, a + 0.12, oF - 0.34, oF - 0.12, yA1 + 0.1, yA1 + 0.3, [0.5, 0.42, 0.34], 1); for (let k = 0; k < 3; k++) { const da = (k - 1) * s * 0.6, hh = s * (1.4 + (k % 2) * 0.8); box(pt, a + da - s * 0.3, a + da + s * 0.3, oF - 0.32, oF - 0.14, yA1 + 0.3, yA1 + 0.3 + hh, [0.06 + k * 0.02, 0.17 + k * 0.03, 0.06]); } if (i % 3 === 1) this.glows.push({ p: C(a, oF - 0.4, yA1 + 0.45), r: 0.025, mat: 'glow' }); }
    const oU = oF - 0.02, eU = { ax: C(aL, oU, 0)[0], az: C(aL, oU, 0)[2], dx: F.ux, dz: F.uz, nx: -F.vx, nz: -F.vz, L: WL };
    const wins = [[WL - 3.51, 1.3, 1.3], [WL - 5.32, 0.85, 1.2]], yW0 = yA1 + 0.32;   // T2 (owner lasay_ext): both casements 0.25 m frame-right and 0.3 m taller (ref tops y 255)   // ref x 235-325 / 375-430 at 6.3 m = 425 px
    { const cuts = [0, WL]; for (const [u, w] of wins) cuts.push(u - w / 2, u + w / 2); cuts.sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) { const u0 = cuts[i], u1 = cuts[i + 1], wn = wins.find(([u, w]) => Math.abs((u0 + u1) / 2 - u) < w / 2);
        if (!wn) { box(A.lasayWash, aL + u0, aL + u1, oU, oU + 0.2, yA1 + 0.14, y2, WH); continue; }
        box(A.lasayWash, aL + u0, aL + u1, oU, oU + 0.2, yA1 + 0.14, yW0, WH); box(A.lasayWash, aL + u0, aL + u1, oU, oU + 0.2, yW0 + wn[2], y2, WH);
        box(A.glass, aL + u0, aL + u1, oU + 0.12, oU + 0.15, yW0, yW0 + wn[2], [1, 1, 1]);
        box(gl, aL + u0, aL + u1, oU + 0.6, oU + 0.65, yW0, yW0 + wn[2], [0.7, 0.62, 0.5]); }
      for (const [u, w, h] of wins) { const a = aL + u; for (const k of [0, 0.5, 1]) box(A.wood, a - w / 2 + (w - 0.05) * k, a - w / 2 + (w - 0.05) * k + 0.05, oU + 0.06, oU + 0.12, yW0, yW0 + h, [0.85, 0.83, 0.78], 1);
        for (const k of [0, 0.62, 1]) box(A.wood, a - w / 2, a + w / 2, oU + 0.06, oU + 0.12, yW0 + h * k - 0.025, yW0 + h * k + 0.025, [0.85, 0.83, 0.78], 1); } }
    for (const u of [0.25, 0.75]) this.glows.push({ p: C(aL + WL * u, oU - 0.12, y2 - 0.35), r: 0.07, mat: 'glow' });
    this.signs.push({ e: eU, u: WL * 0.56 - 0.42, y: yA1 + 1.72, w: 1.0, h: 0.36,   /* g31 #6: ref x 215-280, y 205-230 */ entry: this._signEntry({ name: 'Mari', sub: '', bg: '#f4f2ec', fg: '#1d1d1d', style: 'lightbox', font: 'italic $px "Segoe Script", "Brush Script MT", cursive', weight: '700' }, 0.62 / 0.22), style: 'pale', o: 0.1, box: 0.08, body: [0.85, 0.85, 0.83] });
    // gate g14 L3: full-width sloping tin canopy (about 0.8 m deep) at the 2nd-floor line, then the dark set-back top storey
    { const sl = (a, o, y) => C(a, o, y), oc0 = oF + 0.15, oc1 = oF - 1.3, yc0 = y2 + 0.85, yc1 = y2 + 0.05, TIN = [0.36, 0.34, 0.31];   // g36: deeper 1F canopy (ref y 120-185)
      pt.quad(sl(aL - 0.05, oc0, yc0), sl(aR + 0.05, oc0, yc0), sl(aR + 0.05, oc1, yc1), sl(aL - 0.05, oc1, yc1), [[0, 0], [1, 0], [1, 1], [0, 1]], TIN, [-F.vx, 1.5, -F.vz]);
      A.lasayWash.quad(sl(aL - 0.05, oc1, yc1 - 0.02), sl(aR + 0.05, oc1, yc1 - 0.02), sl(aR + 0.05, oc0, yc0 - 0.02), sl(aL - 0.05, oc0, yc0 - 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], TIN.map(v => v * 1.4), [F.vx, -1.5, F.vz]);
      for (let a = aL; a <= aR + 1e-6; a += 0.2) pt.quad(sl(a - 0.02, oc0, yc0 + 0.012), sl(a + 0.02, oc0, yc0 + 0.012), sl(a + 0.02, oc1, yc1 + 0.012), sl(a - 0.02, oc1, yc1 + 0.012), [[0, 0], [1, 0], [1, 1], [0, 1]], TIN.map(v => v * 0.8), [-F.vx, 1.5, -F.vz]);
      box(A.metal, aL - 0.05, aR + 0.05, oc1 - 0.05, oc1, yc1 - 0.12, yc1 + 0.85, [0.3, 0.3, 0.29]); pt.quad(sl(aL - 0.05, oc1, yc1 - 0.1), sl(aR + 0.05, oc1, yc1 - 0.1), sl(aR + 0.05, oc0, yc0 - 0.1), sl(aL - 0.05, oc0, yc0 - 0.1), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.26, 0.25, 0.24], [F.vx, -1.5, F.vz]);   // g42: THICK sloped grey roof (fascia 0.4 m, ref y 120-185)
      box(A.lasayWash, aL, aR, oU, oF + 0.2, y2 - 0.05, yc0, WH); }
    { const yB = y2 + 0.95, BK = [0.05, 0.05, 0.05];   // g36: dark 2F with a balcony railing over the canopy
      box(A.metal, aL, aR, oF + 0.05, oF + 0.6, yB - 0.08, yB, [0.12, 0.11, 0.1]); box(A.metal, aL, aR, oF + 0.05, oF + 0.09, yB + 0.95, yB + 1.0, BK);
      for (let a = aL + 0.05; a < aR; a += 0.14) box(A.metal, a - 0.012, a + 0.012, oF + 0.06, oF + 0.08, yB, yB + 0.95, BK); }
    (A.lasayRoom || pt).quad(C(aL + 0.05, oT + 0.05, yT + 0.004), C(aR - 0.05, oT + 0.05, yT + 0.004), C(aR - 0.05, oF - 0.05, yT + 0.004), C(aL + 0.05, oF - 0.05, yT + 0.004), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.62, 0.52, 0.42], [0, 1, 0]);   // g42: warm lit terrace tile (lasayRoom emissive, not the additive forkWash) on the terrace (ref #63564a)   // OFF: lasayGlow ignores the tint level (terrace went peach)   // g36: faint warm spill on the terrace (ref #63564a)   // g36: warm-lit terrace (ref #63564a)
    box(pt, aL, aR, oF + 0.6, oB, y2 + 0.5, y3, [0.16, 0.14, 0.12]);   // g19 L1b: full width (No. 42 showed in the side gaps)
    box(A.glass, aL + WL * 0.35, aL + WL * 0.65, oF + 0.86, oF + 0.9, y2 + 0.8, y2 + 1.9, [1, 1, 1]);
    box(A.wood, aL - 0.1, aR + 0.1, oF + 0.6, oB + 0.1, y3, y3 + 0.18, [0.12, 0.1, 0.09], 1);
    // g19: the GF room is the real interior now (lasayInterior.js: banquette, L bar, back bar, stair, mirror, pendants; walkIn colliders)
    { const RMf = A.lasayRoom || pt, CLf = [[0.75, 0.2, 0.15], [0.12, 0.13, 0.16], [0.88, 0.85, 0.78], [0.35, 0.3, 0.2], [0.55, 0.42, 0.3]];   // g33: guests inside the open front (ref crowded)
      [[25.4, oF + 1.1, 0], [25.9, oF + 1.8, 1], [26.6, oF + 1.3, 1], [27.2, oF + 2.1, 0], [26.1, oF + 2.6, 0]].forEach(([a, o, st], k) => { const c = CLf[k], h = st ? 1.62 : 1.25; box(RMf, a - 0.18, a + 0.18, o - 0.12, o + 0.12, yF + (st ? 0.85 : 0.45), yF + h - 0.25, c); box(RMf, a - 0.15, a + 0.15, o - 0.1, o + 0.1, yF, yF + (st ? 0.85 : 0.45), c.map(v => v * 0.45)); box(RMf, a - 0.1, a + 0.1, o - 0.1, o + 0.1, yF + h - 0.25, yF + h, [0.72, 0.55, 0.42]); box(RMf, a - 0.11, a + 0.11, o - 0.11, o + 0.11, yF + h - 0.06, yF + h + 0.03, [0.08, 0.06, 0.05]); });
      this.glows.push({ p: C(26.3, oF + 1.8, y1 - 0.45), r: 0.09, mat: 'glow' }); }
    try { this.lasayInt = buildLasayInterior({ box, A, aL, aR, oF, oB, yF, y1, dA, dW, glows: this.glows, C, phys: this.phys, F }); } catch (e) { console.warn('lasay interior failed', e); this.lasayInt = { err: String(e) }; }
    // right of LaSay up to TRẠM MEN: cream pilastered 3-storey bay (vid2_f01 right edge: cream stucco, pilaster with a
    // capital, a wall lamp and a white meter box; INFERRED as one lot)
    if (aL - aB > 0.4) {
      // g31 #6 (vid2_f01 x 490-540): this bay is CREAM RENDER (not ashlar): a pilaster with a capital at its LaSay edge, recessed
      // moulded panels between floor bands and a cornice at the top. Its visible left edge sits 0.6 m off LaSay's pier (aE): the strip
      // between is a set-back return. INFERRED panel sizes.
      const yb3 = pav + 10.2, CR = [0.93, 0.8, 0.6], CRd = CR.map(v => v * 0.86), aE = aL - 0.72, SB = A.stuccoOld;
      box(SB, aB, aE, oF - 0.05, oB, pav - 0.5, yb3, CR, 2);
      box(SB, aE, aL - 0.12, oF + 0.5, oB, y2, yb3, CRd, 2);   // set-back return above LaSay's 1F only
      box(pt, aE, aL, oF - 0.1, oF + 0.1, yT, y1, GRD); box(pt, aE, aL, oF - 0.02, oF + 0.5, y1, yA1, WH.map(v => v * 0.8));   /* g36: fascia stops at LaSay's edge (-35 px) */ box(A.lasayWash, aE, aL, oF - 0.02, oF + 0.5, yA1 + 0.14, y2, WH); box(A.concrete, aE, aL, oF - 0.42, oF + 0.02, yA1, yA1 + 0.1, [0.62, 0.6, 0.55], 1);   // g33: LaSay's pier / fascia / 1F wall run on to the pilaster (no exposed return)
      box(A.fork, aE - 0.5, aE, oF - 0.25, oF, pav - 0.5, yb3 - 0.4, CR.map(v => v * 1.05), 1);   // pilaster: smooth cream render (g33)
      for (const [p0, p1] of [[y1 + 0.55, y2 - 0.1], [y2 + 0.45, yb3 - 0.75]]) for (const [q0, q1, r0, r1] of [[aE - 0.42, aE - 0.08, p0, p0 + 0.04], [aE - 0.42, aE - 0.08, p1 - 0.04, p1], [aE - 0.42, aE - 0.38, p0, p1], [aE - 0.12, aE - 0.08, p0, p1]]) box(A.fork, q0, q1, oF - 0.29, oF - 0.25, r0, r1, CRd, 1);   // recessed panel mouldings on the pilaster
      for (const yy of [y1 + 0.2, y2 + 0.1, yb3 - 0.6]) box(A.fork, aE - 0.6, aE + 0.05, oF - 0.35, oF - 0.2, yy, yy + 0.22, CR, 1);   // capitals / bands on the pilaster
      for (const yy of [pav + 0.6, y1 + 0.2, y2 + 0.1]) box(SB, aB, aE - 0.5, oF - 0.2, oF - 0.05, yy, yy + 0.2, CR.map(v => v * 0.95), 1);   // floor bands
      box(SB, aB - 0.05, aE + 0.05, oF - 0.45, oF - 0.05, yb3 - 0.35, yb3 - 0.15, CR, 1); box(SB, aB - 0.05, aE + 0.05, oF - 0.3, oF - 0.05, yb3 - 0.5, yb3 - 0.35, CR.map(v => v * 0.9), 1);   // cornice
      for (const [p0, p1] of [[pav + 0.9, y1 + 0.05], [y1 + 0.55, y2 - 0.05], [y2 + 0.4, yb3 - 0.7]]) {   // moulded panel frames each side of the windows
        for (const [q0, q1] of [[aB + 0.2, aB + 0.75], [aE - 1.25, aE - 0.65]]) { if (q1 - q0 < 0.2) continue;
          box(SB, q0, q1, oF - 0.1, oF - 0.05, p0, p0 + 0.05, CRd, 1); box(SB, q0, q1, oF - 0.1, oF - 0.05, p1 - 0.05, p1, CRd, 1);
          box(SB, q0, q0 + 0.05, oF - 0.1, oF - 0.05, p0, p1, CRd, 1); box(SB, q1 - 0.05, q1, oF - 0.1, oF - 0.05, p0, p1, CRd, 1); } }
      box(A.concrete, aE - 0.46, aE - 0.06, oF - 0.36, oF - 0.25, y1 - 0.95, y1 - 0.4, [0.93, 0.93, 0.9], 1);   // N-42: white meter box on the pilaster (ref x 500-540, y 505-555)
      box(A.metal, aL + 0.1, aL + 0.18, oF - 0.3, oF - 0.1, y1 - 0.72, y1 - 0.66, [0.05, 0.05, 0.05]); box(A.metal, aL + 0.08, aL + 0.2, oF - 0.36, oF - 0.24, y1 - 0.95, y1 - 0.72, [0.1, 0.09, 0.07]); this.glows.push({ p: C(aL + 0.14, oF - 0.3, y1 - 0.84), r: 0.06, mat: 'glow' });   // N-42 / ref (470,545): GF lantern on LaSay's right pier
      { // N-F2 (fork owner photo, left of TRẠM MEN): GF awning at ~2.6 m and a white balustraded balcony at ~4.5 m on this bay
        const bA0 = aB + 0.15, bA1 = aE - 0.55, WH = [0.92, 0.91, 0.88];
        box(A.concrete, bA0, bA1, oF - 1.0, oF - 0.05, pav + 2.52, pav + 2.62, [0.9, 0.88, 0.82], 1);
        box(A.concrete, bA0, bA1, oF - 0.95, oF - 0.05, pav + 4.3, pav + 4.5, WH, 1);
        box(A.concrete, bA0, bA1, oF - 0.95, oF - 0.85, pav + 5.38, pav + 5.5, WH, 1);
        for (const aa of [bA0 + 0.06, bA1 - 0.06]) box(A.concrete, aa - 0.06, aa + 0.06, oF - 0.95, oF - 0.05, pav + 4.5, pav + 5.38, WH, 1);
        for (let aa = bA0 + 0.25; aa < bA1 - 0.15; aa += 0.22) box(A.concrete, aa - 0.035, aa + 0.035, oF - 0.93, oF - 0.87, pav + 4.5, pav + 5.38, WH, 1);
      }
      box(A.metal, aE - 0.3, aE - 0.2, oF - 0.5, oF - 0.25, y2 + 0.95, y2 + 1.0, [0.05, 0.05, 0.05]); this.glows.push({ p: C(aE - 0.25, oF - 0.5, y2 + 0.85), r: 0.08, mat: 'glow' });   // N-42: high wall lamp (ref 515,135)
      for (const [aw, yy] of [[(aB + aE - 0.5) / 2, yF + 0.6], [(aB + aE - 0.5) / 2, y1 + 1.0], [(aB + aE - 0.5) / 2, y2 + 0.9]]) { const w = Math.min(1.1, (aE - 0.5 - aB) * 0.4); box(A.glass, aw - w / 2, aw + w / 2, oF - 0.08, oF - 0.04, yy, yy + 1.6, [1, 1, 1]); box(A.wood, aw - w / 2 - 0.06, aw + w / 2 + 0.06, oF - 0.1, oF - 0.06, yy - 0.06, yy, [0.85, 0.82, 0.74], 1); }
      box(A.concrete, aB, aL - 0.12, oF - 0.3, oB, yb3, yb3 + 0.25, [0.7, 0.68, 0.62], 1);
    }
    this.types.lasay = 1; this.venueUsed.add('lasay');
  }
  _forkHouse(F) {
    const A = this.A, hf = this.hf, FH = FORK_HOUSE;
    const ex = [F.ux, 0, F.uz], ez = [F.vx, 0, F.vz], ey = [0, 1, 0];
    const C = (a, o, y) => [F.fx + F.ux * a + F.vx * o, y, F.fz + F.uz * a + F.vz * o];
    const a0 = F.a0, o0 = F.o0, W = F.W, D = F.D, gH = 3.3;
    // corner terrace (0.6 m) + plinth wall, tiled top, 4 steps toward the fork
    const ta0 = a0 - F.terr, ta1 = a0 + W + 0.3, to0 = o0 - 0.2, to1 = o0 + D + 0.3;
    let gmin = 1e9; for (const [a, o] of [[ta0, to0], [ta1, to0], [ta1, to1], [ta0, to1]]) { const p = C(a, o, 0); gmin = Math.min(gmin, hf.height(p[0], p[2])); }
    // NOBAR (r13, owner photo): ground floor + terrace at street level on the apex front, one low step (was a 0.6 m terrace on a plinth)
    let ga = 1e9; for (const o of [to0, (to0 + to1) / 2, to1]) { const p = C(ta0, o, 0); ga = Math.min(ga, this._gy(p[0], p[2])); }
    const T = FH.tramMen && Number.isFinite(ga) ? Math.min(F.T, ga + 0.15) : F.T, top = T + gH * 2;
    if (T !== F.T && F.b) { F.b.b = T; F.b.floor0 = T + (F.b.g || 0); F.b.top = F.b.floor0 + F.b.h + 1; }   // collision floor follows
    if (FH.tramMen) return this._tramMen(F, T);   // ARCH-TRAMMEN t1: own builder (structure from the owner photo + 2026 frames)
    A.stone.obox(C((ta0 + ta1) / 2, (to0 + to1) / 2, (gmin - 0.4 + T) / 2), ex, ey, ez, (ta1 - ta0) / 2, (T - gmin + 0.4) / 2, (to1 - to0) / 2, FH.tramMen ? [0.78, 0.74, 0.66] : [0.95, 0.92, 0.88], 0.9);
    const topQ = [C(ta0, to0, T + 0.005), C(ta1, to0, T + 0.005), C(ta1, to1, T + 0.005), C(ta0, to1, T + 0.005)];
    A.side.quad(topQ[0], topQ[1], topQ[2], topQ[3], topQ.map(p => [p[0] / 0.9, p[2] / 0.9]), [0.95, 0.78, 0.66], [0, 1, 0]);
    this.street._addTri(topQ[0], topQ[1], topQ[2]); this.street._addTri(topQ[0], topQ[2], topQ[3]);
    const nSt = FH.tramMen ? 1 : FH.steps, rh = (FH.tramMen ? 0.15 : FH.terrace) / nSt;   // NOBAR: one low step
    for (let k = 0; k < nSt; k++) {
      const yTop = T - (FH.tramMen ? 0.15 : FH.terrace) + rh * (k + 1), a = ta0 - (nSt - k) * 0.3 + 0.15;
      const sm = FH.tramMen ? (to0 + to1) / 2 : o0 + 1.6, sh = FH.tramMen ? (to1 - to0) / 2 : 1.0;   // NOBAR (r12): steps over the whole apex end, no parapet face
      const c = C(a, sm, (yTop + gmin - 0.3) / 2); A.stone.obox(c, ex, ey, ez, 0.15, (yTop - gmin + 0.3) / 2, sh, FH.tramMen ? [0.8, 0.76, 0.68] : [0.9, 0.9, 0.9], 1);
      const t0 = C(a - 0.15, sm - sh, yTop), t1 = C(a + 0.15, sm - sh, yTop), t2 = C(a + 0.15, sm + sh, yTop), t3 = C(a - 0.15, sm + sh, yTop);
      this.street._addTri(t0, t1, t2); this.street._addTri(t0, t2, t3);
    }
    // walls: render (own material; FORK_HOUSE.day/night: cream-sand stone-textured limewash since the Trạm Men re-fit,
    // Aug-Sep 2026, AREA_2026 §2.1; it was raspberry-pink as Nguyệt Vọng Lầu), openings
    const fa = this.A.fork, col = [1, 1, 1], TM = FH.tramMen; let apexE = null, frontE = null, midArcE = null, arcN = 0;
    let edges = [[[a0, o0], [a0 + W, o0]], [[a0 + W, o0], [a0 + W, o0 + D]], [[a0 + W, o0 + D], [a0, o0 + D]], [[a0, o0 + D], [a0, o0]]];
    // NOBAR (owner photo): the apex end is a ROUNDED bay over both floors (radius D/2), cut as 4 flat segments
    const RR = D / 2, NSEG = 5, arcPts = [];   // r11: 5 segments, fuller curve
    if (TM) { for (let k = 0; k <= NSEG; k++) { const t = Math.PI / 2 + Math.PI * k / NSEG; arcPts.push([a0 + RR + Math.cos(t) * RR, o0 + RR + Math.sin(t) * RR]); }   // from (a0+R, o0+D) round the apex to (a0+R, o0)
      edges = [[[a0 + RR, o0], [a0 + W, o0]], [[a0 + W, o0], [a0 + W, o0 + D]], [[a0 + W, o0 + D], [a0 + RR, o0 + D]]];
      for (let k = 0; k < NSEG; k++) edges.push([arcPts[k], arcPts[k + 1], 'arc']); }
    // r14 (ARCH-NOBAR): the photo reads as a full round DRUM. Openings stay on the 5 chords (deep reveals), but every horizontal
    // member (string course, balustrade, cornice, parapet) follows a fine 16-facet arc, and cream piers stand on the circle at the
    // chord joints, so the silhouette and every band read round. Radii = D/2 (M, scaled from the drum width 315 px at ~12.5 m).
    const NF = 16, arcFine = []; if (TM) for (let k = 0; k <= NF; k++) { const t = Math.PI / 2 + Math.PI * k / NF; arcFine.push([a0 + RR + Math.cos(t) * RR, o0 + RR + Math.sin(t) * RR]); }
    const cenD = C(a0 + RR, o0 + RR, 0);
    const fineE = (pts) => { const out = []; for (let k = 0; k + 1 < pts.length; k++) { const p = C(pts[k][0], pts[k][1], 0), q = C(pts[k + 1][0], pts[k + 1][1], 0), L = Math.hypot(q[0] - p[0], q[2] - p[2]), dx = (q[0] - p[0]) / L, dz = (q[2] - p[2]) / L;
      let nx = dz, nz = -dx; if (nx * ((p[0] + q[0]) / 2 - cenD[0]) + nz * ((p[2] + q[2]) / 2 - cenD[2]) < 0) { nx = -nx; nz = -nz; } out.push({ ax: p[0], az: p[2], bx: q[0], bz: q[2], L, dx, dz, nx, nz }); } return out; };
    for (const [[pa, po], [qa, qo], tag] of edges) {
      const p = C(pa, po, 0), q = C(qa, qo, 0), L = Math.hypot(q[0] - p[0], q[2] - p[2]), dx = (q[0] - p[0]) / L, dz = (q[2] - p[2]) / L;
      let nx = dz, nz = -dx; const mid = C((pa + qa) / 2, (po + qo) / 2, 0), cen = C(a0 + W / 2, o0 + D / 2, 0); if (nx * (mid[0] - cen[0]) + nz * (mid[2] - cen[2]) < 0) { nx = -nx; nz = -nz; }
      const e = { ax: p[0], az: p[2], bx: q[0], bz: q[2], L, dx, dz, nx, nz };
      const front = Math.abs(po - qo) < 0.01 && po === o0, apexEnd = tag === 'arc' || (Math.abs(pa - qa) < 0.01 && pa === a0);
      if (apexEnd && !apexE) apexE = e; if (front) frontE = e; if (tag === 'arc') { arcN++; if (arcN === 3) midArcE = e; }
      for (let f = 0; f < 2; f++) {
        const y0 = T + f * gH, y1 = y0 + gH, nb = tag === 'arc' ? 1 : Math.max(1, Math.round(L / 3)), w = L / nb;
        for (let k = 0; k < nb; k++) {
          const u0 = k * w, u1 = u0 + w, uc = (u0 + u1) / 2;
          let op = null;
          // NOBAR (OWNER_fork_house_now_night.webp): GF one big round-arched lit doorway + timber box windows; upper floor tall
          // round-arched recesses, each with a projecting dark-timber glazed box under a small pent roof. Sizes INFERRED.
          if (TM && front && f === 0 && k === 0) op = { bigArch: true, W: 1.9, H: 3.1, sill: 0 };
          else if (TM && (front || apexEnd || f === 1)) op = f === 0 ? { box: true, W: 1.7, H: 1.5, sill: 0.7 } : { box: true, W: 1.4, H: 1.5, sill: 0.6, recess: true };
          else if (front && f === 0 && k === 0) op = { mod: 'door_wood', W: 1.4, H: 2.5, sill: 0, door: true, tint: FH.door };
          else if (front || apexEnd || f === 1) op = { mod: 'win_old', W: 1.1, H: 1.45, sill: f === 0 ? 0.9 : 0.8, tint: [0.45, 0.3, 0.16] };
          if (apexEnd && f === 1 && !TM) op = null;   // the lattice bay covers the apex end of the upper floor (Nguyệt Vọng Lầu)
          if (TM && f === 1 && op && op.box) { op.W = Math.min(2.2, w - 0.45); op.sill = 0.3; op.H = gH - 0.3 - op.W / 2 * 0.95 - 0.12; }   // r12: wide round-arched opening, arch top at the cornice   // r11: tall arches, tops near the cornice   // tall arched recess per bay / arc segment
          if (!op) { this._rect(fa, e, u0, u1, y0, y1, 0, col, 2); continue; }
          const ou0 = uc - op.W / 2, ou1 = uc + op.W / 2, oy0 = y0 + op.sill, oy1 = oy0 + op.H;
          this._rect(fa, e, u0, ou0, y0, y1, 0, col, 2); this._rect(fa, e, ou1, u1, y0, y1, 0, col, 2); if (oy0 > y0) this._rect(fa, e, ou0, ou1, y0, oy0, 0, col, 2); this._rect(fa, e, ou0, ou1, oy1, y1, 0, col, 2);
          if (op.bigArch) {   // round-headed doorway on the lit bar room: rectangle cut, cream spandrels fill the top corners
            const r = op.W / 2, ys = oy1 - r, ez2 = [e.nx, 0, e.nz];
            for (let q2 = 0; q2 < 8; q2++) { const t0 = Math.PI * q2 / 8, t1 = Math.PI * (q2 + 1) / 8, c0 = this._P(e, q2 < 4 ? ou1 : ou0, oy1, 0.004);
              fa.tri(this._P(e, uc + Math.cos(t0) * r, ys + Math.sin(t0) * r, 0.004), c0, this._P(e, uc + Math.cos(t1) * r, ys + Math.sin(t1) * r, 0.004), [[0, 0], [1, 0], [1, 1]], col, ez2);
              if (q2 === 3) fa.tri(this._P(e, uc + Math.cos(t1) * r, ys + Math.sin(t1) * r, 0.004), c0, this._P(e, ou0, oy1, 0.004), [[0, 0], [1, 0], [1, 1]], col, ez2); }
            for (let q2 = 0; q2 <= 10; q2++) { const t = Math.PI * q2 / 10; A.fork.obox(this._P(e, uc + Math.cos(t) * (r + 0.08), ys + Math.sin(t) * (r + 0.08), 0.03), [e.dx, 0, e.dz], ey, ez2, 0.1, 0.07, 0.04, [0.86, 0.8, 0.68], 1); }   // moulded arch ring
            const Dr = 2.2; this._rect(A.forkRoom, e, ou0, ou1, oy0, oy1, -Dr, [1, 1, 1], 1);   // warm orange-lit bar room behind (bay glow material)
            for (const [u, s2] of [[ou0, 1], [ou1, -1]]) A.wood.quad(this._P(e, u, oy0, 0), this._P(e, u, oy0, -Dr), this._P(e, u, oy1, -Dr), this._P(e, u, oy1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.32, 0.18], [e.dx * s2, 0, e.dz * s2]);
            A.wood.quad(this._P(e, ou0, oy1, 0), this._P(e, ou1, oy1, 0), this._P(e, ou1, oy1, -Dr), this._P(e, ou0, oy1, -Dr), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.45, 0.28, 0.15], [0, -1, 0]);
            this.glows.push({ p: this._P(e, uc, oy1 - 0.7, -0.6), r: 0.16, mat: 'glow' });
            continue;
          }
          if (op.recess) {   // round-arched recess above the box (shadowed cream half disc)
            const r = op.W / 2 + 0.02, ys = oy1; for (let q2 = 0; q2 < 8; q2++) { const t0 = Math.PI * q2 / 8, t1 = Math.PI * (q2 + 1) / 8; A.forkRoom.tri(this._P(e, uc, ys, 0.006), this._P(e, uc + Math.cos(t0) * r, ys + Math.sin(t0) * r, 0.006), this._P(e, uc + Math.cos(t1) * r, ys + Math.sin(t1) * r, 0.006), [[0, 0], [1, 0], [1, 1]], [1, 1, 1], [e.nx, 0, e.nz]); }   // r11: lit arched fanlight (warm room glow up to the arch top)
            for (let q2 = 0; q2 <= 12; q2++) { const t = Math.PI * q2 / 12; A.fork.obox(this._P(e, uc + Math.cos(t) * r, ys + Math.sin(t) * r, 0.04), [-Math.sin(t) * e.dx, Math.cos(t), -Math.sin(t) * e.dz], [Math.cos(t) * e.dx, Math.sin(t), Math.cos(t) * e.dz], [e.nx, 0, e.nz], 0.08, 0.07, 0.05, [0.95, 0.9, 0.8], 1); }   // r14: cream semicircular arch moulding (critic: no dark dentils)   // r12: dark timber arch frame round the lit fanlight
          }
          if (op.box) {   // Trạm Men: projecting timber-framed glazed box window (lit dining room) with a small tile pent roof
            const ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz], bo = 0.45, bm = (oy0 + oy1) / 2;
            if (!TM) this._interior(e, ou0, ou1, oy0, oy1, -0.2, 4242 + 99);
            A.wood.obox(this._P(e, uc, oy0 - 0.06, bo / 2), ex2, ey, ez2, op.W / 2 + 0.08, 0.06, bo / 2, [0.5, 0.34, 0.2], 1);
            A.wood.obox(this._P(e, uc, oy1 + 0.06, bo / 2), ex2, ey, ez2, op.W / 2 + 0.08, 0.06, bo / 2, [0.5, 0.34, 0.2], 1);
            for (const s2 of [-1, -1 / 3, 1 / 3, 1]) A.wood.obox(this._P(e, uc + s2 * op.W / 2, bm, bo), ex2, ey, ez2, 0.04, op.H / 2, 0.04, [0.5, 0.34, 0.2], 1);
            for (const s2 of [-1, 1]) A.wood.obox(this._P(e, uc + s2 * op.W / 2, bm, bo / 2), ex2, ey, ez2, 0.04, op.H / 2, bo / 2, [0.5, 0.34, 0.2], 1);
            if (TM) { this._rect(A.forkRoom, e, ou0, ou1, oy0, oy1, -0.5, [1, 1, 1], 1);   // r14: bright amber room (photo: warm amber interiors, brightest surface)
              for (const s3 of [-1, 1]) A.wood.quad(this._P(e, uc + s3 * op.W / 2, oy0, 0), this._P(e, uc + s3 * op.W / 2, oy0, -0.5), this._P(e, uc + s3 * op.W / 2, oy1, -0.5), this._P(e, uc + s3 * op.W / 2, oy1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.62, 0.42, 0.24], [-e.dx * s3, 0, -e.dz * s3]);
 A.glass.quad(this._P(e, ou0 + 0.05, oy0, bo - 0.02), this._P(e, ou1 - 0.05, oy0, bo - 0.02), this._P(e, ou1 - 0.05, oy1, bo - 0.02), this._P(e, ou0 + 0.05, oy1, bo - 0.02), [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1], ez2); this.glows.push({ p: this._P(e, uc, oy1 - 0.25, -0.4), r: 0.12, mat: 'glow' }); }   // warm room seen through the glass (owner photo), one pendant
            else this._rect(A.amber, e, ou0 + 0.05, ou1 - 0.05, oy0, oy1, bo - 0.02, [1, 1, 1], 1);   // warm lit glazing
            if (!op.recess) A.tile.obox(this._P(e, uc, oy1 + 0.22, bo / 2 + 0.1), ex2, ey, ez2, op.W / 2 + 0.25, 0.05, bo / 2 + 0.2, [0.85, 0.45, 0.3], 1);   // pent roof (GF boxes only; r12)
            continue;
          }
          this.pl.add(op.mod, this._P(e, uc, oy0, 0), [e.dx, 0, e.dz], [e.nx, 0, e.nz], [op.W / (op.door ? 1.3 : 1.0), op.H / (op.door ? 2.5 : 1.35), 1], op.tint);
          if (!op.door) this._interior(e, ou0, ou1, oy0, oy1, -0.2, 4242 + f * 31 + k * 7);
          if (op.arch) for (let q2 = 0; q2 < 6; q2++) { const t0 = Math.PI * q2 / 6, t1 = Math.PI * (q2 + 1) / 6, r = op.W / 2; A.wood.tri(this._P(e, uc, oy1, 0.03), this._P(e, uc + Math.cos(t0) * r, oy1 + Math.sin(t0) * r * 0.8, 0.03), this._P(e, uc + Math.cos(t1) * r, oy1 + Math.sin(t1) * r * 0.8, 0.03), [[0, 0], [1, 0], [1, 1]], [0.3, 0.2, 0.12], [e.nx, 0, e.nz]); }
          if (op.door) { // arched head: half-disc of the door colour above the door, scalloped tile canopy on brackets, gold pub board above
            for (let q2 = 0; q2 < 6; q2++) { const t0 = Math.PI * q2 / 6, t1 = Math.PI * (q2 + 1) / 6, r = op.W / 2; A.wood.tri(this._P(e, uc, oy1, 0.03), this._P(e, uc + Math.cos(t0) * r, oy1 + Math.sin(t0) * r * 0.7, 0.03), this._P(e, uc + Math.cos(t1) * r, oy1 + Math.sin(t1) * r * 0.7, 0.03), [[0, 0], [1, 0], [1, 1]], FH.door, [e.nx, 0, e.nz]); }
            A.tile.obox(this._P(e, uc, y1 - 0.35, 0.45), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 1.3, 0.06, 0.45, [0.9, 0.5, 0.35], 1);
            for (let s2 = -3; s2 <= 3; s2++) A.tile.obox(this._P(e, uc + s2 * 0.37, y1 - 0.42, 0.88), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.17, 0.05, 0.05, [0.85, 0.45, 0.3], 1);
            for (const s2 of [-1.1, 1.1]) A.wood.obox(this._P(e, uc + s2, y1 - 0.55, 0.25), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.05, 0.18, 0.25, [0.35, 0.22, 0.12], 1);
            if (FH.pub) this.signs.push({ e, u: uc + 0.4, y: y1 + 0.05, w: 2.4, h: 0.9, entry: this._signEntry({ name: FH.pub.name, sub: FH.pub.sub, bg: '#0c0c0c', fg: '#d8b25a', style: 'gold' }), style: 'gold' });
            // white paper-globe lanterns on timber posts either side of the steps (2026 state; red in 2022)
            for (const s2 of [-1, 1]) { const pp = this._P(e, uc + s2 * 1.3, T, 0.9); A.wood.obox([pp[0], T + 0.9, pp[2]], [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.05, 0.9, 0.05, [0.35, 0.22, 0.12], 1); this.glows.push({ p: [pp[0], T + 1.95, pp[2]], r: 0.24, mat: 'glow' }); }
          }
        }
        if (f === 0 && tag !== 'arc') this._bandSpan(A.fork, e, 0, L, y1 - 0.1, 0.2, 0.08, [0.92, 0.88, 0.8], 0.08);
        if (TM && f === 0 && front) {   // balustrade band between the floors (owner photo): rails + turned balusters, cream
          const yb = y1 + 0.1, yr = y1 + 0.75, ex2 = [e.dx, 0, e.dz], ez2 = [e.nx, 0, e.nz], bc = [0.9, 0.85, 0.74];
          A.fork.obox(this._P(e, L / 2, yr + 0.05, 0.16), ex2, ey, ez2, L / 2, 0.06, 0.16, bc, 1); A.fork.obox(this._P(e, L / 2, yb, 0.14), ex2, ey, ez2, L / 2, 0.06, 0.14, bc, 1);
          for (let u = 0.15; u < L - 0.1; u += 0.22) A.fork.obox(this._P(e, u, (yb + yr) / 2, 0.16), ex2, ey, ez2, 0.045, (yr - yb) / 2, 0.045, bc.map(v => v * 0.97), 1);
        }
      }
      // painted white blossom branches across the lower walls (Nguyệt Vọng Lầu only; gone with the 2026 re-fit)
      if (!TM && (front || apexEnd)) for (let u = 0.3; u < L - 1.6; u += 2.6) this.murals.push({ e, u0: u, u1: u + 1.8, y0: T + 0.15, y1: T + 1.95, o: 0.02, id: 4 + Math.floor(u) % 4 });
    }
    if (TM) {   // r14: round members over the drum + piers on the circle at the chord joints
      const FE = fineE(arcFine), ex2 = e => [e.dx, 0, e.dz], ez2 = e => [e.nx, 0, e.nz], bc = [0.9, 0.85, 0.74], y1 = T + gH;
      for (const e of FE) {
        this._bandSpan(A.fork, e, 0, e.L, y1 - 0.1, 0.2, 0.3, [0.92, 0.88, 0.8], 0.03);   // string course / balcony slab edge (projects 0.3)
        const yb = y1 + 0.1, yr = y1 + 0.85;   // balustrade band (owner photo: deep cream band of balusters between the floors)
        A.fork.obox(this._P(e, e.L / 2, yr + 0.06, 0.3), ex2(e), ey, ez2(e), e.L / 2 + 0.03, 0.08, 0.2, bc, 1);
        A.fork.obox(this._P(e, e.L / 2, yb + 0.04, 0.3), ex2(e), ey, ez2(e), e.L / 2 + 0.03, 0.06, 0.18, bc, 1);
        A.fork.obox(this._P(e, e.L / 2, (yb + yr) / 2, 0.2), ex2(e), ey, ez2(e), e.L / 2 + 0.03, (yr - yb) / 2, 0.04, bc.map(v => v * 0.92), 1);   // r14c: solid cream band behind the balusters (critic 1)
        for (let u = 0.12; u < e.L - 0.05; u += 0.24) A.fork.obox(this._P(e, u, (yb + yr) / 2 + 0.02, 0.3), ex2(e), ey, ez2(e), 0.05, (yr - yb) / 2 - 0.02, 0.05, bc.map(v => v * 0.96), 1);
      }
      for (let k = 1; k < NSEG; k++) {   // piers: cream, 0.6 m wide, flush with the circle (chord mid-points sit ~0.2 m inside it)
        const [a, o] = arcPts[k], t = Math.PI / 2 + Math.PI * k / NSEG, rx = Math.cos(t) * F.ux + Math.sin(t) * F.vx, rz = Math.cos(t) * F.uz + Math.sin(t) * F.vz, q = C(a, o, 0);
        const ez3 = [rx, 0, rz], ex3 = [-rz, 0, rx];
        for (let f = 0; f < 2; f++) A.fork.obox([q[0] - rx * 0.05, T + f * gH + gH / 2, q[2] - rz * 0.05], ex3, ey, ez3, 0.32, gH / 2 - (f ? 0 : 0.1), 0.18, [0.93, 0.88, 0.78], 1);
      }
    }
    // steep main gable (~50°) in red-brown tile, long axis along TCĐ
    const st = { shutter: [0.35, 0.22, 0.12], wallMat: 'fork', wall: [1, 1, 1], R: rng(42) };
    const c = C(a0 + W / 2, o0 + D / 2, top);
    if (TM) {   // NOBAR (owner photo): low roof hidden behind a moulded cornice + parapet; flat cornice line all round
      const ring = [[a0 + RR, o0], [a0 + W, o0], [a0 + W, o0 + D], [a0 + RR, o0 + D], ...arcFine.slice(1, -1)].map(([a, o]) => C(a, o, top));   // r14: fine arc
      const pts2 = ring.map(p => new THREE.Vector2(p[0], p[2]));
      for (const t of THREE.ShapeUtils.triangulateShape(pts2, [])) { const q = t.map(i => [ring[i][0], top + 0.4, ring[i][2]]); A.concrete.tri(q[0], q[1], q[2], [[0, 0], [1, 0], [0, 1]], [0.45, 0.44, 0.42], [0, 1, 0]); }
      for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], L2 = Math.hypot(q[0] - p[0], q[2] - p[2]); if (L2 < 0.05) continue;
        const dx = (q[0] - p[0]) / L2, dz = (q[2] - p[2]) / L2; let nx = dz, nz = -dx; const mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2; if (nx * (mx - c[0]) + nz * (mz - c[2]) < 0) { nx = -nx; nz = -nz; }
        const e2 = { ax: p[0], az: p[2], bx: q[0], bz: q[2], L: L2, dx, dz, nx, nz }, x2 = [dx, 0, dz], z2 = [nx, 0, nz], cr = [0.9, 0.86, 0.76];
        A.fork.obox(this._P(e2, L2 / 2, top + 0.12, 0.12), x2, ey, z2, L2 / 2 + 0.12, 0.12, 0.2, cr, 1);    // cornice
        A.fork.obox(this._P(e2, L2 / 2, top - 0.1, 0.06), x2, ey, z2, L2 / 2 + 0.06, 0.1, 0.14, cr.map(v => v * 0.95), 1);   // r14: heavy cornice, second (bed) moulding
        this._rect(fa, e2, 0, L2, top + 0.24, top + 0.85, 0, col, 2);                                           // parapet
        A.fork.obox(this._P(e2, L2 / 2, top + 0.9, 0.04), x2, ey, z2, L2 / 2 + 0.06, 0.05, 0.12, cr, 1); }   // coping
    } else {
      this._gable(c, ex, ez, W / 2 + 0.5, D / 2 + 0.5, top, 1.15, st, null);
      for (let a = -W / 2 - 0.4; a < W / 2 + 0.4; a += 0.6) A.wood.obox(C(a0 + W / 2 + a, o0 - 0.35, top - 0.12), ex, ey, ez, 0.04, 0.05, 0.35, [0.3, 0.2, 0.12], 1);   // rafter ends
    }
    // 5-sided bay at the apex end of the upper floor, small hip roof, amber glow at night. Nguyệt Vọng Lầu: ochre timber
    // lattice. Trạm Men (2026): cream bands, round-arched openings with dark timber casements, red paper lanterns inside.
    const bc = C(a0 - 0.05, o0 + 2.2, 0), bw = 3.5, bd = 1.3, yb0 = T + gH + 0.1, yb1 = T + 2 * gH - 0.2;
    const pts = []; for (let k = 0; k <= 4; k++) { const th = -Math.PI / 2 + Math.PI * k / 4; pts.push([bc[0] - F.ux * Math.cos(th) * bd + F.vx * Math.sin(th) * bw / 2, bc[2] - F.uz * Math.cos(th) * bd + F.vz * Math.sin(th) * bw / 2]); }
    for (let k = 0; k < (TM ? 0 : 4); k++) {   // NOBAR: the rounded corner replaces the bay
      const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      let nx = dz, nz = -dx; if (nx * ((x0 + x1) / 2 - bc[0]) + nz * ((z0 + z1) / 2 - bc[2]) < 0) { nx = -nx; nz = -nz; }
      const e = { ax: x0, az: z0, bx: x1, bz: z1, L, dx, dz, nx, nz };
      if (TM) {
        this._rect(fa, e, 0, L, yb0, yb0 + 0.9, 0, [1, 1, 1], 2); this._rect(fa, e, 0, L, yb1 - 0.35, yb1, 0, [1, 1, 1], 2);
        this._band(A.concrete, e, yb0 + 0.86, 0.1, 0.06, [0.88, 0.84, 0.74]);   // moulded band / parapet line
        const ya = yb0 + 0.9, yt = yb1 - 0.35, r = (L - 0.3) / 2, ys = yt - r * 0.8;
        this._rect(A.amber, e, 0.15, L - 0.15, ya, yt, -0.04, [1, 1, 1], 1);
        for (let q2 = 0; q2 < 6; q2++) {   // cream spandrels above the semicircular arch head
          const t0 = Math.PI * q2 / 6, t1 = Math.PI * (q2 + 1) / 6, cx = L / 2;
          const p0 = this._P(e, cx + Math.cos(t0) * r, ys + Math.sin(t0) * r * 0.8, 0.005), p1 = this._P(e, cx + Math.cos(t1) * r, ys + Math.sin(t1) * r * 0.8, 0.005);
          const c0 = this._P(e, q2 < 3 ? L - 0.15 : 0.15, yt, 0.005);
          fa.tri(p0, c0, p1, [[0, 0], [1, 0], [1, 1]], [1, 1, 1], [e.nx, 0, e.nz]);
          if (q2 === 2) fa.tri(p1, c0, this._P(e, 0.15, yt, 0.005), [[0, 0], [1, 0], [1, 1]], [1, 1, 1], [e.nx, 0, e.nz]);
        }
        for (const uu of [0.15, L - 0.15]) A.wood.obox(this._P(e, uu, (ya + ys) / 2, 0.03), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.05, (ys - ya) / 2, 0.04, [0.3, 0.2, 0.12], 1);
        A.wood.obox(this._P(e, L / 2, (ya + ys) / 2, 0.02), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.03, (ys - ya) / 2, 0.03, [0.3, 0.2, 0.12], 1);   // casement meeting stile
        A.wood.obox(this._P(e, L / 2, ya + 0.04, 0.03), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], L / 2 - 0.1, 0.04, 0.04, [0.3, 0.2, 0.12], 1);
        this.glows.push({ p: this._P(e, L / 2, ys - 0.15, -0.5), r: 0.16, mat: 'red' });   // red paper lantern inside
        A.wood.quad([x0, yb0, z0], [x1, yb0, z1], [bc[0], yb0, bc[2]], [bc[0], yb0, bc[2]], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]], [0.85, 0.8, 0.7], [0, -1, 0]);
        A.tile.tri([x0 + nx * 0.25, yb1, z0 + nz * 0.25], [x1 + nx * 0.25, yb1, z1 + nz * 0.25], [bc[0], yb1 + 0.9, bc[2]], [[0, 0], [1, 0], [0.5, 0.8]], [1, 1, 1], [0, 1, 0]);
        continue;
      }
      this._rect(A.wood, e, 0, L, yb0, yb0 + 0.9, 0, FH.lattice, 1); this._rect(A.wood, e, 0, L, yb1 - 0.35, yb1, 0, FH.lattice, 1);
      this._rect(A.amber, e, 0.1, L - 0.1, yb0 + 0.9, yb1 - 0.35, -0.03, [1, 1, 1], 1);
      for (let q = 0; q <= 3; q++) A.wood.obox(this._P(e, 0.1 + (L - 0.2) * q / 3, (yb0 + yb1) / 2 + 0.3, 0.03), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], 0.03, (yb1 - yb0 - 1.25) / 2, 0.03, FH.lattice, 1);
      for (let q = 1; q <= 3; q++) A.wood.obox(this._P(e, L / 2, yb0 + 0.9 + (yb1 - yb0 - 1.25) * q / 4, 0.03), [e.dx, 0, e.dz], ey, [e.nx, 0, e.nz], L / 2 - 0.1, 0.025, 0.03, FH.lattice, 1);
      A.wood.quad([x0, yb0, z0], [x1, yb0, z1], [bc[0], yb0, bc[2]], [bc[0], yb0, bc[2]], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]], FH.lattice, [0, -1, 0]);
      // little hip roof facet
      A.tile.tri([x0 + nx * 0.25, yb1, z0 + nz * 0.25], [x1 + nx * 0.25, yb1, z1 + nz * 0.25], [bc[0], yb1 + 0.9, bc[2]], [[0, 0], [1, 0], [0.5, 0.8]], [1, 1, 1], [0, 1, 0]);
    }
    // name band under the bay + house plate "42" on a post at the apex
    const be = { ax: pts[0][0], az: pts[0][1], bx: pts[4][0], bz: pts[4][1] }; be.L = Math.hypot(be.bx - be.ax, be.bz - be.az); be.dx = (be.bx - be.ax) / be.L; be.dz = (be.bz - be.az) / be.L; be.nx = -F.ux; be.nz = -F.uz;
    if (be.dz * be.nx - be.dx * be.nz < 0) { /* keep normal toward the fork */ }
    if (!TM) this.signs.push({ e: be, u: be.L / 2, y: yb0 - 0.55, w: 3.0, h: 0.42, entry: this._signEntry({ name: FH.name, sub: '', bg: '#e8d6a0', fg: '#4a2a14', style: 'board' }), style: 'lightbox', o: 1.38 });
    else {   // Trạm Men signage, TEXT ONLY (the round emblem is a logo and is not reproduced): warm letters high on the apex
      // gable, a vertical white neon line on the TCĐ face, a dark blade sign and a small menu lightbox by the steps
      if (midArcE && TM.gable) this.signs.push({ e: midArcE, u: midArcE.L / 2, y: top + 0.28, w: 2.5, h: 0.62, entry: this._signEntry({ name: TM.name, sub: TM.sub, bg: TM.bg, fg: TM.fg, style: 'gold', font: '$px "Times New Roman", serif', weight: '700', tracking: 4 }), style: 'gold', o: 0.4 });   // r14: TRẠM MEN on the parapet over the drum (text only; serif caps INFERRED)
      if (frontE) {
        if (TM.neon) this.signs.push({ e: frontE, u: 2.6, y: T + gH + 0.2, w: 0.32, h: 2.4, entry: this._signEntry({ name: TM.neon, sub: '', bg: TM.bg, fg: '#ffffff', style: 'neon' }), style: 'neon', blade: true });
        if (TM.blade) this.signs.push({ e: frontE, u: frontE.L - 0.5, y: T + gH + 0.4, w: 0.45, h: 1.8, entry: this._signEntry({ name: TM.blade, sub: '', bg: '#1a1410', fg: '#f3e6c8', style: 'lightbox' }), style: 'lightbox', blade: true });
        if (TM.board) this.signs.push({ e: frontE, u: 1.5, y: T + gH - 0.15, w: 1.9, h: 0.38, entry: this._signEntry({ name: TM.name, sub: TM.sub, bg: TM.bg, fg: TM.fg, style: 'gold' }), style: 'gold', o: 0.05 });   // small name board over the arched door (text only, INFERRED)
        for (const u of [0.4, frontE.L - 0.4]) this.glows.push({ p: this._P(frontE, u, T + 2 * gH - 0.6, 0.2), r: 0.13, mat: 'glow' });   // warm wall lamps (owner photo)
        for (let k = 1; k < NSEG; k++) { const [a, o] = arcPts[k], q = C(a + (a - a0 - RR) * 0.06, o + (o - o0 - RR) * 0.06, T + gH - 0.45); this.glows.push({ p: q, r: 0.11, mat: 'glow' }); }   // r11: lamps on the curve piers
        // dark-timber terrace tables + chairs along the front (owner photo, left face); 4 sets, positions INFERRED
        if (TM.terrace && !TM.props) for (let i = 0; i < 6; i++) {   // r11: crowded terrace wrapping the apex (street level, in front of the curve)
          const t = Math.PI / 2 + Math.PI * (i + 0.5) / 6, q = C(a0 + RR + Math.cos(t) * (RR + F.terr + 1.6), o0 + RR + Math.sin(t) * (RR + 1.6), 0), gy = this._gy(q[0], q[2]), ex2 = [-Math.sin(t) * F.ux + Math.cos(t) * F.vx, 0, -Math.sin(t) * F.uz + Math.cos(t) * F.vz], ez2 = [Math.cos(t) * F.ux + Math.sin(t) * F.vx, 0, Math.cos(t) * F.uz + Math.sin(t) * F.vz];
          this.pl.add('table_low', [q[0], gy, q[2]], ex2, ez2, [1, 1.35, 1], [0.55, 0.33, 0.16]); this.glows.push({ p: [q[0], gy + 0.62, q[2]], r: 0.06, mat: 'glow' });   // warm wood + table candle (r12)
          for (const sd of [-0.55, 0.55]) this.pl.add('stool', [q[0] + ex2[0] * sd, gy, q[2] + ex2[2] * sd], ex2, ez2, [1, 1.1, 1], [0.5, 0.3, 0.15]); }
        if (TM.terrace && !TM.props) for (let i = 0; i < 4; i++) { const u = 1.2 + (frontE.L - 2.4) * i / 3, q = this._P(frontE, u, 0, 1.3), gy = this._gy(q[0], q[2]), ex2 = [frontE.dx, 0, frontE.dz], ez2 = [frontE.nx, 0, frontE.nz];
          this.pl.add('table_low', [q[0], gy, q[2]], ex2, ez2, [1, 1.35, 1], [0.55, 0.33, 0.16]); this.glows.push({ p: [q[0], gy + 0.62, q[2]], r: 0.06, mat: 'glow' });
          for (const sd of [-0.6, 0.6]) { const c2 = this._P(frontE, u + sd, 0, 1.3); this.pl.add('stool', [c2[0], this._gy(c2[0], c2[2]), c2[2]], ex2, ez2, [1, 1.1, 1], [0.5, 0.3, 0.15]); } }
        if (TM.menu && !TM.props) for (const om of [to1 + 0.4, to1 + 1.2]) {   // 2 lit standing menu boards by the steps on the right (owner photo shows one; positions INFERRED)
          const mp = C(ta0 - 0.6, om, 0), my = this._gy(mp[0], mp[2]), me = { ax: mp[0], az: mp[2], bx: mp[0] + F.vx, bz: mp[2] + F.vz, L: 1, dx: F.vx, dz: F.vz, nx: -F.ux, nz: -F.uz };
          A.wood.obox([mp[0], my + 0.55, mp[2]], [F.vx, 0, F.vz], ey, [-F.ux, 0, -F.uz], 0.32, 0.55, 0.04, [0.12, 0.09, 0.07], 1);
          this.signs.push({ e: me, u: 0, y: my + 0.2, w: 0.56, h: 0.8, entry: this._signEntry({ name: TM.menu, sub: TM.hoursText, bg: '#1a1410', fg: '#f3e6c8', style: 'board' }), style: 'lightbox', o: 0.05 }); }
        if (TM.menu && !TM.props) this.signs.push({ e: frontE, u: 3.6, y: T + 0.9, w: 0.6, h: 0.8, entry: this._signEntry({ name: TM.menu, sub: TM.hoursText, bg: '#1a1410', fg: '#f3e6c8', style: 'board' }), style: 'lightbox', o: 0.04 });
      }
    }
    if (TM && TM.props) {   // r14: terrace tables/chairs, menus, umbrellas, planters, no-parking post from nobarProps.js (ARCH-NOBAR-PROPS)
      try { this.group.add(buildNobarProps({ F, T, R: RR, groundY: (x, z) => this._gy(x, z), night: () => this.atmo.uNight.value, xmas: _QP.get('xmas') === '1' })); } catch (e) { console.warn('nobarProps failed', e); }
      this.types.forkHouse = 1; this.venueUsed.add('fork_house'); return;
    }
    const pp = C(ta0 - 1.0, to0 + 0.2, 0), gy = this._gy(pp[0], pp[2]);
    A.concrete.obox([pp[0], gy + 1.1, pp[2]], ex, ey, ez, 0.04, 1.1, 0.04, TM && TM.noParking ? [0.55, 0.55, 0.56] : [0.8, 0.15, 0.12], 1);
    const pe = { ax: pp[0], az: pp[2], bx: pp[0] + F.vx, bz: pp[2] + F.vz, L: 1, dx: F.vx, dz: F.vz, nx: -F.uz * 0 - F.ux, nz: -F.uz };
    if (TM && TM.noParking) {   // round no-parking sign at the apex (owner photo): blue disc, red ring and slash
      const nz2 = [-F.ux, 0, -F.uz], cy = gy + 2.05, cc = [pp[0] + nz2[0] * 0.06, cy, pp[2] + nz2[2] * 0.06], rr = 0.3, tv = (t, r) => [cc[0] + F.vx * Math.cos(t) * r, cy + Math.sin(t) * r, cc[2] + F.vz * Math.cos(t) * r];
      for (let q2 = 0; q2 < 16; q2++) { const t0 = Math.PI * 2 * q2 / 16, t1 = Math.PI * 2 * (q2 + 1) / 16; A.concrete.tri(cc, tv(t0, rr * 0.8), tv(t1, rr * 0.8), [[0, 0], [1, 0], [1, 1]], [0.1, 0.25, 0.7], nz2); A.concrete.tri(tv(t0, rr * 0.8), tv(t0, rr), tv(t1, rr), [[0, 0], [1, 0], [1, 1]], [0.8, 0.1, 0.08], nz2); A.concrete.tri(tv(t0, rr * 0.8), tv(t1, rr), tv(t1, rr * 0.8), [[0, 0], [1, 0], [1, 1]], [0.8, 0.1, 0.08], nz2); }
      const sd = [F.vx * Math.cos(Math.PI / 4), Math.sin(Math.PI / 4), F.vz * Math.cos(Math.PI / 4)], up = [-F.vx * Math.sin(Math.PI / 4), Math.cos(Math.PI / 4), -F.vz * Math.sin(Math.PI / 4)];
      A.concrete.obox([cc[0] + nz2[0] * 0.01, cy, cc[2] + nz2[2] * 0.01], sd, up, nz2, rr * 0.82, 0.035, 0.005, [0.8, 0.1, 0.08], 1);
    } else this.signs.push({ e: pe, u: 0, y: gy + 1.9, w: 0.32, h: 0.22, entry: this._signEntry({ name: FH.plate, sub: '', bg: '#1d4f91', fg: '#ffffff', style: 'lightbox' }), style: 'lightbox', o: 0.06 });
    try { this._lasay(F, T); } catch (e) { console.warn('lasay failed', e); }
    this.types.forkHouse = 1; this.venueUsed.add('fork_house');
  }

  // ---------------------------------------------------------------- inferred frontage infill
  // OSM footprints leave most of this frontage empty (NOTES §2: 17 footprints within 14 m of the centreline). Gaps
  // along road frontages inside the zone are filled with generic plots so the street reads as a street. These are
  // NOT surveyed: flagged inferred:true / s:'inferred', listed in GEO_ACCURACY.md, disabled with ?infill=0.
  // Storey mix 2/3/4/5 = 35/30/25/10 %, ~30 % two-storey colonials (hip tile, shutters, rubble plinth) toward the
  // fork and the lower leg, 4-5 storey mini-hotels toward the crest and the steep section (NOTES §9 items 6, 12).
  _infill(real) {
    this.lots = [];
    if (new URLSearchParams(location.search).get('infill') === '0') return [];
    const out = [], R = rng(4242), zb = this.zoneBB;
    const allFp = [];
    for (const [, c] of this.buildings.cells) for (const b of c.list) if (b.p && b.p.length >= 6) {
      const xs = b.xs || b.p; let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
      for (let i = 0; i < xs.length; i += 2) { mnx = Math.min(mnx, xs[i]); mxx = Math.max(mxx, xs[i]); mnz = Math.min(mnz, xs[i + 1]); mxz = Math.max(mxz, xs[i + 1]); }
      if (mxx < zb[0] - 30 || mnx > zb[2] + 30 || mxz < zb[1] - 30 || mnz > zb[3] + 30) continue;
      allFp.push({ xs, bb: [mnx - 0.8, mnz - 0.8, mxx + 0.8, mxz + 0.8] });
    }
    if (this.fork) { const xs = this.fork.clipXs; let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < xs.length; i += 2) { mnx = Math.min(mnx, xs[i]); mxx = Math.max(mxx, xs[i]); mnz = Math.min(mnz, xs[i + 1]); mxz = Math.max(mxz, xs[i + 1]); } allFp.push({ xs, bb: [mnx - 0.5, mnz - 0.5, mxx + 0.5, mxz + 0.5] }); }
    if (this.fork && FORK_HOUSE.tramMen) {   // TRẠM MEN t9: no inferred townhouse up the TBH side of the house (owner photo / TikTok: open ground, parked bikes)
      const F = this.fork, X = 3.0,   // g19: keep-out stays at the old ext 3.0 (the right-neighbour block owns the ground past it)
      C = (a, o) => [F.fx + F.ux * a + F.vx * o, F.fz + F.uz * a + F.vz * o];
      const xs = [C(F.a0 - 2, F.o0 + F.D + X), C(F.a0 + F.W + 4, F.o0 + F.D + X), C(F.a0 + F.W + 4, F.o0 + F.D + X + 14), C(F.a0 - 2, F.o0 + F.D + X + 14)].flat();
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < xs.length; i += 2) { mnx = Math.min(mnx, xs[i]); mxx = Math.max(mxx, xs[i]); mnz = Math.min(mnz, xs[i + 1]); mxz = Math.max(mxz, xs[i + 1]); }
      allFp.push({ xs, bb: [mnx - 0.5, mnz - 0.5, mxx + 0.5, mxz + 0.5] });
    }
    const hits = (poly) => {
      const pts = []; const n = poly.length / 2;
      let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += poly[i * 2]; cz += poly[i * 2 + 1]; } cx /= n; cz /= n; pts.push([cx, cz]);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; pts.push([poly[i * 2], poly[i * 2 + 1]], [(poly[i * 2] + poly[j * 2]) / 2, (poly[i * 2 + 1] + poly[j * 2 + 1]) / 2], [(poly[i * 2] * 3 + cx) / 4, (poly[i * 2 + 1] * 3 + cz) / 4]); }
      for (const f of allFp.concat(out.map(o => ({ xs: o.xs, bb: o.bb })))) {
        for (const [x, z] of pts) if (x > f.bb[0] && x < f.bb[2] && z > f.bb[1] && z < f.bb[3] && pip(x, z, f.xs)) return true;
        for (let i = 0; i < f.xs.length; i += 2) if (pip(f.xs[i], f.xs[i + 1], poly)) return true;
      }
      for (const [x, z] of pts) if (this.roads.query(x, z, 0.9)) return true;
      for (const e of this.buildings.exclude) if (pip(e.x, e.z, poly)) return true;
      for (const [x, z] of pts) if (this._keepOut(x, z)) return true;
      return false;
    };
    const mk = (poly, base, lv, extra) => {
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let k = 0; k < poly.length / 2; k++) { mnx = Math.min(mnx, poly[k * 2]); mxx = Math.max(mxx, poly[k * 2]); mnz = Math.min(mnz, poly[k * 2 + 1]); mxz = Math.max(mxz, poly[k * 2 + 1]); }
      const gH = extra.gH || 3.6;
      return Object.assign({ id: 990000000 + out.length + 1, p: poly, xs: poly, b: base, g: 0.15, l: lv, h: gH + (lv - 1) * 3.2, s: 'inferred', inferred: true, e: 1, bb: [mnx, mnz, mxx, mxz], t: 'townhouse' }, extra);
    };
    const roads = this.roads.list.filter(r => r.w >= 4 && !r.b && r.c !== 'steps' && r.c !== 'footway' && r.c !== 'path' && r.c !== 'track');
    const tcdIds = new Set([99661165, 1073349601]);
    // ---- venue: split-stone corner building at the TBH-link corner (hand-placed analogue, INFERRED footprint)
    const sc = VENUES.find(v => v.build === 'stoneCorner'), link = roads.find(r => r.id === 99661293);
    this.tcd(0, 0);
    if (sc && link) {
      const poly = this._stoneCornerPoly(link);
      if (poly && !hits(poly)) { const b = mk(poly, 0, 4, { forceType: 'shop', wallMat: 'stone', wall: [0.86, 0.82, 0.76], gH: 3.8, venue: sc, inferredVenue: true }); b.b = this._cornerBase(poly, 0.12); b.g = 0.02; out.push(b); }
    }
    // ---- venue: R-side lot between 08 TCĐ and the link junction (video QEwy90 11:30-11:35: Hoa Hạnh + Tinh Dầu), INFERRED
    const ucv = VENUES.find(v => v.build === 'upperCorner');
    if (ucv && link) {
      const poly = this._upperCornerPoly(link, hits);
      if (poly) { const b = mk(poly, 0, ucv.levels || 3, { forceType: 'town', venue: ucv, inferredVenue: true }); b.b = this._cornerBase(poly, 0.12, true); b.g = 0.02; out.push(b); }
    }
    let soyDone = false;
    for (const r of roads) {
      const p = r.p, n = r.n3, acc = [0];
      for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]));
      const total = acc[n - 1];
      const at = (u) => { let i = 1; while (i < n - 1 && acc[i] < u) i++; const t = (u - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1);
        const dx = p[i * 3] - p[i * 3 - 3], dz = p[i * 3 + 2] - p[i * 3 - 1], l = Math.hypot(dx, dz) || 1;
        return { x: p[i * 3 - 3] + dx * t, y: p[i * 3 - 2] + (p[i * 3 + 1] - p[i * 3 - 2]) * t, z: p[i * 3 - 1] + dz * t, dx: dx / l, dz: dz / l }; };
      for (const side of [-1, 1]) {
        let u = 1 + R() * 3;
        while (u < total - 4) {
          const a0 = at(u), probeN = [-a0.dz * side, a0.dx * side];
          const ad = tcdIds.has(r.id) ? this.tcd(a0.x + probeN[0] * 5, a0.z + probeN[1] * 5) : { s: -1, side: 'R' };
          const s = ad.s;
          // business / venue for this plot
          let venue = null;
          if (tcdIds.has(r.id)) venue = VENUES.find(v => !v.build && !(v.ids && this.set && [...this.set.values()].some(q => v.ids.includes(q.id))) && v.s0 !== undefined && v.side === ad.side && s >= v.s0 && s <= v.s1 && !out.some(o => o.venue === v)) || null;
          if (!venue && !soyDone && r.id === 99661293 && side === -1) venue = VENUES.find(v => v.key === 'soy_shop') || null;
          const colonialP = (venue || (ad.side === 'L' && ((s >= 178 && s <= 194) || (s >= 160 && s <= 167)))) ? 0 :   // + L 160-167: NOBAR moved to the fork house (r9)   // L 178-194: MIYAEN moved to 1304439931 (r7); keep this lot's roll as before so later lots do not shift
            s > 140 ? 0.42 : s >= 0 ? 0.16 : 0.22;
          const colonial = R() < colonialP;
          const pw = colonial ? 8 + R() * 3 : 3.9 + R() * 2.3, depth = colonial ? 9 + R() * 3 : 10 + R() * 5;
          const set = 1.4 + R() * 1.0, off = r.w / 2 + set;
          const a = at(u), b = at(Math.min(total, u + pw)), mid = at(u + pw / 2);
          const nm = [-mid.dz * side, mid.dx * side];
          if (!this.inZone(mid.x + nm[0] * (off + 1), mid.z + nm[1] * (off + 1), 2)) { u += pw; continue; }
          const na = [-a.dz * side, a.dx * side], nb = [-b.dz * side, b.dx * side];
          const F0 = [a.x + na[0] * off, a.z + na[1] * off], F1 = [b.x + nb[0] * off, b.z + nb[1] * off];
          const B1 = [F1[0] + nm[0] * depth, F1[1] + nm[1] * depth], B0 = [F0[0] + nm[0] * depth, F0[1] + nm[1] * depth];
          if (Math.hypot(F1[0] - F0[0], F1[1] - F0[1]) < 3.2) { u += pw; continue; }
          let poly = [F0[0], F0[1], F1[0], F1[1], B1[0], B1[1], B0[0], B0[1]];
          if (signedArea(poly) < 0) poly = [B0[0], B0[1], B1[0], B1[1], F1[0], F1[1], F0[0], F0[1]];
          const hs = [0, 1, 2, 3].map(k => this.hf.height(poly[k * 2], poly[k * 2 + 1]));
          if (Math.max(...hs) - Math.min(...hs) > 7 || hits(poly)) { u += venue && venue.key === 'soy_shop' ? 0.3 : 1.5; continue; }   // soy shop: fine steps so it abuts the stone corner (video 11-45)
          let lv;
          if (colonial) lv = 2;
          else { const x = R(), hotel = s >= 0 && s < 165; lv = hotel ? (x < 0.2 ? 2 : x < 0.45 ? 3 : x < 0.8 ? 4 : 5) : (x < 0.42 ? 2 : x < 0.76 ? 3 : x < 0.95 ? 4 : 5); }
          const base = Math.max(Math.max(...hs), a.y + 0.25);
          const bld = mk(poly, base, lv, colonial ? { forceType: 'villa', gH: 3.4 } : { venue });
          if (colonial) bld.h = 3.4 + 3.3;
          if (venue && venue.key === 'soy_shop') soyDone = true;
          out.push(bld);
          const lot = { road: r, side, u0: u, u1: Math.min(total, u + pw), setback: set, b: bld, s, sideRL: ad.side };
          bld.lot = lot; this.lots.push(lot);
          u += pw + (R() < 0.1 ? 1.5 + R() * 3 : 0); // occasional alley/gap
        }
      }
    }
    this._otrDownhill(out, hits, mk);   // after the road loop: ids / RNG of the generated lots unchanged
    // collision for inferred plots (same grid the real buildings use)
    const B = this.buildings;
    for (const k of this._infillKeys || []) { const a = B.colHash.get(k[0]); if (a) { const i = a.indexOf(k[1]); if (i >= 0) a.splice(i, 1); } }
    this._infillKeys = [];
    const reg = (b) => {
      b.floor0 = b.b + b.g; b.top = b.floor0 + b.h + 1; b.cx = (b.bb[0] + b.bb[2]) / 2; b.cz = (b.bb[1] + b.bb[3]) / 2;
      for (let gx = Math.floor(b.bb[0] / B.CH); gx <= Math.floor(b.bb[2] / B.CH); gx++) for (let gz = Math.floor(b.bb[1] / B.CH); gz <= Math.floor(b.bb[3] / B.CH); gz++) {
        const k = gx * 100003 + gz; let a = B.colHash.get(k); if (!a) B.colHash.set(k, a = []); a.push(b); this._infillKeys.push([k, b]);
      }
    };
    // No. 65 (owner refs: abuts MIYAEN, nearly coplanar; coordinator 17/12): the generated lot just north of MIYAEN stood ~8 m
    // in front of MIYAEN's facade plane and 1 m high. Re-seat it: street edge from MIYAEN's corner (-291.97, -194.56) along the
    // MIYAEN front line (0.128, 0.992) for its old 6.4 m, 12 m deep, floor at street level; it carries tcdData 'senso' (L65)
    { const c0 = [-291.97, -194.56], d = [0.128, 0.992], n = [0.992, -0.128], W = 6.4, Dp = 12;
      let best = null, bd = 9; for (const b of out) { const xs = b.xs; let cx = 0, cz = 0; for (let i = 0; i < xs.length; i += 2) { cx += xs[i]; cz += xs[i + 1]; } cx /= xs.length / 2; cz /= xs.length / 2; const dd = Math.hypot(cx + 290.5, cz + 187.7); if (dd < bd) { bd = dd; best = b; } }
      if (best) {
        const P0 = c0, P1 = [c0[0] + d[0] * W, c0[1] + d[1] * W], P2 = [P1[0] - n[0] * Dp, P1[1] - n[1] * Dp], P3 = [P0[0] - n[0] * Dp, P0[1] - n[1] * Dp];
        const poly = [P2[0], P2[1], P3[0], P3[1], P0[0], P0[1], P1[0], P1[1]];
        let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < 8; i += 2) { mnx = Math.min(mnx, poly[i]); mxx = Math.max(mxx, poly[i]); mnz = Math.min(mnz, poly[i + 1]); mxz = Math.max(mxz, poly[i + 1]); }
        const rq = this.roads.query(P0[0] + d[0] * 0.5 + n[0] * 8, P0[1] + d[1] * 0.5 + n[1] * 8, 1.5), gm = rq ? rq.y : this._gy(P0[0] + n[0] * 8, P0[1] + n[1] * 8);   // street level = the TCĐ road surface off MIYAEN's end of the front
        best.p = poly; best.xs = poly; best.bb = [mnx, mnz, mxx, mxz]; if (Number.isFinite(gm)) { best.b = gm; best.g = 0.02; } best.pinVenue = 'senso'; best.no65 = true; this.lots = this.lots.filter(L => L.b !== best);   // its street plot (terrace in front of the old spot) goes too
        const sv = out.find(o => o.venue && o.venue.key === 'senso'); if (sv && sv !== best && !best.venue) { best.venue = sv.venue; best.inferredVenue = sv.inferredVenue; delete sv.venue; delete sv.inferredVenue; }
        { const ID65 = 990000052, o = out.find(x => x !== best && x.id === ID65); if (o) o.id = best.id; best.id = ID65; }   // g19 R1: pin No. 65 to the id tcdNeighbours NEIGH uses (ids are sequential; any upstream lot change renumbered it)
      } }
    for (const b of out) reg(b);
    if (this.fork) reg(this.fork.b);
    return out;
  }
  // every §11 venue in tcdData.js goes to ONE building: the mapped or inferred plot whose street-facing centroid lies
  // in the venue's s window on its side of TCĐ (nearest to the window centre; window widened by 8 m if empty).
  // Approximate positions from the notes (s along TCĐ from the Hòa Bình end), not surveyed addresses.
  _assignVenues(list) {
    this.venueDbg = {};
    // mapped building objects survive rebuilds: undo what the previous pass changed on them first
    for (const b of list) {
      if (b._venueAuto) { delete b.venue; b._venueAuto = false; if ('_wallMat0' in b) { if (b._wallMat0 == null) { delete b.wallMat; delete b.wall; } else { b.wallMat = b._wallMat0; b.wall = b._wall0; } delete b._wallMat0; delete b._wall0; } if (b._ft0) { b.forceType = b._ft0; delete b._ft0; } }
      if (b._g0 !== undefined) { b.g = b._g0; delete b._g0; }
    }
    const taken = new Set(list.filter(b => b.venue).map(b => b.venue.key));
    for (const b of list) if (b.venue) this.venueDbg[b.venue.key] = { id: b.id, how: 'infill-lot' };
    const cen = (b) => { const xs = b.xs; let x = 0, z = 0; for (let i = 0; i < xs.length; i += 2) { x += xs[i]; z += xs[i + 1]; } return [x / (xs.length / 2), z / (xs.length / 2)]; };
    const info = list.map(b => { const c = cen(b); return { b, c, ad: this.tcd(c[0], c[1]) }; });
    const pinnedIds = new Set(VENUES.filter(v => v.ids).flatMap(v => v.ids));   // footprints reserved for pinned venues
    for (const v of VENUES) {
      if (taken.has(v.key)) continue;
      if (v.build === 'forkHouse') { this.venueDbg[v.key] = this.fork ? { how: 'forkHouse' } : { miss: 'fork site did not fit' }; continue; }
      if (v.build === 'atFork' || v.build === 'held') { this.venueDbg[v.key] = { how: v.build === 'held' ? 'held: facade unknown (no sign)' : 'fork house (owner photo, r9)' }; continue; }
      if (v.build === 'otrDownhill') { this.venueDbg[v.key] = { miss: 'downhill lot did not fit' }; continue; }
      if (v.build === 'pairHalf') { this.venueDbg[v.key] = { how: 'pair half' }; continue; }
      if (v.build === 'upperCorner') { this.venueDbg[v.key] = { miss: 'upper-corner lot did not fit' }; continue; }
      let cands = [];
      if (v.ids) { const I = info.find(I => !I.b.venue && v.ids.includes(I.b.id)); if (I) cands.push({ I, k: 0, pinned: true }); }
      { const I = info.find(I => !I.b.venue && I.b.pinVenue === v.key); if (I) cands.push({ I, k: 0, pinned: true }); }   // lot re-seated in code for this venue (No. 65 senso)   // pinned to its mapped footprint (AREA_2026 §10)
      if (v.road) {   // venue on a side road (soy-milk shop on the TBH link): nearest plot on that road side to TCĐ
        const r = this.roads.list.find(q => q.id === v.road); if (!r) { this.venueDbg[v.key] = { miss: 'road missing' }; continue; }
        for (const I of info) {
          if (I.b.venue) continue; let best = 1e9, sd = 0, along = 0, acc = 0;
          for (let j = 0; j < r.n3 - 1; j++) { const ax = r.p[j * 3], az = r.p[j * 3 + 2], dx = r.p[j * 3 + 3] - ax, dz = r.p[j * 3 + 5] - az, L = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(1, ((I.c[0] - ax) * dx + (I.c[1] - az) * dz) / (L * L))), d = Math.hypot(I.c[0] - ax - dx * t, I.c[1] - az - dz * t); if (d < best) { best = d; sd = ((I.c[0] - ax) * dz - (I.c[1] - az) * dx) / L; along = acc + t * L; } acc += L; }
          if (best < 16 && Math.sign(sd) === (v.roadSide || 1)) cands.push({ I, k: along });
        }
      } else if (v.s0 !== undefined && !cands.length) {
        for (const pad of [0, 8]) {
          cands = info.filter(I => !I.b.venue && !I.b.noVenue && !pinnedIds.has(I.b.id) && I.ad.side === v.side && I.ad.d < (v.maxD || 30) && I.ad.s >= v.s0 - pad && I.ad.s <= v.s1 + pad).map(I => ({ I, k: Math.abs(I.ad.s - (v.s0 + v.s1) / 2) + (I.b.forceType === 'villa' ? 20 : 0) }));
          if (cands.length) break;
        }
      }
      cands.sort((a, b) => a.k - b.k);
      const hit = cands[0];
      if (!hit) { this.venueDbg[v.key] = { miss: 'no plot in window' }; continue; }
      const b = hit.I.b; b.venue = v; b._venueAuto = true; taken.add(v.key); if (v.facade) b.tcdFront = true;
      if (v.levels && b.inferred) { b.l = v.levels; b.h = (b.gH || 3.6) + (v.levels - 1) * 3.2; }   // venue storeys from frames (e.g. No. 71: 4, SURROUNDINGS.md)
      if (b.forceType === 'villa') { b._ft0 = b.forceType; delete b.forceType; }
      if (v.build === 'stoneCorner') { b._wallMat0 = b.wallMat || null; b._wall0 = b.wall; b.wallMat = 'stone'; b.wall = [0.86, 0.82, 0.76]; }   // split-stone fallback on the mapped corner building
      this.venueDbg[v.key] = { id: b.id, s: +hit.I.ad.s.toFixed(1), side: hit.I.ad.side, d: +hit.I.ad.d.toFixed(1), inferred: !!b.inferred, how: 'window' };
    }
  }
  // street-facing edge of a footprint (same rule as _building: nearest road probe, then the longest edge)
  _frontEdge(xs, rank = null) {
    const n = xs.length / 2; let front = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx;
      let road = null; for (const o of [4, 7, 10, 14]) { road = this.roads.query((ax + bx) / 2 + nx * o, (az + bz) / 2 + nz * o, 0.5); if (road) { road.off = o; break; } }
      if (road && rank) { road.rk = rank(road.road ? road.road.id : 0); if (road.rk < 0) road = null; }
      if (road && (!front || (rank && road.rk !== front.road.rk ? road.rk < front.road.rk : road.off < front.road.off || (road.off === front.road.off && L > front.L)))) front = { ax, az, bx, bz, L, dx, dz, nx, nz, road };
    }
    return front;
  }
  // PROPORTIONS pass (tcd-proportions 2026-12-15, PROPORTIONS_FIX.md §1-4): every footprint whose front faces TCĐ / TBH / the
  // TBH link is cut into nhà ống lots along its front edge: party walls from the tcdData LOTS table (video lot table, s
  // along TCĐ) where it covers the frontage, else PROP_DEFAULTS lots of 3.5-5.5 m. Each lot becomes its own building
  // (copy of the footprint clipped between two lines perpendicular to the front) with its own storeys, colour, GF opening
  // and fascia; collision / terraces keep the original footprints (same union). A table lot that spans two footprints
  // gives the smaller part ("sliver") its colour and storeys but no opening / sign. Venue pins (VENUES.ids) are kept for
  // footprints the table does not cover. INFERRED where the table says so (conf L).
  _splitLots(list) {
    const D = PROP_DEFAULTS, tcdIds = new Set([99661165, 1073349601]), out = [];
    const claimed = new Set(LOTS.filter(l => l.key).map(l => l.key));
    const lotCol = (l) => l.wall || (l.key && VENUES.find(v => v.key === l.key)?.wall) || WALL.town[Math.floor(hash(Math.round(l.s0 * 10) + (l.side === 'R' ? 7 : 3)) * WALL.town.length)];
    this.lotPieces = 0; this.lotSplit = 0;
    for (const b of list) {
      const xs = b.xs; if (!xs || xs.length < 6 || (b.venue && (b.venue.build === 'stoneCorner' || b.venue.facade))) { out.push(b); continue; }   // facade venues (MIYAEN) keep one front
      const f = this._frontEdge(xs, (id) => tcdIds.has(id) ? 0 : PLOT_ROADS.has(id) ? 1 : -1), rid = f && f.road && f.road.road ? f.road.road.id : 0;   // a TCD face wins over a TBH / link / alley face
      if (!f || !PLOT_ROADS.has(rid) || f.road.off > 10) { out.push(b); continue; }
      const area = Math.abs(signedArea(xs)); if (area < 12 || f.L < 2.5 || b.t === "greenhouse") { out.push(b); continue; }
      const L = f.L, mid = this.tcd((f.ax + f.bx) / 2, (f.az + f.bz) / 2), onTcd = tcdIds.has(rid) && mid.d < 30;
      const sA = onTcd ? this.tcd(f.ax, f.az).s : 0, sB = onTcd ? this.tcd(f.bx, f.bz).s : L;
      const s2u = (s) => (s - sA) / ((sB - sA) || 1e-6) * L, u2s = (u) => sA + (sB - sA) * u / L;
      // 1. table segments on this edge
      let segs = [];
      if (onTcd) {
        const lo = Math.min(sA, sB), hi = Math.max(sA, sB);
        for (const l of LOTS) if (l.side === mid.side && l.s1 > lo + 0.3 && l.s0 < hi - 0.3) {
          let a = s2u(Math.max(l.s0, lo)), c = s2u(Math.min(l.s1, hi)); if (a > c) [a, c] = [c, a];
          segs.push({ u0: Math.max(0, a), u1: Math.min(L, c), lot: l });
        }
        segs.sort((p, q) => p.u0 - q.u0);
      }
      // 2. gaps: < 0.6 m snap to the neighbour, < 2.5 m become a sliver of the wider neighbour lot, else default lots
      const all = []; let u = 0;
      const fill = (a, c) => {
        const Ls = c - a; if (Ls < 1e-3) return;
        let n = Ls <= D.lotMax + 0.4 ? 1 : Math.round(Ls / 4.5); n = Math.max(n, Math.ceil(Ls / (D.lotMax + 0.4))); n = Math.min(n, Math.max(1, Math.floor(Ls / D.lotMin)));
        const w = []; for (let k = 0; k < n; k++) w.push(1 + (hash(((b.id || 7) | 0) + k * 131) - 0.5) * 0.24);
        const tw = w.reduce((p, q) => p + q, 0); let x = a;
        for (let k = 0; k < n; k++) { const x1 = k === n - 1 ? c : x + Ls * w[k] / tw; all.push({ u0: x, u1: x1, lot: null }); x = x1; }
      };
      for (const sg of segs) {
        const gap = sg.u0 - u;
        if (gap > 0.6 && gap < 2.5 && all.length && all[all.length - 1].lot) all.push({ u0: u, u1: sg.u0, lot: all[all.length - 1].lot, sliver: true });
        else if (gap > 0.6 && gap < 2.5) all.push({ u0: u, u1: sg.u0, lot: sg.lot, sliver: true });
        else if (gap >= 2.5) fill(u, sg.u0);
        else if (gap > 0) sg.u0 = u;
        all.push(sg); u = sg.u1;
      }
      const tail = L - u;
      if (tail > 0.6 && tail < 2.5 && all.length && all[all.length - 1].lot) all.push({ u0: u, u1: L, lot: all[all.length - 1].lot, sliver: true });
      else if (tail >= 0.6 || !all.length) fill(u, L);
      else all[all.length - 1].u1 = L;
      // 3. pieces: clip the footprint between the cut lines
      const uOf = (x, z) => (x - f.ax) * f.dx + (z - f.az) * f.dz;
      const clip = (poly, sgn, c) => {
        const o = [], m = poly.length / 2;
        for (let i = 0; i < m; i++) {
          const j = (i + 1) % m, ax = poly[i * 2], az = poly[i * 2 + 1], bx = poly[j * 2], bz = poly[j * 2 + 1];
          const fa = sgn * (uOf(ax, az) - c), fb = sgn * (uOf(bx, bz) - c);
          if (fa >= 0) o.push(ax, az);
          if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); o.push(ax + (bx - ax) * t, az + (bz - az) * t); }
        }
        return o;
      };
      // which piece takes a venue the table does not place: nearest to its s window centre, else the widest
      const ownV = b.venue && !claimed.has(b.venue.key) ? b.venue : null;
      let ownK = -1;
      if (ownV) { let best = 1e9; all.forEach((p, k) => { if (p.lot) return; const sc = ownV.s0 !== undefined && onTcd ? Math.abs(u2s((p.u0 + p.u1) / 2) - (ownV.s0 + ownV.s1) / 2) : -(p.u1 - p.u0); if (sc < best) { best = sc; ownK = k; } }); }
      const split = all.length > 1; if (split) this.lotSplit++;
      const crest = onTcd && Math.min(sA, sB) < 66;
      all.forEach((p, k) => {
        let poly = xs; if (p.u0 > 0.01) poly = clip(poly, 1, p.u0); if (p.u1 < L - 0.01) poly = clip(poly, -1, p.u1);
        if (poly.length < 6 || Math.abs(signedArea(poly)) < 2) return;
        const l = p.lot, main = !!l && !p.sliver && (p.u1 - p.u0) >= 0.5 * (l.s1 - l.s0) - 0.01;
        const v = l ? (main && l.key ? VENUES.find(q => q.key === l.key) || null : null) : (k === ownK ? ownV : null);
        let floors = l && l.floors ? l.floors : (v && v.levels) || b.l || 2;
        if (!l || !l.floors) { if (crest) floors = Math.min(Math.max(floors, D.crestFloors[0]), D.crestFloors[1], hash(((b.id || 3) | 0) * 7 + k) < 0.5 ? 2 : 3); else if (b.inferred) floors = Math.min(floors, D.maxFloors); }
        const sg = Object.assign({}, D.sign, l && l.sign || {});
        const lotP = { opH: l && l.opH || D.opH, uH: l && l.uH || D.uH, sign: sg, floors, main: !l || main, sliver: !!l && !main, key: l ? l.key : null, conf: l ? l.conf : { w: 'L', h: 'L', f: 'L' },
          s0: onTcd ? +Math.min(u2s(p.u0), u2s(p.u1)).toFixed(2) : null, s1: onTcd ? +Math.max(u2s(p.u0), u2s(p.u1)).toFixed(2) : null,
          wallA: p.u0 < 0.01 || !all[k - 1] || all[k - 1].lot !== l || !l, wallB: p.u1 > L - 0.01 || !all[k + 1] || all[k + 1].lot !== l || !l };
        const nb = Object.assign({}, b, { xs: poly, p: poly, id: split ? (b.id || 1) * 16 + k : b.id, lotOf: b.id, venue: v, lotP, l: floors, frontHint: f });
        if (split || Math.abs(signedArea(poly)) < 45) { nb.forceType = 'town'; delete nb._ft0; }   // lots are shop houses (a small mapped footprint is not a kiosk here)
        if (l) { nb.wall = lotCol(l); nb.wallMat = 'stucco'; }
        else if (split && b.venue && b.venue.wall && v) nb.wall = b.venue.wall;
        else if (split && b.wall && !v) delete nb.wall;
        if (b.inferred) { const gH0 = Math.min(4.4, Math.max(3.6, lotP.opH + (sg.gap || 0) + sg.h + 0.2)); nb.h = gH0 + (floors - 1) * lotP.uH; }
        out.push(nb); this.lotPieces++;
      });
    }
    return out;
  }
  _keepOut(x, z) {
    for (const c of this.keepCircles || []) if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
    for (const xs of this.keep || []) if (pip(x, z, xs)) return true;
    return false;
  }
  // SURROUNDINGS.md req. 2 + 3: the two lots downhill of No. 71 An Nhàn (V1 I2XozMeEYxE 474 / 478 s, V2 jmGhUlm3IxE 331 / 340 s):
  // MEXICAN / CAFETERIA (3 storeys, cream) then a set-back pale lilac-grey villa behind a white picket fence. The random infill never
  // fits here (a lane ~15 m behind TCĐ cuts every 10-15 m deep lot), so both are hand-placed and shallow. Widths, depths, setbacks: INFERRED.
  _otrDownhill(out, hits, mk) {
    const T = this._tcd; if (!T) return; const { pts, S } = T;
    const atS = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1]); const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: a[0] + dx * t, z: a[1] + dz * t, dx: dx / l, dz: dz / l }; };
    const lot = (s0, W, set, D) => { const a = atS(s0), b = atS(s0 + W), na = [a.dz, -a.dx], nb = [b.dz, -b.dx], m = [(na[0] + nb[0]) / 2, (na[1] + nb[1]) / 2], o = 3 + set;   // left side = (dz, -dx)
      const F0 = [a.x + na[0] * o, a.z + na[1] * o], F1 = [b.x + nb[0] * o, b.z + nb[1] * o];
      let poly = [F0[0], F0[1], F1[0], F1[1], F1[0] + m[0] * D, F1[1] + m[1] * D, F0[0] + m[0] * D, F0[1] + m[1] * D];
      if (signedArea(poly) < 0) { const r = []; for (let k = 3; k >= 0; k--) r.push(poly[k * 2], poly[k * 2 + 1]); poly = r; }
      return poly; };
    const fit = (sFrom, W, set) => { for (let s = sFrom; s < sFrom + 12; s += 0.25) for (const D of [8.5, 7, 6, 5, 4.5, 4]) { const p = lot(s, W, set, D); if (!hits(p)) return { s, p, D }; } return null; };
    const mx = VENUES.find(v => v.key === 'mexican'); this.otrDbg = {};
    { // ARCH-TRAMMEN (owner day ref OWNER_tcd_streetlevel_day_anNhan_mexican, ARCH-DRINKERY survey): No. 71 An Nhàn stands on the
      // street line right against the OTR steel-mesh cage (s ~209.2), not set back behind a lawn; re-seat its infill lot there
      // (venue s0 / s1 unchanged so the infill roll does not shift; the street-line slot comes from an_nhan.at)
      const av = VENUES.find(v => v.key === 'an_nhan'), sm = av ? (av.s0 + av.s1) / 2 : 0; let an = null, bd = 3;   // its lot is matched later by the s window (_assignVenues) -> find the infill lot that window would take and pin it
      if (av && av.at) for (const o of out) { if (o.venue) continue; let cx = 0, cz = 0; for (let i = 0; i < o.xs.length; i += 2) { cx += o.xs[i]; cz += o.xs[i + 1]; } const t = this.tcd(cx / (o.xs.length / 2), cz / (o.xs.length / 2)); if (t.side === 'L' && t.d < 15 && Math.abs(t.s - sm) < bd) { bd = Math.abs(t.s - sm); an = o; } }
      if (an) { const p = lot(av.at.s0, av.at.s1 - av.at.s0, av.at.set, av.at.D);
        let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < 8; i += 2) { mnx = Math.min(mnx, p[i]); mxx = Math.max(mxx, p[i]); mnz = Math.min(mnz, p[i + 1]); mxz = Math.max(mxz, p[i + 1]); }
        an.p = p; an.xs = p; an.bb = [mnx, mnz, mxx, mxz]; an.b = this._cornerBase(p, 0.12, true); an.g = 0.02; an.tcdFront = true; an.reseat71 = true; an.pinVenue = 'an_nhan';
        this.lots = this.lots.filter(L => L.b !== an); this.otrDbg.an_nhan = { id: an.id, s0: av.at.s0 };
      }
    }
    let mxB = null, vlB = null; const A1 = fit(mx ? mx.s0 : 226, 6, 2.6);   // ARCH-TRAMMEN 18/12: front back on the OTR / An Nhàn street line (day ref: no side wall shows)
    if (A1 && mx) { const b = mk(A1.p, 0, 3, { forceType: 'town', venue: mx, inferredVenue: true, tcdFront: true }); b.b = this._cornerBase(A1.p, 0.12, true); b.g = 0.02; out.push(b); mxB = b; this.otrDbg.mexican = { id: b.id, s: A1.s, D: A1.D }; }
    const s1 = A1 ? A1.s + 6.3 : 232, A2 = fit(s1, 9, 3.2) || fit(s1, 7.5, 2.6);   // set back ~1.6 m behind the neighbours' front line
    if (A2) {
      const W2 = Math.hypot(A2.p[2] - A2.p[0], A2.p[3] - A2.p[1]); const b = mk(A2.p, 0, 3, { forceType: 'villa', gH: 3.4, wall: [0.93, 0.92, 0.9], tcdFront: true, noVenue: true }); b.h = 3.4 + 2 * 3.3; b.b = this._cornerBase(A2.p, 0.12, true); b.g = 0.02; out.push(b); vlB = b;   // white 3-storey beyond MEXICAN (owner day ref); g22: the push had slipped into this comment
      // white picket fence on the front line of the neighbours (o = 3 + 1.6), over the villa's frontage
      const a = atS(A2.s), c = atS(A2.s + (W2 > 8 ? 9 : 7.5)), na = [a.dz, -a.dx], nc = [c.dz, -c.dx], P0 = [a.x + na[0] * 4.6 + OTR71_SH[0], a.z + na[1] * 4.6 + OTR71_SH[1]], P1 = [c.x + nc[0] * 4.6 + OTR71_SH[0], c.z + nc[1] * 4.6 + OTR71_SH[1]];   // g22: + OTR71_SH
      const L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), ex = [(P1[0] - P0[0]) / L, 0, (P1[1] - P0[1]) / L], n = Math.max(1, Math.round(L / 2.5)), sx = L / (n * 2.5);
      const ez = [-(na[0] + nc[0]) / 2, 0, -(na[1] + nc[1]) / 2];
      for (let k = 0; k < n; k++) { const x = P0[0] + ex[0] * k * 2.5 * sx, z = P0[1] + ex[2] * k * 2.5 * sx; this.pl.add('fence_2_5', [x, this._gy(x, z), z], ex, ez, [sx, 1, 1], [0.95, 0.95, 0.93]); }
      this.otrDbg.villa = { id: b.id, s: A2.s, D: A2.D, fence: n };
    }
    // g22 (owner decision 18/12): DRINKERY is now 11.70 m and OTR moved downhill by OTR71_SH. The lots that sat against OTR move
    // with it RIGIDLY (fitted at the old place, then translated) so An Nhàn / No. 71 strip / MEXICAN / Y1 keep their relation to the cage.
    // Y1 = infill 990000038 (5-storey white block behind OTR / No. 71); left in place it would stand inside the new OTR hole.
    { const [sx, sz] = OTR71_SH, mv = (p) => p.map((v, i) => v + (i % 2 ? sz : sx)), bbOf = (p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
      const hmax = (p) => { let m = -1e9; for (let i = 0; i < p.length; i += 2) m = Math.max(m, this.hf.height(p[i], p[i + 1])); return m; };
      this.otrDbg.shift = [];
      for (const o of out) {
        const isAn = o.reseat71, isMx = o === mxB || (vlB && o === vlB), isY1 = o.id === 990000038 && !o.venue;
        if (!isAn && !isMx && !isY1) continue;
        const p = mv(o.xs);
        if (isY1) { o.b += hmax(p) - hmax(o.xs); o.l = 2; o.h = 3.6 + 3.2; }   /* gate g21 #4 / g25 #1: the white 5-storey Y1 showed as a cream house over the No. 71 wall in otr_o1812_05: 2 storeys, below the strip */ else o.b = this._cornerBase(p, 0.12, true);
        o.p = p; o.xs = p; o.bb = bbOf(p); o.otrShift = OTR71_SH; this.otrDbg.shift.push(o.id);
      }
    }
  }
  _cornerBase(poly, add = 0.35, mean = false) { let m = -1e9, s = 0, n = 0; for (let k = 0; k < poly.length / 2; k++) { const q = this.roads.query(poly[k * 2], poly[k * 2 + 1], 6); const y = q ? q.y + add : this.hf.height(poly[k * 2], poly[k * 2 + 1]); m = Math.max(m, y); if (q) { s += y; n++; } } return mean && n ? s / n : m; }
  // rounded split-stone corner block between TCĐ (s 49-60, right side) and the TBH link (west side) — INFERRED
  _stoneCornerPoly(link) {
    const tcd = this.roads.list.find(r => r.id === 99661165); if (!tcd) return null;
    const { pts, S } = this._tcd; const atS = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1]); const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: a[0] + dx * t, z: a[1] + dz * t, dx: dx / l, dz: dz / l }; };
    const dl = (x, z) => { const p = link.p; let best = 1e9; for (let j = 0; j < link.n3 - 1; j++) { const ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
    const set = 1.8, hw = 3, D = 9.5, W = 9.5;   // D: link face ~9.5 m incl. the curve (video 11-45: tyna bay + pier + GrabFood bay + end pier)
    for (let s0 = 49.5; s0 < 60; s0 += 0.25) {
      const a = atS(s0), b = atS(s0 + W), na = [-a.dz, a.dx], nb = [-b.dz, b.dx];   // right side = (-dz, dx)
      const F0 = [a.x + na[0] * (hw + set), a.z + na[1] * (hw + set)], F1 = [b.x + nb[0] * (hw + set), b.z + nb[1] * (hw + set)];
      const B0 = [F0[0] + na[0] * D, F0[1] + na[1] * D], B1 = [F1[0] + na[0] * D, F1[1] + na[1] * D];
      if (dl(F0[0], F0[1]) < 3 + set || dl(B0[0], B0[1]) < 3 + set) continue;
      // rounded corner (r 2 m) at F0, between the TCĐ face and the link face
      const ux = (F1[0] - F0[0]) / W, uz = (F1[1] - F0[1]) / W, vx = na[0], vz = na[1], rr = 2.0, ring = [], NA = 6;   // r 2.0: narrow curve in 11-40, wider-looking in 11-45 (close up) (video 11-40 / 11-45)
      for (let k = 0; k <= NA; k++) { const th = Math.PI / 2 * k / NA; ring.push(F0[0] + ux * (rr - rr * Math.cos(th)) + vx * (rr - rr * Math.sin(th)), F0[1] + uz * (rr - rr * Math.cos(th)) + vz * (rr - rr * Math.sin(th))); }
      // order: arc (from TCĐ face to link face) ... we need a simple polygon F1 -> B1 -> B0 -> arc(reversed) back to F1
      const poly = [F1[0], F1[1], B1[0], B1[1], B0[0], B0[1]];
      // B0 -> ring[0] (= F0 + v rr, on the link face) -> arc -> ring[NA] (= F0 + u rr, on the TCD face) -> F1. (The old loop ran the
      // ring backwards: the outline crossed itself, so the curve never showed and the corner read as a square box.)
      for (let k = 0; k < ring.length / 2; k++) poly.push(ring[k * 2], ring[k * 2 + 1]);
      return signedArea(poly) < 0 ? (() => { const r2 = []; for (let k = poly.length / 2 - 1; k >= 0; k--) r2.push(poly[k * 2], poly[k * 2 + 1]); return r2; })() : poly;
    }
    return null;
  }
  // R side of TCĐ from the end of 08 (s ~38.5) to the TBH-link junction: largest 9 m deep plot that keeps 1.5 m off the
  // link's carriageway edge and hits nothing (INFERRED: no footprint mapped there; the video shows two shopfronts)
  _upperCornerPoly(link, hits) {
    const { pts, S } = this._tcd; const atS = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1]); const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: a[0] + dx * t, z: a[1] + dz * t, dx: dx / l, dz: dz / l }; };
    const dl = (x, z) => { const p = link.p; let best = 1e9; for (let j = 0; j < link.n3 - 1; j++) { const ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
    const off = 3 + 1.6, D = 9;
    for (let W = 10; W >= 5; W -= 0.5) for (let s0 = 38.6; s0 < 41; s0 += 0.4) {
      const a = atS(s0), b = atS(s0 + W), na = [-a.dz, a.dx], nb = [-b.dz, b.dx];
      const F0 = [a.x + na[0] * off, a.z + na[1] * off], F1 = [b.x + nb[0] * off, b.z + nb[1] * off], B0 = [F0[0] + na[0] * D, F0[1] + na[1] * D], B1 = [F1[0] + nb[0] * D, F1[1] + nb[1] * D];
      if ([F0, F1, B0, B1].some(([x, z]) => dl(x, z) < link.w / 2 + 1.5)) continue;
      let poly = [F0[0], F0[1], F1[0], F1[1], B1[0], B1[1], B0[0], B0[1]];
      if (signedArea(poly) < 0) poly = [B0[0], B0[1], B1[0], B1[1], F1[0], F1[1], F0[0], F0[1]];
      if (!hits(poly)) return poly;
    }
    return null;
  }
  // fork-apex house site (NOTES §10 / §11.2 #3): no OSM footprint — hand-placed, INFERRED position and size
  _forkSite() {
    const low = this.roads.list.find(r => r.id === 1073349601), tbh = this.roads.list.find(r => r.id === 99660934); if (!low || !tbh) return null;
    const P = low.p, fx = P[0], fz = P[2];
    const dir = (r) => { const p = r.p; let k = 1; while (k < r.n3 - 1 && Math.hypot(p[k * 3] - fx, p[k * 3 + 2] - fz) < 12) k++; const dx = p[k * 3] - fx, dz = p[k * 3 + 2] - fz, l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
    const [ux, uz] = dir(low), [tx, tz] = dir(tbh);
    let vx = -uz, vz = ux; if (vx * tx + vz * tz < 0) { vx = -vx; vz = -vz; }   // across TCĐ toward the TBH wedge
    const dist = (r, x, z) => { const p = r.p; let best = 1e9; for (let j = 0; j < r.n3 - 1; j++) { const ax = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
    const W = FORK_HOUSE.w, D = FORK_HOUSE.d, terr = 1.4, o0 = low.w / 2 + 1.6;
    for (let a0 = 3; a0 < 30; a0 += 0.25) {
      const C = (a, o) => [fx + ux * a + vx * o, fz + uz * a + vz * o];
      const XT = FORK_HOUSE.tramMen ? (FORK_HOUSE.tramMen.ext || 3.0) : 0;   // TRẠM MEN t9: the block runs on past the drum along TBH by XT (TikTok 12/11/2026 solve)
      const corners = XT ? [C(a0, o0), C(a0 + W, o0), C(a0 + W, o0 + D + XT), C(a0 + D / 2, o0 + D + XT), C(a0 + D / 2, o0 + D), C(a0, o0 + D)] : [C(a0, o0), C(a0 + W, o0), C(a0 + W, o0 + D), C(a0, o0 + D)];
      if (corners.some(([x, z]) => dist(tbh, x, z) < tbh.w / 2 + 1.6)) continue;
      const tc = [C(a0 - terr, o0 - 0.2), C(a0 + W + 0.3, o0 - 0.2), C(a0 + W + 0.3, o0 + D + 0.3), C(a0 - terr, o0 + D + 0.3)];
      // ARCH-TRAMMEN t1 (gate g2 #4): the street plots in front of the apex / left face must not build stepped terrace decking (owner photo: asphalt + kerb)
      const tcS = FORK_HOUSE.tramMen ? [C(a0 - terr - 2.4, o0 - 2.8), C(a0 + W + 0.3, o0 - 2.8), C(a0 + W + 0.3, o0 + D + XT + 0.3), C(a0 - terr - 5.0, o0 + D + XT + 2.5), C(a0 - terr - 5.0, o0 + D / 2), C(a0 - terr - 2.4, o0 + 1.0)] : tc;   // g3 #6: no red street-plot pavers in front of the drum / steps
      const xs = []; for (const c of corners) xs.push(c[0], c[1]); const house = signedArea(xs) < 0 ? corners.slice().reverse().flat() : xs;
      const clipXs = []; for (const c of tcS) clipXs.push(c[0], c[1]);
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let k = 0; k < house.length / 2; k++) { mnx = Math.min(mnx, house[k * 2]); mxx = Math.max(mxx, house[k * 2]); mnz = Math.min(mnz, house[k * 2 + 1]); mxz = Math.max(mxz, house[k * 2 + 1]); }
      let ry = -1e9; for (const [x, z] of tc) ry = Math.max(ry, this.street.roadY(low, 0, x, z), this.hf.height(x, z));
      const T = ry + FORK_HOUSE.terrace;
      const b = { id: 990999042, xs: house, p: house, b: T, g: 0, l: 2, h: 6.6, bb: [mnx, mnz, mxx, mxz], inferred: true, s: 'inferred', t: 'fork_house' };
      return { fx, fz, ux, uz, vx, vz, tx, tz, a0, o0, W, D, terr, T, house, clipXs, clip: clipXs, b };
    }
    return null;
  }
  _zebraSites() {
    const out = [], ways = [99661165, 1073349601].map(id => this.roads.list.find(r => r.id === id)); if (!ways[0] || !ways[1]) return out;
    let base = 0;
    const L0 = (() => { const r = ways[0], p = r.p; let L = 0; for (let i = 1; i < r.n3; i++) L += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]); return L; })();
    for (const s of [52.5, 131, 170]) {
      const r = s < L0 ? ways[0] : ways[1]; let u = s < L0 ? s : s - L0; const p = r.p;
      for (let i = 0; i < r.n3 - 1; i++) { const L = Math.hypot(p[i * 3 + 3] - p[i * 3], p[i * 3 + 5] - p[i * 3 + 2]); if (u <= L) { out.push({ r, i, t: u / L }); break; } u -= L; }
    }
    void base;
    return out;
  }

  // ---------------------------------------------------------------- street pass
  _street(list) {
    const hf = this.hf, R = rng(1234), ST = this.street;
    this.poles = [];
    // ---- poles + cool-white street lamps: one side, every 26-34 m, on the terrace edge, never in a junction mouth
    const nodes = ST.junctionNodes || [];
    const majors = this.roads.list.filter(r => !r.alley && r.kind === 0 && !r.b && r.n3 >= 2);
    for (const r of majors) {
      // TCĐ: poles on the odd-number (L, south-west) row as filmed (video QEwy90 11-27_5, 11-30, 12-15, 12-20: concrete poles
      // with the cable bundles in front of Mellow / Thiên Long / NGỰ); side -1 = L on TCĐ. Other streets unchanged (+1).
      const p = r.p, n = r.n3, hw = r.w / 2, side = r.id === 99661165 || r.id === 1073349601 ? -1 : 1; let acc = 0, next = 6 + R() * 10, prevOwned = false;
      for (let i = 0; i < n - 1; i++) {
        const L = Math.hypot(p[i * 3 + 3] - p[i * 3], p[i * 3 + 5] - p[i * 3 + 2]); const own = ST.owned(r, i);
        if (!own) { acc += L; prevOwned = false; continue; }
        if (!prevOwned) next = Math.max(next, acc + 4); prevOwned = true;
        const dx = (p[i * 3 + 3] - p[i * 3]) / (L || 1), dz = (p[i * 3 + 5] - p[i * 3 + 2]) / (L || 1), nx = -dz * side, nz = dx * side;
        while (next < acc + L) {
          const t = (next - acc) / L, cx = p[i * 3] + dx * L * t, cz = p[i * 3 + 2] + dz * L * t; let px = cx + nx * (hw + 0.35), pz = cz + nz * (hw + 0.35);
          let g = ST.groundAt(px, pz);
          if (g == null || nodes.some(N => Math.hypot(N.x - px, N.z - pz) < 9)) { next += 2; continue; }
          const pin = POLE_PIN.find(q => Math.hypot(q[0] - px, q[1] - pz) < 4); if (pin) { px = pin[2] ?? pin[0]; pz = pin[3] ?? pin[1]; g = ST.groundAt(px, pz) ?? g; }   // evidence-pinned poles (g22: placed at [2],[3])
          this.pl.add('utility_pole', [px, g - 0.05, pz], [dx, 0, dz], [nx, 0, nz], pin && pin === POLE_PIN[0] ? [0.55, 1, 0.55] : [1, 1, 1]);   // gate g27 P06: the No. 71 pole is ~0.3 m thick (ref 35 px vs 65)
          if (pin && pin === POLE_PIN[0]) {   // g21: grey meter box at 2.1-2.9 m on the house side + stickers on the shaft (ARCH-OTR, OWNER1812_06)
            this.A.metal.obox([px + nx * 0.2, g + 2.5, pz + nz * 0.2], [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.2, 0.4, 0.1, [0.55, 0.56, 0.56], 1);
            for (const [y, h] of [[1.25, 0.22], [1.62, 0.16], [1.95, 0.2], [2.3, 0.14]]) { const cc = [px - nx * 0.14, g + y, pz - nz * 0.14]; this.A.concrete.obox(cc, [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.1, h / 2, 0.006, [0.95, 0.94, 0.9], 1);   // g31 #9: weathered WHITE posters (06 ref x 540-570, y 400-560)
              for (let k = 0; k < 3; k++) this.A.concrete.obox([cc[0] - nx * 0.007 + dx * (k - 1) * 0.05, cc[1] + (k % 2 ? 0.03 : -0.03), cc[2] - nz * 0.007 + dz * (k - 1) * 0.05], [dx * 0.9, 0.44, dz * 0.9], [-dx * 0.44, 0.9, -dz * 0.44], [nx, 0, nz], 0.035, 0.006, 0.002, [0.08, 0.08, 0.09], 1); } }   // black graffiti strokes
          this.poles.push({ x: px, y: g - 0.05, z: pz, dx, dz, nx, nz, road: r });
          if (this.poles.length % 2) this.pl.add('street_light', [px - nx * 0.18, g + 0.25, pz - nz * 0.18], [nz, 0, -nx], [-nx, 0, -nz], [0.9, 0.9, 0.9]);
          next += 26 + R() * 8;
        }
        // drain grates in the gutter every ~18 m (on the carriageway, at the kerb)
        for (let u = Math.ceil(acc / 18) * 18; u < acc + L; u += 18) {
          const t = (u - acc) / L, x = p[i * 3] + dx * L * t + nx * (hw - 0.25), z = p[i * 3 + 2] + dz * L * t + nz * (hw - 0.25);
          const q = this.roads.query(x, z, 0), y = q && Number.isFinite(q.y) ? q.y : ST.roadY(r, i, x, z);   // dressing request: centre-line roadY floated 9-15 cm / sank 7-30 cm at the kerb; use the drawn surface
          this.pl.add('drain_1m', [x, y + 0.004, z], [dx, 0, dz], [nx, 0, nz], [1, 1, 1]);
        }
        acc += L;
      }
    }
    // g25 (gate g22/g25 item 5): two more concrete poles on the TCĐ odd-number kerb (offset hw + 0.35 like the generated ones),
    // placed by projecting the kerb into the owner photos: DRINKERY's uphill pier (41_drinkery/owner/OWNER1812_04 x 65-125,
    // OWNER1812_15 x 120-190: meter box) and MIYAEN's uphill end (OWNER_miyaen_day2_front x 0-70). Spliced into this.poles in street
    // order AFTER the loop (street-light parity and RNG unchanged) so the cable bundles run 14 -> MIYAEN -> DRINKERY -> No. 71.
    { const tr = this.roads.list.find(r => r.id === 1073349601);
      if (tr) for (const [x, z, box] of EXTRA_POLES) {
        const p = tr.p; let bi = 0, bd = 1e9; for (let i = 0; i < tr.n3 - 1; i++) { const d = Math.hypot((p[i * 3] + p[i * 3 + 3]) / 2 - x, (p[i * 3 + 2] + p[i * 3 + 5]) / 2 - z); if (d < bd) { bd = d; bi = i; } }
        const L = Math.hypot(p[bi * 3 + 3] - p[bi * 3], p[bi * 3 + 5] - p[bi * 3 + 2]) || 1, dx = (p[bi * 3 + 3] - p[bi * 3]) / L, dz = (p[bi * 3 + 5] - p[bi * 3 + 2]) / L, nx = dz, nz = -dx;   // side -1 (L) as in the loop
        const g = ST.groundAt(x, z); if (g == null) continue;
        this.pl.add('utility_pole', [x, g - 0.05, z], [dx, 0, dz], [nx, 0, nz]);
        if (box) { this.A.metal.obox([x + nx * 0.2, g + 2.5, z + nz * 0.2], [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.2, 0.35, 0.1, [0.9, 0.9, 0.88], 1);   // white-grey meter box (OWNER1812_15)
          for (const [y, c, sd] of [[1.4, [0.9, 0.85, 0.2], 1], [1.65, [0.9, 0.9, 0.88], -1], [1.2, [0.2, 0.45, 0.8], -1]]) this.A.lasayPaint.obox([x + dx * sd * 0.03 - nx * 0.13, g + y, z + dz * sd * 0.03 - nz * 0.13], [dx, 0, dz], [0, 1, 0], [nx, 0, nz], 0.07, 0.06, 0.01, c, 1); }
        const P = { x, y: g - 0.05, z, dx, dz, nx, nz, road: tr }, sOf = (q) => this.tcd(q.x, q.z).s, s0 = sOf(P);
        let k = this.poles.findIndex(q => q.road === tr && sOf(q) > s0); if (k < 0) k = this.poles.length; this.poles.splice(k, 0, P);
      }
    }
    // ---- street life at shopfronts: modern scooters nose-in in rows on the terraces (NOTES §5, §10: ~0.8 / m in the
    // bar cluster), stools at cafés, crates, gas, plants. Vintage Cubs kept to one or two.
    let cubs = 0;
    const onGround = (x, z) => { const g = ST.groundAt(x, z); return g; };
    for (const f of this.fronts) {
      const e = f.e, Rr = rng(Math.floor(f.p[0] * 13 + f.p[2] * 7));
      const clus = (f.s >= BAR_S[0] && f.s <= BAR_S[1]) || f.s > 240 || f.cat === 'bar';
      const miy = f.venue === 'miyaen', uc0 = (f.p[0] - e.ax) * e.dx + (f.p[2] - e.az) * e.dz;   // gate g3 (a): MIYAEN has 3 bikes, on the RIGHT only (u 0.4-2.8 from the arch corner)
      const fill = miy ? 1 : clus ? 0.6 + Rr() * 0.3 : 0.25;
      const W = f.W + 0.8, nSlots = Math.floor(W / 0.8);
      for (let k = 0; k < nSlots; k++) {
        if (Rr() > fill) continue;
        if (miy && (uc0 + (-W / 2 + 0.4 + k * 0.8) < 0.4 || uc0 + (-W / 2 + 0.4 + k * 0.8) > 2.8)) continue;
        if (miy && (this._miyN = (this._miyN || 0) + 1) > 3) continue;   // g8: hard limit 3 (u range alone let 4 slots in)
        if (miy) { const u = -W / 2 + 0.4 + k * 0.8, o = 1.8, x = f.p[0] + e.dx * u + e.nx * o, z = f.p[2] + e.dz * u + e.nz * o, g = onGround(x, z); if (g == null) continue; this.pl.addYaw(SCOOTERS[k % 2], x, g, z, Math.atan2(e.nx, e.nz) + (Rr() - 0.5) * 0.12, 1, MOTO[Math.floor(Rr() * MOTO.length)]); continue; }
        const u = -W / 2 + 0.4 + k * 0.8 + (Rr() - 0.5) * 0.1;
        const o = Math.max(1.25, (f.sd || 0) + 1.0);
        const x = f.p[0] + e.dx * u + e.nx * o, z = f.p[2] + e.dz * u + e.nz * o;
        const gN = onGround(f.p[0] + e.dx * u + e.nx * (o - 0.85), f.p[2] + e.dz * u + e.nz * (o - 0.85)), gT = onGround(f.p[0] + e.dx * u + e.nx * (o + 0.85), f.p[2] + e.dz * u + e.nz * (o + 0.85));
        if (gN == null || gT == null || Math.abs(gN - gT) > 0.2) continue;   // must stand on one terrace level
        const yaw = Math.atan2(e.nx, e.nz) + (Rr() - 0.5) * 0.12;            // nose to the façade, tail to the road
        let m = SCOOTERS[Math.floor(Rr() * SCOOTERS.length)]; if (cubs < 2 && Rr() < 0.04) { m = 'underbone'; cubs++; }
        if (!this.kit.mods[m]) m = 'motorbike';
        this.pl.addYaw(m, x, Math.max(gN, gT), z, yaw, 1, MOTO[Math.floor(Rr() * MOTO.length)]);
      }
      const P = (u, o) => [f.p[0] + e.dx * u + e.nx * o, f.p[2] + e.dz * u + e.nz * o];
      const oP = Math.max(0.5, (f.sd || 0) + 0.3);
      if (f.cat === 'breakfast') this._bkShop(f, Rr, onGround);   // §11.2 #11: open-hours props (tables, stools, stove, smoke)
      else if (f.cat === 'cafe' && Rr() < 0.5) { // café spill-out: low tables + stools on the terrace
        const col = PLASTIC[Math.floor(Rr() * PLASTIC.length)];
        for (let k = 0; k < 2; k++) { const [x, z] = P(-f.W / 2 + 0.6 + k * 1.3, 0.75); const y = onGround(x, z); if (y == null) continue; this.pl.addYaw('table_low', x, y, z, Rr(), 1, col);
          for (let s = 0; s < 3; s++) { const a = Rr() * 6.28, sx = x + Math.cos(a) * 0.55, sz = z + Math.sin(a) * 0.55, sy = onGround(sx, sz); if (sy != null) this.pl.addYaw('stool', sx, sy, sz, Rr(), 1, col); } }
      } else if (Rr() < 0.45) { // stacked beer crates by the shutter
        const [x, z] = P(f.W / 2 - 0.45, oP); const y = Math.hypot(x - POLE_PIN[0][2], z - POLE_PIN[0][3]) < 3 ? null : onGround(x, z); if (y != null) { const yaw = Math.atan2(e.dx, e.dz), c = CRATE[Math.floor(Rr() * CRATE.length)];   /* g33 A2: no crates at the No. 71 pole foot */
          const nS = 1 + Math.floor(Rr() * 3); for (let k = 0; k < nS; k++) this.pl.addYaw('crate', x, y + k * 0.285, z, yaw + (Rr() - 0.5) * 0.08, 1, c); }
      }
      if (Rr() < 0.25) { const [x, z] = P(-f.W / 2 + 0.35, oP); const y = onGround(x, z); if (y != null) this.pl.addYaw('gas_cylinder', x, y, z, Rr() * 6); }
      if (Rr() < 0.6) { const [x, z] = P(f.W / 2 + 0.2, 0.3); const y = onGround(x, z); if (y != null) this.pl.addYaw(Rr() < 0.5 ? 'styro_planter' : 'pot_plant', x, y, z, Math.atan2(e.dx, e.dz), 1 + Rr() * 0.3, [0.9, 1, 0.9]); }
      if (Rr() < 0.6) { const [x, z] = P(-f.W / 2 - 0.35, 0.35); const y = onGround(x, z); if (y != null) this.pl.addYaw('pot_plant', x, y, z, Rr() * 6, 1 + Rr() * 0.4, [0.9, 1, 0.9]); }
      // venue extras: red-stool crowd seating along both kerbs (soy-milk shop), tile eave
      const v = f.venue ? VENUES.find(q => q.key === f.venue) : null;
      if (v && v.stools) this._stoolCrowd(f, f.face === 'link' ? Math.round(v.stools * 0.62) : f.face ? Math.round(v.stools * 0.38) : v.stools, Rr, v, !f.face || f.face === 'link');
      if (v && v.eave) { // clay-tile pent eave over the fascia (0.6 m out) with downlights (NOTES §11.2 #1b)
        this.A.tile.obox([f.p[0] + e.nx * 0.35, f.y + 3.62, f.p[2] + e.nz * 0.35], [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], f.W / 2 + 0.5, 0.07, 0.35, [0.85, 0.45, 0.3], 1);
        for (const a of [-0.3, 0, 0.3]) this.glows.push({ p: [f.p[0] + e.dx * a * f.W + e.nx * 0.5, f.y + 3.52, f.p[2] + e.dz * a * f.W + e.nz * 0.5], r: 0.07, mat: 'glow' });
        this.glows.push({ p: [f.p[0] - e.dx * (f.W / 2 + 0.2) + e.nx * 0.3, f.y + 2.95, f.p[2] - e.dz * (f.W / 2 + 0.2) + e.nz * 0.3], r: 0.25, mat: 'glow' });
      }
    }
    // ---- villas / colonials: front gardens where there is ground (not on the terraces)
    for (const b of list) {
      if (b.archType !== 'villa' && b.archType !== 'old') continue;
      const Rr = rng((b.id || 5) * 31), xs = b.xs, n = xs.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 3) continue;
        const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx;
        for (let u = 0.8; u < L - 0.6; u += 1.4 + Rr() * 1.6) {
          const o = 0.7 + Rr() * 1.0, x = ax + dx * u + nx * o, z = az + dz * u + nz * o;
          if (this.roads.query(x, z, 1.5) || ST.groundAt(x, z) != null || list.some(bb => bb !== b && bb.bb && pip(x, z, bb.xs))) continue;
          const kind = Rr(); const y = this.hf.height(x, z);
          if (kind < 0.5) this.pl.addYaw('hydrangea', x, y, z, Rr() * 6.28, 0.8 + Rr() * 0.6, Rr() < 0.5 ? [0.75, 0.85, 1.25] : [1.15, 0.8, 1.05]);
          else if (kind < 0.75) this.pl.addYaw('fern', x, y, z, Rr() * 6.28, 0.7 + Rr() * 0.5, [0.9, 1, 0.85]);
          else this.pl.addYaw('shrub', x, y, z, Rr() * 6.28, 0.8 + Rr() * 0.5, [0.85, 1, 0.85]);
        }
      }
    }
    // ---- grass tufts at building bases on bare ground only
    for (const b of list) {
      const xs = b.xs, n = xs.length / 2, Rr = rng((b.id || 3) * 77);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(xs[j * 2] - xs[i * 2], xs[j * 2 + 1] - xs[i * 2 + 1]); if (L < 1) continue;
        const dx = (xs[j * 2] - xs[i * 2]) / L, dz = (xs[j * 2 + 1] - xs[i * 2 + 1]) / L;
        for (let u = 0.3; u < L; u += 0.9 + Rr() * 1.8) { const x = xs[i * 2] + dx * u + dz * 0.25, z = xs[i * 2 + 1] + dz * u - dx * 0.25; if (this.roads.query(x, z, 0.3) || ST.groundAt(x, z) != null) continue; this.pl.addYaw('grass_tuft', x, this.hf.height(x, z) - 0.05, z, Rr() * 6, 0.6 + Rr() * 0.8, [0.85 + Rr() * 0.2, 1, 0.8]); } }
    }
  }
  // red plastic stools (0.3 m) along both kerbs around a venue: the night crowd seating (NOTES §11.2 #1)
  _stoolCrowd(f, n, Rr, v = null, opp = true) {
    const e = f.e, ST = this.street, red = [0.75, 0.08, 0.06], cols = (v && v.stoolCols) || [red];
    const span = f.face ? Math.max(4, f.W + 1.5) : 18;   // stone corner: along its own face only (video 11:40-11:47)
    let placed = 0;
    for (let k = 0; k < n * 4 && placed < n; k++) {
      const u = (Rr() - 0.5) * span, o = (f.sd || 0) + (f.face ? 0.5 + Rr() * 2.6 : 1.6 + Rr() * 1.2), x = f.p[0] + e.dx * u + e.nx * o, z = f.p[2] + e.dz * u + e.nz * o;
      let y = ST.groundAt(x, z);
      if (y == null && f.face) { const q = this.roads.query(x, z, 0); if (q && o < (f.sd || 0) + 4.2) y = q.y; }   // spill over the kerb onto the road edge
      if (y == null) continue;
      this.pl.addYaw('stool', x, y, z, Rr() * 6, 0.85, cols[Math.floor(Rr() * cols.length)]); placed++;
    }
    if (!opp) return;
    // the opposite kerb as well
    const q = this.roads.query(f.p[0] + e.nx * 6, f.p[2] + e.nz * 6, 2);
    if (q) for (let k = 0; k < (f.face ? Math.round(n / 3) : n); k++) {
      const u = (Rr() - 0.5) * 14, o = q.road.w + 2.6 + Rr() * 1.0, x = f.p[0] + e.dx * u + e.nx * ((f.sd || 0) + o), z = f.p[2] + e.dz * u + e.nz * ((f.sd || 0) + o);
      const y = ST.groundAt(x, z); if (y == null) continue; this.pl.addYaw('stool', x, y, z, Rr() * 6, 0.85, red);
    }
  }

  // ---------------------------------------------------------------- signs (one atlas, three night materials)
  _drawSign(g, x, y, W, H, sg) {
    const { name, sub, bg, fg, style } = sg;
    g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip();
    const clear = bg === 'transparent';   // cut-out letters (alpha-tested): no panel behind the text
    if (!clear) { g.fillStyle = bg; g.fillRect(x, y, W, H); }
    // fascia boxes are not 4:1: squeeze / widen the lettering so it keeps its shape once the slot is stretched over the box
    const kA = Math.min(2.4, Math.max(0.4, 4 / (sg.aspect || 4))), cx = x + W / 2;
    if (Math.abs(kA - 1) > 0.02) { g.translate(cx, 0); g.scale(kA, 1); g.translate(-cx, 0); x = cx - W / (2 * kA); W = W / kA; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // Georgia has no precomposed Vietnamese letters (Ầ, Ữ...): Chrome then decomposes them ("Â`"). Times New Roman has them.
    const SERIF = /[\u0102\u0103\u0110\u0111\u01A0-\u01B0\u1EA0-\u1EF9]/.test((name || '') + (sub || '')) ? '"Times New Roman", serif' : 'Georgia, "Times New Roman", serif';
    const fit = (txt, font, max, size) => { let fs = size; g.font = font.replace('$', fs); while (g.measureText(txt).width > max && fs > 10) { fs -= 2; g.font = font.replace('$', fs); } return fs; };
    // per-sign typeface override (owner: "the font must match too"): sg.font = CSS font with '$' for the size (e.g. '$px Georgia, serif'),
    // sg.weight = prepended weight ('700'), sg.tracking = letter-spacing in px (canvas letterSpacing, Chrome 99+); sg.subFont likewise for the sub line.
    // Absent -> every sign draws exactly as before.
    const NF = def => sg.font ? (sg.weight ? sg.weight + ' ' : '') + sg.font : def, SF = def => sg.subFont || def;
    const hasLS = sg.tracking != null && 'letterSpacing' in g, TR = on => { if (hasLS) g.letterSpacing = on ? sg.tracking + 'px' : '0px'; }, tx = hasLS ? sg.tracking / 2 : 0;   // tx: re-centre (trailing spacing)
    if (sg.layout === 'annhan') {   // g22 ARCH-TRAMMEN: KHÁCH SẠN 24/24 AN NHÀN fascia as drawn on the board (ref OWNER_tcd_streetlevel_day_anNhan_mexican)
      const F = '800 $px "Segoe UI", Arial';
      g.textAlign = 'left'; fit('KHÁCH SẠN', '700 $px "Segoe UI", Arial', W * 0.26, Math.round(H * 0.2)); g.fillStyle = '#ffffff'; g.fillText('KHÁCH SẠN', x + W * 0.03, y + H * 0.2);
      fit('24/24', F, W * 0.3, Math.round(H * 0.5)); g.fillStyle = '#f6d23c'; g.fillText('24/24', x + W * 0.03, y + H * 0.58);
      g.textAlign = 'center'; fit('AN NHÀN', F, W * 0.6, Math.round(H * 0.56)); g.fillStyle = '#ffffff'; g.fillText('AN NHÀN', x + W * 0.67, y + H * 0.48);
      fit(sub || '', '600 $px "Segoe UI", Arial', W * 0.5, Math.round(H * 0.12)); g.fillText(sub || '', x + W * 0.67, y + H * 0.86);
      g.strokeStyle = '#e9e2c0'; g.globalAlpha = 0.6; g.lineWidth = 3; g.strokeRect(x + 3, y + 3, W - 6, H - 6); g.globalAlpha = 1;
      g.restore(); return;
    }
    if (sg.layout === 'optic') {   // g25 ARCH-TRAMMEN: Kính ANH LỢI optician board (OWNER1812_08): logo + OPTIC top-left, script Kính, big ANH LỢI, address line
      g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, W - 10, H - 10); g.globalAlpha = 1;
      g.fillStyle = fg; g.beginPath(); g.arc(x + W * 0.07, y + H * 0.22, H * 0.11, Math.PI, 0); g.lineTo(x + W * 0.07 + H * 0.11, y + H * 0.3); g.lineTo(x + W * 0.07 - H * 0.11, y + H * 0.3); g.closePath(); g.fill();   // logo (house-arch mark)
      g.textAlign = 'left'; fit('OPTIC', '700 $px "Segoe UI", Arial', W * 0.12, Math.round(H * 0.11)); g.fillText('OPTIC', x + W * 0.035, y + H * 0.4);
      fit('Kính', 'italic 700 $px "Segoe Script", "Brush Script MT", cursive', W * 0.18, Math.round(H * 0.34)); g.fillStyle = '#b07a2e'; g.fillText('Kính', x + W * 0.17, y + H * 0.34);
      g.textAlign = 'center'; fit('ANH LỢI', '800 $px "Times New Roman", serif', W * 0.62, Math.round(H * 0.5)); g.fillStyle = fg; g.fillText('ANH LỢI', x + W * 0.62, y + H * 0.56);
      fit(sub || '', '600 $px "Segoe UI", Arial', W * 0.7, Math.round(H * 0.1)); g.fillText(sub || '', x + W * 0.55, y + H * 0.88);
      g.restore(); return;
    }
    if (sg.layout === 'tmLogo') {   // T2 ARCH-TRAMMEN2: TRẠM MEN round badge (owner day 18/12 crop: scalloped red rosette, cream hop/mountain mark, dark ribbon "TRẠM MEN"); drawn, not a photo crop
      const cy = y + H / 2, r = H * 0.47, cxL = x + W / 2, N = 16;
      g.beginPath(); for (let i = 0; i <= N * 8; i++) { const t = i / (N * 8) * Math.PI * 2, rr = r * (0.93 + 0.07 * Math.cos(t * N)); g.lineTo(cxL + Math.cos(t) * rr, cy + Math.sin(t) * rr); } g.closePath();
      g.fillStyle = sg.ring || '#5a1410'; g.fill(); g.save(); g.scale(1, 1); g.beginPath(); g.arc(cxL, cy, r * 0.82, 0, Math.PI * 2); g.fillStyle = fg; g.fill(); g.restore();
      g.fillStyle = sg.mark || '#f3e6c8'; g.beginPath(); g.moveTo(cxL - r * 0.5, cy + r * 0.12); g.lineTo(cxL - r * 0.15, cy - r * 0.42); g.lineTo(cxL + r * 0.02, cy - r * 0.18); g.lineTo(cxL + r * 0.18, cy - r * 0.5); g.lineTo(cxL + r * 0.52, cy + r * 0.12); g.closePath(); g.fill();   // peaks / hop mark
      g.fillStyle = fg; g.beginPath(); g.moveTo(cxL - r * 0.1, cy - r * 0.1); g.lineTo(cxL + r * 0.02, cy - r * 0.02); g.lineTo(cxL + r * 0.12, cy - r * 0.16); g.lineTo(cxL + r * 0.3, cy + r * 0.12); g.lineTo(cxL - r * 0.3, cy + r * 0.12); g.closePath(); g.fill();
      g.fillStyle = sg.ribbon || '#1c1210'; g.fillRect(cxL - r * 0.78, cy + r * 0.16, r * 1.56, r * 0.34);   // ribbon
      g.textAlign = 'center'; fit(name || '', '800 $px "Segoe UI", Arial', r * 1.4, Math.round(r * 0.28)); g.fillStyle = sg.mark || '#f3e6c8'; g.fillText(name || '', cxL, cy + r * 0.34);
      g.restore(); return;
    }
    if (style === 'letters') {
      if (sg.outline) { TR(true); fit(name, NF("700 $px \"Segoe UI\", Arial"), W - 30, Math.round(96 * (sg.fs || 1))); g.lineJoin = 'round'; g.lineWidth = sg.outlineW || 7; g.strokeStyle = sg.outline; g.strokeText(name, x + W / 2 + tx, y + H * (sg.fs ? 0.52 : 0.4)); TR(false); }   // T2: dark edge round white channel letters (TRẠM MEN)
      TR(true); const fs0 = fit(name, NF("700 $px \"Segoe UI\", Arial"), W - 30, Math.round(96 * (sg.fs || 1))); g.fillStyle = fg; g.fillText(name, x + W / 2 + tx, y + H * (sg.fs ? 0.52 : 0.4)); TR(false);   // sg.fs: glyph scale (MIYAEN: caps ~90 % of the board height)
      if (sub) { fit(sub, SF('600 $px "Segoe UI", Arial'), W * 0.45, 20); g.fillText(sub, x + W / 2, y + H * 0.86); }
    } else if (style === 'neon') {
      TR(true); fit(name, NF('italic 700 $px "Segoe Script", "Brush Script MT", cursive'), W - 40, 64);
      g.shadowColor = fg; g.shadowBlur = 14; g.strokeStyle = fg; g.lineWidth = 3; g.strokeText(name, x + W / 2, y + H * 0.42);
      g.fillStyle = fg; g.fillText(name, x + W / 2, y + H * 0.42); g.globalAlpha = 0.4; g.fillStyle = '#ffffff'; g.fillText(name, x + W / 2, y + H * 0.42); g.globalAlpha = 1; g.shadowBlur = 0; TR(false);   // tube colour with a pale core (was pure white: read as a white blob at night)
      fit(sub || '', SF('600 $px "Segoe UI", Arial'), W - 60, 18); g.fillStyle = fg; g.globalAlpha = 0.85; g.fillText(sub || '', x + W / 2, y + H * 0.82); g.globalAlpha = 1;
    } else if (style === 'gold') {
      const gr = g.createLinearGradient(0, y, 0, y + H); gr.addColorStop(0, '#f6dc8c'); gr.addColorStop(0.5, fg); gr.addColorStop(1, '#8a6420');
      g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 6, y + 6, W - 12, H - 12);
      TR(true); fit(name.toUpperCase(), NF('700 $px ' + SERIF), W - 50, 58); g.fillStyle = gr; g.fillText(name.toUpperCase(), x + W / 2 + tx, y + H * 0.45); TR(false);
      fit(sub || '', SF('600 $px ' + SERIF), W - 60, 17); g.fillStyle = fg; g.fillText((sub || '').toUpperCase(), x + W / 2, y + H * 0.82);
    } else {
      g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, W - 14, H - 14); g.globalAlpha = 1;
      TR(true); fit(name, NF(style === 'board' ? '700 $px ' + SERIF : '800 $px "Segoe UI", Arial'), W - 40, 60); g.fillStyle = fg; g.fillText(name, x + W / 2 + tx, y + H * 0.42); TR(false);
      fit(sub || '', SF('600 $px "Segoe UI", Arial'), W - 60, 19); g.globalAlpha = 0.9; g.fillText(sub || '', x + W / 2, y + H * 0.8); g.globalAlpha = 1;
    }
    if (!clear) for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.05})`; g.fillRect(x + Math.random() * W, y + Math.random() * H, 2 + Math.random() * 20, 1 + Math.random() * 4); }
    g.restore();
  }
  _signMesh() {
    if (!this.signs.length) return;
    const SW = 512, SH = 128, COLS = 4, cv = document.createElement('canvas'); cv.width = SW * COLS; cv.height = SH * SIGN_ROWS; const g = cv.getContext('2d');
    (this.signList || []).forEach((sg, i) => { if (sg) this._drawSign(g, (i % COLS) * SW, Math.floor(i / COLS) * SH, SW, SH, sg); });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (!this.signMats) {
      const mk = (name) => { const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.name = name; return m; };   // tcd-stageC: sign face is coplanar with the front of its dark back panel (frame obox o-0.07 +-0.07) -> z-fight stipple at distance; pull the face forward
      this.signMats = { lightbox: mk('A_sign_lightbox'), pale: mk('A_sign_pale'), board: mk('A_sign_board'), letters: mk('A_sign_letters'), neon: mk('A_sign_neon'), gold: mk('A_sign_gold'), lettersNF: mk('A_sign_letters_nightfg') };
      this.signMats.letters.alphaTest = 0.15; this.signMats.neon.alphaTest = 0.15; this.signMats.lettersNF.alphaTest = 0.15;   // cut-out letters; low threshold so thin strokes survive the mips
    } else for (const m of Object.values(this.signMats)) { m.map.dispose(); m.map = t; m.emissiveMap = t; m.needsUpdate = true; }
    this.signMat = this.signMats.lightbox;
    const accs = { lightbox: new Acc(), pale: new Acc(), board: new Acc(), letters: new Acc(), neon: new Acc(), gold: new Acc(), lettersNF: new Acc() }, frame = new Acc();
    // sg.nightFg ('letters' signs): letters drawn in fg (day colour) and given the nightFg colour as glow + tint at night (MIYAEN: white #f2f4f7 by day, gold at night)
    const nfSg = (this.signList || []).find(q => q && q.nightFg && q.style === 'letters'); if (nfSg) this.signNightFg = new THREE.Color(nfSg.nightFg);
    this._nfVenue = VENUES.find(v => v && v.facade === 'miyaen') || null;   // owner: MIYAEN letters turn yellow from opening (lightsFrom 16.5), not only at night (venueNight)
    if (this.signNightFg) this.signMats.lettersNF.emissive.copy(this.signNightFg);
    for (const s of this.signs) {
      // edge handedness: the UVs below assume n = (dz, -dx) (edge direction runs to the viewer's LEFT when facing the
      // wall); edges whose normal was flipped outward have the opposite handedness and would read mirrored
      const e = s.e, i = s.entry, flip = e.dx * e.nz - e.dz * e.nx > 0;
      let u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS, v1 = 1 - Math.floor(i / COLS) / SIGN_ROWS, v0 = v1 - 1 / SIGN_ROWS;
      if (flip && !s.blade) [u0, u1] = [u1, u0];
      if (flip && s.blade) [v0, v1] = [v1, v0];
      const sgE = (this.signList || [])[s.entry], acc = (s.style === 'letters' && sgE && sgE.nightFg ? accs.lettersNF : accs[s.style]) || accs.lightbox, P = (u, y, o) => this._P(e, u, y, o), o = s.o ?? 0.14;
      if (s.box) {   // framed fascia box (lots): body with side returns / top / soffit in the board colour, a dark rim, the face inset
        const d = s.box, ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz], rim = 0.045, of = d + 0.008, rc = s.body.map(v => v * 0.55);
        frame.obox(P(s.u, s.y + s.h / 2, d / 2), ex, ey, ez, s.w / 2, s.h / 2, d / 2, s.body, 2);
        for (const sy of [-1, 1]) frame.obox(P(s.u, s.y + s.h / 2 + sy * (s.h / 2 - rim / 2), of), ex, ey, ez, s.w / 2 + 0.01, rim / 2, 0.018, rc, 2);
        for (const sx of [-1, 1]) frame.obox(P(s.u + sx * (s.w / 2 - rim / 2), s.y + s.h / 2, of), ex, ey, ez, rim / 2, s.h / 2, 0.018, rc, 2);
        if (i >= 0) acc.quad(P(s.u - s.w / 2 + rim, s.y + rim, of), P(s.u + s.w / 2 - rim, s.y + rim, of), P(s.u + s.w / 2 - rim, s.y + s.h - rim, of), P(s.u - s.w / 2 + rim, s.y + s.h - rim, of), [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], [1, 1, 1], ez);
        continue;
      }
      if (s.blade) { // vertical box projecting 0.6 m from the wall: both faces carry the name, read bottom-to-top
        const ex = [e.nx, 0, e.nz], c = P(s.u, s.y + s.h / 2, 0.25 + s.w / 2 + 0.1);
        const Q = (a, y, side) => [c[0] + ex[0] * a + e.dx * side * 0.06, c[1] + y, c[2] + ex[2] * a + e.dz * side * 0.06];
        for (const sd of [-1, 1]) acc.quad(Q(-s.w / 2, -s.h / 2, sd), Q(s.w / 2, -s.h / 2, sd), Q(s.w / 2, s.h / 2, sd), Q(-s.w / 2, s.h / 2, sd), sd > 0 ? [[u0, v1], [u0, v0], [u1, v0], [u1, v1]] : [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], [1, 1, 1], [e.dx * sd, 0, e.dz * sd]);
        frame.obox(c, ex, [0, 1, 0], [e.dx, 0, e.dz], s.w / 2 + 0.03, s.h / 2 + 0.03, 0.05, [0.2, 0.2, 0.22], 2);
        frame.obox(P(s.u, s.y + s.h * 0.8, 0.16), ex, [0, 1, 0], [e.dx, 0, e.dz], 0.16, 0.03, 0.03, [0.15, 0.15, 0.15], 2);
        continue;
      }
      acc.quad(P(s.u - s.w / 2, s.y, o), P(s.u + s.w / 2, s.y, o), P(s.u + s.w / 2, s.y + s.h, o), P(s.u - s.w / 2, s.y + s.h, o), [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], [1, 1, 1], [e.nx, 0, e.nz]);
      const cut = s.style === "letters" || (this.signList[i] && this.signList[i].bg === "transparent");   // cut-out letters: no back panel
      if (!cut) frame.obox(P(s.u, s.y + s.h / 2, o - 0.07), [e.dx, 0, e.dz], [0, 1, 0], [e.nx, 0, e.nz], s.w / 2 + 0.04, s.h / 2 + 0.04, 0.07, [0.22, 0.22, 0.24], 2);
    }
    for (const [k, acc] of Object.entries(accs)) { const geo = acc.geometry(); if (!geo) continue; const m = new THREE.Mesh(geo, this.signMats[k]); m.name = 'arch:signs:' + k; m.castShadow = true; this.group.add(m); }
    const fg = frame.geometry(); if (fg) { const fm = new THREE.Mesh(fg, this.M.concrete); fm.castShadow = true; fm.receiveShadow = true; fm.name = 'arch:signframes'; this.group.add(fm); }
  }
  // original invented mural panels (forest green / sunflower yellow / cherry pink; NOTES §8, §9 item 11) + painted branches
  _muralTex() {
    if (this._mt) return this._mt;
    const S = 512, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2; const g = cv.getContext('2d'); const R = rng(321);
    const pal = ['#2f5d3a', '#f2c230', '#e86a8a', '#f4efe2', '#3f7f9a', '#c9442a'];
    for (let d = 0; d < 4; d++) {
      const x0 = d * S; g.fillStyle = pal[[3, 0, 1, 4][d]]; g.fillRect(x0, 0, S, S);
      for (let k = 0; k < 4; k++) { g.fillStyle = pal[(d + k) % 3]; g.beginPath(); g.moveTo(x0, S); for (let x = 0; x <= S; x += 16) g.lineTo(x0 + x, S * (0.55 + 0.1 * k) + Math.sin(x / 60 + k * 2 + d) * 30); g.lineTo(x0 + S, S); g.fill(); }
      for (let k = 0; k < 9; k++) { const px = x0 + R() * S, py = S * 0.45 + R() * S * 0.35, h = 50 + R() * 90; g.fillStyle = d === 0 ? '#1f3d26' : '#2f5d3a'; g.beginPath(); g.moveTo(px, py - h); g.lineTo(px - h * 0.3, py); g.lineTo(px + h * 0.3, py); g.fill(); }
      g.fillStyle = pal[(d + 1) % 3]; g.beginPath(); g.arc(x0 + S * (0.2 + 0.6 * R()), S * 0.22, 40 + R() * 25, 0, 6.3); g.fill();
      for (let k = 0; k < 26; k++) { const fx = x0 + R() * S, fy = S * 0.7 + R() * S * 0.28, r = 6 + R() * 10; g.fillStyle = pal[[1, 2, 3, 5][k % 4]]; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(fx + Math.cos(q * 1.26) * r, fy + Math.sin(q * 1.26) * r, r * 0.6, 0, 6.3); g.fill(); } g.fillStyle = '#f2c230'; g.beginPath(); g.arc(fx, fy, r * 0.45, 0, 6.3); g.fill(); }
    }
    // slot 4 (second row): white painted blossom branches on transparent, for the fork house walls
    g.clearRect(0, S, S * 4, S);
    g.strokeStyle = '#f6f2ea'; g.fillStyle = '#fbf8f2'; g.lineCap = 'round';
    const br = (x, y, a, len, w, dep) => { if (dep > 5 || len < 6) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (R() - 0.5) * 20, (y + y2) / 2 + (R() - 0.5) * 20, x2, y2); g.stroke();
      if (dep > 2) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x2 + (R() - 0.5) * 14, y2 + (R() - 0.5) * 14, 3 + R() * 4, 0, 6.3); g.fill(); }
      br(x2, y2, a - 0.3 - R() * 0.4, len * 0.72, w * 0.7, dep + 1); br(x2, y2, a + 0.3 + R() * 0.4, len * 0.7, w * 0.7, dep + 1); };
    for (let k = 0; k < 4; k++) br(k * S + 10, S + S * 0.9, -0.5 - R() * 0.3, 120, 9, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, alphaTest: 0.4, transparent: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.name = 'A_mural';
    return (this._mt = m);
  }
  _muralMesh() {
    if (!this.murals.length) return;
    const acc = new Acc();
    for (const q of this.murals) {
      const e = q.e, d = q.id % 4, branch = q.id >= 4, v0 = branch ? 0 : 0.5, v1 = branch ? 0.5 : 1, P = (u, y) => this._P(e, u, y, q.o);
      let u0 = d / 4, u1 = u0 + 0.25; if (e.dx * e.nz - e.dz * e.nx < 0) [u0, u1] = [u1, u0];   // same handedness rule as signs
      acc.quad(P(q.u0, q.y0), P(q.u1, q.y0), P(q.u1, q.y1), P(q.u0, q.y1), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [1, 1, 1], [e.nx, 0, e.nz]);
    }
    const m = new THREE.Mesh(acc.geometry(), this._muralTex()); m.name = 'arch:murals'; m.receiveShadow = true; this.group.add(m);
  }
  // festoon globes (0.08 m every 0.5 m, NOTES §10) + lanterns: instanced, distance-culled like the small props
  _glowMesh() {
    const pts = [], red = [];
    this.festoonWire = [];
    for (const f of this.festoons) {
      const e = f.e, a = this._P(e, f.u0 + 0.1, f.y, f.o), b = this._P(e, f.u1 - 0.1, f.y, f.o), L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(L / 0.5));
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] - 0.25 * 4 * t * (1 - t) - 0.06, a[2] + (b[2] - a[2]) * t], r: 0.045 }); }
      this.festoonWire.push([a, b, 0.25]);
      // and a drop back to the façade corners
      this.festoonWire.push([this._P(e, f.u0 + 0.1, f.y + 0.15, 0.02), a, 0.05], [this._P(e, f.u1 - 0.1, f.y + 0.15, 0.02), b, 0.05]);
    }
    this.festGlobes = pts.length;
    for (const q of this.glows) (q.mat === 'red' ? red : pts).push(q);
    this.glowCount = pts.length;
    const geo = new THREE.IcosahedronGeometry(1, 1), cyl = new THREE.CylinderGeometry(0.85, 0.85, 1.2, 10, 1);
    const mkI = (g, mat, list, name, sy = 1) => {
      if (!list.length) return; const im = new THREE.InstancedMesh(g, mat, list.length), m = new THREE.Matrix4();
      list.forEach((q, i) => { m.makeScale(q.r, q.r * sy, q.r); m.setPosition(q.p[0], q.p[1], q.p[2]); im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true; im.castShadow = false; im.name = name; im.computeBoundingSphere();
      im.userData.cull = { m: im.instanceMatrix.array.slice(), c: null, n: list.length, R0: 0, R: 90 };
      this.group.add(im);
    };
    mkI(geo, this.glowMat, pts, 'arch:festoon');
    mkI(cyl, this.redMat, red, 'arch:lanterns_red');
  }

  _wires() {
    // cable bundles between consecutive poles along each road + service drops to nearby facades
    const P = this.poles;
    const pos = [];
    const R = rng(77);
    const tube = (a, b, sag, r, seg = 14) => {
      let prev = null;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
        const cur = [x, y, z];
        if (prev) {
          // a flat cross ribbon pair (two quads at right angles) - cheap and readable at any angle
          const dx = cur[0] - prev[0], dy = cur[1] - prev[1], dz = cur[2] - prev[2], l = Math.hypot(dx, dy, dz) || 1;
          const sx = -dz / l * r, sz = dx / l * r;
          for (const [ox, oy, oz] of [[sx, 0, sz], [0, r, 0]]) pos.push(prev[0] - ox, prev[1] - oy, prev[2] - oz, cur[0] - ox, cur[1] - oy, cur[2] - oz, cur[0] + ox, cur[1] + oy, cur[2] + oz,
            prev[0] - ox, prev[1] - oy, prev[2] - oz, cur[0] + ox, cur[1] + oy, cur[2] + oz, prev[0] + ox, prev[1] + oy, prev[2] + oz);
        }
        prev = cur;
      }
    };
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1]; if (a.road !== b.road || Math.hypot(a.x - b.x, a.z - b.z) > 45) continue;
      // MV conductors on the crossarm
      for (const o of [-0.85, 0, 0.85]) tube([a.x + a.dx * 0 + a.nx * o * 0 + a.dx * 0, a.y + 8.2, a.z], [b.x, b.y + 8.2, b.z], 0.35, 0.012);
      // the telecom bundle: 6-12 cables at 5.0-5.8 m with different sags
      const nc = 6 + Math.floor(R() * 7);
      for (let k = 0; k < nc; k++) { const h = 5.0 + R() * 0.8, sag = 0.4 + R() * 0.9, off = (R() - 0.5) * 0.3; tube([a.x + a.nx * off, a.y + h, a.z + a.nz * off], [b.x + b.nx * off, b.y + h, b.z + b.nz * off], sag, 0.009 + R() * 0.008); }
    }
    for (const f of this.fronts) { // service drop to the nearest pole
      let best = null, bd = 40; for (const p of P) { const d = Math.hypot(p.x - f.p[0], p.z - f.p[2]); if (d < bd) { bd = d; best = p; } }
      if (best) tube([best.x, best.y + 5.4, best.z], [f.p[0] + f.e.nx * 0.1, f.y + 4.6, f.p[2] + f.e.nz * 0.1], 0.3, 0.008, 10);
    }
    for (const [a, b, sag] of this.festoonWire || []) tube(a, b, sag, 0.006, 10);
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.6, side: THREE.DoubleSide })); m.name = 'arch:wires'; m.castShadow = true; this.group.add(m);
  }
}
