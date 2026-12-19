// Neighbour overrides for Trương Công Định (ARCH-MIYAEN). arch.js calls NEIGH[key](T, st, e, sp, edges) before the generic build;
// returning true skips it. Keys: OSM way id, or 'tcd:<tcdData key>' for infill lots without an OSM way.
// Every value below is read from dated owner frames (OWNER_miyaen_dusk.png x 0-50, OWNER_lasay_view_to_miyaen.png x 10-160);
// anything not visible there is flagged INFERRED. Real names as text only, no logos.

// No. 65, the lot LEFT (west) of MIYAEN: white 2-storey colonial house, top ~7 m. Projecting first-floor terrace with a ~1 m white
// vase-baluster balustrade over a recessed, warmly lit GF porch with white square piers; small red-brown tile roof (edge seen far left);
// upper volume set back behind the terrace (INFERRED depth 1.5 m), dark windows.
function senso(T, st, e, sp) {
  const A = T.A, U0 = (sp.U0 || 0) + 1.1, L = (sp.U1 || e.L) - U0, g0 = st.floor0;   // g16: house starts 2.6 m west of the MIYAEN corner (D: sky above the eave at ref x 60-210; f03 1.25 col too wide)
  (T._neighDbg || (T._neighDbg = {}))[st.b ? st.b.id : "?"] = { ax: e.ax, az: e.az, dx: e.dx, dz: e.dz, nx: e.nx, nz: e.nz, L: e.L, g0 };   // QA: QA.arch._neighDbg
  const P = (u, y, o) => T._P(e, U0 + u, g0 + y, o);
  const ex = [e.dx, 0, e.dz], ey = [0, 1, 0], ez = [e.nx, 0, e.nz];
  const box = (acc, u, y, o, hu, hy, ho, col) => acc.obox(P(u, y, o), ex, ey, ez, hu, hy, ho, col, 1);
  const quad = (acc, u0, u1, y0, y1, o, col) => acc.quad(P(u0, y0, o), P(u1, y0, o), P(u1, y1, o), P(u0, y1, o), [[0, 0], [u1 - u0, 0], [u1 - u0, y1 - y0], [0, y1 - y0]], col, ez);
  const WHITE = [1.0, 1.03, 1.1], OFF = [0.97, 1.0, 1.07], WARM = [1.0, 0.86, 0.62], DARK = [0.16, 0.15, 0.14], TILE = [0.62, 0.36, 0.27];
  let dMax = 0; const xs = (st.b && st.b.xs) || []; for (let i = 0; i + 1 < xs.length; i += 2) dMax = Math.max(dMax, -((xs[i] - e.ax) * e.nx + (xs[i + 1] - e.az) * e.nz));
  const D = Math.min(16, Math.max(6, dMax - 1.5));   // body fills the footprint depth behind the set-back upper front (INFERRED)
  const yS = 3.2, yT = 3.45, oP = -2.0, oU = -1.5, oU2 = -0.3, yE = 5.3;   // g18: upper front only 0.3 m behind the facade (thin tall body: its receding east side must stay west of d5 x 60)   // porch head, terrace floor, porch back, upper front, roof slab (parapet top ~6.9 m; n3 grid read 0.5 m high at 6.0)

  // body behind the porch / upper volume (white, party walls)
  const DF = Math.min(0.3, D);   // g17: full-height volume only 0.8 m deep behind the set-back front; the rest is a 1-storey back wing (d5: nothing east of x 60 above y 324; y2s: side roof 0.8 m lower)
  const uT = Math.min(0.7, L / 3), cT = (uT + L) / 2, hT = (L - uT) / 2, uB = uT + 0.6, cB = (uB + L) / 2, hB = (L - uB) / 2;   // h2: balustrade/front strip from uT, the tall body (and its full-depth slab) only from uB = uT + 0.6: its receding east face reached d5 x 60-85 above y 324; the first ~2.5 m from MIYAEN stays at terrace level (gate: nothing east of d5 x 60 above y 324)
  box(A.stucco, cB, yE / 2, oU2 - DF / 2, hB, yE / 2, DF / 2, OFF);
  box(A.stucco, uB / 2, yT / 2, oU2 - DF / 2, uB / 2, yT / 2, DF / 2, OFF);
  if (D > DF) box(A.stucco, L / 2, (yS + 0.3) / 2, oU2 - DF - (D - DF) / 2, L / 2, (yS + 0.3) / 2, (D - DF) / 2, OFF);
  // GF: recessed porch, warm-lit back wall with a lit doorway + 2 lit windows
  box(A.stucco, L / 2, yS / 2, (oP + oU) / 2, L / 2, yS / 2, (oU - oP) / 2 + 0.01, WARM.map(v => v * 0.8));
  quad(A.amber, L * 0.42, L * 0.58, 0.05, 2.4, oP + 0.02, [1, 1, 1]);
  for (const f of [0.18, 0.82]) quad(A.amber, L * f - 0.55, L * f + 0.55, 0.9, 2.3, oP + 0.02, [1, 1, 1]);
  box(A.concrete, L / 2, 0.06, (oP + 0.4) / 2, L / 2, 0.06, (0.4 - oP) / 2, [0.62, 0.6, 0.57]);   // porch floor
  box(A.concrete, L / 2, -0.7, (oP + 1.0) / 2, L / 2, 0.7, (1.0 - oP) / 2, [0.55, 0.54, 0.52]);   // plinth down to the street (lot floor ~1 m above the terrain in front)
  for (let k = 1; k <= 3; k++) { const yt = -0.3 * k + 0.15; box(A.concrete, L / 2, (yt - 1.4) / 2, 1.0 + 0.3 * k - 0.15, Math.min(1.2, L / 2 - 0.4), (yt + 1.4) / 2, 0.15, [0.6, 0.59, 0.56]); }   // 3 steps, centred (INFERRED)
  // white square piers at the street face (LaSay view x ~150) + a middle pier (INFERRED for wide lots)
  const piers = L > 7 ? [0.25, L / 2, L - 0.25] : [0.25, L - 0.25];
  for (const u of piers) box(A.stucco, u, yS / 2, 0.25, 0.25, yS / 2, 0.25, WHITE);   // g16: white GF piers, proud of the porch
  // terrace slab, projecting 0.6 m, white edge band
  box(A.stucco, L / 2, (yS + yT) / 2, (oP + 0.6) / 2, L / 2, (yT - yS) / 2, (0.6 - oP) / 2, WHITE);
  for (const f of [0.3, 0.7]) T.glows.push({ p: P(L * f, yS - 0.05, -0.6), r: 0.06, mat: 'glow' });   // porch ceiling lamps
  // ~1 m white vase-baluster balustrades: first-floor terrace (LaSay view) + roof-terrace parapet 6.0-7.0 m (D frame y 190-240 -> ~6.6 m, gate N-M2 top ~7 m)
  const bal = (y0, oB) => { const top = y0 + 1.3;   // g16: ~1.3 m
    box(A.stucco, cT, y0 + 0.07, oB, hT, 0.07, 0.12, WHITE);   // plinth
    box(A.stucco, cT, top - 0.07, oB, hT + 0.02, 0.07, 0.15, WHITE);   // handrail
    for (const u of [uT + 0.17, ...piers.filter((p) => p > uT + 0.3)]) box(A.stucco, u, (y0 + top) / 2, oB, 0.17, (top - y0) / 2 + 0.02, 0.17, WHITE);   // dado posts
    for (let u = uT + 0.45; u < L - 0.3; u += 0.24) { if (piers.some((p) => Math.abs(p - u) < 0.25)) continue;
      box(A.stucco, u, y0 + 0.4, oB, 0.06, 0.22, 0.06, WHITE); box(A.stucco, u, y0 + 0.8, oB, 0.035, 0.2, 0.035, WHITE); box(A.stucco, u, top - 0.2, oB, 0.05, 0.06, 0.05, WHITE); } };
  bal(yT, 0.45);
  // first floor: white columns at the street face over the GF piers (D frame), set-back front (INFERRED 1.5 m) with dark windows
  for (const u of [uT + 0.15, ...piers.filter((p) => p > uT + 0.3)]) box(A.stucco, u, (yT + yE) / 2, 0.2, 0.15, (yE - yT) / 2, 0.15, WHITE);
  quad(A.stucco, uB, L, yT, yE, oU2 + 0.005, WHITE);   // h2: open loggia between uT and uB (column at the street face)
  for (const f of [0.3, 0.75]) { const wu = uB + (L - uB) * f; box(A.glass || A.metal, wu, yT + 1.35, oU2 + 0.03, 0.5, 0.75, 0.02, DARK); box(A.stucco, wu, yT + 0.58, oU2 + 0.08, 0.6, 0.04, 0.08, WHITE); }
  // flat roof slab projecting over the columns + roof-terrace balustrade; small red-brown tile pent at the far (west) end (LaSay far left)
  box(A.stucco, cB, yE + 0.08, (0.6 + oU2 - DF) / 2, hB + 0.05, 0.08, (0.6 - oU2 + DF) / 2, WHITE);   // roof slab over the tall front volume only
  box(A.stucco, (uT + uB) / 2 - 0.025, yE + 0.08, 0.42, (uB - uT) / 2 + 0.03, 0.08, 0.18, WHITE);   // h2: shallow front strip under the balustrade's east end (o 0.24-0.6)
  bal(yE + 0.16, 0.45);
  const uw = L - 0.1, pa = P(uw - 1.6, yE + 0.16, 0.3), pb = P(uw, yE + 0.16, 0.3), pc = P(uw, yE + 0.75, -1.2), pd = P(uw - 1.6, yE + 0.75, -1.2);
  A.tile.quad(pa, pb, pc, pd, [[0, 0], [2, 0], [2, 2], [0, 2]], TILE, [ez[0] * 0.7, 0.7, ez[2] * 0.7]);   // INFERRED: stair-head pent on the roof terrace
  return true;
}

export const NEIGH = {};   // 'tcd:senso' NOT used: that venue sits on lot 990000050, 17 m away (see below)

// g12: tcdData 'senso' (No. 65) is assigned to infill lot 990000050 (centroid -284.6,-177.7, ~17 m from MIYAEN's west corner), but the house
// directly WEST of MIYAEN in the D / LaSay frames is infill lot 990000052 (centroid -290.6,-187.7). Build the surveyed house there.
// (Generated infill id: re-check if ARCH-TRAMMEN changes gen_infill or the venue mapping.)
NEIGH[990000052] = senso;
