import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { makeLUT, LUTShader } from './look.js';
import { MOBILE } from '../core/device.js';

// HDR chain: scene (half-float) -> bloom -> grade/vignette (+ light mist) -> ACES output.
const Grade = {
  uniforms: { tDiffuse: { value: null }, uCon: { value: 1.08 }, uVig: { value: 0.28 }, uSat: { value: 1.04 }, uWarm: { value: 0.0 }, uTime: { value: 0 }, uExp: { value: 0.6 }, uKnee: { value: 1.6 }, uRoll: { value: 2.2 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat, uWarm, uTime, uCon, uExp, uKnee, uRoll; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb *= mix(vec3(1.0), vec3(1.05,1.0,0.93), uWarm);
      // gentle filmic contrast in scene-linear (pivot ~0.18), cool shadows / warm highlights split-tone
      c.rgb = max(c.rgb, 0.0); c.rgb = 0.18 * pow(c.rgb / 0.18, vec3(uCon));
      float sh = 1.0 - smoothstep(0.0, 0.25, l), hi = smoothstep(0.4, 1.6, l);
      c.rgb *= mix(vec3(1.0), vec3(0.97, 1.0, 1.04), sh * 0.6) * mix(vec3(1.0), vec3(1.03, 1.0, 0.97), hi * 0.5);
      vec2 d = vUv-0.5; c.rgb *= 1.0 - uVig*dot(d,d)*1.6;
      // package B: highlight shoulder in exposed units (OutputPass applies ACES with toneMappingExposure afterwards).
      // Above uKnee the peak channel is rolled off towards uKnee+uRoll, hue kept, so lit shop interiors, the bay window
      // and the sky round the sun keep some gradation instead of clipping to flat white.
      float pk = max(max(c.r, c.g), c.b) * uExp;
      if (pk > uKnee) { float e = pk - uKnee; c.rgb *= (uKnee + e / (1.0 + e / uRoll)) / pk; }
      float n = fract(sin(dot(vUv*vec2(1920.0,1080.0)+uTime, vec2(12.9898,78.233)))*43758.5453);
      c.rgb += (n-0.5)*0.012;
      gl_FragColor = c; }`,
};

export class Post {
  constructor(renderer, scene, camera, atmo) {
    this.renderer = renderer; this.atmo = atmo;
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 });   // phone: no MSAA on the HDR target (memory + bandwidth)
    this.composer = new EffectComposer(renderer, rt);
    // perf 20/12: GTAO used to re-render the whole scene into its own normal+depth target (~400 extra draw calls per frame,
    // the cost of a second main pass). The main pass now keeps its depth (resolved from MSAA into a depth texture) and GTAO
    // reconstructs normals from it (GTAOPass NORMAL_VECTOR_TYPE 0), the usual approach in console engines. ?aoreuse=0 = old pass.
    this.aoReuse = !/[?&]aoreuse=0/.test(location.search);
    if (this.aoReuse) for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) { t.depthTexture = new THREE.DepthTexture(t.width, t.height); t.depthTexture.type = THREE.UnsignedIntType; }
    this.composer.addPass(new RenderPass(scene, camera));
    // Half-float overflow (sun disc seen from altitude can exceed 65504) produces Inf, which the bloom
    // blur spreads to NaN across the whole frame. Clamp before bloom.
    this.sanitize = new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: Grade.vertexShader,
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv);
          if (any(isnan(c)) || any(isinf(c))) c = vec4(1.0);
          c = clamp(c, 0.0, 14.0);   // package B: was 200; the sun halo fed the bloom blur a milky veil over half the frame (TCĐ into the sun). 14 x 0.6 exposure is already past ACES white.
          gl_FragColor = vec4(c.rgb, 1.0); }`,
    });
    // Ground-truth ambient occlusion (contact shadows under eaves, balconies, cars, people). ?ao=0 disables.
    // Measured cost at 1024x768 (hero street, browser pane GPU): ~15 ms/frame without, ~27 ms with — so by default a
    // governor drops AO if frames stay slow; ?ao=1 forces it on, ?ao=0 off.
    const aoQ = new URLSearchParams(location.search).get('ao');
    this.aoOn = aoQ !== '0' && (!MOBILE || aoQ === '1'); this.aoForced = aoQ === '1'; this.slowT = 0; this.ftAvg = 16;   // phone: no GTAO
    if (this.aoOn) {
      this.ao = new GTAOPass(scene, camera, innerWidth, innerHeight, undefined,
        { radius: 0.9, distanceExponent: 1.6, thickness: 1.5, scale: 1.0, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false },
        { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
      this.ao.blendIntensity = 0.85;
      if (this.aoReuse) this.ao.setGBuffer(this.composer.renderTarget1.depthTexture);
      this.composer.addPass(this.ao);
    }
    this.composer.addPass(this.sanitize);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.25, 0.4, 8.0); // high HDR threshold: only lamps, glints, sun
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(Grade); this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    // look-AB: display LUT after the (single) ACES + sRGB OutputPass; display values in and out (see look.js header).
    // Only enabled while the look is on (atmo.look.on && atmo.look.lutOn): ?grade=0 or ?lut=0 leave the chain as before.
    this.lutPass = new ShaderPass(LUTShader); this.lutPass.uniforms.tLut.value = makeLUT(32); this.lutPass.enabled = false;
    this.composer.addPass(this.lutPass);
    this.enabled = true;
    // Shadow maps once per frame (quick win after package C). With shadowMap.autoUpdate on, every renderer.render()
    // of the main scene redraws the sun's shadow map: RenderPass AND the GTAO normal pass, i.e. twice per frame.
    // autoUpdate stays off and render() below sets needsUpdate = true exactly once per frame, right before the
    // composer; the first scene render (RenderPass) consumes it, so the map is still redrawn every frame (sun, cars,
    // people move) and the GTAO normal pass reuses it. Renders made outside post.render (lake reflection in
    // water.js, QA masks, impostor bakes) reuse the last map. ?shadowonce=0 (or post.shadowOnce = false) = old path.
    this.shadowOnce = new URLSearchParams(location.search).get('shadowonce') !== '0';
    renderer.shadowMap.autoUpdate = !this.shadowOnce;
  }
  setSize(w, h) { this.composer.setSize(w, h); }
  render(dt, state) {
    const a = this.atmo;
    this.grade.uniforms.uTime.value += dt;
    if (this.ao && this.ao.enabled && !this.aoForced && dt > 0) {
      this.ftAvg += (dt * 1000 - this.ftAvg) * 0.05;
      this.slowT = this.ftAvg > 24 ? this.slowT + dt : 0;
      if (this.slowT > 4) { this.ao.enabled = false; console.info('[post] GTAO disabled by frame-time governor (avg ' + this.ftAvg.toFixed(1) + ' ms); add ?ao=1 to force'); }
    }
    this.grade.uniforms.uWarm.value = THREE.MathUtils.clamp((0.62 - a.uSunDir.value.y) * 2.2, 0, 1)   /* package B: warm grade from mid-afternoon (was 0.45 - y) */ * (1 - a.uNight.value) * (1 - a.w.cloud);
    this.grade.uniforms.uSat.value = 1.1 - a.w.cloud * 0.14 - a.w.mist * 0.1; this.grade.uniforms.uCon.value = 1.13 - a.w.cloud * 0.05;
    // package B: night bloom was strength 0.47 / threshold 1.0 (whole lit arcade bloomed into a white haze). Threshold is
    // now in exposed units so it tracks exposure, and only real light sources (lamp heads, neon, festoons) pass it.
    const ex = this.renderer.toneMappingExposure, nb = Math.max(a.uNight.value, state.interior);
    this.bloom.strength = 0.07 + 0.25 * a.uNight.value + 0.15 * state.interior;
    this.bloom.threshold = (6.0 - 3.0 * nb) / Math.max(ex, 0.05);   // exposed units: day 6.0 (linear ~10), night 3.0 (was ~1.36)
    this.grade.uniforms.uExp.value = ex;
    // look-AB graded post (atmo.look.on): plan start values. Bloom threshold 1.35 in exposed linear units, strength 0.10 by
    // day -> 0.18 at blue hour / night (soft halo round real light sources only); restrained saturation; softer highlight
    // shoulder (knee 1.25, roll 1.6) so lit rooms and the afterglow keep gradation; lighter vignette.
    const L = a.look, G = this.grade.uniforms;
    if (L && L.on) {
      const g = 1 - L.w.day, P = L.gradeParams();   // look-AB2: separate blue-hour / night sets (look.js GRADE_SETS)
      // by day (g = 0) the old threshold stays (sunlit walls exceed 1.35 exposed and would bloom into a veil)
      this.bloom.strength = THREE.MathUtils.lerp(0.10, P.bloom, g) + 0.05 * state.interior;
      this.bloom.threshold = THREE.MathUtils.lerp(this.bloom.threshold, 1.35 / Math.max(ex, 0.05), g);
      G.uSat.value = THREE.MathUtils.lerp(G.uSat.value, P.sat, g); G.uCon.value = THREE.MathUtils.lerp(G.uCon.value, P.con, g);
      G.uKnee.value = 1.25; G.uRoll.value = 1.6; G.uVig.value = THREE.MathUtils.lerp(0.2, P.vig, g);
      const gw = (L.goldW || 0) * (1 - g), D = L.G.gd;   // look-AB2 golden-hour set (day rig, low sun)
      if (gw > 1e-3 && D) { G.uSat.value = THREE.MathUtils.lerp(G.uSat.value, D.sat, gw); G.uCon.value = THREE.MathUtils.lerp(G.uCon.value, D.con, gw);
        G.uVig.value = THREE.MathUtils.lerp(G.uVig.value, D.vig, gw); this.bloom.strength = THREE.MathUtils.lerp(this.bloom.strength, D.bloom, gw); }
      // 2026-12-19 sunset styles: the gold horizon / cloud core is scene-linear 2-3.6, above the twilight threshold (1.35),
      // so the bloom smeared a brown-orange veil over the whole frame (sau mưa). Only the sun disc and lamps may bloom.
      if (L.ssW) this.bloom.threshold = Math.max(this.bloom.threshold, 4.5 / Math.max(ex, 0.05));
    } else { G.uKnee.value = 1.6; G.uRoll.value = 2.2; G.uVig.value = 0.28; }
    this.lutPass.enabled = !!(L && L.on && L.lutOn);
    const sm = this.renderer.shadowMap;   // once per frame, before the composer (see constructor)
    if (this.shadowOnce) { sm.autoUpdate = false; sm.needsUpdate = true; } else sm.autoUpdate = true;
    if (this.ao && this.aoReuse) {   // RenderPass draws into readBuffer (ping-pong): point GTAO at that one's depth
      const d = this.composer.readBuffer.depthTexture, A = this.ao;
      if (A.depthTexture !== d) { A.depthTexture = d; A.gtaoMaterial.uniforms.tDepth.value = d; A.pdMaterial.uniforms.tDepth.value = d; A.depthRenderMaterial.uniforms.tDepth.value = d; }
    }
    if (this.enabled) this.composer.render(dt); else this.renderer.render(this.composer.passes[0].scene, this.composer.passes[0].camera);
  }
}
