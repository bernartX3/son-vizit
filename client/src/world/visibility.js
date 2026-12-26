import { Matrix4 } from 'three';

const EPSILON = 0.00001;

export class Visibility {
  constructor({ zones, portals }) {
    this.zones = zones;
    this.visible = new Set();
    this.active = new Uint8Array(zones.length);
    this.seen = new Uint8Array(zones.length);
    this.matrix = new Matrix4();
    this.corners = new Float64Array(24);
    this.edges = zones.map(() => []);
    this.frame = 0;
    const indices = new Map(zones.map(({ id }, i) => [id, i]));
    for (const { a, b, box, door } of portals) {
      const portal = { box, door, frame: 0, left: 0, right: 0, low: 0, high: 0 };
      this.edges[indices.get(a)].push({ to: indices.get(b), portal });
      this.edges[indices.get(b)].push({ to: indices.get(a), portal });
    }
  }

  update(camera, isDoorOpen) {
    camera.updateWorldMatrix(true, false);
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const p = camera.matrixWorld.elements;
    this.frame++;
    this.seen.fill(0);
    this.#visit(this.#nearest(p[12], p[13], p[14]), -1, 1, -1, 1, isDoorOpen);
    for (let i = 0; i < this.zones.length; i++) {
      const id = this.zones[i].id;
      if (this.seen[i]) this.visible.add(id);
      else this.visible.delete(id);
    }
    return this.visible;
  }

  #nearest(x, y, z) {
    let best = Infinity;
    let index = 0;
    for (let i = 0; i < this.zones.length; i++) {
      const b = this.zones[i].box;
      if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1 && z >= b.z0 && z < b.z1) return i;
      const dx = Math.max(0, b.x0 - x, x - b.x1);
      const dy = Math.max(0, b.y0 - y, y - b.y1);
      const dz = Math.max(0, b.z0 - z, z - b.z1);
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        index = i;
      }
    }
    return index;
  }

  #visit(i, left, right, low, high, isDoorOpen) {
    this.seen[i] = 1;
    this.active[i] = 1;
    const edges = this.edges[i];
    for (let j = 0; j < edges.length; j++) {
      const { to, portal } = edges[j];
      // Aynı odaya başka bir kapıdan bakınca görüş alanı farklı olabilir.
      if (this.active[to] || (portal.door && !isDoorOpen(portal.door))) continue;
      if (portal.frame !== this.frame) this.#project(portal);
      const x0 = Math.max(left, portal.left);
      const x1 = Math.min(right, portal.right);
      const y0 = Math.max(low, portal.low);
      const y1 = Math.min(high, portal.high);
      if (x0 < x1 && y0 < y1) this.#visit(to, x0, x1, y0, y1, isDoorOpen);
    }
    this.active[i] = 0;
  }

  #project(portal) {
    const m = this.matrix.elements;
    const c = this.corners;
    const b = portal.box;
    portal.frame = this.frame;
    portal.left = portal.low = 1;
    portal.right = portal.high = -1;
    let beyond = true;
    let front = 0;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? b.x1 : b.x0;
      const y = i & 2 ? b.y1 : b.y0;
      const z = i & 4 ? b.z1 : b.z0;
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (m[2] * x + m[6] * y + m[10] * z + m[14] <= w) beyond = false;
      c[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      c[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      c[i * 3 + 2] = w;
      if (w >= EPSILON) front++;
    }
    if (beyond || !front) return;
    for (let i = 0; i < 8; i++) {
      const x = c[i * 3];
      const y = c[i * 3 + 1];
      const w = c[i * 3 + 2];
      if (w < EPSILON) continue;
      this.#include(portal, x / w, y / w);
      if (front === 8) continue;
      // Kameranın arkasına taşan kenarları bölmeden önce kırp.
      for (let bit = 1; bit <= 4; bit *= 2) {
        const j = (i ^ bit) * 3;
        if (c[j + 2] >= EPSILON) continue;
        const t = (w - EPSILON) / (w - c[j + 2]);
        this.#include(portal, (x + t * (c[j] - x)) / EPSILON, (y + t * (c[j + 1] - y)) / EPSILON);
      }
    }
  }

  #include(p, x, y) {
    p.left = Math.min(p.left, x);
    p.right = Math.max(p.right, x);
    p.low = Math.min(p.low, y);
    p.high = Math.max(p.high, y);
  }
}
