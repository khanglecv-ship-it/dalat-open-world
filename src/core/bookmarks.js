import * as THREE from 'three';

// Locked QA cameras + region luminance metrics (light & sky package B, debate r2 "Visual QA").
// Each bookmark locks pose, FOV, hour, weather, exposure bias (EV) and the cloud/animation clock, so before/after
// shots are comparable. Poses are frozen numbers (taken from the landmark views on 2026-12-14), not looked up at
// run time, so a later edit of a landmark view does not silently move a QA camera.
//
// Usage (console, ?qa=1):
//   await QA.bm.capture('nvl_street', 'screenshots/light/after/')   -> { metrics, path, ... }
//   QA.bm.list()                                                     -> ids
//   await QA.bm.apply('market_aerial')                               -> just go there
//   await QA.bm.metrics()                                            -> metrics of the current frame
//
// Metric: canvas pixels (display-referred sRGB, after tone mapping and grade) are linearised and turned into
// log2 luminance (0 = display white). Regions come from a cheap low-res normal pass with scene.overrideMaterial:
//   sky    = no geometry;   ground = world normal y > 0.6;   facade = |normal y| < 0.5 (vertical);   other = rest.
// "upper facade" = facade pixels in the upper half of the frame. Clipping = any channel >= 250/255.
export const BOOKMARKS = {
  // ---- the 5 locked cameras (debate r2 §Visual QA)
  nvl_street:     { label: 'NVL street (TCĐ fork, truong_cong_dinh v0)', x: -268.86, z: -176.15, yaw: 0.5942, pitch: 0.03, hour: 15.5, weather: 'clear' },
  tcd_downhill:   { label: 'TCĐ downhill (truong_cong_dinh v1, into the sun)', x: -260.03, z: -244.574, yaw: 2.1577, pitch: 0.03, hour: 15.5, weather: 'clear' },
  market_aerial:  { label: 'Market aerial (cho_da_lat v2)', x: 56.857, z: -16.775, y: 1536, fly: true, yaw: 0.8943, pitch: -0.4674, hour: 15.5, weather: 'clear' },
  cinema_front:   { label: 'Hòa Bình cinema front (rap_hoa_binh v0)', x: -127.564, z: -61.130, yaw: -0.3864, pitch: 0.196, hour: 15.5, weather: 'clear' },
  tcd_tbh_night:  { label: 'TCĐ/TBH junction at night (on TBH, looking back at the fork + NVL bay window)', x: -244.01, z: -197.42, yaw: 2.279, pitch: 0.12, hour: 20.0, weather: 'clear' },
  // ---- extra poses
  market_night:   { label: 'Market forecourt at night 20 h (same pose as market_evening; arcade blow-out check)', x: -19.275, z: -39.335, yaw: -0.1731, pitch: 0.5381, hour: 20.0, weather: 'clear' },
  market_evening: { label: 'Market forecourt evening 18.5 h (cho_da_lat v0)', x: -19.275, z: -39.335, yaw: -0.1731, pitch: 0.5381, hour: 18.5, weather: 'clear' },
  sunset_aerial:  { label: 'Sunset aerial west (debate shot 12)', x: 260, z: -60, y: 1620, fly: true, yaw: Math.PI / 2, pitch: -0.12, hour: 17.3, weather: 'clear' },
  night_hoabinh:  { label: 'Hòa Bình square at night (hoa_binh v0, debate shot 14)', x: -125.2, z: -58.0, yaw: -0.2376, pitch: 0.2, hour: 20.0, weather: 'clear' },
  mist_panorama:  { label: 'Mist morning panorama (panorama v1, debate shot 24)', x: 600, z: 1800, y: 1750, fly: true, yaw: 2.8966, pitch: -0.12, hour: 6.7, weather: 'mist' },
  // ---- look-AB locked cameras (2026-12-15, references/32_tcd_realism/CAMERAS.md). vm_*: poses of the TCĐ video views
  // (tcd-video's scratch vm.js, frozen to numbers) with eye 1.5 m and vFOV 75.5 = hFOV 108 deg at 16:9 (the video is an
  // ultra-wide phone lens; estimate in CAMERAS.md). Shots of these are rendered at 1600x900 (16:9, like the video frames).
  // hour/weather here are the "night / video match" values; look shots override hour/weather per preset.
  // look-AB2 (2026-12-15): poses corrected per tcd-proportions (refs/21 PROPORTIONS_RESULT.md "Camera poses"), checked
  // with QA.gridSbs (screenshots/look/ab2/poses/grid_sbs_<id>_old|_new.jpg). vm_1140 = their 5-DOF fit (eye 0.65 m).
  // Old poses: data/backup/look_ab2/bookmarks.js.
  vm_1125: { label: 'TCĐ s4 L row: Góc Của Nhỏ, grille, Mellow far (video 11:25)', x: -144.32, z: -90.89, yaw: 2.1000, pitch: 0.094, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '11-25', look: true },
  vm_1132: { label: 'TCĐ s36 downhill to the stone corner, Mellow / Thiên Long left (video 11:32)', x: -169.04, z: -100.61, yaw: 1.2692, pitch: 0.106, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '11-32_5', look: true },
  vm_1140: { label: 'TCĐ / TBH link: tyna + Hoa Sữa stone corner, stools (video 11:40)', x: -183.0, z: -106.4, yaw: 0.93, pitch: 0.168, fov: 75.5, eye: 0.65, hour: 21.0, weather: 'cloudy', frame: '11-40', look: true },
  vm_1155: { label: 'Down the TBH link, Quán Hoa Sữa left (video 11:55)', x: -179.10, z: -115.50, yaw: -0.2892, pitch: 0.057, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '11-55', look: true },
  vm_1215: { label: 'TCĐ s43.5 across to Mellow / Thiên Long / NGỰ / The Choco (video 12:15)', x: -176.55, z: -103.47, yaw: 2.7390, pitch: -0.044, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '12-15', look: true },
  vm_1230: { label: 'TCĐ uphill, 08 Saigon Chill left (video 12:30)', x: -174.36, z: -98.43, yaw: -1.9493, pitch: -0.044, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '12-30', look: true },
  vm_1237: { label: 'TCĐ s14 uphill, Ấp grille right, KHB mouth (video 12:37)', x: -147.24, z: -86.24, yaw: -2.5573, pitch: 0.006, fov: 75.5, eye: 1.5, hour: 21.0, weather: 'cloudy', frame: '12-37_5', look: true },
  hb_cinema:   { label: 'Rạp Hòa Bình front from the plaza (= cinema_front pose, 16:9)', x: -127.564, z: -61.130, yaw: -0.3864, pitch: 0.196, fov: 62, hour: 21.0, weather: 'cloudy', look: true },
  // look-AB2 golden/evening check cameras (owner priority 2026-12-15). Poses INFERRED (aimed at the landmark position, no video frame).
  tcd69_otr: { label: 'TCĐ toward no. 69 On The Rocks from the TBH fork (look check)', x: -244.01, z: -197.42, yaw: 1.262, pitch: 0.08, fov: 62, eye: 1.62, hour: 16.9, weather: 'clear', look: true },
  cho_forecourt: { label: 'Chợ Đà Lạt forecourt, eye level (look check; pose of market_evening, level pitch)', x: -19.275, z: -39.335, yaw: -0.1731, pitch: 0.12, fov: 62, eye: 1.62, hour: 16.9, weather: 'clear', look: true },
  hb_east_terrace: { label: 'Khu Hòa Bình east terrace from the east loop road (hoabinh-fix hb_terrace pose)', x: -93.0, z: -96.0, yaw: -0.64, pitch: 0.02, fov: 62, hour: 21.0, weather: 'cloudy', look: true },
  // main 19/12 sunset styles (look.js SUNSET, refs 42_dalat_sunset): Hồ Xuân Hương NE shore looking WSW over the lake at the Dec sunset azimuth (~246 deg)
  hxh_sunset_p: { label: 'Hồ Xuân Hương NE shore → WSW sunset, portrait phone (refs 42 01-04)', x: 1236, z: 20, y: 1479.7, fly: true, yaw: 2.01, pitch: 0.07, fov: 69.4, eye: 1.55, hour: 17.75, weather: 'clear', sunset: 'chay', ref: 'references/42_dalat_sunset/img/WEB1912_01_19nggan_0812a.jpg', look: true },
  hxh_sunset_l: { label: 'Hồ Xuân Hương NE shore → WSW sunset, landscape (refs 42 18-19)', x: 1236, z: 20, y: 1479.9, fly: true, yaw: 2.01, pitch: 0.03, fov: 48, eye: 1.2, hour: 17.4, weather: 'clear', sunset: 'pastel', ref: 'references/42_dalat_sunset/img/WEB1912_18_hanhho_0812-25a.jpg', look: true },
  // 20/12 owner: "ref từ trên cao nhìn xuống thành phố thì so với cảnh trên cao": each sunset ref is compared from a view like
  // its own (lake refs at the lake, hill refs above the city). Exact photo spots are unknown: both poses below are INFERRED.
  city_sunset_hill: { label: 'INFERRED ~70 m over the NE city, WSW over the roofs at the sunset (ref 42 #23, mia.vn hill shot)', x: 800, z: -1000, y: 1576, fly: true, yaw: 2.01, pitch: -0.05, fov: 48, eye: 1.2, hour: 17.55, weather: 'afterrain', sunset: 'xam', ref: 'references/42_dalat_sunset/img/WEB1912_23_mia_rucro_3.jpg', look: true },
  city_roof_north: { label: 'INFERRED rooftop in the centre, NNW toward Langbiang at dusk (ref 42 #26)', x: 0, z: -300, y: 1565, fly: true, yaw: 0.25, pitch: 0.02, fov: 40, eye: 1.2, hour: 18.08, weather: 'clear', sunset: 'tim', ref: 'references/42_dalat_sunset/img/WEB1912_26_mia_tim_1.jpg', look: true },
  hb_u1_corner: { label: 'Hòa Bình corner toward TCĐ, user shot u1 pose (~22 m up)', x: -101.0, z: -86.0, y: 1519.5, fly: true, yaw: 2.55, pitch: -0.72, fov: 62, hour: 21.0, weather: 'cloudy', ref: 'references/31_user_shots/u1_hoabinh_forecourt_slab.webp', look: true },
};
export const LOCKED5 = ['nvl_street', 'tcd_downhill', 'market_aerial', 'cinema_front', 'tcd_tbh_night'];
export const LOOK10 = Object.keys(BOOKMARKS).filter(k => BOOKMARKS[k].look);
const DEFAULTS = { fov: 62, ev: 0, clock: 600 };

