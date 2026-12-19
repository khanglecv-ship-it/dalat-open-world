import * as THREE from 'three';
import { STATE_DU } from './vegAtlas.js';

// Far-field impostor atlas, rendered once at runtime from the near models (side view, orthographic, unlit albedo)
// into a 1024x512 render target: 8 frames of 256x256. Nothing is downloaded.
//   0 pine A   1 pine B   2 small pine clump (3 trees)   3 large pine clump (6 trees)
//   4 cherry in bloom   5 cherry in leaf   6 cherry bare   7 garden broadleaf
// Frame sizes: single trees are in units of tree height (instance supplies h), clumps are in metres (instance scale k).

export const F = { PINE_A: 0, PINE_B: 1, CLUMP_S: 2, CLUMP_L: 3, CHERRY: 4, BROAD: 7 };
const CELL = 256, COLS = 4, W = 1024, H = 512;

// fw/fh: frame width/height, y0: frame bottom relative to the ground (same units). unit: 'h' (x tree height) or 'm'
const META = [
  { fw: 1.1, fh: 1.1, y0: -0.03, unit: 'h' },
  { fw: 1.1, fh: 1.1, y0: -0.03, unit: 'h' },
  { fw: 32, fh: 32, y0: -1.2, unit: 'm' },
  { fw: 44, fh: 44, y0: -1.5, unit: 'm' },
  { fw: 1.25, fh: 1.25, y0: -0.03, unit: 'h' },
  { fw: 1.25, fh: 1.25, y0: -0.03, unit: 'h' },
  { fw: 1.25, fh: 1.25, y0: -0.03, unit: 'h' },
  { fw: 1.2, fh: 1.2, y0: -0.03, unit: 'h' },
];
const CLUMP_S = [[-4, 1, 22, 0, 0.3], [3.5, -2, 26, 1, 2.1], [0.5, 4, 18, 0, 4.0]];
const CLUMP_L = [[-12, -3, 24, 0, 0.2], [-5.5, 4, 20, 1, 1.3], [0.5, -5, 28, 0, 2.6], [7, 2, 23, 1, 3.3], [13, -2, 19, 0, 4.4], [-1, 7, 16, 1, 5.5]];

export function farFrames() {
  return META.map((m, f) => {
    const col = f % COLS, row = (f / COLS) | 0, e = 1.5;
    return { ...m, y0n: m.y0 / m.fh, rect: [(col * CELL + e) / W, (row * CELL + e) / H, (CELL - 2 * e) / W, (CELL - 2 * e) / H] };
  });
}

export function makeFarTarget() {
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.UnsignedByteType, depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.magFilter = THREE.LinearFilter; rt.texture.anisotropy = 4;
  return rt;
}

function stateGeo(geo, st) {
  const g = geo.clone(), uv = g.attributes.uv.clone(), v = g.attributes.aVeg;
  for (let i = 0; i < uv.count; i++) if (v.getZ(i) > 0.5 && v.getZ(i) < 1.5) uv.setX(i, uv.getX(i) + st * STATE_DU);
  g.setAttribute('uv', uv); return g;
}

// geos: { pineA, pineB, cherry, broad } (unit-height model space, x/z divided by geometry.userData.K)
export function bakeImpostors(renderer, rt, atlasTex, geos) {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  // bark gets vertex colour only (the near shader adds the plate pattern; at impostor range it is sub-pixel)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400); cam.position.set(0, 0, 200);
  const cherryGeos = [0, 1, 2].map(st => stateGeo(geos.cherry, st));
  const add = (geo, x, z, h, rot) => { const K = geo.userData.K; const m = new THREE.Mesh(geo, mat); m.scale.set(K * h, h, K * h); m.position.set(x, 0, z); m.rotation.y = rot; scene.add(m); };
  const frames = farFrames();
  const prev = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha() };
  renderer.autoClear = false;
  rt.scissorTest = false; rt.viewport.set(0, 0, W, H); renderer.setRenderTarget(rt);
  renderer.setClearColor(new THREE.Color(0.07, 0.11, 0.05), 0); renderer.clear(true, true, false);
  for (let f = 0; f < frames.length; f++) {
    scene.clear();
    if (f === 0) add(geos.pineA, 0, 0, 1, 0.3);
    else if (f === 1) add(geos.pineB, 0, 0, 1, 1.9);
    else if (f === 2) for (const [x, z, h, v, r] of CLUMP_S) add(v ? geos.pineB : geos.pineA, x, z, h, r);
    else if (f === 3) for (const [x, z, h, v, r] of CLUMP_L) add(v ? geos.pineB : geos.pineA, x, z, h, r);
    else if (f <= 6) add(cherryGeos[f - 4], 0, 0, 1, 0.7);
    else add(geos.broad, 0, 0, 1, 0.4);
    const m = frames[f];
    cam.left = -m.fw / 2; cam.right = m.fw / 2; cam.bottom = m.y0; cam.top = m.y0 + m.fh; cam.updateProjectionMatrix();
    const x = (f % COLS) * CELL, y = ((f / COLS) | 0) * CELL;
    rt.viewport.set(x, y, CELL, CELL); rt.scissor.set(x, y, CELL, CELL); rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
  }
  rt.scissorTest = false; rt.viewport.set(0, 0, W, H);
  renderer.setRenderTarget(prev.rt); renderer.autoClear = prev.auto; renderer.setClearColor(prev.col, prev.a);
  scene.clear(); mat.dispose(); cherryGeos.forEach(g => g.dispose());
  return frames;
}
