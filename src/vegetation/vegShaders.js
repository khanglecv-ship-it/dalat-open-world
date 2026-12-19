import * as THREE from 'three';
import { NOISE } from '../rendering/glsl.js';
import { STATE_DU } from './vegAtlas.js';

// Materials for the instanced vegetation bands. Instances are plain InstancedBufferGeometry attributes
//   aP = (x, y, z, u)       base position on the ground, u = per-tree random in [0,1)
//   aS = (w, h, rot, flags) crown width / height in metres, yaw, flags (1 whitewashed trunk, 2 smooth cherry bark)
// The transform, wind sway, distance-band selection (per-tree jittered edge, so near/mid/far never overlap or gap)
// and the mai anh đào bloom state are evaluated in the vertex shader, so one draw call covers a whole band.
//
// uniforms shared by every band: uEye (camera), uBloom (fraction of cherries flowering), uLeafy (fraction of the
// non-flowering rest still in leaf, others bare), uDaquy (fraction of dã quỳ in flower), uShadowC/uShadowR (only
// trees this close to the sun-shadow centre are drawn into the shadow map).

const DECL = /* glsl */`
attribute vec4 aP; attribute vec4 aS;
uniform vec3 uEye; uniform vec4 uBand; uniform float uBloom; uniform float uLeafy; uniform float uDaquy;
uniform float uTime; uniform float uWet; uniform vec3 uShadowC; uniform float uShadowR;
float vegJit(){ return fract(aP.w * 7.31) * 2.0 - 1.0; }
bool vegInBand(){ float d = distance(uEye, aP.xyz), j = vegJit(); return d >= uBand.x + j * uBand.z && d < uBand.y + j * uBand.w; }
float vegCherryState(){ return aP.w < uBloom ? 0.0 : (aP.w < uBloom + (1.0 - uBloom) * uLeafy ? 1.0 : 2.0); }
vec3 vegRot(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
`;

const INST_DECL = DECL + /* glsl */`
attribute vec3 aVeg;
vec3 vegPos(){
  vec3 p = vegRot(position * vec3(aS.x, aS.y, aS.x), aS.z);
  float ph = aP.x * 0.05 + aP.z * 0.07, y2 = position.y * position.y;
  float amp = (0.10 + 0.25 * uWet) * (aS.y / 20.0) * y2;
  vec2 sw = vec2(sin(uTime * 0.9 + ph), 0.7 * cos(uTime * 0.7 + ph * 1.3)) * amp;
  if (aVeg.x < -0.5) { float fl = sin(uTime * 2.9 + dot(position, vec3(41.0, 23.0, 37.0)) + ph); sw += vec2(fl, -0.7 * fl) * (0.02 + 0.03 * uWet) * position.y; }
  p.xz += sw;
  return p + aP.xyz;
}
`;

const UV_STATE = /* glsl */`
#include <uv_vertex>
#ifdef USE_MAP
  if (aVeg.z > 0.5) vMapUv.x += (aVeg.z < 1.5 ? vegCherryState() : (aP.w < uDaquy ? 0.0 : 1.0)) * ${STATE_DU.toFixed(6)};
#endif
`;

function shared(U, sh, band) {
  for (const k of ['uEye', 'uBloom', 'uLeafy', 'uDaquy', 'uTime', 'uWet', 'uShadowC', 'uShadowR']) sh.uniforms[k] = U[k];
  sh.uniforms.uBand = band;
}

