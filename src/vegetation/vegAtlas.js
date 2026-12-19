import * as THREE from 'three';

// Procedural foliage atlas (canvas 2D, nothing downloaded or photographic). One 1024² texture shared by every
// near/mid vegetation model, so a whole distance band uses a single material.
//   needle  : Pinus kesiya branch end: 4-5 dense grey-green brush tufts on a twig fork            (near pine cards)
//   crown   : a branch layer: radiating branches ending in tuft clumps, sky between clumps      (mid pine cards)
//   cherry  : mai anh đào (Prunus cerasoides) cells side by side: bloom | leafy | bare twigs (u offset 0.25 = state)
//   broad   : generic garden broadleaf
//   daquy   : dã quỳ (Tithonia diversifolia) cells: flowering | green (u offset 0.25 = state)
//   wood    : opaque white; trunks/branches point here, bark colour comes from vertex colour + shader noise
// Transparent texels get the colour of the nearest leaf/needle (BFS dilation) so mipmaps do not darken edges.

export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }

const S = 1024;
export const REG = {
  needle: [0, 0, 512, 512], crown: [512, 0, 512, 512],
  cherry: [0, 512, 256, 256],        // bloom; leafy at +256 px, bare at +512 px
  broad: [768, 512, 256, 256],
  daquy: [0, 768, 256, 256],         // flowering; green at +256 px
  wood: [512, 768, 256, 256],
};
export const STATE_DU = 256 / S;     // u offset between state cells

// region -> uv rect [u0, v0, u1, v1] (canvas top = v 1)
export function regUV(name, inset = 2) {
  const [x, y, w, h] = REG[name];
  return [(x + inset) / S, 1 - (y + h - inset) / S, (x + w - inset) / S, 1 - (y + inset) / S];
}

const lerp = (a, b, t) => a + (b - a) * t;

// Pinus kesiya foliage (refs/11_pine_forests, evidence r2 gap #5): needles in 3-needle fascicles, 15-25 cm, crowded
// into dense brush tufts at the twig ends, dark grey-green (not the yellow-green of broadleaf), lighter grey-blue
// tips where the light catches them, gaps of sky between the tufts. Colours: linear-ish sRGB picks from the lake /
// Cam Ly refs (shadowed tuft ~ (40,52,42), lit needle ~ (96,112,92), glint ~ (132,144,122)).
const PN = { dark: [30, 40, 36], mid: [54, 68, 60], lit: [88, 102, 90], tip: [132, 142, 130] };   // package E: a shade greyer / bluer
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function needleCol(r, t, shade) {   // t: 0 inside the tuft .. 1 outer lit needle
  const c = t < 0.5 ? mixc(PN.dark, PN.mid, t * 2) : mixc(PN.mid, PN.lit, (t - 0.5) * 2);
  const g = r() < 0.12 * t ? PN.tip : c, v = (0.86 + 0.28 * r()) * shade;
  return `rgb(${Math.min(255, g[0] * v) | 0},${Math.min(255, g[1] * v) | 0},${Math.min(255, g[2] * v) | 0})`;
}
// one brush tuft (pom-pom) at (x, y): needles radiate from the twig tip, biased up/out along `ang`, tips droop
function tuft(g, r, x, y, ang, R, n, shade = 1) {
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n * (pass ? 0.65 : 0.35); i++) {
    const a = ang + (r() - 0.5) * (pass ? 3.6 : 2.6), L = R * (0.55 + 0.5 * r()) * (pass ? 1 : 0.8);
    const ox = x + (r() - 0.5) * R * 0.18, oy = y + (r() - 0.5) * R * 0.18;
    const qx = ox + Math.cos(a) * L, qy = oy + Math.sin(a) * L + L * (0.1 + 0.25 * r()) * Math.max(0, Math.cos(a - ang) * 0.5 + 0.5);
    const mx = ox + Math.cos(a) * L * 0.55, my = oy + Math.sin(a) * L * 0.55;
    g.strokeStyle = needleCol(r, pass ? 0.45 + 0.55 * r() : 0.35 * r(), shade);
    g.lineWidth = (0.9 + 0.9 * r()) * Math.max(0.55, R / 60);
    g.beginPath(); g.moveTo(ox, oy); g.quadraticCurveTo(mx, my, qx, qy); g.stroke();
  }
}
function twig(g, x, y, ex, ey, w, shade = 1) {
  g.strokeStyle = `rgb(${82 * shade | 0},${64 * shade | 0},${54 * shade | 0})`; g.lineWidth = w;
  g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
}

