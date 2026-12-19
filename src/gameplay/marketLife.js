import * as THREE from 'three';
import { animateHuman } from './avatar.js';
import { bikeTypes, pickBikeType, bikeColor, makePerson, personLevel, SHIRTS } from './traffic.js';

// Street life in front of Chợ Đà Lạt (Khu A, the concave front facing the roundabout): a dense row of parked scooters
// nose-in along the market's ground-floor platform, vendors and shoppers at the stall line, and people strolling the
// walkway between the parked row and the lawn bed. Generic people and scooters only (no signage, no brands).
//
// Evidence (references/):
//  - 19_youtube_vlogs 16:40 [MKT], Khu A from street level: "In front: solid mass of parked scooters, vendors, people".
//  - 19 tally: "Scooters are PARKED DENSELY nose-in on every sidewalk and plaza edge".
//  - 19 04:40 [MKT]: plaza with patterned paving and a raised lawn bed with a low granite kerb, people sitting on it.
//  - 19 09:20 [MKT]: market ground-floor shopfronts, vendors on low stools, goods in crates on the pavement.
//  - 13 §1.5: rows of bikes on sidewalks and in front of shops, ticket attendant at busy spots; on weekend evenings
//    (19:00-22:00) the Hòa Bình / NTMK zone is car-free and bikes pile up at its edges.
//  - 13 §3.2 + §C: peak crowd 19:00-22:00, lighter Mon-Thu; vendors about 1 per 6 m of market frontage.
//  - 15 §4.1: produce and flower sellers on the plaza between the market and the roundabout (historic, mornings).
// Geometry: FRONT is the edge of Khu A's raised ground-floor platform (cho_da_lat.json floor_y 1488.0), measured
// against the hero model's L0 mesh with downward rays every 2 m (Dec 2026 build); the forecourt in front of it is the
// terrain mesh (roads.meshY). clr = paved width from FRONT out to the lawn bed, measured on a top-down render. Scooters
// park where clr >= 2.5 m (0.35 m to the platform + a 1.9 m bike), people stroll the strip behind them where clr >= 3.3 m.
// v3 (Dec 15, market v3): FRONT moved to 2.5 m in front of the Khu A façade = the outer edge of the stall dressing
// (counters to 1.3 m, buckets / sacks / baskets to ~2.3 m; lm_market.py stall_bays), from the exported front_landing
// ramps of cho_da_lat.json; floor 1489.0. clr re-read on a top-down shot (screenshots/market/after/x_forecourt_topdown.jpg):
// the forecourt is now one paved plaza (slopes fix), no lawn bed in front of the market (inferred widths).
const FRONT = [   // [x, z, platform top y, clr], west -> east
  [-27, -47.63, 1489, 3.0], [-25, -48.2, 1489, 3.0], [-23, -48.66, 1489, 6.0], [-21, -49.1, 1489, 6.0], [-19, -49.49, 1489, 6.0], [-17, -49.82, 1489, 6.0], [-15, -50.02, 1489, 6.0], [-13, -50.23, 1489, 6.0], [-11, -50.34, 1489, 6.0], [-9, -50.44, 1489, 6.0], [-7, -50.47, 1489, 6.0], [-5, -50.47, 1489, 6.0], [-3, -50.44, 1489, 6.0], [-1, -50.31, 1489, 6.0], [1, -50.22, 1489, 4.5], [3, -50.17, 1489, 2.0], [5, -50.57, 1489, 2.0],
];
const CENTRE = { x: -11, z: -51 }, NEAR = 170, FAR = 230;
const GAPS = [[-15.6, -14.2], [-1.8, -0.4]];   // x ranges kept clear: walk-in gaps to the stalls

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// the front edge as an arc-length parametrised polyline: point, outward normal (away from the market), platform y
function edgeAt(s) {
  let acc = 0;
  for (let i = 0; i < FRONT.length - 1; i++) {
    const a = FRONT[i], b = FRONT[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= acc + L || i === FRONT.length - 2) {
      const t = Math.min(1, Math.max(0, (s - acc) / L)), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, nx: -dz, nz: dx, y: a[2] + (b[2] - a[2]) * t, clr: a[3] + (b[3] - a[3]) * t, tx: dx, tz: dz };
    }
    acc += L;
  }
}
const EDGE_LEN = FRONT.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - FRONT[i][0], b[1] - FRONT[i][1]), 0);
const WALK = [];   // arc-length range of the walkway behind the parked row (clr >= 3.3 m)
for (let s = 0; s <= EDGE_LEN; s += 0.25) if (edgeAt(s).clr >= 3.3) { WALK[0] ??= s; WALK[1] = s; }

