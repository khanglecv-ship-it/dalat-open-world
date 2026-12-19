// PAUSED state (ARCH-TEX, 2026-12-17, stopped by coordinator): all 17 generators + heroTexture / heroMaterial / heroTile /
// TEX_INFO written; parse + generation smoke-tested in headless Chrome (see below). NOT visually tuned against the photos yet,
// no swatch sheet yet. Not imported by any file. SAMPLED = TEX_INFO (hex = chosen albedo, sampled = photo median).
import * as THREE from 'three';

// Hero-building procedural textures + materials (ARCH-TEX, 2026-12-17). Owner: ARCH-TEX only.
// For the three hero buildings being rebuilt: ON THE ROCKS (69/71 Trương Công Định, underground bar + garden),
// MIYAEN (67 TCĐ) and TRẠM MEN (the 42 TCĐ fork house, formerly 'NOBAR').
// Everything is generated at load time on canvases (no photo pixels and no downloaded textures are used). Colours and
// sizes were read from the owner photos; TEX_INFO lists the photo, the sampled pixel rect + hex, and the chosen albedo.
// Night / dusk photos are lit by warm or blue light, so a day albedo is INFERRED from them (flagged in TEX_INFO.note).
// Conventions (same as rubbleTex.js / arch.js pbrMat): one tile = TEX_INFO[name].tile metres in both directions,
// U = along the wall (horizontal), V = up (canvas top = V 1). map is sRGB; normalMap is OpenGL / green-up; orm: R = AO,
// G = roughness, B = 0. Power-of-two canvases, RepeatWrapping, mipmaps, anisotropy 8. Built lazily per name, cached.
// Use: UV in metres / tile (arch.js _rect(acc, e, u0, u1, y0, y1, o, col, TEX_INFO[n].tile)) with vertexColors: true and a
// white col, or plain geometry with heroMaterial(n, { repeat: [widthM / tile, heightM / tile] }).

