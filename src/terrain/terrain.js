import * as THREE from 'three';
import { worldVaryings } from '../rendering/glsl.js';

// Chunked terrain: 250 m cells, 4 LODs (5/10/25/50 m vertex spacing), skirts hide LOD seams.
// Natural ground: per-vertex weights from ESA WorldCover + slope (grass / pine needles / red soil), procedural detail.
// Built-up ground comes from data (FINAL_PLAN step 4): tools/ground_classes.py turns OSM roads, footprints, parks,
// pedestrian areas and parking into distance fields + area classes (public/assets/geo/gclass*.{json,bin}):
//   fine   1 m over the centre (2.56 x 2.56 km): wall / road distance, area SDF, urban weight, class, plot hash, road info
//   coarse 5 m over the whole map:               road / wall distance, green-area SDF, paved-area SDF
// The shader turns them into frontage paving aligned with the kerb (per-plot private terraces, municipal tiles,
// 2026 terrazzo, cast cement), yards, wall-base grime and damp, moss on slopes, lawns, gardens, plazas, the Hòa Bình
// asphalt forecourt, parking and kerbs. Procedural only: no photo textures. No extra meshes or draw calls.
export const CHUNK = 250;
const LODS = [5, 10, 25, 50];
const GEO = 'public/assets/geo/';
const NO_INFILL = /[?&]infill=0/.test(location.search);
const MERGE_FAR = !/[?&]tmerge=0/.test(location.search);   // perf 19/12: merged far-chunk blocks (see Terrain._mergeFar)

// ---------------------------------------------------------------- ground-class data
// Files are gzip streams of row-delta byte planes. '?v=' is required: a download-manager extension in the user's
// Chrome intercepts bare *.bin URLs (answers 204 with an empty body).
async function fetchPlanes(g, planes) {
  const r = await fetch(GEO + g.file + '?v=' + g.v);
  // 8-byte 'DLGCLS01' header: a raw gzip signature makes a download-manager extension swallow the response (HTTP 204)
  const raw = new Uint8Array(await r.arrayBuffer()).subarray(8);
  if (raw.length !== g.bytes - 8 || raw[0] !== 0x1f || raw[1] !== 0x8b) throw new Error(`${g.file}: got ${raw.length} bytes (HTTP ${r.status}), expected ${g.bytes} (header + gzip); a browser extension may be intercepting it`);
  const buf = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (buf.length !== planes * g.nx * g.nz) throw new Error(`${g.file}: ${buf.length} bytes after gunzip, expected ${planes * g.nx * g.nz}`);
  const nx = g.nx, rows = planes * g.nz;
  for (let j = 0; j < rows; j++) { let o = j * nx, acc = 0; for (let i = 0; i < nx; i++, o++) { acc = (acc + buf[o]) & 255; buf[o] = acc; } }
  return buf;
}
function rgbaTexture(buf, first, nx, nz, linear) {
  const n = nx * nz, out = new Uint8Array(n * 4);
  for (let c = 0; c < 4; c++) { const src = buf.subarray((first + c) * n, (first + c + 1) * n); for (let k = 0, o = c; k < n; k++, o += 4) out[o] = src[k]; }
  const t = new THREE.DataTexture(out, nx, nz, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };   // the CPU copy is not needed after upload (context loss is fatal anyway)
  return t;
}
export async function loadGroundClasses() {
  const hdr = await (await fetch(GEO + 'gclass.json')).json();
  const F = hdr.fine, K = hdr.coarse; F.v = K.v = hdr.v;
  const [fb, kb] = await Promise.all([fetchPlanes(F, 8), fetchPlanes(K, 4)]);
  if (NO_INFILL && hdr.mapped) {   // ?infill=0: walls of mapped footprints only (the inferred infill lots are hidden)
    const mb = await fetchPlanes({ ...hdr.mapped, nx: F.nx, nz: F.nz, v: hdr.v }, 1);
    fb.set(mb, 0);
  }
  return {
    hdr,
    fineLin: rgbaTexture(fb, 0, F.nx, F.nz, true), fineCat: rgbaTexture(fb, 4, F.nx, F.nz, false), coarse: rgbaTexture(kb, 0, K.nx, K.nz, true),
    // uv = world * xy + zw (fine: texel centres at cell centres; coarse: texel centres on grid nodes)
    fineT: new THREE.Vector4(1 / (F.cell * F.nx), 1 / (F.cell * F.nz), -F.x0 / (F.cell * F.nx), -F.z0 / (F.cell * F.nz)),
    fineN: new THREE.Vector4(F.nx, F.nz, 1 / F.nx, 1 / F.nz),
    coarseT: new THREE.Vector4(1 / (K.cell * K.nx), 1 / (K.cell * K.nz), (0.5 - K.x0 / K.cell) / K.nx, (0.5 - K.z0 / K.cell) / K.nz),
    coarseN: new THREE.Vector4(K.nx, K.nz, 1 / K.nx, 1 / K.nz),
  };
}

const dummy = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };

