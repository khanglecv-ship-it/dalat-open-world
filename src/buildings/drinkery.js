import * as THREE from 'three';
import { Builder, canvasTex, R } from '../landmarks/kit.js';
import { BOOKMARKS } from '../core/bookmarks.js';
import { terraceProps } from './drinkeryProps.js';
import { buildDrinkeryInterior } from './drinkeryInterior.js';

// DRINKERY (street level of 69 Trương Công Định; ON THE ROCKS is the basement under it). ARCH-DRINKERY 17/12/2026.
// Survey + evidence: references/41_drinkery/DRINKERY_SURVEY.md (owner TikTok @didatemotminh 7589654476454284562, 30/12/2025,
// stills img/vid1_fNN_*; V1 7:48 / V2 5:30 for the upper floors). Build log + deviation tables: DRINKERY_BUILD.md.
// Text only: the real round emblem (a logo) is NOT reproduced. Christmas decor in the video is seasonal and not modelled.
// Frame = the onTheRocks.js lot frame (this group is added to the OTR group): local +x uphill, -x downhill (OTR gap side),
// +z into the lot, y 0 = sidewalk at the lot front. Drinkery spans x GX1..hw, z 0..D. The GF floor is the OTR terrace level TY.
// Under the floor is the OTR bar: the slab keeps OTR's ceiling well (rear floor raised, underside >= TY) -> dais at TY + 0.3.
// INFERRED: all widths are scaled from the video (M) or inferred (see the survey table); the plan (bar on the uphill wall,
// kitchen behind it, dais at the back, lean-to hall roof behind a 4-storey front block 4.4 m deep), the 4 storeys.
const TEXDIR = 'public/models/kit/tex/';
const TL = new THREE.TextureLoader();
const _cache = {};
function pbr(name, opts = {}, rep = 1) {
  const set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rep, rep); return t; };
  return new THREE.MeshStandardMaterial({ map: set(TL.load(TEXDIR + name + '_albedo.jpg'), true), normalMap: set(TL.load(TEXDIR + name + '_normal.png')),
    roughnessMap: set(TL.load(TEXDIR + name + '_orm.jpg')), roughness: 1, metalness: 0, ...opts });
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const glow = (color, emissive, o = {}) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.5, ...o });

// ---------------------------------------------------------------- canvas textures (original drawings)
function texBrick(base, mortar, seed, varA = 30) {   // running bond, 0.25 x 0.065 m bricks, 1 tile = 1 m
  return canvasTex(512, 512, (g, W, H) => { const r = R(seed); g.fillStyle = mortar; g.fillRect(0, 0, W, H);
    const bh = H / 15, bw = W / 4;
    for (let row = 0; row < 15; row++) for (let c = -1; c < 5; c++) { const x = c * bw + (row % 2) * bw / 2, v = (r() - 0.5) * varA;
      const [R0, G0, B0] = base; g.fillStyle = `rgb(${R0 + v | 0},${G0 + v * 0.8 | 0},${B0 + v * 0.6 | 0})`; g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4); } }, [1, 1]);
}
function texLedge(seed) {   // k10 g44 (1): cream split-face stone strips (ledgestone, OWNER1812_25 piers #e3d1ab), 1 tile = 1 m
  return canvasTex(512, 512, (g, W, H) => { const r = R(seed); g.fillStyle = '#9a8566'; g.fillRect(0, 0, W, H); let y = 0;
    while (y < H) { const h = Math.round(H * (0.035 + r() * 0.045)); let x = -r() * 120;
      while (x < W) { const L = W * (0.14 + r() * 0.42), v = (r() - 0.5) * 34, w = r() < 0.12 ? -26 : 0;
        g.fillStyle = `rgb(${238 + v + w | 0},${212 + v * 0.9 + w | 0},${166 + v * 0.8 + w * 1.2 | 0})`; g.fillRect(x + 1, y + 1, L - 2, h - 2);
        g.fillStyle = 'rgba(255,248,230,0.35)'; g.fillRect(x + 1, y + 1, L - 2, 2); g.fillStyle = 'rgba(70,52,34,0.22)'; g.fillRect(x + 1, y + h - 4, L - 2, 3);
        for (let k = 0; k < L / 9; k++) { g.fillStyle = r() < 0.5 ? 'rgba(120,96,66,0.22)' : 'rgba(255,250,236,0.25)'; g.fillRect(x + r() * L, y + 2 + r() * (h - 5), 2 + r() * 7, 1 + r() * 2); }
        x += L; } y += h; } }, [1, 1]);
}function texSlats(c1, c2, n = 8) { return canvasTex(256, 256, (g, W, H) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * W / n, 0, W / n, H); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect((i + 1) * W / n - 3, 0, 3, H); } }, [1, 1]); }
function texOak() { return canvasTex(512, 512, (g, W, H) => { const r = R(71); for (let row = 0; row < 8; row++) { let x = -r() * 200; while (x < W) { const L = 160 + r() * 220, v = (r() - 0.5) * 30;
  g.fillStyle = `rgb(${172 + v | 0},${118 + v * 0.8 | 0},${78 + v * 0.6 | 0})`; g.fillRect(x, row * H / 8, L - 2, H / 8 - 2);
  for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(90,50,25,0.12)'; g.fillRect(x, row * H / 8 + r() * H / 8, L, 1); } x += L; } } }, [1, 1]); }
function texBoards(c, seed) { return canvasTex(256, 256, (g, W, H) => { const r = R(seed); for (let i = 0; i < 8; i++) { const v = (r() - 0.5) * 24; g.fillStyle = `rgb(${c[0] + v | 0},${c[1] + v * 0.8 | 0},${c[2] + v * 0.6 | 0})`; g.fillRect(0, i * H / 8, W, H / 8 - 2);
  for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(r() * W, i * H / 8 + r() * H / 8, 40 + r() * 80, 1); } } }, [1, 1]); }
function texLattice() { return canvasTex(128, 128, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = '#ffffff'; for (let k = 0; k < 128; k += 32) { g.fillRect(k, 0, 5, H); g.fillRect(0, k, W, 5); } }, [1, 1]); }
function texFrond() { return canvasTex(128, 512, (g, W, H) => { g.clearRect(0, 0, W, H); g.strokeStyle = '#3d6a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 0); g.stroke();
  for (let y = 12; y < H - 8; y += 10) { const s = Math.sin(Math.PI * (1 - y / H)) * W * 0.48 + 4; g.fillStyle = y % 20 ? '#4f8a36' : '#3f7a2c';
    g.beginPath(); g.moveTo(W / 2, y + 6); g.lineTo(W / 2 - s, y); g.lineTo(W / 2 - s + 4, y - 4); g.lineTo(W / 2, y); g.fill(); g.beginPath(); g.moveTo(W / 2, y + 6); g.lineTo(W / 2 + s, y); g.lineTo(W / 2 + s - 4, y - 4); g.lineTo(W / 2, y); g.fill(); } }); }
function texLeaf(col) { return canvasTex(128, 256, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = col; g.beginPath(); g.moveTo(W / 2, H); g.bezierCurveTo(0, H * 0.6, W * 0.1, H * 0.1, W / 2, 0); g.bezierCurveTo(W * 0.9, H * 0.1, W, H * 0.6, W / 2, H); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 4); g.stroke(); }); }
// lightbox: black box face, white text (+ optional sub-line), optional warm LED border
function signTex(text, { w, h, sub = null, font = '600', family = '"Century Gothic", "Segoe UI", sans-serif', fg = '#ffffff', bg = '#0c0c0c', border = null, px = 1024, vertical = false } = {}) {
  const W0 = px, H0 = Math.round(px * h / w);
  return canvasTex(W0, H0, (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (border) { g.strokeStyle = border; g.lineWidth = Math.max(4, H * 0.05); g.strokeRect(g.lineWidth, g.lineWidth, W - 2 * g.lineWidth, H - 2 * g.lineWidth); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vertical) { g.save(); g.translate(W / 2, H / 2); g.rotate(Math.PI / 2); let fs = W * 0.5; g.font = `${font} ${fs}px ${family}`; while (g.measureText(text).width > H * 0.8) { fs -= 2; g.font = `${font} ${fs}px ${family}`; } g.fillText(text, 0, 0); g.restore(); return; }
    let fs = H * (sub ? 0.5 : 0.62); g.font = `${font} ${fs}px ${family}`; while (g.measureText(text).width > W * 0.86 && fs > 8) { fs -= 2; g.font = `${font} ${fs}px ${family}`; }
    g.fillText(text, W / 2, H * (sub ? 0.42 : 0.52));
    if (sub) { let f2 = H * 0.15; g.font = `500 ${f2}px ${family}`; g.globalAlpha = 0.85; g.fillText(sub, W / 2, H * 0.78); g.globalAlpha = 1; } });
}

// ---------------------------------------------------------------- LOGOS (owner rule 18/12: logos are COPIED as drawn vector shapes, never photo crops)
// Pinecone mark (OWNER1812_25 lightbox, _11/_22 vertical sign, _28 backbar sign, _07 "Cocktail Garden" box): a small domed cap with a
// stub on top, under it 5 stacked downward-curved scale bands that narrow to a point (white on black/brown).
export function drawPinecone(g, cx, cy, s, col = '#ffffff') {
  g.save(); g.fillStyle = col; g.strokeStyle = col;
  g.beginPath(); g.ellipse(cx, cy - s * 0.30, s * 0.30, s * 0.17, 0, Math.PI, 0); g.closePath(); g.fill();          // cap
  g.fillRect(cx - s * 0.03, cy - s * 0.53, s * 0.06, s * 0.08);                                                       // stub
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) { const y = cy - s * 0.17 + k * s * 0.135, w = s * 0.36 * (1 - k * 0.16), d = s * (0.06 + 0.012 * k);
    g.lineWidth = s * 0.075; g.beginPath(); g.moveTo(cx - w, y); g.quadraticCurveTo(cx, y + d * 2.2, cx + w, y); g.stroke(); }
  g.beginPath(); g.moveTo(cx - s * 0.06, cy + s * 0.42); g.lineTo(cx, cy + s * 0.52); g.lineTo(cx + s * 0.06, cy + s * 0.42); g.fill();   // tip
  g.restore();
}
const DFONT = '"Century Gothic", "Questrial", "Segoe UI", sans-serif';   // INFERRED match for the round geometric "Drinkery" letters
// logo sign: [pinecone] Drinkery (+ sub-line); horizontal or vertical (text rotated, mark on top: OWNER1812_11/_22)
export function logoSignTex({ w, h, text = 'Drinkery', sub = null, bg = '#121010', fg = '#ffffff', border = null, vertical = false, weight = '400', px = 1024, mark = true, markCol = null } = {}) {
  const W0 = px, H0 = Math.round(px * h / w);
  return canvasTex(W0, H0, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (border) { g.strokeStyle = border; const lw = Math.max(3, Math.min(W, H) * 0.035); g.lineWidth = lw; g.strokeRect(lw * 2, lw * 2, W - lw * 4, H - lw * 4); }
    g.fillStyle = fg; g.textBaseline = 'middle';
    if (vertical) {
      const s = W * 0.5; if (mark) drawPinecone(g, W / 2, W * 0.55, s, markCol || fg);
      g.save(); g.translate(W / 2, H * 0.58); g.rotate(Math.PI / 2); let fs = W * 0.52; g.font = `${weight} ${fs}px ${DFONT}`;
      while (g.measureText(text).width > H * 0.7) { fs -= 2; g.font = `${weight} ${fs}px ${DFONT}`; } g.textAlign = 'center'; g.fillText(text, 0, 0); g.restore(); return;
    }
    const s = H * (sub ? 0.62 : 0.72); let fs = H * (sub ? 0.46 : 0.58); g.font = `${weight} ${fs}px ${DFONT}`;
    const avail = W * 0.86 - (mark ? s * 0.9 : 0); while (g.measureText(text).width > avail && fs > 8) { fs -= 2; g.font = `${weight} ${fs}px ${DFONT}`; }
    const tw = g.measureText(text).width, total = tw + (mark ? s * 0.9 : 0), x0 = (W - total) / 2;
    if (mark) drawPinecone(g, x0 + s * 0.35, H * (sub ? 0.45 : 0.5), s, markCol || fg);
    g.textAlign = 'left'; g.fillText(text, x0 + (mark ? s * 0.9 : 0), H * (sub ? 0.40 : 0.53));
    if (sub) { const f2 = H * 0.13; g.font = `500 ${f2}px ${DFONT}`; g.globalAlpha = 0.9; g.textAlign = 'left';
      g.fillText(sub.split('').join(String.fromCharCode(8202)), x0 + (mark ? s * 0.9 : 0) + 2, H * 0.74); g.globalAlpha = 1; }
  });
}

