// PAUSED (usage stop, 17/12/2026): module parses and exports buildNobarProps (checked by dynamic import, port 9767), NOT yet
// hooked into arch.js and NOT visually verified. Next: ARCH-NOBAR adds at the end of _forkHouse (TM branch) and removes its
// own terrace tables/stools/menu/no-parking post to avoid duplicates:
//   this.group.add(buildNobarProps({ F, T, R: RR, groundY: (x, z) => this._gy(x, z), night: () => this.atmo.uNight.value, xmas: _QP.get('xmas') === '1' }));
// then shoot QA.gridSbs('fork_nobar') and fix the layout (the terrace depth 2.4 m exceeds the 1.6 m pavement in the frame).
// NOBAR fork house — street-level terrace + dressing (ARCH-NOBAR-PROPS, 17/12/2026).
// Source: references/21_truong_cong_dinh/owner/OWNER_fork_house_now_night.webp (owner photo, night, 1280x591; crops in
// screenshots/nobar_props/ref_*.jpg). Survey in references/32_tcd_realism/NOBAR_PROPS_REPORT.md. H = seen, M = scaled
// from a known size (standing person 1.62 m, step 0.17 m), INFERRED = guessed. No people, no logos (the round wall disc is
// a logo and is NOT reproduced; board text = menu + the opening hours printed in the photo caption only).
//
// API: buildNobarProps(ctx) -> THREE.Group (a handful of InstancedMeshes, ~8 draw calls).
//   ctx.F        fork-house frame from ArchBlock._forkSite(): { fx, fz, ux, uz, vx, vz, a0, o0, W, D }
//                world(a, o) = (fx + ux*a + vx*o, fz + uz*a + vz*o). House = a in [a0, a0+W], o in [o0, o0+D].
//                Left front in the photo = the TCĐ face o = o0 (outward -v, arched door); right front = the apex end a = a0
//                (outward -u, rounded with radius R, steps + chalkboard).
//   ctx.T        ground-floor / terrace level (m)          ctx.R   apex rounding radius (default D/2)
//   ctx.groundY  (x, z) => ground height (ArchBlock._gy)   ctx.night () => 0..1 (atmo.uNight.value)
//   ctx.xmas     seasonal Santa + fairy-lit tree (INFERRED seasonal, default false; ?xmas=1 in the hook)
//   ctx.doorU    a-offset of the arched door centre from the curve end (default 1.25 = arch.js k=0 bay centre)
//   ctx.depth    terrace depth in front of the left face (default 2.4 m, M)
//   ctx.parts    { noParking, menus, umbrellas, planters, lamps, terrace } set any to false to skip
import * as THREE from 'three';
import { FORK_HOUSE } from './tcdData.js';

// ---- shared (module-level) geometries + materials: ArchBlock.rebuild() drops the group, nothing to dispose here
let G = null;
function shared() {
  if (G) return G;
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12), sph = new THREE.SphereGeometry(0.5, 12, 8), cone = new THREE.ConeGeometry(0.5, 1, 12);
  const std = (rough = 0.75, metal = 0) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal });
  const warm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffc27a, emissiveIntensity: 1, roughness: 0.4 });
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; boardAtlas(cv.getContext('2d'));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const board = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.85 });
  G = { geo: { box, cyl, sph, cone }, mat: { wood: std(0.7), paint: std(0.6), fabric: std(0.95), plant: std(0.9), warm, board } };
  return G;
}
// board faces (text only): left half = black chalkboard (right front, by the steps), right half = white standing board
// (left end of the terrace). Chalk scribble is unreadable in the photo -> generic menu lines (INFERRED).
function boardAtlas(x) {
  const TM = FORK_HOUSE.tramMen || {}, menu = TM.menu || 'MENU', hrs = TM.hoursText || '19:00–02:00';
  x.fillStyle = '#16140f'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(235,230,215,0.85)'; x.textAlign = 'center'; x.font = 'bold 34px Georgia, serif'; x.fillText(menu, 128, 52);
  x.font = '17px Georgia, serif'; x.fillText(hrs, 128, 80);
  x.strokeStyle = 'rgba(235,230,215,0.55)'; x.lineWidth = 2;
  for (let i = 0; i < 7; i++) { const y = 108 + i * 20, w = 60 + ((i * 37) % 70); x.beginPath(); x.moveTo(40, y); x.lineTo(40 + w, y); x.stroke(); x.beginPath(); x.moveTo(196, y); x.lineTo(216, y); x.stroke(); }
  x.fillStyle = '#f1efe9'; x.fillRect(256, 0, 256, 256); x.strokeStyle = '#2a2622'; x.lineWidth = 6; x.strokeRect(262, 6, 244, 244);
  x.fillStyle = '#2a2622'; x.font = 'bold 36px Georgia, serif'; x.fillText(menu, 384, 60); x.font = '18px Georgia, serif'; x.fillText('cocktails', 384, 92); x.fillText(hrs, 384, 120);
  x.fillStyle = 'rgba(42,38,34,0.5)'; for (let i = 0; i < 5; i++) x.fillRect(300, 146 + i * 18, 120 + ((i * 29) % 50), 3);
}

