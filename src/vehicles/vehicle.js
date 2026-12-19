import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Hero vehicle asset (blender/scripts/build_car.py): original compact MPV/hatch, lofted subdivision body,
// boolean wheel arches and shut lines, lamp cut-outs with flush lenses, modelled tyres/rims/brakes, interior.
let CAR = null;
let GLASS = null;   // one shared fresnel glass material for every car asset
function glassMaterial() {
  if (GLASS) return GLASS;
  const gm = new THREE.MeshStandardMaterial({ color: 0x06080a, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 2.0, name: 'CarGlass' });
  gm.blending = THREE.CustomBlending; gm.blendSrc = THREE.OneFactor; gm.blendDst = THREE.OneMinusSrcAlphaFactor;
  gm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), -normal), 0.0, 1.0), 4.0); gl_FragColor = vec4(outgoingLight, mix(0.35, 0.95, fr));'); };
  return (GLASS = gm);
}
// material / shadow setup shared by the player car and every traffic car level (far LODs: no shadow casting)
function prepCar(root, { cast = true, receive = true } = {}) {
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = cast; o.receiveShadow = receive;
    const m = o.material;
    if (m.name === 'CarGlass') { o.material = glassMaterial(); o.castShadow = false; o.renderOrder = 2; }
    else if (m.name === 'LampLens' || m.name === 'TailLens' || m.name === 'Indicator') { if (m.transparent) { m.depthWrite = false; o.renderOrder = 3; } m.roughness = 0.05; }
    if (m.name === 'CarPaint') { m.envMapIntensity = 1.4; }
    if (m.name === 'Chrome' || m.name === 'Rim') m.envMapIntensity = 1.5;
  });
  return root;
}
export async function loadVehicleAssets(url = 'public/models/vehicles/car_hatch.glb') {
  try {
    const g = await new GLTFLoader().loadAsync(url); CAR = prepCar(g.scene);
  } catch (e) { console.warn('vehicle asset failed, using fallback model', e); CAR = null; }
}
export function hasCarAsset() { return !!CAR; }