function drawNeedle(g, W, H, r) {
  // a P. kesiya branch end (near pine cards): a short twig fork carrying 4-5 dense tufts with gaps between them
  // package E: a denser brush. 6 side twigs + the leader, tufts overlapping into one clump, a shadowed core under
  // them so the card reads as a mass of needles (dark inside, grey-green lit tips), not a palmate leaf.
  const bx = W * 0.5, by = H * 0.99, top = [bx + (r() - 0.5) * W * 0.06, H * 0.3];
  twig(g, bx, by, top[0], top[1], 7);
  const tips = [[top[0], top[1], -Math.PI / 2, W * 0.2]];
  for (let k = 0; k < 6; k++) {
    const t = 0.18 + 0.62 * (k / 5), sx = lerp(bx, top[0], t), sy = lerp(by, top[1], t), side = k % 2 ? 1 : -1;
    const a = -Math.PI / 2 + side * (0.7 + 0.4 * r()), L = W * (0.15 + 0.08 * r()) * (1.1 - 0.3 * t);
    const ex = sx + Math.cos(a) * L, ey = sy + Math.sin(a) * L;
    twig(g, sx, sy, ex, ey, 4);
    tips.push([ex, ey, a * 0.6 - Math.PI / 2 * 0.4, W * (0.15 + 0.04 * r())]);
  }
  // shadowed core: short dark needles packed round each twig tip (a filled disc read as a leaf after alpha test)
  for (const [x, y, a, R] of tips) tuft(g, r, x, y + R * 0.05, a, R * 0.62, 260, 0.55);
  for (const [x, y, a, R] of tips) tuft(g, r, x, y, a, R, 300, 1);
}

function drawCrown(g, W, H, r) {
  // a branch layer of an open, umbrella-ish P. kesiya crown (mid pine cards): radiating branches, each ending in a
  // clump of 2-4 tufts, sky showing between the clumps; darker shadowed tufts underneath
  const cx = W * 0.5, cy = H * 0.9;
  const ends = [];
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + (k / 8 - 0.5) * 2.5 + (r() - 0.5) * 0.25, len = H * (0.42 + 0.3 * r()) * (1 - 0.35 * Math.abs(k / 8 - 0.5));
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len * 0.85;
    twig(g, cx, cy, ex, ey, 6, 0.9);
    ends.push([ex, ey, a]);
  }
  for (const [x, y, a] of ends) {          // shadowed underside first, then the lit clump (package E: bigger, denser)
    tuft(g, r, x, y + 6, a + 0.3, 30, 160, 0.5);
    tuft(g, r, x + (r() - 0.5) * 14, y + 16, a + 0.6, 46, 120, 0.62);
    const m = 3 + ((r() * 3) | 0);
    for (let q = 0; q < m; q++) tuft(g, r, x + (r() - 0.5) * 52, y + (r() - 0.5) * 34, a, 38 + 16 * r(), 140, 0.9 + 0.2 * r());
  }
}

// recursive twig structure shared by the three cherry cells (same seed -> same silhouette in every state)
function twigs(g, r, x, y, ang, len, w, depth, out, col) {
  const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
  g.strokeStyle = col; g.lineWidth = w;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(lerp(x, ex, 0.5) + (r() - 0.5) * len * 0.2, lerp(y, ey, 0.5) + (r() - 0.5) * len * 0.2, ex, ey); g.stroke();
  out.push([x, y, ex, ey, depth]);
  if (depth <= 0) return;
  const n = 2 + (r() < 0.45 ? 1 : 0);
  for (let i = 0; i < n; i++) twigs(g, r, lerp(x, ex, 0.55 + 0.45 * r()), lerp(y, ey, 0.55 + 0.45 * r()), ang + (i - (n - 1) / 2) * (0.55 + 0.3 * r()) + (r() - 0.5) * 0.3, len * (0.62 + 0.15 * r()), Math.max(1, w * 0.62), depth - 1, out, col);
}

function cherryTwigs(g, W, H, seed, bare) {
  const r = rng(seed), segs = [];
  const col = bare ? 'rgb(74,58,54)' : 'rgb(84,64,56)';
  for (let k = 0; k < 3; k++) twigs(g, r, W * (0.42 + 0.16 * r()), H * 0.99, -Math.PI / 2 + (k - 1) * 0.5 + (r() - 0.5) * 0.2, H * (0.34 + 0.06 * r()), bare ? 5 : 4.5, bare ? 4 : 3, segs, col);
  return segs;
}

