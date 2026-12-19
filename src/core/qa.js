import * as THREE from 'three';

// In-game automated QA harness (used in lieu of Playwright, which is not installable on this machine —
// no Node.js). Drives the REAL running game: teleports, camera poses, scripted drives, screenshots saved
// through serve.ps1 (POST /__save), FPS/frame-time logging, memory sampling.
// Timer that is not subject to background-tab timer throttling (MessageChannel tasks are not clamped).
const _mc = new MessageChannel(); const _waiters = [];
_mc.port1.onmessage = () => { const t = performance.now(); for (let i = _waiters.length - 1; i >= 0; i--) if (t >= _waiters[i].t) { _waiters[i].r(); _waiters.splice(i, 1); } if (_waiters.length) _mc.port2.postMessage(0); };
export function qaWait(ms) { return new Promise(r => { _waiters.push({ t: performance.now() + ms, r }); if (_waiters.length === 1) _mc.port2.postMessage(0); }); }

export class QA {
  constructor(ctx) { Object.assign(this, ctx); this.busy = false; this.ft = []; this.recording = false; this.log = []; this.frameNo = 0; }
  tick(dt) { this.frameNo++; if (this.recording) this.ft.push(dt * 1000); }
  async frames(n = 2) { const f0 = this.frameNo; while (this.frameNo < f0 + n) await qaWait(10); }
  teleport(x, z, yaw = 0) {
    const s = this.state;
    if (s.car) { s.car.place(x, z, yaw); } else this.player.place(x, z, yaw);
  }
  goto(id, view = 0) {
    const lm = this.landmarks.get(id); if (!lm) return false;
    const v = view === 'spawn' || !lm.views ? lm.spawn : lm.views[view % lm.views.length] || lm.spawn;
    if (this.state.car) { this.player.place(v.x, v.z, v.yaw ?? 0); this.state.car.driver = null; this.state.car = null; this.player.active = true; }
    this.player.place(v.x, v.z, v.yaw ?? 0, v.y);
    this.player.pitch = v.pitch ?? 0; this.player.mode = v.tp ? 'tp' : 'fp';
    this.input.fly = !!v.fly;
    if (v.fly && v.y !== undefined) this.player.pos.y = v.y;
    return true;
  }
  wait(ms) { return qaWait(ms); }
  async settle(ms = 1500) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms || this.buildings.loading.size) {
      await qaWait(50); if (performance.now() - t0 > ms + 8000) break;
    }
  }
  async shot(path, quality = 0.9) {
    await this.frames(2);
    const data = this.renderer.domElement.toDataURL(path.endsWith('.png') ? 'image/png' : 'image/jpeg', quality);
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: data });
    return path;
  }
  async measure(seconds = 5) {
    this.ft = []; this.recording = true;
    await new Promise(r => setTimeout(r, seconds * 1000));
    this.recording = false;
    const a = this.ft.slice().sort((x, y) => x - y), n = a.length;
    const mean = a.reduce((s, v) => s + v, 0) / n;
    const info = this.renderer.info;
    return {
      frames: n, avgFps: +(1000 / mean).toFixed(1), meanMs: +mean.toFixed(2), p50: +a[Math.floor(n * .5)].toFixed(2), p95: +a[Math.floor(n * .95)].toFixed(2), p99: +a[Math.floor(n * .99)].toFixed(2), maxMs: +a[n - 1].toFixed(2),
      drawCalls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures,
      jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      buildingsLoaded: this.buildings.stats.buildings, buildingCells: this.buildings.stats.loaded, treeInstances: this.veg.stats.instances, terrainBuilds: this.terrain.stats.builds,
    };
  }
  async appendLog(file, obj) {
    await fetch('/__save?append=1&path=' + encodeURIComponent(file), { method: 'POST', body: new Date().toISOString() + ' ' + JSON.stringify(obj) + '\n' });
  }
  async saveJSON(path, obj) {
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: JSON.stringify(obj, null, 1) });
    return path;
  }

  // ------------------------------------------------------------ render cost (perf package C)
  // Render the drawing buffer at exactly W×H (default 1920×1080) regardless of the window size: the canvas
  // backbuffer and every composer target are resized (CSS size unchanged, so the page layout does not move),
  // pixel ratio forced to 1. Returns a restore function.
  _forceSize(w, h) {
    const R = this.renderer, cam = this.camera, post = this.post, comp = post && post.composer;
    const pr0 = R.getPixelRatio(), cpr0 = comp ? comp._pixelRatio : 1, aspect0 = cam.aspect;
    R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (comp) { comp.setPixelRatio(1); post.setSize(w, h); }
    return () => {
      R.setPixelRatio(pr0); R.setSize(innerWidth, innerHeight, false); cam.aspect = aspect0; cam.updateProjectionMatrix();
      if (comp) { comp.setPixelRatio(cpr0); post.setSize(innerWidth, innerHeight); }
    };
  }
  // GTAO on/off for a measurement (true / false / null = leave as is). post.js's frame-time governor switches
  // AO off when the tab is slow (e.g. other tabs share the GPU), so benchmarks pin it. Returns a restore function.
  _forceAO(on) {
    const p = this.post; if (!p || !p.ao || on == null) return () => {};
    const e0 = p.ao.enabled, f0 = p.aoForced;
    p.ao.enabled = !!on; p.aoForced = true;
    return () => { p.ao.enabled = e0; p.aoForced = f0; };
  }
  _passName(p) {
    const post = this.post;
    if (p === post.ao) return 'GTAO'; if (p === post.sanitize) return 'sanitize'; if (p === post.bloom) return 'bloom'; if (p === post.grade) return 'grade';
    const c = p.constructor.name; return c === 'RenderPass' ? 'RenderPass' : c === 'OutputPass' ? 'output' : c;
  }
  // Instrument the composer at runtime (post.js is not edited): every pass.render and renderer.shadowMap.render
  // becomes a timed segment. GPU time uses EXT_disjoint_timer_query_webgl2 (queries cannot nest, so a nested
  // segment — shadow maps inside RenderPass / GTAO — closes the outer query and reopens it afterwards; the
  // outer time is the sum of its pieces). Draw calls / triangles per segment come from renderer.info deltas
  // (info.autoReset is off while instrumented). onDraw(obj, mat, seg, calls, tris) sees every renderBufferDirect.
  _instrument({ timer = true, onDraw = null } = {}) {
    const R = this.renderer, gl = R.getContext(), post = this.post;
    const ext = timer ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
    const S = { ext, stack: [], open: null, pending: [], frame: -1, calls: {}, tris: {}, lastC: 0, lastT: 0 };
    const acct = () => {   // attribute the info delta since the last boundary to the current top segment
      const c = R.info.render.calls, t = R.info.render.triangles, top = S.stack[S.stack.length - 1];
      if (top) { S.calls[top] = (S.calls[top] || 0) + c - S.lastC; S.tris[top] = (S.tris[top] || 0) + t - S.lastT; }
      S.lastC = c; S.lastT = t;
    };
    const qBegin = (name) => { if (!ext) return; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); S.open = { q, name, f: S.frame }; };
    const qEnd = () => { if (!S.open) return; gl.endQuery(ext.TIME_ELAPSED_EXT); S.pending.push(S.open); S.open = null; };
    const enter = (name) => { acct(); qEnd(); S.stack.push(name); qBegin(name); };
    const leave = () => { acct(); qEnd(); S.stack.pop(); if (S.stack.length) qBegin(S.stack[S.stack.length - 1]); };
    const undo = [];
    for (const p of post.composer.passes) {
      const name = this._passName(p), orig = p.render;
      p.render = function (...a) { enter(name); try { return orig.apply(this, a); } finally { leave(); } };
      undo.push(() => { p.render = orig; });
    }
    const sm = R.shadowMap, smOrig = sm.render;
    sm.render = function (...a) { enter('shadow@' + (S.stack[S.stack.length - 1] || 'none')); try { return smOrig.apply(this, a); } finally { leave(); } };
    undo.push(() => { sm.render = smOrig; });
    if (onDraw) {
      const rbd = R.renderBufferDirect;
      R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        const c0 = R.info.render.calls, t0 = R.info.render.triangles;
        const r = rbd.apply(this, arguments);
        onDraw(object, material, S.stack[S.stack.length - 1] || 'none', R.info.render.calls - c0, R.info.render.triangles - t0, geometry);
        return r;
      };
      undo.push(() => { R.renderBufferDirect = rbd; });
    }
    const autoReset0 = R.info.autoReset; R.info.autoReset = false;
    undo.push(() => { R.info.autoReset = autoReset0; });
    S.beginFrame = (f) => { S.frame = f; S.calls = {}; S.tris = {}; R.info.reset(); S.lastC = 0; S.lastT = 0; };
    S.poll = (out) => {   // move finished queries into out[frame][name] (ms)
      if (!ext) return 0;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) S.disjoint = (S.disjoint || 0) + 1;
      const keep = [];
      for (const e of S.pending) {
        if (!gl.getQueryParameter(e.q, gl.QUERY_RESULT_AVAILABLE)) { keep.push(e); continue; }
        const ns = gl.getQueryParameter(e.q, gl.QUERY_RESULT); gl.deleteQuery(e.q);
        const o = out[e.f] || (out[e.f] = {}); o[e.name] = (o[e.name] || 0) + ns / 1e6;
      }
      S.pending = keep; return keep.length;
    };
    S.restore = () => { for (const u of undo.reverse()) u(); for (const e of S.pending) gl.deleteQuery(e.q); S.pending = []; };
    return S;
  }
  // QA.renderCost({frames, warmup, width, height, offscreen, perPass, label, save, ao, shadowOnce})
  // perPass:false (or no EXT_disjoint_timer_query_webgl2) -> CPU/wall only, gpuMs is a string saying why.
  // GPU-synchronised cost of one post.render() (all passes incl. shadow maps; the lake reflection that main.js
  // renders before post.render is NOT included). Per frame: gl.finish(); t0; post.render(); t1 (CPU submit);
  // gl.finish(); t2 (wall = CPU + GPU drain). GPU per pass from timer queries when the extension exists.
  async renderCost(opts = {}) {
    const o = Object.assign({ frames: 120, warmup: 20, width: 1920, height: 1080, offscreen: true, perPass: true, chunk: 10, dt: 1 / 60, label: '', save: null, ao: true, shadowOnce: false }, opts);
    const R = this.renderer, gl = R.getContext(), post = this.post;
    const restoreAO = this._forceAO(o.ao);
    const restoreSize = o.offscreen ? this._forceSize(o.width, o.height) : null;
    const S = this._instrument({ timer: o.perPass });
    const gpu = {}, cpu = [], wall = [], calls = [], tris = [], perCalls = [], perTris = []; let size = null;
    const busy0 = this.busy; this.busy = true;
    // shadowOnce (experiment only): render the shadow maps once per frame instead of once per scene render
    // (RenderPass and the GTAO normal pass each trigger shadowMap.render while autoUpdate is on).
    const sm = R.shadowMap, smAuto0 = sm.autoUpdate;
    try {
      const total = o.warmup + o.frames;
      for (let f = 0; f < total; f++) {
        const rec = f >= o.warmup, fi = f - o.warmup;
        S.beginFrame(rec ? fi : -1);
        gl.finish();
        const t0 = performance.now();
        if (o.shadowOnce) { sm.autoUpdate = false; sm.needsUpdate = true; }
        post.render(o.dt, this.state);
        const t1 = performance.now();
        gl.finish();
        const t2 = performance.now();
        if (!size) size = gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight;
        if (rec) { cpu.push(t1 - t0); wall.push(t2 - t0); calls.push(R.info.render.calls); tris.push(R.info.render.triangles); perCalls.push({ ...S.calls }); perTris.push({ ...S.tris }); }
        if ((f + 1) % o.chunk === 0) { S.poll(gpu); await qaWait(0); }
      }
      for (let k = 0; k < 40 && S.poll(gpu) > 0; k++) await qaWait(25);
    } finally { sm.autoUpdate = smAuto0; S.restore(); if (restoreSize) restoreSize(); restoreAO(); this.busy = busy0; }
    delete gpu[-1];
    const st = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; if (!n) return null; const q = (p) => s[Math.min(n - 1, Math.floor(n * p))]; return { median: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), worst: +s[n - 1].toFixed(2), mean: +(s.reduce((x, y) => x + y, 0) / n).toFixed(2) }; };
    const frs = Object.keys(gpu).map(Number);
    const names = [...new Set(frs.flatMap(f => Object.keys(gpu[f])))];
    const perPass = {}; for (const nm of names) { const v = st(frs.map(f => gpu[f][nm] || 0)); if (v.worst > 0.05 || !nm.startsWith('shadow@')) perPass[nm] = v; }   // drop empty shadow@<post pass> segments
    const gpuTotal = st(frs.map(f => Object.values(gpu[f]).reduce((a, b) => a + b, 0)));
    const last = perCalls.length - 1;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const res = {
      label: o.label, shadowOnce: o.shadowOnce, time: new Date().toISOString(), size, sizeRequested: o.offscreen ? o.width + 'x' + o.height : 'window', frames: o.frames, warmup: o.warmup,
      gpuName: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
      wallMs: st(wall), cpuSubmitMs: st(cpu),
      gpuMs: o.perPass ? (S.ext ? { total: gpuTotal, perPass, framesTimed: frs.length, disjointPolls: S.disjoint || 0 } : 'EXT_disjoint_timer_query_webgl2 unavailable') : 'off',
      drawCalls: st(calls).median, triangles: st(tris).median, programs: R.info.programs ? R.info.programs.length : null,
      callsPerSegment: Object.fromEntries(Object.entries(perCalls[last] || {}).filter(([, v]) => v)), trianglesPerSegment: Object.fromEntries(Object.entries(perTris[last] || {}).filter(([, v]) => v)),
      pose: { x: +this.camera.position.x.toFixed(2), y: +this.camera.position.y.toFixed(2), z: +this.camera.position.z.toFixed(2), hour: this.atmo.hour, aoOn: !!(post.ao && post.ao.enabled) },
    };
    if (o.save) await this.appendLog(o.save, res);
    return res;
  }
  // QA.drawProfile({width, height, top}) — one instrumented frame: every draw call attributed to its pass,
  // its system (top-level group under the scene), mesh name and material. Shadow-map calls included.
  async drawProfile(opts = {}) {
    const o = Object.assign({ width: 1920, height: 1080, offscreen: true, top: 25, ao: true }, opts);
    const restoreAO = this._forceAO(o.ao);
    const restoreSize = o.offscreen ? this._forceSize(o.width, o.height) : null;
    const rows = [];
    const sysOf = (obj) => { let a = obj; while (a.parent && a.parent !== this.scene) a = a.parent; return a.name || a.type; };
    const S = this._instrument({ timer: false, onDraw: (obj, mat, seg, c, t) => rows.push({ seg, sys: sysOf(obj), mesh: obj.name || ((obj.parent && obj.parent.name) || '?') + '/' + obj.type, mat: (mat && (mat.name || mat.type)) || '?', c, t, inst: !!obj.isInstancedMesh }) });
    try { S.beginFrame(0); this.post.render(1 / 60, this.state); this.renderer.getContext().finish(); }
    finally { S.restore(); if (restoreSize) restoreSize(); restoreAO(); }
    const group = (key, filt = () => true) => {
      const m = new Map(); for (const r of rows) if (filt(r)) { const k = key(r), e = m.get(k) || { calls: 0, tris: 0 }; e.calls += r.c; e.tris += r.t; m.set(k, e); }
      return [...m].sort((a, b) => b[1].calls - a[1].calls).slice(0, o.top).map(([k, e]) => ({ k, calls: e.calls, tris: e.tris }));
    };
    const shadow = r => r.seg.startsWith('shadow'), main = r => !r.seg.startsWith('shadow');
    return {
      totalCalls: rows.reduce((a, r) => a + r.c, 0), infoCalls: this.renderer.info.render.calls,
      bySegment: group(r => r.seg, () => true),
      bySystem: group(r => r.sys), bySystemMain: group(r => r.sys, main), bySystemShadow: group(r => r.sys, shadow),
      byMesh: group(r => r.sys + ' | ' + r.mesh), byMaterial: group(r => r.mat),
      archMain: group(r => r.mesh + ' | ' + r.mat, r => main(r) && /^arch:/.test(r.sys)), archShadow: group(r => r.mesh, r => shadow(r) && /^arch:/.test(r.sys)),
    };
  }
  // scripted drive along a list of road waypoints (game coords); returns samples
  async drive(points, { speed = 13, cb } = {}) {
    let car = this.state.car;
    if (!car) { car = this.cars[0]; car.place(points[0][0], points[0][1], 0); this.state.car = car; this.player.active = false; }
    const out = [];
    for (let i = 1; i < points.length; i++) {
      const [tx, tz] = points[i];
      let guard = 0;
      while (Math.hypot(car.pos.x - tx, car.pos.z - tz) > 8 && guard++ < 3000) {
        const want = Math.atan2(-(tx - car.pos.x), -(tz - car.pos.z));
        let d = want - car.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        this.autopilot = { throttle: car.speed < speed ? 0.8 : 0, steer: THREE.MathUtils.clamp(-d * 2.5, -1, 1), hand: false };
        await qaWait(33);
        if (cb) cb(car);
      }
      out.push({ x: +car.pos.x.toFixed(1), z: +car.pos.z.toFixed(1), y: +car.pos.y.toFixed(1), v: +car.speed.toFixed(1) });
    }
    this.autopilot = null;
    return out;
  }
}
