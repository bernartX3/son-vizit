// Geometriyi bölge + malzeme başına tek BufferGeometry'de toplar.

import * as THREE from 'three';

const GRID = 0.5; // köşe ışığı çözünürlüğü (metre)

const position = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const lampOut = [0, 0, 0, 0, 0];

export class GeometryBatch {
  constructor(baker, metresOf) {
    this.baker = baker;
    this.metresOf = metresOf;
    this.buckets = new Map();
  }

  #bucket(zone, material, detail = false) {
    const key = `${zone}|${material}|${detail}`;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { zone, material, detail, position: [], normal: [], uv: [], color: [], lamp: [], power: [], index: [] };
      this.buckets.set(key, bucket);
    }
    return bucket;
  }

  #vertex(b, x, y, z, nx, ny, nz, u, v, shade, tint, bake) {
    b.position.push(x, y, z);
    b.normal.push(nx, ny, nz);
    b.uv.push(u, v);
    const s = shade * macroTone(x, y, z);
    if (typeof tint === 'number') b.color.push(s * tint, s * tint, s * tint);
    else b.color.push(s * tint[0], s * tint[1], s * tint[2]);
    this.baker.lamps(x, y, z, nx, ny, nz, lampOut, bake);
    pushLamp(b, lampOut);
  }

  /** Eksen hizalı yapı kutusu: yüzleri ızgaraya bölünür, gömülü kareler atılır. */
  addSolid(solid) {
    const b = this.#bucket(solid.zone, solid.material);
    const metres = this.metresOf(solid.material);
    const lo = [solid.x0, solid.y0, solid.z0];
    const hi = [solid.x1, solid.y1, solid.z1];
    for (let axis = 0; axis < 3; axis++) {
      // (u, v) eksenleri; v duvarlarda her zaman yukarıdır.
      const [ua, va] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
      const us = gridLines(lo[ua], hi[ua]);
      const vs = gridLines(lo[va], hi[va]);
      for (const side of [-1, 1]) {
        const n = [0, 0, 0];
        n[axis] = side;
        const flat = side > 0 ? hi[axis] : lo[axis];
        // Karşılıklı duvarlar birbirinin aynası olmasın.
        const slide = axis === 1 ? 0 : flat * 1.618 + side * 0.7;
        const at = (u, v) => {
          const p = [0, 0, 0];
          p[axis] = flat;
          p[ua] = u;
          p[va] = v;
          return p;
        };
        const ids = new Int32Array(us.length * vs.length).fill(-1);
        const vertex = (i, j) => {
          const k = j * us.length + i;
          if (ids[k] >= 0) return ids[k];
          ids[k] = b.position.length / 3;
          const p = at(us[i], vs[j]);
          // Örnek noktası kenardan hafifçe içeri: komşu duvarın içinde kalmasın.
          const s = at(inset(us, i), inset(vs, j));
          const shade = 0.3 + 0.7 * this.baker.occlusion(...s, ...n);
          b.position.push(...p);
          b.normal.push(...n);
          b.uv.push((us[i] + slide) / metres, vs[j] / metres);
          const tone = shade * macroTone(...p) * solid.tint;
          b.color.push(tone, tone, tone);
          this.baker.lamps(...s, ...n, lampOut);
          pushLamp(b, lampOut);
          return ids[k];
        };
        // u x v yönü yüz normaliyle aynı mı?
        const flip = (axis === 2 ? 1 : -1) * side < 0;
        for (let j = 0; j < vs.length - 1; j++) {
          for (let i = 0; i < us.length - 1; i++) {
            if (this.#buried(at, us[i], us[i + 1], vs[j], vs[j + 1], n)) continue;
            const [a, c, d, e] = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
            if (flip) b.index.push(a, d, c, a, e, d);
            else b.index.push(a, c, d, a, d, e);
          }
        }
      }
    }
  }

  #buried(at, u0, u1, v0, v1, n) {
    const du = (u1 - u0) * 0.04;
    const dv = (v1 - v0) * 0.04;
    const probes = [
      [(u0 + u1) / 2, (v0 + v1) / 2], [u0 + du, v0 + dv], [u1 - du, v0 + dv], [u0 + du, v1 - dv], [u1 - du, v1 - dv],
    ];
    return probes.every(([u, v]) => {
      const p = at(u, v);
      return insideSolid(this.baker.structure, p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004);
    });
  }

  /** Serbest biçimli parça (eşya). matrix: dünya dönüşümü. */
  addPart({ zone, material, geometry, matrix, tint = 1, floorY = 0, longAxis = null, detail = false,
    uv = geometry.userData.uv }) {
    const b = this.#bucket(zone, material, detail);
    const metres = this.metresOf(material);
    const start = b.position.length / 3;
    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    const coords = uv ? geometry.attributes.uv : geometry.attributes.metric;
    const [du, dv] = geometry.userData.offset ?? [0, 0];
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      const [s, t] = coords ? [coords.getX(i), coords.getY(i)] : planarUv(pos, nor, i, longAxis);
      const u = uv ? uv[0] + s * (uv[2] - uv[0]) : s / metres + du;
      const v = uv ? uv[1] + t * (uv[3] - uv[1]) : t / metres + dv;
      position.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize();
      // Zemine yakın kısım ve alta bakan yüzler koyulaşır.
      const height = THREE.MathUtils.clamp((position.y - floorY) / 0.35, 0, 1);
      const contact = 0.62 + 0.38 * height;
      const shade = contact * (1 + Math.min(normal.y, 0) * 0.41) * (geometry.attributes.tone?.getX(i) ?? 1);
      this.#vertex(b, position.x, position.y, position.z, normal.x, normal.y, normal.z,
        u, v, shade, tint, { ignoreProps: true });
    }
    const index = geometry.index;
    for (let i = 0; i < index.count; i++) b.index.push(start + index.getX(i));
    geometry.dispose();
  }

  /** Worker'dan taşınabilen sıkışık diziler: köşe başına 64 yerine 40 bayt. */
  pack() {
    return [...this.buckets.values()].filter((b) => b.index.length > 0).map((b) => ({
      zone: b.zone,
      material: b.material,
      detail: b.detail,
      position: new Float32Array(b.position),
      normal: Int8Array.from(padded(b.normal, 0), (v) => Math.round(v * 127)),
      uv: new Float32Array(b.uv),
      color: Uint8Array.from(padded(b.color, 1), (v) => Math.round(Math.min(Math.max(v, 0), 1) * 255)),
      lamp: Uint16Array.from(b.lamp, THREE.DataUtils.toHalfFloat),
      power: Uint16Array.from(b.power.flatMap((v) => [v, 0]), THREE.DataUtils.toHalfFloat),
      index: b.position.length / 3 > 65535 ? new Uint32Array(b.index) : new Uint16Array(b.index),
    }));
  }

  /** @returns {{zone:string, material:string, detail:boolean, geometry:THREE.BufferGeometry}[]} */
  build() {
    return this.pack().map((packed) => ({ ...packed, geometry: unpack(packed) }));
  }
}

