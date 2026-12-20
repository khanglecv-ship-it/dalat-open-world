import * as THREE from 'three';
// Screen-size culling (20/12/2026, after Guerrilla's "Decima Engine: Visibility in Horizon Zero Dawn": small objects are
// dropped by a size threshold instead of being drawn as a few pixels). At street level ~40% of the ~900 draw calls per
// frame were small props / people / scooters far away, and their shadows.
//   * projected radius < MAIN_PX pixels  -> not drawn at all (layers mask 0: main view, shadow map and lake reflection);
//     ~1.5 px is below what is visible, so the picture does not change.
//   * its shadow would be < SHADOW_PX pixels -> castShadow off. The shadow length grows when the sun is low
//     (1 / tan(elevation), capped), so long dusk shadows are kept.
// Only objects with a world radius < MAX_R are considered: city cells, terrain, roads, lakes are never touched.
// Nothing else is changed: `visible` stays owned by each system's own LOD logic; state is restored when the object grows
// back above the thresholds. ?sizecull=0 disables it.
// Lake reflection (water.js): it re-rendered the whole scene (~450 draw calls). Objects smaller than REFL_R are moved from
// layer 0 to layer 1, which the main camera and every shadow camera also render but the mirror camera does not: ripples
// distort the reflection, so props, people and scooters are not missed there.
const REFL_R = 3;
const MAIN_PX = 1.5, SHADOW_PX = 3, MAX_R = 25, PER_FRAME = 2000, RESCAN = 1.5;   // px, px, m, objects per frame, s
export class SizeCull {
  constructor(scene, camera, renderer, atmo) {
    this.scene = scene; this.camera = camera; this.renderer = renderer; this.atmo = atmo;
    this.on = !/[?&]sizecull=0/.test(location.search);
    this.list = []; this.i = 0; this.scanT = 9; this.gen = null; this.next = [];
    this.stats = { candidates: 0, hidden: 0, noShadow: 0 };
    this._v = new THREE.Vector3();
    camera.layers.enable(1);   // layer 1 = drawn + shadowed, not reflected (also set by cityModels); layer 2 = shadow-only proxies
    const sc = atmo && atmo.sun && atmo.sun.shadow && atmo.sun.shadow.camera; if (sc) { sc.layers.enable(1); sc.layers.enable(2); }
  }
  *_scan() {   // time-sliced traversal (the scene has ~12 k objects)
    const out = [], stack = [this.scene]; let n = 0;
    while (stack.length) {
      const o = stack.pop();
      if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && o.geometry && !o.userData.noSizeCull) {   // instanced: geometry bounds != instance spread
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        if (g.boundingSphere && isFinite(g.boundingSphere.radius)) {
          out.push(o);
          if (this.on && o.layers.mask === 1 && !o.userData._sc) { const e = o.matrixWorld.elements; if (g.boundingSphere.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])) < REFL_R) o.layers.mask = 2; }
        }
      }
      if (o.isLight && o.shadow && o.shadow.camera) { o.shadow.camera.layers.enable(1); o.shadow.camera.layers.enable(2); }
      for (const c of o.children) stack.push(c);
      if (++n % 1500 === 0) yield;
    }
    this.next = out;
  }
  update(dt) {   // the scan also runs with ?sizecull=0: it enables layers 1 + 2 on every shadow camera
    this.scanT += dt;
    if (!this.gen && this.scanT > RESCAN) { this.gen = this._scan(); this.scanT = 0; }
    if (this.gen && this.gen.next().done) {   // swap in the new list; objects that left it get their state back
      const keep = new Set(this.next); for (const o of this.list) if (!keep.has(o)) this._restore(o);
      this.list = this.next; this.next = []; this.gen = null; this.i = 0;
    }
    if (!this.on) return;
    const L = this.list; if (!L.length) return;
    const cam = this.camera, cp = cam.position, H = this.renderer.domElement.height;
    const k = (H * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5) / (cam.zoom || 1);   // px per (radius / distance)
    const sun = this.atmo && this.atmo.sun; let shadowK = 1;
    if (sun) { const d = this._v.copy(sun.position).sub(sun.target.position).normalize(); shadowK = 1 / Math.max(0.2, Math.tan(Math.asin(Math.min(1, Math.max(0.01, d.y))))); }
    const n = Math.min(PER_FRAME, L.length);
    for (let c = 0; c < n; c++, this.i++) {
      if (this.i >= L.length) this.i = 0;
      const o = L[this.i]; if (!o.parent) continue;
      const bs = o.geometry.boundingSphere, e = o.matrixWorld.elements;
      const s = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])), r = bs.radius * s;
      if (r > MAX_R) { this._restore(o); continue; }
      const c0 = bs.center, x = e[0] * c0.x + e[4] * c0.y + e[8] * c0.z + e[12] - cp.x, y = e[1] * c0.x + e[5] * c0.y + e[9] * c0.z + e[13] - cp.y, z = e[2] * c0.x + e[6] * c0.y + e[10] * c0.z + e[14] - cp.z;
      const d = Math.max(0.1, Math.sqrt(x * x + y * y + z * z) - r), px = r / d * k;
      const st = o.userData._sc;
      if (px < MAIN_PX) {
        if (!st) o.userData._sc = { mask: o.layers.mask, cs: o.castShadow, hid: true };
        else if (!st.hid) { o.castShadow = st.cs; st.hid = true; st.mask = o.layers.mask; }
        o.layers.mask = 0;
      } else if (o.castShadow || (st && st.cs)) {
        const cast = px * shadowK >= SHADOW_PX;
        if (st && st.hid) { o.layers.mask = st.mask; st.hid = false; }
        if (!cast) { if (!o.userData._sc) o.userData._sc = { mask: o.layers.mask, cs: o.castShadow, hid: false }; o.castShadow = false; }
        else if (st) { o.castShadow = st.cs; delete o.userData._sc; }
      } else if (st) this._restore(o);
    }
    if ((this._t = (this._t || 0) + dt) > 1) { this._t = 0; let h = 0, s = 0; for (const o of L) { const st = o.userData._sc; if (st) { if (st.hid) h++; else s++; } } this.stats = { candidates: L.length, hidden: h, noShadow: s }; }
  }
  _restore(o) { const st = o.userData._sc; if (!st) return; if (st.hid) o.layers.mask = st.mask; o.castShadow = st.cs; delete o.userData._sc; }
}