let _reg = null;   // physics registered by the previous build (idempotent rebuilds)
// k1 true scale (owner 18/12): frontage = MIYAEN's frontage (game miyDbg L = 11.70 m); anchor at the MIYAEN wing end.
export const DRK_FW = 11.70, DRK_ANCHOR = 'miyaen', DRK_UPGAP = 0.47;
export const DRK_FLAG = false;   // k2 gate g29 #2: the VN flag is only in the undated Street View captures (37, day refs); the 2025 night photos and the Dec 2026 latest_01 (Christmas tree at that pier) show none -> off (seasonal / holiday flag)
function registerPhys(phys, walls, vols) {   // k2: vols = array of forced volumes (GF, stair, 1F)
  if (_reg) { const old = new Set(_reg.walls), ov = new Set(_reg.vols); phys.walls = phys.walls.filter(w => !old.has(w));
    for (const [k, a] of phys.wallHash) { const f = a.filter(w => !old.has(w)); if (f.length) phys.wallHash.set(k, f); else phys.wallHash.delete(k); }
    phys.volumes = phys.volumes.filter(v => !ov.has(v)); }
  const before = phys.walls.length; for (const w of walls) phys.addWall(...w);
  _reg = { walls: phys.walls.slice(before), vols: vols.map(v => phys.addVolume(v)) };
}

/**
 * @param o.sx      OTR mirror sign (local x -> x * sx)
 * @param o.hw,D,GX1,TY,CEIL,TD   OTR lot frame values
 * @param o.toW,inv OTR raw frame functions (pre-mirror local <-> world), o.Y0 world y of local 0, o.phys PhysWorld, o.atmo atmosphere
 */