/** Üçlüleri dörde tamamlar: ekran kartları 4 bayta hizalı köşe ister. */
function padded(values, fill) {
  const out = new Float32Array((values.length / 3) * 4).fill(fill);
  for (let i = 0, j = 0; i < values.length; i += 3, j += 4) {
    out[j] = values[i];
    out[j + 1] = values[i + 1];
    out[j + 2] = values[i + 2];
  }
  return out;
}

/** Yarı duyarlık bitlerinden nitelik; Float16Array bilmeyen tarayıcıda tam duyarlığa açılır. */
export function halfFloat(bits, itemSize) {
  const array = typeof Float16Array === 'undefined'
    ? Float32Array.from(bits, THREE.DataUtils.fromHalfFloat)
    : new Float16Array(bits.buffer, bits.byteOffset, bits.length);
  return new THREE.BufferAttribute(array, itemSize);
}

export function unpack({ position, normal, uv, color, lamp, power, index }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
  geometry.setAttribute('aLamp', halfFloat(lamp, 4));
  geometry.setAttribute('aPower', halfFloat(power, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

export function pushLamp(target, values) {
  target.lamp.push(values[0], values[1], values[2], values[3]);
  target.power.push(values[4]);
}

/** Kenarlar + dünya ızgarasına oturan ara çizgiler. */
function gridLines(a, b) {
  const lines = [a];
  for (let g = Math.ceil((a + 0.12) / GRID) * GRID; g < b - 0.12; g += GRID) lines.push(g);
  lines.push(b);
  return lines;
}

function inset(lines, i) {
  const last = lines.length - 1;
  if (i > 0 && i < last) return lines[i];
  const size = Math.min(0.06, (lines[last] - lines[0]) * 0.25);
  return i === 0 ? lines[0] + size : lines[last] - size;
}

const probe = [];
function insideSolid(world, x, y, z) {
  world.query(x, z, x, z, probe);
  return probe.some((s) => s.material !== 'none'
    && x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && z > s.z0 && z < s.z1);
}

/** Doku tekrarını kıran geniş ton dalgalanması. */
function macroTone(x, y, z) {
  const a = Math.sin(x * 0.71 + z * 0.37 + 1.3) * Math.sin(z * 0.53 - y * 0.6 + 0.4);
  const b = Math.sin(x * 1.63 - z * 1.21 + y * 0.9) * 0.5;
  return 0.94 + 0.1 * (a + b);
}

function planarUv(pos, nor, i, longAxis) {
  const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
  const axis = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
  const [ua, va] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
  // Ahşap damarı parçanın uzun ekseni boyunca aksın.
  return longAxis === ua ? [p[va], p[ua]] : [p[ua], p[va]];
}
