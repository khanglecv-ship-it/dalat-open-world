import * as THREE from 'three';
import { makeHuman, animateHuman } from './avatar.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carModelGLB, hasCarAsset, loadCarFleet, hasCarKind, trafficCarGLB } from '../vehicles/vehicle.js';

// Traffic mix follows the 2026 vlog tally (references/19_youtube_vlogs/NOTES.md), the 2025-26 social sweep
// (references/20_social_refs/NOTES.md §5 + correction 11) and the market notes (references/13_vehicles_people/NOTES.md):
// ~87 % two-wheelers, almost all automatic scooters (few manual underbones, some e-scooters); cars mostly white/silver
// crossovers, MPVs and white 16-seat minibuses, with cyan-teal EV taxis, sky-blue + white MPV taxis, a few bright-green
// taxis and white EV crossovers with a front light bar. Plain paint only: generic archetypes, no text, no logos.
const pickW = (list, rnd = Math.random) => { let t = rnd() * list.reduce((s, e) => s + e.w, 0); for (const e of list) if ((t -= e.w) <= 0) return e; return list[list.length - 1]; };
const pickC = (pal, rnd) => pickW(pal, rnd).c;
const BIKE_PAINT = [{ c: 0xf2f2f0, w: 3 }, { c: 0x1a1a1c, w: 3 }, { c: 0xb3141b, w: 2 }, { c: 0x8c8c86, w: 2 }, { c: 0x2c3e5a, w: 1 }, { c: 0x6e1420, w: 0.6 }];
const EBIKE_PAINT = [{ c: 0xf2f2f0, w: 3 }, { c: 0x9ed9c6, w: 2 }, { c: 0xf2c230, w: 1.2 }, { c: 0xb3141b, w: 1.2 }, { c: 0x1a1a1c, w: 1.5 }, { c: 0xe9b7c4, w: 0.8 }, { c: 0x8fc3e6, w: 0.8 }];
const UB_PAINT = [{ c: 0xb22222, w: 2 }, { c: 0x1e3f73, w: 2 }, { c: 0x222222, w: 2 }, { c: 0xeeeeee, w: 1 }, { c: 0x6e1420, w: 1 }];
// seat ~0.775 m on the new scooters (build_modern_bikes.py), ~0.89 m on the older scooter/underbone assets
const BIKE_TYPES = [
  { name: 'scooter_modern', w: 0.48, riderY: -0.155, pal: BIKE_PAINT },   // Vision/Lead-type city scooter
  { name: 'scooter_sport', w: 0.24, riderY: -0.155, pal: BIKE_PAINT },    // Air Blade-type
  { name: 'escooter', w: 0.13, riderY: -0.155, pal: EBIKE_PAINT },        // generic electric scooter
  { name: 'underbone', w: 0.12, riderY: -0.04, pal: UB_PAINT },           // manual "xe số"
  { name: 'scooter', w: 0.03, riderY: -0.04, pal: BIKE_PAINT },           // older scooter asset (rare)
];
const BIKE_LOD_DIST = [0, 30, 90];
const BIKES = [];   // loaded types: { ...type, levels: [lod0, lod1?, lod2?] }
// parked-bike dressing (src/buildings/dressing.js) uses the same assets and the same type/colour mix
export function bikeTypes() { return BIKES; }
export function pickBikeType(rnd = Math.random) { return BIKES.length ? pickW(BIKES, rnd) : null; }
export function bikeColor(type, rnd = Math.random) { return pickC(type.pal, rnd); }
// Cars, shares of all cars after normalising (coordinator tally of 51 frames, 2025-26): EV crossover ~32 % (cyan-teal
// taxis ~7 % of all cars = 1 in ~14, bright-green taxis ~0.8 % = rare, white with the full-width front light bar ~8 %),
// 7-seat MPV ~29 % (sky-blue + white two-tone taxis ~1.7 % of cars), white/silver 16-seat minibus ~19 %, micro EV ~14 %
// (pastels), the old hatch/MPV model <= 5 % (FINAL_PLAN step 8). Taxis total ~10 % of cars in the centre and half that
// on the lake roads (taxiK). Plain paint only: no text, no logos.
const TAXI_TEAL = 0x00b3b8, TAXI_GREEN = 0x1fae4b, SKY = 0x4fb0e6, WHITE = 0xf0f1f0;
const CAR_PAINT = [{ c: 0xededed, w: 50 }, { c: 0xb8bcc0, w: 18 }, { c: 0x4a4d52, w: 10 }, { c: 0x151515, w: 10 }, { c: 0x9c1c20, w: 7 }, { c: 0x1f2f55, w: 5 }];
const MINI_PAINT = [{ c: 0xededed, w: 3 }, { c: 0x9ed9c6, w: 2 }, { c: 0xf2d16b, w: 1.5 }, { c: 0xe9b7c4, w: 1.2 }, { c: 0x8fc3e6, w: 1.2 }, { c: 0xb8bcc0, w: 1 }];
const VAN_PAINT = [{ c: 0xf0f0ee, w: 85 }, { c: 0xb8bcc0, w: 15 }];
const CAR_MIX = [   // liv: special paint schemes with their probability within that model; otherwise the palette
  { kind: 'ev_hatch', w: 0.30, liv: [{ p: 0.22, c: TAXI_TEAL, taxi: 1 }, { p: 0.025, c: TAXI_GREEN, taxi: 1 }, { p: 0.25, c: WHITE, opts: { lightBar: true } }] },
  { kind: 'mpv7', w: 0.27, liv: [{ p: 0.06, c: WHITE, opts: { twoTone: [WHITE, SKY] }, taxi: 1 }] },
  { kind: 'van16', w: 0.18, pal: VAN_PAINT },
  { kind: 'ev_mini', w: 0.13, pal: MINI_PAINT },
  { kind: 'car_hatch', w: 0.045 },
];

