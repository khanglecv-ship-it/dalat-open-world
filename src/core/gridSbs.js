// look-AB (2026-12-15): locked-camera look shots + proportion-grid side-by-side (PROPORTIONS_FIX.md "Proportion grid
// comparison"). Installed by bookmarks.js under ?qa=1:
//   await QA.lookShot('vm_1215', { dir: 'screenshots/look/ab/grade/', tod: 'bluehour' })    -> { path, metrics, exposure... }
//   await QA.gridSbs('vm_1215')                       -> screenshots/tcd/proportions/grid_sbs_vm_1215.jpg (video | game)
//   await QA.gridSbs('vm_1215', { suffix: '_after', hour: 21 })
// The game half is rendered at a forced 1600x900 drawing buffer (16:9 like the video frames; CSS size unchanged).
// The grid (12 x 8) and the guides are drawn identically on both halves. Guides are measured on the VIDEO frame
// (pixel units of the 1094 x 615 research frames, by eye, see CAMERAS.md) and copied unchanged onto the game half:
//   horizon (eye line / street vanishing point), gf = ground-floor opening head of the main lot, sign = top of its fascia,
//   cornice = cornice / slab edge of the main lot, walls = x of the lot party walls.
// Video frames are research only: they are read from references/ at run time and never become textures.
import { BOOKMARKS } from './bookmarks.js';

export const FRAME_W = 1094, FRAME_H = 615;
export const GUIDES = {
  vm_1125: { main: 'Góc Của Nhỏ', horizon: 345, gf: 232, sign: 92, cornice: null, walls: [212, 458, 528, 640] },
  vm_1132: { main: 'Thiên Long (left, 2nd lot)', horizon: 350, gf: 245, sign: 105, cornice: null, walls: [145, 345, 840] },
  vm_1140: { main: 'tyna / Hoa Sữa stone corner', horizon: 375, gf: 238, sign: 205, cornice: 40, walls: [160, 555, 1005] },
  vm_1155: { main: 'Quán Hoa Sữa', horizon: 330, gf: 190, sign: 40, cornice: null, walls: [330, 430] },
  vm_1215: { main: 'Thiên Long Farm (No. 15)', horizon: 290, gf: 222, sign: 112, cornice: null, walls: [62, 283, 505, 745, 945] },
  vm_1230: { main: 'Saigon Chill (08 TCĐ)', horizon: 290, gf: 85, sign: 30, cornice: null, walls: [262] },
  vm_1237: { main: 'Ấp (grille)', horizon: 310, gf: 18, sign: null, cornice: null, walls: [535, 935] },
};
// time-of-day presets used by look shots (hour, weather); atmosphere.js has the same table for ?tod=
export { TOD } from '../rendering/look.js';
import { TOD } from '../rendering/look.js';

function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('no image ' + src)); i.src = src; }); }

