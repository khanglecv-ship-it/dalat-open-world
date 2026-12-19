import * as THREE from 'three';

// DRINKERY props (ARCH-DRINKERY, REBUILD 18/12). Terrace set from the OWNER1812 photos:
//  - low white canvas folding "moon" chairs with a brown leather headrest patch and black steel X-legs (OWNER1812_25 close-up,
//    _07, _03, _04): seat ~0.32 m, back top ~0.75 m, 0.55 m wide; they FACE THE STREET, backs to the planters.
//  - small black folding slat tables 0.45 x 0.45 x 0.5 between pairs (_25, _07).
//  - black lectern menu stand on a pole in front of the 69 pier (_07 405-450 px, _03, _02).
// Positions (local x) from OWNER1812_07 (straight-on): 4 chairs + 2 tables in front of window A, the stand at the pier,
// 3 pairs in front of bay B. z = in front of the planters (INFERRED depth from _25/_03).
// B = kit Builder, M = { canvas, steel, leather, table }, X = lot-frame mirror, y = terrace surface height fn (z -> y).
export function terraceProps(B, M, X, yAt, S = (x) => x, cs = 1) {   // k1 true scale: S maps the old-frame x (photo fit at 7.76 m) to the true frame; cs = chair size factor
  const box = (m, x0, x1, y0, y1, z0, z1, ry = 0, rx = 0, rz = 0) => B.box(m, X((x0 + x1) / 2), (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, z1 - z0, ry, rx, rz, 0);
  const chair = (x, z) => {   // faces -z (the street): seat front at z - 0.28c, back leaning toward +z; c = cs (k1 true scale: 0.6 m wide moon chair)
    const y = yAt(z), c = cs;
    for (const s of [-1, 1]) {                                  // X-legs on both sides
      box(M.steel, x + s * 0.23 * c - 0.01, x + s * 0.23 * c + 0.01, y, y + 0.34 * c, z - 0.02, z + 0.02, 0, 0.75);
      box(M.steel, x + s * 0.23 * c - 0.01, x + s * 0.23 * c + 0.01, y, y + 0.34 * c, z - 0.02, z + 0.02, 0, -0.75);
      box(M.steel, x + s * 0.23 * c - 0.01, x + s * 0.23 * c + 0.01, y + 0.25 * c, y + 0.6 * c, z + 0.15 * c, z + 0.17 * c, 0, -0.35);   // back post
    }
    { const g = new THREE.CylinderGeometry(0.25 * c, 0.25 * c, 0.5 * c, 14, 1, true, -Math.PI * 0.5, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(0.5); g.translate(X(x), y + 0.4 * c, z + 0.02); B.geo(M.canvas, g); }   // moon-chair canvas sling: half-cylinder, shell at the back+bottom, open toward the street and up
    box(M.leather, x - 0.26 * c, x + 0.26 * c, y + 0.52 * c, y + 0.6 * c, z + 0.2 * c, z + 0.215 * c, 0, -0.45);               // brown top strap across the back (gate g21d C1)
  };
  const table = (x, z) => { const y = yAt(z);
    box(M.table, x - 0.23, x + 0.23, y + 0.46, y + 0.49, z - 0.23, z + 0.23);
    for (const [dx, dz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) box(M.steel, x + dx - 0.012, x + dx + 0.012, y, y + 0.47, z + dz - 0.012, z + dz + 0.012); };
  const pairs = [[5.15, 4.62], [4.1, 3.6], [1.05, 0.55], [0.0, -0.5], [-1.05, -1.55]].map(p => p.map(S));   // k1: OWNER1812_07 chair px -> old-frame x (left 4, right 3 pairs)   // g21d: the right row ends near x -0.9 (_07 760 px)   // chairs 0.5 wide with ~0.15 gaps (_07)
  const CZ = -1.15;
  for (const [a, b] of pairs) { chair(a, CZ); chair(b, CZ); table((a + b) / 2, CZ - 0.45); }
  // menu stand (lectern) in front of the 69 pier
  { const x = S(2.13), z = -1.6   /* k5 g35 (6): 07 x 486 -> 428 px, by the left opening's right edge */, y = yAt(z);
    B.geo(M.steel, new THREE.CylinderGeometry(0.2, 0.22, 0.03, 16).translate(X(x), y + 0.015, z));
    B.geo(M.steel, new THREE.CylinderGeometry(0.02, 0.02, 1.05, 8).translate(X(x), y + 0.53, z));
    box(M.steel, x - 0.2, x + 0.2, y + 1.02, y + 1.05, z - 0.14, z + 0.14, 0, 0.35); }
}
