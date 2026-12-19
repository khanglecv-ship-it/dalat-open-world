import * as THREE from 'three';
import { sceneFromDisplay } from './look.js';

// Twilight / night sky layer drawn over three's analytic Sky: sunrise & sunset afterglow (orange horizon band
// toward the sun, pink belt, deep-blue zenith), lit cloud undersides, night gradient with warm city glow on the
// horizon, procedural stars (twinkling), and a moon disc + halo. Fully procedural, no textures.
export class SkyDome {
  constructor(scene, atmo) {
    this.atmo = atmo;
    this.u = { uSun: atmo.uSunDir, uTime: atmo.uTime, uCloud: atmo.uCloud, uRain: { value: 0 }, uCu: { value: 0 }, uGlow: { value: 1 }, uMoon: { value: new THREE.Vector3(0.3, 0.6, 0.7).normalize() },
      // look-AB graded sky (atmo.look.on): palette P0..P4 in scene-linear for the current exposure, night skyglow colours
      uGrade: { value: 0 }, uNightW: { value: 0 }, uP: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) }, uNHor: { value: new THREE.Color() }, uNZen: { value: new THREE.Color() },
      // look-AB2 sky (?gradeset=ab1 = the look-AB sky): look.SKY2 palette, layered domain-warped clouds, horizon haze
      uSky2: { value: 0 }, uQ: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) },
      uGold: { value: 0 }, uG: { value: [0, 1, 2].map(() => new THREE.Color()) },   // look-AB2 golden-hour haze layer
      // 2026-12-19 sunset styles (look.js SUNSET): toward-sun stops, away stops, glow, cloud colours, (type, cover, disc)
      uSS: { value: 0 }, uST: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color()) }, uSA: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color()) },
      uSG: { value: new THREE.Color() }, uSC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) }, uSP: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = normalize((modelMatrix*vec4(position,1.0)).xyz - cameraPosition); vec4 p = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun, uMoon; uniform float uTime, uCloud, uRain, uCu, uGlow; varying vec3 vDir;
        uniform float uGrade, uNightW; uniform vec3 uP[5]; uniform vec3 uNHor, uNZen; uniform float uSky2; uniform vec3 uQ[5]; uniform float uGold; uniform vec3 uG[3];
        uniform float uSS; uniform vec3 uST[6], uSA[6], uSG, uSC[5]; uniform vec3 uSP;
        float h3(vec3 p){ p = fract(p*vec3(443.897,441.423,437.195)); p += dot(p, p.yzx+19.19); return fract((p.x+p.y)*p.z); }
        float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),u.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),u.x), u.y); }
        float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.02+vec2(11.3,7.1); a*=0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir); float se = uSun.y;
          float tw = smoothstep(-0.20, -0.03, se) * (1.0 - smoothstep(0.0, 0.14, se));   // twilight strength (dawn / dusk)
          float nf = 1.0 - smoothstep(-0.17, -0.03, se);                                   // night
          vec2 sd = normalize(uSun.xz + 1e-4); float toward = max(dot(normalize(d.xz + 1e-4), sd), 0.0);
          float hy = max(d.y, 0.0);
          // ---- twilight gradient
          vec3 horizon = mix(vec3(1.0,0.36,0.10), vec3(1.0,0.62,0.30), smoothstep(-0.1, 0.12, se));
          vec3 belt = vec3(0.86,0.42,0.52), zen = vec3(0.10,0.16,0.38);
          float band = exp(-hy*9.0) * (0.35 + 0.65*pow(toward, 2.5));
          vec3 tcol = mix(zen, belt, exp(-hy*3.0) * (0.45 + 0.55*toward));
          tcol = mix(tcol, horizon, band);
          tcol += vec3(1.0,0.55,0.25) * pow(toward, 24.0) * exp(-hy*14.0) * 1.6;           // glow around the sun's position
          // ---- night gradient + city glow on the horizon
          // package B: Đà Lạt is seen from inside a lit city -> murky, light-polluted sky (sodium/LED skyglow dome
          // strongest at the horizon), few stars, no milky way. uGlow = 1 in the city, could be lowered far out.
          vec3 ncol = mix(vec3(0.034,0.034,0.048), vec3(0.010,0.011,0.020), smoothstep(0.0, 0.6, hy));
          ncol += vec3(0.20,0.13,0.07) * exp(-hy*7.0) * 0.55 * uGlow + vec3(0.045,0.036,0.030) * exp(-hy*2.2) * uGlow;
          if (uGrade > 0.5) {
            // DA LAT - MOIST BLUE HOUR: muted orange/pink horizon toward the sunset -> desaturated violet -> cool blue -> zenith
            vec3 hor = mix(uP[1], uP[0], 0.3 + 0.7 * pow(toward, 1.4));
            vec3 g = mix(hor, uP[1], smoothstep(0.0, 0.14, hy) * 0.8);
            g = mix(g, uP[2], smoothstep(0.08, 0.40, hy)); g = mix(g, uP[3], smoothstep(0.38, 0.80, hy)); g = mix(g, uP[4], smoothstep(0.75, 1.0, hy) * 0.7);
            g += uP[0] * pow(toward, 14.0) * exp(-hy * 10.0) * 0.5;
            if (uSky2 > 0.5) {
              // look-AB2: thin muted warm band only toward the sunset, grey-rose belt (not violet), blue-grey upper sky
              float tw2 = pow(toward, 1.6);
              g = mix(mix(uQ[1], uQ[0], 0.12 + 0.88 * tw2), uQ[1], smoothstep(0.0, 0.10 + 0.12 * tw2, hy));
              g = mix(g, uQ[2], smoothstep(0.05, 0.32, hy)); g = mix(g, uQ[3], smoothstep(0.28, 0.72, hy)); g = mix(g, uQ[4], smoothstep(0.65, 1.0, hy) * 0.8);
              g += uQ[0] * pow(toward, 10.0) * exp(-hy * 14.0) * 0.35;
              // atmospheric depth: low moist haze layer (desaturated, a little lighter) + large-scale luminance variation
              float lg = dot(g, vec3(0.2126, 0.7152, 0.0722));
              g = mix(g, vec3(lg * 1.08), 0.35 * exp(-hy * 16.0));
              g *= 0.93 + 0.14 * fbm(d.xz / (hy + 0.25) * 0.8 + 3.7);
            }
            tcol = g;
            // night: never flat dark grey; skyglow of a lit city on moist air at the horizon, deep blue-grey above
            ncol = mix(uNHor, uNZen, smoothstep(0.0, 0.45, hy)) + uNHor * 0.35 * exp(-hy * 12.0);
            nf = uNightW;
          }
          float starK = mix(1.0, 0.16, uGlow) * smoothstep(0.12, 0.55, d.y);
          // ---- stars
          if (d.y > 0.0) {
            vec3 sp = d * 380.0; vec3 cell = floor(sp); float r = h3(cell);
            if (r > mix(0.9935, 0.9978, uGlow)) { vec3 c = cell + 0.5 + 0.3*(vec3(h3(cell+1.3), h3(cell+2.7), h3(cell+4.1))-0.5); float dd = length(sp - c);
              float tws = 0.65 + 0.35*sin(uTime*(2.0+6.0*h3(cell+7.0)) + r*60.0);
              vec3 sc = mix(vec3(0.75,0.82,1.0), vec3(1.0,0.86,0.7), h3(cell+9.0));
              ncol += sc * smoothstep(0.45, 0.0, dd) * (0.6 + 2.4*pow(h3(cell+5.0), 6.0)) * tws * starK; }
            // faint milky band
            float mw = exp(-pow(dot(d, normalize(vec3(0.35,0.55,-0.76)))*4.0, 2.0)) * fbm(d.xz*9.0 + d.y*3.0);
            ncol += vec3(0.05,0.05,0.07) * mw * smoothstep(0.05, 0.4, d.y) * (1.0 - uGlow);
          }
          // ---- moon
          float md = dot(d, normalize(uMoon));
          ncol += vec3(0.95,0.93,0.86) * smoothstep(0.99985, 0.99992, md) * 3.0 + vec3(0.25,0.28,0.35) * pow(max(md,0.0), 400.0) * 0.6;
          // ---- clouds (plane projection), lit by twilight / moon
          vec2 cp = d.xz / max(d.y, 0.035) * 0.9 + vec2(uTime*0.004, uTime*0.0015);
          float cov = clamp(0.28 + uCloud*0.75 + uCu*0.22, 0.0, 1.0);
          float cn = fbm(cp*0.6); float cl = smoothstep(1.0-cov, 1.0-cov+0.28, cn) * smoothstep(0.0, 0.12, d.y);
          float thick = smoothstep(0.5, 0.95, fbm(cp*0.6+3.1));
          vec3 cTw = mix(mix(vec3(1.0,0.52,0.28), vec3(0.95,0.45,0.55), smoothstep(0.0,0.4,hy)), vec3(0.28,0.22,0.32), thick*0.7) * (0.55 + 0.75*pow(toward, 2.0));
          vec3 cNi = vec3(0.045,0.045,0.052) + vec3(0.15,0.10,0.06)*exp(-hy*4.0)*uGlow;   // cloud bases lit orange-grey by the city
          if (uGrade > 0.5) {   // graded clouds: undersides lit by the afterglow toward the sunset, violet-slate away; city-lit at night
            vec3 cAway = mix(uP[1], uP[2], 0.55), cBase = mix(cAway, uP[0], pow(toward, 1.5));
            cTw = mix(cBase * 1.1, mix(uP[3], uP[2], 0.4) * 1.05, thick * 0.6) * (0.8 + 0.3 * pow(toward, 2.0));
            cNi = mix(uNHor * 1.45, uNZen * 1.6, smoothstep(0.0, 0.6, hy)) * (0.85 + 0.3 * thick);
            if (uSky2 > 0.5) {
              // look-AB2 clouds: domain-warped field (billows and rifts, not round blobs), edge break-up, dense dark cores,
              // a rim lit from the sunset side, a faint stretched high layer, and far cloud fading into the horizon haze
              vec2 p = cp * 0.55;
              vec2 q = vec2(fbm(p + vec2(1.7, 9.2)), fbm(p + vec2(8.3, 2.8)));
              float dn = fbm(p + 1.8 * q) + (vn(p * 7.0 + q * 3.0) - 0.5) * 0.12;
              cl = smoothstep(1.0 - cov, 1.0 - cov + 0.22, dn) * smoothstep(0.0, 0.10, d.y);
              thick = smoothstep(1.0 - cov + 0.08, 1.0 - cov + 0.45, dn);
              float ns = fbm(p + normalize(uSun.xz + 1e-4) * 0.10 + 1.8 * q);
              float rim = clamp((dn - ns) * 6.0, 0.0, 1.0) * (1.0 - thick);
              vec2 hp = d.xz / max(d.y, 0.06) * 0.25 + vec2(uTime * 0.002, 0.0);
              float hiL = smoothstep(0.55, 0.85, fbm(hp * vec2(0.6, 2.4) + q * 0.5)) * smoothstep(0.05, 0.3, d.y) * 0.35;
              float far = exp(-d.y * 9.0);
              vec3 base = mix(uQ[3], uQ[2], 0.35) * 0.85, lit = mix(uQ[1], uQ[0], pow(toward, 1.2));
              cTw = mix(base, lit * 1.05, (0.25 + 0.75 * pow(toward, 2.0)) * (1.0 - thick * 0.7)) + uQ[0] * rim * pow(toward, 1.5) * 0.6;
              cTw = mix(cTw, tcol, far * 0.65);
              tcol = mix(tcol, mix(uQ[1], uQ[0], pow(toward, 2.0)) * 1.1, hiL);
              // night: undersides lit from below by the city, thicker = a little brighter; far cloud fades into the skyglow
              cNi = mix(uNHor * 1.45, uNZen * 1.6, smoothstep(0.0, 0.6, hy)) * (0.78 + 0.4 * thick + 0.1 * (dn - 0.5));
              cNi = mix(cNi, ncol, far * 0.5);
            }
          }
          vec3 col = mix(tcol, ncol, nf);
          vec3 ccol = mix(cTw, cNi, nf);
          col = mix(col, ccol, cl * (0.85 - 0.3*uRain));
          col = mix(col, vec3(0.08,0.09,0.11) * (0.3 + 0.7*(1.0-nf)), uRain * 0.85);
          float a = clamp(max(tw*0.9, nf), 0.0, 1.0) * smoothstep(-0.25, 0.0, d.y + 0.05);
          if (uGrade > 0.5) a = (1.0 - smoothstep(0.03, 0.16, se)) * smoothstep(-0.25, 0.0, d.y + 0.05);   // graded: the palette sky replaces the analytic one below ~5 deg sun
          if (uGrade > 0.5 && uGold > 0.001 && a < 0.5) {
            // look-AB2 golden hour: the analytic Sky reads deep saturated blue at low sun. Lay moist highland air over it:
            // warm cream haze low toward the sun, soft blue-grey above. Semi-transparent, so the Sky's clouds still show.
            // warm only toward the sun; away from it the horizon is a neutral grey-blue (warm+blue mixed read lavender)
            vec3 ghor = mix(uG[1] * 1.04, uG[0], pow(toward, 1.5));
            vec3 gc = mix(ghor, uG[1], smoothstep(0.0, 0.28, hy) * (0.55 + 0.45 * (1.0 - toward)));
            gc = mix(gc, uG[2], smoothstep(0.25, 1.0, hy));
            gc += uG[0] * pow(toward, 8.0) * exp(-hy * 6.0) * 0.5;
            col = gc; a = uGold * mix(0.85, 0.62, smoothstep(0.0, 0.7, hy)) * smoothstep(-0.25, 0.0, d.y + 0.05);
          }
          if (uSS > 0.5) {
            // ---- 2026-12-19 SUNSET STYLE (refs 42_dalat_sunset): measured gradient toward / away from the sun + style clouds
            float tw3 = pow(toward, 1.3);
            vec3 cT = uST[0], cA = uSA[0];
            cT = mix(cT, uST[1], smoothstep(0.0, 0.052, hy)); cA = mix(cA, uSA[1], smoothstep(0.0, 0.052, hy));
            cT = mix(cT, uST[2], smoothstep(0.052, 0.17, hy)); cA = mix(cA, uSA[2], smoothstep(0.052, 0.17, hy));
            cT = mix(cT, uST[3], smoothstep(0.17, 0.42, hy)); cA = mix(cA, uSA[3], smoothstep(0.17, 0.42, hy));
            cT = mix(cT, uST[4], smoothstep(0.42, 0.77, hy)); cA = mix(cA, uSA[4], smoothstep(0.42, 0.77, hy));
            cT = mix(cT, uST[5], smoothstep(0.77, 1.0, hy)); cA = mix(cA, uSA[5], smoothstep(0.77, 1.0, hy));
            vec3 sc = mix(cA, cT, tw3);
            // Belt of Venus: the sky AWAY from the sun is pink-lavender low (real at every Đà Lạt sunset), so a street facing
            // east still reads as sunset (owner: "ở đâu cũng phải thấy được màu sắc của hoàng hôn")
            sc = mix(sc, uSC[3] * 1.1, (1.0 - tw3) * smoothstep(0.0, 0.05, hy) * exp(-hy * 4.0) * 0.6);
            sc = mix(sc, mix(uSC[3], uSG, 0.25) * 0.9, (1.0 - tw3) * smoothstep(0.2, 0.8, hy) * 0.18);   // warm cast overhead
            vec3 sdir = normalize(uSun); float sdt = max(dot(d, sdir), 0.0);
            sc += uSG * (pow(toward, 6.0) * exp(-hy * 11.0) * 0.35 + pow(sdt, 48.0) * 0.4 * step(-0.02, sdir.y));
            if (uSP.z > 0.5) {   // low sun disc (pastel): saturated yellow, blown out, with a tight halo
              sc += uSG * (smoothstep(0.99984, 0.99990, sdt) * 24.0 + pow(sdt, 900.0) * 3.0 + pow(sdt, 160.0) * 0.8);
            }
            // style clouds
            float ty = uSP.x, cv = uSP.y; float az = atan(d.x, d.z);
            vec2 cq = d.xz / max(d.y, 0.03) * 0.9 + vec2(uTime * 0.003, uTime * 0.0012);
            float scl = 0.0; vec3 ccl = vec3(0.0);
            float lowLit = exp(-hy * 7.0);                       // clouds near the horizon catch the most direct light
            vec3 litC = mix(uSC[1], uSC[0], clamp(pow(toward, 1.2) * 0.8 + lowLit * 0.4, 0.0, 1.0));
            litC = mix(uSC[3], litC, 0.35 + 0.65 * pow(toward, 0.8));
            if (ty < 1.5 || ty > 4.5) {   // 1 CHÁY / 5 NGŨ SẮC: broken fibrous altocumulus lit from below, densest toward the sun
              vec2 p = cq * 1.1; p = mat2(0.82, -0.57, 0.57, 0.82) * p;            // streak direction ~35 deg (refs 01-04, 33)
              vec2 q = vec2(fbm(p * vec2(0.35, 0.8) + vec2(1.7, 9.2)), fbm(p * vec2(0.35, 0.8) + vec2(8.3, 2.8)));
              float big = fbm(p * vec2(0.22, 0.5) + q * 1.4);                    // large torn masses
              float fib = fbm(p * vec2(0.9, 3.2) + q * 2.2);                     // fibres / wisps
              float cells = vn(p * 5.0 + q * 3.0);                                // small vảy cells
              float dn = big * 0.6 + fib * 0.3 + cells * 0.1;
              float env = (ty < 1.5) ? mix(0.12, 0.92, pow(toward, 3.0)) * mix(1.0, 0.5, smoothstep(0.3, 0.85, hy))   // cháy: the mass sits over the sun
                                     : mix(0.4, 1.0, pow(toward, 1.5)) * mix(1.0, 0.55, smoothstep(0.35, 0.9, hy));   // more cloud toward the sun, less overhead
              float cvv = cv * env;
              scl = smoothstep(1.0 - cvv, 1.0 - cvv + 0.07, dn + (fib - 0.5) * 0.12) * smoothstep(0.03, 0.14, d.y);
              float th = smoothstep(1.0 - cv + 0.08, 1.0 - cv + 0.32, dn);
              // thin edges glow, thick cores go slate (lit from below at a grazing angle)
              vec3 hiC = mix(litC, mix(uSC[1], uSC[3], 0.5), smoothstep(0.25, 0.7, hy) * (1.0 - 0.5 * toward));   // higher / away: salmon-grey, not orange
              ccl = mix(hiC * 1.08, mix(uSC[2], litC * 0.55, 0.35 * pow(toward, 1.5)), th * 0.6);
              if (ty > 4.5) ccl = mix(mix(uSC[1], uSC[0], pow(toward, 1.0)), uSC[3], (1.0 - toward) * 0.5) * (0.85 + 0.3 * lowLit) * (1.0 - th * 0.35);
              if (ty < 1.5) {
                // fiery core: the cloud mass right above the sun is the brightest gold (ref 01: ~8-20 deg over the sun)
                float core = pow(toward, 4.0) * smoothstep(0.04, 0.1, hy) * exp(-max(hy - 0.14, 0.0) * 5.0);
                ccl = mix(ccl, uSG * 1.3, core * (1.0 - th * 0.5) * 0.85);
                ccl *= 0.7 + 0.55 * fib;                            // fibrous texture, darker grey wisps inside the mass
                ccl = mix(ccl, uSC[2], smoothstep(0.55, 0.3, fib) * (1.0 - core) * 0.45);
                // low dark cumulus row with lumpy tops and a lit rim (ref 01-04), in clumps along the horizon
                float top = 0.04 + 0.045 * fbm(vec2(az * 5.0, 2.3)) + 0.015 * vn(vec2(az * 26.0, 4.0));
                float band = smoothstep(top + 0.004, top - 0.004, hy) * step(0.0, d.y) * smoothstep(0.3, 0.5, fbm(vec2(az * 2.0, 8.1)));
                float rim = smoothstep(0.014, 0.0, top - hy);
                vec3 bandC = mix(uSC[4] * (0.85 + 0.3 * vn(vec2(az * 40.0, hy * 90.0))), uSC[0], rim * pow(toward, 1.2) * 0.75);
                ccl = mix(ccl, bandC, band); scl = max(scl, band);
              }
            } else if (ty < 2.5) {   // 2 PASTEL: long thin stratus streaks low + faint stretched cirrus
              float hb = 0.35;
              float st = fbm(vec2(az * 2.6, hy * 46.0) + vec2(2.0, uTime * 0.002));
              float streak = smoothstep(0.62 - cv * 0.25, 0.8, st) * exp(-hy * 9.0) * step(0.0, d.y) * smoothstep(0.0, 0.015, hy);
              vec2 p = cq * vec2(0.22, 0.9); vec2 q = vec2(fbm(p + vec2(3.1, 7.7)), fbm(p * 1.3 + vec2(5.2, 1.3)));
              float ci = fbm(p * 1.4 + q * 1.6);
              float cir = smoothstep(1.0 - cv, 1.0 - cv + 0.25, ci) * smoothstep(0.04, 0.2, d.y) * hb;
              scl = clamp(max(streak, cir), 0.0, 1.0);
              ccl = mix(litC, uSC[2], smoothstep(0.6, 0.95, ci) * 0.3);
            } else if (ty < 3.5) {   // 3 HỒNG-TÍM / TÍM: almost clear, a few thin lit streaks near the horizon
              float st = fbm(vec2(az * 3.2, hy * 55.0) + vec2(7.0, 1.0));
              scl = smoothstep(0.66 - cv * 0.4, 0.82, st) * exp(-hy * 6.0) * smoothstep(0.01, 0.04, hy) * step(0.0, d.y) * (0.4 + cv * 2.5);
              scl = clamp(scl, 0.0, 0.85);
              ccl = mix(uSC[2], litC, 0.35 + 0.65 * pow(toward, 1.0));
            } else {                 // 4 SAU MƯA: heavy deck, the gold slit at the horizon lights its base
              // ref 23: dark lumpy stratocumulus deck from ~8 deg up (blue holes high), its underside lit brown-orange,
              // a saturated gold slit at ~4-8 deg with dark fragments in it, a low lumpy cumulus row on the horizon
              vec2 p = cq * 0.7; vec2 q = vec2(fbm(p * 0.6 + vec2(1.7, 9.2)), fbm(p * 0.6 + vec2(8.3, 2.8)));
              float dn = fbm(p * 1.3 + 1.8 * q) * 0.75 + vn(p * 7.0 + q * 4.0) * 0.25;
              float deckH = smoothstep(0.1, 0.19, hy + (dn - 0.5) * 0.12);                          // ragged lower edge
              float deck = deckH * smoothstep(1.0 - cv - 0.1, 1.0 - cv + 0.05, dn + deckH * 0.25 - smoothstep(0.5, 0.9, hy) * 0.2);
              float frag = smoothstep(0.6, 0.7, fbm(vec2(az * 9.0, hy * 40.0) + q * 2.0)) * smoothstep(0.045, 0.075, hy) * (1.0 - deckH);
              float top = 0.022 + 0.03 * fbm(vec2(az * 6.0, 3.7)) + 0.012 * vn(vec2(az * 28.0, 1.0));
              float lowc = smoothstep(top + 0.003, top - 0.003, hy) * step(-0.01, d.y);
              scl = clamp(max(max(deck, frag), lowc), 0.0, 1.0);
              float under = exp(-max(hy - 0.12, 0.0) * 26.0) * (1.0 - smoothstep(0.1, 0.25, hy) * 0.5);   // only the deck base next to the slit (lit is ~20x the dark deck)
              float baseLit = under * (0.35 + 0.65 * pow(toward, 1.2)) * (1.0 - smoothstep(0.45, 0.75, dn) * 0.6);
              vec3 dk = mix(uSC[2], uSC[3], 0.3 * (1.0 - toward)) * (0.8 + 0.4 * vn(p * 3.0));
              ccl = mix(dk, mix(uSC[1], uSC[0], pow(toward, 1.5)), baseLit);
              ccl = mix(ccl, uSC[2] * 0.8, frag * (1.0 - deck));
              float rim = smoothstep(0.012, 0.0, top - hy);
              ccl = mix(ccl, mix(uSC[4], mix(uSC[4], uSC[0], 0.5), rim * toward), lowc);
            }
            col = mix(sc, ccl, scl);
            a = smoothstep(-0.25, 0.0, d.y + 0.05);
          }
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(20000, 48, 24), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);
  }
  update(cam) {
    this.mesh.position.copy(cam);
    // moon: roughly opposite the sun, kept above the horizon at night
    const s = this.atmo.uSunDir.value; this.u.uMoon.value.set(-s.x * 0.8 + 0.2, Math.max(0.35, -s.y + 0.25), -s.z * 0.8 + 0.3).normalize();
    this.u.uRain.value = Math.min(1, this.atmo.w.rain * 1.6); this.u.uCu.value = this.atmo.w.cu || 0;
    const L = this.atmo.look, on = !!(L && L.on); this.u.uGrade.value = on ? 1 : 0;
    if (on) {
      this.u.uNightW.value = L.w.night;
      for (let i = 0; i < 5; i++) this.u.uP.value[i].copy(L.sky[i]).multiplyScalar(L.T.skyK);   // art palette x brightness trim
      this.u.uGold.value = L.goldW || 0;   // look-AB2 golden-hour haze layer (look.GD.skyHex x exposure)
      if (L.goldW > 0.001) for (let i = 0; i < 3; i++) sceneFromDisplay(L.GD.skyHex[i], this.atmo.renderer.toneMappingExposure, this.u.uG.value[i]);
      this.u.uSS.value = L.ssW ? 1 : 0;   // 2026-12-19 sunset style
      if (L.ssW && L.ss) {
        const k = L.T.skyK * (L.T.skyK2 ?? 1) * (L.T.ssK ?? 1);   // same display trim as the SKY2 palette (the post chain darkens the dome ~3x)
        for (let i = 0; i < 6; i++) { this.u.uST.value[i].copy(L.ss.sky[i]).multiplyScalar(k); this.u.uSA.value[i].copy(L.ss.away[i]).multiplyScalar(k); }
        for (let i = 0; i < 5; i++) this.u.uSC.value[i].copy(L.ss.c[i]).multiplyScalar(k);
        this.u.uSG.value.copy(L.ss.glow).multiplyScalar(k); this.u.uSP.value.set(L.ssType, L.ssCov, L.ssDisc);
      }
      this.u.uSky2.value = L.sky2On ? 1 : 0;   // look-AB2 sky palette (look.SKY2) x the same trim
      if (L.sky2On) for (let i = 0; i < 5; i++) this.u.uQ.value[i].copy(L.sky2[i]).multiplyScalar(L.T.skyK * (L.T.skyK2 ?? 1));
      // night skyglow: warm grey horizon / deep slate zenith (display ~#3a3742 / ~#151c29), scaled from the palette's deep end
      const nh = this.u.uNHor.value.copy(L.sky[3]).lerp(L.sky[0], 0.07), lh = 0.2126 * nh.r + 0.7152 * nh.g + 0.0722 * nh.b;
      nh.lerp(new THREE.Color(lh, lh, lh), 0.35).multiplyScalar(L.T.nSky);                        // desaturated warm-grey skyglow
      const nz = this.u.uNZen.value.copy(L.sky[4]), lz = 0.2126 * nz.r + 0.7152 * nz.g + 0.0722 * nz.b;
      nz.lerp(new THREE.Color(lz, lz, lz), 0.2).multiplyScalar(0.8 * L.T.nSky);
      if (L.sky2On) {   // look-AB2 night: skyglow from the SKY2 slate + a little warm (sodium/LED on low cloud), more desaturated: no lavender
        const T = L.T, nW = T.nWarm ?? 0.08, nD = T.nDesat ?? 0.75, nK = T.nK2 ?? 0.65;
        nh.copy(L.sky2[3]).lerp(L.sky2[0], nW); const l2 = 0.2126 * nh.r + 0.7152 * nh.g + 0.0722 * nh.b;
        nh.lerp(new THREE.Color(l2, l2, l2), nD).multiplyScalar(T.nSky * nK);
        nz.copy(L.sky2[4]); const z2 = 0.2126 * nz.r + 0.7152 * nz.g + 0.0722 * nz.b;
        nz.lerp(new THREE.Color(z2, z2, z2), 0.3).multiplyScalar(0.8 * T.nSky * nK);
      }
    }
  }
}
