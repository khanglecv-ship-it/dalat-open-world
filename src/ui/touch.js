// Touch controls for phones / tablets (20/12/2026). Only created when device.js TOUCH is on (?touch=1 on a PC to test).
// Left half: a floating joystick (move / steer; pushed to the rim = run). Right half: drag to look.
// Buttons press the same keys as the keyboard, so every game system keeps reading Input as before.
export class TouchControls {
  constructor(input) {
    this.input = input;
    const css = document.createElement('style');
    css.textContent = `
      #touch{position:fixed;inset:0;z-index:40;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
      #touch .zone{position:absolute;top:0;bottom:0;pointer-events:auto;touch-action:none}
      #touch .stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid #fff6;background:#0003;display:none}
      #touch .knob{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:#fffa}
      #touch .btns{position:absolute;right:10px;bottom:10px;display:grid;grid-template-columns:repeat(3,58px);gap:8px;pointer-events:none}
      #touch .top{position:absolute;right:10px;top:10px;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:70vw;pointer-events:none}
      #touch button{pointer-events:auto;touch-action:none;height:58px;border-radius:14px;border:1px solid #fff5;background:#0006;color:#fff;font:600 13px system-ui;padding:0}
      #touch .top button{height:38px;min-width:46px;padding:0 8px;font-size:12px;border-radius:10px}
      #touch button.on{background:#fff4}
      body.touch #help,body.touch #moodBtn{display:none}
      body.touch #loc{font-size:12px;max-width:52vw;left:10px;top:8px}body.touch #loc small{font-size:10px}
      body.touch #minimap{width:96px;height:96px;left:10px;right:auto;bottom:auto;top:calc(8px + 4.2em)}
    `;
    document.head.appendChild(css); document.body.classList.add('touch');
    const root = this.root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = `<div class="zone" data-z="move" style="left:0;width:45%"></div><div class="zone" data-z="look" style="left:45%;right:0"></div>
      <div class="stick"><div class="knob"></div></div>
      <div class="top">
        <button data-k="KeyF">Xe</button><button data-k="KeyV">Cam</button><button data-k="KeyY" data-t="fly">Bay</button>
        <button data-k="KeyT">Giờ</button><button data-k="KeyN">Đêm</button><button data-k="KeyJ">Mưa</button>
        <button data-k="KeyM">Map</button><button data-k="KeyO">Trời</button><button data-k="KeyG">Menu</button><button data-fs>⛶</button>
      </div>
      <div class="btns">
        <span></span><button data-k="ShiftLeft" data-hold>Chạy</button><button data-k="Space" data-hold>Nhảy</button>
        <span></span><span></span><button data-k="KeyC" data-hold data-t="down">Xuống</button>
      </div>`;
    document.body.appendChild(root);
    this.stick = root.querySelector('.stick'); this.knob = root.querySelector('.knob');
    this.flyBtn = root.querySelector('[data-t=fly]'); this.downBtn = root.querySelector('[data-t=down]');
    this.move = null; this.look = new Map();
    const zm = root.querySelector('[data-z=move]'), zl = root.querySelector('[data-z=look]');
    zm.addEventListener('pointerdown', e => { if (this.move) return; this.move = { id: e.pointerId, x: e.clientX, y: e.clientY }; zm.setPointerCapture(e.pointerId);
      this.stick.style.display = 'block'; this.stick.style.left = e.clientX + 'px'; this.stick.style.top = e.clientY + 'px'; this._knob(0, 0); });
    zm.addEventListener('pointermove', e => { const m = this.move; if (!m || m.id !== e.pointerId) return;
      let dx = (e.clientX - m.x) / 50, dy = (e.clientY - m.y) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      input.stick = { x: dx, y: dy, run: l > 1.15 }; this._knob(dx, dy); });
    const endMove = e => { if (!this.move || this.move.id !== e.pointerId) return; this.move = null; input.stick = null; this.stick.style.display = 'none'; };
    zm.addEventListener('pointerup', endMove); zm.addEventListener('pointercancel', endMove);
    zl.addEventListener('pointerdown', e => { this.look.set(e.pointerId, { x: e.clientX, y: e.clientY }); zl.setPointerCapture(e.pointerId); });
    zl.addEventListener('pointermove', e => { const p = this.look.get(e.pointerId); if (!p) return;
      input._dx += (e.clientX - p.x) * 1.6; input._dy += (e.clientY - p.y) * 1.6; p.x = e.clientX; p.y = e.clientY; });
    const endLook = e => this.look.delete(e.pointerId);
    zl.addEventListener('pointerup', endLook); zl.addEventListener('pointercancel', endLook);
    for (const b of root.querySelectorAll('button[data-k]')) {
      const k = b.dataset.k, hold = 'hold' in b.dataset;
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on');
        if (!input.keys.has(k)) input.pressedSet.add(k); input.keys.add(k); if (!hold) setTimeout(() => input.keys.delete(k), 80); });
      const up = () => { b.classList.remove('on'); if (hold) input.keys.delete(k); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
    root.querySelector('[data-fs]').addEventListener('click', () => {
      const d = document.documentElement; const p = d.requestFullscreen ? d.requestFullscreen() : d.webkitRequestFullscreen?.();
      Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => { });
    });
    root.addEventListener('contextmenu', e => e.preventDefault());
  }
  _knob(x, y) { this.knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; }
  update() {   // fly button state + the "down" button only while flying
    const f = !!this.input.fly; if (f !== this._f) { this._f = f; this.flyBtn.classList.toggle('on', f); this.downBtn.style.visibility = f ? 'visible' : 'hidden'; }
  }
}
