import * as THREE from 'three';
import { llToGame } from '../geography/projection.js';
import { pip } from '../buildings/buildings.js';
import { Builder, TEX, initTextures, textSign, obbOf, R } from './kit.js';
import { buildOnTheRocks, FOOTPRINT_ID as OTR_ID } from './onTheRocks.js';
import { buildAbandonedVilla } from './interiors.js';
import { buildNDQ22B } from './ndq22b.js';

// Landmark registry + custom models. Each entry records what is VERIFIED (from data) vs INFERRED.
// Positions come from OSM ids / coordinates (ODbL) and the published On The Rocks coordinate.

async function fetchChunk(x, z) { const k = Math.floor(x / 250) + '_' + Math.floor(z / 250); try { const r = await fetch('public/assets/geo/bld/c_' + k + '.json'); return r.ok ? await r.json() : []; } catch { return []; } }
async function findFootprint({ id, x, z }) {
  for (const [dx, dz] of [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250], [250, 250], [-250, -250], [250, -250], [-250, 250]]) {
    const list = await fetchChunk(x + dx, z + dz);
    for (const b of list) { if (id && b.id === id) return b; if (!id && pip(x, z, b.p)) return b; }
  }
  return null;
}
function nearestRoadDir(roads, x, z, name) {
  let best = null;
  for (const r of roads.list) {
    if (name && r.n !== name) continue;
    const p = r.p;
    for (let i = 0; i < r.n3 - 1; i++) {
      const ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { d, x: px, z: pz, y: p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * t, dx: dx / Math.sqrt(L2), dz: dz / Math.sqrt(L2), road: r, seg: i, t };
    }
  }
  return best;
}
function walkRoad(hit, dist) {
  // walk |dist| metres along hit.road's polyline from the projected point (sign = direction); stays on the street
  const p = hit.road.p, n = hit.road.n3; let i = hit.seg, t = hit.t, left = Math.abs(dist); const dir = Math.sign(dist) || 1;
  let x = hit.x, z = hit.z, dx = hit.dx, dz = hit.dz;
  while (left > 0) {
    const a = dir > 0 ? i + 1 : i; if (a < 0 || a >= n) break;
    const tx = p[a * 3], tz = p[a * 3 + 2]; const L = Math.hypot(tx - x, tz - z);
    if (L >= left) { x += (tx - x) / L * left; z += (tz - z) / L * left; left = 0; break; }
    if (L > 1e-3) { dx = (tx - x) / L * dir; dz = (tz - z) / L * dir; }
    x = tx; z = tz; left -= L; i += dir; if (i < 0 || i >= n - 1) break;
  }
  return { x, z, dx, dz };
}
function pointAlong(road, fromEnd, dist) {
  const p = road.p, n = road.n3; const idx = (k) => fromEnd ? n - 1 - k : k;
  let acc = 0;
  for (let k = 0; k < n - 1; k++) {
    const a = idx(k), b = idx(k + 1); const ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3], bz = p[b * 3 + 2]; const L = Math.hypot(bx - ax, bz - az);
    if (acc + L >= dist) { const t = (dist - acc) / L; return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: p[a * 3 + 1] + (p[b * 3 + 1] - p[a * 3 + 1]) * t, dx: (bx - ax) / L, dz: (bz - az) / L }; }
    acc += L;
  }
  return null;
}
const yawFacing = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz)); // player yaw looking from f to t

export class Landmarks {
  constructor(ctx) { this.ctx = ctx; this.list = []; this.map = new Map(); this.carSpawns = []; this.updaters = []; this.prompts = []; }
  add(lm) { this.list.push(lm); this.map.set(lm.id, lm); return lm; }
  get(id) { return this.map.get(id) || this.list[0]; }
  nearest(x, z) { let b = null; for (const lm of this.list) { const d = Math.hypot(lm.x - x, lm.z - z); if (!b || d < b.d) b = { lm, d }; } return b; }
  promptAt(p) { for (const pr of this.prompts) if (Math.hypot(pr.x - p.x, pr.z - p.z) < pr.r && (pr.y === undefined || Math.abs(pr.y - p.y) < 3)) return pr.text; return null; }
  update(dt, camera, state) { for (const u of this.updaters) u(dt, camera, state); }

