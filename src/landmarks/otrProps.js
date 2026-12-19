// otrProps.js: owner ARCH-OTR-PROPS. Movable/loose contents of the On The Rocks bar: back-bar bottles (instanced), bar
// stools, counter items, dining sets, the lounge (black leather tufted sofa, club chairs, 1.2 x 0.6 m frosted glass
// table), second-room table, candles, plants, cushions, garden-nook set.
//
// HOOK (to be added by ARCH-OTR in onTheRocks.js, after the shell is built, before B.build):
//   const props = buildOtrProps({ sx, FLOOR, CEIL, IX0, IX1, IZ0, IZ1, BX0, BX1, CTZ0, CTZ1, BKZ1, BB0, BB1, shelfY, SRX0, PZ, GX0, NX1, D, CZ1 });
//   grp.add(props);  (night: call props.userData.setLit(bar) inside setLit; colliders: for (const s of props.userData.segs) wall(...s))
// Every value is in the UNMIRRORED local frame of onTheRocks.js (+x uphill, +z into the lot, y = 0 at the street door);
// this module applies X(x) = x * sx itself. Missing zones are skipped.
//
// SURVEY (M = scaled from the photo with chair seat 0.45 m / counter 1.06 m as reference; every number INFERRED otherwise)
//   bar stool: black leather high-back, seat 0.72 M, back top 1.12 M, 4 black steel legs + footrest, pitch 0.62 M      OWNER_backbar_front
//   dining table: square 0.75 M pale oak #a27a52 (photo), 0.75 high, round grey-green felt inset dia 0.55 M          OWNER_backbar_front, OWNER_signature_wall_table
//   dining chair: black leather seat 0.46 M, curved back top 0.88 M, black legs                                      OWNER_backbar_front
//   high tables + tall chairs along the left wall                                                                       OWNER_interior_main_room (left middle)
//   lounge: 3-seat black leather sofa, tufted back cushions, rolled arms, D 0.9 M; 2 club chairs 0.84 M square
//     facing it; 1 armchair at the far end; thin-frame leather armchair in the foreground; frosted green glass table
//     1.2 x 0.6 x 0.42 M on thin black legs, white napkin cone + glass globe candle on it                               OWNER_interior_main_room
//   back bar: 3 shelves, one row of bottles each (square whisky, tall round gin, long-neck green/wine, squat liqueur,
//     hexagonal), back-lit -> bottles glow their own colour; warm LED strip under each shelf lip                       OWNER_backbar_front, OWNER_bar_counter_closeups
//   counter: amber candle glasses, tent menus, cut-crystal rock glasses, coupes, a tall clear vase with dried
//     orange-red flowers (~0.75 m), a small yellow bouquet at the left end, gin bottles, steel shaker tins            OWNER_bar_counter_closeups, OWNER_interior_main_room
//   station: rows of glass jars with light wooden lids (dia 0.10 x 0.12 M), tins, speed bottles                        OWNER_bar_from_above
//   second room: round pedestal table dia 0.66 M + dark wood chairs with black seats                                    OWNER_interior_second_room
//   signature-wall table: square felt table, rock glass, coupe with foam, highball (yellow), napkin holder             OWNER_signature_wall_table
//   garden nook: round dark slate tables dia 0.55 x 0.5 M on thin black legs, candle; black frame chairs with dark
//     green-grey cushions; long low bench with charcoal cushions; potted monstera                                     OWNER_garden_sign_wall
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { R } from './kit.js';

