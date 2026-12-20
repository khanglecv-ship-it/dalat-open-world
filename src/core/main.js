import * as THREE from 'three';
import { Heightfield } from '../terrain/heightfield.js';
import { Terrain } from '../terrain/terrain.js';
import { Roads } from '../roads/roads.js';
import { Buildings } from '../buildings/buildings.js';
import { SkyDome } from '../rendering/skyDome.js';
import { NightLights } from '../rendering/nightLights.js';
import { Atmosphere } from '../rendering/atmosphere.js';
import { Water } from '../rendering/water.js';
import { Post } from '../rendering/post.js';
import { ShaderWarm } from '../rendering/shaderWarm.js';   // perf 19/12: background shader pre-compile (light states, new materials)
import { PerfHud } from '../ui/perfHud.js';   // perf 19/12: frame-time graph, key U / ?perf=1
import { Vegetation } from '../vegetation/vegetation.js';
import { PhysWorld } from '../gameplay/world.js';
import { Player } from '../gameplay/player.js';
import { Vehicle, loadVehicleAssets } from '../vehicles/vehicle.js';
import { loadHumanAsset, makeHuman } from '../gameplay/avatar.js';
import { loadTrafficAssets } from '../gameplay/traffic.js';
import { Traffic } from '../gameplay/traffic.js';
import { Input } from './input.js';
import { HUD } from '../ui/hud.js';
import { MoodPanel } from '../ui/moodPanel.js';   // 19/12 mood / time / weather / rain tool panel (key O)
import { Landmarks } from '../landmarks/landmarks.js';
import { initHeroLandmarks } from '../landmarks/heroLandmarks.js';
// camLy.js is loaded dynamically below so a broken landmark module cannot stop the whole game from booting
import { StreetDressing } from '../buildings/dressing.js';
import { ArchBlock } from '../buildings/arch.js';
import { QA } from './qa.js';
import { MOBILE, TOUCH } from './device.js';
import { setCityRenderer } from '../buildings/cityModels.js';
import { TouchControls } from '../ui/touch.js';
import { capLoadedTextures } from './mobileTex.js';
import { SizeCull } from '../rendering/sizeCull.js';

const $ = (id) => document.getElementById(id);
const setLoad = (msg, f) => { $('loadmsg').textContent = msg; $('loadbar').style.width = (f * 100).toFixed(0) + '%'; };

