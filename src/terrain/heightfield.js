// Ground heightfield (5 m grid, Copernicus-derived, roads carved) + ESA WorldCover class grid.
export class Heightfield {
  async load(base = 'public/assets/geo/') {
    const meta = await (await fetch(base + 'ground.json')).json();
    // '?v=' query: some Chrome download-manager extensions (e.g. IDM) intercept plain *.bin URLs and answer
    // 204 with an empty body, which left the terrain NaN and the screen black. Size is checked explicitly.
    const getBin = async (name, bytes) => {
      const r = await fetch(base + name + '?v=2');
      const b = await r.arrayBuffer();
      if (b.byteLength !== bytes) throw new Error(`${name}: got ${b.byteLength} bytes (HTTP ${r.status}), expected ${bytes}. A browser extension (download manager?) may be intercepting it.`);
      return b;
    };
    const buf = await getBin('ground.bin', meta.nx * meta.nz * 2);
    const cov = await getBin('cover.bin', meta.nx * meta.nz);
    Object.assign(this, meta);
    const q = new Uint16Array(buf);
    this.h = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) this.h[i] = 1000 + q[i] / 20;
    this.cover = new Uint8Array(cov);
    this.x1 = this.x0 + (this.nx - 1) * this.cell;
    this.z1 = this.z0 + (this.nz - 1) * this.cell;
    this.overrides = []; // {test(x,z)->height|null} e.g. lake surfaces handled elsewhere
    return this;
  }
  inside(x, z) { return x >= this.x0 && x <= this.x1 && z >= this.z0 && z <= this.z1; }
  height(x, z) {
    let fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    fx = Math.min(Math.max(fx, 0), this.nx - 1.0001); fz = Math.min(Math.max(fz, 0), this.nz - 1.0001);
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, n = this.nx, h = this.h, k = j * n + i;
    return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + n] * (1 - tx) + h[k + n + 1] * tx) * tz;
  }
  normal(x, z, out, e = 2.5) {
    const hx = this.height(x + e, z) - this.height(x - e, z), hz = this.height(x, z + e) - this.height(x, z - e);
    out.set(-hx, 2 * e, -hz).normalize(); return out;
  }
  coverAt(x, z) {
    const i = Math.round((x - this.x0) / this.cell), j = Math.round((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return 0;
    return this.cover[j * this.nx + i];
  }
}
