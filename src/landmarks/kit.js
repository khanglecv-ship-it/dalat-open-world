import * as THREE from 'three';

// Small modelling kit for landmark/interior construction (boxes, extrusions, text signs, procedural
// textures). Everything is original geometry; signs carry plain text names only (no logos).
export function canvasTex(w, h, draw, repeat = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
export const R = rng;

export function textSign(text, { w = 4, h = 0.8, bg = '#111', fg = '#f4e9d0', font = 'bold', glow = 0, px = 512, family = '"Segoe UI", Arial' } = {}) {
  const tex = canvasTex(px, Math.round(px * h / w), (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } else g.clearRect(0, 0, W, H);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = H * 0.62; g.font = `${font} ${fs}px ${family}`;
    while (g.measureText(text).width > W * 0.92 && fs > 8) { fs -= 2; g.font = `${font} ${fs}px ${family}`; }
    g.fillText(text, W / 2, H / 2 + fs * 0.04);
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: !bg, roughness: 0.6, emissive: glow ? 0xffffff : 0x000000, emissiveMap: glow ? tex : null, emissiveIntensity: glow });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

export const TEX = {};
export function initTextures() {
  if (TEX.ready) return TEX;
  TEX.plaster = canvasTex(512, 512, (g, W, H) => { const r = rng(3); g.fillStyle = '#ddd6c6'; g.fillRect(0, 0, W, H); for (let i = 0; i < 9000; i++) { const v = 200 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},0.25)`; g.fillRect(r() * W, r() * H, 2 + r() * 6, 2 + r() * 6); } for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(90,80,60,0.15)'; g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += r() * 25; g.lineTo(x, y); } g.stroke(); } }, [1, 1]);
  TEX.darkWood = canvasTex(512, 512, (g, W, H) => { const r = rng(5); for (let y = 0; y < H; y++) { const v = 38 + 14 * Math.sin(y * 0.09 + Math.sin(y * 0.013) * 6) + r() * 8; g.fillStyle = `rgb(${v * 1.35 | 0},${v * 0.92 | 0},${v * 0.62 | 0})`; g.fillRect(0, y, W, 1); } for (let x = 0; x < W; x += 128) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, 0, 2, H); } }, [1, 1]);
  TEX.concrete = canvasTex(512, 512, (g, W, H) => { const r = rng(9); g.fillStyle = '#5a5a58'; g.fillRect(0, 0, W, H); for (let i = 0; i < 14000; i++) { const v = 70 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v - 3},0.3)`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); } }, [1, 1]);
  TEX.brick = canvasTex(512, 512, (g, W, H) => { const r = rng(11); g.fillStyle = '#3b3532'; g.fillRect(0, 0, W, H); for (let row = 0; row < 16; row++) for (let col = 0; col < 8; col++) { const x = col * 64 + (row % 2) * 32, y = row * 32, v = 60 + r() * 35; g.fillStyle = `rgb(${v * 1.15 | 0},${v * 0.85 | 0},${v * 0.75 | 0})`; g.fillRect(x + 2, y + 2, 60, 28); g.fillRect(x - 512 + 2, y + 2, 60, 28); } }, [1, 1]);
  TEX.tile = canvasTex(256, 256, (g, W, H) => { const r = rng(13); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 150 + r() * 40; g.fillStyle = `rgb(${v * 0.75 | 0},${v * 0.42 | 0},${v * 0.3 | 0})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } }, [1, 1]);
  TEX.terrazzo = canvasTex(512, 512, (g, W, H) => { const r = rng(17); g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, W, H); for (let i = 0; i < 5000; i++) { const v = r(); g.fillStyle = v < 0.3 ? '#7a6f63' : v < 0.6 ? '#e0dbd2' : v < 0.8 ? '#8c4a3a' : '#4f5a52'; g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(60,60,60,0.5)'; for (let k = 0; k <= 512; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, H); g.moveTo(0, k); g.lineTo(W, k); g.stroke(); } }, [1, 1]);
  TEX.ready = true; return TEX;
}

// Mesh builder that accumulates boxes into one geometry per material
export class Builder {
  constructor() { this.parts = new Map(); }
  _arr(mat) { let a = this.parts.get(mat); if (!a) this.parts.set(mat, a = []); return a; }
  box(mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, uvScale = 1) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (uvScale) { const uv = g.attributes.uv, pos = g.attributes.position, nrm = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)); const px = pos.getX(i) + x, py = pos.getY(i) + y, pz = pos.getZ(i) + z; if (ny > 0.5) uv.setXY(i, px / uvScale, pz / uvScale); else if (nx > 0.5) uv.setXY(i, pz / uvScale, py / uvScale); else uv.setXY(i, px / uvScale, py / uvScale); } }
    g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); this._arr(mat).push(g); return g;
  }
  geo(mat, g) { this._arr(mat).push(g); return g; }
  build(name, { cast = true, receive = true } = {}) {
    const grp = new THREE.Group(); grp.name = name;
    for (const [mat, list] of this.parts) {
      const merged = mergeList(list); const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = receive; grp.add(m);
    }
    return grp;
  }
}
function mergeList(list) {
  // minimal merge (position, normal, uv) for non-indexed/indexed BufferGeometries
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const c = g.attributes.position.count; P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) U.set(g.attributes.uv.array, ov * 2);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) I[oi + i] = a[i] + ov; oi += a.length; } else { for (let i = 0; i < c; i++) I[oi + i] = ov + i; oi += c; }
    ov += c; g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere(); return out;
}

// oriented-box frame helper: local (lx, ly, lz) -> world, given origin, yaw
export class Frame {
  constructor(x, y, z, yaw) { this.o = new THREE.Vector3(x, y, z); this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  p(lx, ly, lz) { return [this.o.x + lx * this.c + lz * this.s, this.o.y + ly, this.o.z - lx * this.s + lz * this.c]; }
  inv(x, z) { const dx = x - this.o.x, dz = z - this.o.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
}

export function obbOf(xs) {
  const n = xs.length / 2; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let dx = xs[j * 2] - xs[i * 2], dz = xs[j * 2 + 1] - xs[i * 2 + 1]; const l = Math.hypot(dx, dz); if (l < 0.5) continue; dx /= l; dz /= l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < n; k++) { const x = xs[k * 2], z = xs[k * 2 + 1], a = x * dx + z * dz, b = -x * dz + z * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, dx, dz, a0, a1, b0, b1, cx: ((a0 + a1) / 2) * dx - ((b0 + b1) / 2) * dz, cz: ((a0 + a1) / 2) * dz + ((b0 + b1) / 2) * dx, la: a1 - a0, lb: b1 - b0 };
  }
  return best;
}
