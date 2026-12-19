import * as THREE from 'three';
import { makeVegAtlas, rng } from './vegAtlas.js';
import { pine, cherryNear, cherryMid, broadNear, broadMid, daquyNear, daquyMid } from './vegModels.js';
import { instMaterial, instDepthMaterial, farMaterial } from './vegShaders.js';
import { bakeImpostors, farFrames, makeFarTarget, F } from './vegImpostor.js';
import { buildSpecial, MODEL } from './vegPlacement.js';

// Vegetation for the whole map, in three distance bands that each cost one draw call per model:
//   near (< ~150 m): detailed Pinus kesiya / mai anh đào / broadleaf / dã quỳ models, the only band (with the
//                    nearest mid trees) drawn into the sun shadow map;
//   mid  (< ~600 m): low-poly versions built from the same seeds (same silhouettes);
//   far  (to the map edge): camera-facing impostor cards from an atlas rendered at runtime from the near models;
//                    individual trees out to 1.5 km, then 3- and 6-tree pine clumps (15/30/60 m stride).
// Placement: pines on ESA WorldCover "tree cover" (class 10), lone pines on grassland, garden trees in built-up
// cells, plus the rule-placed shore/street/park trees and dã quỳ in vegPlacement.js. Avoids roads
// (roads.query), building footprints incl. inferred lots (buildings.collide; cells next to not-yet-loaded building
// cells are regenerated once those load), veg.clear zones and lakes.
// Instances live in per-250 m cell records; band instance buffers are rebuilt when the camera has moved enough.

const RS = 9;                          // record: x y z h var rot model u flags
const MID_OF = [0, 1, 2, 2, 3, 4];     // near model -> mid model
const FAR_OF = [F.PINE_A, F.PINE_B, F.CHERRY, F.CHERRY, F.BROAD, -1];
const hash3 = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ 0x9e3779b9) >>> 0;

