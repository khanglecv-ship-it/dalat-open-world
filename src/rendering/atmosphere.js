import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import './heightFog.js';
import { Look, TOD, SUNSET, SUNSET_ORDER } from './look.js';   // look-AB stage B: blue-hour art direction (?grade=0 = old look)
import { MOBILE } from '../core/device.js';

// Time of day (real solar position for Da Lat, 11.94 N 108.44 E, mid-December), weather presets,
// sky + sun + hemisphere + PMREM environment, distance/height fog, rain particles.
const LAT = 11.94 * Math.PI / 180;
// cloud = overcast amount (dims sun/exposure, greys the sky); cu = fair-weather cumulus field drawn by the Sky shader
// (does NOT dim the scene). Package B (2026-12-14): 'clear' now carries highland cumulus by default; 'blue' is the old
// cloudless clear. mist: distance fog cut from 0.0028 (full-frame white-out) to 0.00035; the mist lives in the valley layer.
export const WEATHER = {
  clear:   { cloud: 0.1, cu: 0.5, fog: 0.00011, rain: 0, wet: 0, turb: 2.6, mist: 0.05, sunI: 1 },
  blue:    { cloud: 0.1, cu: 0.0, fog: 0.00011, rain: 0, wet: 0, turb: 2.2, mist: 0.05, sunI: 1 },
  cloudy:  { cloud: 0.75, cu: 0.3, fog: 0.00022, rain: 0, wet: 0.05, turb: 8, mist: 0.15, sunI: 0.35 },
  mist:    { cloud: 0.45, cu: 0.25, fog: 0.00035, rain: 0, wet: 0.2, turb: 8, mist: 1.0, sunI: 0.55 },
  rain:    { cloud: 0.85, cu: 0.0, fog: 0.0007, rain: 0.45, wet: 0.85, turb: 12, mist: 0.35, sunI: 0.18 },
  storm:   { cloud: 1.0, cu: 0.0, fog: 0.0014, rain: 1.0, wet: 1.0, turb: 16, mist: 0.5, sunI: 0.08 },
  // look-AB: the rain has just stopped: broken cloud, moist air, valley mist; wet kept low (damp) until stage D (wet road)
  afterrain: { cloud: 0.25, cu: 0.3, fog: 0.0003, rain: 0, wet: 0.15, turb: 6, mist: 0.45, sunI: 0.6 },
};

export function sunDirection(hour, dayOfYear = 348) {
  const decl = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI / 365 * (dayOfYear + 10));
  const ha = (hour - 12) * 15 * Math.PI / 180;   // solar time ~ local time + small offset; ignore equation of time
  const el = Math.asin(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(decl) * Math.cos(LAT) - Math.sin(LAT) * Math.cos(ha)); // from north, clockwise
  // game frame: x east, z south (north = -z)
  return { el, az, v: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)) };
}

