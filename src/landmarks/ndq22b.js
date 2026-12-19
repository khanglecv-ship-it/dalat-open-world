import * as THREE from 'three';
import { textSign, canvasTex, R } from './kit.js';
import { BOOKMARKS } from '../core/bookmarks.js';

// 22B NGUYỄN ĐÌNH QUÂN (Cam Ly ward), opposite Villa Thiên Ân Đà Lạt. Rebuilt 2026-12-16 by agent NDQ-22B from the
// evidence table in references/22_ndq_camly/REBUILD_22B.md (owner-supplied images references/22_ndq_camly/owner_22b/
// owner_22b_1..7 = o1..o7 below; supplied for this lot only). Walkable structure, not a facade:
// road -> slab strip -> concrete apron -> ramp between two rubble walls -> terrace / left yard -> house fronts.
// POSITION: ramp foot at chainage 232 (m west of the Hoàng Văn Thụ end of OSM way 1427440052), north side, from the o3
// pano coordinate (11.9411539, 108.4157132 -> chainage 226.1, heading 313.8°) + o4/o6/o7 cross-checks (REBUILD_22B §1).
// FRAME: u = chainage - 232 (+ = west), v = metres north of the north road edge (centreline + w/2), y = absolute metres.
// EVIDENCE (see the report for image coordinates):
//   slab strip + drain grate + rebar bundles on the verge                                  o1, o3, o4
//   lower-tier rubble front wall with orange brick coping, top sloping down to the ramp foot o1, o3, o4, o6
//   steep concrete ramp from the E end rising W between the walls                          o1, o3, o4
//   upper-tier rubble back wall with a row of pots, umbrella + "BÁNH XÈO" board on top      o1, o3, o4, o6, o7
//   beige house (white-framed window + glazed white double door, brown fascia, long low roof) o1, o5, o6, o7
//   dark open shed + green panel, left beige house, corrugated / red-brick hut, dracaena, rose  o1, o4, o6
//   barred house: red roof + green annex, grey corrugated upper front, white bars, turquoise / brown lower panels, steps  o2, o3, o6, o7
//   concrete poles + sagging wires, red-dirt cut + pine hill behind                         o1, o3, o4, o5, o6
// INFERRED: every height (ramp rise 1.9 m above the road at its top, walls, eaves), house depths (from o7 at ~10 px/m),
// window/door sizes, the lights (window glow, a bulb under the umbrella, the shed bulb), the west boundary wall, the
// red-soil extent. The game road climbs ~8 % here, so the yard follows the road grade (the photos look flatter).
// RUNTIME HOOKS (flagged, ?ndq22b=0 turns the whole lot off):
//   * terrain: heightfield nodes inside the lot polygon are lowered under the ramp / yard (5 m grid) before the terrain
//     tiles stream -> request for a real terrain edit in the report;
//   * camly_ndq.glb (camLy.js, not mine) has generic north-side walls / terraces / houses in this stretch: their
//     triangles inside the lot polygon are collapsed and their colliders / walk grid are disabled there.