export function installGrid(qa) {
  const bm = qa.bm;
  // pose + hour/weather, settle, forced 1600x900, clock locked; returns the restore function of the forced size
  async function poseAndRender(id, o) {
    const B0 = o.pose || BOOKMARKS[id]; if (!B0) throw new Error('unknown bookmark ' + id);
    const b = { fov: 62, ev: 0, clock: 600, ...B0 };
    const t = o.tod ? TOD[o.tod] : null, hour = o.hour ?? (t ? t.hour : b.hour), weather = o.weather ?? (t ? t.weather : b.weather);
    const a = qa.atmo;
    a.sunset = (o.sunset ?? (t && t.sunset) ?? b.sunset) || null;   // main 19/12: sunset styles (look.js SUNSET) via tod 'hh_*' or o.sunset
    qa.camera.fov = b.fov; qa.camera.updateProjectionMatrix();
    a.hour = hour; a.setWeather(weather, true); a.evBias = b.ev; a.envTimer = 99;
    bm._pose(b);
    await qa.settle(o.settle ?? 2000); await qa.wait(o.extra ?? 2500);
    // look-AB2: wait for the arch pass (hero swaps, e.g. Hoa Sữa) to finish rebuilding before capture (max 15 s)
    for (let i = 0; i < 60 && (qa.arch?.dirty || qa.buildings?.loading?.size); i++) await qa.wait(250);
    if (qa.arch?.dirty) await qa.wait(1500);
    bm._pose(b); a.hour = hour; a.setWeather(weather, true); a.uTime.value = b.clock; a.envTimer = 99;
    // coordinator 17/12: hide the PLAYER avatar during look/grid shots (with a high eye it sat in frame, e.g. fork_nobar eye 3.3 "food-box person")
    const av = qa.player && qa.player.avatar, avObj = av && (av.isObject3D ? av : (av.group || av.root || av.mesh || null));
    // player.js resets avatar.visible every frame, so move the avatar's meshes to an unused render layer for the shot instead
    const avMasks = []; if (avObj) avObj.traverse(m => { avMasks.push([m, m.layers.mask]); m.layers.set(31); });
    const rS = qa._forceSize(o.w || 1600, o.h || 900), rA = qa._forceAO(o.ao ?? true), restore = () => { rA(); rS(); for (const [m, k] of avMasks) m.layers.mask = k; };   // GTAO pinned on for every look shot
    qa.camera.fov = b.fov; qa.camera.updateProjectionMatrix();
    await qa.frames(4); a.uTime.value = b.clock; await qa.frames(3);
    return { b, hour, weather, restore };
  }
  qa._poseAndRender = poseAndRender;   // main 19/12: used by poseTools.js (QA.overlay / QA.edgeErr)
  qa.lookShot = async (id, o = {}) => {
    const was = qa.busy; qa.busy = true; let r;
    try {
      r = await poseAndRender(id, o);
      const path = (o.dir || 'screenshots/look/ab/') + (o.name || id) + '.jpg';
      const data = qa.renderer.domElement.toDataURL('image/jpeg', o.q ?? 0.92);
      await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: data });
      const metrics = o.metrics === false ? null : await bm.metrics();
      const P = qa.post, A = qa.atmo;
      return { id, path, hour: r.hour, weather: r.weather, tod: o.tod || null, graded: !!(A.look && A.look.on), interior: null,
        exposure: +qa.renderer.toneMappingExposure.toFixed(4), bloom: { strength: +P.bloom.strength.toFixed(3), thresholdExposed: +(P.bloom.threshold * qa.renderer.toneMappingExposure).toFixed(3) },
        lut: !!(P.lutPass && P.lutPass.enabled), ao: !!(P.ao && P.ao.enabled), size: qa.renderer.domElement.width + 'x' + qa.renderer.domElement.height, metrics };
    } finally { if (r) r.restore(); qa.busy = was; }
  };
  // proportion-grid side-by-side; o.gamePath = use an existing game shot instead of rendering one
  qa.gridSbs = async (id, o = {}) => {
    // coordinator 17/12: o.pose = ad-hoc bookmark object (fit a pose before it is registered), o.ref = reference path override.
    // PORTRAIT refs (TikTok 720x1280 etc.): both halves become the ref's aspect (no stretching) and the game is rendered
    // at the same aspect (o.w/o.h default 720x1280), so the 12x8 grid cells are directly comparable. Note: bookmark fov is the
    // VERTICAL fov, so a portrait phone frame needs a larger fov than a landscape one.
    const G = GUIDES[id], b = o.pose || BOOKMARKS[id]; if (!b) throw new Error('unknown bookmark ' + id);
    const refSrc = o.ref || (b.frame ? 'references/30_video_qewy90/frames_tcd/' + b.frame + '.jpg' : b.ref);
    let refImg = null; if (refSrc) { try { refImg = await loadImg(refSrc); } catch (e) { console.warn(e); } }
    // coordinator 17/12 v2: crop black letterbox / pillarbox bars (rows/cols whose mean luma < 10) and keep the reference's
    // OWN aspect for landscape refs too (owner photos are rarely 16:9); the game is rendered at that same aspect.
    let crop = refImg ? { x: 0, y: 0, w: refImg.naturalWidth, h: refImg.naturalHeight } : null;
    if (refImg && o.crop !== false) {
      const s = document.createElement('canvas'); s.width = crop.w; s.height = crop.h; const sx = s.getContext('2d', { willReadFrequently: true }); sx.drawImage(refImg, 0, 0);
      const d = sx.getImageData(0, 0, crop.w, crop.h).data, Wd = crop.w, Hd = crop.h;
      const rowDark = (y) => { let t = 0; for (let i = 0; i < Wd; i += 4) { const k = (y * Wd + i) * 4; t += d[k] + d[k + 1] + d[k + 2]; } return t / (3 * Math.ceil(Wd / 4)) < 10; };
      const colDark = (xx) => { let t = 0; for (let j = 0; j < Hd; j += 4) { const k = (j * Wd + xx) * 4; t += d[k] + d[k + 1] + d[k + 2]; } return t / (3 * Math.ceil(Hd / 4)) < 10; };
      let y0 = 0, y1 = Hd - 1, x0 = 0, x1 = Wd - 1;
      while (y0 < Hd / 3 && rowDark(y0)) y0++; while (y1 > Hd * 2 / 3 && rowDark(y1)) y1--;
      while (x0 < Wd / 3 && colDark(x0)) x0++; while (x1 > Wd * 2 / 3 && colDark(x1)) x1--;
      crop = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    const ra = crop ? crop.w / crop.h : 16 / 9;
    const portrait = o.portrait ?? (ra < 0.95);
    const H = portrait ? 960 : Math.round(960 / ra), W = portrait ? Math.round(960 * ra) : 960;
    if (!o.w && crop) { o = portrait ? { ...o, w: Math.round(1280 * ra), h: 1280 } : { ...o, w: 1600, h: Math.round(1600 / ra) }; }
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H + 34;
    const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    // main 19/12: a solved pose with roll (tilted photo) -> rotate the ref into the roll-0 game frame (QA.solvePose)
    if (refImg) { if (b.roll) { x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.translate(W / 2, H / 2); x.rotate(-b.roll); x.drawImage(refImg, crop.x, crop.y, crop.w, crop.h, -W / 2, -H / 2, W, H); x.restore(); } else x.drawImage(refImg, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H); }
    if (o.gamePath) x.drawImage(await loadImg(o.gamePath + '?' + Date.now()), W, 0, W, H);
    else {
      const was = qa.busy; qa.busy = true; let r;
      try { r = await poseAndRender(id, o); x.drawImage(qa.renderer.domElement, W, 0, W, H); }
      finally { if (r) r.restore(); qa.busy = was; }
    }
    // grid 12 x 8 on both halves
    for (const ox of [0, W]) {
      x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let i = 1; i < 12; i++) { const X = ox + W * i / 12 + 0.5; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); }
      for (let j = 1; j < 8; j++) { const Y = H * j / 8 + 0.5; x.beginPath(); x.moveTo(ox, Y); x.lineTo(ox + W, Y); x.stroke(); }
      if (!G) continue;
      const hl = (v, col, lab) => { if (v == null) return; const Y = v / FRAME_H * H; x.strokeStyle = col; x.lineWidth = 2; x.setLineDash([10, 6]); x.beginPath(); x.moveTo(ox, Y); x.lineTo(ox + W, Y); x.stroke(); x.setLineDash([]); x.fillStyle = col; x.font = 'bold 13px sans-serif'; x.fillText(lab, ox + 6, Y - 4); };
      hl(G.horizon, '#3cf', 'horizon / eye'); hl(G.gf, '#f93', 'GF head'); hl(G.sign, '#ff3', 'sign top'); hl(G.cornice, '#f5f', 'cornice');
      for (const v of G.walls || []) { const X = ox + v / FRAME_W * W; x.strokeStyle = '#4f4'; x.lineWidth = 2; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); x.setLineDash([]); }
    }
    x.fillStyle = '#fff'; x.font = 'bold 15px sans-serif';
    x.fillText((refSrc ? (b.frame ? 'video QEwy90 ' + b.frame + ' (research only)' : refSrc.split('/').pop() + ' (research only)') : 'no reference') + (G ? '  ·  main lot: ' + G.main : ''), 8, H + 22);
    x.fillText('game ' + id + '  ·  vFOV ' + b.fov + '° (' + (portrait ? 'portrait' : 'ref aspect ' + ra.toFixed(2)) + ')  eye ' + (b.eye || 1.62) + ' m  ·  ' + (o.label || '') + '  ·  guides copied from the video half', W + 8, H + 22);
    const path = (o.dir || 'screenshots/tcd/proportions/') + 'grid_sbs_' + id + (o.suffix || '') + '.jpg';
    await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
    return path;
  };
  // plain side-by-side (no grid) of the video frame and an existing game shot, for the look report (research use only)
  qa.sbs = async (id, gamePath, outPath, label = '') => {
    const b = BOOKMARKS[id], W = 960, H = 540, c = document.createElement('canvas'); c.width = W * 2; c.height = H + 30;
    const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    const refSrc = b.frame ? 'references/30_video_qewy90/frames_tcd/' + b.frame + '.jpg' : b.ref;
    if (refSrc) x.drawImage(await loadImg(refSrc), 0, 0, W, H);
    x.drawImage(await loadImg(gamePath + '?' + Date.now()), W, 0, W, H);
    x.fillStyle = '#ff3'; x.font = 'bold 15px sans-serif'; x.fillText(b.frame ? 'video ' + b.frame + ' (research only)' : 'reference', 8, H + 20); x.fillText('game ' + id + ' ' + label, W + 8, H + 20);
    await fetch('/__save?path=' + encodeURIComponent(outPath), { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
    return outPath;
  };
  return qa.gridSbs;
}