  async init() {
    initTextures();
    const { scene, hf, roads, buildings, phys, veg } = this.ctx;
    const G = (lat, lon) => { const [x, z] = llToGame(lat, lon); return { x, z }; };

    // ================= ON THE ROCKS (69 Trương Công Định) =================
    const otrPt = G(11.944406, 108.434245);
    const otrFp = await findFootprint({ id: OTR_ID, x: otrPt.x, z: otrPt.z });
    buildings.excludeIds.add(OTR_ID);
    const otr = await buildOnTheRocks(this.ctx, otrFp);
    this.updaters.push((dt, cam) => otr.update(cam.position));
    const otrFront = otr.door;
    this.otr = otr;
    this.prompts.push({ x: otr.door.x, z: otr.door.z, r: 3.5, text: 'On The Rocks — cocktail bar, basement · 69 Trương Công Định · walk in and down the stairs' });
    this.prompts.push({ x: otr.bar.x, z: otr.bar.z, r: 4, y: otr.bar.y, text: 'On The Rocks · bar counter (interior layout INFERRED — see FINAL_REPORT)' });

    // ================= TRƯƠNG CÔNG ĐỊNH street views =================
    const tcd = roads.list.filter(r => r.n === 'Trương Công Định');
    const tcdMid = nearestRoadDir(roads, otrPt.x, otrPt.z, 'Trương Công Định');

    // ================= HÒA BÌNH cinema + CHỢ ĐÀ LẠT =================
    // Both are now Blender hero models (blender/landmarks/rap_hoa_binh.json, cho_da_lat.json -> heroLandmarks.js), which
    // also bring their colliders, walkable ramps and night dressing. The old procedural buildCinema()/buildMarket() are retired.
    // The footprints stay excluded here as well, and the two front hooks keep the values the old builders derived, so the
    // QA aerial views (view 1) are unchanged for before/after comparisons.
    buildings.excludeIds.add(308446691);
    const kb = nearestRoadDir(roads, -112, -113, 'Khu Hòa Bình');
    buildings.exclude.push({ x: -2.4, z: -80.3 });   // ML footprint of the market hall
    this.cinemaFront = { x: -104.62, z: -142.52, ox: 0.237, oz: -0.9715 };
    this.marketFront = { x: 11.00, z: -114.31, ox: -0.4757, oz: -0.8796 };

    // ================= QUẢNG TRƯỜNG LÂM VIÊN =================
    buildings.excludeIds.add(1275206355); // underground mall footprint (roof = the square)
    const goFp = await findFootprint({ id: 1275206355, x: 819, z: 445 });
    const dqFp = await findFootprint({ id: 777439868, x: 909, z: 456 });
    if (dqFp) buildings.excludeIds.add(777439868);
    this.buildLamVien(goFp, dqFp, { x: 773.0, z: 448.0 });
    veg.clear.push({ x: 845, z: 445, r: 95 });

    // ================= HỒ XUÂN HƯƠNG: Thủy Tạ + swan boats =================
    this.buildXuanHuong();

    // ================= HỒ TUYỀN LÂM: piers, boats, cable car, monastery roofs =================
    await this.buildTuyenLam();

    // ================= NGUYỄN ĐÌNH QUÂN 22B / 31 (PROVISIONAL) =================
    await this.buildNDQ();

    // ---------------- registry with spawn points + QA camera views
    const kbC = kb ? { x: kb.x, z: kb.z } : { x: -150, z: -170 };
    const cinFront = this.cinemaFront;
    // view 0 / spawn: the plaza in front of the cinema's real (south) front, looking at the canopy and tower
    const hbAt = { x: -125.2, z: -58.0 }, hbLook = { x: -119.07, z: -83.27 };
    this.add({ id: 'hoa_binh', name: 'Khu Hòa Bình', x: kbC.x, z: kbC.z, source: 'OSM roads/footprints', verified: true,
      spawn: { x: hbAt.x, z: hbAt.z, yaw: yawFacing(hbAt.x, hbAt.z, hbLook.x, hbLook.z) },
      views: [
        { x: hbAt.x, z: hbAt.z, yaw: yawFacing(hbAt.x, hbAt.z, hbLook.x, hbLook.z), pitch: 0.2 },
        { x: cinFront.x + cinFront.ox * 60, z: cinFront.z + cinFront.oz * 60, y: hf.height(cinFront.x, cinFront.z) + 45, fly: true, yaw: yawFacing(cinFront.x + cinFront.ox * 60, cinFront.z + cinFront.oz * 60, cinFront.x, cinFront.z), pitch: -0.45 },
      ] });
    const mF = this.marketFront || { x: 0, z: -80, ox: 1, oz: 0 };
    this.add({ id: 'dalat_market', name: 'Chợ Đà Lạt', x: mF.x, z: mF.z, source: 'MS ML footprint + OSM node', verified: true,
      // view 0 / spawn: open forecourt in front of the concave east façade (the old point fell inside OSM building 1445968075)
      spawn: { x: -19.27, z: -39.34, yaw: yawFacing(-19.27, -39.34, -18.95, -55.49) },
      views: [{ x: -19.27, z: -39.34, yaw: yawFacing(-19.27, -39.34, -18.95, -55.49), pitch: 0.36 },
              { x: mF.x + mF.ox * 90, z: mF.z + mF.oz * 90, y: hf.height(mF.x, mF.z) + 55, fly: true, yaw: yawFacing(mF.x + mF.ox * 90, mF.z + mF.oz * 90, mF.x, mF.z), pitch: -0.42 }] });
    const t1 = tcdMid; const tdx = t1.dx, tdz = t1.dz;
    this.add({ id: 'truong_cong_dinh', name: 'Trương Công Định', x: t1.x, z: t1.z, source: 'OSM ways 99661165/1073349601', verified: true,
      spawn: { x: t1.x - tdx * 40, z: t1.z - tdz * 40, yaw: yawFacing(t1.x - tdx * 40, t1.z - tdz * 40, t1.x, t1.z) },
      views: (() => { const a = walkRoad(t1, -45), b = walkRoad(t1, 45), a2 = walkRoad(t1, -20), b2 = walkRoad(t1, 20);
        return [{ x: a.x, z: a.z, yaw: yawFacing(a.x, a.z, a2.x, a2.z), pitch: 0.03 }, { x: b.x, z: b.z, yaw: yawFacing(b.x, b.z, b2.x, b2.z), pitch: 0.03 }]; })() });
    this.add({ id: 'on_the_rocks', name: 'On The Rocks (69 Trương Công Định, basement)', x: otr.frame.fx, z: otr.frame.fz, source: 'coords verified; interior inferred', verified: true,
      spawn: { x: otr.door.x + Math.sin(otr.door.yaw) * 4, z: otr.door.z + Math.cos(otr.door.yaw) * 4, yaw: otr.door.yaw },
      views: [{ x: otr.door.x + Math.sin(otr.door.yaw) * 5, z: otr.door.z + Math.cos(otr.door.yaw) * 5, yaw: otr.door.yaw, pitch: 0.12 },
              { x: otr.inside.x, z: otr.inside.z, y: otr.inside.y, yaw: otr.inside.yaw + Math.PI },
              { x: otr.bar.x, z: otr.bar.z, y: otr.bar.y, yaw: otr.bar.yaw + Math.PI, pitch: -0.05 }] });
    const lv = this.lamVien;
    this.add({ id: 'lam_vien', name: 'Quảng trường Lâm Viên', x: 869, z: 415, source: 'OSM node 4426128791 + footprints', verified: true,
      spawn: { x: lv.view.x, z: lv.view.z, yaw: lv.view.yaw },
      views: [{ x: lv.view.x, z: lv.view.z, yaw: lv.view.yaw, pitch: 0.18 }, { x: 869 + 140, z: 415 + 160, y: hf.height(869, 415) + 60, fly: true, yaw: yawFacing(869 + 140, 415 + 160, 840, 450), pitch: -0.35 }] });
    this.add({ id: 'xuan_huong', name: 'Hồ Xuân Hương', x: 700, z: 200, source: 'OSM relation 2390139', verified: true,
      spawn: { x: 551 - 25, z: 283 + 30, yaw: yawFacing(526, 313, 760, 120) },
      views: [{ x: 400, z: 120, y: 1490, fly: true, yaw: yawFacing(400, 120, 900, 250), pitch: -0.05 }, { x: 1150, z: 700, y: 1560, fly: true, yaw: yawFacing(1150, 700, 600, 150), pitch: -0.2 }] });
    const tl = this.tuyenLam;
    this.add({ id: 'tuyen_lam', name: 'Hồ Tuyền Lâm', x: -12, z: 4755, source: 'OSM way 125165263', verified: true,
      spawn: tl.spawn, views: tl.views });
    this.add({ id: 'truc_lam', name: 'Thiền viện Trúc Lâm', x: -274, z: 4242, source: 'OSM way 1356287796', verified: true,
      spawn: { x: -200, z: 4210, yaw: yawFacing(-200, 4210, -274, 4242) }, views: [{ x: -120, z: 4150, y: 1470, fly: true, yaw: yawFacing(-120, 4150, -280, 4260), pitch: -0.25 }] });
    this.add({ id: 'cable_car', name: 'Cáp treo Robin Hill', x: 680, z: 2162, source: 'OSM way 31908780', verified: true,
      spawn: { x: 700, z: 2190, yaw: yawFacing(700, 2190, 400, 2946) }, views: [{ x: 560, z: 2500, y: hf.height(560, 2500) + 35, fly: true, yaw: yawFacing(560, 2500, 200, 3500), pitch: -0.12 }] });
    // ================= SHOWCASE: abandoned villa interior (FICTIONAL shell + interior) =================
    // Placed on a real villa-sized footprint near Trần Hưng Đạo (villa district) only to sit naturally in the
    // city; the real building there is NOT known to be abandoned and its real form is not represented.
    const thd = roads.list.find(r => r.n === 'Trần Hưng Đạo');
    if (thd) {
      const mi = Math.floor(thd.n3 / 2), px = thd.p[mi * 3], pz = thd.p[mi * 3 + 2];
      let best = null, bd = 1e9; const allFp = [];
      for (const [dx, dz] of [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250]]) for (const b of await fetchChunk(px + dx, pz + dz)) {
        allFp.push(b);
        const ob = obbOf(b.p), a = ob.la * ob.lb; if (a < 90 || a > 260 || ob.la > 18 || ob.lb < 7) continue;
        const d = Math.hypot(ob.cx - px, ob.cz - pz); if (d > 15 && d < bd) { bd = d; best = b; }
      }
      if (best) {
        if (best.id) buildings.excludeIds.add(best.id); else { const ob = obbOf(best.p); buildings.exclude.push({ x: ob.cx, z: ob.cz }); }
        const ob0 = obbOf(best.p); const neighbours = allFp.filter(b => b !== best && Math.hypot(obbOf(b.p).cx - ob0.cx, obbOf(b.p).cz - ob0.cz) < 40);
        const villa = buildAbandonedVilla(this.ctx, best, { neighbours, roadPt: [px, pz] });
        this.updaters.push((dt, cam) => villa.update(dt, cam));
        veg.clear.push({ x: villa.centre.x, z: villa.centre.z, r: 14 });
        this.add({ id: 'abandoned_villa', name: 'Showcase interior: abandoned villa (FICTIONAL)', x: villa.centre.x, z: villa.centre.z, verified: false,
          source: 'FICTIONAL interior on a real footprint position near Trần Hưng Đạo', spawn: villa.views[0], views: villa.views });
      }
    }
    const nd = this.ndq;
    if (nd.lot) this.add({ id: 'ndq_22b', name: '22B Nguyễn Đình Quân (opposite Villa Thiên Ân)', x: nd.a22.x, z: nd.a22.z, verified: false, source: 'owner photos owner_22b_1..7 + pano coordinate (REBUILD_22B.md); chainage 232 ±4 m', spawn: nd.lot.views[0], views: nd.lot.views.concat(nd.views.slice(1)) });
    else this.add({ id: 'ndq_22b', name: '22B Nguyễn Đình Quân (provisional)', x: nd.a22.x, z: nd.a22.z, verified: false, source: 'PROVISIONAL', spawn: nd.views[0], views: nd.views });
    this.add({ id: 'ndq_31', name: '31 Nguyễn Đình Quân (provisional)', x: nd.a31.x, z: nd.a31.z, verified: false, source: 'PROVISIONAL', spawn: nd.views[1], views: nd.views.slice(1).concat(nd.views[0]) });
    this.add({ id: 'panorama', name: 'Elevated panorama (Đồi Cù → city)', x: 834, z: -463, source: 'OSM peak', verified: true,
      spawn: { x: 1300, z: 1200, y: 1700, fly: true, yaw: yawFacing(1300, 1200, 0, -100), pitch: -0.18 }, views: [{ x: 1300, z: 1200, y: 1700, fly: true, yaw: yawFacing(1300, 1200, 0, -100), pitch: -0.18 }, { x: 600, z: 1800, y: 1750, fly: true, yaw: yawFacing(600, 1800, -100, 4600), pitch: -0.12 }] });

