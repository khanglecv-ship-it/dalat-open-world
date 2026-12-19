// ARCH-MIYAEN-PROPS. Hook (arch.js _miyaenUp wrapper) proposed to main; tested by in-page injection on Chrome 9768.
// MIYAEN (No. 67 Trương Công Định) frontage dressing. Refs: references/21_truong_cong_dinh/owner/OWNER_miyaen_day.png, _dusk.png.
// Frame probe (17/12): U 0..11.7, arch opening u 0.45..3.45, floor0 1481.6, gH 3.4, uH 3.2, 2 floors; forecourt o 0..2.9 (terrain),
// street sidewalk o 3..5.5, road from o 6; nearest existing poles 18 m away -> the dusk-photo pole is missing.
// All positions / sizes scaled from the photos: INFERRED unless noted.
import * as THREE from 'three';

export function buildMiyaenProps(ctx) {
  const { e, floor0 } = ctx, U0 = ctx.U0 ?? 0, U1 = ctx.U1 ?? e.L, gH = ctx.gH ?? 3.4, uH = ctx.uH ?? 3.2, floors = ctx.floors ?? 2;
  const ar = ctx.arch || [U0 + 0.45, U0 + 3.45], gy = ctx.gy || (() => floor0), curb = ctx.curb ?? 5.6, skip = ctx.skip || {};
  const Fo = ctx.lay ? ctx.lay.F : 0;   // a3: the façade front plane stands F m in front of the footprint wall (miyaenFacade.js MIY.F)
  const P = (u, y, o) => new THREE.Vector3(e.ax + e.dx * u + e.nx * (o + Fo), y, e.az + e.dz * u + e.nz * (o + Fo));
  const G = (u, o) => { const p = P(u, 0, o); return gy(p.x, p.z); };
  const ex = new THREE.Vector3(e.dx, 0, e.dz), ez = new THREE.Vector3(e.nx, 0, e.nz);
  const qB = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex.clone().negate(), new THREE.Vector3(0, 1, 0), ez));   // right-handed
  const L = { metal: [], wood: [], pot: [], leaf: [], conc: [], lamp: [] };
  const put = (k, u, y, o, sx, sy, sz, hex, tiltX = 0, tiltZ = 0) => {
    let q = qB.clone();
    if (tiltX) q = new THREE.Quaternion().setFromAxisAngle(ex, -tiltX).multiply(q);   // top toward +o (street)
    if (tiltZ) q = new THREE.Quaternion().setFromAxisAngle(ez, tiltZ).multiply(q);    // top toward +u
    L[k].push({ m: new THREE.Matrix4().compose(P(u, y, o), q, new THREE.Vector3(sx, sy, sz)), c: new THREE.Color(hex) });
  };
  // dark-blue metal bistro chair (dusk photo), back on the building side, seat 0.45 m
  let chair = (u, o) => { const g = G(u, o), nv = ctx.lay ? 0xe6e3dc : 0x1d2a48;   // a3: white folding chairs (OWNER_miyaen_day2_front.webp; navy in the older dusk photo)
    put('metal', u, g + 0.45, o, 0.42, 0.03, 0.42, nv);
    for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) put('metal', u + a, g + 0.225, o + b, 0.025, 0.45, 0.025, nv);
    for (const a of [-0.18, 0.18]) put('metal', u + a, g + 0.68, o - 0.19, 0.025, 0.46, 0.025, nv);
    for (const y of [0.62, 0.74, 0.86]) put('metal', u, g + y, o - 0.19, 0.38, 0.05, 0.02, nv); };
  let table = (u, o) => { const g = G(u, o); put('metal', u, g + 0.27, o, 0.05, 0.54, 0.05, 0x1a2338); put('metal', u, g + 0.55, o, 0.48, 0.025, 0.48, 0x1a2338); put('metal', u, g + 0.01, o, 0.36, 0.02, 0.36, 0x1a2338); };
  if (ctx.lay) {   // a6 (g9): LOW folding camp chairs (Y2: white sling seat + tall sling back, black X legs) + low black camp tables
    const W = 0xeeece6, K = 0x161616;
    chair = (u, o) => { const g = G(u, o);   // g12: WHITE folding camp chair, seat 0.35 m, straight back to ~0.75 m, armrests, black X legs
      put('metal', u, g + 0.35, o, 0.5, 0.04, 0.42, W);   // sling seat
      put('metal', u, g + 0.56, o - 0.22, 0.5, 0.42, 0.035, W, -0.08);   // straight back, top ~0.77
      for (const a of [-0.26, 0.26]) { put('metal', u + a, g + 0.55, o - 0.02, 0.035, 0.03, 0.4, K); put('metal', u + a, g + 0.45, o + 0.17, 0.025, 0.2, 0.025, K); }   // armrests + front arm posts
      for (const a of [-0.24, 0.24]) { put('metal', u + a, g + 0.17, o, 0.022, 0.42, 0.022, K, 0.6); put('metal', u + a, g + 0.17, o, 0.022, 0.42, 0.022, K, -0.6); } };   // X legs
    table = (u, o) => { const g = G(u, o); put('metal', u, g + 0.44, o, 0.55, 0.03, 0.4, 0x2a2a2a);
      for (const a of [-0.22, 0.22]) { put('metal', u + a, g + 0.22, o, 0.02, 0.48, 0.02, K, 0.5); put('metal', u + a, g + 0.22, o, 0.02, 0.48, 0.02, K, -0.5); } }; }
  const pot = (u, o, d, h, leafH) => { const g = G(u, o); put('pot', u, g, o, d, h, d, 0xa5583a);
    for (let i = 0; i < 4; i++) { const a = i * 1.9; put('leaf', u + Math.cos(a) * d * 0.25, g + h + leafH * (0.3 + 0.15 * (i % 2)), o + Math.sin(a) * d * 0.25, d * 1.3, leafH, d * 1.3, i % 2 ? 0x3d6b2e : 0x4f7d36); } };
  const s0 = ctx.lay ? U0 + ctx.lay.louv[0] + 0.1 : ar[1] + 2.4, s1 = ctx.lay ? U0 + ctx.lay.win[1] - 0.1 : U1 - 0.1;   // a3: bench in front of the louvre + window (V1 §0.6)
  if (!skip.bench) {   // built-in honey-timber bench along the slat front (day photo), seat 0.45 m, depth 0.45 m
    const um = (s0 + s1) / 2, g = Math.max(G(um, 0.4), floor0);
    put('wood', um, g + 0.43, 0.38, s1 - s0, 0.07, 0.46, 0xb98a55);
    for (const u of [s0 + 0.3, um, s1 - 0.3]) put('wood', u, g + 0.2, 0.38, 0.08, 0.4, 0.42, 0x8a6238);
    for (const fu of [0.25, 0.62]) { const tu = s0 + (s1 - s0) * fu, tg = G(tu, 0.85); put('metal', tu, tg + 0.36, 0.85, 0.32, 0.72, 0.32, 0x151826); put('metal', tu, tg + 0.74, 0.85, 0.45, 0.04, 0.45, 0x151826); }   // 2 tall black pedestal tables, top 0.45 m, h 0.75 (V1 survey 6)
  }
  if (!skip.chairs) for (const f of [0.24, 0.76]) { const u = s0 + (s1 - s0) * f; table(u, 1.5); chair(u - 0.5, 1.5); chair(u + 0.5, 1.5); }
  // pot plants at the arch base + standing timber menu easel (day photo x 352-425)
  pot((ar[0] + ar[1]) / 2 + 0.6, 0.5, 0.34, 0.36, 0.45); pot((ar[0] + ar[1]) / 2 + 0.15, 0.6, 0.3, 0.3, 0.4);
  { const u = (ar[0] + ar[1]) / 2 - 0.45, o = 0.95, g = G(u, o), hw = 0xb07a45;
    put('wood', u, g + 0.03, o, 0.5, 0.05, 0.08, hw); put('wood', u, g + 0.03, o, 0.08, 0.05, 0.45, hw);
    put('wood', u, g + 0.55, o, 0.06, 1.05, 0.06, hw); put('wood', u, g + 1.12, o + 0.05, 0.46, 0.34, 0.03, hw, 0.6); }
  // left end of the shop (SCOUT: references/21_truong_cong_dinh/scout_2026/miyaen_entrance_lantern_2025-11-11_threads_thuylan77_img2.jpg):
  // granite tōrō lantern ~1.15 m, bamboo spout into a round grey stone basin, grey boulder bed with a low concrete kerb under the bench
  // (one bench leg stands on a boulder). Order seen from the street, left -> right: bamboo, basin, lantern, bench. Sizes INFERRED from the 0.45 m bench.
  { const gr = 0xc9c3b5, u = U1 + 0.35, o = 0.35, g = G(u, o);
    put('conc', u, g + 0.08, o, 0.34, 0.16, 0.34, gr); put('conc', u, g + 0.2, o, 0.26, 0.08, 0.26, gr);
    put('conc', u, g + 0.36, o, 0.2, 0.26, 0.2, gr); put('conc', u, g + 0.5, o, 0.24, 0.04, 0.24, gr); put('conc', u, g + 0.62, o, 0.19, 0.22, 0.19, gr);
    put('conc', u, g + 0.76, o, 0.44, 0.07, 0.44, gr);   // platform
    put('conc', u, g + 0.9, o, 0.22, 0.2, 0.22, gr); put('lamp', u, g + 0.9, o, 0.23, 0.1, 0.12, 0xffb070); put('lamp', u, g + 0.9, o, 0.12, 0.1, 0.23, 0xffb070);   // firebox, lit windows
    put('conc', u, g + 1.03, o, 0.5, 0.05, 0.5, gr); put('conc', u, g + 1.08, o, 0.34, 0.06, 0.34, gr); put('conc', u, g + 1.13, o, 0.16, 0.06, 0.16, gr);   // roof steps
    put('leaf', u, g + 1.19, o, 0.1, 0.1, 0.1, gr);   // finial (icosa, granite tint)
    const ub = U1 + 0.85, ob = 0.42, gb = G(ub, ob); put('pot', ub, gb, ob, 0.6, 0.48, 0.6, 0x9a9ea2); put('conc', ub, gb + 0.47, ob, 0.42, 0.02, 0.42, 0x3b4a52);   // basin + water
    const ubb = U1 + 1.25, gbb = G(ubb, 0.35); put('wood', ubb, gbb + 0.45, 0.35, 0.07, 0.9, 0.07, 0xc9a84a); put('wood', ubb - 0.2, gbb + 0.86, 0.38, 0.45, 0.07, 0.07, 0xd2b456);   // bamboo post + spout
    put('leaf', ubb + 0.12, gbb + 0.55, 0.45, 0.45, 0.35, 0.3, 0x2f5e2a);   // monstera at the spout
    for (let x = s0 - 0.2, i = 0; x < U1 + 1.4; x += 0.32, i++) { const oo = 0.25 + (i % 3) * 0.14, gg = G(x, oo); put('leaf', x, gg + 0.05, oo, 0.3 + (i % 2) * 0.08, 0.16, 0.26, i % 2 ? 0x8d949a : 0x7c8389); }   // boulder bed
    const um = (s0 + U1 + 1.4) / 2; put('conc', um, G(um, 0.78) + 0.06, 0.78, U1 + 1.4 - s0 + 0.2, 0.12, 0.12, 0xa9a7a2);   // kerb
    pot(U1 + 1.8, 0.5, 0.4, 0.42, 0.6); }
  // wall lamps: up/down lights flanking the upper box window (same formula as miyaenFacade.js) + black lantern by the arch (day x 340)
  const Wd = (U1 - 0.1) - (U0 + 0.1), bw = Math.min(3.4, Wd * 0.4), bc = U0 + 0.1 + Wd * 0.55, yt = floor0 + gH + (floors - 1) * uH, ly = yt - 0.25 - 0.42;
  if (!ctx.lay) for (const u of [bc - bw / 2 - 0.35, bc + bw / 2 + 0.35]) { /* a2 box-window lamps; a3 has no box window */ put('metal', u, ly, 0.1, 0.09, 0.26, 0.09, 0x2a2420); put('lamp', u, ly + 0.15, 0.1, 0.06, 0.03, 0.06, 0xffb35a); put('lamp', u, ly - 0.15, 0.1, 0.06, 0.03, 0.06, 0xffb35a); }
  { const u = ar[1] + 0.3, y = floor0 + 2.3; put('metal', u, y + 0.2, 0.15, 0.2, 0.04, 0.2, 0x111111); put('metal', u, y - 0.2, 0.15, 0.16, 0.03, 0.16, 0x111111); put('lamp', u, y, 0.15, 0.13, 0.36, 0.13, 0xffc070); }
  // concrete power pole at the curb, left end of the shop (dusk photo x 65-80), with an equipment box
  if (!skip.pole) { const u = U1 + 0.3, o = curb - 0.25 - Fo, g = G(u, o);
    for (let i = 0; i < 10; i++) { const w = 0.3 - i * 0.012; put('conc', u, g + i + 0.5, o, w, 1.0, w, 0x8a8a85); }
    put('conc', u, g + 8.2, o, 0.1, 0.1, 1.8, 0x7a7a75); put('metal', u, g + 3.2, o - 0.2, 0.35, 0.5, 0.2, 0x6b6e70); }
  const grp = new THREE.Group(); grp.name = 'miyaen:props';
  const mats = {
    metal: new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }), wood: new THREE.MeshStandardMaterial({ roughness: 0.75 }),
    pot: new THREE.MeshStandardMaterial({ roughness: 0.9 }), leaf: new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }),
    conc: new THREE.MeshStandardMaterial({ roughness: 0.95 }), lamp: new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffb35a, emissiveIntensity: 0.2 }) };
  const box = new THREE.BoxGeometry(1, 1, 1), potG = new THREE.CylinderGeometry(0.5, 0.36, 1, 14).translate(0, 0.5, 0), leafG = new THREE.IcosahedronGeometry(0.5, 1);
  const geo = { metal: box, wood: box, pot: potG, leaf: leafG, conc: box, lamp: box };
  for (const k of Object.keys(L)) { if (!L[k].length) continue;
    const im = new THREE.InstancedMesh(geo[k], mats[k], L[k].length); L[k].forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    im.castShadow = k !== 'lamp'; im.receiveShadow = true; im.name = 'miyaen:' + k; im.computeBoundingSphere(); grp.add(im); }
  // i1 (gate E1): MIYAEN knot EMBLEM left of the letters, drawn as vector paths on a canvas (owner rule: logos drawn, never photo crops).
  // Refs: owner/web_miyaen_gmaps_2026-11_01 (newest, Nov 2026), threads_03 / _09 (11/11/2025), gmaps_2025-12_02 (night). Outer rounded
  // QUATREFOIL ring (lobes N/E/S/W) around 4 interlaced loops with a woven centre; white face, navy returns (built-up like the letters);
  // glows with the letters at night. Size ~1.4 x the cap height, centred on the caps, ~0.3 m left of the M (INFERRED from Y2/D).
  if (ctx.lay && ctx.lay.emb && typeof document !== 'undefined') {
    const EB = ctx.lay.emb, N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), c = N / 2;
    const union = (d, r) => { g.beginPath(); for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(c + a * d + r, c + b * d); g.arc(c + a * d, c + b * d, r, 0, Math.PI * 2); } g.fill(); };
    const NAVY = '#1E2A5C', WH = '#F4F5F7', d0 = 96, r0 = 140;
    g.fillStyle = NAVY; union(d0, r0 + 14); g.fillStyle = WH; union(d0, r0 + 4); g.fillStyle = NAVY; union(d0, r0 - 8);
    g.globalCompositeOperation = 'destination-out'; union(d0, r0 - 20); g.globalCompositeOperation = 'source-over';   // outer quatrefoil band
    const ring = (x, y, r, a0 = 0, a1 = Math.PI * 2) => { g.lineCap = 'butt'; g.strokeStyle = NAVY; g.lineWidth = 30; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke();
      g.strokeStyle = WH; g.lineWidth = 16; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
    const di = 52, ri = 74, Lp = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const [a, b] of Lp) ring(c + a * di, c + b * di, ri);   // 4 loops, each drawn over the last
    { const [a, b] = Lp[0]; ring(c + a * di, c + b * di, ri, Math.PI * 0.05, Math.PI * 0.75); }   // close the weave: loop 1 passes over loop 4
    g.strokeStyle = NAVY; g.lineWidth = 6; g.strokeRect(c - 22, c - 22, 44, 44);   // woven centre
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mF = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, roughness: 0.45, emissive: 0xf2c94c, emissiveMap: tex, emissiveIntensity: 0, side: THREE.DoubleSide });
    const mB = new THREE.MeshStandardMaterial({ color: 0x1e2a5c, map: tex, alphaTest: 0.4, roughness: 0.6 });
    const pg = new THREE.PlaneGeometry(EB.s, EB.s), uE = U0 + EB.u, yE = floor0 + EB.y, oE = 0.3;   // o: same plane as the letters (F + 0.3)
    const put1 = (m, du, dy, dO, nm) => { const ms = new THREE.Mesh(pg, m); ms.position.copy(P(uE + du, yE + dy, oE + dO)); ms.quaternion.copy(qB); ms.name = nm; ms.castShadow = true; grp.add(ms); return ms; };
    for (const k of [1, 2, 3]) put1(mB, -0.012 * k, -0.012 * k, -0.035 * k, 'miyaen:emblemReturn');   // navy returns, like the letters
    const em = put1(mF, 0, 0, 0, 'miyaen:emblem');
    if (ctx.getLate) em.onBeforeRender = () => { mF.emissiveIntensity = Math.min(1, ctx.getLate() * 1.5) * 2.2; };
  }
  grp.userData.setNight = (n) => { mats.lamp.emissiveIntensity = 0.2 + n * 3; };
  if (ctx.getNight) { const lm = grp.children.find(c => c.name === 'miyaen:lamp'); if (lm) lm.onBeforeRender = () => grp.userData.setNight(ctx.getNight()); }
  // a4 (gate g3 #6): dusk glow cards, additive, faded in with ctx.getLate (shop lights from venue.lightsFrom 16:30).
  // D photo: louvre glows #d46c09 through/over the slats, warm GF window, lit door recess, up/down wall washes on the loggia.
  if (ctx.lay && ctx.getLate) { const lay = ctx.lay, pos = [], col = [];
    const card = (u0, u1, y0, y1, o, cb, ct = cb) => { const a = P(U0 + u0, floor0 + y0, o), b = P(U0 + u1, floor0 + y0, o), c = P(U0 + u1, floor0 + y1, o), d = P(U0 + u0, floor0 + y1, o);
      for (const [v, k] of [[a, cb], [b, cb], [c, ct], [a, cb], [c, ct], [d, ct]]) { pos.push(v.x, v.y, v.z); col.push(...k); } };
    const OR = [0.95, 0.36, 0.03], WM = [1.0, 0.55, 0.15], K = [0, 0, 0];
    // (louvre: solid banded card below, a6)
    // g12: local warm fills (D frame is brighter than the game at 17.2): stone GF wall + arch surround, white left strip, pent soffit band
    card(lay.louv[0], lay.win[1], lay.pentEave - 0.25, lay.pentEave + 0.02, 0.14, [0.35, 0.2, 0.07], [0.12, 0.07, 0.02]);   // warm spill on the pent fascia above the lit GF
    card(lay.win[0] + 0.05, lay.win[1] - 0.05, lay.winSill + 0.04, lay.winHead - 0.04, -0.03, WM.map(v => v * 0.2));   // GF window (g12: ~25 %, behind the dark lattice)
    card(lay.recClear[0], lay.recClear[1], 0.15, lay.recH, -0.29, WM.map(v => v * 0.35));   // door recess back (a6: portal only 0.3 deep)
    card(lay.wing[0] + 0.02, lay.wing[1] - 0.02, lay.pentWall - 0.05, lay.eave - 0.05, 0.008, [0.3, 0.4, 0.44]);   // g12 aim #8a9aa0; a6 (g10 dusk wall dE 42): cool sky fill on the white wing render, behind the proud timbers (+0.06) and glass (+0.01)
    for (const u of [lay.posts[0], lay.posts[1], 5.75, 7.95]) { const y = lay.parTop + 1.75, o = -0.96;   // loggia wall washes: bright at the lamp, fading up and down
      const WW = [1.5, 0.85, 0.3]; card(u - 0.3, u + 0.3, y, y + 1.1, o, WW, K); card(u - 0.3, u + 0.3, y - 1.3, y, o, K, WW); }   // a6: warmer, stronger washes
    { // a6 (g9): the lit louvre is a SOLID deep-orange banded card in front of the slats (ref #d46c09), normal blending, opacity = lateness
      const lp = [], lc = [], n = 11, y0 = 0.05, y1 = lay.pentEave - 0.05, bh = (y1 - y0) / n, u0 = lay.louv[0] + 0.06, u1 = lay.louv[1] - 0.06;
      const A1 = [0.9, 0.22, 0.006], A2 = [0.45, 0.09, 0.003];   // LINEAR (vertex colours): ~#d46c09 lit slat face / ~#9b4806 shadowed lap
      for (let i = 0; i < n; i++) for (const [ya, yb, c] of [[y0 + i * bh, y0 + i * bh + bh * 0.3, A2], [y0 + i * bh + bh * 0.3, y0 + (i + 1) * bh, A1]]) {
        const a = P(U0 + u0, floor0 + ya, 0.07), b = P(U0 + u1, floor0 + ya, 0.07), c2 = P(U0 + u1, floor0 + yb, 0.07), d = P(U0 + u0, floor0 + yb, 0.07);
        for (const v of [a, b, c2, a, c2, d]) { lp.push(v.x, v.y, v.z); lc.push(...c); } }
      const lG = new THREE.BufferGeometry(); lG.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lG.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
      const lM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: true, toneMapped: false });
      const lm = new THREE.Mesh(lG, lM); lm.name = 'miyaen:louvreGlow'; lm.renderOrder = 2; lm.frustumCulled = false;
      lm.onBeforeRender = () => { lM.opacity = Math.min(0.92, ctx.getLate() * 1.6);
        const S = ctx.signMats && ctx.signMats(); if (S && S.lettersNF && !S.lettersNF.userData.miyBoost) { S.lettersNF.emissive.multiplyScalar(4.0); S.lettersNF.userData.miyBoost = 1; } };   // g16: letters emissive x2.8 (arch drives 0.9 x venueNight: ~1.5 at 17:12, ~2.5 at night)
      grp.add(lm); }
    const gG = new THREE.BufferGeometry(); gG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const gM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    const gm = new THREE.Mesh(gG, gM); gm.name = 'miyaen:duskGlow'; gm.renderOrder = 2; gm.frustumCulled = false;
    gm.onBeforeRender = () => { const v = Math.min(1, ctx.getLate() * 1.5); gM.opacity = v; gm.visible = true; }; grp.add(gm); }
  // TODO (paused): pale stone paving overlay o 0..curb, wire bundles to neighbour poles, wall-wash quads.
  return grp;
}
