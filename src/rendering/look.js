import * as THREE from 'three';

// look-AB stage B (2026-12-15): art direction "DA LAT — MOIST BLUE HOUR" (references/32_tcd_realism/AGREED_LOOK_PLAN.md).
// Lighting with depth, NOT a darker image: a cool sky/skylight key and a warm street bounce from below, a muted
// orange/pink horizon -> desaturated violet -> cool blue sky, low valley mist + distant blue haze, softer bloom, a
// restrained display LUT. Everything here is applied ON TOP of the old atmosphere response and only while the look is
// on, so ?grade=0 (or QA.atmo.look.on = false) runs the old code path unchanged.
//
// Colour management / order (checked, nothing is applied twice):
//   scene (linear, half-float RT, materials do NOT tone-map into a render target) -> GTAO -> sanitize -> bloom
//   -> grade (scene-linear: contrast, saturation, split tone, highlight roll-off) -> OutputPass (ACES Filmic with
//   toneMappingExposure + sRGB encode: the ONLY tone map and the ONLY colour-space conversion) -> LUT pass (display sRGB
//   in, display sRGB out, plain ShaderPass without tonemapping/colorspace chunks, so the screen write adds nothing).
//
// Palette values are display sRGB art targets. Sky colours are converted to scene-linear radiance by inverting the
// exact three.js ACESFilmic curve at the current exposure, so the sky lands on the palette before grade/LUT.

