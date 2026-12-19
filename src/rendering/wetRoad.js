import * as THREE from 'three';
import { archWet } from '../buildings/archWet.js';   // tcd-stageC's terrace hook (no side effects; hookArch() is opt-in)

// wet-D1 (2026-12-15): "after rain" wet road, stage D1 of references/32_tcd_realism/AGREED_LOOK_PLAN.md, scope per
// GATE_AB_DECISION.md (D1 only: roughness variation, wetness mask, puddle mask, env reflection, dry->wet response; NO
// reflection strips / sign reflections, NO SSR, no extra lights; never a mirror road).
//
// Zone: Trương Công Định, Tăng Bạt Hổ, Khu Hòa Bình (loop + flush square) and the Chợ Đà Lạt roads. A 1 m/texel RGBA8
// mask is rasterised once from those roads' drawn centrelines:
//   R = zone weight (1 on the corridor = carriageway + sidewalk, ~10 m soft falloff so a wet street fades out along a
//       side road instead of ending in a line), G = how open the space is (0 street canyon, ~0.5 loop/market, 1 square),
//   B,A = street orientation (cos 2θ, sin 2θ) of the nearest zone road, used for the reflection occlusion below.
// Shading (roads.js makeRoadMaterial(env, wet) adds the hooks; outside the mask the dry code path is unchanged):
//   * wetness: wheel tracks wetter, crown and kerb tops drier, gutter band wet, low-frequency drying pattern;
//   * puddles: depressions (low-frequency field) + gutters + ruts, mostly where the road is flat, ragged edges;
//   * response: albedo darker when wet (asphalt x0.5, tiles x0.64), roughness 0.9 -> ~0.38 film / 0.08 puddle;
//   * normals: aggregate micro-relief under the film (breaks the reflection up), faint wind ripple + rare drip rings on
//     puddles (stronger only while it rains);
//   * env reflection: only the PMREM sky (scene.environment, graded dome at blue hour). The env has no buildings, so the
//     reflected direction is tested against a street canyon (facades ~10 m high, ~7.5 m from the axis; wider where G
//     says the space is open). Blocked directions keep uCanyonK of the sky: along the street the sky/afterglow shows
//     in the wet asphalt (blurred) and in puddles (sharper); across the street it does not.
// Wetness level: tied to the weather (atmosphere w.wet, uniform uWet): level = clamp(uWet * gain, 0, 1), gain 6 ->
//   afterrain (wet 0.15) = 0.9, cloudy (0.05) = 0.3 damp, mist 0.2+ / rain = 1. Rain (uWet > 0.5) adds drip rings.
//   look.js / atmosphere.js are not edited (owned by look-AB2): the "raise afterrain.wet" happens here via the gain.
// Flags: ?wet=0 -> nothing of this is built, roads.js uses the old material exactly (same code path as before).
//        ?wetlvl=0..1 forces the level, ?wetgain=6 changes the gain. Runtime A/B: QA.roads.wet.set(false|true).
// Arch hook (TCĐ terraces are arch.js, owned by another agent): wet.patchPavement(material) adds the same zone mask
//   wetness/puddles to any MeshStandardMaterial (see the report WET_D1_REPORT.md).

const URLP = new URLSearchParams(location.search);
export const WET_ON = URLP.get('wet') === '1'; // opt-in until reviewed (paused 2026-12-15); was: !== '0'

// zone roads: OSM ids -> canyon openness G (0 narrow street with 2-3 storey fronts, 1 open square)
export const WET_ZONE = {
  99661165: 0.0, 1073349601: 0.0,                         // Trương Công Định
  99660934: 0.0, 99661293: 0.0, 407703283: 0.0,           // Tăng Bạt Hổ (+ TCĐ/TBH link)
  99661196: 0.5, 99661224: 0.5, 308440895: 0.55, 407703277: 0.6, 1215271180: 0.5, 1226367530: 0.5,   // Khu Hòa Bình
  125314010: 0.45, 125314011: 0.4, 407703267: 0.4, 308446690: 0.35, 407705339: 0.2, 1229018070: 0.35, // Chợ Đà Lạt roads
};
const BOX = { x0: -310, z0: -300, x1: 130, z1: 20, res: 1.0 };   // mask extent (world x, z), metres per texel
const FALL = 10.0;                                                // soft edge of the zone (m)