// ---------------------------------------------------------------- shader
const GROUND_PARS = /* glsl */`
varying vec4 vSurf;
uniform float uWet;
uniform sampler2D uGF;
uniform sampler2D uGC;
uniform sampler2D uGK;
uniform vec4 uGFT;
uniform vec4 uGFN;
uniform vec4 uGKT;
uniform vec4 uGKN;
uniform float uGnd;
float gRough;
// rectangular tiles in metres: x per-tile random, y distance to the nearest joint (m), z second random
vec3 gTile(vec2 p, vec2 s, float bond) {
  vec2 g = p / s; g.x += bond * 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g); vec2 d = (0.5 - abs(fract(g) - 0.5)) * s;
  return vec3(h21(id * 1.31 + 0.17), min(d.x, d.y), h21(id.yx * 0.73 + 5.3));
}
// joint line of half-width w (m); disappears once a tile is smaller than ~6 px so distant paving does not shimmer
float gJoint(float d, float w, float fw, float size) {
  return (1.0 - smoothstep(w, w + fw, d)) * (1.0 - smoothstep(0.06, 0.25, fw / size));
}
// pointy hexagons of unit width: xy cell id, z distance to the edge
vec3 gHex(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hc = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
  bool a = dot(h.xy, h.xy) < dot(h.zw, h.zw);
  vec2 q = a ? h.xy : h.zw; vec2 id = a ? hc.xy : hc.zw + 0.5;
  vec2 b = abs(q);
  return vec3(id, 0.5 - max(dot(b, s * 0.5), b.x));
}
// paving kinds (linear albedo + roughness). p: metres in the kerb-aligned frame, r: per-plot / per-area random
//  0 grey cement tiles   1 beige glazed ceramic   2 terracotta   3 yellow ceramic   4 split granite (running bond)
//  5 cast cement screed  6 patterned cement tiles (gach bong)    7 oxblood glazed   8 municipal grey 40 cm
//  9 terrazzo (2026)     10 concrete slabs (yards, courts)       11 pressed concrete with a circle motif (plazas)
vec4 gPave(float k, vec2 p, float r, float fw) {
  vec2 s = vec2(0.3); vec3 a = vec3(0.27, 0.265, 0.25), b = vec3(0.34, 0.33, 0.31);
  float rough = 0.82, bond = 0.0, jw = 0.004, jd = 0.42;
  if (k < 0.5) { }
  else if (k < 1.5) { s = vec2(0.4); a = vec3(0.46, 0.41, 0.33); b = vec3(0.53, 0.47, 0.38); rough = 0.5; }
  else if (k < 2.5) { a = vec3(0.33, 0.15, 0.085); b = vec3(0.42, 0.21, 0.12); rough = 0.76; }
  else if (k < 3.5) { a = vec3(0.46, 0.37, 0.19); b = vec3(0.53, 0.44, 0.24); rough = 0.5; }
  else if (k < 4.5) { s = vec2(0.6, 0.3); a = vec3(0.22, 0.22, 0.215); b = vec3(0.31, 0.30, 0.29); bond = 1.0; rough = 0.72; }
  else if (k < 5.5) { s = vec2(1.6, 1.6); a = vec3(0.27, 0.26, 0.24); b = vec3(0.30, 0.29, 0.27); jw = 0.003; jd = 0.55; rough = 0.9; }
  else if (k < 6.5) { s = vec2(0.2); a = vec3(0.40, 0.38, 0.33); b = vec3(0.43, 0.41, 0.36); rough = 0.6; jd = 0.25; }
  else if (k < 7.5) { a = vec3(0.24, 0.065, 0.045); b = vec3(0.30, 0.09, 0.06); rough = 0.42; }
  else if (k < 8.5) { s = vec2(0.4); a = vec3(0.31, 0.30, 0.285); b = vec3(0.37, 0.36, 0.34); rough = 0.8; }
  else if (k < 9.5) { s = vec2(0.4); a = vec3(0.39, 0.38, 0.355); b = vec3(0.43, 0.42, 0.39); rough = 0.66; jd = 0.3; }
  else if (k < 10.5) { s = vec2(3.0, 2.4); a = vec3(0.27, 0.265, 0.25); b = vec3(0.31, 0.30, 0.285); jw = 0.005; jd = 0.5; rough = 0.88; }
  else { s = vec2(0.5); a = vec3(0.33, 0.325, 0.31); b = vec3(0.37, 0.36, 0.345); rough = 0.74; jd = 0.32; }
  vec3 t = gTile(p, s, bond);
  vec3 col = mix(a, b, t.x);
  float mf = 1.0 - smoothstep(0.012, 0.05, fw);           // motif / speckle visibility
  vec2 c = fract(p / s + vec2(bond * 0.5 * mod(floor(p.y / s.y), 2.0), 0.0)) - 0.5;   // tile-local -0.5..0.5
  if (k > 5.5 && k < 6.5) {                                // gach bong: four-petal motif, two tones per plot
    vec3 m = r < 0.33 ? vec3(0.12, 0.18, 0.22) : r < 0.66 ? vec3(0.30, 0.09, 0.06) : vec3(0.12, 0.17, 0.09);
    vec2 q = abs(c); float pet = smoothstep(0.05, 0.03, abs(length(q - vec2(0.25)) - 0.17)) + smoothstep(0.11, 0.08, length(q));
    col = mix(col, m, clamp(pet, 0.0, 1.0) * 0.8 * mf);
  } else if (k > 8.5 && k < 9.5) {                         // terrazzo aggregate speckle
    float sp = vnoise(p * 55.0);
    col *= 1.0 + mf * (0.16 * smoothstep(0.72, 0.9, sp) - 0.12 * smoothstep(0.25, 0.08, sp));
  } else if (k > 10.5) {                                   // pressed concrete: ring groove in every tile
    float ring = abs(length(c) - 0.33);
    col *= 1.0 - 0.22 * (1.0 - smoothstep(0.015, 0.03 + fw / s.x, ring)) * (1.0 - smoothstep(0.03, 0.12, fw));
  } else if (k > 0.5 && k < 1.5 || k > 2.5 && k < 3.5 || k > 6.5 && k < 7.5) {
    col *= 1.0 + 0.06 * (t.z - 0.5);                       // glaze tone
  }
  // per-tile wear: chipped / cracked / sunken tiles darker, a few lighter replacements
  col *= 1.0 - 0.18 * step(0.93, t.z) + 0.1 * step(t.z, 0.03);
  float j = gJoint(t.y, jw, fw, min(s.x, s.y));
  col *= 1.0 - jd * j;
  col *= 1.0 - 0.06 * (1.0 - smoothstep(0.01, 0.06, t.y)) * (1.0 - smoothstep(0.04, 0.2, fw));  // grime collects at the joints
  return vec4(col, rough + 0.12 * j);
}
`;

