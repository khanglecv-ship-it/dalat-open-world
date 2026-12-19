// perf 19/12 — on-screen frame-time graph. Key U (or ?perf=1) toggles it. Reads only, changes nothing in the picture.
// Graph: the last 240 frames (ms, real time between frames, not the clamped sim dt); green line 8.3 ms = 120 fps,
// yellow 16.7 ms = 60 fps. Text: fps over the last second, 99th-percentile and worst frame of the last 4 s, draw calls
// and triangles of the whole last frame (lake reflection + shadow + main + post), shader programs, pre-warm queue.
export class PerfHud {
  constructor(renderer, warm) {
    this.r = renderer; this.warm = warm; this.ft = new Float32Array(240); this.i = 0; this.last = performance.now(); this.on = false;
    const c = this.cv = document.createElement('canvas'); c.width = 240; c.height = 96;
    c.style.cssText = 'position:fixed;right:10px;top:10px;z-index:50;background:rgba(0,0,0,.55);border-radius:6px;pointer-events:none;display:none';
    document.body.appendChild(c); this.g = c.getContext('2d');
    if (/[?&]perf=1/.test(location.search)) this.toggle();
  }
  toggle() {
    this.on = !this.on; this.cv.style.display = this.on ? 'block' : 'none';
    this.r.info.autoReset = !this.on; this.r.info.reset();   // while shown: count every render of the frame
  }
  update() {
    const now = performance.now(), dt = now - this.last; this.last = now;
    this.ft[this.i] = dt; this.i = (this.i + 1) % 240;
    if (!this.on) return;
    const inf = this.r.info, calls = inf.render.calls, tris = inf.render.triangles; inf.reset();
    if ((this.k = (this.k || 0) + 1) % 4) return;   // redraw every 4th frame
    const g = this.g, W = 240, H = 96, top = 66, sc = top / 50;   // 0-50 ms
    g.clearRect(0, 0, W, H);
    const ln = (ms, col) => { g.strokeStyle = col; g.beginPath(); g.moveTo(0, top - ms * sc); g.lineTo(W, top - ms * sc); g.stroke(); };
    ln(8.33, '#3c6'); ln(16.67, '#cb3');
    let n1 = 0, s1 = 0; const recent = [];
    for (let k = 0; k < 240; k++) {
      const v = this.ft[(this.i + k) % 240]; if (!v) continue;
      g.fillStyle = v > 33.4 ? '#f44' : v > 16.8 ? '#fb3' : v > 8.6 ? '#9d6' : '#6cf';
      const h = Math.min(top, v * sc); g.fillRect(k, top - h, 1, h);
      recent.push(v);
    }
    for (let k = 239; k >= 0 && s1 < 1000; k--) { const v = this.ft[(this.i + k) % 240]; if (!v) break; s1 += v; n1++; }
    const s = recent.sort((a, b) => a - b), p99 = s[Math.floor(s.length * 0.99)] || 0, mx = s[s.length - 1] || 0;
    g.fillStyle = '#fff'; g.font = '11px monospace';
    g.fillText(`${(1000 * n1 / (s1 || 1)).toFixed(0)} fps  p99 ${p99.toFixed(1)}  max ${mx.toFixed(0)} ms`, 4, top + 13);
    const wq = this.warm && this.warm.jobs ? this.warm.jobs.length : 0;
    g.fillText(`${calls} calls ${(tris / 1e6).toFixed(1)}M tri  ${inf.programs ? inf.programs.length : 0} sh${wq ? ' warm' + wq : ''}`, 4, top + 26);
  }
}
