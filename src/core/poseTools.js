import * as THREE from 'three';
import { BOOKMARKS } from './bookmarks.js';

// STRUCTURE-FIRST tools (owner 19/12: "làm cc đo tự động trước"). Installed by bookmarks.js under ?qa=1, after gridSbs.
//
//   await QA.refGrid(id, { zoom: [x0, y0, x1, y1] })   -> screenshots/tcd/refgrid/<id>.jpg : the ref photo with pixel coordinates
//                                                        (read px of corners from it; coordinates are ORIGINAL ref pixels)
//   await QA.worldAt(id, px, py)                       -> world point the game ray through ref pixel (px, py) hits, at the bookmark pose
//   await QA.project(id, [[x, y, z], ...])             -> ref pixels of world points at the bookmark pose
//   QA.snapCorner(id, px, py, r)                       -> strongest corner (Harris) within r px of (px, py) in the ref
//   await QA.solvePose(id, pairs, o)                   -> camera solve (PnP, Levenberg-Marquardt) from 5-8 pairs
//        pairs = [{ px: [x, y] (ref pixels), w: [X, Y, Z] (world), name, snap: r }]
//        o.fixFov (true = keep bookmark fov, or a number), o.fixRoll, o.save (default true when trusted), o.force
//        Trusted = rms <= 8 px and max <= 16 px. Saved to tests/poses/solved.json and merged into QA.bookmarks (fly pose,
//        exact camera, no collider push). The original pose is kept in QA.poseOrig[id]. ?nosolved disables the merge.
//   await QA.edgeErr(id, o)                            -> { g2r: { median, p90, over05 }, cells, worst, pass } in GRID CELLS (12 x 8)
//        game edges = STRUCTURE edges (normal + depth discontinuities of the geometry, no textures), photo edges = Canny.
//        For every game edge pixel: distance to the nearest photo edge of similar orientation (±34°). PASS = p90 <= 0.5 cell
//        and no grid cell (>= 60 edge px, o.minCellPx) with a MEDIAN > 0.5 (robust to photo clutter; noise floor: a render compared with itself gives median 0.08, p90 0.37). o.ignore = [[c0, r0, c1, r1], ...] grid-cell rects (people, cars),
//        o.maxDist (m, default 150), o.pose (ad-hoc pose)
//   await QA.overlay(id, o)                            -> screenshots/tcd/overlay/<id><o.suffix>.jpg : game render, ref at o.alpha (0.5)
//        on top, photo edges magenta, game structure edges cyan, bad cells red with their mean error; + the edgeErr numbers
//   QA.poseSelfTest()                                  -> math checks of the projection / roll mapping (no rendering)
//
// Ref photos are research only: they are read at run time for measuring and never become textures.

const D2R = Math.PI / 180;
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('no image ' + src)); i.src = src; }); }
const refOf = (b, o = {}) => o.ref || (b.frame ? 'references/30_video_qewy90/frames_tcd/' + b.frame + '.jpg' : b.ref);

// same letterbox / pillarbox crop as QA.gridSbs (rows/cols whose mean luma < 10)
function detectCrop(img, on = true) {
  const crop = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }; if (!on) return crop;
  const s = document.createElement('canvas'); s.width = crop.w; s.height = crop.h; const sx = s.getContext('2d', { willReadFrequently: true }); sx.drawImage(img, 0, 0);
  const d = sx.getImageData(0, 0, crop.w, crop.h).data, Wd = crop.w, Hd = crop.h;
  const rowDark = (y) => { let t = 0; for (let i = 0; i < Wd; i += 4) { const k = (y * Wd + i) * 4; t += d[k] + d[k + 1] + d[k + 2]; } return t / (3 * Math.ceil(Wd / 4)) < 10; };
  const colDark = (xx) => { let t = 0; for (let j = 0; j < Hd; j += 4) { const k = (j * Wd + xx) * 4; t += d[k] + d[k + 1] + d[k + 2]; } return t / (3 * Math.ceil(Hd / 4)) < 10; };
  let y0 = 0, y1 = Hd - 1, x0 = 0, x1 = Wd - 1;
  while (y0 < Hd / 3 && rowDark(y0)) y0++; while (y1 > Hd * 2 / 3 && rowDark(y1)) y1--;
  while (x0 < Wd / 3 && colDark(x0)) x0++; while (x1 > Wd * 2 / 3 && colDark(x1)) x1--;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// ---------------------------------------------------------------- camera model (= player fp camera: rotation YXZ (pitch, yaw, roll), looks down -z)
// p = [x, y, z, yaw, pitch, roll, fovDeg]; returns normalized image coords (u right, v down, 0..1 over the crop) and depth
export function projectN(p, ra, X, Y, Z) {
  const [cx, cy, cz, yaw, pitch, roll, fov] = p;
  const dx = X - cx, dy = Y - cy, dz = Z - cz;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const x1 = cyw * dx - syw * dz, z1 = syw * dx + cyw * dz, y1 = dy;
  const y2 = cp * y1 + sp * z1, z2 = -sp * y1 + cp * z1;
  const x3 = cr * x1 + sr * y2, y3 = -sr * x1 + cr * y2;
  const depth = -z2, t = Math.tan(fov * D2R / 2);
  const nx = x3 / (depth * t * ra), ny = y3 / (depth * t);
  return { u: (nx + 1) / 2, v: (1 - ny) / 2, depth };
}
// a ref pixel taken with roll -> the same ray's pixel in the roll-0 game frame (square pixels, rotation about the centre)
export function unroll(u, v, roll, W, H) {
  const x = (u - 0.5) * W, y = (0.5 - v) * H, c = Math.cos(roll), s = Math.sin(roll);
  const x0 = c * x - s * y, y0 = s * x + c * y;
  return { u: x0 / W + 0.5, v: 0.5 - y0 / H };
}

