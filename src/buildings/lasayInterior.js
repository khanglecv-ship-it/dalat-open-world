// LaSay wine bar (44 TCĐ) interior, GF only. ARCH-TRAMMEN g19, 18/12/2026. Structure first, then props (textures later).
// Sources (research only, never textures): owner/OWNER_lasay_cctv_in_out_2026-06.webp (high corner: L bar with timber top,
// bentwood chairs, amber scalloped pendant, white dome lamp, green glass pendant, Tiffany lamps, candles), OWNER_lasay_bar_counter,
// OWNER_lasay_interior_to_awning, lasay_vid2_f04-f07 (27/10/2026: banquette + bottle shelf on the left wall, clock, ceiling fan,
// sconces, stair soffit over the bar), lasay_vid_f05 (04/12/2026: back bar with orange backlight, chalkboard), Google cover
// (May 2026: big moulded mirror on the right wall). Survey: owner/LASAY_VIDEO_SURVEY.md §4/§5.
// Frame: a = along the frontage (aL = No. 42 side, aR = CHOCOLAND side), o = into the plot (oF front .. oB back), y absolute.
// Looking in from the street (+o) the viewer's LEFT is +a (aR). Layout (INFERRED from the frames, +-0.4 m):
//   - banquette + small timber tables + black bentwood chairs along the LEFT (aR) wall, wine-bottle shelf at bench-back height,
//     framed pictures / round mirrors / brass sconces / clock above;
//   - L-shaped dark-timber bar on the RIGHT (aL) side, its long run parallel to o, short return toward the aL wall at the front end;
//     4 stools; back bar of open shelves with ORANGE backlight against the aL wall behind it;
//   - open timber stair along the back wall rising toward aL; its white soffit passes over the back end of the bar;
//   - big moulded mirror on the right (aL) wall near the front; chalkboard wine list in a white frame on the back wall;
//   - pendants: amber scalloped over the bar, green glass, white dome; a ceiling fan in the middle.
// Lights: the room materials are the arch lasayWash / lasayGlow, driven by venueNight(LASAY) (lightsFrom 16), plus point glows.
// walkIn: walls + a floor volume are registered with arch.phys (idempotent).
let _reg = null;

