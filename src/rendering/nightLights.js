import * as THREE from 'three';

// Street lamps that actually light the street at night: a small pool of point lights is re-assigned every
// half second to the lamp heads nearest the camera (dressing lamps + hero-block kit lamps). Farther lamps
// keep their emissive heads only. Warm LED/sodium mix; no shadows (cost).
export class NightLights {
  constructor(scene, atmo, { dressing, arch }, n = 12) {
    this.atmo = atmo; this.dressing = dressing; this.arch = arch; this.t = 9;
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(i % 3 ? 0xffc27a : 0xffe2b8, 0, 26, 2); l.visible = false; scene.add(l); this.pool.push(l);
    }
    this._m = new THREE.Matrix4();
  }
  _gather() {
    const out = [];
    const take = (root) => root && root.traverse(o => {
      if (o.userData && o.userData.lamps) for (const p of o.userData.lamps) out.push(p);
      if (o.isInstancedMesh && /lamp/i.test((o.material && o.material.name) || '') && /kit:/.test(o.name)) {
        // instance matrices hold the module origin (at its base): use the glowing part's own bounding-box centre
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()), v = new THREE.Vector3();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, this._m); v.copy(c).applyMatrix4(this._m).applyMatrix4(o.matrixWorld); out.push([v.x, v.y, v.z]); }
      }
    });
    take(this.dressing && this.dressing.group); take(this.arch && this.arch.group);
    return out;
  }
  // perf 19/12: the number of VISIBLE lights is part of every lit shader's program key, so each change of the visible
  // count (0..12 as lamps came in and out of the 160 m radius, or night crossing 0.05) recompiled every material:
  // multi-second freezes when flying at dusk/night. Now the pool is all-on or all-off: on only while the lamps actually
  // give light (k > 0; between night 0.05 and 0.35 they were visible at intensity 0, i.e. pure shading cost); a slot
  // without a lamp keeps intensity 0. Same picture, two light states instead of thirteen. `wantOn` is read by
  // ShaderWarm to pre-compile the "on" state before dusk.
  update(dt, cam) {
    const night = this.atmo.uNight.value;
    this.t += dt;
    const k = THREE.MathUtils.smoothstep(night, 0.35, 0.9) * (1 - 0.3 * this.atmo.w.rain);
    this.soon = night > 0.2;   // about to switch on (ShaderWarm pre-compiles the lit state)
    if (k <= 0) { if (this.pool[0].visible) for (const l of this.pool) l.visible = false; this.atmo.uLampK.value = 0; this.t = 9; return; }
    if (this.t > 0.5) {
      this.t = 0;
      const L = this._gather().map(p => [p, (p[0] - cam.x) ** 2 + (p[2] - cam.z) ** 2]).filter(a => a[1] < 160 * 160).sort((a, b) => a[1] - b[1]);
      this.pool.forEach((l, i) => { const a = L[i]; l.visible = true; l.userData.used = !!a; if (a) l.position.set(a[0][0], a[0][1] - 0.25, a[0][2]); else l.position.set(0, -1e4, 0); this.atmo.uLampP.value[i].copy(l.position); });
    }
    for (const l of this.pool) l.intensity = l.userData.used ? 22 * k : 0;
    this.atmo.uLampK.value = k;
  }
}