// ---------- tileable noise ----------
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
// value noise, period Px x Py lattice cells (x, y already in lattice units)
function vn(x, y, Px, Py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const mx = (v) => ((v % Px) + Px) % Px, my = (v) => ((v % Py) + Py) % Py;
  const a = hash2(mx(xi), my(yi), s), b = hash2(mx(xi + 1), my(yi), s), c = hash2(mx(xi), my(yi + 1), s), d = hash2(mx(xi + 1), my(yi + 1), s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
// fbm over tile coords u, v in [0, 1): fx, fy = integer base frequencies (cells per tile)
function fbm(u, v, fx, fy, s, oct = 4) { let r = 0, a = 0.5, n = 0, k = 1; for (let o = 0; o < oct; o++) { r += a * vn(u * fx * k, v * fy * k, fx * k, fy * k, s + o * 17); n += a; a *= 0.5; k *= 2; } return r / n; }
function ridged(u, v, fx, fy, s, oct = 3) { let r = 0, a = 0.5, n = 0, k = 1; for (let o = 0; o < oct; o++) { r += a * (1 - Math.abs(2 * vn(u * fx * k, v * fy * k, fx * k, fy * k, s + o * 23) - 1)); n += a; a *= 0.5; k *= 2; } return r / n; }
const hexC = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
const lerp = (a, b, t) => a + (b - a) * t;
function mixC(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function pick(pal, r) { return hexC(pal[Math.floor(r * pal.length) % pal.length]); }

// ---------- layouts ----------
// Torus Voronoi: pts [{x, y}] in tile units; returns per pixel nearest id, edge distance (metres), centre offset (metres).
// sy < 1 stretches cells vertically. warp = domain-warp amplitude (tile units).
function voronoi(N, tile, pts, { warp = 0, warpF = 6, sy = 1, seed = 1 } = {}) {
  const ID = new Int32Array(N * N), ED = new Float32Array(N * N), DX = new Float32Array(N * N), DY = new Float32Array(N * N);
  // bucket grid for speed
  const G = Math.max(1, Math.floor(Math.sqrt(pts.length))), B = Array.from({ length: G * G }, () => []);
  pts.forEach((p, k) => B[Math.floor(p.y * G) % G * G + Math.floor(p.x * G) % G].push(k));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let u = (x + 0.5) / N, v = (y + 0.5) / N;
    if (warp) { u += (fbm(u, v, warpF, warpF, seed + 3, 3) - 0.5) * warp; v += (fbm(u, v, warpF, warpF, seed + 9, 3) - 0.5) * warp; }
    const gx = Math.floor(((u % 1) + 1) % 1 * G), gy = Math.floor(((v % 1) + 1) % 1 * G);
    let d1 = 1e9, d2 = 1e9, k1 = 0, ax = 0, ay = 0, bx = 0, by = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const cell = B[((gy + j) % G + G) % G * G + ((gx + i) % G + G) % G];
      for (const k of cell) {
        const p = pts[k]; let dx = u - p.x, dy = v - p.y; dx -= Math.round(dx); dy -= Math.round(dy); dy /= sy;
        const d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; bx = ax; by = ay; d1 = d; k1 = k; ax = dx; ay = dy; } else if (d < d2) { d2 = d; bx = dx; by = dy; }
      }
    }
    const ex = ax - bx, ey = ay - by, el = Math.hypot(ex, ey) || 1e-6;
    const i = y * N + x; ID[i] = k1; ED[i] = (d2 - d1) / (2 * el) * tile; DX[i] = ax * tile; DY[i] = ay * tile * sy;
  }
  return { ID, ED, DX, DY };
}
function jitterPts(G, Gy, seed, drop = 0, jit = 0.7) {
  const pts = [];
  for (let j = 0; j < Gy; j++) for (let i = 0; i < G; i++) {
    if (hash2(i, j, seed + 91) < drop) continue;
    pts.push({ x: (i + 0.5 + (hash2(i, j, seed + 3) - 0.5) * jit) / G, y: (j + 0.5 + (hash2(i, j, seed + 5) - 0.5) * jit) / Gy, c: hash2(i, j, seed + 7), v: hash2(i, j, seed + 11), r: hash2(i, j, seed + 13) });
  }
  return pts;
}
// Coursed blocks (ashlar / split stone): rows of random height, blocks of random length, wrapping in U; row heights
// rescaled to fill the tile exactly. Returns per pixel block id, edge distance (metres, with split-edge jitter), row id.
function courses(N, tile, { hMin, hMax, lMin, lMax, seed, edgeJit = 0.006 }) {
  const R = rng(seed); let hs = [], sum = 0;
  while (sum < tile - hMin * 0.5) { const h = lerp(hMin, hMax, R()); hs.push(h); sum += h; }
  hs = hs.map(h => h * tile / sum);
  const rows = []; let y0 = 0;
  for (const h of hs) {
    const xs = [R() * lMax]; let x = xs[0];
    while (true) { const l = lerp(lMin, lMax, R()); if (x + l > xs[0] + tile - lMin * 0.6) break; x += l; xs.push(x); }
    rows.push({ y0, y1: y0 + h, xs }); y0 += h;
  }
  const ID = new Int32Array(N * N), ED = new Float32Array(N * N), RW = new Int32Array(N * N), d = tile / N;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u = (px + 0.5) / N, v = 1 - (py + 0.5) / N;
    const jx = (fbm(u, v, 24, 24, seed + 1, 3) - 0.5) * 2 * edgeJit, jy = (fbm(u, v, 24, 24, seed + 2, 3) - 0.5) * 2 * edgeJit;
    const xm = u * tile + jx, ym = ((v * tile + jy) % tile + tile) % tile;
    let r = rows.length - 1; for (let k = 0; k < rows.length; k++) if (ym < rows[k].y1) { r = k; break; }
    const row = rows[r], xs = row.xs; let xr = ((xm - xs[0]) % tile + tile) % tile + xs[0];
    let b = xs.length - 1; for (let k = 1; k < xs.length; k++) if (xr < xs[k]) { b = k - 1; break; }
    const xa = xs[b], xb = b + 1 < xs.length ? xs[b + 1] : xs[0] + tile;
    const i = py * N + px; ID[i] = r * 64 + b; RW[i] = r;
    ED[i] = Math.min(xr - xa, xb - xr, ym - row.y0, row.y1 - ym);
  }
  void d; return { ID, ED, RW };
}

