import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bikeTypes, pickBikeType, bikeColor } from '../gameplay/traffic.js';
import { MarketLife } from '../gameplay/marketLife.js';

// Street dressing generated from real road centrelines + loaded building footprints, within ~380 m of the
// camera: concrete utility poles with sagging wire bundles, street lights on major roads, front fences,
// sliding gates and stone retaining walls where a house sits above/below the road (hillside lots),
// shop signboards + awnings on tube-house frontages, parked motorbikes. Everything here is GENERIC
// dressing (inferred); none of it claims to be a surveyed object.

// ---- parked motorbikes: the traffic scooter assets (build_modern_bikes.py / traffic.js, same model + colour mix)
// drawn as instanced LODs. Each (model, LOD) pair is ONE InstancedMesh: the asset's parts are merged into a single
// geometry with baked material colour, roughness/metalness and a paint mask that takes a per-instance paint colour
// (lamps off: parked). Every frame the camera moves, the bikes are re-sorted into LOD0 < 9 m, LOD1 < 35 m,
// LOD2 < 110 m (not drawn beyond) and culled against the camera frustum. Only LOD0 casts shadows.
const PB_LOD = [9, 35, 110];
const CORE_R = 650;   // dense centre (market, Hòa Bình, bar streets): rows of 8-20 nose-in bikes at shopfronts (refs 21 §5)
function parkedBikeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, name: 'ParkedBike' });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;\nattribute float aPaint;\nvarying vec2 vRM;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvRM = aRM;\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, aPaint);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  m.customProgramCacheKey = () => 'parkedBike';
  return m;
}
function bakeBike(scene) {   // all meshes of one bike LOD -> one geometry (position, normal, color, aRM, aPaint)
  scene.updateMatrixWorld(true);
  const parts = [];
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const s = o.geometry, g = new THREE.BufferGeometry(), n = s.attributes.position.count;
    g.setAttribute('position', s.attributes.position.clone());
    if (s.attributes.normal) g.setAttribute('normal', s.attributes.normal.clone());
    g.setIndex(s.index ? Array.from(s.index.array) : [...Array(n).keys()]);
    g.applyMatrix4(o.matrixWorld); if (!s.attributes.normal) g.computeVertexNormals();
    const m = o.material, paint = m.name === 'ScooterPaint' ? 1 : 0, c = paint ? new THREE.Color(1, 1, 1) : (m.color || new THREE.Color(0.5, 0.5, 0.5));
    const col = new Float32Array(n * 3), rm = new Float32Array(n * 2), pa = new Float32Array(n).fill(paint);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; rm[i * 2] = m.roughness ?? 0.6; rm[i * 2 + 1] = m.metalness ?? 0; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); g.setAttribute('aPaint', new THREE.BufferAttribute(pa, 1));
    parts.push(g);
  });
  const geo = parts.length ? mergeGeometries(parts) : null;
  if (geo) { geo.computeBoundingBox(); geo.computeBoundingSphere(); }
  return geo;
}
function pip(poly, x, z) {   // point in polygon: flat [x0,z0,x1,z1..], [[x,z]..] or [{x,z}..]
  const P = typeof poly[0] === 'number' ? poly : poly.flatMap(p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z]);
  let ins = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const xi = P[i], zi = P[i + 1], xj = P[j], zj = P[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}
class ParkedBikes {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.name = 'parked_bikes'; parent.add(this.group);
    this.cells = new Map();   // dressing cell key -> { n, mat: Float32Array(16n), col: Float32Array(3n), pos: Float32Array(3n), type: Uint8Array(n), cx, cz, r }
    this.kits = null; this.pools = []; this.mat = parkedBikeMaterial();
    this.camera = null; this.camP = null; this.dirty = true; this.last = new Float32Array(18).fill(NaN);
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.s = new THREE.Sphere(new THREE.Vector3(), 1.15);
  }
  ready() {   // merge the loaded bike assets once (traffic.js loads them before the first dressing cell is built)
    if (this.kits) return true;
    const types = bikeTypes(); if (!types.length) return false;
    this.kits = types.map(t => {
      const geos = t.levels.map(s => s && bakeBike(s));
      for (let l = 1; l < 3; l++) if (!geos[l]) geos[l] = geos[l - 1];   // missing LOD -> next finer one
      return { geos, front: geos[0] ? -geos[0].boundingBox.min.z : 0.95 };
    });
    this.pools = this.kits.map(k => k.geos.map((geo, l) => this._pool(geo, l, 64)));
    return true;
  }
  front(ti) { return this.kits ? this.kits[ti].front : 0.95; }
  _pool(geo, l, cap) {
    const im = new THREE.InstancedMesh(geo, this.mat, cap);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = l === 0; im.receiveShadow = l < 2; im.name = 'parked_bikes:lod' + l;
    im.onBeforeRender = (r, s, cam) => { if (!this.camera && cam.position === this.camP) { this.camera = cam; this.dirty = true; } };
    this.group.add(im);
    return { im, cap, n: 0, l };
  }
  _grow(p) {
    const old = p.im, q = this._pool(old.geometry, p.l, p.cap * 2);
    q.im.instanceMatrix.array.set(old.instanceMatrix.array); q.im.instanceColor.array.set(old.instanceColor.array);
    this.group.remove(old); old.dispose(); p.im = q.im; p.cap = q.cap;
  }
  add(key, list) {
    if (!list.length) return;
    const n = list.length, c = { n, mat: new Float32Array(n * 16), col: new Float32Array(n * 3), pos: new Float32Array(n * 3), type: new Uint8Array(n), cx: 0, cy: 0, cz: 0, r: 0 };
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), ql = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    list.forEach((b, i) => {
      q.setFromAxisAngle(Y, b.yaw).multiply(ql.setFromAxisAngle(Z, b.lean));   // lean > 0: top toward the bike's left (side stand)
      M.compose(v.set(b.x, b.y, b.z), q, one).toArray(c.mat, i * 16);
      c.col[i * 3] = b.c.r; c.col[i * 3 + 1] = b.c.g; c.col[i * 3 + 2] = b.c.b;
      c.pos[i * 3] = b.x; c.pos[i * 3 + 1] = b.y; c.pos[i * 3 + 2] = b.z; c.type[i] = b.t;
      c.cx += b.x / n; c.cy += b.y / n; c.cz += b.z / n;
    });
    for (let i = 0; i < n; i++) c.r = Math.max(c.r, Math.hypot(c.pos[i * 3] - c.cx, c.pos[i * 3 + 1] - c.cy, c.pos[i * 3 + 2] - c.cz) + 1.2);
    this.cells.set(key, c); this.dirty = true;
  }
  remove(key) { if (this.cells.delete(key)) this.dirty = true; }
  count() { let n = 0; for (const c of this.cells.values()) n += c.n; return n; }
  update(camP) {
    this.camP = camP;
    if (!this.kits && !this.ready()) return;
    const cam = this.camera;
    let fr = null;
    if (cam) {
      cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, pe = cam.projectionMatrix.elements;
      let same = !this.dirty;
      for (let i = 0; i < 16; i++) if (this.last[i] !== e[i]) { same = false; this.last[i] = e[i]; }
      if (this.last[16] !== pe[0] || this.last[17] !== pe[5]) { same = false; this.last[16] = pe[0]; this.last[17] = pe[5]; }
      if (same) return;
      fr = this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    }
    this.dirty = false;
    for (const P of this.pools) for (const p of P) p.n = 0;
    const px = camP.x, py = camP.y, pz = camP.z, s = this.s, FAR = PB_LOD[2];
    for (const c of this.cells.values()) {
      if (Math.hypot(c.cx - px, c.cz - pz) - c.r > FAR) continue;
      if (fr) { s.center.set(c.cx, c.cy, c.cz); s.radius = c.r; if (!fr.intersectsSphere(s)) continue; }   // whole cell outside the view
      for (let i = 0; i < c.n; i++) {
        const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2], d = Math.hypot(x - px, y - py, z - pz);
        if (d > FAR) continue;
        if (fr) { s.center.set(x, y + 0.6, z); s.radius = 1.15; if (!fr.intersectsSphere(s)) continue; }
        const p = this.pools[c.type[i]][d < PB_LOD[0] ? 0 : d < PB_LOD[1] ? 1 : 2];
        if (p.n >= p.cap) this._grow(p);
        const k = p.n++, M = p.im.instanceMatrix.array, C = p.im.instanceColor.array;
        for (let j = 0; j < 16; j++) M[k * 16 + j] = c.mat[i * 16 + j];
        C[k * 3] = c.col[i * 3]; C[k * 3 + 1] = c.col[i * 3 + 1]; C[k * 3 + 2] = c.col[i * 3 + 2];
      }
    }
    for (const P of this.pools) for (const p of P) {
      const im = p.im; im.count = p.n; im.visible = p.n > 0;
      if (p.n) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, p.n * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, p.n * 3); im.instanceColor.needsUpdate = true; }
    }
  }
}
const SIGNS = ['CÀ PHÊ', 'TẠP HÓA', 'BÁNH MÌ', 'NHÀ NGHỈ', 'HOMESTAY', 'PHỞ BÒ', 'TIỆM BÁNH', 'SỬA XE', 'NHÀ THUỐC', 'QUẦN ÁO', 'ĐIỆN THOẠI', 'HOA TƯƠI', 'TRÀ SỮA', 'KHÁCH SẠN', 'BÁNH CĂN', 'ATISO', 'LẨU GÀ', 'DÂU TÂY', 'MỨT ĐÀ LẠT', 'CƠM TẤM'];
const SIGNCOL = ['#b3261e', '#1f4e8c', '#2d6a3e', '#e0b100', '#f2efe6', '#6b2d82', '#d35400', '#0f5257', '#222', '#c0392b'];
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }

function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  for (let i = 0; i < 32; i++) {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 128, bg = SIGNCOL[i % SIGNCOL.length];
    g.fillStyle = bg; g.fillRect(x, y, 256, 128);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, 244, 116);
    const light = bg === '#f2efe6' || bg === '#e0b100';
    g.fillStyle = light ? '#b3261e' : '#fff8e8'; g.font = 'bold 46px "Segoe UI", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(SIGNS[i % SIGNS.length], x + 128, y + 54, 236);
    g.font = '18px "Segoe UI", Arial'; g.fillText('ĐT: 0263 3' + (100000 + i * 7919 % 899999), x + 128, y + 100, 230);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// =====================================================================================================================
