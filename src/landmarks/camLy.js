import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { pip } from '../buildings/buildings.js';
import { canvasTex, textSign } from './kit.js';
import { worldVaryings } from '../rendering/glsl.js';

// Thác Cam Ly (Cam Ly waterfall park, 76 Hoàng Văn Thụ) and the Nguyễn Đình Quân street dressing around No. 31.
// Geometry: blender/scripts/build_camly.py -> public/models/landmarks/camly_park.glb, camly_ndq.glb, camly.json.
// Research: references/22_ndq_camly/NOTES.md. Everything is an APPROXIMATION from those notes + OSM + the DEM:
//   - the falls (stepped granite cascade, ~11 m over ~60 m, 4 dry-season chutes) follow OSM node/stream + the ground grid;
//     pool / pond outlines and levels are INFERRED (no OSM polygon exists);
//   - the No. 31 villa is modelled from the 2025-26 photos/spec (NOTES §6A), not surveyed; frontage 245 m ±25 m;
//   - 22B stays PROVISIONAL (placed only by the owner's "opposite 31").
// Water is degraded in Dec 2026 (NOTES §3 Pollution): opaque olive/khaki with foam rafts, tan over the slabs.
// No real-time lights: lantern caps / gate lamps use emissive materials only.

const DIR = 'public/models/landmarks/';
const EYE = 1.62;
const yawFacing = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));