const URLP = new URLSearchParams(location.search);
export const PALETTE = {
  sky: ['#E6A17E', '#A77D9A', '#59647E', '#28354B', '#172536'],          // horizon glow -> violet -> blue -> deep -> zenith
  light: ['#FFB45F', '#FFD49A', '#FFF0D6', '#D9E8FF', '#B9E5D5'],
  material: ['#252B2D', '#56534D', '#77736A', '#493C32', '#303B3B'],
};
// look-AB2 (2026-12-15, GATE_AB_DECISION.md deliverable A): SEPARATE post grade for blue hour and for 21:00 night,
// blended by the twilight/night phase weights (W.tw vs W.night; by day the old values stay). Exposure and LUT unchanged.
//   sat = grade saturation (scene-linear, around luminance), con = contrast around 0.18, bloom = UnrealBloom strength,
//   vig = vignette amount. 'ab1' = the look-AB values (gate input) for A/B: ?gradeset=ab1 (also restores the ab1 sky).
// Chosen values and why: references/32_tcd_realism/LOOK_AB2_REPORT.md. Live: QA.atmo.look.G.tw / .nt.
export const GRADE_SETS = {
  ab1: { tw: { sat: 0.94, con: 1.05, bloom: 0.18, vig: 0.20 }, nt: { sat: 0.94, con: 1.05, bloom: 0.18, vig: 0.20 } },
  ab2: { tw: { sat: 0.92, con: 1.03, bloom: 0.12, vig: 0.10 }, nt: { sat: 0.91, con: 1.04, bloom: 0.15, vig: 0.10 },
         gd: { sat: 0.97, con: 1.04, bloom: 0.10, vig: 0.12 } },   // gd = golden hour (late afternoon, sun < ~20 deg), owner priority 2026-12-15   // final picks 2026-12-15 (sheets: screenshots/look/ab2/iter/sheet_*.jpg)
};
// look-AB2 blue-hour sky dome palette (display sRGB targets, sky dome only; the light rig keeps PALETTE.sky):
// muted warm horizon band -> warm grey (was violet #A77D9A, then grey-rose #978891) -> blue-grey -> slate -> zenith. Less purple, more grey-blue.
export const SKY2 = ['#D29A74', '#938A87', '#5B6B88', '#31425E', '#1F2D46'];
// time-of-day presets (?tod=bluehour|night|golden, atmo.setTod(name)). Hours for Đà Lạt mid-December (sunset ~17:39):
// 17.95 h = sun ~4.5 deg below the horizon (civil twilight, "blue hour"), 21.0 h = the video's filming time.
// 2026-12-19 SUNSET STYLES ("hoàng hôn Đà Lạt y chang thực tế"): 4 real sunset types measured from 19 Threads photos
// (20/11-17/12/2026, references/42_dalat_sunset/SOURCES.md has every file, source and the measured band colours).
// While atmo.sunset is set, the sky dome draws the style sky + its own cloud type, and the light rig is TINTED toward
// the style (hue only, luminance kept, so exposure and the tuned intensities stay). Key H cycles the styles, T/B/N clear it.
//   sky  = 6 display-sRGB stops TOWARD the sun: horizon, 3 deg, 10 deg, 25 deg, 50 deg, zenith (measured medians)
//   away = the same stops on the side away from the sun (estimated: the photos all face the sun -> INFERRED)
//   cloud.type 1 mackerel altocumulus lit from below, 2 thin stratus streaks + faint cirrus, 3 almost clear, 4 heavy deck + gold slit
//   cloud colours: lit (toward sun), lit2 (overhead / pink side), dark (dense cores), away (side away from the sun), band (low dark band)
export const SUNSET = {
  chay: { hour: 17.75, weather: 'clear', label: 'Hoàng hôn cháy',            // 01-04 (08/12), 09, 10: sun ~1 deg below
    sky:  ['#C8906E', '#8A8A90', '#6E7E8E', '#5E7080', '#526478', '#46566C'],   // clear sky between the clouds: blue-grey, pale gold only at the horizon (the orange is in the CLOUDS)
    away: ['#8A8890', '#7C8088', '#707A86', '#647080', '#5A687A', '#4E5E72'],
    glow: '#FFB238', disc: 0,
    cloud: { type: 1, cov: 0.8, lit: '#FF8C2A', lit2: '#F07038', dark: '#5C5A65', away: '#A87478', band: '#4C4650' },
    sun: '#FF9650', sunK: 1.0, amb: 0.62, hemi: '#B08A98', hemiK: 1.0, ground: '#8A5A3C', haze: '#4E5468', fogK: 1.0, lamps: 0.45 },
  pastel: { hour: 17.4, weather: 'clear', label: 'Hoàng hôn pastel',         // 05-06 (17/12), 18-19: sun ~3 deg up
    sky:  ['#FCA820', '#F8A850', '#E8A898', '#B0A8C8', '#94A0CC', '#8494C4'],   // ref 18 (lake lawn): saturated gold band -> peach -> rose -> lavender-grey
    away: ['#E0B0A0', '#C8AAB0', '#B0A8C0', '#A0A4C4', '#9098C0', '#8490BC'],
    glow: '#FFB838', disc: 1,
    cloud: { type: 2, cov: 0.32, lit: '#FFB070', lit2: '#F09A9A', dark: '#B4A0A8', away: '#D4B8BC', band: '#C6A0A0' },
    sun: '#FFC27A', sunK: 1.0, amb: 0.9, hemi: '#B8B6C4', hemiK: 1.0, ground: '#A07A58', haze: '#A89890', fogK: 1.0, lamps: 0.12 },
  hong: { hour: 17.95, weather: 'clear', label: 'Hoàng hôn hồng tím',        // 07-08 (15/12), 15, 17: sun ~4.5 deg below
    sky:  ['#F08870', '#E48890', '#B88AA0', '#8C8CAC', '#7680A4', '#5E6890'],
    away: ['#B090A8', '#A090AC', '#8C8AAC', '#7C80A8', '#6A74A0', '#566088'],
    glow: '#FF9A7A', disc: 0,
    cloud: { type: 3, cov: 0.24, lit: '#E87C84', lit2: '#D88AA4', dark: '#4C405D', away: '#8A6E98', band: '#5A4868' },   // 42-45 (29/11/25 lake): thin magenta-lit streaks
    sun: '#F0A0A8', sunK: 1.0, amb: 0.62, hemi: '#9A7CA8', hemiK: 1.0, ground: '#6E4C3C', haze: '#5A4E6A', fogK: 1.0, lamps: 0.9 },
  xam: { hour: 17.55, weather: 'afterrain', label: 'Hoàng hôn sau mưa',      // 11, 13 (20/11), 38-41 (01/11), 20-24 (city from the hill): grey deck + gold slit
    sky:  ['#C88A00', '#D89800', '#C88800', '#5A5C70', '#565A70', '#5E6A88'],
    away: ['#B0907A', '#C09060', '#A08070', '#5C5C6C', '#585C70', '#5E6A88'],
    glow: '#C08000', disc: 0,
    cloud: { type: 4, cov: 0.9, lit: '#C8743E', lit2: '#8E5C46', dark: '#3E363C', away: '#5A5058', band: '#5E5464' },
    sun: '#FFB060', sunK: 0.55, amb: 0.62, hemi: '#9A8C94', hemiK: 1.0, ground: '#6E5A48', haze: '#4E4E62', fogK: 1.0, lamps: 0.6 },
  ngusac: { hour: 17.7, weather: 'clear', label: 'Hoàng hôn ngũ sắc',        // 30-37 (pine forest camp), 33/36: deep blue sky + pink/orange cirrus-altocumulus streaks
    sky:  ['#F0A060', '#C8A0A8', '#94A4C8', '#7A96CC', '#6888C8', '#587CC0'],
    away: ['#B0C0D8', '#A0B4D4', '#8CA6D0', '#7A98CC', '#6A8AC6', '#5A7EBE'],
    glow: '#F4A464', disc: 0,
    cloud: { type: 5, cov: 0.62, lit: '#F2A066', lit2: '#E08AA4', dark: '#7A6A98', away: '#C095B0', band: '#4A4A5E' },
    sun: '#FF9C64', sunK: 1.0, amb: 0.62, hemi: '#A090B8', hemiK: 1.0, ground: '#7A5A44', haze: '#5A6888', fogK: 1.0, lamps: 0.45 },
  tim: { hour: 18.08, weather: 'clear', label: 'Hoàng hôn tím',             // 25-29 (city + Langbiang from a hill): even lavender dusk, ~6 deg below
    sky:  ['#C29AC6', '#B490C8', '#A888C4', '#9C80BE', '#7C6CB0', '#5A5296'],
    away: ['#A08AC0', '#9C86C0', '#9682BE', '#8C7CBA', '#7468AC', '#544E92'],
    glow: '#D8A0C0', disc: 0,
    cloud: { type: 3, cov: 0.06, lit: '#C898C8', lit2: '#B890C4', dark: '#6A5A8A', away: '#9A86B8', band: '#5E5280' },
    sun: '#C8A0D0', sunK: 0.8, amb: 0.66, hemi: '#9C88C0', hemiK: 1.0, ground: '#5E4A40', haze: '#5E5888', fogK: 1.0, lamps: 1.0 },
};
export const SUNSET_ORDER = ['chay', 'pastel', 'ngusac', 'hong', 'tim', 'xam'];
export const TOD = {
  bluehour: { hour: 17.95, weather: 'afterrain' },
  night:    { hour: 21.0, weather: 'cloudy' },
  golden:   { hour: 17.15, weather: 'clear' },   // look-AB2: was 16.9 (sun ~10 deg read as afternoon); 17.15 h = sun ~6 deg, warm and long shadows
  // 2026-12-19 sunset styles (?tod=hh_chay ...): hour + weather + the style
  hh_chay:   { hour: SUNSET.chay.hour, weather: SUNSET.chay.weather, sunset: 'chay' },
  hh_pastel: { hour: SUNSET.pastel.hour, weather: SUNSET.pastel.weather, sunset: 'pastel' },
  hh_hong:   { hour: SUNSET.hong.hour, weather: SUNSET.hong.weather, sunset: 'hong' },
  hh_xam:    { hour: SUNSET.xam.hour, weather: SUNSET.xam.weather, sunset: 'xam' },
  hh_ngusac: { hour: SUNSET.ngusac.hour, weather: SUNSET.ngusac.weather, sunset: 'ngusac' },
  hh_tim:    { hour: SUNSET.tim.hour, weather: SUNSET.tim.weather, sunset: 'tim' },
};

