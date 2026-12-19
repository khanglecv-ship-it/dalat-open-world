import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, TEX, initTextures, textSign, canvasTex, obbOf, R } from './kit.js';
import { OTR_NAMES } from '../buildings/tcdData.js';
import { buildOtrProps } from './otrProps.js';
import * as DRK from '../buildings/drinkery.js';   // DRINKERY hook: inactive until it exports DRINKERY_READY = true
import { BOOKMARKS } from '../core/bookmarks.js';

// OTR anchor shift along local x (m, + = uphill). 18/12 OWNER: DRINKERY frontage 11.70 m, MIYAEN fixed -> OTR moves downhill.
// Exact value from ARCH-DRINKERY (world dx, dz = +0.1285, -3.4688). Passed to drinkery.js as o.otrShift. 0 = old OSM lot frame.
export const OTR_SHIFT = -3.0223;   // g30 #1 (coordinator GO SHIFT 18/12): -0.45 m less downhill; Drinkery stays (drinkery.js 'miyaen'), GE follows its wall

// ON THE ROCKS: basement cocktail bar under Drinkery, 69 Trương Công Định. Rebuilt 2026-12-16 by agent ON-THE-ROCKS
// from the evidence table in references/05_on_the_rocks/REBUILD_REPORT.md (images in references/05_on_the_rocks/img/,
// sources in SOURCES.md). It is a walkable structure, not a facade: sidewalk -> entrance gap -> stone stair -> lower
// garden path -> sunken courtyard -> bar door -> bar room / dining / lounge.
// EVIDENCE (file = img/...):
//   gap at the DOWNHILL end of the Drinkery front, between Drinkery and No. 71 (hotel)   V1 470/472/474 s, OWNER photo
//   2-storey black wire-grid cage with shelf levels, lit boxes                               OWNER, otrvn_01
//   corten box sign over the gap, warm text "ON THE ROCKS / COCKTAIL BAR" + thin lit line     OWNER (text only, no logo)
//   back wall over the stair: warm window (chandelier); the small square gold-on-black plaque is at the far end   OWNER (entrance + stair_going_down)
//   gravel + flush stepping stones, monstera / philodendron uplit, black A-board              OWNER
//   grey stone pier + black wall lantern, curtained warm bay, white-tiled planter + yucca     OWNER (Drinkery side)
//   straight stair down: pale gravel/terrazzo treads with dark square pavers, black risers;
//   limestone boulder bank + ground uplights washing a tall glossy black streaked wall         OWNER_stair_from_below_night, yt_iHxukp5_zas 0.2-2.5 s
//   lower path: gravel, flagstones, rocks, tropical plants, timber soffit on the left wall    otrvn_00, tt_* 3-4 s
//   courtyard: branch pergola, birch-log stack + black stove, cream crazy-paving wall with     yt_iHxukp5_zas 4-10 s,
//     uplight and text boards, round glass tables on wire-cube bases + candles, black chairs  otrvn_08, web2_07
//   square backlit plaque high on a black textured wall at the end of the path                otrvn_00, yt 4-5 s
//   interior: black rough walls + ceiling, long straight wood counter with round light pools,  web1_00/01/04/05,
//     glass-panel canopy with ring downlights, back bar of backlit glass blocks + bottles over  web2_00..06, tt 0-13 s
//     a lit crushed-white-rock strip, stainless station, black high-back stools, lit wordmark
//     panel + angled speaker, track spots throwing round pools on the walls, square tables with
//     candles, black leather club chairs / sofa, framed art, rounded pass-through windows,
//     glass-block window, notes wall, glass spheres, silver spiral duct
// INFERRED (no measurement): every dimension (gap 3.2 m, stair 10 x 0.18 m, lower path -1.8 m, bar floor -2.6 m, room sizes),
// the courtyard being BEHIND the OSM footprint, the zone layout inside, the Drinkery upper-floor detailing.
const FOOTPRINT_ID = 1304439932;
const TEXDIR = 'public/models/kit/tex/';
const URLP = new URLSearchParams(location.search);

// ---------------------------------------------------------------- textures (procedural, original)
const TL = new THREE.TextureLoader();
function pbr(name, opts = {}) {
  const set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: set(TL.load(TEXDIR + name + '_albedo.jpg'), true), normalMap: set(TL.load(TEXDIR + name + '_normal.png')),
    roughnessMap: set(TL.load(TEXDIR + name + '_orm.jpg')), roughness: 1, metalness: 0, ...opts });
  return m;
}
function dataTex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
// height blobs -> tangent-space normal map (rough black "rock foam" wall, gravel)
function normalTex(size, seed, blobs, rMin, rMax, strength = 2.5) {
  const r = R(seed), hgt = new Float32Array(size * size);
  for (let k = 0; k < blobs; k++) { const cx = r() * size, cy = r() * size, rad = rMin + r() * (rMax - rMin), a = 0.4 + r() * 0.6;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = (x * x + y * y) / (rad * rad); if (d > 1) continue;
      const X = ((Math.round(cx + x) % size) + size) % size, Y = ((Math.round(cy + y) % size) + size) % size; hgt[Y * size + X] += a * Math.sqrt(1 - d); } }
  const c = cv(size, size, (g) => { const im = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const h = (X, Y) => hgt[(((Y % size) + size) % size) * size + (((X % size) + size) % size)];
      let nx = (h(x - 1, y) - h(x + 1, y)) * strength, ny = (h(x, y - 1) - h(x, y + 1)) * strength, nz = 1; const l = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4; im.data[i] = (nx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); });
  return dataTex(c, false);
}
const T = {};
function initOtrTextures() {
  if (T.ready) return T;
  T.foamN = normalTex(256, 41, 900, 3, 11, 3.2);                       // black rough wall (web1_00, web2_01)
  T.gravelN = normalTex(256, 43, 2600, 1.5, 4, 2.2);
  T.gravel = dataTex(cv(256, 256, (g, W, H) => { const r = R(44); g.fillStyle = '#77736c'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4200; i++) { const v = 95 + r() * 110 | 0; g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.beginPath(); g.ellipse(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2.4, r() * 3, 0, 7); g.fill(); } }));
  T.mesh = dataTex(cv(256, 256, (g, W, H) => { g.clearRect(0, 0, W, H); g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; const r = R(71);   // g26 A: thin, irregular, large-mesh rebar (5 uneven cells per tile, wobbly bars)
    for (const k of [0, 47, 101, 148, 203]) { g.beginPath(); let x = k + 1; g.moveTo(x, 0); for (let y = 32; y <= H; y += 32) { x = k + 1 + (r() - 0.5) * 5; g.lineTo(x, y); } g.stroke(); }
    for (const k of [0, 55, 104, 157, 210]) { g.beginPath(); let y = k + 1; g.moveTo(0, y); for (let x = 32; x <= W; x += 32) { y = k + 1 + (r() - 0.5) * 5; g.lineTo(x, y); } g.stroke(); } }));
  T.glassBlock = dataTex(cv(256, 256, (g, W, H) => { g.fillStyle = '#5c5850'; g.fillRect(0, 0, W, H);
    for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) { const x0 = bx * 128 + 5, y0 = by * 128 + 5, s = 118, cx = x0 + s / 2, cy = y0 + s / 2;
      const gr = g.createRadialGradient(cx, cy, 4, cx, cy, s * 0.72); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.55, '#f1ebe0'); gr.addColorStop(1, '#b9b2a4'); g.fillStyle = gr; g.fillRect(x0, y0, s, s);
      g.strokeStyle = 'rgba(120,110,95,0.35)'; g.lineWidth = 2; for (let k = 1; k < 6; k++) { g.beginPath(); g.arc(cx, cy, k * 10, 0, 7); g.stroke(); } } }));
  T.rockStrip = dataTex(cv(256, 64, (g, W, H) => { const r = R(45); g.fillStyle = '#d9d6cf'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v - 6})`; g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 6, 2 + r() * 4, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(40,38,36,0.5)'; g.fillRect(r() * W, r() * H, 1.5, 1.5); } }));
  T.corten = dataTex(cv(256, 256, (g, W, H) => { const r = R(46); g.fillStyle = '#5a3424'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { const t = r(); g.fillStyle = t < 0.4 ? 'rgba(122,66,38,0.35)' : t < 0.7 ? 'rgba(70,40,28,0.35)' : t < 0.9 ? 'rgba(150,84,46,0.3)' : 'rgba(30,22,18,0.4)'; g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 14, 1 + r() * 6, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(40,24,16,0.25)'; g.lineWidth = 1 + r() * 2; const x = r() * W; g.beginPath(); g.moveTo(x, r() * 40); g.lineTo(x + (r() - 0.5) * 8, H * (0.4 + r() * 0.6)); g.stroke(); } }));
  T.paving = dataTex(cv(512, 512, (g, W, H) => { const r = R(47); g.fillStyle = '#6f675a'; g.fillRect(0, 0, W, H);   // cream crazy paving (yt 4-5 s)
    for (let gy = -1; gy < 9; gy++) for (let gx = -1; gx < 9; gx++) { const cx = gx * 64 + 32 + (r() - 0.5) * 30, cy = gy * 64 + 32 + (r() - 0.5) * 30, n = 6 + (r() * 3 | 0), v = 196 + r() * 40 | 0;
      g.fillStyle = `rgb(${v},${v - 8},${v - 26})`; g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r() * 0.4, rr = 30 + r() * 12; const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill();
      for (let s = 0; s < 30; s++) { g.fillStyle = `rgba(${v - 50},${v - 60},${v - 80},0.18)`; g.fillRect(cx + (r() - 0.5) * 50, cy + (r() - 0.5) * 50, 2, 2); } } }));
  T.branches = dataTex(cv(256, 256, (g, W, H) => { const r = R(48); g.clearRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) { const v = 60 + r() * 50 | 0; g.strokeStyle = `rgb(${v + 30},${v + 12},${v - 10})`; g.lineWidth = 1.5 + r() * 3.5; let x = r() * W, y = r() * H; const a = r() * 3.14; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += Math.cos(a + (r() - 0.5) * 0.6) * 30; y += Math.sin(a + (r() - 0.5) * 0.6) * 30; g.lineTo(x, y); } g.stroke(); } }));
  T.logs = dataTex(cv(256, 256, (g, W, H) => { const r = R(49); g.fillStyle = '#1b1612'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H, rad = 9 + r() * 11; g.fillStyle = '#e8dfcf'; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); g.fillStyle = '#c9b48f'; g.beginPath(); g.arc(x, y, rad * 0.82, 0, 7); g.fill();
      g.strokeStyle = 'rgba(120,90,60,0.45)'; g.lineWidth = 1; for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(x + 1, y, rad * 0.2 * k, 0, 7); g.stroke(); } } }));
  T.notes = dataTex(cv(256, 256, (g, W, H) => { const r = R(50); g.fillStyle = '#121212'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { g.save(); g.translate(r() * W, r() * H); g.rotate((r() - 0.5) * 1.6); const t = r(); g.fillStyle = t < 0.6 ? '#ece8dc' : t < 0.8 ? '#f2d98a' : '#e7b7b0'; g.fillRect(-7, -9, 14, 18);
      g.fillStyle = 'rgba(40,40,40,0.6)'; for (let k = 0; k < 4; k++) g.fillRect(-5, -6 + k * 4, 4 + r() * 6, 1); g.restore(); } }));
  T.spot = dataTex(cv(128, 128, (g, W, H) => { const gr = g.createRadialGradient(64, 60, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,236,205,0.95)'); gr.addColorStop(0.5, 'rgba(255,226,190,0.55)'); gr.addColorStop(0.85, 'rgba(255,215,170,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }));
  T.fire = dataTex(cv(64, 64, (g, W, H) => { const gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#ffcf5a'); gr.addColorStop(0.45, '#ff7a1a'); gr.addColorStop(1, '#2a0a00'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }));
  T.curtain = dataTex(cv(128, 128, (g, W, H) => { for (let x = 0; x < W; x++) { const v = 0.9 + 0.1 * Math.sin(x * 0.4) * Math.sin(x * 0.09); g.fillStyle = `rgba(255,${226 * v | 0},${170 * v | 0},1)`; g.fillRect(x, 0, 1, H); } }));
  T.streak = dataTex(cv(256, 256, (g, W, H) => { const r = R(51); g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, W, H);   // wet black wall, vertical drips (OWNER_stair)
    for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H * 0.6, l = 30 + r() * 200, v = 30 + r() * 70 | 0; g.strokeStyle = `rgba(${v},${v},${v + 4},${0.25 + r() * 0.4})`; g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + l); g.stroke(); } }));
  T.leaf = dataTex(cv(128, 256, (g, W, H) => {   // leaf: darker rim, light midrib, side veins (original)
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#6f7f68'); gr.addColorStop(0.42, '#d8e6cc'); gr.addColorStop(0.5, '#eef6e0'); gr.addColorStop(0.58, '#d8e6cc'); gr.addColorStop(1, '#6f7f68'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 2; for (let y = 10; y < H; y += 16) { g.beginPath(); g.moveTo(W / 2, y); g.lineTo(4, y + 18); g.moveTo(W / 2, y); g.lineTo(W - 4, y + 18); g.stroke(); } }));
  T.pebble = dataTex(cv(256, 256, (g, W, H) => { const r = R(77); g.fillStyle = '#060606'; g.fillRect(0, 0, W, H);   // black rounded-pebble relief wall (OWNER_garden_sign_wall), shading baked
    for (let i = 0; i < 420; i++) { const x = r() * W, y = r() * H, rx = 7 + r() * 9, ry = 6 + r() * 7, a = r() * 3.14; const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 1, x, y, rx * 1.1); gr.addColorStop(0, '#5a5a58'); gr.addColorStop(0.45, '#262626'); gr.addColorStop(1, '#050505');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); } }));
  T.cobble = dataTex(cv(256, 256, (g, W, H) => { const r = R(78); g.fillStyle = '#111110'; g.fillRect(0, 0, W, H); const s = 32;   // small dark square cobbles
    for (let y = 0; y < H; y += s) for (let x = (y / s % 2) * s / 2 - s; x < W; x += s) { const v = 34 + r() * 26 | 0; g.fillStyle = `rgb(${v},${v - 1},${v - 3})`; g.fillRect(x + 2, y + 2, s - 4, s - 4); } }));
  T.lava = dataTex(cv(256, 256, (g, W, H) => { const r = R(79); g.fillStyle = '#262624'; g.fillRect(0, 0, W, H);   // black porous lava (OWNER1812_01/09): holes with lit rims
    for (let i = 0; i < 700; i++) { const x = r() * W, y = r() * H, rr = 1.5 + r() * 5; g.fillStyle = 'rgba(70,68,64,0.5)'; g.beginPath(); g.arc(x - 1, y - 1, rr * 1.2, 0, 7); g.fill(); g.fillStyle = '#070707'; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } }));
  T.ready = true; return T;
}
// lettering canvases: plain text only (the bar's monogram logo is NOT reproduced)
// ARCH-FONT match (17/12) for the OWNER_entrance_bluehour lettering: Gotham Bold (SVN-Gotham, installed on the owner's PC),
// fallback Gill Sans MT Bold, then Century Gothic. Tracking 0.08 em on ON/THE/ROCKS, 0.13 em on COCKTAIL BAR.
const OTR_FONT = '"SVN-Gotham", "Gill Sans MT", "Century Gothic", "Segoe UI", sans-serif';
function textPanel(w, h, lines, { bg = null, glow = 2, px = 512, border = null } = {}) {
  const c = cv(px, Math.round(px * h / w), (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } else g.clearRect(0, 0, W, H);
    if (border) { g.strokeStyle = border; g.lineWidth = W * 0.018; g.strokeRect(W * 0.06, H * 0.06, W * 0.88, H * 0.88); }
    for (const L of lines) {
      if (L.line) { g.fillStyle = L.color; g.fillRect(W * L.x0, H * L.y - 1.5, W * (L.x1 - L.x0), 3); continue; }
      g.fillStyle = L.color; g.textAlign = L.align || 'center'; g.textBaseline = 'middle'; g.font = `${L.weight || 600} ${H * L.size}px ${L.family || OTR_FONT}`;
      if (L.track) g.letterSpacing = (L.track * H * L.size).toFixed(1) + 'px'; else if (L.spacing) g.letterSpacing = L.spacing + 'px';
      if (L.halo) { g.shadowColor = L.halo; g.shadowBlur = H * L.size * 0.35; g.fillText(L.t, W * (L.x ?? 0.5), H * L.y); }
      g.fillText(L.t, W * (L.x ?? 0.5), H * L.y); g.letterSpacing = '0px'; g.shadowBlur = 0;
    }
  });
  const t = dataTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: !bg, alphaTest: bg ? 0 : 0.05, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow, depthWrite: !!bg });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); return mesh;
}
function artTexture(seed) {
  const r = R(seed);
  return canvasTex(256, 320, (g, W, H) => {
    const pal = [['#141210', '#c9a14a', '#e8d9a8', '#6b5a2a'], ['#1a1014', '#d8462a', '#2f8fb3', '#f2c14e'], ['#101418', '#c45a8a', '#58b36a', '#f0e0b0']][seed % 3];
    g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { g.fillStyle = pal[1 + (i % 3)]; g.globalAlpha = 0.25 + r() * 0.6; const t = r();
      if (t < 0.35) { g.beginPath(); g.arc(r() * W, r() * H, 6 + r() * 50, 0, 7); g.fill(); }
      else if (t < 0.7) g.fillRect(r() * W, r() * H, 10 + r() * 70, 3 + r() * 30);
      else { g.lineWidth = 1 + r() * 6; g.strokeStyle = pal[1 + (i % 3)]; g.beginPath(); g.moveTo(r() * W, r() * H); for (let k = 0; k < 4; k++) g.quadraticCurveTo(r() * W, r() * H, r() * W, r() * H); g.stroke(); } }
    g.globalAlpha = 1;
  });
}
// ---- On The Rocks logos (OWNER rule 18/12 "copy the logo too"): vector shapes drawn on a canvas, traced by eye from the
// photos (never a photo crop): the stacked OR mark (OWNER1812_05/06/01), the arch badge "ON THE ROCKS · EST. 2021"
// (OWNER1812_09/10) and the cream serif OR monogram of the signature wall (OWNER1812_14).
function logoPanel(w, h, draw, { glow = 1, px = 512, transparent = false } = {}) {
  const c = cv(px, Math.round(px * h / w), (g, W, H) => { g.clearRect(0, 0, W, H); draw(g, W, H); });
  const t = dataTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow, depthWrite: !transparent });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
// stacked mark: lower row "OR", upper row the same "OR" turned 180 degrees (reads as an upside-down R + O); returns width
function drawOrMark(g, x, y, h, col) {
  g.save(); g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `500 ${h * 0.7}px ${OTR_FONT}`;
  const w = g.measureText('OR').width, cap = h * 0.5;
  g.fillText('OR', x, y + h);
  g.translate(x + w / 2, y + cap / 2); g.rotate(Math.PI); g.fillText('OR', -w / 2, cap / 2);
  g.restore(); return w;
}
// square backlit badge: black plate, white rim glow, "ON THE ROCKS" on an arc, dome "O" with a T bar and an R stem, EST. / 2021
function drawArchBadge(g, W, H) {
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#fff4e2'; g.lineWidth = W * 0.012; g.strokeRect(W * 0.015, H * 0.015, W * 0.97, H * 0.97);
  const ink = '#f4efe4', cx = W / 2, cy = H * 0.47, R = W * 0.16;
  g.fillStyle = ink; g.strokeStyle = ink; g.font = `600 ${H * 0.075}px ${OTR_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = 'ON THE ROCKS', ar = W * 0.29, span = 1.9; g.letterSpacing = '0px';
  for (let i = 0; i < txt.length; i++) { const a = -Math.PI / 2 - span / 2 + span * (i + 0.5) / txt.length; g.save(); g.translate(cx + Math.cos(a) * ar, cy - H * 0.06 + Math.sin(a) * ar); g.rotate(a + Math.PI / 2); g.fillText(txt[i], 0, 0); g.restore(); }
  g.lineWidth = W * 0.035; g.beginPath(); g.arc(cx, cy - H * 0.04, R * 0.62, Math.PI, 0); g.stroke();                 // dome (O)
  g.fillRect(cx - R * 0.95, cy - H * 0.04, R * 1.9, W * 0.035);                                                         // T bar
  g.font = `600 ${H * 0.34}px ${OTR_FONT}`; g.textBaseline = 'alphabetic'; g.fillText('R', cx + W * 0.012, cy + H * 0.32);   // R
  g.fillRect(cx - R * 0.62 - W * 0.0175, cy - H * 0.04, W * 0.035, H * 0.33);                                         // stem
  g.font = `600 ${H * 0.06}px ${OTR_FONT}`; g.textBaseline = 'middle'; g.fillText('EST.', W * 0.22, H * 0.6); g.fillText('2021', W * 0.78, H * 0.6);
  g.fillRect(W * 0.13, H * 0.645, W * 0.18, H * 0.008); g.fillRect(W * 0.69, H * 0.645, W * 0.18, H * 0.008);
}
// cream serif "O" over "R" (signature wall monogram, OWNER1812_14)
function drawSerifOR(g, x, y, h, col) {
  g.save(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `400 ${h * 0.55}px "Didot", "Bodoni MT", Georgia, serif`;
  g.fillText('O', x, y); g.fillText('R', x + h * 0.03, y + h * 0.42); g.restore();
}
// gold-leaf collage abstract (OWNER1812_13), original drawing
function goldArtTexture() {
  return canvasTex(256, 352, (g, W, H) => { const r = R(1313); g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { const t = r(); g.fillStyle = t < 0.35 ? '#5c4817' : t < 0.55 ? '#6c5a25' : t < 0.75 ? '#2d2313' : t < 0.9 ? '#453515' : '#0d0b08';   /* g51 #8: ~50 % darker, bigger cuts */   // g34 #8: dense yellow-gold collage
      const x = 16 + r() * (W - 32), y = 24 + r() * (H - 56), w = 8 + r() * 28, h = 5 + r() * 18; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.6); g.fillRect(0, 0, w, h); g.restore(); }
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(230,200,110,0.6)'; g.fillRect(r() * W, r() * H, 1, 1); } });
}
// The terrain heightfield passes through the open stair, lower path and courtyard (terrain is 0.8-2.3 m below the
// street there): discard terrain fragments inside those two local rectangles. Runtime hook on the shared terrain
// material, done here so no other file changes; ?otrclip=0 turns it off. (Request to the terrain owner in the report.)
function clipTerrain(scene, fx, fz, yaw, rects) {   // patches every terrain material (LOD / swapped materials too); safe to call repeatedly
  if (URLP.get('otrclip') === '0') return true;
  const tg = scene.getObjectByName('terrain'); if (!tg) return false;
  const mats = new Set(); tg.traverse(o => { if (o.isMesh) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m) mats.add(m); });
  if (!mats.size) return false;
  const U = { uOtrF: { value: new THREE.Vector4(fx, fz, Math.cos(yaw), Math.sin(yaw)) }, uOtrA: { value: new THREE.Vector4(...rects[0]) }, uOtrB: { value: new THREE.Vector4(...rects[1]) } };
  for (const mat of mats) {
    if (mat.userData.otrClip) continue; mat.userData.otrClip = true;
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, U);
      const hasW = /vWPos/.test(sh.fragmentShader);
      if (!hasW) {   // no world-position varying: add our own
        sh.vertexShader = 'varying vec3 vOtrW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vOtrW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'varying vec3 vOtrW;\n' + sh.fragmentShader;
      }
      const W = hasW ? 'vWPos' : 'vOtrW';
      sh.fragmentShader = 'uniform vec4 uOtrF;\nuniform vec4 uOtrA;\nuniform vec4 uOtrB;\n' + sh.fragmentShader.replace('void main() {',
        'void main() {\n  { vec2 dd = ' + W + '.xz - uOtrF.xy; vec2 ll = vec2(dd.x * uOtrF.z - dd.y * uOtrF.w, dd.x * uOtrF.w + dd.y * uOtrF.z);\n' +
        '    if ((ll.x > uOtrA.x && ll.x < uOtrA.y && ll.y > uOtrA.z && ll.y < uOtrA.w) || (ll.x > uOtrB.x && ll.x < uOtrB.y && ll.y > uOtrB.z && ll.y < uOtrB.w)) discard; }');
    };
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|otrclip';
    mat.needsUpdate = true;
  }
  return true;
}
// ---------- foliage and rocks (quick-wins pass 2026-12-15; replaces the cone shrubs, box shrubs and Icosahedron rocks).
// Original low-poly shapes, merged per material by the Builder (no extra draw calls per plant):
//   leaves = a blade folded along the midrib and arched towards the tip, on a thin 4-sided petiole;
//   paddlePlant = bird-of-paradise / banana fan, broadPlant = monstera-like mound, trailing = pothos tuft + hanging vine;
//   rockGeo = seeded icosphere, bump-displaced, cut by 2 planes (limestone facets), flat base, smooth normals.
// Shapes follow the No. 69 frames (references/21_truong_cong_dinh/img v1_0748, v2_0530, spots tt2026_ontherocks_*),
// species/layout INFERRED from those frames.
const _Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _d = new THREE.Vector3();
function leafBlade(len, wid, { segs = 6, fold = 0.25, arch = 0.2, pw = 0.6 } = {}) {   // base at origin, along +z, top = +y
  const P = [], I = [], UV = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(t, 0.985)), pw), z = len * t * (1 - 0.15 * arch * t), y = -arch * len * t * t;
    P.push(-w, y - fold * w, z, 0, y, z, w, y - fold * w, z); UV.push(0, t, 0.5, t, 1, t);
  }
  for (let i = 0; i < segs; i++) { const a = i * 3; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function orient(g, { yaw = 0, elev = 0, roll = 0, x = 0, y = 0, z = 0 }) { g.rotateZ(roll); g.rotateX(-elev); g.rotateY(yaw); g.translate(x, y, z); return g; }
function stem(x0, y0, z0, x1, y1, z1, r) {
  const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 1e-3, g = new THREE.CylinderGeometry(r * 0.6, r, L, 4, 1, true);
  g.translate(0, L / 2, 0); _q.setFromUnitVectors(_Y, _d.set((x1 - x0) / L, (y1 - y0) / L, (z1 - z0) / L)); g.applyQuaternion(_q); g.translate(x0, y0, z0); return g;
}
// keep leaves inside a room / off a wall: o = { x0, x1, z0, z1 } (local); a leaf heading out of the box is mirrored back
function fitYaw(a, x, z, reach, o) {
  let sx = Math.sin(a), cz = Math.cos(a);
  if ((o.x0 !== undefined && sx < 0 && x + sx * reach < o.x0) || (o.x1 !== undefined && sx > 0 && x + sx * reach > o.x1)) sx = -sx;
  if ((o.z0 !== undefined && cz < 0 && z + cz * reach < o.z0) || (o.z1 !== undefined && cz > 0 && z + cz * reach > o.z1)) cz = -cz;
  return Math.atan2(sx, cz);
}
// bird-of-paradise / banana: tall paddle leaves on long petioles fanning out of one base (inner leaves tallest, most upright)
function paddlePlant(B, mats, x, y, z, h, r, { n = 7, wide = 0.32, spread = 1, fit = {} } = {}) {
  for (let k = 0; k < n; k++) {
    const m = mats[k % mats.length], a = fitYaw(k * 2.39996 + r() * 0.6, x, z, h * 0.6 * spread, fit), inner = 1 - k / n;
    const pl = h * (0.34 + 0.22 * inner + r() * 0.08), lean = (0.1 + (1 - inner) * 0.38 + r() * 0.08) * spread;
    const tx = x + Math.sin(a) * Math.sin(lean) * pl, ty = y + Math.cos(lean) * pl, tz = z + Math.cos(a) * Math.sin(lean) * pl;
    B.geo(m, stem(x + (r() - 0.5) * 0.05, y, z + (r() - 0.5) * 0.05, tx, ty, tz, 0.02));
    const bl = h * (0.4 + 0.12 * r());
    B.geo(m, orient(leafBlade(bl, bl * wide, { segs: 4, fold: -0.22, arch: 0.15 + r() * 0.25, pw: 0.45 }), { yaw: a + (r() - 0.5) * 0.4, elev: 1.25 - lean * 1.3 - r() * 0.25, roll: (r() - 0.5) * 0.7, x: tx, y: ty, z: tz }));
  }
}
// monstera-like mound: broad, nearly flat leaves on short spreading petioles
function broadPlant(B, mats, x, y, z, h, r, { n = 7, fit = {} } = {}) {
  for (let k = 0; k < n; k++) {
    const m = mats[k % mats.length], a = fitYaw(k * 2.39996 + r() * 0.5, x, z, h * 0.9, fit), pl = h * (0.38 + r() * 0.34), lean = 0.3 + r() * 0.55;
    const tx = x + Math.sin(a) * Math.sin(lean) * pl, ty = y + Math.cos(lean) * pl, tz = z + Math.cos(a) * Math.sin(lean) * pl;
    B.geo(m, stem(x, y, z, tx, ty, tz, 0.012));
    const bl = h * (0.44 + r() * 0.16);
    B.geo(m, orient(leafBlade(bl, bl * 0.86, { segs: 3, fold: 0.1, arch: 0.2 + r() * 0.2, pw: 0.5 }), { yaw: a + (r() - 0.5) * 0.5, elev: 0.3 - r() * 0.35, roll: (r() - 0.5) * 0.5, x: tx, y: ty, z: tz }));
  }
}
// pothos tuft on a trough (soil top y, local z of the trough front face zf; outward = -z) + optional hanging vine
function trailing(B, mat, x, y, z, zf, hang, r) {
  for (let k = 0; k < 11; k++) { const l = 0.16 + r() * 0.1;
    B.geo(mat, orient(leafBlade(l, l * 0.75, { segs: 2, fold: 0.1, arch: 0.25, pw: 0.6 }), { yaw: r() * 6.283, elev: 0.15 + r() * 0.6, roll: (r() - 0.5) * 0.6, x: x + (r() - 0.5) * 0.42, y: y + r() * 0.12, z: z + (r() - 0.5) * 0.32 })); }
  if (hang <= 0) return;
  const vx = x + (r() - 0.5) * 0.2, nL = Math.max(2, Math.round(hang / 0.13));
  B.geo(mat, stem(vx, y + 0.02, zf - 0.02, vx + (r() - 0.5) * 0.1, y - hang, zf - 0.05, 0.006));
  for (let i = 1; i <= nL; i++) { const l = 0.13 + r() * 0.07, t = i / nL;
    B.geo(mat, orient(leafBlade(l, l * 0.75, { segs: 2, fold: 0.1, arch: 0.2, pw: 0.6 }), { yaw: Math.PI + (r() - 0.5) * 1.6, elev: -0.5 - r() * 0.6, roll: (r() - 0.5) * 0.8, x: vx + Math.sin(i * 1.7) * 0.05, y: y - hang * t + 0.04, z: zf - 0.05 })); }
}
function rockGeo(rad, r, { detail = 1, sx = 1.2, sy = 0.7, sz = 1 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const rv = () => { const z = r() * 2 - 1, t = r() * 6.283, s = Math.sqrt(1 - z * z); return new THREE.Vector3(s * Math.cos(t), z, s * Math.sin(t)); };
  const bumps = [0, 1, 2, 3].map(() => [rv(), (r() - 0.4) * 0.4]), cuts = [0, 1].map(() => [rv(), 0.6 + r() * 0.22]);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i); _d.copy(_v).normalize(); let s = 1 + (r() - 0.5) * (detail ? 0.1 : 0.2);
    for (const [c, a] of bumps) s += a * Math.max(0, _d.dot(c)) ** 2;
    _v.multiplyScalar(s);
    for (const [n, o] of cuts) { const e = _v.dot(n) - o; if (e > 0) _v.addScaledVector(n, -e); }
    _v.set(_v.x * sx, Math.max(_v.y, -0.45) * sy, _v.z * sz).multiplyScalar(rad);
    p.setXYZ(i, _v.x, _v.y, _v.z); uv[i * 2] = (_v.x + _v.z * 0.6) * 1.6; uv[i * 2 + 1] = (_v.y + _v.z * 0.4) * 1.6;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); g.computeBoundingBox(); return g;
}
// place a rock with its flat base slightly sunk into the surface y
function rockAt(B, mat, x, y, z, rad, r, o) { const g = rockGeo(rad, r, o); g.rotateY(r() * 6.283); g.translate(x, y - g.boundingBox.min.y - 0.03, z); return B.geo(mat, g); }