export function buildLasayInterior(ctx) {
  const { box, A: A0, aL, aR, oF, oB, yF, y1, dA, dW, glows, C, phys } = ctx;
  // T2 M: all opaque interior parts on the vertex-colour-lit room material (arch M.lasayRoom), glass / glow kept
  const RM = A0.lasayRoom, A = RM ? Object.assign({}, A0, { wood: RM, metal: RM, lasayWash: RM, lasayPaint: RM }) : A0;
  const WD = [0.22, 0.13, 0.08], WDL = [0.42, 0.27, 0.15], BLK = [0.03, 0.03, 0.03], CRM = [0.93, 0.84, 0.66], OCH = [0.86, 0.66, 0.38];
  const BRASS = [0.75, 0.55, 0.25], BOT = [[0.06, 0.16, 0.08], [0.25, 0.05, 0.06], [0.08, 0.08, 0.06], [0.5, 0.42, 0.2]];
  const oI = oF + 0.35, oE = oB - 0.15, ceil = y1 + 0.58, pt = A.lasayPaint,   /* g48: ceiling 0.7 m higher (>= 3.5 m; the gate pose is right, the room was low) */ WALL = [0.42, 0.3, 0.15];   /* g31: earthy ochre (#6d5330 in the ref) */
  const glow = (a, o, y, r) => glows.push({ p: C(a, o, y), r, mat: 'glow' });
  // ---- wall finish: ochre lower wall + cream upper (wash), dark timber skirting; back wall cream
  for (const [a0, a1] of [[aL, aL + 0.04], [aR - 0.04, aR]]) {
    box(A.lasayWash, a0, a1, oI, oE, yF, ceil, WALL);   // T2 M (gate g20a): one warm ochre-cream finish floor to ceiling (owner bar photo)
    box(A.wood, a0 - 0.01, a1 + 0.01, oI, oE, yF, yF + 0.12, WD, 1); }
  box(A.lasayWash, aL, aR, oE - 0.04, oE, yF, ceil, WALL);
  box(A.lasayWash, aL, aR, oI, oE, ceil - 0.02, ceil, [0.5, 0.4, 0.26]);   // ceiling (g31: warm, not white)
  // ---- LEFT (aR) wall: banquette, 3 tables + bentwood chairs, bottle shelf, pictures, round mirrors, sconces, clock
  const bA = aR - 0.04, bO0 = oF + 0.9, bO1 = oF + 4.7, UPH = [0.3, 0.12, 0.08];
  box(A.wood, bA - 0.55, bA, bO0, bO1, yF, yF + 0.4, WD, 1); box(pt, bA - 0.55, bA - 0.02, bO0, bO1, yF + 0.4, yF + 0.47, UPH);
  box(pt, bA - 0.14, bA, bO0, bO1, yF + 0.47, yF + 0.95, UPH);
  box(A.wood, bA - 0.24, bA, bO0, bO1, yF + 0.98, yF + 1.02, WDL, 1);   // bottle shelf at bench-back height
  { let k = 0; for (let o = bO0 + 0.08; o < bO1 - 0.05; o += 0.11, k++) { const c = BOT[k % BOT.length], h = 0.28 + (k % 3) * 0.02; box(A.glass, bA - 0.16, bA - 0.09, o - 0.035, o + 0.035, yF + 1.02, yF + 1.02 + h, [1, 1, 1]); box(pt, bA - 0.155, bA - 0.095, o - 0.03, o + 0.03, yF + 1.02, yF + 1.02 + h * 0.8, c); } }
  const chair = (a, o, s) => {   // black bentwood chair, back on the s side (+-a)
    box(A.metal, a - 0.2, a + 0.2, o - 0.2, o + 0.2, yF + 0.44, yF + 0.47, BLK);
    for (const [da, dz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(A.metal, a + da - 0.015, a + da + 0.015, o + dz - 0.015, o + dz + 0.015, yF, yF + 0.45, BLK);
    const bk = a + s * 0.18; for (const dz of [-0.17, 0.17]) box(A.metal, bk - 0.015, bk + 0.015, o + dz - 0.015, o + dz + 0.015, yF + 0.45, yF + 0.92, BLK);
    box(A.metal, bk - 0.015, bk + 0.015, o - 0.17, o + 0.17, yF + 0.86, yF + 0.92, BLK); box(A.metal, bk - 0.012, bk + 0.012, o - 0.17, o + 0.17, yF + 0.66, yF + 0.69, BLK); };
  for (const o of [bO0 + 0.6, bO0 + 1.9, bO0 + 3.2]) {
    const ta = bA - 0.95; box(A.wood, ta - 0.3, ta + 0.3, o - 0.3, o + 0.3, yF + 0.72, yF + 0.76, WDL, 1); box(A.metal, ta - 0.03, ta + 0.03, o - 0.03, o + 0.03, yF, yF + 0.72, BLK); box(A.metal, ta - 0.22, ta + 0.22, o - 0.22, o + 0.22, yF, yF + 0.03, BLK);
    for (const dz of [-0.28, 0.28]) chair(ta - 0.55, o + dz, -1);
    box(pt, ta - 0.03, ta + 0.03, o - 0.03, o + 0.03, yF + 0.76, yF + 0.84, [0.95, 0.93, 0.88]); glow(ta, o, yF + 0.86, 0.025); }   // candle
  for (const [o, y, w, h, kind] of [[bO0 + 0.4, 1.55, 0.5, 0.4, 'p'], [bO0 + 1.2, 1.7, 0.38, 0.38, 'm'], [bO0 + 2.0, 1.55, 0.6, 0.45, 'p'], [bO0 + 2.9, 1.75, 0.32, 0.32, 'm'], [bO0 + 3.6, 1.6, 0.45, 0.55, 'p']]) {
    box(A.wood, bA - 0.04, bA, o - w / 2, o + w / 2, yF + y, yF + y + h, kind === 'm' ? BRASS : [0.12, 0.08, 0.05], 1);
    box(kind === 'm' ? A.glass : pt, bA - 0.05, bA - 0.04, o - w / 2 + 0.05, o + w / 2 - 0.05, yF + y + 0.05, yF + y + h - 0.05, kind === 'm' ? [1, 1, 1] : [0.55, 0.45, 0.32]); }
  for (const o of [bO0 + 0.8, bO0 + 2.45, bO0 + 3.9]) { box(A.metal, bA - 0.12, bA, o - 0.04, o + 0.04, yF + 2.05, yF + 2.2, BRASS); glow(bA - 0.14, o, yF + 2.22, 0.05); }   // brass sconces
  box(pt, bA - 0.04, bA, oE - 1.4, oE - 1.0, yF + 2.15, yF + 2.55, [0.92, 0.9, 0.84]); box(A.wood, bA - 0.05, bA - 0.04, oE - 1.42, oE - 0.98, yF + 2.13, yF + 2.57, [0.1, 0.07, 0.05], 1);   // clock
  // ---- RIGHT (aL) side: L bar (long run along o, return toward aL at the front end), 4 stools, back bar with orange backlight
  // OWNER_lasay_bar_counter (seated on the banquette, facing the aL wall): bar front of dark vertical boards facing the room, timber
  // top; behind it on the aL wall two bracket shelves of bottles + a wine-glass rack UNDER the stair; the stair rises along the aL
  // wall from the FRONT toward the back (stepped white soffit, lowest at the front end, hidden there behind a tall speaker cabinet);
  // the chalkboard (white frame) hangs right of the shelves = toward the front, on the stair's closed side panel. INFERRED +-0.4 m.
  const xb = aL + 1.65, bo0 = oF + 1.0, bo1 = oE - 0.8, TOP = yF + 1.05, BF = [0.05, 0.022, 0.01];
  box(A.wood, xb - 0.08, xb + 0.0, bo0, bo1, yF, TOP - 0.05, BF, 1); box(A.wood, aL + 0.95, xb, bo0, bo0 + 0.08, yF, TOP - 0.05, BF, 1);   // bar fronts (long run + short return)
  for (let o = bo0 + 0.06; o < bo1; o += 0.1) box(A.wood, xb + 0.0, xb + 0.015, o - 0.004, o + 0.004, yF + 0.05, TOP - 0.06, [0.1, 0.06, 0.035], 1);   // vertical board joints
  box(A.wood, xb - 0.6, xb + 0.06, bo0, bo1, TOP - 0.05, TOP, WDL, 1); box(A.wood, aL + 0.95, xb + 0.06, bo0 - 0.06, bo0 + 0.5, TOP - 0.05, TOP, WDL, 1);   // timber top
  box(A.wood, xb - 0.6, xb - 0.5, bo0 + 0.5, bo1, yF, TOP - 0.05, WD, 1);   // under-counter back
  if (false) for (const o of [bo0 + 0.7, bo0 + 1.4, bo0 + 2.1, bo0 + 2.8, bo0 + 3.5]) if (o < bo1 - 0.2) {   // stools: g31 #7 none in the ref (leather booth)
    box(A.metal, xb + 0.38, xb + 0.42, o - 0.02, o + 0.02, yF, yF + 0.72, BLK); box(A.metal, xb + 0.26, xb + 0.54, o - 0.14, o + 0.14, yF + 0.72, yF + 0.77, [0.3, 0.18, 0.1]);
    box(A.metal, xb + 0.3, xb + 0.5, o - 0.1, o + 0.1, yF + 0.25, yF + 0.27, BLK); }
  // T2 I3 (gate g20a; OWNER_lasay_bar_counter x 240-560): on the counter, left to right as seen from the banquette: a wine bottle,
  // the WHITE MUSHROOM lamp (brass stem, wide white dome), a glass of corks, the BLACK-SHADE table lamp behind, the white-framed QR
  // menu standing up, then 2 dark bottles at the right end. Order along o INFERRED from the photo (+-0.3 m).
  const bottle = (a, o, h, c, yb = TOP) => { box(pt, a - 0.04, a + 0.04, o - 0.04, o + 0.04, yb, yb + h * 0.66, c); box(pt, a - 0.022, a + 0.022, o - 0.022, o + 0.022, yb + h * 0.66, yb + h * 0.8, c);
    box(pt, a - 0.014, a + 0.014, o - 0.014, o + 0.014, yb + h * 0.8, yb + h, c.map(v => v * 0.7)); box(pt, a - 0.041, a + 0.041, o - 0.041, o + 0.041, yb + h * 0.22, yb + h * 0.45, [0.88, 0.84, 0.72]); };   // body, shoulder, neck, label
  { const a = xb - 0.3, oM = oE - 4.92;   /* g48: 70 px frame-left */   // g33: 0.56 m frame-left of the g31 spot   // the photo's counter run, nearest the camera
    bottle(a, oM + 0.75, 0.32, BOT[3]);
    box(A.metal, a - 0.02, a + 0.02, oM + 0.35 - 0.02, oM + 0.35 + 0.02, TOP, TOP + 0.5, BRASS); box(A.metal, a - 0.13, a + 0.13, oM + 0.22, oM + 0.48, TOP, TOP + 0.03, BRASS);   // g31: BIG mushroom lamp (ref 245-370, y 405-580)
    for (let k = 0; k < 16; k++) { const r = 0.27 * Math.cos(k / 16 * Math.PI / 2), y = TOP + 0.5 + 0.24 * Math.sin(k / 16 * Math.PI / 2); box(pt, a - r, a + r, oM + 0.35 - r, oM + 0.35 + r, y, y + 0.032, [0.98, 0.96, 0.9]); }
    glow(a, oM + 0.35, TOP + 0.34, 0.08);   // white mushroom lamp
    box(A.glass, a - 0.06, a + 0.06, oM - 0.06, oM + 0.06, TOP, TOP + 0.2, [1, 1, 1]); box(pt, a - 0.05, a + 0.05, oM - 0.05, oM + 0.05, TOP + 0.02, TOP + 0.14, [0.55, 0.4, 0.25]);   // glass of corks
    box(A.metal, a - 0.12, a - 0.1, oM - 0.35, oM - 0.33, TOP, TOP + 0.36, BLK); box(pt, a - 0.22, a + 0.0, oM - 0.45, oM - 0.23, TOP + 0.34, TOP + 0.52, BLK); glow(a - 0.11, oM - 0.34, TOP + 0.33, 0.03);   // black-shade lamp
    box(A.wood, a + 0.1, a + 0.13, oM - 0.62, oM - 0.36, TOP, TOP + 0.34, [0.95, 0.94, 0.9], 1); box(pt, a + 0.095, a + 0.1, oM - 0.59, oM - 0.39, TOP + 0.03, TOP + 0.31, [0.82, 0.74, 0.6]);
    box(pt, a + 0.093, a + 0.095, oM - 0.54, oM - 0.44, TOP + 0.14, TOP + 0.24, [0.05, 0.05, 0.05]);   // white-framed QR menu
    bottle(a, oM - 0.78, 0.34, BOT[0]); bottle(a - 0.1, oM - 0.88, 0.34, BOT[2]); }
  box(A.metal, xb - 0.32, xb - 0.28, bo0 + 0.6 - 0.02, bo0 + 0.6 + 0.02, TOP, TOP + 0.3, BRASS); box(A.lasayGlow, xb - 0.44, xb - 0.16, bo0 + 0.46, bo0 + 0.74, TOP + 0.3, TOP + 0.46, [0.9, 0.55, 0.2]); glow(xb - 0.3, bo0 + 0.6, TOP + 0.34, 0.05);   // Tiffany at the far end  // ---- stair along the aL wall. T2 I1 (gate g20a: "mirrored, must be top-left rising left"): the FOOT is at the back (oFt) and the
  // flight rises toward the FRONT, so from the banquette its high end is frame-left; stepped white soffit; closed cream side panel under
  // the low part; the tall speaker under the soffit where it is ~2 m, the 2 short bottle shelves under the high part, frame-left of it.
  // g31 #7 (gate g31 on OWNER_lasay_bar_counter): the flight RISES TO FRAME-RIGHT (foot at the back = frame-left, top toward the front),
  // OPEN all-white treads on a white stringer, standing 0.45 m off the aL wall so the bottle shelves on the wall show through and under
  // it; the shelves are RAISED (~1.75 / 2.15 m) and sit frame-right under the high end; the speaker is a WOODEN box standing on the
  // upper shelf; the chalkboard hangs high on the wall frame-right of the shelves. INFERRED sizes +-0.3 m.
  const NST = 14, RS = (ceil + 0.12 - yF) / NST, GO = 0.22,   /* g48: steep shop stair, band from ref (330,100) down to (0,330) */   /* g33: longer flight, top end at ref x 330 */ sW = 0.85, oFoot = oE - 1.95, sOf = oFoot - NST * GO, oFt = oFoot, sT = aL + 0.42, sE = sT + sW,   /* g33: flight stands off the wall, the shelves run behind / under its high end */ WT = [0.97, 0.96, 0.94];
  for (let i = 0; i < NST; i++) { const o1 = oFoot - i * GO, o0 = o1 - GO, y = yF + (i + 1) * RS;
    box(pt, sT, sE, o0 - 0.02, o1, y - 0.035, y, WT); }   // open white treads (no risers)
  for (const aa of [sT, sE - 0.06]) for (let i = 0; i < NST; i++) { const o1 = oFoot - i * GO, y = yF + (i + 1) * RS; box(pt, aa, aa + 0.04, o1 - GO, o1, y - 0.15, y - 0.035, WT); }   /* g44: stringers 1.5x thinner */
  for (let i = 0; i < NST; i++) { const o1 = oFoot - i * GO, y = yF + (i + 1) * RS; box(pt, sT + 0.04, sE - 0.04, o1 - GO, o1, y - 0.26, y - 0.035, [0.9, 0.89, 0.86]); }   // g48: closed stepped white soffit = the ref's diagonal band   // white stringers (stepped)
  for (let i = 0; i <= NST; i += 3) { const o0 = oFoot - i * GO; box(pt, sE - 0.03, sE, o0 - 0.015, o0 + 0.015, yF + (i + 1) * RS, yF + (i + 1) * RS + 0.85, WT); }   // white balusters
  const sh1 = oE - 1.98, sh0 = sh1 - 3.2,   /* g48: +0.6 m longer (ref 155-465); composition 0.3 m frame-left of g44 */   /* g42: composition 0.5-0.9 m frame-left so speaker + chalkboard sit in frame */   /* g31: frame-right of the stair's top end, so the flight reads top-left rising right over them */ ySh = [yF + 2.05, yF + 2.52];   // g33: +0.3 m
  box(A.lasayGlow, aL + 0.04, aL + 0.06, sh0, sh1, ySh[0] - 0.1, ySh[1] + 0.4, [1.0, 0.62, 0.3]);   // orange backlight
  for (const y of ySh) { box(A.wood, aL + 0.06, aL + 0.34, sh0, sh1, y, y + 0.04, WDL, 1);
    for (const oo of [sh0 + 0.2, sh1 - 0.2]) box(A.metal, aL + 0.06, aL + 0.3, oo - 0.01, oo + 0.01, y - 0.18, y, BLK);   // brackets
    for (let oo = sh0 + 0.25; oo < sh1 - 0.1; oo += 0.4) glow(aL + 0.3, oo, y - 0.01, 0.025);   // warm LEDs under the shelf
    let k = 0; for (let o = sh0 + (y > ySh[0] ? 0.62 : 0.08); o < sh1 - 0.05; o += 0.1, k++) bottle(aL + 0.19, o, (y > ySh[0] ? 0.22 : 0.3) + (k % 3) * 0.02, BOT[(k + Math.round(y * 7)) % BOT.length], y + 0.04); }
  box(A.wood, aL + 0.04, aL + 0.42, sh0 - 0.6, sh0 - 0.05, ceil - 0.68, ceil - 0.02, [0.3, 0.18, 0.1], 1); for (const yy of [ceil - 0.64, ceil - 0.39])   /* g44: 1.5x shorter, top at the soffit */ box(pt, aL + 0.42, aL + 0.425, sh0 - 0.5, sh0 - 0.15, yy, yy + 0.35, [0.1, 0.07, 0.05]);   // g36: TALL wooden speaker (ref x 385-465, y 95-215) frame-right of the shelves   // g33: speaker up to the ceiling   // wooden speaker box on the upper shelf
  for (let o = sh0 + 0.1; o < sh1; o += 0.15) box(A.glass, aL + 0.12, aL + 0.2, o - 0.03, o + 0.03, ySh[0] - 0.2, ySh[0] - 0.02, [1, 1, 1]);   // glasses hanging under the low shelf
  box(A.wood, aL + 0.04, xb - 0.62, bo0, bo1, yF, yF + 0.88, WD, 1);   // back counter / cupboards
  // chalkboard "Wine" list in a WHITE moulded frame, high on the aL wall frame-right of the shelves (ref x 480-720, y 200-410)
  { const c1 = sh0 - 0.65, c0 = Math.max(oI + 0.05, c1 - 2.6), y0 = yF + 1.6, y1b = ceil - 0.06,   /* g44: wider + 85 px higher */ aC = 0;   // g36: 2.2x, top near the ceiling   // g33: 2x wide, higher, runs to the right edge
    box(pt, aL + aC + 0.04, aL + aC + 0.08, c0, c1, y0, y1b, [0.95, 0.95, 0.93]); box(pt, aL + aC + 0.08, aL + aC + 0.09, c0 + 0.07, c1 - 0.07, y0 + 0.07, y1b - 0.07, [0.08, 0.1, 0.09]);
    box(pt, aL + aC + 0.09, aL + aC + 0.095, c1 - 0.5, c1 - 0.2, y1b - 0.22, y1b - 0.14, [0.85, 0.83, 0.78]);   // "Wine" heading
    for (let r = 0; r < 6; r++) { const yy = y1b - 0.32 - r * 0.1; box(pt, aL + aC + 0.09, aL + aC + 0.095, c0 + 0.35, c1 - 0.15, yy, yy + 0.022, [0.8, 0.78, 0.72]); box(pt, aL + aC + 0.09, aL + aC + 0.095, c0 + 0.12, c0 + 0.28, yy, yy + 0.022, [0.8, 0.78, 0.72]); } }   // price lines  box(A.wood, aR - 0.1, aR - 0.04, oE - 2.2, oE - 0.8, yF + 1.2, yF + 2.6, BRASS, 1); box(A.glass, aR - 0.11, aR - 0.1, oE - 2.08, oE - 0.92, yF + 1.32, yF + 2.48, [1, 1, 1]);
  // pendants: amber scalloped (over the bar), green glass, white dome; ceiling fan in the middle
  // T2 I5: scalloped glass pendants hung HIGHER (cord 0.35 m): green over the bar (ref top-centre), amber nearer the front (ref top-left),
  // white dome over the tables. Scalloped = stacked flared rings with a wavy rim (INFERRED sizes).
  for (const [a, o, r, c, cord = 0.35] of [[xb + 0.3, oE - 4.3, 0.13, [0.25, 0.85, 0.35], 0.15], [xb + 1.6, oE - 2.6, 0.13, [1.0, 0.55, 0.15], 0.8], [bA - 1.0, bO0 + 2.6, 0.18, [0.97, 0.95, 0.9]]]) {   // g31: GREEN wavy glass (ref 180-320, y 55-135) + AMBER (ref 0-75)
    const yc = ceil - 0.7 - cord;   /* g48: cords +0.7 m with the higher ceiling, lamps keep their spots */ box(A.metal, a - 0.01, a + 0.01, o - 0.01, o + 0.01, yc, ceil, BLK); box(A.metal, a - 0.04, a + 0.04, o - 0.04, o + 0.04, yc - 0.05, yc, BRASS);
    for (let k = 0; k < 5; k++) { const rr = r * (0.35 + 0.65 * Math.sin((k + 1) / 5 * Math.PI / 2)), y = yc - 0.05 - (k + 1) * 0.04; box(pt, a - rr, a + rr, o - rr, o + rr, y, y + 0.04, c.map(v => v * 1.6)); }
    for (let k = 0; k < 10; k++) { const t2 = k / 10 * Math.PI * 2, ra = r * 1.02; box(pt, a + Math.cos(t2) * ra - 0.05, a + Math.cos(t2) * ra + 0.05, o + Math.sin(t2) * ra - 0.05, o + Math.sin(t2) * ra + 0.05, yc - 0.3 + (k % 2) * 0.05, yc - 0.22 + (k % 2) * 0.05, c.map(v => v * 1.6)); }   // scallops
    glow(a, o, yc - 0.2, r * 0.6); }  { const a = (aL + aR) / 2 + 0.4, o = oF + 3.0; box(A.metal, a - 0.02, a + 0.02, o - 0.02, o + 0.02, ceil - 0.35, ceil, BLK); box(A.metal, a - 0.1, a + 0.1, o - 0.1, o + 0.1, ceil - 0.45, ceil - 0.35, [0.2, 0.15, 0.1]);
    box(A.wood, a - 0.6, a + 0.6, o - 0.07, o + 0.07, ceil - 0.42, ceil - 0.4, WD, 1); box(A.wood, a - 0.07, a + 0.07, o - 0.6, o + 0.6, ceil - 0.42, ceil - 0.4, WD, 1); }
  // T2 P (gate g20a; ref x 0-270, y 735-960): the rounded LEATHER back of the next booth in the foreground, between the banquette pose
  // (a 28.3, o 12.3) and the bar; tufted top roll. INFERRED: 1.3 m long, back top 0.98 m.
  { const LTH = [0.3, 0.13, 0.08], a0 = aR - 1.5, a1 = aR - 1.3, o0 = oF + 4.2, o1 = oF + 5.6;
    box(pt, a0, a1, o0, o1, yF + 0.42, yF + 0.9, LTH); box(pt, a0 - 0.03, a1 + 0.03, o0, o1, yF + 0.9, yF + 0.98, LTH.map(v => v * 1.12)); box(pt, a0 + 0.02, a1 - 0.02, o0, o1, yF + 0.98, yF + 1.01, LTH.map(v => v * 0.9));
    for (let o = o0 + 0.25; o < o1 - 0.1; o += 0.3) box(pt, a0 - 0.006, a0, o - 0.01, o + 0.01, yF + 0.5, yF + 0.88, LTH.map(v => v * 0.6));   // tufting seams
    box(A.wood, a0 - 0.02, a1 + 0.02, o0, o1, yF, yF + 0.42, WD, 1); }
  // ---- colliders (walkIn): side + back walls, bar, banquette, stair block; floor volume at yF in the room
  const walls = [], wy0 = yF - 0.2, wy1 = ceil, W = (a0, o0, a1, o1, h = wy1) => { const p = C(a0, o0, 0), q = C(a1, o1, 0); walls.push([p[0], p[2], q[0], q[2], wy0, h]); };
  W(aL + 0.04, oI, aL + 0.04, oE); W(aR - 0.04, oI, aR - 0.04, oE); W(aL, oE - 0.04, aR, oE - 0.04);
  W(xb, bo0, xb, bo1, TOP); W(aL, bo0, xb, bo0, TOP); W(bA - 0.55, bO0, bA - 0.55, bO1, yF + 0.47);
  W(sE, sOf, sE, oFt);   // stair outer side   // stair side (no climb test: walk.js is still WIP; the stair leads to the 1F that is not built)
  W(aL, oF, dA - dW / 2, oF, y1); W(dA + dW / 2, oF, aR, oF, y1);   // closed grille bay + stacked grille / piers
  const toAO = (x, z) => [(x - ctx.F.fx) * ctx.F.ux + (z - ctx.F.fz) * ctx.F.uz, (x - ctx.F.fx) * ctx.F.vx + (z - ctx.F.fz) * ctx.F.vz];
  const cs = [C(aL, oF, 0), C(aR, oF, 0), C(aR, oE, 0), C(aL, oE, 0)], xs = cs.map(p => p[0]), zs = cs.map(p => p[2]);
  const vol = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), tag: 'lasay:interior',
    fn: (x, z) => { const [a, o] = toAO(x, z); if (a < aL || a > aR || o < oF - 0.05 || o > oE) return null; return o < oF + 0.3 ? yF - 0.05 : yF; } };
  if (phys && phys.addWall && phys.addVolume) {
    if (_reg) { const old = new Set(_reg.walls); phys.walls = phys.walls.filter(w => !old.has(w));
      if (phys.wallHash) for (const [k, arr] of phys.wallHash) { const f = arr.filter(w => !old.has(w)); if (f.length) phys.wallHash.set(k, f); else phys.wallHash.delete(k); }
      phys.volumes = phys.volumes.filter(v => v !== _reg.vol); }
    const before = phys.walls.length; for (const w of walls) phys.addWall(...w);
    _reg = { walls: phys.walls.slice(before), vol: phys.addVolume(vol) };
  }
  return { walls: walls.length, plan: { bar: [xb, bo0, bo1], banquette: [bA - 0.55, bO0, bO1], stair: [sT, sE, sOf, oFt], ceil, F: { ux: ctx.F.ux, uz: ctx.F.uz, vx: ctx.F.vx, vz: ctx.F.vz, fx: ctx.F.fx, fz: ctx.F.fz } } };
}
