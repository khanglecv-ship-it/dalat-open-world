import * as THREE from 'three';
import { Builder, TEX, initTextures, canvasTex, obbOf, R } from './kit.js';

// SHOWCASE INTERIOR — abandoned French-colonial-style villa.
// FICTIONAL: the footprint position is a real OSM/MS footprint in the villa district, but the shell and the
// abandoned interior are invented for the showcase. Nothing here claims that the real building is abandoned,
// or describes its real facade or rooms. The HUD and FINAL_REPORT label it as fictional.

function cementTile() {
  // encaustic cement tile pattern, worn (typical of old Đà Lạt villas, generic pattern)
  return canvasTex(512, 512, (g, W, H) => {
    const r = R(21); const s = 64;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      g.fillStyle = '#b9ad94'; g.fillRect(x, y, s, s);
      g.fillStyle = '#7b3b2c'; g.beginPath(); g.moveTo(x + s / 2, y + 6); g.lineTo(x + s - 6, y + s / 2); g.lineTo(x + s / 2, y + s - 6); g.lineTo(x + 6, y + s / 2); g.fill();
      g.fillStyle = '#2f4a45'; g.beginPath(); g.arc(x + s / 2, y + s / 2, 9, 0, 7); g.fill();
      g.strokeStyle = 'rgba(40,30,20,0.5)'; g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    }
    for (let i = 0; i < 3500; i++) { g.fillStyle = `rgba(${90 + r() * 60 | 0},${80 + r() * 50 | 0},${60 + r() * 40 | 0},${0.15 + r() * 0.35})`; g.fillRect(r() * W, r() * H, 2 + r() * 14, 2 + r() * 14); }
    for (let i = 0; i < 18; i++) { g.strokeStyle = 'rgba(30,25,20,0.6)'; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 80; y += (r() - 0.5) * 80; g.lineTo(x, y); } g.stroke(); }
  }, [1, 1]);
}
function peelingPlaster() {
  return canvasTex(512, 512, (g, W, H) => {
    const r = R(33);
    g.fillStyle = '#cfc2a2'; g.fillRect(0, 0, W, H);
    // faded paint + water stains
    for (let i = 0; i < 30; i++) { const x = r() * W, w = 20 + r() * 60; const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(70,60,40,0.0)'); gr.addColorStop(0.3 + r() * 0.5, 'rgba(70,60,40,0.35)'); gr.addColorStop(1, 'rgba(60,55,40,0.1)'); g.fillStyle = gr; g.fillRect(x, 0, w, H); }
    // peeled patches exposing brick/render
    for (let i = 0; i < 22; i++) { const x = r() * W, y = r() * H, rx = 10 + r() * 50, ry = 8 + r() * 35; g.fillStyle = r() < 0.5 ? '#8f6a50' : '#9c958a'; g.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, f = 0.6 + r() * 0.5; g.lineTo(x + Math.cos(a) * rx * f, y + Math.sin(a) * ry * f); } g.fill(); g.strokeStyle = 'rgba(240,235,220,0.6)'; g.stroke(); }
    // mould near the floor
    const gr = g.createLinearGradient(0, H * 0.75, 0, H); gr.addColorStop(0, 'rgba(40,50,30,0)'); gr.addColorStop(1, 'rgba(40,50,30,0.55)'); g.fillStyle = gr; g.fillRect(0, H * 0.75, W, H * 0.25);
  }, [1, 1]);
}

