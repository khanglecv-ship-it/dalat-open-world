import * as THREE from 'three';
import { worldVaryings } from '../rendering/glsl.js';
import { CHUNK } from '../terrain/terrain.js';
import { WetRoad, WET_ON } from '../rendering/wetRoad.js';

// Road network from OSM centrelines (tools/process_geo.py; alley widths/classes corrected by tools/alley_fix.py).
// Ribbons are bucketed per 250 m cell (one draw call per cell, all road kinds share one material).
//  * Major roads (rank >= 3, and anything not an alley): smoothed DEM profile, sidewalks + curbs on urban roads,
//    sidewalks clipped at junction mouths (they used to run straight across the other carriageway).
//  * Alleys (service, living_street, narrow residential, footway, pedestrian, path, track): draped on the exact LOD0
//    terrain triangulation (no floating / buried lanes), trimmed at the parent's edge and blended to its surface.
//    Concrete hẻm get side gutters; surfaces come from roads.json `sf`.
//  * Steps: real treads and risers following the terrain, risers ~0.16 m (or the OSM step_count), cheek walls.
//  * Footway bridges: deck slab + parapets. Zebra crossings only where they lie on a carriageway.
//  * Footways / stairs that meet a street with roads.js sidewalks start at the sidewalk's back edge, at kerb height.
//  * roads.json `pt` = 1: flower-painted steps (PĐP 2026); `dv` = central divider width (two flights), tools/alley_fix.py.
// ?alleys=0 restores the previous renderer (everything as flat ribbons on the DEM profile); ?roadsrc=pre loads
// roads.pre_alley.json (the data before the alley pass) — both only for before/after comparisons.
const KIND = { footway: 1, pedestrian: 1, steps: 3, path: 2, track: 2, corridor: 1 };
const MARK = { trunk: 2, primary: 2, secondary: 1, tertiary: 1, motorway: 2, primary_link: 1, secondary_link: 1 };
const RANK = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, primary_link: 5, secondary_link: 4, tertiary_link: 4, unclassified: 3, residential: 3, living_street: 2, pedestrian: 2, service: 1, track: 0, footway: 0, path: 0, steps: 0 };
// shader surface codes (vRoad.z)
const S = { ASPH: 0, CONC: 1, DIRT: 2, STEP: 3, SIDE: 4, CURB: 5, PAVE: 6, FLAG: 7, ZEBRA: 8, WALL: 9 };
const SF = { a: S.ASPH, c: S.CONC, d: S.DIRT, p: S.PAVE, f: S.FLAG };
const ALLEY = new Set(['service', 'footway', 'steps', 'path', 'track', 'living_street', 'pedestrian', 'corridor']);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// wet (optional, wet-D1): a WetRoad (src/rendering/wetRoad.js). Without it the shader text is exactly the old one (?wet=0);
// with it the wet hooks are spliced in and the material gets its own program cache key.
export function makeRoadMaterial(env, wet = null) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const WH = wet ? wet.hooks : null;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = env.uWet; sh.uniforms.uLampP = env.uLampP; sh.uniforms.uLampK = env.uLampK;
    if (wet) Object.assign(sh.uniforms, wet.uniforms, { uWet: env.uWet });
    worldVaryings(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad;\nvarying vec4 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoad;\nuniform float uWet;\nuniform vec3 uLampP[12];\nuniform float uLampK;\nfloat gRough; float gWetM;' + (WH ? WH.decl : ''))
      .replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      // vRoad: x = signed metres from centre, y = metres along (steps: metres behind the nosing), z = surface kind
      // (0 asphalt,1 concrete lane,2 dirt,3 steps,4 sidewalk,5 curb,6 pavers,7 flagstone,8 zebra,9 tiled wall), w = marking code + half width/100
      vec2 wp = vWPos.xz;
      float kind = floor(vRoad.z + 0.5);
      float n1 = fbm(wp*0.6), n2 = vnoise(wp*7.0), n3 = fbm3(wp*0.08);
      vec3 col; float rough = 0.85;
      float hw = fract(vRoad.w)*100.0; float mark = floor(vRoad.w);
      bool vert = abs(vWNrm.y) < 0.5;
      if (kind < 0.5 || (kind > 7.5 && kind < 8.5)) {
        // package E (2026-12-15): aged, oxidised highland asphalt is a warm mid grey, not blue-black. The base is a touch
        // warm so the blue skylight in shade lands on neutral grey; roughness is high (exposed aggregate, dust), which
        // also stops the sky reflection that read as navy at grazing angles.
        col = mix(vec3(0.205,0.195,0.18), vec3(0.285,0.272,0.25), n1);
        // aggregate: light stone chips + dark binder speckle at two scales
        float ag = vnoise(wp*38.0), ag2 = vnoise(wp*95.0 + 3.1);
        col *= 0.88 + 0.16*ag + 0.08*smoothstep(0.75,0.95,ag2);
        col = mix(col, vec3(0.42,0.40,0.37), smoothstep(0.84,0.93,ag2)*0.55);
        rough = 0.92 + 0.06*ag;
        // dust film toward the kerbs and a dark oil-drip band down the middle of each lane
        col = mix(col, vec3(0.34,0.31,0.27), smoothstep(hw*0.55, hw, abs(vRoad.x))*0.25*(0.6 + 0.4*n1));
        col *= 1.0 - 0.10*(1.0 - smoothstep(0.0, 0.45, abs(abs(vRoad.x) - hw*0.25)))*smoothstep(0.35, 0.65, vnoise(wp*vec2(0.9, 0.35)));
        if (kind > 7.5) {
          // zebra crossing: bars along the traffic direction, 0.5 m bar / 0.5 m gap. Worn: paint is an off-white film
          // (not pure white), rubbed off in the wheel tracks, chipped at the edges, dirty, with aggregate showing through.
          float bar = step(0.5, fract(vRoad.y/1.0)) * (1.0 - smoothstep(hw-0.2, hw-0.1, abs(vRoad.x)));
          float track = 1.0 - smoothstep(0.25, 0.9, abs(abs(vRoad.x) - hw*0.5));
          float paint = bar * smoothstep(0.2, 0.55, fbm3(wp*1.7) + 0.3 - 0.35*track) * (0.55 + 0.35*n2);
          paint *= 1.0 - 0.6*smoothstep(0.62, 0.8, vnoise(wp*14.0)) - 0.25*smoothstep(0.5, 0.9, ag);
          col = mix(col, vec3(0.56,0.55,0.51)*(0.85 + 0.15*n1), clamp(paint, 0.0, 1.0));
          rough = mix(rough, 0.75, paint);
        } else {
        // older surface course: worn, lighter and greyer in irregular areas
        col = mix(col, col*1.22 + 0.025, smoothstep(0.5,0.75,n3)*0.65);
        // rectangular trench / utility-cut patches (fresh dark asphalt, crisp edges), seeded per 9 m strip
        float cell = floor(vRoad.y/9.0); float rp = h21(vec2(cell, 7.0));
        if (rp > 0.84) {   // ~1 strip in 6 (was 1 in 2.6: read as a checkerboard from street level)
          float py0 = cell*9.0 + 1.0 + rp*3.0, py1 = py0 + 1.2 + h21(vec2(cell,3.0))*4.0;
          float px0 = -hw + h21(vec2(cell,5.0))*hw, px1 = px0 + 0.6 + h21(vec2(cell,9.0))*hw*0.8;
          float inP = step(py0, vRoad.y)*step(vRoad.y, py1)*step(px0, vRoad.x)*step(vRoad.x, px1);
          float edgeP = inP*(1.0 - smoothstep(0.0,0.05,min(min(vRoad.y-py0, py1-vRoad.y), min(vRoad.x-px0, px1-vRoad.x))));
          col = mix(col, col*0.74 + vec3(0.012)*(0.9+0.2*ag), inP*(0.45 + 0.3*n2));   // fresher, a shade darker; mottled, not a flat decal
          col = mix(col, col*0.6, edgeP*0.5); rough = mix(rough, 0.9, inP);   // was 0.7: the smoother patch glinted as a flat white slab into the sun (tcd_downhill)
        }
        // hairline crack network (voronoi-ish from value noise ridges)
        float cr = abs(vnoise(wp*1.3) - 0.5) + abs(vnoise(wp*2.9 + 1.7) - 0.5)*0.5;
        col *= 1.0 - 0.45*(1.0 - smoothstep(0.0, 0.025, cr))*smoothstep(0.45,0.7,n3+0.2*n1);
        // manhole cover every ~37 m on one wheel track
        vec2 mh = vec2(vRoad.x - hw*0.35, mod(vRoad.y, 37.0) - 18.5);
        float md = length(mh); if (md < 0.34 && hw > 2.4) { col = mix(vec3(0.13,0.12,0.11), vec3(0.22,0.2,0.18), step(0.5, fract((mh.x+mh.y)*8.0)))*(md > 0.3 ? 0.6 : 1.0); rough = 0.55; }
        // gutter band at the kerb: darker, damp, debris
        float gut = smoothstep(hw-0.55, hw-0.1, abs(vRoad.x));
        col = mix(col, col*0.62 + vec3(0.02,0.018,0.01), gut*0.7); rough = mix(rough, 0.55, gut*0.5);
        // patch repairs and stains
        col = mix(col, col*0.78, smoothstep(0.64,0.68,n3)*0.45);
        col = mix(col, vec3(0.30,0.27,0.22), smoothstep(0.7,0.9,fbm3(wp*0.3))*0.35*smoothstep(hw-2.0,hw,abs(vRoad.x)));
        // tyre polish along wheel tracks
        float tr = abs(abs(vRoad.x) - hw*0.5);
        col *= 1.0 - 0.07*smoothstep(0.9,0.0,tr);
        // markings (1 white dashed centre, 2 double yellow + white edges, 3 yellow dashed centre + white edges)
        if (mark > 0.5) {
          float dash = step(0.5, fract(vRoad.y/6.0));
          float centre = (1.0-smoothstep(0.06,0.09,abs(vRoad.x))) * (mark > 1.5 && mark < 2.5 ? 1.0 : dash);
          float edge = mark > 1.5 ? (1.0-smoothstep(0.07,0.1,abs(abs(vRoad.x)-(hw-0.45)))) : 0.0;
          float m = max(centre, edge) * (0.6 + 0.3*n2) * smoothstep(0.3,0.6,fbm3(wp*1.5)+0.25) * (0.7 + 0.3*ag);
          col = mix(col, mark > 1.5 && centre > 0.5 ? vec3(0.62,0.50,0.20) : vec3(0.60,0.59,0.55), m);   // worn, dusty paint
        }
        }
      } else if (kind < 1.5) {
        // cast-in-place concrete hẻm: ~3.6 m slabs with sawn joints, centre joint on wide lanes, side gutters
        float sl = vRoad.y/3.6, sid = floor(sl); float dj = min(fract(sl), 1.0-fract(sl))*3.6;
        col = mix(vec3(0.50,0.49,0.46), vec3(0.60,0.585,0.55), n1) * (0.94 + 0.12*h21(vec2(sid, vRoad.x > 0.0 ? 1.0 : 0.0)));
        col *= 0.92 + 0.1*vnoise(wp*22.0);
        float joint = 1.0 - smoothstep(0.008, 0.025, dj);
        if (hw > 1.45) joint = max(joint, 1.0 - smoothstep(0.008, 0.025, abs(vRoad.x)));
        col *= 1.0 - 0.45*joint;
        // tyre-worn darker track in the middle, cement laitance lighter near the edges
        col *= 1.0 - 0.08*smoothstep(0.8*hw, 0.0, abs(vRoad.x))*smoothstep(0.3,0.7,n1);
        float cr = abs(vnoise(wp*1.9 + 4.0) - 0.5);
        col *= 1.0 - 0.35*(1.0 - smoothstep(0.0, 0.02, cr))*smoothstep(0.55,0.75,n3+0.15*n1);
        // gutters: darker damp band with leaf litter, moss right at the wall
        float gut = hw > 1.15 ? smoothstep(hw-0.5, hw-0.25, abs(vRoad.x)) : 0.0;
        col = mix(col, col*0.6 + vec3(0.03,0.03,0.015), gut*0.75);
        col = mix(col, vec3(0.20,0.24,0.12), smoothstep(hw-0.12, hw, abs(vRoad.x))*smoothstep(0.35,0.7,n1)*0.6);
        col = mix(col, vec3(0.32,0.24,0.17), smoothstep(0.72,0.9,fbm3(wp*0.4))*0.3);   // red soil washed in
        rough = mix(0.8, 0.6, gut);
      } else if (kind < 2.5) {
        col = mix(vec3(0.36,0.24,0.16), vec3(0.47,0.36,0.25), n1);
        col = mix(col, vec3(0.25,0.28,0.13), smoothstep(0.5,0.8,n3) * smoothstep(hw*0.3, hw, abs(vRoad.x)));
        rough = 0.95;
      } else if (kind < 3.5) {
        // steps: cast concrete / granite treads, worn light nosing, dark joint at the back, stained risers
        col = mix(vec3(0.44,0.43,0.40), vec3(0.54,0.52,0.48), n1) * (0.92 + 0.1*vnoise(wp*18.0));
        if (vert) { col *= 0.78; col = mix(col, vec3(0.16,0.17,0.12), smoothstep(0.55,0.9,vnoise(vec2(wp.x+wp.y, vWPos.y*0.5)*3.0))*0.35); }
        else {
          col = mix(col, col*1.18 + 0.03, 1.0 - smoothstep(0.03, 0.07, vRoad.y));
        }
        col = mix(col, vec3(0.20,0.24,0.12), smoothstep(hw-0.18, hw, abs(vRoad.x))*smoothstep(0.4,0.75,n1)*0.7);   // moss at the cheeks
        rough = 0.86;
        if (mark > 0.5) {
          // flower-painted public stair (PĐP 2026 frame): leaf-green ground, sky-blue band toward the top, big pink /
          // orange / white blossoms spanning several risers, white edge stripe. Designs are original, not traced.
          vec2 q = vec2(vRoad.x, vert ? vWPos.y * 2.2 : vWPos.y * 2.2 + vRoad.y * 0.35);
          float band = smoothstep(0.55, 0.75, fract(vWPos.y * 0.09 + 0.3));
          vec3 pc = mix(vec3(0.20,0.52,0.24), vec3(0.32,0.62,0.30), vnoise(q * 0.9));
          pc = mix(pc, vec3(0.38,0.62,0.86), band * 0.85);
          vec2 cq = q / 1.15; vec2 ci = floor(cq); vec2 cf = fract(cq) - 0.5 + (vec2(h21(ci), h21(ci + 7.3)) - 0.5) * 0.5;
          float r0 = length(cf), ang = atan(cf.y, cf.x), pet = 0.28 + 0.07 * cos(ang * 5.0 + h21(ci + 2.1) * 6.28);
          float fl = step(0.35, h21(ci + 4.4)) * (1.0 - smoothstep(pet - 0.02, pet + 0.02, r0));
          float hue = h21(ci + 9.9);
          vec3 fc = hue < 0.4 ? vec3(0.95,0.55,0.68) : hue < 0.7 ? vec3(0.96,0.62,0.22) : vec3(0.95,0.94,0.90);
          fc = mix(fc, vec3(0.98,0.85,0.25), 1.0 - smoothstep(0.05, 0.09, r0));
          pc = mix(pc, fc, fl);
          pc = mix(pc, vec3(0.92,0.92,0.88), 1.0 - smoothstep(0.08, 0.12, hw - abs(vRoad.x)));
          col = pc * (0.9 + 0.1 * n2) * (vert ? 0.9 : 1.0); rough = 0.6;
        }
      } else if (kind < 5.5 || (kind > 9.5 && kind < 10.5)) {
        // tiled sidewalk / curb (terrazzo-like squares common in Da Lat centre); 10 = pre-alley-pass plain concrete
        vec2 g = fract(vec2(vRoad.x, vRoad.y)/0.4);
        float joint = 1.0 - smoothstep(0.0,0.04,min(min(g.x,1.0-g.x),min(g.y,1.0-g.y)));
        // package E: warmer, dirtier cement tiles with per-tile tone, stains and the odd cracked / replaced tile
        vec2 tid = floor(vec2(vRoad.x, vRoad.y)/0.4); float th = h21(tid + 0.37);
        col = mix(vec3(0.42,0.40,0.36), vec3(0.50,0.47,0.42), n1) * (0.9 + 0.14*th);
        col = mix(col, vec3(0.30,0.27,0.23), smoothstep(0.6,0.85,fbm3(wp*0.9))*0.35);
        if (kind > 4.5 && kind < 5.5) col = vec3(0.47,0.46,0.43)*(0.9+0.2*n2);
        else if (kind < 4.5) { col *= (1.0 - 0.18*step(0.94, th)) * (1.0 - 0.25*joint); }
        col = mix(col, vec3(0.20,0.22,0.12), smoothstep(0.65,0.85,n3)*0.4);
        rough = 0.8;
      } else if (kind < 6.5) {
        // hexagonal cement pavers (market bridge, plazas): pink-brown with an ochre edge strip
        vec2 q = vec2(vRoad.x, vRoad.y) / 0.32; vec2 r2 = vec2(1.0, 1.732);
        vec2 ha = mod(q, r2) - r2*0.5, hb = mod(q - r2*0.5, r2) - r2*0.5; vec2 hh = dot(ha,ha) < dot(hb,hb) ? ha : hb;
        vec2 hid = q - hh; float he = 0.5 - max(abs(hh.x), abs(hh.x)*0.5 + abs(hh.y)*0.866);
        col = mix(vec3(0.50,0.36,0.32), vec3(0.58,0.44,0.38), h21(floor(hid*7.0))) * (0.9 + 0.15*n1);
        col = mix(col, vec3(0.62,0.50,0.30), step(hw - 0.45, abs(vRoad.x)));
        col *= 1.0 - 0.4*(1.0 - smoothstep(0.02, 0.06, he));
        rough = 0.78;
      } else if (kind < 7.5) {
        // irregular flagstones / setts (park paths, upper Dốc Nhà Làng): running courses of uneven slabs
        vec2 q = wp * vec2(1.6, 2.1); float row = floor(q.y); q.x += h21(vec2(row, 3.0))*3.0 + 0.35*vnoise(q*1.3);
        vec2 cid = floor(q); vec2 f = fract(q);
        float e = min(min(f.x, 1.0-f.x)*0.62, min(f.y, 1.0-f.y)*0.48) + 0.03*(vnoise(wp*9.0)-0.5);
        float t = h21(cid + row*7.1);
        col = mix(vec3(0.33,0.32,0.30), vec3(0.47,0.43,0.38), t) * (0.9 + 0.15*n2);
        col = mix(col, vec3(0.41,0.30,0.22), step(0.8, h21(cid*3.3))*0.5);
        float jn = 1.0 - smoothstep(0.015, 0.05, e);
        col = mix(col, mix(vec3(0.10,0.09,0.07), vec3(0.16,0.22,0.10), smoothstep(0.4,0.7,n1)), jn*0.85);
        rough = mix(0.8, 0.95, jn);
      } else if (kind > 10.5) {
        // pre-alley-pass steps: flat ribbon with painted-on stripes
        float st = fract(vRoad.y/0.32);
        col = mix(vec3(0.46,0.45,0.42), vec3(0.55,0.53,0.5), n1) * (0.82 + 0.18*smoothstep(0.0,0.15,st));
      } else {
        // tiled parapet / bridge deck sides: small white wall tiles, grime streaks
        vec2 g = fract(vec2(vRoad.y, vWPos.y)/vec2(0.2, 0.2));
        float joint = 1.0 - smoothstep(0.0, 0.06, min(min(g.x,1.0-g.x),min(g.y,1.0-g.y)));
        col = vec3(0.80,0.80,0.77)*(0.92 + 0.08*n2) * (1.0 - 0.18*joint);
        col = mix(col, vec3(0.35,0.33,0.28), smoothstep(0.55,0.85,vnoise(vec2(vRoad.y*0.7, vWPos.y*0.15)))*0.35);
        rough = 0.55;
      }${WH ? WH.color : ''}
      float wet = uWet * (0.7 + 0.3*n1);
      col *= 1.0 - 0.45*wet;
      gRough = rough; gWetM = vert ? 0.0 : wet * smoothstep(0.3, 0.75, fbm3(vWPos.xz*0.5) + 0.25);
      diffuseColor.rgb = col;${WH ? WH.colorPost : ''}
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(gRough, 0.12 + 0.25*smoothstep(0.4,0.7,fbm3(vWPos.xz*0.5)), uWet);' + (WH ? WH.rough : ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uLampK > 0.01 && gWetM > 0.02) {
        vec3 V = vWPos - cameraPosition; float dv = length(V); V /= dv; vec2 vh = normalize(V.xz);
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          vec3 L = uLampP[i]; if (L.y < -1000.0) continue;
          vec3 M = vec3(L.x, 2.0 * vWPos.y - L.y, L.z) - cameraPosition; float dm = length(M); vec3 m = M / dm;
          float az = 1.0 - dot(vh, normalize(m.xz));
          float el = V.y - m.y;
          float w = exp(-az / (0.00012 + 0.00035 * roughnessFactor)) * exp(-el * el / 0.006) * step(dv, dm);
          acc += w / (1.0 + dm * 0.025);
        }
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * acc * uLampK * gWetM * 2.2;
      }`);
    if (WH) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + WH.normal)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + WH.ibl);
  };
  if (wet) { mat.customProgramCacheKey = () => 'roads:wetD1'; mat.name = 'roads:wet'; }
  return mat;
}

// OSM ways whose surface is modelled by a landmark GLB; drawing them here would double the deck
const REPLACED_BY_MODEL = new Set([
  1481504928,   // Cam Ly footbridge over the pool (camly_park.glb, build_camly.py)
]);

// footway bridges whose deck is also a walkable volume of a landmark GLB (cho_da_lat bridge_deck ramp): under the deck
// (terrain > 2.5 m below it) query() must not return the deck, or ground() lifts / blocks walkers on the paved walkway
// under the cầu nổi (market-ground2, 15 Dec 2026: walk test stuck at the deck edge). On the deck the volume carries them.
const HERO_DECK = new Set([
  1067653029,   // Chợ Đà Lạt cầu nổi (lm_market.py bridge)
]);

// world (x, z) polygons where roads.js draws NO sidewalk strip (tested at the strip's mid line): a landmark lays its own
// paving flush with the carriageway there; the strip is laid flush instead (carriageway surface, kerb height 0). Rạp Hòa Bình forecourt apron (hoabinh-fix request, 15 Dec 2026; video
// QEwy90 13:00: the plaza runs straight into the road): E edge = W sidewalk of 308440895, S edge = N sidewalk of 407703277.
const NO_SIDEWALK = [
  [[-109.0, -85.0], [-102.5, -85.0], [-102.5, -68.0], [-109.0, -68.0]],
  [[-131.0, -75.5], [-102.5, -75.5], [-102.5, -64.8], [-131.0, -64.8]],
  // the triangle "island" south of the forecourt, between 407703277 (N), Nguyễn Chí Thanh 1215271180 (W) and Lê Đại Hành
  // 1226367530 (E), down to its south apex: an open flush asphalt square in reality (video QEwy90 11:00 / 13:00; owner
  // correction 15 Dec 2026). Catches the inner sidewalk of each of the three roads only (edges run inside the carriageways).
  // khb-square: apex extended from z -33 to -28 (the kerbed sliver island left at the tip is gone; edges still inside the carriageways)
  [[-137.0, -66.0], [-103.5, -59.5], [-111.0, -28.0], [-114.0, -28.0]],
];

// world boxes [x0, z0, x1, z1] where the WALK surface on a roads.js sidewalk is its drawn top (query() returns the
// recorded sidewalk quad there). Elsewhere walkers use the terrain on sidewalks (old behaviour, unchanged). Khu Hòa Bình
// NE corner (hoabinh-hero, 15 Dec 2026): the east sidewalk of loop road 308440895 is drawn 0.6-0.87 m above the terrain
// (the carriageway is raised to its smoothed profile), so the player walked ~0.6 m below the drawn paving.
// Also the flush strips of the KHB triangle square (NO_SIDEWALK entry 3): walk on the drawn asphalt, not the terrain below.
const SIDE_WALK = [
  [-90.0, -140.0, -70.0, -110.0],
  [-140.0, -70.0, -100.0, -14.0],   // khb-square round 2: to z -14 so the apex edge ramp (KHB_SQUARE.ramps) is walked on
];

// khb-square (15 Dec 2026): the inside of the KHB triangle square (NO_SIDEWALK entry 3) is drawn as asphalt in this
// mesh, on a smooth surface blended between the three carriageways (exactly their drawn height at the carriageway
// edge), so carriageways and square are one continuous surface. No flush strips are drawn inside this polygon (flat
// strips of two roads 0.3-0.6 m apart met in a step near the south apex). The 5 m terrain grid cannot follow the
// 0.5-0.9 m cross-fall between Nguyễn Chí Thanh and Lê Đại Hành; the terrain is kept just under the fill by
// tools/slope_fix.py --khb-square. Walkers use the drawn quads (SIDE_WALK box 2).
const KHB_SQUARE = { poly: 2, roads: [407703277, 1215271180, 1226367530], cell: 1.0, under: 0.012, cx: -118.0, hw: 7.5,
  // edge ramps (round 2, see _squareFill): hi = higher carriageway, lo = the one it steps down to; box [x0, z0, x1, z1];
  // (optional cut = { s, w }: fade the ramp out where the along-distance from hi's first vertex drops below s; unused)
  ramps: [
    { hi: 1215271180, lo: 407703277, box: [-136, -71, -124, -60], L: 2.5 },
    { hi: 1215271180, lo: 1226367530, box: [-121, -42, -100, -14], L: 2.5 },
  ] };

export class Roads {
  constructor(hf, scene, env) {
    this.hf = hf; this.scene = scene; this.env = env; this.mat = makeRoadMaterial(env);
    this.group = new THREE.Group(); this.group.name = 'roads'; scene.add(this.group);
    this.hash = new Map(); this.HS = 25; this.list = [];
    const q = new URLSearchParams(location.search);
    this.legacy = q.get('alleys') === '0';
    this.stats = { alleys: 0, steps: 0, risers: 0, bridges: 0, crossings: 0, sidewalkCuts: 0, verts: 0, tris: 0, buckets: 0, samples: 0, buried: 0, floating: 0, maxBuried: 0 };
  }
  async load(url) {
    const q = new URLSearchParams(location.search);
    url = url || (q.get('roadsrc') === 'pre' ? 'public/assets/geo/roads.pre_alley.json' : 'public/assets/geo/roads.json');
    this.list = (await (await fetch(url)).json()).filter(r => !REPLACED_BY_MODEL.has(r.id));
    this.hero = null;
    try { this.hero = (await (await fetch('public/models/city/rules.json')).json()).hero || null; } catch (e) { this.hero = null; }
    for (const r of this.list) {
      const p = r.p, n = p.length / 3;
      r.n3 = n; r.rank = RANK[r.c] ?? 1; r.kind = KIND[r.c] ?? 0;
      r.urban = false;
      for (let i = 0; i < n; i += 4) if (this.hf.coverAt(p[i * 3], p[i * 3 + 2]) === 50) { r.urban = true; break; }
      r.surf = r.c === 'steps' ? S.STEP : (r.sf && SF[r.sf] !== undefined ? SF[r.sf] : r.kind === 0 ? S.ASPH : r.kind);
      r.alley = !this.legacy && !r.b && r.xm === undefined && (ALLEY.has(r.c) || (r.c === 'residential' && r.w < 6));
      r.lift = 0.06 + r.rank * 0.012;
      r.hasSide = !this.legacy ? this._hasSidewalk(r) : (r.urban && r.kind === 0 && r.rank >= 3 && r.b === 0 && r.w >= 6);
      for (let i = 0; i < n - 1; i++) this._hashSeg(r, i);
    }
    if (!this.legacy) {
      // drape alleys (needs the hash of the original geometry for junction search), then re-hash the final polylines
      this._pre = true;
      for (const r of this.list) if (r.alley) this._drape(r);
      this._pre = false;
      this.hash = new Map();
      for (const r of this.list) for (let i = 0; i < r.n3 - 1; i++) this._hashSeg(r, i);
    }
    this._build();
    // wet-D1: after-rain wet road on TCĐ / TBH / Khu Hòa Bình / market roads (src/rendering/wetRoad.js); ?wet=0 = old road
    this.matDry = this.mat;
    if (WET_ON && !this.legacy) {
      try {
        this.wet = new WetRoad(this, this.env, { square: NO_SIDEWALK[KHB_SQUARE.poly] });
        this.matWet = makeRoadMaterial(this.env, this.wet);
        this.setWet(true);
      } catch (e) { console.error('[wetRoad] disabled', e); this.wet = null; this.matWet = null; this.mat = this.matDry; }
    }
    if (!/[?&]rmerge=0/.test(location.search)) this._mergeBlocks();
    return this;
  }
  // perf 19/12: the per-250 m road buckets on the DRY material are merged into 750 m blocks (3 x 3 cells): the same
  // vertices and normals (computed per bucket before the merge), the same material, ~5-8x fewer draw calls (roads were
  // ~450 calls from the city view). Buckets on the wet material (wet zone, swapped by setWet) stay separate, so the
  // wet A/B swap still only touches its zone. ?rmerge=0 = old path.
  _mergeBlocks(B = 3) {
    const groups = new Map();
    for (const m of [...this.group.children]) {
      const k = /^roads:(-?\d+),(-?\d+)$/.exec(m.name || '');
      if (!k || !m.isMesh || m.material !== this.matDry || (this.matWet && m.material === this.matWet)) continue;
      const bk = Math.floor(+k[1] / B) + ',' + Math.floor(+k[2] / B);
      let a = groups.get(bk); if (!a) groups.set(bk, a = []); a.push(m);
    }
    let merged = 0;
    for (const [bk, list] of groups) {
      if (list.length < 2) continue;
      let nv = 0, ni = 0; for (const m of list) { nv += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), rd = new Float32Array(nv * 4), idx = new Uint32Array(ni);
      let v0 = 0, i0 = 0;
      for (const m of list) {
        const g = m.geometry, n = g.attributes.position.count, I = g.index.array;
        pos.set(g.attributes.position.array.subarray(0, n * 3), v0 * 3); nrm.set(g.attributes.normal.array.subarray(0, n * 3), v0 * 3); rd.set(g.attributes.aRoad.array.subarray(0, n * 4), v0 * 4);
        for (let k = 0; k < I.length; k++) idx[i0 + k] = I[k] + v0;
        v0 += n; i0 += I.length; this.group.remove(m); g.dispose();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('aRoad', new THREE.BufferAttribute(rd, 4));
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.matDry); m.receiveShadow = true; m.name = 'roads:block:' + bk; m.userData.roadBlock = true; m.matrixAutoUpdate = false;
      this.group.add(m); merged += list.length;
    }
    this.stats.mergedBuckets = merged; this.stats.meshes = this.group.children.length;
  }
  // swap the zone's road meshes (and later users of roads.mat, e.g. archStreet junction asphalt) dry <-> wet
  setWet(on) {
    if (!this.matWet) return false;
    const to = on ? this.matWet : this.matDry; let n = 0;
    this.mat = to;
    this.scene.traverse(o => {
      if (!o.isMesh || o.userData.roadBlock || (o.material !== this.matDry && o.material !== this.matWet)) return;   // perf 19/12: merged dry blocks never touch the wet zone
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
      if (!this.wet.touches(s)) return;
      o.material = to; n++;
    });
    this.wet.stats.meshes = n;
    return on;
  }
  _hasSidewalk(r) {
    if (r.sw === 0) return false;
    if (r.sw === 1) return r.b === 0;
    return r.urban && r.kind === 0 && r.rank >= 3 && r.b === 0 && r.w >= 6;
  }
  _hashSeg(r, i) {
    const p = r.p, ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5], m = r.w / 2 + 3;
    const HS = this.HS;
    for (let gx = Math.floor((Math.min(ax, bx) - m) / HS); gx <= Math.floor((Math.max(ax, bx) + m) / HS); gx++)
      for (let gz = Math.floor((Math.min(az, bz) - m) / HS); gz <= Math.floor((Math.max(az, bz) + m) / HS); gz++) {
        const k = gx * 100003 + gz; let a = this.hash.get(k); if (!a) this.hash.set(k, a = []); a.push(r, i);
      }
  }
  // exact height of the rendered LOD0 terrain (terrain.js triangulates each 5 m quad along (i+1,j)-(i,j+1))
  tY(x, z) {
    const hf = this.hf;
    let fx = (x - hf.x0) / hf.cell, fz = (z - hf.z0) / hf.cell;
    fx = Math.min(Math.max(fx, 0), hf.nx - 1.0001); fz = Math.min(Math.max(fz, 0), hf.nz - 1.0001);
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, n = hf.nx, h = hf.h, k = j * n + i;
    return tx + tz <= 1 ? h[k] + (h[k + 1] - h[k]) * tx + (h[k + n] - h[k]) * tz
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - tx) + (h[k + 1] - h[k + n + 1]) * (1 - tz);
  }
  // highest of the terrain surfaces that can be on screen here: LOD0 chunks (5 m quads sampled from the bilinear field,
  // so ~ hf.height) and LOD1 (10 m triangles = tY)
  meshY(x, z) { return Math.max(this.hf.height(x, z), this.tY(x, z)); }
  // nearest road surface under (x,z): {y, road, seg, dist, t} or null
  query(x, z, extra = 0) {
    const a = this.hash.get(Math.floor(x / this.HS) * 100003 + Math.floor(z / this.HS));
    const sw = this.walkSide && this.walkSide.length && SIDE_WALK.some(b => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]) ? this._sideWalkY(x, z) : null;
    if (!a) return sw;
    let best = null;
    for (let q = 0; q < a.length; q += 2) {
      const r = a[q], i = a[q + 1], p = r.p;
      const ax = p[i * 3], ay = p[i * 3 + 1], az = p[i * 3 + 2], bx = p[i * 3 + 3], by = p[i * 3 + 4], bz = p[i * 3 + 5];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (d <= r.w / 2 + extra && (!best || r.rank > best.road.rank || (r.rank === best.road.rank && d < best.dist))) {
        if (HERO_DECK.has(r.id) && this.hf.height(x, z) < ay + (by - ay) * t - 2.5) continue;
        let y;
        if (r.stp) y = this._stepLevel(r, r.S[i] + t * (r.S[i + 1] - r.S[i]));
        else if (r.alley) y = ay + (by - ay) * t;
        else {   // same terrain-follow rule as the mesh (build(): follow), so feet and wheels sit on the drawn asphalt
          let base = ay + (by - ay) * t;
          if (!this.legacy && !r.b) base = Math.max(base, this.meshY(ax + dx * t, az + dz * t), Math.min(this.meshY(x, z), base + 0.6));
          y = base + 0.1;
        }
        best = { y, road: r, seg: i, dist: d, t };
      }
    }
    if (sw && (!best || sw.y > best.y)) return sw;
    return best;
  }
  // walk surface = the DRAWN sidewalk top inside SIDE_WALK boxes (exact: the sidewalk quads recorded by _build)
  _sideWalkY(x, z) {
    let out = null;
    for (const w of this.walkSide) {
      if (x < w.bb[0] || x > w.bb[2] || z < w.bb[1] || z > w.bb[3]) continue;
      const P = w.P;
      for (const [A, B, C] of [[P[0], P[1], P[3]], [P[1], P[2], P[3]]]) {   // the two triangles quad() emits
        const d = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]); if (Math.abs(d) < 1e-9) continue;
        const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / d, v = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / d, k = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || k < -1e-4) continue;
        const y = u * A[1] + v * B[1] + k * C[1];
        if (!out || y > out.y) out = { y, road: w.road, seg: w.seg, dist: w.road.w / 2 + 0.5, t: 0, sidewalk: true };
      }
    }
    return out;
  }
  _stepLevel(r, s) {
    const st = r.stp; let lo = 0, hi = st.s.length;   // number of risers with position <= s
    while (lo < hi) { const m = (lo + hi) >> 1; if (st.s[m] <= s) lo = m + 1; else hi = m; }
    return st.lv[lo];
  }
  // distance from (x,z) to road o's centreline (hash-free, o.p)
  _distTo(o, x, z) {
    const p = o.p; let best = 1e9, bi = 0, bt = 0;
    for (let i = 0; i < o.n3 - 1; i++) {
      const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (d < best) { best = d; bi = i; bt = t; }
    }
    return { d: best, i: bi, t: bt };
  }
  // roads whose hashed segments come within `rad` of (x,z); fn(r, i, d, t)
  _around(x, z, fn) {
    const a = this.hash.get(Math.floor(x / this.HS) * 100003 + Math.floor(z / this.HS)); if (!a) return;
    for (let q = 0; q < a.length; q += 2) {
      const r = a[q], i = a[q + 1], p = this._pre ? (r.p0 || r.p) : r.p;
      const ax = p[i * 3], az = p[i * 3 + 2], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 5] - az, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
      fn(r, i, Math.hypot(x - ax - t * dx, z - az - t * dz), t);
    }
  }
  // rendered surface height of a major (legacy-profile) road at (x,z): profile + lift, edges clamped to terrain like _build
  _surfY(o, i, t, x, z) {
    const p = o.p; let base = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * t;
    if (!this.legacy && !o.b && !o.alley) base = Math.max(base, this.meshY(p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * t, p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * t));   // build(): follow
    return Math.max(base + o.lift, (this.legacy ? this.hf.height(x, z) : this.meshY(x, z)) + 0.04);
  }
  // parent road at an alley end (vertex k): the highest-rank other road passing through it
  _parentAt(r, k) {
    const p = r.p, x = p[k * 3], z = p[k * 3 + 2]; let best = null;
    this._around(x, z, (o, i, d, t) => {
      if (o === r || d > 0.6 || o.b || o.xm !== undefined) return;
      if (o.rank < r.rank) return;
      if (o.rank === r.rank && !(o.w > r.w + 0.3)) {           // equal rank: only if o passes through (not end-to-end)
        const op = o.p0 || o.p, on = op.length / 3;
        const e0 = Math.hypot(op[0] - x, op[2] - z), e1 = Math.hypot(op[on * 3 - 3] - x, op[on * 3 - 1] - z);
        if (Math.min(e0, e1) < 0.5) return;
      }
      if (!best || o.rank > best.o.rank || (o.rank === best.o.rank && o.w > best.o.w)) best = { o, i, t };
    });
    return best;
  }
  // ---------------------------------------------------------------- alleys: drape on the terrain
  _drape(r) {
    const p = r.p, n = r.n3, hw = r.w / 2;
    const S0 = new Float64Array(n); for (let i = 1; i < n; i++) S0[i] = S0[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]);
    const Lt = S0[n - 1]; if (Lt < 0.4) { r.alley = false; return; }
    const ends = [this._parentAt(r, 0), this._parentAt(r, n - 1)];
    // footways / stairs do not cut the parent's sidewalk (see _cuts), so they start at its back edge, at kerb height
    const kerb = ends.map((e, side) => {
      if (!e || r.kind === 0 || e.o.alley) return null;
      const k = side === 0 ? 0 : n - 1;
      // hero block: arch.js terraces (~0.2-0.25 m) leave a hole where query() hits this way -> start at the kerb line, one kerb riser up
      if (this._inHero(p[k * 3], p[k * 3 + 2])) return e.o.kind === 0 && e.o.w >= 4 ? { sw: 0.14, dh: 0.2 } : null;
      return e.o.hasSide ? { sw: e.o.rank >= 5 ? 2.6 : 1.6, dh: 0.16 } : null;
    });
    const trim = ends.map((e, side) => e ? Math.max(0, e.o.w / 2 + (kerb[side] ? kerb[side].sw - 0.12 : -(e.o.alley ? 0.15 : 0.3))) : 0);
    if (Lt - trim[0] - trim[1] < 0.6) { trim[0] = trim[1] = 0; kerb[0] = kerb[1] = null; }
    const s0 = trim[0], s1 = Lt - trim[1];
    const near = r.af || Math.hypot(p[0] + 2.4, p[2] + 80.3) < 2000 || Math.hypot(p[0] + 1900, p[2] - 100) < 900;
    const step = near ? 2.5 : 5.0;
    // stations along the trimmed centreline: original vertices + every crossing of a terrain triangle edge
    // (the LOD0 surface is exactly linear between those, so the centre follows the ground exactly)
    const ss = [s0];
    for (let i = 1; i < n - 1; i++) if (S0[i] > s0 + 0.05 && S0[i] < s1 - 0.05) ss.push(S0[i]);
    const hf = this.hf;
    for (let i = 0; i < n - 1; i++) {
      const L = S0[i + 1] - S0[i]; if (L < 1e-6 || S0[i + 1] < s0 || S0[i] > s1) continue;
      const fa = [(p[i * 3] - hf.x0) / hf.cell, (p[i * 3 + 2] - hf.z0) / hf.cell], fb = [(p[i * 3 + 3] - hf.x0) / hf.cell, (p[i * 3 + 5] - hf.z0) / hf.cell];
      for (const [u0, u1] of [[fa[0], fb[0]], [fa[1], fb[1]], [fa[0] + fa[1], fb[0] + fb[1]]]) {
        if (Math.abs(u1 - u0) < 1e-9) continue;
        for (let m = Math.ceil(Math.min(u0, u1)); m <= Math.floor(Math.max(u0, u1)); m++) {
          const sv = S0[i] + L * (m - u0) / (u1 - u0); if (sv > s0 + 0.05 && sv < s1 - 0.05) ss.push(sv);
        }
      }
    }
    ss.push(s1); ss.sort((a, b) => a - b);
    for (let k = ss.length - 2; k > 0; k--) if (ss[k + 1] - ss[k] < 0.04) ss.splice(k, 1);
    const st = [];
    for (let k = 0; k < ss.length; k++) {
      st.push(ss[k]);
      if (k < ss.length - 1) { const gap = ss[k + 1] - ss[k], m = Math.floor(gap / step); for (let j = 1; j <= m; j++) if (gap * j / (m + 1) > 0.05) st.push(ss[k] + gap * j / (m + 1)); }
    }
    st.sort((a, b) => a - b);
    const at = (s) => { // position + left normal (vertex-miter at original vertices)
      let i = 0; while (i < n - 2 && S0[i + 1] < s) i++;
      const L = S0[i + 1] - S0[i] || 1e-9, t = Math.min(1, Math.max(0, (s - S0[i]) / L));
      const x = p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * t, z = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * t;
      let dx = (p[i * 3 + 3] - p[i * 3]) / L, dz = (p[i * 3 + 5] - p[i * 3 + 2]) / L;
      const atV = (v) => { if (v <= 0 || v >= n - 1) return; const l0 = Math.hypot(p[v * 3] - p[v * 3 - 3], p[v * 3 + 2] - p[v * 3 - 1]) || 1e-9, l1 = Math.hypot(p[v * 3 + 3] - p[v * 3], p[v * 3 + 5] - p[v * 3 + 2]) || 1e-9;
        const ax = (p[v * 3] - p[v * 3 - 3]) / l0 + (p[v * 3 + 3] - p[v * 3]) / l1, az = (p[v * 3 + 2] - p[v * 3 - 1]) / l0 + (p[v * 3 + 5] - p[v * 3 + 2]) / l1, al = Math.hypot(ax, az) || 1;
        const mx = ax / al, mz = az / al, c = Math.max(0.5, mx * dx + mz * dz); dx = mx / c; dz = mz / c; };
      if (t < 1e-4) atV(i); else if (t > 1 - 1e-4) atV(i + 1);
      return { x, z, nx: -dz, nz: dx };
    };
    // cross-section: concrete lanes >= 2.4 m get side gutters (5 points), the rest 3 points
    const gut = near && r.surf === S.CONC && r.w >= 2.4 && r.c !== 'steps';   // gutters only where they can be seen up close
    // far from the centre (no audit data, coarser LOD views) a single quad across is enough
    const offs = gut ? [hw, hw - 0.3, 0, -(hw - 0.3), -hw] : (near || r.c === 'steps' || r.w > 4.5) ? [hw, 0, -hw] : [hw, -hw];
    const dys = offs.map((o, k) => gut && (k === 1 || k === 3) ? -0.035 : 0);
    const eps = 0.045 + 0.006 * Math.min(r.rank, 3);
    // junction blend toward the parent's surface (major roads use the smoothed profile, not the terrain)
    const blends = ends.map((e, side) => {
      if (!e || e.o.alley || trim[side] === 0) return null;
      const s = side === 0 ? s0 : s1, A = at(s), d = this._distTo(e.o, A.x, A.z);
      const target = this._surfY(e.o, d.i, d.t, A.x, A.z) + (kerb[side] ? kerb[side].dh + 0.004 : -0.012), base = this.tY(A.x, A.z) + eps, diff = target - base;
      return { s, diff, T: Math.min(8, Math.max(1.5, Math.abs(diff) / 0.12)) };
    });
    const rows = [];
    for (const s of st) {
      const A = at(s); let off = 0;
      for (const b of blends) if (b) off += b.diff * (1 - smooth(0, b.T, Math.abs(s - b.s)));
      const ys = offs.map((o, k) => { const x = A.x + A.nx * o, z = A.z + A.nz * o, g = this.tY(x, z) + eps + dys[k]; return Math.max(g + off, this.tY(x, z) + 0.025 + dys[k] * 0.3); });
      rows.push({ s, x: A.x, z: A.z, nx: A.nx, nz: A.nz, ys });
    }
    // simplify: drop interior rows that are linear (positions and heights) within tolerance
    const keep = new Uint8Array(rows.length); keep[0] = keep[rows.length - 1] = 1;
    const lin = (a, b, m) => {
      const t = (rows[m].s - rows[a].s) / (rows[b].s - rows[a].s || 1e-9);
      if (Math.hypot(rows[a].x + (rows[b].x - rows[a].x) * t - rows[m].x, rows[a].z + (rows[b].z - rows[a].z) * t - rows[m].z) > 0.03) return false;
      if (Math.abs(rows[a].nx * rows[b].nz - rows[a].nz * rows[b].nx) > 0.01) return false;
      for (let k = 0; k < offs.length; k++) if (Math.abs(rows[a].ys[k] + (rows[b].ys[k] - rows[a].ys[k]) * t - rows[m].ys[k]) > 0.012) return false;
      return true;
    };
    let a = 0;
    while (a < rows.length - 1) {
      let b = a + 1;
      while (b + 1 < rows.length && rows[b + 1].s - rows[a].s < 12) { let ok = true; for (let m = a + 1; m <= b; m++) if (!lin(a, b + 1, m)) { ok = false; break; } if (!ok) break; b++; }
      keep[b] = 1; a = b;
    }
    if (r.c === 'steps') keep.fill(1);
    const R = rows.filter((_, k) => keep[k]);
    // residual: terrain creases between the edge lines can poke through; lift the affected vertices
    if (r.c !== 'steps') for (let it = 0; it < 2; it++) for (let k = 0; k < R.length - 1; k++) {
      const a = R[k], c = R[k + 1];
      for (let q = 0; q < offs.length; q++) {
        let need = 0;
        const qs = q < offs.length - 1 ? [q, q + 1] : [q];
        for (const f of [0.15, 0.35, 0.5, 0.65, 0.85]) for (const qq of qs) for (const g of (qq === q ? [0] : [0.5])) {
          const o = offs[q] + (offs[qq] - offs[q]) * g * 2 * 0.5;
          const ax = a.x + a.nx * o, az = a.z + a.nz * o, cx = c.x + c.nx * o, cz = c.z + c.nz * o;
          const y = (a.ys[q] + (a.ys[qq] - a.ys[q]) * g) * (1 - f) + (c.ys[q] + (c.ys[qq] - c.ys[q]) * g) * f;
          need = Math.max(need, this.tY(ax + (cx - ax) * f, az + (cz - az) * f) + 0.02 - y);
        }
        if (need > 0) { a.ys[q] += need; c.ys[q] += need; if (qs.length > 1) { a.ys[q + 1] += need * 0.5; c.ys[q + 1] += need * 0.5; } }
      }
    }
    r.rows = R; r.offs = offs; r.eps = eps; r.trim = trim;
    // replace the polyline by the rendered centreline (physics, dressing and arch.js see the draped heights)
    const ci = offs.indexOf(0), np = new Float32Array(R.length * 3), Sd = new Float32Array(R.length);
    R.forEach((w, k) => { np[k * 3] = w.x; np[k * 3 + 1] = ci >= 0 ? w.ys[ci] : (w.ys[0] + w.ys[w.ys.length - 1]) / 2; np[k * 3 + 2] = w.z; Sd[k] = w.s - R[0].s; });
    r.p0 = r.p; r.p = np; r.n3 = R.length; r.S = Sd;
    if (r.c === 'steps') this._stepPlan(r);
  }
  // treads/risers for a stair: risers where the (running-max) draped profile crosses each level
  _stepPlan(r) {
    const R = r.rows, ci = r.offs.indexOf(0), n = R.length;
    // highest cross-section point at each station (treads must clear the terrain across the full width)
    const h = R.map(w => Math.max(...w.ys));
    const up = h[n - 1] >= h[0];
    const idx = (k) => up ? k : n - 1 - k;
    const y0 = h[idx(0)], y1 = h[idx(n - 1)];
    const env = new Float64Array(n); let m = -1e9;
    for (let k = 0; k < n; k++) { m = Math.max(m, h[idx(k)]); env[k] = m; }
    const top = Math.max(y1, env[n - 1]);
    const rise = top - y0;
    let nr = Math.round(rise / 0.16);
    if (r.sc && rise / r.sc >= 0.07 && rise / r.sc <= 0.26) nr = r.sc;
    nr = Math.min(nr, Math.max(1, Math.floor((R[n - 1].s - R[0].s - 0.1) / 0.27)));   // must fit with >= 0.27 m goings
    if (nr < 1 || rise < 0.08) { r.stp = null; return; }
    const rh = rise / nr;
    // riser k (1..nr) sits where env first exceeds y0 + (k-1)*rh + 0.02 (tread k-1 ends there)
    const Ltot0 = R[n - 1].s - R[0].s;
    const u = (k) => up ? R[k].s - R[0].s : R[n - 1].s - R[n - 1 - k].s;   // walking distance from the low end
    const pos = [];
    let k = 1;
    for (let j = 1; j < n && k <= nr; j++) {
      while (k <= nr && env[j] > y0 + (k - 1) * rh + 0.02) {
        const lv = y0 + (k - 1) * rh + 0.02, a = env[j - 1], b = env[j];
        const f = b > a ? Math.min(1, Math.max(0, (lv - a) / (b - a))) : 0;
        pos.push(u(j - 1) + (u(j) - u(j - 1)) * f); k++;
      }
    }
    while (k <= nr) { pos.push(Ltot0 - 0.3 * (nr - k + 1)); k++; }
    // where the ground is steeper than a stair can be (DEM), pull risers earlier: treads then stand above the
    // ground (cheek walls close the gap) instead of being buried
    const minGap = 0.26;
    pos[nr - 1] = Math.min(pos[nr - 1], Ltot0 - 0.05);
    for (let q = nr - 2; q >= 0; q--) pos[q] = Math.min(pos[q], pos[q + 1] - minGap);
    if (pos[0] < 0.05) { pos[0] = 0.05; for (let q = 1; q < nr; q++) pos[q] = Math.max(pos[q], pos[q - 1] + minGap); }
    // in polyline order: positions ascending, levels per interval
    const ps = up ? pos : pos.map(v => Ltot0 - v).reverse();
    const lv = [];
    for (let q = 0; q <= nr; q++) lv.push(up ? y0 + q * rh : top - q * rh);
    r.stp = { s: Float32Array.from(ps), lv: Float32Array.from(lv), up, rh };
    // physics/query polyline: centreline heights = tread level
    for (let j = 0; j < n; j++) r.p[j * 3 + 1] = this._stepLevel(r, r.S[j]);
    this.stats.risers += nr;
  }
  // ---------------------------------------------------------------- build
  _build() {
    const buckets = new Map();
    this.walkSide = [];
    const B = (k) => { let b = buckets.get(k); if (!b) buckets.set(k, b = { pos: [], road: [], idx: [] }); return b; };
    const key = (x, z) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    // quad (a,b,c,d) with per-vertex aRoad, winding chosen so the face normal points along `want` ([x,y,z])
    const quad = (b, P, A, want) => {
      const base = b.pos.length / 3;
      for (let k = 0; k < 4; k++) { b.pos.push(P[k][0], P[k][1], P[k][2]); b.road.push(...A[k]); }
      const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2], vx = P[3][0] - P[0][0], vy = P[3][1] - P[0][1], vz = P[3][2] - P[0][2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;   // normal of (0,1,3)
      if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) b.idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
      else b.idx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
    };
    const hf = this.hf;
    const sorted = [...this.list].sort((a, b) => a.rank - b.rank);
    const H = this.hero;
    for (const r of sorted) {
      if (r.b === 0 && r.c === 'construction') continue;
      if (r.xm === 0 && !this.legacy) continue;                       // unmarked crossing: nothing painted
      if (r.xm === 1 && !this.legacy) { this._crossing(r, B, key, quad); continue; }
      if (r.alley) { if (r.stp) this._stairs(r, B, key, quad); else this._lane(r, B, key, quad); continue; }
      const p = r.p, n = r.n3, hw = r.w / 2;
      const kind = this.legacy ? (r.kind === 1 ? 10 : r.kind === 3 ? 11 : r.kind) : (r.c === 'steps' ? S.STEP : r.surf);
      const mk = r.mk ?? MARK[r.c] ?? 0;
      const mark = r.kind === 0 && r.w >= 6.5 ? mk : 0;
      const code = mark + Math.min(hw, 99) / 100;
      const lift = r.lift;
      // per-vertex left normal (miter-ish)
      const L = new Float32Array(n * 2); let along = 0; const Sx = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        let dx = p[i1 * 3] - p[i0 * 3], dz = p[i1 * 3 + 2] - p[i0 * 3 + 2]; const l = Math.hypot(dx, dz) || 1;
        L[i * 2] = -dz / l; L[i * 2 + 1] = dx / l;
        if (i > 0) along += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]); Sx[i] = along;
      }
      // ground-hugging: OSM polylines can run 20-40 m between nodes; on Đà Lạt's slopes the terrain bulges above the
      // straight profile in between and poked through the asphalt (the red paver patches at the TCĐ fork). Non-bridge
      // roads follow the terrain mesh: profile raised to it, and segments split where it rises above the straight quad.
      const follow = !this.legacy && !r.b;
      // vertex on the offset line at segment i, parameter t (0..1), offset o, dy above the profile
      const V = (i, t, o, dy, clamp) => {
        const lx = L[i * 2] + (L[i * 2 + 2] - L[i * 2]) * t, lz = L[i * 2 + 1] + (L[i * 2 + 3] - L[i * 2 + 1]) * t;
        const x = p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * t + lx * o, z = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * t + lz * o;
        let base = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * t;
        if (follow) base = Math.max(base, this.meshY(p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * t, p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * t));
        let y = base + lift + dy;
        if (clamp && Math.abs(o) > 0.5) y = Math.max(y, (this.legacy ? hf.height(x, z) : this.meshY(x, z)) + 0.04);
        return [x, y, z];
      };
      const splits = (i) => {
        if (!follow) return [0, 1];
        const segL = Sx[i + 1] - Sx[i], out = [0];
        const bad = (ta, tb) => {   // terrain mesh above the straight surface between ta and tb (centre and both edges)?
          const A = [V(i, ta, hw, 0, true), V(i, ta, 0, 0, false), V(i, ta, -hw, 0, true)], C = [V(i, tb, hw, 0, true), V(i, tb, 0, 0, false), V(i, tb, -hw, 0, true)];
          for (const u of [0.25, 0.5, 0.75]) for (let q = 0; q < 3; q++) {
            const x = A[q][0] + (C[q][0] - A[q][0]) * u, z = A[q][2] + (C[q][2] - A[q][2]) * u, y = A[q][1] + (C[q][1] - A[q][1]) * u;
            if (this.meshY(x, z) + 0.03 > y) return true;
          }
          return false;
        };
        const rec = (ta, tb, d) => {
          if (d < 6 && (tb - ta) * segL > 1.5 && bad(ta, tb)) { const tm = (ta + tb) / 2; rec(ta, tm, d + 1); rec(tm, tb, d + 1); }
          else out.push(tb);
        };
        rec(0, 1, 0); return out;
      };
      const strip = (i, t0, t1, o0, o1, dy0, dy1, k, want) => {
        const mx = (p[i * 3] + p[i * 3 + 3]) / 2, mz = (p[i * 3 + 2] + p[i * 3 + 5]) / 2;
        const b = B(key(mx, mz)), sA = Sx[i] + (Sx[i + 1] - Sx[i]) * t0, sB = Sx[i] + (Sx[i + 1] - Sx[i]) * t1;
        const c0 = dy0 === 0 && !r.b, c1 = dy1 === 0 && !r.b;
        const P = [V(i, t0, o0, dy0, c0), V(i, t1, o0, dy0, c0), V(i, t1, o1, dy1, c1), V(i, t0, o1, dy1, c1)];
        const lx = L[i * 2], lz = L[i * 2 + 1];
        const w = want === 'up' ? [0, 1, 0] : want === 'down' ? [0, -1, 0] : [lx * want, 0, lz * want];
        quad(b, P, [[o0, sA, k, code], [o0, sB, k, code], [o1, sB, k, code], [o1, sA, k, code]], w);
        return P;
      };
      // sidewalk / flush strips inside SIDE_WALK boxes: record the drawn quad, query() walks on it
      const walkRec = (SP, i) => {
        if (SP.some(v => SIDE_WALK.some(bx => v[0] >= bx[0] && v[0] <= bx[2] && v[2] >= bx[1] && v[2] <= bx[3])))
          this.walkSide.push({ P: SP, road: r, seg: i, bb: [Math.min(...SP.map(v => v[0])), Math.min(...SP.map(v => v[2])), Math.max(...SP.map(v => v[0])), Math.max(...SP.map(v => v[2]))] });
      };
      // carriageway (bridge decks for footway bridges get a slab and parapets)
      const T = [];
      for (let i = 0; i < n - 1; i++) {
        const ts = T[i] = splits(i);
        for (let q = 0; q < ts.length - 1; q++) strip(i, ts[q], ts[q + 1], hw, -hw, 0, 0, kind, 'up');
        this.stats.splits = (this.stats.splits || 0) + ts.length - 2;
      }
      if (r.b && r.kind !== 0 && !this.legacy) {
        this.stats.bridges++;
        for (let i = 0; i < n - 1; i++) for (const s of [1, -1]) {
          strip(i, 0, 1, s * hw, s * hw, 0, -0.45, S.WALL, s);                       // deck edge
          strip(i, 0, 1, s * (hw + 0.18), s * (hw + 0.18), -0.45, 1.05, S.WALL, s);    // parapet outer face
          strip(i, 0, 1, s * hw, s * hw, 0, 1.05, S.WALL, -s);                         // parapet inner face
          strip(i, 0, 1, s * hw, s * (hw + 0.18), 1.05, 1.05, S.CURB, 'up');           // coping
          strip(i, 0, 1, s * hw, s * (hw + 0.18), -0.45, -0.45, S.WALL, 'down');
        }
        for (let i = 0; i < n - 1; i++) strip(i, 0, 1, hw, -hw, -0.45, -0.45, S.WALL, 'down');
      }
      if (!r.hasSide) continue;
      const sw = r.rank >= 5 ? 2.6 : 1.6;
      for (let i = 0; i < n - 1; i++) {
        const mx = (p[i * 3] + p[i * 3 + 3]) / 2, mz = (p[i * 3 + 2] + p[i * 3 + 5]) / 2;
        if (!this.legacy && H && (H.poly ? this._inPoly(mx, mz, H.poly) : Math.hypot(mx - H.x, mz - H.z) < H.r)) continue;   // hero block (rules.json hero.poly corridor, else circle): arch.js builds its own terraces
        for (const s of [1, -1]) {
          // split near other roads; drop pieces lying on another carriageway (junction mouths)
          const segL = Sx[i + 1] - Sx[i];
          const cuts = this.legacy ? null : this._sideCuts(r, i, s, hw, sw, segL);
          const pieces0 = cuts || [[0, 1]], pieces = [], flushP = this.legacy ? [] : this._flush;
          for (const [t0, t1] of flushP) {   // NO_SIDEWALK zone: flush strip on the carriageway surface, no kerb
            let a = t0; for (const t of T[i]) if (t > a + 1e-6 && t < t1 - 1e-6) { walkRec(strip(i, a, t, s * hw, s * (hw + sw), 0, 0, kind, 'up'), i); a = t; }
            walkRec(strip(i, a, t1, s * hw, s * (hw + sw), 0, 0, kind, 'up'), i);
          }
          for (const [t0, t1] of pieces0) {   // split at the carriageway's terrain-follow points so the kerb stays level with it
            let a = t0; for (const t of T[i]) if (t > a + 1e-6 && t < t1 - 1e-6) { pieces.push([a, t]); a = t; }
            pieces.push([a, t1]);
          }
          for (const [t0, t1] of pieces) {
            strip(i, t0, t1, s * hw, s * hw, 0, 0.16, S.CURB, -s);                 // curb face (faces road)
            walkRec(strip(i, t0, t1, s * hw, s * (hw + sw), 0.16, 0.16, S.SIDE, 'up'), i);      // sidewalk
            strip(i, t0, t1, s * (hw + sw), s * (hw + sw), 0.16, -0.6, S.CURB, s);  // back edge (faces out)
          }
          if (cuts) {   // end caps where a run stops at a mouth
            const dirx = p[i * 3 + 3] - p[i * 3], dirz = p[i * 3 + 5] - p[i * 3 + 2], dl = Math.hypot(dirx, dirz) || 1;
            for (const [t0, t1] of pieces0) for (const [t, sg] of [[t0, -1], [t1, 1]]) {
              if ((sg < 0 && t0 <= 1e-6) || (sg > 0 && t1 >= 1 - 1e-6)) continue;
              const a = V(i, t, s * hw, 0.16, false), c = V(i, t, s * (hw + sw), 0.16, false), a0 = V(i, t, s * hw, -0.05, false), c0 = V(i, t, s * (hw + sw), -0.05, false);
              const mx2 = (p[i * 3] + p[i * 3 + 3]) / 2, mz2 = (p[i * 3 + 2] + p[i * 3 + 5]) / 2, sA = Sx[i] + segL * t;
              quad(B(key(mx2, mz2)), [a0, c0, c, a], [[s * hw, sA, S.CURB, code], [s * (hw + sw), sA, S.CURB, code], [s * (hw + sw), sA, S.CURB, code], [s * hw, sA, S.CURB, code]], [dirx / dl * sg, 0, dirz / dl * sg]);
            }
          }
        }
      }
    }
    if (!this.legacy) this._squareFill(B, key, quad);
    let tris = 0, verts = 0;
    for (const [k, b] of buckets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('aRoad', new THREE.Float32BufferAttribute(b.road, 4));
      g.setIndex(b.idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.name = 'roads:' + k;
      m.matrixAutoUpdate = false;
      this.group.add(m);
      tris += b.idx.length / 3; verts += b.pos.length / 3;
    }
    Object.assign(this.stats, { buckets: buckets.size, tris, verts });
  }
  // KHB triangle square fill (see KHB_SQUARE): cells of `cell` m over NO_SIDEWALK[poly], height = blend of the three roads'
  // drawn surfaces weighted by 1 / (distance past their carriageway edge)^2, `under` below it (hidden under the
  // carriageways where they overlap). Asphalt, no markings; recorded for walking.
  _squareFill(B, key, quad) {
    const K = KHB_SQUARE, P = NO_SIDEWALK[K.poly], rs = K.roads.map(id => this.list.find(r => r.id === id)).filter(Boolean);
    if (!P || rs.length !== K.roads.length) return;
    const surf = (x, z) => {
      let ws = 0, ys = 0;
      for (const r of rs) {
        const q = this._distTo(r, x, z), hw = r.w / 2;
        const y = this._surfY(r, q.i, q.t, x, z), de = Math.max(0.02, q.d - hw), w = 1 / (de * de);
        ws += w; ys += w * y;
      }
      return ys / ws - K.under;
    };
    const onCarriage = (x, z) => rs.some(r => this._distTo(r, x, z).d < r.w / 2 - 0.3);
    const xs = P.map(v => v[0]), zs = P.map(v => v[1]), c = K.cell;
    const x0 = Math.floor(Math.min(...xs) / c) * c, x1 = Math.max(...xs), z0 = Math.floor(Math.min(...zs) / c) * c, z1 = Math.max(...zs);
    const Y = new Map(), yAt = (x, z) => { const k = x + ',' + z; let y = Y.get(k); if (y === undefined) Y.set(k, y = surf(x, z)); return y; };
    let n = 0;
    for (let z = z0; z < z1; z += c) for (let x = x0; x < x1; x += c) {
      const mx = x + c / 2, mz = z + c / 2;
      if (!this._inPoly(mx, mz, P) || onCarriage(mx, mz)) continue;
      const V4 = [[x, yAt(x, z), z], [x + c, yAt(x + c, z), z], [x + c, yAt(x + c, z + c), z + c], [x, yAt(x, z + c), z + c]];
      const A = V4.map(v => [Math.max(-K.hw + 1.5, Math.min(K.hw - 1.5, v[0] - K.cx)), v[2], S.ASPH, K.hw / 100]);
      quad(B(key(mx, mz)), V4, A, [0, 1, 0]);
      this.walkSide.push({ P: V4, road: rs[0], seg: 0, bb: [x, z, x + c, z + c] });
      n++;
    }
    this.stats.squareCells = n;
    // khb-square round 2 (15 Dec 2026): edge ramps. Where the higher carriageway's flat edge lies on (or within ~1 m of)
    // the lower one, the two flat cross-sections meet in a step: Nguyễn Chí Thanh over 407703277 at the NW junction
    // (0.18 m: 277's profile drops 0.18 m in the first 7 m, plus lift 0.12 vs 0.096) and Nguyễn Chí Thanh over Lê Đại Hành
    // in the last 5 m of the apex (0.16-0.32 m: profiles 1498.14 vs 1497.86). A ramp surface F is laid over the lower
    // carriageway / the fill: F = HB + (HA - HB) * (1 - dA / L) * wn, dA = distance past A's edge, so F = HA at A's edge and
    // meets B (or the fill) within L m (max cross-fall ~ 0.3 / 2.5 = 12 %). wn tapers it out where A's carriageway is cut at
    // the junction if R.cut is given (not used). Drawn only where F is above what is there already.
    // The video (QEwy90 11:00 / 13:00) shows one continuous wet asphalt surface here, no lips.
    let nr = 0;
    for (const R of K.ramps || []) {
      const A = this.list.find(r => r.id === R.hi), Bq = this.list.find(r => r.id === R.lo); if (!A || !Bq) continue;
      const ap = A.p, adx = ap[3] - ap[0], adz = ap[5] - ap[2], al = Math.hypot(adx, adz) || 1;
      const F = (x, z) => {
        const qa = this._distTo(A, x, z), dA = qa.d - A.w / 2; if (dA < -0.6) return null;   // overlap A by one cell: no crack at A's edge (6 mm above A there)
        const qb = this._distTo(Bq, x, z), HA = this._surfY(A, qa.i, qa.t, x, z), HB = this._surfY(Bq, qb.i, qb.t, x, z);
        let wn = 1; if (R.cut) { const s = ((x - ap[0]) * adx + (z - ap[2]) * adz) / al; wn = Math.min(1, Math.max(0, (s - (R.cut.s - R.cut.w)) / R.cut.w)); }
        const we = Math.min(1, Math.max(0, 1 - Math.max(0, dA) / R.L));
        return { y: HB + Math.max(0, HA - HB) * we * wn + 0.006, HB, onB: qb.d < Bq.w / 2 };
      };
      const c2 = 0.5, [bx0, bz0, bx1, bz1] = R.box, FY = new Map();
      const fAt = (x, z) => { const k = x + ',' + z; if (!FY.has(k)) { const f = F(x, z); FY.set(k, f ? f.y : null); } return FY.get(k); };
      for (let z = bz0; z < bz1; z += c2) for (let x = bx0; x < bx1; x += c2) {
        const mx = x + c2 / 2, mz = z + c2 / 2, f = F(mx, mz); if (!f) continue;
        const inFill = this._inPoly(mx, mz, P) && !onCarriage(mx, mz);
        if (!f.onB && !inFill) continue;
        if (f.y < f.HB + 0.01) continue;   // over the fill it may also end up under it: hidden there, and walkers take the higher quad
        const V4 = [[x, z], [x + c2, z], [x + c2, z + c2], [x, z + c2]].map(([vx, vz]) => { const y = fAt(vx, vz); return [vx, y == null ? f.y : y, vz]; });
        const AT = V4.map(v => [Math.max(-K.hw + 1.5, Math.min(K.hw - 1.5, v[0] - K.cx)), v[2], S.ASPH, K.hw / 100]);
        quad(B(key(mx, mz)), V4, AT, [0, 1, 0]);
        this.walkSide.push({ P: V4, road: Bq, seg: 0, bb: [x, z, x + c2, z + c2] });
        nr++;
      }
    }
    this.stats.squareRampCells = nr;
  }
  // sidewalk pieces of segment i on side s that are NOT on another road's carriageway; null = whole segment kept
  _sideCuts(r, i, s, hw, sw, segL) {
    const p = r.p, ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5];
    const dx = (bx - ax) / (segL || 1), dz = (bz - az) / (segL || 1), nx = -dz * s, nz = dx * s, mid = hw + sw / 2;
    const pad = (o) => (o.hasSide && (o.rank > r.rank || (o.rank === r.rank && o.id < r.id))) ? (o.rank >= 5 ? 2.6 : 1.6) + 0.1 : 0.25;
    const hit = (x, z) => { let h = false; this._around(x, z, (o, j, d) => { if (!h && o !== r && this._cuts(o) && d < o.w / 2 + pad(o)) h = true; }); return h; };
    const nosw = (x, z) => NO_SIDEWALK.some(P => this._inPoly(x, z, P));
    const nP = Math.max(2, Math.ceil(segL / 0.75)), keep = [], flush = [];
    for (let k = 0; k < nP; k++) {
      const t = (k + 0.5) / nP, cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const h = hit(cx + nx * mid, cz + nz * mid) || hit(cx + nx * (hw + 0.15), cz + nz * (hw + 0.15)), f = !h && nosw(cx + nx * mid, cz + nz * mid);
      const g = f && !this.legacy && this._inPoly(cx + nx * mid, cz + nz * mid, NO_SIDEWALK[KHB_SQUARE.poly]);   // KHB square: no strip at all, _squareFill covers it
      keep.push(!h && !f); flush.push(f && !g);
    }
    this._flush = [];
    for (let k = 0, st = -1; k <= nP; k++) {
      if (k < nP && flush[k]) { if (st < 0) st = k; }
      else if (st >= 0) { this._flush.push([st / nP, k / nP]); st = -1; }
    }
    if (keep.every(Boolean)) return null;
    this.stats.sidewalkCuts++;
    const out = []; let st = -1;
    for (let k = 0; k <= nP; k++) {
      if (k < nP && keep[k]) { if (st < 0) st = k; }
      else if (st >= 0) { out.push([st / nP, k / nP]); st = -1; }
    }
    return out;
  }
  _inHero(x, z) { const H = this.hero; return !!H && (H.poly ? this._inPoly(x, z, H.poly) : Math.hypot(x - H.x, z - H.z) < H.r); }
  _inPoly(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const xi = P[i][0], zi = P[i][1], xj = P[j][0], zj = P[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
  _cuts(o) { return !o.b && o.xm === undefined && (o.kind === 0 || o.c === 'pedestrian') && (o.rank >= 1); }
  // ---------------------------------------------------------------- alley lane mesh
  _lane(r, B, key, quad) {
    const R = r.rows, offs = r.offs, hw = r.w / 2, code = Math.min(hw, 99) / 100, kind = r.surf === S.STEP ? S.CONC : r.surf;
    this.stats.alleys++;
    for (let k = 0; k < R.length - 1; k++) {
      const a = R[k], c = R[k + 1], b = B(key((a.x + c.x) / 2, (a.z + c.z) / 2));
      const sA = a.s, sB = c.s;
      for (let q = 0; q < offs.length - 1; q++) {
        const o0 = offs[q], o1 = offs[q + 1];
        const P = [[a.x + a.nx * o0, a.ys[q], a.z + a.nz * o0], [c.x + c.nx * o0, c.ys[q], c.z + c.nz * o0], [c.x + c.nx * o1, c.ys[q + 1], c.z + c.nz * o1], [a.x + a.nx * o1, a.ys[q + 1], a.z + a.nz * o1]];
        quad(b, P, [[o0, sA, kind, code], [o0, sB, kind, code], [o1, sB, kind, code], [o1, sA, kind, code]], [0, 1, 0]);
        // audit: rendered surface vs exact terrain at quad interior points
        for (const [u, v] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5]]) {
          const x = (P[0][0] * (1 - u) + P[1][0] * u) * (1 - v) + (P[3][0] * (1 - u) + P[2][0] * u) * v, z = (P[0][2] * (1 - u) + P[1][2] * u) * (1 - v) + (P[3][2] * (1 - u) + P[2][2] * u) * v;
          const y = (P[0][1] * (1 - u) + P[1][1] * u) * (1 - v) + (P[3][1] * (1 - u) + P[2][1] * u) * v, d = y - this.tY(x, z);
          this.stats.samples++; if (d < -0.005) { this.stats.buried++; this.stats.maxBuried = Math.max(this.stats.maxBuried, -d); } if (d > 0.4) this.stats.floating++;
        }
      }
    }
  }
  // ---------------------------------------------------------------- stairs: treads, risers, cheek walls
  _stairs(r, B, key, quad) {
    const R = r.rows, hw = r.w / 2, code = Math.min(hw, 99) / 100, st = r.stp;
    const pcode = (r.pt === 1 ? 1 : 0) + code;                 // treads/risers: mark 1 = flower-painted
    const dv = r.dv > 0 ? r.dv / 2 : 0, dvh = 0.22;            // central divider (half width, height above the treads)
    this.stats.steps++;
    // break the centreline into tread intervals [s_a, s_b] at the riser positions; s measured from R[0]
    const Sx = R.map(w => w.s - R[0].s), Ltot = Sx[R.length - 1];
    const cutsS = [0, ...st.s, Ltot];
    const at = (s) => { let k = 0; while (k < R.length - 2 && Sx[k + 1] < s) k++; const t = Math.min(1, Math.max(0, (s - Sx[k]) / (Sx[k + 1] - Sx[k] || 1e-9)));
      const a = R[k], c = R[k + 1]; let nx = a.nx + (c.nx - a.nx) * t, nz = a.nz + (c.nz - a.nz) * t; const nl = Math.hypot(nx, nz) || 1;
      return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, nx: nx / nl, nz: nz / nl }; };
    const dirAt = (s) => { const A = at(Math.max(0, s - 0.05)), C = at(Math.min(Ltot, s + 0.05)); const dx = C.x - A.x, dz = C.z - A.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
    const wallTop = 0.12;
    for (let q = 0; q < cutsS.length - 1; q++) {
      const sa = cutsS[q], sb = cutsS[q + 1]; if (sb - sa < 1e-3) continue;
      const y = st.lv[q];
      // tread pieces at polyline stations inside (sa, sb)
      const ss = [sa]; for (let k = 0; k < Sx.length; k++) if (Sx[k] > sa + 0.02 && Sx[k] < sb - 0.02) ss.push(Sx[k]);
      ss.push(sb);
      // "nosing" side of this tread: the end where the next lower level is
      const lowerAtStart = q > 0 && st.lv[q - 1] < y, lowerAtEnd = q < st.lv.length - 1 && st.lv[q + 1] < y;
      for (let k = 0; k < ss.length - 1; k++) {
        const A = at(ss[k]), C = at(ss[k + 1]), b = B(key((A.x + C.x) / 2, (A.z + C.z) / 2));
        const dn = (s) => Math.min(lowerAtStart ? s - sa : 1e3, lowerAtEnd ? sb - s : 1e3);
        const P = [[A.x + A.nx * hw, y, A.z + A.nz * hw], [C.x + C.nx * hw, y, C.z + C.nz * hw], [C.x - C.nx * hw, y, C.z - C.nz * hw], [A.x - A.nx * hw, y, A.z - A.nz * hw]];
        quad(b, P, [[hw, dn(ss[k]), S.STEP, pcode], [hw, dn(ss[k + 1]), S.STEP, pcode], [-hw, dn(ss[k + 1]), S.STEP, pcode], [-hw, dn(ss[k]), S.STEP, pcode]], [0, 1, 0]);
        if (dv) {   // divider: low rough-concrete wall on the centreline (top + both faces)
          const D = (Q, o, yy) => [Q.x + Q.nx * o, yy, Q.z + Q.nz * o], cd = [0, ss[k], S.CURB, code], ce = [0, ss[k + 1], S.CURB, code];
          quad(b, [D(A, dv, y + dvh), D(C, dv, y + dvh), D(C, -dv, y + dvh), D(A, -dv, y + dvh)], [cd, ce, ce, cd], [0, 1, 0]);
          for (const sg of [1, -1]) quad(b, [D(A, dv * sg, y), D(C, dv * sg, y), D(C, dv * sg, y + dvh), D(A, dv * sg, y + dvh)], [cd, ce, ce, cd], [(A.nx + C.nx) / 2 * sg, 0, (A.nz + C.nz) / 2 * sg]);
        }
        // cheek walls down to the terrain (outer face) + small upstand (inner face)
        for (const sg of [1, -1]) {
          const ax = A.x + A.nx * hw * sg, az = A.z + A.nz * hw * sg, cx = C.x + C.nx * hw * sg, cz = C.z + C.nz * hw * sg;
          const ga = this.tY(ax, az) - 0.15, gc = this.tY(cx, cz) - 0.15;
          const ox = (A.nx + C.nx) / 2 * sg, oz = (A.nz + C.nz) / 2 * sg;
          if (Math.max(y + wallTop - ga, y + wallTop - gc) > 0.02)
            quad(b, [[ax, Math.min(ga, y), az], [cx, Math.min(gc, y), cz], [cx, y + wallTop, cz], [ax, y + wallTop, az]], [[hw * sg, ss[k], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k], S.CURB, code]], [ox, 0, oz]);
          const ix = ax - ox * 0.12, iz = az - oz * 0.12, jx = cx - ox * 0.12, jz = cz - oz * 0.12;
          quad(b, [[ix, y, iz], [jx, y, jz], [jx, y + wallTop, jz], [ix, y + wallTop, iz]], [[hw * sg, ss[k], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k], S.CURB, code]], [-ox, 0, -oz]);
          quad(b, [[ix, y + wallTop, iz], [jx, y + wallTop, jz], [cx, y + wallTop, cz], [ax, y + wallTop, az]], [[hw * sg, ss[k], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k + 1], S.CURB, code], [hw * sg, ss[k], S.CURB, code]], [0, 1, 0]);
        }
        // audit: tread vs terrain
        for (const o of [hw * 0.9, 0, -hw * 0.9]) { const mx = (A.x + C.x) / 2 + (A.nx + C.nx) / 2 * o, mz = (A.z + C.z) / 2 + (A.nz + C.nz) / 2 * o, d = y - this.tY(mx, mz); this.stats.samples++; if (d < -0.005) { this.stats.buried++; this.stats.maxBuried = Math.max(this.stats.maxBuried, -d); } if (d > 0.6) this.stats.floating++; }
      }
      // riser at sb (between level q and q+1)
      if (q < cutsS.length - 2) {
        const y2 = st.lv[q + 1], A = at(sb), b = B(key(A.x, A.z)), [dx, dz] = dirAt(sb);
        const lo = Math.min(y, y2), hi = Math.max(y, y2), face = y2 > y ? -1 : 1;     // riser faces the lower tread
        quad(b, [[A.x + A.nx * hw, lo, A.z + A.nz * hw], [A.x - A.nx * hw, lo, A.z - A.nz * hw], [A.x - A.nx * hw, hi, A.z - A.nz * hw], [A.x + A.nx * hw, hi, A.z + A.nz * hw]],
          [[hw, 0.2, S.STEP, pcode], [-hw, 0.2, S.STEP, pcode], [-hw, 0.2, S.STEP, pcode], [hw, 0.2, S.STEP, pcode]], [dx * face, 0, dz * face]);
        if (dv) quad(b, [[A.x + A.nx * dv, lo + dvh, A.z + A.nz * dv], [A.x - A.nx * dv, lo + dvh, A.z - A.nz * dv], [A.x - A.nx * dv, hi + dvh, A.z - A.nz * dv], [A.x + A.nx * dv, hi + dvh, A.z + A.nz * dv]],
          [[dv, 0, S.CURB, code], [-dv, 0, S.CURB, code], [-dv, 0, S.CURB, code], [dv, 0, S.CURB, code]], [dx * face, 0, dz * face]);
        for (const sg of [1, -1]) {   // close the cheek wall gap at the riser
          const ax = A.x + A.nx * hw * sg, az = A.z + A.nz * hw * sg, g = this.tY(ax, az) - 0.15;
          if (hi + wallTop > g) quad(b, [[ax - A.nx * sg * 0.12, Math.min(g, lo), az - A.nz * sg * 0.12], [ax, Math.min(g, lo), az], [ax, hi + wallTop, az], [ax - A.nx * sg * 0.12, hi + wallTop, az - A.nz * sg * 0.12]],
            [[hw, 0, S.CURB, code], [hw, 0, S.CURB, code], [hw, 0, S.CURB, code], [hw, 0, S.CURB, code]], [dx * face, 0, dz * face]);
        }
      }
    }
  }
  // ---------------------------------------------------------------- zebra crossings: only on a carriageway
  _crossing(r, B, key, quad) {
    const p = r.p, n = r.n3, hw = r.w / 2, code = Math.min(hw, 99) / 100; let along = 0;
    this.stats.crossings++;
    for (let i = 0; i < n - 1; i++) {
      const ax = p[i * 3], az = p[i * 3 + 2], bx = p[i * 3 + 3], bz = p[i * 3 + 5], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, m = Math.max(1, Math.ceil(L / 0.5));
      for (let k = 0; k < m; k++) {
        const t0 = k / m, t1 = (k + 1) / m, tm = (t0 + t1) / 2, x = ax + (bx - ax) * tm, z = az + (bz - az) * tm;
        let best = null;
        this._around(x, z, (o, j, d, t) => { if (o === r || o.kind !== 0 || o.b || o.xm !== undefined || o.alley) return; if (d < o.w / 2 - 0.15 && (!best || o.rank > best.o.rank)) best = { o, j, t }; });
        if (!best) continue;
        const y = this._surfY(best.o, best.j, best.t, x, z) + 0.012;
        const P = [[ax + (bx - ax) * t0 + nx * hw, y, az + (bz - az) * t0 + nz * hw], [ax + (bx - ax) * t1 + nx * hw, y, az + (bz - az) * t1 + nz * hw], [ax + (bx - ax) * t1 - nx * hw, y, az + (bz - az) * t1 - nz * hw], [ax + (bx - ax) * t0 - nx * hw, y, az + (bz - az) * t0 - nz * hw]];
        const s0 = along + L * t0, s1 = along + L * t1;
        quad(B(key(x, z)), P, [[hw, s0, S.ZEBRA, code], [hw, s1, S.ZEBRA, code], [-hw, s1, S.ZEBRA, code], [-hw, s0, S.ZEBRA, code]], [0, 1, 0]);
      }
      along += L;
    }
  }
}