// ------------------------------------------------------------------ materials
function mats() {
  const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
  return {
    leather: S(0x171513, { roughness: 0.36 }),
    steel: S(0x141414, { roughness: 0.45, metalness: 0.7 }),
    inox: S(0xa4a6a8, { roughness: 0.28, metalness: 0.9 }),
    oak: S(0xa27a52, { roughness: 0.5 }),
    darkWood: S(0x2c211a, { roughness: 0.5 }),
    felt: S(0x46564e, { roughness: 0.95 }),
    slate: S(0x35393a, { roughness: 0.7 }),
    greenSeat: S(0x27342c, { roughness: 0.85 }),
    cushion: S(0x2b2b2c, { roughness: 0.9 }),
    frosted: S(0x9fb8ac, { roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.6 }),
    glass: S(0xdfe8e6, { roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
    crystal: S(0xf0f4f2, { roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false }),
    amberGlass: S(0xc8782a, { roughness: 0.1, transparent: true, opacity: 0.6, emissive: 0xff8a2a, emissiveIntensity: 0, depthWrite: false }),
    wax: S(0xfff0d8, { emissive: 0xffa040, emissiveIntensity: 0 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffc870 }),
    globe: S(0xfff2dc, { emissive: 0xffc070, emissiveIntensity: 0, transparent: true, opacity: 0.85 }),
    paper: S(0xf2eee6, { roughness: 0.9, side: THREE.DoubleSide }),
    lid: S(0xc49a6a, { roughness: 0.7 }),
    fill: S(0xffffff, { roughness: 0.8 }),
    twig: S(0x6b4a2c, { roughness: 0.9 }),
    bloom: S(0xffffff, { roughness: 0.8 }),
    leaf: S(0x2f5a2a, { roughness: 0.6, side: THREE.DoubleSide }),
    pot: S(0x2a2826, { roughness: 0.85 }),
    led: S(0xfff0d8, { emissive: 0xffe2b8, emissiveIntensity: 0 }),
    label: S(0xffffff, { roughness: 0.8 }),
    cap: S(0xffffff, { roughness: 0.35, metalness: 0.6 }),
    liquid: S(0xffffff, { roughness: 0.2, transparent: true, opacity: 0.8 }),
    bottle: S(0xffffff, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 }),
  };
}
// bottles glow their own colour when the back bar is lit (instance colour -> emissive)
function glowByInstance(m) {
  m.userData.glow = { value: 0 };
  m.onBeforeCompile = (sh) => { sh.uniforms.uGlow = m.userData.glow;
    sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance += vColor.rgb * uGlow;\n#endif'); };
}

// ------------------------------------------------------------------ prefab helpers (geometry per material, prefab-local)
const nonIdx = (g) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; };
function prefab(fn) {
  const acc = {};
  const add = (mat, g) => (acc[mat] ||= []).push(nonIdx(g));
  const T = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); return g; };
  const h = {
    box: (m, x, y, z, w, hh, d, rx, ry, rz) => add(m, T(new THREE.BoxGeometry(w, hh, d), x, y, z, rx, ry, rz)),
    rbox: (m, x, y, z, w, hh, d, r, rx, ry, rz) => add(m, T(new RoundedBoxGeometry(w, hh, d, 2, Math.min(r, w / 2 - 0.001, hh / 2 - 0.001, d / 2 - 0.001)), x, y, z, rx, ry, rz)),
    cyl: (m, x, y, z, rt, rb, hh, seg = 12, rx, ry, rz, open = false) => add(m, T(new THREE.CylinderGeometry(rt, rb, hh, seg, 1, open), x, y, z, rx, ry, rz)),
    sph: (m, x, y, z, r, sx = 1, sy = 1, sz = 1) => add(m, new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(x, y, z)),
    lathe: (m, pts, x = 0, y = 0, z = 0, seg = 14) => add(m, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg).translate(x, y, z)),
    rod: (m, a, b, r, seg = 5) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), L = d.length(); const g = new THREE.CylinderGeometry(r, r, L, seg);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2); add(m, g); },
    geo: add,
  };
  fn(h);
  const out = {}; for (const k in acc) out[k] = mergeGeometries(acc[k], false); return out;
}
// leaf: bent quad strip, base at origin, along +z
function leafGeo(len, wid, bend = 0.25) {
  const segs = 5, pos = [], idx = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs, w = wid * Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.5 + 0.004, z = t * len, y = -bend * len * t * t;
    pos.push(-w, y + w * 0.25, z, w, y + w * 0.25, z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ prefab library (front = +z, floor at y = 0)
function library() {
  const L = {};
  L.stool = prefab(({ rbox, rod, box }) => {       // OWNER_backbar_front
    rbox('leather', 0, 0.72, 0.02, 0.42, 0.08, 0.40, 0.035);
    rbox('leather', 0, 0.95, -0.2, 0.42, 0.36, 0.06, 0.025, -0.12);
    for (const [x, z] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.18], [0.17, 0.18]]) rod('steel', [x * 1.12, 0, z * 1.12], [x, 0.68, z], 0.012);
    box('steel', 0, 0.28, 0.2, 0.38, 0.02, 0.02); box('steel', 0, 0.28, -0.18, 0.38, 0.02, 0.02); box('steel', 0.19, 0.28, 0.01, 0.02, 0.02, 0.38); box('steel', -0.19, 0.28, 0.01, 0.02, 0.02, 0.38);
  });
  L.chair = prefab(({ rbox, rod }) => {            // black leather dining chair
    rbox('leather', 0, 0.45, 0.02, 0.46, 0.08, 0.44, 0.035);
    rbox('leather', 0, 0.68, -0.2, 0.46, 0.38, 0.06, 0.025, -0.1);
    for (const [x, z] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.19], [0.19, 0.19]]) rod('steel', [x * 1.05, 0, z * 1.08], [x, 0.42, z], 0.013);
  });
  L.chairWood = prefab(({ rbox, box, rod }) => {   // second room: dark wood chair, black seat
    rbox('leather', 0, 0.46, 0.02, 0.44, 0.06, 0.42, 0.02);
    for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.19], [0.19, 0.19]]) box('darkWood', x, 0.215, z, 0.035, 0.43, 0.035);
    for (const x of [-0.19, 0.19]) box('darkWood', x, 0.7, -0.2, 0.035, 0.48, 0.035);
    box('darkWood', 0, 0.86, -0.21, 0.42, 0.12, 0.03); box('darkWood', 0, 0.66, -0.21, 0.42, 0.05, 0.025);
  });
  const table = (H) => prefab(({ box, cyl }) => {
    box('oak', 0, H - 0.022, 0, 0.75, 0.045, 0.75);
    cyl('felt', 0, H + 0.002, 0, 0.275, 0.275, 0.004, 28);
    box('steel', 0, H - 0.07, 0, 0.62, 0.05, 0.62);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) box('steel', x, (H - 0.045) / 2, z, 0.03, H - 0.045, 0.03);
  });
  L.table = table(0.75); L.tableHigh = table(1.02);
  L.tableRound = prefab(({ cyl }) => { cyl('darkWood', 0, 0.735, 0, 0.33, 0.33, 0.03, 28); cyl('steel', 0, 0.36, 0, 0.03, 0.03, 0.72, 8); cyl('steel', 0, 0.015, 0, 0.22, 0.24, 0.03, 18); });
  L.club = prefab(({ rbox, box }) => {             // black leather club chair (OWNER main room)
    box('steel', 0, 0.025, 0, 0.74, 0.05, 0.74);
    rbox('leather', 0, 0.2, 0, 0.84, 0.3, 0.84, 0.06);
    rbox('leather', 0, 0.39, 0.06, 0.58, 0.13, 0.64, 0.05);
    rbox('leather', 0, 0.58, -0.31, 0.84, 0.46, 0.22, 0.08, -0.1);
    for (const x of [-0.35, 0.35]) rbox('leather', x, 0.48, 0.02, 0.15, 0.3, 0.8, 0.06);
  });
  L.armThin = prefab(({ rbox, box, rod }) => {     // foreground armchair: leather cushions on a thin black frame
    rbox('leather', 0, 0.4, 0.02, 0.6, 0.12, 0.6, 0.04);
    rbox('leather', 0, 0.7, -0.27, 0.6, 0.5, 0.12, 0.04, -0.22);
    for (const x of [-0.34, 0.34]) { box('steel', x, 0.62, 0.0, 0.05, 0.03, 0.66); rod('steel', [x, 0, 0.3], [x, 0.62, 0.28], 0.012); rod('steel', [x, 0, -0.3], [x, 0.95, -0.36], 0.012); }
    box('steel', 0, 0.32, 0.3, 0.68, 0.02, 0.02);
  });
  L.coffee = prefab(({ box }) => {                 // 1.2 x 0.6 frosted glass on thin black legs (OWNER main room)
    box('frosted', 0, 0.42, 0, 0.6, 0.02, 1.2);
    box('steel', 0, 0.4, 0, 0.56, 0.02, 1.16);
    for (const [x, z] of [[-0.27, -0.57], [0.27, -0.57], [-0.27, 0.57], [0.27, 0.57]]) box('steel', x, 0.2, z, 0.02, 0.4, 0.02);
  });
  L.gTable = prefab(({ cyl, rod }) => {            // garden: round slate table on thin legs (OWNER_garden_sign_wall)
    cyl('slate', 0, 0.49, 0, 0.28, 0.28, 0.025, 24); cyl('steel', 0, 0.47, 0, 0.24, 0.24, 0.015, 20);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; rod('steel', [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], [Math.cos(a) * 0.2, 0.47, Math.sin(a) * 0.2], 0.01); }
  });
  L.gChair = prefab(({ rbox, rod, box }) => {      // garden: black frame, dark green cushions, low reclined back
    rbox('greenSeat', 0, 0.39, 0.03, 0.52, 0.07, 0.5, 0.025);
    rbox('greenSeat', 0, 0.63, -0.24, 0.52, 0.42, 0.06, 0.025, -0.28);
    for (const x of [-0.28, 0.28]) { rod('steel', [x, 0, 0.27], [x, 0.58, 0.27], 0.011); rod('steel', [x, 0, -0.25], [x, 0.85, -0.36], 0.011); box('steel', x, 0.58, 0.0, 0.03, 0.02, 0.56); }
    box('steel', 0, 0.35, 0.27, 0.56, 0.02, 0.02); box('steel', 0, 0.35, -0.25, 0.56, 0.02, 0.02);
  });
  // ---- small counter / table items
  L.candle = prefab(({ cyl }) => { cyl('glass', 0, 0.045, 0, 0.04, 0.036, 0.09, 12, 0, 0, 0, true); cyl('glass', 0, 0.004, 0, 0.036, 0.036, 0.008, 12); cyl('wax', 0, 0.025, 0, 0.03, 0.03, 0.035, 10); cyl('flame', 0, 0.056, 0, 0.0, 0.007, 0.022, 5); });
  L.candleAmber = prefab(({ cyl }) => { cyl('amberGlass', 0, 0.045, 0, 0.042, 0.038, 0.09, 12, 0, 0, 0, true); cyl('wax', 0, 0.025, 0, 0.032, 0.032, 0.035, 10); cyl('flame', 0, 0.056, 0, 0.0, 0.007, 0.022, 5); });
  L.globe = prefab(({ sph, cyl }) => { sph('globe', 0, 0.075, 0, 0.055); cyl('glass', 0, 0.015, 0, 0.03, 0.035, 0.03, 10); });
  L.rock = prefab(({ cyl }) => { cyl('crystal', 0, 0.045, 0, 0.042, 0.04, 0.09, 8, 0, 0, 0, true); cyl('crystal', 0, 0.008, 0, 0.04, 0.04, 0.016, 8); cyl('liquid', 0, 0.03, 0, 0.036, 0.036, 0.03, 8); });
  L.coupe = prefab(({ lathe, cyl }) => { lathe('crystal', [[0.0, 0], [0.04, 0.002], [0.006, 0.01], [0.005, 0.1], [0.012, 0.11], [0.05, 0.13], [0.058, 0.16]]); cyl('liquid', 0, 0.138, 0, 0.048, 0.02, 0.025, 12); });
  L.highball = prefab(({ cyl }) => { cyl('crystal', 0, 0.07, 0, 0.034, 0.032, 0.14, 12, 0, 0, 0, true); cyl('liquid', 0, 0.055, 0, 0.03, 0.03, 0.1, 10); });
  L.tent = prefab(({ box }) => { box('paper', 0, 0.055, 0.018, 0.1, 0.12, 0.003, 0.3); box('paper', 0, 0.055, -0.018, 0.1, 0.12, 0.003, -0.3); });
  L.napkin = prefab(({ cyl }) => cyl('paper', 0, 0.06, 0, 0.0, 0.05, 0.12, 4));
  L.jar = prefab(({ cyl }) => { cyl('glass', 0, 0.06, 0, 0.05, 0.05, 0.12, 12, 0, 0, 0, true); cyl('fill', 0, 0.04, 0, 0.046, 0.046, 0.08, 10); cyl('lid', 0, 0.128, 0, 0.053, 0.053, 0.026, 12); });
  L.tin = prefab(({ cyl }) => { cyl('inox', 0, 0.085, 0, 0.045, 0.035, 0.17, 12); });
  L.spoons = prefab(({ cyl, rod }) => { cyl('inox', 0, 0.06, 0, 0.035, 0.035, 0.12, 10); for (let k = 0; k < 5; k++) rod('inox', [Math.cos(k) * 0.012, 0.02, Math.sin(k) * 0.012], [Math.cos(k) * 0.03, 0.3, Math.sin(k) * 0.03], 0.003, 3); });
  // ---- bottles (bodies include the neck; label + cap are separate instanced parts)
  const lat = (pts, seg = 12) => prefab(({ lathe }) => lathe('bottle', pts, 0, 0, 0, seg)).bottle;
  L.bottles = [
    { g: lat([[0, 0], [0.04, 0], [0.04, 0.2], [0.032, 0.24], [0.014, 0.26], [0.013, 0.31]]), h: 0.31, lab: [0.06, 0.07, 0.1], r: 0.04 },            // tall round gin / vodka
    { g: prefab(({ box, cyl }) => { box('bottle', 0, 0.1, 0, 0.078, 0.2, 0.078); cyl('bottle', 0, 0.215, 0, 0.018, 0.038, 0.03, 8); cyl('bottle', 0, 0.25, 0, 0.014, 0.014, 0.05, 8); }).bottle, h: 0.275, lab: [0.065, 0.07, 0.09], r: 0.04 },   // square whisky
    { g: lat([[0, 0], [0.037, 0], [0.037, 0.19], [0.02, 0.23], [0.012, 0.25], [0.012, 0.32]]), h: 0.32, lab: [0.055, 0.06, 0.09], r: 0.037 },       // long-neck wine / liqueur
    { g: lat([[0, 0], [0.047, 0], [0.047, 0.12], [0.03, 0.15], [0.015, 0.16], [0.015, 0.2]]), h: 0.2, lab: [0.07, 0.055, 0.06], r: 0.047 },          // squat liqueur
    { g: lat([[0, 0], [0.045, 0], [0.045, 0.18], [0.025, 0.21], [0.014, 0.22], [0.014, 0.27]], 6), h: 0.27, lab: [0.05, 0.07, 0.09], r: 0.045 },     // hexagonal whisky
  ];
  // ---- plants: leaf rosette merged per variety
  const plant = (n, len, wid, bend, rise, seed) => { const r = R(seed); const gs = [];
    for (let k = 0; k < n; k++) { const g = leafGeo(len * (0.7 + r() * 0.5), wid * (0.8 + r() * 0.4), bend); g.rotateX(-(rise + r() * 0.5)); g.rotateY(k * 2.399 + r() * 0.3); gs.push(nonIdx(g)); }
    return mergeGeometries(gs, false); };
  L.monstera = { leaf: plant(9, 0.75, 0.42, 0.35, 0.9, 5), pot: prefab(({ cyl }) => cyl('pot', 0, 0.2, 0, 0.22, 0.17, 0.4, 14)).pot };
  L.potPlant = { leaf: plant(8, 0.18, 0.06, 0.2, 1.0, 9), pot: prefab(({ cyl }) => cyl('pot', 0, 0.06, 0, 0.07, 0.055, 0.12, 10)).pot };
  return L;
}

