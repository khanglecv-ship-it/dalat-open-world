import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { pip } from '../buildings/buildings.js';

// Blender-authored hero landmarks (blender/scripts/build_landmarks.py -> public/models/landmarks/).
// manifest.json lists every built landmark; <id>.json carries placement, LOD distance, colliders, ramps, views,
// the generic footprints it replaces and the per-dimension provenance (what is verified vs inferred).
// GLB URLs always carry ?v=<hash>: a download-manager extension in the user's Chrome hijacks bare binary URLs.

const DIR = 'public/models/landmarks/';
const EYE = 1.62;   // player eye height (player.js)
const SHADOW = /^CB_(plaster|stone|tile|concrete|brick|metal|paint)$/;   // shells only

function fallbackMaterials() {
  const cache = {};
  return (name) => {
    if (cache[name]) return cache[name];
    const p = { vertexColors: true, roughness: 0.8 };
    if (/glass/.test(name)) Object.assign(p, { color: 0x0c0f11, roughness: 0.08 });
    if (name === 'CB_steel') Object.assign(p, { roughness: 0.3, metalness: 1 });
    if (name === 'CB_lamp') Object.assign(p, { emissive: 0xfff4e0, emissiveIntensity: 1.2 });
    const m = new THREE.MeshStandardMaterial(p); m.name = name; return (cache[name] = m);
  };
}

