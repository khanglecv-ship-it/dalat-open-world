import * as THREE from 'three';
import { worldVaryings } from '../rendering/glsl.js';
import { CityModels } from './cityModels.js';
import { MOBILE } from '../core/device.js';

// Buildings: OSM + Microsoft ML footprints (public/assets/geo/bld/*), streamed per 250 m cell.
// Every footprint keeps its real position/shape; heights and styles are INFERRED unless OSM gives them
// (record field e=1 means estimated). Hillside rule: ground floor sits at the highest terrain point of the
// footprint, the downhill side exposes a plinth/lower storey (typical Da Lat cut-and-fill houses).

const PASTEL = [[0.93, 0.89, 0.78], [0.96, 0.92, 0.80], [0.90, 0.86, 0.72], [0.86, 0.90, 0.88], [0.95, 0.88, 0.78], [0.82, 0.86, 0.90],
  [0.97, 0.95, 0.90], [0.93, 0.82, 0.70], [0.88, 0.80, 0.68], [0.80, 0.84, 0.76], [0.95, 0.85, 0.83], [0.76, 0.74, 0.70], [0.98, 0.83, 0.55], [0.72, 0.80, 0.84]];
const ROOF = { tile: [[0.55, 0.24, 0.15], [0.48, 0.20, 0.13], [0.42, 0.24, 0.18]], metal: [[0.20, 0.33, 0.50], [0.55, 0.18, 0.14], [0.22, 0.38, 0.30], [0.35, 0.36, 0.38], [0.62, 0.30, 0.18]], slate: [[0.22, 0.23, 0.25], [0.30, 0.30, 0.31]] };

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }

export function makeFacadeMaterial(env) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = env.uWet; sh.uniforms.uNight = env.uNight;
    worldVaryings(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFac;\nattribute vec2 aWall;\nvarying vec4 vFac;\nvarying vec2 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFac = aFac; vWall = aWall;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFac;\nvarying vec2 vWall;\nuniform float uWet; uniform float uNight;\nfloat gWin; float gGlass;')
      .replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      // vFac: x = u along this wall (m), y = height above ground floor (m), z = style (0 tube,1 villa,2 house,3 greenhouse,4 roof,5 plinth), w = seed
      // vWall: x = wall length, y = floors
      float u = vFac.x, v = vFac.y, style = floor(vFac.z+0.5), seed = vFac.w, wl = vWall.x, floors = vWall.y;
      vec2 wp = vWPos.xz + vWPos.y;
      float n1 = fbm(vec2(u*0.7, v*0.7) + seed*31.0), n2 = vnoise(vec2(u, v)*6.0 + seed*7.0);
      vec3 base = diffuseColor.rgb;
      // weathering: rain streaks below sills, damp at foot, grime
      float streak = smoothstep(0.55, 0.9, vnoise(vec2(u*3.1, v*0.25 + seed))) * 0.18;
      float damp = (1.0 - smoothstep(0.0, 1.4, v + 0.6)) * 0.35;
      vec3 col = base * (0.86 + 0.16*n1) * (1.0 - streak - damp*0.6);
      col = mix(col, col*vec3(0.75,0.82,0.62), smoothstep(0.7,0.95,fbm3(vec2(u,v)*0.5+seed))*0.35); // moss/algae tint
      gGlass = 0.0; gWin = 0.0;
      if (style < 2.5 && v > -0.2 && wl > 2.2) {
        float fh = 3.3;
        float fl = floor(v / fh); float fy = v - fl*fh;
        float bay = mix(2.6, 3.8, fract(seed*13.7));
        float nb = max(1.0, floor(wl / bay)); float bw = wl / nb;
        float bx = mod(u, bw) - bw*0.5;
        float ww = min(bw*0.62, style > 0.5 ? 1.2 : 1.8);
        float wh = style > 0.5 ? 1.45 : 1.6;
        float y0 = 0.95;
        bool shop = style < 0.5 && fl < 0.5 && fract(seed*7.3) < 0.75;
        if (fl < floors - 0.01) {
          float inX = 1.0 - smoothstep(ww*0.5-0.02, ww*0.5, abs(bx));
          float inY = smoothstep(y0, y0+0.02, fy) * (1.0 - smoothstep(y0+wh-0.02, y0+wh, fy));
          if (shop) { inX = 1.0 - smoothstep(bw*0.5-0.35, bw*0.5-0.3, abs(bx)); inY = smoothstep(0.05,0.07,fy) * (1.0 - smoothstep(2.75, 2.8, fy)); }
          float frame = inX*inY;
          float inner = (1.0 - smoothstep(ww*0.5-0.1, ww*0.5-0.08, abs(bx))) * smoothstep(y0+0.08, y0+0.1, fy) * (1.0 - smoothstep(y0+wh-0.1, y0+wh-0.08, fy));
          if (shop) inner = frame;
          // sill + lintel shadow band
          float sill = (1.0 - smoothstep(0.0, 0.06, abs(fy - y0 + 0.04))) * (1.0 - smoothstep(ww*0.5+0.05, ww*0.5+0.1, abs(bx)));
          col *= 1.0 - 0.25*sill;
          // slab line between floors
          col *= 1.0 - 0.12*(1.0 - smoothstep(0.0, 0.12, abs(fy - fh + 0.05)));
          vec3 frameCol = style > 0.5 ? vec3(0.32,0.22,0.14) : vec3(0.75,0.76,0.74);
          if (fract(seed*3.3) > 0.6) frameCol = vec3(0.12,0.24,0.20); // green-painted shutters
          col = mix(col, frameCol, frame*(1.0-inner));
          if (inner > 0.5) {
            float mull = 1.0 - smoothstep(0.02, 0.035, abs(bx));
            float lit = step(0.55, h21(vec2(fl, floor(u/bw)) + seed)) * uNight;
            vec3 glass = mix(vec3(0.05,0.07,0.08), vec3(0.16,0.19,0.21), n2);
            if (shop) {
              float sh2 = step(0.5, fract(seed*11.0));
              glass = sh2 > 0.5 ? mix(vec3(0.34,0.36,0.37), vec3(0.42,0.44,0.45), step(0.5, fract(fy*10.0))) : vec3(0.08,0.07,0.06);
              lit = (1.0 - sh2) * (0.06 + 0.94*uNight);
            }
            col = mix(glass, frameCol, mull*(shop?0.0:1.0));
            gGlass = shop ? 0.4 : 1.0 - mull;
            gWin = lit;
          }
        }
      }
      if (style > 3.5 && style < 4.5) { // pitched roof: tiles / corrugated sheet
        float rib = fract(u * (fract(seed*5.0) > 0.5 ? 1.0/0.25 : 1.0/0.18));
        float course = fract(v / 0.32);
        // fade sub-pixel ribs/courses to their average (prevents moiré rings on big distant roofs)
        float ribF = 1.0 - smoothstep(0.25, 0.6, fwidth(u) * (fract(seed*5.0) > 0.5 ? 4.0 : 5.6));
        float crsF = 1.0 - smoothstep(0.25, 0.6, fwidth(v) / 0.32);
        float ribT = mix(0.92, 0.8 + 0.25*smoothstep(0.0, 0.5, rib)*smoothstep(1.0, 0.5, rib), ribF);
        float crsT = mix(0.97, 0.85 + 0.15*smoothstep(0.0,0.2,course), crsF);
        col = base * ribT * crsT * (0.85+0.25*n1);
        col = mix(col, vec3(0.16,0.17,0.12), smoothstep(0.6,0.9,fbm3(vec2(u,v)*0.4+seed))*0.4);
      }
      if (style > 5.5) { // flat concrete roof: waterproofing patches, ponding stains, moss in corners
        vec2 rp = vec2(u, v);
        col = base * (0.82 + 0.22*fbm(rp*0.35 + seed*9.0));
        col *= 1.0 - 0.12*smoothstep(0.6, 0.85, fbm3(rp*0.45 + seed));
        col = mix(col, vec3(0.24,0.24,0.23), smoothstep(0.86, 0.88, vnoise(rp*0.6 + seed*3.0))*0.35);
        col = mix(col, col*vec3(0.7,0.8,0.55), smoothstep(0.7,0.9,fbm3(rp*0.6+seed))*0.4);
      } else if (style > 4.5) { col = mix(vec3(0.42,0.40,0.37), vec3(0.52,0.50,0.46), n1) * (1.0 - damp*0.5); // stone/concrete plinth
        col *= 1.0 - 0.2*(1.0-smoothstep(0.0,0.03,abs(fract(u/0.6)-0.5)*fract(v/0.3)));
      }
      if (style > 2.5 && style < 3.5) { // greenhouse film
        col = mix(vec3(0.80,0.82,0.80), vec3(0.92,0.93,0.92), n1);
        col *= 0.9 + 0.1*step(0.5, fract(u/2.0));
      }
      col *= 1.0 - 0.35*uWet*(1.0-gGlass);
      diffuseColor.rgb = col;
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.08, gGlass);\nroughnessFactor = mix(roughnessFactor, 0.35, uWet*0.6);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gWin * vec3(1.0,0.72,0.42) * 1.1;');
  };
  return mat;
}