// ---------- finishing: height (metres) -> normal, cavity AO, canvases, textures ----------
function blurWrap(H, N, r) {
  const T = new Float32Array(N * N), O = new Float32Array(N * N), w = 2 * r + 1;
  for (let y = 0; y < N; y++) { let s = 0; for (let k = -r; k <= r; k++) s += H[y * N + ((k % N) + N) % N]; for (let x = 0; x < N; x++) { T[y * N + x] = s / w; s += H[y * N + (x + r + 1) % N] - H[y * N + ((x - r) % N + N) % N]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let k = -r; k <= r; k++) s += T[((k % N) + N) % N * N + x]; for (let y = 0; y < N; y++) { O[y * N + x] = s / w; s += T[(y + r + 1) % N * N + x] - T[((y - r) % N + N) % N * N + x]; } }
  return O;
}
function finish(N, tile, H, A, R, { normalK = 1, aoDepth = 0.01, aoK = 0.6, aoR = 6, bake = 0.35, alpha = null } = {}) {
  const d = tile / N, HB = blurWrap(H, N, aoR);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cA = mk(), cN = mk(), cO = mk(), cM = alpha ? mk() : null;
  const iA = cA.getContext('2d').createImageData(N, N), iN = cN.getContext('2d').createImageData(N, N), iO = cO.getContext('2d').createImageData(N, N), iM = alpha ? cM.getContext('2d').createImageData(N, N) : null;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, o = i * 4;
    const ao = 1 - aoK * clamp01((HB[i] - H[i]) / aoDepth), sh = 1 - bake * (1 - ao);
    iA.data[o] = Math.min(255, A[i * 3] * sh * 255); iA.data[o + 1] = Math.min(255, A[i * 3 + 1] * sh * 255); iA.data[o + 2] = Math.min(255, A[i * 3 + 2] * sh * 255); iA.data[o + 3] = 255;
    const hx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) / (2 * d), hy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) / (2 * d);
    let nx = -hx * normalK, ny = hy * normalK, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    iN.data[o] = (nx * 0.5 + 0.5) * 255; iN.data[o + 1] = (ny * 0.5 + 0.5) * 255; iN.data[o + 2] = (nz * 0.5 + 0.5) * 255; iN.data[o + 3] = 255;
    iO.data[o] = ao * 255; iO.data[o + 1] = clamp01(R[i]) * 255; iO.data[o + 2] = 0; iO.data[o + 3] = 255;
    if (iM) { const a = alpha[i] * 255; iM.data[o] = iM.data[o + 1] = iM.data[o + 2] = a; iM.data[o + 3] = 255; }
  }
  cA.getContext('2d').putImageData(iA, 0, 0); cN.getContext('2d').putImageData(iN, 0, 0); cO.getContext('2d').putImageData(iO, 0, 0); if (iM) cM.getContext('2d').putImageData(iM, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(cA, true), normalMap: T(cN, false), orm: T(cO, false), alphaMap: cM ? T(cM, false) : null, tile, canvases: { albedo: cA, normal: cN, orm: cO, alpha: cM } };
}
// per-pixel loop helper: f(i, u, v, xm, ym) with u, v tile coords (v up), xm / ym metres
function each(N, tile, f) { for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { const u = (px + 0.5) / N, v = 1 - (py + 0.5) / N; f(py * N + px, u, v, u * tile, v * tile, px, py); } }
function bufs(N) { return { H: new Float32Array(N * N), A: new Float32Array(N * N * 3), R: new Float32Array(N * N) }; }
const put = (A, i, c, k = 1) => { A[i * 3] = c[0] * k; A[i * 3 + 1] = c[1] * k; A[i * 3 + 2] = c[2] * k; };

// ---------- recipes ----------
// smooth / stone-textured render (sand-float stipple + broad mottling)
function renderRecipe(N, tile, { base, dirt, stipple = 0.0012, rough = 0.9, seed = 1, mott = 0.08 }) {
  const { H, A, R } = bufs(N), cb = hexC(base), cd = hexC(dirt);
  each(N, tile, (i, u, v) => {
    const s = fbm(u, v, 96, 96, seed, 3), m = fbm(u, v, 5, 5, seed + 40, 4), dd = clamp01((fbm(u, v, 3, 3, seed + 80, 4) - 0.58) * 4);
    H[i] = (s - 0.5) * stipple * 2 + (fbm(u, v, 12, 12, seed + 60, 3) - 0.5) * stipple;
    put(A, i, mixC(cb, cd, dd * 0.5), (1 - mott) + mott * 2 * m * (0.94 + 0.12 * s));
    R[i] = rough + (s - 0.5) * 0.08;
  });
  return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.002, aoK: 0.3, aoR: 3, bake: 0.2 });
}
// timber: grain runs along U; boards = board height (m) or 0; varnish lowers roughness
function woodRecipe(N, tile, { dark, light, boards = 0, seam = 0.004, rough = 0.6, seed = 1, grainF = 48, panelU = 0 }) {
  const { H, A, R } = bufs(N), cd = hexC(dark), cl = hexC(light), nb = boards ? Math.max(1, Math.round(tile / boards)) : 1, bh = tile / nb;
  each(N, tile, (i, u, v, xm, ym) => {
    const b = boards ? Math.floor(ym / bh) : 0, yb = ym - b * bh, off = hash2(b, 0, seed);
    const w = (fbm(u + off, v, 3, 6, seed + 5, 3) - 0.5) * 0.6;
    const g = fbm(u + off, v + w * 0.05, 2, grainF, seed + b * 13, 4), rings = 0.5 + 0.5 * Math.sin((v * grainF * 0.5 + w * 6 + off * 20) * Math.PI);
    const t = clamp01(0.25 + 0.9 * (g - 0.5) + 0.35 * rings * g);
    const tone = 0.9 + 0.2 * hash2(b, 1, seed);
    let c = mixC(cd, cl, t), h = (g - 0.5) * 0.0004;
    let joint = boards && (yb < seam || yb > bh - seam);
    if (panelU) { const pu = xm % panelU; if (pu < seam || pu > panelU - seam) joint = true; }
    if (joint) { c = mixC(cd, [0, 0, 0], 0.6); h = -0.003; }
    H[i] = h; put(A, i, c, tone); R[i] = rough + (g - 0.5) * 0.15 + (joint ? 0.2 : 0);
  });
  return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.003, aoK: 0.6, aoR: 2, bake: 0.4 });
}