function solveLin(A, b) {   // Gaussian elimination with partial pivoting, A k x k (copied)
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-18) return null; [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function invert(A) { const n = A.length, out = A.map(() => new Array(n).fill(0)); for (let j = 0; j < n; j++) { const e = new Array(n).fill(0); e[j] = 1; const c = solveLin(A, e); if (!c) return null; for (let i = 0; i < n; i++) out[i][j] = c[i]; } return out; }

// Levenberg-Marquardt over the free parameters; resid(p) -> array
function lm(p0, free, resid, steps, iters = 300) {
  let p = p0.slice(), r = resid(p), cost = r.reduce((s, v) => s + v * v, 0), lam = 1e-3, J = null;
  const k = free.length;
  const jac = (p, r) => { const Jm = r.map(() => new Array(k)); free.forEach((pi, j) => { const q = p.slice(); q[pi] += steps[pi]; const rq = resid(q); for (let i = 0; i < r.length; i++) Jm[i][j] = (rq[i] - r[i]) / steps[pi]; }); return Jm; };
  for (let it = 0; it < iters; it++) {
    J = jac(p, r);
    const A = Array.from({ length: k }, () => new Array(k).fill(0)), g = new Array(k).fill(0);
    for (let i = 0; i < r.length; i++) for (let a = 0; a < k; a++) { g[a] += J[i][a] * r[i]; for (let c = 0; c < k; c++) A[a][c] += J[i][a] * J[i][c]; }
    let improved = false;
    for (let t = 0; t < 12; t++) {
      const Ad = A.map((row, a) => row.map((v, c) => a === c ? v + lam * (v + 1e-9) : v));
      const dp = solveLin(Ad, g.map(v => -v)); if (!dp) { lam *= 10; continue; }
      const q = p.slice(); free.forEach((pi, j) => q[pi] += dp[j]);
      const rq = resid(q), cq = rq.reduce((s, v) => s + v * v, 0);
      if (cq < cost) { const rel = (cost - cq) / Math.max(cost, 1e-12); p = q; r = rq; cost = cq; lam = Math.max(lam / 3, 1e-9); improved = true; if (rel < 1e-12) it = iters; break; }
      lam *= 4;
    }
    if (!improved) break;
  }
  return { p, r, cost, J: jac(p, r) };
}

// ---------------------------------------------------------------- image helpers
function lumaOf(ctx, W, H) { const d = ctx.getImageData(0, 0, W, H).data, a = new Float32Array(W * H); for (let i = 0; i < W * H; i++) a[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; return a; }
function blur(a, W, H, sigma) {
  const R = Math.max(1, Math.ceil(sigma * 2.5)), k = []; let ks = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); ks += v; } for (let i = 0; i < k.length; i++) k[i] /= ks;
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let i = -R; i <= R; i++) { const xx = Math.min(W - 1, Math.max(0, x + i)); s += a[y * W + xx] * k[i + R]; } t[y * W + x] = s; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let i = -R; i <= R; i++) { const yy = Math.min(H - 1, Math.max(0, y + i)); s += t[yy * W + x] * k[i + R]; } o[y * W + x] = s; }
  return o;
}
function sobel(a, W, H) {
  const gx = new Float32Array(W * H), gy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, A = (dx, dy) => a[i + dy * W + dx];
    gx[i] = (A(1, -1) + 2 * A(1, 0) + A(1, 1)) - (A(-1, -1) + 2 * A(-1, 0) + A(-1, 1));
    gy[i] = (A(-1, 1) + 2 * A(0, 1) + A(1, 1)) - (A(-1, -1) + 2 * A(0, -1) + A(1, -1));
  }
  return { gx, gy };
}
// Canny-lite: NMS + hysteresis; hi = percentile of the non-zero NMS magnitudes
function canny(a, W, H, { sigma = 1.4, hiPct = 0.8, loFrac = 0.5 } = {}) {
  const { gx, gy } = sobel(blur(a, W, H, sigma), W, H), mag = new Float32Array(W * H), nm = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) mag[i] = Math.hypot(gx[i], gy[i]);
  const vals = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, m = mag[i]; if (m < 4) continue;
    const ang = Math.atan2(gy[i], gx[i]); let ox = Math.round(Math.cos(ang)), oy = Math.round(Math.sin(ang));
    if (m >= mag[i + oy * W + ox] && m > mag[i - oy * W - ox]) { nm[i] = m; vals.push(m); }
  }
  vals.sort((p, q) => p - q); const hi = vals.length ? vals[Math.floor(vals.length * hiPct)] : 1e9, lo = hi * loFrac;
  const e = new Uint8Array(W * H), st = [];
  for (let i = 0; i < W * H; i++) if (nm[i] >= hi) { e[i] = 1; st.push(i); }
  while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!e[j] && nm[j] >= lo) { e[j] = 1; st.push(j); } } }
  return { e, gx, gy };
}
// orientation bin (8 bins of 22.5° over 180°) of every edge pixel, from the 5x5 structure tensor of the gradient
function orientBins(e, gx, gy, W, H) {
  const b = new Int8Array(W * H).fill(-1);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x; if (!e[i]) continue;
    let xx = 0, yy = 0, xy = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * W + dx, a = gx[j], c = gy[j]; xx += a * a; yy += c * c; xy += a * c; }
    let th = 0.5 * Math.atan2(2 * xy, xx - yy); if (th < 0) th += Math.PI;
    b[i] = Math.round(th / (Math.PI / 8)) % 8;
  }
  return b;
}
// exact squared EDT (Felzenszwalb) with per-axis spacing (sx, sy) -> squared distances in those units
function edt(mask, W, H, sx, sy) {
  const INF = 1e20, f = new Float64Array(W * H); for (let i = 0; i < W * H; i++) f[i] = mask[i] ? 0 : INF;
  const n = Math.max(W, H), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), d = new Float64Array(n);
  const pass = (len, s, get, set) => {
    for (let q = 0; q < len; q++) g[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let sg; for (;;) { const p = v[k]; sg = ((g[q] - g[p]) + s * s * (q * q - p * p)) / (2 * s * s * (q - p)); if (sg <= z[k]) k--; else break; }
      k++; v[k] = q; z[k] = sg; z[k + 1] = Infinity;
    }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const t = (q - v[k]) * s; d[q] = t * t + g[v[k]]; }
    for (let q = 0; q < len; q++) set(q, d[q]);
  };
  for (let x = 0; x < W; x++) pass(H, sy, q => f[q * W + x], (q, val) => { f[q * W + x] = val; });
  for (let y = 0; y < H; y++) pass(W, sx, q => f[y * W + q], (q, val) => { f[y * W + q] = val; });
  return f;
}
function pct(a, p) { if (!a.length) return null; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }
const r3 = v => v == null ? null : Math.round(v * 1000) / 1000;