// Visible error banner: a runtime error inside the frame loop otherwise leaves a black/frozen canvas with no hint.
function showFatal(msg) {
  let b = document.getElementById('fatal');
  if (!b) { b = document.createElement('div'); b.id = 'fatal'; b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99;padding:10px 14px;background:#400;color:#fdd;font:13px/1.4 monospace;white-space:pre-wrap;border-radius:6px'; document.body.appendChild(b); }
  b.textContent = 'ERROR — ' + msg + '\n(F12 → Console for details; try ?lowres or a reload)';
}
addEventListener('error', e => showFatal((e.message || e.type) + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')));
addEventListener('unhandledrejection', e => showFatal(String(e.reason && e.reason.message || e.reason)));

async function boot() {
  const params = new URLSearchParams(location.search);
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); showFatal('WebGL context lost (GPU reset or out of memory). Reload the page; ?lowres uses less GPU memory.'); });
  renderer.setPixelRatio(Math.min(devicePixelRatio, params.has('lowres') || MOBILE ? 1 : 1.5));
  setCityRenderer(renderer);   // perf 20/12: city cells are uploaded to the GPU a few meshes per frame before they appear
  if (MOBILE) renderer.capabilities.maxTextureSize = Math.min(renderer.capabilities.maxTextureSize, 1024);   // phone: three.js scales larger images down on upload (VRAM)
  if (MOBILE) capLoadedTextures(512);   // phone: material photos 512 px (signs / murals keep 1024 above)
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 30000);
  const postRef = { p: null };   // resize can fire during loading, before `post` exists (TDZ)
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (postRef.p) postRef.p.setSize(innerWidth, innerHeight); });

  const T0 = performance.now(); const loadTimes = {};
  const mark = (k) => loadTimes[k] = Math.round(performance.now() - T0);
  setLoad('Loading terrain (Copernicus GLO-30, 5 m ground grid)…', 0.05);
  const hf = await new Heightfield().load(); mark('heightfield');
  const atmo = new Atmosphere(renderer, scene);
  const skyDome = new SkyDome(scene, atmo);
  const env = atmo;
  setLoad('Loading OSM road network…', 0.25);
  const roads = await new Roads(hf, scene, env).load(); mark('roads');
  const terrain = new Terrain(hf, scene, env);
  setLoad('Loading building index (OSM + Microsoft ML footprints)…', 0.4);
  const buildings = await new Buildings(hf, scene, env, roads).init(); mark('buildingIndex');
  setLoad('Loading lakes…', 0.5);
  const water = await new Water(renderer, scene, hf, atmo).load(); mark('water');
  const phys = new PhysWorld(hf, roads, buildings);
  const veg = new Vegetation(hf, scene, atmo, roads, buildings);
  const input = new Input(canvas);
  const touch = TOUCH ? new TouchControls(input) : null;   // phone: joystick + look zone + buttons
  if (MOBILE) console.info('[device] phone profile: no full-detail city cells, pixel ratio 1, no MSAA / GTAO, 2048 shadow map');
  const player = new Player(scene, camera, phys, input);
  setLoad('Building landmarks…', 0.6);
  const landmarks = new Landmarks({ scene, hf, roads, buildings, phys, veg, atmo, water });
  await landmarks.init(); mark('landmarks');
  await initHeroLandmarks({ scene, hf, buildings, phys, veg, landmarks });
  try { const { initCamLy } = await import('../landmarks/camLy.js'); await initCamLy({ scene, hf, buildings, phys, veg, landmarks, atmo, water }); } catch (e) { console.error('[camLy] init failed', e); }   // Thác Cam Ly + NĐQ No. 31 dressing (lowers the heightfield before terrain streams)
  const dressing = new StreetDressing({ scene, hf, roads, buildings, atmo, landmarks });
  // hero-detail block (art pass): Truong Cong Dinh around On The Rocks
  const otr = landmarks.get('on_the_rocks');
  const arch = await new ArchBlock({ scene, hf, roads, buildings, atmo, veg, dressing, phys }, { name: 'truong_cong_dinh', x: otr.x + 18, z: otr.z + 16, r: 95 }).init(); mark('archKit');
  const traffic = new Traffic({ scene, hf, roads, phys });

  // vehicles parked at real roadsides near key places
  await Promise.all([loadVehicleAssets(), loadHumanAsset(), loadTrafficAssets()]); mark('vehicleAsset');
  scene.remove(player.avatar); player.avatar = makeHuman(); scene.add(player.avatar);   // swap in the rigged character
  const cars = [];
  const spawnCar = (x, z, h, color, name) => { const v = new Vehicle(scene, phys, { color, name }); v.place(x, z, h); cars.push(v); return v; };
  for (const s of landmarks.carSpawns) spawnCar(s.x, s.z, s.h, s.color, s.name);

  const hud = new HUD({ hf, roads, landmarks, player, atmo });
  const moodPanel = new MoodPanel(atmo); window.QA && (window.QA.moodPanel = moodPanel);
  const post = new Post(renderer, scene, camera, atmo); postRef.p = post;

  // start position
  const start = landmarks.get(params.get('at') || 'hoa_binh');
  player.place(start.spawn.x, start.spawn.z, start.spawn.yaw ?? 0);
  if (params.has('hour')) atmo.hour = parseFloat(params.get('hour'));
  if (params.has('weather')) atmo.setWeather(params.get('weather'));

  // warm-up streaming around start
  setLoad('Streaming world around start…', 0.75);
  const focus = () => (state.car ? state.car.pos : player.pos);
  const state = { car: null, enterT: 0, interior: 0, photo: 0 };
  for (let i = 0; i < 60; i++) {
    terrain.update(focus(), 50); buildings.update(focus());
    await new Promise(r => setTimeout(r, 16));
    if (!buildings.loading.size && i > 10) break;
  }
  veg.update(focus(), 400); mark('firstStream');
  $('loading').remove(); $('hud').hidden = false;

  const nightLights = new NightLights(scene, atmo, { dressing, arch });
  const warm = new ShaderWarm(renderer, scene, camera, { nightLights });
  const sizeCull = new SizeCull(scene, camera, renderer, atmo);
  const qa = new QA({ renderer, scene, camera, player, cars, atmo, landmarks, terrain, buildings, veg, roads, hf, state, input, hud, water, loadTimes, traffic, post, dressing, phys, arch });
  hud.water = water;
  window.QA = qa;
  qa.warm = warm; qa.sizeCull = sizeCull;
  const perfHud = new PerfHud(renderer, warm); qa.perfHud = perfHud;
  if (params.has('qa')) import('./bookmarks.js').then(m => m.install(qa)).catch(e => console.error('[bookmarks]', e));   // package B: QA.bm locked cameras + luminance metric

  // main loop
  const clock = new THREE.Clock();
  let frames = 0, fpsT = 0, fps = 0;
  const vfw = new THREE.Vector3();
  qa.enterExit = () => enterExit(); // exposed for automated tests (key handling is skipped while qa.busy)
  function enterExit() {
    if (state.car) {
      const c = state.car; const side = new THREE.Vector3(Math.cos(c.heading), 0, -Math.sin(c.heading)).multiplyScalar(-1.6);
      let px = c.pos.x + side.x, pz = c.pos.z + side.z;
      player.place(px, pz, c.heading); player.active = true; c.driver = null; c.speed *= 0.3; state.car = null; state.enterT = 0.6; c.lights = atmo.uNight.value > 0.5 && false;
    } else {
      let best = null, bd = 4.5;
      for (const c of cars) { const d = c.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = c; } }
      if (best) { state.car = best; best.driver = player; player.active = false; player.avatar.visible = false; state.enterT = 0.6; best.lights = atmo.uNight.value > 0.3; }
    }
  }
  let camMode = 'chase';
  // QA frame pump: a hidden/backgrounded pane throttles requestAnimationFrame to ~1 fps, which stalls scripted
  // captures and drives. While a QA run is busy, a MessageChannel loop steps frames when rAF has gone quiet.
  let lastFrameT = performance.now();
  const pump = new MessageChannel();
  pump.port1.onmessage = () => {
    if (qa.busy && performance.now() - lastFrameT > 40) frame(false);
    if (qa.busy) pump.port2.postMessage(0); else setTimeout(() => pump.port2.postMessage(0), 200);
  };
  pump.port2.postMessage(0);
  function frame(fromRaf = true) {
    if (fromRaf !== false) requestAnimationFrame(frame);
    lastFrameT = performance.now();
    const dt = Math.min(clock.getDelta(), 0.05);
    input.frame();
    touch?.update();
    if (!qa.busy) {
      if (input.pressed('KeyF')) enterExit();
      if (input.pressed('KeyV')) { if (state.car) camMode = camMode === 'chase' ? 'hood' : 'chase'; else player.mode = player.mode === 'fp' ? 'tp' : 'fp'; }
      if (input.pressed('KeyT')) { atmo.clearSunset(); atmo.hour = (atmo.hour + 1.5) % 24; }
      if (input.pressed('KeyR')) { atmo.clearSunset(); atmo.cycleWeather(); }
      // time-of-day presets (Đà Lạt, mid-December: sunrise ~06:00, sunset ~17:30)
      if (input.pressed('KeyB')) { atmo.clearSunset(); atmo.hour = 6.2; atmo.envTimer = 99; }   // bình minh (sunrise)
      if (input.pressed('KeyO')) moodPanel.toggle();   // bảng thời tiết / giờ / hoàng hôn / mưa
      if (input.pressed('KeyU')) perfHud.toggle();   // perf 19/12: frame-time graph / draw calls
      if (input.pressed('KeyH')) atmo.cycleSunset();   // hoàng hôn: 4 real Đà Lạt sunset types (cháy / pastel / hồng tím / sau mưa), refs 42_dalat_sunset
      if (input.pressed('KeyN')) { atmo.clearSunset(); atmo.hour = 20.5; atmo.envTimer = 99; }   // đêm (night)
      if (input.pressed('KeyJ')) { atmo.clearSunset(); atmo.setWeather(atmo.weatherName === 'rain' || atmo.weatherName === 'storm' ? 'clear' : 'rain'); }   // mưa (rain toggle)
      if (input.pressed('KeyG')) hud.toggleMenu(qa);
      if (input.pressed('KeyM')) hud.toggleMap(qa);
      if (input.pressed('KeyL') && state.car) state.car.lights = !state.car.lights;
      if (input.pressed('KeyP')) qa.shot('screenshots/iterations/manual_' + Date.now() + '.png');
      if (input.pressed('Backquote') || input.pressed('KeyY')) { input.fly = !input.fly; if (!input.fly) player.vel.set(0, 0, 0); }
    }
    // simulation
    if (state.car) {
      const c = state.car;
      c.yawCam = (c.yawCam ?? 0) - input.lookDX * 0.003;
      const thr = input.axis('fwd'); c.braking = thr < 0 && c.speed > 0.5;
      c.update(dt, qa.autopilot || { throttle: thr, steer: input.axis('steer'), hand: input.down('Space') });
      // camera
      if (camMode === 'chase') {
        c.yawCam *= Math.exp(-dt * 1.2);
        const back = new THREE.Vector3(Math.sin(c.heading + c.yawCam), 0, Math.cos(c.heading + c.yawCam));
        const want = c.pos.clone().addScaledVector(back, 7.2).add(new THREE.Vector3(0, 2.6 + Math.max(0, -c.slope * 4), 0));
        const gy = hf.height(want.x, want.z) + 0.8; if (want.y < gy) want.y = gy;
        camera.position.lerp(want, state.enterT > 0 ? 0.12 : 1 - Math.exp(-dt * 8));
        camera.lookAt(c.pos.x, c.pos.y + 1.3, c.pos.z);
      } else {
        const m = c.mesh.matrixWorld; camera.position.set(-0.35, 1.25, -0.2).applyMatrix4(m);
        vfw.set(-0.35, 1.2, -8).applyMatrix4(m); camera.lookAt(vfw);
      }
    } else {
      player.update(dt); player.updateCamera(dt);
    }
    for (const c of cars) if (c !== state.car) c.update(dt, { throttle: 0, steer: 0, hand: true });
    state.enterT = Math.max(0, state.enterT - dt);
    // interior lighting state
    const inInterior = !state.car && player.groundSrc === 'interior';
    state.interior += ((inInterior ? 1 : 0) - state.interior) * Math.min(1, dt * 3);
    const f = focus();
    atmo.update(dt, camera.position, f); skyDome.update(camera.position); nightLights.update(dt, camera.position);
    landmarks.update(dt, camera, state);
    atmo.hemi.intensity *= 1 - 0.92 * state.interior; atmo.sun.intensity *= 1 - 0.97 * state.interior;
    scene.environmentIntensity = (atmo.envBase ?? 0.8) * (1 - 0.85 * state.interior);
    scene.fog.density = atmo.encodeFog(atmo.fogD * (1 - state.interior));
    // streaming (time-sliced)
    const camP = camera.position;
    terrain.update(camP, 3); buildings.update(camP); veg.update(camP, 3);
    dressing.update(camP); arch.update(camP); traffic.update(dt, camP, state);
    // planar reflection for the nearest lake
    sizeCull.update(dt);   // HZD-style screen-size threshold: sub-pixel props not drawn, tiny shadows dropped
    warm.update(dt);   // perf 19/12: compile upcoming light states / new materials before they are drawn
    water.update(camera, renderer, scene, [veg.group, dressing.group, atmo.rain, traffic.group].filter(Boolean));
    post.render(dt, state);
    hud.update(dt, state, fps); moodPanel.update(); perfHud.update();
    input.endFrame();
    frames++; fpsT += dt; qa.tick(dt);
    if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  }
  frame();
}
boot().catch(e => { console.error(e); const m = document.getElementById('loadmsg'); if (m) m.textContent = 'ERROR: ' + e.message; });