const GROUND_MAIN = /* glsl */`
#include <color_fragment>
vec2 wp = vWPos.xz;
float fw = clamp(length(fwidth(wp)), 1e-4, 100.0);
float n1 = fbm(wp * 0.35), n2 = fbm(wp * 0.045), n3 = vnoise(wp * 2.7), n4 = fbm3(wp * 0.012);
// ---- natural ground: highland grass (yellow-green, dry patches), pine needles, basaltic red soil / rock
vec3 grass = mix(vec3(0.20, 0.27, 0.10), vec3(0.36, 0.37, 0.17), n2);
grass = mix(grass, vec3(0.42, 0.36, 0.22), smoothstep(0.55, 0.8, n1 * 0.6 + n2 * 0.4) * 0.45);
vec3 needles = mix(vec3(0.20, 0.13, 0.07), vec3(0.32, 0.22, 0.12), n1);
needles = mix(needles, vec3(0.19, 0.24, 0.10), smoothstep(0.55, 0.8, n2) * 0.7);
vec3 soil = mix(vec3(0.38, 0.20, 0.12), vec3(0.47, 0.32, 0.22), n1);
soil = mix(soil, vec3(0.40, 0.39, 0.36), smoothstep(0.6, 0.8, n3) * 0.5);
vec4 sw4 = vSurf / max(vSurf.x + vSurf.y + vSurf.z + vSurf.w, 1e-3);
vec3 nat = (grass * sw4.x + needles * sw4.y + soil * sw4.z) / max(sw4.x + sw4.y + sw4.z, 1e-3);
nat *= 0.9 + 0.14 * mix(n3, vnoise(wp * 11.0), 0.5) * (0.6 + 0.4 * n1) + 0.1 * (n4 - 0.5);   // package E: finer, lower-contrast grain (was camouflage blobs)
// package E: forested ridges. Beyond ~1 km the impostor trees thin out to sub-pixel cards, so the ground under
// WorldCover tree cover takes the dark grey-green of a Pinus kesiya canopy seen from afar (clumpy, with lighter
// sunlit crowns and gaps); grassland gets a light scatter of it (lone pines). No geometry, no extra draw calls.
{
  float camD = distance(cameraPosition.xz, wp);
  float farK = smoothstep(500.0, 2200.0, camD);
  if (farK > 0.0) {
    float cl = fbm(wp * 0.06 + 3.7), cl2 = vnoise(wp * 0.21);
    vec3 canopy = mix(vec3(0.040, 0.058, 0.036), vec3(0.085, 0.105, 0.062), smoothstep(0.35, 0.75, cl * 0.6 + cl2 * 0.4));
    float cov = sw4.y * smoothstep(0.2, 0.55, cl * 0.5 + cl2 * 0.5 + 0.25) + sw4.x * 0.28 * smoothstep(0.55, 0.8, cl2);
    nat = mix(nat, canopy, clamp(cov, 0.0, 1.0) * farK * 0.9);
  }
}
float urb = clamp(sw4.w * 1.25, 0.0, 1.0);
// ---- ground data (defaults when it is not loaded yet: no roads, no walls, no areas)
float dR = 60.0, dW = 60.0, dWc = 60.0, aS = -40.0, aC = 0.0, ph = h21(floor(wp / 7.3) + 0.5), rI = 0.0, fine = 0.0, ang = -1.0;
if (uGnd > 0.5) {
  vec2 ku = wp * uGKT.xy + uGKT.zw;
  vec4 K = texture(uGK, ku) * 255.0;
  dR = K.r * 0.25 - 10.0; dW = dWc = K.g * 0.25 - 16.0;
  float gS = K.b * 0.25 - 32.0, pS = K.a * 0.25 - 32.0;
  aS = max(gS, pS); aC = gS >= pS ? 5.0 : 4.0;
  vec2 fu = wp * uGFT.xy + uGFT.zw;
  vec2 eb = min(fu, 1.0 - fu) * uGFN.xy;
  fine = clamp(min(eb.x, eb.y) / 40.0, 0.0, 1.0);
  if (fine > 0.0) {
    vec4 L = texture(uGF, fu) * 255.0;
    dW = mix(dW, L.r / 20.0 - 3.2, fine); dR = mix(dR, L.g / 10.0 - 4.0, fine);
    if (fine > 0.5) {
      ivec2 tmx = ivec2(uGFN.xy) - 1;
      vec4 C = texelFetch(uGC, clamp(ivec2(fu * uGFN.xy), ivec2(0), tmx), 0) * 255.0;
      aS = L.b / 10.0 - 12.8; aC = floor(C.r + 0.5);
      vec4 P = C;
      // plots: the texel grid is 1 m, so near a plot boundary the texel may belong to the neighbour. plot_sdf is a
      // filtered signed distance to the boundary; step away from it (into this pixel's side) before reading the plot.
      float ps = L.a / 20.0 - 6.4;
      if (abs(ps) < 0.85 && (aC < 0.5 || aS < 0.0)) {
        vec2 pg = vec2(texture(uGF, fu + vec2(uGFN.z, 0.0)).a, texture(uGF, fu + vec2(0.0, uGFN.w)).a) * 255.0 - L.a;
        float gl = length(pg);
        if (gl > 0.5) {
          vec2 q = wp + sign(ps) * pg / gl * (0.9 - abs(ps));
          P = texelFetch(uGC, clamp(ivec2((q * uGFT.xy + uGFT.zw) * uGFN.xy), ivec2(0), tmx), 0) * 255.0;
        }
      }
      bool inA = aS > -0.3 && aC > 0.5;   // areas keep their own variant / outline orientation
      ph = (inA ? C.g : P.g) / 255.0; rI = floor(P.b + 0.5); ang = (inA ? C.a : P.a) * 0.0122718;
    }
  }
  if (ang < 0.0) {   // outside the fine grid: orient by the coarse road-distance gradient
    vec4 Kx = texture(uGK, ku + vec2(uGKN.z, 0.0)) * 255.0, Kz = texture(uGK, ku + vec2(0.0, uGKN.w)) * 255.0;
    ang = atan(Kz.r - K.r, Kx.r - K.r + 1e-4) + 1.5707963;
  }
}
urb = max(urb, 1.0 - smoothstep(4.0, 12.0, dWc));    // ground round any footprint is a yard, not wild grass
vec2 tT = vec2(cos(ang), sin(ang));
vec2 tp = vec2(dot(wp, tT), dot(wp, vec2(-tT.y, tT.x)));   // paving frame: x along the kerb / house front
// ---- built-up background: frontage paving from the kerb to the facade, yards behind
float style = mod(rI, 4.0), strip = mod(floor(rI * 0.25), 2.0), wide = mod(floor(rI * 0.125), 2.0);
float swd = strip * mix(1.6, 2.6, wide);                  // roads.js already draws this sidewalk strip
float fz = min(dR - max(3.0, swd + 1.2), dR + max(dW, 0.0) - 9.0);
float front = 1.0 - smoothstep(-fw, fw, fz);
float pk;
if (style > 1.5 && style < 2.5) pk = 9.0;                 // 2026 terrazzo (Phan Bội Châu, 3 Tháng 2, Nam Kỳ Khởi Nghĩa)
else if (style > 0.5 && style < 1.5) pk = 8.0;            // municipal grey tiles on main roads
else if (style > 2.5) pk = 5.0;                           // cast cement along alleys / service roads
else pk = ph < 0.2 ? 0.0 : ph < 0.4 ? 1.0 : ph < 0.5 ? 2.0 : ph < 0.58 ? 3.0 : ph < 0.68 ? 4.0 : ph < 0.82 ? 5.0 : ph < 0.94 ? 6.0 : 7.0;   // private terraces, one per plot (refs 21)
// ONE tile evaluation per pixel: inside a tiled OSM area its paving, else the frontage kind in front of the facade
// line and concrete yard slabs behind it (the switch sits under an edge stone / kerb line)
float var = fract(ph * 16.0), qk = floor(ph * 4.0);
float aK = aC > 0.5 && aC < 1.5 ? (qk < 0.5 ? 11.0 : qk < 1.5 ? 8.0 : qk < 2.5 ? 9.0 : 4.0)   // plaza kinds (variant >> 6)
         : (aC > 2.5 && aC < 3.5 && var >= 0.7) || (aC > 3.5 && aC < 4.5) ? 10.0 : -1.0;     // concrete car park, court
bool useA = aK > -0.5 && aS > 0.0;
bool isF = fz < 0.0;
vec4 pv = gPave(useA ? aK : isF ? pk : 10.0, tp + (useA ? vec2(0.0) : isF ? vec2(ph * 11.0, 0.0) : vec2(ph * 13.0)), useA ? var : ph, fw);
vec3 ycol = pv.rgb * (isF ? 0.93 + 0.14 * n1 : (0.92 + 0.12 * fract(ph * 3.7)) * (0.9 + 0.2 * n1)); float yrough = pv.a;
// yards: packed red earth and garden where a lot opens up (ragged edges from noise)
float openL = smoothstep(2.5, 8.0, dW);
float soft = openL * 1.1 + (n2 - 0.5) * 0.9 + (fract(ph * 5.3) - 0.5) * 0.5 - 0.3;
vec3 earthC = mix(vec3(0.31, 0.19, 0.12), vec3(0.40, 0.28, 0.18), n1);
vec3 gardC = mix(vec3(0.12, 0.19, 0.065), vec3(0.21, 0.28, 0.10), n1);
gardC = mix(gardC, vec3(0.06, 0.11, 0.04), smoothstep(0.55, 0.75, n3) * 0.6);
vec3 softC = mix(earthC, gardC, smoothstep(0.35, 0.65, fract(ph * 9.1) * 0.6 + n2 * 0.6));
float sm = smoothstep(0.45, 0.55 + fw * 0.05, soft) * (1.0 - front);
vec3 ucol = mix(ycol, softC, sm); float urough = mix(yrough, 0.95, sm);
// concrete edge stone where the paved frontage stops, and along carriageways that have no roads.js kerb
float edgeB = (1.0 - smoothstep(0.06, 0.06 + fw, abs(fz + 0.07))) * (1.0 - smoothstep(0.3, 1.0, fw));
ucol = mix(ucol, vec3(0.37, 0.36, 0.34) * (0.9 + 0.2 * n3), edgeB * 0.8);
float kerbR = (1.0 - strip) * (1.0 - smoothstep(0.15, 0.15 + fw, dR)) * step(-0.1, dR);
ucol = mix(ucol, vec3(0.38, 0.37, 0.35) * (0.88 + 0.2 * n3), kerbR);
float hard = urb * (1.0 - sm);
vec3 col = mix(nat, ucol, urb); float rough = mix(0.95, urough, urb);
// ---- OSM areas (parks, gardens, plazas, parking ...): crisp edges from the signed distance
if (aS > -0.3 || aC > 11.5) {
  float am = aC > 11.5 ? 1.0 : smoothstep(-fw, fw, aS);
  vec2 ap = tp;
  vec3 ac; float ar = 0.9, ahard = 0.0, kerb = 0.0;
  if (aC < 0.5) { ac = col; ar = rough; ahard = hard; }
  else if (aC < 1.5) {                                    // plaza: pressed concrete / municipal tiles / terrazzo / granite
    ac = pv.rgb * (0.93 + 0.14 * n1); ar = pv.a; ahard = 1.0; kerb = 0.22;
  } else if (aC < 2.5 || aC > 11.5 || aC > 2.5 && aC < 3.5 && var < 0.7) {   // asphalt: Hòa Bình forecourt, zebra, most car parks
    // package E: same aged warm-grey asphalt as roads.js (was blue-black in shade)
    ac = mix(vec3(0.205, 0.195, 0.18), vec3(0.285, 0.272, 0.25), n1);
    float ag = vnoise(wp * 38.0); ac *= 0.88 + 0.16 * ag * (1.0 - smoothstep(0.01, 0.05, fw));
    ac = mix(ac, ac * 1.22 + 0.025, smoothstep(0.5, 0.75, n4 * 1.2) * 0.65);
    ac = mix(ac, vec3(0.34, 0.31, 0.27), smoothstep(0.55, 0.8, n2) * 0.2);
    float cr = abs(vnoise(wp * 1.3) - 0.5) + abs(vnoise(wp * 2.9 + 1.7) - 0.5) * 0.5;
    ac *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.025, cr)) * smoothstep(0.45, 0.7, n2 + 0.2 * n1) * (1.0 - smoothstep(0.02, 0.1, fw));
    ar = 0.94; ahard = 1.0;
    if (aC > 11.5) {                                      // zebra: 0.5 m bars along the walking direction, worn off-white paint
      float bar = 1.0 - smoothstep(0.25 - fw, 0.25 + fw, abs(fract(ap.x) - 0.5));
      float paint = bar * smoothstep(-fw, fw, aS) * smoothstep(0.2, 0.55, fbm3(wp * 1.7) + 0.3) * (0.6 + 0.3 * n3);
      paint *= (1.0 - 0.6 * smoothstep(0.62, 0.8, vnoise(wp * 14.0)) * (1.0 - smoothstep(0.02, 0.08, fw)));
      ac = mix(ac, vec3(0.56, 0.55, 0.51) * (0.85 + 0.15 * n1), paint); ar = mix(ar, 0.75, paint);
    }
  } else if (aC < 3.5) {                                  // concrete car park
    ac = pv.rgb * (0.9 + 0.15 * n1); ar = pv.a; ahard = 1.0;
  } else if (aC < 4.5) {                                  // court / stadium apron: concrete slabs
    ac = pv.rgb * (0.92 + 0.12 * n1); ar = pv.a; ahard = 1.0; kerb = 0.18;
  } else if (aC < 5.5) {                                  // lawn / park / lake verge
    ac = mix(vec3(0.15, 0.24, 0.07), vec3(0.24, 0.31, 0.11), n1);
    ac = mix(ac, vec3(0.30, 0.30, 0.15), smoothstep(0.6, 0.8, n2) * 0.35);
    ac *= 0.92 + 0.16 * vnoise(wp * 9.0) * (1.0 - smoothstep(0.02, 0.1, fw));
    kerb = 0.16;
  } else if (aC < 6.5) {                                  // garden / flowerbed / roundabout island: soil, shrubs, flowers
    vec3 sl = mix(vec3(0.13, 0.08, 0.05), vec3(0.19, 0.12, 0.07), n1);
    float sh = smoothstep(0.42, 0.58, fbm3(wp * 1.6) + 0.1 * n3);
    vec3 shrub = mix(vec3(0.05, 0.10, 0.035), vec3(0.11, 0.20, 0.06), n3);
    ac = mix(sl, shrub, sh);
    float fl = smoothstep(0.78, 0.86, vnoise(wp * 7.0)) * (1.0 - sh * 0.5) * (1.0 - smoothstep(0.02, 0.08, fw));
    float fh = h21(floor(wp * 7.0));
    vec3 flc = fh < 0.3 ? vec3(0.55, 0.06, 0.05) : fh < 0.55 ? vec3(0.65, 0.45, 0.02) : fh < 0.75 ? vec3(0.25, 0.28, 0.55) : vec3(0.6, 0.55, 0.5);
    ac = mix(ac, flc, fl * 0.85); kerb = 0.16;
  } else if (aC < 7.5) {                                  // sports pitch: mowing stripes
    ac = mix(vec3(0.13, 0.25, 0.07), vec3(0.17, 0.30, 0.09), step(0.5, fract(ap.x / 5.0))); ac *= 0.92 + 0.1 * n1;
  } else if (aC < 8.5) {                                  // bare earth (construction sites, quarry)
    ac = mix(vec3(0.33, 0.19, 0.11), vec3(0.44, 0.29, 0.18), n1); ac *= 0.85 + 0.25 * n3;
    ac = mix(ac, vec3(0.2, 0.25, 0.1), smoothstep(0.62, 0.8, n2) * 0.4);
  } else if (aC < 9.5) {                                  // cemetery: grey grave slabs in rows on rough grass
    ac = mix(grass, vec3(0.30, 0.22, 0.15), 0.35);
    vec2 g = ap / vec2(1.7, 2.8); vec2 c = abs(fract(g) - 0.5) * vec2(1.7, 2.8);
    float slab = (1.0 - smoothstep(0.5, 0.5 + fw, c.x)) * (1.0 - smoothstep(1.05, 1.05 + fw, c.y)) * step(0.15, h21(floor(g)));
    ac = mix(ac, vec3(0.42, 0.41, 0.39) * (0.85 + 0.3 * h21(floor(g) + 3.0)), slab); ahard = slab;
  } else if (aC < 10.5) {                                 // wood / forest in town: needle litter
    ac = needles * (0.85 + 0.3 * n3 * n1);
  } else {                                                // hexagon pavers, pink-brown with an ochre border (refs 20 1d)
    vec3 hx = gHex(ap / 0.28);
    ac = mix(vec3(0.36, 0.20, 0.15), vec3(0.42, 0.25, 0.19), h21(hx.xy));
    ac *= 1.0 - 0.4 * (1.0 - smoothstep(0.03, 0.03 + fw / 0.28, hx.z)) * (1.0 - smoothstep(0.02, 0.08, fw));
    ac = mix(ac, vec3(0.50, 0.38, 0.14) * (0.9 + 0.2 * n3), 1.0 - smoothstep(0.55, 0.55 + fw, aS));
    ar = 0.7; ahard = 1.0;
  }
  col = mix(col, ac, am); rough = mix(rough, ar, am); hard = mix(hard, ahard, am);
  // granite kerb along the edge of lawns, beds and plazas in town
  float kb = kerb * urb * (1.0 - smoothstep(kerb, kerb + fw, aS)) * smoothstep(-fw, 0.0, aS);
  col = mix(col, vec3(0.40, 0.39, 0.37) * (0.9 + 0.15 * n3), kb > 0.0 ? 1.0 - smoothstep(0.0, 0.5, fw) : 0.0);
  rough = mix(rough, 0.7, kb > 0.0 ? 1.0 : 0.0);
}
// ---- wall bases: dark splash / grime line, damp halo; moss where the wall foot is on a slope or in the wet
float slope = 1.0 - clamp(vWNrm.y, 0.0, 1.0);
float g0 = (1.0 - smoothstep(0.0, 0.2 + 0.3 * n3, dW)) * step(-0.6, dW);
float g1 = (1.0 - smoothstep(0.0, 1.3 + 0.7 * n1, dW)) * step(-0.6, dW);
float moss = g1 * smoothstep(0.35, 0.65, n3 * 0.55 + n2 * 0.55 + slope * 3.0 + uWet * 0.15);
col *= 1.0 - 0.36 * g0 - 0.1 * g1;
col = mix(col, mix(vec3(0.07, 0.10, 0.035), vec3(0.12, 0.15, 0.05), n3), moss * 0.55);
rough = mix(rough, 0.6, g0 * 0.5);
// ---- rain: darker, glossy paving, puddles in low spots of hard ground
float wet = uWet * (0.6 + 0.4 * n2);
float puddle = uWet * hard * smoothstep(0.6, 0.68, n2 + 0.15 * n1 - 0.1 * front);
col *= 1.0 - 0.35 * wet - 0.2 * puddle;
gRough = mix(rough, 0.3, wet * hard * 0.6); gRough = mix(gRough, 0.05, puddle);
diffuseColor.rgb = col;
`;