export function installPose(qa) {
  const bm = qa.bm, scene = qa.scene, renderer = qa.renderer;
  qa.poseOrig = qa.poseOrig || {};
  let solved = {}; const noSolved = new URLSearchParams(location.search).has('nosolved');
  // merge solved poses into BOOKMARKS (a landmark rebuild re-creates its bookmark objects, so this runs before every tool call)
  const merge = () => {
    if (noSolved) return;
    for (const [id, s] of Object.entries(solved)) {
      const b = BOOKMARKS[id]; if (!b || b._solved === s.at) continue;
      qa.poseOrig[id] = { ...b };
      Object.assign(b, s.pose, { fly: true, _solved: s.at, solved: { rms: s.rms, max: s.max, n: s.n, at: s.at, pairs: s.pairs } });
      if (!/\[solved\]/.test(b.label || '')) b.label = (b.label || id) + ' [solved]';
    }
  };
  qa.mergeSolved = merge;
  const loadSolved = async () => { try { const r = await fetch('tests/poses/solved.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) solved = await r.json(); } catch (e) { /* none yet */ } merge(); };
  qa.posesReady = loadSolved();
  // bookmarks are created by landmark modules as they load: merge again for a while, and before every QA shot
  { let n = 0; const t = setInterval(() => { merge(); if (++n > 40) clearInterval(t); }, 1500); }
  for (const k of ['gridSbs', 'lookShot']) { const f = qa[k]; if (typeof f === 'function' && !f._merged) { qa[k] = async (...a) => { await qa.posesReady; merge(); return f(...a); }; qa[k]._merged = true; } }
  { const ap = bm.apply.bind(bm); bm.apply = async (id) => { await qa.posesReady; merge(); return ap(id); }; }

  // the exact camera of a bookmark (applies the pose: non-fly poses get the ground height / collider push of player.place)
  const camOf = async (b0) => {
    const b = { fov: 62, ...b0 }; bm._pose(b); const P = qa.player;
    return [P.pos.x, P.pos.y + (b.eye || 1.62), P.pos.z, b.yaw, b.pitch, b.roll || 0, b.fov];
  };
  const getRef = async (id, o = {}) => {
    await qa.posesReady; merge();
    const b = o.pose || BOOKMARKS[id]; if (!b) throw new Error('unknown bookmark ' + id);
    const src = refOf(b, o); if (!src) throw new Error('bookmark ' + id + ' has no ref');
    const img = await loadImg(src), crop = detectCrop(img, o.crop !== false);
    return { b, src, img, crop, ra: crop.w / crop.h };
  };
  const toN = (crop, px, py) => ({ u: (px - crop.x) / crop.w, v: (py - crop.y) / crop.h });
  const toPx = (crop, u, v) => [crop.x + u * crop.w, crop.y + v * crop.h];

  qa.project = async (id, pts, o = {}) => {
    const { b, crop, ra } = await getRef(id, o), p = await camOf(b);
    return pts.map(w => { const q = projectN(p, ra, w[0], w[1], w[2]); return q.depth > 0 ? toPx(crop, q.u, q.v).map(v => +v.toFixed(1)) : null; });
  };

  // ray through a ref pixel at the bookmark camera -> first visible hit
  const ray = new THREE.Raycaster(); ray.far = 400;
  const visibleHit = (h) => { const o = h.object; if (o.isPoints || o.isSprite || o.isLine || o === qa.atmo?.sky) return false; if (o.material?.side === THREE.BackSide && o.geometry?.type === 'SphereGeometry') return false; for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  qa.worldAt = async (id, px, py, o = {}) => {
    const { b, crop, ra } = await getRef(id, o), p = await camOf(b);
    const n = unroll(...Object.values(toN(crop, px, py)), p[5], crop.w, crop.h);
    const cam = new THREE.PerspectiveCamera(p[6], ra, 0.05, 2000); cam.position.set(p[0], p[1], p[2]); cam.rotation.set(p[4], p[3], 0, 'YXZ'); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    ray.setFromCamera(new THREE.Vector2(n.u * 2 - 1, 1 - n.v * 2), cam);
    const hit = ray.intersectObjects(scene.children, true).find(visibleHit);
    return hit ? { w: [r3(hit.point.x), r3(hit.point.y), r3(hit.point.z)], dist: r3(hit.distance), object: hit.object.name || hit.object.parent?.name || hit.object.type } : null;
  };

  // Harris corner snap in the full-res ref
  const refLuma = {};
  qa.snapCorner = async (id, px, py, r = 8, o = {}) => {
    const { img, src } = await getRef(id, o);
    if (!refLuma[src]) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); refLuma[src] = { W: c.width, H: c.height, a: lumaOf(x, c.width, c.height) }; }
    const { W, H, a } = refLuma[src], R = r + 4, x0 = Math.max(0, Math.round(px) - R), y0 = Math.max(0, Math.round(py) - R), x1 = Math.min(W - 1, Math.round(px) + R), y1 = Math.min(H - 1, Math.round(py) + R);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, sub = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sub[y * w + x] = a[(y0 + y) * W + x0 + x];
    const { gx, gy } = sobel(blur(sub, w, h, 1), w, h); let best = null;
    for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
      if (Math.hypot(x0 + x - px, y0 + y - py) > r) continue;
      let xx = 0, yy = 0, xy = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (y + dy) * w + x + dx; xx += gx[j] ** 2; yy += gy[j] ** 2; xy += gx[j] * gy[j]; }
      const resp = xx * yy - xy * xy - 0.05 * (xx + yy) ** 2; if (!best || resp > best.resp) best = { px: x0 + x, py: y0 + y, resp };
    }
    return best ? [best.px, best.py] : [px, py];
  };

  qa.solvePose = async (id, pairs, o = {}) => {
    const { b, crop, ra } = await getRef(id, o);
    if (!pairs || pairs.length < 4) throw new Error('solvePose needs >= 4 pairs (5-8 recommended)');
    const P = [];
    for (const q of pairs) { let px = q.px; if (q.snap) px = await qa.snapCorner(id, px[0], px[1], q.snap, o); P.push({ name: q.name || '', px, w: q.w, ...toN(crop, px[0], px[1]) }); }
    const base = qa.poseOrig[id] && o.fromOriginal ? qa.poseOrig[id] : b;
    const p0 = await camOf(base); if (typeof o.fixFov === 'number') p0[6] = o.fixFov;
    const free = [0, 1, 2, 3, 4]; if (!o.fixRoll && P.length >= 6) free.push(5); if (!o.fixFov) free.push(6);
    if (o.fixY) free.splice(free.indexOf(1), 1);
    const steps = [1e-4, 1e-4, 1e-4, 1e-6, 1e-6, 1e-6, 1e-4];
    const resid = (p) => { const r = []; for (const q of P) { const pr = projectN(p, ra, q.w[0], q.w[1], q.w[2]); if (!(pr.depth > 0.05) || !(p[6] > 5 && p[6] < 150)) { r.push(1e4, 1e4); continue; } r.push((pr.u - q.u) * crop.w, (pr.v - q.v) * crop.h); } return r; };
    // multi-start around the current pose
    const starts = [p0]; for (const [dx, dz, dyaw] of [[0, 0, 0.15], [0, 0, -0.15], [1.5, 0, 0], [-1.5, 0, 0], [0, 1.5, 0], [0, -1.5, 0], [2, 2, 0.1], [-2, -2, -0.1]]) { const s = p0.slice(); s[0] += dx; s[2] += dz; s[3] += dyaw; starts.push(s); }
    let best = null; for (const s of starts) { const r = lm(s, free, resid, steps); if (!best || r.cost < best.cost) best = r; }
    const p = best.p, res = []; for (let i = 0; i < P.length; i++) res.push(Math.hypot(best.r[2 * i], best.r[2 * i + 1]));
    const rms = Math.sqrt(res.reduce((s, v) => s + v * v, 0) / res.length), max = Math.max(...res);
    // 1-sigma parameter uncertainty from the residual scatter
    const dof = Math.max(1, 2 * P.length - free.length), s2 = best.cost / dof;
    const JTJ = free.map((_, a) => free.map((__, c) => best.J.reduce((s, row) => s + row[a] * row[c], 0))), inv = invert(JTJ);
    const sd = {}; const names = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'fov']; if (inv) free.forEach((pi, j) => { let v = Math.sqrt(Math.max(0, inv[j][j] * s2)); if (pi === 3 || pi === 4 || pi === 5) v /= D2R; sd[names[pi]] = +v.toFixed(3); });
    const eye = o.eye ?? b.eye ?? 1.6;
    const pose = { x: r3(p[0]), z: r3(p[2]), y: r3(p[1] - eye), eye, yaw: +p[3].toFixed(5), pitch: +p[4].toFixed(5), roll: +p[5].toFixed(5), fov: +p[6].toFixed(3) };
    // depth spread: thickness of the point cloud along its weakest axis vs the camera distance (coplanar points let the pose absorb geometry errors)
    const cen = [0, 1, 2].map(k => P.reduce((s, q) => s + q.w[k], 0) / P.length), Cm = [0, 1, 2].map(a => [0, 1, 2].map(c => P.reduce((s, q) => s + (q.w[a] - cen[a]) * (q.w[c] - cen[c]), 0) / P.length));
    let ev = 1e9; for (let t = 0; t < 360; t += 3) for (let u = -90; u <= 90; u += 3) { const d = [Math.cos(u * D2R) * Math.cos(t * D2R), Math.sin(u * D2R), Math.cos(u * D2R) * Math.sin(t * D2R)]; let v = 0; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) v += d[a] * Cm[a][c] * d[c]; ev = Math.min(ev, v); }
    const camDist = Math.hypot(cen[0] - p[0], cen[1] - p[1], cen[2] - p[2]), depthSpread = Math.sqrt(Math.max(0, ev)) / camDist;
    const stable = (sd.x ?? 0) <= 0.3 && (sd.z ?? 0) <= 0.3 && (sd.y ?? 0) <= 0.25 && (sd.yaw ?? 0) <= 0.6 && (sd.pitch ?? 0) <= 0.6;
    const trusted = rms <= 8 && max <= 16 && stable && depthSpread >= 0.05;
    const warn = []; if (!(rms <= 8 && max <= 16)) warn.push("NOT TRUSTED: rms > 8 px or max > 16 px (check pairs, try snap, add far points)");
    if (!stable) warn.push("NOT TRUSTED: pose uncertain (sd x/z > 0.3 m, y > 0.25 m or yaw/pitch > 0.6 deg): add points at other depths (near + far)");
    if (depthSpread < 0.05) warn.push("NOT TRUSTED: points nearly coplanar (depth spread " + depthSpread.toFixed(3) + " < 0.05 of the camera distance): the pose can hide geometry errors; add ground, kerb, neighbour or far points");
    if (Math.abs(p[5]) > 3 * D2R) warn.push('roll ' + (p[5] / D2R).toFixed(1) + '° (tilted photo; overlay/edgeErr/gridSbs rotate the ref)');
    const out = { id, n: P.length, rms: +rms.toFixed(2), max: +max.toFixed(2), trusted, stable, depthSpread: +depthSpread.toFixed(3), pose, sd, yawDeg: +(p[3] / D2R).toFixed(2), pitchDeg: +(p[4] / D2R).toFixed(2), rollDeg: +(p[5] / D2R).toFixed(2),
      moved: { dxz: r3(Math.hypot(p[0] - p0[0], p[2] - p0[2])), dy: r3(p[1] - p0[1]), dyawDeg: +((p[3] - p0[3]) / D2R).toFixed(2), dfov: +(p[6] - p0[6]).toFixed(2) },
      pairs: P.map((q, i) => ({ name: q.name, px: q.px.map(v => +(+v).toFixed(1)), w: q.w, err: +res[i].toFixed(2) })), warn, saved: false };
    if ((o.save ?? true) && (trusted || o.force)) {
      const at = new Date().toISOString();
      solved[id] = { pose, rms: out.rms, max: out.max, n: P.length, at, ref: refOf(b, o), pairs: out.pairs };
      await fetch('/__save?path=' + encodeURIComponent('tests/poses/solved.json'), { method: 'POST', body: JSON.stringify(solved, null, 1) });
      merge(); out.saved = true;
    }
    return out;
  };
  qa.unsolvePose = async (id) => { delete solved[id]; if (qa.poseOrig[id] && BOOKMARKS[id]) { for (const k of Object.keys(BOOKMARKS[id])) delete BOOKMARKS[id][k]; Object.assign(BOOKMARKS[id], qa.poseOrig[id]); } await fetch('/__save?path=' + encodeURIComponent('tests/poses/solved.json'), { method: 'POST', body: JSON.stringify(solved, null, 1) }); return true; };

  // ---------------------------------------------------------------- structure pass: view normals + log depth of the geometry
  const nrmMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const depMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: '#include <common>\n#include <batching_pars_vertex>\nvarying float vZ;\nvoid main(){\n#include <batching_vertex>\n#include <begin_vertex>\n#include <project_vertex>\nvZ = -mvPosition.z;\n}',
    fragmentShader: 'varying float vZ;\nvoid main(){ float t = clamp(log(max(vZ, 0.05) / 0.05) / log(80000.0), 0.0, 1.0); vec3 e = fract(t * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = vec4(e, 1.0); }' });
  let rt = null;
  const structPass = (W, H, ra) => {
    const r = renderer, cam = qa.camera;
    if (!rt || rt.width !== W || rt.height !== H) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(W, H, { samples: 0 }); }
    const hidden = []; scene.traverse(o => { if (!o.visible) return; if (o.isPoints || o.isSprite || o.isLine || o === qa.atmo?.sky || (o.material?.side === THREE.BackSide && o.geometry?.type === 'SphereGeometry')) { o.visible = false; hidden.push(o); } });
    const bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial, oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), tm = r.toneMapping, asp = cam.aspect, prev = r.getRenderTarget();
    cam.aspect = ra; cam.updateProjectionMatrix();
    scene.background = null; scene.fog = null; r.setClearColor(0x000000, 0); r.toneMapping = THREE.NoToneMapping;
    const read = (mat) => { scene.overrideMaterial = mat; r.setRenderTarget(rt); r.clear(); r.render(scene, cam); const buf = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); return buf; };
    let nb, db; try { nb = read(nrmMat); db = read(depMat); }
    finally { r.setRenderTarget(prev); scene.background = bg; scene.fog = fog; scene.overrideMaterial = ov; r.setClearColor(oc, oa); r.toneMapping = tm; cam.aspect = asp; cam.updateProjectionMatrix(); for (const o of hidden) o.visible = true; }
    // flip rows (GL is bottom-up) and decode
    const N = new Float32Array(W * H * 3), Z = new Float32Array(W * H), valid = new Uint8Array(W * H), L = Math.log(80000);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = ((H - 1 - y) * W + x) * 4, i = y * W + x; if (db[s + 3] < 128) continue; valid[i] = 1;
      N[i * 3] = nb[s] / 127.5 - 1; N[i * 3 + 1] = nb[s + 1] / 127.5 - 1; N[i * 3 + 2] = nb[s + 2] / 127.5 - 1;
      const t = db[s] / 255 + db[s + 1] / 65025 + db[s + 2] / 16581375; Z[i] = 0.05 * Math.exp(t * L);
    }
    return { N, Z, valid };
  };
  // structure edges: crease (normal angle > ~20°), depth step (second difference of 1/z, planes are affine in 1/z), silhouette vs sky
  const structEdges = ({ N, Z, valid }, W, H, maxDist, ground = false) => {
    const e = new Uint8Array(W * H), cosT = Math.cos(20 * D2R);
    const nd = (i, j) => N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!valid[i] || Z[i] > maxDist) continue;
      let hit = false;
      for (const s of [1, W]) {
        const a = i - s, c = i + s;
        if (!valid[c] || !valid[a]) { hit = true; break; }   // silhouette against the sky
        if (!ground && N[a * 3 + 1] > 0.85 && N[c * 3 + 1] > 0.85) continue;   // ground-to-ground seams (road patches, kerb ramps) are not building structure (o.ground = true keeps them)
        if (nd(i, c) < cosT) { hit = true; break; }
        const wi = 1 / Z[i], wa = 1 / Z[a], wc = 1 / Z[c];
        if (Math.abs(wa + wc - 2 * wi) > 0.04 * wi) { if (Z[i] <= Z[a] + 1e-3 || Z[i] <= Z[c] + 1e-3) { hit = true; break; } }   // mark the near side
      }
      if (hit) e[i] = 1;
    }
    return e;
  };

  // ---------------------------------------------------------------- analysis shared by edgeErr / overlay
  const analyze = async (id, o = {}) => {
    const { b, src, img, crop, ra } = await getRef(id, o);
    const portrait = ra < 0.95, AW = portrait ? Math.round(800 * ra) : 800, AH = portrait ? 800 : Math.round(800 / ra);
    const renderW = portrait ? Math.round(1280 * ra) : 1600, renderH = portrait ? 1280 : Math.round(1600 / ra);
    if (!qa._poseAndRender) throw new Error('gridSbs not installed yet');
    const game = document.createElement('canvas'); game.width = AW; game.height = AH; const gx = game.getContext('2d', { willReadFrequently: true });
    const was = qa.busy; qa.busy = true; let r, S;
    try {
      r = await qa._poseAndRender(id, { ...o, pose: o.pose || b, w: renderW, h: renderH });
      gx.drawImage(renderer.domElement, 0, 0, AW, AH);
      S = structPass(AW, AH, ra);
    } finally { if (r) r.restore(); qa.busy = was; }
    // ref crop, unrolled into the game frame
    const ref = document.createElement('canvas'); ref.width = AW; ref.height = AH; const rx = ref.getContext('2d', { willReadFrequently: true });
    rx.fillStyle = '#000'; rx.fillRect(0, 0, AW, AH); const roll = b.roll || 0;
    rx.save(); rx.translate(AW / 2, AH / 2); rx.rotate(-roll); rx.drawImage(img, crop.x, crop.y, crop.w, crop.h, -AW / 2, -AH / 2, AW, AH); rx.restore();
    const refValid = new Uint8Array(AW * AH); { const c = Math.cos(roll), s = Math.sin(roll); for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) { const X = x - AW / 2, Y = y - AH / 2, u = c * X - s * Y, v = s * X + c * Y; refValid[y * AW + x] = (Math.abs(u) < AW / 2 - 3 && Math.abs(v) < AH / 2 - 3) ? 1 : 0; } }
    const ign = new Uint8Array(AW * AH); for (const [c0, r0, c1, r1] of o.ignore || []) { for (let y = Math.max(0, Math.floor(r0 * AH / 8)); y < Math.min(AH, Math.ceil(r1 * AH / 8)); y++) for (let x = Math.max(0, Math.floor(c0 * AW / 12)); x < Math.min(AW, Math.ceil(c1 * AW / 12)); x++) ign[y * AW + x] = 1; }
    const RC = canny(lumaOf(rx, AW, AH), AW, AH, { hiPct: o.refHi ?? 0.8 }); for (let i = 0; i < AW * AH; i++) if (!refValid[i] || ign[i]) RC.e[i] = 0;
    const rb = orientBins(RC.e, RC.gx, RC.gy, AW, AH);
    const ge = structEdges(S, AW, AH, o.maxDist ?? 150, !!o.ground); for (let i = 0; i < AW * AH; i++) if (!refValid[i] || ign[i]) ge[i] = 0;
    const gg = sobel(blur(Float32Array.from(ge), AW, AH, 1.2), AW, AH), gb = orientBins(ge, gg.gx, gg.gy, AW, AH);
    // distances in grid cells (cell = W/12 x H/8)
    const sx = 12 / AW, sy = 8 / AH, DT = [];
    for (let k = 0; k < 8; k++) { const m = new Uint8Array(AW * AH); for (let i = 0; i < AW * AH; i++) { const q = rb[i]; if (q >= 0 && (q === k || q === (k + 1) % 8 || q === (k + 7) % 8)) m[i] = 1; } DT.push(edt(m, AW, AH, sx, sy)); }
    const gameAny = edt(ge, AW, AH, sx, sy);
    const g2r = [], cellD = Array.from({ length: 96 }, () => []), cellN = new Int32Array(96), dmap = new Float32Array(AW * AH).fill(-1);
    for (let i = 0; i < AW * AH; i++) { if (!ge[i] || gb[i] < 0) continue; const d = Math.min(2, Math.sqrt(DT[gb[i]][i])); g2r.push(d); dmap[i] = d; const x = i % AW, y = (i / AW) | 0, c = Math.min(11, (x * 12 / AW) | 0) + 12 * Math.min(7, (y * 8 / AH) | 0); cellD[c].push(d); cellN[c]++; }
    // photo -> game (noisy: photo clutter); only near the modelled geometry
    const near = edt(S.valid, AW, AH, sx, sy), r2g = []; for (let i = 0; i < AW * AH; i++) if (RC.e[i] && near[i] < 0.04) r2g.push(Math.min(2, Math.sqrt(gameAny[i])));
    const cells = []; for (let j = 0; j < 8; j++) { const row = []; for (let i = 0; i < 12; i++) { const c = j * 12 + i; row.push(cellN[c] >= (o.minCellPx ?? 60) ? +pct(cellD[c], 0.5).toFixed(2) : null); } cells.push(row); }
    const worst = []; cells.forEach((row, j) => row.forEach((v, i) => { if (v != null && v > 0.5) worst.push({ col: i, row: j, median: v, n: cellN[j * 12 + i] }); })); worst.sort((a, c) => c.median - a.median);
    const med = pct(g2r, 0.5), p90 = pct(g2r, 0.9), over = g2r.length ? g2r.filter(d => d > 0.5).length / g2r.length : null;
    const pass = g2r.length > 200 && p90 <= 0.5 && worst.length === 0;
    const metrics = { id, ref: src, size: AW + 'x' + AH, roll: +(roll / D2R).toFixed(2), solved: !!b._solved, gameEdgePx: g2r.length, refEdgePx: RC.e.reduce((s, v) => s + v, 0),
      g2r: { mean: r3(g2r.reduce((s, v) => s + v, 0) / Math.max(1, g2r.length)), median: r3(med), p90: r3(p90), over05: r3(over) }, r2g: { median: r3(pct(r2g, 0.5)), p90: r3(pct(r2g, 0.9)), note: 'photo->game, noisy (photo clutter)' },
      cells, worst: worst.slice(0, 10), pass, unit: 'grid cells (12 x 8)' };
    return { metrics, game, ref, ge, re: RC.e, dmap, AW, AH, b, crop, ra };
  };
  qa.edgeErr = async (id, o = {}) => (await analyze(id, o)).metrics;

  qa.overlay = async (id, o = {}) => {
    const A = await analyze(id, o), { AW, AH, metrics: M } = A, S = 1280 / Math.max(AW, AH) * (AW >= AH ? 1 : 1), W = Math.round(AW * S), H = Math.round(AH * S);
    const c = document.createElement('canvas'); c.width = W; c.height = H + 54; const x = c.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(A.game, 0, 0, W, H); x.globalAlpha = o.alpha ?? 0.5; x.drawImage(A.ref, 0, 0, W, H); x.globalAlpha = 1;
    // edges: photo magenta, game cyan (game edges with error > 0.5 cell in orange)
    const ed = document.createElement('canvas'); ed.width = AW; ed.height = AH; const ex = ed.getContext('2d'), im = ex.createImageData(AW, AH);
    for (let i = 0; i < AW * AH; i++) { let col = null; if (A.re[i]) col = [255, 60, 220, 150]; if (A.ge[i]) col = A.dmap[i] > 0.5 ? [255, 150, 0, 255] : [0, 240, 255, 255]; if (col) im.data.set(col, i * 4); }
    ex.putImageData(im, 0, 0); x.imageSmoothingEnabled = false; x.drawImage(ed, 0, 0, W, H); x.imageSmoothingEnabled = true;
    // grid + bad cells
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1;
    for (let i = 1; i < 12; i++) { const X = W * i / 12 + 0.5; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); }
    for (let j = 1; j < 8; j++) { const Y = H * j / 8 + 0.5; x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); }
    x.font = 'bold 14px sans-serif';
    M.cells.forEach((row, j) => row.forEach((v, i) => { if (v == null) return; const X = W * i / 12, Y = H * j / 8; if (v > 0.5) { x.strokeStyle = '#f33'; x.lineWidth = 3; x.strokeRect(X + 2, Y + 2, W / 12 - 4, H / 8 - 4); } x.fillStyle = v > 0.5 ? '#f55' : 'rgba(180,255,180,0.9)'; x.fillText(v.toFixed(2), X + 5, Y + 16); }));
    // solvePose pairs: photo point (yellow ring) and its reprojection (green cross)
    const sol = A.b.solved;
    if (sol && sol.pairs) { const p = await camOf(A.b); for (const q of sol.pairs) { const n0 = unroll((q.px[0] - A.crop.x) / A.crop.w, (q.px[1] - A.crop.y) / A.crop.h, p[5], A.crop.w, A.crop.h), pr = projectN([...p.slice(0, 5), 0, p[6]], A.ra, ...q.w); x.strokeStyle = '#ff0'; x.lineWidth = 2; x.beginPath(); x.arc(n0.u * W, n0.v * H, 7, 0, 7); x.stroke(); x.strokeStyle = '#3f3'; const X = pr.u * W, Y = pr.v * H; x.beginPath(); x.moveTo(X - 6, Y); x.lineTo(X + 6, Y); x.moveTo(X, Y - 6); x.lineTo(X, Y + 6); x.stroke(); } }
    x.fillStyle = M.pass ? '#6f6' : '#fc4'; x.font = 'bold 15px sans-serif';
    x.fillText(`${id}  edgeErr game→photo: median ${M.g2r.median}  p90 ${M.g2r.p90}  >0.5: ${(M.g2r.over05 * 100).toFixed(0)}%  bad cells ${M.worst.length}  → ${M.pass ? 'STRUCTURE edgeErr PASS' : 'not yet'}`, 8, H + 20);
    x.fillStyle = '#ccc'; x.font = '13px sans-serif';
    x.fillText(`cyan = game structure edges (orange > 0.5 cell off), magenta = photo edges, photo at alpha ${o.alpha ?? 0.5}; pose ${A.b._solved ? 'SOLVED rms ' + sol.rms + ' px' : 'hand-set'}; ref ${M.ref.split('/').pop()} (research only)`, 8, H + 42);
    const path = (o.dir || 'screenshots/tcd/overlay/') + id + (o.suffix || '') + '.jpg';
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
    return { path, ...M };
  };

  // ref photo with a pixel ruler (read corner coordinates from it); o.zoom = [x0, y0, x1, y1] in ref pixels
  qa.refGrid = async (id, o = {}) => {
    const { img, crop } = await getRef(id, o); const z = o.zoom || [crop.x, crop.y, crop.x + crop.w, crop.y + crop.h];
    const zw = z[2] - z[0], zh = z[3] - z[1], s = (o.size || 1400) / Math.max(zw, zh), W = Math.round(zw * s), H = Math.round(zh * s);
    const c = document.createElement('canvas'); c.width = W + 50; c.height = H + 30; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, z[0], z[1], zw, zh, 50, 0, W, H);
    const step = o.step || [5, 10, 20, 25, 50, 100, 200].find(v => v * s >= 40) || 200; x.font = '11px monospace';
    for (let v = Math.ceil(z[0] / step) * step; v <= z[2]; v += step) { const X = 50 + (v - z[0]) * s; x.strokeStyle = (v / step) % 2 ? 'rgba(0,255,255,0.35)' : 'rgba(255,255,0,0.6)'; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); x.fillStyle = '#ff0'; x.fillText(String(v), X - 10, H + 14); }
    for (let v = Math.ceil(z[1] / step) * step; v <= z[3]; v += step) { const Y = (v - z[1]) * s; x.strokeStyle = (v / step) % 2 ? 'rgba(0,255,255,0.35)' : 'rgba(255,255,0,0.6)'; x.beginPath(); x.moveTo(50, Y); x.lineTo(50 + W, Y); x.stroke(); x.fillStyle = '#ff0'; x.fillText(String(v), 2, Y + 4); }
    x.fillStyle = '#fff'; x.fillText(`${id}  ref px (original image), step ${step}  ·  research only`, 52, H + 27);
    const path = (o.dir || 'screenshots/tcd/refgrid/') + id + (o.suffix || '') + '.jpg';
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
    return { path, step, crop };
  };

  // ref | game side by side, BOTH halves ruled in ref-pixel coordinates (the game is rendered at the ref crop aspect and the
  // current pose), so a feature read at (gx, gy) on the game half goes straight into QA.worldAt(id, gx, gy).
  // Also saves the game frame alone (screenshots/tcd/pairs/<id>_game.jpg, ref-crop pixels) for snapping.
  qa.pairGrid = async (id, o = {}) => {
    const { b, img, crop, ra } = await getRef(id, o), portrait = ra < 0.95;
    const renderW = portrait ? Math.round(1280 * ra) : 1600, renderH = portrait ? 1280 : Math.round(1600 / ra);
    const g = document.createElement('canvas'); g.width = crop.w; g.height = crop.h;
    const was = qa.busy; qa.busy = true; let r;
    try { r = await qa._poseAndRender(id, { ...o, pose: o.pose || b, w: renderW, h: renderH }); g.getContext('2d').drawImage(renderer.domElement, 0, 0, crop.w, crop.h); }
    finally { if (r) r.restore(); qa.busy = was; }
    const gamePath = 'screenshots/tcd/pairs/' + id + '_game.jpg';
    await fetch('/__save?path=' + encodeURIComponent(gamePath), { method: 'POST', body: g.toDataURL('image/jpeg', 0.92) });
    const z = o.zoom || [crop.x, crop.y, crop.x + crop.w, crop.y + crop.h], zw = z[2] - z[0], zh = z[3] - z[1];
    const half = o.half || 900, s = Math.min(half / zw, (o.maxH || 1100) / zh), W = Math.round(zw * s), H = Math.round(zh * s), L = 44;
    const c = document.createElement('canvas'); c.width = 2 * (W + L) + 10; c.height = H + 32; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    const step = o.step || [5, 10, 20, 25, 50, 100, 200, 250, 500].find(v => v * s >= 45) || 500; x.font = '11px monospace';
    for (const [k, ox] of [[0, L], [1, 2 * L + W + 10]]) {
      if (k === 0) x.drawImage(img, z[0], z[1], zw, zh, ox, 0, W, H); else x.drawImage(g, z[0] - crop.x, z[1] - crop.y, zw, zh, ox, 0, W, H);
      for (let v = Math.ceil(z[0] / step) * step; v <= z[2]; v += step) { const X = ox + (v - z[0]) * s; x.strokeStyle = (v / step) % 2 ? 'rgba(0,255,255,0.4)' : 'rgba(255,255,0,0.7)'; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); if ((v / step) % 2 === 0) { x.fillStyle = '#ff0'; x.fillText(String(v), X - 12, H + 12); } }
      for (let v = Math.ceil(z[1] / step) * step; v <= z[3]; v += step) { const Y = (v - z[1]) * s; x.strokeStyle = (v / step) % 2 ? 'rgba(0,255,255,0.4)' : 'rgba(255,255,0,0.7)'; x.beginPath(); x.moveTo(ox, Y); x.lineTo(ox + W, Y); x.stroke(); if ((v / step) % 2 === 0) { x.fillStyle = '#ff0'; x.fillText(String(v), ox - L + 2, Y + 4); } }
    }
    x.fillStyle = '#fff'; x.font = '13px sans-serif'; x.fillText(`${id}  LEFT ref (research only) | RIGHT game at ${b._solved ? 'SOLVED' : 'current'} pose  ·  both ruled in ref px, step ${step}`, L, H + 27);
    const path = (o.dir || 'screenshots/tcd/pairs/') + id + (o.suffix || '') + '.jpg';
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
    return { path, gamePath, step, crop, zoom: z };
  };
  // pairs = [{ name, ref: [x, y], game: [x, y] }] (both in ref px, read off QA.pairGrid). World points come from raycasting the
  // game half at the CURRENT pose (so use features whose game geometry is trusted); o.snapRef / o.snapGame = snap radius in px.
  qa.solvePairs = async (id, pairs, o = {}) => {
    const { crop } = await getRef(id, o), P = [], miss = [];
    for (const q of pairs) {
      let gp = q.game;
      if (o.snapGame) { const s = await qa.snapCorner(id, gp[0] - crop.x, gp[1] - crop.y, o.snapGame, { ref: 'screenshots/tcd/pairs/' + id + '_game.jpg', crop: false }); gp = [s[0] + crop.x, s[1] + crop.y]; }
      const h = await qa.worldAt(id, gp[0], gp[1], o); if (!h) { miss.push(q.name); continue; }
      P.push({ name: q.name, px: q.ref, w: h.w, snap: q.snap ?? o.snapRef });
    }
    const res = await qa.solvePose(id, P, o); res.missed = miss; return res;
  };

  // ---------------------------------------------------------------- multi-photo triangulation (bundle adjustment)
  // Measures REAL 3D positions of features seen in 2+ photos, without a site visit. Cameras and points are solved together.
  // spec = {
  //   name, views: [bookmarkId, ...]                       (refs of those bookmarks; initial cameras = their poses)
  //   points: [{ name, obs: { <viewId>: [px, py], ... },   (ORIGINAL ref pixels, read off QA.refGrid; >= 2 views per point)
  //              ground: true                              (sits on the game terrain/pavement: soft y prior, o.groundSigma 0.15 m)
  //              prior: { w: [x, y, z], sigma }            (soft position prior, e.g. a lot corner from survey data)
  //              game: [x, y, z] | { view, px: [x, y] } }] (where the GAME has this feature: compared after the solve)
  //   lengths: [{ a, b, len, sigma }]                      (scale: a known distance, e.g. door head to floor 2.1 m)
  //   vertical: [[a, b, sigma?], ...]                      (same x/z: pole top/base, pier edge top/bottom; sigma default 0.03 m)