// ---- traffic fleet (blender/scripts/build_modern_cars.py): generic modern city EVs, 7-seat MPV, 16-seat minibus and
// the hatch above, each with <name>_lod1.glb / _lod2.glb (joined + decimated, reduced material set, opaque glass).
// Every instance is a THREE.LOD (full detail < 40 m, LOD1 < 120 m, LOD2 beyond); only LOD0 casts shadows.
// A file that fails to load just drops that model (or level) from the mix.
export const CAR_KINDS = ['ev_hatch', 'ev_mini', 'mpv7', 'van16', 'car_hatch'];
export const CAR_LOD_DIST = [0, 40, 120];
const FLEET = {};                       // kind -> { levels: [lod0, lod1, lod2] (null = missing), head, tail }
const PAINTS = new Map();               // colour / two-tone key -> shared clear-coat paint (traffic cars share materials)
let BAR = null;                         // ev_hatch_lightbar.glb: full-width front light bar of the white EV-crossover variant
const BAR_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: 1.6, roughness: 0.25, name: 'LightBar' });
export async function loadCarFleet(base = 'public/models/vehicles/') {
  const loader = new GLTFLoader();
  const load = (f) => loader.loadAsync(base + f).then(g => g.scene, e => { console.warn('[vehicle] fleet asset missing', f, e?.message || e); return null; });
  await Promise.all([...CAR_KINDS.map(async (k) => {
    const [l0, l1, l2] = await Promise.all([k === 'car_hatch' ? null : load(k + '.glb'), load(k + '_lod1.glb'), load(k + '_lod2.glb')]);
    FLEET[k] = { levels: [l0 && prepCar(l0), l1 && prepCar(l1, { cast: false }), l2 && prepCar(l2, { cast: false, receive: false })] };
  }), load('ev_hatch_lightbar.glb').then(s => { s?.traverse(o => { if (o.isMesh && !BAR) BAR = o.geometry; }); })]);
}
function fleetLevel0(kind) { return kind === 'car_hatch' ? CAR : FLEET[kind]?.levels[0] || null; }
export function hasCarKind(kind) { return !!fleetLevel0(kind); }
// Two-tone taxi paint (refs 20 §5: sky-blue + white MPV taxis): plain paint split by a rising "swoosh" line in car space
// (y up, -z front): the lower colour runs from ~0.6 m at the nose up to just under the window line at the tail. No text.
function twoToneMaterial(top, bottom) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.30, metalness: 0.40, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4, name: 'CarPaint' });
  const uTop = { value: new THREE.Color(top) }, uBot = { value: new THREE.Color(bottom) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTwoTop = uTop; sh.uniforms.uTwoBot = uBot;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwoPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwoPos = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwoPos;\nuniform vec3 uTwoTop, uTwoBot;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float twoB = mix(0.60, 1.0, smoothstep(-1.9, 2.1, vTwoPos.z)) + 0.03 * sin(vTwoPos.z * 1.4 + 0.6);
        float twoW = fwidth(vTwoPos.y) + 0.004;
        diffuseColor.rgb = mix(uTwoBot, uTwoTop, smoothstep(twoB - twoW, twoB + twoW, vTwoPos.y));`);
  };
  m.customProgramCacheKey = () => 'carTwoTone';
  return m;
}
// opts: { twoTone: [topHex, bottomHex] } two-tone paint; { lightBar: true } adds the front light bar (LOD0 + LOD1)
export function trafficCarGLB(color, kind, opts = {}) {
  const l0 = fleetLevel0(kind); if (!l0) return null;
  const f = FLEET[kind] || (FLEET[kind] = { levels: [null, null, null] });
  const key = opts.twoTone ? 'two:' + opts.twoTone.join(':') : color;
  let paint = PAINTS.get(key);
  if (!paint) PAINTS.set(key, paint = opts.twoTone ? twoToneMaterial(...opts.twoTone)
    : new THREE.MeshPhysicalMaterial({ color, roughness: 0.30, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4, name: 'CarPaint' }));
  const lod = new THREE.LOD();
  [l0, f.levels[1], f.levels[2]].forEach((src, i) => {
    if (!src) return;
    const c = src.clone(true);
    c.traverse(o => {
      if (!o.isMesh) return;
      const n = o.material.name;
      if (n === 'CarPaint') o.material = paint;
      else if (n === 'HeadLED') o.material = f.head || (f.head = Object.assign(o.material.clone(), { emissive: new THREE.Color(1, 0.96, 0.88) }));
      else if (n === 'TailLens') o.material = f.tail || (f.tail = Object.assign(o.material.clone(), { emissive: new THREE.Color(1, 0.06, 0.02) }));
    });
    if (opts.lightBar && BAR && i < 2) { const b = new THREE.Mesh(BAR, BAR_MAT); b.name = 'light_bar'; c.add(b); }
    lod.addLevel(c, CAR_LOD_DIST[i]);
  });
  lod.userData = { kind, paint, livery: opts.twoTone ? 'twoTone' : opts.lightBar ? 'lightBar' : null };
  return lod;
}
export function carModelGLB(color) {
  const g = CAR.clone(true);
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.30, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4, name: 'CarPaint' });
  let lamp = null, tail = null;
  g.traverse(o => {
    if (!o.isMesh) return;
    const n = o.material.name;
    if (n === 'CarPaint') o.material = paint;
    else if (n === 'HeadLED') { lamp = lamp || o.material.clone(); o.material = lamp; }
    else if (n === 'TailLens') { tail = tail || o.material.clone(); o.material = tail; }
  });
  lamp = lamp || new THREE.MeshStandardMaterial(); tail = tail || new THREE.MeshStandardMaterial();
  lamp.emissive = new THREE.Color(1, 0.96, 0.88); tail.emissive = new THREE.Color(1, 0.06, 0.02);
  const body = g.getObjectByName('body');
  const wheels = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].map(n => g.getObjectByName(n));
  g.userData = { body, wheels, lamp, tail, paint };
  return g;
}

// Original compact hatchback + scooter. Simplified rigid-body: 4 ray-cast wheels with spring/damper
// suspension sampled on the real ground (terrain/roads), engine/brake forces, gravity along the slope
// (so steep Da Lat streets matter), grip-limited lateral force, building collisions.
function carModel(color = 0x8a1f1f) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b0f12, roughness: 0.05, metalness: 0.2, transmission: 0, opacity: 0.85, transparent: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.2, metalness: 1 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.0 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a00, emissiveIntensity: 0.3 });
  const body = new THREE.Group(); g.add(body);
  const shape = new THREE.Shape(); // side profile (x = length, y = height), extruded across width
  shape.moveTo(-1.95, 0.32); shape.lineTo(1.9, 0.32); shape.quadraticCurveTo(2.02, 0.36, 2.0, 0.62); shape.lineTo(1.92, 0.78);
  shape.quadraticCurveTo(1.3, 0.92, 0.75, 0.95); shape.lineTo(0.1, 1.42); shape.lineTo(-1.45, 1.46); shape.quadraticCurveTo(-1.85, 1.42, -1.92, 1.1); shape.lineTo(-1.98, 0.6); shape.closePath();
  const ext = new THREE.ExtrudeGeometry(shape, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 3, steps: 1 });
  ext.translate(0, 0, -0.83); ext.rotateY(Math.PI / 2);
  const shell = new THREE.Mesh(ext, paint); shell.castShadow = true; body.add(shell);
  // windows as slightly inset dark panels
  const win = new THREE.Shape(); win.moveTo(0.68, 0.98); win.lineTo(0.12, 1.37); win.lineTo(-1.38, 1.4); win.lineTo(-1.62, 1.0); win.closePath();
  const wg = new THREE.ShapeGeometry(win); wg.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(wg, glass); w.position.x = s * 0.915; w.scale.x = s; body.add(w); }
  const wind = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), glass); wind.position.set(0, 1.2, -0.43); wind.rotation.x = -0.95; body.add(wind);
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.45), glass); rear.position.set(0, 1.25, 1.9); rear.rotation.x = 0.35; body.add(rear);
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.05), lamp); hl.position.set(s * 0.6, 0.72, -2.03); body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.05), tail); tl.position.set(s * 0.65, 0.95, 2.01); body.add(tl);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), paint); mir.position.set(s * 1.0, 1.0, -0.55); body.add(mir);
  }
  const bump = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 0.15), dark); bump.position.set(0, 0.42, -2.0); body.add(bump);
  const bump2 = bump.clone(); bump2.position.z = 2.0; body.add(bump2);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0xf0f0e8 })); plate.position.set(0, 0.55, 2.09); body.add(plate);
  const wheels = [];
  const tyre = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 20); tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.2, 0.2, 0.23, 10); rim.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.78, -1.3], [0.78, -1.3], [-0.78, 1.25], [0.78, 1.25]]) {
    const w = new THREE.Group(); const t = new THREE.Mesh(tyre, dark); t.castShadow = true; w.add(t); w.add(new THREE.Mesh(rim, chrome));
    w.position.set(x, 0.31, z); g.add(w); wheels.push(w);
  }
  g.userData = { body, wheels, lamp, tail };
  return g;
}

export class Vehicle {
  constructor(scene, phys, opts = {}) {
    this.scene = scene; this.phys = phys;
    this.mesh = CAR ? carModelGLB(opts.color) : carModel(opts.color); scene.add(this.mesh);
    this.pos = new THREE.Vector3(); this.heading = 0; this.speed = 0; this.lat = 0; this.steer = 0; this.yawRate = 0;
    this.mass = 1150; this.wheelBase = 2.55; this.track = 1.56;
    this.wheelOff = [[-0.78, -1.3], [0.78, -1.3], [-0.78, 1.25], [0.78, 1.25]];
    this.susp = [0, 0, 0, 0]; this.suspV = [0, 0, 0, 0]; this.pitch = 0; this.roll = 0; this.yBody = 0; this.vy = 0; this.air = false;
    this.name = opts.name || 'Car'; this.driver = null; this.lights = false;
    this.headLight = new THREE.SpotLight(0xfff0d8, 0, 60, 0.5, 0.5, 1.5); this.headLight.position.set(0, 0.8, -2.1);
    this.headLight.visible = false; this.headLight.target.position.set(0, 0, -12); this.mesh.add(this.headLight); this.mesh.add(this.headLight.target);
  }
  place(x, z, heading) { this.pos.set(x, this.phys.ground(x, z).y, z); this.heading = heading; this.speed = 0; this.yBody = this.pos.y; this._sync(0); }
  update(dt, ctl) {
    // ctl: {throttle -1..1, steer -1..1, brake bool, hand bool}
    const g = 9.81;
    const fwd = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    // ground under wheels -> body pitch/roll
    const hs = this.wheelOff.map(([x, z]) => { const wx = this.pos.x + x * Math.cos(this.heading) + z * Math.sin(this.heading), wz = this.pos.z - x * Math.sin(this.heading) + z * Math.cos(this.heading); return this.phys.ground(wx, wz, this.yBody + 0.6).y; });
    const front = (hs[0] + hs[1]) / 2, back = (hs[2] + hs[3]) / 2, leftH = (hs[0] + hs[2]) / 2, rightH = (hs[1] + hs[3]) / 2;
    const slope = (front - back) / this.wheelBase; // + = uphill ahead
    const targetPitch = Math.atan(slope), targetRoll = Math.atan((leftH - rightH) / this.track);
    const groundY = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
    // longitudinal forces
    const vmax = 24;
    let F = 0;
    const thr = ctl.throttle;
    if (thr > 0) F = (this.speed < 0 ? 9000 : 4200 * (1 - Math.max(0, this.speed) / vmax)) * thr;
    else if (thr < 0) F = this.speed > 0.5 ? 9500 * thr : 2200 * thr * (this.speed > -6 ? 1 : 0);
    if (ctl.hand) F -= Math.sign(this.speed) * 7000;
    const drag = 0.42 * this.speed * Math.abs(this.speed) + 160 * this.speed * 0.1;
    const grav = -this.mass * g * Math.sin(targetPitch);
    let acc = (F - drag + grav) / this.mass;
    if (!this.air) this.speed += acc * dt;
    if (thr === 0 && Math.abs(this.speed) < 0.3 && Math.abs(grav / this.mass) < 2.2) this.speed *= 0.8; // parked on mild slope: holds
    // steering (speed sensitive)
    const maxSteer = 0.6 / (1 + Math.abs(this.speed) * 0.06);
    this.steer += (ctl.steer * maxSteer - this.steer) * Math.min(1, dt * 6);
    const targetYawRate = this.speed * Math.tan(-this.steer) / this.wheelBase;
    const grip = ctl.hand ? 0.35 : 1;
    this.yawRate += (targetYawRate - this.yawRate) * Math.min(1, dt * 8 * grip);
    if (!this.air) this.heading += this.yawRate * dt;
    // lateral slip (drift) decays with grip
    this.lat += (this.speed * this.yawRate * 0.02 * (ctl.hand ? 3 : 1) - this.lat) * Math.min(1, dt * 3);
    const right = new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading));
    let nx = this.pos.x + (fwd.x * this.speed + right.x * this.lat) * dt, nz = this.pos.z + (fwd.z * this.speed + right.z * this.lat) * dt;
    // collisions: body corners
    let hit = false;
    for (const [ox, oz] of [[0, -1.7], [0, 1.7], [0, 0], [-0.7, -1.5], [0.7, -1.5]]) {
      const cx = nx + ox * Math.cos(this.heading) + oz * Math.sin(this.heading), cz = nz - ox * Math.sin(this.heading) + oz * Math.cos(this.heading);
      const c = this.phys.collide(cx, cz, 0.9, this.yBody, 1.7, true);
      if (c) { nx += c[0] - cx; nz += c[1] - cz; hit = true; }
    }
    if (hit) { this.speed *= -0.25; this.impact = Math.abs(this.speed); }
    this.pos.x = nx; this.pos.z = nz;
    // vertical: spring the body toward ground (suspension), allow brief airtime over crests
    const k = 60, c = 11;
    const ay = (groundY - this.yBody) * k - this.vy * c - (this.yBody > groundY + 0.05 ? g : 0);
    this.vy += ay * dt; this.yBody += this.vy * dt;
    if (this.yBody < groundY - 0.05) { this.yBody = groundY - 0.05; this.vy = Math.max(0, this.vy); }
    this.air = this.yBody > groundY + 0.25;
    this.pos.y = this.yBody;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10); this.roll += (targetRoll - this.roll) * Math.min(1, dt * 10);
    // visual body dynamics (weight transfer)
    this.bodyPitch = (this.bodyPitch || 0) + ((-acc * 0.012) - (this.bodyPitch || 0)) * Math.min(1, dt * 5);
    this.bodyRoll = (this.bodyRoll || 0) + ((this.yawRate * this.speed * 0.006) - (this.bodyRoll || 0)) * Math.min(1, dt * 5);
    this._sync(dt);
    this.slope = slope;
  }
  _sync(dt) {
    const m = this.mesh; m.position.copy(this.pos);
    m.rotation.set(0, 0, 0); m.rotateY(this.heading); m.rotateX(-(this.pitch || 0)); m.rotateZ(this.roll || 0);
    const u = m.userData; u.body.rotation.set(this.bodyPitch || 0, 0, this.bodyRoll || 0);
    this.spin = (this.spin || 0) + this.speed * dt / 0.31;
    u.wheels.forEach((w, i) => { w.rotation.set(-this.spin, i < 2 ? -this.steer : 0, 0, 'YXZ'); });
    u.tail.emissiveIntensity = this.braking ? 2.5 : (this.lights ? 0.8 : 0.15);
    u.lamp.emissiveIntensity = this.lights ? 4 : 0;
    this.headLight.intensity = this.lights ? 60 : 0; this.headLight.visible = !!this.lights;   // an invisible light costs nothing; an intensity-0 one is still shaded
  }
}
