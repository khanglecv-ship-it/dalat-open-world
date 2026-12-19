import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Character asset (blender/scripts/build_human.py): original procedurally modelled adult man — function-sculpted
// head with eyes/lids/ears/hair, five-finger hands, jacket / jeans / sneakers, Unity-Humanoid bone names,
// baked Idle / Walk / Run / Sit clips. Falls back to the old primitive figure if the asset fails to load.
let ASSET = null;
const WALK_STRIDE = 1.36, RUN_STRIDE = 2.8;   // metres per cycle of the baked clips (see build_human.py)
const tintCache = new Map();

export async function loadHumanAsset(url = 'public/models/characters/player.glb') {
  try {
    const g = await new GLTFLoader().loadAsync(url);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      for (const m of [].concat(o.material)) {
        m.vertexColors = !!o.geometry.attributes.color;
        if (m.name === 'Skin') { m.roughness = 0.58; m.envMapIntensity = 0.6; }
        if (m.name === 'Hair') { m.roughness = 0.78; m.envMapIntensity = 0.25; }
        if (m.name === 'Eye') { m.roughness = 0.08; }
      }
    });
    ASSET = { scene: g.scene, clips: Object.fromEntries(g.animations.map((a) => [a.name, a])) };
    return true;
  } catch (e) { console.warn('[avatar] character asset failed, using primitive fallback', e); return false; }
}

function jacketVariant(base, hex) {
  const k = base.uuid + ':' + hex;
  if (!tintCache.has(k)) { const m = base.clone(); m.map = null; m.color.set(hex); tintCache.set(k, m); }
  return tintCache.get(k);
}

export function makeHuman(opts = {}) {
  if (!ASSET) return makePrimitiveHuman(opts);
  const root = SkeletonUtils.clone(ASSET.scene);
  const g = new THREE.Group(); g.add(root);
  if (opts.jacket) root.traverse((o) => {
    if (o.isMesh && Array.isArray(o.material)) o.material = o.material.map((m) => (m.name === 'JacketCanvas' ? jacketVariant(m, opts.jacket) : m));
    else if (o.isMesh && o.material.name === 'JacketCanvas') o.material = jacketVariant(o.material, opts.jacket);
  });
  if (opts.hat) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.14, 20), new THREE.MeshStandardMaterial({ color: 0xd9c08a, roughness: 0.9 })); h.position.y = 1.80; h.castShadow = true; g.add(h); }
  const mixer = new THREE.AnimationMixer(root);
  const act = {};
  for (const n of ['Idle', 'Walk', 'Run', 'Sit']) if (ASSET.clips[n]) { act[n] = mixer.clipAction(ASSET.clips[n]); act[n].play(); act[n].setEffectiveWeight(0); }
  act.Walk.timeScale = act.Run.timeScale = 0;   // driven by distance travelled (no foot sliding)
  g.userData = { mixer, act, phase: Math.random(), idleT: Math.random() * 3, rig: true };
  return g;
}

export function animateHuman(h, speed, dt, sitting = false) {
  const u = h.userData;
  if (!u.rig) return animatePrimitive(h, speed, dt, sitting);
  const { act, mixer } = u;
  if (sitting) { for (const k in act) act[k].setEffectiveWeight(k === 'Sit' ? 1 : 0); mixer.update(dt); return; }
  const s = Math.abs(speed);
  const wMove = THREE.MathUtils.smoothstep(s, 0.15, 0.9), wRun = THREE.MathUtils.smoothstep(s, 2.3, 3.8);
  const stride = THREE.MathUtils.lerp(WALK_STRIDE, RUN_STRIDE, wRun);
  u.phase = (u.phase + (s * dt) / stride) % 1;
  act.Walk.time = u.phase * act.Walk.getClip().duration; act.Run.time = u.phase * act.Run.getClip().duration;
  act.Idle.setEffectiveWeight(1 - wMove); act.Walk.setEffectiveWeight(wMove * (1 - wRun)); act.Run.setEffectiveWeight(wMove * wRun);
  act.Sit && act.Sit.setEffectiveWeight(0);
  mixer.update(dt);
}

// ---- fallback (original primitive figure)
function makePrimitiveHuman(opts = {}) {
  const shirt = new THREE.MeshStandardMaterial({ color: opts.shirt ?? 0x3c4a5a, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: opts.pants ?? 0x2a2a2e, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: opts.skin ?? 0xc89a78, roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.8 });
  const jacket = opts.jacket ? new THREE.MeshStandardMaterial({ color: opts.jacket, roughness: 0.85 }) : shirt;
  const g = new THREE.Group();
  const cap = (r, l, m) => { const me = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), m); me.castShadow = true; return me; };
  const torso = cap(0.17, 0.42, jacket); torso.position.y = 1.18; torso.scale.set(1.15, 1, 0.75); g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), skin); head.position.y = 1.62; head.scale.set(0.9, 1.08, 0.98); head.castShadow = true; g.add(head);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); hairM.position.y = 1.64; g.add(hairM);
  const limb = (r, l, m, x, y) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); const c = cap(r, l, m); c.position.y = -l / 2 - r; piv.add(c); g.add(piv); return piv; };
  const armL = limb(0.055, 0.5, jacket, -0.25, 1.42), armR = limb(0.055, 0.5, jacket, 0.25, 1.42);
  const legL = limb(0.075, 0.68, pants, -0.1, 0.92), legR = limb(0.075, 0.68, pants, 0.1, 0.92);
  g.userData = { armL, armR, legL, legR, phase: Math.random() * 6 };
  return g;
}
function animatePrimitive(h, speed, dt, sitting) {
  const u = h.userData; u.phase += dt * (2 + speed * 2.2);
  if (sitting) { u.legL.rotation.x = u.legR.rotation.x = -1.4; u.armL.rotation.x = u.armR.rotation.x = -0.9; return; }
  const a = Math.min(speed / 4, 1) * 0.65;
  u.legL.rotation.x = Math.sin(u.phase) * a; u.legR.rotation.x = -Math.sin(u.phase) * a;
  u.armL.rotation.x = -Math.sin(u.phase) * a * 0.8; u.armR.rotation.x = Math.sin(u.phase) * a * 0.8;
}