const GEN = {
  // ===== ON THE ROCKS =====
  otr_pebble_black(N, tile) {   // black rounded river pebbles packed into the wall, 6-11 cm, slightly upright ovals, deep black gaps
    const pts = jitterPts(12, 14, 201, 0.05, 0.75), V = voronoi(N, tile, pts, { warp: 0.012, warpF: 10, sy: 0.85, seed: 201 });
    const { H, A, R } = bufs(N), PAL = ['#2b2925', '#23211e', '#34312c', '#2f2c28', '#3d3a35', '#1e1c1a', '#4a453d'];
    for (let i = 0; i < N * N; i++) {
      const p = pts[V.ID[i]], e = V.ED[i], rad = 0.028 + 0.016 * p.r, gap = 0.006;
      const u = (i % N) / N, v = 1 - Math.floor(i / N) / N;
      if (e < gap) { H[i] = -0.012; put(A, i, [0.04, 0.035, 0.03]); R[i] = 0.95; continue; }
      const t = Math.min(1, (e - gap) / rad); const h = Math.sqrt(1 - (1 - t) * (1 - t));
      H[i] = h * (0.022 + 0.012 * p.v) + (fbm(u, v, 40, 40, 211, 2) - 0.5) * 0.001;
      const c = pick(PAL, p.c), k = (0.85 + 0.3 * p.v) * (0.9 + 0.2 * fbm(u, v, 30, 30, 221, 3));
      put(A, i, c, k); R[i] = 0.5 + 0.2 * fbm(u, v, 20, 20, 231, 2) + 0.15 * (1 - t);
    }
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.02, aoK: 0.8, aoR: 8, bake: 0.5 });
  },
  otr_stone_block(N, tile) {    // rough split-face pale grey ashlar, courses 16-26 cm, blocks 25-60 cm, dark 12 mm joints (garden wall + stair side)
    const C = courses(N, tile, { hMin: 0.16, hMax: 0.26, lMin: 0.25, lMax: 0.6, seed: 301, edgeJit: 0.008 });
    const { H, A, R } = bufs(N), PAL = ['#a49d90', '#9a958c', '#b0aa9e', '#8e887d', '#a8977f', '#a19f98'];
    each(N, tile, (i, u, v) => {
      const e = C.ED[i], id = C.ID[i], r1 = hash2(id, 1, 301), r2 = hash2(id, 2, 301), j = 0.006;
      if (e < j) { H[i] = -0.015; put(A, i, hexC('#4a463f'), 0.8 + 0.2 * fbm(u, v, 40, 40, 311, 2)); R[i] = 0.97; return; }
      const split = ridged(u + r1, v + r2, 6, 6, 321, 4), bul = Math.min(1, (e - j) / 0.04);
      H[i] = bul * 0.012 + split * 0.018 + (r1 - 0.5) * 0.008;
      put(A, i, pick(PAL, r2), (0.88 + 0.12 * r1) * (0.85 + 0.25 * split) * (0.92 + 0.12 * fbm(u, v, 64, 64, 331, 2)));
      R[i] = 0.88 + 0.08 * split;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.02, aoK: 0.7, aoR: 6, bake: 0.45 });
  },
  otr_backbar_wood: (N, tile) => woodRecipe(N, tile, { dark: '#1a1511', light: '#3b3129', boards: 0.6, seam: 0.004, rough: 0.55, seed: 401, grainF: 40, panelU: 1.2 }),
  otr_plaster_white(N, tile) {  // hand-sculpted white plaster (curved stair wall): crumpled creases ~2 cm deep
    const { H, A, R } = bufs(N), cb = hexC('#e5e0dc');
    each(N, tile, (i, u, v) => {
      const r = 0.55 * ridged(u, v, 3, 4, 501, 3) + 0.3 * ridged(u, v, 7, 9, 511, 2) + 0.15 * fbm(u, v, 40, 40, 521, 2);
      H[i] = r * 0.02; put(A, i, cb, 0.96 + 0.05 * fbm(u, v, 8, 8, 531, 3)); R[i] = 0.9;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.006, aoK: 0.5, aoR: 10, bake: 0.35 });
  },
  otr_terrazzo(N, tile) {       // grey washed-gravel / terrazzo treads (stair, garden path): cement matrix + 3-12 mm chips
    const { H, A, R } = bufs(N), mat = hexC('#6f6b65'), PAL = ['#d8d4cc', '#2a2826', '#8f8a82', '#9c8466', '#b8b2a8', '#4b4843'], G = 96;
    each(N, tile, (i, u, v) => {
      let c = mixC(mat, [0.35, 0.34, 0.32], fbm(u, v, 6, 6, 601, 3) * 0.3), h = 0, rr = 0.55;
      const gx = Math.floor(u * G), gy = Math.floor(v * G);
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const cx = ((gx + k) % G + G) % G, cy = ((gy + j) % G + G) % G;
        for (let s = 0; s < 2; s++) {
          if (hash2(cx, cy, 611 + s) < 0.25) continue;
          let dx = u - (gx + k + hash2(cx, cy, 621 + s)) / G, dy = v - (gy + j + hash2(cx, cy, 631 + s)) / G;
          const rad = (0.0015 + 0.0045 * hash2(cx, cy, 641 + s) ** 2) / tile;
          if (dx * dx + dy * dy * 1.3 < rad * rad) { c = pick(PAL, hash2(cx, cy, 651 + s)); h = 0.0004; rr = 0.42; }
        }
      }
      H[i] = h; put(A, i, c, 0.92 + 0.12 * fbm(u, v, 60, 60, 661, 2)); R[i] = rr;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.001, aoK: 0.4, aoR: 2, bake: 0.3 });
  },
  otr_twig(N, tile) {           // twig canopy over the garden: ~280 crossed sticks 0.25-0.75 m, 1.6-3.2 cm thick; alphaMap for the gaps
    const { H, A, R } = bufs(N), alpha = new Float32Array(N * N), R0 = rng(701), d = tile / N, PAL = ['#9c6a3e', '#6e4526', '#c08a55', '#8a5a33', '#a8774a'];
    const fillC = hexC('#7a5232'); for (let i = 0; i < N * N; i++) { put(A, i, fillC); R[i] = 0.8; H[i] = -0.02; }
    const n = 280;
    for (let s = 0; s < n; s++) {
      const cx = R0() * tile, cy = R0() * tile, L = lerp(0.25, 0.75, R0()), ang = (R0() - 0.5) * Math.PI * (R0() < 0.6 ? 0.5 : 1), rad = lerp(0.008, 0.016, R0());
      const dx = Math.cos(ang), dy = Math.sin(ang), col = pick(PAL, R0()), lay = s / n, tone = 0.8 + 0.3 * R0(), sd = Math.floor(R0() * 1e6);
      const x0 = Math.floor((cx - Math.abs(dx) * L / 2 - rad) / d), x1 = Math.ceil((cx + Math.abs(dx) * L / 2 + rad) / d);
      const y0 = Math.floor((cy - Math.abs(dy) * L / 2 - rad) / d), y1 = Math.ceil((cy + Math.abs(dy) * L / 2 + rad) / d);
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const qx = (px + 0.5) * d - cx, qy = (py + 0.5) * d - cy, along = qx * dx + qy * dy, across = -qx * dy + qy * dx;
        if (Math.abs(along) > L / 2 || Math.abs(across) > rad) continue;
        const ii = (((N - 1 - py) % N) + N) % N * N + ((px % N) + N) % N;   // ym up -> canvas row
        const prof = Math.sqrt(1 - (across / rad) ** 2), h = lay * 0.05 + rad * prof;
        if (h < H[ii]) continue;
        const end = L / 2 - Math.abs(along) < 0.006;   // pale cut ends
        const grain = 0.85 + 0.3 * vn(along * 60, across * 400, 1e6, 1e6, sd);
        H[ii] = h; alpha[ii] = 1; put(A, ii, end ? hexC('#d9b07a') : col, tone * grain * (0.6 + 0.4 * prof) * (0.7 + 0.3 * lay)); R[ii] = 0.75;
      }
    }
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.03, aoK: 0.5, aoR: 6, bake: 0.4, alpha });
  },
  otr_stair_glossy(N, tile) {   // glossy black stair wall with pale vertical drip streaks (stair_from_below_night): lacquer-like
    const { H, A, R } = bufs(N), cb = hexC('#141312'), cs = hexC('#5a5650');
    each(N, tile, (i, u, v) => {
      const st = fbm(u, v, 48, 2, 801, 4), band = clamp01((fbm(u, v, 6, 1, 811, 3) - 0.45) * 3);
      const streak = clamp01((st - 0.55) * 5) * band * (0.4 + 0.6 * fbm(u, v, 4, 3, 821, 3));
      H[i] = (fbm(u, v, 20, 6, 831, 3) - 0.5) * 0.002 + streak * 0.0005;
      put(A, i, mixC(cb, cs, streak * 0.8)); R[i] = 0.12 + 0.25 * streak + 0.05 * fbm(u, v, 30, 30, 841, 2);
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.002, aoK: 0.2, aoR: 4, bake: 0.1 });
  },
  // ===== MIYAEN =====
  miyaen_stone_cream(N, tile) { // cream split-stone band under the sign: irregular rectangular blocks, courses 6-15 cm, 12-45 cm long
    const C = courses(N, tile, { hMin: 0.06, hMax: 0.15, lMin: 0.12, lMax: 0.45, seed: 901, edgeJit: 0.005 });
    const { H, A, R } = bufs(N), PAL = ['#cdbfa3', '#dcd2bd', '#c2ad8a', '#b2ab9d', '#d6c9ae', '#b89a74', '#c9c0ae'];
    each(N, tile, (i, u, v) => {
      const e = C.ED[i], id = C.ID[i], r1 = hash2(id, 1, 901), r2 = hash2(id, 2, 901), j = 0.005;
      if (e < j) { H[i] = -0.01; put(A, i, hexC('#6e6a62')); R[i] = 0.95; return; }
      const split = ridged(u + r1, v + r2, 10, 10, 911, 3);
      H[i] = Math.min(1, (e - j) / 0.02) * 0.006 + split * 0.008 + (r1 - 0.5) * 0.006;
      put(A, i, pick(PAL, r2), (0.9 + 0.12 * r1) * (0.9 + 0.15 * split)); R[i] = 0.85;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.012, aoK: 0.7, aoR: 4, bake: 0.45 });
  },
  miyaen_stone_grey(N, tile) {  // grey irregular split stone (arched entrance wall): flat angular pieces ~13 cm, dark joints
    const pts = jitterPts(9, 9, 1001, 0.1, 0.8), V = voronoi(N, tile, pts, { warp: 0.006, warpF: 8, seed: 1001 });
    const { H, A, R } = bufs(N), PAL = ['#8a8e89', '#7f858a', '#948e82', '#a6a8a3', '#868a85', '#73766f'];
    each(N, tile, (i, u, v) => {
      const p = pts[V.ID[i]], e = V.ED[i], j = 0.006;
      if (e < j) { H[i] = -0.01; put(A, i, hexC('#4e4940')); R[i] = 0.95; return; }
      const sp = fbm(u + p.c, v, 16, 16, 1011, 3);
      H[i] = Math.min(1, (e - j) / 0.015) * 0.005 + sp * 0.005 + (p.v - 0.5) * 0.005;
      put(A, i, pick(PAL, p.c), (0.88 + 0.16 * p.v) * (0.9 + 0.2 * fbm(u, v, 48, 48, 1021, 2))); R[i] = 0.85;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.01, aoK: 0.7, aoR: 4, bake: 0.45 });
  },
  miyaen_roof_scale(N, tile) {  // dark slate-blue fish-scale roof tiles: 0.125 m wide, 0.10 m exposure, rows offset by half; U across, V up-slope
    const { H, A, R } = bufs(N), p = 0.1, w = 0.125, Rr = w / 2, PAL = ['#4b5664', '#5d6873', '#3a4452', '#475260', '#535e6b'];
    const edge = (k, xm) => { const off = (k & 1) * w / 2, c = ((xm - off) / w), dx = (c - Math.round(c)) * w; return k * p + Rr - Math.sqrt(Math.max(0, Rr * Rr - dx * dx)); };
    each(N, tile, (i, u, v, xm, ym) => {
      let k = Math.floor(ym / p) + 1; while (k > -2 && ym < edge(k, xm)) k--;
      const off = (k & 1) * w / 2, col = Math.round((xm - off) / w), id = ((k % 10) + 10) % 10 * 16 + ((col % 8) + 8) % 8;
      const t = clamp01((ym - edge(k, xm)) / p);          // 0 at this scale's lower rim
      const dx = ((xm - off) / w - col) * 2;               // -1..1 across the scale
      H[i] = (1 - t) * 0.012 + (1 - dx * dx) * 0.002 + (hash2(id, 3, 1101) - 0.5) * 0.002;
      const r = hash2(id, 1, 1101);
      put(A, i, pick(PAL, r), (0.9 + 0.15 * hash2(id, 2, 1101)) * (0.9 + 0.15 * fbm(u, v, 40, 40, 1111, 2)) * (0.85 + 0.15 * (1 - t)));
      R[i] = 0.55 + 0.1 * fbm(u, v, 20, 20, 1121, 2);
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.01, aoK: 0.8, aoR: 4, bake: 0.5 });
  },
  miyaen_slats(N, tile) {       // honey timber lap slats (ground-floor front wall + bench), 0.125 m pitch, grain along U
    const { H, A, R } = bufs(N), pitch = tile / 8, cd = hexC('#8a5532'), cl = hexC('#c08a58');
    each(N, tile, (i, u, v, xm, ym) => {
      const b = Math.floor(ym / pitch), t = 1 - (ym - b * pitch) / pitch;   // t 0 at the top of the board, 1 at its lower lip
      const jointU = hash2(b, 5, 1201) < 0.4 ? hash2(b, 6, 1201) * tile : -1, butt = jointU >= 0 && Math.abs(xm - jointU) < 0.002;
      const g = fbm(u + hash2(b, 1, 1201), v, 2, 64, 1211 + b, 4);
      let c = mixC(cd, cl, clamp01(0.3 + 1.1 * (g - 0.5) + 0.2 * hash2(b, 2, 1201)));
      if (t > 0.94 || butt) c = mixC(c, [0.1, 0.06, 0.03], 0.7);
      H[i] = 0.002 + 0.006 * t + (g - 0.5) * 0.0003 - (butt ? 0.003 : 0);
      put(A, i, c, 0.92 + 0.12 * hash2(b, 3, 1201)); R[i] = 0.6 + (g - 0.5) * 0.1;
    });
    return finish(N, tile, H, A, R, { normalK: 1, aoDepth: 0.004, aoK: 0.6, aoR: 2, bake: 0.4 });
  },
  miyaen_render: (N, tile) => renderRecipe(N, tile, { base: '#ebe7df', dirt: '#b9b2a6', stipple: 0.0008, rough: 0.9, seed: 1301, mott: 0.05 }),
  miyaen_halftimber: (N, tile) => woodRecipe(N, tile, { dark: '#2a1c15', light: '#4e3628', rough: 0.6, seed: 1401 }),
  miyaen_honey_timber: (N, tile) => woodRecipe(N, tile, { dark: '#7d4f2c', light: '#b9824e', rough: 0.55, seed: 1501 }),
  // ===== TRẠM MEN (42 TCĐ fork house, formerly NOBAR) =====
  tram_men_render: (N, tile) => renderRecipe(N, tile, { base: '#d8d0bd', dirt: '#a8a08e', stipple: 0.0016, rough: 0.92, seed: 1601, mott: 0.09 }),
  tram_men_cornice: (N, tile) => renderRecipe(N, tile, { base: '#e2dccd', dirt: '#bdb5a4', stipple: 0.0006, rough: 0.82, seed: 1701, mott: 0.05 }),
  tram_men_timber: (N, tile) => woodRecipe(N, tile, { dark: '#2e1c13', light: '#5e3d29', rough: 0.45, seed: 1801 }),
};