    // car spawns
    this.carSpawns.push({ x: -95, z: -60, h: 0, color: 0x8a1f1f, name: 'Hòa Bình car' });
    const tcs = roads.query(-89, -76, 8);
    this.carSpawns.push({ x: otr.door.x + Math.sin(otr.door.yaw) * 6 + 0.037 * 20, z: otr.door.z + Math.cos(otr.door.yaw) * 6 - 0.999 * 20, /* owner 18/12: was parked 6 m in front of the OTR cage and blocked it; moved 20 m downhill */ h: Math.atan2(-tdx, -tdz), color: 0x1d3a5f, name: 'TCĐ car' });
    this.carSpawns.push({ x: nd.car.x, z: nd.car.z, h: nd.car.h, color: 0xe6e2d6, name: 'NĐQ car' });
    this.carSpawns.push({ x: tl.car.x, z: tl.car.z, h: tl.car.h, color: 0x2f4f3a, name: 'Tuyền Lâm car' });
    this.carSpawns.push({ x: lv.car.x, z: lv.car.z, h: lv.car.h, color: 0x777b80, name: 'Lâm Viên car' });
    // car spawn positions must be on a road
    for (const s of this.carSpawns) { const q = nearestRoadDir(roads, s.x, s.z); if (q && q.d > 2) { s.x = q.x + (-q.dz) * (q.road.w * 0.25); s.z = q.z + q.dx * (q.road.w * 0.25); s.h = Math.atan2(-q.dx, -q.dz); } }
  }

  // (buildCinema / buildMarket retired: see heroLandmarks.js and blender/scripts/lm_hoabinh.py, lm_market.py)

  // ---------------------------------------------------------------- Lâm Viên square
  buildLamVien(goFp, dqFp, atiso) {
    const { scene, hf, phys, roads } = this.ctx;
    const g = new THREE.Group(); g.name = 'landmark:lam_vien'; scene.add(g);
    // paved plaza draped on the terrain over the real square extent (underground mall footprint)
    if (goFp) {
      const xs = goFp.p; let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < xs.length; i += 2) { mnx = Math.min(mnx, xs[i]); mxx = Math.max(mxx, xs[i]); mnz = Math.min(mnz, xs[i + 1]); mxz = Math.max(mxz, xs[i + 1]); }
      const st = 2, P = [], U = [], I = []; const nx = Math.ceil((mxx - mnx) / st) + 1, nz = Math.ceil((mxz - mnz) / st) + 1; const id = new Int32Array(nx * nz).fill(-1);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = mnx + i * st, z = mnz + j * st; if (!pip(x, z, xs) && !pip(x - st, z, xs) && !pip(x + st, z, xs) && !pip(x, z - st, xs) && !pip(x, z + st, xs)) continue; id[j * nx + i] = P.length / 3; P.push(x, hf.height(x, z) + 0.12, z); U.push(x / 4, z / 4); }
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = id[j * nx + i], b = id[j * nx + i + 1], c = id[(j + 1) * nx + i], d = id[(j + 1) * nx + i + 1]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) I.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
      const tz = TEX.terrazzo.clone(); tz.needsUpdate = true; tz.wrapS = tz.wrapT = THREE.RepeatWrapping;
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tz, color: 0xd8d2c6, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); m.receiveShadow = true; g.add(m);
      phys.addVolume({ minX: mnx, maxX: mxx, minZ: mnz, maxZ: mxz, fn: (x, z) => pip(x, z, xs) ? hf.height(x, z) + 0.12 : null });
    }
    // Dã Quỳ (wild sunflower) pavilion on its real footprint: yellow petal canopy ~18 m (source: ~18 m tall)
    const glassY = new THREE.MeshPhysicalMaterial({ color: 0xf2c230, roughness: 0.15, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.88, side: THREE.DoubleSide, emissive: 0x5a3c00, emissiveIntensity: 0.15 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.35, metalness: 0.8 });
    const glassG = new THREE.MeshPhysicalMaterial({ color: 0x8fbf3a, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: 0x1a3000, emissiveIntensity: 0.2 });
    const glassC = new THREE.MeshStandardMaterial({ color: 0x1a2a2c, roughness: 0.05, metalness: 0.3 });
    const petal = (len, wid, curl) => { const shp = new THREE.Shape(); shp.moveTo(0, 0); shp.quadraticCurveTo(wid, len * 0.45, 0, len); shp.quadraticCurveTo(-wid, len * 0.45, 0, 0); const geo = new THREE.ShapeGeometry(shp, 12); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, Math.sin(y / len * Math.PI) * curl + (y / len) ** 2 * curl * 0.5); } geo.computeVertexNormals(); return geo; };
    if (dqFp) {
      const ob = obbOf(dqFp.p); const cx = ob.cx, cz = ob.cz, y0 = hf.height(cx, cz);
      const dq = new THREE.Group(); dq.position.set(cx, y0, cz); g.add(dq);
      const rad = Math.min(ob.la, ob.lb) / 2;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.55, rad * 0.62, 7, 24, 1, false), glassC); core.position.y = 3.5; core.castShadow = true; dq.add(core);
      for (let ring = 0; ring < 2; ring++) {
        const n = ring ? 14 : 18;
        for (let i = 0; i < n; i++) {
          const a = i / n * Math.PI * 2 + ring * 0.2;
          const pm = new THREE.Mesh(petal(rad * (ring ? 1.0 : 1.25), rad * 0.28, 1.6), glassY); pm.castShadow = true;
          const piv = new THREE.Group(); piv.position.set(0, 7 + ring * 4.5, 0); piv.rotation.y = a; pm.rotation.x = -(ring ? 0.55 : 1.0); piv.add(pm); dq.add(piv);
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, rad * (ring ? 1.0 : 1.25), 6), steel); rib.geometry.translate(0, rad * (ring ? 0.5 : 0.62), 0); rib.rotation.x = -(ring ? 0.55 : 1.0); piv.add(rib);
        }
      }
      const disc = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.45, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a5a1a, roughness: 0.6 })); disc.position.y = 11.5; dq.add(disc);
      const cs = dqFp.p; for (let i = 0; i < cs.length / 2; i++) { const j = (i + 1) % (cs.length / 2); phys.addWall(cs[i * 2], cs[i * 2 + 1], cs[j * 2], cs[j * 2 + 1], y0 - 2, y0 + 8); }
    }
    // Artichoke bud (Nụ hoa Atisô): green glass, stacked bracts, >15 m (OSM node "Ar Ti So")
    {
      const y0 = hf.height(atiso.x, atiso.z); const at = new THREE.Group(); at.position.set(atiso.x, y0, atiso.z); g.add(at);
      const layers = 7;
      for (let l = 0; l < layers; l++) {
        const t = l / layers, n = 10 - Math.floor(l / 2), rr = 4.6 * Math.sin((t * 0.85 + 0.15) * Math.PI) + 0.6, h = 1.6 + l * 2.05;
        for (let i = 0; i < n; i++) {
          const a = i / n * Math.PI * 2 + l * 0.35;
          const pm = new THREE.Mesh(petal(4.2 - t * 1.4, 2.0 - t * 0.5, 0.8), glassG); pm.castShadow = true;
          const piv = new THREE.Group(); piv.position.set(Math.sin(a) * rr * 0.8, h, Math.cos(a) * rr * 0.8); piv.rotation.y = a; pm.rotation.x = -0.35 + t * 0.45; piv.add(pm); at.add(piv);
        }
      }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.6, 2, 16), steel); stem.position.y = 1; at.add(stem);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 10), glassG); tip.position.y = 16.2; at.add(tip);
      phys.addWall(atiso.x - 3, atiso.z - 3, atiso.x + 3, atiso.z - 3, y0 - 1, y0 + 6); phys.addWall(atiso.x + 3, atiso.z - 3, atiso.x + 3, atiso.z + 3, y0 - 1, y0 + 6); phys.addWall(atiso.x + 3, atiso.z + 3, atiso.x - 3, atiso.z + 3, y0 - 1, y0 + 6); phys.addWall(atiso.x - 3, atiso.z + 3, atiso.x - 3, atiso.z - 3, y0 - 1, y0 + 6);
    }
    // lamp posts on the plaza
    const lampM = new THREE.MeshStandardMaterial({ color: 0x2b2f2e, roughness: 0.5, metalness: 0.6 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = 840 + Math.cos(a) * 55, z = 448 + Math.sin(a) * 40; if (goFp && !pip(x, z, goFp.p)) continue; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5, 8), lampM); p.position.set(x, hf.height(x, z) + 2.5, z); g.add(p); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), this.ctx.atmo && new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffd8a0, emissiveIntensity: 2 })); hd.position.set(x, hf.height(x, z) + 5.1, z); g.add(hd); }
    const vx = 700, vz = 520; const q = nearestRoadDir(roads, 700, 470);
    this.lamVien = { view: { x: vx, z: vz, yaw: yawFacing(vx, vz, 840, 448) }, car: { x: q.x, z: q.z, h: Math.atan2(-q.dx, -q.dz) } };
  }

  // ---------------------------------------------------------------- Xuân Hương
  buildXuanHuong() {
    const { scene, hf, water, phys } = this.ctx;
    const lake = water.lakes.find(m => m.userData.name === 'Hồ Xuân Hương'); const lvl = lake ? lake.userData.level : 1479.5;
    // Thủy Tạ: pavilion restaurant on stilts at the shore (OSM node 1150940211); form INFERRED
    const tx = 551.1, tz = 282.8;
    const g = new THREE.Group(); g.name = "landmark:xuan_huong_thuy_ta"; g.position.set(tx, lvl, tz); scene.add(g);
    const B = new Builder();
    const white = new THREE.MeshStandardMaterial({ map: TEX.plaster, color: 0xf3efe6, roughness: 0.85 });
    const roof = new THREE.MeshStandardMaterial({ map: TEX.tile, color: 0x8a3a2a, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x14201f, roughness: 0.06 });
    for (let x = -9; x <= 9; x += 3) for (let z = -6; z <= 6; z += 3) { const c = new THREE.CylinderGeometry(0.22, 0.22, 3.2, 8); c.translate(x, 0.2, z); B.geo(white, c); }
    B.box(white, 0, 1.9, 0, 20, 0.4, 14); B.box(glass, 0, 3.4, 0, 18.5, 2.6, 12.5); B.box(white, 0, 4.85, 0, 20.5, 0.3, 14.5);
    const rg = new THREE.ConeGeometry(1, 1, 4, 1); rg.rotateY(Math.PI / 4); rg.scale(15.5, 3.4, 11); rg.translate(0, 6.7, 0); B.geo(roof, rg);
    g.add(B.build('thuy_ta'));
    // swan paddle boats near both rental points (OSM n5330468303, n11510015102)
    const swanM = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.4 }); const beak = new THREE.MeshStandardMaterial({ color: 0xe08a20 });
    this.boats = [];
    // boats must sit on water: test points against the lake mesh triangles (OSM polygon minus its islands) and keep
    // ~3 m from the shore. The old fixed spiral put 8 of the 12 boats on land.
    const onWater = (x, z) => {
      if (!lake) return true;
      const p = lake.geometry.attributes.position.array, ix = lake.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
        const d1 = (x - p[b]) * (p[a + 2] - p[b + 2]) - (p[a] - p[b]) * (z - p[b + 2]);
        const d2 = (x - p[c]) * (p[b + 2] - p[c + 2]) - (p[b] - p[c]) * (z - p[c + 2]);
        const d3 = (x - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (z - p[a + 2]);
        if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
      }
      return false;
    };
    const clear = (x, z, r = 3.2) => onWater(x, z) && [0, 1, 2, 3, 4, 5, 6, 7].every(k => onWater(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r));
    const spots = [];
    for (const [bx, bz] of [[458.3, 131.1], [376.5, 52.4]]) {
      const cand = [];
      for (let rr = 3; rr <= 70; rr += 1.5) for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16; cand.push([bx + Math.cos(a) * rr, bz + Math.sin(a) * rr, a]); }
      const got = [];
      for (const [x, z, a] of cand) {
        if (got.length >= 6) break;
        if (got.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 4.5) || !clear(x, z)) continue;
        got.push([x, z, a]);
      }
      spots.push(...got);
    }
    for (let k = 0; k < spots.length; k++) {
      const sw = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), swanM); hull.scale.set(1.1, 0.55, 1.6); hull.position.y = 0.3; sw.add(hull);
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.13, 8, 16, Math.PI * 1.1), swanM); neck.position.set(0, 1.2, -1.2); neck.rotation.y = Math.PI / 2; sw.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), swanM); head.position.set(0, 1.85, -1.5); sw.add(head);
      const bk = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 8), beak); bk.rotation.x = -Math.PI / 2; bk.position.set(0, 1.82, -1.75); sw.add(bk);
      const [x, z, a0] = spots[k], a = a0 + k * 0.7;
      sw.position.set(x, lvl, z); sw.rotation.y = a; sw.traverse(o => o.castShadow = true); scene.add(sw); this.boats.push({ m: sw, y: lvl, ph: k });
    }
    this.updaters.push((dt) => { const t = performance.now() / 1000; for (const b of this.boats) { b.m.position.y = b.y + Math.sin(t * 1.3 + b.ph) * 0.04; b.m.rotation.z = Math.sin(t + b.ph) * 0.03; } });
  }

  // ---------------------------------------------------------------- Tuyền Lâm
  async buildTuyenLam() {
    const { scene, hf, water, roads, buildings } = this.ctx;
    const extra = await (await fetch('public/assets/geo/extra_ways.json')).json();
    const lake = water.lakes.find(m => m.userData.name === 'Hồ Tuyền Lâm'); const lvl = lake ? lake.userData.level : 1379;
    const wood = new THREE.MeshStandardMaterial({ map: TEX.darkWood, color: 0xc0a080, roughness: 0.8 });
    const B = new Builder();
    const boats = [];
    // piers from OSM (planked deck on piles); floating pier sits on the water
    for (const id of ['1247733891', '1419209873', '1414626938']) {
      const w = extra[id]; if (!w) continue; const pts = w.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
        for (let s = 0; s < L; s += 0.25) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; B.box(wood, x, lvl + 0.55, z, 2.6, 0.08, 0.22, yaw + Math.PI / 2, 0, 0, 1); }
        for (let s = 0; s < L; s += 3) for (const sd of [-1.2, 1.2]) { const x = ax + (bx - ax) * s / L + Math.cos(yaw) * sd, z = az + (bz - az) * s / L - Math.sin(yaw) * sd; B.box(wood, x, lvl - 0.6, z, 0.2, 2.4, 0.2); }
        // moored boats along the pier
        for (let s = 4; s < L - 2; s += 7) { const x = ax + (bx - ax) * s / L + Math.cos(yaw) * 2.8, z = az + (bz - az) * s / L - Math.sin(yaw) * 2.8; boats.push([x, z, yaw]); }
      }
    }
    // Trúc Lâm ferry terminal node (OSM n1492401993)
    const ft = llToGame(11.8989398, 108.4375912);
    for (let k = 0; k < 3; k++) boats.push([ft[0] + 6 + k * 3.2, ft[1] + 3, 0.3]);
    const hullM = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5 }), canopyM = new THREE.MeshStandardMaterial({ color: 0x2c5a8a, roughness: 0.7, side: THREE.DoubleSide });
    for (const [x, z, yaw] of boats) {
      const b = new THREE.Group();
      const h = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 7, 12, 1, false, 0, Math.PI), hullM); h.rotation.z = Math.PI / 2; h.rotation.y = Math.PI / 2; h.scale.set(1, 1, 0.6); h.position.y = 0.2; b.add(h);
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5), canopyM); roof.rotation.x = -Math.PI / 2; roof.position.y = 2.0; b.add(roof);
      for (const sx of [-1, 1]) for (const sz of [-2, 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8), hullM); p.position.set(sx, 1.1, sz); b.add(p); }
      b.position.set(x, lvl, z); b.rotation.y = yaw; b.traverse(o => o.castShadow = true); scene.add(b);
    }
    // Cable car (OSM way 31908780, 2002, 4-person gondolas): stations + pylons + cables + moving cabins
    const cw = extra['31908780'];
    const steel = new THREE.MeshStandardMaterial({ color: 0x6f7470, roughness: 0.5, metalness: 0.7 });
    const pts = cw.pts.map(([x, z], i) => { const tag = cw.nodes[i].tags.aerialway; const gy = hf.height(x, z); return { x, z, gy, h: tag === 'station' ? 9 : tag === 'pylon' ? 26 : 22, tag }; });
    const cable = [];
    pts.forEach((p, i) => {
      if (p.tag === 'pylon' || p.tag === 'station') {
        if (p.tag === 'pylon') { B.box(steel, p.x, p.gy + p.h / 2, p.z, 0.9, p.h, 0.9); B.box(steel, p.x, p.gy + p.h, p.z, 6.5, 0.4, 0.6, Math.atan2((pts[Math.min(i + 1, pts.length - 1)].x - pts[Math.max(i - 1, 0)].x), (pts[Math.min(i + 1, pts.length - 1)].z - pts[Math.max(i - 1, 0)].z)) + Math.PI / 2); }
        else { B.box(steel, p.x, p.gy + 4.5, p.z, 12, 9, 18); }
      }
      cable.push(new THREE.Vector3(p.x, p.gy + p.h, p.z));
    });
    // fill intermediate (non-tagged) nodes: interpolate height between supports, add sag
    const cablePts = [];
    for (let i = 0; i < cable.length - 1; i++) { const a = cable[i], b = cable[i + 1]; for (let t = 0; t < 1; t += 0.05) { const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * a.distanceTo(b) * 0.015; p.y = Math.max(p.y, hf.height(p.x, p.z) + 10); cablePts.push(p); } }
    cablePts.push(cable[cable.length - 1]);
    const curve = new THREE.CatmullRomCurve3(cablePts);
    for (const off of [-2.4, 2.4]) { const lp = cablePts.map(p => p.clone()); const geo = new THREE.BufferGeometry().setFromPoints(lp.map((p, i) => { const q = cablePts[Math.min(i + 1, cablePts.length - 1)], d = new THREE.Vector3().subVectors(q, p).setY(0).normalize(); return p.clone().add(new THREE.Vector3(-d.z * off, 0, d.x * off)); })); scene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x222222 }))); }
    const cabM = new THREE.MeshStandardMaterial({ color: 0xd8b020, roughness: 0.4, metalness: 0.2 }), cabG = new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.1 });
    const cabins = [];
    for (let k = 0; k < 50; k++) { const c = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 1.6), cabM); box.position.y = -2.6; c.add(box); const win = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.7, 1.64), cabG); win.position.y = -2.3; c.add(win); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7), steel); arm.position.y = -0.9; c.add(arm); c.traverse(o => o.castShadow = true); scene.add(c); cabins.push({ c, u: k / 50, side: k % 2 ? 2.4 : -2.4 }); }
    const len = curve.getLength();
    this.updaters.push((dt) => { if (!(len > 0) || !(dt >= 0)) return; for (const cb of cabins) { cb.u = (cb.u + dt * 3.2 / len * (cb.side > 0 ? 1 : -1) + 1) % 1; if (!(cb.u >= 0 && cb.u < 1)) cb.u = 0; cb.u = Math.min(cb.u, 0.9999); const p = curve.getPointAt(cb.u), t = curve.getTangentAt(cb.u); cb.c.position.set(p.x - t.z * cb.side, p.y, p.z + t.x * cb.side); cb.c.rotation.y = Math.atan2(t.x, t.z); } });
    scene.add(B.build('tuyen_lam_structures'));
    // monastery buildings: curved-ish tiled pitched roofs (OSM footprints near w1356287796)
    for (const id of [1356287805, 448507696, 1356287807, 1356287800, 448507695, 1356287799]) buildings.override.set(id, { style: 1, pitched: true, roof: 'tile' });
    // views: lake from the viewpoint/pier, from a forested hill, shoreline at golden hour
    const vp = { x: -12.0, z: 4755.5 };
    const q = nearestRoadDir(roads, vp.x - 60, vp.z - 60);
    this.tuyenLam = {
      spawn: { x: 5.2 + 3, z: 4722.1 - 6, yaw: yawFacing(8, 4716, -40, 4790) },
      views: [
        { x: 5.2, z: 4718, yaw: yawFacing(5.2, 4718, -120, 4950), pitch: -0.02 },
        { x: -500, z: 4500, y: lvl + 60, fly: true, yaw: yawFacing(-500, 4500, -1500, 5600), pitch: -0.12 },
        { x: -220, z: 4690, yaw: yawFacing(-220, 4690, -700, 5100), pitch: -0.03 },
        { x: 200, z: 6200, y: lvl + 120, fly: true, yaw: yawFacing(200, 6200, -1200, 5000), pitch: -0.15 },
      ],
      car: q ? { x: q.x, z: q.z, h: Math.atan2(-q.dx, -q.dz) } : { x: 0, z: 4650, h: 0 },
    };
  }

  // ---------------------------------------------------------------- Nguyễn Đình Quân (PROVISIONAL anchors)
  async buildNDQ() {
    const { scene, hf, roads, buildings, phys } = this.ctx;
    // No. 31: evidence-based (references/22_ndq_camly/NOTES.md §1): south (downhill) side, ~245 m (±25) west of the
    // Hoàng Văn Thụ junction along OSM way 1427440052 — never geocoded/surveyed. 22B: PROVISIONAL, placed only by the
    // owner's statement that it faces No. 31 (north side). Anchor lives in public/assets/geo/ndq_anchor.json (no-cache fetch).
    // The No. 31 villa model itself is src/landmarks/camLy.js (camly_ndq.glb).
    let cfg = { distance_from_hoang_van_thu_m: 170, side_22B: 'north', uncertainty_m: 150 };
    try { cfg = { ...cfg, ...(await (await fetch('public/assets/geo/ndq_anchor.json?v=' + Date.now())).json()) }; } catch { }
    const road = roads.list.find(r => r.id === 1427440052);
    const P = pointAlong(road, true, cfg.distance_from_hoang_van_thu_m); // fromEnd: east end is the last vertex
    const nx = -P.dz, nz = P.dx; // left normal relative to walking west
    // which side is north (z negative)?
    const northSign = nz < 0 ? 1 : -1;
    const s22 = cfg.side_22B === 'north' ? northSign : -northSign;
    const off = road.w / 2 + 6;
    const a22 = { x: P.x + nx * off * s22, z: P.z + nz * off * s22 }, a31 = { x: P.x - nx * off * s22, z: P.z - nz * off * s22 };
    // nearest real footprints on each side (Microsoft ML / OSM) become the provisional plots
    const pick = async (a) => { const list = (await fetchChunk(a.x, a.z)).concat(await fetchChunk(a.x + 30, a.z), await fetchChunk(a.x - 30, a.z)); let best = null; for (const b of list) { let cx = 0, cz = 0, n = b.p.length / 2; for (let i = 0; i < n; i++) { cx += b.p[i * 2]; cz += b.p[i * 2 + 1]; } cx /= n; cz /= n; const d = Math.hypot(cx - a.x, cz - a.z); if (!best || d < best.d) best = { b, d, cx, cz }; } return best && best.d < 30 ? best : null; };
    const f22 = await pick(a22), f31 = await pick(a31);
    const g = new THREE.Group(); g.name = 'landmark:ndq'; scene.add(g);
    // NDQ-22B (2026-12-16): the 22B lot is a real walkable model at chainage 232 (src/landmarks/ndq22b.js, evidence in
    // references/22_ndq_camly/REBUILD_22B.md); the 22B plate / marker / prompt move there. ?ndq22b=0 -> old provisional anchor.
    let lot = null; try { lot = await buildNDQ22B({ ...this.ctx, landmarks: this }, road); } catch (e) { console.error('[ndq22b] build failed', e); }
    if (lot) { a22.x = lot.gate.x; a22.z = lot.gate.z; this.updaters.push((dt, cam) => lot.update(cam)); }
    const plate = (txt, at, faceTo) => {
      const y = Math.max(hf.height(at.x, at.z), P.y) + 1.6;
      const m = textSign(txt, { w: 0.42, h: 0.3, bg: '#1d3f73', fg: '#ffffff' }); m.position.set(at.x, y, at.z); m.lookAt(faceTo.x, y, faceTo.z); g.add(m);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.45), new THREE.MeshStandardMaterial({ map: TEX.plaster, color: 0xe6e0d2 })); post.position.set(at.x, y - 0.6, at.z); post.lookAt(faceTo.x, y - 0.6, faceTo.z); post.translateZ(-0.24); g.add(post);
    };
    const gate22 = lot ? { x: lot.gate.x, z: lot.gate.z } : { x: P.x + nx * (road.w / 2 + 1.2) * s22, z: P.z + nz * (road.w / 2 + 1.2) * s22 }, gate31 = { x: P.x - nx * (road.w / 2 + 1.2) * s22, z: P.z - nz * (road.w / 2 + 1.2) * s22 };
    if (!lot) plate('22B', gate22, P); plate('31', gate31, P);   // 22B: no plate in the owner photos -> none when the lot is built
    // provisional marker (visible beam, toggle with K; H is sunset) — makes the uncertainty explicit in-world
    const beamM = new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.18, depthWrite: false });
    const beams = (lot ? [a31] : [a22, a31]).map(a => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 40, 8, 1, true), beamM); b.position.set(a.x, hf.height(a.x, a.z) + 20, a.z); g.add(b); return b; });
    addEventListener('keydown', e => { if (e.code === 'KeyK') beams.forEach(b => b.visible = !b.visible); });
    const yawAcross22 = yawFacing(gate22.x, gate22.z, gate31.x, gate31.z), yawAcross31 = yawFacing(gate31.x, gate31.z, gate22.x, gate22.z);
    const stand22 = { x: gate22.x - nx * 1.0 * s22, z: gate22.z - nz * 1.0 * s22 }, stand31 = { x: gate31.x + nx * 1.0 * s22, z: gate31.z + nz * 1.0 * s22 };
    const along = (p, d) => ({ x: p.x + P.dx * d, z: p.z + P.dz * d });
    this.ndq = {
      P, a22, a31, f22, f31, cfg, lot,
      views: [
        { x: stand31.x, z: stand31.z, yaw: yawAcross31, pitch: 0.05, label: 'street view toward 22B (from 31 side)' },
        { x: stand22.x, z: stand22.z, yaw: yawAcross22, pitch: 0.05, label: 'street view toward 31 (from 22B side)' },
        { ...stand22, yaw: yawFacing(stand22.x, stand22.z, along(stand22, 60).x, along(stand22, 60).z), label: 'from 22B looking west' },
        { ...stand22, yaw: yawFacing(stand22.x, stand22.z, along(stand22, -60).x, along(stand22, -60).z), label: 'from 22B looking east (toward Hoàng Văn Thụ)' },
        { ...stand31, yaw: yawFacing(stand31.x, stand31.z, along(stand31, 60).x, along(stand31, 60).z), label: 'from 31 looking west' },
        { ...stand31, yaw: yawFacing(stand31.x, stand31.z, along(stand31, -60).x, along(stand31, -60).z), label: 'from 31 looking east' },
        { x: P.x, z: P.z, yaw: yawFacing(P.x, P.z, along(P, 80).x, along(P, 80).z), label: 'road centre, both sides' },
        { x: P.x + 90, z: P.z + 120, y: P.y + 70, fly: true, yaw: yawFacing(P.x + 90, P.z + 120, P.x, P.z), pitch: -0.55, label: 'elevated neighbourhood overview' },
      ],
      car: { x: along(P, -120).x - nx * 1.6, z: along(P, -120).z - nz * 1.6, h: Math.atan2(P.dx, P.dz) },
    };
    this.prompts.push({ x: gate22.x, z: gate22.z, r: 4, text: lot ? '22B Nguyễn Đình Quân — opposite Villa Thiên Ân; position from the owner photos (chainage 232 ±4 m). K toggles markers.' : '22B Nguyễn Đình Quân — PROVISIONAL position (not geocoded; owner-confirmed opposite No. 31). K toggles markers.' });
    this.prompts.push({ x: gate31.x, z: gate31.z, r: 4, text: `31 Nguyễn Đình Quân — evidence-based estimate (~${cfg.distance_from_hoang_van_thu_m} m ±${cfg.uncertainty_m} m from Hoàng Văn Thụ, south side; not surveyed). K toggles markers.` });
  }
}
