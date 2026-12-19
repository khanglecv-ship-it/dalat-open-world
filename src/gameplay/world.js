// Unified physical queries for player, vehicles, NPCs.
// Ground = max(terrain, road surface, walkable volumes reachable from current height).
// Obstacles = building footprints (outside landmarks) + explicit wall segments (landmarks/interiors).
export class PhysWorld {
  constructor(hf, roads, buildings) {
    this.hf = hf; this.roads = roads; this.buildings = buildings;
    this.volumes = []; // {minX,maxX,minZ,maxZ, rot?, cx,cz, fn(lx,lz)->y|null , tag}
    this.walls = [];   // {ax,az,bx,bz,y0,y1}
    this.wallHash = new Map(); this.WH = 10;
    this.water = [];   // {mesh,level}
  }
  addVolume(v) { this.volumes.push(v); return v; }
  addWall(ax, az, bx, bz, y0, y1) {
    const w = { ax, az, bx, bz, y0, y1 }; this.walls.push(w);
    const H = this.WH;
    for (let gx = Math.floor((Math.min(ax, bx) - 1) / H); gx <= Math.floor((Math.max(ax, bx) + 1) / H); gx++)
      for (let gz = Math.floor((Math.min(az, bz) - 1) / H); gz <= Math.floor((Math.max(az, bz) + 1) / H); gz++) {
        const k = gx * 100003 + gz; let a = this.wallHash.get(k); if (!a) this.wallHash.set(k, a = []); a.push(w);
      }
  }
  // oriented box helper: local frame centred at (cx,cz) rotated by rot (radians, about +y)
  addBoxWalls(cx, cz, rot, hx, hz, y0, y1, openings = []) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const W = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const edges = [[[-hx, -hz], [hx, -hz]], [[hx, -hz], [hx, hz]], [[hx, hz], [-hx, hz]], [[-hx, hz], [-hx, -hz]]];
    edges.forEach((e, i) => {
      const ops = openings.filter(o => o.edge === i).sort((a, b) => a.t0 - b.t0);
      let t = 0;
      const seg = (t0, t1) => { if (t1 - t0 < 1e-3) return; const a = [e[0][0] + (e[1][0] - e[0][0]) * t0, e[0][1] + (e[1][1] - e[0][1]) * t0], b = [e[0][0] + (e[1][0] - e[0][0]) * t1, e[0][1] + (e[1][1] - e[0][1]) * t1]; const A = W(...a), B = W(...b); this.addWall(A[0], A[1], B[0], B[1], y0, y1); };
      for (const o of ops) { seg(t, o.t0); t = o.t1; }
      seg(t, 1);
    });
  }
  ground(x, z, y = 1e9, stepUp = 0.55) {
    let g = this.hf.height(x, z), src = 'terrain';
    const r = this.roads.query(x, z);
    if (r && r.y > g - 0.5) { g = Math.max(g, r.y); src = 'road'; }
    // walkable volumes: choose the highest surface not above y + stepUp
    let best = null, forced = null;
    for (const v of this.volumes) {
      if (x < v.minX || x > v.maxX || z < v.minZ || z > v.maxZ) continue;
      const h = v.fn(x, z); if (h == null) continue;
      if (h > y + stepUp) continue;
      if (v.force) { if (forced === null || h > forced) forced = h; }
      else if (best === null || h > best) best = h;
    }
    if (forced !== null) return { y: forced, src: 'interior' };
    if (best !== null && best > g) return { y: best, src: 'volume' };
    return { y: g, src };
  }
  collide(x, z, r, y = undefined, h = 1.7, vehicle = false) {
    let hit = false;
    // Road priority for vehicles: where an OSM carriageway and a footprint overlap (dataset misalignment,
    // typically MS ML footprints shifted ~2-5 m), the carriageway stays drivable.
    let onRoad = false;
    if (vehicle) { const q = this.roads.query(x, z); onRoad = !!(q && q.road && q.dist < q.road.w / 2 - 0.2); }
    const b = onRoad ? null : this.buildings.collide(x, z, r, y);
    if (b) { x = b[0]; z = b[1]; hit = true; }
    const a = this.wallHash.get(Math.floor(x / this.WH) * 100003 + Math.floor(z / this.WH));
    if (a) for (const w of a) {
      if (y !== undefined && (y + h < w.y0 || y > w.y1 - 0.3)) continue;
      const dx = w.bx - w.ax, dz = w.bz - w.az, L2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((x - w.ax) * dx + (z - w.az) * dz) / L2));
      const px = w.ax + t * dx, pz = w.az + t * dz, d = Math.hypot(x - px, z - pz);
      if (d < r) { const nx = (x - px) / (d || 1), nz = (z - pz) / (d || 1); x = px + nx * r; z = pz + nz * r; hit = true; }
    }
    return hit ? [x, z] : null;
  }
}
