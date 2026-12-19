import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldVaryings } from '../rendering/glsl.js';
import { MOBILE } from '../core/device.js';

// Streams the Blender-modelled city buildings (blender/scripts/build_city.py) per 250 m cell:
//   LOD0 (full detail, centre only) < 300 m, LOD1 (openings/reveals/glass/balconies/roofs) < 1100 m, LOD2 beyond.
// Geometry, UVs and per-building colours come from Blender; materials are swapped here by name (CB_*) for
// shared PBR materials (textures in public/models/kit/tex, themselves Blender-baked). No facade images.

const DIR = 'public/models/city/';
// GitHub Pages (20/12/2026): a Pages site is capped at 1 GB, so the full-detail L0 cells (571 MB) are served from a second
// repo, dalat-open-world-l0 (Pages sends Access-Control-Allow-Origin: *). Locally they stay in DIR.
const L0_DIR = /\.github\.io$/.test(location.hostname) ? 'https://khanglecv-ship-it.github.io/dalat-open-world-l0/' : DIR;
const TEX = 'public/models/kit/tex/';
// kit.json "textures" = real size (m) of one texture tile, "textures_tint" = per-set albedo multiplier (CC0 install 2026-12-15)
const KIT_JSON = 'public/models/kit/kit.json';
// build_city.py TILE: every textured city material is UV-mapped at 1 UV unit = 2.0 m (baked in the GLBs; no rebuild needed)
const CITY_UV_TILE = 2.0;
const L0 = 300, L1 = MOBILE ? 500 : 1100, HYST = 40;   // phone: L1 (~300 k vertices per cell after merge) only within 500 m
// INFERRED tube-house lots (blender/scripts/gen_infill.py, user-approved 2026-12-14) live in '..._inf_<mat>' meshes;
// ?infill=0 hides them (and buildings.js then skips their colliders)
export const INFILL = !/[?&]infill=0/.test(location.search);   // L0 300 (was 380): ~5 full-detail cells instead of ~9 once the core infill made them heavier

// perf 20/12: staged GPU upload. A new cell's geometry was uploaded to the GPU in the first frame that drew it (a full-detail
// cell is ~2 M vertices: 70-100 ms frames when a cell appeared). Each mesh is now uploaded on its own, by drawing it once
// into a 1x1 target, at most UP_BUDGET ms per frame; the cell is added to the scene only when all of it is on the GPU (the
// previous LOD stays visible meanwhile, so nothing pops or goes missing). ?stage=0 = old behaviour.
const UP_BUDGET = 3, STAGE = !/[?&]stage=0/.test(location.search);
let upR = null, upScene = null, upCam = null, upRT = null, upProxy = null; const upQ = [];
export function setCityRenderer(r) { upR = r; }
function sliced(gen) {   // run a generator a few ms per frame (pumpSliced, from update); ?stage=0: at once
  if (!STAGE) { while (!gen.next().done); return Promise.resolve(); }
  return new Promise(res => upQ.push({ gen, res }));
}
function* uploadGen(root) {
  if (!upR) return;
  const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  if (!upScene) { upScene = new THREE.Scene(); upCam = new THREE.OrthographicCamera(); upRT = new THREE.WebGLRenderTarget(1, 1);
    upProxy = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial()); upProxy.frustumCulled = false; upScene.add(upProxy); }
  for (const o of meshes) {
    const prev = upR.getRenderTarget(); upR.setRenderTarget(upRT);
    upProxy.geometry = o.geometry; upR.render(upScene, upCam); upProxy.geometry = null; upR.setRenderTarget(prev);   // drawing it uploads every attribute + the index
    if (MOBILE) for (const n of ['normal', 'color', 'uv']) { const a = o.geometry.attributes[n]; if (a && !a.isInterleavedBufferAttribute) a.array = new a.array.constructor(0); }   // phone: drop the RAM copy once on the GPU (position + index stay: bounds, landmark culling)
    yield;
  }
}
function pumpSliced() {
  const t0 = performance.now();
  while (upQ.length && performance.now() - t0 < UP_BUDGET) { const j = upQ[0]; if (j.gen.next().done) { upQ.shift(); j.res(); } }
}

