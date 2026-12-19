import * as THREE from 'three';

// Procedural rubble-stone texture set for the Hoa Sữa / tyna stone corner (tcd-stageC, 2026-12-15).
// Independently generated at load time (no photo, no downloaded texture): a tileable jittered-grid Voronoi with domain
// warp gives irregular, rounded field stones (~15-35 cm at the 1.6 m tile used by arch.js _stoneCorner) separated by
// dark recessed joints (~1.5 cm). Character read off video QEwy90 11-37_5 / 11-40 / 11-45 (research only, never sampled):
// rounded river / field stones, mixed blue-grey, beige, tan and a few brown / dark stones, thin dark joints, no coursing.
// Output: { map (sRGB albedo), normalMap (OpenGL / green-up), orm (R = AO, G = roughness) }, 512 x 512, built once.
let CACHE = null;
export const RUBBLE_TILE_M = 1.6;   // metres covered by one texture tile (arch.js passes this as the _rect tile)

function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// tileable value noise on a period-P lattice
function vnoise(x, y, P, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const m = (v) => ((v % P) + P) % P;
  const a = hash2(m(xi), m(yi), s), b = hash2(m(xi + 1), m(yi), s), c = hash2(m(xi), m(yi + 1), s), d = hash2(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, P, s, oct = 4) { let v = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { v += a * vnoise(x * f, y * f, P * f, s + o * 17); n += a; a *= 0.5; f *= 2; } return v / n; }

export function rubbleTextures(N = 512) {
  if (CACHE) return CACHE;
  const G = 8;                       // 8 x 8 grid cells per tile -> ~55 stones after merges
  const pts = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    if (hash2(i, j, 91) < 0.14) continue;   // ~14 % of seeds dropped: neighbours grow into larger stones (size variety)
    const jx = 0.15 + 0.7 * hash2(i, j, 3), jy = 0.15 + 0.7 * hash2(i, j, 5);
    pts.push({ x: (i + jx) / G, y: (j + jy) / G, c: hash2(i, j, 7), v: hash2(i, j, 11), r: hash2(i, j, 13) });
  }
  // stone palette (sRGB 0-1): blue-grey, grey, beige, tan, light, brown, dark grey (weights by repeats)
  const PAL = [[0.49, 0.52, 0.56], [0.49, 0.52, 0.56], [0.56, 0.55, 0.52], [0.56, 0.55, 0.52], [0.64, 0.60, 0.53], [0.64, 0.60, 0.53],
    [0.60, 0.52, 0.41], [0.71, 0.68, 0.63], [0.43, 0.35, 0.28], [0.35, 0.36, 0.37]];
  const H = new Float32Array(N * N), ST = new Int32Array(N * N), ED = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // domain warp (tileable) for irregular, non-polygonal outlines
    const u = x / N, v = y / N;
    const wx = u + (fbm(u * 6, v * 6, 6, 21, 3) - 0.5) * 0.045, wy = v + (fbm(u * 6, v * 6, 6, 37, 3) - 0.5) * 0.045;
    let d1 = 1e9, d2 = 1e9, k1 = -1, k2 = -1, p1x = 0, p1y = 0, p2x = 0, p2y = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      let dx = wx - p.x, dy = wy - p.y; dx -= Math.round(dx); dy -= Math.round(dy);   // torus wrap
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; k2 = k1; p2x = p1x; p2y = p1y; d1 = d; k1 = k; p1x = dx; p1y = dy; }
      else if (d < d2) { d2 = d; k2 = k; p2x = dx; p2y = dy; }
    }
    // distance to the bisector of the two nearest seeds (in tile units)
    const bx = p1x - p2x, by = p1y - p2y, bl = Math.hypot(bx, by) || 1e-6;
    const edge = (d2 - d1) / (2 * bl);
    ED[y * N + x] = edge; ST[y * N + x] = k1;
  }
  const px = 1 / N;   // tile units per pixel
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = (i / N) | 0, u = x / N, v = y / N, e = ED[i], p = pts[ST[i]];
    const jw = (3.2 + 2.2 * fbm(u * 10, v * 10, 10, 51, 2)) * px;   // joint half-width ~0.8-1.4 cm
    const R = (0.028 + 0.02 * p.r);                                  // dome radius (tile units)
    let h;
    if (e < jw) h = -0.25 + 0.1 * fbm(u * 40, v * 40, 40, 61, 2);   // recessed mortar
    else { const t = Math.min(1, (e - jw) / R); h = 1 - (1 - t) * (1 - t); h *= 0.75 + 0.25 * p.v; h += (fbm(u * 24, v * 24, 24, 71, 3) - 0.5) * 0.22; }
    H[i] = h;
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cA = mk(), cN = mk(), cO = mk();
  const A = cA.getContext('2d').createImageData(N, N), Nn = cN.getContext('2d').createImageData(N, N), O = cO.getContext('2d').createImageData(N, N);
  const S = 3.2;   // normal strength
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N, e = ED[i], p = pts[ST[i]], h = H[i];
    const jw = (3.2 + 2.2 * fbm(u * 10, v * 10, 10, 51, 2)) * px, mortar = e < jw;
    let r, g, b;
    if (mortar) { const m = 0.17 + 0.06 * fbm(u * 30, v * 30, 30, 81, 2); r = m; g = m * 0.97; b = m * 0.93; }
    else {
      const c = PAL[Math.floor(p.c * PAL.length) % PAL.length], tone = 0.86 + 0.18 * p.v;
      const grain = 0.88 + 0.24 * fbm(u * 64, v * 64, 64, 91, 3), mott = 0.92 + 0.16 * fbm(u * 12 + p.c * 7, v * 12, 12, 101, 3);
      const sh = 0.78 + 0.22 * Math.max(0, Math.min(1, h));   // baked rounding (edges of each stone a little darker)
      const k = tone * grain * mott * sh; r = c[0] * k; g = c[1] * k; b = c[2] * k;
    }
    const o = i * 4;
    A.data[o] = Math.min(255, r * 255); A.data[o + 1] = Math.min(255, g * 255); A.data[o + 2] = Math.min(255, b * 255); A.data[o + 3] = 255;
    const hx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
    let nx = -hx * S, ny = hy * S, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    Nn.data[o] = (nx * 0.5 + 0.5) * 255; Nn.data[o + 1] = (ny * 0.5 + 0.5) * 255; Nn.data[o + 2] = (nz * 0.5 + 0.5) * 255; Nn.data[o + 3] = 255;
    const ao = mortar ? 0.45 : 0.72 + 0.28 * Math.max(0, Math.min(1, h)), rough = mortar ? 0.97 : 0.7 + 0.18 * fbm(u * 20, v * 20, 20, 111, 2);
    O.data[o] = ao * 255; O.data[o + 1] = rough * 255; O.data[o + 2] = 0; O.data[o + 3] = 255;
  }
  cA.getContext('2d').putImageData(A, 0, 0); cN.getContext('2d').putImageData(Nn, 0, 0); cO.getContext('2d').putImageData(O, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; return t; };
  CACHE = { map: T(cA, true), normalMap: T(cN, false), orm: T(cO, false), canvases: { albedo: cA, normal: cN, orm: cO } };
  return CACHE;
}