function pct(a, p) { if (!a.length) return null; return a[Math.min(a.length - 1, Math.floor(a.length * p))]; }
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });

export class Bookmarks {
  constructor(qa) { this.qa = qa; this.list = () => Object.keys(BOOKMARKS); this.defs = BOOKMARKS; this.locked = LOCKED5; }
  _pose(b) {
    const { qa } = this, p = qa.player, s = qa.state;
    if (s.car) { s.car.driver = null; s.car = null; p.active = true; }
    p.place(b.x, b.z, b.yaw, b.y);
    p.yaw = b.yaw; p.pitch = b.pitch; p.mode = 'fp'; p.eye = b.eye || 1.62;   // look-AB: per-camera eye height (video ~1.5 m)
    qa.input.fly = !!b.fly; if (b.fly) { p.pos.y = b.y; p.vel && p.vel.set(0, 0, 0); }
  }
  async apply(id) {
    const b = { ...DEFAULTS, ...BOOKMARKS[id] }; if (!BOOKMARKS[id]) throw new Error('unknown bookmark ' + id);
    const { qa } = this, a = qa.atmo;
    qa.camera.fov = b.fov; qa.camera.updateProjectionMatrix();
    a.hour = b.hour; a.setWeather(b.weather, true); a.evBias = b.ev; a.envTimer = 99;
    this._pose(b);
    return b;
  }
  // Freeze the animated parts (cloud drift, star twinkle, water) at a fixed clock before a shot.
  _lockClock(b) { const a = this.qa.atmo; a.uTime.value = b.clock; }
  async capture(id, dir = 'screenshots/light/after/', { settle = 2000, extra = 3000, cost = true } = {}) {
    const { qa } = this; const was = qa.busy; qa.busy = true;
    try {
      const b = await this.apply(id);
      await qa.settle(settle); await qa.wait(extra);
      this._pose(b); this.qa.atmo.hour = b.hour; this._lockClock(b); qa.atmo.envTimer = 99;
      await qa.frames(3); this._lockClock(b); await qa.frames(2);
      const path = await qa.shot(dir + id + '.jpg', 0.92);
      const metrics = await this.metrics();
      const out = { id, label: b.label, path, pose: { x: b.x, z: b.z, y: b.fly ? b.y : +qa.player.pos.y.toFixed(2), yaw: b.yaw, pitch: b.pitch, fly: !!b.fly },
        fov: b.fov, hour: b.hour, weather: b.weather, evBias: b.ev, exposure: +qa.renderer.toneMappingExposure.toFixed(4),
        ao: !!(qa.post.ao && qa.post.ao.enabled), bloom: { strength: +qa.post.bloom.strength.toFixed(3), threshold: +qa.post.bloom.threshold.toFixed(3) }, metrics };
      if (cost) out.renderMs = await this.renderCost();
      return out;
    } finally { qa.busy = was; }
  }
  // own render-cost sample: wall time of N forced composer renders (GPU finish via readPixels). Shared GPU: indicative only.
  async renderCost(n = 12) {
    const { qa } = this, r = qa.renderer, gl = r.getContext(), px = new Uint8Array(4);
    const one = () => { qa.post.render(0, qa.state); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    one(); one();
    const t = [];
    for (let i = 0; i < n; i++) { const t0 = performance.now(); one(); t.push(performance.now() - t0); }
    t.sort((x, y) => x - y); return +t[Math.floor(n / 2)].toFixed(2);
  }
  // region mask: low-res world-normal pass (1 extra render). Returns Uint8Array RGBA, alpha 0 = sky.
  _mask(w, h) {
    const { qa } = this, r = qa.renderer, sc = qa.scene, cam = qa.camera;
    if (!this._rt || this._rt.width !== w || this._rt.height !== h) { this._rt?.dispose(); this._rt = new THREE.WebGLRenderTarget(w, h, { samples: 0 }); }
    if (!this._nm) this._nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    const hidden = [];
    sc.traverse(o => { if (!o.visible) return; if (o.isPoints || o.isSprite || o.isLine || o === qa.atmo.sky || o.material?.side === THREE.BackSide && o.geometry?.type === 'SphereGeometry') { o.visible = false; hidden.push(o); } });
    const bg = sc.background, fog = sc.fog, ov = sc.overrideMaterial, oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), tm = r.toneMapping;
    sc.background = null; sc.fog = null; sc.overrideMaterial = this._nm; r.setClearColor(0x000000, 0); r.toneMapping = THREE.NoToneMapping;
    const prevRT = r.getRenderTarget();
    r.setRenderTarget(this._rt); r.clear(); r.render(sc, cam);
    const buf = new Uint8Array(w * h * 4); r.readRenderTargetPixels(this._rt, 0, 0, w, h, buf);
    r.setRenderTarget(prevRT);
    sc.background = bg; sc.fog = fog; sc.overrideMaterial = ov; r.setClearColor(oc, oa); r.toneMapping = tm;
    for (const o of hidden) o.visible = true;
    return buf;   // rows bottom-up
  }
  async metrics(W = 480) {
    const { qa } = this, cv = qa.renderer.domElement;
    const w = W, h = Math.round(W * cv.height / cv.width);
    const c2 = this._c2 || (this._c2 = document.createElement('canvas')); c2.width = w; c2.height = h;
    const ctx = c2.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = true; ctx.drawImage(cv, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h).data;
    const mask = this._mask(w, h);
    const R = { sky: [], upper_facade: [], facade: [], ground: [], other: [], nonsky: [] }, clip = { sky: 0, upper_facade: 0, facade: 0, ground: 0, other: 0, nonsky: 0 };
    const m3 = new THREE.Matrix3().setFromMatrix4(qa.camera.matrixWorld), n = new THREE.Vector3();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4;
      const r = img[i], g = img[i + 1], b = img[i + 2];
      const L = Math.log2(Math.max(1e-4, 0.2126 * lin[r] + 0.7152 * lin[g] + 0.0722 * lin[b]));
      const cl = Math.max(r, g, b) >= 250 ? 1 : 0;
      let k;
      if (mask[j + 3] < 128) k = 'sky';
      else {
        n.set(mask[j] / 127.5 - 1, mask[j + 1] / 127.5 - 1, mask[j + 2] / 127.5 - 1).applyMatrix3(m3).normalize();
        k = n.y > 0.6 ? 'ground' : Math.abs(n.y) < 0.5 ? 'facade' : 'other';
      }
      R[k].push(L); clip[k] += cl;
      if (k === 'facade' && y < h / 2) { R.upper_facade.push(L); clip.upper_facade += cl; }
      if (k !== 'sky') { R.nonsky.push(L); clip.nonsky += cl; }
    }
    const out = { size: [w, h], unit: 'log2 linear luminance of display pixels (0 = white)' };
    for (const k in R) {
      const a = R[k].sort((p, q) => p - q);
      out[k] = a.length ? { share: +(a.length / (w * h) * 100).toFixed(1), p10: +pct(a, 0.1).toFixed(2), p50: +pct(a, 0.5).toFixed(2), p90: +pct(a, 0.9).toFixed(2), clipPct: +(clip[k] / a.length * 100).toFixed(2) } : null;
    }
    return out;
  }
  // capture a set and save a JSON summary next to the logs
  async captureAll(ids, dir, jsonPath) {
    const res = {};
    for (const id of ids) res[id] = await this.capture(id, dir);
    if (jsonPath) await fetch('/__save?path=' + encodeURIComponent(jsonPath), { method: 'POST', body: JSON.stringify(res, null, 1) });
    return res;
  }
}