const TL = new THREE.TextureLoader(); const texCache = new Map();
function tex(f, srgb) {
  const k = f + srgb; if (texCache.has(k)) return texCache.get(k);
  const t = TL.load(TEX + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(k, t); return t;
}

// Texture tile scale for the city UVs (metres / CITY_UV_TILE). v is negated: the glTF export flips v (v = 1 - y/2), so with
// TextureLoader's flipY the images ran upside down on walls/roof slopes; -v makes them upright. The normal map's tangent frame is
// built from the transformed UV derivatives, so OpenGL (+Y) normal maps stay correct (checked with a constant green+ map).
function texScale(file, sizes) {
  const r = sizes && sizes[file] ? CITY_UV_TILE / sizes[file] : 1;
  for (const [f, s] of [[file + '_albedo.jpg', true], [file + '_normal.png', false], [file + '_orm.jpg', false]]) tex(f, s).repeat.set(r, -r);
  return r;
}

// Every city material: vertex colour multiplies rgb only; vertex alpha = "lit at night" flag (rooms, glass, signs).
// vlum: only the vertex colour's luminance is used (brick: the texture carries the brick red, the mortar stays grey).
function patch(m, env, { emissive = 0, wet = 1, weather = false, vlum = false } = {}) {
  m.vertexColors = true; m.userData.vlum = vlum; m.userData.emissiveK = emissive;   // main 19/12: far-merge keeps the lit-window alpha only for emissive materials
  const vc = vlum ? 'vec3(dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722)))' : 'vColor.rgb';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = env.uWet; sh.uniforms.uNight = env.uNight;
    if (weather || emissive) worldVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet; uniform float uNight; float gLit = 0.0;' + (weather ? '' : ''))
      .replace('#include <color_fragment>', `
        #if defined( USE_COLOR_ALPHA )
          diffuseColor.rgb *= ${vc}; gLit = vColor.a;
        #elif defined( USE_COLOR )
          diffuseColor.rgb *= ${vc};
        #endif
        ${weather ? `{ // rain streaks + grime on render (world-space, no images)
          float st = smoothstep(0.55, 0.9, vnoise(vec2((vWPos.x + vWPos.z) * 2.3, vWPos.y * 0.22)));
          float gr = fbm3(vec2(vWPos.x + vWPos.z, vWPos.y) * 0.35);
          diffuseColor.rgb *= (0.9 + 0.16 * gr) * (1.0 - 0.14 * st);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.84, 0.66), smoothstep(0.68, 0.92, fbm3(vec2(vWPos.x - vWPos.z, vWPos.y) * 0.5)) * 0.3);
        }` : ''}
        diffuseColor.rgb *= 1.0 - 0.3 * uWet * ${wet.toFixed(2)};`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * 0.4, uWet * ${wet.toFixed(2)});`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive ? `{ // per-window variety: colour temperature (2700K warm / 4000K / 6000K LED tube) and dimmer level, hashed per ~2.4 m cell
          vec3 wc = floor(vWPos / 2.4); float h1 = fract(sin(dot(wc, vec3(12.99, 78.23, 37.71))) * 43758.5); float h2 = fract(h1 * 17.31 + 0.13);
          vec3 lc = h1 < 0.55 ? vec3(1.0,0.70,0.40) : (h1 < 0.82 ? vec3(1.0,0.86,0.68) : vec3(0.82,0.9,1.0));
          totalEmissiveRadiance += gLit * uNight * ${emissive.toFixed(2)} * (0.45 + 0.9 * h2) * mix(lc, diffuseColor.rgb, 0.3); }` : ''}`);
  };
  m.customProgramCacheKey = () => 'city' + m.name;
  return m;
}
function pbr(name, file, env, o = {}, kit = null) {
  const orm = tex(file + '_orm.jpg', false);
  const m = new THREE.MeshStandardMaterial({ map: tex(file + '_albedo.jpg', true), normalMap: tex(file + '_normal.png', false), roughnessMap: orm, aoMap: orm,
    metalnessMap: o.metal ? orm : null, roughness: 1, metalness: o.metal ? 1 : 0 });
  texScale(file, kit && kit.textures);
  const tint = kit && kit.textures_tint && kit.textures_tint[file]; if (tint) m.color.fromArray(tint);
  m.name = name; return patch(m, env, o);
}
function plain(name, env, p, o = {}) { const m = new THREE.MeshStandardMaterial(p); m.name = name; return patch(m, env, o); }

