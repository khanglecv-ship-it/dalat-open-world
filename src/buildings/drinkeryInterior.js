import * as THREE from 'three';
import { canvasTex, R } from '../landmarks/kit.js';

// DRINKERY (69 TCĐ) INTERIOR + shell, TRUE SCALE (ARCH-DRINKERY 18/12/2026). PLAN: references/41_drinkery/DRINKERY_BUILD.md
// k4 I1 REPLAN (latest_05 + OWNER1812_16 + _24): the double-height pinecone hall reaches the street glazing on the door side (window A + door
// strip, uphill); the bar block (L-bar, kitchen, window counter) sits in the front downhill part under the 1F front room, its hall face is the
// black "DARK NOTES" wall; the downhill brick party wall (OTR side) runs the whole depth; 1F = front room + rear gallery + brick-side walkway.
// Frame: u = metres from the UPHILL (MIYAEN) party wall going downhill; x_local = DX1 - u. z into the lot. y = local (sidewalk 0).
// Logos are drawn (canvas shapes), never photo crops. Lights are emissive-only (weak machine), switched by DRINKERY's venue clock.
export function buildDrinkeryInterior(c) {
  const { B, M, box, geoAt, grp, X, sx, DX0, DX1, D, TY, F1, CAN, ROOF, SCRZ, plane, signs, logoSignTex, drawPinecone } = c;
  const FW = DX1 - DX0, U = (u) => DX1 - u;
  const bx = (m, u0, u1, y0, y1, z0, z1, uv = 1) => box(m, U(u0), U(u1), y0, y1, z0, z1, uv);
  const gAt = (m, g, u, y, z) => geoAt(m, g, U(u), y, z);
  const rr = R(6911);
  const IU0 = 0.25, IU1 = FW - 0.25, ZF = 0.3, ZB = D - 0.25;                                     // inner walls
  const GC = CAN, F1Y = F1, EAVE = ROOF - 0.7, RIDGE = ROOF, UR = FW / 2, TE = ROOF - 1.5;   /* k11 g47 (1): roof underside raised 0.8 at the walls (16: a standing head hit 5.7-5.9); ties stay at TE */                         // GF ceiling, 1F floor, low truss roof (latest_05, 16)
  const US = 5.6, ZP = 6.0, ZG = 9.8, WU = 9.95, BZ1 = 7.1, BU0 = 1.45, BU1 = 2.45, BUE = 6.6, LZ0 = 2.9, LZ1 = 5.2, PL = [9.25, 10.45, 7.0, 8.3], DU0 = 9.9, DU1 = 10.95, BZ0 = D - 1.85, HEADI = TY + 2.56;   // strip edge (mid pier), bar block depth, gallery front, walkway edge, L-bar, planter, glazing head
  const ST = { u0: IU0, u1: 1.35, z0: ZG - 22 * 0.27, z1: ZG };                                    // straight stair along the uphill wall
  // ---------------------------------------------------------------- materials (interior)
  const T = {
    scale: canvasTex(64, 64, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#4a3624'); gr.addColorStop(0.45, '#9c7c58'); gr.addColorStop(0.8, '#f4dcb4'); gr.addColorStop(1, '#fff6e2'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }, [1, 1]),   // k10 g44 (2): pinecone scale, dark hinge -> glowing rim
    cement: canvasTex(256, 256, (g, W, H) => { g.fillStyle = '#9a7a5a'; g.fillRect(0, 0, W, H); const n = 4, s = W / n;   // patterned cement tiles, k3 g30 I3: low-contrast brown/cream (#6c4c32)
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = i * s, y = j * s; g.fillStyle = '#6c4c32'; g.beginPath(); g.moveTo(x + s / 2, y + 4); g.lineTo(x + s - 4, y + s / 2); g.lineTo(x + s / 2, y + s - 4); g.lineTo(x + 4, y + s / 2); g.closePath(); g.fill();
        g.fillStyle = '#c2a883'; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.16, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeRect(x, y, s, s); } }, [1, 1]),
    flag: canvasTex(256, 256, (g, W, H) => { const r = R(77); g.fillStyle = '#1c1b1a'; g.fillRect(0, 0, W, H);   // dark crazy-paving flagstone (video t43-50)
      for (let k = 0; k < 46; k++) { const x = r() * W, y = r() * H, s = 18 + r() * 34, v = 46 + r() * 34 | 0; g.fillStyle = `rgb(${v},${v - 2},${v - 5})`; g.beginPath();
        for (let a = 0; a < 6; a++) { const t = a / 6 * 6.283 + r() * 0.5, q = s * (0.6 + r() * 0.4); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.closePath(); g.fill(); } }, [1, 1]),
    rough: canvasTex(128, 128, (g, W, H) => { const r = R(79); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); for (let k = 0; k < 900; k++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); } }, [1, 1]),
    tileG: canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#5d5a57'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2); }, [1, 1]),
  };
  const lit = (mat, k) => { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = mat.map || null; mat.emissiveIntensity = 0; wash.push([mat, k]); return mat; };
  const wash = [];
  const N = {
    scale: null,
    cement: lit(new THREE.MeshStandardMaterial({ map: T.cement, roughness: 0.6 }), 0.3), flag: lit(new THREE.MeshStandardMaterial({ map: T.flag, roughness: 0.95 }), 0.12),
    tileG: lit(new THREE.MeshStandardMaterial({ map: T.tileG, roughness: 0.7 }), 0.15), plasterB: lit(new THREE.MeshStandardMaterial({ color: 0x1a1817, roughness: 1, map: T.rough }), 0.025),   // k3 g30 I5: black ROUGH plaster (#151313)
    plasterW: lit(new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.9 }), 0.12), colGrey: lit(new THREE.MeshStandardMaterial({ color: 0x74766f, roughness: 0.85 }), 0.12),
    steelS: new THREE.MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.3, metalness: 0.8 }), stoneI: lit(new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.5 }), 0.12),
    seat: new THREE.MeshStandardMaterial({ color: 0x5a3e30, roughness: 0.6 }), curtain: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 }),
    fridge: new THREE.MeshStandardMaterial({ color: 0xe8f0ff, emissive: 0xdde8ff, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.85 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0x9aa4a8, roughness: 0.05, metalness: 0.9 }), roofT: new THREE.MeshStandardMaterial({ color: 0x7a4a34, roughness: 0.85 }),
    glassIn: new THREE.MeshStandardMaterial({ color: 0xb8c8c6, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }),
  };
  // ================================================================ SHELL
  // party walls, back wall, gables (front one hidden behind the box top TOPF > ROOF), flat front deck (roof plants, exterior _01)
  const yr = (u) => EAVE + (RIDGE - EAVE) * Math.min(u, FW - u) / UR;   // underside of the pitched roof at u
  box(M.render, DX1 - 0.25, DX1, TY - 0.3, ROOF + 0.12, 0.3, D, 2); box(M.render, DX0, DX0 + 0.25, TY - 0.3, ROOF + 0.12, 0.3, D, 2);   // party walls to the eaves
  bx(M.render, 0, FW, TY - 0.3, EAVE, ZB, D, 2);                                                                        // back wall
  for (const zz of [0.2, ZB]) for (let k = 0; k < 6; k++) { const ua = UR * k / 6, ub = UR * (k + 1) / 6, h = (RIDGE - EAVE) * ub / UR;   // stepped gable triangles (black inside)
    bx(N.plasterB, ua, ub, EAVE, EAVE + h, zz - 0.2, zz, 1); bx(N.plasterB, FW - ub, FW - ua, EAVE, EAVE + h, zz - 0.2, zz, 1); }
  bx(M.render, 0, FW, ROOF - 0.02, ROOF + 0.12, -0.2, 4.4, 2);                                                         // flat front roof deck (_01: roof plants)
  // timber floor on joists (k4 I1: the GF ceiling under the rear gallery + the side walkway is flat timber boards on heavy joists, latest_05/_07)
  const tslab = (u0, u1, z0, z1, alongU) => { const JD = F1Y - 0.12; bx(M.boards, u0, u1, JD, F1Y - 0.05, z0, z1, 1.5);   /* k9 g41 l07: deep coffers (joists GC..JD), thin boards */ bx(M.oak, u0, u1, F1Y - 0.05, F1Y, z0, z1, 1.5);
    if (alongU) for (let z = z0 + 0.3; z < z1 - 0.1; z += 0.62) bx(M.beam, u0, u1, GC, JD, z - 0.07, z + 0.07, 1);
    else for (let u = u0 + 0.3; u < u1 - 0.1; u += 0.62) bx(M.beam, u - 0.07, u + 0.07, GC, JD, z0, z1, 1); if (alongU) for (let u = u0 + 0.6; u < u1 - 0.1; u += 1.2) bx(M.beam, u - 0.06, u + 0.06, GC, JD, z0, z1, 1); };   /* k8 g40 l07: coffered timber ceiling under the gallery */
  const rail = (u0, u1, z) => { /* k5 g35 l05: no glass panes (05/16 show only trusses) */ bx(M.steelM, u0, u1, F1Y + 0.45, F1Y + 0.48, z - 0.015, z + 0.015, 1); bx(M.steelM, u0, u1, F1Y + 0.98, F1Y + 1.04, z - 0.03, z + 0.03, 1); bx(M.beam, u0, u1, F1Y - 0.2, F1Y + 0.05, z - 0.03, z + 0.06, 1);   /* k9 g41 l07: thin edge strip, joist ends read as coffers */
    for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.max(1, Math.round((u1 - u0) / 1.2))) bx(M.steelM, u - 0.02, u + 0.02, F1Y, F1Y + 1.0, z - 0.02, z + 0.02, 1); };
  const railZ = (u, z0, z1) => { bx(M.steelM, u - 0.015, u + 0.015, F1Y + 0.45, F1Y + 0.48, z0, z1, 1); bx(M.steelM, u - 0.03, u + 0.03, F1Y + 0.98, F1Y + 1.04, z0, z1, 1); bx(M.beam, u - 0.06, u + 0.03, GC, F1Y + 0.05, z0, z1, 1);
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / Math.max(1, Math.round((z1 - z0) / 1.2))) bx(M.steelM, u - 0.02, u + 0.02, F1Y, F1Y + 1.0, z - 0.02, z + 0.02, 1); };
  // pitched roof over the whole lot (tile underside + boards + rafters; latest_05: the tiles/rafters run right up to the street glazing)
  { const L = Math.hypot(UR, RIDGE - EAVE), a = Math.atan2(RIDGE - EAVE, UR), zc = (0.2 + D) / 2, zl = D - 0.2 + 0.3;
    for (const s of [1, -1]) { const uc = s > 0 ? UR / 2 : FW - UR / 2, rot = s * sx * a;
      B.box(N.roofT, X(U(uc)), (EAVE + RIDGE) / 2 + 0.12, zc, L + 0.3, 0.06, zl, 0, 0, rot, 2);
      B.box(M.pine, X(U(uc)), (EAVE + RIDGE) / 2 + 0.06, zc, L, 0.03, zl - 0.3, 0, 0, rot, 1);
      for (let z = 0.5; z < ZB; z += 0.9) B.box(M.rafter, X(U(uc)), (EAVE + RIDGE) / 2 - 0.02, z, L, 0.12, 0.08, 0, 0, rot, 1); }
    for (const uu of [UR * 0.33, UR * 0.66, UR, FW - UR * 0.66, FW - UR * 0.33]) bx(M.beam, uu - 0.07, uu + 0.07, yr(uu) - 0.2, yr(uu) - 0.04, 0.2, ZB, 1);   // purlins
    const truss = (z, u1, col) => { if (col) { const cy = TE + 0.75, du = 2.53; bx(M.beam, UR - du, UR + du, cy - 0.22, cy, z - 0.09, z + 0.09, 1); for (const s of [-1, 1]) bx(M.beam, UR + s * du - 0.07, UR + s * du + 0.07, cy - 0.22, yr(UR + s * du), z - 0.07, z + 0.07, 1); bx(M.beam, UR - 0.09, UR + 0.09, cy, RIDGE - 0.05, z - 0.09, z + 0.09, 1); return; }   /* k9 g41 16: collar truss, no tie at eye height next to the 16 camera */ bx(M.beam, IU0, u1, TE - 0.3, TE - 0.05, z - 0.09, z + 0.09, 1); for (const uu of [IU0 + 0.05, u1 - 0.05]) bx(M.beam, uu - 0.07, uu + 0.07, TE - 0.3, yr(uu), z - 0.08, z + 0.08, 1);   /* posts tie -> raised roof */
      if (u1 > UR) { bx(M.beam, UR - 0.09, UR + 0.09, TE - 0.05, RIDGE - 0.05, z - 0.09, z + 0.09, 1);
        for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.12, 0.12, Math.hypot(UR * 0.55, (RIDGE - TE) * 0.8)); g.rotateX(Math.PI / 2); g.rotateZ(s * sx * Math.atan2(UR * 0.55, (RIDGE - TE) * 0.8)); gAt(M.beam, g, UR + s * UR * 0.27, TE + (RIDGE - TE) * 0.4, z); } } };
    truss(7.6, 9.8); truss(9.0, IU1, true);   /* k12 g50 (1): 16 tie starts at x 355 -> ends at u 9.8 on a post */   // full trusses over the hall void (k4: clear of the INFERRED bridge z <= 7.1)
    for (const z of [2.6, 4.6]) truss(z, US - 0.05); }  // tie beams over the double-height street strip
  // ================================================================ PLAN k4 (I1, latest_05 + OWNER1812_16 + _24)
  // * street strip u IU0..US (window A + door): DOUBLE HEIGHT from the street glazing back into the hall (05/16: the glazing with black
  //   steel mullions + the stone planter is on the RIGHT when facing the street, the pendants hang right up to it).
  // * front block u US..IU1, z ZF..ZP: bar zone (L-bar, kitchen, window counter at bay B) under the 1F front room (behind the screen).
  //   Its hall face z = ZP is BLACK plaster with the "DARK NOTES" neon (16), its strip face is the open L-bar (24).
  // * rear hall z ZP..ZB full width, double height; the downhill BRICK party wall (OTR side) runs deep on the LEFT (05/16).
  // * 1F: rear gallery z ZG..ZB (flat timber ceiling under it, 05 foreground) + a walkway along the brick wall to the front room.
  // * stair: straight flight along the uphill party wall, z ST.z0 -> ZG.
  // ================================================================ GF
  bx(N.cement, IU0, US, TY, TY + 0.012, ZF, ZP, 1); bx(N.cement, IU0, IU1, TY, TY + 0.012, ZP, ZB, 1);                 // hall + strip: patterned cement tiles (05/06)
  bx(N.tileG, US, IU1, TY, TY + 0.012, ZF, ZP, 1);                                                                      // bar zone: grey tiles (24)
  // front block ceiling: black with linear + diagonal LED (24, video t15-22), slab over it (1F front room floor)
  bx(M.black, US, IU1, GC - 0.02, GC, ZF, ZP, 1); bx(M.render, US, IU1, GC, F1Y - 0.05, -0.2, ZP, 2); bx(M.oak, US, IU1, F1Y - 0.05, F1Y, -0.2, ZP, 1.5);
  for (const z of [1.2, 2.2, 4.6]) bx(M.led, 6.5, 11.0, GC - 0.04, GC - 0.02, z - 0.02, z + 0.02);
  for (let k = 0; k < 2; k++) { const g = new THREE.BoxGeometry(0.04, 0.02, 2.6); g.rotateY(0.6); gAt(M.led, g, 7.6 + k * 1.8, GC - 0.03, 4.4); }
  bx(M.black, US - 0.03, US + 0.02, GC - 0.1, F1Y + 0.05, ZF, ZP + 0.03, 1); bx(N.plasterB, US, BUE, GC - 0.1, F1Y + 0.05, ZP + 0.03, ZP + 0.06, 1); bx(N.plasterB, BUE, DU0, GC - 0.1, F1Y + 0.5, ZP + 0.03, ZP + 0.06, 1); bx(M.brickRed, DU0, IU1 - 0.03, GC - 0.1, F1Y + 0.35, ZP + 0.03, ZP + 0.06, 0.8); bx(N.plasterB, DU0, IU1 - 0.03, F1Y + 0.35, F1Y + 0.5, ZP + 0.03, ZP + 0.06, 1);
  { const rG = new THREE.MeshStandardMaterial({ color: 0x77736d, roughness: 0.95 }), tU = new THREE.MeshStandardMaterial({ color: 0x4b311a, roughness: 0.9, side: THREE.DoubleSide }), yb = TE - 0.1;   /* k13 g52 (1): 16 ref = dark partition to y 395 (F1+0.5), grey render to the tie (285-395), ABOVE it rafters + battens + tile underside */
    bx(rG, BUE, IU1 - 0.03, F1Y + 0.5, yb, ZP + 0.03, ZP + 0.06, 1);
    for (let k = 0; k < 8; k++) { const ua = BUE + (IU1 - BUE) * k / 8, ub = BUE + (IU1 - BUE) * (k + 1) / 8, um = (ua + ub) / 2, h = Math.min(yr(ua), yr(ub)) - 0.04 - yb, L = h * Math.SQRT2, zc = ZP + 0.05 - h / 2, yc = yb + h / 2;   // 45 deg hip slope rising to the street over the front room's back
      B.box(tU, X(U(um)), yc, zc, ub - ua + 0.01, 0.03, L, 0, Math.PI / 4, 0, 1); B.box(M.rafter, X(U(um)), yc - 0.07, zc + 0.07, 0.09, 0.13, L, 0, Math.PI / 4, 0, 1);
      for (let sl = 0.2; sl < L - 0.05; sl += 0.33) bx(M.beam, ua, ub, yb + sl / Math.SQRT2 - 0.06, yb + sl / Math.SQRT2 - 0.02, ZP + 0.05 - sl / Math.SQRT2 - 0.06, ZP + 0.05 - sl / Math.SQRT2 - 0.01, 1); } }
  // gallery + walkway: flat timber ceiling on heavy joists
  const GCU = 9.7, GCZ = 10.55;   /* k12 g50 (2a): rear gallery cut back behind z 11 on the brick side (05 sees the sloped rafters); kept over the back bar (l07 coffers) */
  tslab(IU0, IU1, ZG, GCZ, true); tslab(IU0, GCU, GCZ, ZB, true); bx(N.plasterB, GCU, IU1 - 0.03, GC - 0.02, F1Y + 1.0, GCZ - 0.06, GCZ, 1); bx(N.plasterB, GCU - 0.06, GCU, GC - 0.02, F1Y + 1.0, GCZ - 0.06, ZB, 1);   /* solid dark gallery edge (05 upper right black block) */
  // k4 main #5: NO walkway along the brick (16). INFERRED access to the 1F front room (no reference view shows it): connector beside the stair top
  // (u BU0..BU1, z BZ1..ZG) + a bridge along the black bar-block face (z ZP..BZ1) into the front room through its partition at u US..BUE
  tslab(BU0, BUE, ZP + 0.06, BZ1, false); tslab(BU0, BU1, BZ1, ZG, true);
  rail(BU1, IU1, ZG); rail(BU1, BUE, BZ1); railZ(BU1, BZ1, ZG); railZ(BUE, ZP + 0.06, BZ1);
  // wall finishes: uphill = charred planks low, black plaster above; downhill = red brick (OTR side, runs the whole depth: 05/16), black over the walkway
  bx(M.charred, IU0, IU0 + 0.03, TY, GC, 1.3, ZB, 1); bx(N.plasterB, IU0, IU0 + 0.03, GC, EAVE, 1.3, ZB, 1);
  bx(M.brickRed, IU1 - 0.03, IU1, TY, GC, ZF, ZP, 0.8); bx(M.brickRed, IU1 - 0.03, IU1, TY, F1Y + 0.6, ZP, ZB, 0.8); bx(N.plasterB, IU1 - 0.03, IU1, F1Y + 0.6, EAVE, ZP, ZB, 1);   // brick ~2/3 up in the hall, black above (16)
  bx(N.plasterB, ST.u1 + 0.1, IU1 - 0.03, GC - 0.2, EAVE, ZB - 0.04, ZB, 1);
  bx(N.steelS, IU1 - 0.09, IU1 - 0.04, TY + 2.7, TY + 2.75, ZP, ZB - 0.1, 1); bx(N.steelS, IU1 - 0.09, IU1 - 0.04, TY + 0.4, TY + 2.75, 9.4, 9.45, 1);   // k5 g35 l05: conduit pipes on the brick
  // black wall over the street glazing of the strip (05: charred head slats, then black up to the roof)
  for (let k = 0; k < 6; k++) { const ua = IU0 + (US - IU0) * k / 6, ub = IU0 + (US - IU0) * (k + 1) / 6; bx(N.plasterB, ua, ub, HEADI, yr(ub) + 0.05, 1.29, 1.34, 1); }
  bx(M.charred, IU0, US, HEADI - 0.05, HEADI + 0.25, 1.34, 1.38, 1);
  { for (const z of [3.0]) { bx(M.beam, IU1 - 0.08, IU1 - 0.02, TY + 1.0, TY + 2.2, z - 0.55, z + 0.55, 1); bx(N.glassIn, IU1 - 0.05, IU1 - 0.04, TY + 1.06, TY + 2.14, z - 0.5, z + 0.5); } }   // timber-framed window in the brick (24 right)
  // G5 window counter behind bay B (27, 30)
  bx(M.oak, 6.7, 11.1, TY + 1.03, TY + 1.08, 1.0, 1.45, 1);
  const stool = (u, z, h = 0.75) => { bx(N.seat, u - 0.2, u + 0.2, TY + h - 0.06, TY + h, z - 0.2, z + 0.2); for (const [a, b] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) bx(M.chair, u + a - 0.02, u + a + 0.02, TY, TY + h - 0.06, z + b - 0.02, z + b + 0.02);
    bx(M.chair, u - 0.2, u + 0.2, TY + 0.28, TY + 0.31, z - 0.2, z + 0.2); };
  const stoolBack = (u, z, du, dz) => { stool(u, z); bx(M.chair, u + du * 0.18 - (dz ? 0.2 : 0.02), u + du * 0.18 + (dz ? 0.2 : 0.02), TY + 0.75, TY + 1.15, z + dz * 0.18 - (du ? 0.2 : 0.02), z + dz * 0.18 + (du ? 0.2 : 0.02)); };   // black stool with a back (24, 33)
  for (let u = 7.2; u < 11.0; u += 0.85) stool(u, 1.85);
  // G6/G7 L-bar (24): leg B faces the strip, leg A runs downhill to the brick; oak top, charred plank front, footrail; grey column at the corner
  const counter = (u0, u1, z0, z1) => { bx(M.charred, u0, u1, TY, TY + 1.03, z0, z1, 0.6); bx(M.oak, u0 - 0.04, u1 + 0.04, TY + 1.03, TY + 1.09, z0 - 0.06, z1 + 0.04, 1); };
  counter(US + 0.15, US + 0.75, LZ0, LZ1); counter(US + 0.75, 9.6, LZ0, LZ0 + 0.6);
  bx(M.steelM, US - 0.06, US - 0.02, TY + 0.2, TY + 0.24, LZ0, LZ1); bx(M.steelM, US + 0.15, 9.6, TY + 0.2, TY + 0.24, LZ0 - 0.2, LZ0 - 0.16);
  for (let z = LZ0 + 0.4; z < LZ1 - 0.2; z += 0.72) stoolBack(US - 0.3, z, -1, 0);
  for (let u = US + 1.2; u < 9.5; u += 0.72) stoolBack(u, LZ0 - 0.45, 0, -1);
  bx(N.colGrey, US + 0.15, US + 0.5, TY, GC, LZ0 - 0.4, LZ0 - 0.05, 1);
  geoAt(N.steelS, new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), U(7.6), TY + 1.32, LZ0 + 0.3);   // beer tap tower (video t37-42, 17)
  bx(N.steelS, 7.4, 7.8, TY + 1.5, TY + 1.56, LZ0 + 0.26, LZ0 + 0.34);
  // G9 planter soffits with ferns + glass racks + polaroids
  const soffit = (u0, u1, z0, z1) => { const y0 = TY + 2.45; bx(M.black, u0, u1, y0, y0 + 0.3, z0, z0 + 0.05, 0.6); bx(M.black, u0, u1, y0, y0 + 0.3, z1 - 0.05, z1, 0.6);   // BLACK canopy with ferns (24)
    bx(M.black, u0, u0 + 0.05, y0, y0 + 0.3, z0, z1, 0.6); bx(M.black, u1 - 0.05, u1, y0, y0 + 0.3, z0, z1, 0.6); bx(M.black, u0, u1, y0, y0 + 0.03, z0, z1, 1); bx(M.soil, u0 + 0.05, u1 - 0.05, y0 + 0.25, y0 + 0.27, z0 + 0.05, z1 - 0.05);
    bx(M.steelM, u0 + 0.2, u0 + 0.24, y0 + 0.3, GC, (z0 + z1) / 2 - 0.02, (z0 + z1) / 2 + 0.02); bx(M.steelM, u1 - 0.24, u1 - 0.2, y0 + 0.3, GC, (z0 + z1) / 2 - 0.02, (z0 + z1) / 2 + 0.02);
    for (let u = u0 + 0.2; u < u1 - 0.1; u += 0.28) for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.3, 0.42); g.translate(0, 0.2, 0); g.rotateX(-(0.3 + rr() * 0.8)); g.rotateY(rr() * 6.28); gAt(rr() < 0.5 ? M.frond : M.pothos, g, u + (rr() - 0.5) * 0.2, y0 + 0.27, z0 + 0.1 + rr() * (z1 - z0 - 0.2)); }
    for (let u = u0 + 0.3; u < u1 - 0.2; u += 0.55) { const g = new THREE.PlaneGeometry(0.08, 0.1); g.rotateY(Math.PI); gAt(N.plasterW, g, u, y0 + 0.12, z0 - 0.005); } };   // polaroids
  soffit(US - 0.1, 9.8, LZ0 - 0.25, LZ0 + 0.85); soffit(US - 0.1, US + 1.0, LZ0 + 0.85, LZ1);
  { const yR = TY + 2.38; bx(M.steelM, 6.6, 9.2, yR, yR + 0.02, LZ0 + 0.15, LZ0 + 0.17); bx(M.steelM, 6.6, 9.2, yR, yR + 0.02, LZ0 + 0.4, LZ0 + 0.42);   // glass rack (24, 33, 05)
    for (let u = 6.7; u < 9.15; u += 0.16) for (const z of [LZ0 + 0.16, LZ0 + 0.41]) { gAt(M.bottleC, new THREE.ConeGeometry(0.04, 0.09, 8), u, yR - 0.06, z); gAt(M.bottleC, new THREE.CylinderGeometry(0.004, 0.004, 0.1, 4), u, yR - 0.15, z); } }
  // G11 open kitchen behind the L-bar: steel benches + hood along the black back wall z ZP, stone island, bartender back bench (24, 18, 26)
  bx(N.steelS, 6.5, 9.35, TY, TY + 0.9, ZP - 0.65, ZP, 1); bx(N.steelS, 8.35, 9.35, TY + 2.1, TY + 2.55, ZP - 0.75, ZP, 1);   /* k10: hood only behind the black part, clear of the hall window */
  bx(N.stoneI, 7.4, 9.4, TY, TY + 0.92, LZ0 + 1.45, LZ0 + 2.05, 1);
  // G13 3 glass-door beer fridges on the downhill brick (24 left/34)
  for (let k = 0; k < 3; k++) { const z0 = 3.5 + k * 0.6; bx(M.black, 10.8, IU1 - 0.03, TY, TY + 2.0, z0, z0 + 0.58, 1); bx(N.fridge, 10.79, 10.8, TY + 0.1, TY + 1.9, z0 + 0.04, z0 + 0.54);
    for (let s = 0; s < 5; s++) for (let z = z0 + 0.08; z < z0 + 0.52; z += 0.07) gAt([M.bottleG, M.bottleA, M.bottleC][(s + k) % 3], new THREE.CylinderGeometry(0.028, 0.028, 0.22, 6), 11.0, TY + 0.25 + s * 0.36, z); }
  // G12 hall face of the bar block: BLACK plaster + "DARK NOTES" neon (16); corner pier with the vertical lit "Drinkery" sign (latest_06, _11, _22)
  { const W0 = US + 0.15, W1 = 7.95,   /* k13 g52 (1): 16 opening 50 px too far left */ S0 = TY + 1.7, S1 = TY + 2.85;   /* k11 g47 (3): sill 620 px (was 695) */   /* k10 g44 (3): 05/16 show brick | black (DARK NOTES) | a big street-facing window on the hall face */
    bx(N.plasterB, US, W0, TY, GC - 0.1, ZP + 0.03, ZP + 0.06, 1); bx(N.plasterB, W1, DU0, TY, GC - 0.1, ZP + 0.03, ZP + 0.06, 1); bx(N.plasterB, W0, W1, TY, S0, ZP + 0.03, ZP + 0.06, 1); bx(N.plasterB, W0, W1, S1, GC - 0.1, ZP + 0.03, ZP + 0.06, 1);
    bx(N.glassIn, W0, W1, S0, S1, ZP + 0.035, ZP + 0.045); bx(M.steelM, W0 - 0.02, W1 + 0.02, S0 - 0.04, S0, ZP - 0.05, ZP + 0.12, 1); bx(M.steelM, W0, W1, (S0 + S1) / 2 + 0.3, (S0 + S1) / 2 + 0.34, ZP + 0.02, ZP + 0.07, 1);
    for (let k = 0; k <= 4; k++) { const u = W0 + (W1 - W0) * k / 4; bx(M.steelM, u - 0.025, u + 0.025, S0, S1, ZP + 0.02, ZP + 0.07, 1); }
    bx(M.brickRed, DU1, IU1 - 0.03, TY, GC - 0.1, ZP + 0.03, ZP + 0.06, 0.8); bx(M.brickRed, DU0, DU1, TY + 2.3, GC - 0.1, ZP - 0.05, ZP + 0.06, 0.8); }   // brick beside/over the hall door (05: brick runs to the black block)   // door bar zone -> hall near the brick (06; dark opening behind the tree in 16)
  bx(N.plasterB, 9.45, DU0, TY, GC - 0.1, ZP - 0.9, ZP + 0.06, 1);   // sign pier beside the door
  { const tx = canvasTex(512, 192, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = '#fff4e0'; g.textAlign = 'center'; /* the small script line above is unreadable in 16: not drawn */ g.font = '600 64px "Century Gothic", "Segoe UI", sans-serif'; g.fillText('DARK NOTES', W / 2, H * 0.72); });
    const m = plane(tx, 0.96, 0.6, U(9.1), TY + 2.95, ZP + 0.07, 0);   /* k13 g52: lettering x0.6 */   /* k6 g37 16: +0.9 row */ m.material.transparent = true; m.material.alphaTest = 0.2; m.userData.drkInt = true; }
  bx(N.plasterB, US - 0.45, US + 0.02, TY, GC - 0.1, ZP - 0.9, ZP + 0.06, 1);
  { const m = plane(logoSignTex({ w: 0.3, h: 1.6, vertical: true, bg: '#0d0d0d' }), 0.3, 1.6, U(9.675), TY + 1.05, ZP - 0.905, Math.PI); m.userData.drkInt = true; }   // faces the bar zone (latest_06: seen frontally, the hall door on its right)
  // G15 STAIR: straight flight along the uphill wall (timber treads, LED step lights, black plaster side wall), arrives at the gallery edge
  const nS = 22, rise = (F1 - TY) / nS, run = (ST.z1 - ST.z0) / nS;
  for (let i = 0; i < nS - 1; i++) { const y1 = TY + rise * (i + 1), za = ST.z0 + run * i;
    bx(M.oak, ST.u0 + 0.03, ST.u1, y1 - 0.05, y1, za, za + run + 0.03, 1); bx(N.plasterB, ST.u0 + 0.03, ST.u1, Math.max(TY, y1 - 0.4), y1 - 0.05, za, za + run, 1);
    bx(M.led, ST.u0 + 0.04, ST.u0 + 0.06, y1 + 0.15, y1 + 0.19, za + run * 0.3, za + run * 0.7); }
  bx(N.plasterB, ST.u1, ST.u1 + 0.1, TY, TY + 1.0, ST.z0, ST.z0 + 0.3, 1);
  for (let i = 0; i < nS; i += 1) { const za = ST.z0 + run * i, y1 = TY + rise * (i + 1); bx(N.plasterB, ST.u1, ST.u1 + 0.1, Math.max(TY, y1 - 0.5), y1 + 1.0, za, za + run + 0.01, 1); }   // stepped black side wall / balustrade
  bx(M.steelM, ST.u1 + 0.02, ST.u1 + 0.08, TY + 1.0, F1Y + 1.0, ST.z0, ST.z0 + 0.04, 1);
  // G16 back bar on the REAR wall under the gallery's timber ceiling (latest_07: joists above, brick on its right; latest_06: seen from the
  //     strip past the sign pier, barn door on the brick beside it; OWNER1812_20, _28, _29)
  { const z1 = ZB - 0.02, u0 = 6.2, u1 = 9.6;   /* k6 g37 l07: shelves end 1.25 col earlier */
    bx(M.top, u0, u1, TY, TY + 0.95, z1 - 0.55, z1, 1); bx(M.black, u0 - 0.1, u1 + 0.1, TY + 0.95, TY + 2.65, z1 - 0.05, z1, 1); bx(M.black, u0 - 0.12, u0 - 0.08, TY + 0.95, TY + 2.65, z1 - 0.38, z1, 1); bx(M.black, u1 + 0.08, u1 + 0.12, TY + 0.95, TY + 2.65, z1 - 0.38, z1, 1);
    bx(M.brickRed, ST.u1 + 0.1, u0 - 0.12, TY, GC, z1 - 0.06, z1 - 0.02, 0.8); bx(M.brickRed, u1 + 0.12, IU1 - 0.03, TY, GC, z1 - 0.06, z1 - 0.02, 0.8);   // k5 g35 l07: brick both sides of the back bar   // dark cabinet
    for (let s = 0; s < 5; s++) { const y = TY + 1.0 + s * 0.36;   /* k7 g38: 5 tiers */   /* k6 g37 l07: k5 raise was 1 row too high - back to 0.36 */ bx(M.oak, u0, u1, y - 0.03, y, z1 - 0.32, z1 - 0.03, 1); bx(M.shelfLed, u0, u1, y - 0.03, y, z1 - 0.37, z1 - 0.33);
      for (let u = u0 + 0.1; u < u1 - 0.05; u += 0.12 + rr() * 0.05) { const h = 0.2 + rr() * 0.1, bm = [M.bottleA, M.bottleC, M.bottleA, M.bottleG][(rr() * 4) | 0]; gAt(bm, new THREE.CylinderGeometry(0.03, 0.032, h * 0.7, 8), u, y + h * 0.35, z1 - 0.17); gAt(bm, new THREE.CylinderGeometry(0.01, 0.026, h * 0.3, 8), u, y + h * 0.85, z1 - 0.17); } }
    bx(M.fascia, 7.6, 8.8, TY + 2.72, TY + 2.94, z1 - 0.08, z1 - 0.03);
    const m = plane(logoSignTex({ w: 1.2, h: 0.3, sub: 'GASTRO BAR' }), 1.2, 0.3, U(8.2), TY + 2.83, z1 - 0.085, Math.PI); m.userData.drkInt = true;
    bx(M.charred, u0, u1, TY, TY + 1.05, BZ0, BZ0 + 0.55, 0.6); bx(M.oak, u0 - 0.05, u1 + 0.05, TY + 1.05, TY + 1.1, BZ0 - 0.05, BZ0 + 0.6, 1);   // bar counter in front of the back bar
    for (let u = u0 + 0.4; u < u1; u += 0.75) stoolBack(u, BZ0 - 0.45, 0, -1);
    bx(M.doorSlat, IU1 - 0.09, IU1 - 0.05, TY, TY + 2.3, 11.3, 12.4, 0.5); bx(M.steelM, IU1 - 0.13, IU1 - 0.09, TY + 2.35, TY + 2.4, 11.0, 12.6); }   // barn door + track on the brick
  const table = (u, z, w = 0.7, y0 = TY) => { bx(M.top, u - w / 2, u + w / 2, y0 + 0.72, y0 + 0.76, z - w / 2, z + w / 2); bx(M.steelM, u - 0.04, u + 0.04, y0, y0 + 0.72, z - 0.04, z + 0.04); bx(M.steelM, u - 0.25, u + 0.25, y0, y0 + 0.02, z - 0.25, z + 0.25);
    gAt(M.candle, new THREE.CylinderGeometry(0.035, 0.035, 0.07, 8), u, y0 + 0.8, z); };
  const chair = (u, z, du, dz, y0 = TY) => { bx(M.chair, u - 0.21, u + 0.21, y0 + 0.44, y0 + 0.48, z - 0.21, z + 0.21); for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) bx(M.chair, u + a - 0.018, u + a + 0.018, y0, y0 + 0.45, z + b - 0.018, z + b + 0.018);
    bx(M.chair, u - du * 0.2 - (dz ? 0.21 : 0.02), u - du * 0.2 + (dz ? 0.21 : 0.02), y0 + 0.5, y0 + 0.9, z - dz * 0.2 - (du ? 0.21 : 0.02), z - dz * 0.2 + (du ? 0.21 : 0.02)); };
  const HT = [[2.5, 2.6], [3.0, 6.9], [5.6, 6.9], [3.4, 8.9], [5.4, 8.9], [7.6, 9.0], [8.2, 7.2], [10.4, 9.8], [3.2, 11.0], [5.0, 11.4]].filter(([u, z]) => z < ZB - 0.6);
  for (const [u, z] of HT) { table(u, z); chair(u - 0.55, z, 1, 0); chair(u + 0.55, z, -1, 0); }
  // black planter box with ferns in front of the black wall (05, 16; the decorated tree inside is seasonal, not modelled)
  bx(M.black, PL[0], PL[1], TY, TY + 0.75, PL[2], PL[3], 1); bx(M.soil, PL[0] + 0.05, PL[1] - 0.05, TY + 0.72, TY + 0.74, PL[2] + 0.05, PL[3] - 0.05);
  for (let k = 0; k < 16; k++) { const g = new THREE.PlaneGeometry(0.35, 0.8); g.translate(0, 0.4, 0); g.rotateX(-(0.2 + rr() * 0.7)); g.rotateY(rr() * 6.28); gAt(rr() < 0.6 ? M.frond : M.leafG, g, PL[0] + 0.2 + rr() * (PL[1] - PL[0] - 0.4), TY + 0.74, PL[2] + 0.2 + rr() * (PL[3] - PL[2] - 0.4)); }
  // pinecone pendants (white leaf scales, the logo mark) from the roof/trusses: over the street strip right up to the glazing (05) and the hall void
  // k10 g44 (2): pinecone = layered overlapping scales (ref 150x220 px: h ~1.45 w), warm core, chain (ref chains, not cords)
  N.scale = lit(new THREE.MeshStandardMaterial({ map: T.scale, side: THREE.DoubleSide, roughness: 0.6 }), 1.25);
  const PET = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.bezierCurveTo(0.56, -0.45, 0.42, -0.85, 0, -1); sh.bezierCurveTo(-0.42, -0.85, -0.56, -0.45, -0.5, 0); const g = new THREE.ShapeGeometry(sh, 4), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) + 1); return g; })();
  const pinecone = (u, z, y, s, top) => { const w = s * 1.6, h = w * 1.45, y0 = y + s * 0.35, NL = 8, P = 9, dy = h * 0.86 / NL;
    for (let k = 0; k < NL; k++) { const t = (k + 0.5) / NL, R = 0.5 * w * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * t)), 0.75), yk = y0 - h * 0.05 - k * dy, a = 0.32 + 0.35 * t;
      for (let p = 0; p < P; p++) { const g = PET.clone(); g.scale(2 * Math.PI * Math.max(R, 0.25 * w) / P * 1.45, dy * 2.1, 1); g.rotateX(-a); g.translate(0, 0, R * 0.78); g.rotateY((p + (k % 2) * 0.5) * 2 * Math.PI / P); gAt(N.scale, g, u, yk, z); } }
    gAt(M.candle, new THREE.SphereGeometry(w * 0.36, 10, 8).scale(1, 1.35, 1), u, y0 - h * 0.45, z); gAt(N.scale, new THREE.SphereGeometry(w * 0.3, 12, 5, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.55, 1), u, y0 - 0.03, z);   /* k11 g47: closed top (16: scales came apart seen from above) */   // warm core seen between the scales
    const cy0 = y0 + 0.01; gAt(M.steelM, new THREE.CylinderGeometry(0.045, 0.06, 0.05, 10), u, top - 0.025, z);   /* k11 g47 (2): plain cup ON the ceiling, only the chain between */
    for (let c = cy0 + 0.06, i = 0; c < top - 0.01; c += 0.034, i++) { const g = new THREE.TorusGeometry(0.011, 0.0028, 3, 6); g.scale(1, 1.55, 1); if (i % 2) g.rotateY(Math.PI / 2); gAt(M.steelM, g, u, c, z); } };
  for (const [u, z, y, s] of [[2.6, 2.2, 4.4, 0.3], [4.5, 3.3, 3.9, 0.34], [3.0, 4.6, 3.6, 0.26], [4.7, 5.6, 4.3, 0.3], [6.4, 7.9, 3.5, 0.34],
    [4.2, 7.9, 3.8, 0.3], [6.2, 9.2, 4.4, 0.24], [7.6, 8.4, 4.6, 0.26], [5.0, 9.4, 3.9, 0.32], [3.4, 9.3, 4.4, 0.24],
    [10.37, 8.47, 5.72, 0.22], [10.77, 7.54, 5.73, 0.183], [11.12, 6.96, 5.67, 0.22], [9.75, 6.95, 4.62, 0.2], [9.15, 7.24, 4.3, 0.16], [9.18, 8.06, 4.75, 0.2], [8.8, 8.01, 4.16, 0.18]])   /* k9 g41 16: >= 2.4 m from the camera; upper-left cluster as high as the brick-side roof allows */   /* k7 g38 16: upper-left cluster by the brick + middle cluster at the black wall; no big ones next to the gallery */
    pinecone(u, z, TY + y, s, yr(u) - 0.05);
  // ================================================================ 1F
  // F1 front room over the bar block: glazing behind the checker screen (video t67-88), inner planter trough, 2-seat tables, white piers
  const zg = SCRZ + 0.08;
  bx(N.glassIn, US, IU1, F1Y, ROOF - 0.1, zg, zg + 0.02); bx(M.steelM, US, IU1, ROOF - 0.15, ROOF - 0.05, zg - 0.02, zg + 0.04, 1);
  for (let k = 0; k <= 6; k++) { const u = US + (IU1 - US) * k / 6; bx(M.steelM, u - 0.03, u + 0.03, F1Y, ROOF - 0.1, zg - 0.02, zg + 0.04, 1); }
  for (const u of [US + 0.15, (US + IU1) / 2, IU1 - 0.15]) bx(N.plasterW, u - 0.15, u + 0.15, F1Y, ROOF - 0.05, zg + 0.04, zg + 0.34, 1);
  bx(M.black, US, IU1, F1Y, F1Y + 0.55, zg + 0.04, zg + 0.44, 1); bx(M.soil, US, IU1, F1Y + 0.53, F1Y + 0.55, zg + 0.06, zg + 0.42);
  for (let u = US + 0.25; u < IU1; u += 0.35) for (let k = 0; k < 2; k++) { const g = new THREE.PlaneGeometry(0.28, 0.42); g.translate(0, 0.2, 0); g.rotateX(-(0.3 + rr() * 0.8)); g.rotateY(rr() * 6.28); gAt(rr() < 0.5 ? M.frond : M.leafG, g, u, F1Y + 0.55, zg + 0.24); }
  for (let u = US + 0.9; u < IU1 - 0.6; u += 1.75) { table(u, 1.25, 0.6, F1Y); chair(u, 1.85, 0, -1, F1Y); }
  for (const [u, z] of [[7.3, 3.4], [9.5, 3.4], [7.3, 5.0]]) { table(u, z, 0.7, F1Y); chair(u - 0.55, z, 1, 0, F1Y); chair(u + 0.55, z, -1, 0, F1Y); }
  bx(N.plasterW, IU1 - 0.03, IU1, F1Y, EAVE, zg, ZP, 1);
  // F2 glass partitions of the front room to the void (black steel frames over planters): along the strip (u = US) and the hall (z = ZP),
  //    opening to the INFERRED bridge at u US..BUE
  const gpart = (a, b, along) => { const P = (p0, p1, y0, y1, d0, d1, m, uv) => along ? bx(m, p0, p1, y0, y1, d0, d1, uv) : bx(m, d0, d1, y0, y1, p0, p1, uv);
    const c = along ? ZP : US;
    P(a, b, F1Y, F1Y + 0.5, c - 0.15, c + 0.15, M.black, 1); P(a, b, F1Y + 0.5, F1Y + 2.6, c - 0.01, c + 0.01, N.glassIn);
    for (let p = a; p <= b + 0.01; p += (b - a) / Math.max(1, Math.round((b - a) / 1.0))) P(p - 0.025, p + 0.025, F1Y + 0.5, F1Y + 2.6, c - 0.03, c + 0.03, M.steelM, 1);
    P(a, b, F1Y + 2.58, F1Y + 2.64, c - 0.03, c + 0.03, M.steelM, 1);
    for (let k = 0; k < 6; k++) P(a + (b - a) * k / 6, a + (b - a) * (k + 1) / 6, F1Y + 2.64, yr(along ? (a + (b - a) * (k + 0.5) / 6) : US) + 0.05, c - 0.05, c + 0.05, N.plasterB, 1);
    for (let p = a + 0.2; p < b - 0.1; p += 0.4) { const g = new THREE.PlaneGeometry(0.3, 0.5); g.translate(0, 0.25, 0); g.rotateX(-(0.2 + rr() * 0.6)); g.rotateY(rr() * 6.28); gAt(M.leafG, g, along ? p : c, F1Y + 0.5, along ? c : p); } };
  gpart(zg + 0.05, ZP, false);
  // F3 rear gallery + walkway (16 is shot from here down into the hall toward the street)
  for (const [u, z] of [[3.6, 11.3], [6.0, 11.3], [8.4, 11.3]].filter(([u, z]) => z < ZB - 0.5)) { table(u, z, 0.7, F1Y); chair(u - 0.55, z, 1, 0, F1Y); chair(u + 0.55, z, -1, 0, F1Y); }
  pinecone(7.7, 9.5, TY + 3.21, 0.27, yr(7.7) - 0.05);   /* k11 g47 (2): wider, ref 150 px (0.336 rendered 190 px) */
  pinecone(10.46, 10.3, TY + 2.93, 0.19, GC); for (const [u, z, y, s] of [[9.86, 10.72, 2.29, 0.1], [9.6, 9.56, 2.58, 0.08]]) pinecone(u, z, TY + y, s, (z >= ZG && !(u > GCU && z > GCZ)) ? GC : yr(u) - 0.05);   /* k12 g50 (2): 3 low lamps for 05 (ref y 335-430), below the 16 frame / under the slab */   /* k11 g47 (3): l05 big near lamp (ref 185-265 / y 200-310), under the gallery soffit: hidden from 16 and l07 */   /* k9 g41 l07: +120 px right, +0.4 row; left-edge lamp removed */   /* k8 g40 l07: big pinecone upper-left */   /* k6: off the sign line */   // in front of the back bar, from the joists (latest_07)
  for (const [u, z, s] of [[3.8, 11.4, 0.28], [5.6, 12.0, 0.3]]) pinecone(u, Math.min(z, ZB - 0.5), F1Y + 1.85, s, yr(u) - 0.05);
  /* k11 g47 (1): front-room pendants removed (16 extras 400-440 / 550-620) */
  // ================================================================ physics (local frame; drinkery.js converts with W())
  const walls = [], wl = (u0, z0, u1, z1, y0, y1) => walls.push([U(u0), z0, U(u1), z1, y0, y1]);
  wl(IU0, ZF, IU0, ZB, 0, 9); wl(IU1, ZF, IU1, ZB, 0, 9); wl(IU0, ZB - 0.15, IU1, ZB - 0.15, 0, 9);
  wl(US + 0.15, LZ0, US + 0.15, LZ1, 0, 1.6); wl(US + 0.15, LZ1, US + 0.75, LZ1, 0, 1.6); wl(US + 0.75, LZ0 + 0.6, US + 0.75, LZ1, 0, 1.6);   // L-bar leg B (staff enter at its deep end? no: from the kitchen side)
  wl(US + 0.15, LZ0, 9.6, LZ0, 0, 1.6); wl(9.6, LZ0, 9.6, LZ0 + 0.6, 0, 1.6); wl(US + 0.75, LZ0 + 0.6, 9.6, LZ0 + 0.6, 0, 1.6);       // L-bar leg A
  wl(US + 0.15, LZ0 - 0.4, US + 0.5, LZ0 - 0.4, 0, 4); wl(US + 0.5, LZ0 - 0.4, US + 0.5, LZ0 - 0.05, 0, 4); wl(US + 0.15, LZ0 - 0.4, US + 0.15, LZ0 - 0.05, 0, 4);   // column
  wl(6.7, 1.45, 11.1, 1.45, 0, 1.2); wl(10.8, 3.5, 10.8, 5.3, 0, 2.2);                            // window counter, fridges
  wl(US, ZP + 0.06, DU0, ZP + 0.06, 0, GC); wl(DU1, ZP + 0.06, IU1, ZP + 0.06, 0, GC); wl(US - 0.45, ZP - 0.9, US - 0.45, ZP + 0.06, 0, GC); wl(US - 0.45, ZP - 0.9, US, ZP - 0.9, 0, GC);   // black hall wall (door DU0-DU1) + corner pier
  wl(9.45, ZP - 0.9, DU0, ZP - 0.9, 0, GC); wl(9.45, ZP - 0.9, 9.45, ZP, 0, GC); wl(DU0, ZP - 0.9, DU0, ZP, 0, GC);   // sign pier
  wl(ST.u1 + 0.05, ST.z0, ST.u1 + 0.05, ST.z1, 0, F1 + 1.0);                                       // stair side wall / balustrade
  wl(BU1, ZG, IU1, ZG, F1 - 0.2, F1 + 1.0); wl(GCU, GCZ, IU1, GCZ, F1 - 0.2, F1 + 1.0); wl(GCU, GCZ, GCU, ZB, F1 - 0.2, F1 + 1.0); wl(BU1, BZ1, BUE, BZ1, F1 - 0.2, F1 + 1.0); wl(BU1, BZ1, BU1, ZG, F1 - 0.2, F1 + 1.0); wl(BUE, ZP, BUE, BZ1, F1 - 0.2, F1 + 1.0);   // gallery, bridge + connector balustrades
  wl(US, zg + 0.44, IU1, zg + 0.44, F1 - 0.2, F1 + 3);                                              // front trough
  wl(US, zg + 0.05, US, ZP, F1 - 0.2, F1 + 3); wl(BUE, ZP, IU1, ZP, F1 - 0.2, F1 + 3);                // front-room glass partitions
  wl(PL[0], PL[2], PL[1], PL[2], 0, 1.0); wl(PL[0], PL[3], PL[1], PL[3], 0, 1.0); wl(PL[0], PL[2], PL[0], PL[3], 0, 1.0); wl(PL[1], PL[2], PL[1], PL[3], 0, 1.0);   // hall planter
  wl(6.15, BZ0 - 0.05, 10.25, BZ0 - 0.05, 0, 1.6); wl(6.15, BZ0 - 0.05, 6.15, ZB, 0, 1.6); wl(10.25, BZ0 - 0.05, 10.25, ZB, 0, 1.6);   // back bar (rear wall)
  const inLot = (u, z) => u > IU0 - 0.05 && u < IU1 + 0.05 && z > 0.02 && z < ZB;
  const vols = [
    { tag: 'drinkery:gf', fn: (u, z) => inLot(u, z) ? TY : null },
    { tag: 'drinkery:stair', fn: (u, z) => (u >= ST.u0 - 0.05 && u <= ST.u1 + 0.05 && z >= ST.z0 - 0.05 && z <= ST.z1 + 0.05) ? TY + (F1 - TY) * Math.min(1, Math.max(0, (z - ST.z0) / (ST.z1 - ST.z0))) : null },
    { tag: 'drinkery:1f', fn: (u, z) => (inLot(u, z) && ((u >= US - 0.02 && z >= zg + 0.44 && z <= ZP + 0.02) || (u >= BU0 - 0.05 && u <= BUE + 0.02 && z >= ZP - 0.02 && z <= BZ1 + 0.02) || (u >= BU0 - 0.05 && u <= BU1 + 0.02 && z >= BZ1 - 0.02 && z <= ZG + 0.02) || (z >= ZG - 0.02 && !(u > GCU + 0.02 && z > GCZ + 0.02)))) ? F1 : null },
  ];
  // ================================================================ lights (emissive only), called from drinkery.js setLit
  N.fridge.userData.k = 1;
  const setLit = (open, night) => { for (const [m, k] of wash) m.emissiveIntensity = open * k; N.fridge.emissiveIntensity = open * 0.5; };
  setLit(0, 0);
  return { walls, vols, U, setLit, ST, F1: F1Y, PLAN: { US, ZP, ZG, WU, LZ0, LZ1, PL } };
}