// ---- three.js r187 ACESFilmicToneMapping, CPU copy (for palette inversion)
function acesRGB(r, g, b, exposure) {
  const k = exposure / 0.6; r *= k; g *= k; b *= k;
  const i0 = 0.59719 * r + 0.35458 * g + 0.04823 * b, i1 = 0.07600 * r + 0.90834 * g + 0.01566 * b, i2 = 0.02840 * r + 0.13383 * g + 0.83777 * b;
  const f = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  const a0 = f(i0), a1 = f(i1), a2 = f(i2);
  const sat = (v) => Math.min(1, Math.max(0, v));
  return [sat(1.60475 * a0 - 0.53108 * a1 - 0.07367 * a2), sat(-0.10208 * a0 + 1.10813 * a1 - 0.00605 * a2), sat(-0.00327 * a0 - 0.07276 * a1 + 1.07602 * a2)];
}
const s2l = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
// display sRGB hex -> scene-linear radiance that ACES(exposure) maps onto it (fixed-point per channel, 40 steps)
// 2026-12-19: robust inverse. The old 40-step multiplicative solve diverged for saturated blues that lie outside the
// ACES output gamut (#587CC0 -> G 5.39: the whole sunset 'ngũ sắc' went neon green through the env dome). Now:
// damped steps, a clamp, a convergence check, and if the target is out of gamut it is desaturated toward its own
// luminance in 10 % steps until it is reachable (= the closest displayable colour). Results are cached.
const _sfdCache = new Map();
export function sceneFromDisplay(hex, exposure, out = new THREE.Color()) {
  const key = hex + '|' + exposure.toFixed(4), hit = _sfdCache.get(key);
  if (hit) return out.setRGB(hit[0], hit[1], hit[2], THREE.LinearSRGBColorSpace);
  const c = new THREE.Color(hex), T0 = [s2l(c.r), s2l(c.g), s2l(c.b)].map(v => Math.max(v, 1e-4));
  const Yt = 0.2126 * T0[0] + 0.7152 * T0[1] + 0.0722 * T0[2];
  let best = null, bestErr = 1e9;
  for (let s = 0; s <= 10; s++) {
    const T = T0.map(v => v + (Yt - v) * s * 0.1);
    let x = T.map(v => v * 0.8);
    for (let it = 0; it < 80; it++) { const y = acesRGB(x[0], x[1], x[2], exposure); x = x.map((v, i) => Math.min(64, Math.max(1e-5, v * Math.pow(T[i] / Math.max(y[i], 1e-5), 0.5)))); }
    const y = acesRGB(x[0], x[1], x[2], exposure);
    const err = Math.max(...y.map((v, i) => Math.abs(v - T[i]) / Math.max(T[i], 0.02)));
    if (err < bestErr) { bestErr = err; best = x; }
    if (err < 0.03) break;
  }
  if (_sfdCache.size > 512) _sfdCache.clear();
  _sfdCache.set(key, best);
  return out.setRGB(best[0], best[1], best[2], THREE.LinearSRGBColorSpace);
}