export class Atmosphere {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.uWet = { value: 0 }; this.uNight = { value: 0 }; this.uTime = { value: 0 }; this.uMist = { value: 0 };
    this.uLampP = { value: Array.from({ length: 12 }, () => new THREE.Vector3(0, -1e4, 0)) }; this.uLampK = { value: 0 };
    this.uCloud = { value: 0.1 }; this.uSunDir = { value: new THREE.Vector3(0, 1, 0) }; this.uFogColor = { value: new THREE.Color() };
    this.sunset = null; this.hour = 16.2; this.weatherName = 'clear'; this.w = { ...WEATHER.clear }; this.target = WEATHER.clear;   // package B: start at 16.2 h (warm, lower Dec sun ~17 deg) instead of 15.5 h (~28 deg)
    this.sky = new Sky(); this.sky.scale.setScalar(40000); this.sky.frustumCulled = false; scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -140; sc.right = 140; sc.top = 140; sc.bottom = -140; sc.near = 10; sc.far = 1400;
    this.sun.shadow.mapSize.set(MOBILE ? 2048 : 4096, MOBILE ? 2048 : 4096);   // phone: 2048 (64 MB -> 16 MB)
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6; this.sun.shadow.radius = 2.5; // softer penumbra (PCF)
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbdd5ff, 0x6a5e4a, 0.6); scene.add(this.hemi);
    this.fog = new THREE.FogExp2(0xb8c4cc, 0.00012); scene.fog = this.fog;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene(); this.envSky = new Sky(); this.envSky.scale.setScalar(1000); this.envScene.add(this.envSky);
    // ground hemisphere for the environment map: without it the sky shader below the horizon lights everything from beneath
    this.envGroundMat = new THREE.MeshBasicMaterial({ color: 0x2a2a1c, side: THREE.DoubleSide });
    const eg = new THREE.Mesh(new THREE.CircleGeometry(1800, 32), this.envGroundMat); eg.rotation.x = -Math.PI / 2; eg.position.y = -5; this.envScene.add(eg);
    this.ENV_CAL = 0.12; // calibration: r187 Sky radiance is far brighter than the rest of the lighting rig
    this.envTimer = 1e9; this.envRT = null;
    this._rain();
    this.look = new Look(this);   // look-AB: graded rig (this.look.on); applied at the end of update()
    const tod = new URLSearchParams(location.search).get('tod'); if (tod) this.setTod(tod);
  }
  // look-AB time-of-day presets: 'bluehour' (primary), 'night' (video match, 21:00 cloudy), 'golden' (material check)
  setTod(name) { const t = TOD[name]; if (!t) return false; this.tod = name; this.hour = t.hour; this.setWeather(t.weather, true); this.sunset = t.sunset || null; this.envTimer = 99; return true; }
  // 2026-12-19 sunset styles (look.js SUNSET): key H cycles chay -> pastel -> hong -> xam; clearSunset() on any other time change
  cycleSunset() { const i = SUNSET_ORDER.indexOf(this.sunset); return this.setTod('hh_' + SUNSET_ORDER[(i + 1) % SUNSET_ORDER.length]); }
  clearSunset() { this.sunset = null; this.envTimer = 99; }
  get sunsetLabel() { return this.sunset && SUNSET[this.sunset] ? SUNSET[this.sunset].label : ''; }
  encodeFog(d) { return Math.min(d, 0.999) + Math.round(this.valley || 0); }
  setWeather(name, snap = false) { this.weatherName = name; this.target = WEATHER[name]; if (snap) { Object.assign(this.w, this.target); this.envTimer = 99; } }
  cycleWeather() { const k = Object.keys(WEATHER); this.setWeather(k[(k.indexOf(this.weatherName) + 1) % k.length]); }
  _rain() {
    const N = 16000, g = new THREE.BufferGeometry(), p = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60; p.set([x, y, z, x + 0.06, y - 1.1, z + 0.04], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xaab4bb, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(g, this.rainMat); this.rain.frustumCulled = false; this.rain.visible = false;
    this.scene.add(this.rain);
  }
  update(dt, cam, focus) {
    // weather blend
    const k = 1 - Math.exp(-dt * 0.4);
    for (const key in this.target) this.w[key] += (this.target[key] - this.w[key]) * k;
    const w = this.w;
    this.uWet.value = w.wet; this.uCloud.value = w.cloud; this.uMist.value = w.mist;
    this.uTime.value += dt;
    const s = sunDirection(this.hour);
    const sunV = s.v; this.uSunDir.value.copy(sunV);
    const el = s.el;
    const day = THREE.MathUtils.smoothstep(el, -0.1, 0.12);
    const golden = THREE.MathUtils.smoothstep(el, 0.75, 0.06) * day;   // package B: warm from mid-afternoon (Dec sun at 15.5 h is only ~28 deg)
    this.uNight.value = 1 - THREE.MathUtils.smoothstep(el, -0.12, 0.05);
    const u = this.sky.material.uniforms;
    u.turbidity.value = w.turb; u.rayleigh.value = 1.2 + golden * 1.5 - w.cloud * 0.8; u.mieCoefficient.value = 0.0028 + w.cloud * 0.002; u.mieDirectionalG.value = 0.88;   // package B: tighter, weaker sun halo (TCĐ into-the-sun blow-out)
    u.sunPosition.value.copy(sunV);
    // sun light
    const sunCol = new THREE.Color().setRGB(1, 0.93 - golden * 0.3, 0.84 - golden * 0.5);
    this.sun.color.copy(sunCol);
    this.sun.intensity = 3.6 * day * w.sunI * (1 - golden * 0.25);
    const moon = 1 - day;
    if (moon > 0.5) { this.sun.color.setRGB(0.55, 0.65, 0.9); this.sun.intensity = 0.12; }
    const sunPos = (moon > 0.5 ? new THREE.Vector3(-sunV.x, Math.abs(sunV.y) + 0.3, -sunV.z).normalize() : sunV);
    // shadow camera follows focus, snapped to texel grid to avoid shimmering
    const f = focus.clone(); const texel = 280 / 4096; f.x = Math.round(f.x / texel) * texel; f.z = Math.round(f.z / texel) * texel;
    this.sun.position.copy(f).addScaledVector(sunPos, 700); this.sun.target.position.copy(f); this.sun.target.updateMatrixWorld();
    // hemisphere
    this.hemi.intensity = (0.32 + 1.05 * day) * (1 + w.cloud * 0.4);
    this.hemi.color.setRGB(0.62 + golden * 0.2, 0.72, 0.9 - golden * 0.2).lerp(new THREE.Color(0.7, 0.72, 0.75), w.cloud);
    this.hemi.groundColor.setRGB(0.40, 0.36, 0.28).multiplyScalar(0.3 + day * 0.7); // warmer, brighter street bounce (shadows were too dark)
    if (moon > 0.5) { this.hemi.color.setRGB(0.16, 0.21, 0.36); this.hemi.groundColor.setRGB(0.05, 0.045, 0.04); this.hemi.intensity = 0.85; }
    // fog colour from horizon approximation
    const fogDay = new THREE.Color(0.66, 0.74, 0.82).lerp(new THREE.Color(0.50, 0.53, 0.56), w.cloud).lerp(new THREE.Color(0.92, 0.72, 0.52), golden * 0.6 * (1 - w.cloud));
    const fogNight = new THREE.Color(0.035, 0.045, 0.07);
    this.fog.color.copy(fogDay).lerp(fogNight, this.uNight.value);
    if (w.mist > 0.6) this.fog.color.lerp(new THREE.Color(0.8, 0.82, 0.83).multiplyScalar(0.25 + 0.75 * day), 0.35);
    this.uFogColor.value.copy(this.fog.color);
    // higher altitude camera = thinner fog
    this.fogD = w.fog * (1 + this.uNight.value * 0.5);
    // valley mist: forms overnight, densest ~05:00-06:30, burns off 06:30-08:00 (refs 12); thicker in mist/rain weather
    const hr = this.hour, morning = THREE.MathUtils.smoothstep(hr, 3.5, 5.0) * (1 - THREE.MathUtils.smoothstep(hr, 6.6, 8.2));
    const lateNight = THREE.MathUtils.smoothstep(hr, 22.5, 24) * 0.35;
    this.valley = Math.min(40, (Math.max(morning, lateNight) * 18 + w.mist * 16 + w.rain * 4));
    this.fog.density = this.encodeFog(this.fogD);
    u.cloudCoverage.value = Math.min(0.95, w.cloud * 0.8 + w.cu * 0.62); u.cloudDensity.value = 0.35 + w.cloud * 0.4 + w.cu * 0.9;
    u.cloudScale.value = 0.0002 + w.cu * 0.00022 * (1 - w.cloud); u.cloudElevation.value = 0.5 + w.cu * 0.35;   // package B: puffier, closer cumulus cells
    u.time.value = this.uTime.value; u.showSunDisc.value = w.cloud > 0.5 ? 0 : 1;
    if (this.look.on) this.look.goldSky(this, el, u);   // look-AB2 golden hour: softer, hazier low-sun sky (before the env refresh)
    // dense mist: the analytic sky ignores fog, so beyond the fog wall it read as a dark band above white hills.
    // Fade the sky out and show the fog colour as background instead (visibility < ~600 m anyway).
    const thick = THREE.MathUtils.smoothstep(w.cloud, 0.78, 0.84);   // package B: mist is valley-bound now, the sky stays visible above it // also full overcast (rain/storm): uniform grey sky instead of the over-bright analytic sky
    this.sky.visible = thick < 0.99;
    if (!this._bg) this._bg = new THREE.Color();
    this.scene.background = thick > 0.5 ? this._bg.copy(this.fog.color) : null;
    this.renderer.toneMappingExposure = 0.62 * (moon > 0.5 ? 2.2 : 1) * (1 - w.cloud * 0.4) * Math.pow(2, this.evBias || 0); // overcast: the physical sky (with clouds) stays too bright otherwise
    // env map refresh (every 2 s of sim or when time changes)
    this.envTimer += dt;
    if (this.envTimer > 2.5) {
      this.envTimer = 0;
      const eu = this.envSky.material.uniforms;
      for (const key of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'cloudCoverage', 'cloudDensity', 'cloudScale', 'cloudElevation']) eu[key].value = u[key].value; eu.showSunDisc.value = 0;
      eu.sunPosition.value.copy(sunV);
      const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 2000);
      this.scene.environment = this.envRT.texture; this.envBase = this.envBaseOld = this.ENV_CAL * ((0.4 + 0.6 * day) * (1 - w.cloud * 0.3) + (moon > 0.5 ? 0.6 : 0));
      this.envGroundMat.color.setRGB(0.16, 0.15, 0.11).multiplyScalar(0.1 + 0.9 * day);
      if (old) old.dispose();
    }
    // look-AB: graded twilight / night rig on top of the values above (old path untouched when off)
    if (this.look.on) { this.look.apply(this, el, sunV); if (this.envBaseOld !== undefined) this.envBase = this.envGraded; }
    else if (this.look.envDome.visible) { this.look.envDome.visible = false; this.envTimer = 99; }
    // rain
    this.rain.visible = w.rain > 0.03;
    if (this.rain.visible) {
      this.rain.position.set(cam.x, cam.y - 12, cam.z);
      const pa = this.rain.geometry.attributes.position, arr = pa.array, fall = dt * 22;
      for (let i = 0; i < arr.length; i += 6) { arr[i + 1] -= fall; arr[i + 4] -= fall; if (arr[i + 4] < 0) { arr[i + 1] += 30; arr[i + 4] += 30; } }
      pa.needsUpdate = true; this.rainMat.opacity = 0.12 + 0.3 * w.rain; this.rainMat.color.setRGB(0.67, 0.71, 0.74).multiplyScalar(0.28 + 0.72 * day);
    }
  }
}