// STREET INFRASTRUCTURE (agent street-infra, 2026-12-15) for Trương Công Định, Tăng Bạt Hổ and the Khu Hòa Bình loop.
// Behind ?infra=1 (default OFF). Without it the previous dressing runs (generic poles + the ArchBlock's own poles/arch:wires).
// Evidence: video QEwy90Sow4Q (references/30_video_qewy90, research only, frames never used as textures):
//  - TCĐ: poles on the odd-number (L, south-west) row, at the kerb, ~26-32 m apart, streetlight arm on most poles
//    (frames 12-15: pole between Thiên Long and NGỰ; 12-30: uphill, pole on the right = L row; 11-20).
//  - heavy black telecom bundles at ~5-6 m on the poles with slack coils and closures; bundles and single drops fan
//    from each pole to both façade rows (they cross the street); a bundle of 2-5 cables runs ALONG the façades just
//    above the ground-floor signs (12-15, 11-05, 09-10).
//  - Khu Hòa Bình: concrete poles on the building (outer) side of the loop, meter boxes at ~2.5 m (10-10 Eximbank),
//    big bundles and a streetlight arm (09-10).
//  - TBH link (11-55): narrow, no overhead poles visible -> façade cables only. Other TBH pole sides: INFERRED.
//  - AC outdoor units on upper façades (11-40 Hoa Sữa corner); the ArchBlock already puts some on side walls.
// Everything is placed against the RENDERED walls: horizontal rays from the road centreline hit the ArchBlock wall
// meshes and the city-cell meshes (read at run time; arch.js is not edited). The ArchBlock's own poles/lights on these
// roads are collapsed at run time and its arch:wires mesh is hidden; its festoon strings and its poles on other roads
// are re-wired here. Cables are camera-facing ribbons widened to >= ~1.2 px with coverage alpha (thin, no shimmer).
// OFF by default (unverified at wrap-up): ?infra=1 turns it on; ?infra=0 / no flag = the previous dressing, untouched.
const INFRA_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('infra') === '1';
const KHB_C = [-108, -108];   // centre of the Khu Hòa Bình loop (poles go on its outer, building side)
// side: +1 = left of the polyline direction (normal (-dz, dx), the ArchBlock's side), -1 = right, 'outer', 'auto'
const INFRA_ROADS = new Map([
  [99661165, { nm: 'TCĐ', side: -1, poles: true, light: 1, src: 'video 12-15/12-30 (H)' }],
  [1073349601, { nm: 'TCĐ lower', side: -1, poles: true, light: 1, src: 'continuation of the TCĐ side (L, inferred)' }],
  [99661293, { nm: 'TBH link', side: 0, poles: false, light: 0, src: 'video 11-55: no overhead poles (M)' }],
  [407703283, { nm: 'TBH', side: 'auto', poles: true, light: 0.5, src: 'INFERRED' }],
  [99660934, { nm: 'TBH', side: 'auto', poles: true, light: 0.5, src: 'INFERRED' }],
  [99661196, { nm: 'KHB west', side: 'outer', poles: true, light: 1, src: 'video 10-10 Eximbank row (H)' }],
  [407703277, { nm: 'KHB north', side: 'outer', poles: true, light: 1, src: 'video 09-10 (M)' }],
  [308440895, { nm: 'KHB east', side: 'outer', poles: true, light: 1, src: 'INFERRED (same rule)' }],
  [99661224, { nm: 'KHB south', side: 'outer', poles: true, light: 1, src: 'INFERRED (same rule)' }],
]);
// cable colours: mostly black, some aged grey, rare white fibre drops
const CAB = { black: [0.022, 0.022, 0.024], dark: [0.05, 0.05, 0.052], grey: [0.16, 0.16, 0.155], white: [0.62, 0.62, 0.6], pipe: [0.78, 0.76, 0.7] };

// horizontal ray casts against the rendered walls: near-vertical triangles of the chosen meshes in a 2 m xz hash
class WallProbe {
  constructor(bb) { this.bb = bb; this.T = []; this.hash = new Map(); this.stamp = null; this.q = 0; }
  addMesh(mesh) {
    const g = mesh.geometry, pa = g && g.attributes.position; if (!pa) return 0;
    mesh.updateWorldMatrix(true, false);
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox.clone().applyMatrix4(mesh.matrixWorld), bb = this.bb;
    if (box.max.x < bb[0] || box.min.x > bb[2] || box.max.z < bb[1] || box.min.z > bb[3]) return 0;
    const M = mesh.matrixWorld.elements, idx = g.index, n = idx ? idx.count : pa.count, v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let added = 0;
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = idx ? idx.getX(t + k) : t + k, x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        v[k * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; v[k * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; v[k * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      }
      const ex = v[3] - v[0], ey = v[4] - v[1], ez = v[5] - v[2], fx = v[6] - v[0], fy = v[7] - v[1], fz = v[8] - v[2];
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-6 || Math.abs(ny) > 0.35 * nl) continue;   // walls only
      const x0 = Math.min(v[0], v[3], v[6]), x1 = Math.max(v[0], v[3], v[6]), z0 = Math.min(v[2], v[5], v[8]), z1 = Math.max(v[2], v[5], v[8]);
      if (x1 < bb[0] || x0 > bb[2] || z1 < bb[1] || z0 > bb[3]) continue;
      const id = this.T.length / 9; this.T.push(...v); added++;
      for (let gx = Math.floor(x0 / 2); gx <= Math.floor(x1 / 2); gx++) for (let gz = Math.floor(z0 / 2); gz <= Math.floor(z1 / 2); gz++) {
        const key = gx * 100003 + gz; let a = this.hash.get(key); if (!a) this.hash.set(key, a = []); a.push(id);
      }
    }
    return added;
  }
  // first wall hit of the horizontal ray (ox, oy, oz) + t (dx, 0, dz), t <= maxD -> { d, x, y, z, nx, nz } (normal faces the ray)
  cast(ox, oy, oz, dx, dz, maxD) {
    const T = this.T; if (!this.stamp || this.stamp.length < T.length / 9) this.stamp = new Uint32Array(T.length / 9 + 1);
    const q = ++this.q; let best = null, bt = maxD;
    for (let s = 0; s <= maxD + 1; s += 1) {
      if (s > bt + 1.5) break;
      const cx = Math.floor((ox + dx * s) / 2), cz = Math.floor((oz + dz * s) / 2);
      const a = this.hash.get(cx * 100003 + cz); if (!a) continue;
      for (const id of a) {
        if (this.stamp[id] === q) continue; this.stamp[id] = q;
        const o = id * 9, ax = T[o], ay = T[o + 1], az = T[o + 2];
        const e1x = T[o + 3] - ax, e1y = T[o + 4] - ay, e1z = T[o + 5] - az, e2x = T[o + 6] - ax, e2y = T[o + 7] - ay, e2z = T[o + 8] - az;
        // Möller-Trumbore with dir (dx, 0, dz)
        const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y;
        const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (dx * qx + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t < 0.05 || t >= bt) continue;
        let nx = e1y * e2z - e1z * e2y, nz = e1x * e2y - e1y * e2x; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        bt = t; best = { d: t, x: ox + dx * t, y: oy, z: oz + dz * t, nx, nz };
      }
    }
    return best;
  }
}

// catenary through A and B (horizontal span D, drop sag at mid-span), n+1 points -> flat [x,y,z,...]
function catenary(A, B, sag, n, out = []) {
  const dx = B[0] - A[0], dz = B[2] - A[2], D = Math.hypot(dx, dz), dy = B[1] - A[1];
  if (D < 0.05 || sag < 0.002) { for (let i = 0; i <= n; i++) { const t = i / n; out.push(A[0] + dx * t, A[1] + dy * t - sag * 4 * t * (1 - t), A[2] + dz * t); } return out; }
  let lo = D * 0.04, hi = D * 2000;
  for (let k = 0; k < 48; k++) { const a = (lo + hi) / 2; if (a * (Math.cosh(D / (2 * a)) - 1) > sag) lo = a; else hi = a; }
  const a = (lo + hi) / 2, x0 = D / 2 - a * Math.asinh(dy / (2 * a * Math.sinh(D / (2 * a)))), c = A[1] - a * Math.cosh(x0 / a);
  for (let i = 0; i <= n; i++) { const t = i / n, x = D * t; out.push(A[0] + dx * t, a * Math.cosh((x - x0) / a) + c, A[2] + dz * t); }
  return out;
}

