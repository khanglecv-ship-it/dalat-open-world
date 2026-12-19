import * as THREE from 'three';

// perf 19/12 — shader pre-warm. three.js keys every lit program on the NUMBER of visible lights (point / spot / ...),
// so a light group switching on (On The Rocks bar lights at 45 m, NĐQ 22B at 70 m, villa sun/fill at 40 m, car
// headlights, street-lamp pool at dusk) recompiled EVERY material in the scene the first time: 1-10 s freezes.
// three caches a material's programs per light state, so each state only needs compiling once. This module compiles
// the state that is about to happen, in the background (KHR_parallel_shader_compile), before it happens:
//   * every ~0.7 s: for each light that is off but within WARM_R of the camera (its group will switch on soon),
//     and for the street-lamp pool (always: the hour jumps by key, N / T / O panel), the light state "current + that group on"
//     is compiled for one representative object per (material, object variant) against a proxy scene that lists
//     those lights (no light is ever switched on, nothing changes on screen), max ~3 ms of main thread per frame.
//   * at load and after streaming adds objects: every material never drawn yet (far landmarks seen first when turning,
//     cells loaded behind the camera)
//     are compiled for the current lights and their textures uploaded, so turning the view onto them does not stall.
// Nothing is merged or changed in the scene: new buildings / interiors / lights are covered automatically (it re-scans
// the scene after streaming; only materials already drawn once are warmed).
// ?warm=0 turns it off. QA.warm.stats shows what it did.
const WARM_R = 100, NEAR_R = 250, FRESH_R = Infinity, BUDGET = 3, MAX_INFLIGHT = 4;   // m, ms per frame (after a slow compile call the pump pauses ~3x as long)

