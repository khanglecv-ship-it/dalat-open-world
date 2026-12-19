// WGS84 <-> UTM 49N <-> game frame. Constants MUST match tools/geo.py.
// game x = easting - ORIGIN_E ; game z = -(northing - ORIGIN_N) ; y = metres above EGM2008.
export const ORIGIN_E = 220850.0;
export const ORIGIN_N = 1321490.0;
const A = 6378137.0, F = 1 / 298.257223563, E2 = F * (2 - F), EP2 = E2 / (1 - E2), K0 = 0.9996;
const LON0 = (111 * Math.PI) / 180;

export function llToUtm(lat, lon) {
  const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180;
  const s = Math.sin(phi), c0 = Math.cos(phi), tn = Math.tan(phi);
  const n = A / Math.sqrt(1 - E2 * s * s), t = tn * tn, c = EP2 * c0 * c0, a = c0 * (lam - LON0);
  const e4 = E2 * E2, e6 = e4 * E2;
  const m = A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
  const x = K0 * n * (a + (1 - t + c) * a ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5 / 120) + 500000;
  const y = K0 * (m + n * tn * (a * a / 2 + (5 - t + 9 * c + 4 * c * c) * a ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6 / 720));
  return [x, y];
}
export function llToGame(lat, lon) { const [e, n] = llToUtm(lat, lon); return [e - ORIGIN_E, -(n - ORIGIN_N)]; }

// inverse by Newton iteration on the forward transform (good to < 1 mm)
export function gameToLL(x, z) {
  let lat = 11.9425 - z / 110574, lon = 108.437 + x / 108900;
  for (let i = 0; i < 4; i++) {
    const [gx, gz] = llToGame(lat, lon);
    lat -= (gz - z) / -110574; lon -= (gx - x) / 108900;
  }
  return [lat, lon];
}