function drawCherryBloom(g, W, H) {
  const segs = cherryTwigs(g, W, H, 11, false), r = rng(91);
  const petal = [[246, 176, 202], [240, 150, 186], [232, 128, 168], [250, 196, 214], [226, 112, 156]];
  for (const [x0, y0, x1, y1, d] of segs) {
    if (d > 2) continue;
    const n = d === 0 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const t = 0.3 + 0.7 * r(), px = lerp(x0, x1, t) + (r() - 0.5) * 10, py = lerp(y0, y1, t) + (r() - 0.5) * 10;
      const pc = petal[(r() * petal.length) | 0], rr = 3.3 + 1.8 * r(), rot = r() * 6.3;
      g.fillStyle = `rgb(${pc[0]},${pc[1]},${pc[2]})`;
      for (let p = 0; p < 5; p++) { const a = rot + p * 1.2566; g.beginPath(); g.arc(px + Math.cos(a) * rr * 0.9, py + Math.sin(a) * rr * 0.9, rr * 0.72, 0, 7); g.fill(); }
      g.fillStyle = 'rgb(176,58,104)'; g.beginPath(); g.arc(px, py, 1.3, 0, 7); g.fill();
    }
    // a few deep-pink buds and the odd young bronze-green leaf
    if (r() < 0.5) { g.fillStyle = 'rgb(205,70,118)'; g.beginPath(); g.arc(x1, y1, 2.2, 0, 7); g.fill(); }
    if (r() < 0.18) { g.fillStyle = 'rgb(122,124,62)'; g.beginPath(); g.ellipse(x1, y1, 6, 2.6, r() * 3, 0, 7); g.fill(); }
  }
}

function drawCherryLeaf(g, W, H) {
  const segs = cherryTwigs(g, W, H, 11, false), r = rng(57);
  for (const [x0, y0, x1, y1, d] of segs) {
    if (d > 2) continue;
    const n = d === 0 ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const t = 0.25 + 0.75 * r(), px = lerp(x0, x1, t) + (r() - 0.5) * 12, py = lerp(y0, y1, t) + (r() - 0.5) * 12;
      const k = r();   // December: mostly green, some yellowing, a few red leaves before leaf drop
      const c = k < 0.62 ? [70 + 30 * r(), 110 + 30 * r(), 46 + 16 * r()] : k < 0.88 ? [168 + 30 * r(), 150 + 25 * r(), 58 + 20 * r()] : [176 + 30 * r(), 82 + 25 * r(), 52 + 14 * r()];
      g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      g.beginPath(); g.ellipse(px, py, 7 + 4 * r(), 3 + 1.6 * r(), r() * 6.3, 0, 7); g.fill();
    }
  }
}

function drawCherryBare(g, W, H) {
  const segs = cherryTwigs(g, W, H, 11, true), r = rng(23);
  for (const [, , x1, y1, d] of segs) if (d === 0 && r() < 0.55) { g.fillStyle = 'rgb(150,62,84)'; g.beginPath(); g.arc(x1, y1, 1.8, 0, 7); g.fill(); }
}

function drawBroad(g, W, H) {
  const r = rng(5), segs = [];
  for (let k = 0; k < 3; k++) twigs(g, r, W * (0.4 + 0.2 * r()), H * 0.99, -Math.PI / 2 + (k - 1) * 0.55, H * 0.36, 4, 3, segs, 'rgb(80,66,52)');
  for (const [x0, y0, x1, y1, d] of segs) {
    if (d > 2) continue;
    for (let i = 0; i < (d === 0 ? 11 : 6); i++) {
      const t = r(), px = lerp(x0, x1, t) + (r() - 0.5) * 16, py = lerp(y0, y1, t) + (r() - 0.5) * 16, v = 0.75 + 0.5 * r();
      g.fillStyle = `rgb(${46 * v | 0},${84 * v | 0},${34 * v | 0})`;
      g.beginPath(); g.ellipse(px, py, 8 + 6 * r(), 4 + 2.5 * r(), r() * 6.3, 0, 7); g.fill();
    }
  }
}

