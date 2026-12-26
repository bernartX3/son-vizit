// Dış yapı için hafif ağ toplayıcı: kutu ve yüzleri malzeme başına tek ağda birleştirir.

import * as THREE from 'three';

const STEP = 1.6; // m: köşe tonu çözünürlüğü

export class YardBatch {
  constructor(metres) {
    this.metres = metres;
    this.buckets = new Map();
  }

  #bucket(material) {
    let bucket = this.buckets.get(material);
    if (!bucket) {
      bucket = { position: [], normal: [], uv: [], color: [], index: [] };
      this.buckets.set(material, bucket);
    }
    return bucket;
  }

  /** Eksene dik yüz. tone(x, y, z): köşenin koyuluğu. */
  face({ axis, side, at, u0, u1, v0, v1, material }, tone = () => 1) {
    const b = this.#bucket(material);
    const metres = this.metres[material] ?? 1;
    const us = split(u0, u1);
    const vs = split(v0, v1);
    const base = b.position.length / 3;
    for (const v of vs) {
      for (const u of us) {
        const p = axis === 'x' ? [at, v, u] : axis === 'y' ? [u, at, v] : [u, v, at];
        b.position.push(...p);
        b.normal.push(axis === 'x' ? side : 0, axis === 'y' ? side : 0, axis === 'z' ? side : 0);
        b.uv.push((u + (axis === 'y' ? 0 : at * 1.618)) / metres, v / metres);
        const t = tone(...p);
        b.color.push(t, t, t);
      }
    }
    const flip = (axis === 'z' ? 1 : -1) * side < 0;
    const n = us.length;
    for (let j = 0; j < vs.length - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const [a, c, d, e] = [base + j * n + i, base + j * n + i + 1, base + (j + 1) * n + i + 1, base + (j + 1) * n + i];
        if (flip) b.index.push(a, d, c, a, e, d);
        else b.index.push(a, c, d, a, d, e);
      }
    }
  }

  box({ x0, y0, z0, x1, y1, z1, material }, tone) {
    const side = (axis, sign, at, u0, u1, v0, v1) => this.face({ axis, side: sign, at, u0, u1, v0, v1, material }, tone);
    side('x', -1, x0, z0, z1, y0, y1);
    side('x', 1, x1, z0, z1, y0, y1);
    side('y', -1, y0, x0, x1, z0, z1);
    side('y', 1, y1, x0, x1, z0, z1);
    side('z', -1, z0, x0, x1, y0, y1);
    side('z', 1, z1, x0, x1, y0, y1);
  }

  /** three.js geometrisini yerine taşıyıp ekler. tone: koyuluk ya da [r, g, b]; geometrinin kendi rengi varsa onunla çarpılır */
  shape(material, geometry, matrix, tone = 1) {
    const b = this.#bucket(material);
    const metres = this.metres[material] ?? 1;
    const rgb = Array.isArray(tone) ? tone : [tone, tone, tone];
    const placed = geometry.clone().applyMatrix4(matrix);
    const base = b.position.length / 3;
    const { position, normal, uv, color, index } = { ...placed.attributes, index: placed.index };
    for (let i = 0; i < position.count; i++) {
      b.position.push(position.getX(i), position.getY(i), position.getZ(i));
      b.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      b.uv.push(uv.getX(i) * 3 / metres, uv.getY(i) * 3 / metres);
      b.color.push(...(color ? rgb.map((v, k) => v * color.getComponent(i, k)) : rgb));
    }
    for (let i = 0; i < (index ?? position).count; i++) b.index.push(base + (index ? index.getX(i) : i)); // delikli şekillerin dizini olmaz
  }

  /** @returns {[string, THREE.BufferGeometry][]} */
  build() {
    return [...this.buckets].map(([material, b]) => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(b[name], size));
      }
      geometry.setIndex(b.index);
      return [material, geometry];
    });
  }
}

function split(a, b) {
  const count = Math.max(1, Math.round((b - a) / STEP));
  return Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
}