// colours (sRGB-ish multipliers; night look checked on fork_nobar). Photo samples at night: chair/table timber #2e2119..#4a3424,
// umbrellas #b9ab92 (lit), chalkboard #1b1a17, easel #6b5236, post red #c8382c / white #e8e4dc, sign blue #1d48b0
const C = { wood: [0.2, 0.13, 0.08], woodTop: [0.26, 0.17, 0.1], easel: [0.42, 0.31, 0.19], fab: [0.73, 0.67, 0.56], pot: [0.24, 0.23, 0.22],
  leaf: [0.16, 0.32, 0.12], leaf2: [0.24, 0.4, 0.14], yellow: [0.86, 0.74, 0.18], red: [0.78, 0.12, 0.09], white: [0.9, 0.89, 0.86], blue: [0.1, 0.24, 0.68],
  metal: [0.12, 0.12, 0.12], brass: [0.55, 0.42, 0.22], skin: [0.92, 0.72, 0.6], green: [0.12, 0.38, 0.2], black: [0.05, 0.05, 0.05], bulb: [1, 0.86, 0.62], fairy: [1, 0.9, 0.45] };

class Kit {
  constructor() { this.L = {}; this._m = new THREE.Matrix4(); this._b = new THREE.Matrix4(); this._r = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); }
  // geo/mat keys, centre p [x,y,z], local x axis d = [dx,dz] (unit, horizontal), size s [sx,sy,sz], colour c, local tilt rot [rx,ry,rz]
  add(g, m, p, d, s, c, rot) {
    const k = g + '|' + m, Z = [-d[1], 0, d[0]];
    this._b.makeBasis(new THREE.Vector3(d[0], 0, d[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(Z[0], Z[1], Z[2]));
    if (rot) { this._e.set(rot[0], rot[1], rot[2]); this._r.makeRotationFromEuler(this._e); this._b.multiply(this._r); }
    this._b.scale(new THREE.Vector3(s[0], s[1], s[2])); this._b.setPosition(p[0], p[1], p[2]);
    (this.L[k] || (this.L[k] = [])).push([this._b.clone(), c]);
  }
  build(group) {
    const S = shared(); let n = 0;
    for (const [k, list] of Object.entries(this.L)) {
      const [g, m] = k.split('|'), im = new THREE.InstancedMesh(S.geo[g], S.mat[m], list.length), col = new THREE.Color();
      list.forEach(([M, c], i) => { im.setMatrixAt(i, M); im.setColorAt(i, col.setRGB(c[0], c[1], c[2])); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); im.castShadow = m !== 'warm'; im.receiveShadow = true; im.name = 'nobar:' + k; group.add(im); n += list.length;
    }
    return n;
  }
}

export function buildNobarProps(ctx) {
  const F = ctx.F, T = ctx.T, R = ctx.R ?? F.D / 2, gyf = ctx.groundY, P = { noParking: true, menus: true, umbrellas: true, planters: true, lamps: true, terrace: true, ...(ctx.parts || {}) };
  const { a0, o0, W, D } = F, U = [F.ux, F.uz], V = [F.vx, F.vz], nU = [-F.ux, -F.uz], nV = [-F.vx, -F.vz];
  const XZ = (a, o) => [F.fx + F.ux * a + F.vx * o, F.fz + F.uz * a + F.vz * o];
  const gy = (a, o) => { const [x, z] = XZ(a, o), g = gyf ? gyf(x, z) : T; return Number.isFinite(g) ? g : T; };
  const W3 = (a, o, y) => { const [x, z] = XZ(a, o); return [x, y, z]; };
  const dirAO = (da, db) => { const x = F.ux * da + F.vx * db, z = F.uz * da + F.vz * db, l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const K = new Kit(), S = shared(), group = new THREE.Group(); group.name = 'nobar:props';
  const B = (p, d, s, c, rot) => K.add('box', 'wood', p, d, s, c, rot);
  const glows = [];   // warm bulbs

  // ---- high bar chair (H/M): dark timber, ladder back; seat 0.42 sq at 0.72 m (seated heads level with a standing 1.62 m
  // person's head -> bar height), back top 1.12 m, foot rail 0.3 m. Faces along f (unit [x,z], the way the sitter looks).
  const chair = (x, z, f) => {
    const y = gyf ? gyf(x, z) : T, s = [f[1], -f[0]], at = (u, w, h) => [x + s[0] * u + f[0] * w, y + h, z + s[1] * u + f[1] * w];
    for (const u of [-0.18, 0.18]) for (const w of [-0.18, 0.18]) B(at(u, w, 0.215), s, [0.035, 0.43, 0.035], C.wood);   // gate g11 P1: dining-height seat 0.45
    B(at(0, 0, 0.45), s, [0.42, 0.045, 0.42], C.woodTop);
    for (const u of [-0.18, 0.18]) B(at(u, -0.19, 0.68), s, [0.035, 0.46, 0.035], C.wood);   // back posts
    for (const h of [0.62, 0.74, 0.86]) B(at(0, -0.19, h), s, [0.4, 0.05, 0.022], C.wood);    // ladder slats
    B(at(0, 0.18, 0.16), s, [0.36, 0.025, 0.025], C.wood); for (const u of [-0.18, 0.18]) B(at(u, 0, 0.12), f, [0.36, 0.025, 0.025], C.wood);   // foot rails
  };
  // ---- high table (M): top 1.1 (along d) x 0.6, 1.02 m, 4 square legs, rail; warm jar light on top (INFERRED)
  const table = (a, o, d, len = 1.1, wid = 0.6, light = true) => {
    const [x, z] = XZ(a, o), y = gy(a, o), e = [-d[1], d[0]], at = (u, w, h) => [x + d[0] * u + e[0] * w, y + h, z + d[1] * u + e[1] * w];
    B(at(0, 0, 0.74), d, [len, 0.045, wid], C.woodTop);   // g11: dining height to match the 0.45 seats
    for (const u of [-1, 1]) for (const w of [-1, 1]) B(at(u * (len / 2 - 0.07), w * (wid / 2 - 0.07), 0.36), d, [0.05, 0.72, 0.05], C.wood);
    for (const w of [-1, 1]) B(at(0, w * (wid / 2 - 0.07), 0.2), d, [len - 0.14, 0.03, 0.03], C.wood);
    if (light) { K.add('cyl', 'warm', at(len * 0.2, 0, 0.81), d, [0.07, 0.09, 0.07], C.bulb); glows.push(1); }
    return { x, z, y, at, e };
  };
  // ---- terrace in front of the left (TCĐ) face (H: one row of high tables parallel to the wall, chairs on the wall side
  // and the street side, crowded from the apex curve back to the planter / white board at the left end; M: 5 tables,
  // pitch ~1.55 m, table centre ~1.15 m off the wall, outer chairs ~1.75 m)
  const depth = ctx.depth ?? 2.4, oT = o0 - Math.min(1.15, depth * 0.48), doorA = a0 + R + (ctx.doorU ?? 1.25);
  if (P.terrace) {
    const aS = a0 + R * 0.55, aE = a0 + W - 1.1, n = 5;
    for (let i = 0; i < n; i++) {
      const a = aS + (aE - aS) * i / (n - 1), t = table(a, oT, U);
      for (const u of [-0.3, 0.3]) for (const side of [-1, 1]) {   // side -1 = wall side (sitter faces the street), +1 = street side
        const c = XZ(a + u, oT - side * 0.6 * (side > 0 ? 1 : 0.95)); chair(c[0], c[1], side > 0 ? V : nV);
      }
    }
    // apex curve: one high table + 2 chairs under the curve box window, beside the no-parking post (H, d4 crop)
    { const th = Math.PI * 1.08, dd = dirAO(Math.cos(th), Math.sin(th) * 0.7), ca = a0 + R + Math.cos(th) * (R + 0.75), co = o0 + R + Math.sin(th) * (R + 0.75);
      const tg = [dd[1], -dd[0]]; table(ca, co, tg, 0.9, 0.55);
      for (const s2 of [-1, 1]) { const [x, z] = XZ(ca, co); chair(x + dd[0] * 0.55 * s2 + tg[0] * 0.15, z + dd[1] * 0.55 * s2 + tg[1] * 0.15, s2 > 0 ? [-dd[0], -dd[1]] : dd); } }
  }
  // ---- 2 furled market umbrellas against the wall right of the arched door (H, c1 crop: beige, ~2.6 m tall)
  if (P.umbrellas) for (const da of [-1.25, -1.6]) {
    const [x, z] = XZ(doorA + da, o0 - 0.3), y = gy(doorA + da, o0 - 0.3);
    K.add('cyl', 'paint', [x, y + 1.3, z], U, [0.035, 2.6, 0.035], C.metal); B([x, y + 0.04, z], U, [0.45, 0.08, 0.45], C.metal);
    K.add('sph', 'fabric', [x, y + 1.85, z], U, [0.26, 1.35, 0.26], C.fab); K.add('cone', 'fabric', [x, y + 2.62, z], U, [0.12, 0.12, 0.12], C.fab);
  }
  // ---- planters at the left end (H, d2 crop): slim tree ~2.3 m in a dark pot, yellow-flower box beside it
  if (P.planters) {
    const ta = a0 + W - 0.35, to = o0 - 0.55, [x, z] = XZ(ta, to), y = gy(ta, to);
    B([x, y + 0.3, z], U, [0.55, 0.6, 0.55], C.pot); K.add('cyl', 'paint', [x, y + 0.95, z], U, [0.06, 0.8, 0.06], [0.3, 0.22, 0.14]);
    [[1.25, 0.42], [1.6, 0.36], [1.92, 0.3], [2.2, 0.2]].forEach(([h, r], i) => K.add('sph', 'plant', [x + (i % 2 ? 0.05 : -0.04), y + h, z], U, [r * 2, r * 2.1, r * 2], i % 2 ? C.leaf2 : C.leaf));
    const fa = ta + 0.25, fo = o0 - 1.25, [x2, z2] = XZ(fa, fo), y2 = gy(fa, fo);
    B([x2, y2 + 0.22, z2], U, [0.75, 0.44, 0.42], C.pot);
    for (let i = 0; i < 7; i++) K.add('sph', 'plant', [x2 + U[0] * (-0.28 + i * 0.093), y2 + 0.5 + (i % 2) * 0.06, z2 + U[1] * (-0.28 + i * 0.093)], U, [0.2, 0.18, 0.2], i % 3 ? C.yellow : C.leaf2);
  }
  // ---- standing menu boards. White board on two legs at the left end facing the street (H, d2: ~0.65 x 0.85 m, top 1.3 m);
  // black chalkboard on a light-timber easel on the right front by the steps (H, d3: board ~0.55 x 0.85, top ~1.35 m)
  const boards = [];
  if (P.menus) {
    { const ba = a0 + W + 0.05, bo = o0 - 1.75, [x, z] = XZ(ba, bo), y = gy(ba, bo), d = dirAO(1, 0.35);
      for (const s2 of [-0.28, 0.28]) B([x + d[0] * s2, y + 0.45, z + d[1] * s2], d, [0.04, 0.9, 0.04], C.metal);
      B([x, y + 0.88, z], d, [0.7, 0.9, 0.03], C.white); boards.push({ c: [x, y + 0.88, z], d, n: [d[1], -d[0]], w: 0.64, h: 0.84, u0: 0.5 }); }
    { const k = 0.85, ca = a0 - 0.2, co = o0 + D - 0.7 - 1.2,   /* g48: stands ON the terrace (0.55 m), on a terrace extension block */ [x, z] = XZ(ca, co), y = gy(ca, co) + 0.55, d = V, f = nU, lean = 0.2;   // g36: chalkboard easel 1.8 m toward the bay (night -2 col), 1/1.6 the size
      for (const s2 of [-0.3, 0.3]) { B([x + d[0] * s2 * k + f[0] * 0.08 * k, y + 0.66 * k, z + d[1] * s2 * k + f[1] * 0.08 * k], d, [0.045, 1.36 * k, 0.035], C.easel, [lean, 0, 0]); }
      B([x - f[0] * 0.2 * k, y + 0.6 * k, z - f[1] * 0.2 * k], d, [0.04, 1.22 * k, 0.035], C.easel, [-0.33, 0, 0]);   // rear leg
      B([x + f[0] * 0.03, y + 0.36 * k, z + f[1] * 0.03], d, [0.62 * k, 0.04, 0.03], C.easel, [lean, 0, 0]);   // ledge
      for (let q = 0; q < 5; q++) { const tq = (q + 0.5) / 5, w = 1.3 * Math.sqrt(1 - tq * tq) + 0.2; B([x + f[0] * (tq * 0.55 - 0.25), y - 0.3, z + f[1] * (tq * 0.55 - 0.25)], d, [w, 0.6, 0.13], [0.62, 0.56, 0.46].map(v => v * (0.92 + 0.04 * (q % 2))), [0, 0, 0]); }   // g51: CURVED stone plinth (5 slices, rounded front)
      const bc = [x, y + 0.86 * k, z]; B(bc, d, [0.6 * k, 0.9 * k, 0.025], C.easel, [lean, 0, 0]);
      boards.push({ c: [bc[0] + f[0] * 0.016, bc[1], bc[2] + f[1] * 0.016], d, n: f, w: 0.55 * k, h: 0.84 * k, u0: 0, lean }); }
  }
  // ---- no-parking sign at the apex (H): red/white banded post, round sign (blue field, red ring + slash), centre ~2.5 m
  if (P.noParking) {
    const th = Math.PI * 1.25 + 0.21, pa = a0 + R + Math.cos(th) * (R + 1.05), po = o0 + R + Math.sin(th) * (R + 1.05), [x, z] = XZ(pa, po), y = gy(pa, po);
    const face = dirAO(-0.45, -1);   // sign faces down lower TCĐ toward the photo camera (H)
    for (let k = 0; k < 7; k++) K.add('cyl', 'paint', [x, y + 0.2 + k * 0.4, z], face, [0.06, 0.4, 0.06], k % 2 ? C.white : C.red);
    const s = [face[1], -face[0]], cy = y + 2.9, cx = x + face[0] * 0.05, cz = z + face[1] * 0.05;
    K.add('cyl', 'paint', [cx, cy, cz], s, [0.62, 0.02, 0.62], C.red, [Math.PI / 2, 0, 0]);
    K.add('cyl', 'paint', [cx + face[0] * 0.012, cy, cz + face[1] * 0.012], s, [0.47, 0.02, 0.47], C.blue, [Math.PI / 2, 0, 0]);
    B([cx + face[0] * 0.024, cy, cz + face[1] * 0.024], s, [0.46, 0.06, 0.01], C.red, [0, 0, -Math.PI / 4]);
  }
  // ---- lamps: pendant in the arched doorway (H: bright source at the arch crown, c1), brass sconces on the left face piers
  // either side of the door and at the curve ends at 2.5 m (INFERRED: the photo shows lit patches, the fittings are unreadable)
  if (P.lamps) {
    { const [x, z] = XZ(doorA, o0 + 0.35); K.add('cyl', 'paint', [x, T + 3.0, z], U, [0.012, 0.35, 0.012], C.metal); K.add('cone', 'paint', [x, T + 2.79, z], U, [0.3, 0.14, 0.3], C.brass); K.add('sph', 'warm', [x, T + 2.71, z], U, [0.12, 0.12, 0.12], C.bulb); glows.push(1); }
    for (const a of [doorA - 1.25, doorA + 1.25, a0 + W - 0.4]) {
      const [x, z] = XZ(a, o0), n = nV, y = T + 2.45;
      B([x + n[0] * 0.02, y, z + n[1] * 0.02], U, [0.1, 0.16, 0.03], C.brass);
      B([x + n[0] * 0.1, y + 0.02, z + n[1] * 0.1], U, [0.025, 0.025, 0.16], C.brass);
      K.add('cyl', 'warm', [x + n[0] * 0.19, y + 0.1, z + n[1] * 0.19], U, [0.1, 0.16, 0.1], C.bulb);
      K.add('cone', 'paint', [x + n[0] * 0.19, y + 0.22, z + n[1] * 0.19], U, [0.17, 0.08, 0.17], C.black); glows.push(1);
    }
  }
  // ---- Christmas (INFERRED seasonal, off by default): inflatable Santa climbing onto the white canopy box of the left
  // neighbour (H position, c3 crop: ~1.6 m figure at 3.3-4.6 m, green sack), small tree with yellow fairy lights beside him
  if (ctx.xmas) {
    const ba = a0 + W + 0.75, bo = o0 - 0.55, [x, z] = XZ(ba, bo), yb = T + 3.25, d = U, f = nV, at = (u, w, h) => [x + d[0] * u + f[0] * w, yb + h, z + d[1] * u + f[1] * w];
    K.add('box', 'paint', at(0, 0, 0.3), d, [1.5, 0.6, 1.1], C.white);   // white canopy box (neighbour)
    K.add('sph', 'paint', at(-0.1, 0.3, 1.0), d, [0.62, 0.8, 0.55], C.red);           // body
    K.add('box', 'paint', at(-0.1, 0.3, 0.8), d, [0.62, 0.08, 0.56], C.white);        // fur hem
    K.add('sph', 'paint', at(-0.25, 0.42, 1.55), d, [0.34, 0.34, 0.34], C.skin);      // face
    K.add('sph', 'paint', at(-0.25, 0.52, 1.45), d, [0.3, 0.26, 0.24], C.white);      // beard
    K.add('cone', 'paint', at(-0.35, 0.38, 1.85), d, [0.34, 0.42, 0.34], C.red, [0, 0, 0.7]); K.add('sph', 'paint', at(-0.5, 0.38, 1.98), d, [0.11, 0.11, 0.11], C.white);
    for (const [u, rz] of [[0.25, -0.5], [0.0, -0.2]]) { K.add('cyl', 'paint', at(u, 0.45, 0.45), d, [0.2, 0.62, 0.2], C.red, [0, 0, rz]); K.add('sph', 'paint', at(u + 0.12, 0.55, 0.08), d, [0.24, 0.2, 0.3], C.black); }   // legs over the edge, boots
    K.add('cyl', 'paint', at(-0.4, 0.4, 1.15), d, [0.15, 0.55, 0.15], C.red, [0, 0, 0.9]); K.add('sph', 'paint', at(-0.62, 0.42, 1.3), d, [0.13, 0.13, 0.13], C.white);
    K.add('sph', 'paint', at(0.15, -0.05, 1.2), d, [0.55, 0.6, 0.45], C.green);      // sack
    const tx = at(0.55, -0.2, 0.6); K.add('cone', 'plant', [tx[0], tx[1] + 0.5, tx[2]], d, [0.6, 1.0, 0.6], C.green);
    for (let i = 0; i < 16; i++) { const h = 0.12 + (i / 16) * 0.8, r = 0.3 * (1 - h / 1.05) + 0.02, t = i * 2.4; K.add('sph', 'warm', [tx[0] + Math.cos(t) * r, tx[1] + h + 0.08, tx[2] + Math.sin(t) * r], d, [0.035, 0.035, 0.035], C.fairy); }
    for (let i = 0; i <= 12; i++) K.add('sph', 'warm', at(-0.75 + i * 0.125, -0.56, 0.02 + Math.abs(Math.sin(i * 0.8)) * 0.06), d, [0.03, 0.03, 0.03], C.fairy);   // fairy string on the canopy edge
  }
  // ---- g9 props: guests at the terrace tables (simple seated / standing figures, ~2/3 of the chairs taken) + an A-board
  // by the corner steps. Clothing colours INFERRED (night photo: dark jackets, a few light tops).
  const CL = [[0.12, 0.12, 0.14], [0.55, 0.5, 0.42], [0.2, 0.24, 0.32], [0.62, 0.15, 0.14], [0.85, 0.83, 0.78], [0.1, 0.1, 0.1], [0.32, 0.3, 0.22]];
  const HAIR = [[0.06, 0.05, 0.04], [0.15, 0.1, 0.06], [0.04, 0.04, 0.04]];
  let nP = 0;
  const person = (x, z, f, seated) => {
    const y = gyf ? gyf(x, z) : T, s = [f[1], -f[0]], c = CL[nP % CL.length], h2 = HAIR[nP % HAIR.length]; nP++;
    const at = (w, h) => [x + f[0] * w, y + h, z + f[1] * w];
    if (seated) {
      // gate g11 P1: hips on the 0.45 m seat, torso 0.47-1.03, head centre ~1.2 (top ~1.31)
      K.add('cyl', 'paint', at(-0.04, 0.75), s, [0.36, 0.56, 0.26], c);
      B(at(0.17, 0.5), f, [0.34, 0.12, 0.4], [0.16, 0.17, 0.22]);
      for (const u of [-0.09, 0.09]) K.add('cyl', 'paint', [x + f[0] * 0.36 + s[0] * u, y + 0.23, z + f[1] * 0.36 + s[1] * u], s, [0.11, 0.46, 0.11], [0.14, 0.15, 0.2]);
      K.add('sph', 'paint', at(-0.02, 1.17), s, [0.2, 0.24, 0.21], C.skin); K.add('sph', 'paint', at(-0.05, 1.23), s, [0.22, 0.16, 0.23], h2);
    } else {
      for (const u of [-0.1, 0.1]) K.add('cyl', 'paint', [x + s[0] * u, y + 0.44, z + s[1] * u], s, [0.13, 0.88, 0.13], [0.14, 0.15, 0.2]);
      K.add('cyl', 'paint', at(0, 1.2), s, [0.38, 0.66, 0.26], c);
      K.add('sph', 'paint', at(0, 1.66), s, [0.21, 0.25, 0.22], C.skin); K.add('sph', 'paint', at(-0.03, 1.72), s, [0.23, 0.17, 0.24], h2);
    }
  };
  if (P.terrace) {
    const aS = a0 + R * 0.55, aE = a0 + W - 1.1, n = 5;
    for (let i = 0; i < n; i++) {
      const a = aS + (aE - aS) * i / (n - 1); let j = 0;
      for (const u of [-0.3, 0.3]) for (const side of [-1, 1]) {
        if ((i * 4 + j++) % 3 === 2 && side < 0) continue;   // g16 P1: every street-side (front-row) chair taken
        const c = XZ(a + u, oT - side * 0.6 * (side > 0 ? 1 : 0.95)); person(c[0], c[1], side > 0 ? V : nV, true);
      }
    }
    for (const [da, do2, fa2, fo2] of [[1.4, -2.0, 0, 1]]) {   // gate g16 P1: the 2 standing figures in front of the front row read as standing guests; only one left at the street edge
      const [x, z] = XZ(a0 + R * 0.55 + da, o0 + do2); person(x, z, dirAO(fa2, fo2), false);
    }
  }
  // A-board (sandwich board), gate g11 P2: BLACK chalkboard in a timber frame at the RIGHT foot of the apex steps (TBH end of
  // the foot flight, owner photo), not white at the left
  { const ba = a0 - 3.3, bo = o0 + R + 0.35, [x, z] = XZ(ba, bo), y = gy(ba, bo), d = U, f = nV;   // gate g16 P2: face turned to the street / fork_nobar camera (normal -v), 0.4 m toward TBH (ref x 690-716)
    for (const sg of [-1, 1]) B([x + f[0] * 0.16 * sg, y + 0.48, z + f[1] * 0.16 * sg], d, [0.55, 0.95, 0.03], C.easel, [0.17 * sg, 0, 0]);
    for (const sg of [-1, 1]) B([x + f[0] * 0.172 * sg, y + 0.55, z + f[1] * 0.172 * sg], d, [0.47, 0.72, 0.01], [0.04, 0.045, 0.04], [0.17 * sg, 0, 0]);
    for (const sg of [-1, 1]) for (const [dy, w] of [[0.78, 0.3], [0.66, 0.36], [0.56, 0.24], [0.46, 0.32], [0.36, 0.2]]) B([x + f[0] * 0.178 * sg, y + dy, z + f[1] * 0.178 * sg], d, [w, 0.018, 0.004], [0.75, 0.74, 0.7], [0.17 * sg, 0, 0]);
  }
  K.build(group);
  // board faces: one merged textured mesh (1 draw call)
  if (boards.length) {
    const pos = [], uv = [], nor = [], idx = [];
    for (const b of boards) {
      const up = b.lean ? [Math.sin(b.lean) * -b.n[0], Math.cos(b.lean), Math.sin(b.lean) * -b.n[1]] : [0, 1, 0];
      const n0 = pos.length / 3, hw = b.w / 2, hh = b.h / 2, c = [b.c[0] + b.n[0] * 0.02, b.c[1], b.c[2] + b.n[1] * 0.02];
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const r = [b.n[1], -b.n[0]];   // right-hand direction seen from the front
        pos.push(c[0] + r[0] * hw * sx + up[0] * hh * sy, c[1] + up[1] * hh * sy, c[2] + r[1] * hw * sx + up[2] * hh * sy);
        uv.push(b.u0 + (sx + 1) / 4, (sy + 1) / 2); nor.push(b.n[0], 0, b.n[1]);
      }
      idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, S.mat.board); m.name = 'nobar:boards'; m.receiveShadow = true; group.add(m);
  }
  // night drive: shared materials follow atmo.uNight once per frame (called from whichever nobar mesh renders first)
  const night = ctx.night || (() => 0); let last = -1;
  const drive = () => { const nn = night(); if (nn === last) return; last = nn; S.mat.warm.emissiveIntensity = 0.15 + nn * 3.0; S.mat.board.emissiveIntensity = nn * 0.18; };
  drive(); for (const o of group.children) o.onBeforeRender = drive;
  group.userData = { draws: group.children.length, bulbs: glows.length, frame: { a0, o0, W, D, R, T, doorA, oT } };
  return group;
}