function makeMaterials(atmo, cityMats) {
  const M = {};
  // granite: vertex colours (pink-tan / grey / wet / algae from Blender) + world-space grain, cracks and wetness
  const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  rock.name = 'CL_rock';
  rock.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = atmo.uWet; worldVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float g = fbm(vWPos.xz * 1.7 + vWPos.y * 0.6); float g2 = vnoise(vWPos.xz * 9.0 + vWPos.y * 3.0);
          float crack = smoothstep(0.47, 0.5, abs(fbm3(vWPos.xz * 0.35 + vec2(vWPos.y * 0.2, 0.0)) - 0.5) * -1.0 + 0.5);
          diffuseColor.rgb *= (0.86 + 0.24 * g) * (0.93 + 0.12 * g2) * (1.0 - 0.35 * crack);
          diffuseColor.rgb *= 1.0 - 0.32 * uWet; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, uWet * 0.8);');
  };
  rock.customProgramCacheKey = () => 'CL_rock';
  M.CL_rock = rock;

  // falling / running water sheets: uv = (across, along-flow metres); colour r = slope, g = presence, b = foam
  const fall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, transparent: true, depthWrite: false });
  fall.name = 'CL_fall'; fall.polygonOffset = true; fall.polygonOffsetFactor = -2; fall.polygonOffsetUnits = -2;
  fall.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = atmo.uTime; sh.uniforms.uWet = atmo.uWet; worldVaryings(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlowUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlowUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWet; varying vec2 vFlowUv;')
      .replace('#include <color_fragment>', `
        float slope = vColor.r, pres = vColor.g;
        float sp = 0.8 + 4.5 * slope + 2.0 * uWet;
        vec2 fu = vec2(vFlowUv.x * 1.6, vFlowUv.y * 0.55 - uTime * sp);
        float n1 = fbm(fu * 1.3), n2 = vnoise(vec2(vFlowUv.x * 5.0, vFlowUv.y * 2.2 - uTime * sp * 2.1));
        float foam = clamp(slope * 1.35 + (n1 - 0.45) * 1.4 + (n2 - 0.5) * 0.5 + uWet * 0.4 - 0.12, 0.0, 1.0);
        vec3 tea = vec3(0.17, 0.12, 0.05), olive = vec3(0.10, 0.10, 0.045), cream = vec3(0.74, 0.71, 0.62);
        vec3 wc = mix(mix(tea, olive, 0.4 + 0.3 * n1), cream, foam);
        diffuseColor.rgb = wc;
        diffuseColor.a = pres * clamp(0.45 + 0.5 * foam + 0.2 * slope, 0.0, 0.95);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.12, 0.6, foam);');
  };
  fall.customProgramCacheKey = () => 'CL_fall';
  M.CL_fall = fall;

  // pool / pond: opaque olive-khaki, drifting grey-white foam rafts, tan plume at the cascade foot; pond greener with water lettuce
  const water = (name, pond) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, envMapIntensity: 0.28 });
    m.name = name;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = atmo.uTime; sh.uniforms.uWet = atmo.uWet; sh.uniforms.uFoot = { value: new THREE.Vector2(...(m.userData.foot || [0, 0])) }; worldVaryings(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWet; uniform vec2 uFoot; float gFoam = 0.0;')
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          { vec2 p = vWPos.xz; float t = uTime;
            vec2 g = vec2(vnoise(p * 0.9 + vec2(t * 0.25, t * 0.13)) - 0.5, vnoise(p * 0.9 + vec2(5.2 - t * 0.2, t * 0.21)) - 0.5) * 0.07
                   + vec2(vnoise(p * 3.1 + t * 0.6) - 0.5, vnoise(p * 3.1 - t * 0.5 + 3.1) - 0.5) * 0.035 * (1.0 + uWet);
            float dF = length(p - uFoot); g += normalize(p - uFoot + 1e-3) * sin(dF * 2.2 - t * 5.0) * 0.12 * smoothstep(14.0, 2.0, dF) * ${pond ? '0.0' : '1.0'};
            vec3 wn = normalize(vec3(-g.x, 1.0, -g.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 p = vWPos.xz; float t = uTime; float dF = length(p - uFoot);
            vec3 olive = ${pond ? 'vec3(0.100, 0.145, 0.045)' : 'vec3(0.175, 0.170, 0.055)'}, khaki = vec3(0.250, 0.200, 0.085), tan = vec3(0.32, 0.20, 0.080);
            vec3 c = mix(olive, khaki, fbm3(p * 0.08 + t * 0.01));
            c = mix(c, tan, smoothstep(16.0, 3.0, dF) * ${pond ? '0.0' : '0.6'});
            // foam rafts drifting away from the foot (grey-white, patchy)
            vec2 drift = normalize(p - uFoot + 1e-3) * t * 0.35;
            float raft = smoothstep(0.58, 0.72, fbm(p * 0.35 - drift * 0.35)) * smoothstep(0.35, 0.6, vnoise(p * 1.7 - drift));
            gFoam = ${pond ? '0.0' : 'clamp(raft * (0.35 + 0.65 * smoothstep(30.0, 4.0, dF)) + smoothstep(5.0, 0.5, dF) * 0.85, 0.0, 1.0)'};
            ${pond ? `float lettuce = smoothstep(0.62, 0.7, fbm(p * 0.45 + 11.0)) * smoothstep(0.4, 0.55, vnoise(p * 4.0));
            c = mix(c, vec3(0.10, 0.25, 0.03), lettuce); gFoam = -lettuce;` : ''}
            diffuseColor.rgb = mix(c, vec3(0.70, 0.68, 0.60), max(gFoam, 0.0)); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.6, abs(gFoam));')
        // scene.environment ignores material.envMapIntensity (three uses scene.environmentIntensity), so damp the sky reflection here
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= ' + (pond ? '0.32' : '0.38') + ';\n#endif');
    };
    m.customProgramCacheKey = () => name;
    return m;
  };
  M.CL_pool = water('CL_pool', false); M.CL_pond = water('CL_pond', true);

  // city materials (CB_*) when available; otherwise vertex-colour fallbacks (?city=0)
  const fb = {};
  M.get = (name) => {
    if (M[name]) return M[name];
    if (cityMats && cityMats[name]) return cityMats[name];
    if (!fb[name]) {
      const p = { vertexColors: true, roughness: 0.8 };
      if (/glass/.test(name)) Object.assign(p, { color: 0x0c0f11, roughness: 0.08, transparent: name === 'CB_glass', opacity: 0.35 });
      if (name === 'CB_steel') Object.assign(p, { roughness: 0.3, metalness: 1 });
      if (name === 'CB_lamp') Object.assign(p, { emissive: 0xfff0d0, emissiveIntensity: 1.2 });
      fb[name] = new THREE.MeshStandardMaterial(p); fb[name].name = name;
    }
    return fb[name];
  };
  return M;
}

export class CamLy {
  constructor(ctx) {
    this.ctx = ctx; this.group = new THREE.Group(); this.group.name = 'camLy'; ctx.scene.add(this.group);
    const draco = new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/');
    this.loader = new GLTFLoader(); this.loader.setDRACOLoader(draco);
    this.parts = []; this.cull = []; this.culled = new Map(); this.stats = { culledTris: 0, groundNodes: 0, tris: {} };
  }

  async init() {
    const { hf, buildings, veg, phys, landmarks, atmo, water } = this.ctx;
    let I;
    try { const r = await fetch(DIR + 'camly.json?v=' + Date.now()); if (!r.ok) return this; I = await r.json(); }
    catch (e) { console.warn('[camly] no camly.json', e); return this; }
    this.info = I;
    // 1. heightfield edits (lowered only, under the cascade / pool / pond / terraces) BEFORE the terrain tiles stream
    for (const P of I.ground_patch || []) {
      for (let j = 0; j < P.nj; j++) for (let i = 0; i < P.ni; i++) {
        const v = P.h[j * P.ni + i]; if (v == null) continue;
        const k = (P.j0 + j) * hf.nx + P.i0 + i; if (v < hf.h[k]) { hf.h[k] = v; this.stats.groundNodes++; }
      }
    }
    if (water && water.heightTex) water.heightTex.needsUpdate = true;
    // 2. replaced generic footprints (collision / extrusion fallback / dressing) + city triangles until the cells are rebuilt
    for (const e of I.exclude || []) {
      if (e.id) buildings.excludeIds.add(e.id); else buildings.exclude.push({ x: e.x, z: e.z });
      if (e.poly && e.poly.length > 2) {
        const xs = e.poly.flat(); const bb = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < xs.length; i += 2) { bb[0] = Math.min(bb[0], xs[i]); bb[1] = Math.min(bb[1], xs[i + 1]); bb[2] = Math.max(bb[2], xs[i]); bb[3] = Math.max(bb[3], xs[i + 1]); }
        this.cull.push({ key: e.cell, xs, bb });
      }
    }
    for (const c of I.veg_clear || []) veg.clear.push(c);
    // belt and braces: no generated forest tree may stand on a walkable slab / promenade / terrace / yard (5 m bins)
    { const inC = (x, z) => veg.clear.some(c => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r), bins = new Set();
      for (const g of I.walk || []) for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
        if (g.h[j * g.nx + i] == null) continue; const x = g.x0 + i * g.step, z = g.z0 + j * g.step;
        const k = Math.floor(x / 5) + ',' + Math.floor(z / 5); if (bins.has(k) || inC(x, z)) continue;
        bins.add(k); veg.clear.push({ x: (Math.floor(x / 5) + 0.5) * 5, z: (Math.floor(z / 5) + 0.5) * 5, r: 3.6 });
      }
      this.stats.walkClear = bins.size; }
    // 3. physics: walls, footbridge deck, walkable grids (rock slabs, promenades, terraces, yard)
    for (const w of I.walls || []) phys.addWall(...w);
    for (const v of I.volumes || []) if (v.type === 'box') {
      const c = Math.cos(v.rot), s = Math.sin(v.rot), R = Math.hypot(v.hx, v.hz);
      phys.addVolume({ minX: v.cx - R, maxX: v.cx + R, minZ: v.cz - R, maxZ: v.cz + R, tag: 'camly:' + v.name,
        fn: (x, z) => { const dx = x - v.cx, dz = z - v.cz, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= v.hx && Math.abs(lz) <= v.hz ? v.y : null; } });
    }
    for (const g of I.walk || []) {
      const { x0, z0, step, nx, nz } = g; const h = Float32Array.from(g.h, v => v == null ? NaN : v);
      phys.addVolume({ minX: x0, maxX: x0 + (nx - 1) * step, minZ: z0, maxZ: z0 + (nz - 1) * step, tag: 'camly:walk',
        fn: (x, z) => {
          const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz);
          if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return null;
          const tx = fx - i, tz = fz - j, a = h[j * nx + i], b = h[j * nx + i + 1], c2 = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
          if (a === a && b === b && c2 === c2 && d === d) return (a * (1 - tx) + b * tx) * (1 - tz) + (c2 * (1 - tx) + d * tx) * tz;
          const n = h[(j + (tz > 0.5)) * nx + i + (tx > 0.5)]; return n === n ? n : null;
        } });
    }
    // 4. models
    this.mats = makeMaterials(atmo, buildings.city && buildings.city.mats);
    this.mats.CL_pool.userData.foot = I.water.foot;
    await Promise.all(I.parts.map(p => this._load(p).catch(e => console.error('[camly] failed', p.id, e))));
    this._trees(I.trees || {});
    this._signs(I.signs || []);
    // 5. registry / QA views
    const mk = (v) => {
      const gy = v.y ?? phys.ground(v.x, v.z, 1e9).y, eyeY = (v.fly ? v.y : gy) + EYE;
      const o = { x: v.x, z: v.z, yaw: yawFacing(v.x, v.z, v.look[0], v.look[2]), pitch: Math.atan2(v.look[1] - eyeY, Math.hypot(v.look[0] - v.x, v.look[2] - v.z)), label: v.name };
      if (v.y != null) o.y = v.y;
      if (v.fly) o.fly = true;
      return o;
    };
    const vc = (I.views.cam_ly || []).map(mk), vn = (I.views.ndq_31_villa || []).map(mk);
    landmarks.add({ id: 'cam_ly', name: 'Thác Cam Ly (76 Hoàng Văn Thụ)', x: -1802, z: 57, verified: true, source: 'OSM node 4097464935 + stream 481324315; park model = approximation (NOTES 22)', spawn: vc[0], views: vc });
    if (vn.length) landmarks.add({ id: 'ndq_31_villa', name: '31 Nguyễn Đình Quân villa (approximation)', x: I.villa31.front[0], z: I.villa31.front[1], verified: false, source: 'NOTES 22 §6A (photos 2025-26); frontage ±25 m', spawn: vn[0], views: vn });
    landmarks.prompts.push({ x: -1839, z: 86.4, r: 5, text: 'Thác Cam Ly — dry-season (Dec) flow, degraded olive/tan water (2026 reports). Pool/pond outlines inferred.' });
    landmarks.updaters.push(() => this._cullCity());
    return this;
  }

  async _load(P) {
    const gltf = await this.loader.loadAsync(DIR + P.glb + '?v=' + P.v);
    const lod = new THREE.LOD(); lod.name = 'camly:' + P.id; let tris = 0;
    for (const name of ['LOD0', 'LOD1']) {
      const node = gltf.scene.getObjectByName(name); if (!node) continue;
      node.traverse(o => {
        if (!o.isMesh) return;
        const mn = o.material.name, m = this.mats.get(mn);
        o.material.dispose(); o.material = m;
        const water = /^CL_(pool|pond|fall)/.test(mn);
        o.castShadow = !water && !/glass|lamp|fabric|steel|iron/.test(mn) && name === 'LOD0';
        o.receiveShadow = !/lamp|CL_fall/.test(mn);
        if (mn === 'CL_fall') o.renderOrder = 2;
        if (name === 'LOD0') tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      });
      node.removeFromParent(); node.position.set(0, 0, 0);
      lod.addLevel(node, name === 'LOD0' ? 0 : P.lod1_distance);
    }
    lod.position.set(...P.pivot); lod.updateMatrix(); lod.matrixAutoUpdate = false;
    lod.traverse(o => { if (o !== lod) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    lod.updateMatrixWorld(true);
    this.group.add(lod); this.parts.push({ id: P.id, object: lod, tris }); this.stats.tris[P.id] = tris;
  }

  _trees(T) {
    const veg = this.ctx.veg;
    // park trees join the shared vegetation bands (near/mid/far LODs, shadows) through veg.addTrees([[x, z, y, h], ...], kind)
    if (!veg || !veg.addTrees) { console.warn('[camLy] vegetation has no addTrees API: park trees skipped'); return; }
    // weeping willows by the pond: broadleaf crown, narrowed and tinted yellow-green (approximation of a willow)
    if (T.willow && T.willow.length) veg.addTrees(T.willow, 'willow');
    if (T.broadleaf && T.broadleaf.length) veg.addTrees(T.broadleaf, 'broadleaf');
    // Pinus kesiya stand on the Lăng Nguyễn Hữu Hào ridge behind the north side of NĐQ (where the land-cover grid has no forest)
    if (T.pine && T.pine.length) veg.addTrees(T.pine, 'pine');
  }

  _signs(list) {
    for (const S of list) {
      let m;
      if (S.sub) {
        const tex = canvasTex(512, Math.round(512 * S.h / S.w), (g, W, H) => {
          g.fillStyle = S.bg; g.fillRect(0, 0, W, H); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
          g.fillStyle = S.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = `bold ${H * 0.42}px "Segoe UI", Arial`; g.fillText(S.text, W / 2, H * 0.38);
          g.font = `bold ${H * 0.17}px "Segoe UI", Arial`; g.fillText(S.sub, W / 2, H * 0.76);
        });
        m = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
      } else m = textSign(S.text, { w: S.w, h: S.h, bg: S.bg, fg: S.fg, family: '"Times New Roman", serif' });
      m.position.set(S.x, S.y, S.z); m.rotation.y = S.yaw; m.name = 'camly:sign'; this.group.add(m);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6 }));
      back.position.copy(m.position); back.rotation.y = S.yaw + Math.PI; back.translateZ(0.01); this.group.add(back);
    }
  }

  // hide generic city triangles whose centroid lies inside a replaced footprint (until the lead rebuilds the city cells)
  _cullCity() {
    const city = this.ctx.buildings.city; if (!city) return;
    for (let ci = 0; ci < this.cull.length; ci++) {
      const C = this.cull[ci]; const cell = city.cells.get(C.key); const obj = cell && cell.obj;
      if (!obj || this.culled.get(ci) === obj) continue;
      this.culled.set(ci, obj); obj.updateMatrixWorld(true); let n = 0; const pad = 0.6, M = 25;
      obj.traverse(o => {
        if (!o.isMesh || !o.geometry.index) return;
        const pa = o.geometry.attributes.position; if (pa.isInterleavedBufferAttribute || pa.normalized) return;
        const pos = pa.array, idx = o.geometry.index.array, el = o.matrixWorld.elements; let changed = false;
        // perf 19/12: bounding sphere outside the footprint box (+pad): no triangle centroid can be inside, skip the scan (same result)
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        { const bs = o.geometry.boundingSphere, c = bs.center, r = bs.radius * Math.max(Math.hypot(el[0], el[1], el[2]), Math.hypot(el[4], el[5], el[6]), Math.hypot(el[8], el[9], el[10]));
          const cx = el[0] * c.x + el[4] * c.y + el[8] * c.z + el[12], cz = el[2] * c.x + el[6] * c.y + el[10] * c.z + el[14];
          if (cx + r < C.bb[0] - pad || cx - r > C.bb[2] + pad || cz + r < C.bb[1] - pad || cz - r > C.bb[3] + pad) return; }
        for (let t = 0; t < idx.length; t += 3) {
          const a = idx[t], b = idx[t + 1], d = idx[t + 2]; if (a === b && b === d) continue;
          const lx = (pos[a * 3] + pos[b * 3] + pos[d * 3]) / 3, ly = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[d * 3 + 1]) / 3, lz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[d * 3 + 2]) / 3;
          const wx = el[0] * lx + el[4] * ly + el[8] * lz + el[12], wz = el[2] * lx + el[6] * ly + el[10] * lz + el[14];
          if (wx < C.bb[0] - pad || wx > C.bb[2] + pad || wz < C.bb[1] - pad || wz > C.bb[3] + pad) continue;
          if (pip(wx, wz, C.xs) || edgeDist(wx, wz, C.xs) < pad) { idx[t + 1] = a; idx[t + 2] = a; changed = true; n++; }
        }
        if (changed) o.geometry.index.needsUpdate = true;
      });
      this.stats.culledTris += n;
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

export async function initCamLy(ctx) {
  const c = await new CamLy(ctx).init();
  ctx.landmarks.camly = c;   // QA.landmarks.camly
  return c;
}