const lin = (hex) => new THREE.Color(hex);   // THREE.Color(hex) is already converted to linear working space
const ss = THREE.MathUtils.smoothstep;

export class Look {
  constructor(atmo) {
    this.atmo = atmo;
    this.on = URLP.get('grade') !== '0';
    this.lutOn = URLP.get('lut') !== '0';
    this.sky = PALETTE.sky.map(() => new THREE.Color());
    // look-AB2: grade set (copied so live tuning never edits the table) + sky-dome palette in scene-linear
    this.set = GRADE_SETS[URLP.get('gradeset')] ? URLP.get('gradeset') : 'ab2';
    this.G = { tw: { ...GRADE_SETS[this.set].tw }, nt: { ...GRADE_SETS[this.set].nt }, gd: GRADE_SETS[this.set].gd ? { ...GRADE_SETS[this.set].gd } : null };
    // look-AB2 golden hour: warm low sun + long, cool-filled shadows + warm haze, softer sky (off with ?gradeset=ab1 or ?golden=0)
    this.goldOn = !!this.G.gd && URLP.get('golden') !== '0'; this.goldW = 0;
    this.GD = { skyHex: ['#E9C9A2', '#A9B6BD', '#7189A9'], sun: '#FFB878', sunK: 1.1, fillK: 1.4, exK: 1.12, fill: '#8C9BB4', ground: '#B8875E', glow: 0.22, cloudK: 0.55, haze: '#E9BE93', hazeK: 0.75, fogX: 1.6, turb: 4.2, ray: 0.9, mie: 0.0045 };
    this.sky2On = this.set !== 'ab1';
    this.sky2Hex = [...SKY2]; this.sky2 = SKY2.map(() => new THREE.Color());   // live: QA.atmo.look.sky2Hex, T.skyK2
    this._gp = { sat: 1, con: 1, bloom: 0.1, vig: 0.2 };
    this.envT = 1.0; this.envTN = 1.0;   // env-map intensity targets (twilight / night)
    // live tunables (QA.atmo.look.T): hemisphere intensity twilight/night, afterglow key, ground bounce gain
    this.T = { skyK: 4.5, nSky: 8.0, hTw: 3.2, hNt: 1.6, kTw: 0.55, bounce: 1.0, exTw: 1.0, exNt: 1.1,
      skyK2: 0.68, nWarm: 0.08, nDesat: 0.75, nK2: 0.65,
      ssK: 1.0, ssFog: 0.6, ssFogWarm: 0.15, ssFogD: 1.0, ssAmb: 1.0 };   // 2026-12-19 sunset styles: sky trim (x skyK x skyK2, same as SKY2), haze colour trim, haze density scale   // night: sky dimmer than the shop fronts, no lavender (sheet_t7.jpg 'b')   // look-AB2: SKY2 trim (x skyK) + night skyglow mix   // scene-linear, refreshed per frame for the current exposure
    this.w = { day: 1, tw: 0, night: 0 };
    this._c = new THREE.Color(); this._c2 = new THREE.Color();
    // env map: a twilight / night gradient dome drawn over the analytic env sky (PMREM). Only visible while graded.
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uA: { value: 0 }, uHor: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: atmo.uSunDir, uGround: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uA; uniform vec3 uHor, uMid, uZen, uGlow, uGround, uSun; varying vec3 vD;
        void main(){ vec3 d = normalize(vD); float hy = max(d.y, 0.0);
          float tow = max(dot(normalize(d.xz + 1e-4), normalize(uSun.xz + 1e-4)), 0.0);
          vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.25, hy)); c = mix(c, uZen, smoothstep(0.2, 0.9, hy));
          c += uGlow * pow(tow, 3.0) * exp(-hy * 6.0);
          if (d.y < 0.0) c = mix(uHor * 0.6, uGround, smoothstep(0.0, -0.25, d.y));
          gl_FragColor = vec4(c, uA); }`,
    }));
    this.envDome.renderOrder = 10; this.envDome.frustumCulled = false; this.envDome.visible = false;
    atmo.envScene.add(this.envDome);
  }
  // look-AB2: post grade for the current phase (blue-hour set and night set blended by W.tw : W.night)
  gradeParams() {
    const W = this.w, t = W.tw / Math.max(1e-3, W.tw + W.night), a = this.G.tw, b = this.G.nt, o = this._gp;
    for (const k of ['sat', 'con', 'bloom', 'vig']) o[k] = b[k] + (a[k] - b[k]) * t;
    return o;
  }
  // phase weights from the sun elevation (rad): day / twilight (blue hour) / night
  weights(el) {
    const day = ss(el, 0.02, 0.11), night = 1 - ss(el, -0.20, -0.105);
    return { day, night, tw: Math.max(0, 1 - day - night) };
  }
  // golden-hour weight: full below ~10 deg sun, gone above ~24 deg; fades into the blue-hour rig as the sun sets (W.day)
  goldWeight(el) { return this.goldOn ? this.weights(el).day * (1 - ss(el, 0.17, 0.42)) : 0; }
  // called by Atmosphere.update BEFORE the env-map refresh, so reflections / IBL see the same softer sky.
  // The analytic Sky went deep saturated blue at low sun (rayleigh 1.2 + 1.5 golden): moister, hazier highland air instead.
  goldSky(a, el, u) {
    const gw = this.goldW = this.goldWeight(el); if (gw < 1e-3) return;
    const D = this.GD, cl = a.w.cloud, L = THREE.MathUtils.lerp;
    u.rayleigh.value = L(u.rayleigh.value, D.ray, gw); u.turbidity.value = L(u.turbidity.value, Math.max(u.turbidity.value, D.turb), gw);
    u.mieCoefficient.value = L(u.mieCoefficient.value, D.mie + cl * 0.002, gw);
    // softer, thinner clouds (the Sky's cumulus read hard-edged / cartoon-like against the deep blue)
    if (u.cloudDensity) u.cloudDensity.value *= L(1, D.cloudK, gw);
    if (u.cloudCoverage) u.cloudCoverage.value *= L(1, 0.8, gw);
  }
  // called at the end of Atmosphere.update (only when this.on)
  apply(a, el, sunV) {
    const W = this.weights(el), w = a.w; this.w = W;
    const gw = this.goldW;
    if (gw > 1e-3) {   // ---- golden hour (day rig, sun still up): warm key, cooler + weaker fill = long readable shadows, warm haze
      const D = this.GD, c = new THREE.Color(D.sun).convertSRGBToLinear();
      a.sun.color.lerp(c, gw); a.sun.intensity *= THREE.MathUtils.lerp(1, D.sunK, gw);
      a.hemi.color.lerp(new THREE.Color(D.fill).convertSRGBToLinear(), gw * 0.45); a.hemi.intensity *= THREE.MathUtils.lerp(1, D.fillK, gw);
      a.hemi.groundColor.lerp(new THREE.Color(D.ground).convertSRGBToLinear().multiplyScalar(0.9), gw * 0.7);
      a.fog.color.lerp(new THREE.Color(D.haze).convertSRGBToLinear().multiplyScalar(D.hazeK * (1 - w.cloud * 0.5)), gw * 0.8); a.uFogColor.value.copy(a.fog.color);
      a.fogD *= THREE.MathUtils.lerp(1, D.fogX, gw); a.fog.density = a.encodeFog(a.fogD);   // a little aerial perspective
      // shop / street lights start to glow as the sun sinks (drives the uNight consumers: windows, lamp heads, bloom);
      // set after the fog/sky used uNight this frame, so only the light sources react
      a.uNight.value = Math.max(a.uNight.value, D.glow * gw * (1 - ss(el, 0.06, 0.20)));
      a.renderer.toneMappingExposure *= THREE.MathUtils.lerp(1, D.exK, gw);   // shaded facades read (the sun side has headroom)
    }
    const g = 1 - W.day;                 // how much of the graded twilight/night rig replaces the old one
    const cl = w.cloud;
    // ---- exposure: ACES 0.9-1.1 band for blue hour and night (plan start values); the day keeps the old value (sun units)
    const exOld = a.renderer.toneMappingExposure;
    const T = this.T, exT = (W.tw * T.exTw + W.night * T.exNt) / Math.max(1e-3, W.tw + W.night);
    const ex = THREE.MathUtils.lerp(exOld, exT * Math.pow(2, a.evBias || 0), g);
    a.renderer.toneMappingExposure = ex;
    // ---- sky palette in scene-linear for this exposure (night: darker version of the same hues + warm skyglow)
    for (let i = 0; i < 5; i++) sceneFromDisplay(PALETTE.sky[i], ex, this.sky[i]);
    if (this.sky2On) for (let i = 0; i < 5; i++) sceneFromDisplay(this.sky2Hex[i], ex, this.sky2[i]);
    // ---- skylight (hemisphere): cool from above, warm bounce from below (lit street, shop spill) -> facades read
    const hemiSkyTw = this._c.copy(this.sky[2]).multiplyScalar(1.0).lerp(lin('#6f7fa0'), 0.35);
    const hemiSkyNt = this._c2.setRGB(0.20, 0.215, 0.27);           // skyglow on low cloud, neutral-cool
    const hs = new THREE.Color().copy(hemiSkyTw).lerp(hemiSkyNt, W.night / Math.max(1e-3, W.tw + W.night));
    const hg = new THREE.Color(0.30, 0.205, 0.12).multiplyScalar((0.85 + 0.3 * W.night) * T.bounce);   // warm amber street bounce
    const hI = (W.tw * T.hTw + W.night * T.hNt) / Math.max(1e-3, W.tw + W.night) * (1 + cl * 0.15);
    a.hemi.color.lerp(hs, g); a.hemi.groundColor.lerp(hg, g); a.hemi.intensity = THREE.MathUtils.lerp(a.hemi.intensity, hI, g);
    // ---- key: twilight afterglow from the sunset azimuth (sun kept ~5 deg up as a soft warm rim) / cool moon at night
    if (W.tw > 0.01) {
      const afterglow = new THREE.Color(PALETTE.sky[0]).lerp(new THREE.Color(PALETTE.sky[1]), 0.35);
      const kTw = T.kTw * (1 - cl * 0.6), kNt = 0.10;
      const tw = W.tw / Math.max(1e-3, W.tw + W.night);
      a.sun.color.copy(afterglow).lerp(new THREE.Color(0.55, 0.65, 0.9), 1 - tw);
      a.sun.intensity = THREE.MathUtils.lerp(a.sun.intensity, kTw * tw + kNt * (1 - tw), g);
      if (tw > 0.5) {   // light direction: sunset azimuth, 5 deg elevation (the real sun is below the horizon)
        const h = new THREE.Vector3(sunV.x, 0, sunV.z).normalize(), dir = h.multiplyScalar(Math.cos(0.09)).setY(Math.sin(0.09));
        const f = a.sun.target.position; a.sun.position.copy(f).addScaledVector(dir, 700);
      }
    } else if (W.night > 0.5) { a.sun.color.setRGB(0.55, 0.65, 0.9); a.sun.intensity = 0.10; }
    // ---- fog: distant blue haze (never on the storefronts: ~1 % at 50 m, ~10 % at 300 m, ~50 % at 800 m) + valley mist
    const hazeTw = new THREE.Color().copy(this.sky[2]).lerp(this.sky[1], 0.25).multiplyScalar(0.9);
    const hazeNt = new THREE.Color(0.055, 0.052, 0.058).lerp(new THREE.Color(0.11, 0.085, 0.06), 0.35);   // skyglow-lit moist air
    const haze = hazeTw.lerp(hazeNt, W.night / Math.max(1e-3, W.tw + W.night));
    a.fog.color.lerp(haze, g); a.uFogColor.value.copy(a.fog.color);
    const dT = 0.00105 + cl * 0.0002 + w.mist * 0.0004;
    a.fogD = THREE.MathUtils.lerp(a.fogD, dT, g);
    a.valley = THREE.MathUtils.lerp(a.valley, Math.max(a.valley, 10 + w.mist * 14), g);
    a.fog.density = a.encodeFog(a.fogD);
    // ---- environment (reflections + image-based ambient): twilight gradient dome over the env sky
    const d = this.envDome.material.uniforms;
    d.uA.value = g; this.envDome.visible = g > 0.01;
    const tw = W.tw / Math.max(1e-3, W.tw + W.night);
    d.uHor.value.copy(this.sky[0]).multiplyScalar(tw).add(new THREE.Color(0.10, 0.075, 0.05).multiplyScalar(1 - tw));
    d.uMid.value.copy(this.sky[2]).multiplyScalar(tw).add(new THREE.Color(0.045, 0.045, 0.055).multiplyScalar(1 - tw));
    d.uZen.value.copy(this.sky[4]).multiplyScalar(tw).add(new THREE.Color(0.018, 0.02, 0.03).multiplyScalar(1 - tw));
    d.uGlow.value.copy(this.sky[0]).multiplyScalar(0.6 * tw);
    d.uGround.value.setRGB(0.06, 0.045, 0.03);
    // the dome is in real sky radiance (palette at this exposure), so intensity ~1 is sky-consistent (the old 0.12 ENV_CAL
    // compensated the far brighter analytic Sky)
    a.envGraded = THREE.MathUtils.lerp(a.envBaseOld ?? 0.1, this.envT * tw + this.envTN * (1 - tw), g);
    this.applySunset(a, el, sunV, g);
  }
  // 2026-12-19 sunset styles (SUNSET): style sky colours in scene-linear for the sky dome + hue tint of the light rig
  applySunset(a, el, sunV, g) {
    const S = a.sunset ? SUNSET[a.sunset] : null;
    this.ssW = S ? 1 : 0; if (!S) return;
    if (!this.ss) this.ss = { sky: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color()), away: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color()), glow: new THREE.Color(), c: [0, 1, 2, 3, 4].map(() => new THREE.Color()) };
    const ex = a.renderer.toneMappingExposure, Z = this.ss;
    for (let i = 0; i < 6; i++) { sceneFromDisplay(S.sky[i], ex, Z.sky[i]); sceneFromDisplay(S.away[i], ex, Z.away[i]); }
    sceneFromDisplay(S.glow, ex, Z.glow);
    ['lit', 'lit2', 'dark', 'away', 'band'].forEach((k, i) => sceneFromDisplay(S.cloud[k], ex, Z.c[i]));
    this.ssType = S.cloud.type; this.ssCov = S.cloud.cov; this.ssDisc = S.disc;
    // hue tint that keeps each light's luminance (the intensities stay as tuned for this sun elevation)
    const Y = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const tint = (col, hex, k, gain = 1) => { const t = lin(hex), y0 = Y(col), y1 = Math.max(1e-5, Y(t)); col.lerp(t.multiplyScalar(y0 / y1 * gain), k); };
    tint(a.sun.color, S.sun, 1.0); a.sun.intensity *= S.sunK;
    tint(a.hemi.color, S.hemi, 0.8); tint(a.hemi.groundColor, S.ground, 0.7);
    // ambient vs sky: the refs are exposed for the bright sunset sky, so façades facing away from the sun (lit only by the
    // darker eastern sky) read as near silhouettes. The twilight rig ambient (hemi ~3.2) lit them like day ("nhà trắng trắng").
    a.hemi.intensity *= (S.amb ?? 1) * this.T.ssAmb;
    // aerial perspective ("atmosphere và độ sâu phải y chang như ảnh"): far shore / ridges fade into the horizon colour of
    // the style (between the sun-side and away horizon, same radiance trim as the sky dome), with a real Đà Lạt haze density
    // (~30 % at 1 km, ~70 % at 3 km) instead of the near-clear daytime value
    const K = this.T.skyK * (this.T.skyK2 ?? 1) * this.T.ssK;
    // 20/12: haze = the measured colour of the FAR ridges / shore in each ref (S.haze, blue-grey in the deck and dusk refs),
    // only a little of the bright horizon: the air between the camera and the ridges is lit by the dim sky above, not by the slit
    const hz = sceneFromDisplay(S.haze, ex, this._hz || (this._hz = new THREE.Color()));
    const hor = (this._hor || (this._hor = new THREE.Color())).copy(Z.sky[0]).lerp(Z.away[0], 0.55);
    a.fog.color.copy(hz).lerp(hor, this.T.ssFogWarm ?? 0.15).multiplyScalar(K * this.T.ssFog * S.fogK);
    a.uFogColor.value.copy(a.fog.color);
    a.fogD = Math.max(a.fogD, (S.fogD ?? 0.00038) * this.T.ssFogD); a.fog.density = a.encodeFog(a.fogD);
    a.uNight.value = Math.max(a.uNight.value, S.lamps);
    // environment (reflections / IBL): the style sky, not the analytic blue one
    const d = this.envDome.material.uniforms; this.envDome.visible = true; d.uA.value = 1;
    d.uHor.value.copy(Z.sky[0]).lerp(Z.away[0], 0.4); d.uMid.value.copy(Z.sky[2]).lerp(Z.away[2], 0.4); d.uZen.value.copy(Z.sky[5]);
    d.uGlow.value.copy(Z.glow).multiplyScalar(0.5);
    if (g < 0.5) a.envGraded = THREE.MathUtils.lerp(a.envGraded ?? a.envBaseOld ?? 0.1, this.envT, 0.6);
    a.envGraded *= (S.amb ?? 1) * this.T.ssAmb;
  }
}

// ---- display LUT "Đà Lạt moist blue hour" (procedural 32^3, applied after OutputPass in display sRGB)
// Restrained: a slight cool toe lift (deep shadows never crush to pure black), pine greens nudged toward teal and
// desaturated, sky blues toward slate, warm lamp oranges kept, highlights rolled toward warm cream. strength 0..1.
export function makeLUT(N = 32) {
  const data = new Uint8Array(N * N * N * 4);
  const hsl = { h: 0, s: 0, l: 0 }, c = new THREE.Color();
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    let R = r / (N - 1), G = g / (N - 1), B = b / (N - 1);
    const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    // toe: lift the darkest values a little, with a cool tint (moist air), fading out by L 0.25
    const toe = (1 - THREE.MathUtils.smoothstep(L, 0.0, 0.25)) * 0.022;
    R += toe * 0.75; G += toe * 0.9; B += toe * 1.25;
    // hue-selective saturation / shifts (in HSL of the display value)
    c.setRGB(Math.min(R, 1), Math.min(G, 1), Math.min(B, 1), THREE.SRGBColorSpace); c.getHSL(hsl, THREE.SRGBColorSpace);
    const h = hsl.h * 360;
    const green = Math.max(0, 1 - Math.abs(h - 110) / 50), blue = Math.max(0, 1 - Math.abs(h - 220) / 40), orange = Math.max(0, 1 - Math.abs(h - 32) / 26), magenta = Math.max(0, 1 - Math.abs(h - 315) / 40);
    hsl.h = (h + green * 12 - blue * 6) / 360;
    hsl.s *= 1 - 0.18 * green - 0.12 * blue - 0.15 * magenta + 0.04 * orange;
    hsl.s *= 0.96;   // overall restraint
    c.setHSL(((hsl.h % 1) + 1) % 1, Math.min(1, hsl.s), hsl.l, THREE.SRGBColorSpace);
    R = c.r; G = c.g; B = c.b;   // getHSL/setHSL with SRGB colour space round-trip in display values
    c.convertLinearToSRGB(); R = c.r; G = c.g; B = c.b;
    // highlight roll toward warm cream above L 0.75
    const hi = THREE.MathUtils.smoothstep(L, 0.75, 1.0) * 0.06;
    R = R * (1 - hi) + 1.0 * hi; G = G * (1 - hi) + 0.95 * hi; B = B * (1 - hi) + 0.86 * hi;
    const i = (r + g * N + b * N * N) * 4;
    data[i] = Math.round(Math.min(1, Math.max(0, R)) * 255); data[i + 1] = Math.round(Math.min(1, Math.max(0, G)) * 255); data[i + 2] = Math.round(Math.min(1, Math.max(0, B)) * 255); data[i + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapR = t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
export const LUTShader = {
  uniforms: { tDiffuse: { value: null }, tLut: { value: null }, uN: { value: 32 }, uAmt: { value: 0.8 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `precision highp sampler3D; uniform sampler2D tDiffuse; uniform sampler3D tLut; uniform float uN, uAmt; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 x = clamp(c.rgb, 0.0, 1.0);
      vec3 l = texture(tLut, x * ((uN - 1.0) / uN) + 0.5 / uN).rgb;
      gl_FragColor = vec4(mix(x, l, uAmt), 1.0); }`,
};