export function makeTerrainMaterial(env, gu) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: false });
  mat.userData.uniforms = { uWet: env.uWet, ...gu };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = env.uWet; Object.assign(sh.uniforms, gu);
    worldVaryings(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nvarying vec4 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
    // after worldVaryings' NOISE block (h21, vnoise, fbm), which it appends right after <common>
    sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', GROUND_PARS + '\n#include <uv_pars_fragment>')
      .replace('#include <color_fragment>', GROUND_MAIN)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gRough - 0.06 * vnoise(vWPos.xz * 1.3), 0.04, 1.0);');
  };
  return mat;
}

export class Terrain {
  constructor(hf, scene, env) {
    this.hf = hf; this.scene = scene;
    // ground-class uniforms start empty (uGnd 0) and switch on when the data has arrived
    this.gu = {
      uGF: { value: dummy() }, uGC: { value: dummy() }, uGK: { value: dummy() },
      uGFT: { value: new THREE.Vector4() }, uGFN: { value: new THREE.Vector4(1, 1, 1, 1) }, uGKT: { value: new THREE.Vector4() }, uGKN: { value: new THREE.Vector4(1, 1, 1, 1) },
      uGnd: { value: 0 },
    };
    this.mat = makeTerrainMaterial(env, this.gu);
    this.group = new THREE.Group(); this.group.name = 'terrain'; scene.add(this.group);
    this.cells = new Map();
    this.ci0 = Math.floor(hf.x0 / CHUNK); this.ci1 = Math.floor(hf.x1 / CHUNK);
    this.cj0 = Math.floor(hf.z0 / CHUNK); this.cj1 = Math.floor(hf.z1 / CHUNK);
    this.stats = { builds: 0, tris: 0, groundMs: 0 };
    const t0 = performance.now();
    this.groundReady = loadGroundClasses().then(g => {
      this.gu.uGF.value = g.fineLin; this.gu.uGC.value = g.fineCat; this.gu.uGK.value = g.coarse;
      this.gu.uGFT.value.copy(g.fineT); this.gu.uGFN.value.copy(g.fineN); this.gu.uGKT.value.copy(g.coarseT); this.gu.uGKN.value.copy(g.coarseN);
      this.gu.uGnd.value = 1; this.ground = g.hdr; this.stats.groundMs = Math.round(performance.now() - t0);
    }).catch(e => { console.error('[terrain] ground classes unavailable, built-up ground falls back to plain paving', e); });
  }