export const EXTRA = ['market_night', 'sunset_aerial', 'mist_panorama'];

// ?qa=1&bmrun=before|after : capture LOCKED5 + EXTRA into screenshots/light/<tag>/ and write
// .logs/bench/light_baseline.json (before) or light_after.json (after). Used for headless runs; QA.bm.status shows progress.
async function autorun(bm, tag) {
  const qa = bm.qa; bm.status = 'waiting';
  await qa.settle(4000);
  const json = tag === 'before' ? '.logs/bench/light_baseline.json' : '.logs/bench/light_' + tag + '.json';
  const res = { _meta: { tag, when: new Date().toISOString(), canvas: [qa.renderer.domElement.width, qa.renderer.domElement.height], ua: navigator.userAgent,
    gpu: (() => { const gl = qa.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; })(),
    note: 'renderMs = median wall time of 12 forced composer renders at this canvas size (not 1080p); indicative only' } };
  for (const id of [...LOCKED5, ...EXTRA]) {
    bm.status = 'capturing ' + id;
    try { res[id] = await bm.capture(id, 'screenshots/light/' + tag + '/'); } catch (e) { res[id] = { error: String(e) }; }
    await fetch('/__save?path=' + encodeURIComponent(json), { method: 'POST', body: JSON.stringify(res, null, 1) });
  }
  bm.status = 'done';
}

export function install(qa) {
  qa.bm = new Bookmarks(qa); qa.bookmarks = BOOKMARKS; qa.bm.look10 = LOOK10;
  import('./gridSbs.js').then(m => m.installGrid(qa)).catch(e => console.error('[gridSbs]', e))   // look-AB: QA.gridSbs / QA.lookShot
    .then(() => import('./poseTools.js')).then(m => m.installPose(qa)).catch(e => console.error('[poseTools]', e));   // main 19/12: QA.solvePose / edgeErr / overlay / refGrid
  const tag = new URLSearchParams(location.search).get('bmrun');
  if (tag && /^[a-z0-9_]+$/.test(tag)) autorun(qa.bm, tag).catch(e => { qa.bm.status = 'error ' + e; console.error(e); });
  return qa.bm;
}