export function buildDrinkery(o) {
  const { sx = 1, hw, D, GX1, TY = 0.5, CEIL = -0.2, TD = 2, Y0 = 0, toW = null, inv = null, phys = null, atmo = null } = o;
  const X = (x) => x * sx;
  const grp = new THREE.Group(); grp.name = 'drinkery';
  const B = new Builder();
  const box = (m, x0, x1, y0, y1, z0, z1, uv = 1) => B.box(m, X((x0 + x1) / 2), (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, z1 - z0, 0, 0, 0, uv);
  const geoAt = (m, g, x, y, z) => B.geo(m, g.translate(X(x), y, z));
  const rp = R(6901);

  // ---------------------------------------------------------------- key dimensions (survey §2/§3)
  // TRUE SCALE (k1, 18/12, owner: "bạn đang làm nó nhỏ hơn bình thường" + "bề ngang của drinkery bằng với cả miyaen"):
  // frontage FW = MIYAEN's frontage 11.70 m (game miyDbg L); the OSM lot (GX1..hw = 7.76 m) is too narrow. Old-frame x values
  // (fitted to the photos at 7.76 m) are mapped by S(x) = DX0 + (x - GX1) * K, so photo proportions are kept. Heights from the
  // photo ratios (OWNER1812_37 / _07 / _01: frontage / opening head = 4.0-4.1, soffit = 1.1 x head, box = 1.2 x soffit height).
  const OLD_GX1 = -2.2788365553281436, OLD_HW = 5.478836555328144;   // the old OSM lot-69 frame the photo fits were made in (fixed, independent of OTR's later values)
  const DX0o = OLD_GX1, K = DRK_FW / (OLD_HW - OLD_GX1);
  // anchor 'miyaen' (owner decision a, 18/12): the uphill end touches MIYAEN's white wing end (u -1.4 = world (-293.65, -207.55)),
  // which is DRK_UPGAP = 0.47 m uphill of the old OSM lot edge hw; 11.70 m downhill from there. o.otrShift = local-x shift that
  // OTR applies to its own frame (0 if OTR moves only its geometry), compensated so DRINKERY stays put in the world.
  const otrShift = o.otrShift || 0, XM = OLD_HW + DRK_UPGAP - otrShift;
  const DX0 = DRK_ANCHOR === 'miyaen' ? XM - DRK_FW : OLD_GX1 - otrShift, DX1 = DX0 + DRK_FW, t = 0.25, IX0 = DX0 + t, IX1 = DX1 - t, ZB = D - t;
  const S = (x) => DX0 + (x - DX0o) * K;
  const FZ = 4.4;                                    // depth of the 2-storey front block (INF; = OTR gfZ1)
  const F1 = 4.1, FH = 3.0, NF = 1, ROOF = F1 + NF * FH, EAVE = ROOF;   // k1: 1F floor 4.1 (slab 3.7-3.9 + band), flat top ~7.1   // REBUILD 18/12: ONE low upper storey behind the black box, FLAT roof deck with potted trees (OWNER1812_01: sky + roof plants above the box top; _03, _15: no tile roof seen from the street). Supersedes the INFERRED tile mono-pitch (g15).   // GF + ONE screened upper storey, roof 7.5, top band to 7.9 (OWNER day street-level ref: sky above the top band; structure only)
  // REBUILD 18/12 (OWNER1812_01/_02/_03/_07/_15/_25): opening head TY+2.2 (compromise: _07 widths/heights give 1.95 m, people in _03 give ~2.6 m), brick top WT, black slab top SLB, planter band top BAND, top frame TOPF
  const HEAD = TY + 2.9, WT = TY + 3.2, SLB = WT + 0.2, BAND = SLB + 0.95, TOPF = WT + 3.6, CAN = WT - 0.1, PAVE = 0.3, PLT = TY + 0.55;   // k1 true scale (was HEAD TY+2.2, WT 3.0, SLB 3.2, BAND 4.0, TOPF 6.0); CAN = GF ceiling inside the front zone
  const oL1 = DX1 - 0.53 * K, oL0 = S(2.0), oR1 = S(1.2), oR0 = DX0 + 0.3 * K, xPost = S(2.88), xD0 = S(2.08);   // piers 0.53 | LEFT opening 2.95 (window A + door) | pier 0.8 | RIGHT opening 2.93 | pier 0.55 (OWNER1812_07 / _01)
  const xA0 = xPost, xPierU = oL1;   // legacy names (interior / physics)
  const DZ = 9.0, DAIS = TY + 0.3;                   // dais front edge and top (f07)
  const RH0 = 5.6, RH1 = 4.1;                        // lean-to hall roof underside at z FZ / at the back wall (f07, f23)
  const roofY = (z) => RH0 + (RH1 - RH0) * (z - FZ) / (ZB - FZ);
  const BARX0 = 3.55, BARX1 = 4.15, BARZ0 = 2.0, BARZ1 = 6.8;   // bar counter (f13-f16)
  const KX0 = 3.0, KZ0 = 7.4;                        // kitchen block x KX0..IX1, z KZ0..DZ (f05, INF position)
  const SX_ = hw - 0.2 - 1.15, PZ_ = D - 0.2 - 1.85, WZ = 9.4;   // OTR ceiling-well limits (onTheRocks.js section 1)
  const gz = -1.3, SCRZ = gz + 1.2, BOX0 = DX0 - 1.4, BOX1 = DX1 + 0.45 * K, LEDX = [5.62, 3.83, 2.15, 0.52, -1.15, -2.78].map(S).map((x, i) => i === 5 ? DX0 - 1.35 : x);   /* k6 g37 (1): box end DX0-1.4, tube 6 at the end (06 x 290 -> 357, day_front last post 703 -> 750) */   /* k5 g35 (1): k4 cut REJECTED - latest_01 soffit covers the cage: box end DX0-0.9, tube 6 at the end, no brown panel */   /* k4 g32b (ARCH-OTR raycast, main): the 1.2 m black overhang over the cage read as a dark tower in 15/day_right -> box ends 0.25 past DX0 + a NARROW brown panel; tube 6 sits on that panel */   /* k3 g30 (11): 6th tube back at its k1 spot (01 was +0.6 col), the box end stays over the cage tower */   /* k2 gate g28 (OTR 06): the box projects over the whole Drinkery-side cage tower (OTR SX1..GX1 = DX0-1.2..DX0, = left third of the cage), 6th tube at its end */   // k1: soffit 1.3 deep, overhang 0.9 over the OTR cage   // gate g21d B1/B2: 2025 photos 01/15 win -> box overhangs the GF right end by 0.6 over the OTR cage + 6th tube at the right corner; upper box front / screen plane / ends; LED tubes (OWNER1812_01 + _07 averaged) //   // 6 equal screen/planter bays of 1.29 m between timber posts (OWNER day ref: 5 boxes in frame + 1 off the left edge); LED tubes on every 2nd post: 2.92 sits over the 69 pier edge (f27 right tube, f29 centre tube), 2.6 m spacing (f27)

  // ---------------------------------------------------------------- materials (sampled hexes: survey §2)
  const T = {
    brickRed: texBrick([128, 100, 72], '#5e5040', 31), brickPale: texBrick([205, 190, 160], '#a89a84', 32, 22), oak: texOak(),
    boards: texBoards([70, 50, 38], 33), pine: texBoards([192, 170, 130], 34), slats: texSlats('#5c4a39', '#4a3a2c'), door: texSlats('#7c4c32', '#6e422c', 10),
    lattice: texLattice(), frond: texFrond(), leafG: texLeaf('#3f7a34'), leafR: texLeaf('#8a2a3a'), counter: texSlats('#7a2436', '#5e1a2a', 12),
  };
  T.boards.repeat.set(1, 1);
  const M = {
    render: pbr('stucco', { color: 0x2e2e30 }), black: std(0x141519, { roughness: 0.7 }), fascia: std(0x1d1a1c, { roughness: 0.6 }),
    concrete: pbr('concrete', { color: 0xa68e6c }), concreteIn: pbr('concrete', { color: 0x6e6252 }),
    stoneStep: pbr('stone', { color: 0xa5927d }), cobble: pbr('stone', { color: 0xbe9f77 }), planter: pbr('concrete', { color: 0x8a7a66 }),
    stonePier: pbr('stone', { color: 0x8e8a82 }), tileW: pbr('sidewalk', { color: 0xf0eee8 }), slab: pbr('sidewalk', { color: 0xc8b89a }),
    brickRed: new THREE.MeshStandardMaterial({ map: T.brickRed, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.brickRed, emissiveIntensity: 0 }),
    brickPale: new THREE.MeshStandardMaterial({ map: T.brickPale, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.brickPale, emissiveIntensity: 0 }),
    oak: new THREE.MeshStandardMaterial({ map: T.oak, roughness: 0.45, emissive: 0xffffff, emissiveMap: T.oak, emissiveIntensity: 0 }),
    boards: new THREE.MeshStandardMaterial({ map: T.boards, roughness: 0.85, emissive: 0xffffff, emissiveMap: T.boards, emissiveIntensity: 0 }),
    pine: new THREE.MeshStandardMaterial({ map: T.pine, roughness: 0.7, emissive: 0xffffff, emissiveMap: T.pine, emissiveIntensity: 0 }),
    rafter: std(0x3a2a20, { roughness: 0.8, emissive: 0x3a2a20 }), post: std(0x2e2119, { roughness: 0.8 }), tileRoof: pbr('roof_tile', { color: 0xa07860 }), beam: std(0x5a3a22, { roughness: 0.75, emissive: 0x5a3a22 }),
    slats: new THREE.MeshStandardMaterial({ map: T.slats, roughness: 0.85 }), doorSlat: new THREE.MeshStandardMaterial({ map: T.door, roughness: 0.7 }),
    counter: new THREE.MeshStandardMaterial({ map: T.counter, roughness: 0.6, emissive: 0xffffff, emissiveMap: T.counter, emissiveIntensity: 0 }),
    top: std(0x231a14, { roughness: 0.35 }), steel: std(0x18191a, { roughness: 0.45, metalness: 0.7 }), roofMetal: pbr('roof_metal', { color: 0x4a4a4a }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa8b8b6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }),
    lattice: new THREE.MeshStandardMaterial({ color: 0x141414, map: T.lattice, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }),
    winWarm: glow(0x6a5038, 0xffb466, { roughness: 0.3 }), globe: glow(0xffe2a0, 0xffc070), led: glow(0xf4f6ff, 0xf2f4ff), ledT: glow(0x937f67, 0xf2f4ff, { roughness: 0.85 }),   /* k5 g35 (2): facade tubes = brown timber by day (#937f67), white only when lit */
    pend: glow(0xf0dcc0, 0xffc880, { side: THREE.DoubleSide, roughness: 0.6 }), purple: glow(0x5a2a8a, 0x9a3cff), magenta: glow(0xe8d8ff, 0xc040ff),
    shelfLed: glow(0xfffaf0, 0xfff2d8), candle: glow(0xffe2b0, 0xffa040),
    bottleA: glow(0x9a5a1c, 0x7a3a0a, { roughness: 0.1 }), bottleG: glow(0x2a5a2a, 0x1a4a1a, { roughness: 0.1 }), bottleC: glow(0xd8e4e4, 0x9aaab0, { roughness: 0.05 }), bottleB: glow(0x2a6aa8, 0x1a5a9a, { roughness: 0.1 }),
    chair: std(0x17161a, { roughness: 0.55 }), seatP: std(0x4a2a5a, { roughness: 0.7 }), stoolW: std(0x8a6a4c, { roughness: 0.6 }), canvas: std(0xf3f0e8, { roughness: 0.9, side: THREE.DoubleSide }), cushion: std(0x6a4a32),
    frond: new THREE.MeshStandardMaterial({ map: T.frond, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x1a3a10, emissiveIntensity: 0 }),
    leafG: new THREE.MeshStandardMaterial({ map: T.leafG, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x1a3a10, emissiveIntensity: 0 }),
    leafR: new THREE.MeshStandardMaterial({ map: T.leafR, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }),
    trunk: std(0x3a2a1e, { roughness: 0.95 }), soil: std(0x2a2018, { roughness: 1 }), pot: std(0xcfc6b8), yucca: std(0x4f7a3a, { side: THREE.DoubleSide }),
    vitrineBase: std(0x2a201a, { roughness: 0.8 }), pothos: new THREE.MeshStandardMaterial({ map: T.leafG, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, color: 0x88cc66 }),
  };
  // REBUILD 18/12 materials (OWNER1812): whitewashed brick (_07 #c9bfae lit / _25 day #d8cfbf), black steel, charred timber,
  // black stone-tile planters (_25, _27: 0.15 m square split-face tiles), clay terrace tiles (_25, _03), dark checker screen glass
  T.brickW = texLedge(41);   // k10 g44 (1): piers are cream split-stone strips, not brick   // k3 g30: lighter pinkish-grey brick (07 #675c5d night, 37 #9f8c76 day)   // k2 gate g24 #5: sand/beige brick (OWNER1812_37 day, _01)
  T.charred = texBoards([38, 32, 28], 42);
  T.stoneBlk = canvasTex(256, 256, (g, W, H) => { const r = R(43); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const v = (r() - 0.5) * 22 | 0; g.fillStyle = `rgb(${122 + v},${108 + v},${92 + v})`; g.fillRect(i * W / 6 + 1, j * H / 6 + 1, W / 6 - 2, H / 6 - 2);
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '160,160,160'},0.12)`; g.fillRect(i * W / 6 + r() * W / 6, j * H / 6 + r() * H / 6, 6, 3); } } g.fillStyle = 'rgba(0,0,0,0.5)'; }, [1, 1]);
  T.paving = canvasTex(256, 256, (g, W, H) => { const r = R(44); g.fillStyle = '#7e6656'; g.fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = (r() - 0.5) * 22 | 0; g.fillStyle = `rgb(${184 + v},${160 + v},${132 + v})`; g.fillRect(i * W / 4 + 2, j * H / 4 + 2, W / 4 - 4, H / 4 - 4);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,50,40' : '230,215,190'},0.14)`; g.fillRect(i * W / 4 + r() * W / 4, j * H / 4 + r() * H / 4, 4 + r() * 10, 2 + r() * 5); } } }, [1, 1]);   // k3 gate g30 (1): warm tan stone tiles (ref #a68675 night / #b8a68a day); the g24 'grey' was wrong
  Object.assign(M, {
    brickW: new THREE.MeshStandardMaterial({ map: T.brickW, roughness: 0.92, emissive: 0xffffff, emissiveMap: T.brickW, emissiveIntensity: 0 }),
    steelM: std(0x141414, { roughness: 0.55, metalness: 0.5 }),
    charred: new THREE.MeshStandardMaterial({ map: T.charred, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.charred, emissiveIntensity: 0 }),
    stoneBlk: new THREE.MeshStandardMaterial({ map: T.stoneBlk, roughness: 0.85, emissive: 0xffffff, emissiveMap: T.stoneBlk, emissiveIntensity: 0 }),
    paving: new THREE.MeshStandardMaterial({ map: T.paving, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.paving, emissiveIntensity: 0 }),
    floorD: std(0x3a3836, { roughness: 0.8 }), postT: std(0x7a6650, { roughness: 0.85 }),   // k1: weathered timber posts (OWNER1812_37)
    screenGl: std(0x101214, { roughness: 0.15, metalness: 0.4, emissive: 0x2a1c10, emissiveIntensity: 0 }),
    timberSq: new THREE.MeshStandardMaterial({ map: T.oak, roughness: 0.6, emissive: 0xffffff, emissiveMap: T.oak, emissiveIntensity: 0 }),
    lampOut: glow(0xb89a6a, 0xffb060, { side: THREE.DoubleSide, roughness: 0.75 }),   // k3 g30: warm white-amber round rattan
    soffitB: std(0x6e4a2e, { roughness: 0.8, emissive: 0x6e4a2e, emissiveIntensity: 0 }),   // k3 g30 (3): brown timber-slat soffit under the box (07, 25)   // k2 gate g24 #4: amber rattan pinecone lamps (_07, _03)
    timberL: std(0xb89a72, { roughness: 0.75, emissive: 0x3a2a18, emissiveIntensity: 0 }),   // k2: light timber screen frame (OWNER1812_37)
  });
  T.brickW.repeat.set(1, 1); M.brickW2 = M.brickW.clone();
  // night wash on the street front (canopy downlights + spill from the glazing; no point lights): self-light from each own map
  const wash = [[M.concrete, 0.5], [M.slats, 0.55], [M.brickPale, 0], [M.brickRed, 0], [M.planter, 0.5], [M.stoneStep, 0.6], [M.cobble, 0.6], [M.slab, 0.6], [M.stonePier, 0.3], [M.doorSlat, 0.5], [M.brickW, 0.13], [M.brickW2, 0.13], [M.stoneBlk, 0.35], [M.paving, 0.45], [M.charred, 0.5], [M.canvas, 0.45]];
  for (const [m] of wash) if (!m.emissiveMap) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; }

  // =====================================================================================================================
  // 1. SLAB over the OTR bar (keeps OTR's ceiling well: rear floor underside >= TY) + floors
  // =====================================================================================================================
  // the GF slab y CEIL..TY (= the bar's ceiling, incl. its well) stays in onTheRocks.js (coordinator split 17/12); DRINKERY
  // builds only above it: the dais block TY..DAIS. CONFLICT (sent to main): OTR's well rises to +0.95 over z 9.94..12.74,
  // the video shows ONE ~0.3 m step (f07) -> dais top 0.8; OTR asked to cap its well at <= TY.
  box(M.render, DX0, DX1, TY - 0.3, TY - 0.01, 0, D, 2);                    // k1: own GF slab over the whole true-width lot (OTR's slab covers only the old OSM lot)
  // k2: the old video-era dais / oak floor / lean-to shell / interior (sections 1b, 2, 5) are replaced by drinkeryInterior.js (2 floors, truss hall)

  // =====================================================================================================================
  // 3. STREET FRONT — REBUILD 18/12 from the OWNER1812 photos (DRINKERY_BUILD.md "REBUILD 18/12" plan table).
  //    Seen from the street: LEFT = uphill (+x). Whitewashed brick GF wall with TWO big black-steel-framed openings:
  //    LEFT opening = fern planter window A + the entry (timber pivot leaf + black steel leaf with OPEN) + "Drinkery" box sign;
  //    brick pier with the "69 | Trương Công Định" plate; RIGHT opening = glazed bay B over a black stone planter.
  //    Widths: OWNER1812_07 (straight-on, brick 45-635 px = 7.76 m) and _01 (brick 100-595 px) agree within 0.1 m.
  //    Heights: _07/_02 (opening head TY+2.2, wall top 3.0, planter top TY+0.55, one low step 0.3 -> 0.5).
  // =====================================================================================================================
  const T_ = 0.3;                                           // brick wall thickness (z 0..T_)
  const sw = { L0: oL0, L1: oL1, R0: oR0, R1: oR1 };
  // whitewashed brick wall: piers full height, brick over the openings up to WT
  box(M.brickW, oL1, DX1, PAVE, WT, 0, T_, 0.8);                               // left (uphill) pier 0.53 m (_07 45-85 px, _01 100-135 px)
  box(M.brickW2, oR1, oL0, PAVE, WT, 0, T_, 0.8);   /* k12 g50 (4): mid pier under the deep box gets its own brighter day fill */                               // middle pier 0.8 m with the 69 plate (_07 312-372 px)
  box(M.brickW, oR0 - 0.45, oR0, PAVE, WT, 0, T_, 0.8); box(M.brickW, oR0 - 0.75, oR0 - 0.45, PAVE, WT, -0.02, 0.12, 0.8);   /* k8 g40 (2): 02 pier face 0.76 m (105 px/m): 0.3 m brick skin in front of the cage line (cage is OTR's, via main) */   /* k6 g37 (3): 02 lit face 40 -> 80 px */   /* k5 g35 (5): 02 pier 45 -> 80 px: face 0.27 m, its downhill return (x oR0-0.27, z 0..0.3) shows over the recess */ box(M.brickW, DX0, oR0, WT - 0.25, WT, 0, T_, 0.8);   /* k3 g30 (10): face 0.15 + return; band over the recess */                               // right (downhill) pier 0.55 m, against the OTR cage (_07 595-635 px)
  box(M.brickW, oR0, oR1, HEAD + 0.1, WT, 0, T_, 0.8); box(M.brickW, oL0, oL1, HEAD + 0.1, WT, 0, T_, 0.8);   // brick lintel band (_07 207-222 px)
  box(M.brickW, DX1 - 0.25, DX1, PAVE, WT, T_, 2.2, 0.8);                       // pier returns (uphill party wall face behind the vitrine)
  // black steel opening frames (0.1 m face, full wall depth) + a black head band inside each opening (_07 222-250 px)
  for (const [a, b] of [[oL0, oL1], [oR0, oR1]]) {
    box(M.steelM, a, b, HEAD, HEAD + 0.1, -0.03, T_, 1);
    box(M.steelM, a - 0.0, a + 0.1, PAVE, HEAD + 0.1, -0.03, T_, 1); box(M.steelM, b - 0.1, b, PAVE, HEAD + 0.1, -0.03, T_, 1);
    box(M.charred, a + 0.1, b - 0.1, HEAD - 0.34, HEAD, 0.05, 0.12, 1);          // dark timber-board head (OWNER1812_25 top)
  }
  // step + terrace: ONE low pale stone step along the whole front (OWNER1812_07 372-385 px, _25 bottom-left), terrace paving at
  // PAVE in front (pale clay tiles _25, _03); the kerb drop to the street edge at -TD (_03, _04). No wide stair (gate g19 S3).
  box(M.stoneStep, DX0, DX1, PAVE - 0.02, TY, -0.32, 0, 1);
  { const L = TD - 0.32, a = Math.atan2(PAVE - 0.05, L); B.box(M.paving, X((DX0 + DX1) / 2), (0.05 + PAVE) / 2 - 0.3, -(TD + 0.32) / 2, DX1 - DX0, 0.6, L / Math.cos(a), 0, -a, 0, 1); }   // terrace paving sloping 0.05 (kerb) -> PAVE (step): _03, _04 show a low kerb, no stair
  terraceProps(B, { canvas: M.canvas, steel: M.chair, leather: std(0x6a3a26, { roughness: 0.6 }), table: M.chair }, X, (z) => z > -0.32 ? TY : 0.05 + (PAVE - 0.05) * (z + TD) / (TD - 0.32), S, 1.2);   // white canvas chairs, tables, menu stand (drinkeryProps.js)
  // --- window A (left opening, uphill part): black stone planter at the street line, tree ferns + broad leaves spilling out
  //     past the opening (OWNER1812_25, _07, _03), inner black-framed glass 1.25 m back (_25 shows no outer glass).
  const AX0 = xPost + 0.07, AX1 = oL1 - 0.1;
  box(M.stoneBlk, AX0, AX1, PAVE - 0.02, PLT, -0.06, 0.2, 1); box(M.stoneBlk, AX0, AX1, TY - 0.2, PLT - 0.15, 0.2, 1.25, 1);
  box(M.soil, AX0 + 0.05, AX1 - 0.02, PLT - 0.15, PLT - 0.12, 0.2, 1.2);
  box(M.glass, AX0, AX1, PLT - 0.15, HEAD - 0.34, 1.25, 1.27); for (const x of [AX0, (AX0 + AX1) / 2, AX1]) box(M.steelM, x - 0.03, x + 0.03, PLT - 0.15, HEAD - 0.34, 1.23, 1.29);
  // --- entry: black steel post with the window, timber pivot leaf (open ~70 deg in), black steel leaf/jamb with OPEN (_07, _04, _25)
  box(M.steelM, xPost, xPost + 0.07, PAVE, HEAD, 0.0, T_, 1);
  box(M.steelM, oL0 + 0.1, xD0, TY, HEAD, 0.02, 0.1, 1);                       // black jamb leaf on the pier side
  box(M.floorD, xD0, xPost, TY - 0.01, TY + 0.005, 0.0, 2.2, 1);              // dark threshold mat / vestibule floor (_25)
  // timber pivot leaf (vertical boards, _07 228-250 px brown, _25 brown strip at the post): hinge at the window-A post, open ~70 deg
  // inward while the venue is open (17-01 h), shut by day
  const DH = (HEAD - TY) * 0.79, doorPivot = new THREE.Group(); doorPivot.position.set(X(xPost - 0.02), TY + 0.01 + DH / 2, 0.2); grp.add(doorPivot);
  { const w = xPost - xD0 - 0.04, g = new THREE.BoxGeometry(w, DH, 0.05); g.translate(-sx * w / 2, 0, 0); doorPivot.add(new THREE.Mesh(g, M.doorSlat)); }
  const DOOR_SHUT = 0, DOOR_OPEN = 1.2 * sx;
  // --- bay B (right opening): black stone planter 0.8 deep, glass behind the plants, inner stone wall under the glass (_02, _27)
  const BX0 = oR0 + 0.1, BX1 = oR1 - 0.1;
  box(M.stoneBlk, BX0, BX1, PAVE - 0.02, PLT, -0.06, 0.15, 1); box(M.stoneBlk, BX0, BX1, TY - 0.2, PLT - 0.1, 0.15, 0.85, 1);
  box(M.soil, BX0 + 0.04, BX1 - 0.04, PLT - 0.1, PLT - 0.08, 0.15, 0.8);
  box(M.glass, BX0, BX1, PLT - 0.1, HEAD - 0.34, 0.85, 0.87);
  for (let k = 0; k <= 3; k++) { const x = BX0 + (BX1 - BX0) * k / 3; box(M.steelM, x - 0.025, x + 0.025, PLT - 0.1, HEAD - 0.34, 0.83, 0.89); }   // 3 panes (_02 mullions)
  box(M.steelM, BX0, BX1, PLT - 0.13, PLT - 0.08, 0.83, 0.89); box(M.stoneBlk, BX0, BX1, TY, PLT - 0.1, 0.87, 1.0, 1);   // inner face (_27)
  // planting (cards): tree ferns + broad leaves in A, papyrus / grasses + monstera in B
  const fern = (x, z, h, y0) => { geoAt(M.trunk, new THREE.CylinderGeometry(0.05, 0.08, h, 7), x, y0 + h / 2, z);
    for (let k = 0; k < 10; k++) { const g = new THREE.PlaneGeometry(0.45, 1.3, 1, 4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 0.65) / 1.3; p.setZ(i, -0.4 * v * v); } g.translate(0, 0.65, 0); g.rotateX(-(0.6 + rp() * 0.5)); g.rotateY(k * 0.628 + rp() * 0.3);
      geoAt(M.frond, g, x, y0 + h, z); } };
  const bush = (x, z, n, mat, s, y0) => { for (let k = 0; k < n; k++) { const g = new THREE.PlaneGeometry(s * 0.5, s); g.translate(0, s / 2, 0); g.rotateX(-(0.2 + rp() * 0.9)); g.rotateY(rp() * 6.283); geoAt(mat, g, x + (rp() - 0.5) * 0.25, y0, z + (rp() - 0.5) * 0.25); } };
  const grass = (x, z, n, h, y0) => { for (let k = 0; k < n; k++) { const g = new THREE.PlaneGeometry(0.03, h); g.translate(0, h / 2, 0); g.rotateX(-(rp() - 0.5) * 0.6); g.rotateZ((rp() - 0.5) * 0.6); g.rotateY(rp() * 6.28); geoAt(M.yucca, g, x + (rp() - 0.5) * 0.3, y0, z + (rp() - 0.5) * 0.3); } };
  for (let x = AX0 + 0.35; x < AX1 - 0.1; x += 0.65) fern(x, 0.55 + rp() * 0.5, 1.0 + rp() * 0.6, PLT - 0.15);
  for (let x = AX0 + 0.15; x < AX1; x += 0.3) bush(x, 0.1 + rp() * 0.9, 6, rp() < 0.25 ? M.leafR : M.leafG, 0.5 + rp() * 0.35, PLT - 0.15);
  for (let x = BX0 + 0.2; x < BX1 - 0.1; x += 0.45) { bush(x, 0.45 + rp() * 0.25, 4, M.leafG, 0.55 + rp() * 0.3, PLT - 0.1); grass(x + 0.2, 0.4, 7, 0.5 + rp() * 0.4, PLT - 0.1); }
  for (const x of [BX0 + 0.9, BX0 + 2.0]) { geoAt(M.trunk, new THREE.CylinderGeometry(0.015, 0.015, 1.2, 5), x, PLT + 0.5, 0.5); for (let k = 0; k < 9; k++) { const g = new THREE.PlaneGeometry(0.04, 0.45); g.translate(0, 0.22, 0); g.rotateX(-1.1); g.rotateY(k * 0.7); geoAt(M.yucca, g, x, PLT + 1.1, 0.5); } }   // papyrus umbrellas (_27)

  // =====================================================================================================================
  // 4. UPPER BOX (OWNER1812_01, _03, _07, _15, _02): black steel slab over the GF (soffit of charred slats), then a deep black
  //    box spanning the FULL width (+0.3 m past the uphill party wall, +0.6 m over the OTR cage: _01 655 px, _15 312 px; gate g19 S1):
  //    a black planter band with trailing plants and the "Cocktail Garden" box sign, pinecone lamps in 3 rows in the open frame,
  //    the dark checker screen (black glass + timber squares) set back behind them, a top frame with copper "Drinkery" letters,
  //    6 full-height vertical white LED tubes on the front (_01 x 65/195/315/425/540/635 px, _07 145/285/430/575 px).
  // =====================================================================================================================
  box(M.steelM, BOX0, BOX1, WT, SLB, gz, T_, 1);                                // black steel slab over the GF
  for (let x = BOX0 + 0.04; x < DX1 - 0.1; x += 0.14) box(M.soffitB, x, x + 0.1, WT - 0.06, WT, gz + 0.04, T_ - 0.02, 1);
  { const tin = std(0x1c1d1f, { roughness: 0.55, metalness: 0.45 }); box(tin, DX1, BOX1, WT - 0.025, WT, gz + 0.02, T_, 1); for (let x = DX1 + 0.04; x < BOX1 - 0.02; x += 0.076) box(tin, x, x + 0.028, WT - 0.045, WT - 0.025, gz + 0.02, T_, 1); }   /* k12 g50 (3): overhang DX1..BOX1 is dark corrugated tin, not lit slats (otr_05) */   // charred slat soffit (_25 top)
  box(M.black, BOX0, BOX1, SLB, BAND, gz, gz + 0.06, 1);                       // planter band front (black)
  box(M.black, BOX0, BOX1, BAND - 0.06, BAND, gz, gz + 1.0, 1);                 // planter trough top lip
  box(M.soil, BOX0 + 0.05, BOX1 - 0.05, BAND - 0.03, BAND - 0.01, gz + 0.08, gz + 0.95);
  for (const x of [BOX0, BOX1]) box(M.black, x - 0.04, x + 0.04, SLB, TOPF, gz, SCRZ + 0.05, 1);   // box ends
  box(M.black, BOX0, BOX1, TOPF - 0.25, TOPF, gz, SCRZ + 0.05, 1);              // top frame
  for (const [x0, x1] of [[BOX0, DX0], [DX1, BOX1]]) box(M.black, x0, x1, SLB, TOPF, SCRZ + 0.05, SCRZ + 0.1, 1);   // k2: closed only at the overhangs; between DX0..DX1 the 1F front room glazing (drinkeryInterior.js) sits behind the screen
  // k3 screen (gate g30 (2), OWNER1812_37 / day_front): STAGGERED BLACK rectangular panels in brick bond (~1/8 bay wide, ~50 % open)
  // between the timber posts; no horizontal battens; the 1F glazing (interior) dark behind.
  { const y0 = BAND + 0.08, y1 = TOPF - 0.28, nr = 6, rh = (y1 - y0) / nr, pw = 0.32, zS = SCRZ - 0.03;
    for (let j = 0; j < nr; j++) { const yb = y0 + j * rh + 0.03, off = (j % 2) * pw;
      for (let x = BOX0 + 0.05 + off; x < BOX1 - 0.1; x += 2 * pw) box(M.black, x, Math.min(x + pw, BOX1 - 0.05), yb, yb + rh - 0.06, zS - 0.04, zS, 1); }
    box(M.black, BOX0, BOX1, y1, y1 + 0.03, zS - 0.04, zS, 1); }
  // hanging plants (gate g24 #3, _37/_01/_07): dense pothos + ferns over the band front, long strands down the band and over the screen
  for (let x = BOX0 + 0.15; x < BOX1 - 0.1; x += 0.22) { const hang = rp() < 0.8 ? 0.3 + rp() * 0.9 : 0;
    for (let k = 0; k < 5; k++) { const g = new THREE.PlaneGeometry(0.24, 0.3); g.rotateX(-0.4 - rp() * 0.8); g.rotateY(rp() * 6.28); geoAt(rp() < 0.5 ? M.pothos : M.frond, g, x + (rp() - 0.5) * 0.3, BAND + 0.1, gz + 0.1 + rp() * 0.8); }
    for (let s = 0; hang && s < hang; s += 0.11) { const g = new THREE.PlaneGeometry(0.15, 0.17); g.rotateY((rp() - 0.5) * 1.2); geoAt(M.pothos, g, x + Math.sin(s * 9) * 0.05, BAND - s, gz - 0.03); } }
  for (let x = BOX0 + 0.3; x < BOX1 - 0.2; x += 0.5 + rp() * 0.4) { const L = 0.4 + rp() * 1.3, z = SCRZ - 0.1;   // strands from the top frame down over the screen
    for (let s = 0; s < L; s += 0.12) { const g = new THREE.PlaneGeometry(0.14, 0.16); g.rotateY((rp() - 0.5) * 1.2); geoAt(rp() < 0.75 ? M.pothos : M.leafG, g, x + Math.sin(s * 7 + x) * 0.05, TOPF - 0.3 - s, z); } }
  // 6 vertical white LED tubes, slab top to the top frame, proud of the band (_01, _07)
  for (const x of LEDX) { box(M.postT, x - 0.1, x + 0.1, WT - 0.06, TOPF + 0.06, gz - 0.12, gz + 0.16, 1); box(M.ledT, x - 0.035, x + 0.035, WT - 0.06, TOPF, gz - 0.2, gz - 0.13); box(M.steelM, x - 0.045, x + 0.045, WT - 0.06, TOPF, gz - 0.13, gz - 0.12); }   // k3 g30 (8): tubes down to the box underside (02)   // k1: timber post on every tube line (OWNER1812_37 day: 6 timber posts / 5 planter boxes; _01 night: 6 tubes on them)
  // pinecone lamps in the open frame between band and screen: 3 rows (_07 y 45/75/105 px, _03)
  const lampCone = (x, y, z, s, mat) => { for (let k = 0; k < 4; k++) { const r = s * (0.5 + 0.5 * Math.sin(Math.PI * (k + 0.9) / 5)), g = new THREE.ConeGeometry(r, s * 0.7, 10, 1, true); g.rotateY(k * 0.6); geoAt(mat, g, x, y - k * s * 0.28, z); }
    geoAt(M.steelM, new THREE.CylinderGeometry(0.004, 0.004, TOPF - 0.25 - y), x, (TOPF - 0.25 + y) / 2, z); };
  const lampBall = (x, y, z, s) => { for (let k = 0; k < 6; k++) { const r = s * 0.5 * Math.sin(Math.PI * (k + 0.7) / 6.4) + 0.01, g = new THREE.ConeGeometry(r, s * 0.26, 10, 1, true); g.rotateY(k * 0.5); geoAt(M.lampOut, g, x, y - k * s * 0.15, z); }   // round rattan pinecone: stacked scale rings
    geoAt(M.steelM, new THREE.CylinderGeometry(0.004, 0.004, TOPF - 0.25 - y), x, (TOPF - 0.25 + y) / 2, z); };
  for (const [y, off] of [[TOPF - 0.62, 0], [TOPF - 1.02, 0.8]]) for (let k = 0; k < 8; k++) lampBall(BOX0 + 0.7 + off + k * (BOX1 - BOX0 - 2.1) / 7, y + (rp() - 0.5) * 0.08, gz + 0.55 + rp() * 0.1, 0.3);   // k3 g30 (4): ~16 round rattan pinecones in 2 rows in the upper third (07 y 60-110)

  // =====================================================================================================================
  // 6. SIGNS (text only): "Drinkery" lightbox over window A, "Cocktail Garden / Wine and Dine" on the 1F band, "69 | TCĐ"
  //    plaque, "Drinkery" lightbox over the backbar (f27, f29, f30, f15)
  // =====================================================================================================================
  const signs = [];
  const plane = (tex, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, roughness: 0.5 }));
    m.position.set(X(x), y, z); m.rotation.y = ry; grp.add(m); signs.push(m.material); return m; };
  const faceStreet = Math.PI, faceMinusX = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
  // REBUILD 18/12 street signs (logos drawn, owner rule):
  //  - "Drinkery" box sign hung inside the LEFT opening under the head, left part (OWNER1812_07 x 110-195 px, _25, _03): brown-black box
  //  - "Cocktail Garden / Wine and Dine" black box with a thin white border on the planter band (_07 322-395 px, y 147-170; _03)
  //  - "69 | Trương Công Định" plate on the middle pier (_07 318-370 px y 257-268, blue-white lit; _25 brown plank)
  //  - copper "Drinkery" letters on the top frame (_01 228-300 px, _03, _15)
  // k3 g30 (10): the board HANGS from the soffit near its front edge (04 '-1.8 col' = depth, 25 'up 1 row, bigger' = closer), not on the glazing line
  box(M.fascia, S(4.07) - 0.92, S(4.07) + 0.62, HEAD - 0.36, HEAD - 0.02, -0.96, -0.9); for (const x of [S(4.07) - 0.8, S(4.07) + 0.5]) box(M.steelM, x - 0.01, x + 0.01, HEAD - 0.02, WT - 0.06, -0.94, -0.92);   /* k9 g41 (1): 25 wants it ~0.9 m toward the street and +0.1 */   /* k8 g40 (1): 07 ratio 5.6:1 -> 1.54 x 0.3, top HEAD+0.05, hung 0.5 m forward from the soffit on 2 rods */   /* k7 g38: top just under the soffit edge (WT-0.06), was cut in half by the slab */   /* k6 g37 (2): 25 +0.3 m downhill, +0.25 higher, 0.65 tall */   /* k5 g35 (4): board on the fascia, top above the opening heads, 1.85 x 0.5 (25: ~1.8x too small; 07: +18 % wider to the left) */   // k3: soffit-edge trial REVERTED - 07 and 37 (two independent frontal photos) both put the board on the facade plane; 04/25 disagree (older/other board?)
  M.boardTexN = logoSignTex({ w: 1.54, h: 0.3, bg: '#3b2416' }); M.boardTexD = logoSignTex({ w: 1.54, h: 0.3, bg: '#6b4a3a' });   /* k11 g47 (4): day = mid-brown wood face, night = the g2 dark board */
  M.boardSignMat = plane(M.boardTexN, 1.54, 0.3, S(4.07) - 0.15, HEAD - 0.19, -0.965, faceStreet).material;   // k1 g6: 1.55 x 0.36 (07: 110 x 25 px at 71 px/m)   // gate g21d S25: dark-brown board, white text + pinecone
  box(M.fascia, S(0.95), S(1.83), SLB + 0.2, SLB + 0.65, gz - 0.06, gz);
  plane(logoSignTex({ w: 1.32, h: 0.45, text: 'Cocktail Garden', sub: 'Wine and Dine', border: '#e8e2d6' }), 1.32, 0.45, S(1.39), SLB + 0.425, gz - 0.065, faceStreet);
  { const tx = canvasTex(512, 96, (g, W, H) => { g.fillStyle = '#1f2a3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
      g.font = `700 ${H * 0.78}px ${DFONT}`; g.fillText('69', W * 0.04, H * 0.54); g.fillRect(W * 0.235, H * 0.18, 4, H * 0.64);
      g.font = `500 ${H * 0.34}px "Segoe UI", Arial`; g.fillText('Trương Công Định', W * 0.27, H * 0.55); });
    plane(tx, 0.93, 0.18, (oR1 + oL0) / 2, TY + 2.15, -0.012, faceStreet); }
  { const tx = canvasTex(1024, 256, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = '#e0904a'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `400 ${H * 0.82}px ${DFONT}`; g.fillText('Drinkery', W / 2, H * 0.8); });
    const m = plane(tx, 1.88, 0.47, S(2.74), TOPF + 0.3, gz + 0.05, faceStreet); m.material.transparent = true; m.material.alphaTest = 0.3; m.material.emissive.set(0xffb070); }
  { const tx = canvasTex(256, 256, (g, W, H) => { g.fillStyle = '#4a2818'; g.fillRect(0, 0, W, H); drawPinecone(g, W / 2, H * 0.52, W * 0.6, '#f4efe6');   /* g21d: rust-brown box, white pinecone */ });
    box(M.fascia, DX1 - 0.42, DX1 - 0.36, TY + 2.45, TY + 3.05, -0.8, -0.1); for (const [dx, ry] of [[-0.035, faceMinusX], [0.035, -faceMinusX]]) plane(tx, 0.62, 0.56, DX1 - 0.39 + dx, TY + 2.75, -0.45, ry); }   // k3 g30 (5): a projecting BLADE (perpendicular, both faces) off the left pier, higher (25: -1.1 col / -1 row)   // pinecone cut-out lantern on the left pier (_07 50-62 px, _25 top-left)
  { const tx = canvasTex(256, 96, (g, W, H) => { g.fillStyle = '#101010'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ffd27a'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16); g.fillStyle = '#ffe9a8'; g.font = `700 ${H * 0.55}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OPEN', W / 2, H / 2); });
    plane(tx, 0.36, 0.14, oL0 + 0.2, TY + 1.9, 0.0, faceStreet); }   // OPEN sign on the black jamb leaf (_07 300 px, _04, _25)
  // k2 gate g24 #6: Vietnamese flag on a short slanted pole out of the right (downhill) pier, above/right of bay 2 (OWNER1812_37 745-805 px)
  if (DRK_FLAG) { const p0 = [DX0 + 0.22, HEAD - 0.02, -0.02], p1 = [DX0 - 0.55, HEAD - 0.2, -0.45], d = p1.map((v, i) => v - p0[i]), L = Math.hypot(...d);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, L, 6), M.steel); pole.position.set(X((p0[0] + p1[0]) / 2), (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
    pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(X(d[0]), d[1], d[2]).normalize()); grp.add(pole);
    const tx = canvasTex(256, 170, (g, W, H) => { g.fillStyle = '#da251d'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffde00'; g.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? H * 0.12 : H * 0.3, a = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); } g.closePath(); g.fill(); });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.8, 6, 1), new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.8 }));
    const pa = fl.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin(pa.getX(i) * 9) * 0.04);   // cloth ripple
    fl.position.set(X((p0[0] + p1[0]) / 2), (p0[1] + p1[1]) / 2 - 0.42, (p0[2] + p1[2]) / 2); fl.rotation.y = Math.atan2(-d[2], X(d[0])); fl.rotation.z = Math.atan2(d[1], Math.hypot(d[0], d[2])); grp.add(fl); }

  // k4 g32 (06: ~70 px block, not 185 px): shortened at the downhill end to 1.1 m. k3 g30 (9): heavy timber bench on the pavement in front of the right pier / cage (37 740-860, day_front 650-720, 03 890-950)
  { const bx0 = DX0 + 0.35, bx1 = DX0 - 0.75, z0 = -0.95, z1 = -0.5; box(M.beam, bx1, bx0, 0.3, 0.42, z0, z1, 1); for (const x of [bx1 + 0.15, bx0 - 0.15]) box(M.beam, x - 0.08, x + 0.08, 0.05, 0.3, z0 + 0.05, z1 - 0.05, 1); }
  // k3 g30 (10): right pier = narrow front face (0.15) + a deeper return toward OTR (07 face 15 px, 06)
  box(M.brickW, DX0 - 0.02, Math.max(DX0, oR0 - 0.45), PAVE, WT, 0.3, 0.75, 0.8);
  // =====================================================================================================================
  // 7. INTERIOR (k2): 2 floors, L-bar + open kitchen, double-height truss hall with the back bar + pinecone pendants, stair at the
  //    back on the uphill side, 1F front room behind the screen + gallery (drinkeryInterior.js, plan in DRINKERY_BUILD.md)
  // =====================================================================================================================
  const INT = buildDrinkeryInterior({ B, M, box, geoAt, grp, X, sx, DX0, DX1, D, TY, F1, CAN, ROOF, SCRZ, plane, signs, logoSignTex, drawPinecone });

  // ---------------------------------------------------------------- merge + night response (emissive only, no extra lights)
  const built = B.build('drinkery:geo'); grp.add(built);
  const hook = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.01, 0, 0.01, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  hook.frustumCulled = false; grp.add(hook);
  let lastKey = '';
  const dayFill = [[M.brickW, 1.25], [M.brickW2, 1.45], [M.paving, 0.85], [M.stoneStep, 0.5], [M.stoneBlk, 0.12], [M.canvas, 0.3], [M.doorSlat, 0.3], [M.soffitB, 0.35], [M.cobble, 0.4], [M.slab, 0.4]];
  const setLit = () => {
    const h = atmo ? ((atmo.hour % 24) + 24) % 24 : 21, nv = atmo && atmo.uNight ? atmo.uNight.value : 1;
    const open = (h >= 17 || h < 1) ? 1 : 0, night = Math.max(nv, open * 0.4), key = open + ':' + nv.toFixed(2); if (key === lastKey) return; lastKey = key;   // 17:00-01:00 (drinkery.vn via OTR)
    M.pend.emissiveIntensity = open * 1.2; M.rafter.emissiveIntensity = M.beam.emissiveIntensity = open * 0.6; M.shelfLed.emissiveIntensity = open * 1.0; M.purple.emissiveIntensity = open * 2.0; M.magenta.emissiveIntensity = open * 1.4;
    for (const b of [M.bottleA, M.bottleG, M.bottleC, M.bottleB]) b.emissiveIntensity = open * 0.6;
    M.candle.emissiveIntensity = open * 3; M.winWarm.emissiveIntensity = night * 0.35; M.globe.emissiveIntensity = night * 4; M.led.emissiveIntensity = night * 2.2; M.ledT.emissiveIntensity = night * 2.2; M.ledT.color.setHex(0x937f67).lerp(new THREE.Color(0xf4f6ff), Math.min(1, night));
    M.frond.emissiveIntensity = M.leafG.emissiveIntensity = open * 1.6;
    doorPivot.rotation.y = open ? DOOR_OPEN : DOOR_SHUT;
    // fake interior bounce (no point lights): warm self-light on the big interior surfaces while open
    M.oak.emissiveIntensity = open * 0.35; M.brickRed.emissiveIntensity = open * 0.3; M.brickPale.emissiveIntensity = open * 0.14; M.boards.emissiveIntensity = open * 0.5; M.pine.emissiveIntensity = open * 0.22; M.counter.emissiveIntensity = open * 0.25;
    M.lampOut.emissiveIntensity = night * 1.7; M.screenGl.emissiveIntensity = open * 1.0; M.timberSq.emissiveIntensity = open * 0.55; M.timberL.emissiveIntensity = night * 0.25; M.soffitB.emissiveIntensity = night * 0.45;
    for (const [m, k] of wash) if (k) m.emissiveIntensity = night * k;
    const day = 1 - Math.min(1, nv); for (const [m, k] of dayFill) m.emissiveIntensity = Math.max(m.emissiveIntensity, day * k);   // k10 g44 (1): sky bounce under the 1.3 m box (25 day rendered 3x too dark)
    for (const s of signs) s.emissiveIntensity = 0.3 + night * 1.6;
    if (M.boardSignMat) { const dt = day > 0.5 ? M.boardTexD : M.boardTexN; if (M.boardSignMat.map !== dt) { M.boardSignMat.map = M.boardSignMat.emissiveMap = dt; M.boardSignMat.needsUpdate = true; } if (day > 0.5) M.boardSignMat.emissiveIntensity = 0.7; }   /* k11 g47 (4): board face mid-brown wood by day (#59423c) */ M.brickW.emissive.setRGB(1, 1 - 0.3 * Math.min(1, night), 1 - 0.16 * Math.min(1, night)); M.brickW2.emissive.copy(M.brickW.emissive);   /* 07 night: pinkish-brown stone (#7c5d53) */
    INT.setLit(open, night);
  };
  hook.onBeforeRender = setLit; setLit();

  // ---------------------------------------------------------------- physics: walkable GF + dais, walls with the door gap
  const W = (lx, lz) => toW(X(lx), lz);
  if (phys && toW && inv) {
    const cy = Y0, walls = [], wl = (x0, z0, x1, z1, y0, y1) => { const a = W(x0, z0), b = W(x1, z1); walls.push([a[0], a[1], b[0], b[1], cy + y0, cy + y1]); };
    wl(DX0, 0, xD0, 0, -0.5, 14); wl(xA0, 0, DX1, 0, -0.5, 14);               // street front, door opening xD0..xA0
    wl(xPost, 0, xPost, 1.27, 0, 4); wl(xPost, 1.27, oL1, 1.27, 0, 4);   // vitrine A inner glass (REBUILD 18/12)
    for (const w of INT.walls) wl(...w);                                              // k2 interior walls (drinkeryInterior.js, local x / z)
    const cs = [[DX0, 0], [DX1, 0], [DX1, D], [DX0, D]].map(([a, b]) => W(a, b));
    const bb = { minX: Math.min(...cs.map(p => p[0])), maxX: Math.max(...cs.map(p => p[0])), minZ: Math.min(...cs.map(p => p[1])), maxZ: Math.max(...cs.map(p => p[1])), force: true };
    const vols = INT.vols.map(v => ({ ...bb, tag: v.tag, fn: (x, z) => { const [a, lz] = inv(x, z), h = v.fn(DX1 - X(a), lz); return h == null ? null : cy + h; } }));   // GF, stair, 1F
    { const ct = [[DX0, -TD], [DX1, -TD], [DX1, 0], [DX0, 0]].map(([a, b]) => W(a, b));   // k4 (ARCH-OTR r6): own terrace ground, kerb 0.05 -> PAVE slope, step to TY (OTR's volume stops short of the uphill end)
      vols.push({ minX: Math.min(...ct.map(p => p[0])), maxX: Math.max(...ct.map(p => p[0])), minZ: Math.min(...ct.map(p => p[1])), maxZ: Math.max(...ct.map(p => p[1])), force: true, tag: 'drinkery:terrace',
        fn: (x, z) => { const [a, lz] = inv(x, z), lx = X(a); if (lx < Math.min(DX0, DX1) - 0.02 || lx > Math.max(DX0, DX1) + 0.02 || lz < -TD || lz > 0.02) return null;
          return cy + (lz > -0.32 ? TY : 0.05 + (PAVE - 0.05) * (lz + TD) / (TD - 0.32)); } }); }
    registerPhys(phys, walls, vols);
    grp.userData.colliders = { walls, volumes: vols };
  }

  // ---------------------------------------------------------------- video-frame poses (QA.gridSbs: portrait refs, vertical fov)
  if (toW) { const IMG = 'references/41_drinkery/img/', yawW = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
    const P = (id, lx, lz, tlx, tlz, ref, op = {}) => { const a = W(lx - otrShift, lz), b = W(tlx - otrShift, tlz);
      BOOKMARKS[id] = { label: 'Drinkery: ' + id, x: a[0], z: a[1], yaw: yawW(a, b), pitch: 0, fov: 72, eye: 1.55, hour: 20.5, weather: 'clear', look: true, ref: IMG + ref, ...op, ...(op.y != null ? { y: Y0 + op.y } : {}) }; };
    P('drk_v1_f27', 4.0, -4.3, 4.0, 2.0, 'vid1_f27_t085.7_facade_mid_door.png', { pitch: 0.22, fov: 69, eye: 1.5, y: 0 });
    P('drk_v1_f26', 4.45, -4.6, 4.45, 2.0, 'vid1_f26_t084.2_facade_left_planter.png', { pitch: 0.2, fov: 69, eye: 1.5, y: 0 });
    P('drk_v1_f29', 2.9, -3.6, 2.9, 2.0, 'vid1_f29_t087.7_facade_right_pier_69.png', { pitch: 0.33, fov: 69, eye: 1.5, y: 0 });
    P('drk_v1_f07', 2.4, 5.6, 3.1, D, 'vid1_f07_t005.7_hall_wide_back_glazing_dais.png', { pitch: -0.05, eye: 1.5, y: TY });
    P('drk_v1_f23', 0.8, 1.9, 0.8, D, 'vid1_f23_t081.7_hall_wide_pinecone_pendants.png', { pitch: 0.04, eye: 1.4, y: TY });
    P('drk_v1_f15', 0.6, 3.6, IX1, 4.3, 'vid1_f15_t028.7_bar_front_backbar.png', { pitch: -0.06, eye: 1.0, y: TY });
    // OWNER day street-level refs (17/12, Street-View-like, undated, venue CLOSED): STRUCTURE / WIDTHS only (owner rule). The refs look
    // horizontally stretched (non-rectilinear capture), so heights are fitted first and widths are compared as ratios.


    // REBUILD 18/12: OWNER1812 photo poses. c = [x, eyeY, z, yawDeg, pitchDeg, vFovDeg] in the LOCAL frame (yaw 0 = looking +z into the
    // lot, + turns toward +x/uphill), solved by point-fit on the photo (scratch fit.js: brick corners, opening heads, pier edges, floor
    // line); fy = local floor the camera stands on. Refs are research only (never textures).
    // k1 (18/12): all 7 poses re-solved at TRUE scale (fitnew.js: same photo points, new geometry; fov fixed; rms px 07 1.8, 01 4.3, 03 5.3, 15 4.1, 02 16.6, 04 16.8, 25 47.7 ultra-wide)
    const OW = 'references/41_drinkery/owner/OWNER1812_';
    const PO = (id, c, ref, hour, fy = 0, op = {}) => { const [cx0, cy, cz, yd, pd, fov] = c, cx = cx0 - otrShift, y = yd * Math.PI / 180, a = W(cx, cz), b = W(cx + Math.sin(y) * 10, cz + Math.cos(y) * 10);   // c in the PRE-shift OTR frame (fits made before OTR_SHIFT)
      BOOKMARKS[id] = { label: 'Drinkery 18/12: ' + id, x: a[0], z: a[1], y: Y0 + fy, yaw: yawW(a, b), pitch: pd * Math.PI / 180, fov, eye: cy - fy, hour, weather: 'clear', look: true, fly: true, ref: OW + ref, ...op }; };   // k1: fly = exact camera (no gravity / street-side collision push)
    PO('drk_o1812_07', [0.482, 3.523, -14.915, -1.244, 0.281, 31.5], '07_night_front_official_pinecone_lamps.webp', 20.5);
    PO('drk_o1812_01', [1.386, 3.288, -13.346, -4.009, 4.501, 37.3], '01_night_front_upper_screen_wide.webp', 20.5, 0, { eye: 3.288 - 0.437 });   // eye minus the ground lift measured at the spot (camchk3)
    PO('drk_o1812_03', [-1.98, 2.963, -11.002, 11.928, 1.968, 52], '03_night_front_cocktailgarden_terrace.webp', 20.5);
    PO('drk_o1812_15', [6.383, 1.9, -12.5, -20.978, 16.274, 96.307], '15_dusk_street_wide_neighbours.png', 17.2, 0, { eye: 1.9 - 0.569 });   // k2 gate g24 #1: camera held at z -12.5 (in the street, out from under the opposite awning), refit rms 4.7 px / 382
    PO('drk_o1812_02', [7.585, 2.749, -10.93, -42.082, -0.079, 24], '02_night_right_glazed_bay_brick.png', 20.5, 0, { eye: 2.749 - 0.449 });   // k2 gate g24 #2: refit with the true right pier (oR0 = DX0 + 0.3K, was 0.55K); the photo is near-orthographic (zoom from across the street) -> fov 24, rms 13.8 px / 408
    PO('drk_o1812_04', [4.805, 2.521, -6.049, -41.092, -7.546, 42], '04_night_left_entry_pole_open.webp', 20.5, 0, { eye: 2.521 - 0.142 });
    PO('drk_o1812_25', [3.785, 1.977, -3.326, -16.312, -5.66, 80], '25_front_day_fern_window_sign.webp', 15, 0, { eye: 1.977 - 0.254 });
    PO('drk_o1812_37', [-1.449, 2.606, -5.817, 4.291, 14.217, 91.959], '37_streetview_front_day.webp', 11);   // k1: Google Street View, day, CLOSED: structure/widths only (owner rule); wall-point fit rms 11.5 px / 1512
    // k2: the two undated OWNER day street-level refs (Street View captures, horizontally stretched): re-solved at TRUE scale on facade points (scratch fitdf2.js / fitdr2.js)
    PO('drk_day_front', [-4.406, 2.6, -7.48, 11.312, 4.043, 60], '', 11, 0, { ref: 'references/21_truong_cong_dinh/owner/OWNER_drinkery69_streetlevel_day.webp' });   // rms 11.6 px / 960 (eye held at 2.6, SV camera)
    PO('drk_day_right', [2.999, 2.243, -8.265, -59.829, 5.825, 56], '', 11, 0, { ref: 'references/21_truong_cong_dinh/owner/OWNER_tcd_streetlevel_day_anNhan_mexican.webp', eye: 2.243 - 0.026 });   // k4 g32: re-solved with FAR points (CAFETERIA, MEXICAN signs: +166 px -> +20/+1 px); SV car mid-road z -8.3   // rms 5.5 px / 1116 (facade points; the box posts read ~1.3x wider = SV stretch)
    // k2 INTERIOR poses (hand-set on the inferred plan, u = m from the uphill wall; refs = Dec 2026 Google Maps photos + OWNER1812, research only)
    const LG = 'references/41_drinkery/owner/web_drinkery_gmaps_2026-12_latest_';
    const PI = (id, u, z, fy, eye, yd, pd, fov, ref, lift = 0) => PO(id, [DX1 - u + otrShift, fy + eye, z, yd, pd, fov], '', 20.5, fy, { ref, label: 'Drinkery interior: ' + id, eye: eye - lift });   // lift: the bookmark ground snaps to the 1F slab above a GF spot (measured, lift.js)
    PI('drk_int_l05_hall', 10.6, Math.min(12.2, D - 0.7), TY, 1.5, 169, 14, 76, LG + '05.jpg');   /* k12: no lift - the gallery is cut above this spot */   // k4 I1: back corner by the brick + barn door, under the timber ceiling, looking to the street glazing            // truss hall, pinecones, patterned floor, rear glazing
    PI('drk_int_l07_backbar', 8.2, 7.4, TY, 1.5, 0, 19, 62, LG + '07.jpg');       // back bar on the downhill wall under the trusses
    PI('drk_int_l06_sign', 10.4, 3.0, TY, 1.4, 6, 2, 68, LG + '06.jpg', F1 - TY);   // k4: from the bar zone through the hall door, sign pier on the left           // vertical "Drinkery" sign pier at the hall door
    PI('drk_int_16_void', 10.6, 10.2, F1, 1.55, 163, -22, 80, OW + '16_int_upper_void_truss_pendants.png');   // from the 1F gallery down into the hall
    PI('drk_int_24_lbar', 3.85, 3.9, TY, 1.5, -102, -6, 70, OW + '24_lshape_bar_day_wide.webp');           // L-bar + open kitchen from the window counter
    grp.userData.posesInt = ['drk_int_l05_hall', 'drk_int_l07_backbar', 'drk_int_l06_sign', 'drk_int_16_void', 'drk_int_24_lbar'];
    grp.userData.poses = ['drk_o1812_07', 'drk_o1812_01', 'drk_o1812_03', 'drk_o1812_15', 'drk_o1812_02', 'drk_o1812_04', 'drk_o1812_25', 'drk_o1812_37']; }
  grp.userData.plan = { DX0, DX1, FZ, DZ, DAIS, bar: [BARX0, BARX1, BARZ0, BARZ1], kitchen: [KX0, IX1, KZ0, DZ], door: [xD0, xA0], winA: [xPost, oL1], winB: [oR0, oR1], box: [BOX0, BOX1, gz, TOPF], leds: LEDX };
  grp.userData.sx = sx;
  grp.userData.setLit = setLit;
  return grp;
}

// HANDOVER (coordinator 17/12): onTheRocks.js builds DRINKERY through buildDrinkery() and skips its old section 1 when this is true.
export const DRINKERY_READY = true;   // 17/12 coordinator: gate g5 f27 STRUCTURE PASS (all edges ≤0.45 cell); f07/f15/f23/f26/f29 still open. Replaces OTR section-1 shell.