function daquyLeaves(g, W, H, seed, yellowing) {
  const r = rng(seed);
  // stems from the bottom
  for (let k = 0; k < 5; k++) { g.strokeStyle = 'rgb(86,96,52)'; g.lineWidth = 3; g.beginPath(); g.moveTo(W * (0.3 + 0.4 * r()), H); g.lineTo(W * (0.1 + 0.8 * r()), H * (0.15 + 0.3 * r())); g.stroke(); }
  // big lobed leaves (3 overlapping ellipses each)
  for (let i = 0; i < 26; i++) {
    const x = W * (0.08 + 0.84 * r()), y = H * (0.22 + 0.74 * r()), a = r() * 6.3, s = 0.8 + 0.5 * r();
    const yl = yellowing && r() < 0.25;
    const c = yl ? [150 + 30 * r(), 140 + 20 * r(), 60] : [62 + 28 * r(), 108 + 30 * r(), 40 + 16 * r()];
    g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    for (let l = -1; l <= 1; l++) { g.beginPath(); g.ellipse(x + Math.cos(a + l * 0.8) * 7 * s, y + Math.sin(a + l * 0.8) * 7 * s, 13 * s, 6 * s, a + l * 0.8, 0, 7); g.fill(); }
  }
  return r;
}

function drawDaquyFlower(g, W, H) {
  const r = daquyLeaves(g, W, H, 31, false);
  for (let i = 0; i < 9; i++) {
    const x = W * (0.12 + 0.76 * r()), y = H * (0.08 + 0.5 * r()), R = 11 + 4 * r();
    for (let p = 0; p < 13; p++) { const a = p / 13 * 6.283 + r() * 0.2; g.fillStyle = `rgb(${248 - 10 * r() | 0},${198 + 20 * r() | 0},${30 + 20 * r() | 0})`; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.5, R * 0.2, a, 0, 7); g.fill(); }
    g.fillStyle = 'rgb(196,128,28)'; g.beginPath(); g.arc(x, y, R * 0.32, 0, 7); g.fill();
    g.fillStyle = 'rgb(150,92,22)'; g.beginPath(); g.arc(x, y, R * 0.16, 0, 7); g.fill();
  }
}

function drawDaquyGreen(g, W, H) {
  const r = daquyLeaves(g, W, H, 31, true);
  for (let i = 0; i < 6; i++) { const x = W * (0.12 + 0.76 * r()), y = H * (0.08 + 0.5 * r()); g.fillStyle = 'rgb(118,88,42)'; g.beginPath(); g.arc(x, y, 4 + 2 * r(), 0, 7); g.fill(); }
}

function region(g, rect, fn) { const [x, y, w, h] = rect; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); }

// fill RGB of transparent texels from the nearest opaque texel (breadth-first, up to `maxD` px)
function dilate(px, W, H, maxD = 12) {
  const n = W * H, dist = new Uint8Array(n).fill(255); let q = [];
  for (let i = 0; i < n; i++) if (px[i * 4 + 3] > 24) { dist[i] = 0; q.push(i); }
  for (let d = 1; d <= maxD && q.length; d++) {
    const nq = [];
    for (const i of q) {
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || dist[j] !== 255) continue;
        dist[j] = d; px[j * 4] = px[i * 4]; px[j * 4 + 1] = px[i * 4 + 1]; px[j * 4 + 2] = px[i * 4 + 2]; nq.push(j);
      }
    }
    q = nq;
  }
}

export function makeVegAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, S, S); g.lineCap = 'round';
  region(g, REG.needle, (w, h) => drawNeedle(g, w, h, rng(7)));
  region(g, REG.crown, (w, h) => drawCrown(g, w, h, rng(17)));
  const [cx, cy, cw, ch] = REG.cherry;
  region(g, [cx, cy, cw, ch], (w, h) => drawCherryBloom(g, w, h));
  region(g, [cx + cw, cy, cw, ch], (w, h) => drawCherryLeaf(g, w, h));
  region(g, [cx + 2 * cw, cy, cw, ch], (w, h) => drawCherryBare(g, w, h));
  region(g, REG.broad, (w, h) => drawBroad(g, w, h));
  const [dx, dy, dw, dh] = REG.daquy;
  region(g, [dx, dy, dw, dh], (w, h) => drawDaquyFlower(g, w, h));
  region(g, [dx + dw, dy, dw, dh], (w, h) => drawDaquyGreen(g, w, h));
  g.fillStyle = '#ffffff'; g.fillRect(...REG.wood);
  const img = g.getImageData(0, 0, S, S), px = img.data;
  dilate(px, S, S);
  // canvas rows run top-down; texture rows bottom-up (v = 1 at the canvas top)
  const data = new Uint8Array(S * S * 4), row = S * 4;
  for (let y = 0; y < S; y++) data.set(px.subarray((S - 1 - y) * row, (S - y) * row), y * row);
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4; tex.needsUpdate = true;
  return { tex, canvas: c, uv: regUV, woodUV: (() => { const [u0, v0, u1, v1] = regUV('wood', 16); return [(u0 + u1) / 2, (v0 + v1) / 2]; })() };
}