const P = (f) => 'references/' + f;
const TCD = '21_truong_cong_dinh/owner/', OTR = '05_on_the_rocks/img/';
// name -> { tile m, building, source photo, sampled rect px [x, y, w, h] + median hex, chosen albedo hex, note }
export const TEX_INFO = {
  otr_pebble_black: { tile: 1.0, b: 'On The Rocks', src: P(OTR + 'OWNER_garden_sign_wall.webp'), rect: [201, 187, 124, 104], sampled: '#1f1d1a', hex: '#2b2925', note: 'night, spot-lit; also OWNER_backbar_front (#373124). Pebble size 6-11 cm scaled off the 40 cm sign (M).' },
  otr_stone_block: { tile: 1.6, b: 'On The Rocks', src: P(OTR + 'OWNER_garden_sign_wall.webp'), rect: [15, 125, 101, 305], sampled: '#52483b', hex: '#a49d90', note: 'night sample; day OWNER_garden_path_day #453626 (sun-warmed). Albedo INFERRED pale grey-beige.' },
  otr_backbar_wood: { tile: 1.2, b: 'On The Rocks', src: P(OTR + 'OWNER_backbar_front.webp'), rect: [204, 150, 228, 225], sampled: '#231e1a', hex: '#2a231d', note: 'dark panel wall left of the back bar; 1.2 x 0.6 m panels INFERRED.' },
  otr_plaster_white: { tile: 1.5, b: 'On The Rocks', src: P(OTR + 'OWNER_interior_main_room.webp'), rect: [710, 67, 150, 133], sampled: '#b2aba9', hex: '#e5e0dc', note: 'sculpted curved stair wall; light15 #eae4e4.' },
  otr_terrazzo: { tile: 1.0, b: 'On The Rocks', src: P(OTR + 'OWNER_stair_from_below_night.png'), rect: null, sampled: null, hex: '#6f6b65', note: 'stair treads / path, washed gravel-terrazzo; colour INFERRED (night photo).' },
  otr_twig: { tile: 1.5, b: 'On The Rocks', src: P(OTR + 'OWNER_garden_sign_wall.webp'), rect: [116, 21, 581, 118], sampled: '#1e130b', hex: '#9c6a3e', note: 'twig canopy; lit twigs light15 #624f41 at night -> day bark INFERRED. Has alphaMap (alphaTest 0.5, DoubleSide).' },
  otr_stair_glossy: { tile: 1.5, b: 'On The Rocks', src: P(OTR + 'OWNER_stair_from_below_night.png'), rect: null, sampled: null, hex: '#141312', note: 'glossy black wall with pale drip streaks beside the stair; roughness 0.12-0.4. INFERRED values.' },
  miyaen_stone_cream: { tile: 1.2, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: null, sampled: null, hex: '#cdbfa3', note: 'band under the sign; blocks 12-45 x 6-15 cm (M, door 2.1 m). Hex INFERRED (sign letters cover the band).' },
  miyaen_stone_grey: { tile: 1.2, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: [335, 441, 23, 80], sampled: '#868a85', hex: '#8a8e89', note: 'arched entrance wall; joints dark15 #4e4940.' },
  miyaen_roof_scale: { tile: 1.0, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: [23, 314, 161, 60], sampled: '#505c6b', hex: '#4b5664', note: 'fish-scale tiles 12.5 x 10 cm (M). U across slope, V up slope.' },
  miyaen_slats: { tile: 1.0, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: [174, 441, 64, 107], sampled: '#84563b', hex: '#b07a4c', note: '8 slats per metre (M); light15 #b58663.' },
  miyaen_render: { tile: 2.0, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: [381, 287, 23, 27], sampled: '#9a9186', hex: '#ebe7df', note: 'white render in shade; dusk #819398 (blue light).' },
  miyaen_halftimber: { tile: 1.0, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_dusk.png'), rect: null, sampled: null, hex: '#3f2c22', note: 'dark half-timber strips upstairs; INFERRED.' },
  miyaen_honey_timber: { tile: 1.0, b: 'MIYAEN', src: P(TCD + 'OWNER_miyaen_day.png'), rect: [124, 187, 28, 53], sampled: '#654943', hex: '#a97140', note: 'eave beams / posts; sample in shade.' },
  tram_men_render: { tile: 2.0, b: 'TRẠM MEN', src: P(TCD + 'OWNER_fork_house_now_night.webp'), rect: [698, 272, 26, 59], sampled: '#d6dbd6', hex: '#d8d0bd', note: 'cream stone-textured render; night LED makes it cool; upper wall #aba897.' },
  tram_men_cornice: { tile: 1.0, b: 'TRẠM MEN', src: P(TCD + 'OWNER_fork_house_now_night.webp'), rect: [512, 160, 90, 35], sampled: '#d0d1c9', hex: '#e2dccd', note: 'pale moulded cornice / balustrade band.' },
  tram_men_timber: { tile: 1.0, b: 'TRẠM MEN', src: P(TCD + 'OWNER_fork_house_now_night.webp'), rect: [749, 266, 13, 59], sampled: '#3d2925', hex: '#4a3022', note: 'dark varnished window frames / box windows.' },
};
export const HERO_TEX_NAMES = Object.keys(TEX_INFO);
// legacy alias (first brief): nobar_* -> tram_men_*
const ALIAS = { nobar_render: 'tram_men_render', nobar_cornice: 'tram_men_cornice', nobar_timber: 'tram_men_timber' };

const TEX = new Map(), MAT = new Map();
export function heroTile(name) { name = ALIAS[name] || name; return TEX_INFO[name].tile; }
export function heroTexture(name, N = 512) {
  name = ALIAS[name] || name; const k = name + '|' + N;
  if (!TEX.has(k)) { if (!GEN[name]) throw new Error('heroTex: unknown ' + name); TEX.set(k, GEN[name](N, TEX_INFO[name].tile)); }
  return TEX.get(k);
}
function wetPatch(mat, env, amount = 1) {   // same wet response as arch.js wetPatch (env.uWet uniform)
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.uWet = env.uWet;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor*0.35, uWet*${amount.toFixed(2)});`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.35*uWet*${amount.toFixed(2)};`);
  };
  mat.customProgramCacheKey = function () { return this.onBeforeCompile.toString() + '|heroWet'; };
  return mat;
}
// opts: env (arch env with uWet -> wet response), vertexColors (geometry has a colour attribute), color, repeat [u, v],
// rotate (true = grain / courses turned 90°, e.g. vertical timber posts), side, normalScale, N (texture size)
export function heroMaterial(name, opts = {}) {
  name = ALIAS[name] || name;
  const { env = null, vertexColors = false, color = 0xffffff, repeat = null, rotate = false, side = null, normalScale = 1, N = 512 } = opts;
  const k = [name, !!env, vertexColors, color, repeat && repeat.join('x'), rotate, side, normalScale, N].join('|');
  if (MAT.has(k)) return MAT.get(k);
  const T = heroTexture(name, N), tw = (t) => {
    if (!t || (!repeat && !rotate)) return t;
    const c = t.clone(); if (repeat) c.repeat.set(repeat[0], repeat[1]); if (rotate) { c.center.set(0.5, 0.5); c.rotation = Math.PI / 2; } c.needsUpdate = true; return c;
  };
  const twig = !!T.alphaMap;
  const m = new THREE.MeshStandardMaterial({
    color, map: tw(T.map), normalMap: tw(T.normalMap), roughnessMap: tw(T.orm), aoMap: tw(T.orm), alphaMap: tw(T.alphaMap),
    roughness: 1, metalness: 0, vertexColors, alphaTest: twig ? 0.5 : 0, side: side ?? (twig ? THREE.DoubleSide : THREE.FrontSide),
  });
  m.normalScale.set(normalScale, normalScale); m.name = 'H_' + name;
  if (env && env.uWet) wetPatch(m, env);
  MAT.set(k, m); return m;
}
export const SAMPLED = TEX_INFO;   // kept for builders who read the earlier SAMPLED table