function signedArea(xs) { let a = 0; for (let i = 0, n = xs.length / 2; i < n; i++) { const j = (i + 1) % n; a += xs[i * 2] * xs[j * 2 + 1] - xs[j * 2] * xs[i * 2 + 1]; } return a / 2; }

// minimum-area oriented rectangle using edge directions
function obb(xs) {
  const n = xs.length / 2; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let dx = xs[j * 2] - xs[i * 2], dz = xs[j * 2 + 1] - xs[i * 2 + 1]; const l = Math.hypot(dx, dz); if (l < 0.5) continue; dx /= l; dz /= l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < n; k++) { const x = xs[k * 2], z = xs[k * 2 + 1], a = x * dx + z * dz, b = -x * dz + z * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, dx, dz, a0, a1, b0, b1 };
  }
  return best;
}

export class Buildings {
  constructor(hf, scene, env, roads) {
    this.hf = hf; this.scene = scene; this.env = env; this.roads = roads; this.mat = makeFacadeMaterial(env); this.city = null;
    this.group = new THREE.Group(); this.group.name = 'buildings'; scene.add(this.group);
    this.cells = new Map(); this.loading = new Set(); this.index = null;
    this.exclude = []; // {x,z} points: footprints containing them are replaced by landmark models
    this.excludeIds = new Set();
    this.override = new Map(); // id -> {style, roof, levels, color} (landmark-specific style hints)
    this.colHash = new Map(); this.CH = 20;
    this.radius = MOBILE ? 1800 : 2500; this.unload = MOBILE ? 2300 : 3100;   // phone: 1.8 km (memory)
    // was 3200/3900: reduced after perf measurement (draw calls)
    this.records = new Map(); // id -> record (for landmarks)
    this.stats = { loaded: 0, buildings: 0 };
  }
  async init(base = 'public/assets/geo/bld/') {
    this.base = base; this.index = await (await fetch(base + 'index.json')).json();
    // inferred tube-house lots (flagged 'inf', see GEO_ACCURACY.md): footprints for collision / dressing / vegetation
    this.infill = {};
    if (!/[?&]infill=0/.test(location.search)) { try { this.infill = (await (await fetch('public/assets/geo/infill.json')).json()).cells || {}; } catch (e) { console.warn('[buildings] no infill', e); } }
    // Blender-modelled buildings (blender/scripts/build_city.py). The JSON footprints stay loaded for collision,
    // hero-block hand-off and landmark lookups; the old in-browser extrusion is only a fallback if the GLBs are missing.
    // footprints that build_city.py clipped off the carriageway (MS ML offsets): same outlines for colliders/dressing
    this.roadTrim = {};
    if (!/[?&]city=0/.test(location.search)) { try { const r = await fetch('public/models/city/road_trim.json'); if (r.ok) this.roadTrim = (await r.json()).cells || {}; } catch (e) { console.warn('[buildings] no road_trim', e); } }
    if (!/[?&]city=0/.test(location.search)) { try { this.city = await new CityModels(this.scene, this.env).init(); } catch (e) { console.warn('[buildings] city models unavailable, using extrusion fallback', e); this.city = null; } }
    this.size = this.index.size;
    return this;
  }
  update(cam) {
    if (!this.index) return;
    const todo = [];
    for (const [i, j] of this.index.cells) {
      const key = i + '_' + j, d = Math.hypot((i + 0.5) * this.size - cam.x, (j + 0.5) * this.size - cam.z);
      if (d < this.radius && !this.cells.has(key) && !this.loading.has(key)) todo.push([d, key]);
      else if (d > this.unload && this.cells.has(key)) this._unload(key);
    }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [, key] of todo.slice(0, 3 - this.loading.size)) this._load(key);
    if (this.city) this.city.update(cam, this.radius, this.unload);
  }
  async _load(key) {
    this.loading.add(key);
    try {
      const rq = await fetch(this.base + 'c_' + key + '.json');
      let list = (rq.ok ? await rq.json() : []).concat(this.infill[key] || []);
      const tr = this.roadTrim && this.roadTrim[key];
      if (tr) list = list.filter(b => {
        const p = b.p, k = Math.floor(p[0] * 100 + 0.5) + ',' + Math.floor(p[1] * 100 + 0.5) + ',' + (p.length >> 1);
        if (!(k in tr)) return true; const t = tr[k]; if (!t) return false;
        b.p = t.p; b.b = t.b; b.g = t.g; b.rt = 1; return true;
      });
      const mesh = this._buildCell(list, key);
      this.cells.set(key, { mesh, list });
      if (mesh) this.group.add(mesh);
      this.stats.loaded++; this.stats.buildings += list.length;
    } finally { this.loading.delete(key); }
  }
  _unload(key) {
    const c = this.cells.get(key); if (!c) return;
    if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); }
    for (const b of c.list) if (b._hk) for (const k of b._hk) { const a = this.colHash.get(k); if (a) { const i = a.indexOf(b); if (i >= 0) a.splice(i, 1); } }
    this.cells.delete(key); this.stats.loaded--; this.stats.buildings -= c.list.length;
  }
  _excluded(b) {
    if (b.id && this.excludeIds.has(b.id)) return true;
    for (const e of this.exclude) if (Math.abs(e.x - b.p[0]) < 120 && pip(e.x, e.z, b.p)) return true;
    return false;
  }
  _style(b, area, cx, cz) {
    const ov = b.id && this.override.get(b.id); if (ov && ov.style !== undefined) return ov.style;
    if (b.inf) return 0;   // inferred lots are modelled as tube houses with shopfronts (build_city.style_of)
    const r = hash((b.id || Math.floor(cx * 13 + cz * 7)) | 0);
    const cov = this.hf.coverAt(cx, cz);
    const dist = Math.hypot(cx, cz);
    if (b.t === 'greenhouse') return 3;
    if (b.s === 'ms' && area > 220 && cov !== 50 && dist > 1200) return 3;
    if (b.t === 'house' || b.t === 'detached' || b.t === 'villa') return r < 0.5 ? 1 : 2;
    if (dist < 900 && cov === 50) return r < 0.85 ? 0 : 1;
    if (dist < 2500) return r < 0.55 ? 0 : r < 0.8 ? 1 : 2;
    return r < 0.35 ? 0 : r < 0.6 ? 1 : 2;
  }
  _buildCell(list, key) {
    const P = [], C = [], F = [], W = [], I = [];
    const push = (x, y, z, col, u, v, st, seed, wl, fl) => { P.push(x, y, z); C.push(col[0], col[1], col[2]); F.push(u, v, st, seed); W.push(wl, fl); return P.length / 3 - 1; };
    for (const b of list) {
      if (this._excluded(b)) { b.skip = true; continue; }
      if (b.id) this.records.set(b.id, b);
      let xs = b.p.slice(); const n = xs.length / 2; if (n < 3) continue;
      if (signedArea(xs) < 0) { const r = []; for (let i = n - 1; i >= 0; i--) r.push(xs[i * 2], xs[i * 2 + 1]); xs = r; } // positive signed area => wall normals (dz,0,-dx) point outward
      b.xs = xs;
      const area = Math.abs(signedArea(xs));
      let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += xs[i * 2]; cz += xs[i * 2 + 1]; } cx /= n; cz /= n;
      const seedI = (b.id || Math.floor(Math.abs(cx * 131 + cz * 71))) | 0; const seed = hash(seedI);
      const style = this._style(b, area, cx, cz);
      const ob = obb(xs); const rectness = ob ? area / ob.area : 0;
      let floors = b.l, h = b.h;
      if (style === 3) { floors = 1; h = 3.6 + seed; }
      const floor0 = b.b + b.g, foot = b.b - 0.8, top = floor0 + h;
      const wallCol = style === 3 ? [0.9, 0.92, 0.9] : PASTEL[Math.floor(seed * PASTEL.length)];
      const ovP = b.id && this.override.get(b.id);
      const short = ob ? Math.min(ob.a1 - ob.a0, ob.b1 - ob.b0) : 99;
      const rSeed = hash(seedI * 7 + 3);
      // tube houses / blocks: many carry a pitched tôn (metal) or tile roof over the slab (typical in Đà Lạt)
      const capRoof = style === 0 && ob && rectness > 0.72 && short < 26 && rSeed < (area > 350 ? 0.75 : 0.5);
      const pitched = (ovP && ovP.pitched) || style === 3 || capRoof || ((style === 1 || style === 2) && rectness > 0.72 && ob && short < 18);
      const parapet = !pitched ? 0.6 + 0.6 * hash(seedI + 11) : 0;
      b.hero = !!(this.hero && Math.hypot(cx - this.hero.x, cz - this.hero.z) < this.hero.r);
      if (!b.hero && !this.city) {
      // walls (with plinth band below floor0)
      let u = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], bx = xs[j * 2], bz = xs[j * 2 + 1], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        const yTop = top + parapet;
        // main wall
        const a = push(ax, floor0 - 0.15, az, wallCol, 0, -0.15, style, seed, L, floors), b2 = push(bx, floor0 - 0.15, bz, wallCol, L, -0.15, style, seed, L, floors);
        const c = push(ax, yTop, az, wallCol, 0, yTop - floor0, style, seed, L, floors), d = push(bx, yTop, bz, wallCol, L, yTop - floor0, style, seed, L, floors);
        I.push(a, c, b2, b2, c, d);
        // plinth / exposed lower storey on slopes
        if (floor0 - foot > 0.2) {
          const ps = (floor0 - foot) > 2.6 ? style : 5; // tall exposed part reads as a lower floor
          const a1 = push(ax, foot, az, wallCol, 0, foot - floor0, ps === 5 ? 5 : style, seed, L, floors + 2), b1 = push(bx, foot, bz, wallCol, L, foot - floor0, ps === 5 ? 5 : style, seed, L, floors + 2);
          const c1 = push(ax, floor0 - 0.15, az, wallCol, 0, -0.15, ps === 5 ? 5 : style, seed, L, floors + 2), d1 = push(bx, floor0 - 0.15, bz, wallCol, L, -0.15, ps === 5 ? 5 : style, seed, L, floors + 2);
          I.push(a1, c1, b1, b1, c1, d1);
        }
        u += L;
      }
      if (!pitched) {
        // flat roof (concrete), parapet inner faces
        const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(xs[i * 2], xs[i * 2 + 1]));
        const tris = THREE.ShapeUtils.triangulateShape(contour, []);
        const rv = hash(seedI + 5), rc = rv < 0.15 ? [0.62, 0.38, 0.30] : rv < 0.25 ? [0.38, 0.45, 0.40] : [0.50 + rv * 0.08, 0.49 + rv * 0.07, 0.46 + rv * 0.05], b0 = P.length / 3;
        // large halls / markets / schools: most are roofed with coloured corrugated sheet, not open concrete
        const bigSheet = area > 450 && hash(seedI + 13) < 0.75;
        const rcol = bigSheet ? ROOF.metal[(seedI >>> 2) % ROOF.metal.length].map(v => v * (0.85 + 0.3 * hash(seedI + 17))) : rc;
        for (let i = 0; i < n; i++) push(xs[i * 2], top + (bigSheet ? 0.5 : 0), xs[i * 2 + 1], rcol, xs[i * 2] * (ob ? ob.dx : 1) + xs[i * 2 + 1] * (ob ? ob.dz : 0), xs[i * 2 + 1] * (ob ? ob.dx : 1) - xs[i * 2] * (ob ? ob.dz : 0), bigSheet ? 4 : 6, seed, 0, 0);
        for (const t of tris) {
          const p0 = contour[t[0]], p1 = contour[t[1]], p2 = contour[t[2]];
          const cy = (p1.y - p0.y) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.y - p0.y);
          if (cy > 0) I.push(b0 + t[0], b0 + t[1], b0 + t[2]); else I.push(b0 + t[0], b0 + t[2], b0 + t[1]);
        }
        // parapet inside faces (inset toward centroid)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n; const k = 0.25;
          const ax = xs[i * 2] + (cx - xs[i * 2]) * Math.min(k / Math.hypot(cx - xs[i * 2], cz - xs[i * 2 + 1]), 0.3), az = xs[i * 2 + 1] + (cz - xs[i * 2 + 1]) * Math.min(k / Math.hypot(cx - xs[i * 2], cz - xs[i * 2 + 1]), 0.3);
          const bx = xs[j * 2] + (cx - xs[j * 2]) * Math.min(k / Math.hypot(cx - xs[j * 2], cz - xs[j * 2 + 1]), 0.3), bz = xs[j * 2 + 1] + (cz - xs[j * 2 + 1]) * Math.min(k / Math.hypot(cx - xs[j * 2], cz - xs[j * 2 + 1]), 0.3);
          const a = push(ax, top, az, wallCol, 0, 0, 5, seed, 0, 0), bb = push(bx, top, bz, wallCol, 1, 0, 5, seed, 0, 0);
          const c = push(ax, top + parapet, az, wallCol, 0, 1, 5, seed, 0, 0), d = push(bx, top + parapet, bz, wallCol, 1, 1, 5, seed, 0, 0);
          I.push(a, bb, c, bb, d, c);
          // parapet cap
          const e = push(xs[i * 2], top + parapet, xs[i * 2 + 1], wallCol, 0, 0, 5, seed, 0, 0), f = push(xs[j * 2], top + parapet, xs[j * 2 + 1], wallCol, 1, 0, 5, seed, 0, 0);
          I.push(c, d, e, d, f, e, c, e, d, d, e, f);
        }
        // rooftop life: stair hut ("tum"), water tanks, sometimes a small sheet-metal shed (very common in Vietnam)
        const box = (x0, z0, x1, z1, y0, y1, tc, st = 5) => {
          const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
          for (let k = 0; k < 4; k++) { const [px, pz] = pts[k], [qx, qz] = pts[(k + 1) % 4], L = Math.hypot(qx - px, qz - pz);
            const a = push(px, y0, pz, tc, 0, y0 - top, st, seed, L, 1), bb = push(qx, y0, qz, tc, L, y0 - top, st, seed, L, 1), c = push(px, y1, pz, tc, 0, y1 - top, st, seed, L, 1), d = push(qx, y1, qz, tc, L, y1 - top, st, seed, L, 1);
            I.push(a, c, bb, bb, c, d); }
          const t0 = push(x0, y1, z0, tc, x0, z0, 6, seed, 0, 0), t1 = push(x1, y1, z0, tc, x1, z0, 6, seed, 0, 0), t2 = push(x1, y1, z1, tc, x1, z1, 6, seed, 0, 0), t3 = push(x0, y1, z1, tc, x0, z1, 6, seed, 0, 0);
          I.push(t0, t2, t1, t0, t3, t2);
        };
        const r2 = hash(seedI + 23), r3 = hash(seedI + 29);
        if (ob && area > 30 && style !== 3) {
          const { dx, dz, a0, a1, b0, b1 } = ob; const toW = (a, b) => [a * dx - b * dz, a * dz + b * dx];
          const la = a1 - a0, lb = b1 - b0;
          // stair hut near one end, ~2.4 x 3 m, one storey, flat slab
          if (r2 < 0.7 && la > 5 && lb > 4) {
            const ua = a0 + 0.6 + r3 * Math.max(0, la - 4.2), ub = b0 + 0.5 + (r2 > 0.35 ? lb - 3.6 : 0);
            const p = toW(ua + 1.3, ub + 1.5);
            box(p[0] - 1.2, p[1] - 1.2, p[0] + 1.2, p[1] + 1.2, top, top + 2.5, wallCol, 0);
          }
          const tanks = 1 + (r3 > 0.6 ? 1 : 0) + (area > 200 ? 1 : 0);
          for (let k = 0; k < tanks; k++) {
            const p = toW(a0 + la * (0.2 + 0.6 * hash(seedI + 40 + k)), b0 + lb * (0.2 + 0.6 * hash(seedI + 50 + k)));
            const tc = hash(seedI + 60 + k) > 0.55 ? [0.78, 0.78, 0.80] : [0.22, 0.42, 0.68], s = 0.55;
            box(p[0] - s, p[1] - s, p[0] + s, p[1] + s, top + 0.35, top + 1.6, tc);
          }
          if (r3 < 0.25 && area > 60) { // sheet shed
            const p = toW(a0 + la * 0.65, b0 + lb * 0.5), mc = ROOF.metal[(seedI >>> 3) % ROOF.metal.length];
            box(p[0] - 1.8, p[1] - 1.5, p[0] + 1.8, p[1] + 1.5, top, top + 2.2, mc, 4);
          }
        }
      } else {
        // hip / gable roof on the oriented box, ridge along the long axis
        const { dx, dz, a0, a1, b0, b1 } = ob; const ov = style === 3 ? 0.1 : 0.45;
        const longA = (a1 - a0) >= (b1 - b0);
        const toW = (a, b) => [a * dx - b * dz, a * dz + b * dx];
        const A0 = a0 - ov, A1 = a1 + ov, B0 = b0 - ov, B1 = b1 + ov;
        const span = longA ? (B1 - B0) : (A1 - A0);
        const rise = style === 3 ? span * 0.28 : capRoof ? Math.min(span * (0.16 + rSeed * 0.2), 3.2) : Math.min(span * (0.42 + seed * 0.2), 6.5);
        const ovr = b.id && this.override.get(b.id);
        const kind = style === 3 ? 'film' : ovr && ovr.roof ? ovr.roof : capRoof ? (rSeed < 0.18 ? 'tile' : 'metal') : seed < 0.55 ? 'tile' : seed < 0.85 ? 'metal' : 'slate';
        const rcol = kind === 'film' ? [0.88, 0.9, 0.88] : ROOF[kind][Math.floor(seed * 97) % ROOF[kind].length];
        const hip = (style === 1 && seed > 0.3) || (style === 2 && seed > 0.6) || (capRoof && rSeed > 0.35 && rSeed < 0.42);
        const inset = hip ? span * 0.5 : 0;
        const ridge = longA ? [toW(A0 + inset, (B0 + B1) / 2), toW(A1 - inset, (B0 + B1) / 2)] : [toW((A0 + A1) / 2, B0 + inset), toW((A0 + A1) / 2, B1 - inset)];
        const c4 = [toW(A0, B0), toW(A1, B0), toW(A1, B1), toW(A0, B1)];
        const ry = top + rise, ey = top - 0.15;
        const st = style === 3 ? 3 : 4;
        const tri = (p0, y0, p1, y1, p2, y2) => {
          const a = push(p0[0], y0, p0[1], rcol, p0[0] * dx + p0[1] * dz, y0, st, seed, 0, 0), bb = push(p1[0], y1, p1[1], rcol, p1[0] * dx + p1[1] * dz, y1, st, seed, 0, 0), c = push(p2[0], y2, p2[1], rcol, p2[0] * dx + p2[1] * dz, y2, st, seed, 0, 0);
          // ensure upward facing
          const ux = p1[0] - p0[0], uy = y1 - y0, uz = p1[1] - p0[1], vx = p2[0] - p0[0], vy = y2 - y0, vz = p2[1] - p0[1];
          if (uz * vx - ux * vz > 0) I.push(a, bb, c); else I.push(a, c, bb);
        };
        // roof slopes: two long sides as quads (split), two ends as triangles (hip) or vertical gables
        const R0 = ridge[0], R1 = ridge[1];
        if (longA) {
          tri(c4[0], ey, c4[1], ey, R1, ry); tri(c4[0], ey, R1, ry, R0, ry);
          tri(c4[2], ey, c4[3], ey, R0, ry); tri(c4[2], ey, R0, ry, R1, ry);
          tri(c4[3], ey, c4[0], ey, R0, ry); tri(c4[1], ey, c4[2], ey, R1, ry);
        } else {
          tri(c4[1], ey, c4[2], ey, R1, ry); tri(c4[1], ey, R1, ry, R0, ry);
          tri(c4[3], ey, c4[0], ey, R0, ry); tri(c4[3], ey, R0, ry, R1, ry);
          tri(c4[0], ey, c4[1], ey, R0, ry); tri(c4[2], ey, c4[3], ey, R1, ry);
        }
        // underside of eaves (soffit) to avoid see-through
        const s0 = push(c4[0][0], ey, c4[0][1], [0.3, 0.28, 0.25], 0, 0, 5, seed, 0, 0), s1 = push(c4[1][0], ey, c4[1][1], [0.3, 0.28, 0.25], 0, 0, 5, seed, 0, 0), s2 = push(c4[2][0], ey, c4[2][1], [0.3, 0.28, 0.25], 0, 0, 5, seed, 0, 0), s3 = push(c4[3][0], ey, c4[3][1], [0.3, 0.28, 0.25], 0, 0, 5, seed, 0, 0);
        I.push(s0, s1, s2, s0, s2, s3, s0, s2, s1, s0, s3, s2);
        // chimney on some villas (French-era Da Lat villas)
        if (style === 1 && seed > 0.55) {
          const [chx, chz] = toW(longA ? A0 + (A1 - A0) * 0.3 : (A0 + A1) / 2 + 1, longA ? (B0 + B1) / 2 + 1 : B0 + (B1 - B0) * 0.3);
          const cc = [0.55, 0.50, 0.45], y0 = top, y1 = ry + 1.0, s = 0.45;
          const pts = [[chx - s, chz - s], [chx + s, chz - s], [chx + s, chz + s], [chx - s, chz + s]];
          for (let k = 0; k < 4; k++) { const [px, pz] = pts[k], [qx, qz] = pts[(k + 1) % 4];
            const a = push(px, y0, pz, cc, k, y0 - floor0, 5, seed, 0, 0), bb = push(qx, y0, qz, cc, k + 1, y0 - floor0, 5, seed, 0, 0), c = push(px, y1, pz, cc, k, y1 - floor0, 5, seed, 0, 0), d = push(qx, y1, qz, cc, k + 1, y1 - floor0, 5, seed, 0, 0);
            I.push(a, c, bb, bb, c, d); }
          const t0 = push(pts[0][0], y1, pts[0][1], cc, 0, 0, 5, seed, 0, 0), t1 = push(pts[1][0], y1, pts[1][1], cc, 0, 0, 5, seed, 0, 0), t2 = push(pts[2][0], y1, pts[2][1], cc, 0, 0, 5, seed, 0, 0), t3 = push(pts[3][0], y1, pts[3][1], cc, 0, 0, 5, seed, 0, 0);
          I.push(t0, t2, t1, t0, t3, t2);
        }
        // gable end walls (vertical triangles) when not hipped
        if (!hip) {
          const e0 = longA ? [c4[0], c4[3], R0] : [c4[0], c4[1], R0];
          const e1 = longA ? [c4[1], c4[2], R1] : [c4[3], c4[2], R1];
          for (const e of [e0, e1]) { const a = push(e[0][0], ey, e[0][1], wallCol, 0, ey - floor0, style === 3 ? 3 : 5, seed, 0, 0), bb = push(e[1][0], ey, e[1][1], wallCol, 1, ey - floor0, style === 3 ? 3 : 5, seed, 0, 0), c = push(e[2][0], ry, e[2][1], wallCol, 0.5, ry - floor0, style === 3 ? 3 : 5, seed, 0, 0); I.push(a, bb, c, a, c, bb); }
        }
      }
      } // !b.hero
      // collision registration
      b._hk = [];
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < n; i++) { mnx = Math.min(mnx, xs[i * 2]); mxx = Math.max(mxx, xs[i * 2]); mnz = Math.min(mnz, xs[i * 2 + 1]); mxz = Math.max(mxz, xs[i * 2 + 1]); }
      b.bb = [mnx, mnz, mxx, mxz]; b.top = top; b.floor0 = floor0; b.style = style; b.cx = cx; b.cz = cz; b.pitched = pitched;
      for (let gx = Math.floor(mnx / this.CH); gx <= Math.floor(mxx / this.CH); gx++) for (let gz = Math.floor(mnz / this.CH); gz <= Math.floor(mxz / this.CH); gz++) {
        const k = gx * 100003 + gz; let a = this.colHash.get(k); if (!a) this.colHash.set(k, a = []); a.push(b); b._hk.push(k);
      }
      if (b.hero && this.onHero) this.onHero(b);
    }
    if (!I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aFac', new THREE.Float32BufferAttribute(F, 4));
    g.setAttribute('aWall', new THREE.Float32BufferAttribute(W, 2));
    g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.castShadow = true; m.receiveShadow = true; m.name = 'bld:' + key;
    m.matrixAutoUpdate = false;
    return m;
  }
  // push a circle (x,z,r) out of building footprints; returns corrected [x,z]
  collide(x, z, r, y) {
    const a = this.colHash.get(Math.floor(x / this.CH) * 100003 + Math.floor(z / this.CH)); if (!a) return null;
    let hit = false;
    for (const b of a) {
      if (b.skip || b.walkIn || !b.xs) continue;   // coordinator 17/12: walkIn lots (MIYAEN 1304439931) use their own interior colliders
      if (x < b.bb[0] - r || x > b.bb[2] + r || z < b.bb[1] - r || z > b.bb[3] + r) continue;
      if (y !== undefined && y > b.top + 1.2) continue;
      const xs = b.xs, n = xs.length / 2;
      const inside = pip(x, z, xs);
      let best = 1e9, bx = 0, bz = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = xs[i * 2], az = xs[i * 2 + 1], dx = xs[j * 2] - ax, dz = xs[j * 2 + 1] - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
        if (d < best) { best = d; bx = px; bz = pz; }
      }
      if (inside || best < r) {
        let nx = x - bx, nz = z - bz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (inside) { nx = -nx; nz = -nz; }
        x = bx + nx * r; z = bz + nz * r; hit = true;
      }
    }
    return hit ? [x, z] : null;
  }
}

export function pip(x, z, xs) {
  let c = false; const n = xs.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = xs[i * 2], zi = xs[i * 2 + 1], xj = xs[j * 2], zj = xs[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