//   camHeight: { <viewId>: [h, sigma] }                  (eye height above the ground: phone ~1.5, Street View car ~2.5)
  //   level: [[a, b], ...]                                 (same y: two ends of a lintel / kerb)
  //   camSigma (m, default 4: weak pull to the bookmark cameras, fixes the absolute placement), yawSigmaDeg (20), rollSigmaDeg (3),
  //   pxSigma (default 3 px: reading accuracy), sharedFov: false | true (one phone), fixFov: true (keep bookmark fovs) }
  // Returns per point: solved w, sd (m), reprojection errors, and vs game: raw delta and delta after removing the common shift.
  // Writes tests/triangulate/<name>.json and screenshots/tcd/triangulate/<name>_<view>.jpg (yellow = marked, green = solved, red = game).
  qa.triangulate = async (spec, o = {}) => {
    const V = [], vi = {};
    for (const id of spec.views) { const R = await getRef(id, o), p0 = await camOf(R.b); if (typeof spec.fixFov === 'object' && spec.fixFov[id]) p0[6] = spec.fixFov[id]; vi[id] = V.length; V.push({ id, ...R, p0 }); }
    const pts = spec.points, pi = {}; pts.forEach((q, i) => pi[q.name] = i);
    // initial point positions: raycast the game in the first view that sees it, else 8 m along that ray
    const X0 = [];
    for (const q of pts) {
      const vids = Object.keys(q.obs).filter(v => v in vi); if (vids.length < 1) throw new Error('point ' + q.name + ' has no view');
      const v = V[vi[vids[0]]], [px, py] = q.obs[vids[0]];
      const h = await qa.worldAt(v.id, px, py, o);
      if (h && h.dist < 60) X0.push(h.w); else { const p = v.p0, n = unroll((px - v.crop.x) / v.crop.w, (py - v.crop.y) / v.crop.h, p[5], v.crop.w, v.crop.h), t = Math.tan(p[6] * D2R / 2);
        const cam = new THREE.PerspectiveCamera(p[6], v.ra, 0.05, 2000); cam.position.set(p[0], p[1], p[2]); cam.rotation.set(p[4], p[3], 0, 'YXZ'); cam.updateMatrixWorld();
        const d = new THREE.Vector3((n.u * 2 - 1) * t * v.ra, (1 - n.v * 2) * t, -1).normalize().applyQuaternion(cam.quaternion); X0.push([p[0] + d.x * 8, p[1] + d.y * 8, p[2] + d.z * 8]); }
    }
    // game positions to compare with
    const G = []; for (const q of pts) { let g = null; if (Array.isArray(q.game)) g = q.game; else if (q.game && q.game.view) { const h = await qa.worldAt(q.game.view, q.game.px[0], q.game.px[1], o); g = h ? h.w : null; } G.push(g); }
    const groundY = (x, z) => qa.player.phys.ground(x, z, 1e9).y;
    const nc = V.length * 7, x0 = [...V.flatMap(v => v.p0), ...X0.flat()];
    const free = []; V.forEach((v, k) => { for (let j = 0; j < 7; j++) { if (j === 6 && (spec.fixFov === true || (typeof spec.fixFov === 'object' && spec.fixFov[v.id]))) continue; if (j === 6 && spec.sharedFov && k > 0) continue; free.push(k * 7 + j); } });
    for (let i = 0; i < pts.length * 3; i++) free.push(nc + i);
    const pxS = spec.pxSigma ?? 3, camS = spec.camSigma ?? 4, yawS = (spec.yawSigmaDeg ?? 20) * D2R, rollS = (spec.rollSigmaDeg ?? 3) * D2R, gS = o.groundSigma ?? 0.15;
    const cam = (x, k) => { const c = x.slice(k * 7, k * 7 + 7); if (spec.sharedFov) c[6] = x[6]; return c; }, P3 = (x, i) => x.slice(nc + i * 3, nc + i * 3 + 3);
    const resid = (x) => {
      const r = [];
      pts.forEach((q, i) => { const w = P3(x, i); for (const [vid, px] of Object.entries(q.obs)) { if (!(vid in vi)) continue; const v = V[vi[vid]], pr = projectN(cam(x, vi[vid]), v.ra, w[0], w[1], w[2]); if (!(pr.depth > 0.05)) { r.push(1e3, 1e3); continue; } r.push(((pr.u - (px[0] - v.crop.x) / v.crop.w) * v.crop.w) / pxS, ((pr.v - (px[1] - v.crop.y) / v.crop.h) * v.crop.h) / pxS); } });
      V.forEach((v, k) => { const c = cam(x, k); r.push((c[0] - v.p0[0]) / camS, (c[1] - v.p0[1]) / camS, (c[2] - v.p0[2]) / camS, (c[3] - v.p0[3]) / yawS, c[5] / rollS); if (!(c[6] > 10 && c[6] < 140)) r.push(1e3); });
      pts.forEach((q, i) => { const w = P3(x, i); if (q.ground) r.push((w[1] - groundY(w[0], w[2])) / gS); if (q.prior) for (let a = 0; a < 3; a++) r.push((w[a] - q.prior.w[a]) / (q.prior.sigma ?? 0.2)); });
      for (const L of spec.lengths || []) { const a = P3(x, pi[L.a]), b = P3(x, pi[L.b]); r.push((Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - L.len) / (L.sigma ?? 0.05)); }
      for (const [A, B, sg] of spec.vertical || []) { const a = P3(x, pi[A]), b = P3(x, pi[B]); r.push((a[0] - b[0]) / (sg ?? 0.03), (a[2] - b[2]) / (sg ?? 0.03)); }
      for (const [vid, hs] of Object.entries(spec.camHeight || {})) { if (!(vid in vi)) continue; const c = cam(x, vi[vid]); r.push((c[1] - groundY(c[0], c[2]) - hs[0]) / (hs[1] ?? 0.2)); }   // eye height above the ground: [h, sigma] (phone ~1.5, Street View car ~2.5)
      for (const [A, B] of spec.level || []) { const a = P3(x, pi[A]), b = P3(x, pi[B]); r.push((a[1] - b[1]) / 0.03); }
      return r;
    };
    const steps = x0.map((_, i) => i < nc ? [1e-4, 1e-4, 1e-4, 1e-6, 1e-6, 1e-6, 1e-4][i % 7] : 1e-4);
    const fit = lm(x0, free, resid, steps, o.iters ?? 400);
    const x = fit.p, r = fit.r;
    // covariance of the point coordinates (whitened residuals -> cov = (JtJ)^-1)
    const k = free.length, JTJ = Array.from({ length: k }, () => new Array(k).fill(0));
    for (const row of fit.J) for (let a = 0; a < k; a++) { const va = row[a]; if (!va) continue; for (let c = 0; c < k; c++) JTJ[a][c] += va * row[c]; }
    const dof = Math.max(1, r.length - k), s2 = Math.max(1, fit.cost / dof), inv = invert(JTJ);
    const sdOf = (pIdx) => { const j = free.indexOf(pIdx); return inv && j >= 0 ? Math.sqrt(Math.max(0, inv[j][j] * s2)) : null; };
    // per point output
    const out = { name: spec.name, views: V.map((v, kk) => { const c = cam(x, kk); return { id: v.id, cam: { x: r3(c[0]), y: r3(c[1]), z: r3(c[2]), yawDeg: +(c[3] / D2R).toFixed(2), pitchDeg: +(c[4] / D2R).toFixed(2), rollDeg: +(c[5] / D2R).toFixed(2), fov: +c[6].toFixed(2) }, moved: { dxz: r3(Math.hypot(c[0] - v.p0[0], c[2] - v.p0[2])), dy: r3(c[1] - v.p0[1]), dyawDeg: +((c[3] - v.p0[3]) / D2R).toFixed(2), dfov: +(c[6] - v.p0[6]).toFixed(2) } }; }), points: [] };
    const reproj = [];
    pts.forEach((q, i) => {
      const w = P3(x, i), e = {}; for (const [vid, px] of Object.entries(q.obs)) { if (!(vid in vi)) continue; const v = V[vi[vid]], pr = projectN(cam(x, vi[vid]), v.ra, ...w); const d = Math.hypot((pr.u - (px[0] - v.crop.x) / v.crop.w) * v.crop.w, (pr.v - (px[1] - v.crop.y) / v.crop.h) * v.crop.h); e[vid] = +d.toFixed(1); reproj.push(d); }
      const sd = [0, 1, 2].map(a => sdOf(nc + i * 3 + a)), gy = groundY(w[0], w[2]);
      out.points.push({ name: q.name, w: w.map(r3), sd: sd.map(v => v == null ? null : +v.toFixed(3)), heightAboveGround: r3(w[1] - gy), reprojPx: e, game: G[i] ? G[i].map(r3) : null, delta: G[i] ? [0, 1, 2].map(a => r3(w[a] - G[i][a])) : null });
    });
    // common shift between solved and game points (absolute placement is only as good as the camera priors), and residual deltas
    const both = out.points.filter(p => p.delta); if (both.length) { const sh = [0, 1, 2].map(a => both.reduce((s, p) => s + p.delta[a], 0) / both.length); out.commonShift = sh.map(r3); for (const p of both) { p.deltaRel = p.delta.map((d, a) => r3(d - sh[a])); p.offRel = r3(Math.hypot(...p.deltaRel)); } }
    const rms = Math.sqrt(reproj.reduce((s, v) => s + v * v, 0) / Math.max(1, reproj.length));
    out.reprojRms = +rms.toFixed(2); out.reprojMax = +Math.max(0, ...reproj).toFixed(2); out.obs = reproj.length; out.params = k; out.residuals = r.length;
    out.trusted = rms <= 8 && out.reprojMax <= 16 && out.points.every(p => p.sd.every(s => s != null && s <= 0.25));
    out.warn = []; if (rms > 8) out.warn.push('reprojection rms > 8 px: a mark is wrong or a photo is distorted (check reprojPx per view)');
    for (const p of out.points) if (p.sd.some(s => s == null || s > 0.25)) out.warn.push(p.name + ': position uncertain (sd > 0.25 m): needs a view from another angle');
    // per view images: yellow ring = marked, green cross = solved point reprojected, red square = game position projected
    if (o.images !== false) for (let kk = 0; kk < V.length; kk++) {
      const v = V[kk], c = cam(x, kk), s = Math.min(1, 1400 / Math.max(v.crop.w, v.crop.h)), W = Math.round(v.crop.w * s), H = Math.round(v.crop.h * s);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H + 24; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H + 24);
      g.drawImage(v.img, v.crop.x, v.crop.y, v.crop.w, v.crop.h, 0, 0, W, H); g.lineWidth = 2; g.font = 'bold 12px sans-serif';
      const toS = (u, vv) => [u * W, vv * H];
      pts.forEach((q, i) => {
        const w = P3(x, i), pr = projectN(c, v.ra, ...w); if (!(pr.depth > 0)) return; const [X, Y] = toS(pr.u, pr.v);
        if (q.obs[v.id]) { const [ox, oy] = toS((q.obs[v.id][0] - v.crop.x) / v.crop.w, (q.obs[v.id][1] - v.crop.y) / v.crop.h); g.strokeStyle = '#ff0'; g.beginPath(); g.arc(ox, oy, 7, 0, 7); g.stroke(); }
        g.strokeStyle = '#3f3'; g.beginPath(); g.moveTo(X - 6, Y); g.lineTo(X + 6, Y); g.moveTo(X, Y - 6); g.lineTo(X, Y + 6); g.stroke();
        if (G[i]) { const pg = projectN(c, v.ra, ...G[i]); if (pg.depth > 0) { const [gx, gy] = toS(pg.u, pg.v); g.strokeStyle = '#f33'; g.strokeRect(gx - 5, gy - 5, 10, 10); g.beginPath(); g.moveTo(X, Y); g.lineTo(gx, gy); g.stroke(); } }
        g.fillStyle = '#fff'; g.fillText(q.name, X + 8, Y - 6);
      });
      g.fillStyle = '#fff'; g.fillText(`${spec.name} · ${v.id} · yellow = marked, green = measured 3D point, red = where the GAME has it · research only`, 6, H + 17);
      await fetch('/__save?path=' + encodeURIComponent('screenshots/tcd/triangulate/' + spec.name + '_' + v.id + '.jpg'), { method: 'POST', body: cv.toDataURL('image/jpeg', 0.9) });
    }
    out.at = new Date().toISOString(); out.spec = spec;
    if (o.save !== false) await fetch('/__save?path=' + encodeURIComponent('tests/triangulate/' + spec.name + '.json'), { method: 'POST', body: JSON.stringify(out, null, 1) });
    return out;
  };

  // synthetic check of triangulate: game render of 2 bookmarks as "photos", features from raycasts, perturbed cameras
  qa.triangulateSelfTest = async (idA = 'otr_o1812_05', idB = 'otr_o1812_06') => {
    const shots = {}, views = [];
    for (const id of [idA, idB]) { const s = await qa.lookShot(id, { dir: 'screenshots/posetest/', name: 'tri_' + id, metrics: false, hour: 12, weather: 'clear' }); shots[id] = s.path; }
    // world points: raycast a grid in view A, keep those visible (unoccluded) in view B
    const pose = {}; for (const id of [idA, idB]) pose[id] = { ...BOOKMARKS[id] };
    const imgA = await loadImg(shots[idA]), WA = imgA.naturalWidth, HA = imgA.naturalHeight, pts = [];
    for (const [u, v] of [[0.2, 0.3], [0.5, 0.3], [0.8, 0.3], [0.2, 0.6], [0.5, 0.6], [0.8, 0.6], [0.35, 0.8], [0.65, 0.8], [0.5, 0.45]]) {
      const h = await qa.worldAt(idA, u * WA, v * HA, { ref: shots[idA], crop: false, pose: pose[idA] }); if (!h) continue;
      const pB = await qa.project(idB, [h.w], { ref: shots[idB], crop: false, pose: pose[idB] }); if (!pB[0]) continue;
      pts.push({ name: 'p' + pts.length, w: h.w, a: [u * WA, v * HA], b: pB[0] });
    }
    // perturb both cameras through temporary bookmarks
    const tA = 'tri_test_a', tB = 'tri_test_b';
    BOOKMARKS[tA] = { ...pose[idA], ref: shots[idA], x: pose[idA].x + 0.7, yaw: pose[idA].yaw + 0.04 };
    BOOKMARKS[tB] = { ...pose[idB], ref: shots[idB], z: pose[idB].z - 0.6, yaw: pose[idB].yaw - 0.03 };
    const spec = { name: 'selftest', views: [tA, tB], fixFov: true, camSigma: 4, rollSigmaDeg: 0.2, pxSigma: 1,
      points: pts.map(p => ({ name: p.name, obs: { [tA]: p.a, [tB]: p.b }, game: p.w })),
      lengths: [{ a: 'p0', b: 'p' + (pts.length - 1), len: Math.hypot(...[0, 1, 2].map(k => pts[0].w[k] - pts[pts.length - 1].w[k])), sigma: 0.005 }] };
    const res = await qa.triangulate(spec, { crop: false, images: false, save: false });
    delete BOOKMARKS[tA]; delete BOOKMARKS[tB];
    return { n: pts.length, reprojRms: res.reprojRms, maxOffRel: Math.max(...res.points.map(p => p.offRel)), commonShift: res.commonShift, maxRaw: Math.max(...res.points.map(p => Math.hypot(...p.delta))) };
  };

  // pure-math checks (no rendering): projection vs THREE camera, roll unmapping, LM recovery of a known pose
  qa.poseSelfTest = () => {
    const out = {}, ra = 4 / 3, p = [3, 2.5, -7, 0.4, 0.12, 0, 55];
    const cam = new THREE.PerspectiveCamera(p[6], ra, 0.1, 1000); cam.position.set(p[0], p[1], p[2]); cam.rotation.set(p[4], p[3], 0, 'YXZ'); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let e = 0; const pts = [[0, 0, -20], [5, 4, -18], [-4, 1, -25], [2, 6, -15], [8, 0.5, -22], [-1, 3, -12], [4, 2, -30]];
    for (const w of pts) { const v = new THREE.Vector3(...w).project(cam), q = projectN(p, ra, ...w); e = Math.max(e, Math.abs((v.x + 1) / 2 - q.u), Math.abs((1 - v.y) / 2 - q.v)); }
    out.projVsThree = e;
    const pr = [...p]; pr[5] = 0.07; let e2 = 0; for (const w of pts) { const a = projectN(pr, ra, ...w), b0 = projectN(p, ra, ...w), un = unroll(a.u, a.v, pr[5], 800, 600); e2 = Math.max(e2, Math.abs(un.u - b0.u), Math.abs(un.v - b0.v)); }
    out.unrollErr = e2;
    const W = 800, H = 600, obs = pts.map(w => { const q = projectN(pr, ra, ...w); return { u: q.u, v: q.v, w }; });
    const resid = (q) => { const r = []; for (const o of obs) { const z = projectN(q, ra, ...o.w); r.push((z.u - o.u) * W, (z.v - o.v) * H); } return r; };
    const s0 = [4.2, 2.0, -5.5, 0.3, 0.05, 0, 60], fit = lm(s0, [0, 1, 2, 3, 4, 5, 6], resid, [1e-4, 1e-4, 1e-4, 1e-6, 1e-6, 1e-6, 1e-4]);
    out.lmRecover = fit.p.map((v, i) => +(v - pr[i]).toExponential(2)); out.lmCost = fit.cost;
    // EDT check: single point at (10, 5) in a 40 x 20 image with spacing (0.5, 2)
    const m = new Uint8Array(800); m[5 * 40 + 10] = 1; const d = edt(m, 40, 20, 0.5, 2); out.edt = [d[5 * 40 + 14], d[8 * 40 + 10], d[7 * 40 + 13]];   // expect 4, 36, 2.25+16
    out.ok = out.projVsThree < 1e-9 && out.unrollErr < 1e-9 && out.lmCost < 1e-12 && out.edt[0] === 4 && out.edt[1] === 36 && Math.abs(out.edt[2] - 18.25) < 1e-9;
    return out;
  };
  return qa;
}