// ------------------------------------------------------------------ main
export function buildOtrProps(c = {}) {
  const sx = c.sx ?? 1, F = c.FLOOR ?? -2.95;
  const M = mats(), L = library(), rp = R(7171);
  const root = new THREE.Group(); root.name = 'otr_props';
  const segs = [];   // collider segments [lx0, lz0, lx1, lz1, y0, y1] in the unmirrored local frame (for onTheRocks wall())
  const recs = new Map();   // part key -> { geo, mat, items: [Matrix4, Color|null] }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const has = (...k) => k.every(n => c[n] !== undefined);
  // place a prefab at unmirrored local (x, y, z), front facing yaw a (atan2(dx, dz) toward the target), optional tint
  function place(name, pf, x, y, z, a = 0, s = 1, tint = null) {
    q.setFromAxisAngle(up, sx > 0 ? a : -a);
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(x * sx, y, z), q, new THREE.Vector3(s, s, s));
    for (const k in pf) { const key = name + ':' + k; let r = recs.get(key); if (!r) recs.set(key, r = { geo: pf[k], mat: M[k] || M.leaf, items: [] }); r.items.push([mat, tint]); }
  }
  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const box2 = (x0, z0, x1, z1, y0, y1) => { segs.push([x0, z0, x1, z0, y0, y1], [x1, z0, x1, z1, y0, y1], [x1, z1, x0, z1, y0, y1], [x0, z1, x0, z0, y0, y1]); };
  const candle = (x, y, z, amber = false) => place(amber ? 'candleAmber' : 'candle', amber ? L.candleAmber : L.candle, x, y, z);
  const jarCols = [0x7a4a22, 0xc8a060, 0x9a3a20, 0xe0d8c0, 0x5a6a2a, 0xd88a3a, 0x3a2a1a];
  const liqCols = [0xd8a040, 0xe8d890, 0xc85a3a, 0xe8c070, 0xf0e8d8];

  // ================= BACK BAR: bottles on the shelves (OWNER_backbar_front) =================
  const botCols = [[0xa8601c, 5], [0xdfe6e2, 5], [0x2f6a34, 3], [0x4a2810, 2], [0xc89a40, 2], [0x2c4c7a, 1], [0x9a2a1a, 1], [0xc07070, 1], [0xe8e0d0, 1]];
  const botColW = botCols.reduce((s, b) => s + b[1], 0);
  const pickCol = () => { let t = rp() * botColW; for (const [col, w] of botCols) { if ((t -= w) < 0) return col; } return botCols[0][0]; };
  const bottleItems = L.bottles.map(() => []);
  const putBottle = (x, y, z, typ, a = 0) => bottleItems[typ].push([x, y, z, pickCol(), a, 0.92 + rp() * 0.14]);
  if (has('BB0', 'BB1', 'IZ0', 'shelfY')) {
    const zc = c.IZ0 + 0.17, ys = c.shelfY;
    ys.forEach((y, i) => { const gap = i + 1 < ys.length ? ys[i + 1] - y - 0.04 : 0.4;
      for (let x = c.BB0 + 0.06; x < c.BB1 - 0.06;) { let typ = (rp() * 5) | 0; if (L.bottles[typ].h * 1.06 > gap) typ = 3; const b = L.bottles[typ];
        x += b.r; putBottle(x, y, zc + (rp() - 0.5) * 0.05, typ, (rp() - 0.5) * 0.4); x += b.r + 0.008 + rp() * 0.02; } });
    // LED strip under each shelf lip (back-lit shelves)
    const ledPf = prefab(({ box }) => box('led', 0, 0, 0, c.BB1 - c.BB0, 0.012, 0.02));
    for (const y of ys) place('led', ledPf, (c.BB0 + c.BB1) / 2, y - 0.028, c.IZ0 + 0.29);
  }

  // ================= STATION (back counter, steel): jars with wooden lids, tins, speed bottles (OWNER_bar_from_above) =================
  if (has('IX0', 'BX1', 'IZ0', 'BKZ1')) {
    const top = F + 0.92, z0 = c.IZ0 + 0.12, z1 = c.BKZ1 - 0.08;
    let x = c.IX0 + 0.2;
    while (x < c.BX1 - 0.15) {
      const t = rp();
      if (t < 0.5) { for (const z of [z1, z1 - 0.12]) place('jar', L.jar, x, top, z, 0, 1, jarCols[(rp() * jarCols.length) | 0]); x += 0.11; }
      else if (t < 0.65) { place('tin', L.tin, x, top, z1, 0); place('tin', L.tin, x + 0.1, top, z1 - 0.04, 0); x += 0.2; }
      else { putBottle(x, top, z0 + 0.04 + rp() * 0.1, (rp() * 5) | 0); x += 0.1; }
    }
  }

  // ================= COUNTER: stools + guest-side and bartender-side items =================
  if (has('BX0', 'BX1', 'CTZ0', 'CTZ1')) {
    const top = F + 1.06, zf = c.CTZ1 + 0.06, zb = c.CTZ0 + 0.14, n = Math.max(2, Math.floor((c.BX1 - c.BX0) / 0.62));
    const pitch = (c.BX1 - c.BX0) / n;
    for (let i = 0; i < n; i++) {
      const x = c.BX0 + pitch * (i + 0.5), sz = c.CTZ1 + 0.36;   /* g32 #5: stools tight to the counter (01) */
      place('stool', L.stool, x + (rp() - 0.5) * 0.04, F, sz + (rp() - 0.5) * 0.05, Math.PI + (rp() - 0.5) * 0.15);
      if (i % 2 === 0) candle(x + 0.18, top, zf, true);
      if (i % 3 === 1) place('tent', L.tent, x - 0.15, top, zf, (rp() - 0.5) * 0.4);
      const g = rp(); if (g < 0.3) place('rock', L.rock, x, top, zf + 0.04, 0, 1, liqCols[0]); else if (g < 0.5) place('coupe', L.coupe, x, top, zf + 0.04, 0, 1, liqCols[(rp() * 5) | 0]);
      // bartender side: gin bottles + tins
      if (i % 2 === 1) putBottle(x + 0.1, top, zb, 0, rp()); if (i % 3 === 0) place('tin', L.tin, x - 0.2, top, zb + 0.02);
    }
    // jars cluster at the left end of the bar top (OWNER_bar_counter_closeups: lidded jars by the station)
    for (let k = 0; k < 8; k++) place('jar', L.jar, c.BX0 + 0.15 + (k % 4) * 0.115, top, zb + (k >> 2) * 0.12, 0, 1, jarCols[k % jarCols.length]);
    place('spoons', L.spoons, c.BX0 + 0.65, top, zb);
    // dried-flower vase near the right end (OWNER_bar_counter_closeups) + yellow bouquet at the left end (OWNER main room)
    const vase = (x, z, H, n, col, sd) => { const r = R(sd);
      const pf = prefab(({ cyl, rod, sph }) => { cyl('glass', 0, H * 0.22, 0, 0.06, 0.055, H * 0.44, 14, 0, 0, 0, true);
        for (let k = 0; k < n; k++) { const a = r() * 6.283, d = 0.06 + r() * 0.2 * H, tx = Math.cos(a) * d, tz = Math.sin(a) * d, ty = H * (0.65 + r() * 0.4);
          rod('twig', [0, 0.02, 0], [tx, ty, tz], 0.004, 3); for (let j = 0; j < 3; j++) sph('bloom', tx * (1 - j * 0.12) + (r() - 0.5) * 0.03, ty - j * 0.05, tz * (1 - j * 0.12), 0.007 + r() * 0.008); } });
      place('vase' + sd, pf, x, top, z, 0, 1, col); };
    vase(c.BX1 - 0.4, c.CTZ0 + 0.3, 0.8, 11, 0xb0502a, 31);
    vase(c.BX0 + 0.05, c.CTZ1 - 0.05, 0.38, 9, 0xe8c040, 32);
    place('potPlant', L.potPlant, c.BX1 - 0.9, top, zb);
  }

  // ================= DINING (main room, left middle): high tables by the wall, low square felt tables =================
  if (has('IX0', 'PZ')) {
    const tables = c.dining || [[c.IX0 + 0.75, c.PZ + 1.0, 1], [c.IX0 + 0.75, c.PZ + 2.9, 1], [c.IX0 + 2.45, c.PZ + 1.0, 0], [c.IX0 + 2.45, c.PZ + 2.9, 0]];
    for (const [x, z, high] of tables) {
      const H = high ? 1.02 : 0.75;
      place(high ? 'tableHigh' : 'table', high ? L.tableHigh : L.table, x, F, z);
      box2(x - 0.38, z - 0.38, x + 0.38, z + 0.38, F, F + H);
      for (const s of [-1, 1]) { const cz = z + s * (high ? 0.58 : 0.6); place(high ? 'stool' : 'chair', high ? L.stool : L.chair, x + (rp() - 0.5) * 0.06, F, cz, face(x, cz, x, z) + (rp() - 0.5) * 0.2); }
      if (!high) { const cx = x + 0.6; place('chair', L.chair, cx, F, z + 0.05, face(cx, z, x, z) + (rp() - 0.5) * 0.2); }
      candle(x + 0.05, F + H, z - 0.05, !high);
      place('tent', L.tent, x - 0.2, F + H, z + 0.18, 0.5);
      if (rp() < 0.6) place('rock', L.rock, x + 0.15, F + H, z + 0.12, 0, 1, liqCols[0]);
    }
  }

  // ================= COMMUNAL HIGH TABLE (PLAN v2, dlr_25/26): black high-back stools both long sides, glasses =================
  if (c.communal) {
    const { x0, x1, z0, z1 } = c.communal, xm = (x0 + x1) / 2;
    for (let z = z0 + 0.35; z < z1 - 0.2; z += 0.62) for (const s of [-1, 1]) {
      const x = s < 0 ? x0 - 0.42 : x1 + 0.42; place('stool', L.stool, x + (rp() - 0.5) * 0.04, F, z + (rp() - 0.5) * 0.06, face(x, z, xm, z) + (rp() - 0.5) * 0.15);
      if (rp() < 0.5) place(rp() < 0.5 ? 'rock' : 'coupe', rp() < 0.5 ? L.rock : L.coupe, xm + s * 0.22, F + 1.05, z, 0, 1, liqCols[(rp() * 5) | 0]); }
  }

  // ================= LOUNGE: tufted black leather sofa along the uphill wall, club chairs, frosted glass table =================
  if (has('IX1', 'PZ', 'IZ1') && !c.sofaX) {
    const LW = c.lounge ? c.lounge.wallX : c.IX1;   // PLAN v2 (ARCH-OTR): the sofa backs onto the white plaster wall, not the uphill wall
    const lz0 = c.lounge ? c.lounge.z0 : c.PZ + 1.6, lz1 = c.lounge ? c.lounge.z1 : c.IZ1 - 0.6, zc = Math.min((lz0 + lz1) / 2, lz0 + 1.15), sxC = LW - 0.47;   // sofa centre x, back on the wall
    const Ls = Math.min(2.3, lz1 - lz0), z0 = zc - Ls / 2, z1 = zc + Ls / 2;   // 3-seat sofa (OWNER main room), centred on the glass table
    const nS = 3, cw = (Ls - 0.3) / nS;
    const sofa = prefab(({ rbox, cyl, box, sph }) => {   // front = +z in prefab space; long axis = x
      box('steel', 0, 0.03, 0, Ls - 0.1, 0.06, 0.78);
      rbox('leather', 0, 0.21, 0, Ls, 0.3, 0.9, 0.06);
      for (let k = 0; k < nS; k++) { const x = -Ls / 2 + 0.15 + cw * (k + 0.5);
        rbox('leather', x, 0.42, 0.08, cw - 0.02, 0.14, 0.62, 0.06);                // seat cushion
        rbox('leather', x, 0.66, -0.27, cw - 0.02, 0.46, 0.26, 0.11, -0.12);        // tufted back cushion
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) sph('steel', x + (i - 0.5) * cw * 0.45, 0.56 + j * 0.2, -0.13 - j * 0.025, 0.012); }   // button tufts
      for (const s of [-1, 1]) { rbox('leather', s * (Ls / 2 - 0.08), 0.42, 0, 0.16, 0.36, 0.9, 0.06); cyl('leather', s * (Ls / 2 - 0.08), 0.6, 0, 0.11, 0.11, 0.9, 14, Math.PI / 2); }   // rolled arms
    });
    place('sofa', sofa, sxC, F, (z0 + z1) / 2, -Math.PI / 2);       // faces -x (into the room)
    box2(LW - 0.92, z0, LW, z1, F, F + 0.8);
    const tx = LW - 1.55, tz = (z0 + z1) / 2;
    place('coffee', L.coffee, tx, F, tz); box2(tx - 0.3, tz - 0.6, tx + 0.3, tz + 0.6, F, F + 0.45);
    place('napkin', L.napkin, tx - 0.08, F + 0.43, tz - 0.12); place('globe', L.globe, tx + 0.06, F + 0.43, tz + 0.1); candle(tx + 0.1, F + 0.43, tz - 0.3);
    for (const dz of [-0.5, 0.5]) { const x = tx - 1.0, z = tz + dz; place('club', L.club, x, F, z, face(x, z, tx, z) + (rp() - 0.5) * 0.15); box2(x - 0.42, z - 0.42, x + 0.42, z + 0.42, F, F + 0.8); }
    { const x = tx - (c.lounge ? 0.7 : 0.1), z = z0 - 0.55; place('club', L.club, x, F, z, face(x, z, tx, tz)); }      // armchair at the far (doorway) end
    if (!c.lounge) { const x = tx - 0.6, z = z1 + 0.15; place('armThin', L.armThin, x, F, z, face(x, z, tx, tz)); } // foreground armchair
    if (!c.lounge) place('monstera', L.monstera, c.IX1 - 0.35, F, z1 + 0.25, 0, 0.9);
  }

  // ================= 18/12 PLAN v3 (ARCH-OTR) =================
  // sofa along x facing -z (toward the room) in front of the white plaster stair, black leather, dice cushions (OWNER1812_14)
  if (c.sofaX) {
    const { x0, x1, z } = c.sofaX, Ls = x1 - x0, nS = Math.max(2, Math.round(Ls / 0.7)), cw = (Ls - 0.3) / nS;
    const sofa = prefab(({ rbox, box }) => {
      box('steel', 0, 0.03, 0, Ls - 0.1, 0.06, 0.78); rbox('leather', 0, 0.21, 0, Ls, 0.3, 0.92, 0.06);
      for (let k = 0; k < nS; k++) { const x = -Ls / 2 + 0.15 + cw * (k + 0.5); rbox('leather', x, 0.42, 0.08, cw - 0.02, 0.14, 0.64, 0.06); rbox('leather', x, 0.66, -0.28, cw - 0.02, 0.44, 0.24, 0.1, -0.1); }
      for (const sd of [-1, 1]) rbox('leather', sd * (Ls / 2 - 0.08), 0.4, 0, 0.16, 0.34, 0.92, 0.06); });
    place('sofaX', sofa, (x0 + x1) / 2, F, z - 0.46, Math.PI);          // back toward +z, faces -z
    box2(x0, z - 0.92, x1, z, F, F + 0.8);
    const dice = prefab(({ rbox, sph }) => { rbox('leather', 0, 0, 0, 0.34, 0.34, 0.16, 0.05); for (const [a, b] of [[-0.09, 0.09], [0, 0], [0.09, -0.09], [-0.09, -0.09], [0.09, 0.09]]) sph('paper', a, b, 0.085, 0.022); });
    for (let k = 0; k < 3; k++) place('dice', dice, x0 + 0.45 + k * (Ls - 0.9) / 2, F + 0.72, z - 0.72, Math.PI + (rp() - 0.5) * 0.4);
    { const x = (x0 + x1) / 2 + 0.2, zz = z - 1.75; place('club', L.club, x, F, zz, face(x, zz, x, z)); box2(x - 0.42, zz - 0.42, x + 0.42, zz + 0.42, F, F + 0.8); }
  }
  // square oak tables with black chairs in room 2 (OWNER1812_15) and the table at the lava opening (OWNER1812_02)
  if (c.room2Sq) for (const [x, z] of c.room2Sq) { const Fr = F + (c.room2X != null && x > c.room2X ? (c.room2Dy || 0) : 0);   // g29: room 2 sits one step up
    place('table', L.table, x, Fr, z); box2(x - 0.38, z - 0.38, x + 0.38, z + 0.38, Fr, Fr + 0.75);
    for (const a of [0.0, 1.6, 3.2]) { const cx = x + Math.cos(a) * 0.62, cz = z + Math.sin(a) * 0.62; place('chair', L.chair, cx, Fr, cz, face(cx, cz, x, z) + (rp() - 0.5) * 0.15); }
    candle(x, Fr + 0.75, z, true); place('tent', L.tent, x - 0.18, Fr + 0.75, z + 0.15, 0.4);
  }
  // polaroids pinned along the lit lava strip under the back-bar shelves (OWNER1812_04)
  if (c.polaroid) { const { x0, x1, y, z } = c.polaroid; const pol = prefab(({ box }) => { box('paper', 0, 0, 0, 0.075, 0.09, 0.004); box('bottle', 0, 0.008, 0.003, 0.062, 0.062, 0.002); });
    for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.11 + rp() * 0.05) place('polaroid', pol, x, y + (rp() - 0.5) * 0.06, z, 0, 1, [0x6a4a3a, 0x3a4a5a, 0x8a6a4a, 0x2a2a2a][(rp() * 4) | 0]); }

  // ================= SECOND ROOM: round pedestal table + wood chairs; signature-wall square table =================
  if (has('SRX0', 'IX1', 'IZ0', 'PZ')) {
    const tx = c.SRZ0 !== undefined ? c.SRX0 + 1.9 : c.SRX0 + 1.55, tz = c.SRZ0 !== undefined ? c.SRZ0 + 1.0 : c.IZ0 + 1.25;   // PLAN v2: second room z SRZ0..SRZ1
    if (c.room2High) {   // v2k: bar-height tables + high stools (tklens61 t13.5-t14.0, 2025); table tops are built in onTheRocks.js
      for (const [hx, hz] of c.room2High) { for (const a of [0.3, 2.2, 4.0]) { const x = hx + Math.cos(a) * 0.55, z = hz + Math.sin(a) * 0.55; place('stool', L.stool, x, F, z, face(x, z, hx, hz)); } candle(hx, F + 1.05, hz); place('coupe', L.coupe, hx + 0.12, F + 1.05, hz - 0.05, 0, 1, liqCols[2]); }
    } else {
    place('tableRound', L.tableRound, tx, F, tz); box2(tx - 0.33, tz - 0.33, tx + 0.33, tz + 0.33, F, F + 0.75);
    for (const a of [0.0, 1.4, 4.4]) { const x = tx + Math.cos(a) * 0.6, z = tz + Math.sin(a) * 0.6; place('chairWood', L.chairWood, x, F, z, face(x, z, tx, tz)); }
    candle(tx, F + 0.75, tz); place('coupe', L.coupe, tx + 0.15, F + 0.75, tz + 0.05, 0, 1, liqCols[2]); place('highball', L.highball, tx - 0.12, F + 0.75, tz + 0.1, 0, 1, liqCols[1]);
    }
    const qx = c.SRX0 + 0.75, qz = c.SRZ1 !== undefined ? c.SRZ1 - 1.3 : c.PZ - 0.85;   // OWNER_signature_wall_table
    place('table', L.table, qx, F, qz); box2(qx - 0.38, qz - 0.38, qx + 0.38, qz + 0.38, F, F + 0.75);
    for (const [x, z] of [[qx + 0.6, qz], [qx, qz + 0.6]]) place('chair', L.chair, x, F, z, face(x, z, qx, qz));
    place('rock', L.rock, qx - 0.15, F + 0.75, qz - 0.1, 0, 1, liqCols[4]); place('coupe', L.coupe, qx, F + 0.75, qz, 0, 1, liqCols[3]);
    place('highball', L.highball, qx + 0.12, F + 0.75, qz - 0.15, 0, 1, liqCols[1]); place('tent', L.tent, qx + 0.18, F + 0.75, qz + 0.15, 0.4); candle(qx - 0.1, F + 0.75, qz + 0.15);
  }

  // ================= GARDEN NOOK (OWNER_garden_sign_wall) =================
  if (has('GX0', 'NX1', 'CZ1')) {
    const x0 = c.GX0, x1 = c.NX1, z1 = c.CZ1;
    for (const [x, z] of [[x0 + 1.15, z1 - 2.0], [x1 - 0.75, z1 - 1.1]]) {
      place('gTable', L.gTable, x, F, z); candle(x + 0.05, F + 0.5, z, false); box2(x - 0.28, z - 0.28, x + 0.28, z + 0.28, F, F + 0.5);
    }
    for (const [x, z, tx, tz] of [[x0 + 1.75, z1 - 2.55, x0 + 1.15, z1 - 2.0], [x1 - 1.45, z1 - 1.55, x1 - 0.75, z1 - 1.1], [x0 + 1.6, z1 - 1.3, x0 + 1.15, z1 - 2.0]]) place('gChair', L.gChair, x, F, z, face(x, z, tx, tz) + (rp() - 0.5) * 0.2);
    const bz0 = (c.D ?? z1 - 6) + 0.5, bz1 = z1 - 0.6, Lb = bz1 - bz0;
    if (Lb > 0.8) {
      const nb = Math.max(1, Math.round(Lb / 0.6)), cw = Lb / nb;
      const bench = prefab(({ box, rbox }) => { box('steel', 0, 0.17, 0, Lb, 0.34, 0.44);
        for (let k = 0; k < nb; k++) { const x = -Lb / 2 + cw * (k + 0.5); rbox('cushion', x, 0.38, 0.02, cw - 0.02, 0.08, 0.44, 0.03); rbox('cushion', x, 0.58, -0.2, cw - 0.02, 0.34, 0.08, 0.03, -0.12); } });
      place('bench', bench, x0 + 0.25, F, (bz0 + bz1) / 2, Math.PI / 2);   // back on the GX0 wall, faces +x
      box2(x0, bz0, x0 + 0.47, bz1, F, F + 0.45);
    }
  }

  // ------------------------------------------------------------------ build: InstancedMesh per part
  let draws = 0;
  const col = new THREE.Color();
  // prefabs placed only once or twice and never tinted are baked into one static mesh per material (fewer draw calls)
  const bake = new Map();
  for (const [key, r] of [...recs]) {
    if (r.items.length > 2 || r.items.some(i => i[1] !== null && ['fill', 'bloom', 'liquid'].includes(key.split(':')[1]))) continue;
    let b = bake.get(r.mat); if (!b) bake.set(r.mat, b = []);
    for (const [mm] of r.items) b.push(r.geo.clone().applyMatrix4(mm));
    recs.delete(key);
  }
  for (const [mat, list] of bake) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.name = 'otrp:static'; m.castShadow = m.receiveShadow = true; root.add(m); draws++; }
  for (const [key, r] of recs) {
    const im = new THREE.InstancedMesh(r.geo, r.mat, r.items.length); im.name = 'otrp:' + key;
    const tinted = r.items.some(i => i[1] !== null) && ['fill', 'bloom', 'liquid'].includes(key.split(':')[1]);
    r.items.forEach(([mm, t], i) => { im.setMatrixAt(i, mm); if (tinted) im.setColorAt(i, col.set(t ?? 0xffffff)); });
    im.castShadow = !/candle|tent|jar|rock|coupe|highball|napkin|globe|tin|spoons|led|vase/.test(key); im.receiveShadow = true;
    im.computeBoundingSphere(); root.add(im); draws++;
  }
  // bottles: one InstancedMesh per shape + labels + caps
  const labG = new THREE.BoxGeometry(1, 1, 0.004), capG = new THREE.CylinderGeometry(1, 1, 1, 8);
  const labItems = [], capItems = [];
  glowByInstance(M.bottle);
  L.bottles.forEach((b, t) => { const its = bottleItems[t]; if (!its.length) return;
    const im = new THREE.InstancedMesh(b.g, M.bottle, its.length); im.name = 'otrp:bottles' + t;
    its.forEach(([x, y, z, cc, a, s], i) => { q.setFromAxisAngle(up, a * sx); m4.compose(new THREE.Vector3(x * sx, y, z), q, new THREE.Vector3(1, s, 1)); im.setMatrixAt(i, m4); im.setColorAt(i, col.set(cc));
      const fz = z + b.r + 0.002, ly = y + b.lab[2] * s;
      labItems.push([x * sx, ly, fz, b.lab[0], b.lab[1] * s, rp() < 0.65 ? 0xeee6d2 : rp() < 0.5 ? 0x1a1a1a : 0xc8a050]);
      capItems.push([x * sx, y + b.h * s, z, rp() < 0.5 ? 0x1a1a1a : rp() < 0.5 ? 0xb8923a : 0x9a9a9a]); });
    im.computeBoundingSphere(); root.add(im); draws++; });
  if (labItems.length) {
    const li = new THREE.InstancedMesh(labG, M.label, labItems.length), ci = new THREE.InstancedMesh(capG, M.cap, capItems.length);
    labItems.forEach(([x, y, z, w, h, cc], i) => { m4.compose(new THREE.Vector3(x, y, z), q.identity(), new THREE.Vector3(w, h, 1)); li.setMatrixAt(i, m4); li.setColorAt(i, col.set(cc)); });
    capItems.forEach(([x, y, z, cc], i) => { m4.compose(new THREE.Vector3(x, y + 0.012, z), q.identity(), new THREE.Vector3(0.016, 0.024, 0.016)); ci.setMatrixAt(i, m4); ci.setColorAt(i, col.set(cc)); });
    li.name = 'otrp:labels'; ci.name = 'otrp:caps'; li.computeBoundingSphere(); ci.computeBoundingSphere(); root.add(li, ci); draws += 2;
  }
  // tinted parts use instance colour with a white base
  M.fill.color.set(0xffffff); M.bloom.color.set(0xffffff); M.liquid.color.set(0xffffff);

  // ------------------------------------------------------------------ night response: bar = 0..1 (bar open, 18:30-02:00)
  const setLit = (bar = 1) => {
    M.wax.emissiveIntensity = bar * 3.5; M.amberGlass.emissiveIntensity = bar * 0.8; M.globe.emissiveIntensity = bar * 3;
    M.flame.color.setScalar(0.2 + bar * 0.8).multiply(new THREE.Color(0xffc870)); M.flame.visible = bar > 0.05;
    M.led.emissiveIntensity = 0.2 + bar * 2.2; M.bottle.userData.glow.value = 0.08 + bar * 0.45;
  };
  setLit(1);
  root.userData = { setLit, segs, draws, bottles: bottleItems.reduce((s, a) => s + a.length, 0) };
  return root;
}
