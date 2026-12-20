import * as THREE from 'three';
import { NOISE } from './glsl.js';

// Lakes from OSM polygons at DEM-derived water level. Shading: animated wind ripples, fresnel,
// planar reflection (nearest large lake only), depth-tinted colour from the carved lake bed
// (height texture), shoreline wetness band, and a low mist layer driven by weather.
export class Water {
  constructor(renderer, scene, hf, atmo) {
    this.renderer = renderer; this.scene = scene; this.hf = hf; this.atmo = atmo;
    this.lakes = []; this.group = new THREE.Group(); this.group.name = 'water'; scene.add(this.group);
    // height texture for depth
    const ht = new THREE.DataTexture(hf.h, hf.nx, hf.nz, THREE.RedFormat, THREE.FloatType);
    ht.magFilter = THREE.LinearFilter; ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
    this.heightTex = ht;
    const s = renderer.getPixelRatio();
    this.rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType });
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.texMatrix = new THREE.Matrix4();
    this.activeLevel = -1e9; this.reflectOn = true;
    this.uniforms = {
      uTime: atmo.uTime, uSunDir: atmo.uSunDir, uWet: atmo.uWet, uMist: atmo.uMist, uNight: atmo.uNight,
      tReflect: { value: this.rt.texture }, uTexMat: { value: this.texMatrix }, uReflectOn: { value: 0 },
      tHeight: { value: ht }, uHGrid: { value: new THREE.Vector4(hf.x0, hf.z0, hf.cell * (hf.nx - 1), hf.cell * (hf.nz - 1)) },
      uLevel: { value: 0 }, uActiveLevel: { value: -1e9 },
    };
  }
  async load(url = 'public/assets/geo/water.json') {
    const lakes = await (await fetch(url)).json();
    for (const L of lakes) {
      if (L.area < 300) continue;
      const shapeRing = (r) => r.map(([x, z]) => new THREE.Vector2(x, z));
      for (const outer of L.outer) {
        if (outer.length < 4) continue;
        const contour = shapeRing(outer); contour.pop();
        const holes = (L.inner || []).map(r => { const h = shapeRing(r); h.pop(); return h; });
        const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
        const all = contour.concat(...holes);
        const pos = new Float32Array(all.length * 3);
        all.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = L.level; pos[i * 3 + 2] = p.y; });
        const idx = [];
        for (const t of tris) {
          const a = all[t[0]], b = all[t[1]], c = all[t[2]];
          const cy = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);
          if (cy > 0) idx.push(t[0], t[1], t[2]); else idx.push(t[0], t[2], t[1]);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
        g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
        const m = new THREE.Mesh(g, this._material(L.level)); m.name = 'lake:' + (L.name || L.id); m.receiveShadow = true;
        m.userData = { level: L.level, name: L.name, area: L.area };
        this.group.add(m); this.lakes.push(m);
      }
    }
    return this;
  }
  _material(level) {
    const u = { ...this.uniforms, uLevel: { value: level } };
    const mat = new THREE.MeshStandardMaterial({ color: 0x1d2a26, roughness: 0.05, metalness: 0.0, transparent: false });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec4 vRP;\nuniform mat4 uTexMat;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wq = modelMatrix*vec4(transformed,1.0); vWP = wq.xyz; vRP = uTexMat * wq;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + `
        varying vec3 vWP; varying vec4 vRP;
        uniform float uTime, uWet, uMist, uNight, uReflectOn, uLevel, uActiveLevel; uniform vec3 uSunDir;
        uniform sampler2D tReflect, tHeight; uniform vec4 uHGrid;
        vec3 gWN; float gDepth;
        vec2 wave(vec2 p, float t){
          vec2 g = vec2(0.0);
          float a = 0.0;
          for (int i=0;i<4;i++){ float fi=float(i); vec2 d = vec2(cos(fi*1.7+0.4), sin(fi*1.7+0.4)); float f = 0.35*pow(1.9,fi); float ph = dot(d,p)*f + t*(1.2+fi*0.6);
            g += d * cos(ph) * f * 0.06/pow(1.7,fi); }
          vec2 q = p*1.6 + vec2(t*0.35, t*0.2);
          g += (vec2(vnoise(q*1.3), vnoise(q*1.3+5.2))-0.5)*0.35;
          g += (vec2(vnoise(p*7.0+t*0.9), vnoise(p*7.0-t*0.8+3.1))-0.5)*0.18;
          return g; }
      `).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        float wind = 0.5 + uWet*1.2 + 0.5*vnoise(vWP.xz*0.004+uTime*0.01);
        // fade ripple slope with distance: sub-pixel ripples otherwise alias into white sparkle
        float camD = length(cameraPosition - vWP);
        vec2 gw = wave(vWP.xz*0.5, uTime) * wind / (1.0 + camD/120.0);
        // rain rings
        if (uWet > 0.5) { vec2 c = floor(vWP.xz*1.5); vec2 f = fract(vWP.xz*1.5)-0.5; float ph = fract(uTime*1.3 + h21(c)); float r = length(f); gw += normalize(f+1e-4) * sin((r-ph*0.5)*40.0) * (1.0-ph) * smoothstep(0.5,0.0,r) * 0.6 * (uWet-0.5); }
        gWN = normalize(vec3(-gw.x, 1.0, -gw.y));
        normal = normalize((viewMatrix * vec4(gWN,0.0)).xyz);
        vec2 huv = (vWP.xz - uHGrid.xy)/uHGrid.zw;
        float bed = texture2D(tHeight, huv).r;
        gDepth = max(uLevel - bed, 0.0);
      `).replace('#include <color_fragment>', `#include <color_fragment>
        vec3 deep = vec3(0.020,0.045,0.040), shallow = vec3(0.12,0.14,0.08);
        diffuseColor.rgb = mix(shallow, deep, smoothstep(0.0, 4.0, gDepth));
      `).replace('#include <opaque_fragment>', `
        vec3 V = normalize(cameraPosition - vWP);
        float fres = 0.02 + 0.98*pow(1.0 - max(dot(V, gWN), 0.0), 5.0);
        vec3 col = outgoingLight;
        if (uReflectOn > 0.5 && abs(uLevel - uActiveLevel) < 0.05) {
          vec2 ruv = vRP.xy / vRP.w + gWN.xz * 0.03;
          vec3 refl = texture2D(tReflect, ruv).rgb;
          col = mix(col, refl, clamp(fres*1.05 + 0.08, 0.0, 1.0));
        }
        // sun glint
        vec3 H = normalize(V + uSunDir); float spec = pow(max(dot(gWN, H), 0.0), 600.0) * 30.0 * (1.0-uNight) * (1.0-uWet*0.8) * step(0.0, uSunDir.y);
        col += vec3(1.0,0.9,0.75)*spec;
        // shoreline foam/wet band
        col = mix(col, col*0.6 + vec3(0.05,0.05,0.04), 1.0 - smoothstep(0.0, 0.35, gDepth));
        outgoingLight = col;
        #include <opaque_fragment>`);
    };
    return mat;
  }
  // planar reflection for nearest large lake
  update(camera, renderer, scene, hideList = []) {
    let best = null, bd = 1e9;
    for (const m of this.lakes) {
      if (m.userData.area < 20000) continue;
      const bb = m.geometry.boundingBox; const dx = Math.max(bb.min.x - camera.position.x, 0, camera.position.x - bb.max.x), dz = Math.max(bb.min.z - camera.position.z, 0, camera.position.z - bb.max.z);
      const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = m; }
    }
    this.uniforms.uReflectOn.value = 0;
    // The reflection pass disables shadow-map updates. If it runs before the sun's shadow map has been
    // rendered once, lit materials bind an invalid sampler2DShadow (GL "texture format / sampler type
    // mismatch") and their draws silently fail. Wait until the main pass has produced the shadow map.
    this._frames = (this._frames || 0) + 1;
    if (this._frames < 4) return;
    if (!best || bd > 900 || !this.reflectOn) return;
    // perf 19/12: the lake is not on screen -> its reflection cannot be seen; skip the whole extra scene pass
    // (~16 ms CPU + GPU). _hadRefl is cleared so the first frame it comes into view renders a fresh reflection.
    camera.updateMatrixWorld();
    this._fr = this._fr || new THREE.Frustum(); this._pm = this._pm || new THREE.Matrix4(); this._bx = this._bx || new THREE.Box3();
    this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!this._fr.intersectsBox(this._bx.copy(best.geometry.boundingBox).applyMatrix4(best.matrixWorld))) { this._hadRefl = null; return; }
    // refresh the reflection every second frame (reuse the texture in between): halves its cost
    this._odd = !this._odd; if (this._odd && this._hadRefl === best) { this.uniforms.uReflectOn.value = 1; return; }
    this._hadRefl = best;
    const level = best.userData.level;
    if (camera.position.y < level) return;
    this.uniforms.uActiveLevel.value = level;
    for (const m of this.lakes) m.material.userData.active = m === best;
    // mirror camera
    const mc = this.mirrorCam; mc.copy(camera); mc.layers.set(0);   // perf 20/12: layer 1 = small objects (sizeCull.js), not reflected
    const p = camera.position.clone(); p.y = 2 * level - p.y; mc.position.copy(p);
    const tgt = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position); tgt.y = 2 * level - tgt.y;
    mc.up.set(0, -1, 0).applyQuaternion(new THREE.Quaternion()); mc.up.set(0, 1, 0);
    const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); upv.y = -upv.y; mc.up.copy(upv);
    mc.lookAt(tgt); mc.updateMatrixWorld(); mc.projectionMatrix.copy(camera.projectionMatrix);
    // oblique clip plane at water level
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level + 0.05);
    plane.applyMatrix4(mc.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = mc.projectionMatrix, q = new THREE.Vector4();
    q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0]; q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5]; q.z = -1; q.w = (1 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2 / cp.dot(q));
    pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1; pm.elements[14] = cp.w;
    this.texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    const vis = this.group.visible; this.group.visible = false; const hidden = hideList.map(o => [o, o.visible]); hideList.forEach(o => o.visible = false);
    const old = renderer.getRenderTarget(); const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, mc); renderer.setRenderTarget(old);
    renderer.shadowMap.autoUpdate = sm; this.group.visible = vis; hidden.forEach(([o, v]) => o.visible = v);
    this.uniforms.uReflectOn.value = 1;
  }
}