export class WetRoad {
  constructor(roads, env, opts = {}) {
    this.roads = roads; this.env = env; this.on = true;
    const gain = parseFloat(URLP.get('wetgain')), lvl = parseFloat(URLP.get('wetlvl'));
    this.uniforms = {
      uWetMask: { value: null }, uWetBox: { value: new THREE.Vector4() },
      uWetGain: { value: Number.isFinite(gain) ? gain : 6.0 }, uWetLvl: { value: Number.isFinite(lvl) ? lvl : -1 },
      // tune c: canyon proxy brighter (pastel stucco ~0.5 albedo, 20 % sky leak) — the 0.40 / 12 % proxy made every
      // across-street reflection nearly black
      uCanyonK: { value: 0.2 }, uFacadeAlb: { value: new THREE.Color(0.52, 0.47, 0.41) }, uWetOn: { value: 1 },
      uTime: env.uTime || { value: 0 }, uWet: env.uWet,
    };
    this.stats = {};
    const t0 = performance.now();
    this._mask(opts.square || null);
    this.stats.maskMs = +(performance.now() - t0).toFixed(1);
    // TCĐ / TBH terraces (arch.js, via tcd-stageC's archWet registry; nothing in arch files is edited). ?wetarch=0 skips.
    this.archOn = URLP.get('wetarch') !== '0';
    if (this.archOn) this.hookArch(true);
  }
  // ---------------------------------------------------------------- zone mask
  _mask(square) {
    const B = BOX, W = Math.round((B.x1 - B.x0) / B.res), H = Math.round((B.z1 - B.z0) / B.res);
    const R = new Float32Array(W * H), G = new Float32Array(W * H), C = new Float32Array(W * H), S = new Float32Array(W * H), D = new Float32Array(W * H).fill(1e9);
    const roads = this.roads.list.filter(r => WET_ZONE[r.id] !== undefined);
    this.stats.roads = roads.length;
    let ext = [1e9, 1e9, -1e9, -1e9];
    for (const r of roads) {
      const p = r.p, n = r.n3, hw = r.w / 2, g = WET_ZONE[r.id];
      const side = r.hasSide || this.roads._inHero(p[0], p[2]) || this.roads._inHero(p[n * 3 - 3], p[n * 3 - 1]) ? (r.rank >= 5 ? 2.6 : 2.2) : 0.6;
      const core = hw + side + 0.6, reach = core + FALL;
      for (let i = 0; i < n - 1; i++) {
        const ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
        if (L2 < 1e-6) continue;
        const L = Math.sqrt(L2), c2 = (dx * dx - dz * dz) / L2, s2 = 2 * dx * dz / L2;   // orientation (cos 2θ, sin 2θ)
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - B.x0) / B.res)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach - B.x0) / B.res));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - B.z0) / B.res)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + reach - B.z0) / B.res));
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
          const x = B.x0 + (k + 0.5) * B.res, z = B.z0 + (j + 0.5) * B.res;
          const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
          const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
          if (d > reach) continue;
          const q = j * W + k, v = 1 - smooth(core, reach, d);
          if (v > R[q]) R[q] = v;
          if (d - core < D[q]) { D[q] = d - core; G[q] = g; C[q] = c2; S[q] = s2; }
          ext = [Math.min(ext[0], x), Math.min(ext[1], z), Math.max(ext[2], x), Math.max(ext[3], z)];
        }
      }
    }
    if (square) {   // Khu Hòa Bình flush square (roads.js NO_SIDEWALK / KHB_SQUARE): fully wet, open
      const xs = square.map(v => v[0]), zs = square.map(v => v[1]);
      for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
        const x = B.x0 + (k + 0.5) * B.res, z = B.z0 + (j + 0.5) * B.res;
        if (x < Math.min(...xs) - 3 || x > Math.max(...xs) + 3 || z < Math.min(...zs) - 3 || z > Math.max(...zs) + 3) continue;
        if (this.roads._inPoly(x, z, square)) { const q = j * W + k; R[q] = 1; G[q] = 1; D[q] = -1; }
      }
    }
    // smooth G and the orientation a little (3x3 box, twice) so the reflection occlusion has no seams between roads
    for (const A of [G, C, S]) for (let it = 0; it < 2; it++) {
      const o = new Float32Array(A);
      for (let j = 1; j < H - 1; j++) for (let k = 1; k < W - 1; k++) {
        let s = 0, m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = (j + b) * W + k + a; if (R[q] > 0) { s += o[q]; m++; } }
        if (m) A[j * W + k] = s / m;
      }
    }
    const data = new Uint8Array(W * H * 4);
    for (let q = 0; q < W * H; q++) {
      const j = (q / W) | 0, k = q % W; if (j === 0 || k === 0 || j === H - 1 || k === W - 1) continue;   // border stays 0 (clamped lookups outside the box)
      data[q * 4] = Math.round(R[q] * 255); data[q * 4 + 1] = Math.round(G[q] * 255);
      data[q * 4 + 2] = Math.round((C[q] * 0.5 + 0.5) * 255); data[q * 4 + 3] = Math.round((S[q] * 0.5 + 0.5) * 255);
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.needsUpdate = true;
    this.tex = tex; this.uniforms.uWetMask.value = tex;
    this.uniforms.uWetBox.value.set(B.x0, B.z0, 1 / (W * B.res), 1 / (H * B.res));
    this.extent = ext;   // world xz bbox of the nonzero mask
    this.stats.mask = W + 'x' + H;
  }
  // does a world-space bounding sphere touch the zone?
  touches(sph) {
    const e = this.extent, c = sph.center, r = sph.radius;
    return c.x + r >= e[0] && c.x - r <= e[2] && c.z + r >= e[1] && c.z - r <= e[3];
  }
  // ---------------------------------------------------------------- shader hooks for roads.js makeRoadMaterial(env, wet)
  get hooks() { return WET_HOOKS; }
  // runtime A/B (same page): swap the road meshes between the dry and the wet material (roads.setWet does the swap)
  set(on) {
    this.on = !!on; this.uniforms.uWetOn.value = on ? 1 : 0; this.roads.setWet(this.on);
    if (this.archOn) this.hookArch(this.on);   // exact A/B: the terrace program goes back to the unpatched one
    return this.on;
  }
  level() { const u = this.uniforms; return u.uWetLvl.value >= 0 ? u.uWetLvl.value : Math.min(1, Math.max(0, u.uWet.value * u.uWetGain.value)); }
  // ---------------------------------------------------------------- hook for other owners' pavements (arch.js terraces)
  // Adds zone-masked wetness (darker, smoother, small puddles in low spots, drier near edges is not known here) to a
  // MeshStandardMaterial. Chains any existing onBeforeCompile; uses its own varying + noise names (no clashes).
  patchPavement(mat, o = {}) {
    if (!mat || mat.userData.wetD1) return mat;
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); this.pavementShader(sh, o); };
    mat.customProgramCacheKey = () => prevKey() + '|wetD1pave';
    mat.userData.wetD1 = true; mat.needsUpdate = true;
    return mat;
  }
  // TCĐ / TBH terraces (arch.js, owner tcd-stageC): their hook src/buildings/archWet.js chains this patch onto the
  // registered terrace top materials (A_terrace_*). Removed again on set(false) (exact A/B) and never added with ?wet=0.
  hookArch(on = true) {
    if (on) archWet.patch((sh) => this.pavementShader(sh, { dark: 0.32, rough: 0.4, puddles: 0.55 }), 'wetD1');
    else archWet.unpatch('wetD1');
    this.stats.archMaterials = archWet.materials.length;
  }
  // shader edits shared by patchPavement / hookArch: zone-masked wetness, small puddles in low spots, canyon-occluded env
  pavementShader(sh, o = {}) {
    const U = this.uniforms;
    const dark = (o.dark ?? 0.34).toFixed(3), wr = (o.rough ?? 0.42).toFixed(3), pud = (o.puddles ?? 0.7).toFixed(3);
    {
      for (const k of ['uWetMask', 'uWetBox', 'uWetGain', 'uWetLvl', 'uWetOn', 'uCanyonK', 'uFacadeAlb']) sh.uniforms[k] = U[k];
      sh.uniforms.uWetE = U.uWet;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWetWP;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 wwp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wwp = instanceMatrix * wwp;
          #endif
          #ifdef USE_BATCHING
            wwp = batchingMatrix * wwp;
          #endif
          vWetWP = (modelMatrix * wwp).xyz; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWetWP; uniform sampler2D uWetMask; uniform vec4 uWetBox; uniform float uWetGain, uWetLvl, uWetOn, uWetE, uCanyonK; uniform vec3 uFacadeAlb;
        float wr_h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float wr_n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(wr_h(i),wr_h(i+vec2(1,0)),u.x), mix(wr_h(i+vec2(0,1)),wr_h(i+vec2(1,1)),u.x), u.y); }
        float gWetPv; float gWetPp;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { gWetPv = 0.0; gWetPp = 0.0;
          float zn = texture2D(uWetMask, (vWetWP.xz - uWetBox.xy) * uWetBox.zw).r * uWetOn;
          if (zn > 0.003) {
            float lvl = uWetLvl >= 0.0 ? uWetLvl : clamp(uWetE * uWetGain, 0.0, 1.0);
            float nl = wr_n(vWetWP.xz*0.13 + 3.1)*0.65 + wr_n(vWetWP.xz*0.5)*0.35, nm = wr_n(vWetWP.xz*1.1 + 7.7);
            float dryP = smoothstep(0.42, 0.68, wr_n(vWetWP.xz*0.07 + 11.0)*0.7 + wr_n(vWetWP.xz*0.21)*0.3) * (1.0 - 0.45*lvl);
            float wf = lvl * (0.6 + 0.4*nm) + 0.25*(nl - 0.5) - 0.6*dryP;
            float wv = smoothstep(0.1, 0.75, wf);
            float th = mix(1.3, 0.62, lvl), dp = (nl - 0.5)*1.5 + 0.06*(wr_n(vWetWP.xz*5.0) - 0.5) + 0.3;
            float pp = smoothstep(th, th + 0.06, dp) * smoothstep(0.5, 0.9, lvl) * ${pud};
            wv = max(wv, pp);
            diffuseColor.rgb *= mix(1.0, (1.0 - ${dark}*wv) * (1.0 - 0.2*pp), zn);
            gWetPv = wv * zn; gWetPp = pp * zn;
          } }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, ${wr}), gWetPv); roughnessFactor = mix(roughnessFactor, 0.09, gWetPp);`)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + iblCode('vWetWP', 'gWetPv'));
    }
  }
}
// env reflection through the street canyon (see the header); pos = world position varying, zone = 0..1 weight
function iblCode(pos, zone) {
  return /* glsl */`
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
if (${zone} > 0.003) {
  vec3 Rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  vec4 wm = texture2D(uWetMask, (${pos}.xz - uWetBox.xy) * uWetBox.zw);
  vec2 ori = wm.ba*2.0 - 1.0; float th2 = 0.5*atan(ori.y, ori.x + 1e-5);
  vec2 along = vec2(cos(th2), sin(th2));
  float lat = abs(Rw.x*along.y - Rw.z*along.x);                       // horizontal component across the street
  float Dc = mix(7.5, 30.0, wm.g), Hc = mix(10.0, 8.0, wm.g);        // facade distance / height (m)
  float open = smoothstep(-0.1, 0.1, (Rw.y*Dc - lat*Hc) / length(vec2(Dc, Hc))) * smoothstep(-0.03, 0.05, Rw.y);
  // blocked directions see the facades: a Lambert wall lit by the same hemisphere skylight / street bounce as the
  // scene's walls (no shop light, no signs: those are D2), plus a little of the sky (uCanyonK)
  vec3 canyonL = radiance * uCanyonK;
  #if NUM_HEMI_LIGHTS > 0
    vec3 nWallV = (viewMatrix * vec4(normalize(vec3(-Rw.x, 0.0, -Rw.z) + 1e-4), 0.0)).xyz;
    canyonL += uFacadeAlb * RECIPROCAL_PI * getHemisphereLightIrradiance(hemisphereLights[0], nWallV);
  #endif
  radiance = mix(radiance, mix(canyonL, radiance, open), ${zone});
}
#endif`;
}
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// GLSL hooks spliced into the road shader by roads.js (only for the wet material; the dry material is built without them)
export const WET_HOOKS = {
  // fragment declarations (after the road's own `#include <common>` additions)
  decl: /* glsl */`
uniform sampler2D uWetMask; uniform vec4 uWetBox; uniform float uWetGain, uWetLvl, uCanyonK, uWetOn, uTime; uniform vec3 uFacadeAlb;
float gZone; float gPud; float gWetF; vec3 gColW; float gRoughW;`,
  // inside the colour block, BEFORE the dry damp darkening; sees kind, wp, col, rough, hw, n1, n2, n3, vert
  color: /* glsl */`
      // ---- wet-D1: zone-masked after-rain wetness / puddles (the dry result is mixed out by gZone below)
      vec4 wmT = texture2D(uWetMask, (wp - uWetBox.xy) * uWetBox.zw);
      gZone = wmT.r * uWetOn; gPud = 0.0; gWetF = 0.0; gColW = col; gRoughW = rough;
      if (gZone > 0.003) {
        float Wl = uWetLvl >= 0.0 ? uWetLvl : clamp(uWet * uWetGain, 0.0, 1.0);
        float openSq = smoothstep(0.85, 1.0, wmT.g);           // KHB flush square: no lane structure
        float axd = abs(vRoad.x);
        float flatK = 1.0 - smoothstep(0.03, 0.12, length(vWNrm.xz));   // flat road -> water stands, steep -> runs off
        float nlow = fbm3(wp*0.11 + 5.3), nmid = vnoise(wp*0.9 + 1.7);
        // tune c (2026-12-16): drying pattern at ~6-15 m scale. Without it an after-rain level of 0.9 saturated the
        // wetness everywhere and the street read as ONE dark area (gate review). Patches that dried first (higher,
        // more porous, more traffic-polished) stay damp: lighter and rougher, so the sheen is broken up.
        float dryP = smoothstep(0.42, 0.68, fbm3(wp*0.065 + 11.0)) * (1.0 - 0.45*Wl);
        float wetF, pud = 0.0, darkK, wetR;
        bool carr = kind < 0.5 || (kind > 7.5 && kind < 8.5);
        if (vert) {                         // kerb faces, risers, walls: darker, no film
          wetF = Wl * 0.55 * (0.7 + 0.3*n1); darkK = 0.22; wetR = 0.62;
        } else if (carr) {
          float lanes = 1.0 - openSq;
          float crown = (1.0 - smoothstep(0.0, max(0.8, hw*0.38), axd)) * lanes;                 // cambered crown sheds water
          float trackW = (1.0 - smoothstep(0.15, 0.7, abs(axd - hw*0.5))) * lanes * step(2.4, hw);   // polished, slightly rutted wheel tracks
          float gut = smoothstep(hw - 0.9, hw - 0.12, axd) * lanes;                             // gutter band at the kerb
          wetF = Wl * (0.55 + 0.3*n1) + 0.3*trackW*Wl + 0.4*gut*Wl - 0.45*crown*(1.0 - 0.5*Wl) + 0.3*(nlow - 0.5) - 0.7*dryP*(1.0 - gut);
          float dep = (nlow - 0.5)*1.6 + 0.55*gut*(0.6 + 0.4*nmid) + 0.38*trackW*smoothstep(0.35, 0.75, nmid) - 0.5*crown + 0.18*flatK - 0.25*(1.0 - flatK) - 0.3*dryP;
          dep += 0.06*(vnoise(wp*5.0) - 0.5);                                                  // ragged water edge
          float th = mix(1.25, 0.3, Wl);
          pud = smoothstep(th, th + 0.07, dep) * smoothstep(0.35, 0.8, Wl);
          // wet asphalt albedo ~x0.62 (was x0.5: too dark, the gate's "uniform dark street"); smoother film where wettest
          darkK = 0.38; wetR = 0.15 + 0.1*n2 + 0.12*(1.0 - trackW);
        } else {                            // sidewalks, kerb tops, pavers, flagstones, concrete lanes, steps
          bool kerb = kind > 4.5 && kind < 5.5;
          wetF = Wl * (0.55 + 0.45*n1) - (kerb ? 0.45 : 0.0) - 0.15*smoothstep(0.55, 0.8, nmid) - 0.6*dryP;   // kerb tops dry first
          float dep = (nlow - 0.5)*1.4 + 0.06*(vnoise(wp*5.0) - 0.5) + 0.1*flatK;
          float th = mix(1.4, 0.55, Wl);
          pud = kerb ? 0.0 : smoothstep(th, th + 0.06, dep) * smoothstep(0.5, 0.9, Wl) * 0.9;
          darkK = 0.3; wetR = 0.4 + 0.1*n2;
        }
        float wv = max(smoothstep(0.1, 0.75, wetF), pud);
        gColW = col * (1.0 - darkK*wv) * (1.0 - 0.22*pud);
        gRoughW = mix(mix(rough, wetR, wv), 0.06, pud);
        gPud = pud * gZone; gWetF = wv * gZone;
      }`,
  // after `diffuseColor.rgb = col;` (dry result already computed)
  colorPost: /* glsl */`
      if (gZone > 0.003) { diffuseColor.rgb = mix(diffuseColor.rgb, gColW, gZone); gWetM = mix(gWetM, 0.45*gWetF + 0.55*gPud, gZone); }`,
  // after the dry roughness line
  rough: /* glsl */`
if (gZone > 0.003) roughnessFactor = mix(roughnessFactor, gRoughW, gZone);`,
  // after #include <normal_fragment_maps>: micro-relief under the film + ripples on puddles (world space -> view space)
  normal: /* glsl */`
if (gZone > 0.003 && abs(vWNrm.y) > 0.5) {
  vec2 q = vWPos.xz; float px = length(fwidth(q));
  // aggregate relief under a thin water film: breaks the broad reflection into a grainy sheen (fades out with distance)
  float aA = 0.0016 * (gWetF - gPud) * (1.0 - smoothstep(0.012, 0.05, px));
  float e = 0.01, a0 = vnoise(q*24.0), aX = vnoise((q + vec2(e, 0.0))*24.0), aZ = vnoise((q + vec2(0.0, e))*24.0);
  vec2 g = vec2(aX - a0, aZ - a0) / e * aA;
  // puddles: slow wind ripple + sparse drip rings (more while it rains)
  float rA = gPud * (1.0 - smoothstep(0.02, 0.09, px));
  if (rA > 0.001) {
    float t = uTime;
    float w0 = vnoise(q*2.6 + vec2(t*0.35, t*0.22)), wX = vnoise((q + vec2(e, 0.0))*2.6 + vec2(t*0.35, t*0.22)), wZ = vnoise((q + vec2(0.0, e))*2.6 + vec2(t*0.35, t*0.22));
    g += vec2(wX - w0, wZ - w0) / e * 0.006 * rA;
    float rainK = 0.12 + 0.88*smoothstep(0.45, 0.85, uWet);
    vec2 cq = q / 0.9; vec2 ci = floor(cq); vec2 cf = (fract(cq) - 0.5) * 0.9;
    float hsh = h21(ci + 0.7), ph = fract(t*(0.35 + 0.5*rainK) + hsh);
    if (hsh < 0.18 + 0.6*rainK) {
      float rr = length(cf), wave = (rr - ph*0.42) * 70.0;
      float ring = cos(wave) * exp(-wave*wave*0.02) * (1.0 - ph) * (1.0 - smoothstep(0.3, 0.45, rr));
      g += normalize(cf + 1e-4) * ring * 0.05 * rainK * rA;
    }
  }
  vec3 nW = normalize(vWNrm - vec3(g.x, 0.0, g.y));
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(nW, 0.0)).xyz), gZone));
}`,
  // after #include <lights_fragment_maps>: the env (sky only) reflection is blocked by the street canyon
  ibl: /* glsl */`
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
if (gZone > 0.003) {
  vec3 Rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  vec4 wm = texture2D(uWetMask, (vWPos.xz - uWetBox.xy) * uWetBox.zw);
  vec2 ori = wm.ba*2.0 - 1.0; float th2 = 0.5*atan(ori.y, ori.x + 1e-5);
  vec2 along = vec2(cos(th2), sin(th2));
  float lat = abs(Rw.x*along.y - Rw.z*along.x);                       // horizontal component across the street
  float Dc = mix(7.5, 30.0, wm.g), Hc = mix(10.0, 8.0, wm.g);        // facade distance / height (m)
  float open = smoothstep(-0.1, 0.1, (Rw.y*Dc - lat*Hc) / length(vec2(Dc, Hc))) * smoothstep(-0.03, 0.05, Rw.y);
  // blocked directions see the facades: a Lambert wall lit by the same hemisphere skylight / street bounce as the
  // scene's walls (no shop light, no signs: those are D2), plus a little of the sky (uCanyonK)
  vec3 canyonL = radiance * uCanyonK;
  #if NUM_HEMI_LIGHTS > 0
    vec3 nWallV = (viewMatrix * vec4(normalize(vec3(-Rw.x, 0.0, -Rw.z) + 1e-4), 0.0)).xyz;
    canyonL += uFacadeAlb * RECIPROCAL_PI * getHemisphereLightIrradiance(hemisphereLights[0], nWallV);
  #endif
  radiance = mix(radiance, mix(canyonL, radiance, open), gZone);
}
#endif`,
};