export async function loadTrafficAssets() {
  const loader = new GLTFLoader(), base = 'public/models/vehicles/';
  const load = (f, quiet) => loader.loadAsync(base + f).then(g => g.scene, e => { if (!quiet) console.warn('[traffic] bike asset failed', f, e?.message || e); return null; });
  await Promise.all([loadCarFleet(), loadPeopleLod(), ...BIKE_TYPES.map(async (t) => {
    const levels = await Promise.all([load(t.name + '.glb'), load(t.name + '_lod1.glb', true), load(t.name + '_lod2.glb', true)]);
    if (!levels[0]) return;
    levels.forEach((s, i) => s && s.traverse(o => { if (o.isMesh) { o.castShadow = i === 0; o.receiveShadow = i < 2; } }));   // shadows: LOD0 only
    BIKES.push({ ...t, levels });
  })]);
  BIKES.sort((a, b) => BIKE_TYPES.findIndex(t => t.name === a.name) - BIKE_TYPES.findIndex(t => t.name === b.name));
}

// ---- people LODs. The rigged character (avatar.js, ~63k tris, textured) is drawn < PEOPLE_NEAR m; its decimated twin
// (player_lod1.glb from blender/scripts/build_human_lod.py: ~4.5k tris, same skeleton and clips), merged here into ONE
// skinned mesh with baked flat material colours (1 draw call, jacket tint in the shader), < PEOPLE_MID m; beyond that a
// static ~130-tri proxy. Skinned meshes get fixed bounding spheres so off-screen people are frustum-culled.
const PEOPLE_NEAR = 9, PEOPLE_MID = 60;
let MID = null;                // { scene, clips }
const MID_MATS = new Map();    // jacket colour -> material
function midMaterial(jacket) {
  const key = jacket ?? 'none';
  if (MID_MATS.has(key)) return MID_MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, name: 'PersonLOD1' });
  const uJ = { value: new THREE.Color(jacket ?? 0xffffff) }, uT = { value: jacket == null ? 0 : 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uJacket = uJ; sh.uniforms.uTint = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJacket;\nvarying float vJacket;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvJacket = aJacket;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uJacket;\nuniform float uTint;\nvarying float vJacket;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uJacket, vJacket * uTint);');
  };
  m.customProgramCacheKey = () => 'personLOD1';
  MID_MATS.set(key, m); return m;
}
function flatColor(mat) {   // material colour x average texture colour (linear)
  const c = mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1), img = mat.map && mat.map.image;
  if (img && img.width) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4; c.multiply(new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace));
  }
  return c;
}
async function loadPeopleLod(url = 'public/models/characters/player_lod1.glb') {
  try {
    const g = await new GLTFLoader().loadAsync(url);
    const sk = []; g.scene.traverse(o => { if (o.isSkinnedMesh) sk.push(o); });
    if (!sk.length) throw new Error('no skinned mesh');
    const parts = sk.map(o => {
      const s = o.geometry, geo = new THREE.BufferGeometry(), n = s.attributes.position.count;
      for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(a, s.attributes[a]);
      geo.setIndex(s.index);
      const c = flatColor(o.material), col = new Float32Array(n * 3), jm = new Float32Array(n).fill(o.material.name === 'JacketCanvas' ? 1 : 0);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aJacket', new THREE.BufferAttribute(jm, 1));
      return geo;
    });
    const merged = mergeGeometries(parts); if (!merged) throw new Error('merge failed');
    const mesh = new THREE.SkinnedMesh(merged, midMaterial(null)); mesh.name = 'person_lod1';
    mesh.position.copy(sk[0].position); mesh.quaternion.copy(sk[0].quaternion); mesh.scale.copy(sk[0].scale);
    sk[0].parent.add(mesh); mesh.bind(sk[0].skeleton, sk[0].bindMatrix);
    for (const o of sk) o.parent.remove(o);
    MID = { scene: g.scene, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) };
  } catch (e) { console.warn('[traffic] people LOD1 unavailable, using rig + proxy only', e?.message || e); MID = null; }
}
const SPHERES = new WeakMap();   // geometry -> bind-pose bounding sphere (+ margin for the animated pose)
function cullSkinned(root) {
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    let s = SPHERES.get(o.geometry);
    if (!s) { o.geometry.computeBoundingBox(); s = o.geometry.boundingBox.getBoundingSphere(new THREE.Sphere()); s.radius += 0.5; SPHERES.set(o.geometry, s); }
    o.frustumCulled = true; o.boundingSphere = s.clone();
  });
  return root;
}
function humanMid(jacket) {
  if (!MID) return null;
  const root = SkeletonUtils.clone(MID.scene), g = new THREE.Group(); g.add(root);
  root.traverse(o => { if (o.isSkinnedMesh) { o.material = midMaterial(jacket); o.castShadow = true; o.receiveShadow = false; } });
  cullSkinned(root);
  const mixer = new THREE.AnimationMixer(root), act = {};
  for (const n of ['Idle', 'Walk', 'Run', 'Sit']) if (MID.clips[n]) { act[n] = mixer.clipAction(MID.clips[n]); act[n].play(); act[n].setEffectiveWeight(0); }
  if (!act.Idle || !act.Walk || !act.Run) return null;
  act.Walk.timeScale = act.Run.timeScale = 0;   // driven by distance walked (avatar.js animateHuman)
  g.userData = { mixer, act, phase: Math.random(), idleT: Math.random() * 3, rig: true };
  return g;
}
// one person = rig + LOD1 + proxy in a group; lvl 0/1/2 picks which one is shown
export function makePerson(kind, jacket, opts, head) {
  const rig = cullSkinned(makeHuman({ ...opts, jacket })), mid = humanMid(jacket), proxy = personProxy(kind, jacket ?? opts.shirt, head);
  rig.visible = false; if (mid) mid.visible = false; proxy.visible = true;
  return { rig, mid, proxy, lvl: 2 };
}
export function personLevel(p, d) {
  const lvl = d < PEOPLE_NEAR ? 0 : d < PEOPLE_MID ? (p.mid ? 1 : 0) : 2;
  if (lvl === p.lvl) return false;
  p.lvl = lvl; p.rig.visible = lvl === 0; if (p.mid) p.mid.visible = lvl === 1; p.proxy.visible = lvl === 2;
  return true;
}
const BIKE_PAINTS = new Map();   // colour -> shared paint (all scooter assets use the same 'ScooterPaint' set-up)
function bikeGLB(type) {
  const color = pickC(type.pal);
  const lod = new THREE.LOD();
  type.levels.forEach((src, i) => {
    if (!src) return;
    const g = src.clone(true);
    g.traverse(o => {
      if (!o.isMesh || o.material.name !== 'ScooterPaint') return;
      let p = BIKE_PAINTS.get(color); if (!p) { p = o.material.clone(); p.color.set(color); BIKE_PAINTS.set(color, p); }
      o.material = p;
    });
    lod.addLevel(g, BIKE_LOD_DIST[i]);
  });
  return lod;
}