export async function buildOnTheRocks(ctx, fp) {
  const { scene, roads, phys, hf } = ctx;
  initTextures(); initOtrTextures();
  const ob = obbOf(fp.p);
  // frontage = the OBB side whose outward neighbourhood is Trương Công Định
  const sides = [];
  const ax = [ob.dx, ob.dz], bx = [-ob.dz, ob.dx];
  for (const [ux, uz, half, w] of [[ax[0], ax[1], ob.la / 2, ob.lb], [-ax[0], -ax[1], ob.la / 2, ob.lb], [bx[0], bx[1], ob.lb / 2, ob.la], [-bx[0], -bx[1], ob.lb / 2, ob.la]]) {
    const q = roads.query(ob.cx + ux * (half + 4), ob.cz + uz * (half + 4), 6);
    sides.push({ ux, uz, half, w, score: q ? (q.road.n === 'Trương Công Định' ? 3 : 1) - q.dist * 0.01 : -1, q });
  }
  sides.sort((a, b) => b.score - a.score);
  const S = sides[0];
  const inx = -S.ux, inz = -S.uz;
  const W = S.w, D = S.half * 2, hw = W / 2;
  const fx0 = ob.cx + S.ux * S.half, fz0 = ob.cz + S.uz * S.half;   // OSM lot-69 frame origin (before the 18/12 DRINKERY 11.70 m shift)
  const yaw = Math.atan2(inx, inz);
  const Y0 = Math.max(hf.height(fx0 + S.ux * 0.8, fz0 + S.uz * 0.8), S.q ? S.q.y + 0.16 : -1e9);   // kept at the old origin (street drop over the shift ~0.15 m; DRINKERY is built in this group)
  // local frame: +x = uphill along TCĐ, -x = downhill (No. 71 side), +z = into the lot, y = 0 at the sidewalk / door level.
  // Downhill = world -z here (fork at z -176, PĐP mouth at z -270); the gap must be at -x (V1 474 s, OWNER).
  const downhillSign = (() => { const a = [fx0 + Math.cos(yaw), fz0 - Math.sin(yaw)], b = [fx0 - Math.cos(yaw), fz0 + Math.sin(yaw)]; return hf.height(b[0], b[1]) <= hf.height(a[0], a[1]) ? -1 : 1; })();
  const sx = downhillSign < 0 ? 1 : -1;   // mirror all x if the footprint frame came out flipped
  // OWNER 18/12: DRINKERY (No. 69) is 11.70 m wide (= MIYAEN), MIYAEN stays fixed, so EVERYTHING of OTR (cage at plate 71, the stair,
  // garden, bar, room 2, terrain hole, bookmarks) moves downhill by OTR_SHIFT along local x (ARCH-DRINKERY exact value; world
  // (+0.1285, -3.4688)). The whole OTR frame origin moves; drinkery.js compensates via o.otrShift.
  const fx = fx0 + OTR_SHIFT * sx * Math.cos(yaw), fz = fz0 - OTR_SHIFT * sx * Math.sin(yaw);
  const grp = new THREE.Group(); grp.name = 'landmark:on_the_rocks'; grp.position.set(fx, Y0, fz); grp.rotation.y = yaw; scene.add(grp);
  const toW = (lx, lz) => [fx + lx * Math.cos(yaw) + lz * Math.sin(yaw), fz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  // street level at the NEW origin: OTR's own parts sit on the pavement there (DY ~ -0.15 m); DRINKERY keeps Y0 (its own group)
  const DY = (() => { const q2 = roads.query(fx + S.ux * (S.half > 0 ? 4 : 4), fz + S.uz * 4, 6); const y = Math.max(hf.height(fx + S.ux * 0.8, fz + S.uz * 0.8), q2 ? q2.y + 0.16 : -1e9); return Number.isFinite(y) && Math.abs(y - Y0) < 1 ? y - Y0 : 0; })();
  const inv = (x, z) => { const dx = x - fx, dz = z - fz; return [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)]; };
  const X = (x) => x * sx;
  // ---------- key dimensions (all INFERRED, see header)
  const GX0 = -hw, GX1 = -hw + 3.2;
  // GE = DRINKERY's downhill wall in OTR-local x (same formula as drinkery.js 'miyaen': OLD_HW + DRK_UPGAP - otrShift - DRK_FW; OLD_HW == hw).
  // Equals GX1 at OTR_SHIFT -3.4723; with the g30 shift (-3.0223) it is GX1 - 0.45: everything ABOVE ground on the Drinkery side
  // of the gap (cage tower, stone wall, roofs, colliders, terrain clip) follows GE; the basement (garden, bar, IX0) stays on GX1.
  const GE = (DRK.DRINKERY_READY && DRK.DRK_FW) ? Math.min(GX1, hw + (DRK.DRK_UPGAP ?? 0.47) - OTR_SHIFT - DRK.DRK_FW) : GX1;                 // entrance gap / garden strip across x
  // OWNER 18/12: "the way down is ONE stair run only": street (y 0) -> bar level FLOOR in one run, no landing.
  // OWNER1812_08 counts ~10-11 risers from the foot to the gate in frame + the top ones hidden: 14 risers of 0.21 m, tread RUN 0.5 m (M)
  const FLOOR = -2.95, CEIL = -0.2, NST = 14, RISE = 2.95 / 14, RUN = 0.5, S0 = 0.25, S1 = S0 + NST * RUN;   // stair z S0..S1 (7.39)
  const SX0 = GX0 + 0.4, SX1 = GX0 + 2.0;            // stair 1.6 m wide (08); s2 (gate g20 #14/15, OWNER1812_05): passage on the No. 71 side, wide cage tower on the Drinkery side
  const BR1 = 2.0, BRY = 2.3, BR0 = 2.1, GFL = -1.8, LZ = D - 2.4;   // legacy (old Drinkery shell only)
  const CZ1 = D + 0.35;                             // garden end: black lava wall with the arch badge (OWNER1812_09/10)
  const IX0 = GX1 + 0.15, IX1 = hw - 0.2, IZ0 = 0.3, IZ1 = D - 0.2, BZ = IZ0 - 1.65, RX1 = IX1 - 0.75;   /* g51 #2: a further -0.75 m (only one-sided terrain under the pavement there, probed) */   /* g49 #1 (option 6): back bar + front wall 0.9 m further -z (under the pavement) for x IX0..RX1; counter stays */   // basement bar room
  const floors = 4, FH = 3.4, H = floors * FH, TY = 0.5;
  // forecourt depth to the kerb
  const qd = (() => { const r = S.q && S.q.road; if (!r) return 6; const p = r.p; let best = 1e9; for (let j = 0; j < r.n3 - 1; j++) { const ax2 = p[j * 3], az = p[j * 3 + 2], dx = p[j * 3 + 3] - ax2, dz = p[j * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9; const tt = Math.min(1, Math.max(0, ((fx0 - ax2) * dx + (fz0 - az) * dz) / L2)); best = Math.min(best, Math.hypot(fx0 - ax2 - dx * tt, fz0 - az - dz * tt)); } return best - r.w / 2 - 3.2; })();
  const TD = Math.max(1.5, Math.min(6, qd));

  // ---------- materials
  const black = (c = 0x151515, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, normalMap: T.foamN, normalScale: new THREE.Vector2(1.6, 1.6), ...o });
  const M = {
    wetWall: new THREE.MeshStandardMaterial({ map: T.streak, color: 0xffffff, roughness: 0.16, metalness: 0.25, normalMap: T.foamN, normalScale: new THREE.Vector2(0.3, 0.3) }),
    riser: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.8 }),
    gravelPale: new THREE.MeshStandardMaterial({ map: T.gravel, normalMap: T.gravelN, color: 0xc8c6c0, roughness: 0.9 }),
    paver: pbr('concrete', { color: 0x2a2826 }),
    foam: black(0x232323), foamOut: black(0x1d1d1d),                                    // black rough walls (web1_00, web2_01, OWNER back wall)
    ceil: new THREE.MeshStandardMaterial({ color: 0x1e1e20, roughness: 0.95 }),
    render: pbr('stucco', { color: 0x3a3a3a }), renderPale: pbr('stucco', { color: 0x9b958a }),
    neighbour: pbr('stucco_old', { color: 0x6a6660 }),
    stone: pbr('stone', { color: 0xb7b5ae }),                                              // grey stone-clad pier (OWNER)
    stoneCream: pbr('stone', { color: 0xeadcc0 }),                                         // pale cream stacked stone, Drinkery side of the stair (OWNER_stair_going_down)
    tread: pbr('concrete', { color: 0x37322c }),   /* g29 #6: rough dark stone steps */ treadEdge: pbr('concrete', { color: 0xb0aa9e }),   // LIGHT p1 #4: treads were 3x too dark
    floorIn: pbr('concrete', { color: 0x37342f, roughness: 0.55 }),
    slab: pbr('sidewalk', { color: 0xa9a49a }), tileW: pbr('sidewalk', { color: 0xf0eee8 }),
    wood: pbr('wood', { color: 0x8a6a4c }), woodDark: pbr('wood', { color: 0x4a3626 }), soffit: pbr('wood', { color: 0x9c7a56 }),
    gravel: new THREE.MeshStandardMaterial({ map: T.gravel, normalMap: T.gravelN, color: 0x6f7c8c, roughness: 0.95 }),   // gate O5: dark blue-grey gravel
    paving: new THREE.MeshStandardMaterial({ map: T.paving, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.45, metalness: 0.7 }),
    mesh: new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.45, metalness: 0.6, map: T.mesh, alphaTest: 0.5, side: THREE.DoubleSide }),
    corten: new THREE.MeshStandardMaterial({ map: T.corten, roughness: 0.85, metalness: 0.3, emissive: 0xffffff, emissiveMap: T.corten, emissiveIntensity: 0.05, color: 0x5a4436 }),   /* g43 #2: dark rusty corten, not bright orange */   // reads #4e2f22 at blue hour (CRITIC p1 E1: whole box corten, self-lit by its own halo)   // tinted toward #4e2f22 (CRITIC p1 E1)
    steelInox: new THREE.MeshStandardMaterial({ color: 0xc9cccf, roughness: 0.28, metalness: 1 }), duct: new THREE.MeshStandardMaterial({ color: 0x9a9ea2, roughness: 0.55, metalness: 0.8 }),
    glassBlock: new THREE.MeshStandardMaterial({ map: T.glassBlock, emissive: 0xfff2dc, emissiveMap: T.glassBlock, emissiveIntensity: 0, roughness: 0.2 }),
    glassBlue: new THREE.MeshStandardMaterial({ map: T.glassBlock, color: 0x9fb4ff, emissive: 0x4a6dff, emissiveMap: T.glassBlock, emissiveIntensity: 0, roughness: 0.2 }),   // blue-backlit glass blocks (tt_nga6 16 s, 22 s)
    glassWarm: new THREE.MeshStandardMaterial({ map: T.glassBlock, color: 0xffe0a8, emissive: 0xffa848, emissiveMap: T.glassBlock, emissiveIntensity: 0, roughness: 0.15 }),   // amber-lit glass blocks (OWNER_interior_second_room)
    wallGrey: new THREE.MeshStandardMaterial({ color: 0x343437, roughness: 0.85 }),
    beam: pbr('concrete', { color: 0x2a2a2a }),
    glassTop: new THREE.MeshStandardMaterial({ color: 0x6f7a76, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.4 }),
    whitePlaster: pbr('stucco', { color: 0xe6e3e0, roughness: 0.95, normalScale: new THREE.Vector2(1.6, 1.6) }),
    rockStrip: new THREE.MeshStandardMaterial({ map: T.rockStrip, emissive: 0xfff0d8, emissiveMap: T.rockStrip, emissiveIntensity: 0, roughness: 0.9 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0xbfc6c8, roughness: 0.15, metalness: 0.2, emissive: 0xdfe6ea, emissiveIntensity: 0, transparent: true, opacity: 0.55 }),
    pool: new THREE.MeshBasicMaterial({ color: 0xfff7ea }), ring: new THREE.MeshBasicMaterial({ color: 0xfff3df }),
    leather: new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.42, metalness: 0.05 }), chairGreen: new THREE.MeshStandardMaterial({ color: 0x1c2a20, roughness: 0.45, metalness: 0.4 }),
    felt: new THREE.MeshStandardMaterial({ color: 0x1d2e24, roughness: 0.95 }), napkin: new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.9, side: THREE.DoubleSide }),
    mirrorBall: new THREE.MeshStandardMaterial({ map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x++) { const h = (x * 37 + y * 91 + ((x * y) % 13) * 17) % 23, v = 40 + h * 7 + (h > 20 ? 120 : 0); g.fillStyle = `rgb(${Math.min(255, v)},${Math.min(255, v)},${Math.min(255, v + 6)})`; g.fillRect(x * 3.2 + 0.4, y * 6.4 + 0.4, 2.5, 5.6); }   /* s2: fine mirror mosaic (15) */ const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })(), color: 0xffffff, roughness: 0.08, metalness: 0.85, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.45 }),   /* s2 gate g20 #4: sharp silver facets */    // 18/12: mirror tiles (02/15)   // v2k: reads silver in the dark (tkl_12)
    tabletop: new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.4 }),
    greenGlass: new THREE.MeshStandardMaterial({ color: 0x2c3b34, roughness: 0.08, metalness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfd8d6, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.25, metalness: 1 }),
    candle: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffa040, emissiveIntensity: 0 }),
    warmBox: new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffb45a, emissiveIntensity: 0 }),   // lit cubes in the cage (otrvn_01)
    winWarm: new THREE.MeshStandardMaterial({ color: 0x8a6a48, emissive: 0xffb466, emissiveIntensity: 0, roughness: 0.3 }),
    curtain: new THREE.MeshStandardMaterial({ map: T.curtain, color: 0xd8b090, emissive: 0xc86a20,   // LIGHT p1 #3: amber, half as bright
      emissiveMap: T.curtain, emissiveIntensity: 0.15, roughness: 0.9, side: THREE.DoubleSide }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc070, emissiveIntensity: 0 }),
    uplight: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4ea,   // LIGHT p1 #2: neutral white heads
      emissiveIntensity: 0 }),
    limestone: new THREE.MeshStandardMaterial({ map: TEX.plaster, color: 0xd6cfbf, roughness: 0.95 }),
    plant: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0x4a8a3a, roughness: 0.55, side: THREE.DoubleSide }),
    plantDark: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0x2c5e2c, roughness: 0.5, side: THREE.DoubleSide }),
    yucca: new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 0.6, side: THREE.DoubleSide }),
    pot: new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.8 }), potDark: new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.85 }),
    branches: new THREE.MeshStandardMaterial({ map: T.branches, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }),
    logs: new THREE.MeshStandardMaterial({ map: T.logs, roughness: 0.9 }),
    fire: new THREE.MeshStandardMaterial({ map: T.fire, emissive: 0xffffff, emissiveMap: T.fire, emissiveIntensity: 0 }),
    notes: new THREE.MeshStandardMaterial({ map: T.notes, roughness: 0.9 }),
    sphere: new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.03, metalness: 0.9, transparent: true, opacity: 0.35 }),
    ledLine: new THREE.MeshStandardMaterial({ color: 0xfff1dc, emissive: 0xffe2b8, emissiveIntensity: 0 }),
    globe: new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc070, emissiveIntensity: 0 }),
    leafLit: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0x4f8f3c, emissive: 0x2a5a1c, emissiveMap: T.leaf, emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide }),
    canvas: new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.9, side: THREE.DoubleSide }),
    redPier: pbr('brick', { color: 0xb06048 }),
    gfWarm: new THREE.MeshStandardMaterial({ map: TEX.plaster, color: 0x24201c, emissive: 0x7a4a20, emissiveIntensity: 0.05, roughness: 0.9 }),   // gate g2: the 2 terracotta panels read as a dark wall in the OWNER photo
    spot: new THREE.MeshBasicMaterial({ map: T.spot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
    wash: new THREE.MeshBasicMaterial({ map: T.spot, color: 0xffc888, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
    floorPool: new THREE.MeshBasicMaterial({ map: T.spot, color: 0xfff0e0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }),
    birch: new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.8 }),
    pebble: new THREE.MeshStandardMaterial({ map: T.pebble, roughness: 0.55, metalness: 0.1, normalMap: T.foamN, normalScale: new THREE.Vector2(1.2, 1.2) }),
    cobble: new THREE.MeshStandardMaterial({ map: T.cobble, roughness: 0.8, normalMap: T.gravelN, normalScale: new THREE.Vector2(0.5, 0.5) }),
    ashlar: pbr('stone', { color: 0xc9c6bd }),
    twig: new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.85, emissive: 0x5a3010, emissiveIntensity: 0 }),
  };
  const B = new Builder();
  const box = (m, x0, x1, y0, y1, z0, z1, uv = 1) => B.box(m, X((x0 + x1) / 2), (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, z1 - z0, 0, 0, 0, uv);
  const geoAt = (m, g, x, y, z) => B.geo(m, g.translate(X(x), y, z));
  const addMesh = (mesh, x, y, z, ry = 0) => { mesh.position.set(X(x), y, z); mesh.rotation.y = ry; grp.add(mesh); return mesh; };
  const faceStreet = Math.PI;          // planes face -z (toward the street)
  const faceIn = 0;
  const faceSide = (towardPlusX) => (towardPlusX === (sx > 0) ? Math.PI / 2 : -Math.PI / 2);   // plane normal toward local +x / -x
  const rp = R(6969);
  const fitAll = (x0, x1, z0, z1) => { const a = X(x0), b = X(x1); return { x0: Math.min(a, b), x1: Math.max(a, b), z0, z1 }; };

  // =====================================================================================================================
  // 1. DRINKERY building (street level and upper floors), x GX1..hw  (V1 466-474 s, V2 331 s, OWNER left side)
  // =====================================================================================================================
  const DX0 = GX1, DX1 = hw, t = 0.25, PX1 = DX0 + 1.3;
  { const PZ_ = D - 0.2 - 1.3, WZ = PZ_ - 1.5, SX_ = hw - 0.2 - 1.15;   // GF slab = bar ceiling (top at terrace level); over the bar's ceiling well (platform + stair top, section 5) the Drinkery rear floor sits higher (INFERRED, hidden)
    box(M.render, DX0, DX1, CEIL, TY, 0.3, D - t, 2); }   // 18/12: flat GF slab (no ceiling well: the entry is the one outdoor stair)
  // DRINKERY (street level and up) is owned by src/buildings/drinkery.js (coordinator 17/12); this old shell is only built until drinkery.js exports DRINKERY_READY = true
  let drkG = null; if (DRK.DRINKERY_READY && DRK.buildDrinkery) grp.add(drkG = DRK.buildDrinkery({ sx, hw, D, GX1, TY, CEIL, TD, Y0, toW, inv, phys, atmo: ctx.atmo, otrShift: OTR_SHIFT }));
  else {
  // shell walls (charcoal render), back wall and roof; the basement walls below are part of the bar (section 4)
  box(M.render, DX0, DX1, CEIL, H + 0.4, D - t, D, 2);                    // back wall above the basement
  box(M.render, DX1 - t, DX1, CEIL, H + 0.4, 0, D, 2);                     // uphill party wall
  box(M.render, DX0, DX0 + t, 0, H + 0.4, BR1, D, 2);                      // side wall on the garden strip
  box(M.render, DX0, DX0 + t, BRY, H + 0.4, 0, BR1, 2);
  box(M.renderPale, DX0, DX1, H, H + 0.3, 0, D, 2);                        // roof slab
  // front: two GF openings (uphill: plant room; downhill: curtained bay with pendants) + upper wall
  const gA0 = DX0 + 2.0, gA1 = DX1 - 0.35, gB0 = DX0 + 0.7, gB1 = DX0 + 1.85;   // opening A wide, B narrow next to the stone pier
  box(M.render, DX0, DX1, 3.6, H + 0.4, 0, t, 2);
  box(M.render, DX0, DX1, TY, TY + 0.25, 0, t, 2);
  box(M.stone, DX0, gB0, TY, 3.6, -0.06, t, 1.2);                           // grey stone pier at the gap (OWNER)
  box(M.wood, gB1, gA0, TY, 3.6, -0.08, t, 1);                             // timber pier (v1_0748)
  box(M.render, gA1, DX1, TY, 3.6, 0, t, 2);
  M.glazeGF = new THREE.MeshStandardMaterial({ color: 0x9fb3b0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false });
  for (const [a, b] of [[gA0, gA1], [gB0, gB1]]) { box(M.glazeGF, a, b, TY + 0.25, 3.4, 0.08, 0.1); box(M.steel, a, b, 3.4, 3.6, 0.02, 0.14); box(M.steel, a, b, TY + 0.2, TY + 0.3, 0.02, 0.14); }
  // plant room behind A (lit plants, warm back wall) and the curtained bay behind B
  const gfZ1 = 4.4;
  box(M.gfWarm, DX0 + 1.9, DX1 - t, TY, 3.6, gfZ1, gfZ1 + 0.1, 2);
  box(M.ceil, DX0 + t, DX1 - t, 3.6, 3.72, t, gfZ1);
  box(M.render, DX0 + 1.9, DX0 + 2.0, TY, 3.6, t, gfZ1);
  const roomFit = fitAll(DX0 + 2.05, DX1 - t - 0.05, 0.15, gfZ1 - 0.08);
  for (let k = 0; k < 6; k++) {
    const x = gA0 + 0.3 + (gA1 - gA0 - 0.6) * k / 5, pz = 1.1 + (k % 2) * 1.5;
    geoAt(M.potDark, new THREE.CylinderGeometry(0.23, 0.17, 0.42, 10), x, TY + 0.61, pz);
    box(M.woodDark, x - 0.25, x + 0.25, TY, TY + 0.4, pz - 0.25, pz + 0.25);
    if (k % 2) paddlePlant(B, [M.leafLit, M.plantDark], X(x), TY + 0.8, pz, 1.6 + rp() * 0.6, rp, { n: 9, spread: 0.8, fit: roomFit });
    else broadPlant(B, [M.plantDark, M.leafLit], X(x), TY + 0.8, pz, 0.95 + rp() * 0.3, rp, { n: 9, fit: roomFit });
  }
  box(M.curtain, gB0, gB1, TY + 0.3, 3.35, 0.5, 0.55);                     // sheer curtain (OWNER)
  box(M.gfWarm, DX0 + t, DX0 + 1.9, TY, 3.6, 3.0, 3.1, 2);
  for (const [px, pz, py] of [[gB0 + 0.25, 1.4, 2.7], [gB0 + 0.75, 1.9, 2.85], [gB1 - 0.15, 1.2, 2.6], [gB0 + 0.5, 2.5, 2.9]]) {   // warm pendants behind the curtain
    geoAt(M.bulb, new THREE.SphereGeometry(0.06, 10, 8), px, TY + py, pz); geoAt(M.steel, new THREE.CylinderGeometry(0.003, 0.003, 3.6 - TY - py), px, TY + (3.6 - TY + py) / 2 + 0.0, pz);
  }
  // wall lantern on the stone pier (OWNER)
  box(M.steel, gB0 - 0.45, gB0 - 0.25, 2.95, 3.35, -0.25, -0.06); box(M.bulb, gB0 - 0.42, gB0 - 0.28, 3.0, 3.25, -0.22, -0.09);
  // upper floors: charcoal steel box grid (3 bays) standing proud, planter troughs, LED lines, globes, black lattice windows
  const gz = -1.2, bays = [DX0 + 0.05, DX0 + (DX1 - DX0) / 3, DX0 + 2 * (DX1 - DX0) / 3, DX1 - 0.05];
  for (const x of bays) { box(M.steel, x - 0.075, x + 0.075, TY, H + 0.3, gz - 0.075, gz + 0.075); box(M.ledLine, x - 0.018, x + 0.018, 3.8, H, gz - 0.1, gz - 0.08); }
  for (let f = 1; f <= floors; f++) {
    const y = f * FH; box(M.steel, DX0, DX1, y - 0.075, y + 0.075, gz - 0.075, gz + 0.075);
    for (let b = 0; b < 3; b++) { const x = (bays[b] + bays[b + 1]) / 2; box(M.steel, x - 0.04, x + 0.04, y - 0.04, y + 0.04, gz, 0); geoAt(M.globe, new THREE.SphereGeometry(0.09, 10, 8), x, y - 0.45, gz); }
    if (f < floors) {
      box(M.potDark, DX0 + 0.15, DX1 - 0.15, y + 0.02, y + 0.42, gz - 0.26, gz + 0.16);
      for (let x = DX0 + 0.4; x < DX1 - 0.3; x += 0.55) trailing(B, M.plant, X(x), y + 0.42, gz - 0.05, gz - 0.27, rp() < 0.7 ? 0.5 + rp() * 0.8 : 0, rp);
      for (let b = 0; b < 3; b++) { const xa = bays[b] + 0.35, xb = bays[b + 1] - 0.35; box(M.mesh, xa, xb, y + 0.6, y + FH - 0.4, -0.02, 0.0, 0.8); box(M.winWarm, xa, xb, y + 0.6, y + FH - 0.4, 0.06, 0.08); }
    }
  }
  box(M.redPier, DX0, DX0 + 0.45, 3.6, H + 0.3, -0.3, 0.1, 1);              // brick-red pier at the downhill end (V2 331 s)
  // signs (lettering only): black lightbox over opening A, "cocktail garden" on the grid
  const gs = textSign(OTR_NAMES.garden, { w: 2.0, h: 0.5, bg: '#0b0b0b', fg: '#ffffff', glow: 1.2, family: OTR_FONT, font: '400' });
  addMesh(gs, (gA0 + gA1) / 2, 3.95, gz - 0.12, faceStreet);
  const gsub = textSign(OTR_NAMES.gardenSub, { w: 1.6, h: 0.32, bg: '#0b0b0b', fg: '#e8e8e8', glow: 1.0, font: '500' });
  addMesh(gsub, (bays[1] + bays[2]) / 2, FH + 1.6, gz - 0.12, faceStreet);
  // raised tiled terrace (+0.5 m) with white butterfly chairs, x from the white planter to the uphill end
  // PX1 = DX0 + 1.3 declared with DX0;                                                  // white tiled planter x DX0..PX1 (OWNER)
  box(M.slab, PX1, DX1, TY - 1.2, TY, -TD, 0, 1);
  for (let k = 0; k < 3; k++) box(M.slab, PX1 + 0.4, PX1 + 2.6, TY - (k + 1) * TY / 3 - 0.1, TY - (k + 1) * TY / 3 + TY / 3, -TD - 0.3 * (k + 1), -TD - 0.3 * k);
  for (let k = 0; k < 8; k++) {
    const x = PX1 + 0.8 + (k % 4) * ((DX1 - PX1 - 1.4) / 3), z = -0.9 - Math.floor(k / 4) * 1.5; if (-z > TD - 0.4) continue;
    B.box(M.canvas, X(x), TY + 0.42, z, 0.62, 0.05, 0.6, 0, -0.3, 0, 0); B.box(M.canvas, X(x), TY + 0.66, z + 0.3, 0.62, 0.5, 0.05, 0, 0.35, 0, 0);
    for (const [lx, lz] of [[-0.28, -0.25], [0.28, -0.25], [-0.28, 0.25], [0.28, 0.25]]) B.box(M.steel, X(x + lx), TY + 0.3, z + lz, 0.02, 0.6, 0.02, 0, 0, 0, 0);
    if (k % 2 === 0) box(M.tabletop, x + 0.35, x + 0.8, TY, TY + 0.5, z - 0.22, z + 0.22);
  }
  // white tiled planter + big pot + yucca + philodendron at the gap's uphill edge (OWNER)
  box(M.tileW, DX0, PX1, -0.6, 0.85, -1.5, -0.1, 0.3);
  geoAt(M.pot, new THREE.CylinderGeometry(0.42, 0.3, 0.5, 16), (DX0 + PX1) / 2 + 0.1, 1.1, -0.8);
  for (let k = 0; k < 26; k++) { const l = 0.55 + rp() * 0.35; B.geo(M.yucca, orient(leafBlade(l, 0.05, { segs: 3, fold: 0.2, arch: 0.1, pw: 0.3 }), { yaw: rp() * 6.283, elev: 0.6 + rp() * 0.8, roll: 0, x: X((DX0 + PX1) / 2 + 0.1 + (rp() - 0.5) * 0.15), y: 1.6 + rp() * 0.5, z: -0.8 + (rp() - 0.5) * 0.15 })); }
  geoAt(M.bark || M.woodDark, new THREE.CylinderGeometry(0.05, 0.07, 0.8, 6), (DX0 + PX1) / 2 + 0.1, 1.65, -0.8);
  broadPlant(B, [M.plant, M.plantDark], X((DX0 + PX1) / 2 - 0.25), 1.3, -0.55, 0.9, rp, { n: 9 });
  }

  // =====================================================================================================================
  // 2. ENTRANCE GAP x GX0..GX1 (OWNER photo = primary reference; V1 472/474 s; otrvn_01)
  // =====================================================================================================================
  // gravel apron flush with the sidewalk + flat stepping stones   (gate g1 O5 / g2: stepping slabs removed, gravel dark blue-grey #4c5d73)
  box(M.pave || (M.pave = new THREE.MeshStandardMaterial({ map: dataTex(cv(128, 128, (g, W, H) => { const r = R(512); g.fillStyle = '#8a7158'; g.fillRect(0, 0, W, H); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const v = 0.85 + r() * 0.3, x = i * 32 + (j % 2) * 16; g.fillStyle = 'rgb(' + (205 * v | 0) + ',' + (172 * v | 0) + ',' + (128 * v | 0) + ')'; g.fillRect(x + 1, j * 16 + 1, 30, 14); } })), roughness: 0.9 })), GX0, GE, -0.8, 0.0, -TD, 0, 1.5); box(M.gravel, GX0, GE, -0.8, 0.0, 0, S0, 0.5);   /* g32 #1: warm beige brick sidewalk in front of the gap */
  if (false) for (let z = -TD + 0.35, k = 0; z < S0 - 0.2; z += 0.55, k++) box(M.slab, (SX0 + SX1) / 2 - 0.3 + (k % 2) * 0.25, (SX0 + SX1) / 2 + 0.25 + (k % 2) * 0.25, -0.02, 0.012, z - 0.18, z + 0.18, 0.6);
  // ---- 18/12 materials (OWNER1812_* photos; colours sampled by eye, textures refined later)
  Object.assign(M, {
    rebar: new THREE.MeshStandardMaterial({ color: 0x2b2b2c, roughness: 0.7, metalness: 0.5 }),   /* g34 #1: black/dark-grey steel, not rust */                        // rusty rebar (OWNER1812_05/06, gate g19)
    timber: new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8 }),                                          // black timber step edges (OWNER1812_08)
    stoneWall: new THREE.MeshStandardMaterial({ map: dataTex(cv(256, 256, (g, W, H) => { const r = R(808); g.fillStyle = '#3a3936'; g.fillRect(0, 0, W, H);   /* g26 C: rough grey stone, mortar joints (08 right) */   /* g28 #9: IRREGULAR rubble stones, no courses */
      for (let k = 0; k < 230; k++) { const cx = r() * W, cy = r() * H, rad = 10 + r() * 22, n = 6 + (r() * 3 | 0), v = 85 + r() * 70 | 0, rot = r() * 6.3;
        for (const [ox, oy] of [[0, 0], [W, 0], [-W, 0], [0, H], [0, -H]]) { g.fillStyle = `rgb(${v},${v - 2},${v - 7})`; g.beginPath(); for (let q = 0; q < n; q++) { const a = rot + q / n * 6.283, rr = rad * (0.7 + r() * 0.35); q ? g.lineTo(cx + ox + Math.cos(a) * rr, cy + oy + Math.sin(a) * rr * 0.8) : g.moveTo(cx + ox + Math.cos(a) * rr, cy + oy + Math.sin(a) * rr * 0.8); } g.closePath(); g.fill(); } }
    })), color: 0xb0aca4, roughness: 0.95, normalMap: T.foamN, normalScale: new THREE.Vector2(1.8, 1.8) }),   /* g25 #3: rough dark ashlar on the RIGHT of 08 */                                                                          // irregular grey stone wall, Drinkery side (OWNER1812_08)
    whiteStone: new THREE.MeshStandardMaterial({ map: T.paving, color: 0xf4f0e8, roughness: 0.95, normalMap: T.foamN, normalScale: new THREE.Vector2(1.4, 1.4) }),                             // white rough-stone wall in the garden (OWNER1812_10)
    lava: new THREE.MeshStandardMaterial({ map: T.lava, color: 0xffffff, emissive: 0x8e7c66, emissiveMap: T.lava, emissiveIntensity: 0, roughness: 0.95, normalMap: T.foamN, normalScale: new THREE.Vector2(2.6, 2.6) }),   // black porous lava (OWNER1812_01/02/09)
    wallBlack: new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.75 }),                                     // smooth black painted wall (OWNER1812_03/11)
    wallGrey2: new THREE.MeshStandardMaterial({ color: 0x242528, roughness: 0.9 }),   /* g32 #9 / g34 #8: darker */                                     // room 2 dark grey (OWNER1812_13/15)
    brushed: new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.42, metalness: 0.9 }),                       // brushed / hammered steel bar front (OWNER1812_01)
    oak: pbr('wood', { color: 0xb88a5a }),                                                                                  // oak tops (OWNER1812_01/11)
    feltGrey: new THREE.MeshStandardMaterial({ color: 0x5f6466, roughness: 0.95 }),                                      // round grey felt insets (OWNER1812_02/11)
    concrete: pbr('concrete', { color: 0x2f2f30 }),                                                                         // dark concrete ceiling + beams (OWNER1812_14/15)
    floorDark: pbr('concrete', { color: 0x262422, roughness: 0.6 }), floorWood: pbr('wood', { color: 0x5a3e28 }),
    speakerFace: new THREE.MeshStandardMaterial({ color: 0x1c2230, emissive: 0x0c1a36, emissiveIntensity: 0.12, roughness: 0.5 }),   /* g32 #6: dimmer - read as a sky hole in 12 */   // blue-faced monitor speaker (OWNER1812_02/03)
    shelfGlass: new THREE.MeshStandardMaterial({ color: 0xdfe8e6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45 }),
    violet: new THREE.MeshStandardMaterial({ map: T.glassBlock, color: 0xb9a0ff, emissive: 0x7a3cff, emissiveMap: T.glassBlock, emissiveIntensity: 0, roughness: 0.2 }),
  });
  M.mesh.color.setHex(0x1c130d);   /* g30 #3: blacker */   /* r2: darker rust, reads see-through (05) */ M.mesh.metalness = 0.2; M.mesh.roughness = 0.85; M.rubble = new THREE.MeshStandardMaterial({ map: dataTex(cv(128, 128, (g, W, H) => { const r = R(4242); g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { const v = 40 + r() * 70 | 0; g.fillStyle = 'rgb(' + (v + 14) + ',' + (v + 4) + ',' + (v - 8) + ')'; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 3); } g.strokeStyle = 'rgba(10,6,3,0.7)'; g.lineWidth = 1.2; for (let i = 0; i < 14; i++) { g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); } })), color: 0x5a4636,   /* g29 #6: dark-brown natural stone, mottled */ flatShading: false,   /* g28 #9: dark-brown natural stone */   /* g27 08: faceted rock, not striped sacks */ roughness: 0.95, normalMap: null, normalScale: new THREE.Vector2(1.5, 1.5), flatShading: true });   // gate g19: rust mesh, not black
  // the neighbour's party wall on the downhill side (No. 71): glossy black below the sidewalk along the stair, dark brown
  // render above it only up to the cage top (gate g19: no black 3-storey tower; No. 71 itself is built by arch.js)
  box(M.wetWall, GX0 - 0.3, GX0, FLOOR, 0.0, 0, CZ1, 1.6);   // (faced by the smooth dark No. 71 wall below; g25 #3)
  box(M.render, GX0 - 0.3, GX0, 0.0, 1.3, -0.45, CZ1 - 6, 2);   /* g36 #11: lowered under plate 71 */   // g26 A: lowered - its top hid TRAMMEN's plate 71 (05)
  // the rebar cage (OWNER1812_05/06, gate g19): two rust-rebar towers lining the passage + a rebar box over the passage
  // below the corten sign. s2 (OWNER1812_05/06): ASYMMETRIC - the No. 71 tower (-x) rises to CH 4.1 m, the Drinkery
  // tower (+x) stops at CHd 3.2 m (just above the sign's lower edge); the box over the passage hangs right under the sign
  const CZ0 = -0.45, CZ1c = 1.8, CH = 4.1, CHd = 3.2, TW = 0.45, T71 = 0.1;   /* g27: 71-side cage end pulled back (board->cage edge was ~2x the ref) */   /* gate g20 #15: the low mesh reaches toward the pole */   // T71: the No. 71 tower stands in front of the brown No. 71 wall (05: plate 71 seen through it)
  const tower = (x0, x1, CH) => {
    for (const xx of [x0, x1]) for (const zz of [CZ0, CZ1c]) box(M.rebar, xx - 0.008, xx + 0.008, 0, CH, zz - 0.008, zz + 0.008);   /* g45 #2: thin corner posts */
    // g32 #3: REAL 3D steel rods, 0.14 m cells (~2.5x finer than the old texture mesh)
    const ST = 0.14, RT = 0.006, fx = (z) => { for (let x = x0 + 0.07; x <= x1 + 1e-3; x += ST) box(M.rebar, x - RT, x + RT, 0, CH, z - RT, z + RT);   /* g43 #2: half-cell shift - a bar hid the 7 of plate 71 */ for (let y = 0.1; y <= CH; y += ST) box(M.rebar, x0, x1, y - RT, y + RT, z - RT - 0.008, z + RT - 0.008); };
    const fz = (x) => { for (let z = CZ0; z <= CZ1c + 1e-3; z += ST) box(M.rebar, x - RT, x + RT, 0, CH, z - RT, z + RT); for (let y = 0.1; y <= CH; y += ST) box(M.rebar, x - RT - 0.008, x + RT - 0.008, y - RT, y + RT, CZ0, CZ1c); };
    fx(CZ0); fx(CZ1c); fz(x0); fz(x1);
    // r2 (owner: "bị che"): no stacked mesh floors inside the towers - they read as a solid mesh tunnel from the street (05)
  };
  tower(GX0 - T71 + 0.17, SX0, CH);   /* g45 #2: cage ends 0.17 m short of No. 71 (plate 71 '7' clear) */ tower(SX1, GE - 0.32, CHd);   /* DRINKERY k8: cage starts behind the 0.3 m pier skin (no z-fight) */   /* 18/12 shift: DRINKERY overhang underside now 3.70 m (slats 3.64) over GX1-0.9..GX1: CHd 3.2 <= 3.55 clears it */   // under the Drinkery overhang (x -2.88..-2.28, slab underside 2.94): cap 2.89 (ARCH-DRINKERY g21d)
  for (const zz of [CZ0, 0.75]) box(M.mesh, SX0, SX1, 2.05, 2.78, zz - 0.003, zz + 0.003, 2.0);   // rebar box over the passage, under the sign (OWNER1812_05)
  for (const y of [2.05, 2.78]) box(M.mesh, SX0, SX1, y - 0.003, y + 0.003, CZ0, 0.75, 2.0);   // s2: shallow box (05); r2: middle layer removed
  // black planter box hung inside the cage over the passage (OWNER1812_05 centre-left)
  box(M.potDark, SX1 - 1.0, SX1 - 0.55, 1.66, 1.91, 1.2, 1.7);   /* g29 #5: shallower box */ broadPlant(B, [M.plantDark, M.leafLit], X(SX1 - 0.78), 2.08, 1.45,   /* g32 #3: +0.9 row */ 0.62, rp, { n: 8, fit: fitAll(GX0, GX1, -0.4, 1.8) });
  // corten box sign over the passage with the stacked OR mark + ON / THE / ROCKS, lit rule, COCKTAIL BAR (OWNER1812_05/06)
  const SGX = (SX0 + SX1) / 2 - 0.26,   /* g27: board right edge at the passage's No. 71 edge (06) */ SGY0 = 2.78, SGY1 = 3.95, SGW = 0.95;   /* g32 #3: square board on screen (05: 280 x 245 px) */   // s2: near-square 1.0 x 0.9 (05: 585 x 520 px), bottom on the box top, 0.15 m to the No. 71 side (06)
  box(M.corten, SGX - SGW / 2, SGX + SGW / 2, SGY0, SGY1, CZ0 - 0.085, CZ0 - 0.045, 1.4);   // g26 A: a THIN corten plate, not a box
  const signFace = logoPanel(SGW * 0.98, (SGY1 - SGY0) * 0.97, (g, W, H) => {
    const ink = '#fff1d6'; g.shadowColor = '#ffb85a'; g.shadowBlur = H * 0.03;
    // s2 layout read off OWNER1812_05 (sign 585 x 520 px): mark x 0.09-0.41 / y 0.24-0.55, ON THE ROCKS x 0.43-0.89, rule y 0.61, COCKTAIL BAR y 0.71
    const U = Math.min(H, W * 0.9);   // g32: type scaled to the board width (taller board)
    const mh = U * 0.31, mw = drawOrMark(g, W * 0.09, H * 0.24, mh, ink);
    g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `500 ${U * 0.145}px ${OTR_FONT}`; g.letterSpacing = (U * 0.004).toFixed(1) + 'px';
    const tx = Math.max(W * 0.43, W * 0.09 + mw + W * 0.02); g.fillText('ON', tx, H * 0.335); g.fillText('THE', tx, H * 0.445); g.fillText('ROCKS', tx, H * 0.555);
    g.fillRect(W * 0.11, H * 0.605, W * 0.78, H * 0.01);
    g.font = `700 ${U * 0.075}px ${OTR_FONT}`; g.letterSpacing = (U * 0.008).toFixed(1) + 'px'; g.textAlign = 'center'; g.fillText('COCKTAIL BAR', W * 0.5, H * 0.73); g.letterSpacing = '0px';
  }, { glow: 0 });
  addMesh(signFace, SGX, (SGY0 + SGY1) / 2, CZ0 - 0.09, faceStreet);
  // the end of the passage seen from the street (OWNER1812_05): above the garden's lava wall, a dark glazed upper wall
  // with a hanging lamp and plants spilling over (INFERRED depth)
  { const EW0 = GX0, EW1 = GE, WX0 = SGX - 0.7, WX1 = SGX + 0.7, WY0 = FLOOR + 3.7, WY1 = FLOOR + 5.1;
    box(M.lava, EW0 - 0.2, EW1 + 0.2, FLOOR + 3.4, FLOOR + 6.2, CZ1 + 0.24, CZ1 + 0.3, 0.7);   // r2 (05): lit rough end wall seen down the passage
  for (const [x, h] of [[GX0 + 0.5, 1.3], [SGX + 0.5, 1.0], [GE - 0.6, 1.4], [SGX - 0.4, 0.8]]) broadPlant(B, [M.leafLit, M.plantDark], X(x), FLOOR + 3.4, CZ1 - 0.35, h, rp, { n: 9, fit: fitAll(GX0, GE, CZ1 - 1.0, CZ1 + 0.2) });   // planting on the deck along the end wall (05)
  box(M.foamOut, EW0 - 3.2, EW1 + 3.0, FLOOR + 3.4, FLOOR + 10.5,   /* s2: tall dark end wall, no sky through the passage (05) */ CZ1 + 0.3, CZ1 + 0.6, 0.6);
    // s2 gate g20 #11: no lit window here - the ref shows a dark wall with plants at the passage end
    geoAt(M.bulb, new THREE.SphereGeometry(0.05, 8, 6), SGX + 0.25, WY1 - 0.25, CZ1 + 0.2); }
  /* g32 #4: alley canopy removed (08 shows sky + the street lamp) */
  box(M.facade = new THREE.MeshStandardMaterial({ color: 0x2a2019, roughness: 0.9 }), GX0 - T71, GX0 + 1.0, 4.1, 9.5, 1.85, 1.95);   /* g30 #2: brown block ~1.1 m (was 2.2x too wide) */   // g28 #6: the façade continues up above the cage (06: no sky over the entrance)
  /* g32 #4: street-end roof + mesh layer removed */   // g26 C: dark roof + rebar mesh over the street end (08: no sky strip)
  { // g26 A (05): dark bulkhead over the stair where it is ~1.5 m down, with the small OTR plaque above a person-height opening
    const ZB = CZ1c + 0.1, yB = 1.95;   /* solved from 05: plaque ndc (0.07, -0.31) from the pose -> lintel 2.2 m at the cage end, the stair already ~0.85 m down */
    box(M.foamOut, SX1 - 0.1, GE - 0.12, 3.75, 4.55, ZB, ZB + 0.25, 0.6);   /* g32 #4: left half removed - sky + street lamp in 08 */   /* g28 #5: lintel up at y 450 (05) */
    box(M.foamOut, GX0, GX1, -0.3, 0.45, S1 + 0.05, S1 + 0.2, 0.6);   /* g28 #5: deck fascia at the garden mouth (hides the 2nd, lower plaque in 05) */
    const pq = logoPanel(0.34, 0.34, (g, W, H) => drawArchBadge(g, W, H), { glow: 1.0 }); const PZ2 = 3.0, PY2 = 2.3; addMesh(pq, SGX - 0.3, PY2, PZ2 - 0.01, faceStreet); box(M.steel, SGX - 0.31, SGX - 0.29, PY2 + 0.17, 4.55, PZ2, PZ2 + 0.02);   /* g28 #5: plaque INSIDE the passage, hung from the roof */ M.plaqueTop = pq.material;
    void yB; }
  { M.tin = M.tin || new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.55, metalness: 0.5 });   /* g46 #4: dark corrugated tin roof over the gap above the sign (05: no sky at x 260-335 y 0-35) */
    box(M.tin, GX0 - T71 + 0.05, SX1 + 0.1, 4.36, 4.39, CZ0 - 0.2, CZ1c, 1);
    for (let x = GX0 - T71 + 0.1; x < SX1 + 0.1; x += 0.11) box(M.tin, x, x + 0.035, 4.33, 4.36, CZ0 - 0.2, CZ1c, 1);
    M.tinS = M.tinS || new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.7, metalness: 0.15 }); box(M.tinS, SGX + SGW / 2 + 0.03, GE - 0.3, 3.7, 3.73, CZ0 - 0.6, 0.62, 1);   /* g48: grey corrugated tin soffit + 1 round downlight at the top left of 05 (hides the light slats above) */
    for (let z = CZ0 - 0.58; z < 0.62; z += 0.11) box(M.tinS, SGX + SGW / 2 + 0.03, GE - 0.3, 3.685, 3.7, z, z + 0.035, 1);
    M.downlight = M.downlight || new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 1.6 });
    { const d = new THREE.CircleGeometry(0.06, 16); d.rotateX(Math.PI / 2); geoAt(M.downlight, d, GE - 0.91, 3.68, CZ0 + 0.12); } }   // r2: dark roof/soffit over the gap behind the sign (05: no sky through the passage; INFERRED height)
  // A-board on the gravel at the sidewalk edge, by the pole (OWNER1812_06)
  const AB = textPanel(0.6, 1.0, [{ t: 'ON THE ROCKS', y: 0.14, size: 0.055, color: '#d8b46a', weight: 700, spacing: 2 }, { t: 'EST. 2021', y: 0.21, size: 0.035, color: '#d8b46a', weight: 600 },
    { t: 'MODERN COCKTAIL BAR', y: 0.29, size: 0.035, color: '#d8b46a', weight: 600, family: OTR_FONT }, { line: true, y: 0.36, x0: 0.3, x1: 0.7, color: '#d8b46a' },
    { t: 'Underground 69 Trương Công Định', y: 0.9, size: 0.03, color: '#d8b46a', weight: 500, family: OTR_FONT }], { bg: '#1a1a1b', glow: 0.6 });
  const abx = GX0 + 0.05, abz = -TD + 0.3;   /* g39 #5: screen-left (+x) - clears the 71 wall */   /* g32 #1: +1 col, ~75 px wide (x1.2) */   // g29 #5: A-board at the curb (left of the pole in 06), below the 05 frame
  const abg = new THREE.Group(); abg.position.set(X(abx), 0, abz); abg.scale.setScalar(1.05); grp.add(abg);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.04, 0.02), M.steel); p.position.set(0, 0.5, s * 0.17); p.rotation.x = -s * 0.17; abg.add(p); }
  AB.position.set(0, 0.5, -0.2); AB.rotation.set(0.17, Math.PI, 0); abg.add(AB);
  // rubber-plant pot at the No. 71 side of the cage (OWNER1812_05 right, OWNER1812_06)
  geoAt(M.potDark, new THREE.CylinderGeometry(0.28, 0.24, 0.5, 12), GX0 - 0.25, 0.25, -0.6);
  M.leafYG = M.leafYG || new THREE.MeshStandardMaterial({ color: 0x6f7c2a, roughness: 0.8, side: THREE.DoubleSide }); M.leafDk05 = M.leafDk05 || new THREE.MeshStandardMaterial({ color: 0x34401f, roughness: 0.8, side: THREE.DoubleSide });
  { const ovl = (m, x, y, z, s, ry, rx) => { const g = new THREE.CircleGeometry(1, 12); g.scale(s * 0.6, s, 1); g.translate(0, s * 0.85, 0); g.rotateX(rx); g.rotateY(ry); geoAt(m, g, x, y, z); };   /* g46 #4: broad OVAL leaves (ref), not blades */
    for (let k = 0; k < 6; k++) { const cx = GX0 + 0.22 - rp() * 0.3, cy0 = 0.68 + rp() * 0.55, cz = -0.8 + rp() * 0.3; for (let j = 0; j < 7; j++) ovl(j % 3 ? M.leafYG : M.leafDk05, cx + (rp() - 0.5) * 0.14, cy0 + rp() * 0.16, cz + (rp() - 0.5) * 0.14, 0.1 + rp() * 0.06, rp() * 6.28, -0.35 - rp() * 0.75); } }   /* g43 #2: ~36 small leaves, canopy right/up */ if (false) broadPlant(B, [M.leafYG, M.leafLit], X(GX0 - 0.25), 0.55, -0.7, 1.0, rp, { n: 18,   /* g39 #5: in the 05 frame at x 555-720 (was out of frame at -x) */   /* g34 #2: starts at x 550 in 05 */   /* g32 #3: +1.75 row */   /* g29 #5: yellow-green shrub, ref x 520-720 */ fit: fitAll(GX0 - 1.0, GX0 + 0.0, -1.4, 0.2) });

  // =====================================================================================================================
  // 3. THE ONE STAIR (OWNER 18/12 correction): sidewalk -> bar level in ONE run of NST risers, no landing, no court.
  //    OWNER1812_05 (from the street, looking down the passage) + OWNER1812_08 (from the foot, looking up):
  //    grey gravel treads held by black timber edges; rubble boulders with ground uplights along both sides; an irregular
  //    grey stone wall on the Drinkery side (+x; right when looking up); the black No. 71 party wall on the other side with
  //    the open rebar-mesh gate at the top. The garden (twig ceiling, lava wall, badge) and the bar door open off the foot.
  // =====================================================================================================================
  const yAt = (z) => z < S0 ? 0 : z >= S1 ? FLOOR : -Math.min(NST, Math.floor((z - S0) / RUN) + 1) * RISE;
  for (let i = 0; i < NST; i++) {
    const y = -(i + 1) * RISE, z0 = S0 + i * RUN;
    box(M.tread || (M.tread = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1.0, normalMap: T.foamN, normalScale: new THREE.Vector2(1.8, 1.8) })), SX0, SX1, FLOOR - 0.2, y, z0, z0 + RUN, 0.5);   // g27 08: dark stone tread, not gravel
    box(M.timber, SX0, SX1, y - 0.04, y + 0.025, z0, z0 + 0.09, 0.6);                                   // black timber edge (08)
  }
  box(M.pave || (M.pave = new THREE.MeshStandardMaterial({ map: dataTex(cv(128, 128, (g, W, H) => { const r = R(512); g.fillStyle = '#8a7158'; g.fillRect(0, 0, W, H); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const v = 0.85 + r() * 0.3, x = i * 32 + (j % 2) * 16; g.fillStyle = 'rgb(' + (205 * v | 0) + ',' + (172 * v | 0) + ',' + (128 * v | 0) + ')'; g.fillRect(x + 1, j * 16 + 1, 30, 14); } })), roughness: 0.9 })), GX0, GE, -0.8, 0.0, -TD, 0, 1.5); box(M.gravel, GX0, GE, -0.8, 0.0, 0, S0, 0.5);   /* g32 #1: warm beige brick sidewalk in front of the gap */                                                     // gravel threshold (OWNER1812_06)
  // rubble banks with ground uplights + wall washes, both sides, stepping down with the stair (OWNER1812_05/08)
  for (let z = S0 + 0.2, k = 0; z < S1 + 0.3; z += 0.45, k++) {
    const y = yAt(z);
    box(M.gravel, GX0, SX0, FLOOR - 0.2, y + 0.12, z - 0.23, z + 0.23, 0.5); box(M.gravel, SX1, GE - 0.12, FLOOR - 0.2, y + 0.12, z - 0.23, z + 0.23, 0.5);
    for (let q = 0; q < 2; q++) rockAt(B, M.rubble, X(GX0 + 0.15 + rp() * 0.5), y + 0.1, z + (rp() - 0.5) * 0.4, 0.1 + rp() * 0.12, rp, { detail: 3, sx: 1.25, sy: 0.75, sz: 1 });   // g29 #6: smaller, rounder, more of them
    for (let q = 0; q < 2; q++) rockAt(B, M.rubble, X(SX1 + 0.12 + rp() * 0.45), y + 0.1, z + (rp() - 0.5) * 0.4, 0.08 + rp() * 0.1, rp, { detail: 3, sx: 1.2, sy: 0.75, sz: 1 });
  }
  for (let z = S0 + 0.9; z < S1; z += 1.6) { const y = yAt(z) + 0.14;
    for (const [x, wx, side] of [[GX0 + 0.12, GX0 + 0.012, true], [SX1 + 0.08, GE - 0.125, false]]) {
      geoAt(M.uplight, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), x, y, z);
    } }
  // irregular grey stone wall on the Drinkery side, from the street down to the garden (OWNER1812_08 right, OWNER1812_05 left)
  const DZ0 = S1 + 0.25, DZ1 = S1 + 1.25;                                                                 // bar door at the foot of the stair (INFERRED position)
  box(M.stoneWall, GE - 0.12, GE, FLOOR, 2.6, S0 - 0.25, DZ0, 0.4); if (GE < GX1 - 0.01) box(M.stoneWall, GE, GX1, FLOOR, FLOOR + 3.3, DZ0 - 0.12, DZ0, 0.4);   // GE return to the bar-door wall   // r2 (g25 #3, 08): rough stone on the RIGHT (Drinkery side) rises above the street
  M.brown71 = new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.95 });                     // smooth dark-brown No. 71 side (05 right, 08 left)
  box(M.brown71, GX0 - 0.02, GX0 + 0.04, FLOOR, 4.55, CZ1c, S1 + 0.25);                                         // r2 (g25 #3): LEFT of 08 = smooth dark wall (was open to the No. 71 lot)
  // g26 A: (no wall of mine behind the No. 71 tower - TRAMMEN's recessed 71 wall with the plate is there)
  // (plate 71 is arch.js's lightbox on the No. 71 wall; no duplicate here)
  box(M.facade, GE - 0.65, GE, 1.5, 3.0, CZ1c + 0.02, CZ1c + 0.5, 0.4);   /* g34 #3: 08 dark mass stops higher */ box(M.facade, GX0 - T71, GE, 3.4, 9.5, 4.4, 4.55, 0.4);   box(M.facade, SX1 - 0.1, GE, 3.5, 8.0, 0.6, 1.8, 0.4);   /* g36 #9: dark low mass over the uphill half of the alley mouth (08) */ /* g34 #2: dark facade above the entrance (05: no sky behind the board; below the 08 sight lines) */   /* g30 #3: dark void behind the mesh (no gabion read in 06) */                                  // r2 (05 left): rough grey stone pier behind the Drinkery-side tower
  // r2 (05): spot-lit plants in the passage and a big leafy plant on the pavement in front of the No. 71 tower
  for (let z = S0 + 0.2; z < DZ0 - 0.2; z += 0.46) for (let k = 0; k < 2; k++) rockAt(B, M.rubble, X(GE - 0.2 - rp() * 0.25), yAt(z) + 0.1 + k * 0.3, z + rp() * 0.25, 0.18 + rp() * 0.12, rp, { detail: 1, sx: 1.0, sy: 0.75, sz: 1.2 });   /* g36 #9: loose stones, not a gabion */   /* g34 #3: big rubble stones on the right wall (08) */
  box(M.mesh, GX0, SX1, 3.6, 3.606, CZ0, 1.9, 2.0);   /* g34 #3: horizontal steel mesh over the alley mouth (08) */
  if (false) for (const [x, z, h] of [[SX0 + 0.18, 1.4, 0.8], [SX1 - 0.18, 2.2, 0.7], [SX0 + 0.18, 3.0, 0.9], [SX1 - 0.18, 4.0, 0.8]]) broadPlant(   /* g32 #4: no plants on the steps */B, [M.plantDark, M.leafLit], X(x), yAt(z), z, h, rp, { n: 7, fit: fitAll(SX0, SX1, z - 0.5, z + 0.5) });
  broadPlant(B, [M.plantDark, M.leafLit], X(GX0 - 0.55), 0, -0.8, 1.1, rp, { n: 10, fit: fitAll(GX0 - T71, GX0 + 0.1, -1.4, -0.3) });
  // the open rebar-mesh gate at the top of the stair, hinged on the No. 71 side, swung in against the black wall (OWNER1812_08)
  { const gz0 = S0 + 0.15, gz1 = gz0 + 1.0, gy0 = -0.3, gy1 = 2.3, gx = GX0 + 0.08;   /* g32 #4: taller door (08 top y 225) */   /* g29 #6: a real steel door frame on the left wall */ box(M.steel, GX0, GX0 + 0.08, gy0, gy1 + 0.08, gz0 - 0.08, gz0); box(M.steel, GX0, GX0 + 0.08, gy0, gy1 + 0.08, gz1, gz1 + 0.08); box(M.steel, GX0, GX0 + 0.08, gy1, gy1 + 0.08, gz0 - 0.08, gz1 + 0.08);
    box(M.steel, gx - 0.02, gx + 0.02, gy0, gy1, gz0, gz0 + 0.04); box(M.steel, gx - 0.02, gx + 0.02, gy0, gy1, gz1 - 0.04, gz1);
    { // g32 #4: the steel mesh door LEAF standing open from the left wall (08: 110 px wide)
      const lg = new THREE.Group(), LW = 0.92, ly0 = yAt(gz0) + 0.05, LH = gy1 - ly0; lg.position.set(X(GX0 + 0.1), ly0, gz0); lg.rotation.y = sx * 1.45;   /* g34 #3: opened toward the camera */ grp.add(lg);
      for (const [w, h, x, y, z] of [[0.04, LH, 0, LH / 2, 0.02], [0.04, LH, 0, LH / 2, LW - 0.02], [0.04, 0.04, 0, LH - 0.02, LW / 2], [0.04, 0.04, 0, 0.02, LW / 2], [0.04, 0.04, 0, LH / 2, LW / 2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, z === LW / 2 ? LW : 0.05), M.rebar); m.position.set(x, y, z); lg.add(m); }
      const mp = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.06, LH - 0.06), M.mesh); mp.rotation.y = Math.PI / 2; mp.position.set(0, LH / 2, LW / 2); lg.add(mp); }
    box(M.steel, gx - 0.02, gx + 0.02, gy1 - 0.04, gy1, gz0, gz1); box(M.steel, gx - 0.02, gx + 0.02, gy0, gy0 + 0.04, gz0, gz1);
    box(M.mesh, gx - 0.003, gx + 0.003, gy0, gy1, gz0, gz1, 1.2); }
  // round light pools on the treads (OWNER1812_05: pools on the path)
  for (const z of [S0 + 2.2, S0 + 4.6, S1 - 0.6]) { const d = new THREE.CircleGeometry(0.4, 24); d.rotateX(-Math.PI / 2); geoAt(M.floorPool, d, (SX0 + SX1) / 2, yAt(z) + 0.03, z); }
  // street lamp spill at the top (OWNER1812_08: a bare warm lamp high on the No. 71 side)
  geoAt(M.globe, new THREE.SphereGeometry(0.08, 10, 8), GX0 + 0.35, 3.4, 0.9);

  // =====================================================================================================================
  // 4. GARDEN at the foot of the stair, z S1..CZ1, x GX0..GX1, floor FLOOR (OWNER1812_09/10): granite cobbles, a dense
  //    twig ceiling, the black porous lava end wall with the backlit square arch badge "ON THE ROCKS / EST. 2021",
  //    the white rough-stone wall on the left (Drinkery / bar side), a dark wall with a long bench on the right,
  //    black leather armchairs + small round tables (otrProps), monstera / fern / papyrus with uplights.
  // =====================================================================================================================
  box(M.cobble, GX0, GX1, FLOOR - 0.3, FLOOR, S1, CZ1, 1.6);
  box(M.whiteStone, GX1 - 0.14, GX1, FLOOR, FLOOR + 3.1, DZ1, CZ1, 1.1);                                  // white rough-stone wall (10, left)
  box(M.wallBlack, GX1 - 0.14, GX1, DZ1 - 0.05, FLOOR + 3.1, DZ0, DZ1);                                   // lintel over the bar door
  box(M.foamOut, GX0, GX0 + 0.02, FLOOR, FLOOR + 3.1, S1, CZ1, 0.6);                                     // dark wall right (10)
  box(M.lava, GX0, GX1, FLOOR, FLOOR + 3.4, CZ1 - 0.12, CZ1, 0.7);                                       // black porous lava end wall (09/10)
  const NX1 = GX1;                                                                                         // props: garden x GX0..NX1
  // arch badge, backlit: black square plate with a white halo around it (09/10), 0.78 m, centre FLOOR + 2.15
  const plaque2 = logoPanel(0.78, 0.78, (g, W, H) => drawArchBadge(g, W, H), { glow: 1.0 });
  addMesh(plaque2, SGX, FLOOR + 2.15, CZ1 - 0.16, faceStreet);
  box(M.steel, SGX - 0.38, SGX + 0.38, FLOOR + 1.77, FLOOR + 2.53, CZ1 - 0.15, CZ1 - 0.12);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), M.wash); addMesh(halo, SGX, FLOOR + 2.15, CZ1 - 0.125, faceStreet); halo.renderOrder = 2;

  // twig ceiling (09/10): 2,600 sticks in one draw call over the whole garden, under a dark deck with plants on top
  { const n = 4200, sg = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(sg, M.twig, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { const x = GX0 + 0.05 + rp() * (GX1 - GX0 - 0.1), z = S1 + 0.2 + rp() * (CZ1 - S1 - 0.3), y = FLOOR + 2.85 + rp() * 0.45, l = 0.2 + rp() * 0.45, t = 0.008 + rp() * 0.009;
      e.set((rp() - 0.5) * 0.5, rp() * Math.PI, (rp() - 0.5) * 0.3); q.setFromEuler(e); m4.compose(new THREE.Vector3(X(x), y, z), q, new THREE.Vector3(t, t, l)); im.setMatrixAt(i, m4); }
    grp.add(im); }
  for (const z of [S1 + 0.25, CZ1 - 0.2]) box(M.steel, GX0, GX1, FLOOR + 2.92, FLOOR + 2.95, z - 0.02, z + 0.02);
  box(M.foamOut, GX0, GX1, FLOOR + 3.3, FLOOR + 3.4, S1 + 0.1, CZ1 - 0.1);                               // dark deck above (09 top)
  // plants: papyrus + fern left of the sign, fern + monstera right, uplit (09/10)
  for (const [x, z, h] of [[GX0 + 0.4, CZ1 - 0.5, 1.3], [GX1 - 0.5, CZ1 - 0.45, 1.4], [GX0 + 0.35, S1 + 0.6, 1.0]]) {
    broadPlant(B, [M.leafLit, M.plantDark], X(x), FLOOR, z, h, rp, { n: 10, fit: fitAll(GX0, GX1, S1, CZ1 - 0.13) });
    geoAt(M.uplight, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), x + 0.15, FLOOR + 0.02, z - 0.25); }

  // =====================================================================================================================
  // 5. THE BAR (basement under Drinkery): x IX0..IX1, z IZ0..IZ1, floor FLOOR, ceiling CEIL.  PLAN v3 (18/12) from the
  //    15 OWNER1812 photos (precedence), then tklens61 2025, then dlr 2022. Plan table + photo per item: REBUILD_REPORT.md.
  //    Door from the foot of the stair in the alley wall (x IX0, z DZ0..DZ1).
  //    FRONT (bar) zone z IZ0..~4: front wall left->right = smooth black wall (speaker, gold OR plaque) | lava column |
  //      BACK BAR 2.8 m (2 tiers of glass blocks with glass shelves, lit lava strip with polaroids, steel station) |
  //      lava column | lava wall with the square lit sign "ON THE ROCKS / MODERN COCKTAIL BAR"; straight counter 5.3 m
  //      (oak top, brushed steel front), tall black leather chairs; black steel GRID ceiling of frosted glass, a ring light
  //      per cell, over the whole bar; framed window with rocks on the alley-side end wall (01/03/04/12)
  //    ROOM 2 (uphill middle): thick lava wall with a rough see-through opening + disco balls on its sill toward the main
  //      room (02/03/07/15); inside dark grey walls, blue/violet glass-block panel + gold-leaf painting on the far wall,
  //      square tables with black chairs (13/15); signature board on the lava wall's outer face (14)
  //    REAR: white sculpted-plaster stair (decorative, up to Drinkery) with a black block with a round birch-log niche
  //      under it and the black leather sofa with dice cushions (14); DINING room behind a lava partition: black wall,
  //      large abstract painting, long black leather banquette, square oak high tables with grey felt insets (11)
  // =====================================================================================================================
  box(M.floorDark, IX0, IX1, FLOOR - 0.3, FLOOR, BZ, IZ1 + 0.2, 1.5);
  box(M.floorWood, IX0, IX0 + 5.7, FLOOR, FLOOR + 0.008, IZ0 + 1.85, IZ0 + 3.9, 1.2);                    // wood floor in front of the bar (01)
  box(M.concrete, IX0, IX1, CEIL - 0.05, CEIL, BZ, IZ1 + 0.25, 0.8);
  box(M.lava, IX0, RX1, FLOOR, CEIL, BZ - 0.25, BZ, 0.6); box(M.lava, RX1, IX1, FLOOR, CEIL, IZ0 - 0.25, IZ0, 0.6); box(M.lava, RX1, IX1 - 0.3, FLOOR, CEIL, BZ, IZ0, 0.6);   /* g49: recess side wall */                                             // front wall core
  // PLAN v4 (18/12, OWNER1812_02/03/15): the disco-ball window sits in a thick lava wall ACROSS THE UPHILL END OF THE BAR
  //   ZONE (x KW0..KW1, z IZ0..KZ1) and looks -x straight down the counter; ROOM 2 (blue glass blocks + gold art, low oak
  //   tables) is behind it, x KW1..KR. The bar front wall runs the full lot width in 01 (back bar, 1.6 m lava, sign, 0.9 m
  //   lava, speaker), so room 2 reaches past the old OSM lot line (INFERRED); after the 18/12 shift it lies under the 11.70 m DRINKERY.
  const R2DY = 0.5, KW0 = IX1 - 0.3, KW1 = IX1 + 0.2, KR = KW1 + 2.5, KZ1 = 3.4, KWZ0 = IZ0 + 0.75, KWZ1 = KWZ0 + 1.4, KWY0 = FLOOR + 0.79,   /* g51 #1: sill -0.06 (15 ball bottoms 700-745) */ KWY1 = FLOOR + 2.38, KDZ0 = KZ1 - 0.75, KDZ1 = KZ1;
  box(M.lava, IX1, IX1 + 0.2, FLOOR, CEIL, KZ1, IZ1 + 0.25, 0.6);                                      // uphill wall (behind the bar zone: the ball wall)
  { const NZ0 = KWZ0 - 0.72, NZ1 = KWZ0 - 0.12, NY0 = FLOOR + R2DY + 0.55, NY1 = FLOOR + 2.0, ND = KW1 - 0.3;   /* g29 #4: 0.3 m recessed lava niche right of the window (02) */ box(M.lava, KW0, ND, FLOOR, CEIL, IZ0 - 0.25, NZ1, 0.6); box(M.lava, KW0, ND, FLOOR, KWY0, NZ1, KWZ0, 0.6); box(M.lava, ND, KW1, FLOOR, CEIL, IZ0 - 0.25, NZ0, 0.6);   /* g32 #8: jambs + head 0.3 m thick (03: no tunnel), deep sill stays */ box(M.lava, ND, KW1, FLOOR, CEIL, NZ1, KWZ0, 0.6); box(M.lava, ND, KW1, FLOOR, NY0, NZ0, NZ1, 0.6); box(M.lava, ND, KW1, NY1, CEIL, NZ0, NZ1, 0.6); /* g43 #3: niche candle removed */ } box(M.lava, KW0, KW1, FLOOR, KWY0, KWZ0, KWZ1, 0.6); box(M.lava, KW1 - 0.15, KW1, KWY1, CEIL, KWZ0, KWZ1, 0.6);
  box(M.lava, KW1 - 0.15, KW1, FLOOR, CEIL, KWZ1, KDZ0, 0.6); box(M.lava, KW0, KW1 - 0.15, FLOOR, KWY0, KWZ1, KDZ0, 0.6); box(M.lava, KW1 - 0.3, KW1, FLOOR + 2.1, CEIL, KDZ0, KDZ1, 0.6);
  box(M.lava, KW0 - 0.45, KW0, FLOOR, CEIL, IZ0, KWZ0 - 0.12, 0.6); /* g32 #10: -z jamb filler removed (15 left cheek back to x ~100) */   /* g28 #3 / g29 #4: -z end of the window is a 0.3 m RECESSED lava niche from room 2 */   /* g26 #4: no overlap - left pillar -0.8 col */   // g23 02: lava niche return on the bar side of the window's -z jamb   // pier + doorway into room 2 (INFERRED)
  // room 2 shell: lava front wall (02 right), grey far wall (15), grey +z wall, dark floor, ceiling
  box(M.floorDark, KW0, KW1, FLOOR - 0.3, FLOOR, IZ0 - 0.25, KZ1 + 0.3, 1.5); box(M.floorDark, KW1, KR, FLOOR - 0.3, FLOOR + R2DY, IZ0 - 0.25, KZ1 + 0.3, 1.5); box(M.floorDark, KW1 - 0.3, KW1, FLOOR, FLOOR + R2DY / 2, KDZ0, KDZ1, 1.5);   /* g29 #2: room 2 two steps up - tables show over the balls (15), seated eye in 02/13 */ box(M.concrete, KW1, KR + 0.25, CEIL + 0.2, CEIL + 0.25, IZ0 - 0.25, KZ1 + 0.3, 0.8);
  { // g23 15 (STRUCTURAL): white plastered barrel vault along x, springing at CEIL - 0.35, crown CEIL + 0.2
    const vr = (KZ1 - IZ0) / 2, vg = new THREE.CylinderGeometry(vr, vr, KR - KW1, 28, 1, true, 0, Math.PI); vg.rotateZ(Math.PI / 2); vg.scale(1, 0.55 / vr, 1);
    M.vault = M.whitePlaster.clone(); M.vault.side = THREE.DoubleSide; M.vault.color.setHex(0x7a7a7a);   /* g32 #10: GREY vault */
    addMesh(new THREE.Mesh(vg, M.vault), (KW1 + KR) / 2, CEIL - 0.35, (IZ0 + KZ1) / 2, 0);
    box(M.wallGrey2, KR - 0.03, KR, CEIL - 0.35, CEIL + 0.2, IZ0, KZ1); box(M.lava, KW1, KW1 + 0.03, CEIL - 0.35, CEIL + 0.2, IZ0, KZ1, 0.6); }   // g32 #7: lava up to the vault on the window wall (02)
  box(M.lava, KW1, KR + 0.25, FLOOR, CEIL, IZ0 - 0.3, IZ0, 0.6); box(M.lava, KR, KR + 0.25, FLOOR, CEIL, IZ0, KZ1 + 0.3, 0.6); box(M.lava, KW1, KR, FLOOR, CEIL, KZ1, KZ1 + 0.3, 0.6);
  box(M.wallGrey2, KR - 0.02, KR, FLOOR, CEIL, IZ0, KZ1); box(M.wallGrey2, KW1, KR, FLOOR, CEIL, KZ1 - 0.02, KZ1);
  box(M.wallBlack, IX0, IX1, FLOOR, CEIL, IZ1, IZ1 + 0.25, 0.6);                                       // rear wall
  // alley-side wall with the door from the foot of the stair
  box(M.wallBlack, IX0 - 0.25, IX0, FLOOR, CEIL, BZ, DZ0); box(M.wallBlack, IX0 - 0.25, IX0, FLOOR, CEIL, DZ1, IZ1 + 0.25); box(M.wallBlack, IX0 - 0.25, IX0, FLOOR + 2.15, CEIL, DZ0, DZ1);
  box(M.woodDark, GX1 - 0.2, GX1 + 0.17, FLOOR + 2.1, FLOOR + 2.18, DZ0 - 0.06, DZ1 + 0.06);
  { const leafG = new THREE.BoxGeometry(0.05, 2.08, 0.95); leafG.translate(0, 0, 0.475); leafG.rotateY(0.06 * sx);   /* s2 gate g20 #6: door shut (the open leaf was extra in 14) */ leafG.translate(X(IX0 + 0.02), FLOOR + 1.04, DZ0 + 0.02); B.geo(M.woodDark, leafG); }
  // ---- FRONT WALL / BACK BAR
  const BX0 = IX0 + 0.35, BX1 = IX0 + 5.65, BKZ1 = BZ + 0.62, CTZ0 = IZ0 + 1.25, CTZ1 = CTZ0 + 0.62;   /* g46 #1: g34 #4 undone (02+03 put the counter here) */   // counter 5.3 m
  const BB0 = IX0 + 1.75, BB1 = BB0 + 1.75;   /* g32 #5: right end -0.9 col (01) */   // g29 #3: 12 +1.2 col   // g28 #2: left end 0.4 m right   // g26 #2: 12 left -1.1 / right -0.9 col   // g23 01: back bar +1.8 col (2.5 m, extended to the left)   // back bar 2.0 m: 10 glass blocks of 0.2 per row (OWNER1812_01/12)
  box(M.wallBlack, IX0, BB0 - 0.35, FLOOR, CEIL, BZ, BZ + 0.03);                                     // smooth black wall, left (03)
  for (const x of [BB0 - 0.35, BB1]) box(M.lava, x, x + 0.35, FLOOR, CEIL, BZ, BZ + 0.42, 0.6);       // lava columns either side (12)
  box(M.lava, BB1 + 0.35, RX1, FLOOR, CEIL, BZ, BZ + 0.12, 0.6);                                     // lava wall, right (01)
  box(M.steelInox, IX0, BB1 + 0.9, FLOOR, FLOOR + 0.92, BZ, BKZ1, 0.6);                              // steel station along the whole bar
  box(M.rockStrip, BB0, BB1, FLOOR + 0.95, FLOOR + 1.3, BZ + 0.02, BZ + 0.1, 0.6);                   // lit lava/rubble strip (04), polaroids = props
  const gbU = 1 / 0.4;                                                                                   // glass blocks 0.2 m (2 per texture tile)
  // tiers 1-3: drawn 0.2 m glass-block planes (r2: box UVs stretched one tile = a flat white panel in 01/12)
  { const gtex = canvasTex(8 * 40, 1 * 40, (g, W, H) => { g.fillStyle = '#6e6a62'; g.fillRect(0, 0, W, H);   // g45 #4: 9 blocks of ~0.19 m, one row per tier
      for (let i = 0; i < 8; i++) for (let j = 0; j < 1; j++) { const x = i * 40, y = j * 40, gr = g.createRadialGradient(x + 20, y + 20, 2, x + 20, y + 20, 24); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.6, '#e9e2d4'); gr.addColorStop(1, '#a9a296'); g.fillStyle = '#8a8680'; g.fillRect(x + 2, y + 2, 36, 36); g.fillStyle = 'rgba(200,198,192,0.35)'; g.fillRect(x + 6, y + 6, 28, 28);   /* g43 #4: plain grey glass blocks */
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 20, y + 20, 12, 0, Math.PI * 2); g.stroke(); } });   /* g32 #6: ROUND glass blocks (12) */
    M.gbWarm = new THREE.MeshStandardMaterial({ map: gtex, emissive: 0xffffff, emissiveMap: gtex, emissiveIntensity: 0, roughness: 0.3 });
    for (const yc of [FLOOR + 2.06, FLOOR + 2.45]) addMesh(new THREE.Mesh(new THREE.PlaneGeometry(BB1 - BB0, (BB1 - BB0) / 8), M.gbWarm), (BB0 + BB1) / 2, yc, BZ + 0.045, faceIn); }   /* g46 #3: 8 square blocks; row 1 BEHIND the top bottles */
  // (tier 3 drawn above)
  // (tier 2 drawn above)
  const shelfY = [FLOOR + 1.32, FLOOR + 2.2];   // g26 #2: 2 bottle tiers, the square glass-block row between them (1.76-2.16) carries no bottles
  box(M.shelfGlass, BB0, BB1, FLOOR + 1.745, FLOOR + 1.76, BZ + 0.06, BZ + 0.2);
  for (const y of shelfY) box(M.shelfGlass, BB0, BB1, y - 0.015, y, BZ + 0.06, BZ + 0.32);            // glass shelves
  box(M.steel, BB0, BB1, FLOOR + 2.62, FLOOR + 2.66, BZ + 0.02, BZ + 0.34);
  // square lit sign on the lava wall right of the back bar: stacked OR mark + ON / THE / ROCKS + rule + MODERN COCKTAIL BAR (01)
  const SNX = BB1 + 2.3;   /* g32 #5: +0.9 col (BB1 moved -0.4) */   // g28 #1: +0.83 col
  const wm2 = logoPanel(0.8, 1.09,   /* g32 #5: bigger */   /* g29: sized for the further 01 camera */   /* g20b #6 */ (g, W, H) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, W, H); const ink = '#f3efe6'; g.strokeStyle = '#d8d4cc'; g.lineWidth = W * 0.012; g.strokeRect(W * 0.02, H * 0.02, W * 0.96, H * 0.96);   /* g23 01: black board, light border */
    const mw = drawOrMark(g, W * 0.08, H * 0.24, H * 0.26, ink); g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `500 ${H * 0.1}px ${OTR_FONT}`;
    const tx = W * 0.08 + mw + W * 0.03; g.fillText('ON', tx, H * 0.32); g.fillText('THE', tx, H * 0.41); g.fillText('ROCKS', tx, H * 0.5);
    g.fillRect(W * 0.08, H * 0.56, W * 0.84, H * 0.012); g.font = `700 ${H * 0.05}px Georgia, serif`; g.textAlign = 'center'; g.fillText('MODERN COCKTAIL BAR', W * 0.5, H * 0.66); }, { glow: 0.9 });
  addMesh(wm2, SNX, FLOOR + 2.35, BZ + 0.13, faceIn);   // g23 01: top FLOOR + 2.7
  const LSX0 = IX0 + 0.42, LSX1 = IX0 + 0.82;   // g46 #3: lit bottle shelf + lamp on the front wall left of the back bar (12 x 100-160, 01 left edge)
  { const z0 = BZ + 0.03, z1 = BZ + 0.26;
    M.shelfBack = M.shelfBack || new THREE.MeshStandardMaterial({ color: 0x8a7a62, emissive: 0xffd9a8, emissiveIntensity: 0.5, roughness: 0.6 });
    box(M.shelfBack, LSX0, LSX1, FLOOR + 1.0, FLOOR + 2.45, z0, z0 + 0.01); box(M.timber, LSX0 - 0.03, LSX0, FLOOR + 1.0, FLOOR + 2.45, z0, z1); box(M.timber, LSX1, LSX1 + 0.03, FLOOR + 1.0, FLOOR + 2.45, z0, z1);
    const bm = [M.bottleA || (M.bottleA = new THREE.MeshStandardMaterial({ color: 0x5a3a1a, roughness: 0.25, metalness: 0.1 })), M.bottleB || (M.bottleB = new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 0.25 })), M.bottleC || (M.bottleC = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.25 }))];
    for (let i = 0; i < 5; i++) { const y = FLOOR + 1.0 + i * 0.29; box(M.shelfGlass, LSX0, LSX1, y, y + 0.015, z0, z1);
      for (let j = 0; j < 4; j++) { const h = 0.17 + rp() * 0.07, bx = LSX0 + 0.06 + j * 0.095, b = new THREE.CylinderGeometry(0.028, 0.03, h, 8); b.translate(0, h / 2, 0); geoAt(bm[(i + j) % 3], b, bx, y + 0.015, z0 + 0.13);
        const nk = new THREE.CylinderGeometry(0.01, 0.012, 0.06, 6); nk.translate(0, h + 0.03, 0); geoAt(bm[(i + j) % 3], nk, bx, y + 0.015, z0 + 0.13); } }
    geoAt(M.steel, new THREE.CylinderGeometry(0.06, 0.1, 0.12, 12, 1, true), (LSX0 + LSX1) / 2, FLOOR + 2.62, z0 + 0.3); }   // (g49: z0 = BZ)
  // small gold plaque on the black wall: stacked OR mark (03: at ~2 m left of the back bar)
  const plate = logoPanel(0.22, 0.3, (g, W, H) => { g.fillStyle = '#0c0b0a'; g.fillRect(0, 0, W, H); drawOrMark(g, W * 0.18, H * 0.25, H * 0.5, '#d9b45a'); }, { glow: 0.35 });
  void plate;   // g23 12: the extra gold OR plaque removed
  { // g23 12: lit glass-block column on the front wall left of the back bar (12 left)
    const ct = canvasTex(2 * 40, 8 * 40, (g, W, H) => { g.fillStyle = '#6e6a62'; g.fillRect(0, 0, W, H); for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) { const x = i * 40, y = j * 40, gr = g.createRadialGradient(x + 20, y + 20, 2, x + 20, y + 20, 24); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.6, '#e9e2d4'); gr.addColorStop(1, '#a9a296'); g.fillStyle = gr; g.fillRect(x + 2, y + 2, 36, 36); } });
    M.gbCol = new THREE.MeshStandardMaterial({ map: ct, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: 0, roughness: 0.3 });
    void ct; }   // g39 #3: white glass column removed (12 left = lava column + lit shelf)
  // monitor speaker hung high in the alley-side corner, blue face (02/03)
  { const sp = new THREE.Group(); M.spkBox = M.spkBox || new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5 }); M.spkCone = M.spkCone || new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.18 }); M.spkRim = M.spkRim || new THREE.MeshStandardMaterial({ color: 0x1a3a1a, emissive: 0x39ff5a, emissiveIntensity: 0.8 });
    sp.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.3), M.spkBox)); sp.scale.set(3.2, 1.6, 1.6);   /* g51 #6: KRK-style, 2x wider */   /* g23 02: half size, lower */
    const fc = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.46), M.spkBox); fc.position.z = 0.151; sp.add(fc); void M.speakerFace;
    for (const [cy2, r2] of [[-0.07, 0.12], [0.14, 0.05]]) { const rim = new THREE.Mesh(new THREE.RingGeometry(r2, r2 + 0.012, 28), M.spkRim); rim.scale.set(0.5, 1, 1); rim.position.set(0, cy2, 0.153); sp.add(rim); const cn = new THREE.Mesh(new THREE.CircleGeometry(r2, 28), M.spkCone); cn.scale.set(0.5, 1, 1); cn.position.set(0, cy2, 0.152); sp.add(cn); }
    sp.position.set(X(IX0 + 0.4), CEIL - 0.5, IZ0 + 1.1);   /* g32 #8: 03 speaker left + higher */ sp.rotation.set(0.2, (sx > 0 ? 1 : -1) * 0.9, 0); grp.add(sp);
    const sp2 = sp.clone(); sp2.position.set(X(IX0 + 5.6), CEIL - 0.5, BZ + 1.7); sp2.rotation.set(0.2, (sx > 0 ? -1 : 1) * 0.5 + Math.PI * 0, 0); grp.add(sp2); }   // g36 #3: 2nd monitor speaker at the right edge of 01
  // framed window with rocks behind it on the alley-side end wall at the counter end (02/03)
  { // g39 #2: mirror on a canted side panel at the end-wall corner (trapezoid in 03, near-frontal in 02)
    M.gilt = new THREE.MeshStandardMaterial({ color: 0x9a7a44, roughness: 0.5, metalness: 0.6 });
    const mg = new THREE.Group(), MW = 1.15, MH = 1.15, F = 0.09; mg.position.set(X(IX0 + 0.55), FLOOR + 1.15 + MH / 2, 3.95); mg.rotation.y = sx > 0 ? 2.18 : -2.18; grp.add(mg);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); mg.add(o); };
    add(new THREE.BoxGeometry(MW + 0.5, MH + 0.6, 0.3), M.lava, 0, 0, -0.17); add(new THREE.BoxGeometry(MW + 2 * F, F, 0.06), M.gilt, 0, MH / 2 + F / 2, 0); add(new THREE.BoxGeometry(MW + 2 * F, F, 0.06), M.gilt, 0, -MH / 2 - F / 2, 0);
    add(new THREE.BoxGeometry(F, MH, 0.06), M.gilt, -MW / 2 - F / 2, 0, 0); add(new THREE.BoxGeometry(F, MH, 0.06), M.gilt, MW / 2 + F / 2, 0, 0); add(new THREE.PlaneGeometry(MW, MH), M.wallGrey, 0, 0, -0.01);
    for (let k = 0; k < 7; k++) { const rg = new THREE.DodecahedronGeometry(0.09 + rp() * 0.05, 0); add(rg, M.limestone, -MW / 2 + 0.12 + k * 0.15, -MH / 2 + 0.1, 0.0); } }
  if (false) { const oz0 = IZ0 + 2.25, oz1 = IZ0 + 3.4, oy0 = FLOOR + 1.15, oy1 = FLOOR + 2.3, fr = 0.09;   /* g32 #8: mirror further left (03) */
    M.gilt = new THREE.MeshStandardMaterial({ color: 0x9a7a44, roughness: 0.5, metalness: 0.6 });   // g23 02: weathered wood/gilt mirror frame with stones inside
    box(M.gilt, IX0, IX0 + 0.08, oy0 - fr, oy0, oz0 - fr, oz1 + fr); box(M.gilt, IX0, IX0 + 0.08, oy1, oy1 + fr, oz0 - fr, oz1 + fr);
    box(M.gilt, IX0, IX0 + 0.08, oy0, oy1, oz0 - fr, oz0); box(M.gilt, IX0, IX0 + 0.08, oy0, oy1, oz1, oz1 + fr);
    box(M.wallGrey, IX0 - 0.24, IX0 - 0.22, oy0, oy1, oz0, oz1);
    for (let k = 0; k < 7; k++) rockAt(B, M.limestone, X(IX0 - 0.12), oy0, oz0 + 0.12 + k * 0.15, 0.09 + rp() * 0.05, rp, { detail: 0 });
    box(M.glass, IX0 + 0.02, IX0 + 0.025, oy0, oy1, oz0, oz1); }
  // ---- COUNTER: oak top, brushed steel front, foot rail, steel well (01/12)
  box(M.wallBlack, BX0, BX1, FLOOR, FLOOR + 1.04, CTZ0, CTZ1 - 0.03, 1);
  box(M.brushed, BX0, BX1, FLOOR + 0.08, FLOOR + 1.04, CTZ1 - 0.03, CTZ1, 1.5);
  box(M.oak, BX0 - 0.05, BX1 + 0.05, FLOOR + 1.04, FLOOR + 1.1, CTZ0, CTZ1 + 0.2, 1.5);
  box(M.steelInox, BX0, BX1, FLOOR + 0.94, FLOOR + 1.045, CTZ0 - 0.02, CTZ0 + 0.35);
  { const rail = new THREE.CylinderGeometry(0.022, 0.022, BX1 - BX0, 8); rail.rotateZ(Math.PI / 2); geoAt(M.steelInox, rail, (BX0 + BX1) / 2, FLOOR + 0.2, CTZ1 + 0.16); }
  for (let x = BX0 + 0.5; x < BX1 - 0.2; x += 0.9) { const d = new THREE.CircleGeometry(0.13, 20); d.rotateX(-Math.PI / 2); geoAt(M.pool, d, x, FLOOR + 1.103, CTZ1 - 0.04); }
  // ---- GRID CEILING: black steel grid of frosted glass panels, a ring light in every cell, over the whole bar (01/04/12)
  // r6 (g29/30 01-12 conflict, solved in 3D): the ref canopy corners of 01 AND 12, back-projected onto the grid plane, agree on a
  // footprint z 1.1..3.75 (it stops ~0.8 m short of the back-bar wall) whose uphill edge runs x 2.6 -> 1.55 (both views): built as a
  // parallelogram, x(z) = x(GZ_0) + GK * (z - GZ_0). Far edge parallel to the bar (12).
  const GX_0 = -1.05, GX_1 = 1.75, GZ_0 = BZ + 0.8, GZ_1 = BZ + 3.45,   /* g49: grid moves with the back bar */ GK = -0.35, NCX = 5, NCZ = 5,   /* g34 #4: smaller panels, slanted right edge (01 reprojection) */ GYB = FLOOR + 2.58;
  { const glow = canvasTex(128, 128, (g, W, H) => { const gr = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W * 0.7); gr.addColorStop(0, '#cdbd9e'); gr.addColorStop(0.5, '#8c7f6a'); gr.addColorStop(1, '#4a4238');   /* g32 #6: warm frosted, dimmer */ g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(40,34,26,0.55)'; g.lineWidth = 2; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(k * W / 4, 0); g.lineTo(k * W / 4, H); g.moveTo(0, k * H / 4); g.lineTo(W, k * H / 4); g.stroke(); }   /* g34 #4: pressed-glass tiles, not flat beige */ });
    M.gridPanel = new THREE.MeshStandardMaterial({ map: glow, color: 0x8a8a88, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0, roughness: 0.6, metalness: 0.1 }); M.gridPanel.color.setHex(0x4e4a44); M.gridPanel.transparent = true; M.gridPanel.opacity = 0.72;   /* g43 #4: smoked dark glass */   // s2 (gate g20 #1): bright frosted tiles, thin silver ring rims (not neon)
    const cw = (GX_1 - GX_0) / NCX, cd = (GZ_1 - GZ_0) / NCZ, kk = GK * sx, xs = (z) => GK * (z - GZ_0);
    const shear = (g) => g.applyMatrix4(new THREE.Matrix4().makeShear(0, kk, 0, 0, 0, 0));   // x' = x + kk * z (mirrored local)
    for (let i = 0; i < NCX; i++) for (let j = 0; j < NCZ; j++) { const cz = GZ_0 + (j + 0.5) * cd, cx = GX_0 + (i + 0.5) * cw + xs(cz);
      const p = new THREE.PlaneGeometry(cw - 0.012, cd - 0.012); p.rotateX(Math.PI / 2); shear(p); geoAt(M.gridPanel, p, cx, GYB + 0.012, cz);   /* g32 #6: panes sit ON the thin bars */
      const rg = new THREE.TorusGeometry(Math.min(cw, cd) * 0.3, 0.003, 6, 32); rg.rotateX(Math.PI / 2); geoAt(M.ringFaint || (M.ringFaint = new THREE.MeshBasicMaterial({ color: 0x8a847a })), rg, cx, GYB + 0.004, cz); }
    const zc = (GZ_0 + GZ_1) / 2, rail = (m, w, y0, y1, x) => { const g = new THREE.BoxGeometry(w, y1 - y0, GZ_1 - GZ_0); shear(g); geoAt(m, g, x + xs(zc), (y0 + y1) / 2, zc); };
    for (let i = 0; i <= NCX; i++) rail(M.steel, 0.022, GYB - 0.03, GYB + 0.015, GX_0 + i * cw);   // g32 #6: bars 8-10 px (were 25)
    for (let j = 0; j <= NCZ; j++) { const z = GZ_0 + j * cd; box(M.steel, GX_0 + xs(z), GX_1 + xs(z), GYB - 0.03, GYB + 0.015, z - 0.011, z + 0.011); }
    box(M.steel, GX_0 + xs(GZ_1), GX_1 + xs(GZ_1), GYB + 0.05, CEIL, GZ_1, GZ_1 + 0.04); box(M.steel, GX_0, GX_1, GYB + 0.05, CEIL, GZ_0 - 0.04, GZ_0);   // black plenum front / back
    rail(M.steel, 0.04, GYB + 0.05, CEIL, GX_0 - 0.02); rail(M.steel, 0.04, GYB + 0.05, CEIL, GX_1 + 0.02);                            // plenum sides (sheared)
    box(M.lava, GX_1 + xs(GZ_1) + 0.04, KW0, CEIL - 0.08, CEIL, BZ, GZ_1 + 0.3, 0.6);   // g26 #1: black lava ceiling past the grid
  for (let k = 0; k < 3; k++) { const x = GX_0 + xs(GZ_1) + (k + 0.5) * (GX_1 - GX_0) / 3; const rg = new THREE.TorusGeometry(0.11, 0.012, 6, 24); geoAt(M.ring, rg, x, (GYB + CEIL) / 2 + 0.03, GZ_1 + 0.05); } }   // 3 round lights on the fascia (04/12)
  // ---- ROOM 2 (x R2X0..IX1, z R2Z0..R2Z1) behind the thick lava wall with the rough opening
  const R2W = IX0 + 4.45, R2X0 = R2W + 0.6, R2Z0 = 3.7, R2Z1 = 7.4, OZ0 = 4.45, OZ1 = 5.6,   /* s2: opening 1.15 m wide (07: 340 x 450 px at ~2 m; gate g20 #3) */ OY0 = FLOOR + 0.85, OY1 = FLOOR + 2.05, RDX0 = IX1 - 1.15, RDX1 = IX1 - 0.25;
    const RWT = R2X0 - 0.12;   // g32 #8: thin reveal (<= 60 px in 07): wall 0.24 m around the opening, the sill stays deep for the candle
  box(M.lava, RWT, R2X0, FLOOR, CEIL, R2Z0 - 0.3, OZ0, 0.6); box(M.lava, RWT, R2X0, FLOOR, CEIL, OZ1, R2Z1 + 0.4, 0.6); box(M.lava, R2W, RWT, FLOOR, CEIL, R2Z0 - 0.3, OZ0 - 0.6, 0.6); box(M.lava, R2W, RWT, FLOOR, CEIL, OZ1 + 0.6, R2Z1 + 0.4, 0.6);
  box(M.lava, R2W, R2X0, FLOOR, OY0, OZ0 - 0.6, OZ1 + 0.6, 0.6); box(M.lava, RWT, R2X0, OY1, CEIL, OZ0, OZ1, 0.6); box(M.lava, R2W, RWT, CEIL - 0.25, CEIL, OZ0 - 0.6, OZ1 + 0.6, 0.6);
  // g32 #8: lumps on the 07 opening removed (read as a crumpled blob)
  box(M.lava, R2X0, RDX0, FLOOR, CEIL, R2Z0 - 0.3, R2Z0, 0.6); box(M.lava, RDX1, IX1, FLOOR, CEIL, R2Z0 - 0.3, R2Z0, 0.6); box(M.lava, RDX0, RDX1, FLOOR + 2.1, CEIL, R2Z0 - 0.3, R2Z0, 0.6); box(M.lava, R2W, IX1, FLOOR, CEIL, R2Z1, R2Z1 + 0.4, 0.6);   // doorway in the front wall past the counter end (INFERRED)
  // doorway into room 2 from the bar side, at the uphill end of its front wall (INFERRED)
  { const a = new THREE.Box3(); a; }
  box(M.wallGrey2, R2X0, RDX0, FLOOR, CEIL, R2Z0, R2Z0 + 0.02); box(M.wallGrey2, R2X0, IX1, FLOOR, CEIL, R2Z1 - 0.02, R2Z1); box(M.wallGrey2, IX1 - 0.02, IX1, FLOOR, CEIL, R2Z0, R2Z1);
  box(M.wallGrey2, R2X0, R2X0 + 0.02, FLOOR, OY0, OZ0, OZ1); box(M.wallGrey2, R2X0, R2X0 + 0.02, FLOOR, CEIL, R2Z0, OZ0); box(M.wallGrey2, R2X0, R2X0 + 0.02, FLOOR, CEIL, OZ1, R2Z1);
  // PLAN v4: the OZ opening (07) looks into the dining behind it: NO disco balls on its sill (07 = tables, people, grey wall)
  // disco balls on the sill of the BALL WINDOW at the uphill end of the bar (02/03/15): 5 mirror-mosaic balls, mixed sizes
  { // g26 #7: real mirror - faceted sphere + an env map of the lit room (sharp reflections, not a blurry checker)
    const ev = document.createElement('canvas'); ev.width = 512; ev.height = 256; const g = ev.getContext('2d'), r = R(555);
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#4a4642'); gr.addColorStop(0.45, '#8a8076'); gr.addColorStop(0.55, '#5e554c'); gr.addColorStop(1, '#24211e'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i++) { const x = r() * 512, y = 20 + r() * 150, s = 2 + r() * 9, w = r(); g.fillStyle = w < 0.6 ? '#fff4dc' : w < 0.85 ? '#ffc27a' : '#9fb8ff'; g.beginPath(); g.ellipse(x, y, s, s * 0.7, 0, 0, 7); g.fill(); }
    g.fillStyle = '#f6efe2'; g.fillRect(150, 60, 140, 26); g.fillRect(330, 70, 60, 120);
    const et = new THREE.CanvasTexture(ev); et.mapping = THREE.EquirectangularReflectionMapping; et.colorSpace = THREE.SRGBColorSpace;
    Object.assign(M.mirrorBall, { envMap: et, envMapIntensity: 1.25, metalness: 1.0, roughness: 0.03, flatShading: true, map: null, emissiveMap: null, emissiveIntensity: 0 }); M.mirrorBall.color.setHex(0xe6e6e6); M.mirrorBall.needsUpdate = true; }
  for (let k = 0; k < 9; k++) { const z = KWZ0 + rp() * (KWZ1 - KWZ0), top = rp() < 0.5;   // rough lava lumps on the window edges (02)
    rockAt(B, M.lava, X(KW0 + 0.05 + rp() * 0.4), KWY0 - 0.06, z, 0.1 + rp() * 0.07, rp, { detail: 0, sx: 1.3, sy: 0.55, sz: 1.2 }); }
  for (const [dz, r, dx] of [[0.15, 0.215, 0.13], [0.44, 0.147, -0.03], [0.72, 0.193, 0.17], [0.88, 0.159, -0.03], [1.14, 0.25, 0.09]]   /* g45 #3/#5: row +z, B x0.7, C x1.6, E r 0.22 to the right, F removed */   /* g43 #3/#5: shorter row toward -z, biggest r 0.20, left ones bigger */   /* g39 #4: dia 185-235 px in 15, leftmost added */   /* g36 #4/#5: 6 balls, the biggest on the +z end */   /* g34 #9: 2 more on the left (15), middle ones smaller */   /* 02/15: balls 0.35-0.5 m dia */) geoAt(M.mirrorBall, new THREE.SphereGeometry(r, 64, 32), (KW0 + KW1) / 2 + dx, KWY0 + r, KWZ0 + dz);
  // room 2 far wall (x KR, facing -x): blue/violet-lit glass-block panel 6 x 10 + gold-leaf painting in a dark wood frame
  //   with a silver crackle liner (13/15). Looking +x through the ball window: glass blocks left (-z), painting right (15).
  const gb = 0.096, GBZ0 = KWZ0 - 0.4 + 0.56 + 0.52 - 0.47 - 6 * 0.144, GBY0 = FLOOR + 1.39,   /* g39 #6: blocks ~27 px in 13 */ GBN = 10, GBC = 9;   /* g49 #4: ref corners projected on the wall: bottom 1.40 (13) / 1.39 (15), top 2.31 (13) / 2.48 (15) -> 2.35; 13 blocks 45 px -> 0.096 m, 9 x 10, same 0.864 m width */   /* g45 #5: snug to the painting frame, 6 x 8, same size as the frame */   /* g43 #5: 0.18 m blocks, panel wider (toward -z) and taller */   /* g36 #5/#6: ~8 x 10 smaller blocks, top +0.2 */   /* g26 #5: lowered 0.25 m */   // g23 13/15: ~2/3 height, higher sill, top FLOOR+2.28   // 6 x 9 blocks of 0.14, top FLOOR+2.1 (13: top 0.3 m under the frame top; 15: 150 px vs frame 145 px)
  /* g43 #5: no dark frame */
  { // drawn glass-block grid (no photo): grey mortar, each block a pillow with a frosted ring, blue at -z fading to violet at +z (15)
    const tex = canvasTex(GBC * 48, GBN * 48, (g, W, H) => { g.fillStyle = '#1a1830'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < GBC; i++) for (let j = 0; j < GBN; j++) { const x = i * 48, y = j * 48, t = i / (GBC - 1);
        const c0 = `rgb(${70 + t * 120 | 0},${90 - t * 40 | 0},255)`, c1 = `rgb(${25 + t * 50 | 0},${30 + t * 5 | 0},${120 + t * 40 | 0})`;
        const gr = g.createRadialGradient(x + 24, y + 24, 3, x + 24, y + 24, 30); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x + 3, y + 3, 42, 42);
        g.strokeStyle = 'rgba(225,230,255,0.16)'; g.lineWidth = 1.5; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 6, y + 12 + k * 11); g.bezierCurveTo(x + 18, y + 6 + k * 11, x + 30, y + 18 + k * 11, x + 42, y + 12 + k * 11); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 3, y + 3, 42, 5); } });   // g23 15: real pressed-glass ripples, no painted circles
    M.gbPanel = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, roughness: 0.25 });
    addMesh(new THREE.Mesh(new THREE.PlaneGeometry(GBC * gb, GBN * gb), M.gbPanel), KR - 0.035, GBY0 + GBN * gb / 2, GBZ0 + GBC * gb / 2, faceSide(false)); }
  const AZ = KWZ0 - 0.4 + 0.56 + 0.52,   /* g43: painting kept where it was */   /* g23 15: frame clears the glass column by 0.05 */ art = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.02), new THREE.MeshStandardMaterial({ map: goldArtTexture(), roughness: 0.7, metalness: 0.1 })   /* g23 13: no hot spot */);
  M.liner = new THREE.MeshStandardMaterial({ color: 0x6e6c68, roughness: 0.45, metalness: 0.7 });   // g32 #9: silver mat   // silver crackle liner (13)
  box(M.frameWood || (M.frameWood = new THREE.MeshStandardMaterial({ color: 0x3a1a10, roughness: 0.45 })), KR - 0.06, KR - 0.02, FLOOR + 1.37, FLOOR + 2.53, AZ - 0.4, AZ + 0.4); box(M.liner, KR - 0.07, KR - 0.06, FLOOR + 1.42, FLOOR + 2.48, AZ - 0.345, AZ + 0.345);   // g32 #9: 12 % narrower, thin wood frame + silver mat   // g26 #4: painting +0.6 row (+0.25 m)   // g23 13: 1 col narrower, thin liner
  addMesh(art, KR - 0.095, FLOOR + 1.95, AZ, faceSide(false));
  for (const z of [IZ0 + 0.8, KZ1 - 0.4]) { { const rg = new THREE.BoxGeometry(1.3, 0.05, 0.05); rg.rotateZ(0.12); geoAt(M.steel, rg, KR - 0.95, CEIL - 0.12, z); } for (const x of [KR - 1.3, KR - 0.6]) { const hd = new THREE.CylinderGeometry(0.035, 0.045, 0.14, 8); hd.rotateZ(0.7); geoAt(M.steel, hd, x, CEIL - 0.24, z); }   /* g42 #5: slanted rails up at the vault spring */ }   /* g36 #5: 2 short rails */   /* g34 #9: 2 short wall-mounted spot rails */   // beams along both side walls, track spots (15)
  box(M.concrete, R2X0, IX1, CEIL - 0.3, CEIL, (R2Z0 + R2Z1) / 2 - 0.15, (R2Z0 + R2Z1) / 2 + 0.15, 0.8);   // dining-07 beam
  // dining behind the 07 opening: a lava pillar inside, left of the view (07)
  box(M.lava, R2X0 + 0.25, R2X0 + 0.6, FLOOR, CEIL, R2Z1 - 0.75, R2Z1 - 0.35, 0.6);
  { const cg = new THREE.CylinderGeometry(0.17, 0.17, CEIL - FLOOR, 24); geoAt(M.colGrey || (M.colGrey = new THREE.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.8 })), cg, R2X0 + 2.0, (FLOOR + CEIL) / 2, (OZ0 + OZ1) / 2 - 0.25);   /* g34 #7: grey round column replaces the inner lava pillar */
    const spk = new THREE.BoxGeometry(0.22, 0.34, 0.2); geoAt(M.timber, spk, IX1 - 0.15, CEIL - 0.45, (OZ0 + OZ1) / 2 - 0.3); }
  for (const dz of [0.98]) { geoAt(M.candleGlass || (M.candleGlass = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 1.2, roughness: 0.2, transparent: true, opacity: 0.85 })), new THREE.CylinderGeometry(0.04, 0.035, 0.08, 12), R2W + 0.15, OY0 + 0.04, OZ0 + dz); }   // g29 #7: candle glasses on the 07 sill   // g23 07: inner lava pillar on the left of the dining view
  box(M.whitePlaster, R2X0, R2X0 + 1.4, CEIL - 0.08, CEIL - 0.03, OZ0 - 0.7, OZ0 + 0.4, 0.8);   // g23 07: white plastered ceiling patch, upper left
  // signature board on the lava wall's outer face (14): black board, signatures + polaroids + cream OR monogram, spotlit
  const SWZ0 = OZ1 + 0.25, SWZ1 = R2Z1 + 0.35;
  { const tex = canvasTex(768, 640, (g, W, H) => { const r = R(91); g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 1100; i++) { const x = r() * W, y = r() * H, l = 14 + r() * 50; g.strokeStyle = r() < 0.75 ? 'rgba(240,240,236,0.9)' : 'rgba(240,214,90,0.9)'; g.lineWidth = 1.2 + r() * 1.2;
        g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.quadraticCurveTo(x + (k + 0.5) * l / 6, y + (r() - 0.5) * 12, x + (k + 1) * l / 6, y + (r() - 0.5) * 6); g.stroke(); }
      for (let i = 0; i < 26; i++) { const x = r() * (W - 30), y = r() * (H - 36); g.fillStyle = '#f2eee4'; g.fillRect(x, y, 26, 32); g.fillStyle = `rgb(${40 + r() * 90 | 0},${30 + r() * 70 | 0},${30 + r() * 60 | 0})`; g.fillRect(x + 3, y + 3, 20, 20); }
      drawSerifOR(g, W * 0.55, H * 0.12, H * 0.78, '#efe3c4'); });
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(SWZ1 - SWZ0, 1.35), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.1 }));
    addMesh(sw, R2W - 0.035, FLOOR + 1.6, (SWZ0 + SWZ1) / 2, faceSide(false)); }
  // ---- REAR: lava partition with the dining doorway, white sculpted-plaster stair, block with the round log niche, sofa
  const QX0 = IX0 + 3.6, QX1 = QX0 + 0.4,   /* s2 gate g20 #5: dining widened 2.3 -> 3.4 m so 11 can face the art wall (11: art + banquette + arch in one view) */ QZ0 = R2Z1 + 0.4, DWZ0 = QZ0 + 0.15, DWZ1 = DWZ0 + 1.0;
  box(M.lava, QX0, QX1, FLOOR, CEIL, QZ0, DWZ0, 0.6); box(M.lava, QX0, QX1, FLOOR, CEIL, DWZ1, IZ1, 0.6); box(M.lava, QX0, QX1, FLOOR + 2.1, CEIL, DWZ0, DWZ1, 0.6);
  // stair: from the floor at the alley side rising toward +x into a hatch in the ceiling (to Drinkery; INFERRED, not walkable)
  const STZ0 = IZ1 - 2.05, STZ1 = IZ1 - 1.0, STX0 = IX0 + 0.3, STX1 = QX0, NSS = 14, SRS = (CEIL - FLOOR) / NSS, SRN = (STX1 - STX0) / NSS;
  { const sh = new THREE.Shape(); sh.moveTo(X(STX0), FLOOR);
    sh.lineTo(X(STX0), FLOOR + 0.25); sh.lineTo(X(STX1), CEIL);   // closed plaster side: a straight slope (14), the treads are behind it
    sh.lineTo(X(STX1), FLOOR); sh.lineTo(X(STX0), FLOOR);   // solid white sculpted-plaster mass under the slope (14)
    const g = new THREE.ExtrudeGeometry(sh, { depth: STZ1 - STZ0, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, STZ0); if (sx < 0) { /* x already mirrored by X() */ }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7, uv.getY(i) * 0.7);
    B.geo(M.whitePlaster, g); }
  box(M.wallBlack, IX0, QX0, FLOOR, CEIL, STZ1, IZ1);                                                     // black wall behind the stair (14)
  box(M.wallBlack, STX1 - 1.0, STX1, CEIL - 0.02, CEIL + 0.01, STZ0, STZ1);                               // hatch at the top
  // black block with the round birch-log niche under the high part of the stair (11/14)
  const BKX0 = STX0 + 1.7, BKX1 = BKX0 + 1.1, BKZ0 = STZ0 - 0.55, BKZ1b = STZ0, BKY = FLOOR + 1.35, HR = 0.4, HCY = FLOOR + 0.7;
  if (false) { const sh = new THREE.Shape(); sh.moveTo(X(BKX0), FLOOR); sh.lineTo(X(BKX1), FLOOR);   // s2: replaced by the ONE diagonal round-window block below sh.lineTo(X(BKX1), BKY); sh.lineTo(X(BKX0), BKY); sh.lineTo(X(BKX0), FLOOR);
    const hole = new THREE.Path(); hole.absarc(X((BKX0 + BKX1) / 2), HCY, HR, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: BKZ1b - BKZ0, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, BKZ0); B.geo(M.wallBlack, g);
    const rim = new THREE.CylinderGeometry(HR, HR, BKZ1b - BKZ0, 24, 1, true); rim.rotateX(Math.PI / 2); geoAt(M.whitePlaster, rim, (BKX0 + BKX1) / 2, HCY, (BKZ0 + BKZ1b) / 2);
    for (const [dx, dy, r] of [[-0.18, -0.22, 0.1], [0.03, -0.24, 0.1], [0.22, -0.2, 0.09], [-0.1, -0.04, 0.1], [0.12, -0.03, 0.1], [0.0, 0.15, 0.09], [-0.24, 0.02, 0.08], [0.25, 0.08, 0.07]]) {
      const lg = new THREE.CylinderGeometry(r, r, BKZ1b - BKZ0 - 0.06, 10); lg.rotateX(Math.PI / 2); geoAt(M.birch, lg, (BKX0 + BKX1) / 2 + dx, HCY + dy, (BKZ0 + BKZ1b) / 2); } }
  // black block with a ROUND WINDOW right behind the dining doorway, seen through the arch against the white plaster (11);
  // hole axis along x, white plaster rim, birch logs inside (INFERRED: one niche reads in 14 and another in 11)
  { const u0 = -(DWZ1 - DWZ0) / 2 + 0.08, u1 = -u0, RH = 0.32, RY = 0.78, TH = 0.45;
    const sh = new THREE.Shape(); sh.moveTo(u0, 0); sh.lineTo(u1, 0); sh.lineTo(u1, 1.4); sh.lineTo(u0, 1.4); sh.lineTo(u0, 0);
    const hole = new THREE.Path(); hole.absarc(0, RY, RH, 0, Math.PI * 2, true); sh.holes.push(hole);
    // hole axis turned 0.82 rad off +z so the round window reads from the dining door (11, looking -x) AND from the main room (14, looking +z)
    const PH = 0.82, g = new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, -TH / 2); g.rotateY(PH);
    const cx = QX0 - 1.3, cz = DWZ0 + 0.05;   // on the sight line through the door from the 11 pose geoAt(M.wallBlack, g, cx, FLOOR, cz);
    const rim = new THREE.CylinderGeometry(RH, RH, TH, 24, 1, true); rim.rotateX(Math.PI / 2); rim.rotateY(PH); geoAt(M.whitePlaster, rim, cx, FLOOR + RY, cz);
    for (const [du, dy, r] of [[-0.14, -0.17, 0.08], [0.03, -0.19, 0.08], [0.17, -0.15, 0.07], [-0.08, -0.02, 0.08], [0.1, -0.01, 0.08], [0.0, 0.13, 0.07]]) {
      const lg = new THREE.CylinderGeometry(r, r, TH - 0.06, 10); lg.rotateX(Math.PI / 2); lg.rotateY(PH); geoAt(M.birch, lg, cx + du * Math.cos(PH), FLOOR + RY + dy, cz - du * Math.sin(PH)); } }
  // colourful dotted painting high on the black wall right of the stair foot (14)
  { const dt = canvasTex(256, 180, (g, W, H) => { const r = R(33); g.fillStyle = '#2a5fd0'; g.fillRect(0, 0, W, H); g.fillStyle = '#e65a8a'; g.fillRect(0, H * 0.45, W, H * 0.55);
      for (let i = 0; i < 1400; i++) { g.fillStyle = ['#f2d24a', '#f07a3a', '#ffffff', '#c03a7a', '#4ac0e0', '#e83a3a'][i % 6]; g.fillRect(r() * W, H * 0.25 + r() * H * 0.75, 2 + r() * 3, 2 + r() * 3); }
      g.fillStyle = '#f6e05a'; g.beginPath(); g.arc(W * 0.55, H * 0.2, H * 0.1, 0, 7); g.fill(); });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), new THREE.MeshStandardMaterial({ map: dt, roughness: 0.7 })); addMesh(pm, STX0 + 1.0, FLOOR + 2.15, STZ1 - 0.02, faceStreet);
    box(M.steel, STX0 + 0.48, STX0 + 1.52, FLOOR + 1.78, FLOOR + 2.52, STZ1 - 0.02, STZ1); }
  // DINING room x QX1..IX1, z QZ0..IZ1: smooth black painting wall on the partition, large abstract painting, long
  // black leather banquette, oak high tables with grey felt insets (props) (11)
  box(M.wallBlack, QX1, QX1 + 0.02, FLOOR, CEIL, DWZ1, IZ1);
  box(M.concrete, QX1, IX1, CEIL - 0.32, CEIL, DWZ1 - 0.1, DWZ1 + 0.2, 0.8);                               // soffit beam over the doorway line (11 top)
  { const at = canvasTex(320, 360, (g, W, H) => { const r = R(12); g.fillStyle = '#16181a'; g.fillRect(0, 0, W, H);
      for (let k = 0; k < 16; k++) { const y0 = H * (0.2 + k * 0.035); g.strokeStyle = ['#e0b84a', '#2f8a8a', '#a8402a', '#e8dcc0', '#c99a3a'][k % 5]; g.lineWidth = 6 + r() * 8; g.beginPath(); g.moveTo(0, y0 + 20);
        for (let x = 0; x <= W; x += 20) g.lineTo(x, y0 - 30 * Math.sin(x / W * 3.1) + (r() - 0.5) * 12); g.stroke(); }
      g.strokeStyle = '#efe2b8'; g.lineWidth = 2; for (let i = 0; i < 30; i++) { const x = r() * W * 0.6; g.beginPath(); g.moveTo(x, H * 0.62); g.lineTo(x, H * (0.68 + r() * 0.15)); g.stroke(); } });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.4), new THREE.MeshStandardMaterial({ map: at, roughness: 0.5 })); addMesh(pm, QX1 + 0.08, FLOOR + 1.85, (DWZ1 + IZ1) / 2 + 0.2, faceSide(true));   // s2: in front of the spot pool (was hidden)
    box(M.timber, QX1 + 0.02, QX1 + 0.075, FLOOR + 1.12, FLOOR + 2.58, (DWZ1 + IZ1) / 2 + 0.2 - 0.66, (DWZ1 + IZ1) / 2 + 0.2 + 0.66); }
  box(M.leather, QX1, QX1 + 0.55, FLOOR, FLOOR + 0.47, DWZ1 + 0.1, IZ1 - 0.05); box(M.leather, QX1, QX1 + 0.14, FLOOR + 0.47, FLOOR + 1.0, DWZ1 + 0.1, IZ1 - 0.05);   // banquette
  // ---- ceiling beams + black track rails with spot heads (14/15)
  for (const z of [GZ_1 + 1.7, R2Z1 + 0.2]) box(M.concrete, IX0, z < R2Z1 ? R2W - 2.4 : R2W, CEIL - 0.32, CEIL, z - 0.15, z + 0.15, 0.8);   // g28 #7: no lit beam over the 07 window
  for (const [x, z0, z1] of [[IX0 + 1.2, GZ_1 + 0.3, STZ0 - 0.2], [R2W - 0.4, GZ_1 + 0.3, STZ0 - 0.2], [(R2X0 + IX1) / 2, R2Z0 + 0.3, R2Z1 - 0.3], [(QX1 + IX1) / 2, DWZ1 + 0.3, IZ1 - 0.3]]) { box(M.steel, x - 0.025, x + 0.025, CEIL - 0.06, CEIL, z0, z1);
    for (let z = z0 + 0.5; z < z1; z += 1.3) { const hd = new THREE.CylinderGeometry(0.035, 0.045, 0.14, 8); hd.rotateX(0.7); geoAt(M.steel, hd, x, CEIL - 0.13, z); } }
  // spot pools
  const spots = [];
  const spotAt = (x, y, z, ry, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), M.spot); addMesh(m, x, y, z, ry); m.renderOrder = 2; spots.push(m); };
  spotAt(R2W - 0.02, FLOOR + 2.15, (SWZ0 + SWZ1) / 2, faceSide(false), 1.5);                               // signature board (14)
  // g23 13: no spot halo on the gold painting
  spotAt(STX0 + 1.9, FLOOR + 1.3, STZ0 - 0.02, faceStreet, 1.2);                                           // round pool on the plaster (14)
  spotAt(QX1 + 0.06, FLOOR + 2.1, (DWZ1 + IZ1) / 2 + 0.2, faceSide(true), 1.6);                           // dining painting (11)
  // loose contents (otrProps.js): bottles, polaroids, stools, counter items, tables + chairs, sofa, garden set
  const DIN = [[QX1 + 1.25, DWZ1 + 0.75], [QX1 + 1.25, IZ1 - 0.75]];
  const MID = [[IX0 + 3.4, 4.6, 1],   /* g46: out of the 01 view (counter visible) */   /* g39: clears the canted mirror pier */ [IX0 + 1.2, 5.8, 0],   /* g32 #5: the near table at the lower LEFT of 01 */ [IX0 + 0.9, 8.4, 1], [IX0 + 4.6, 6.4, 0], [QX1 + 1.25, DWZ1 + 0.75, 1], [QX1 + 1.25, IZ1 - 0.75, 1]];
  const R2T = [[R2X0 + 1.55, (OZ0 + OZ1) / 2 + 0.6], [R2X0 + 0.45, (OZ0 + OZ1) / 2 - 0.1], /* PLAN v4 room 2: table at the ball window (02) + 2 more (15) */ [KW1 + 1.7, (KWZ0 + KWZ1) / 2 - 0.5], [KW1 + 1.75, IZ0 + 0.85], [KW1 + 2.25, KZ1 - 0.75]];   /* g43: out of the 03 sight line */
  const SOFA = { x0: IX0 + 0.35, x1: BKX0 - 0.1, z: BKZ0 - 0.05 };
  const props = buildOtrProps({ sx, FLOOR, CEIL, IX0, IX1, IZ0: BZ, IZ1, BX0, BX1, CTZ0, CTZ1, BKZ1, BB0, BB1, shelfY, GX0, NX1, D: S1, CZ1,
    PZ: R2Z1, dining: MID, room2Sq: R2T, room2Dy: R2DY, room2X: KW1, sofaX: SOFA, polaroid: { x0: BB0, x1: BB1, y: FLOOR + 1.12, z: BZ + 0.105 } });
  grp.add(props);
  grp.add(B.build('otr_geo'));

  // ---------------------------------------------------------------- terrain clip (stair, garden, basement room)
  const st0 = { clipped: false, n: 0 };
  const rects = [[Math.min(X(GX0), X(hw)) - 0.05, Math.max(X(GX0), X(hw)) + 0.05, S0, CZ1 + 0.3], [Math.min(X(GX0), X(GE)) - 0.05, Math.max(X(GX0), X(GE)) + 0.05, -TD, S0]];
  st0.clipped = clipTerrain(scene, fx, fz, yaw, rects);
  if (ctx.veg && ctx.veg.clear) { const c = toW(X(SGX), (S1 + CZ1) / 2); ctx.veg.clear.push({ x: c[0], z: c[1], r: 6 }); }

  // ---------------------------------------------------------------- lights (enabled when the player is near)
  const lights = [];
  const L = (x, y, z, c, i, d) => { const l = new THREE.PointLight(c, 0, d, 2); l.position.set(X(x), y, z); l.userData.base = i; grp.add(l); lights.push(l); return l; };
  const lSign = L(SGX, 2.4, -0.9, 0xffe2c0, 4.5, 7);
  L(SGX + 0.3, 2.0, 1.2, 0xffd8a8, 2, 5); L(SGX - 0.3, 3.2, -2.6, 0xffcf96, 3.5, 7); L(SGX, FLOOR + 5.6, CZ1 - 1.6, 0xffd6a0, 6, 6);   /* r2 (05): warm spot on the end-wall planting */ L(GX0 - 0.5, 0.35, -0.55, 0xffe6c0, 2.5, 3.5);   // r2 (05): warm downlight in the passage + uplight on the pavement plant
  const lPlant = L(GX0 + 0.35, 3.3, 0.9, 0xffd9a0, 5, 7);                                             // bare lamp over the stair head (08)
  L(SGX, -1.2, S0 + 2.6, 0xfff0e4, 3, 4); L(GE - 0.3, -1.6, S0 + 3.2, 0xffd2a0, 3, 3.2); L(GE - 0.3, -0.4, S0 + 1.2, 0xffd2a0, 2, 2.8);   /* g32 #4: lit rubble wall on the right (08) */ L(SGX, FLOOR + 1.2, S1 - 1.6, 0xfff0e4, 2.2, 3.5);   // g29 #6: dimmer - dark stair (08)           // stair: uplight washes
  L(SGX + 0.8, FLOOR + 0.5, CZ1 - 1.2, 0xfff0dc, 3, 4); L(SGX, FLOOR + 2.6, S1 + 1.6, 0xffcf96, 4, 5);     // garden: badge wash + twig ceiling from below
  const lFire = L(SGX, FLOOR + 2.15, CZ1 - 0.35, 0xfff6ea, 0.8, 1.4);                                    // badge halo
  L((BB0 + BB1) / 2, FLOOR + 1.6, CTZ0 - 0.35, 0xfff2e2, 4, 5); L((GX_0 + GX_1) / 2, FLOOR + 1.4, CTZ1 + 0.9, 0xfff6ea, 3, 5);   // back bar + grid spill
  L(IX0 + 1.0, FLOOR + 2.2, 6.4, 0xffdcb4, 7, 7);                                                     // middle zone
  L((LSX0 + LSX1) / 2, FLOOR + 2.5, BZ + 0.33, 0xffd9a8, 1.6, 2.4);   /* g46 #3: shelf lamp (12) */ L(R2X0 + 1.6, CEIL - 0.45, (R2Z0 + R2Z1) / 2, 0xfff0e0, 9, 6); L(KW1 + 1.3, CEIL - 0.5, (IZ0 + KZ1) / 2, 0xfff0e0, 6, 5.5); L(KW1 + 0.4, FLOOR + 1.6, (KWZ0 + KWZ1) / 2, 0xffe6c8, 5, 3.5);   /* g42 #2: brighter, speaker + mirror lit */   /* g23 #8: brighter rooms + ball window */ L(R2W - 0.6, FLOOR + 2.3, (OZ0 + OZ1) / 2, 0xffe2c0, 3, 3.2);   /* g26 #8: light on the lava around the 07 window */ L(R2W - 0.5, CEIL - 0.35, OZ0 - 0.55, 0xffd9b0, 2.5, 2.6);   /* g29 #7: upper-left lava lit */ L(KR - 0.6, FLOOR + 1.3, GBZ0 + 3 * gb, 0x6a5cff, 2, 2.5);   // dining-07, room 2 + violet blocks
  L(STX0 + 1.6, FLOOR + 2.0, STZ0 - 1.2, 0xfff0e0, 6, 6);                                             // lounge / plaster stair
  L((QX1 + IX1) / 2, FLOOR + 2.1, (DWZ1 + IZ1) / 2, 0xffe2c0, 5, 5);                                  // dining

  // ---------------------------------------------------------------- open hours / night response
  // Bar 18:30-02:00, Drinkery 17:00-01:00 (ontherocks.vn, drinkery.vn); the street sign and the garden are lit from 17:00.
  const st = { on: -1, fireT: 0 };
  const setLit = (atmo) => {
    const h = atmo ? ((atmo.hour % 24) + 24) % 24 : 21, nv = atmo && atmo.uNight ? atmo.uNight.value : 1;
    const open = (h >= 17 || h < 2) ? 1 : 0, bar = (h >= 18.5 || h < 2) ? 1 : (h >= 14 ? 0.85 : 0);
    M.ledLine.emissiveIntensity = 0; M.globe.emissiveIntensity = Math.max(nv, open * 0.5) * 5;
    M.leafLit.emissiveIntensity = 0.15 + Math.max(nv, open * 0.35) * 0.7; M.gfWarm.emissiveIntensity = 0.02 + open * 0.06; M.curtain.emissiveIntensity = 0.1 + open * 0.55;
    M.bulb.emissiveIntensity = open * 6; M.uplight.emissiveIntensity = open * 7; M.warmBox.emissiveIntensity = open * 1.1; M.wash.opacity = open * 0.55; M.winWarm.emissiveIntensity = open * 2.4;
    signFace.material.emissiveIntensity = 0.35 + open * 1.2;   /* g46 #4: less bloom on the letters */ plaque2.material.emissiveIntensity = 0.15 + open * 0.55; M.plaqueTop.emissiveIntensity = 0.15 + open * 0.55; wm2.material.emissiveIntensity = 0.1 + bar * 0.9; plate.material.emissiveIntensity = 0.1 + bar * 0.4;
    M.glassBlock.emissiveIntensity = 0.15 + bar * 0.55; M.gbWarm.emissiveIntensity = 0.04 + bar * 0.16; M.gbCol.emissiveIntensity = 0.15 + bar * 0.6; M.lava.emissiveIntensity = 0.12 + bar * 0.5; M.glassBlue.emissiveIntensity = 0.2 + bar * 1.4; M.violet.emissiveIntensity = 0.2 + bar * 1.4; M.gbPanel.emissiveIntensity = 0.15 + bar * 0.75; M.rockStrip.emissiveIntensity = 0.1 + bar * 0.5;
    M.candle.emissiveIntensity = bar * 4; M.spot.opacity = 0.1 + bar * 0.35; M.floorPool.opacity = open * 0.75; M.twig.emissiveIntensity = open * 0.3; M.speakerFace.emissiveIntensity = 0.2 + bar * 0.6;
    M.pool.color.setScalar(0.35 + bar * 0.65); M.ring.color.setScalar(0.25 + bar * 0.3);   /* g23: g20b rims */   // g20b: rims subtle, not neon
    M.gridPanel.emissiveIntensity = 0.02 + bar * 0.1;   /* g45 #4: smoked glass, not glowing cream */ props.userData.setLit(bar);
    for (const l of lights) l.intensity = l.userData.base * (l === lSign || l === lPlant ? open * (0.6 + 0.4 * nv) : Math.max(open, bar));
  };

  // ---------------------------------------------------------------- physics
  // move OTR's own content down/up to the pavement at the new origin; the DRINKERY group stays at Y0
  { const og = new THREE.Group(); og.name = 'otr_own'; og.position.y = DY; for (const ch of [...grp.children]) if (ch !== drkG) og.add(ch); grp.add(og); }
  const cy = Y0 + DY;
  const wall = (lx0, lz0, lx1, lz1, y0, y1) => { const a = toW(X(lx0), lz0), b = toW(X(lx1), lz1); phys.addWall(a[0], a[1], b[0], b[1], cy + y0, cy + y1); };
  if (phys) {
    if (!DRK.DRINKERY_READY) wall(DX0, 0, DX1, 0, -0.5, 14);
    if (!DRK.DRINKERY_READY) { wall(DX0, -1.5, PX1, -1.5, -0.5, 0.85); wall(PX1, -1.5, PX1, -0.1, -0.5, 0.85); }   // old-shell planter only (ghost collider in the Drinkery forecourt otherwise)
    for (const [a, b] of [[GX0 - T71, SX0], [SX1, GE]]) { wall(a, CZ0, b, CZ0, -0.5, CH); wall(a, CZ0, a, CZ1c, -0.5, CH); wall(b, CZ0, b, CZ1c, -0.5, CH); }
    wall(SX0, CZ1c, SX0, S1, -4, 0.2); wall(SX1, CZ1c, SX1, S1, -4, 0.2);                               // keep to the treads (rubble banks)
    wall(GX0, 0, GX0, CZ1, -4, 12); wall(GE, 0, GE, DZ0, -4, 14); wall(GE, DZ0, GX1, DZ0, -4, 0.4); wall(GX1, DZ1, GX1, CZ1, -4, 0.4); wall(GX1, DZ0, GX1, DZ1, FLOOR + 2.15, 0.4); wall(GE, DZ0, GE, CZ1, 0.4, 14);   // GE above ground / GX1 in the basement   // gap sides + bar door
    wall(GX0, CZ1, GX1, CZ1, -4, 3);                                                                     // garden end wall
    wall(IX1, KZ1, IX1, IZ1, -4, 0.4); /* PLAN v4 ball wall + room 2 */ wall(KW0, IZ0, KW0, KDZ0, -4, 0.4); wall(KW1, IZ0, KW1, KDZ0, -4, 0.4); wall(KW0, KDZ0, KW1, KDZ0, -4, 0.4); wall(KW0, KZ1, KR, KZ1, -4, 0.4); wall(KW1, IZ0, KR, IZ0, -4, 0.4); wall(KR, IZ0, KR, KZ1, -4, 0.4);   // DRINKERY conflict: tops under its GF slab (0.5) wall(IX0, IZ0, IX1, IZ0, -4, 0); wall(IX0, IZ1, IX1, IZ1, -4, 0);
    wall(BX0, CTZ0, BX1, CTZ0, FLOOR, FLOOR + 1.1); wall(BX0, CTZ1 + 0.2, BX1, CTZ1 + 0.2, FLOOR, FLOOR + 1.1); wall(BX0, CTZ0, BX0, CTZ1 + 0.2, FLOOR, FLOOR + 1.1); wall(BX1, CTZ0, BX1, CTZ1 + 0.2, FLOOR, FLOOR + 1.1);
    wall(IX0, BKZ1, BB1 + 0.9, BKZ1, FLOOR, FLOOR + 1.0); wall(IX0, BZ, IX0, IZ0, -4, 0); wall(RX1, BZ, RX1, IZ0, -4, 0); wall(IX0, BZ, RX1, BZ, -4, 0);   /* g49 recess */
    wall(R2W, R2Z0 - 0.3, R2W, R2Z1 + 0.4, -4, 0); wall(R2W, R2Z0 - 0.3, RDX0, R2Z0 - 0.3, -4, 0); wall(RDX1, R2Z0 - 0.3, IX1, R2Z0 - 0.3, -4, 0); wall(R2W, R2Z1 + 0.4, IX1, R2Z1 + 0.4, -4, 0);
        wall(QX0, QZ0, QX0, DWZ0, -4, 0); wall(QX0, DWZ1, QX0, IZ1, -4, 0);
    wall(STX0, STZ0, STX1, STZ0, FLOOR, CEIL); 
    wall(QX1, DWZ1, QX1 + 0.55, DWZ1, FLOOR, FLOOR + 1.0); wall(QX1 + 0.55, DWZ1, QX1 + 0.55, IZ1, FLOOR, FLOOR + 0.5);
    for (const sg of props.userData.segs) wall(...sg);
    const HX = Math.max(hw, KR) + 0.4, corners = [[-HX, -TD - 0.2], [HX, -TD - 0.2], [HX, CZ1 + 0.4], [-HX, CZ1 + 0.4]].map(([a, b]) => toW(a, b));
    const bb = { minX: Math.min(...corners.map(p => p[0])), maxX: Math.max(...corners.map(p => p[0])), minZ: Math.min(...corners.map(p => p[1])), maxZ: Math.max(...corners.map(p => p[1])) };
    phys.addVolume({ ...bb, force: true, tag: 'otr_recess', fn: (x, z) => { let [lx, lz] = inv(x, z); lx = X(lx); return (lz >= BZ && lz < 0.05 && lx > IX0 && lx < RX1) ? cy + FLOOR : null; } });   // g51: basement recess under the pavement
    phys.addVolume({ ...bb, force: true, tag: 'otr', fn: (x, z) => {
      let [lx, lz] = inv(x, z); lx = X(lx);
      if (lx > KW1 - 0.3 && lx <= hw && lz >= KDZ0 && lz <= KDZ1) return cy + FLOOR + R2DY / 2;   // g29: step into room 2
    if (lx > hw && lx <= KR + 0.25 && lz >= IZ0 - 0.25 && lz <= KZ1 + 0.3) return cy + FLOOR + R2DY;   // PLAN v4 room 2 (past the lot line)
      if (lx < -hw - 0.3 || lx > hw + 0.3 || lz > CZ1 || lz < -TD) return null;
      if (lz < 0) { if (lx >= GX0 && lx <= GE) return cy; if (DRK.DRINKERY_READY) return lx > GE ? Y0 + (lz > -0.32 ? TY : 0.05 + 0.25 * (lz + TD) / (TD - 0.32)) : null;   /* DRINKERY terrace (drinkery.js paving 0.05 -> PAVE 0.3, step to TY), world-fixed via GE */ if (lx >= GX0 && lx <= PX1) return cy; if (lx > PX1 && lx <= DX1) return Y0 + TY; return null; }
      if (lx >= GX0 && lx <= (lz < DZ0 ? GE : GX1)) return cy + yAt(lz);                                                   // the one stair, then the garden
      if (lx > GX1 && lx <= hw && lz <= IZ1 + 0.25) return cy + FLOOR;
      return null;
    } });
  }

  // ---------------------------------------------------------------- owner-photo poses: OWNER1812_NN (18/12, newest refs)
  // registered at build time (the lot frame is only known here); QA.gridSbs(id) reads `ref`. All camera spots INFERRED
  // and fitted with QA.gridSbs. fov = VERTICAL fov (portrait phone frames ~ 65-70, landscape 4:3 ~ 52-55).
  { const R5 = 'references/05_on_the_rocks/img/', yawW = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
    const P = (id, lx, lz, tlx, tlz, o) => { const a = toW(X(lx), lz), b = toW(X(tlx), tlz);
      BOOKMARKS[id] = { label: 'On The Rocks: ' + id, x: a[0], z: a[1], yaw: yawW(a, b) + (o.dyaw || 0), pitch: 0, fov: 62, eye: 1.6, hour: 21, weather: 'clear', look: true, ...o, ...(o.y != null ? { y: Y0 + DY + o.y } : {}) }; };
    const O = (n, f) => R5 + 'OWNER1812_' + n + '_' + f + '.webp', I = { y: FLOOR, hour: 21.5 };
    P('otr_o1812_01', IX0 + 1.9, 6.3 - 1.65, IX0 + 3.85, BZ,   /* g49: moves with the back bar */ { ...I, eye: 1.2, pitch: -0.1,   /* g29 #3: back bar was 1.5x too wide -> 1.5x further; items low -> pitch down */ fov: 66,   /* s2: further back, level (gate g20 #9) */ ref: O('01', 'bar_front_glassgrid_ceiling_sign') });
    const KWC = (KWZ0 + KWZ1) / 2;   // PLAN v4: 02/03 from room 2 through the ball window down the bar; 15 the other way; 13 in room 2
    P('otr_o1812_02', KW1 + 2.25, KWC + 0.22,   /* g42 #2: window narrower on screen */ IX0, KWC + 0.67,   /* g39 #1: turned the other way */   /* g34 #5: yaw 2 deg right */ { ...I, eye: 1.4, pitch: -0.17,   /* g32 #7: ~10 deg down */ fov: 56, ref: O('02', 'lava_window_disco_view_to_bar') });
    P('otr_o1812_03', KW1 + 0.74, CTZ1 - 0.02,   /* g49 #2: 40 % closer along the sight line */   /* g46 #1: seated on the guest side of the counter line, yaw ~15 deg to -z */ IX0, CTZ1 - 0.02 - (KW1 + 0.74 - IX0) * 0.07,   /* g51 #4: ~11 deg more to +z */   /* g36 #1: in line with the counter, yaw slightly to -z: mirror left, speaker, back bar right */   /* g29 #1: diagonal reversed (~28 deg to +z) */ { ...I, eye: 1.55 - R2DY, pitch: -0.1,   /* g36 #1: ceiling 1 row */   /* g28 #4: from the +z end of the window, yaw ~22 deg to -z: counter runs diagonally right, mirror wall on the left */   /* g26 #3: camera was too low (ball tops below the lava lintel, grid corner + speaker in view) */   /* g23 03: 45 % closer, eye = sill + 0.3 */ fov: 66, ref: O('03', 'lava_window_disco_bar_side') });
    P('otr_o1812_04', (BB0 + BB1) / 2, BZ + 2.3, (BB0 + BB1) / 2 + 0.55, BZ,   /* g51 #3: square on the back bar, ~1 m closer */   /* g49: nearer the back bar (CTZ1 - 0.2 would sit inside the counter top) */ { ...I, eye: 1.2, pitch: 0.32, fov: 68, ref: O('04', 'backbar_glassgrid_dark') });
    P('otr_o1812_05', SGX - 0.1, -2.2, SGX - 0.25, 5.0,   /* g42 #1: yaw 1.2 deg to -x: plate 71 off the frame edge */ { y: 0, hour: 21, eye: 1.45, pitch: 0.47, fov: 70, ref: O('05', 'entrance_rebar_cage_sign_plate71') });
    P('otr_o1812_06', SGX - 0.55, -8.0, SGX + 0.54, 1.0,   /* g27: camera kept in place when the board moved 0.45 to No. 71 */   /* g26: cage was +65 px right (TRAMMEN) */   /* r2: yaw ~11 deg (whole view was -1.6 col) */ { y: 0, hour: 21, eye: 1.5, pitch: 0.05, fov: 72, ref: O('06', 'street_front_71_wide') });
    P('otr_o1812_07', R2W - 2.1, (OZ0 + OZ1) / 2, IX1, (OZ0 + OZ1) / 2, { ...I, eye: 1.45,   /* s2: from the main room through the lava window into room 2 */ pitch: 0.05, fov: 66, ref: O('07', 'lava_window_to_dining') });
    P('otr_o1812_08', SGX + 0.45, S1 + 0.5, SGX + 0.35, -2.0, { ...I, eye: 1.3, pitch: 0.3, fov: 70, ref: O('08', 'alley_steps_up_to_street') });
    P('otr_o1812_09', SGX, S1 - 0.6, SGX, CZ1, { y: yAt(S1 - 0.6), hour: 21.5, eye: 1.5, pitch: 0.05, fov: 70, ref: O('09', 'garden_signwall_est2021') });
    P('otr_o1812_10', SGX + 0.2, S1 + 0.6, SGX - 0.1, CZ1, { ...I, eye: 1.25, pitch: 0.12, fov: 66, ref: O('10', 'garden_twig_ceiling_lounge') });
    P('otr_o1812_11', IX1 - 0.28, 9.9, QX1, 9.75, { ...I,   /* s2: faces the art wall, arch on the right */ eye: 1.3, pitch: 0.05, fov: 66, ref: O('11', 'dining_hightables_art_arch_roundwindow') });
    P('otr_o1812_12', IX0 + 3.1, CTZ1 + 0.6,   /* g51 #2: -0.75 with the back bar */   /* g49: = BZ + 3.72 as at g39 */   /* g46 #1: counter back -0.9, camera keeps the back-bar size */ IX0 + 2.65, BZ,   /* g36 #2: yaw ~10 deg left, pulled back ~20 % */ { ...I, eye: 1.45, pitch: 0.22,   /* g42 #4: counter lower in frame */   /* g39 #3: back bar up 0.75 row, counter down */ fov: 62, ref: O('12', 'bar_counter_wide_glassgrid') });
    P('otr_o1812_13', KR - 1.62, AZ - 0.13, KR, AZ - 0.13,   /* g28 #8: aimed at the painting centre */ { ...I, eye: 1.65 - R2DY, pitch: 0.19, fov: 60, ref: O('13', 'gold_art_glassblock_window') });
    P('otr_o1812_14', IX0 + 0.9, 4.8, IX0 + 4.9, IZ1, { ...I,   /* s2: signature wall on the left (gate g20 #6) */ eye: 1.25, pitch: 0.02, fov: 62, ref: O('14', 'signature_wall_stair_plaster_logs_sofa') });
    P('otr_o1812_15', KW0 - 0.75, KWC + 0.22, KR, KWC - 0.217, { ...I, eye: 1.26, pitch: 0.01,   /* g46 #2: 2-view solve: balls (d~1 m) +130 px parallax vs the panel (d~3.7 m) -> camera +0.27 z, yaw back, eye -0.1 (ball bottoms <= 745) */   /* g29 #2: back to the g28 pose */   /* g28 #10: tables + chairs above the balls */   /* g20b #12: balls 1.3 rows lower in frame; s2: close over the sill, balls big in front */ fov: 66, ref: O('15', 'room2_blue_glassblock_art_disco') });
  }
  const PZ = R2Z1;
  const doorWorld = toW(X(SGX), -TD + 0.6);
  const insideWorld = toW(X(IX0 + 0.5), PZ + 0.4);
  const barWorld = toW(X((BX0 + BX1) / 2), CTZ1 + 1.0);
  const facing = (fromL, toL) => { const a = toW(X(fromL[0]), fromL[1]), b = toW(X(toL[0]), toL[1]); return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); };
  return {
    group: grp, lights, Y0, frame: { fx, fz, fx0, fz0, shift: OTR_SHIFT, DY, yaw, W, D, hw, sx, GX0, GX1, GE, S0, S1, FLOOR, CZ1, TD },
    door: { x: doorWorld[0], z: doorWorld[1], yaw: facing([SGX, -TD + 0.6], [SGX, 2]) },
    inside: { x: insideWorld[0], z: insideWorld[1], y: cy + FLOOR, yaw: facing([IX0 + 1.0, IZ0 + 1.0], [IX1, IZ1]) },
    bar: { x: barWorld[0], z: barWorld[1], y: cy + FLOOR, yaw: facing([(BX0 + BX1) / 2, CTZ1 + 1.0], [(BX0 + BX1) / 2, IZ0]) },
    toW: (lx, lz) => toW(X(lx), lz), inv: (x, z) => { const [a, b] = inv(x, z); return [X(a), b]; },
    update(camPos) {
      const d = Math.hypot(camPos.x - fx, camPos.z - fz);
      const on = d < 45; for (const l of lights) l.visible = on;
      setLit(ctx.atmo); if (!st0.clipped || (on && (++st0.n % 120) === 0)) st0.clipped = clipTerrain(scene, fx, fz, yaw, rects);   // re-check: terrain materials may be swapped
      if (on && M.fire.emissiveIntensity > 0) { st.fireT += 0.016; const f = 0.8 + 0.2 * Math.sin(st.fireT * 13) * Math.sin(st.fireT * 7.3); M.fire.emissiveIntensity *= f; lFire.intensity *= f; }
      grp.visible = d < 1500;
    },
  };
}
export { FOOTPRINT_ID };
