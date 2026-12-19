import { gameToLL } from '../geography/projection.js';

// HUD: location readout (nearest named road, landmark, lat/lon, elevation), minimap, big map with travel,
// landmark menu.
const COL = { motorway: '#e9a', trunk: '#f6b26b', primary: '#f6d36b', secondary: '#e8e08a', tertiary: '#ddd', residential: '#aaa', unclassified: '#aaa', living_street: '#999', service: '#777', track: '#86603d', footway: '#6a6', path: '#6a6', steps: '#6a6', pedestrian: '#bbb' };
export class HUD {
  constructor({ hf, roads, landmarks, player, atmo }) {
    this.hf = hf; this.roads = roads; this.landmarks = landmarks; this.player = player; this.atmo = atmo;
    this.loc = document.getElementById('loc'); this.fpsEl = document.getElementById('fps'); this.speed = document.getElementById('speed');
    this.prompt = document.getElementById('prompt');
    this.mm = document.getElementById('minimap').getContext('2d');
    this.menu = document.getElementById('menu'); this.big = document.getElementById('bigmap'); this.bigc = document.getElementById('bigmapc');
    this.t = 0; this.water = null;
  }
  focus(state) { return state.car ? state.car.pos : this.player.pos; }
  update(dt, state, fps) {
    this.t += dt;
    const p = this.focus(state);
    if (this.t > 0.25) {
      this.t = 0;
      const r = this.roads.query(p.x, p.z, 25);
      const [lat, lon] = gameToLL(p.x, p.z);
      const near = this.landmarks.nearest(p.x, p.z);
      const hh = Math.floor(this.atmo.hour), mm = Math.floor((this.atmo.hour % 1) * 60);
      this.loc.innerHTML = `${r && r.road.n ? '<b>' + r.road.n + '</b>' : '<b>Đà Lạt</b>'}${near && near.d < 400 ? ' · ' + near.lm.name : ''}<br><small>${lat.toFixed(5)}°N ${lon.toFixed(5)}°E · ${p.y.toFixed(0)} m · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${this.atmo.sunsetLabel || this.atmo.weatherName}</small>`;
      this.fpsEl.textContent = `${fps.toFixed(0)} fps`;
      this.drawMini(p, state);
      // prompts
      let msg = '';
      if (state.car) msg = '';
      else { const lm = this.landmarks.promptAt(p); if (lm) msg = lm; }
      this.prompt.style.display = msg ? 'block' : 'none'; this.prompt.textContent = msg;
    }
    if (state.car) this.speed.textContent = `${Math.abs(state.car.speed * 3.6).toFixed(0)} km/h`;
    else if (this.player.input && this.player.input.fly) {
      const pl = this.player, agl = pl.pos.y - this.hf.height(pl.pos.x, pl.pos.z), v = pl.vel.length() * 3.6;
      this.speed.innerHTML = `✈ FLYING · ${agl.toFixed(0)} m above ground · ${v.toFixed(0)} km/h · speed ×${(pl.input.flySpeed || 1).toFixed(1)}<br><small>W/S along view · Space/E up · C/Q down · Shift fast · wheel speed · Y land</small>`;
    } else this.speed.textContent = '';
  }
  drawMini(p, state) {
    const g = this.mm, S = 220, sc = 0.35; // px per m
    g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, 7); g.clip();
    g.fillStyle = '#18201c'; g.fillRect(0, 0, S, S);
    const yaw = state.car ? state.car.heading : this.player.yaw;
    g.translate(S / 2, S / 2); g.rotate(yaw); g.scale(sc, sc); g.translate(-p.x, -p.z);
    if (this.water) { g.fillStyle = '#2b4a5a'; for (const m of this.water.lakes) { const pos = m.geometry.attributes.position.array, idx = m.geometry.index.array; const bb = m.geometry.boundingBox; if (bb.max.x < p.x - 400 || bb.min.x > p.x + 400 || bb.max.z < p.z - 400 || bb.min.z > p.z + 400) continue; g.beginPath(); for (let i = 0; i < idx.length; i += 3) { g.moveTo(pos[idx[i] * 3], pos[idx[i] * 3 + 2]); g.lineTo(pos[idx[i + 1] * 3], pos[idx[i + 1] * 3 + 2]); g.lineTo(pos[idx[i + 2] * 3], pos[idx[i + 2] * 3 + 2]); } g.fill(); } }
    for (const r of this.roads.list) {
      const q = r.p; if (Math.abs(q[0] - p.x) > 1500 && Math.abs(q[q.length - 3] - p.x) > 1500) continue;
      g.strokeStyle = COL[r.c] || '#888'; g.lineWidth = Math.max(r.w, 3); g.beginPath();
      for (let i = 0; i < q.length; i += 3) i ? g.lineTo(q[i], q[i + 2]) : g.moveTo(q[i], q[i + 2]); g.stroke();
    }
    for (const lm of this.landmarks.list) { g.fillStyle = lm.verified === false ? '#f80' : '#fd5'; g.beginPath(); g.arc(lm.x, lm.z, 9, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(S / 2, S / 2 - 8); g.lineTo(S / 2 - 5, S / 2 + 6); g.lineTo(S / 2 + 5, S / 2 + 6); g.fill();
    g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.save(); g.translate(S / 2, S / 2); g.rotate(yaw); g.fillText('N', -4, -S / 2 + 16); g.restore();
  }
  toggleMenu(qa) {
    if (!this.menu.hidden) { this.menu.hidden = true; return; }
    this.menu.innerHTML = '<h3>LANDMARKS · TRAVEL</h3>';
    // Owner focus areas first (Khu Hòa Bình, Chợ, TCĐ/On The Rocks, Apex); the rest keep their registry order.
    const FOCUS = ['hoa_binh', 'rap_hoa_binh', 'dalat_market', 'cho_da_lat', 'truong_cong_dinh', 'on_the_rocks', 'apex_dang_thai_than'];
    const rank = (lm) => { const i = FOCUS.indexOf(lm.id); return i < 0 ? FOCUS.length : i; };
    const ordered = this.landmarks.list.map((lm, k) => ({ lm, k })).sort((a, b) => rank(a.lm) - rank(b.lm) || a.k - b.k).map(e => e.lm);
    for (const lm of ordered) {
      const b = document.createElement('button');
      b.innerHTML = `${lm.name}<span class="tag">${lm.verified === false ? 'PROVISIONAL position' : lm.source || ''}</span>`;
      b.onclick = () => { qa.goto(lm.id); this.menu.hidden = true; };
      this.menu.appendChild(b);
    }
    this.menu.hidden = false;
  }
  toggleMap(qa) {
    this.big.hidden = !this.big.hidden; if (this.big.hidden) return;
    const c = this.bigc; c.width = c.clientWidth; c.height = c.clientHeight;
    const g = c.getContext('2d'), hf = this.hf;
    const sc = Math.min(c.width / (hf.x1 - hf.x0), c.height / (hf.z1 - hf.z0));
    const ox = (c.width - (hf.x1 - hf.x0) * sc) / 2, oz = (c.height - (hf.z1 - hf.z0) * sc) / 2;
    const tx = (x) => ox + (x - hf.x0) * sc, tz = (z) => oz + (z - hf.z0) * sc;
    // hillshade
    const img = g.createImageData(c.width, c.height);
    for (let y = 0; y < c.height; y += 1) for (let x = 0; x < c.width; x += 1) {
      const wx = hf.x0 + (x - ox) / sc, wz = hf.z0 + (y - oz) / sc; if (!hf.inside(wx, wz)) continue;
      const h = hf.height(wx, wz), hx = hf.height(wx + 15, wz) - h, hz = hf.height(wx, wz + 15) - h;
      const sh = Math.max(0, Math.min(1, 0.6 - hx * 0.03 + hz * 0.02)), cov = hf.coverAt(wx, wz);
      const base = cov === 10 ? [40, 62, 40] : cov === 50 ? [90, 86, 80] : cov === 80 ? [40, 70, 90] : [74, 80, 56];
      const k = (y * c.width + x) * 4; img.data[k] = base[0] * (0.5 + sh); img.data[k + 1] = base[1] * (0.5 + sh); img.data[k + 2] = base[2] * (0.5 + sh); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (const r of this.roads.list) { if (r.rank < 2) continue; g.strokeStyle = COL[r.c] || '#888'; g.lineWidth = r.rank >= 5 ? 1.6 : 0.7; g.beginPath(); const q = r.p; for (let i = 0; i < q.length; i += 3) i ? g.lineTo(tx(q[i]), tz(q[i + 2])) : g.moveTo(tx(q[i]), tz(q[i + 2])); g.stroke(); }
    g.font = '12px sans-serif';
    for (const lm of this.landmarks.list) { g.fillStyle = lm.verified === false ? '#f80' : '#fd5'; g.beginPath(); g.arc(tx(lm.x), tz(lm.z), 4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(lm.name, tx(lm.x) + 6, tz(lm.z) + 4); }
    c.onclick = (e) => { const r = c.getBoundingClientRect(); const wx = hf.x0 + (e.clientX - r.left - ox) / sc, wz = hf.z0 + (e.clientY - r.top - oz) / sc; qa.teleport(wx, wz); this.big.hidden = true; };
  }
}