// MeshStandardMaterial for near/mid models (atlas texture, vertex colours, alpha-to-coverage cut-outs)
export function instMaterial(tex, U, band) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
  m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    shared(U, sh, band);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + INST_DECL + '\nvarying vec3 vVeg; varying float vVegH; varying float vWash; varying float vFlags;')
      .replace('#include <uv_vertex>', UV_STATE)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        bool vegOn = vegInBand();
        vec3 objectNormal = normalize(vegRot(normal / vec3(aS.x, aS.y, aS.x), aS.z));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = vegOn ? vegPos() : aP.xyz;
        vVeg = aVeg; vVegH = aVeg.y * aS.y; vFlags = aS.w;
        // whitewash band 1.2-1.5 m above ground (varies per tree)
        vWash = (aVeg.x > -0.5 && mod(aS.w, 2.0) > 0.5) ? (position.y * aS.y - 0.35) / (1.2 + 0.3 * fract(aP.w * 5.31)) : 99.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE + /* glsl */`
        varying vec3 vVeg; varying float vVegH; varying float vWash; varying float vFlags;
        float vegPN(vec2 p, float per){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          float a = h21(vec2(mod(i.x, per), i.y)), b = h21(vec2(mod(i.x + 1.0, per), i.y));
          float c = h21(vec2(mod(i.x, per), i.y + 1.0)), d = h21(vec2(mod(i.x + 1.0, per), i.y + 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }`)
      .replace('#include <map_fragment>', /* glsl */`
        #ifdef USE_MAP
          vec2 vegDx = dFdx(vMapUv * 1024.0), vegDy = dFdy(vMapUv * 1024.0);
          float vegMip = max(0.0, 0.5 * log2(max(dot(vegDx, vegDx), dot(vegDy, vegDy))));
          vec4 texelColor = texture2D(map, vMapUv);
          if (vVeg.x > -0.5) {
            // bark: P. kesiya = thick plates split by dark fissures; cherry (flag 2) = smooth with horizontal lenticels
            float bu = vVeg.x, bh = vVegH;
            float n2 = vegPN(vec2(bu * 16.0, bh * 2.6), 16.0);
            vec3 bark;
            if (mod(floor(vFlags * 0.5 + 0.01), 2.0) > 0.5) {
              float len = smoothstep(0.78, 0.9, vegPN(vec2(bu * 22.0, bh * 11.0), 22.0));
              bark = vec3(1.0 - 0.4 * len) * (0.9 + 0.2 * n2);
            } else {
              float n1 = vegPN(vec2(bu * 7.0, bh * 0.75), 7.0);
              float pl = smoothstep(0.36, 0.62, n1 * 0.7 + n2 * 0.3);
              bark = mix(vec3(0.38, 0.36, 0.38), vec3(1.14, 1.0, 0.92), pl) * (0.88 + 0.24 * n2);
            }
            texelColor = vec4(bark, 1.0);
          } else {
            texelColor.a *= 1.0 + vegMip * 0.3;   // keep cut-out coverage in distant mips
          }
          diffuseColor *= texelColor;
        #endif`)
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        if (vVeg.x < -0.5 && mod(floor(vFlags * 0.25 + 0.01), 2.0) > 0.5) diffuseColor.rgb *= vec3(0.95, 1.12, 0.55);   // willow tint
        if (vWash < 1.0 + 0.05 * sin(vVeg.x * 37.7)) diffuseColor.rgb = vec3(0.80, 0.80, 0.76) * (0.92 + 0.08 * vegPN(vec2(vVeg.x * 30.0, vVegH * 8.0), 30.0));`)
      // foliage cards carry bent (crown-shaped) normals: do not flip them on back faces
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  m.customProgramCacheKey = () => 'veg-inst-1';
  return m;
}

// depth material for the sun shadow map (same transform; only trees near the shadow centre are drawn)
export function instDepthMaterial(U, band) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    shared(U, sh, band);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + INST_DECL)
      .replace('#include <uv_vertex>', UV_STATE)
      .replace('#include <begin_vertex>', /* glsl */`
        bool vegOn = vegInBand() && distance(aP.xz, uShadowC.xz) < uShadowR;
        vec3 transformed = vegOn ? vegPos() : aP.xyz;`);
  };
  m.customProgramCacheKey = () => 'veg-depth-1';
  return m;
}

// Far band: camera-facing (cylindrical, tilted back with elevation) impostor cards from the baked atlas.
// aS = (width m, height m, frame, flags). uFrames[f] = uv rect, uFrameY[f] = base offset (fraction of height).
export function farMaterial(tex, U, band, frames) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.92, metalness: 0, side: THREE.FrontSide });
  const uFrames = { value: frames.map(f => new THREE.Vector4(...f.rect)) }, uFrameY = { value: frames.map(f => f.y0n) };
  m.userData.uFrames = uFrames; m.userData.uFrameY = uFrameY;
  m.onBeforeCompile = (sh) => {
    shared(U, sh, band);
    sh.uniforms.uFrames = uFrames; sh.uniforms.uFrameY = uFrameY;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + DECL + `\nuniform vec4 uFrames[${frames.length}]; uniform float uFrameY[${frames.length}]; varying vec3 vTint;`)
      .replace('#include <uv_vertex>', /* glsl */`
        #include <uv_vertex>
        int vegF = int(aS.z + 0.5);
        if (vegF == 4) vegF += int(vegCherryState());
        vec4 vegR4 = uFrames[vegF];
        vec2 vegUV = uv; if (fract(aP.w * 3.7) > 0.5) vegUV.x = 1.0 - vegUV.x;
        #ifdef USE_MAP
          vMapUv = vegR4.xy + vegUV * vegR4.zw;
        #endif
        vTint = vec3(0.84 + 0.3 * fract(aP.w * 13.7));
        if (vegF < 4) vTint *= vec3(0.82, 0.86, 0.84);   // package E: pines darker / greyer than broadleaf at range
        if (mod(floor(aS.w * 0.25 + 0.01), 2.0) > 0.5) vTint *= vec3(0.95, 1.12, 0.55);   // willow tint`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        vec3 vegTo = uEye - aP.xyz;
        float vegHd = max(length(vegTo.xz), 1e-3);
        vec2 vegH = vegTo.xz / vegHd;
        vec3 vegRt = vec3(vegH.y, 0.0, -vegH.x);
        float vegEl = atan(vegTo.y, vegHd) * 0.6;
        vec3 vegUp = vec3(-vegH.x * sin(vegEl), cos(vegEl), -vegH.y * sin(vegEl));
        vec3 objectNormal = normalize(vegRt * (position.x * 1.3) + vec3(0.0, position.y * 0.9 - 0.1, 0.0) + vec3(vegH.x, 0.0, vegH.y) * 0.8);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = aP.xyz;
        if (vegInBand()) transformed = aP.xyz + vegUp * ((position.y + uFrameY[vegF]) * aS.y) + vegRt * (position.x * aS.x);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <map_fragment>', /* glsl */`
        #ifdef USE_MAP
          vec2 vegDx = dFdx(vMapUv * vec2(1024.0, 512.0)), vegDy = dFdy(vMapUv * vec2(1024.0, 512.0));
          float vegMip = max(0.0, 0.5 * log2(max(dot(vegDx, vegDx), dot(vegDy, vegDy))));
          vec4 texelColor = texture2D(map, vMapUv);
          texelColor.a *= 1.0 + vegMip * 0.45;   // package E: keep distant pine clumps opaque (ridges read bald before)
          diffuseColor *= texelColor;
          diffuseColor.rgb *= vTint;
        #endif`);
  };
  m.customProgramCacheKey = () => 'veg-far-2';
  return m;
}