// Far stand-ins for people (a single tiny vertex-coloured mesh, ~130 triangles), shown beyond PEOPLE_MID metres.
const PROXY_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, name: 'PeopleProxy' });
const PROXY_GEO = new Map();
function proxyGeometry(kind, jacket, head) {
  const key = kind + jacket + ':' + head;
  if (PROXY_GEO.has(key)) return PROXY_GEO.get(key);
  const part = (geo, color, rx = 0, pos = [0, 0, 0]) => {
    geo = geo.toNonIndexed(); if (rx) geo.rotateX(rx); geo.translate(...pos); geo.deleteAttribute('uv');
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
  };
  const pants = 0x22283a, skin = 0xc89a78;
  const parts = kind === 'rider' ? [   // origin = seat contact under the hips, -z = forward
    part(new THREE.BoxGeometry(0.34, 0.15, 0.42), pants, 0, [0, 0.07, -0.16]),
    part(new THREE.BoxGeometry(0.28, 0.46, 0.14), pants, 0, [0, -0.2, -0.38]),
    part(new THREE.BoxGeometry(0.40, 0.56, 0.24), jacket, -0.2, [0, 0.37, 0.02]),
    part(new THREE.BoxGeometry(0.09, 0.09, 0.55), jacket, -0.55, [0.21, 0.44, -0.27]),
    part(new THREE.BoxGeometry(0.09, 0.09, 0.55), jacket, -0.55, [-0.21, 0.44, -0.27]),
    part(new THREE.SphereGeometry(0.125, 8, 6), head, 0, [0, 0.76, -0.06]),
  ] : [                                // origin = feet
    part(new THREE.BoxGeometry(0.30, 0.86, 0.18), pants, 0, [0, 0.43, 0]),
    part(new THREE.BoxGeometry(0.40, 0.58, 0.22), jacket, 0, [0, 1.16, 0]),
    part(new THREE.BoxGeometry(0.08, 0.58, 0.09), jacket, 0, [0.25, 1.13, 0]),
    part(new THREE.BoxGeometry(0.08, 0.58, 0.09), jacket, 0, [-0.25, 1.13, 0]),
    part(new THREE.SphereGeometry(0.11, 8, 6), head, 0, [0, 1.6, 0]),
  ];
  const g = mergeGeometries(parts); PROXY_GEO.set(key, g); return g;
}
const HELMETS = [0xf2f2f0, 0x1a1a1c, 0xb3141b, 0x2b4a8a, 0xd9c08a, 0x8c8c86];
function personProxy(kind, jacket, head) { const m = new THREE.Mesh(proxyGeometry(kind, jacket, head), PROXY_MAT); m.castShadow = false; m.receiveShadow = false; return m; }

