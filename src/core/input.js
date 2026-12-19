// Keyboard + mouse. Pointer lock when allowed, drag-to-look fallback otherwise.
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pressedSet = new Set(); this.lookDX = 0; this.lookDY = 0; this.fly = false;
    this._dx = 0; this._dy = 0; this.dragging = false; this.locked = false; this.enabled = true;
    addEventListener('keydown', e => { if (!this.enabled) return; if (!this.keys.has(e.code)) this.pressedSet.add(e.code); this.keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;   // touch: src/ui/touch.js (joystick + look zone)
      this.dragging = true; try { canvas.setPointerCapture(e.pointerId); } catch { }
      if (!this.locked && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch { } }
    });
    addEventListener('pointerup', () => { this.dragging = false; });
    addEventListener('pointermove', e => { if (this.locked || this.dragging) { this._dx += e.movementX; this._dy += e.movementY; } });
    // mouse wheel: flight speed multiplier while flying (x1.25 per notch, 0.2x .. 12x)
    this.flySpeed = 1;
    canvas.addEventListener('wheel', e => { if (!this.fly) return; e.preventDefault(); this.flySpeed = Math.min(12, Math.max(0.2, this.flySpeed * (e.deltaY < 0 ? 1.25 : 0.8))); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
  }
  down(c) { return this.keys.has(c) || (c === 'ShiftLeft' && !!this.stick && this.stick.run); }   // stick = touch joystick (touch.js)
  pressed(c) { return this.pressedSet.has(c); }
  axis(n) {
    const v = this._axisKeys(n), s = this.stick;
    if (!s) return v;
    const a = n === 'fwd' ? -s.y : (n === 'side' || n === 'steer') ? s.x : 0;
    return Math.max(-1, Math.min(1, v + (Math.abs(a) < 0.15 ? 0 : a)));
  }
  _axisKeys(n) {
    const k = this.keys;
    if (n === 'fwd') return (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (n === 'side') return (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    if (n === 'turn') return (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    if (n === 'steer') return (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    return 0;
  }
  frame() { this.lookDX = this._dx; this.lookDY = this._dy; this._dx = this._dy = 0; }
  endFrame() { this.pressedSet.clear(); }
}