// hero-only materials: CB_glow (lit signs, LED boards, lanterns: vertex alpha = lit flag) and CB_neon (neon tubes / LED
// fringes: whitish by day, their colour at night). Both read the city's shared uNight uniform; no lights are added.
function heroMaterials(env) {
  const uNight = (env && env.uNight) || { value: 0 };
  const mk = (name, body) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }); m.name = name;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = uNight;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; float gLit = 0.0; vec3 gCol = vec3(1.0);')
        .replace('#include <color_fragment>', `
          #if defined( USE_COLOR_ALPHA )
            gCol = vColor.rgb; gLit = vColor.a;
          #elif defined( USE_COLOR )
            gCol = vColor; gLit = 1.0;
          #endif
          ${body[0]}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + body[1]);
    };
    m.customProgramCacheKey = () => 'hero' + name;
    return m;
  };
  return {
    CB_glow: mk('CB_glow', ['diffuseColor.rgb *= gCol;', 'totalEmissiveRadiance += gLit * (0.1 + 1.7 * uNight) * gCol;']),
    CB_neon: mk('CB_neon', ['diffuseColor.rgb *= mix(vec3(0.9), gCol, 0.35);', 'totalEmissiveRadiance += gCol * (0.06 + 2.4 * uNight);']),
  };
}

const yawFacing = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));

export class HeroLandmarks {
  constructor(ctx) {
    this.ctx = ctx; this.items = []; this.group = new THREE.Group(); this.group.name = 'heroLandmarks'; ctx.scene.add(this.group);
    const draco = new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/');
    this.loader = new GLTFLoader(); this.loader.setDRACOLoader(draco);
    this.cull = [];           // {keys:Set, polys:[{xs, bb}]} : generic city triangles hidden until the lead rebuilds the cells
    this.culled = new Map();  // city cell key -> object already processed
    this.stats = { culledTris: 0, cullMs: 0 };
    this.night = [];          // {obj, x, z, dist}: night-only dressing (tents, stools, stalls), shown when uNight > NIGHT_ON
    this.nightOverride = null; // QA: true / false forces the night groups on / off, null = automatic
    this.heroMats = null;
  }

  async init() {
    const { buildings, landmarks } = this.ctx;
    let man;
    try { const r = await fetch(DIR + 'manifest.json?v=' + Date.now()); if (!r.ok) return this; man = await r.json(); }
    catch (e) { console.warn('[hero] no landmark manifest', e); return this; }
    const infos = await Promise.all(man.landmarks.map(e => fetch(DIR + e.json + '?v=' + e.v + '.' + Date.now()).then(r => r.json())));
    // footprints must be excluded before the building cells stream in (collision + extrusion fallback + dressing)
    for (const I of infos) {
      for (const id of I.exclude_ids || []) buildings.excludeIds.add(id);
      for (const p of I.exclude_points || []) buildings.exclude.push({ x: p.x, z: p.z });   // unnamed (ML / infill) footprints
    }
    this.heroMats = heroMaterials(buildings.env);
    await Promise.all(infos.map((I, k) => this._place(I, man.landmarks[k]).catch(e => console.error('[hero] failed', I.id, e))));
    if (this.cull.length) landmarks.updaters.push(() => this._cullCity());
    if (this.night.length) landmarks.updaters.push((dt, cam) => this._updateNight(cam));
    return this;
  }

  async _place(I, entry) {
    const { hf, phys, veg, landmarks, buildings } = this.ctx;
    const X = I.position.x, Y = I.position.y, Z = I.position.z, r = I.rotation_y, c = Math.cos(r), s = Math.sin(r);
    const toW = (lx, lz) => [X + lx * c + lz * s, Z - lx * s + lz * c];
    const toL = (wx, wz) => { const dx = wx - X, dz = wz - Z; return [dx * c - dz * s, dx * s + dz * c]; };

    // ---- model: LOD0 / LOD1 (/ LOD2) nodes of one GLB
    const gltf = await this.loader.loadAsync(DIR + I.glb + '?v=' + (entry.v || I.v));
    const mats = buildings.city && buildings.city.mats; const fb = mats ? null : fallbackMaterials(); const hm = this.heroMats || {};
    const skin = (o) => {
      const mn = o.material.name; const m = hm[mn] || (mats ? mats[mn] : fb(mn));
      if (m) { o.material.dispose(); o.material = m; }
      o.castShadow = SHADOW.test(mn); o.receiveShadow = !/glass|lamp|glow|neon/.test(mn);
      return o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    };
    const lod = new THREE.LOD(); lod.name = 'hero:' + I.id;
    let tris = 0;
    const dist = { LOD0: 0, LOD1: I.lod1_distance, LOD2: I.lod2_distance || 2.5 * I.lod1_distance };   // LOD2 = optional far shell
    for (const name of ['LOD0', 'LOD1', 'LOD2']) {
      const node = gltf.scene.getObjectByName(name); if (!node) continue;
      node.traverse(o => { if (!o.isMesh) return; const n = skin(o); if (name === 'LOD0') tris += n; });
      node.removeFromParent(); node.position.set(0, 0, 0);
      lod.addLevel(node, dist[name]);
    }
    lod.hysteresis = 0.08;
    lod.position.set(X, Y, Z); lod.rotation.y = r; lod.updateMatrix(); lod.matrixAutoUpdate = false;
    lod.traverse(o => { if (o !== lod) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    lod.updateMatrixWorld(true);
    this.group.add(lod);
    // night-only dressing: its own node outside the LOD (no shadows), toggled by _updateNight
    const nightNode = gltf.scene.getObjectByName('NIGHT');
    if (nightNode) {
      nightNode.traverse(o => { if (o.isMesh) { skin(o); o.castShadow = false; } });
      nightNode.removeFromParent(); nightNode.position.set(X, Y, Z); nightNode.rotation.set(0, r, 0); nightNode.name = 'hero-night:' + I.id;
      nightNode.updateMatrix(); nightNode.matrixAutoUpdate = false; nightNode.traverse(o => { if (o !== nightNode) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
      nightNode.updateMatrixWorld(true); nightNode.visible = false; this.group.add(nightNode);
      this.night.push({ id: I.id, obj: nightNode, x: X, z: Z, dist: I.night_distance || 450 });
    }

    // ---- colliders (same primitives as landmarks.js: wall segments + walkable volumes)
    for (const b of I.colliders || []) {
      const [cx, cz] = toW(b.cx, b.cz);
      phys.addBoxWalls(cx, cz, r + (b.rot || 0), b.hx, b.hz, Y + b.y0, Y + b.y1);
    }
    for (const q of I.ramps || []) {
      // ramp frame: local (a, b) -> landmark (cx + a cos + b sin, cz - a sin + b cos); height runs along b (-hz -> +hz)
      const qc = Math.cos(q.rot || 0), qs = Math.sin(q.rot || 0);
      const corners = [[-q.hx, -q.hz], [q.hx, -q.hz], [q.hx, q.hz], [-q.hx, q.hz]].map(([a, b]) => toW(q.cx + a * qc + b * qs, q.cz - a * qs + b * qc));
      const xs = corners.map(p => p[0]), zs = corners.map(p => p[1]);
      phys.addVolume({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), tag: 'hero:' + I.id + ':' + q.name,
        fn: (x, z) => { const [lx, lz] = toL(x, z); const u = lx - q.cx, w0 = lz - q.cz; const a = u * qc - w0 * qs, w = u * qs + w0 * qc;
          if (Math.abs(a) > q.hx || Math.abs(w) > q.hz) return null;
          const t = (w + q.hz) / (2 * q.hz); return Y + q.y_minus_z + (q.y_plus_z - q.y_minus_z) * t; } });
    }
    for (const v of I.veg_clear || []) { const [vx, vz] = toW(v.lx, v.lz); veg.clear.push({ x: vx, z: vz, r: v.r }); }

    // ---- generic city triangles inside the replaced footprint (until the lead rebuilds the city cells)
    const fps = (I.cull_footprints && I.cull_footprints.length) ? I.cull_footprints : ((I.exclude_ids || []).length && I.footprint_world && I.footprint_world.length > 2 ? [I.footprint_world] : []);
    if (fps.length) {
      const polys = fps.filter(f => f.length > 2).map(f => {
        const xs = f.flat(); const bb = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < xs.length; i += 2) { bb[0] = Math.min(bb[0], xs[i]); bb[1] = Math.min(bb[1], xs[i + 1]); bb[2] = Math.max(bb[2], xs[i]); bb[3] = Math.max(bb[3], xs[i + 1]); }
        return { xs, bb, pad: 0.8 };
      });
      const keys = new Set(I.city_cells || []); if (!keys.size) keys.add(Math.floor(X / 250) + '_' + Math.floor(Z / 250));
      this.cull.push({ keys, polys });
    }
    // keep-out areas (everything the model builds): generic city triangles there are hidden too, so stale infill lots in
    // city cells baked before the latest exclude/infill pass cannot poke through the market, bridge, stairs or garden
    if ((I.keepout_world || []).length) {
      const keys = new Set(); const polys = [];
      for (const f of I.keepout_world) {
        const xs = f.flat(); const bb = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < xs.length; i += 2) { bb[0] = Math.min(bb[0], xs[i]); bb[1] = Math.min(bb[1], xs[i + 1]); bb[2] = Math.max(bb[2], xs[i]); bb[3] = Math.max(bb[3], xs[i + 1]); }
        for (const [x, z] of [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]]) keys.add(Math.floor(x / 250) + '_' + Math.floor(z / 250));
        polys.push({ xs, bb, pad: 0 });
      }
      this.cull.push({ keys, polys });
    }

    // ---- QA / menu registry: views are authored in the landmark frame (spec "views")
    const views = (I.views || []).map(v => {
      const [wx, wz] = toW(v.at[0], v.at[1]); const [tx, tz] = toW(v.look[0], v.look[2]); const ty = Y + v.look[1];
      const eyeY = (v.fly ? Y + v.y : hf.height(wx, wz)) + EYE;
      const view = { x: wx, z: wz, yaw: yawFacing(wx, wz, tx, tz), pitch: Math.atan2(ty - eyeY, Math.hypot(tx - wx, tz - wz)), name: v.name };
      if (v.fly) { view.fly = true; view.y = Y + v.y; }
      return view;
    });
    const spawn = views.find(v => !v.fly) || { x: X + 30, z: Z + 30, yaw: yawFacing(X + 30, Z + 30, X, Z) };
    landmarks.add({ id: I.id, name: I.name, x: X, z: Z, source: I.source, verified: I.verified !== false, spawn, views, hero: true, tris: I.tris });
    this.items.push({ id: I.id, info: I, object: lod, tris });
  }

  // night groups: on after dusk (shared uNight) and within the landmark's night_distance of the camera; QA can force them
  _updateNight(cam) {
    const env = this.ctx.buildings.env; const n = env && env.uNight ? env.uNight.value : 0;
    for (const N of this.night) {
      const near = !cam || Math.hypot(cam.position.x - N.x, cam.position.z - N.z) < N.dist;
      N.obj.visible = this.nightOverride !== null ? !!this.nightOverride && near : (n > 0.35 && near);
    }
  }

  // perf 19/12 (owner chose "cache + slice"): the scan below used to run in one go when a city cell loaded (72-185 ms
  // frames when flying to a new area). It is now a job of at most 4 ms per frame (same algorithm, same
  // triangles hidden; until it finishes, the new cell can show the generic building under the landmark for a few
  // frames), and its result (triangle offsets per mesh) is cached per cell + LOD, so a cell that loads again is culled at
  // once. `?cullslice=0` = old one-shot scan.
  _cullCity() {
    const city = this.ctx.buildings.city; if (!city) return;
    const sliced = !/[?&]cullslice=0/.test(location.search), BUDGET = 4;
    this.cullCache = this.cullCache || new Map(); this.cullJobs = this.cullJobs || [];
    for (let ci = 0; ci < this.cull.length; ci++) for (const key of this.cull[ci].keys) {
      const cell = city.cells.get(key); const obj = cell && cell.obj, ck = key + ':' + ci;
      if (!obj || this.culled.get(ck) === obj) continue;
      this.culled.set(ck, obj);
      const cacheKey = ci + '|' + obj.name, hit = this.cullCache.get(cacheKey);
      if (hit && this._cullApply(obj, hit)) continue;
      const out = { meshes: 0, list: [], n: 0 }, job = { gen: this._cullGen(this.cull[ci], obj, out), out, obj, cell, key, cacheKey, ms: 0 };
      if (sliced) this.cullJobs.push(job); else { const t0 = performance.now(); while (!job.gen.next().done); job.ms = performance.now() - t0; this._cullDone(job); }
    }
    const t0 = performance.now();
    while (this.cullJobs.length && performance.now() - t0 < BUDGET) {
      const j = this.cullJobs[0];
      if (j.cell.obj !== j.obj) { this.cullJobs.shift(); continue; }   // cell swapped (LOD) before the job ended: the new object gets its own
      const s0 = performance.now(); let done = false;
      while (performance.now() - t0 < BUDGET) if (j.gen.next().done) { done = true; break; }
      j.ms += performance.now() - s0;
      if (done) { this.cullJobs.shift(); this._cullDone(j); }
    }
  }
  _cullDone(j) {
    this.cullCache.set(j.cacheKey, j.out);
    this.stats.culledTris += j.out.n; this.stats.cullMs += j.ms;
    if (j.out.n) console.info(`[hero] hid ${j.out.n} generic city triangles in cell ${j.key} (${j.ms.toFixed(1)} ms, sliced)`);
  }
  _cullMeshes(obj) { const a = []; obj.traverse(o => { if (o.isMesh && o.geometry.index) a.push(o); }); return a; }
  // cached result: same GLB + LOD -> same meshes in the same order; checked by mesh count and index length
  _cullApply(obj, out) {
    const ms = this._cullMeshes(obj); if (ms.length !== out.meshes) return false;
    for (const r of out.list) if (!ms[r.mi] || ms[r.mi].geometry.index.array.length !== r.len) return false;
    for (const r of out.list) {
      const g = ms[r.mi].geometry, idx = g.index.array;
      for (let k = 0; k < r.tris.length; k++) { const t = r.tris[k]; idx[t + 1] = idx[t]; idx[t + 2] = idx[t]; }
      g.index.needsUpdate = true;
    }
    this.stats.culledTris += out.n; this.stats.cacheHits = (this.stats.cacheHits || 0) + 1;
    return true;
  }
  // collapse city triangles whose centroid lies inside (or within pad of) a replaced footprint (generator: yields every
  // ~4 k steps so the caller can stop at its time budget)
  *_cullGen(C, obj, out) {
    obj.updateMatrixWorld(true);
    // union bbox of the polygons (+pad); a triangle can only qualify if one of its vertices lies near it
    const U = [Infinity, Infinity, -Infinity, -Infinity]; let PAD = 0;
    for (const P of C.polys) { U[0] = Math.min(U[0], P.bb[0]); U[1] = Math.min(U[1], P.bb[1]); U[2] = Math.max(U[2], P.bb[2]); U[3] = Math.max(U[3], P.bb[3]); PAD = Math.max(PAD, P.pad); }
    const M = PAD + 25;   // generous: a triangle's centroid is within ~25 m of each vertex for city-sized faces
    const meshes = this._cullMeshes(obj); out.meshes = meshes.length; let ops = 0;
    for (let mi = 0; mi < meshes.length; mi++) {
      const o = meshes[mi];
      const pa = o.geometry.attributes.position; if (pa.isInterleavedBufferAttribute || pa.normalized) continue;
      const pos = pa.array, idx = o.geometry.index.array, e = o.matrixWorld.elements, nv = pa.count;
      // a mesh whose bounding sphere lies outside the polygons' box (+M) has no vertex near it
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      { const bs = o.geometry.boundingSphere, c = bs.center, r = bs.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
        const cx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], cz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
        if (cx + r < U[0] - M || cx - r > U[2] + M || cz + r < U[1] - M || cz - r > U[3] + M) continue; }
      const near = new Uint8Array(nv); let any = false;
      for (let v = 0, k = 0; v < nv; v++, k += 3) {
        const wx = e[0] * pos[k] + e[4] * pos[k + 1] + e[8] * pos[k + 2] + e[12], wz = e[2] * pos[k] + e[6] * pos[k + 1] + e[10] * pos[k + 2] + e[14];
        if (wx > U[0] - M && wx < U[2] + M && wz > U[1] - M && wz < U[3] + M) { near[v] = 1; any = true; }
        if (++ops % 8192 === 0) yield;
      }
      if (!any) continue;
      const hit = [];
      for (let t = 0; t < idx.length; t += 3) {
        if (++ops % 4096 === 0) { if (hit.length) o.geometry.index.needsUpdate = true; yield; }
        const a = idx[t], b = idx[t + 1], d = idx[t + 2]; if (!(near[a] | near[b] | near[d]) || (a === b && b === d)) continue;
        const lx = (pos[a * 3] + pos[b * 3] + pos[d * 3]) / 3, ly = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[d * 3 + 1]) / 3, lz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[d * 3 + 2]) / 3;
        const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12], wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
        for (const P of C.polys) {
          if (wx < P.bb[0] - P.pad || wx > P.bb[2] + P.pad || wz < P.bb[1] - P.pad || wz > P.bb[3] + P.pad) continue;
          if (pip(wx, wz, P.xs) || edgeDist(wx, wz, P.xs) < P.pad) { idx[t + 1] = a; idx[t + 2] = a; hit.push(t); break; }
        }
      }
      if (hit.length) { o.geometry.index.needsUpdate = true; out.list.push({ mi, len: idx.length, tris: Uint32Array.from(hit) }); out.n += hit.length; }
    }
  }
}

function edgeDist(x, z, xs) {
  let best = Infinity; const n = xs.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], dx = xs[j * 2] - ax, dz = xs[j * 2 + 1] - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

export async function initHeroLandmarks(ctx) {
  const h = await new HeroLandmarks(ctx).init();
  ctx.landmarks.hero = h;   // reachable from QA as QA.landmarks.hero
  return h;
}
