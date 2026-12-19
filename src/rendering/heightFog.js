import * as THREE from 'three';

// Height-aware fog for every built-in material (and custom shaders that include the fog chunks).
// Distance fog (exp2) + an exponential valley layer that pools below ~1470 m (Đà Lạt's lakes/valleys sit at
// ~1450-1480 m, ridges at 1500-1600 m). Three only uploads fogColor/fogDensity per material, so the valley
// strength is packed into fogDensity's integer part: fogDensity = distanceDensity (fraction < 1) + valleyLevel (0..40).
// Atmosphere.encodeFog() does the packing. World position is rebuilt from mvPosition (works for instancing too).
// package B: was y0 1470 / scale 32, which put ~57 % of the valley density on the market floor (~1489 m) and turned
// the whole city white. Now the layer hugs the lake (~1471 m) and the valleys below (1440-1465 m).
export const VALLEY = { y0: 1462.0, scale: 15.0, perLevel: 0.00026 };

THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogLv = floor(fogDensity);
    float fogD = fogDensity - fogLv;
    float fogDv = fogLv * ${VALLEY.perLevel.toFixed(6)};
    float hfYc = cameraPosition.y - ${VALLEY.y0.toFixed(1)}, hfYp = vFogWorld.y - ${VALLEY.y0.toFixed(1)};
    float hfA = exp(-max(hfYc, 0.0) / ${VALLEY.scale.toFixed(1)}), hfB = exp(-max(hfYp, 0.0) / ${VALLEY.scale.toFixed(1)});
    float hfDy = hfYp - hfYc;
    float fogMean = abs(hfDy) > 0.5 ? clamp((hfA - hfB) * ${VALLEY.scale.toFixed(1)} / hfDy, 0.0, 1.0) : hfA;
    float fogFactor = 1.0 - exp( - fogD * fogD * vFogDepth * vFogDepth - fogDv * vFogDepth * fogMean );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