function makeMaterials(env, kit) {
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c0f11, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.5 });
  glass.blending = THREE.CustomBlending; glass.blendSrc = THREE.OneFactor; glass.blendDst = THREE.OneMinusSrcAlphaFactor;
  glass.name = 'CB_glass';
  glass.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '').replace('#include <opaque_fragment>', `
      float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), -normal), 0.0, 1.0), 5.0);
      gl_FragColor = vec4(outgoingLight, mix(0.16, 0.9, fres));`);
  };
  const M = {
    CB_plaster: pbr('CB_plaster', 'stucco', env, { weather: true }, kit), CB_concrete: pbr('CB_concrete', 'concrete', env, {}, kit), CB_stone: pbr('CB_stone', 'stone', env, {}, kit),
    CB_brick: pbr('CB_brick', 'brick', env, { vlum: true }, kit), CB_tile: pbr('CB_tile', 'roof_tile', env, {}, kit), CB_metal: pbr('CB_metal', 'roof_metal', env, { metal: true }, kit),
    CB_shutter: pbr('CB_shutter', 'shutter', env, { metal: true }, kit),
    CB_paint: plain('CB_paint', env, { roughness: 0.55 }), CB_wood: plain('CB_wood', env, { roughness: 0.7 }),
    CB_iron: plain('CB_iron', env, { roughness: 0.5, metalness: 0.6 }), CB_steel: plain('CB_steel', env, { roughness: 0.28, metalness: 1 }),
    CB_plastic: plain('CB_plastic', env, { roughness: 0.45 }), CB_fabric: plain('CB_fabric', env, { roughness: 0.92, side: THREE.DoubleSide }),
    CB_sign: plain('CB_sign', env, { roughness: 0.5 }), CB_letters: plain('CB_letters', env, { roughness: 0.45, emissive: 0x000000 }, { emissive: 0.8 }),
    CB_film: plain('CB_film', env, { roughness: 0.55, side: THREE.DoubleSide }), CB_soffit: plain('CB_soffit', env, { roughness: 0.9 }),
    CB_interior: plain('CB_interior', env, { roughness: 0.85, envMapIntensity: 0.3 }, { emissive: 1.4, wet: 0 }),
    CB_lamp: plain('CB_lamp', env, { color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 1.2 }, { wet: 0 }),
    CB_glass_op: plain('CB_glass_op', env, { color: 0x0b0d0f, roughness: 0.06, envMapIntensity: 1.4 }, { emissive: 1.2, wet: 0 }),
    CB_glass: glass,
  };
  // vertex colours carry the paint, so lift the albedos to paint value. These factors were set for the old procedural set; the
  // kit.json tint (CC0 mean -> old procedural mean, per channel) is already in .color, so the zoned palette keeps its value and hue.
  M.CB_plaster.color.multiplyScalar(1.35); M.CB_concrete.color.multiplyScalar(1.2); M.CB_stone.color.multiplyScalar(1.1);
  // far cells (LOD1/LOD2): every opaque part merged into one vertex-colour material, 1-2 draw calls per cell instead of ~9-15
  // (the texture's mean colour is baked into the vertex colour; windows keep their night glow via the alpha flag)
  M.CB_far = plain('CB_far', env, { roughness: 0.8 }, { emissive: 1.2 });
  return M;
}