const SHAFT_VS = `varying vec3 vP; varying vec2 vUv; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const SHAFT_FS = `uniform float uTime, uI; varying vec3 vP; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  void main(){
    float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
    float along = smoothstep(0.0, 0.15, vUv.y) * (0.35 + 0.65*vUv.y);
    float dust = 0.65 + 0.35*n(vec2(vUv.x*9.0 + uTime*0.05, vUv.y*14.0 - uTime*0.08));
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * uI * edge * along * dust, 1.0); }`;

const pip = (p, x, z) => { let ins = false; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) ins = !ins; } return ins; };
export function buildAbandonedVilla(ctx, fp, opts = {}) {
  const { scene, hf, phys } = ctx;
  initTextures();
  const ob = obbOf(fp.p);
  const W = Math.min(ob.la, 16), D = Math.min(ob.lb, 12);
  let yaw = Math.atan2(ob.dz, ob.dx) * -1; // local x along the long side
  const cx = ob.cx, cz = ob.cz;
  // door side (-z local): pick the orientation whose approach path (steps + 3 m) is not inside a neighbouring
  // footprint, preferring the side facing the road. (First version always used one side; in this dense block the
  // door then faced a neighbour 1 m away and could not be entered.)
  {
    const cand = [yaw, yaw + Math.PI].map(yw => {
      const cc = Math.cos(yw), ss = Math.sin(yw); const at = (lx, lz) => [cx + lx * cc + lz * ss, cz - lx * ss + lz * cc];
      const dX = -W / 2 + 2.2; let blocked = 0;
      for (const d of [0.6, 1.4, 2.2, 3.0]) { const [x, z] = at(dX, -D / 2 - d); for (const nb of (opts.neighbours || [])) if (nb !== fp && pip(nb.p, x, z)) blocked++; }
      const [ax, az] = at(dX, -D / 2 - 3); const road = opts.roadPt ? Math.hypot(ax - opts.roadPt[0], az - opts.roadPt[1]) : 0;
      return { yw, score: blocked * 1000 + road };
    }).sort((a, b) => a.score - b.score);
    yaw = cand[0].yw;
  }
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toW = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  let ymin = 1e9, ymax = -1e9; for (const [lx, lz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]]) { const [x, z] = toW(lx, lz); const y = hf.height(x, z); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
  const Y0 = ymax + 0.45; // raised floor (plinth) — villas in Đà Lạt usually sit on a stone base
  const g = new THREE.Group(); g.name = 'landmark:abandoned_villa'; g.position.set(cx, Y0, cz); g.rotation.y = yaw; scene.add(g);
  const M = {
    plaster: new THREE.MeshStandardMaterial({ map: peelingPlaster(), roughness: 0.95 }),
    outer: new THREE.MeshStandardMaterial({ map: TEX.plaster, color: 0xd9cfae, roughness: 0.92 }),
    stone: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0x8b8578, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ map: cementTile(), roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ map: TEX.darkWood, color: 0x8a7560, roughness: 0.9 }),
    shutter: new THREE.MeshStandardMaterial({ color: 0x3f5a4c, roughness: 0.85 }),
    roof: new THREE.MeshStandardMaterial({ map: TEX.tile, color: 0x9c8a80, roughness: 0.9 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x5d564b, roughness: 0.95 }),
    debris: new THREE.MeshStandardMaterial({ color: 0x6c6355, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3b5226, roughness: 0.9, side: THREE.DoubleSide }),
  };
  const B = new Builder(); const H = 3.6, T = 0.3;
  // plinth + floor
  B.box(M.stone, 0, (ymin - Y0) / 2 - 0.05, 0, W + 0.6, Y0 - ymin + 0.1, D + 0.6, 0, 0, 0, 2);
  B.box(M.floor, 0, -0.04, 0, W - T, 0.08, D - T, 0, 0, 0, 2.2);
  // walls (front = -z) with door + windows
  const doorX = -W / 2 + 2.2, winY0 = 0.95, winY1 = 2.6;
  const wins = { front: [W * 0.15, W * 0.38], back: [-W * 0.3, 0, W * 0.3], left: [0], right: [-D * 0.2, D * 0.2] };
  const wallRun = (len, holes, place) => { // holes: [{c,w,y0,y1}]
    const segs = []; let x = -len / 2;
    for (const h of holes.sort((a, b) => a.c - b.c)) { segs.push([x, h.c - h.w / 2, 0, H]); segs.push([h.c - h.w / 2, h.c + h.w / 2, 0, h.y0]); segs.push([h.c - h.w / 2, h.c + h.w / 2, h.y1, H]); x = h.c + h.w / 2; }
    segs.push([x, len / 2, 0, H]);
    for (const [a, b, y0, y1] of segs) if (b - a > 0.01 && y1 - y0 > 0.01) place((a + b) / 2, b - a, (y0 + y1) / 2, y1 - y0);
  };
  wallRun(W, [{ c: doorX, w: 1.3, y0: 0, y1: 2.5 }, ...wins.front.map(c => ({ c, w: 1.3, y0: winY0, y1: winY1 }))], (x, w, y, h) => { B.box(M.plaster, x, y, -D / 2 + T / 2 + 0.01, w, h, T * 0.5); B.box(M.outer, x, y, -D / 2 + T * 0.25, w, h, T * 0.5); });
  wallRun(W, wins.back.map(c => ({ c, w: 1.3, y0: winY0, y1: winY1 })), (x, w, y, h) => { B.box(M.plaster, x, y, D / 2 - T / 2 - 0.01, w, h, T * 0.5); B.box(M.outer, x, y, D / 2 - T * 0.25, w, h, T * 0.5); });
  wallRun(D, wins.left.map(c => ({ c, w: 1.2, y0: winY0, y1: winY1 })), (z, w, y, h) => { B.box(M.plaster, -W / 2 + T / 2 + 0.01, y, z, T * 0.5, h, w); B.box(M.outer, -W / 2 + T * 0.25, y, z, T * 0.5, h, w); });
  wallRun(D, wins.right.map(c => ({ c, w: 1.2, y0: winY0, y1: winY1 })), (z, w, y, h) => { B.box(M.plaster, W / 2 - T / 2 - 0.01, y, z, T * 0.5, h, w); B.box(M.outer, W / 2 - T * 0.25, y, z, T * 0.5, h, w); });
  // ceiling with a collapsed hole near the back (light comes through)
  const hole = { x: W * 0.18, z: D * 0.15, w: 2.6, d: 1.8 };
  B.box(M.ceiling, (-W / 2 + hole.x - hole.w / 2) / 2, H + 0.1, 0, hole.x - hole.w / 2 + W / 2, 0.2, D);
  B.box(M.ceiling, (W / 2 + hole.x + hole.w / 2) / 2, H + 0.1, 0, W / 2 - hole.x - hole.w / 2, 0.2, D);
  B.box(M.ceiling, hole.x, H + 0.1, (-D / 2 + hole.z - hole.d / 2) / 2, hole.w, 0.2, hole.z - hole.d / 2 + D / 2);
  B.box(M.ceiling, hole.x, H + 0.1, (D / 2 + hole.z + hole.d / 2) / 2, hole.w, 0.2, D / 2 - hole.z - hole.d / 2);
  // hipped roof (simple): two sloped planes + gables approximated by boxes
  const roofRise = 2.6;
  for (const sgn of [-1, 1]) B.box(M.roof, 0, H + 0.25 + roofRise / 2, sgn * D / 4, W + 0.8, 0.14, Math.hypot(D / 2 + 0.4, roofRise), 0, sgn * Math.atan2(roofRise, D / 2 + 0.4) * -1, 0, 1.2);
  // broken roof area above ceiling hole: remove nothing (roof drawn single-sided from below would hide light);
  // instead the light shaft passes through a broken tile patch rendered as missing via a dark gap mesh
  // shutters: some hanging open at angles
  const r = R(77);
  for (const xw of wins.front) for (const sgn of [-1, 1]) { const a = sgn * (0.6 + r() * 1.2); B.box(M.shutter, xw + sgn * (0.65 + 0.3 * Math.cos(a)), (winY0 + winY1) / 2, -D / 2 - 0.3 * Math.abs(Math.sin(a)) - 0.05, 0.62, winY1 - winY0, 0.04, a); }
  for (const xw of wins.back) { B.box(M.wood, xw, winY0 + 0.1, D / 2 - 0.15, 1.3, 0.08, 0.3); }
  // furniture: overturned chair, table, wardrobe leaning, fallen boards, rubble pile under the hole
  B.box(M.wood, -1.0, 0.38, 0.6, 1.6, 0.06, 0.9); for (const [lx, lz] of [[-1.7, 0.2], [-0.3, 0.2], [-1.7, 1.0], [-0.3, 1.0]]) B.box(M.wood, lx, 0.18, lz, 0.06, 0.36, 0.06);
  B.box(M.wood, 1.2, 0.22, -0.6, 0.45, 0.04, 0.45, 0.4, 0, Math.PI / 2); B.box(M.wood, 1.0, 0.25, -0.75, 0.04, 0.45, 0.42, 0.4, 0, 0);
  B.box(M.wood, -W / 2 + 0.7, 1.0, D / 2 - 1.2, 0.6, 2.0, 1.3, 0, 0, -0.18);
  for (let i = 0; i < 7; i++) B.box(M.wood, hole.x + (r() - 0.5) * 2.4, 0.05 + i * 0.05, hole.z + (r() - 0.5) * 1.6, 0.18, 0.04, 1.6 + r(), r() * 3);
  for (let i = 0; i < 40; i++) { const sz = 0.06 + r() * 0.22; B.box(M.debris, hole.x + (r() - 0.5) * 2.2, sz / 2, hole.z + (r() - 0.5) * 1.8, sz, sz * 0.7, sz * 1.2, r() * 3, r(), r()); }
  // fireplace on the left wall (common in Đà Lạt villas: cool highland climate)
  B.box(M.stone, -W / 2 + 0.45, 0.6, -1.4, 0.6, 1.2, 1.6); B.box(M.stone, -W / 2 + 0.3, 2.3, -1.4, 0.3, 2.6, 1.0);
  B.box(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 }), -W / 2 + 0.76, 0.45, -1.4, 0.02, 0.6, 0.9);
  g.add(B.build('villa'));
  // vines through back windows
  const vineGeo = new THREE.PlaneGeometry(0.5, 1.6);
  for (let i = 0; i < 14; i++) { const v = new THREE.Mesh(vineGeo, M.leaf); const xw = wins.back[i % 3]; v.position.set(xw + (r() - 0.5) * 1.1, 1.3 + r() * 1.2, D / 2 - 0.25 - r() * 0.4); v.rotation.set((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.4); v.scale.setScalar(0.5 + r() * 0.6); g.add(v); }
  // light shafts: through the ceiling hole and two front windows
  const shaftMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uI: { value: 0.55 } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const shafts = new THREE.Group(); g.add(shafts);
  const addShaft = (x0, y0, z0, x1, y1, z1, w) => {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, len), shaftMat);
      p.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x0 - x1, y0 - y1, z0 - z1).normalize());
      p.rotateY(k * Math.PI / 3);
      shafts.add(p);
    }
  };
  addShaft(hole.x, H + 0.2, hole.z, hole.x - 0.9, 0.0, hole.z - 0.8, 1.9);
  for (const xw of wins.front) addShaft(xw, (winY0 + winY1) / 2, -D / 2, xw + 0.6, 0.0, -D / 2 + 2.6, 1.1);
  // dust motes
  const N = 900, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) dp.set([(r() - 0.5) * (W - 1), r() * H, (r() - 0.5) * (D - 1)], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff1d0, size: 0.018, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(dust);
  // light (only active when near)
  const sun = new THREE.SpotLight(0xffe0b0, 0, 14, 0.5, 0.6, 1.2); sun.position.set(hole.x + 0.5, H + 2.5, hole.z + 0.6); sun.target.position.set(hole.x - 0.9, 0, hole.z - 0.8); g.add(sun, sun.target);
  const fill = new THREE.PointLight(0xc8b89a, 0, 12, 1.5); fill.position.set(0, 2.2, -D / 2 + 1.2); g.add(fill);
  // physics: walls with door opening + forced floor volume
  const hx = W / 2, hz = D / 2;
  const t0 = (doorX - 0.65 + hx) / W, t1 = (doorX + 0.65 + hx) / W;
  phys.addBoxWalls(cx, cz, yaw, hx, hz, ymin - 2, Y0 + H, [{ edge: 0, t0, t1 }]); // down to the ground: the plinth is up to ~2 m high on the downhill side (player walked under it)
  const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(p => toW(...p));
  const xsW = corners.map(p => p[0]), zsW = corners.map(p => p[1]);
  phys.addVolume({ minX: Math.min(...xsW), maxX: Math.max(...xsW), minZ: Math.min(...zsW), maxZ: Math.max(...zsW), force: true, tag: 'villa',
    fn: (x, z) => { const dx = x - cx, dz = z - cz; const lx = dx * c - dz * s, lz = dx * s + dz * c; return (Math.abs(lx) < hx - 0.2 && Math.abs(lz) < hz - 0.2) ? Y0 : null; } });
  // front steps from street level to plinth (walkable ramp outside the door)
  const [sx, sz] = toW(doorX, -hz - 1.0); const ySt = hf.height(sx, sz);
  const steps = new Builder(); const nSt = Math.max(1, Math.round((Y0 - ySt) / 0.17));
  const rise = (Y0 - ySt) / nSt;
  for (let i = 0; i < nSt; i++) { const top = (i + 1) * rise; steps.box(M.stone, doorX, -(Y0 - ySt) + top / 2, -hz - 1.6 + (i + 0.5) * 1.6 / nSt, 1.6, top, 1.6 / nSt + 0.02); }
  g.add(steps.build('villa_steps'));
  phys.addVolume({ minX: Math.min(sx, toW(doorX, -hz)[0]) - 1.2, maxX: Math.max(sx, toW(doorX, -hz)[0]) + 1.2, minZ: Math.min(sz, toW(doorX, -hz)[1]) - 1.2, maxZ: Math.max(sz, toW(doorX, -hz)[1]) + 1.2, tag: 'villa_steps',
    fn: (x, z) => { const dx = x - cx, dz = z - cz; const lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx - doorX) > 0.8 || lz > -hz + 0.25 || lz < -hz - 1.65) return null; return ySt + (Y0 - ySt) * THREE.MathUtils.clamp((lz + hz + 1.6) / 1.6, 0, 1); } });
  const outside = toW(doorX, -hz - 2.6), inside = toW(doorX + 0.5, -hz + 1.5), deep = toW(W / 2 - 1.2, hz - 1.0);
  const doorW = toW(doorX, -hz); const faceIn = Math.atan2(-(doorW[0] - outside[0]), -(doorW[1] - outside[1])); // face the door, not the centre (door is off-centre)
  return {
    group: g,
    update(dt, cam) {
      shaftMat.uniforms.uTime.value += dt;
      const d = Math.hypot(cam.position.x - cx, cam.position.z - cz);
      const on = d < 40; sun.intensity = on ? 60 : 0; fill.intensity = on ? 1.2 : 0; sun.visible = fill.visible = on; shafts.visible = dust.visible = d < 80;
      const a = dg.attributes.position.array; for (let i = 1; i < a.length; i += 3) { a[i] += dt * 0.02; if (a[i] > H) a[i] = 0; } dg.attributes.position.needsUpdate = on;
    },
    views: [
      { x: outside[0], z: outside[1], yaw: faceIn, pitch: 0.12 },
      { x: inside[0], z: inside[1], y: Y0, yaw: Math.atan2(-(deep[0] - inside[0]), -(deep[1] - inside[1])), pitch: 0.05 },
      { x: deep[0], z: deep[1], y: Y0, yaw: Math.atan2(-(inside[0] - deep[0]), -(inside[1] - deep[1])), pitch: 0.12 },
    ],
    centre: { x: cx, z: cz },
  };
}