// Lightweight ambient traffic: motorbikes (dominant in Da Lat) and a few cars following OSM centrelines,
// pedestrians on urban sidewalks. Density scales with road class and built-up land cover, so quiet
// residential lanes stay quiet. Agents live only within ~350 m of the camera.
function scooter() {
  if (BIKES.length) { const t = pickW(BIKES); return { m: bikeGLB(t), riderY: t.riderY, riderZ: 0.22 }; }
  return { m: boxScooter(pickC(BIKE_PAINT)), riderY: 0.15, riderZ: 0.15 };
}
function boxScooter(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.45, 1.3), paint); body.position.set(0, 0.55, 0); g.add(body);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.65), dark); seat.position.set(0, 0.82, 0.2); g.add(seat);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.7, 0.2), paint); front.position.set(0, 0.75, -0.55); front.rotation.x = -0.25; g.add(front);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62), dark); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.12, -0.6); g.add(bar);
  const wg = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14); wg.rotateZ(Math.PI / 2);
  for (const z of [-0.62, 0.55]) { const w = new THREE.Mesh(wg, dark); w.position.set(0, 0.24, z); g.add(w); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// one traffic car: model, paint and livery; taxiK scales the taxi liveries (1 centre, 0.5 lake roads)
export function pickCarSpec(taxiK = 1, has = hasCarKind, rnd = Math.random) {
  const avail = CAR_MIX.filter(e => has(e.kind)); if (!avail.length) return null;
  const e = pickW(avail, rnd);
  let u = rnd(), liv = null;
  for (const l of e.liv || []) { const p = l.taxi ? l.p * taxiK : l.p; if (u < p) { liv = l; break; } u -= p; }
  return { kind: e.kind, color: liv ? liv.c : pickC(e.pal || CAR_PAINT, rnd), opts: liv?.opts, taxi: !!liv?.taxi };
}
// Vehicle mix by street (coordinator tally of the 51 frames): lanes and market streets ~88 % scooters; the roundabout,
// the plazas and the lake roads carry more cars, 40-60 % at weekends and holidays (Traffic.weekend) and ~30 % on
// weekdays [EST: the tally gives no weekday figure].
const OPEN_SPOTS = [{ x: -10, z: -45, r: 95 },    // market forecourt + roundabout (landmarks.js dalat_market view 0)
                    { x: -122, z: -66, r: 80 }];  // Khu Hòa Bình square (hoa_binh view 0)
function spotClass(x, z, r, hf) {   // where a vehicle spawns: 'lake' (open water within 35 m) | 'open' | 'street'
  for (const [dx, dz] of [[0, 0], [35, 0], [-35, 0], [0, 35], [0, -35], [25, 25], [-25, 25], [25, -25], [-25, -25]]) if (hf.coverAt(x + dx, z + dz) === 80) return 'lake';
  return r.rank >= 3 && OPEN_SPOTS.some(s => Math.hypot(x - s.x, z - s.z) < s.r) ? 'open' : 'street';
}
function smallCar(taxiK = 1) {
  const spec = pickCarSpec(taxiK);
  if (spec) { const m = trafficCarGLB(spec.color, spec.kind, spec.opts); if (m) return m; }
  const color = pickC(CAR_PAINT);
  if (hasCarAsset()) return carModelGLB(color);
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.1 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 4.0), paint); b.position.y = 0.65; g.add(b);
  const c = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 2.0), glass); c.position.set(0, 1.25, 0.25); g.add(c);
  const wg = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12); wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.8, -1.3], [0.8, -1.3], [-0.8, 1.3], [0.8, 1.3]]) { const w = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x111111 })); w.position.set(x, 0.3, z); g.add(w); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
