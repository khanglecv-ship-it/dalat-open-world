// 2026-12-19 owner: "cho tôi bộ tool để chọn từng mood màu hoàng hôn" + "các kiểu thời tiết và thời gian cũng pack thành
// bộ tool cho tiện và cả mưa nữa". One panel (key O, or the ☀ button): sunset moods, preset looks, time slider + presets,
// weather, rain amount. It only calls the existing Atmosphere API (setTod / clearSunset / setWeather / hour / target).
import { WEATHER } from '../rendering/atmosphere.js';
import { SUNSET, SUNSET_ORDER, TOD } from '../rendering/look.js';

const WX_LABEL = { clear: 'Nắng trong', blue: 'Trời xanh', cloudy: 'Nhiều mây', mist: 'Sương mù', rain: 'Mưa', storm: 'Giông', afterrain: 'Sau mưa' };
const TOD_LABEL = { golden: 'Giờ vàng', bluehour: 'Giờ xanh', night: 'Đêm' };
const TIMES = [['Bình minh', 6.15], ['Sáng', 8.5], ['Trưa', 12], ['Chiều', 16.2], ['Giờ vàng', 17.15], ['Giờ xanh', 17.95], ['Đêm', 21]];
const fmt = (h) => { const m = Math.round(((h % 24) + 24) % 24 * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

export class MoodPanel {
  constructor(atmo) {
    this.atmo = atmo; this.rain = 0;
    const css = document.createElement('style');
    css.textContent = `
      #moodBtn{position:fixed;right:14px;top:40px;z-index:40;font:600 13px system-ui;padding:6px 10px;border-radius:8px;border:1px solid #fff3;background:#151820cc;color:#fff;cursor:pointer}
      #moodPanel{position:fixed;right:14px;top:76px;z-index:40;width:300px;max-height:calc(100vh - 100px);overflow:auto;padding:12px 12px 6px;border-radius:12px;
        background:#12151cdd;border:1px solid #ffffff22;color:#e8e8ee;font:12px system-ui;backdrop-filter:blur(6px);display:none}
      #moodPanel h4{margin:10px 0 6px;font:600 11px system-ui;letter-spacing:.06em;text-transform:uppercase;color:#aab}
      #moodPanel .row{display:flex;flex-wrap:wrap;gap:6px}
      #moodPanel button{font:12px system-ui;color:#fff;background:#262a36;border:1px solid #ffffff1f;border-radius:7px;padding:5px 8px;cursor:pointer}
      #moodPanel button:hover{border-color:#fff7} #moodPanel button.on{border-color:#ffcf7a;box-shadow:0 0 0 1px #ffcf7a inset}
      #moodPanel .sw{display:flex;flex-direction:column;align-items:stretch;width:88px;padding:0;overflow:hidden}
      #moodPanel .sw i{display:block;height:34px} #moodPanel .sw span{padding:4px 6px;text-align:left}
      #moodPanel input[type=range]{width:100%} #moodPanel .val{float:right;color:#ffcf7a;font-weight:600}
      #moodPanel .x{float:right;background:none;border:none;font-size:16px;padding:0 4px}`;
    document.head.appendChild(css);
    this.btn = Object.assign(document.createElement('button'), { id: 'moodBtn', textContent: '☀ Thời tiết · Giờ (O)' });
    this.el = Object.assign(document.createElement('div'), { id: 'moodPanel' });
    document.body.append(this.btn, this.el);
    for (const n of [this.btn, this.el]) for (const ev of ['pointerdown', 'mousedown', 'wheel', 'keydown', 'click']) n.addEventListener(ev, (e) => e.stopPropagation());
    this.btn.addEventListener('click', () => this.toggle());
    this.build(); this.sync();
  }
  toggle(v) { this.open = v ?? !this.open; this.el.style.display = this.open ? 'block' : 'none'; if (this.open) this.sync(); }
  build() {
    const A = this.atmo, h = [];
    h.push(`<button class="x" data-close>×</button><b>Thời tiết · Giờ · Hoàng hôn</b>`);
    h.push(`<h4>Hoàng hôn Đà Lạt (ảnh thật)</h4><div class="row">`);
    for (const k of SUNSET_ORDER) { const S = SUNSET[k];
      h.push(`<button class="sw" data-ss="${k}"><i style="background:linear-gradient(to top,${S.sky[0]},${S.sky[1]} 25%,${S.sky[3]} 60%,${S.sky[5]})"></i><span>${S.label.replace('Hoàng hôn ', '')}</span></button>`); }
    h.push(`<button data-ss="">Tắt</button></div>`);
    const extra = Object.keys(TOD).filter(k => !k.startsWith('hh_'));
    if (extra.length) { h.push(`<h4>Mood có sẵn</h4><div class="row">`); for (const k of extra) h.push(`<button data-tod="${k}">${TOD_LABEL[k] || k}</button>`); h.push(`</div>`); }
    h.push(`<h4>Giờ <span class="val" data-hv></span></h4><input type="range" min="0" max="24" step="0.05" data-hour><div class="row" style="margin-top:6px">`);
    for (const [n, v] of TIMES) h.push(`<button data-t="${v}">${n}</button>`);
    h.push(`</div><h4>Thời tiết</h4><div class="row">`);
    for (const k of Object.keys(WEATHER)) h.push(`<button data-wx="${k}">${WX_LABEL[k] || k}</button>`);
    h.push(`</div><h4>Mưa <span class="val" data-rv></span></h4><input type="range" min="0" max="100" step="1" data-rain>`);
    h.push(`<div style="margin:8px 0 4px;color:#99a">Phím: O bảng này · H đổi hoàng hôn · T +1.5 giờ · R thời tiết · J mưa</div>`);
    this.el.innerHTML = h.join('');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('close' in d) return this.toggle(false);
      if ('ss' in d) { if (d.ss) A.setTod('hh_' + d.ss); else A.clearSunset(); }
      else if ('tod' in d) { A.clearSunset(); A.setTod(d.tod); }
      else if ('t' in d) { A.clearSunset(); A.hour = +d.t; A.envTimer = 99; }
      else if ('wx' in d) { if (d.wx === 'rain' || d.wx === 'storm') A.clearSunset(); A.setWeather(d.wx, true); this.rain = A.w.rain; }
      this.sync();
    });
    this.el.querySelector('[data-hour]').addEventListener('input', (e) => { A.clearSunset(); A.hour = +e.target.value; A.envTimer = 99; this.sync(); });
    this.el.querySelector('[data-rain]').addEventListener('input', (e) => this.setRain(+e.target.value / 100));
  }
  // rain amount 0..1: blends clear -> rain -> storm (cloud, fog, wet road, sun dimming follow it); 0 = clear
  setRain(v) {
    const A = this.atmo; this.rain = v;
    if (v <= 0.001) { A.setWeather('clear'); this.sync(); return; }
    if (v > 0.15) A.clearSunset();
    const R = WEATHER.rain, S = WEATHER.storm, C = WEATHER.clear, t = Math.min(1, v / 0.45), u = Math.max(0, (v - 0.45) / 0.55);
    const mix = (k) => u > 0 ? R[k] + (S[k] - R[k]) * u : C[k] + (R[k] - C[k]) * t;
    const w = {}; for (const k of Object.keys(R)) w[k] = mix(k); w.rain = v;
    A.weatherName = v < 0.45 ? 'rain' : v < 0.8 ? 'rain' : 'storm'; A.target = w;
    this.sync();
  }
  sync() {
    const A = this.atmo, q = (s) => this.el.querySelectorAll(s);
    q('[data-ss]').forEach(b => b.classList.toggle('on', (b.dataset.ss || null) === (A.sunset || null)));
    q('[data-tod]').forEach(b => b.classList.toggle('on', !A.sunset && A.tod === b.dataset.tod));
    q('[data-wx]').forEach(b => b.classList.toggle('on', A.weatherName === b.dataset.wx));
    const hr = this.el.querySelector('[data-hour]'); if (document.activeElement !== hr) hr.value = A.hour;
    this.el.querySelector('[data-hv]').textContent = fmt(A.hour);
    const rr = this.el.querySelector('[data-rain]'), rv = A.target?.rain ?? A.w.rain ?? 0; if (document.activeElement !== rr) rr.value = Math.round(rv * 100);
    this.el.querySelector('[data-rv]').textContent = Math.round(rv * 100) + '%';
  }
  update() { if (this.open && (this._t = (this._t || 0) + 1) % 15 === 0) this.sync(); }   // keeps the clock / keys in step
}