  build(ci, cj, lod) {
    const hf = this.hf, step = LODS[lod], seg = CHUNK / step, x0 = ci * CHUNK, z0 = cj * CHUNK;
    const nv = (seg + 1) * (seg + 1), nskirt = seg * 4;
    const pos = new Float32Array((nv + nskirt + 4) * 3), nrm = new Float32Array((nv + nskirt + 4) * 3), surf = new Float32Array((nv + nskirt + 4) * 4);
    const v = new THREE.Vector3();
    let k = 0;
    const put = (x, z, y) => {
      pos[k * 3] = x - x0; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z - z0;
      hf.normal(x, z, v, Math.max(step, 5)); nrm[k * 3] = v.x; nrm[k * 3 + 1] = v.y; nrm[k * 3 + 2] = v.z;
      // surface weights
      let g = 0, f = 0, r = 0, u = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const c = hf.coverAt(x + dx * 5, z + dz * 5);
        if (c === 10) f++; else if (c === 50) u++; else if (c === 60 || c === 80) r++; else g++;
      }
      const slope = 1 - v.y; // 0 flat .. 1 vertical
      r += Math.max(0, (slope - 0.18) * 30);
      surf[k * 4] = g; surf[k * 4 + 1] = f; surf[k * 4 + 2] = r; surf[k * 4 + 3] = u;
      k++;
    };
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const x = x0 + i * step, z = z0 + j * step; put(x, z, hf.height(x, z));
    }
    const idx = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    // skirts: duplicate edge vertices dropped 4 m
    const edge = [];
    for (let i = 0; i < seg; i++) edge.push(i);                              // top row
    for (let j = 0; j < seg; j++) edge.push(j * (seg + 1) + seg);             // right col
    for (let i = seg; i > 0; i--) edge.push(seg * (seg + 1) + i);             // bottom row
    for (let j = seg; j > 0; j--) edge.push(j * (seg + 1));                   // left col
    const sk0 = k;
    for (const e of edge) {
      pos[k * 3] = pos[e * 3]; pos[k * 3 + 1] = pos[e * 3 + 1] - 4 - step * 0.2; pos[k * 3 + 2] = pos[e * 3 + 2];
      nrm.copyWithin(k * 3, e * 3, e * 3 + 3); surf.copyWithin(k * 4, e * 4, e * 4 + 4); k++;
    }
    for (let q = 0; q < edge.length; q++) {
      const a = edge[q], b = edge[(q + 1) % edge.length], sa = sk0 + q, sb = sk0 + (q + 1) % edge.length;
      idx.push(a, b, sa, b, sb, sa);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, k * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm.subarray(0, k * 3), 3));
    geo.setAttribute('aSurf', new THREE.BufferAttribute(surf.subarray(0, k * 4), 4));
    geo.setIndex(idx);
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.position.set(x0, 0, z0); mesh.receiveShadow = true; mesh.castShadow = lod <= 1;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.stats.builds++;
    return mesh;
  }

  // called by streamer; budgetMs limits rebuild work per frame
  update(cam, budgetMs = 4) {
    const t0 = performance.now();
    const px = cam.x, pz = cam.z;
    const want = [];
    for (let cj = this.cj0; cj <= this.cj1; cj++) for (let ci = this.ci0; ci <= this.ci1; ci++) {
      const cx = (ci + 0.5) * CHUNK, cz = (cj + 0.5) * CHUNK;
      const d = Math.max(0, Math.hypot(cx - px, cz - pz) - CHUNK * 0.7);
      const lod = d < 350 ? 0 : d < 900 ? 1 : d < 2200 ? 2 : 3;
      const key = ci + ',' + cj, cur = this.cells.get(key);
      if (!cur || cur.lod !== lod) want.push({ key, ci, cj, lod, d, cur });
    }
    want.sort((a, b) => a.d - b.d);
    for (const w of want) {
      if (performance.now() - t0 > budgetMs && w.cur) break;
      const m = this.build(w.ci, w.cj, w.lod);
      if (w.cur) { this.group.remove(w.cur.mesh); w.cur.mesh.geometry.dispose(); }
      this.group.add(m); this.cells.set(w.key, { mesh: m, lod: w.lod });
      this._mergeDirty = true;
    }
    if (this._mergeDirty && MERGE_FAR) this._mergeFar();
    return want.length;
  }
  // perf 19/12: far chunks (LOD 2/3, no shadow casting) are drawn as one merged mesh per 1 km block (4 x 4 chunks):
  // the same vertices, the same material, ~10x fewer draw calls (terrain was ~600 calls from the city view).
  // Members are hidden, not removed; a block is re-merged when one of its chunks changes LOD. ?tmerge=0 = old path.
  _mergeFar() {
    this._mergeDirty = false;
    const B = 4, blocks = new Map();
    this.blocks = this.blocks || new Map();
    for (const [key, c] of this.cells) {
      const [ci, cj] = key.split(',').map(Number), bk = Math.floor(ci / B) + ',' + Math.floor(cj / B);
      let b = blocks.get(bk); if (!b) blocks.set(bk, b = []);
      b.push([key, c]);
    }
    for (const [bk, list] of blocks) {
      const far = list.filter(([, c]) => c.lod >= 2), sig = far.map(([k, c]) => k + ':' + c.lod + ':' + c.mesh.id).join('|');
      const old = this.blocks.get(bk);
      if (old && old.sig === sig) continue;
      if (old) { this.group.remove(old.mesh); old.mesh.geometry.dispose(); this.blocks.delete(bk); }
      for (const [, c] of list) c.mesh.visible = true;
      if (far.length < 2) continue;
      const [bi, bj] = bk.split(',').map(Number), bx = bi * B * CHUNK, bz = bj * B * CHUNK;
      let nv = 0, ni = 0; for (const [, c] of far) { nv += c.mesh.geometry.attributes.position.count; ni += c.mesh.geometry.index.count; }
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), surf = new Float32Array(nv * 4), idx = new Uint32Array(ni);
      let v0 = 0, i0 = 0;
      for (const [, c] of far) {
        const g = c.mesh.geometry, P = g.attributes.position.array, n = g.attributes.position.count, I = g.index.array, ox = c.mesh.position.x - bx, oz = c.mesh.position.z - bz;
        for (let k = 0; k < n; k++) { pos[(v0 + k) * 3] = P[k * 3] + ox; pos[(v0 + k) * 3 + 1] = P[k * 3 + 1]; pos[(v0 + k) * 3 + 2] = P[k * 3 + 2] + oz; }
        nrm.set(g.attributes.normal.array.subarray(0, n * 3), v0 * 3); surf.set(g.attributes.aSurf.array.subarray(0, n * 4), v0 * 4);
        for (let k = 0; k < I.length; k++) idx[i0 + k] = I[k] + v0;
        v0 += n; i0 += I.length; c.mesh.visible = false;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
      geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, this.mat); mesh.name = 'terrain:block:' + bk;
      mesh.position.set(bx, 0, bz); mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      this.group.add(mesh); this.blocks.set(bk, { mesh, sig });
    }
  }
}