export class ShaderWarm {
  constructor(renderer, scene, camera, { nightLights } = {}) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.night = nightLights;
    this.on = !/[?&]warm=0/.test(location.search) && !!renderer.getContext().getExtension('KHR_parallel_shader_compile');
    this.t = 0; this.scanT = 9; this.lights = []; this.reps = []; this.done = new Set(); this.jobs = []; this.pauseUntil = 0; this.tex = new WeakSet(); this.texQ = []; this.freshOnly = new WeakSet(); this.inflight = []; this.dirty = true;
    const self = this, add = THREE.Object3D.prototype.add;   // streaming adds objects: mark for a re-scan (one flag, no other effect)
    if (!add.__warm) { const w = function (...a) { self.dirty = true; return add.apply(this, a); }; w.__warm = true; THREE.Object3D.prototype.add = w; }
    this.stats = { states: 0, fresh: 0, tex: 0, lastMs: 0, maxMs: 0, keys: [] };
  }
  // effective visibility (the light and all its ancestors)
  _vis(o) { for (let a = o; a; a = a.parent) if (!a.visible) return false; return true; }
  _key(extra = null) {
    let p = 0, s = 0, d = 0, h = 0, r = 0, sh = 0;
    const cnt = (l) => { if (l.isPointLight) p++; else if (l.isSpotLight) s++; else if (l.isDirectionalLight) d++; else if (l.isHemisphereLight) h++; else if (l.isRectAreaLight) r++; if (l.castShadow) sh++; };
    for (const l of this.lights) if (this._vis(l) || (extra && extra.has(l))) cnt(l);
    return p + '/' + s + '/' + d + '/' + h + '/' + r + '/' + sh;
  }
  // one object per (material, program-relevant object traits): compile() derives the program from both
  _scan() {
    const lights = [], seen = new Map();
    this.scene.traverse(o => {
      if (o.isLight) { lights.push(o); return; }
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      const g = o.geometry, ca = g && g.attributes.color;
      const tr = (o.isInstancedMesh ? 'I' : '') + (o.instanceColor ? 'c' : '') + (o.isSkinnedMesh ? 'S' : '') + (o.isBatchedMesh ? 'B' : '') + (g && g.morphAttributes && g.morphAttributes.position ? 'M' : '') +
        (ca ? 'v' + ca.itemSize : '') + (g && g.attributes.tangent ? 't' : '') + (o.receiveShadow ? 'r' : '') + o.type[0];
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const k = m.uuid + tr; if (!seen.has(k)) seen.set(k, o); }
    });
    this.lights = lights; this.reps = [...seen.values()];
    // streamed-in materials that have never been drawn yet (e.g. a cell loaded behind the camera): compile them now, for the
    // current lights, so turning the view onto them does not stall; and upload their textures, one per frame
    const P = this.r.properties, cp = this.camera.position, fresh = [];
    for (const o of this.reps) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every(m => P.get(m).currentProgram !== undefined) || !this._near(o, cp, FRESH_R)) continue;
      fresh.push(o); for (const m of ms) if (P.get(m).currentProgram === undefined) this.freshOnly.add(m);   // compiled by us, not drawn
      for (const m of ms) for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.isRenderTargetTexture && !this.tex.has(t)) { this.tex.add(t); this.texQ.push(t); } }
    }
    if (fresh.length) { this.jobs.push({ objs: fresh, lights: null, i: 0, key: 'fresh' }); this.stats.fresh += fresh.length; }
  }
  _near(o, cp, R) {   // bounding sphere within R (horizontal) of the camera; world-baked geometry uses the sphere centre
    const e = o.matrixWorld.elements, bs = o.geometry && o.geometry.boundingSphere, c = bs ? bs.center : { x: 0, y: 0, z: 0 };
    return Math.hypot(e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - cp.x, e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - cp.z) - (bs ? bs.radius : 0) < R;
  }
  // one compile() call for `objs` under the light set `lights`. The target is a proxy Scene that shares the real
  // scene's fog / environment but lists only those lights: no 11 k-object light traversal per call, and no light is
  // ever made visible (nothing changes on screen).
  _compile(objs, lights) {
    if (!objs.length) return;
    const ps = this.ps || (this.ps = new THREE.Scene()), S = this.scene;
    ps.fog = S.fog; ps.environment = S.environment; ps.environmentRotation = S.environmentRotation;
    ps.traverseVisible = (cb) => { for (const l of lights) cb(l); };
    // the scene is drawn into the post chain's HDR target (water reflection too): output linear + no tone mapping. A
    // compile against the canvas would build the ACES / sRGB variants, which have other program keys and are never used.
    const rt = this.rt || (this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })), old = this.r.getRenderTarget();
    this.r.setRenderTarget(rt);
    try { this.r.compile({ traverse: (cb) => { for (const o of objs) cb(o); }, traverseVisible: () => {} }, this.camera, ps); }
    catch (e) { console.warn('[shaderWarm] compile failed, disabled', e); this.on = false; this.jobs.length = 0; }
    finally { this.r.setRenderTarget(old); }
  }
  _visLights(extra) { return this.lights.filter(l => this._vis(l) || (extra && extra.has(l))); }
  // queue: compile all representatives under "current lights + extra" (a light state that is about to happen)
  _warmState(extra, first = false) {
    const key = this._key(extra); if (this.done.has(key)) return false;
    // materials already drawn once (have a program), plus never-drawn ones within NEAR_R of the camera: night-only
    // meshes (lamp heads, lit windows, signs that are hidden by day) appear exactly when the lamps switch on and were
    // the ~35 programs still compiled at the dusk switch. Far interiors / props stay compile-on-first-use, as before.
    const P = this.r.properties, used = (m) => P.get(m).currentProgram !== undefined && !this.freshOnly.has(m), cp = this.camera.position;
    const near = (o) => this._near(o, cp, NEAR_R);
    const objs = this.reps.filter(o => (Array.isArray(o.material) ? o.material.some(used) : used(o.material)) || near(o));
    const dist = (o) => { const e = o.matrixWorld.elements, bs = o.geometry && o.geometry.boundingSphere, c = bs ? bs.center : { x: 0, y: 0, z: 0 }; return Math.hypot(e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - cp.x, e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - cp.z); };
    objs.sort((a, b) => dist(a) - dist(b));   // nearest first: if the switch comes early, what is on screen is ready
    this.done.add(key); const job = { objs, lights: this._visLights(extra), i: 0, key };
    if (first) this.jobs.unshift(job); else this.jobs.push(job);   // dusk lamps first: certain and soon; a landmark in range may never be entered
    this.stats.states++; this.stats.keys.push(key);
    return true;
  }
  // run queued jobs for at most BUDGET ms per frame (each new program costs ~4 ms of main-thread time here; the
  // driver then finishes it on its own threads)
  _pump() {
    const t0 = performance.now();
    if (t0 < this.pauseUntil) return;
    // at most MAX_INFLIGHT background programs in the driver at a time: a program the game needs NOW queues behind them
    // (a 500-program backlog made the dusk switch wait 2.6 s). isReady() is non-blocking with KHR_parallel_shader_compile.
    this.inflight = this.inflight.filter(p => !p.isReady());
    if (this.inflight.length >= MAX_INFLIGHT) return;
    while (this.jobs.length && this.inflight.length < MAX_INFLIGHT && performance.now() - t0 < BUDGET) {
      const j = this.jobs[0];
      if (j.lights === null) j.lights = this._visLights(null);
      while (j.i < j.objs.length && performance.now() - t0 < BUDGET) { const c0 = performance.now(), np = this.r.info.programs.length; this._compile(j.objs.slice(j.i, j.i + 1), j.lights); j.i += 1;
        for (let k = np; k < this.r.info.programs.length; k++) this.inflight.push(this.r.info.programs[k]);
        const cm = performance.now() - c0; if (cm > 12) { this.pauseUntil = performance.now() + cm * 3; break; }
        if (this.inflight.length >= MAX_INFLIGHT) break; }
      if (j.i >= j.objs.length) this.jobs.shift();
    }
    while (!this.jobs.length && this.texQ.length && performance.now() - t0 < BUDGET) {   // textures of fresh materials
      const c0 = performance.now(); this.r.initTexture(this.texQ.shift()); this.stats.tex++;
      const cm = performance.now() - c0; if (cm > 12) { this.pauseUntil = performance.now() + cm * 3; break; }
    }
    const ms = performance.now() - t0; if (ms > 0.05) { this.stats.lastMs = +ms.toFixed(1); this.stats.maxMs = Math.max(this.stats.maxMs, this.stats.lastMs); }
  }
  update(dt) {
    if (!this.on) return;
    this._pump();
    this.t += dt; this.scanT += dt;
    if (this.t < 0.7) return;
    this.t = 0;
    if (this.dirty && this.scanT > 1.5) {   // re-scan only after something was added to the scene graph (streaming)
      this.scanT = 0; this.dirty = false;
      this._scan();
      this.done.add(this._key());   // the current state is being rendered anyway
      return;
    }
    // light groups about to switch on: one state per call, nearest first
    const cp = this.camera.position, v = new THREE.Vector3(), groups = new Map();
    for (const l of this.lights) {
      if (this._vis(l)) continue;
      l.getWorldPosition(v); const d = Math.hypot(v.x - cp.x, v.z - cp.z);
      const pool = this.night && this.night.pool.includes(l);
      if (!pool && d > WARM_R) continue;   // the lamp pool is always warmed: time only changes by key (N / T / O panel), instantly
      let top = l; while (top.parent && top.parent !== this.scene) top = top.parent;   // the landmark / car the light belongs to
      const gk = pool ? 'pool' : top.uuid;
      let g = groups.get(gk); if (!g) groups.set(gk, g = { d: pool ? -1 : d, pool, ls: new Set() }); g.ls.add(l); g.d = Math.min(g.d, d);
    }
    // the realistic states: each group alone on top of what is on now
    const list = [...groups.values()].sort((a, b) => a.d - b.d);
    for (const g of list) if (this._warmState(g.ls, g.pool)) return;   // (no speculative "all groups together" state: it was rarely used and cost ~100 programs)
  }
}