export class CityModels {
  constructor(scene, env) {
    this.scene = scene; this.env = env; this.group = new THREE.Group(); this.group.name = 'city'; scene.add(this.group);
    const draco = new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/');
    this.loader = new GLTFLoader(); this.loader.setDRACOLoader(draco);
    this.cells = new Map(); this.busy = 0; this.stats = { lod0: 0, lod1: 0, lod2: 0, tris: 0 };
  }
  async init() {
    const [r, kit] = await Promise.all([fetch(DIR + 'index.json'), fetch(KIT_JSON).then(x => x.ok ? x.json() : null).catch(() => null)]);
    if (!r.ok) throw new Error('city index missing');
    if (!kit) console.warn('[city] kit.json missing: textures at UV scale 1, no tint');
    this.index = await r.json(); this.size = this.index.size; this.mats = makeMaterials(this.env, kit);
    return this;
  }
  _want(key, d) {
    const have = this.index.cells[key]; if (!have) return -1;
    const cur = this.cells.get(key)?.lod;
    const h = (l, lim) => cur === l ? lim + HYST : lim;
    let lod = d < h(0, L0) ? 0 : d < h(1, L1) ? 1 : 2;
    if (MOBILE && lod === 0) lod = 1;   // phone: no full-detail cells (memory)
    while (lod < 2 && !have.includes(lod)) lod++;
    return have.includes(lod) ? lod : -1;
  }
  update(cam, radius, unload) {
    if (!this.index) return;
    pumpSliced();
    const todo = [];
    for (const key in this.index.cells) {
      const [i, j] = key.split('_').map(Number);
      const d = Math.hypot((i + 0.5) * this.size - cam.x, (j + 0.5) * this.size - cam.z);
      const c = this.cells.get(key);
      if (d > unload) { if (c) this._drop(key); continue; }
      if (d > radius && !c) continue;
      const lod = this._want(key, d);
      if (lod >= 0 && (!c || (c.lod !== lod && c.loading !== lod))) todo.push([lod === 0 ? d - 400 : d, key, lod]);
    }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [, key, lod] of todo) { if (this.busy >= (MOBILE ? 2 : 4)) break; this._load(key, lod); }
  }
  async _load(key, lod) {
    let c = this.cells.get(key); if (!c) this.cells.set(key, c = { lod: -1, obj: null, loading: -1 });
    c.loading = lod; this.busy++;
    try {
      const g = await this.loader.loadAsync(`${lod === 0 ? L0_DIR : DIR}c_${key}_l${lod}.glb`);
      if (c.loading !== lod || this.cells.get(key) !== c) { dispose(g.scene); return; }
      if (!INFILL) { const inf = []; g.scene.traverse(o => { if (o.isMesh && /_inf_/.test(o.name)) inf.push(o); }); for (const o of inf) { o.parent.remove(o); o.geometry.dispose(); } }
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        if (/_inf_/.test(o.name)) o.userData.inferred = true;
        const m = this.mats[o.material.name]; if (m) { o.material.dispose(); o.material = m; }
        const glass = /glass|lamp/.test(o.material.name);
        // only the structural shells cast sun shadows: railings, pots, frames, letters and interiors were ~60% of the
        // LOD0 triangles and add little to the shadow shapes (measured: shadow pass ~5 ms at street level)
        o.castShadow = !glass && /plaster|concrete|tile|metal|film|brick|stone|slate|fabric|wood/.test(o.material.name) && (lod < 2 || !/wood|fabric/.test(o.material.name));
        o.receiveShadow = !/interior|letters|lamp/.test(o.material.name);
        o.matrixAutoUpdate = false; o.updateMatrix();
        this.stats.tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      });
      if (lod >= 1) { await sliced(this._mergeFarGen(g.scene)); if (c.loading !== lod || this.cells.get(key) !== c) { dispose(g.scene); return; } }
      g.scene.name = `city:${key}:L${lod}`; g.scene.updateMatrixWorld(true);
      await sliced(uploadGen(g.scene));
      if (c.loading !== lod || this.cells.get(key) !== c) { dispose(g.scene); return; }
      this.group.add(g.scene);
      if (c.obj) { this._count(c.obj, -1); dispose(c.obj); this.group.remove(c.obj); this.stats['lod' + c.lod]--; }
      c.obj = g.scene; c.lod = lod; this.stats['lod' + lod]++;
    } catch (e) { console.warn('[city] load failed', key, lod, e); this.index.cells[key] = this.index.cells[key].filter(l => l !== lod); }
    finally { if (c.loading === lod) c.loading = -1; this.busy--; }
  }
  // mean albedo colour of a material = linear texture mean x material colour (tint + lift), baked into the far vertex colours.
  // Fix 2026-12-15: the cached path used to return the raw texture mean without m.color, so every far cell after the first
  // missed the 1.35/1.2/1.1 lift (L0/L1 seam) — and with the CC0 tints would have shown the raw CC0 hue (orange far tile roofs).
  _texMean(m) {
    const c = m.color;
    if (m._mean) return [m._mean[0] * c.r, m._mean[1] * c.g, m._mean[2] * c.b];
    let mean = [1, 1, 1];
    const img = m.map && m.map.image;
    if (img && img.width) {
      // linear mean of the albedo: halve 2:1 (each step an exact 2x2 box) down to <= 128 px, then linearise every pixel
      // (a single 1024 -> 16 px drawImage point-samples ~1k texels: 20-35 % off in G/B on patterned sets such as brick)
      let src = img, w = img.width, h = img.height, cx = null;
      do {
        w = w > 128 ? w >> 1 : w; h = h > 128 ? h >> 1 : h;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(src, 0, 0, w, h); src = cv;
      } while (w > 128 || h > 128);
      const d = cx.getImageData(0, 0, w, h).data; const a = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) { const v = d[i + k] / 255; a[k] += v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
      mean = a.map(v => v / (w * h)); m._mean = mean;   // cached only once the image is really there
    } else if (m.map) mean = [0.5, 0.5, 0.5];
    return [mean[0] * c.r, mean[1] * c.g, mean[2] * c.b];
  }
  // far cells: every opaque mesh -> one CB_far mesh per shadow flag (vertex colour = texture mean x vertex colour).
  // perf 20/12: was clone + applyMatrix4 + mergeGeometries in one go on the main thread (up to 85 ms per cell, ~570 cells
  // per long flight = the remaining 70-170 ms frames). Now a generator that writes straight into the merged arrays and
  // yields every ~16 k vertices; the same transforms are applied (position: matrix, normal: normal matrix + normalize),
  // so the result is the same mesh. The cell is shown only once it is done (the previous LOD stays meanwhile).
  *_mergeFarGen(root) {
    root.updateMatrixWorld(true);
    const parts = [];
    root.traverse(o => { if (o.isMesh && !/glass|lamp/.test(o.material.name) && !o.material.transparent) parts.push(o); });
    if (parts.length < 2) return;
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3();
    for (const shadow of [true, false]) {
      const ps = parts.filter(o => o.castShadow === shadow); if (!ps.length) continue;
      let nv = 0, ni = 0; for (const o of ps) { const c = o.geometry.attributes.position.count; nv += c; ni += o.geometry.index ? o.geometry.index.count : c; }
      const P = new Float32Array(nv * 3), NN = MOBILE ? new Int8Array(nv * 3) : new Float32Array(nv * 3), C = MOBILE ? new Uint16Array(nv * 4) : new Float32Array(nv * 4), I = new Uint32Array(ni);
      const nq = MOBILE ? 127 : 1, H = MOBILE ? THREE.DataUtils.toHalfFloat : (x) => x;   // phone: normals int8, colours half float (40 -> 23 bytes per vertex)
      let vo = 0, io = 0, step = 0;
      for (const o of ps) {
        const src = o.geometry, pa = src.attributes.position, na = src.attributes.normal, ca = src.attributes.color, n = pa.count;
        const k = this._texMean(o.material), vl = o.material.userData.vlum, emis = ca && ca.itemSize === 4 && (o.material.userData.emissiveK || 0) > 0;
        M.copy(o.matrixWorld).premultiply(inv); N.getNormalMatrix(M); const e = M.elements, m = N.elements;
        const cf = ca && ca.normalized && !ca.isInterleavedBufferAttribute ? (ca.array instanceof Uint16Array ? 1 / 65535 : ca.array instanceof Uint8Array ? 1 / 255 : 1) : 1;
        const flat = ca && !ca.isInterleavedBufferAttribute && (!ca.normalized || cf !== 1), cs = ca ? ca.itemSize : 0, carr = ca && ca.array;
        for (let i = 0; i < n; i++) {
          const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), w = e[3] * x + e[7] * y + e[11] * z + e[15] || 1, j = (vo + i) * 3;
          P[j] = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w; P[j + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w; P[j + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w;
          if (na) { const a = na.getX(i), b = na.getY(i), c = na.getZ(i);
            let u = m[0] * a + m[3] * b + m[6] * c, v = m[1] * a + m[4] * b + m[7] * c, t = m[2] * a + m[5] * b + m[8] * c; const l = Math.sqrt(u * u + v * v + t * t) || 1;
            if (MOBILE) { NN[j] = Math.round(u / l * nq); NN[j + 1] = Math.round(v / l * nq); NN[j + 2] = Math.round(t / l * nq); }
            else { NN[j] = u / l; NN[j + 1] = v / l; NN[j + 2] = t / l; } }
          let r = 1, g = 1, b = 1, al = 0;
          if (ca) { if (flat) { const q = i * cs; r = carr[q] * cf; g = carr[q + 1] * cf; b = carr[q + 2] * cf; if (emis) al = carr[q + 3] * cf; }
                    else { r = ca.getX(i); g = ca.getY(i); b = ca.getZ(i); if (emis) al = ca.getW(i); } }
          if (vl) r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b;   // same as the near shader (patch vlum)
          // main 19/12: vColor.a = lit window only on emissive materials (walls carry a=1 too; CB_far would light whole facades)
          const q = (vo + i) * 4; C[q] = H(r * k[0]); C[q + 1] = H(g * k[1]); C[q + 2] = H(b * k[2]); C[q + 3] = H(al);
          if (++step % 16384 === 0) yield;
        }
        if (src.index) { const ix = src.index.array, c = src.index.count; for (let t = 0; t < c; t++) I[io + t] = ix[t] + vo; io += c; }
        else { for (let t = 0; t < n; t++) I[io + t] = vo + t; io += n; }
        vo += n; yield;
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(NN, 3, MOBILE));
      mg.setAttribute('color', MOBILE ? new THREE.Float16BufferAttribute(C, 4) : new THREE.BufferAttribute(C, 4)); mg.setIndex(new THREE.BufferAttribute(I, 1));
      const mesh = new THREE.Mesh(mg, this.mats.CB_far); mesh.name = 'far' + (shadow ? ':shadow' : '');
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      root.add(mesh);
    }
    for (const o of parts) { o.parent.remove(o); o.geometry.dispose(); }
  }
  _count(obj, s) { obj.traverse(o => { if (o.isMesh) this.stats.tris += s * (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3); }); }
  _drop(key) {
    const c = this.cells.get(key); if (!c) return;
    if (c.obj) { this._count(c.obj, -1); dispose(c.obj); this.group.remove(c.obj); this.stats['lod' + c.lod]--; }
    this.cells.delete(key);
  }
}
function dispose(root) { root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