// camera-facing cable ribbons: centreline + tangent + side, width max(radius, ~0.6 px), alpha = coverage
class CableBuf {
  constructor() { this.P = []; this.T = []; this.S = []; this.R = []; this.C = []; this.I = []; this.n = 0; }
  // pts: flat [x,y,z,...] polyline
  add(pts, r, col) {
    const m = pts.length / 3; if (m < 2) return;
    const b = this.n;
    for (let i = 0; i < m; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1);
      let tx = pts[i1 * 3] - pts[i0 * 3], ty = pts[i1 * 3 + 1] - pts[i0 * 3 + 1], tz = pts[i1 * 3 + 2] - pts[i0 * 3 + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      for (const s of [-1, 1]) { this.P.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); this.T.push(tx, ty, tz); this.S.push(s); this.R.push(r); this.C.push(col[0], col[1], col[2]); }
      if (i < m - 1) { const v = b + i * 2; this.I.push(v, v + 1, v + 3, v, v + 3, v + 2); }
    }
    this.n += m * 2;
  }
  // a span A->B: catenary + gentle per-cable wander (ends pinned) so bundles do not read as parallel rails
  span(A, B, sag, r, col, R, wander = 0.04, seg = 0) {
    const D = Math.hypot(B[0] - A[0], B[2] - A[2]), n = seg || Math.max(6, Math.min(28, Math.ceil(D / 1.2)));
    const pts = catenary(A, B, sag, n);
    if (wander > 0 && D > 1) {
      const hx = -(B[2] - A[2]) / D, hz = (B[0] - A[0]) / D, ph = R() * 6.28, ph2 = R() * 6.28, f = 1 + R() * 2, a1 = wander * (0.4 + R()), a2 = wander * (0.3 + R() * 0.8);
      for (let i = 1; i < n; i++) { const t = i / n, env = Math.sin(Math.PI * t), o1 = a1 * env * Math.sin(ph + f * 6.28 * t), o2 = a2 * env * Math.sin(ph2 + 2.1 * f * t * 6.28); pts[i * 3] += hx * o1; pts[i * 3 + 2] += hz * o1; pts[i * 3 + 1] += o2; }
    }
    this.add(pts, r, col);
  }
  // hanging slack coil (several loose turns) centred at c, in the vertical plane through direction (ux, uz)
  coil(c, ux, uz, rad, turns, r, col, R) {
    const pts = [], N = Math.round(22 * turns);
    for (let i = 0; i <= N; i++) {
      const a = i / N * turns * 6.2832, rr = rad * (1 + 0.12 * Math.sin(a * 0.5 + R() * 0.2)), dr = (i / N - 0.5) * 0.06;
      pts.push(c[0] + ux * (Math.sin(a) * rr) - uz * dr, c[1] - Math.cos(a) * rr * 1.15, c[2] + uz * (Math.sin(a) * rr) + ux * dr);
    }
    this.add(pts, r, col);
  }
  mesh(mat) {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('aTan', new THREE.Float32BufferAttribute(this.T, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(this.S, 1)); g.setAttribute('aRad', new THREE.Float32BufferAttribute(this.R, 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.P.length).fill(0).map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setIndex(this.I); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
    const m = new THREE.Mesh(g, mat); m.name = 'infra:cables'; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2;
    return m;
  }
}
function cableMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, transparent: true, depthWrite: true, side: THREE.DoubleSide });
  m.name = 'infra_cable';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uVH = U.uVH;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTan;\nattribute float aSide;\nattribute float aRad;\nuniform float uVH;\nvarying float vCov;')
      .replace('#include <project_vertex>', `
        vec4 mvC = modelViewMatrix * vec4(transformed, 1.0);
        vec3 tV = normalize((modelViewMatrix * vec4(aTan, 0.0)).xyz);
        vec3 toC = normalize(-mvC.xyz);
        vec3 sV = cross(tV, toC); float sl = length(sV); sV = sl > 1e-4 ? sV / sl : vec3(1.0, 0.0, 0.0);
        float pix = 2.0 * max(-mvC.z, 0.01) / (projectionMatrix[1][1] * uVH);
        float w = max(aRad, pix * 0.62);
        vCov = (aRad / w) * (1.0 - smoothstep(240.0, 340.0, -mvC.z));
        vec4 mvPosition = mvC + vec4(sV * aSide * w, 0.0);
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifndef FLAT_SHADED\nvNormal = normalize(sV * aSide * 0.75 + toC * 0.66 + vec3(0.0, 0.25, 0.0));\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCov;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= clamp(vCov, 0.0, 1.0);');
  };
  m.customProgramCacheKey = () => 'infraCable1';
  return m;
}

// solid parts (poles, arms, boxes, AC units): one merged vertex-coloured mesh
class SolidBuf {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; }
  _v(x, y, z, nx, ny, nz, c) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.C.push(c[0], c[1], c[2]); return this.P.length / 3 - 1; }
  // oriented box: centre c, unit axes u, v, w (right-handed), half sizes
  obox(c, u, v, w, hu, hv, hw, col) {
    const F = [[w, u, v, hw, hu, hv], [[-w[0], -w[1], -w[2]], v, u, hw, hv, hu], [u, v, w, hu, hv, hw], [[-u[0], -u[1], -u[2]], w, v, hu, hw, hv], [v, w, u, hv, hw, hu], [[-v[0], -v[1], -v[2]], u, w, hv, hu, hw]];
    for (const [n, a, b, hn, ha, hb] of F) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => this._v(c[0] + n[0] * hn + a[0] * ha * s + b[0] * hb * t, c[1] + n[1] * hn + a[1] * ha * s + b[1] * hb * t, c[2] + n[2] * hn + a[2] * ha * s + b[2] * hb * t, n[0], n[1], n[2], col));
      this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  // box with yaw frame: along (ux, uz) horizontal, up, out = (uz, -ux)... centre c
  ybox(c, ux, uz, hu, hv, hw, col) { this.obox(c, [ux, 0, uz], [0, 1, 0], [-uz, 0, ux].map(v => -v), hu, hv, hw, col); }
  // tapered tube a -> b (radius r0 at a, r1 at b), top cap at b
  tube(a, b, r0, r1, sides, col, cap = true) {
    let wx = b[0] - a[0], wy = b[1] - a[1], wz = b[2] - a[2]; const L = Math.hypot(wx, wy, wz) || 1; wx /= L; wy /= L; wz /= L;
    let ux, uy, uz; if (Math.abs(wy) < 0.9) { ux = wz; uy = 0; uz = -wx; } else { ux = 1; uy = 0; uz = 0; }   // u ⟂ w
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const vx = wy * uz - wz * uy, vy = wz * ux - wx * uz, vz = wx * uy - wy * ux;   // v = w x u
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const t = i / sides * 6.2832, c = Math.cos(t), s = Math.sin(t), nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s;
      ring.push([this._v(a[0] + nx * r0, a[1] + ny * r0, a[2] + nz * r0, nx, ny, nz, col), this._v(b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1, nx, ny, nz, col)]);
    }
    for (let i = 0; i < sides; i++) { const q0 = ring[i][0], q1 = ring[i + 1][0], q2 = ring[i + 1][1], q3 = ring[i][1]; this.I.push(q0, q1, q2, q0, q2, q3); }
    if (cap) {
      const cc = this._v(b[0], b[1], b[2], wx, wy, wz, col), rr = [];
      for (let i = 0; i <= sides; i++) { const t = i / sides * 6.2832, c = Math.cos(t), s = Math.sin(t); rr.push(this._v(b[0] + (ux * c + vx * s) * r1, b[1] + (uy * c + vy * s) * r1, b[2] + (uz * c + vz * s) * r1, wx, wy, wz, col)); }
      for (let i = 0; i < sides; i++) this.I.push(cc, rr[i], rr[i + 1]);
    }
  }
  mesh(mat, name) {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = name; return m;
  }
}

class StreetInfra {
  constructor(dr) {
    this.dr = dr; this.roads = dr.roads; this.hf = dr.hf; this.buildings = dr.buildings; this.atmo = dr.atmo;
    this.group = new THREE.Group(); this.group.name = 'infra'; dr.group.add(this.group);
    this.U = { uVH: { value: 900 } };
    this.cableMat = cableMaterial(this.U);
    this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 }); this.solidMat.name = 'infra_solid';
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, emissive: 0xfff0d6, emissiveIntensity: 0, roughness: 0.4 }); this.lampMat.name = 'infra_led';
    this.roadsIn = [...INFRA_ROADS.keys()].map(id => this.roads.list.find(r => r.id === id)).filter(Boolean);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of this.roadsIn) for (let i = 0; i < r.n3; i++) { x0 = Math.min(x0, r.p[i * 3]); x1 = Math.max(x1, r.p[i * 3]); z0 = Math.min(z0, r.p[i * 3 + 2]); z1 = Math.max(z1, r.p[i * 3 + 2]); }
    this.bb = [x0 - 22, z0 - 22, x1 + 22, z1 + 22]; this.c = [(x0 + x1) / 2, (z0 + z1) / 2];
    this.sig = null; this.pend = 0; this.stats = {}; this.built = false;
  }
  _arch() { return this.dr.arch || (typeof window !== 'undefined' && window.QA && window.QA.arch) || null; }
  near(x, z, pad = 3.5) {   // on/at one of the infra roads?
    const q = this.roads.query(x, z, pad + 2); if (!q) return false;
    for (const r of this.roadsIn) { const qq = this._dist(r, x, z); if (qq < r.w / 2 + pad) return true; }
    return false;
  }
  _dist(r, x, z) { const p = r.p; let best = 1e9; for (let i = 0; i < r.n3 - 1; i++) { const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az, L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; }
  update(cam) {
    const night = this.atmo.uNight.value; this.lampMat.emissiveIntensity = night * 5.5;
    if (Math.hypot(cam.x - this.c[0], cam.z - this.c[1]) > 520) return;
    const A = this._arch();
    const city = this.dr.scene.getObjectByName('city');
    const sig = (A && A.poles ? A.poles.length + ':' + (A.group.children.length) : 'na') + '|' + (city ? city.children.filter(c => this._cityNear(c)).map(c => c.name).join(',') : '');
    const now = performance.now();
    if (sig !== this.sig) { this.sig = sig; this.pend = now; return; }
    if (this.pend && now - this.pend > 1200 && (!A || !A.dirty)) { this.pend = 0; this.build(); }
    if (A && this.built) this._hideArch(A);
  }
  _cityNear(c) {
    const m = /city:(-?\d+)_(-?\d+)/.exec(c.name); if (!m) return false;
    const x = +m[1] * 250, z = +m[2] * 250, bb = this.bb;
    return !(x + 250 < bb[0] || x > bb[2] || z + 250 < bb[1] || z > bb[3]);
  }
  // collapse the ArchBlock's poles/street lights that stand on the infra roads; hide its wire mesh (re-drawn here)
  _hideArch(A) {
    for (const o of A.group.children) {
      if (o.name === 'arch:wires') { if (o.visible) o.visible = false; continue; }
      if (!o.isInstancedMesh || !/^kit:(utility_pole|street_light)/.test(o.name) || o.userData.infraHidden === o.instanceMatrix) continue;
      const C = o.userData.cull, src = C ? C.m : o.instanceMatrix.array, n = C ? C.n : o.count; let k = 0;
      for (let i = 0; i < n; i++) {
        const x = src[i * 16 + 12], z = src[i * 16 + 14];
        if (!this.near(x, z, 3.5)) continue;
        for (let j = 0; j < 16; j++) src[i * 16 + j] = 0; src[i * 16 + 12] = 1e5; src[i * 16 + 13] = -1e5; src[i * 16 + 14] = 1e5; src[i * 16 + 15] = 1; k++;
      }
      if (C) C.sig = null; else o.instanceMatrix.needsUpdate = true;
      o.userData.infraHidden = o.instanceMatrix; this.stats.archHidden = (this.stats.archHidden || 0) + k;
    }
  }
  _ground(x, z) {
    const A = this._arch(); let g = null;
    if (A && A.street && A.inZone && A.inZone(x, z)) { try { g = A.street.groundAt(x, z); } catch (e) { g = null; } }
    return g ?? this.dr._groundAt(x, z);
  }
  _crossCarr(a, b) {   // does the straight run a -> b pass over a carriageway at less than 4.75 m?
    for (const t of [0.25, 0.5, 0.75]) {
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t, q = this.roads.query(x, z, 0);
      if (q && q.road.kind === 0 && !q.road.alley && q.dist < q.road.w / 2 && y - q.y < 4.75) return true;
    }
    return false;
  }
  // largest sag <= sag whose catenary A->B stays >= CLEAR above every carriageway it crosses (-1 = none)
  _clearSag(A, B, sag, CLEAR = 4.75) {
    for (let k = 0; k < 7; k++, sag *= 0.55) {
      const s = k === 6 ? 0 : sag, pts = catenary(A, B, s, 12); let ok = true;
      for (let i = 3; i < pts.length - 3; i += 3) {
        const q = this.roads.query(pts[i], pts[i + 2], 0);
        if (q && q.road.kind === 0 && !q.road.alley && q.dist < q.road.w / 2 && pts[i + 1] - q.y < CLEAR) { ok = false; break; }
      }
      if (ok) return s;
    }
    return -1;
  }
  build() {
    const t0 = performance.now(), A = this._arch(), R = rng(20261215);
    for (const o of [...this.group.children]) { this.group.remove(o); o.geometry && o.geometry.dispose(); }
    // ---- wall probe: ArchBlock wall meshes + city cell meshes around the infra roads
    const W = new WallProbe(this.bb); let tris = 0;
    if (A) for (const o of A.group.children) if (o.isMesh && !o.isInstancedMesh && /^arch:(stucco|stuccoOld|concrete|stone|brick|wood|fork|bay|glass|shop_shutters)$/.test(o.name)) tris += W.addMesh(o);
    const city = this.dr.scene.getObjectByName('city');
    if (city) for (const c of city.children) if (this._cityNear(c)) c.traverse(m => { if (m.isMesh && !m.isInstancedMesh) tris += W.addMesh(m); });
    const t1 = performance.now();
    const CB = new CableBuf(), SB = new SolidBuf(), LB = new SolidBuf(), lamps = [];
    // spans over a carriageway keep >= 4.75 m above the road (drops cross the street ABOVE the GF signs, video 12-15 /
    // 12-30; the façade runs sit at 4.75 m). Sag is cut until the span clears; a span that cannot clear is dropped.
    // (2026-12-15 task 2: 87 cable samples hung 3.8-4.5 m over TCĐ / TBH.)
    const span = (a, b, sag, ...rest) => { const s = this._clearSag(a, b, sag); if (s >= 0) CB.span(a, b, s, ...rest); };
    // junction nodes (road ends) so poles keep out of junction mouths
    const nodes = [];
    for (const r of this.roads.list) {
      if (r.kind !== 0 || r.n3 < 2) continue;
      for (const i of [0, r.n3 - 1]) { const x = r.p[i * 3], z = r.p[i * 3 + 2]; if (x > this.bb[0] && x < this.bb[2] && z > this.bb[1] && z < this.bb[3]) nodes.push([x, z]); }
    }
    const nearNode = (x, z, d) => nodes.some(n => Math.hypot(n[0] - x, n[1] - z) < d);
    const poles = [];   // {x, y, z, ux, uz (road dir), sx, sz (toward road), H, road, s, kind}
    const fac = [];     // façade samples per road side: {road, side, s, hit, y (road), cx, cz}
    // ---- 1. façade samples every 2.5 m on both sides (rays at road + 4.9 m)
    for (const r of this.roadsIn) {
      const cfg = INFRA_ROADS.get(r.id), p = r.p, hw = r.w / 2; let acc = 0;
      const rs = { r, cfg, L: [], Rt: [], len: 0 };
      for (let i = 0; i < r.n3 - 1; i++) {
        const ax = p[i * 3], az = p[i * 3 + 2], L = Math.hypot(p[i * 3 + 3] - ax, p[i * 3 + 5] - az); if (L < 0.01) continue;
        const dx = (p[i * 3 + 3] - ax) / L, dz = (p[i * 3 + 5] - az) / L, nx = -dz, nz = dx;
        for (let u = Math.ceil(acc / 2.5) * 2.5 - acc; u < L; u += 2.5) {
          const cx = ax + dx * u, cz = az + dz * u, q = this.roads.query(cx, cz, 0.5), y = q ? q.y : this.dr._groundAt(cx, cz);
          for (const side of [1, -1]) {
            const h = W.cast(cx + nx * side * (hw - 0.6), y + 4.9, cz + nz * side * (hw - 0.6), nx * side, nz * side, 11);
            (side > 0 ? rs.L : rs.Rt).push({ s: acc + u, cx, cz, y, dx, dz, nx: nx * side, nz: nz * side, h, side });
          }
        }
        acc += L;
      }
      rs.len = acc; fac.push(rs);
    }
    // ---- 2. pole side per road + poles every 26-32 m at the kerb (or against the wall where there is no sidewalk)
    for (const rs of fac) {
      const { r, cfg } = rs; if (!cfg.poles) continue;
      let side = cfg.side;
      if (side === 'outer') { const m = rs.L[(rs.L.length / 2) | 0]; side = m && ((m.cx + m.nx * 5 - KHB_C[0]) ** 2 + (m.cz + m.nz * 5 - KHB_C[1]) ** 2 > (m.cx - m.nx * 5 - KHB_C[0]) ** 2 + (m.cz - m.nz * 5 - KHB_C[1]) ** 2) ? 1 : -1; }
      if (side === 'auto') side = rs.L.filter(f => f.h).length >= rs.Rt.filter(f => f.h).length ? 1 : -1;
      rs.poleSide = side;
      const S = side > 0 ? rs.L : rs.Rt, hw = r.w / 2;
      let next = 5 + R() * 6;
      for (const f of S) {
        if (f.s < next) continue;
        const kerb = hw + 0.4, wall = f.h ? f.h.d + (hw - 0.6) : 99;
        const off = wall < kerb + 0.6 ? Math.max(hw - 0.1, wall - 0.32) : kerb;
        const px = f.cx + f.nx * off, pz = f.cz + f.nz * off;
        if (nearNode(px, pz, 7) || (f.s > rs.len - 4)) continue;
        const gy = this._ground(px, pz);
        const kind = cfg.nm.startsWith('KHB') ? (R() < 0.55 ? 'square' : 'round') : (R() < 0.75 ? 'round' : 'square');
        const H = kind === 'square' ? 8.4 + R() * 0.8 : 8.6 + R() * 1.2;
        poles.push({ x: px, y: gy, z: pz, ux: f.dx, uz: f.dz, sx: -f.nx, sz: -f.nz, H, road: r, rs, s: f.s, kind, cfg, i: poles.length });
        next = f.s + 26 + R() * 6;
      }
    }
    // the ArchBlock's poles on other roads keep their kit model; they are re-wired below (arch:wires is hidden)
    const foreign = [];
    if (A && A.poles) for (const p of A.poles) if (!INFRA_ROADS.has(p.road.id)) foreign.push({ x: p.x, y: p.y, z: p.z, ux: p.dx, uz: p.dz, sx: -p.nx, sz: -p.nz, H: 8.6, road: p.road, kind: 'kit', foreign: true });
    // ---- 3. pole bodies + hardware
    const PC = { round: [0.66, 0.65, 0.62], square: [0.6, 0.59, 0.56] }, STEEL = [0.2, 0.21, 0.22], BOX = [0.55, 0.57, 0.56], CLOS = [0.04, 0.04, 0.045];
    const att = (P, h, o = 0) => [P.x + P.sx * o, P.y + h, P.z + P.sz * o];
    for (const P of poles) {
      const Rp = rng((P.x * 73 + P.z * 31) | 0), { x, y, z, H, ux, uz, sx, sz } = P, col = PC[P.kind].map(v => v * (0.92 + Rp() * 0.12));
      if (P.kind === 'round') SB.tube([x, y - 0.3, z], [x, y + H, z], 0.17, 0.095, 10, col);
      else SB.obox([x, y + H / 2 - 0.15, z], [ux, 0, uz], [0, 1, 0], [uz, 0, -ux], 0.13, H / 2 + 0.15, 0.11, col);
      // top crossarm with three insulators (MV) on ~half the poles
      if (Rp() < 0.55) {
        SB.obox([x, y + H - 0.35, z], [sx, 0, sz], [0, 1, 0], [sz, 0, -sx].map(v => -v), 0.8, 0.045, 0.045, STEEL);
        for (const o of [-0.7, 0, 0.7]) SB.tube([x + sx * o, y + H - 0.3, z + sz * o], [x + sx * o, y + H - 0.12, z + sz * o], 0.04, 0.03, 6, [0.72, 0.7, 0.66]);
        P.mv = true;
      }
      // telecom bundle clamp band + black closure (fibre joint) along the road
      P.hb = 5.5 + Rp() * 0.6;
      SB.tube([x, y + P.hb - 0.08, z], [x, y + P.hb + 0.08, z], 0.19, 0.19, 8, STEEL, false);
      if (Rp() < 0.6) { const o = 0.32; SB.tube([x + sx * o - ux * 0.35, y + P.hb - 0.25, z + sz * o - uz * 0.35], [x + sx * o + ux * 0.35, y + P.hb - 0.25, z + sz * o + uz * 0.35], 0.09, 0.09, 8, CLOS); }
      // grey junction / meter boxes at 2.2-3.2 m facing the sidewalk, with a vertical cable up to the bundle
      const nb = Rp() < 0.35 ? 0 : 1 + ((Rp() * 2.4) | 0);
      for (let k = 0; k < nb; k++) {
        const by = y + 2.3 + k * 0.62 + Rp() * 0.15, bx = x - sx * 0.2 + ux * (k % 2 ? 0.16 : -0.05), bz = z - sz * 0.2 + uz * (k % 2 ? 0.16 : -0.05);
        SB.ybox([bx, by, bz], ux, uz, 0.16 + Rp() * 0.06, 0.24 + Rp() * 0.08, 0.08, k ? [0.78, 0.78, 0.74] : BOX);
        CB.add([bx - sx * 0.02, by + 0.28, bz - sz * 0.02, x - sx * 0.12, y + P.hb - 0.15, z - sz * 0.12], 0.007, CAB.black);
      }
      // cables running down the pole to the boxes / ground (tight to the shaft)
      for (let k = 0; k < 1 + ((Rp() * 3) | 0); k++) { const a = Rp() * 6.28, ox = Math.cos(a) * 0.15, oz = Math.sin(a) * 0.15; CB.add([x + ox, y + 1.4 + Rp(), z + oz, x + ox * 0.9, y + P.hb, z + oz * 0.9], 0.008, CAB.black); }
      // slack coils hanging from the bundle (the dark tangles in the video)
      const nc = Rp() < 0.25 ? 0 : 1 + ((Rp() * 3) | 0);
      for (let k = 0; k < nc; k++) {
        const o = 0.25 + k * 0.08, a = (Rp() - 0.5) * 1.2, cu = Math.cos(a) * ux - Math.sin(a) * sx, cz2 = Math.cos(a) * uz - Math.sin(a) * sz;
        const rad = 0.18 + Rp() * 0.2;
        CB.coil([x + sx * o * (k % 2 ? -1 : 1) + ux * (Rp() - 0.5) * 0.4, y + P.hb - 0.15 - rad, z + sz * o * (k % 2 ? -1 : 1) + uz * (Rp() - 0.5) * 0.4], cu, cz2, rad, 2 + Rp() * 2, 0.006 + Rp() * 0.004, CAB.black, Rp);
      }
      // pole-mounted transformer on the first KHB pole of each road
      if (P.cfg.nm.startsWith('KHB') && !P.rs.trafo) {
        P.rs.trafo = true;
        const o = -0.55; SB.ybox([x + sx * o, y + 4.3, z + sz * o], ux, uz, 0.42, 0.55, 0.32, [0.5, 0.53, 0.52]);
        SB.obox([x + sx * o * 0.5, y + 3.7, z + sz * o * 0.5], [sx, 0, sz], [0, 1, 0], [sz, 0, -sx].map(v => -v), 0.45, 0.04, 0.3, STEEL);
        for (const k of [-0.2, 0, 0.2]) CB.span([x + sx * o + ux * k, y + 4.85, z + sz * o + uz * k], [x + ux * k * 3, y + H - 0.25, z + uz * k * 3], 0.15, 0.009, CAB.black, Rp, 0.01, 8);
      }
      // streetlight: curved arm toward the road + flat LED head
      if (Rp() < P.cfg.light) {
        const hy = y + H - 1.5, L = 1.7, tip = [x + sx * L, hy + 0.42, z + sz * L], mid = [x + sx * L * 0.55, hy + 0.32, z + sz * L * 0.55];
        SB.tube([x + sx * 0.12, hy, z + sz * 0.12], mid, 0.035, 0.032, 6, STEEL, false); SB.tube(mid, tip, 0.032, 0.03, 6, STEEL);
        const hc = [tip[0] + sx * 0.28, tip[1] - 0.02, tip[2] + sz * 0.28];
        SB.obox(hc, [sx, 0, sz], [0, 1, 0], [sz, 0, -sx].map(v => -v), 0.32, 0.05, 0.13, [0.36, 0.37, 0.38]);
        LB.obox([hc[0], hc[1] - 0.055, hc[2]], [sx, 0, sz], [0, 1, 0], [sz, 0, -sx].map(v => -v), 0.24, 0.012, 0.09, [1, 1, 1]);
        lamps.push([hc[0], hc[1] - 0.1, hc[2]]);
        CB.add([x + sx * 0.1, y + P.hb + 0.1, z + sz * 0.1, x + sx * 0.12, hy, z + sz * 0.12], 0.006, CAB.black);
      }
    }
    // ---- 4. pole-to-pole bundles (and across junctions to the next road's pole)
    const all = poles.concat(foreign), used = new Set();
    const bundle = (a, b, Rb, heavy) => {
      const D = Math.hypot(b.x - a.x, b.z - a.z);
      const ha = a.hb || 5.4, hb2 = b.hb || 5.4, n = heavy ? 7 + ((Rb() * 8) | 0) : 3 + ((Rb() * 4) | 0);
      // LV aerial bundled power cable (thick, twisted) above the telecom bundle
      span(att(a, (a.H || 8.6) - 1.05, 0.08), att(b, (b.H || 8.6) - 1.05, 0.08), 0.012 * D + 0.15, 0.016, CAB.black, Rb, 0.02);
      if (a.mv && b.mv) for (const o of [-0.7, 0, 0.7]) CB.span([a.x + a.sx * o, a.y + a.H - 0.1, a.z + a.sz * o], [b.x + b.sx * o, b.y + b.H - 0.1, b.z + b.sz * o], 0.01 * D + 0.1, 0.006, CAB.dark, Rb, 0, 14);
      for (let k = 0; k < n; k++) {
        const o = (Rb() - 0.5) * 0.3, dh = (Rb() - 0.5) * 0.35, loose = Rb() < 0.18;
        const sag = (loose ? 0.045 : 0.022) * D + Rb() * 0.35, r = Rb() < 0.2 ? 0.011 + Rb() * 0.006 : 0.0045 + Rb() * 0.0045;
        const col = Rb() < 0.08 ? CAB.grey : Rb() < 0.03 ? CAB.white : CAB.black;
        span(att(a, ha + dh, o), att(b, hb2 + dh, o), sag, r, col, Rb, loose ? 0.09 : 0.035);
      }
    };
    for (let i = 0; i < all.length; i++) {
      const a = all[i]; let best = null, bd = 1e9;
      for (let j = 0; j < all.length; j++) {
        if (j === i) continue; const b = all[j], d = Math.hypot(b.x - a.x, b.z - a.z);
        const same = b.road === a.road;
        if (same ? !(d < 46 && ((b.s ?? 0) > (a.s ?? 0) || (a.foreign && j > i))) : d > 38) continue;
        if (!same && (a.foreign && b.foreign)) continue;
        const key = Math.min(i, j) + ':' + Math.max(i, j); if (used.has(key)) continue;
        if (d < bd) { bd = d; best = [j, key]; }
      }
      if (best) { used.add(best[1]); bundle(a, all[best[0]], rng(i * 977 + best[0]), !a.foreign); }
    }
    // ---- 5. façade runs: 2-5 cables along each façade row just above the ground-floor signs
    const runPts = [];   // {x,y,z,nx,nz,rs,f} attach points usable by drops
    for (const rs of fac) for (const S of [rs.L, rs.Rt]) {
      let run = [];
      const flush = () => {
        if (run.length >= 2) {
          const Rr = rng((run[0].x * 13 + run[0].z * 7) | 0), nC = 2 + ((Rr() * 4) | 0);
          for (let k = 0; k < nC; k++) {
            const off = 0.1 + Rr() * 0.18, dh = -k * (0.05 + Rr() * 0.05) + (Rr() - 0.5) * 0.06, r = Rr() < 0.25 ? 0.009 : 0.0045 + Rr() * 0.003, col = Rr() < 0.1 ? CAB.grey : CAB.black;
            const pts = [];
            for (let i = 0; i < run.length; i++) {
              const a = run[i], A0 = [a.x + a.nx * off, a.y + dh, a.z + a.nz * off];
              if (i === 0) pts.push(...A0);
              if (i < run.length - 1) { const b = run[i + 1], B0 = [b.x + b.nx * off, b.y + dh, b.z + b.nz * off], gap = Math.hypot(B0[0] - A0[0], B0[2] - A0[2]); const seg = catenary(A0, B0, 0.02 + gap * 0.012 + Rr() * 0.04, 4); pts.push(...seg.slice(3)); }
            }
            CB.add(pts, r, col);
          }
          for (const a of run) runPts.push(a);
        }
        run = [];
      };
      let prev = null;
      for (const f of S) {
        if (!f.h) { if (prev && f.s - prev.s > 7.6) { flush(); prev = null; } continue; }
        const yy = f.y + 4.75 + (rng((f.h.x * 9 + f.h.z * 5) | 0)() - 0.5) * 0.12;
        const pt = { x: f.h.x, y: yy, z: f.h.z, nx: f.h.nx, nz: f.h.nz, rs, f };
        if (prev && (Math.hypot(pt.x - prev.x, pt.z - prev.z) > 7.6 || Math.abs(f.h.d - prev.f.h.d) > 2.2 || this._crossCarr(prev, pt))) flush();
        // (a run never jumps across a carriageway mouth: it hung 3.4 m over the TCĐ-lower junction, task 2 check)
        run.push(pt); prev = pt;
      }
      flush();
    }
    // ---- 6. service drops: from the nearest pole to façade points on both rows (they cross the street)
    for (const a of runPts) {
      const Rd = rng((a.x * 31 + a.z * 17) | 0); if (Rd() > 0.34) continue;
      let best = null, bd = 30; for (const P of poles) { const d = Math.hypot(P.x - a.x, P.z - a.z); if (d < bd && d > 1.5) { bd = d; best = P; } }
      if (!best) continue;
      const n = 1 + ((Rd() * (bd > 8 ? 4 : 2)) | 0), heavy = bd > 8 && Rd() < 0.35;
      for (let k = 0; k < n + (heavy ? 3 : 0); k++) {
        const B = [a.x + a.nx * (0.12 + Rd() * 0.1), a.y + (Rd() - 0.3) * 0.5 + (heavy ? 0.4 : 0), a.z + a.nz * (0.12 + Rd() * 0.1)];
        span(att(best, best.hb - 0.1 + (Rd() - 0.5) * 0.3, (Rd() - 0.5) * 0.2), B, 0.12 + bd * (0.012 + Rd() * 0.02), Rd() < 0.15 ? 0.009 : 0.004 + Rd() * 0.003, Rd() < 0.06 ? CAB.white : CAB.black, Rd, 0.04);
      }
    }
    // the ArchBlock's festoon strings (were in arch:wires)
    if (A && A.festoonWire) for (const [a, b, sag] of A.festoonWire) CB.span(a, b, sag, 0.005, CAB.dark, R, 0, 10);
    // foreign-road shop drops (the ArchBlock's rule: each shopfront to its nearest pole) for roads outside INFRA_ROADS
    if (A && A.fronts) for (const f of A.fronts) {
      if (this.near(f.p[0], f.p[2], 4)) continue;
      let best = null, bd = 40; for (const p of foreign) { const d = Math.hypot(p.x - f.p[0], p.z - f.p[2]); if (d < bd) { bd = d; best = p; } }
      if (best) span([best.x, best.y + 5.4, best.z], [f.p[0] + f.e.nx * 0.1, f.y + 4.6, f.p[2] + f.e.nz * 0.1], 0.3, 0.006, CAB.black, R, 0.02, 10);
    }
    // ---- 7. AC outdoor units on upper floors (rays at the floor heights; units only where the wall is in the façade plane)
    let nAC = 0;
    for (const rs of fac) for (const S of [rs.L, rs.Rt]) for (const f of S) {
      if (!f.h) continue; const Ra = rng((f.h.x * 57 + f.h.z * 91) | 0); if (Ra() > 0.2) continue;
      const fl = 1 + ((Ra() * 3) | 0), yy = f.y + 3.6 + (fl - 1) * 3.2 + 1.0 + Ra() * 0.5;
      const h = W.cast(f.cx + f.nx * (f.h.d * 0.3), yy, f.cz + f.nz * (f.h.d * 0.3), f.nx, f.nz, f.h.d + 1.5);
      if (!h || Math.abs(h.d + f.h.d * 0.3 - f.h.d) > 0.45) continue;
      const hUp = W.cast(f.cx + f.nx * (f.h.d * 0.3), yy + 0.9, f.cz + f.nz * (f.h.d * 0.3), f.nx, f.nz, f.h.d + 1.5); if (!hUp) continue;   // wall continues above (not a parapet top)
      const ux = -h.nz, uz = h.nx, out = 0.17, c = [h.x + h.nx * out, yy, h.z + h.nz * out];
      SB.obox(c, [ux, 0, uz], [0, 1, 0], [h.nx, 0, h.nz], 0.4, 0.27, 0.13, [0.84, 0.84, 0.81].map(v => v * (0.9 + Ra() * 0.1)));
      // fan grille (dark octagon look: two crossed thin boxes) + side valve cover
      SB.obox([c[0] + h.nx * 0.131 - ux * 0.07, yy, c[2] + h.nz * 0.131 - uz * 0.07], [ux, 0, uz], [0, 1, 0], [h.nx, 0, h.nz], 0.2, 0.2, 0.004, [0.12, 0.12, 0.12]);
      // L brackets
      for (const s of [-0.3, 0.3]) {
        SB.obox([h.x + ux * s + h.nx * 0.2, yy - 0.29, h.z + uz * s + h.nz * 0.2], [h.nx, 0, h.nz], [0, 1, 0], [-ux, 0, -uz], 0.21, 0.018, 0.018, STEEL);
        SB.tube([h.x + ux * s + h.nx * 0.02, yy - 0.62, h.z + uz * s + h.nz * 0.02], [h.x + ux * s + h.nx * 0.38, yy - 0.3, h.z + uz * s + h.nz * 0.38], 0.012, 0.012, 4, STEEL, false);
      }
      // insulated pipe into the wall + drain hose
      const pe = [c[0] + ux * 0.42 - h.nx * 0.05, yy + 0.08, c[2] + uz * 0.42 - h.nz * 0.05];
      CB.add([...pe, pe[0] + ux * 0.12 - h.nx * 0.1, pe[1] + 0.1, pe[2] + uz * 0.12 - h.nz * 0.1, h.x + ux * 0.62 + h.nx * 0.03, yy + 0.55, h.z + uz * 0.62 + h.nz * 0.03], 0.018, CAB.pipe);
      CB.add([c[0] - ux * 0.3, yy - 0.28, c[2] - uz * 0.3, c[0] - ux * 0.32 + h.nx * 0.05, yy - 0.9 - Ra() * 0.6, c[2] - uz * 0.32 + h.nz * 0.05], 0.006, CAB.black);
      nAC++;
    }
    const cm = CB.mesh(this.cableMat);
    if (cm) { cm.onBeforeRender = (rdr) => { const rt = rdr.getRenderTarget(); this.U.uVH.value = rt ? rt.height : rdr.getDrawingBufferSize(this._v2 || (this._v2 = new THREE.Vector2())).y; }; this.group.add(cm); }
    const sm = SB.mesh(this.solidMat, 'infra:solid'); if (sm) { sm.castShadow = true; sm.receiveShadow = true; this.group.add(sm); }
    const lm = LB.mesh(this.lampMat, 'infra:led'); if (lm) this.group.add(lm);
    this.group.userData.lamps = lamps;
    this.dbg = { poles, foreign };   // QA checks (pole bases, clearances): DRESSING2_REPORT.md task 2
    if (A) for (const o of A.group.children) if (o.isInstancedMesh) o.userData.infraHidden = null;   // re-check the arch instances
    this.built = true;
    this.stats = { ms: +(performance.now() - t0).toFixed(1), probeMs: +(t1 - t0).toFixed(1), wallTris: tris, poles: poles.length, foreignPoles: foreign.length, lamps: lamps.length, ac: nAC,
      runPts: runPts.length, cableVerts: CB.n, cableTris: CB.I.length / 3, solidTris: SB.I.length / 3, sides: Object.fromEntries(fac.map(rs => [rs.r.id, rs.poleSide ?? 0])) };
    console.log('[infra] built', JSON.stringify(this.stats));
  }
}

export class StreetDressing {
  constructor({ scene, hf, roads, buildings, atmo, landmarks }) {
    this.scene = scene; this.hf = hf; this.roads = roads; this.buildings = buildings; this.atmo = atmo; this.landmarks = landmarks;
    this.group = new THREE.Group(); this.group.name = 'dressing'; scene.add(this.group);
    this.cells = new Map(); this.S = 125; this.R = 380;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffc88a, emissiveIntensity: 0 });
    this.wireMat = new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85 });
    const tex = signAtlas();
    this.signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
    this.awnMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
    this.parked = new ParkedBikes(this.group);
    this.market = new MarketLife({ scene, roads, atmo, parked: this.parked, group: this.group });   // Chợ Đà Lạt front: parked row + people
    this.infra = INFRA_ON ? new StreetInfra(this) : null;   // street-infra (?infra=1): TCĐ / TBH / Khu Hòa Bình poles + cables + AC
    this._segGrid();   // perf 19/12: road segment grids (~25 ms once, at load instead of during play)
  }
  update(cam) {
    const S = this.S;
    for (const [k, c] of this.cells) { const [i, j] = k.split(',').map(Number); if (Math.hypot((i + .5) * S - cam.x, (j + .5) * S - cam.z) > this.R + 150) { this.group.remove(c); c.traverse(o => o.geometry && o.geometry.dispose()); this.cells.delete(k); this.parked.remove(k); } }
    // perf 19/12: ONE cell per frame, nearest first. (The old `if (++built >= 2) break` only left the inner loop, so a
    // fresh area built 2 cells per ROW in one frame: 150-220 ms frames after a teleport. Same cells, same content.)
    let pick = null, pd = 1e9;
    for (let j = Math.floor((cam.z - this.R) / S); j <= Math.floor((cam.z + this.R) / S); j++) for (let i = Math.floor((cam.x - this.R) / S); i <= Math.floor((cam.x + this.R) / S); i++) {
      const k = i + ',' + j; if (this.cells.has(k)) continue;
      const d = Math.hypot((i + .5) * S - cam.x, (j + .5) * S - cam.z);
      if (d > this.R || d >= pd) continue;
      // wait until building cell containing it is loaded
      const bk = Math.floor((i + .5) * S / 250) + '_' + Math.floor((j + .5) * S / 250);
      if (this.buildings.index && this.buildings.index.cells.some(c => c[0] + '_' + c[1] === bk) && !this.buildings.cells.has(bk)) continue;
      pick = [i, j, k]; pd = d;
    }
    if (pick) { const g = this._build(pick[0], pick[1]); this.group.add(g); this.cells.set(pick[2], g); }
    const night = this.atmo.uNight.value;
    this.lampMat.emissiveIntensity = night * 6; this.signMat.emissiveIntensity = night * 0.35;
    this.market.update(cam);
    if (this.infra) { try { this.infra.update(cam); } catch (e) { console.error("[infra] disabled after error", e); this.infra = null; } }
    this.parked.update(cam);
  }
  // hero-detail region (the ArchBlock dresses its own street there): circle {x, z, r} or an optional polygon .poly
  _inSkip(x, z) {
    const H = this.skip; if (!H) return false;
    if (H.poly && H.poly.length) return pip(H.poly, x, z);
    return (x - H.x) ** 2 + (z - H.z) ** 2 < (H.r + 8) ** 2;
  }
  // inside a vehicle carriageway (kind 0, not an alley) of ANY road, with a margin
  // perf 19/12: spatial grids over the road segments, built once. The old code scanned all ~196 k segments for every
  // pole (_onCarriageway ~0.8 ms each, 10-45 ms per cell) and for every cell (segsIn ~4 ms): the hitch when flying to a
  // new area. The grids only return candidates; the tests below are unchanged, so the dressing is identical.
  _segGrid() {
    const R = this.roads;
    if (this._sg && this._sg.n === R.list.length) return this._sg;
    const S = this.S, G = 32, PAD = 1.0, mid = new Map(), cw = new Map();
    for (const r of R.list) {
      if (r.kind !== 0 || r.n3 < 2) continue;
      const p = r.p, isMid = r.rank >= 1 && !r.b, isCw = !r.alley, hw = r.w / 2 + PAD;
      for (let i = 0; i < r.n3 - 1; i++) {
        const ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5];
        if (isMid) { const k = Math.floor((ax + bx) / 2 / S) * 100003 + Math.floor((az + bz) / 2 / S); let a = mid.get(k); if (!a) mid.set(k, a = []); a.push([r, i]); }
        if (isCw) {
          const i0 = Math.floor((Math.min(ax, bx) - hw) / G), i1 = Math.floor((Math.max(ax, bx) + hw) / G), j0 = Math.floor((Math.min(az, bz) - hw) / G), j1 = Math.floor((Math.max(az, bz) + hw) / G);
          for (let gi = i0; gi <= i1; gi++) for (let gj = j0; gj <= j1; gj++) { const k = gi * 100003 + gj; let a = cw.get(k); if (!a) cw.set(k, a = []); a.push(r, i); }
        }
      }
    }
    return (this._sg = { n: R.list.length, mid, cw, G, PAD });
  }
  _onCarriageway(x, z, pad = 0) {
    const SG = this._segGrid();
    if (pad <= SG.PAD) {
      const a = SG.cw.get(Math.floor(x / SG.G) * 100003 + Math.floor(z / SG.G)); if (!a) return false;
      for (let q = 0; q < a.length; q += 2) {
        const r = a[q], i = a[q + 1], p = r.p, hw = r.w / 2 + pad;
        const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az;
        const L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < hw) return true;
      }
      return false;
    }
    for (const r of this.roads.list) {   // pad wider than the grid margin: old full scan
      if (r.kind !== 0 || r.alley || r.n3 < 2) continue;
      const p = r.p, hw = r.w / 2 + pad;
      for (let i = 0; i < r.n3 - 1; i++) {
        const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az;
        if (Math.min(ax, ax + dx) - hw > x || Math.max(ax, ax + dx) + hw < x || Math.min(az, az + dz) - hw > z || Math.max(az, az + dz) + hw < z) continue;
        const L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < hw) return true;
      }
    }
    return false;
  }
  // walking surface under a parked bike: road ribbon / raised sidewalk (roads.js lift + 0.16 m kerb) or terrain
  _groundAt(x, z) {   // rendered ground: terrain mesh, carriageway (roads._surfY, which follows the terrain mesh) or sidewalk top
    const R = this.roads; let y = R.meshY(x, z);
    const q = R.query(x, z, 3);
    if (q) {
      const r = q.road, hw = r.w / 2, side = r.hasSide ? (r.rank >= 5 ? 2.6 : 1.6) : 0, p = r.p, i = q.seg;
      if (q.dist <= hw) y = Math.max(y, r.stp || r.alley ? q.y : R._surfY(r, i, q.t, x, z));
      else if (side && q.dist <= hw + side && !r.stp && !r.alley) {   // roads.js: sidewalk = centreline surface + 0.16
        const cx = p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * q.t, cz = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * q.t;
        y = Math.max(y, R._surfY(r, i, q.t, cx, cz) + 0.16);
      }
    }
    return y;
  }
  // a row of parked motorbikes along one shopfront edge, nose-in / tail to the road (refs 21 §5, 13 §C): in the centre
  // 75 % of shopfronts are 60-90 % filled at 0.8 m pitch, so neighbouring frontages read as rows of 8-20; elsewhere a few.
  _bikeRow(best, rr, core, out, fallback) {
    const { ax, az, bx, bz, L, ox, oz, q } = best, r = q.road, p = r.p, i = q.seg;
    if (rr() > (core ? 0.75 : 0.4)) return;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, sx = p[i * 3], sz = p[i * 3 + 2], dx = p[i * 3 + 3] - sx, dz = p[i * 3 + 5] - sz;
    const t = Math.min(1, Math.max(0, ((mx - sx) * dx + (mz - sz) * dz) / (dx * dx + dz * dz || 1)));
    const gap = Math.hypot(mx - sx - t * dx, mz - sz - t * dz) - r.w / 2;   // wall to road edge
    if (gap < 1.4) return;
    const pitch = 0.8, usable = L - 0.6; if (usable < 0.5) return;
    const nMax = Math.floor(usable / pitch) + 1;
    const n = Math.min(nMax, core ? Math.max(1, Math.round(usable * (0.6 + rr() * 0.3) / pitch) + 1) : 1 + ((rr() * 3) | 0));
    const s0 = 0.3 + (usable - (n - 1) * pitch) * rr(), ux = (bx - ax) / L, uz = (bz - az) / L, yaw = Math.atan2(ox, oz);
    const types = bikeTypes();
    for (let k = 0; k < n; k++) {
      const s = s0 + k * pitch + (rr() - 0.5) * 0.08;
      const type = pickBikeType(rr), ti = types.indexOf(type), off = 0.3 + (ti >= 0 ? this.parked.front(ti) : 0.95) + rr() * 0.15;
      const x = ax + ux * s + ox * off, z = az + uz * s + oz * off;
      if (this._inSkip(x, z)) continue;
      const y = this._groundAt(x, z), hr = yaw + (rr() - 0.5) * 0.16;
      if (ti < 0) { fallback(x, y, z, hr); continue; }   // bike assets missing: old box stand-ins
      out.push({ x, y, z, yaw: hr, lean: rr() < 0.55 ? 0.08 + rr() * 0.05 : 0, t: ti, c: new THREE.Color(bikeColor(type, rr)) });
    }
  }
  _build(ci, cj) {
    const S = this.S, x0 = ci * S, z0 = cj * S, r = rng(ci * 92821 ^ cj * 68917);
    const P = [], C = [], N = [], I = []; const wires = []; const lamps = []; const signs = []; const awn = { P: [], C: [], I: [] };
    const hf = this.hf, bikes = []; this.parked.ready();
    const box = (cx, cy, cz, sx, sy, sz, rot, col) => { // oriented box
      const c = Math.cos(rot), s = Math.sin(rot), b = P.length / 3;
      const pts = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      const faces = [[0, 3, 2, 1, 0, 0, -1], [4, 5, 6, 7, 0, 0, 1], [0, 4, 7, 3, -1, 0, 0], [1, 2, 6, 5, 1, 0, 0], [3, 7, 6, 2, 0, 1, 0], [0, 1, 5, 4, 0, -1, 0]];
      for (const f of faces) {
        const nb = P.length / 3; const nx = f[4] * c + f[6] * s, nz = -f[4] * s + f[6] * c;
        for (let q = 0; q < 4; q++) { const p = pts[f[q]]; const lx = p[0] * sx / 2, ly = p[1] * sy / 2, lz = p[2] * sz / 2; P.push(cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c); C.push(...col); N.push(nx, f[5], nz); }
        I.push(nb, nb + 1, nb + 2, nb, nb + 2, nb + 3);
      }
    };
    const boxBike = (px, gy, pz, hr) => {   // fallback only when no bike asset loaded
      const col = [[0.7, 0.1, 0.1], [0.1, 0.1, 0.1], [0.85, 0.85, 0.85], [0.15, 0.3, 0.6], [0.5, 0.5, 0.5]][(r() * 5) | 0];
      box(px, gy + 0.55, pz, 0.34, 0.5, 1.4, hr, col); box(px, gy + 0.85, pz, 0.3, 0.1, 0.7, hr, [0.08, 0.08, 0.08]); box(px, gy + 0.25, pz, 0.1, 0.48, 1.5, hr, [0.06, 0.06, 0.06]);
    };
    const segsIn = [];
    for (const [rd, i] of (this._segGrid().mid.get(ci * 100003 + cj) || [])) {   // perf 19/12: grid lookup, same order as the old full scan
      const p = rd.p, mx = (p[i * 3] + p[i * 3 + 3]) / 2, mz = (p[i * 3 + 2] + p[i * 3 + 5]) / 2;
      if (mx >= x0 && mx < x0 + S && mz >= z0 && mz < z0 + S) segsIn.push([rd, i]);
    }
    // ---- utility poles + wires along roads (one side), street lights on major roads
    const done = new Set();
    for (const [rd, i] of segsIn) {
      if (!(rd.urban || rd.rank >= 3)) continue;
      if (this.infra && INFRA_ROADS.has(rd.id)) continue;   // these roads are wired by StreetInfra
      const p = rd.p, ax = p[i * 3], ay = p[i * 3 + 1], az = p[i * 3 + 2], bx = p[i * 3 + 3], by = p[i * 3 + 4], bz = p[i * 3 + 5];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
      rd._acc = (rd._acc || 0);
      const spacing = 30;
      let s0 = (spacing - (rd._acc % spacing)) % spacing;
      for (let s = s0; s < L; s += spacing) {
        // Poles stand AT THE KERB (video QEwy90 12-15/12-30 TCĐ, 10-10 KHB: refs/32 STREET_INFRA_REPORT.md), 0.35 m
        // behind the carriageway edge on roads with a sidewalk, 0.6 m off the edge elsewhere. (They used to stand 2 m
        // back: inside awnings, ground-floor canopies and the market block, 2026-12-15 task 2 check.)
        const side = (rd.id % 2 ? 1 : -1), off = rd.w / 2 + (rd.hasSide && !rd.alley ? 0.35 : 0.6);
        const px = ax + dx * s + nx * off * side, pz = az + dz * s + nz * off * side;
        const key = Math.round(px / 4) + ',' + Math.round(pz / 4); if (done.has(key)) continue; done.add(key);
        if (this.buildings.collide(px, pz, 0.3)) continue;
        if (this._onCarriageway(px, pz, 0.3)) continue;   // never on a carriageway (junction mouths, crossing roads)
        const ph = this.landmarks && this.landmarks.ctx && this.landmarks.ctx.phys;
        if (ph && ph.collide(px, pz, 0.35, this._groundAt(px, pz))) continue;   // against landmark / hero walls
        // base on the RENDERED ground (sidewalk top / road ribbon / terrain); min(terrain, road) buried poles 0.5-2 m
        const gy = this._groundAt(px, pz);   // (a down-ray probe for awnings / ArchBlock terraces worked but cost ~100 ms per cell: not kept, see DRESSING2_REPORT.md)
        const H = 8.5;
        box(px, gy + H / 2, pz, 0.26, H, 0.26, 0, [0.62, 0.61, 0.58]);                     // concrete pole
        box(px, gy + H - 0.6, pz, 1.4, 0.1, 0.1, Math.atan2(dx, dz) + Math.PI / 2, [0.3, 0.3, 0.3]); // cross arm
        if (r() < 0.25) box(px + nx * side * 0.4, gy + H - 2.2, pz + nz * side * 0.4, 0.5, 0.8, 0.5, 0, [0.45, 0.47, 0.45]); // transformer/box
        rd._poles = rd._poles || []; rd._poles.push([px, gy + H - 0.7, pz]);
        if ((rd.rank >= 5 && r() < 0.8) || (rd.rank >= 3 && r() < 0.45)) { // street light arm toward road
          const lx = px - nx * side * 1.8, lz = pz - nz * side * 1.8;
          box((px + lx) / 2, gy + 7.6, (pz + lz) / 2, 0.08, 0.08, 1.9, Math.atan2(nx, nz), [0.3, 0.3, 0.3]);
          lamps.push([lx, gy + 7.5, lz]);
        }
      }
      rd._acc += L;
    }
    // wires between consecutive poles of the same road (several sagging cables + tangles)
    for (const [rd] of segsIn) {
      if (!rd._poles || rd._wired) continue; rd._wired = true;
      const pl = rd._poles;
      for (let k = 0; k < pl.length - 1; k++) {
        const a = pl[k], b = pl[k + 1]; const d = Math.hypot(b[0] - a[0], b[2] - a[2]); if (d > 45) continue;
        const nCab = 3 + ((r() * 4) | 0);
        for (let c = 0; c < nCab; c++) {
          const oy = -c * 0.18, sag = 0.4 + r() * 0.6 + c * 0.05, ox = (r() - 0.5) * 0.6;
          let prev = null;
          for (let t = 0; t <= 1.0001; t += 0.125) {
            const x = a[0] + (b[0] - a[0]) * t + ox, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t + oy - Math.sin(Math.PI * t) * sag;
            if (prev) wires.push(...prev, x, y, z); prev = [x, y, z];
          }
        }
      }
      rd._poles = null;
    }
    for (const [rd] of segsIn) { rd._wired = false; rd._acc = 0; }
    // ---- frontages: signs/awnings (tube houses), fences/gates/retaining walls (houses & villas)
    const seen = new Set();
    for (const key of [...this.buildings.cells.keys()]) {
      const cell = this.buildings.cells.get(key); if (!cell) continue;
      for (const b of cell.list) {
        if (!b.xs || b.skip || seen.has(b) || b.style === 3) continue;
        if (b.cx < x0 || b.cx >= x0 + S || b.cz < z0 || b.cz >= z0 + S) continue;
        seen.add(b);
        const xs = b.xs, n = xs.length / 2;
        let best = null;
        for (let e = 0; e < n; e++) {
          const ax = xs[e * 2], az = xs[e * 2 + 1], bx = xs[(e + 1) % n * 2], bz = xs[(e + 1) % n * 2 + 1];
          const L = Math.hypot(bx - ax, bz - az); if (L < 2.5) continue;
          const mx = (ax + bx) / 2, mz = (az + bz) / 2, ox = (bz - az) / L, oz = -(bx - ax) / L; // outward normal
          for (const d of [3, 6, 10]) { const q = this.roads.query(mx + ox * d, mz + oz * d, 0.5); if (q && q.road.kind === 0) { if (!best || d < best.d) best = { e, ax, az, bx, bz, L, ox, oz, d, q }; break; } }
        }
        if (!best) continue;
        const { ax, az, bx, bz, L, ox, oz, d, q } = best;
        const rot = Math.atan2(bx - ax, bz - az);
        const rr = rng((b.id || Math.floor(b.cx * 31 + b.cz * 17)) >>> 0);
        const shopfront = b.style === 0 && L < 14;
        // parked motorbikes at shopfronts of tube houses / inferred lots on urban streets (with or without city models)
        if (shopfront && q.road.urban && q.road.kind === 0) this._bikeRow(best, rr, Math.hypot(b.cx, b.cz) < CORE_R && hf.coverAt(b.cx, b.cz) === 50, bikes, boxBike);
        // signs/awnings are modelled per shopfront by Blender (build_city.py) when the city models are loaded
        if (shopfront && !b.pitched && !(this.buildings.city && !b.hero)) {
          // signboard above ground floor + optional awning
          if (rr() < 0.8) signs.push({ x: (ax + bx) / 2 + ox * 0.12, y: b.floor0 + 3.2, z: (az + bz) / 2 + oz * 0.12, rot: Math.atan2(ox, oz), w: Math.min(L * 0.85, 6), idx: (rr() * 32) | 0 });
          if (rr() < 0.55) {
            const cols = [[0.75, 0.15, 0.12], [0.15, 0.35, 0.6], [0.2, 0.45, 0.25], [0.85, 0.65, 0.1], [0.85, 0.85, 0.82]], col = cols[(rr() * cols.length) | 0];
            const y0 = b.floor0 + 2.75, base = awn.P.length / 3, dep = 1.4;
            awn.P.push(ax, y0, az, bx, y0, bz, bx + ox * dep, y0 - 0.5, bz + oz * dep, ax + ox * dep, y0 - 0.5, az + oz * dep);
            for (let k = 0; k < 4; k++) awn.C.push(...col);
            awn.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        } else if (b.style === 1 || b.style === 2 || (b.style === 0 && L >= 14)) {
          // front boundary: fence/gate on the line between building and road edge, retaining wall if level differs
          const setback = Math.max(0.6, d - q.road.w / 2 - 0.4);
          const fx = ox * setback, fz = oz * setback;
          const A = [ax + fx - (bx - ax) / L * 2, az + fz - (bz - az) / L * 2], B = [bx + fx + (bx - ax) / L * 2, bz + fz + (bz - az) / L * 2];
          const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const roadY = q.y - 0.1, lotY = b.floor0;
          const diff = lotY - roadY;
          const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
          const wallCol = rr() < 0.5 ? [0.88, 0.85, 0.78] : [0.78, 0.74, 0.66];
          // The line runs along the whole building edge (+2 m each end), so on a corner lot or a skewed edge it used to
          // cut straight across a carriageway, an alley or a sidewalk (white walls across Tản Đà at x -336, and a gate +
          // pillar standing in Hẻm 16 Nguyễn Khắc Nhu). Keep only the parts of the line that are off every road.
          const offRoad = (x, z) => {
            if (this.roads.query(x, z, 0.3)) return false;
            const q = this.roads.query(x, z, 2.9);
            return !(q && q.road.hasSide && !q.road.alley && q.dist <= q.road.w / 2 + (q.road.rank >= 5 ? 2.6 : 1.6) + 0.3);
          };
          const nS = Math.max(2, Math.ceil(len / 0.5)), ok = [];
          for (let k = 0; k <= nS; k++) ok.push(offRoad(A[0] + (B[0] - A[0]) * k / nS, A[1] + (B[1] - A[1]) * k / nS));
          const free = [];   // [s0, s1] intervals (fractions of len) that are clear of roads
          for (let k = 0; k < nS; k++) if (ok[k] && ok[k + 1]) { if (free.length && free[free.length - 1][1] === k / nS) free[free.length - 1][1] = (k + 1) / nS; else free.push([k / nS, (k + 1) / nS]); }
          const clip = (s0, s1) => free.map(([f0, f1]) => [Math.max(s0, f0), Math.min(s1, f1)]).filter(([a, c]) => (c - a) * len > 0.4);
          // box(): local z runs along (sin rot, cos rot) = the frontage line A->B, local x across it. Lengths along the
          // line therefore go in sz. (Until 2026-12-15 they went in sx, so every front wall/railing/gate leaf/retaining
          // wall stood PERPENDICULAR to its frontage and reached len/2 into the street: the pale bars across Đặng Thái
          // Thân at the Apex gate, Tản Đà x -336, Hẻm 16 NKKN. The road clip below tested the A->B line, not the box.)
          if (Math.abs(diff) > 0.7) {
            // stone retaining wall from the lower level up to the upper level
            const lo = Math.min(lotY, roadY), hi = Math.max(lotY, roadY);
            for (const [s0, s1] of clip(0, 1)) box(A[0] + (B[0] - A[0]) * (s0 + s1) / 2, (lo + hi) / 2 - 0.2, A[1] + (B[1] - A[1]) * (s0 + s1) / 2, 0.45, hi - lo + 0.4, len * (s1 - s0), rot, [0.48, 0.46, 0.42]);
          }
          const baseY = Math.max(lotY, roadY);
          const gateW = Math.min(3.2, len * 0.4), gt = 0.35 + rr() * 0.3;
          const gateOk = clip(gt - gateW / len / 2 - 0.4 / len, gt + gateW / len / 2 + 0.4 / len).some(([a, c]) => (c - a) * len >= gateW + 0.79);
          // low wall + railing on each side of the gate
          for (const [s0, s1] of [[0, gt - gateW / len / 2], [gt + gateW / len / 2, 1]].flatMap(([a, c]) => clip(a, c))) {
            if (s1 <= s0) continue;
            const cx = A[0] + (B[0] - A[0]) * (s0 + s1) / 2, cz = A[1] + (B[1] - A[1]) * (s0 + s1) / 2, wl = len * (s1 - s0);
            box(cx, baseY + 0.45, cz, 0.22, 0.9, wl, rot, wallCol);
            box(cx, baseY + 1.45, cz, 0.05, 0.05, wl, rot, [0.15, 0.17, 0.16]);
            for (let k = 0; k < wl; k += 0.18) { const t = (s0 * len + k) / len; box(A[0] + (B[0] - A[0]) * t, baseY + 1.2, A[1] + (B[1] - A[1]) * t, 0.03, 0.5, 0.03, rot, [0.12, 0.14, 0.13]); }
          }
          // gate leaves (painted steel), only where the whole gate + its pillars stand off the roads
          if (!gateOk) continue;
          const gx = A[0] + (B[0] - A[0]) * gt, gz = A[1] + (B[1] - A[1]) * gt;
          const gc = [[0.12, 0.3, 0.22], [0.1, 0.1, 0.1], [0.45, 0.12, 0.1], [0.75, 0.72, 0.6]][(rr() * 4) | 0];
          box(gx, baseY + 0.95, gz, 0.07, 1.9, gateW, rot, gc);
          for (const sd of [-1, 1]) box(gx + (B[0] - A[0]) / len * sd * (gateW / 2 + 0.2), baseY + 1.1, gz + (B[1] - A[1]) / len * sd * (gateW / 2 + 0.2), 0.4, 2.2, 0.4, rot, wallCol);
          b.gate = { x: gx, z: gz, y: baseY, rot, nx: ox, nz: oz };
        }
      }
    }
    const grp = new THREE.Group(); grp.userData.lamps = lamps;
    if (I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); }
    if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); grp.add(new THREE.LineSegments(g, this.wireMat)); }
    if (lamps.length) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.15, 0.3), this.lampMat, lamps.length); lamps.forEach((l, k) => im.setMatrixAt(k, new THREE.Matrix4().makeTranslation(l[0], l[1], l[2]))); grp.add(im); }
    if (signs.length) {
      const geo = new THREE.PlaneGeometry(1, 1); const im = new THREE.InstancedMesh(geo, this.signMat, signs.length);
      const uvOff = new Float32Array(signs.length * 2);
      signs.forEach((s, k) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rot), new THREE.Vector3(s.w, Math.min(1.1, s.w * 0.35), 1)); im.setMatrixAt(k, m); uvOff[k * 2] = (s.idx % 4) / 4; uvOff[k * 2 + 1] = 1 - (Math.floor(s.idx / 4) + 1) / 8; });
      geo.setAttribute('aUvOff', new THREE.InstancedBufferAttribute(uvOff, 2));
      if (!this.signMat.userData.patched) {
        this.signMat.userData.patched = true;
        this.signMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUvOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv*vec2(0.25,0.125) + aUvOff;\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = vMapUv;\n#endif'); };
      }
      im.castShadow = true; grp.add(im);
    }
    if (awn.I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(awn.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(awn.C, 3)); g.setIndex(awn.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.awnMat); m.castShadow = true; grp.add(m); }
    if (this.skip) this._cut(grp, this.skip);
    this.parked.add(ci + ',' + cj, bikes);
    return grp;
  }
  // remove generic dressing inside a hero-detail region (the ArchBlock places its own street furniture there)
  _cut(grp, H) {
    const inR = H.poly && H.poly.length ? (x, z) => pip(H.poly, x, z) : (x, z) => (x - H.x) ** 2 + (z - H.z) ** 2 < (H.r + 8) ** 2;   // hero corridor polygon (arch.js)
    for (const o of grp.children) {
      if (o.isInstancedMesh) { const m = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (inR(m.elements[12], m.elements[14])) { m.makeScale(0, 0, 0); o.setMatrixAt(i, m); } } o.instanceMatrix.needsUpdate = true; continue; }
      const g = o.geometry, p = g.attributes.position.array;
      if (o.isLineSegments) { const keep = []; for (let i = 0; i < p.length; i += 6) if (!inR(p[i], p[i + 2]) && !inR(p[i + 3], p[i + 5])) keep.push(...p.slice(i, i + 6)); g.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); continue; }
      if (g.index) { const I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (!inR((p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3)) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); }
    }
  }
}