export class MarketLife {
  constructor({ scene, roads, atmo, parked, group }) {
    this.scene = scene; this.roads = roads; this.atmo = atmo; this.parked = parked;
    this.group = new THREE.Group(); this.group.name = 'market_life'; group.add(this.group);
    this.people = []; this.bikesAdded = false; this.t = 0; this.last = performance.now(); this.active = false; this.hero = null;
  }
  _ground(x, z) { return this.roads.meshY ? this.roads.meshY(x, z) : this.roads.hf.height(x, z); }
  _platform(e) {   // people at the stall line stand on the hero model's platform when it is loaded, else on the ground
    if (this.hero === null) this.hero = !!this.scene.getObjectByName('hero:cho_da_lat');
    return this.hero ? e.y : this._ground(e.x, e.z);
  }
  // the parked row: deterministic, 0.78 m pitch, ~92 % of slots filled, two walk-in gaps
  _bikes() {
    const types = bikeTypes(); if (!types.length || !this.parked.ready()) return false;
    const rr = rng(0xC40DA1A7), list = [];
    for (let s = 0.4; s < EDGE_LEN - 0.4; s += 0.78 + (rr() - 0.5) * 0.06) {
      const e = edgeAt(s);
      if (e.clr < 2.5 || GAPS.some(([a, b]) => e.x > a && e.x < b) || rr() > 0.92) continue;
      const type = pickBikeType(rr), ti = types.indexOf(type); if (ti < 0) continue;
      const off = 0.35 + this.parked.front(ti) + rr() * 0.12, x = e.x + e.nx * off, z = e.z + e.nz * off;
      list.push({ x, y: this._ground(x, z), z, yaw: Math.atan2(e.nx, e.nz) + (rr() - 0.5) * 0.14, lean: rr() < 0.55 ? 0.08 + rr() * 0.05 : 0, t: ti, c: new THREE.Color(bikeColor(type, rr)) });
    }
    this.parked.add('market:khuA_front', list);
    this.count = list.length;
    return true;
  }
  // how many people the hour calls for (13 §3.2: peak 19-22 h; the market itself trades from early morning)
  _targets() {
    const h = this.atmo ? this.atmo.hour : 15;
    const f = h >= 17 && h < 22 ? 1 : h >= 7 && h < 17 ? 0.6 : h >= 22 && h < 23 ? 0.5 : h >= 6 && h < 7 ? 0.3 : 0;
    return { vendor: h >= 6 && h < 23 ? 6 : 0, shopper: Math.round(7 * f), stroller: Math.round(11 * f) };
  }
  _spawn(role, rr) {
    const jacket = Math.random() < 0.7 ? SHIRTS[(Math.random() * SHIRTS.length) | 0] : null;   // 13 §C: most visitors in jackets
    const p = makePerson('ped', jacket, { shirt: SHIRTS[(Math.random() * SHIRTS.length) | 0], hat: Math.random() < 0.3 }, 0xc89a78);
    const m = new THREE.Group(); m.add(p.rig, p.proxy); if (p.mid) m.add(p.mid); this.group.add(m);
    const a = { m, p, role, v: 0, s: 0, dir: 1, lat: 0 };
    if (role === 'vendor') {   // at the stall line under the canopy, facing out, roughly every 6 m (13 §C)
      const k = this.people.filter(q => q.role === 'vendor').length;
      a.s = Math.min(EDGE_LEN - 1, 2.5 + k * (EDGE_LEN - 4) / 6 + Math.random() * 1.5); a.lat = -1.4 - Math.random() * 0.5; a.face = 1;
    } else if (role === 'shopper') {   // on the platform in front of a stall, facing it
      a.s = 1 + Math.random() * (EDGE_LEN - 2); a.lat = -0.5 - Math.random() * 0.35; a.face = -1;
    } else {                            // walkway between the parked row and the lawn bed, back and forth
      a.s = WALK[0] + Math.random() * (WALK[1] - WALK[0]); a.f = 0.15 + Math.random() * 0.7; a.v = 0.7 + Math.random() * 0.5; a.dir = Math.random() < 0.5 ? 1 : -1;
    }
    this._place(a, 0);
    this.people.push(a);
  }
  _place(a, dt) {
    if (a.role === 'stroller') {
      a.s += a.v * a.dir * dt;
      if (a.s < WALK[0] || a.s > WALK[1]) { a.dir = -a.dir; a.s = Math.min(WALK[1], Math.max(WALK[0], a.s)); }
    }
    const e = edgeAt(a.s);
    if (a.role === 'stroller') a.lat = 2.45 + a.f * (e.clr - 2.85);   // behind the bike tails, clear of the lawn kerb
    const x = e.x + e.nx * a.lat, z = e.z + e.nz * a.lat;
    const y = a.lat < 0 ? this._platform(e) : this._ground(x, z);
    a.m.position.set(x, y, z);
    if (a.role === 'stroller') a.m.rotation.y = Math.atan2(-e.tx * a.dir, -e.tz * a.dir);
    else a.m.rotation.y = a.face > 0 ? Math.atan2(-e.nx, -e.nz) : Math.atan2(e.nx, e.nz);
  }
  _drop(a) { this.group.remove(a.m); a.m.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); }); }
  update(cam) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const d0 = Math.hypot(cam.x - CENTRE.x, cam.z - CENTRE.z);
    if (!this.bikesAdded && d0 < FAR + 150) this.bikesAdded = this._bikes();
    if (d0 > FAR) { if (this.people.length) { this.people.forEach(a => this._drop(a)); this.people = []; } this.active = false; return; }
    if (d0 > NEAR && !this.active) return;
    this.active = true;
    this.t -= dt;
    if (this.t <= 0) {   // match the head count to the hour: one person per frame while filling (spreads the clone cost;
      this.t = 0.5;      // the crowd fills from NEAR = 170 m, where people are still far proxies), then one change per 0.5 s
      const want = this._targets();
      for (const role of ['vendor', 'shopper', 'stroller']) {
        const have = this.people.filter(a => a.role === role);
        if (have.length < want[role]) { this._spawn(role); this.t = 0; break; }
        if (have.length > want[role]) { const a = have[0]; this._drop(a); this.people.splice(this.people.indexOf(a), 1); break; }
      }
    }
    for (const a of this.people) {
      this._place(a, dt);
      const d = Math.hypot(a.m.position.x - cam.x, a.m.position.y - cam.y, a.m.position.z - cam.z);
      personLevel(a.p, d);
      if (a.p.lvl < 2) animateHuman(a.p.lvl === 0 ? a.p.rig : a.p.mid, a.role === 'stroller' ? a.v : 0, dt);
    }
  }
}