export const NDQ22B = { C0: 232, U0: -7.3, U1: 24.5, V1: 21.0 };
const URLP = new URLSearchParams(location.search);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ textures (procedural, original)
function cvTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// o1 / o3 close-ups: small, flat, irregular grey-beige stones (~10-30 cm) in rough courses with light mortar joints.
// Original procedural texture (canvas), 512 px = RUBBLE_M metres; albedo + height -> normal.
const RUBBLE_M = 0.85;
function flatRubble() {
  // random rubble (o1 / o3 close-ups, owner feedback v2): rounded-irregular stones of mixed size (~10-35 cm), grey-beige,
  // NO horizontal courses, light mortar joints. Tileable jittered Voronoi with merged cells + domain warp.
  const N = 512, G = 12, r = R(2203), pts = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push({ x: (i + 0.15 + 0.7 * r()) / G, y: (j + 0.15 + 0.7 * r()) / G, s: r() });
  const PAL = [[164, 154, 138], [152, 142, 126], [174, 164, 147], [144, 135, 121], [182, 171, 152], [136, 128, 115], [168, 158, 142], [158, 146, 128], [148, 140, 128], [176, 168, 154]];   // o14 x 0-550, y 480-720: warm grey-brown
  for (const p of pts) { p.c = PAL[Math.floor(r() * PAL.length)]; p.k = 0.93 + r() * 0.12; p.big = r() < 0.25; }
  const col = document.createElement('canvas'); col.width = col.height = N; const g = col.getContext('2d'); const A = g.createImageData(N, N);
  const H = new Float32Array(N * N); const nz = (x, y, s) => { const v = Math.sin(x * 12.9898 + y * 78.233 + s * 37.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const wu = u + 0.012 * Math.sin(v * 6.283 * 3 + 1.3) + 0.008 * Math.sin(v * 6.283 * 7), wv = v + 0.012 * Math.sin(u * 6.283 * 3 + 0.4) + 0.008 * Math.sin(u * 6.283 * 6);
    let d1 = 9, d2 = 9, k1 = 0;
    for (let q = 0; q < pts.length; q++) { const p = pts[q]; let dx = wu - p.x, dy = wv - p.y; dx -= Math.round(dx); dy -= Math.round(dy);
      const w = p.big ? 0.7 : 1, d = (dx * dx + dy * dy) * w * w; if (d < d1) { d2 = d1; d1 = d; k1 = q; } else if (d < d2) d2 = d; }
    const e = Math.sqrt(d2) - Math.sqrt(d1), p = pts[k1], o = (y * N + x) * 4;
    const jw = 0.0045 + 0.0025 * nz(x >> 3, y >> 3, 1);
    if (e < jw) { const m = 186 + 14 * nz(x, y, 2); A.data[o] = m; A.data[o + 1] = m * 0.96; A.data[o + 2] = m * 0.9; H[y * N + x] = 0; }
    else { const t = Math.min(1, (e - jw) / 0.03), sh = 0.88 + 0.12 * t, gr = 0.94 + 0.1 * nz(x, y, 3), k = p.k * sh * gr;
      A.data[o] = p.c[0] * k; A.data[o + 1] = p.c[1] * k; A.data[o + 2] = p.c[2] * k; H[y * N + x] = 0.55 + 0.45 * t; }
    A.data[o + 3] = 255;
  }
  g.putImageData(A, 0, 0);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,64,52,${0.03 + r() * 0.05})`; g.fillRect(r() * N, r() * N, 6 + r() * 30, 20 + r() * 90); }   // damp streaks
  const nc = document.createElement('canvas'); nc.width = nc.height = N; const nx = nc.getContext('2d'), im = nx.createImageData(N, N);
  const Hh = (x, y) => H[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
  for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) { let a = (Hh(xx - 1, yy) - Hh(xx + 1, yy)) * 2.5, b = (Hh(xx, yy - 1) - Hh(xx, yy + 1)) * -2.5, c = 1; const l = Math.hypot(a, b, c); const o = (yy * N + xx) * 4;
    im.data[o] = (a / l * 0.5 + 0.5) * 255; im.data[o + 1] = (b / l * 0.5 + 0.5) * 255; im.data[o + 2] = (c / l * 0.5 + 0.5) * 255; im.data[o + 3] = 255; }
  nx.putImageData(im, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return { map: tex(col, true), normalMap: tex(nc, false) };
}
function makeMaterials() {
  const M = {};
  const rb = flatRubble();
  M.rubble = new THREE.MeshStandardMaterial({ map: rb.map, normalMap: rb.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.95, color: 0xf2e9dc, name: 'N22_rubble' });   // tuned so the rendered o1 wall mean ~ photo #6c614b (warm grey-beige)
  M.brick = new THREE.MeshStandardMaterial({ roughness: 0.9, name: 'N22_brick', map: cvTex(256, 128, (g, W, H) => {
    const r = R(41); g.fillStyle = '#8e8478'; g.fillRect(0, 0, W, H);
    for (let row = 0; row < 4; row++) for (let c = -1; c < 5; c++) { const x = c * 64 + (row % 2) * 32, v = 0.8 + r() * 0.3, grey = r() < 0.35; g.fillStyle = grey ? `rgb(${150 * v | 0},${145 * v | 0},${138 * v | 0})` : `rgb(${178 * v | 0},${122 * v | 0},${86 * v | 0})`; g.fillRect(x + 2, row * 32 + 2, 60, 28); }   // o1 coping mean #a48768 (muted)
  }) });
  const concTex = cvTex(512, 512, (g, W, H) => { const r = R(7); g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16000; i++) { const v = 150 + r() * 70 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 12},0.22)`; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 4); }
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(120,95,70,${0.05 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * W, r() * H, 20 + r() * 90, 10 + r() * 50, r() * 3, 0, 7); g.fill(); }   // red-dust stains (o1 ramp)
  });
  M.conc = new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.95, color: 0xdcc8a8, name: 'N22_conc' });
  M.ramp = new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.97, color: 0xe6d6b8, name: 'N22_ramp' });   // dusty tan (o1, o3)
  M.slab = new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.9, color: 0xd6cdb8, name: 'N22_slab' });
  const plTex = cvTex(512, 512, (g, W, H) => { const r = R(5); g.fillStyle = '#e4ddd0'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { const v = 200 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},0.25)`; g.fillRect(r() * W, r() * H, 2 + r() * 6, 2 + r() * 6); }
    for (let i = 0; i < 18; i++) { const x = r() * W; const gr = g.createLinearGradient(0, H * 0.6, 0, H); gr.addColorStop(0, 'rgba(90,80,60,0)'); gr.addColorStop(1, 'rgba(90,80,60,0.22)'); g.fillStyle = gr; g.fillRect(x, H * 0.6, 8 + r() * 40, H * 0.4); }
  });
  M.render = new THREE.MeshStandardMaterial({ map: plTex, roughness: 0.92, color: 0xe0cba2, name: 'N22_render' });   // beige (o1, o5)
  M.renderL = new THREE.MeshStandardMaterial({ map: plTex, roughness: 0.92, color: 0xd9c9a8, name: 'N22_renderL' });
  // corrugated sheet: vertical ribs (map + normal), colour per material
  const corrMap = cvTex(256, 64, (g, W, H) => { for (let x = 0; x < W; x++) { const s = 0.78 + 0.22 * Math.cos(x / W * Math.PI * 2 * 12); g.fillStyle = `rgb(${255 * s | 0},${255 * s | 0},${255 * s | 0})`; g.fillRect(x, 0, 1, H); }
    const r = R(3); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(110,80,60,${r() * 0.12})`; g.fillRect(r() * W, r() * H, 3 + r() * 20, 2 + r() * 30); } });
  const corrN = cvTex(256, 4, (g, W, H) => { for (let x = 0; x < W; x++) { const s = -Math.sin(x / W * Math.PI * 2 * 12); g.fillStyle = `rgb(${(s * 0.55 * 0.5 + 0.5) * 255 | 0},128,${Math.sqrt(1 - 0.3 * s * s) * 255 | 0})`; g.fillRect(x, 0, 1, H); } }, false);
  const corr = (name, c, rough = 0.55, metal = 0.35) => new THREE.MeshStandardMaterial({ map: corrMap, normalMap: corrN, roughness: rough, metalness: metal, color: c, name });
  M.corrGrey = corr('N22_corrGrey', 0xb4b8ba);
  M.corrRoof = corr('N22_corrRoof', 0xa3a8ab, 0.6, 0.3);
  M.corrRed = corr('N22_corrRed', 0xb4645a, 0.65, 0.2);       // o6 #c57b77 sunlit
  M.corrGreen = corr('N22_corrGreen', 0x9fbc9a, 0.6, 0.2);   // o6 #d4dac4 sunlit, pale
  M.corrBlue = corr('N22_corrBlue', 0x8ea4b2, 0.6, 0.3);      // o6 #94acbb
  M.corrRust = corr('N22_corrRust', 0x8a5238, 0.8, 0.15);
  M.corrDark = corr('N22_corrDark', 0x55575a, 0.7, 0.3);
  M.white = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.5, name: 'N22_white' });
  M.turq = new THREE.MeshStandardMaterial({ color: 0x5f9c8c, roughness: 0.45, name: 'N22_turq' });
  M.brown = new THREE.MeshStandardMaterial({ color: 0x4a3d32, roughness: 0.7, name: 'N22_brown' });
  M.fascia = new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.75, name: 'N22_fascia' });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.95, name: 'N22_dark' });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.15, metalness: 0.4, emissive: 0xffb56a, emissiveIntensity: 0, name: 'N22_glass' });
  M.green = new THREE.MeshStandardMaterial({ color: 0x2f8a5a, roughness: 0.5, name: 'N22_green' });
  M.steel = new THREE.MeshStandardMaterial({ color: 0x3e3836, roughness: 0.6, metalness: 0.5, name: 'N22_steel' });
  M.rebar = new THREE.MeshStandardMaterial({ color: 0x3b3330, roughness: 0.55, metalness: 0.6, name: 'N22_rebar' });
  M.pot = new THREE.MeshStandardMaterial({ color: 0xa65a3c, roughness: 0.85, name: 'N22_pot' });
  M.potGrey = new THREE.MeshStandardMaterial({ color: 0x9a9894, roughness: 0.85, name: 'N22_potGrey' });
  M.blue = new THREE.MeshStandardMaterial({ color: 0x2b5fb0, roughness: 0.6, name: 'N22_blue' });
  M.bag = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.7, name: 'N22_bag' });
  M.leaf = new THREE.MeshStandardMaterial({ color: 0x4a6e2f, roughness: 0.85, name: 'N22_fol' });
  M.leafDark = new THREE.MeshStandardMaterial({ color: 0x34522a, roughness: 0.9, name: 'N22_folD' });
  M.card = new THREE.MeshStandardMaterial({ color: 0x50683a, roughness: 0.8, side: THREE.DoubleSide, name: 'N22_leafCard' });   // o1 / o14 peach leaves
  M.cardL = new THREE.MeshStandardMaterial({ color: 0x6c8448, roughness: 0.8, side: THREE.DoubleSide, name: 'N22_leafCardL' });
  M.fruit = new THREE.MeshStandardMaterial({ color: 0xb3b04c, roughness: 0.6, name: 'N22_peach' });
  M.flowerP = new THREE.MeshStandardMaterial({ color: 0xe49ab8, roughness: 0.8, side: THREE.DoubleSide, name: 'N22_flowerPink' });
  M.blade = new THREE.MeshStandardMaterial({ color: 0x86a542, roughness: 0.7, side: THREE.DoubleSide, name: 'N22_blade' });
  M.rose = new THREE.MeshStandardMaterial({ color: 0xc8202c, roughness: 0.6, name: 'N22_rose' });
  M.trunk = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9, name: 'N22_trunk' });
  M.fabric = new THREE.MeshStandardMaterial({ color: 0x9ea2a6, roughness: 0.85, side: THREE.DoubleSide, name: 'N22_fabric' });
  M.pole = new THREE.MeshStandardMaterial({ map: concTex, color: 0xb0aea7, roughness: 0.9, name: 'N22_pole' });
  M.wire = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.6, name: 'N22_wire' });
  M.bulb = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc070, emissiveIntensity: 0, name: 'N22_bulb' });
  M.grate = new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.7, metalness: 0.5, name: 'N22_grate', map: cvTex(64, 64, (g, W, H) => { g.fillStyle = '#777'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; for (let x = 4; x < W; x += 8) g.fillRect(x, 4, 4, H - 8); }) });
  M.soil = new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, name: 'N22_soil',
    map: cvTex(256, 256, (g, W, H) => { const r = R(17); g.fillStyle = '#8f7a58'; g.fillRect(0, 0, W, H);   // dry grass / red soil (o5, o6)
      for (let i = 0; i < 140; i++) { const x = r() * W, y = r() * H, rad = 12 + r() * 40, a = 0.25 + r() * 0.35, red = r() < 0.7;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad); const c = red ? [160 + r() * 30, 72 + r() * 20, 44 + r() * 12] : [150, 130, 80];
        gr.addColorStop(0, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`); gr.addColorStop(1, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }) });
  return M;
}

// ------------------------------------------------------------------ mesher (local frame: x = u, y = absolute, z = v)
class Mesher {
  constructor() { this.m = new Map(); }
  _b(mat) { let b = this.m.get(mat); if (!b) this.m.set(mat, b = { p: [], n: [], uv: [], T: mat.userData.tile || 1.6 }); return b; }
  // quad a b c d (counter-clockwise seen from 'out'); uvs world-projected by the dominant axis
  quad(mat, a, b, c, d, out) {
    const B = this._b(mat), T = B.T;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    let L = Math.hypot(...n); if (L < 1e-9) { const e3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [e2[1] * e3[2] - e2[2] * e3[1], e2[2] * e3[0] - e2[0] * e3[2], e2[0] * e3[1] - e2[1] * e3[0]]; L = Math.hypot(...n); if (L < 1e-9) return; }
    n = n.map(x => x / L);
    if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, d] = [d, b]; n = n.map(x => -x); }
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const uv = (p) => ay > 0.6 ? [p[0] / T, p[2] / T] : ax > az ? [p[2] / T, p[1] / T] : [p[0] / T, p[1] / T];
    for (const p of [a, b, c, a, c, d]) { B.p.push(...p); B.n.push(...n); B.uv.push(...uv(p)); }
  }
  // prism over u0..u1 x v0..v1 with bottom/top heights at u0 and u1 (top may slope along u)
  prism(mat, u0, u1, v0, v1, b0, b1, t0, t1, skip = '', topMat = null) {
    const P = (u, y, v) => [u, y, v];
    const A0 = P(u0, b0, v0), A1 = P(u1, b1, v0), A2 = P(u1, b1, v1), A3 = P(u0, b0, v1), T0 = P(u0, t0, v0), T1 = P(u1, t1, v0), T2 = P(u1, t1, v1), T3 = P(u0, t0, v1);
    if (!skip.includes('t')) this.quad(topMat || mat, T0, T1, T2, T3, [0, 1, 0]);
    if (!skip.includes('s')) this.quad(mat, A0, A1, T1, T0, [0, 0, -1]);   // v0 face (toward the road)
    if (!skip.includes('n')) this.quad(mat, A3, A2, T2, T3, [0, 0, 1]);
    if (!skip.includes('e')) this.quad(mat, A0, A3, T3, T0, [-1, 0, 0]);   // u0 face (east)
    if (!skip.includes('w')) this.quad(mat, A1, A2, T2, T1, [1, 0, 0]);
  }
  // prism whose top varies along v (side walls under a mono-pitch roof): heights at v0 / v1
  prismV(mat, u0, u1, v0, v1, b0, b1, t0, t1) {
    const P = (u, y, v) => [u, y, v];
    this.quad(mat, P(u0, b0, v0), P(u0, b1, v1), P(u0, t1, v1), P(u0, t0, v0), [-1, 0, 0]);
    this.quad(mat, P(u1, b0, v0), P(u1, b1, v1), P(u1, t1, v1), P(u1, t0, v0), [1, 0, 0]);
    this.quad(mat, P(u0, t0, v0), P(u1, t0, v0), P(u1, t1, v1), P(u0, t1, v1), [0, 1, 0]);
  }
  box(mat, u0, u1, y0, y1, v0, v1, skip = '') { this.prism(mat, u0, u1, v0, v1, y0, y0, y1, y1, skip); }
  geo(mat, g, m4) {   // any BufferGeometry (indexed or not), transformed by m4 (local frame)
    const B = this._b(mat); const G = (g.index ? g.toNonIndexed() : g).clone(); if (m4) G.applyMatrix4(m4);
    const p = G.attributes.position.array, n = G.attributes.normal.array, uv = G.attributes.uv ? G.attributes.uv.array : null;
    for (let i = 0; i < p.length; i++) { B.p.push(p[i]); B.n.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) { B.uv.push(uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0); }
  }
  build(parent, name) {
    for (const [mat, B] of this.m) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.name = name + ':' + mat.name; m.castShadow = !/soil|wire|bulb|glass/.test(mat.name); m.receiveShadow = true; parent.add(m);
    }
  }
}
const M4 = (u, y, v, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(u, y, v), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// ---------------- road flatten (FLAGGED runtime hook, owner: "the road in front of 22B is FLAT", o2 / o4). ?ndq22bflat=0 off.
// NĐQ is held at its level at the ramp foot for ±30 m, blending back over 25 m; lateral weight full within 7 m of the
// centreline, fading to 0 at 16 m. Moves: the polyline heights of every road in the zone, the already-built road mesh
// vertices and the heightfield nodes (before the terrain tiles stream). Buildings / camly models are NOT moved.
function flattenNDQ(ctx, road, C0, pts, cum) {
  const { roads, hf } = ctx; if (URLP.get('ndq22bflat') === '0') return 0;
  const proj = (x, z) => { let b = null; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], c = pts[i + 1], dx = c[0] - a[0], dz = c[2] - a[2], L2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / L2, 0, 1), d = Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz); if (!b || d < b.d) b = { d, ch: cum[i] + t * Math.sqrt(L2), y: lerp(a[1], c[1], t) }; } return b; };
  const yAt = (ch) => { for (let i = 0; i < pts.length - 1; i++) if (cum[i + 1] >= ch || i === pts.length - 2) return lerp(pts[i][1], pts[i + 1][1], clamp((ch - cum[i]) / (cum[i + 1] - cum[i]), 0, 1)); };
  const L = yAt(C0), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const D = (x, z) => { const q = proj(x, z); if (!q || q.d > 16) return 0; const a = Math.abs(q.ch - C0); if (a > 55) return 0;
    return (L - yAt(q.ch)) * (a <= 30 ? 1 : 1 - ss(30, 55, a)) * (q.d <= 7 ? 1 : 1 - ss(7, 16, q.d)); };
  const c0 = pts[0], cx = (pts.reduce((s, p) => s + p[0], 0)) / pts.length; void c0; void cx;
  // zone bbox
  const zp = pts.filter((p, i) => Math.abs(cum[i] - C0) < 60), x0 = Math.min(...zp.map(p => p[0])) - 18, x1 = Math.max(...zp.map(p => p[0])) + 18, z0 = Math.min(...zp.map(p => p[2])) - 18, z1 = Math.max(...zp.map(p => p[2])) + 18;
  const inB = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  let n = 0;
  for (const r of roads.list) { const p = r.p; for (let i = 0; i < r.n3; i++) { const x = p[i * 3], z = p[i * 3 + 2]; if (!inB(x, z)) continue; const d = r === road ? (() => { const q = proj(x, z); const a = Math.abs(q.ch - C0); return a > 55 ? 0 : (L - yAt(q.ch)) * (a <= 30 ? 1 : 1 - ss(30, 55, a)); })() : D(x, z); if (d) { p[i * 3 + 1] += d; n++; } } }
  roads.group.traverse(m => { if (!m.isMesh) return; const pa = m.geometry.attributes.position, a = pa.array; let ch = false;
    for (let i = 0; i < a.length; i += 3) { if (!inB(a[i], a[i + 2])) continue; const d = D(a[i], a[i + 2]); if (d) { a[i + 1] += d; ch = true; } }
    if (ch) { pa.needsUpdate = true; m.geometry.computeBoundingSphere(); } });
  if (hf && hf.h) for (let j = Math.floor((z0 - hf.z0) / hf.cell); j <= Math.ceil((z1 - hf.z0) / hf.cell); j++) for (let i = Math.floor((x0 - hf.x0) / hf.cell); i <= Math.ceil((x1 - hf.x0) / hf.cell); i++) {
    const x = hf.x0 + i * hf.cell, z = hf.z0 + j * hf.cell, d = D(x, z); if (d) hf.h[j * hf.nx + i] += d; }
  return n;
}

// ------------------------------------------------------------------ main
export async function buildNDQ22B(ctx, road) {
  const { scene, hf, roads, phys, veg, atmo } = ctx;
  if (URLP.get('ndq22b') === '0' || !road) return null;
  const { C0, U0, U1, V1 } = NDQ22B;
  // road polyline from the HVT (east) end, chainage
  const pts = []; for (let i = road.n3 - 1; i >= 0; i--) pts.push([road.p[i * 3], road.p[i * 3 + 1], road.p[i * 3 + 2]]);
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const flatN = flattenNDQ(ctx, road, C0, pts.map(p => p.slice()), cum);
  for (let i = 0; i < pts.length; i++) pts[i][1] = road.p[(road.n3 - 1 - i) * 3 + 1];
  const at = (ch) => { for (let i = 0; i < pts.length - 1; i++) if (cum[i + 1] >= ch || i === pts.length - 2) { const a = pts[i], b = pts[i + 1], t = (ch - cum[i]) / (cum[i + 1] - cum[i]); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; } };
  const pa = at(C0 - 6), pb = at(C0 + 26); let dx = pb[0] - pa[0], dz = pb[2] - pa[2]; const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
  const nx = -dz, nz = dx;                         // north normal (z < 0 here)
  const p0 = at(C0); const half = road.w / 2;
  // origin = chord point at chainage C0 shifted to the north road edge (perpendicular distance from the chord ~0)
  const O = { x: p0[0] + nx * half, z: p0[2] + nz * half };
  const toW = (u, v) => [O.x + u * dx + v * nx, O.z + u * dz + v * nz];
  const inv = (x, z) => { const a = x - O.x, b = z - O.z; return [a * dx + b * dz, a * nx + b * nz]; };
  // road surface height along the north lane (u in metres, 0.5 m table)
  const RT = new Map();
  const rY = (u) => { const k = Math.round(clamp(u, -60, 70) * 2); let y = RT.get(k); if (y === undefined) { const [x, z] = toW(k / 2, -0.6); const q = roads.query(x, z); y = q && q.y > 1000 ? q.y : at(C0 + k / 2)[1] + 0.12; RT.set(k, y); } return y; };
  const rYs = (u) => { const a = Math.floor(u * 2) / 2, t = (u - a) * 2; return lerp(rY(a), rY(a + 0.5), t); };

  // ---------------- levels (INFERRED heights, shapes from o1/o3/o4/o6)
  const RISE = 2.0, RL = 9.5;                       // ramp rise above the road at its top, ramp length
  const YTOP = rYs(RL) + RISE;                      // terrace = ramp top
  const ramp = (u) => lerp(rYs(0) + 0.04, YTOP, clamp(u / RL, 0, 1));
  const yardL = (u) => Math.max(YTOP, rYs(u) + RISE);
  const strip = (u) => rYs(u) + 0.07;               // slab strip top
  const FW0 = 1.3, FW1 = 1.75, BW0 = 5.2, BW1 = 5.6, WE = 1.2, BE = 1.3;   // WE: front wall becomes the flared wing (o13); BE: upper wall's right corner (o13) // front wall / back wall v ranges
  const fwTop = (u) => u < RL ? Math.max(ramp(u) + 0.06, rYs(u) + 0.75 - 0.2 * clamp(1 - u / 1.5, 0, 1)) : yardL(u) + 0.12;   // o1: low ~0.7 m tail toward the ramp foot   // o1: the sloped wall top runs flush with the ramp edge
  const UB0 = -3.0, UB1 = 1.3, VB = 5.2, FB = rYs(-2) + 0.45;   // barred house: front FLUSH with the upper wall face, starts at its corner (owner o14)
  const TER = YTOP;

  const M = makeMaterials();
  for (const [k, t] of Object.entries({ rubble: RUBBLE_M, brick: 0.5, conc: 2.5, ramp: 2.5, slab: 1.2, render: 2.5, renderL: 2.5, corrGrey: 1.0, corrRoof: 1.0, corrRed: 1.0, corrGreen: 1.0, corrBlue: 1.0, corrRust: 1.0, corrDark: 1.0, pole: 3, grate: 0.5 })) M[k].userData.tile = t;
  const B = new Mesher();
  const grp = new THREE.Group(); grp.name = 'landmark:ndq22b';
  grp.position.set(O.x, 0, O.z); grp.rotation.y = Math.atan2(-dz, dx); scene.add(grp);
  const DU = 0.5;
  const along = (u0, u1, f) => { const n = Math.max(1, Math.ceil((u1 - u0) / DU)); for (let i = 0; i < n; i++) f(u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n); };

  // ---------------- verge: slab strip (o3, o4), apron (o3), grate
  for (let u = -14; u < 26; u += 0.5) B.prism(M.slab, u + 0.012, u + 0.488, 0.02, FW0 - 0.01, rYs(u) - 0.25, rYs(u + 0.5) - 0.25, strip(u), strip(u + 0.5), '');
  along(UB0 - 2.2, 0, (a, b) => B.prism(M.conc, a, b, FW0, VB, rYs(a) - 0.3, rYs(b) - 0.3, rYs(a) + 0.06, rYs(b) + 0.06, 'n'));
  along(UB1, 0, (a, b) => B.prism(M.conc, a, b, VB, BW0, rYs(a) - 0.3, rYs(b) - 0.3, rYs(a) + 0.06, rYs(b) + 0.06, 's'));
  B.box(M.grate, 8.8, 9.4, rYs(9) + 0.005, rYs(9) + 0.035, -0.45, -0.05);

  // ---------------- front wall, lower tier (o1, o3, o4): rubble + orange brick coping, top follows the ramp then the yard
  along(WE, U1, (a, b) => {
    B.prism(M.rubble, a, b, FW0, FW1, rYs(a) - 0.4, rYs(b) - 0.4, fwTop(a), fwTop(b), 'e' + 't');
    B.prism(M.brick, a, b, FW0 + 0.02, FW0 + 0.14, fwTop(a), fwTop(b), fwTop(a) + 0.06, fwTop(b) + 0.06, 'e' + (b < U1 - 0.01 ? 'w' : ''));
  });
  // west boundary (INFERRED low rubble wall) under the rose
  B.prism(M.rubble, U1 - 0.45, U1, FW0, 12, rYs(U1) - 0.4, rYs(U1) - 0.4, yardL(U1) + 0.6, yardL(U1) + 0.6);

  // ---------------- ramp corridor (o1, o3, o4)
  along(-0.02, RL, (a, b) => B.prism(M.ramp, Math.max(0, a), b, FW1 - 0.02, BW0 + 0.02, rYs(a) - 0.6, rYs(b) - 0.6, ramp(a), ramp(b), 'snew'));
  // ---------------- back wall, upper tier (o1, o3, o6): rubble + coping, the terrace behind
  along(BE, RL, (a, b) => {
    B.prism(M.rubble, a, b, BW0, BW1, rYs(a) - 0.6, rYs(b) - 0.6, TER + 0.06, TER + 0.06, (a > BE + 0.01 ? 'e' : '') + 'tw');
    B.prism(M.brick, a, b, BW0, BW0 + 0.12, TER + 0.06, TER + 0.06, TER + 0.11, TER + 0.11, (a > BE + 0.01 ? 'e' : '') + 'w');
  });
  // terrace (u UB1..RL) and left yard (u RL..U1): concrete top, rubble sides down into the ground
  B.prism(M.conc, BE, RL, BW1, V1, TER - 3, TER - 3, TER, TER, 's', null); B.prism(M.conc, UB1, BE, 6.95, V1, TER - 3, TER - 3, TER, TER, 's', null);
  // ---------------- ramp foot (owner crop o13 = o1 bottom-right): the lower wall does NOT stop square - its end is a rough,
  // rounded, splayed wing that flares toward the road and dies into the ground at the road edge; the ramp fans out into the
  // sidewalk / road edge with no step and no kerb. Shapes from o13; exact radii INFERRED.
  {
    const N = 10, L = 1.9, h0 = fwTop(WE) - rYs(WE);
    const S = []; for (let k = 0; k <= N; k++) { const t = k / N, u = WE - L * t, ru = rYs(u);
      const y = ru + 0.02 + h0 * Math.pow(Math.cos(t * Math.PI / 2), 0.9) * (1 - 0.06 * Math.sin(k * 2.3));   // rough rounded fall
      S.push({ u, t, ru, y, f: FW0 - 0.62 * Math.pow(t, 1.25), b: FW1 - 0.18 * t }); }               // front face splays toward the road
    for (let k = 0; k < N; k++) { const a = S[k], c = S[k + 1], mf = (p) => p.f - 0.08 * Math.sin(p.t * Math.PI);   // bulge = buttress
      B.quad(M.rubble, [a.u, a.ru - 0.3, mf(a)], [c.u, c.ru - 0.3, mf(c)], [c.u, c.y - 0.05, mf(c) + 0.06], [a.u, a.y - 0.05, mf(a) + 0.06], [0, 0, -1]);   // splayed face
      B.quad(M.rubble, [a.u, a.y - 0.05, mf(a) + 0.06], [c.u, c.y - 0.05, mf(c) + 0.06], [c.u, c.y, (mf(c) + c.b) / 2], [a.u, a.y, (mf(a) + a.b) / 2], [0, 1, -0.5]);   // rounded shoulder
      B.quad(M.rubble, [a.u, a.y, (mf(a) + a.b) / 2], [c.u, c.y, (mf(c) + c.b) / 2], [c.u, c.y - 0.03, c.b], [a.u, a.y - 0.03, a.b], [0, 1, 0.3]);
      B.quad(M.rubble, [a.u, a.y - 0.03, a.b], [c.u, c.y - 0.03, c.b], [c.u, c.ru - 0.3, c.b], [a.u, a.ru - 0.3, a.b], [0, 0, 1]);
      if (k < N - 2) B.quad(M.brick, [a.u, a.y + 0.004, (mf(a) + a.b) / 2 - 0.06], [c.u, c.y + 0.004, (mf(c) + c.b) / 2 - 0.06], [c.u, c.y + 0.004, (mf(c) + c.b) / 2 + 0.06], [a.u, a.y + 0.004, (mf(a) + a.b) / 2 + 0.06], [0, 1, 0]); }   // dark coping band follows the slope
    // fanned ramp foot: pale concrete that spreads east of the wing down to the road edge, flush with strip / apron
    const fy = (u, v) => (v > FW1 - 0.05 && u > 0 ? ramp(u) : Math.max(strip(u), rYs(u) + 0.06)) + 0.014;
    const ue = (v) => -0.7 - 2.3 * Math.pow(1 - clamp(v / BW0, 0, 1), 1.4);                          // east edge widens toward the road
    const vlo = (u) => u > S[N].u ? (S.find(p => p.u <= u) || S[N]).b : 0.03;                              // behind the wing, else down to the road edge
    const du = 0.2, dv = 0.2;
    for (let u = -3.2; u < 1.6; u += du) for (let v = 0.03; v < BW0; v += dv) {
      const v0 = Math.max(v, vlo(u + du / 2)), v1 = Math.min(v + dv, BW0); if (v1 <= v0) continue; if (u + du < ue(v0)) continue;
      const u0 = Math.max(u, ue(v0)); B.quad(M.ramp, [u0, fy(u0, v0), v0], [u + du, fy(u + du, v0), v0], [u + du, fy(u + du, v1), v1], [u0, fy(u0, v1), v1], [0, 1, 0]); }
  }
  // upper wall's right end: vertical corner behind / above the ramp (o13); between it and the barred house a small dark
  // drain gap with some clutter (o13: bags, a crate)
  B.prism(M.rubble, BE - 0.15, BE, BW1, 6.8, rYs(BE) - 0.6, rYs(BE) - 0.6, TER + 0.06, TER + 0.06, 'w');
  B.box(M.blue, 0.35, 0.85, rYs(0.6) + 0.03, rYs(0.6) + 0.25, 4.7, 5.15); // crate with plants at the house corner (o13, o14)

  along(RL, U1 - 0.45, (a, b) => B.prism(M.conc, a, b, FW1, V1, rYs(a) - 1, rYs(b) - 1, yardL(a), yardL(b), 'sew'));
  B.prism(M.rubble, UB1, U1, V1 - 0.01, V1, TER - 3, TER - 3, TER - 0.02, TER - 0.02, 't');

  // ---------------- barred house (o2, o3, o6, o7): red roof front block + green annex
  const W_B = UB1 - UB0;
  B.box(M.conc, UB0, UB1, FB - 0.6, FB, VB, 20, 's');
  B.prism(M.conc, UB0, UB0 + W_B * 0.5, VB - 0.9, VB, rYs(UB0) - 0.2, rYs(UB0 + W_B * 0.5) - 0.2, rYs(UB0) + 0.06, rYs(UB0 + W_B * 0.5) + 0.06, '');
  for (let s = 1; s <= 3; s++) { const y = rYs(-5.5) + 0.06 + s * (FB - rYs(-5.5) - 0.06) / 3; B.box(M.conc, UB0 - 1.9, UB0 - 0.1, y - 0.17, y, VB - 0.9 + (s - 1) * 0.3, VB, 'n'); }   // 3 steps right of the barred house (o14)
  const EAVE_B = FB + 4.4;   // o14: full grey corrugated upper storey above the bars
  B.box(M.corrGrey, UB0, UB0 + 0.08, FB, EAVE_B, VB, 20);            // side walls (corrugated, o3)
  B.box(M.corrGrey, UB1 - 0.08, UB1, FB, EAVE_B, VB, 20, '');
  B.box(M.corrGrey, UB0, UB1, FB + 2.2, EAVE_B, VB, VB + 0.06);       // upper front storey (o3, o14)
  B.box(M.white, UB1 - 2.5, UB1 - 1.7, FB + 1.75, FB + 2.15, VB - 0.03, VB);   // white sign board (o14, text not legible)
  B.box(M.corrGrey, UB1 - 2.1, UB1 - 0.1, rYs(UB1 - 1) - 0.1, FB + 0.55, VB - 0.09, VB - 0.04);   // grey corrugated skirting, bottom left (o14)
  B.box(M.dark, UB0 + 0.08, UB1 - 0.08, FB, FB + 2.2, VB + 1.3, VB + 1.36);   // porch back (dark interior)
  B.box(M.turq, UB1 - 3.1, UB1 - 0.1, FB, FB + 1.0, VB + 0.12, VB + 0.17); // turquoise lower panel, W part (o3 x 750-900)
  B.box(M.corrRust, UB0 + 0.1, UB1 - 3.1, FB, FB + 1.15, VB + 0.12, VB + 0.17); // rusty brown lower sheet, right (o3, o14)
  for (let u = UB0 + 0.08; u <= UB1 - 0.08; u += 0.115) B.box(M.white, u - 0.017, u + 0.017, FB, FB + 2.2, VB + 0.02, VB + 0.055);   // white bars
  for (const y of [FB + 0.05, FB + 1.15, FB + 2.15]) B.box(M.white, UB0, UB1, y - 0.03, y + 0.03, VB, VB + 0.07);
  // roofs: red mono-pitch falling to the road over the front block (o6), green annex behind (o6, o7)
  { const y0 = EAVE_B - 0.05, y1 = EAVE_B + 1.0; B.quad(M.corrRed, [UB0 - 0.25, y0, VB - 0.45], [UB1 + 0.25, y0, VB - 0.45], [UB1 + 0.25, y1, 10.4], [UB0 - 0.25, y1, 10.4], [0, 1, -0.3]);
    B.quad(M.corrRed, [UB0 - 0.25, y0 - 0.02, VB - 0.45], [UB1 + 0.25, y0 - 0.02, VB - 0.45], [UB1 + 0.25, y1 - 0.02, 10.4], [UB0 - 0.25, y1 - 0.02, 10.4], [0, -1, 0.3]);
    B.quad(M.corrGreen, [UB0 - 0.15, y1 - 0.1, 10.2], [UB1 + 0.15, y1 - 0.1, 10.2], [UB1 + 0.15, y1 + 0.4, 20.2], [UB0 - 0.15, y1 + 0.4, 20.2], [0, 1, 0]);
    B.quad(M.corrGreen, [UB0 - 0.15, y1 - 0.12, 10.2], [UB1 + 0.15, y1 - 0.12, 10.2], [UB1 + 0.15, y1 + 0.38, 20.2], [UB0 - 0.15, y1 + 0.38, 20.2], [0, -1, 0]);
    B.prism(M.corrGrey, UB0, UB1, 10.2, 10.3, EAVE_B, EAVE_B, y1 - 0.1, y1 - 0.1);
    B.prismV(M.corrGrey, UB0, UB0 + 0.08, VB, 20, EAVE_B, EAVE_B, EAVE_B - 0.05, y1 + 0.4); B.prismV(M.corrGrey, UB1 - 0.08, UB1, VB, 20, EAVE_B, EAVE_B, EAVE_B - 0.05, y1 + 0.4); }
  B.box(M.corrGrey, UB0, UB1, FB, EAVE_B + 1.4, 20, 20.08);

  // ---------------- beige house on the terrace (o1, o5, o6, o7)
  const HB = { u0: UB1, u1: 9.0, v0: 7.75, v1: 20, fl: TER + 0.15 };   // v5 review: longer, front nearer the umbrella (o1)
  const house = (h, mat, eave, back, roofMat, opts = {}) => {
    B.box(M.conc, h.u0, h.u1, h.fl - 0.4, h.fl, h.v0, h.v1);
    B.box(mat, h.u0, h.u1, h.fl, h.fl + eave, h.v0, h.v0 + 0.2, opts.openFront ? 'snewt' : 't');
    B.box(mat, h.u0, h.u0 + 0.2, h.fl, h.fl + eave, h.v0, h.v1, 't'); B.box(mat, h.u1 - 0.2, h.u1, h.fl, h.fl + eave, h.v0, h.v1, 't');
    B.box(mat, h.u0, h.u1, h.fl, h.fl + eave, h.v1 - 0.2, h.v1, 't');
    B.prismV(mat, h.u0, h.u0 + 0.2, h.v0, h.v1, h.fl + eave, h.fl + eave, h.fl + eave, h.fl + back); B.prismV(mat, h.u1 - 0.2, h.u1, h.v0, h.v1, h.fl + eave, h.fl + eave, h.fl + eave, h.fl + back);
    // mono-pitch roof rising to the back ("long low roof"), 0.45 m eaves
    const o = 0.45, y0 = h.fl + eave + 0.04, y1 = h.fl + back + 0.08, ov0 = h.v0 - o, ov1 = h.v1 + 0.3, sl = (y1 - y0) / (h.v1 - h.v0);
    B.quad(roofMat, [h.u0 - o, y0 - o * sl, ov0], [h.u1 + o, y0 - o * sl, ov0], [h.u1 + o, y1 + 0.3 * sl, ov1], [h.u0 - o, y1 + 0.3 * sl, ov1], [0, 1, 0]);
    B.quad(roofMat, [h.u0 - o, y0 - o * sl - 0.02, ov0], [h.u1 + o, y0 - o * sl - 0.02, ov0], [h.u1 + o, y1 + 0.3 * sl - 0.02, ov1], [h.u0 - o, y1 + 0.3 * sl - 0.02, ov1], [0, -1, 0]);
    if (opts.fascia) B.box(opts.fascia, h.u0 - o, h.u1 + o, y0 - o * sl - 0.3, y0 - o * sl + 0.02, ov0 - 0.03, ov0 + 0.02);
  };
  house(HB, M.render, 2.2, 2.7, M.corrRoof, { fascia: M.fascia });   // o1: long and LOW (eave ~2.4 m above the floor)
  const win = (u, sill, w, h, v, glass = M.glass) => {   // white-framed window, 2 casements + glazing bar, proud of the wall face
    const f = 0.07, z0 = v - 0.06, z1 = v + 0.01;
    B.box(glass, u - w / 2, u + w / 2, sill, sill + h, v - 0.02, v + 0.01);
    for (const [a, b, c, d] of [[u - w / 2, u + w / 2, sill - f, sill], [u - w / 2, u + w / 2, sill + h, sill + h + f], [u - w / 2 - f, u - w / 2, sill - f, sill + h + f], [u + w / 2, u + w / 2 + f, sill - f, sill + h + f], [u - 0.025, u + 0.025, sill, sill + h], [u - w / 2, u + w / 2, sill + h * 0.74 - 0.025, sill + h * 0.74 + 0.025]])
      B.box(M.white, a, b, c, d, z0, z1);
  };
  win(5.3, HB.fl + 0.8, 1.5, 1.15, HB.v0); B.box(M.white, 5.3 + 0.25 - 0.025, 5.3 + 0.25 + 0.025, HB.fl + 0.8, HB.fl + 1.95, HB.v0 - 0.06, HB.v0 + 0.01);   // o10: 3-light white casement                     // o5 x 320-365, o1 x 745-805
  { const u = 1.8, w = 1.3, h = 1.95, v = HB.v0;                 // glazed white double door (o1 x 865-915, o5 x 408-440)
    B.box(M.white, u - w / 2, u + w / 2, HB.fl, HB.fl + h, v - 0.03, v + 0.01);
    for (const s of [-1, 1]) B.box(M.glass, u + s * w / 4 - 0.22, u + s * w / 4 + 0.22, HB.fl + 0.95, HB.fl + 1.95, v - 0.045, v - 0.03);
    for (const [a, b, c, d] of [[u - w / 2 - 0.08, u - w / 2, HB.fl, HB.fl + h + 0.08], [u + w / 2, u + w / 2 + 0.08, HB.fl, HB.fl + h + 0.08], [u - w / 2, u + w / 2, HB.fl + h, HB.fl + h + 0.08]]) B.box(M.white, a, b, c, d, v - 0.07, v + 0.01);
    B.box(M.conc, u - 0.9, u + 0.9, TER, HB.fl, v - 0.7, v); }
  // ---------------- dark open shed (o1 x 580-720, o6 x 230-360) + green panel
  const SH = { u0: 9.0, u1: 10.5, v0: 9.0, v1: 18, fl: yardL(9) + 0.05 };
  B.box(M.dark, SH.u0, SH.u1, SH.fl - 0.3, SH.fl, SH.v0, SH.v1);
  B.box(M.corrDark, SH.u1 - 0.06, SH.u1, SH.fl, SH.fl + 2.6, SH.v0, SH.v1); B.box(M.corrDark, SH.u0, SH.u1, SH.fl, SH.fl + 2.6, SH.v1 - 0.06, SH.v1);
  B.box(M.dark, SH.u0 + 0.1, SH.u1 - 0.1, SH.fl, SH.fl + 2.5, SH.v1 - 0.12, SH.v1 - 0.06);
  B.prismV(M.corrDark, SH.u1 - 0.06, SH.u1, SH.v0, SH.v1, SH.fl + 2.6, SH.fl + 2.6, SH.fl + 2.6, SH.fl + 3.15);
  B.box(M.steel, SH.u1 - 0.12, SH.u1, SH.fl, SH.fl + 2.6, SH.v0, SH.v0 + 0.12);
  B.box(M.green, SH.u0 + 0.05, SH.u0 + 0.85, SH.fl, SH.fl + 2.0, SH.v0, SH.v0 + 0.05);
  for (const [k, z] of [[0, 0], [1, 0.25], [2, 0.5]]) B.box(k === 1 ? M.potGrey : M.bag, SH.u0 + 1.0 + k * 0.5, SH.u0 + 1.4 + k * 0.5, SH.fl, SH.fl + 0.5 + z, SH.v1 - 1.5, SH.v1 - 1.0);
  B.quad(M.corrRust, [SH.u0 - 0.2, SH.fl + 2.6, SH.v0 - 0.5], [SH.u1 + 0.2, SH.fl + 2.6, SH.v0 - 0.5], [SH.u1 + 0.2, SH.fl + 3.2, SH.v1 + 0.2], [SH.u0 - 0.2, SH.fl + 3.2, SH.v1 + 0.2], [0, 1, 0]);
  B.quad(M.corrDark, [SH.u0 - 0.2, SH.fl + 2.58, SH.v0 - 0.5], [SH.u1 + 0.2, SH.fl + 2.58, SH.v0 - 0.5], [SH.u1 + 0.2, SH.fl + 3.18, SH.v1 + 0.2], [SH.u0 - 0.2, SH.fl + 3.18, SH.v1 + 0.2], [0, -1, 0]);
  // ---------------- left house (o1 x 180-450, o6 x 0-150): beige, 2 windows, dark open door, downpipe
  const HL = { u0: 10.5, u1: 17.6, v0: 11.0, v1: 20.5, fl: yardL(14) + 0.1 };
  house(HL, M.render, 2.5, 3.1, M.corrRoof, { fascia: M.fascia });   // o1 x 180-450: beige render, long grey roof
  win(15.9, HL.fl + 0.9, 0.6, 1.2, HL.v0); win(14.4, HL.fl + 0.9, 1.0, 1.2, HL.v0);
  B.box(M.dark, 11.6, 12.5, HL.fl, HL.fl + 2.05, HL.v0 - 0.03, HL.v0 + 0.01);
  B.box(M.white, 10.6, 10.7, HL.fl, HL.fl + 2.75, HL.v0 - 0.12, HL.v0 - 0.02);
  // ---------------- corrugated / red-brick hut on the left yard (o1 x 40-290, o4 x 945-1065, o6 x 5-110)
  { const u0 = 17.8, u1 = 23.8, v0 = 7.2, v1 = 11.6, fl = yardL(20.8) + 0.02;
    B.box(M.brick, u0, u1, fl, fl + 1.15, v0, v1, 't'); B.box(M.brick, u0 - 0.01, u1 + 0.01, fl + 1.15, fl + 1.2, v0 - 0.01, v1 + 0.01);
    B.box(M.corrGrey, u0, u1, fl + 1.2, fl + 2.35, v0, v1, 't');
    B.box(M.dark, 21.2, 22.0, fl + 1.3, fl + 1.9, v0 - 0.02, v0); B.box(M.dark, 18.4, 19.3, fl, fl + 1.95, v0 - 0.02, v0);
    B.quad(M.corrRoof, [u0 - 0.3, fl + 2.35, v0 - 0.4], [u1 + 0.3, fl + 2.35, v0 - 0.4], [u1 + 0.3, fl + 2.85, v1 + 0.3], [u0 - 0.3, fl + 2.85, v1 + 0.3], [0, 1, 0]);
    B.quad(M.corrRoof, [u0 - 0.3, fl + 2.33, v0 - 0.4], [u1 + 0.3, fl + 2.33, v0 - 0.4], [u1 + 0.3, fl + 2.83, v1 + 0.3], [u0 - 0.3, fl + 2.83, v1 + 0.3], [0, -1, 0]);
    B.prism(M.corrGrey, u0, u1, v1 - 0.05, v1, fl + 2.35, fl + 2.35, fl + 2.83, fl + 2.83);
    B.prismV(M.corrGrey, u0, u0 + 0.05, v0, v1, fl + 2.35, fl + 2.35, fl + 2.35, fl + 2.83); B.prismV(M.corrGrey, u1 - 0.05, u1, v0, v1, fl + 2.35, fl + 2.35, fl + 2.35, fl + 2.83); }

  // ---------------- pots, plants, umbrella, board, trees (o1, o3, o4, o6)
  const r = R(2222);
  const potG = new THREE.CylinderGeometry(0.2, 0.14, 0.3, 10), blobG = new THREE.IcosahedronGeometry(0.3, 1);
  const cardG = new THREE.PlaneGeometry(1, 1), fruitG = new THREE.SphereGeometry(0.035, 6, 4);
  const pot = (u, y, v, s = 1, grey = false) => { const ph = 0.7 + r() * 0.7; B.geo(grey ? (r() < 0.45 ? M.white : M.potGrey) : M.pot, potG, M4(u, y + 0.15 * s, v, 0, s, s * ph, s));   // o1: terracotta + grey pots, leafy plants
    const n = 7 + Math.floor(r() * 8), top = y + 0.3 * s * ph, hh = (0.15 + r() * 0.45) * s;
    for (let q = 0; q < n; q++) { const a = r() * 6.283, rr = r() * 0.16 * s; B.geo(r() < 0.5 ? M.card : M.cardL, cardG, M4(u + Math.cos(a) * rr, top + r() * hh + 0.04, v + Math.sin(a) * rr, a, 0.07 + r() * 0.08, 0.1 + r() * 0.12, 1, (r() - 0.5) * 1.2, (r() - 0.5) * 1.2)); }
    if (r() < 0.35) { const fm = r() < 0.6 ? M.flowerP : M.white; for (let q = 0; q < 6; q++) B.geo(fm, cardG, M4(u + (r() - 0.5) * 0.25 * s, top + hh + r() * 0.08, v + (r() - 0.5) * 0.2 * s, r() * 6, 0.05, 0.05, 1, -1.2, 0)); } };
  pot(0.6, rYs(0.6) + 0.25, 4.93, 0.9);   // plants in the crate (o14)
  for (let u = BE + 0.2; u < RL - 0.3; u += 0.62 + r() * 0.25) pot(u, TER + 0.13, 5.42 + (r() - 0.5) * 0.1, 0.6 + r() * 0.35, r() < 0.3);   // row on the back-wall top
  for (let u = RL + 0.5; u < U1 - 1.2; u += 0.8 + r() * 0.5) pot(u, yardL(u), 2.05 + r() * 0.2, 0.55 + r() * 0.4, r() < 0.35);       // along the front wall (left yard)
  B.box(M.blue, 13.0, 13.55, yardL(13), yardL(13) + 0.3, 1.85, 2.25); B.box(M.blue, 13.6, 14.15, yardL(13.6), yardL(13.6) + 0.3, 1.85, 2.25);   // blue crates (o1 x 470-505)
  for (const u of [15.8, 16.3]) B.geo(M.bag, new THREE.SphereGeometry(0.28, 8, 6), M4(u, yardL(u) + 0.15, 2.3, 0, 1, 0.6, 0.8));         // white / blue bags (o1 x 285-345)
  for (let k = 0; k < 7; k++) pot(2.2 + k * 0.55, TER, HB.v0 - 0.35, 0.8 + r() * 0.4, k % 3 === 0);                                          // pots by the beige house front (o1 x 830-1000)
  // umbrella + board (o1 x 690-850, o3, o4 x 1215-1380, o7 grey disc)
  const UMB = { u: 4.8, v: 6.35 };
  B.geo(M.steel, new THREE.CylinderGeometry(0.025, 0.025, 2.35, 6), M4(UMB.u, TER + 1.175, UMB.v));
  B.geo(M.potGrey, new THREE.CylinderGeometry(0.22, 0.26, 0.12, 10), M4(UMB.u, TER + 0.06, UMB.v));
  B.geo(M.fabric, new THREE.ConeGeometry(1.4, 0.45, 8, 1, true), M4(UMB.u, TER + 2.2, UMB.v, Math.PI / 8));
  B.geo(M.fabric, new THREE.CylinderGeometry(1.4, 1.4, 0.14, 8, 1, true), M4(UMB.u, TER + 1.91, UMB.v, Math.PI / 8));
  B.geo(M.bulb, new THREE.SphereGeometry(0.06, 8, 6), M4(UMB.u + 0.2, TER + 1.85, UMB.v));
  const bw = 0.95, bh = 0.72, by = TER + 0.55;
  for (const s of [-1, 1]) B.box(M.steel, UMB.u - 0.25 + s * 0.4, UMB.u - 0.23 + s * 0.4, TER + 0.1, by + 0.05, 5.82, 5.84);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ roughness: 0.55, map: canvasTex(512, Math.round(512 * bh / bw), (g, W, H) => {
    g.fillStyle = '#f4d23c'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a63c4'; g.fillRect(0, H * 0.76, W, H * 0.24); g.fillRect(0, 0, W, H * 0.05);
    g.fillStyle = '#1f4fae'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = H * 0.3; g.font = `bold ${fs}px "Segoe UI", Arial`;
    while (g.measureText('BÁNH XÈO').width > W * 0.88) { fs -= 2; g.font = `bold ${fs}px "Segoe UI", Arial`; } g.fillText('BÁNH XÈO', W / 2, H * 0.46);
  }) }));
  board.position.set(UMB.u - 0.24, by + bh / 2, 5.8); board.rotation.y = Math.PI; grp.add(board);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), M.white); back.position.set(UMB.u - 0.24, by + bh / 2, 5.815); grp.add(back);
  // tall dracaena / agave clump (o1 x 460-550, o4 x 1150-1240, o6 x 150-235): 3 stems + rosettes of variegated blades
  const blade = new THREE.PlaneGeometry(0.07, 0.75); blade.translate(0, 0.375, 0);
  for (const [du, dv, h] of [[0, 0, 2.1], [0.25, 0.15, 1.6], [-0.2, 0.2, 2.5]]) {
    const u = 9.65 + du, v = 7.6 + dv, y = yardL(9.65);
    B.geo(M.trunk, new THREE.CylinderGeometry(0.05, 0.07, h, 6), M4(u, y + h / 2, v));
    for (let k = 0; k < 26; k++) { const a = k * 2.4, t = 0.25 + r() * 1.0; B.geo(M.blade, blade, M4(u, y + h - 0.1, v, a, 1, 0.8 + r() * 0.5, 1, -t, 0)); }
  }
  // rose bush with red flowers at the W end of the front wall (o1 x 0-100, o4 x 860-950)
  for (let k = 0; k < 9; k++) { const u = 24.0 + (r() - 0.5) * 0.9, v = 1.9 + r() * 0.7, y = yardL(24) + 0.3 + r() * 1.9; B.geo(k % 2 ? M.leafDark : M.leaf, blobG, M4(u, y, v, r() * 6, 1.2 + r(), 1.1 + r(), 1.2 + r())); }
  for (let k = 0; k < 40; k++) B.geo(M.rose, new THREE.IcosahedronGeometry(0.06, 0), M4(24.0 + (r() - 0.5) * 1.3, yardL(24) + 0.3 + r() * 2.2, 1.6 + r() * 1.0));
  // small broadleaf tree at the barred house's W side (o3 x 540-750, o6 x 525-630)
  { const u = 1.9, v = 6.2, y = TER;   // PEACH tree (owner o14 'cây đào') on the wall corner
      // o1 x 660-960: big dark-green tree covering the right of the beige house
    B.geo(M.trunk, new THREE.CylinderGeometry(0.1, 0.16, 3.0, 6), M4(u + 0.45, y + 1.45, v, 0, 1, 1, 1, 0, 0.3));   // leans left (o14)
    // instanced textured leaf-cluster cards (owner o14 review): canvas-drawn long narrow drooping peach leaves + a few fruits, alpha-tested
    const lt = cvTex(256, 256, (g, W, H) => { const q = R(77); g.clearRect(0, 0, W, H);
      for (let i = 0; i < 46; i++) { const x = 30 + q() * 196, y = 20 + q() * 120, a = Math.PI / 2 + (q() - 0.5) * 1.6, L = 60 + q() * 70, w = 7 + q() * 5;
        const c = [[72, 96, 52], [92, 118, 62], [60, 82, 44], [108, 128, 70]][Math.floor(q() * 4)]; g.fillStyle = `rgb(${c})`;
        const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L, mx = (x + ex) / 2 + (q() - 0.5) * 20, my = (y + ey) / 2 - 10;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx + w, my, ex, ey); g.quadraticCurveTo(mx - w, my, x, y); g.fill();
        g.strokeStyle = 'rgba(40,52,28,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.fillStyle = q() < 0.5 ? '#b8b04a' : '#9cab46'; g.beginPath(); g.arc(40 + q() * 176, 60 + q() * 120, 6, 0, 7); g.fill(); } });
    const lm = new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, name: 'N22_peachLeaves' });
    const NC = 2300, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9), lm, NC); im.name = 'ndq22b:peach'; let n = 0;   // 7.2k tris
    // o14 round 3: crown ~60 % width, mostly LEFT (+u) of the barred house, trunk at the wall corner leaning left; lumpy lobes with gaps
    const LOBES = []; for (let i = 0; i < 9; i++) LOBES.push({ u: u + 0.4 + r() * 4.6, v: v - 0.4 + (r() - 0.5) * 2.0, y: y + 1.6 + r() * 2.4 - (i < 3 ? 0.9 : 0), ru: 0.8 + r() * 0.9, rv: 0.8 + r() * 0.7, ry: 0.6 + r() * 0.6 });
    LOBES.push({ u: u - 0.9, v: v - 0.9, y: y + 2.6, ru: 0.7, rv: 0.6, ry: 0.5 });   // the few branches that cross the bars
    LOBES.push({ u: UMB.u, v: UMB.v - 0.9, y: y + 1.25, ru: 0.9, rv: 0.6, ry: 0.55 });   // o14: low droop that hides the BÁNH XÈO board
    for (let k = 0; k < 60000 && n < NC; k++) {
      const L = LOBES[Math.floor(r() * LOBES.length)], a = r() * 6.283, b = Math.acos(2 * r() - 1), rr = Math.cbrt(r());
      const cu = L.u + Math.cos(a) * Math.sin(b) * L.ru * rr, cv = L.v + Math.sin(a) * Math.sin(b) * L.rv * rr, cy = L.y + Math.cos(b) * L.ry * rr - (cu > u + 3 ? 0.4 * (cu - u - 3) : 0);   // droops low on the left
      if (Math.sin(cu * 3.1 + cy * 2.3) * Math.sin(cv * 2.7 - cy * 1.9) > 0.25 || Math.sin(cu * 1.7 - cv * 2.2 + cy) > 0.8) continue;   // see-through gaps
      im.setMatrixAt(n++, M4(cu, cy, cv, r() * 6.283, 0.8 + r() * 0.5, 0.8 + r() * 0.5, 1, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5)); }
    im.count = n; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); grp.add(im); }

  // ---------------- rebar bundles on the strip (o1 bottom, o3 x 80-380, o4 x 880-1130), 11.7 m bars
  const bar = new THREE.CylinderGeometry(0.011, 0.011, 11.7, 5); bar.rotateZ(Math.PI / 2);
  for (const [u0, v0, n] of [[1.5, 0.35, 22], [7.5, 0.75, 18], [3.0, 0.62, 14]]) for (let k = 0; k < n; k++) {
    const u = u0 + 5.85 + (r() - 0.5) * 0.3, v = v0 + (k % 8) * 0.025 + (r() - 0.5) * 0.01, y = Math.max(strip(u0), strip(u0 + 11.7)) + 0.012 + Math.floor(k / 8) * 0.022;
    B.geo(M.rebar, bar, M4(u, y, v, (r() - 0.5) * 0.01, 1, 1, 1, 0, Math.atan2(strip(u0 + 11.7) - strip(u0), 11.7)));
  }
  // ---------------- right of the barred house (o14): diagonal red-brick-edged tiled path up to the right, low brick kerb,
  // chain-link fence with a cluttered garden (pots, sacks, yellow flowers). Positions INFERRED from o14 perspective.
  {
    M.tile = new THREE.MeshStandardMaterial({ roughness: 0.85, color: 0xffffff, name: 'N22_tilePath', map: cvTex(128, 128, (g, W, H) => { g.fillStyle = '#9a6a55'; g.fillRect(0, 0, W, H); g.strokeStyle = '#6e4b3c'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, H); g.stroke(); g.beginPath(); g.moveTo(0, i * 16); g.lineTo(W, i * 16); g.stroke(); } }) });
    M.tile.userData.tile = 1.2;
    M.chain = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.4, alphaTest: 0.4, side: THREE.DoubleSide, name: 'N22_chainLink', map: cvTex(64, 64, (g, W, H) => { g.clearRect(0, 0, W, H); g.strokeStyle = '#8c9090'; g.lineWidth = 2; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }) });
    M.chain.userData.tile = 0.6; M.yel = new THREE.MeshStandardMaterial({ color: 0xe2c23a, roughness: 0.7, side: THREE.DoubleSide, name: 'N22_yellowFlower' });
    const p0 = [UB0 - 1.0, VB], p1 = [UB0 - 3.6, VB + 4.5], yA = FB - 0.05, yB = FB + 0.9, w = 1.1;   // path from the top step, diagonal up to the right (-u)
    const nx = -(p1[1] - p0[1]), nz = p1[0] - p0[0], nl = Math.hypot(nx, nz), ox = nx / nl * w / 2, oz = nz / nl * w / 2;
    B.quad(M.tile, [p0[0] - ox, yA, p0[1] - oz], [p0[0] + ox, yA, p0[1] + oz], [p1[0] + ox, yB, p1[1] + oz], [p1[0] - ox, yB, p1[1] - oz], [0, 1, 0]);
    for (const sgn of [-1, 1]) { const a = [p0[0] + sgn * ox * 1.08, p0[1] + sgn * oz * 1.08], b = [p1[0] + sgn * ox * 1.08, p1[1] + sgn * oz * 1.08], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      B.geo(M.brick, new THREE.BoxGeometry(0.12, 0.2, L), (() => { const m = M4((a[0] + b[0]) / 2, (yA + yB) / 2 + 0.06, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 1, 1, 1, -Math.atan2(yB - yA, L)); return m; })()); }   // brick edges / low kerb
    B.prism(M.brick, U0 - 3, UB0 - 0.1, VB - 1.0, VB - 0.85, rYs(U0) - 0.2, rYs(UB0) - 0.2, rYs(U0) + 0.3, rYs(UB0) + 0.3, '');   // low brick kerb along the garden (o14 right)
    const fv = VB - 0.9, fy = rYs(-7) + 0.3;   // chain-link fence on posts
    B.quad(M.chain, [U0 - 3, fy, fv], [UB0 - 2.0, fy, fv], [UB0 - 2.0, fy + 1.7, fv], [U0 - 3, fy + 1.7, fv], [0, 0, -1]);
    for (let u = U0 - 3; u <= UB0 - 2.0 + 0.01; u += 1.2) B.box(M.steel, u - 0.025, u + 0.025, fy - 0.3, fy + 1.75, fv - 0.025, fv + 0.025);
    for (let k = 0; k < 9; k++) { const u = U0 - 2.6 + r() * 3.4, v = fv + 0.4 + r() * 2.2; pot(u, fy + (k % 3) * 0.35, v, 0.8 + r() * 0.5, k % 2 === 0);
      if (k % 2) for (let q = 0; q < 6; q++) B.geo(M.yel, cardG, M4(u + (r() - 0.5) * 0.3, fy + 0.7 + r() * 0.5, v + (r() - 0.5) * 0.3, r() * 6, 0.08, 0.08, 1, -1.2, 0)); }
    for (let k = 0; k < 4; k++) B.geo(M.bag, new THREE.SphereGeometry(0.3, 6, 4), M4(U0 - 2 + k * 0.8, fy + 0.2, fv + 0.9 + r() * 0.8, r() * 3, 1.1, 0.8, 0.9));   // sacks
  }
  // ---------------- concrete poles + sagging wires (o1 top, o3 x 140, o4 x 925, o6) - pole positions M
  const POLES = [[25.3, 0.75], [-10.5, 0.75]];
  for (const [u, v] of POLES) { const y = strip(u) - 0.3; B.geo(M.pole, new THREE.CylinderGeometry(0.12, 0.19, 9.6, 8), M4(u, y + 4.8, v));
    B.box(M.steel, u - 0.04, u + 0.04, y + 8.6, y + 8.7, v - 0.7, v + 0.7); B.box(M.steel, u - 0.04, u + 0.04, y + 7.6, y + 7.7, v - 0.5, v + 0.5); }
  { const ends = [[-46, 0.75], ...POLES.slice().reverse(), [58, 0.75]];
    for (let w = 0; w < 10; w++) { const hgt = 6.3 + (w % 5) * 0.5, dv = -0.6 + (w % 7) * 0.2;
      for (let s = 0; s < ends.length - 1; s++) { const [ua, va] = ends[s], [ub, vb] = ends[s + 1], ya = strip(ua) + hgt, yb = strip(ub) + hgt, sag = 0.5 + (w % 3) * 0.25;
        const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16; P.push(new THREE.Vector3(lerp(ua, ub, t), lerp(ya, yb, t) - sag * 4 * t * (1 - t), lerp(va, vb, t) + dv)); }
        B.geo(M.wire, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 16, 0.012, 3, false)); } } }

  { for (let w = 0; w < 14; w++) { const v = 7 + (w % 5) * 1.3, hgt = 7.4 + (w % 4) * 0.45, sag = 0.9 + (w % 3) * 0.5, P = [];   // o1 top: wire bundle (INFERRED run)
      for (let i = 0; i <= 24; i++) { const t = i / 24, uu = lerp(-40, 52, t); P.push(new THREE.Vector3(uu, strip(uu) + hgt - sag * 4 * ((t * 3) % 1) * (1 - (t * 3) % 1), v + Math.sin(t * 7 + w) * 0.3)); }
      B.geo(M.wire, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 48, 0.013, 3, false)); } }
  B.build(grp, 'ndq22b');
  // ---------------- 2026 state from the owner's inside photos o8-o12 (newer than the Mar-2025 Street View o1-o4):
  // steel carport, grey bar railing on the front-wall top, grey bar gate, house-front step strip, "22B" plate.
  // Separate group so the grid shots against the 2025 refs can hide it (lot.setEra(2025)); colliders stay.
  const B26 = new Mesher(), g26 = new THREE.Group(); g26.name = 'ndq22b:2026';
  M.steelG = new THREE.MeshStandardMaterial({ color: 0x9a9c9c, roughness: 0.6, metalness: 0.15, name: 'N22_steelGrey' });   // o8/o9/o12 grey bars
  M.purlin = new THREE.MeshStandardMaterial({ color: 0x2f3133, roughness: 0.6, metalness: 0.5, name: 'N22_purlin' });       // o9 dark purlins / posts
  M.cpRoof = new THREE.MeshStandardMaterial({ map: M.corrGrey.map, normalMap: M.corrGrey.normalMap, color: 0xd9dcdc, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide, name: 'N22_carportRoof' });
  M.cpRoof.userData.tile = 1.0; M.steelG.userData.tile = 1; M.purlin.userData.tile = 1;
  const CP = { u0: 0.2, u1: 17.4, v0: 1.9, v1: 7.6 }, cpY0 = YTOP + 3.05, cpY1 = YTOP + 3.35;   // o9: roof ~3 m over the yard, rising to the house (INFERRED)
  const cpy = (v) => lerp(cpY0, cpY1, (v - CP.v0) / (CP.v1 - CP.v0));
  for (const u of [CP.u0, 4.6, 8.9, 13.2, CP.u1]) for (const v of [CP.v0 + 0.1, CP.v1 - 0.1]) {   // posts (o9: dark square posts; o10: grey post at the house)
    const y0 = v < 3 ? fwTop(u) : (u < RL ? TER : yardL(u)); B26.box(v < 3 ? M.purlin : M.steelG, u - 0.05, u + 0.05, y0, cpy(v), v - 0.05, v + 0.05); }
  for (const v of [CP.v0 + 0.1, CP.v1 - 0.1]) B26.box(M.purlin, CP.u0 - 0.05, CP.u1 + 0.05, cpy(v) - 0.16, cpy(v), v - 0.04, v + 0.04);       // beams
  for (let u = CP.u0; u <= CP.u1 + 0.01; u += 1.07) B26.prismV(M.purlin, u - 0.025, u + 0.025, CP.v0 - 0.3, CP.v1 + 0.2, cpy(CP.v0 - 0.3) - 0.1, cpy(CP.v1 + 0.2) - 0.1, cpy(CP.v0 - 0.3), cpy(CP.v1 + 0.2));   // rafters
  for (let v = CP.v0; v <= CP.v1; v += 1.2) B26.box(M.purlin, CP.u0, CP.u1, cpy(v) - 0.02, cpy(v) + 0.03, v - 0.03, v + 0.03);                 // purlins
  B26.quad(M.cpRoof, [CP.u0 - 0.3, cpy(CP.v0 - 0.4) + 0.04, CP.v0 - 0.4], [CP.u1 + 0.3, cpy(CP.v0 - 0.4) + 0.04, CP.v0 - 0.4], [CP.u1 + 0.3, cpy(CP.v1 + 0.2) + 0.04, CP.v1 + 0.2], [CP.u0 - 0.3, cpy(CP.v1 + 0.2) + 0.04, CP.v1 + 0.2], [0, 1, 0]);
  // grey vertical-bar railing on the front-wall top over the yard (o8, o9: ~1.1 m, top + mid rail, bars ~0.12 m)
  const RU0 = RL, RU1 = 17.2, rv = FW0 + 0.2;
  for (let u = RU0; u <= RU1; u += 0.12) B26.box(M.steelG, u - 0.012, u + 0.012, fwTop(u) + 0.06, fwTop(u) + 1.12, rv - 0.012, rv + 0.012);
  for (const dy of [0.1, 0.62, 1.12]) B26.box(M.steelG, RU0, RU1, fwTop(RU0) + dy - 0.025, fwTop(RU0) + dy + 0.025, rv - 0.03, rv + 0.03);
  for (let u = RU0; u <= RU1 + 0.01; u += 2.4) B26.box(M.steelG, u - 0.04, u + 0.04, fwTop(u), fwTop(u) + 1.18, rv - 0.04, rv + 0.04);
  // grey bar gate across the ramp top (o12: two leaves of grey steel bars; o9 right) - position INFERRED
  for (const [a, b] of [[FW1 + 0.05, 3.45], [3.5, BW0 - 0.05]]) { const u = RL - 0.15, y = ramp(RL - 0.15);
    for (let v = a; v <= b; v += 0.13) B26.box(M.steelG, u - 0.015, u + 0.015, y + 0.05, y + 1.55, v - 0.015, v + 0.015);
    for (const dy of [0.08, 0.8, 1.55]) B26.box(M.steelG, u - 0.03, u + 0.03, y + dy - 0.03, y + dy + 0.03, a, b); }
  // house front (o10, o11): raised concrete step strip with a rubble-stone edge along the beige house
  B26.box(M.conc, HB.u0 + 0.3, HB.u1, TER, HB.fl + 0.06, HB.v0 - 1.4, HB.v0, 's'); B26.box(M.rubble, HB.u0 + 0.3, HB.u1, TER - 0.05, HB.fl + 0.04, HB.v0 - 1.45, HB.v0 - 1.38);
  B26.build(g26, 'ndq22b26'); grp.add(g26);
  { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), new THREE.MeshStandardMaterial({ roughness: 0.5, name: 'N22_plate', map: cvTex(128, 90, (g, W, H) => { g.fillStyle = '#1d55a8'; g.fillRect(0, 0, W, H); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(5, 5, W - 10, H - 10); g.fillStyle = '#fff'; g.font = 'bold 52px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('22B', W / 2, H / 2 + 2); }) })); pl.position.set(3.25, HB.fl + 1.75, HB.v0 - 0.025); pl.rotation.y = Math.PI; grp.add(pl); }   // o10: blue "22B" plate left of the door (text only)

  // ---------------- terrain runtime hook (FLAGGED): lower heightfield nodes inside the lot under the ramp / yard
  const surfaceAt = (u, v) => {
    if (v < FW0) return strip(u);
    if (u < UB1 && !(u > 0 && v > FW1 - 0.05 && v < BW0)) return v < VB ? rYs(u) + 0.06 : FB;   // walk test: ramp foot u 0..1.3 belongs to the ramp
    if (u < 0) return v < BW0 ? rYs(u) + 0.06 : TER;
    if (u > UB1 && u < BE - 0.15 && v >= BW0 && v < 6.8) return rYs(u) + 0.03;
    if (u < RL) return v < BW0 ? ramp(u) : TER;
    return yardL(u);
  };
  let hfNodes = 0;
  if (hf && hf.h && URLP.get('ndq22bterrain') !== '0') {
    const corners = [[U0, FW0], [U1, FW0], [U1, V1], [U0, V1]].map(([u, v]) => toW(u, v));
    const xs = corners.map(c => c[0]), zs = corners.map(c => c[1]);
    for (let j = Math.floor((Math.min(...zs) - hf.z0) / hf.cell) - 1; j <= Math.ceil((Math.max(...zs) - hf.z0) / hf.cell) + 1; j++)
      for (let i = Math.floor((Math.min(...xs) - hf.x0) / hf.cell) - 1; i <= Math.ceil((Math.max(...xs) - hf.x0) / hf.cell) + 1; i++) {
        const x = hf.x0 + i * hf.cell, z = hf.z0 + j * hf.cell, [u, v] = inv(x, z);
        if (u < U0 - 1 || u > U1 + 1 || v < FW0 + 0.3 || v > V1 + 1) continue;
        const k = j * hf.nx + i, lim = Math.min(surfaceAt(clamp(u, U0, U1), clamp(v, FW0, V1)), v < BW0 + 1 ? rYs(u) : 1e9) - 0.35;
        if (hf.h[k] > lim) { hf.h[k] = lim; hfNodes++; }
      }
  }
  // red-soil cut behind the houses (o5, o6), draped over the (edited) terrain; extent INFERRED
  { const nu = 40, nv = 26, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const u = lerp(-12, 28, uv.getX(i)), v = lerp(V1 - 0.5, V1 + 26, uv.getY(i)), [x, z] = toW(u, v);
      p.setXYZ(i, u, hf.height(x, z) + 0.12, v); uv.setXY(i, u / 9, v / 9); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, M.soil); m.receiveShadow = true; m.renderOrder = 1; grp.add(m); }
  // no trees on the lot or on the red-soil cut: the pine stand starts ~35 m back (o5, o6, o1 skyline)
  if (veg && veg.clear) for (let u = -20; u <= 38; u += 6) for (const v of [8, 18, 28, 36, 44, 54, 64, 74, 84, 94, 104, 114, 124, 134, 144]) veg.clear.push({ x: toW(u, v)[0], z: toW(u, v)[1], r: 7.5 });

  // ---------------- physics: walkable surfaces + colliders (local -> world)
  const inLot = (x, z) => { const [u, v] = inv(x, z); return u >= U0 && u <= U1 && v >= 0.05 && v <= V1; };
  if (phys) {
    const cs = [[U0, 0], [U1, 0], [U1, V1], [U0, V1]].map(([u, v]) => toW(u, v));
    phys.addVolume({ minX: Math.min(...cs.map(c => c[0])), maxX: Math.max(...cs.map(c => c[0])), minZ: Math.min(...cs.map(c => c[1])), maxZ: Math.max(...cs.map(c => c[1])), tag: 'ndq22b',
      fn: (x, z) => { const [u, v] = inv(x, z); if (u < U0 || u > U1 || v < 0.05 || v > V1) return null;
        if (v < FW0) return strip(u);
        if (u > HB.u0 + 0.3 && u < HB.u1 && v > HB.v0 - 1.4 && v < HB.v0 && g26.visible) return HB.fl + 0.06;   // 2026 step strip (o10)
        if (u < UB1 && !(u > 0 && v > FW1 - 0.05 && v < BW0)) { if (v < VB) { if (u > UB0 - 1.9 && u < UB0 - 0.1 && v > VB - 0.9) { const s = Math.min(3, Math.floor((v - (VB - 0.9)) / 0.3) + 1); return rYs(-5.5) + 0.06 + s * (FB - rYs(-5.5) - 0.06) / 3; } return rYs(u) + 0.06; } return FB; }
        if (v < FW1) return u < 0 ? rYs(u) + 0.06 : fwTop(u) + 0.08;
        if (u < 0) return v < BW0 ? rYs(u) + 0.06 : TER;
        if (u > UB1 && u < BE - 0.15 && v >= BW0 && v < 6.8) return rYs(u) + 0.03;
        if (u < RL) { if (v < BW0) return Math.max(ramp(u), rYs(u) + 0.07); if (v < BW1) return TER + 0.13; if (u > HB.u0 && u < HB.u1 && v > HB.v0 - 0.7 && v < HB.v0) return Math.abs(u - 1.8) < 0.9 ? HB.fl : TER; return v >= HB.v0 ? HB.fl : TER; }
        if (u > SH.u0 && u < SH.u1 && v > SH.v0 && v < SH.v1) return SH.fl;
        return yardL(u); } });
    const W = (u0, v0, u1, v1, y0, y1) => { const a = toW(u0, v0), b = toW(u1, v1); phys.addWall(a[0], a[1], b[0], b[1], y0, y1); };
    along(WE, U1, (a, b) => W(a, 1.52, b, 1.52, rYs(a) - 0.5, Math.max(fwTop(a), fwTop(b)) + 0.08));   // front wall
    { const h0 = fwTop(WE) - rYs(WE); for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4; W(WE - 1.9 * t0, FW0 - 0.62 * t0 ** 1.25 + 0.2, WE - 1.9 * t1, FW0 - 0.62 * t1 ** 1.25 + 0.2, rYs(WE) - 0.5, rYs(WE - 1.9 * t0) + h0 * Math.cos(t0 * Math.PI / 2)); } }   // flared wing (o13)
    W(0, 1.3, 0, 1.75, rYs(0) - 0.5, fwTop(0) + 0.08);
    along(BE, RL, (a, b) => W(a, 5.4, b, 5.4, rYs(a) - 0.6, TER + 0.13));                                  // back wall (blocks from the ramp)
    W(U1 - 0.2, FW0, U1 - 0.2, V1, yardL(U1) - 3, yardL(U1) + 0.6);                                         // west boundary
    // barred house (closed: the bars are its front), beige house, shed (open front), left house, hut, umbrella pole, dracaena
    W(UB0, VB, UB1, VB, FB - 1, EAVE_B); W(UB0, VB, UB0, 20, FB - 1, EAVE_B); W(UB1, VB, UB1, 20, FB - 1, EAVE_B + 1.4); W(UB0, 20, UB1, 20, FB - 1, EAVE_B + 1.4);
    const boxW = (h, y0, y1, open) => { if (!open) W(h.u0, h.v0, h.u1, h.v0, y0, y1); W(h.u0, h.v0, h.u0, h.v1, y0, y1); W(h.u1, h.v0, h.u1, h.v1, y0, y1); W(h.u0, h.v1, h.u1, h.v1, y0, y1); };
    boxW(HB, TER - 1, HB.fl + 2.7, false); boxW(SH, SH.fl - 1, SH.fl + 2.6, true); boxW(HL, HL.fl - 1, HL.fl + 3.4, false);
    boxW({ u0: 17.8, u1: 23.8, v0: 7.2, v1: 11.6 }, yardL(20.8) - 1, yardL(20.8) + 2.4, false);
    W(UMB.u - 0.1, UMB.v, UMB.u + 0.1, UMB.v, TER, TER + 2.3); W(9.4, 8.4, 9.9, 8.4, yardL(9.6), yardL(9.6) + 2.4);
    W(UMB.u - 0.75, 5.8, UMB.u + 0.25, 5.8, TER, TER + 1.3);   // board
    along(RL, 17.2, (a, b) => W(a, FW0 + 0.2, b, FW0 + 0.2, fwTop(a) - 0.5, fwTop(a) + 1.12));   // 2026 railing (o8, o9)
  }

  // ---------------- camly_ndq overlap (FLAGGED runtime hook): hide its generic north-side pieces inside the lot
  const st = { camly: false, culled: 0, walls: 0, on: -1 };
  const cullCamly = () => {
    const c = ctx.landmarks && ctx.landmarks.camly; if (!c || !c.parts) return false;
    // camly Pinus kesiya planted 32-80 m behind the north side: none within ~40 m behind the lot (o1 / o5 / o6: red-soil cut, the
    // pine canopy starts further up the hill)
    if (veg && veg.extra) for (const [k, a] of veg.extra) { const b = a.filter(t => { const [u, v] = inv(t.x, t.z); return !(u > U0 - 22 && u < U1 + 22 && v > -2 && v < 170); }); if (b.length !== a.length) { veg.extra.set(k, b); const cell = veg.cells && veg.cells.get(k); if (cell) cell.stale = true; st.trees = (st.trees || 0) + a.length - b.length; } }
    const part = c.parts.find(p => p.id === 'camly_ndq'); if (!part) return false;
    part.object.updateMatrixWorld(true);
    part.object.traverse(o => {
      if (!o.isMesh || !o.geometry.index) return; const pa = o.geometry.attributes.position; if (pa.isInterleavedBufferAttribute) return;
      const pos = pa.array, idx = o.geometry.index.array, el = o.matrixWorld.elements; let ch = false;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], d = idx[t + 2]; if (a === b && b === d) continue;
        const lx = (pos[a * 3] + pos[b * 3] + pos[d * 3]) / 3, ly = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[d * 3 + 1]) / 3, lz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[d * 3 + 2]) / 3;
        const wx = el[0] * lx + el[4] * ly + el[8] * lz + el[12], wz = el[2] * lx + el[6] * ly + el[10] * lz + el[14];
        const [u, v] = inv(wx, wz); if (u < U0 || u > U1 || v < 0.3 || v > V1 + 3) continue;
        idx[t + 1] = a; idx[t + 2] = a; ch = true; st.culled++;
      }
      if (ch) o.geometry.index.needsUpdate = true;
    });
    if (phys) {
      const keep = (w) => !(inLot(w.ax, w.az) && inLot(w.bx, w.bz));
      const gone = new Set(phys.walls.filter(w => !keep(w) && !w.n22)); st.walls = gone.size;
      // only camly walls are removed: ours are re-marked first
      for (const [k, a] of phys.wallHash) phys.wallHash.set(k, a.filter(w => !gone.has(w)));
      phys.walls = phys.walls.filter(w => !gone.has(w));
      for (const v of phys.volumes) if (v.tag === 'camly:walk' && !v.n22) { const f = v.fn; v.fn = (x, z) => inLot(x, z) ? null : f(x, z); v.n22 = true; }
    }
    return true;
  };
  if (phys) for (const w of phys.walls) if (inLot(w.ax, w.az) && inLot(w.bx, w.bz)) w.n22 = true;   // ours (camly loads after us)

  // ---------------- lights (INFERRED: window glow, umbrella bulb, shed bulb; on in the evening)
  const lights = [];
  const L = (u, y, v, c, i, d) => { const l = new THREE.PointLight(c, 0, d, 2); l.position.set(u, y, v); l.userData.base = i; l.visible = false; grp.add(l); lights.push(l); return l; };
  L(UMB.u + 0.2, TER + 1.75, UMB.v, 0xffc27a, 4, 9);
  L(9.0, SH.fl + 2.3, 12.5, 0xffb060, 3, 7);
  { const y = lerp(cpY0, cpY1, 0.5) - 0.35, l = new THREE.PointLight(0xffc27a, 0, 11, 2); l.position.set(6.5, y, 4.75); l.userData.base = 5; l.visible = false; g26.add(l); lights.push(l);   // single bulb under the carport (INFERRED, owner round 4)
    const bm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.bulb); bm.position.set(6.5, y, 4.75); g26.add(bm); g26.add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 3), M.wire).translateX(6.5).translateY(y + 0.18).translateZ(4.75)); }
  const setLit = () => {
    const h = atmo ? ((atmo.hour % 24) + 24) % 24 : 14, nv = atmo && atmo.uNight ? atmo.uNight.value : 0;
    const eve = (h >= 17.4 || h < 5.8) ? 1 : 0, stall = (h >= 16.5 && h < 21.5) ? 1 : 0;
    M.glass.emissiveIntensity = eve * (0.35 + 0.9 * nv); M.bulb.emissiveIntensity = stall * 4 + eve * 2;
    lights[0].intensity = lights[0].userData.base * Math.max(stall, eve); lights[1].intensity = lights[1].userData.base * eve; lights[2].intensity = lights[2].userData.base * eve;
  };

  // ---------------- bookmarks at the owner photo poses (fitted by eye in the grid; Google cam eye ~2.5 m)
  const pose = (u, v, tu, tv, ty, o) => { const [x, z] = toW(u, v), [tx, tz] = toW(tu, tv), gy = (o.fly ? o.y : rYs(u) + (o.eye || 1.62)); return { x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: Math.atan2(ty - gy, Math.hypot(tx - x, tz - z)), ...o }; };
  const REF = 'references/22_ndq_camly/owner_22b/';
  const views = {
    ndq22b_1: pose(5.0, -3.6, 6.5, 9.0, rYs(5) + 2.3, { eye: 2.5, fov: 75, hour: 14, weather: 'overcast', ref: REF + 'owner_22b_1.webp', label: '22B front, Street View pose (owner_22b_1)' }),
    ndq22b_4: pose(-7.0, -2.6, 60, 1.0, rYs(-7) + 2.9 + 0.08 * 67, { eye: 2.9, fov: 62, hour: 14, weather: 'overcast', ref: REF + 'owner_22b_4.webp', label: 'NĐQ looking west, 22B right, Villa Thiên Ân left (owner_22b_4)' }),
    ndq22b_6: pose(3.0, -16.5, 3.0, 12, rYs(3) + 1.0, { fly: true, y: rYs(3) + 6.2, fov: 60, hour: 14.5, weather: 'clear', ref: REF + 'owner_22b_6.webp', label: 'from Villa Thiên Ân upper floor (owner_22b_6)' }),
    ndq22b_8: pose(6.0, 6.0, 6.5, -20, rYs(6) + 0.5, { eye: 1.5, fov: 70, hour: 11, weather: 'clear', ref: REF + 'owner_22b_8.webp', label: 'inside the carport looking out over the railing (owner_22b_8)' }),
    ndq22b_10: pose(3.6, 4.0, 3.6, 12, TER + 1.3, { eye: 1.5, fov: 72, hour: 16, weather: 'clear', ref: REF + 'owner_22b_10.png', label: 'beige house front, 22B plate (owner_22b_10)' }),
    ndq22b_14: pose(2.4, -6.8, 0.2, 7.5, rYs(2.4) + 2.4, { eye: 2.2, fov: 62, hour: 14, weather: 'overcast', ref: REF + 'owner_22b_14_barred_house_neighbour.webp', label: 'barred house flush with the upper wall, peach tree (owner_22b_14)' }),
    ndq22b_3: pose(-5.9, -1.5, 2.0, 7.0, rYs(-5.9) + 1.2, { eye: 2.9, fov: 66, hour: 14, weather: 'overcast', ref: REF + 'owner_22b_3.webp', label: 'oblique at the ramp (owner_22b_3)' }),
  };
  views.ndq22b_6.y = rYs(3) + 6.2;
  for (const [k, b] of Object.entries(views)) if (!BOOKMARKS[k]) BOOKMARKS[k] = b;
  const rampFoot = toW(-0.4, 0.6), yard = toW(14, 6), top = toW(6, 7);
  const yawF = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));

  return {
    group: grp, g26, setEra: (y) => { g26.visible = y >= 2026; }, toW, inv, rY: rYs, levels: { YTOP, TER, FB }, stats: st, hfNodes,
    gate: { x: rampFoot[0], z: rampFoot[1] }, front: toW(8, -1.5),
    views: [
      { x: views.ndq22b_1.x, z: views.ndq22b_1.z, yaw: views.ndq22b_1.yaw, pitch: views.ndq22b_1.pitch, label: views.ndq22b_1.label },
      { x: views.ndq22b_4.x, z: views.ndq22b_4.z, yaw: views.ndq22b_4.yaw, pitch: views.ndq22b_4.pitch, label: views.ndq22b_4.label },
      { x: top[0], z: top[1], yaw: yawF(top, toW(6, -10)), pitch: -0.1, label: '22B terrace by the umbrella, looking at the road / villa' },
      { x: yard[0], z: yard[1], yaw: yawF(yard, toW(0, 2)), pitch: -0.15, label: '22B left yard, looking down the ramp' },
      { x: views.ndq22b_6.x, z: views.ndq22b_6.z, y: views.ndq22b_6.y, fly: true, yaw: views.ndq22b_6.yaw, pitch: views.ndq22b_6.pitch, label: views.ndq22b_6.label },
    ],
    update(cam) {
      if (!st.camly) st.camly = cullCamly();
      const [x, z] = toW(8, 8), d = Math.hypot(cam.position.x - x, cam.position.z - z);
      const on = d < 70; for (const l of lights) l.visible = on;
      if (on) setLit();
      grp.visible = d < 1400;
    },
  };
}