export const SHIRTS = [0x8a2b2b, 0x2b4a8a, 0x556b2f, 0xd9d9d9, 0x333333, 0x7a5c3a, 0xa0522d, 0x4b6a7a];
const W = { trunk: 1.4, primary: 1.2, secondary: 1.0, tertiary: 0.7, residential: 0.25, unclassified: 0.25, living_street: 0.1, primary_link: 0.5 };
// where people walk: town streets with sidewalks, plus footways / pedestrian streets / steps (the market stairs and plazas)
const pedWay = (r) => r.urban && (r.rank >= 3 || r.kind === 1 || r.kind === 3);

export class Traffic {
  constructor({ scene, hf, roads, phys }) {
    this.scene = scene; this.hf = hf; this.roads = roads; this.phys = phys;
    this.group = new THREE.Group(); this.group.name = 'traffic'; scene.add(this.group);
    this.agents = []; this.peds = []; this.R = 350; this.timer = 0; this.enabled = true;
    this.maxV = 26; this.maxP = 22; this.weekend = false;   // weekend / holiday car share on open roads
    // pedestrians only matter close up: they spawn 20-130 m from the camera and despawn beyond pedR; the busy centre
    // (market / Hòa Bình / bar streets, < coreR from the origin) carries more of them (night-market crowds, refs 13 §C, 20 §1g).
    // Most spawn in the camera's view, near-biased (20-90 m), and people out of view behind the camera beyond 40 m are
    // recycled, so the cap is spent where it can be seen.
    this.pedSpan = 260; this.pedR = 200; this.maxPCore = 34; this.coreR = 900;
    // main.js hands update() camera.position only: a zero-length draw picks up the camera that owns that position
    this.camera = null; this.camP = null; this.fwd = new THREE.Vector3();
    const eye = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    eye.geometry.setDrawRange(0, 0); eye.frustumCulled = false; eye.name = 'traffic:eye';
    eye.onBeforeRender = (r, s, c) => { if (c.position === this.camP) this.camera = c; };
    this.group.add(eye);
  }
  _drop(m) {   // despawn: every rig/LOD1 clone owns a skeleton (bone texture on the GPU)
    this.group.remove(m);
    m.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
  }
  _view() {   // horizontal view direction, or null before the first frame
    const c = this.camera; if (!c) return null;
    const e = c.matrixWorld.elements, L = Math.hypot(e[8], e[10]); if (L < 1e-3) return null;
    return this.fwd.set(-e[8] / L, 0, -e[10] / L);
  }
  _pickRoad(cam, ped) {
    const cands = [], span = ped ? this.pedSpan : this.R * 1.6, f = ped ? this._view() : null;
    if (f && Math.random() < 0.45) {   // the street the camera stands on: 20-80 m along it, ahead of the camera
      const q0 = this.roads.query(cam.x, cam.z, 25);
      if (q0 && pedWay(q0.road)) {
        const a = { r: q0.road, i: q0.seg, t: q0.t, dir: Math.random() < 0.5 ? 1 : -1 };
        if (this._advance(a, 20 + 60 * Math.random())) { const P = this._pose(a, 0); if ((P.x - cam.x) * f.x + (P.z - cam.z) * f.z > 0) return { road: a.r, seg: a.i, t: a.t }; }
      }
    }
    for (let k = 0; k < 60; k++) {
      let x = cam.x + (Math.random() - 0.5) * span, z = cam.z + (Math.random() - 0.5) * span;
      if (f && Math.random() < 0.75) {   // in view (±50°), denser close up
        const a = Math.atan2(f.x, f.z) + (Math.random() - 0.5) * 1.75, d = 20 + 70 * Math.pow(Math.random(), 1.4);
        x = cam.x + Math.sin(a) * d; z = cam.z + Math.cos(a) * d;
      }
      if (ped && Math.hypot(x - cam.x, z - cam.z) < 20) continue;
      const q = this.roads.query(x, z, 10); if (!q) continue;
      const r = q.road;
      const urban = r.urban ? 1 : 0.25;
      const w = ped ? (pedWay(r) ? 1 : 0) : (W[r.c] || 0) * urban;
      if (w > 0 && Math.random() < w) cands.push(q);
      if (cands.length) break;
    }
    return cands[0];
  }
  _spawn(cam, ped) {
    const q = this._pickRoad(cam, ped); if (!q) return;
    const r = q.road, dir = Math.random() < 0.5 ? 1 : -1;
    if (!ped && r.o && dir < 0) return;   // one-way streets: vehicles only
    if (ped) {
      const jacket = Math.random() < 0.6 ? SHIRTS[(Math.random() * SHIRTS.length) | 0] : null, shirt = SHIRTS[(Math.random() * SHIRTS.length) | 0];
      const p = makePerson('ped', jacket, { shirt, hat: Math.random() < 0.15 }, 0xc89a78);
      const m = new THREE.Group(); m.add(p.rig, p.proxy); if (p.mid) m.add(p.mid);   // level switch happens in update()
      this.group.add(m);
      const side = r.kind === 0 ? (r.w / 2 + 1.1) * (Math.random() < 0.5 ? 1 : -1) : (Math.random() - 0.5) * Math.max(0, r.w - 1.2);   // sidewalk / on the path
      this.peds.push({ m, p, r, i: q.seg, t: q.t, dir, side, v: 1.1 + Math.random() * 0.5 });
    } else {
      const P = this._pose({ r, i: q.seg, t: q.t, dir }, 0), cls = spotClass(P.x, P.z, r, this.hf), carShare = cls === 'street' ? 0.12 : this.weekend ? 0.5 : 0.3;
      const moto = Math.random() >= carShare;
      let m, p = null;
      if (moto) {
        const s = scooter(); m = new THREE.Group(); m.add(s.m);
        p = makePerson('rider', SHIRTS[(Math.random() * SHIRTS.length) | 0], {}, HELMETS[(Math.random() * HELMETS.length) | 0]);
        for (const h of [p.rig, p.mid]) if (h) { h.position.set(0, s.riderY, s.riderZ); animateHuman(h, 0, 0, true); m.add(h); }   // static Sit pose
        p.proxy.position.set(0, s.riderY + 0.93, s.riderZ); m.add(p.proxy);
      } else m = smallCar(cls === 'lake' ? 0.5 : 1);
      this.group.add(m);
      const lane = moto ? r.w * 0.33 : r.w * 0.22;
      this.agents.push({ m, p, r, i: q.seg, t: q.t, dir, lane: r.o ? 0 : lane, v: (moto ? 8 : 9) + Math.random() * 4, moto });
    }
  }
  _advance(a, dist) {
    const p = a.r.p, n = a.r.n3;
    while (dist > 0) {
      const ax = p[a.i * 3], az = p[a.i * 3 + 2], bx = p[a.i * 3 + 3], bz = p[a.i * 3 + 5]; const L = Math.hypot(bx - ax, bz - az) || 0.01;
      const rem = a.dir > 0 ? (1 - a.t) * L : a.t * L;
      if (dist < rem) { a.t += a.dir * dist / L; dist = 0; }
      else {
        dist -= rem;
        if (a.dir > 0) { a.i++; a.t = 0; if (a.i >= n - 1) return false; } else { a.i--; a.t = 1; if (a.i < 0) return false; }
      }
    }
    return true;
  }
  _pose(a, off) {
    const p = a.r.p, i = a.i;
    const ax = p[i * 3], ay = p[i * 3 + 1], az = p[i * 3 + 2], bx = p[i * 3 + 3], by = p[i * 3 + 4], bz = p[i * 3 + 5];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * a.dir, nz = dx / L * a.dir;
    const x = ax + dx * a.t - nx * off, z = az + dz * a.t - nz * off;
    const y = ay + (by - ay) * a.t + 0.1;
    const head = Math.atan2(-dx * a.dir, -dz * a.dir);
    return { x, y, z, head };
  }
  update(dt, cam, state) {
    this.camP = cam;
    if (!this.enabled) return;
    const dense = this.hf.coverAt(cam.x, cam.z) === 50, core = dense && Math.hypot(cam.x, cam.z) < this.coreR;
    const maxV = dense ? this.maxV : 6, maxP = core ? this.maxPCore : dense ? this.maxP : 2;
    this.timer += dt;
    if (this.timer > 0.15) { this.timer = 0; if (this.agents.length < maxV) this._spawn(cam, false); if (this.peds.length < maxP) this._spawn(cam, true); }
    const playerPos = state.car ? state.car.pos : null;
    for (let k = this.agents.length - 1; k >= 0; k--) {
      const a = this.agents[k];
      // brake for the player car ahead
      let v = a.v; const pz = this._pose(a, a.lane);
      if (playerPos && Math.hypot(playerPos.x - pz.x, playerPos.z - pz.z) < 7) v = 0;
      const alive = this._advance(a, v * dt);
      const pose = this._pose(a, a.lane), d = Math.hypot(pose.x - cam.x, pose.z - cam.z);
      if (!alive || d > this.R * 1.2) { this._drop(a.m); this.agents.splice(k, 1); continue; }
      a.m.position.set(pose.x, this.phys.ground(pose.x, pose.z, pose.y + 0.5).y, pose.z); a.m.rotation.y = pose.head;
      if (a.p) personLevel(a.p, d);   // rider: rig close up, LOD1 to 60 m, proxy beyond
    }
    const f = this._view();
    for (let k = this.peds.length - 1; k >= 0; k--) {
      const a = this.peds[k];
      const alive = this._advance(a, a.v * dt);
      const pose = this._pose(a, a.side), d = Math.hypot(pose.x - cam.x, pose.z - cam.z);
      const behind = f && d > 40 && (pose.x - cam.x) * f.x + (pose.z - cam.z) * f.z < -0.2 * d;   // out of view, far enough not to be missed
      if (!alive || d > this.pedR || behind) { this._drop(a.m); this.peds.splice(k, 1); continue; }
      const c = this.phys.collide(pose.x, pose.z, 0.3);
      const x = c ? c[0] : pose.x, z = c ? c[1] : pose.z;
      a.m.position.set(x, this.phys.ground(x, z, pose.y + 1).y, z); a.m.rotation.y = pose.head;
      personLevel(a.p, d);
      if (a.p.lvl < 2) animateHuman(a.p.lvl === 0 ? a.p.rig : a.p.mid, a.v, dt);   // far proxies are static: no mixer work
    }
  }
}