export class Vegetation {
  constructor(hf, scene, atmo, roads, buildings) {
    this.hf = hf; this.scene = scene; this.atmo = atmo; this.roads = roads; this.buildings = buildings;
    this.group = new THREE.Group(); this.group.name = 'vegetation'; scene.add(this.group);
    this.clear = [];        // {x,z,r} clearings (landmarks, hero blocks)
    this.SIZE = 250;
    const q = new URLSearchParams(location.search);
    const c = this.cfg = { nearR: 150, nearJ: 18, nearT: 12, midR: 600, midJ: 50, midT: 40, R1: 1500, farT: 150, cacheR: 1800, farMax: 9500, daquyR: 420 };
    this.nearR = c.nearR; this.farR = c.farMax;
    this.stats = { near: 0, mid: 0, far: 0, instances: 0, cells: 0, trees: 0, clumps: 0, special: null, bakeMs: 0, tris: 0 };
    this.U = {
      uEye: { value: new THREE.Vector3(0, -1e6, 0) },
      // mai anh đào in flower. December 2026 (game date): no blossom except a few early trees (default 0.04).
      // Full bloom is mid-January to mid-February: ?bloom=1 or veg.setSeason('tet') (fraction 0..1 also accepted).
      uBloom: { value: q.has('bloom') ? Math.min(1, Math.max(0, parseFloat(q.get('bloom')))) : 0.04 },
      uLeafy: { value: 0.55 },      // of the rest: still in leaf (others bare)
      uDaquy: { value: 0.6 },       // dã quỳ in flower
      uTime: atmo.uTime, uWet: atmo.uWet,
      uShadowC: { value: new THREE.Vector3() }, uShadowR: { value: 160 },
    };
    const A = this.atlas = makeVegAtlas();
    this.nearGeos = [pine(1, A), pine(2, A), cherryNear(3, A), cherryNear(4, A), broadNear(5, A), daquyNear(9, A)];
    this.midGeos = [pine(1, A, 1), pine(2, A, 1), cherryMid(A), broadMid(A), daquyMid(A)];
    const bandNear = { value: new THREE.Vector4(-1, c.nearR, 0, c.nearJ) };
    const bandMid = { value: new THREE.Vector4(c.nearR, c.midR, c.nearJ, c.midJ) };
    const bandFar = { value: new THREE.Vector4(c.midR, 1e9, c.midJ, 0) };
    this.mats = {
      near: instMaterial(A.tex, this.U, bandNear), nearDepth: instDepthMaterial(this.U, bandNear),
      mid: instMaterial(A.tex, this.U, bandMid), midDepth: instDepthMaterial(this.U, bandMid),
    };
    this.near = this.nearGeos.map((g, i) => this._mesh(g, this.mats.near, this.mats.nearDepth, i < 2 ? 6000 : 2500, 'near' + i));
    this.mid = this.midGeos.map((g, i) => this._mesh(g, this.mats.mid, this.mats.midDepth, i < 2 ? 45000 : 8000, 'mid' + i));
    this.farRT = makeFarTarget(); this.frames = farFrames();
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
    this.mats.far = farMaterial(this.farRT.texture, this.U, bandFar, this.frames);
    this.far = this._mesh(quad, this.mats.far, null, 420000, 'far');
    this.far.castShadow = this.far.receiveShadow = false;
    // the impostor atlas needs the renderer; grab it from the first frame this group is drawn in
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1e4, 0, 0, -1e4, 0, 0, -1e4, 0], 3));
    this._hook = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this._hook.frustumCulled = false; this._hook.onBeforeRender = (r) => { this._renderer = r; };
    this.group.add(this._hook);

    this.cells = new Map(); this.clumpCache = new Map(); this.jobId = 0;
    this.special = new Map(); this.extra = new Map(); this.nearNoTree = () => false; this.lakes = [];
    this.dirty = { near: true, mid: true, far: true }; this.at = {}; this.tMid = 0; this.tFarDone = -1e9;
    this._initSpecial();
  }

  _mesh(base, mat, depth, cap, name) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8, 1); ib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat); m.name = 'veg_' + name; m.frustumCulled = false; m.visible = false;
    m.castShadow = m.receiveShadow = true; if (depth) m.customDepthMaterial = depth;
    m.userData = { ib, cap, n: 0, K: base.userData.K || 1, tris: (base.index ? base.index.count : base.attributes.position.count) / 3 };
    // passes that override the material (GTAO normal/depth) would draw the raw model at the origin: skip them
    m.onBeforeRender = (r, s, cam, geo, mtl) => { if (mtl !== m.material) { geo._vegN = geo.instanceCount; geo.instanceCount = 0; } };
    m.onAfterRender = (r, s, cam, geo) => { if (geo._vegN !== undefined) { geo.instanceCount = geo._vegN; geo._vegN = undefined; } };
    this.group.add(m);
    return m;
  }
  _fill(m, n) {
    const ud = m.userData; n = Math.min(n, ud.cap);
    if (n > 0) { ud.ib.clearUpdateRanges(); ud.ib.addUpdateRange(0, n * 8); ud.ib.needsUpdate = true; }
    m.geometry.instanceCount = n; m.visible = n > 0; ud.n = n;
  }

  async _initSpecial() {
    try {
      const [water, areas] = await Promise.all(['public/assets/geo/water.json', 'public/assets/geo/areas.json'].map(u => fetch(u).then(r => r.json())));
      const res = buildSpecial({ roads: this.roads, hf: this.hf, lakes: water, areas });
      const S = this.SIZE;
      for (const t of res.list) { const k = Math.floor(t.x / S) + ',' + Math.floor(t.z / S); let a = this.special.get(k); if (!a) this.special.set(k, a = []); a.push(t); }
      this.stats.special = res.counts; this.lakes = res.lakes; this.nearNoTree = res.nearNoTree;
      for (const cell of this.cells.values()) if (cell.built || this.special.has(cell.key)) cell.stale = true;
    } catch (e) { console.warn('[vegetation] rule-placed trees unavailable', e); }
  }

  // Public API for landmark modules: trees placed by hand (e.g. camLy.js). list = [[x, z, y, h], ...] with y the
  // ground height; kind = 'pine' | 'broadleaf' | 'willow' | 'cherry'. They join the per-cell records, so they use the
  // shared near/mid/far bands, materials and shadows (no extra meshes) and skip the road/building avoidance tests.
  addTrees(list, kind = 'broadleaf') {
    const S = this.SIZE, r = rng(hash3(list.length, kind.length, 7));
    for (let i = 0; i < list.length; i++) {
      const [x, z, y, h] = list[i]; let m, v = 0.9 + 0.25 * r(), f = 0;
      if (kind === 'pine') m = r() < 0.5 ? MODEL.PINE_A : MODEL.PINE_B;
      else if (kind === 'cherry') m = r() < 0.5 ? MODEL.CHERRY_A : MODEL.CHERRY_B;
      else { m = MODEL.BROAD; if (kind === 'willow') { f = 4; v = 0.75 + 0.1 * r(); } }
      const k = Math.floor(x / S) + ',' + Math.floor(z / S); let a = this.extra.get(k); if (!a) this.extra.set(k, a = []);
      a.push({ x, z, y: y ?? this.hf.height(x, z), h, v, m, f });
      const cell = this.cells.get(k); if (cell) cell.stale = true;
    }
    this.stats.extra = (this.stats.extra || 0) + list.length;
  }
  setBloom(f) { this.U.uBloom.value = Math.min(1, Math.max(0, f)); }
  setSeason(s) { this.setBloom(s === 'tet' ? 0.85 : 0.04); this.U.uLeafy.value = s === 'tet' ? 0.3 : 0.55; }
  _cleared(x, z) { for (const c of this.clear) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true; return false; }
  _bldPending(ci, cj) {
    const b = this.buildings; if (!b || !b.index) return false;
    if (!this._bIdx) this._bIdx = new Set(b.index.cells.map(([i, j]) => i + '_' + j));
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = (ci + di) + '_' + (cj + dj); if (this._bIdx.has(k) && !b.cells.has(k)) return true; }
    return false;
  }

  // per-tree records of one 250 m cell
  _genCell(ci, cj) {
    const S = this.SIZE, hf = this.hf, roads = this.roads, bld = this.buildings, key = ci + ',' + cj;
    const r = rng(hash3(ci, cj, 1)), out = [], sp = [];
    const prov = this._bldPending(ci, cj);
    let built = false;
    const push = (x, z, h, v, m, f) => out.push(x, hf.height(x, z) - 0.35, z, h, v, r() * 6.283, m, r(), f);
    for (const t of this.special.get(key) || []) {
      if (this._cleared(t.x, t.z) || roads.query(t.x, t.z, 0.4) || bld.collide(t.x, t.z, t.m === MODEL.DAQUY ? 0.4 : 1.0)) continue;
      push(t.x, t.z, t.h, t.v, t.m, t.f); sp.push(t.x, t.z);
    }
    for (const t of this.extra.get(key) || []) { out.push(t.x, t.y - 0.35, t.z, t.h, t.v, r() * 6.283, t.m, r(), t.f); sp.push(t.x, t.z); }
    const nSpecial = out.length / RS, step = 5;
    for (let z = cj * S; z < (cj + 1) * S; z += step) for (let x = ci * S; x < (ci + 1) * S; x += step) {
      const c = hf.coverAt(x + 2.5, z + 2.5); if (!c) continue;
      const rv = r();
      let m = -1, h = 0, v = 1;
      if (c === 10) {                                   // Pinus kesiya stands (~160 stems/ha) + a few broadleaves
        if (rv < 0.40) { m = r() < 0.5 ? MODEL.PINE_A : MODEL.PINE_B; h = 14 + 14 * r() + (r() < 0.1 ? 6 : 0); v = 0.85 + 0.3 * r(); }
        else if (rv < 0.415) { m = MODEL.BROAD; h = 7 + 6 * r(); v = 0.85 + 0.35 * r(); }
      } else if (c === 30) {                            // grassland: lone, wide-crowned pines
        if (rv < 0.014) { m = r() < 0.5 ? MODEL.PINE_A : MODEL.PINE_B; h = 10 + 14 * r(); v = 1.0 + 0.3 * r(); }
        else if (rv < 0.016) { m = MODEL.BROAD; h = 6 + 5 * r(); v = 0.9 + 0.3 * r(); }
      } else if (c === 40) {
        if (rv < 0.004) { const k = r(); m = k < 0.5 ? MODEL.BROAD : k < 0.75 ? MODEL.PINE_A : MODEL.PINE_B; h = m === MODEL.BROAD ? 6 + 6 * r() : 10 + 12 * r(); v = 0.9 + 0.3 * r(); }
      } else if (c === 50) {                            // gardens: mostly broadleaf, some pines, a few mai anh đào (inferred mix)
        built = true;
        if (rv < 0.03) { const k = r(); if (k < 0.65) { m = MODEL.BROAD; h = 6 + 7 * r(); } else if (k < 0.9) { m = r() < 0.5 ? MODEL.PINE_A : MODEL.PINE_B; h = 12 + 12 * r(); } else { m = r() < 0.5 ? MODEL.CHERRY_A : MODEL.CHERRY_B; h = 4.5 + 3.5 * r(); } v = 0.9 + 0.3 * r(); }
      }
      if (m < 0) continue;
      const px = x + r() * step, pz = z + r() * step, pad = c === 50 ? 2.5 : 2.0;
      if (roads.query(px, pz, pad) || this._cleared(px, pz) || bld.collide(px, pz, pad)) continue;
      if (c === 50 && this.nearNoTree(px, pz)) continue;
      if (sp.length) { let near = false; for (let i = 0; i < sp.length; i += 2) if ((sp[i] - px) ** 2 + (sp[i + 1] - pz) ** 2 < 36) { near = true; break; } if (near) continue; }
      push(px, pz, h, v, m, 0);
    }
    return { key, ci, cj, cx: (ci + 0.5) * S, cz: (cj + 0.5) * S, recs: Float32Array.from(out), n: out.length / RS, nSpecial, prov, built, stale: false };
  }

  // far-field clumps of one cell at stride s (records: x y z size frame u)
  _clumps(ci, cj, s) {
    const k = ci + ',' + cj + ',' + s; let e = this.clumpCache.get(k);
    if (e) { e.used = this.jobId; return e.recs; }
    const S = this.SIZE, hf = this.hf, r = rng(hash3(ci, cj, s)), out = [];
    for (let z = cj * S + s / 2; z < (cj + 1) * S; z += s) for (let x = ci * S + s / 2; x < (ci + 1) * S; x += s) {
      const jx = x + (r() - 0.5) * s * 0.8, jz = z + (r() - 0.5) * s * 0.8, rv = r(), rs = r(), ru = r();
      const c = hf.coverAt(jx, jz); if (!c) continue;
      let f = -1, size = 1;
      if (c === 10) { if (rv < 0.93) { f = s <= 15 ? F.CLUMP_S : F.CLUMP_L; size = (s <= 15 ? 0.85 : s <= 30 ? 0.9 : 1.35) + 0.3 * rs; } }
      else if (c === 30) { if (rv < (s <= 15 ? 0.2 : s <= 30 ? 0.5 : 0.9)) { if (s >= 60) { f = F.CLUMP_S; size = 0.8 + 0.3 * rs; } else { f = rs < 0.5 ? F.PINE_A : F.PINE_B; size = 12 + 12 * rs; } } }
      else if (c === 50 && s <= 15) { if (rv < 0.18) { f = F.BROAD; size = 6 + 6 * rs; } }
      if (f < 0 || this.roads.query(jx, jz, 3) || this._cleared(jx, jz)) continue;
      if (this.lakes.length && c === 50 && this.lakes.some(l => l.signed(jx, jz) < 2)) continue;
      out.push(jx, hf.height(jx, jz) - (f === F.CLUMP_S || f === F.CLUMP_L ? 0.8 : 0.35), jz, size, f, ru);
    }
    e = { recs: Float32Array.from(out), used: this.jobId }; this.clumpCache.set(k, e);
    return e.recs;
  }

  _bake() {
    const t = performance.now();
    try {
      this.frames = bakeImpostors(this._renderer, this.farRT, this.atlas.tex, { pineA: this.nearGeos[0], pineB: this.nearGeos[1], cherry: this.nearGeos[2], broad: this.nearGeos[4] });
    } catch (e) { console.warn('[vegetation] impostor bake failed', e); }
    this.baked = true; this.group.remove(this._hook); this.stats.bakeMs = Math.round(performance.now() - t);
  }

  _buildBand(near, cam) {
    const c = this.cfg, meshes = near ? this.near : this.mid;
    const lo = near ? 0 : Math.max(0, c.nearR - c.nearJ - c.midT), hi = near ? c.nearR + c.nearJ + c.nearT : c.midR + c.midJ + c.midT;
    const lo2 = lo * lo, hi2 = hi * hi, R2 = (hi + 180) ** 2, dq2 = c.daquyR * c.daquyR;
    const counts = new Array(meshes.length).fill(0), caps = meshes.map(m => m.userData.cap), arrs = meshes.map(m => m.userData.ib.array), Ks = meshes.map(m => m.userData.K);
    for (const cell of this.cells.values()) {
      if ((cell.cx - cam.x) ** 2 + (cell.cz - cam.z) ** 2 > R2) continue;
      const R = cell.recs;
      for (let i = 0, o = 0; i < cell.n; i++, o += RS) {
        const dx = R[o] - cam.x, dy = R[o + 1] - cam.y, dz = R[o + 2] - cam.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= hi2 || d2 < lo2) continue;
        const model = R[o + 6];
        if (!near && model === MODEL.DAQUY && d2 > dq2) continue;
        const mi = near ? model : MID_OF[model], k = counts[mi];
        if (k >= caps[mi]) continue;
        const a = arrs[mi], w = k * 8, h = R[o + 3];
        a[w] = R[o]; a[w + 1] = R[o + 1]; a[w + 2] = R[o + 2]; a[w + 3] = R[o + 7];
        a[w + 4] = Ks[mi] * h * R[o + 4]; a[w + 5] = h; a[w + 6] = R[o + 5]; a[w + 7] = R[o + 8] + (model === MODEL.CHERRY_A || model === MODEL.CHERRY_B ? 2 : 0);
        counts[mi] = k + 1;
      }
    }
    meshes.forEach((m, i) => this._fill(m, counts[i]));
    this.stats[near ? 'near' : 'mid'] = counts.reduce((a, b) => a + b, 0);
  }

  // far band: time-sliced generator; writes straight into the (CPU side of the) far instance buffer, uploads at the end
  *_farJob(eye) {
    const c = this.cfg, S = this.SIZE, hf = this.hf, fr = this.frames, m = this.far, cap = m.userData.cap, a = m.userData.ib.array;
    this.jobId++; this.dirty.far = false;
    const lo = c.midR - c.midJ - c.farT, lo2 = lo * lo;
    const ci0 = Math.max(Math.floor(hf.x0 / S), Math.floor((eye.x - c.farMax) / S)), ci1 = Math.min(Math.floor(hf.x1 / S), Math.floor((eye.x + c.farMax) / S));
    const cj0 = Math.max(Math.floor(hf.z0 / S), Math.floor((eye.z - c.farMax) / S)), cj1 = Math.min(Math.floor(hf.z1 / S), Math.floor((eye.z + c.farMax) / S));
    let n = 0, trees = 0, clumps = 0, slice = 0;
    for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
      // own time slice per resume (not the shared streaming deadline) and at least 32 cells per call: always progresses
      if (++slice > 32 && performance.now() - this._farResume > this.farSliceMs) { yield; slice = 0; }
      const cx = (ci + 0.5) * S, cz = (cj + 0.5) * S, d = Math.hypot(cx - eye.x, cz - eye.z);
      if (d > c.farMax + 180 || d + 180 < lo) continue;
      const cell = d < c.R1 ? this.cells.get(ci + ',' + cj) : null;
      if (cell && !cell.stale) {
        const R = cell.recs;
        for (let i = 0, o = 0; i < cell.n && n < cap; i++, o += RS) {
          const f = FAR_OF[R[o + 6]]; if (f < 0) continue;
          const dx = R[o] - eye.x, dy = R[o + 1] - eye.y, dz = R[o + 2] - eye.z;
          if (dx * dx + dy * dy + dz * dz < lo2) continue;
          const h = R[o + 3], M = fr[f], w = n * 8;
          a[w] = R[o]; a[w + 1] = R[o + 1]; a[w + 2] = R[o + 2]; a[w + 3] = R[o + 7];
          a[w + 4] = M.fw * h * R[o + 4]; a[w + 5] = M.fh * h; a[w + 6] = f; a[w + 7] = R[o + 8];
          n++; trees++;
        }
        continue;
      }
      if (d < c.R1) this.dirty.farPending = true;     // individual trees not generated yet: clumps for now
      const s = d < 3200 ? 15 : d < 6500 ? 30 : 60, R = this._clumps(ci, cj, s);
      for (let o = 0; o < R.length && n < cap; o += 6) {
        const dx = R[o] - eye.x, dy = R[o + 1] - eye.y, dz = R[o + 2] - eye.z;
        if (dx * dx + dy * dy + dz * dz < lo2) continue;
        const f = R[o + 4], M = fr[f], w = n * 8;
        a[w] = R[o]; a[w + 1] = R[o + 1]; a[w + 2] = R[o + 2]; a[w + 3] = R[o + 5];
        a[w + 4] = M.fw * R[o + 3]; a[w + 5] = M.fh * R[o + 3]; a[w + 6] = f; a[w + 7] = 0;
        n++; clumps++;
      }
    }
    for (const [k, e] of this.clumpCache) if (e.used !== this.jobId) this.clumpCache.delete(k);
    this._fill(m, n);
    this.stats.far = n; this.stats.farTrees = trees; this.stats.clumps = clumps;
    if (n >= cap) console.warn('[vegetation] far band capacity reached', cap);
  }

  update(cam, budgetMs = 5) {
    const t0 = performance.now(), S = this.SIZE, c = this.cfg;
    this._deadline = t0 + budgetMs;
    this.U.uEye.value.copy(cam);
    if (this.atmo.sun) this.U.uShadowC.value.copy(this.atmo.sun.target.position);
    if (this._renderer && !this.baked) this._bake();
    // per-tree cell cache around the camera
    for (const [k, cell] of this.cells) if (Math.hypot(cell.cx - cam.x, cell.cz - cam.z) > c.cacheR + 400) this.cells.delete(k);
    const want = [], hf = this.hf;
    const ci0 = Math.floor((Math.max(cam.x - c.cacheR, hf.x0)) / S), ci1 = Math.floor(Math.min(cam.x + c.cacheR, hf.x1) / S);
    const cj0 = Math.floor((Math.max(cam.z - c.cacheR, hf.z0)) / S), cj1 = Math.floor(Math.min(cam.z + c.cacheR, hf.z1) / S);
    for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
      const d = Math.hypot((ci + 0.5) * S - cam.x, (cj + 0.5) * S - cam.z); if (d > c.cacheR) continue;
      const key = ci + ',' + cj, cell = this.cells.get(key);
      if (!cell || cell.stale || (cell.prov && !this._bldPending(ci, cj))) want.push([d, ci, cj, key]);
    }
    want.sort((a, b) => a[0] - b[0]);
    let gen = 0;
    for (const [d, ci, cj, key] of want) {
      if (gen > 0 && performance.now() > this._deadline) break;
      this.cells.set(key, this._genCell(ci, cj)); gen++;
      if (d < c.nearR + c.nearJ + c.nearT + 180) this.dirty.near = true;
      if (d < c.midR + c.midJ + c.midT + 180) this.dirty.mid = true;
      if (d < c.R1 + 180) this.dirty.far = true;
    }
    // band rebuilds
    const now = performance.now();
    const moved = (p, T, Ty = T) => !p || (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > T * T || Math.abs(p.y - cam.y) > Ty;
    if (this.dirty.near || moved(this.at.near, c.nearT)) { this._buildBand(true, cam); this.at.near = cam.clone(); this.dirty.near = false; }
    if ((this.dirty.mid && now - this.tMid > 250) || moved(this.at.mid, c.midT)) { this._buildBand(false, cam); this.at.mid = cam.clone(); this.dirty.mid = false; this.tMid = now; }
    if (this.baked && !this.farJob && (moved(this.at.far, c.farT, 60) || ((this.dirty.far || this.dirty.farPending) && now - this.tFarDone > 1200))) {
      this.dirty.farPending = false; this.at.far = cam.clone(); this.farJob = this._farJob(this.at.far.clone());
    }
    if (this.farJob) {
      this._farResume = performance.now(); this.farSliceMs = budgetMs > 20 ? budgetMs : 2;
      const r = this.farJob.next(); this.stats.farSteps = (this.stats.farSteps || 0) + 1;
      if (r.done) { this.farJob = null; this.tFarDone = performance.now(); }
    }
    let nt = 0; for (const cell of this.cells.values()) nt += cell.n;
    this.stats.cells = this.cells.size; this.stats.trees = nt;
    this.stats.instances = this.stats.near + this.stats.mid + this.stats.far;
    let tris = 0; for (const m of [...this.near, ...this.mid, this.far]) tris += m.userData.n * m.userData.tris; this.stats.tris = tris;
    return want.length - gen + (this.farJob ? 1 : 0);
  }

  invalidate() { this.cells.clear(); this.clumpCache.clear(); this.dirty.near = this.dirty.mid = this.dirty.far = true; this.at = {}; }
}
