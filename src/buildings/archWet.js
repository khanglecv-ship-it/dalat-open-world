// Wet-road hook for the arch.js street terraces (tcd-stageC, 2026-12-15) — for wet-D1 (owner of roads.js / wetRoad.js).
//
// The TCĐ / TBH pavements and shop terraces are NOT roads.js meshes: archStreet.js builds them into arch.js
// accumulators. Their TOP surfaces (tiles, concrete, brick, stone finishes) now use dedicated material instances
// (arch.M.tside / tconcrete / tbrick / tstone, names 'A_terrace_*'), separate from the walls, so a wet shader can be
// applied to the walking surfaces only. Kerb faces, risers and building walls keep their own materials (not wetted).
//
// This module does NOT shade anything wet. It only registers the materials and lets the owner of the wet look
// patch them. Usage (from wetRoad.js or anywhere, no import order needed):
//
//   import { archWet } from '../buildings/archWet.js';
//   archWet.patch((shader, material) => {           // chained after the existing onBeforeCompile of each terrace material
//     // shader.uniforms.uTerraceWet already exists (float 0..1, = archWet.u.value) and is declared in the fragment
//     // shader; wetRoad.js may add its own uniforms / code here (e.g. its zone mask, env reflection, puddles).
//   }, 'wetD1');                                     // key: part of the program cache key (one per patch function)
//   archWet.setWet(0.8);                             // drives uTerraceWet on all terrace materials (0 = dry)
//   archWet.materials                                // the registered THREE.MeshStandardMaterial instances
//   archWet.unpatch('wetD1')                         // remove that patch again (A/B, ?wet=0)
//
// Patches registered before arch.js has built its materials are applied when the materials register (arch init).
// The existing generic weather darkening (atmosphere uWet via arch.js wetPatch) is unchanged and applies as before.
export const archWet = {
  u: { value: 0 },          // shared uniform object: uTerraceWet
  materials: [],
  patches: new Map(),       // key -> fn(shader, material)
  setWet(k) { this.u.value = Math.max(0, Math.min(1, +k || 0)); },
  register(mat) {
    if (this.materials.includes(mat)) return mat;
    this.materials.push(mat);
    const base = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.call(mat) : '';
    const self = this;
    mat.onBeforeCompile = function (sh, r) {
      base && base.call(this, sh, r);
      sh.uniforms.uTerraceWet = self.u;
      sh.fragmentShader = 'uniform float uTerraceWet;\n' + sh.fragmentShader;
      for (const fn of self.patches.values()) fn(sh, mat, r);
    };
    mat.customProgramCacheKey = function () { return baseKey + '|terrace|' + [...self.patches.keys()].join(','); };
    mat.needsUpdate = true;
    return mat;
  },
  patch(fn, key = 'wet') { this.patches.set(key, fn); for (const m of this.materials) m.needsUpdate = true; },
  unpatch(key = 'wet') { if (this.patches.delete(key)) for (const m of this.materials) m.needsUpdate = true; },
};
if (typeof window !== 'undefined') window.__archWet = archWet;   // console / QA access
