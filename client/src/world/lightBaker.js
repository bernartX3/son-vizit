// Köşe başına ortam kapanması (AO) ve lamba ışığı hesaplar. Yalnız açılışta çalışır.

import { CollisionWorld, rayBox } from '@shared/collision.js';
import { levelColliders } from '@shared/level/builder.js';

import { CHANNELS } from './lampLight.js';

const AO_RAYS = 24;
const AO_RANGE = 1.3;
const LIFT = 0.02; // yüzeyden ayrılma payı
const CELL = 2; // m: aynı hücredeki köşeler aynı ışık kaynaklarını ve engelleri sınar

export class LightBaker {
  constructor(level) {
    this.withProps = new CollisionWorld(levelColliders(level));
    this.structure = new CollisionWorld(levelColliders(level, { props: false }));
    // Kapılar kapalı sayılır: odaya koridor ışığı sızmasın.
    for (const d of level.doors) {
      const a0 = Math.min(d.hinge, d.hinge + d.dir * d.width);
      const box = d.axis === 'x'
        ? { x0: a0, x1: a0 + d.width, z0: d.at - 0.04, z1: d.at + 0.04 }
        : { z0: a0, z1: a0 + d.width, x0: d.at - 0.04, x1: d.at + 0.04 };
      Object.assign(box, { y0: d.y, y1: d.y + d.height });
      this.withProps.add(box);
      this.structure.add(box);
    }
    this.emitters = collectEmitters(level);
    this.sphere = fibonacciSphere(AO_RAYS * 2);
    this.nearby = [];
    this.cells = { withProps: new Map(), structure: new Map() };
  }

  /** 0 (tam kapalı) - 1 (açık). */
  occlusion(x, y, z, nx, ny, nz) {
    const ox = x + nx * LIFT;
    const oy = y + ny * LIFT;
    const oz = z + nz * LIFT;
    const boxes = this.withProps.query(ox - AO_RANGE, oz - AO_RANGE, ox + AO_RANGE, oz + AO_RANGE, this.nearby);
    let near = 0;
    for (let i = 0; i < boxes.length; i++) if (canOcclude(boxes[i], ox, oy, oz, nx, ny, nz)) boxes[near++] = boxes[i];
    boxes.length = near; // başka katlar ve yüzeyin arkası elendi
    let sum = 0;
    let weight = 0;
    for (const [dx, dy, dz] of this.sphere) {
      const cos = dx * nx + dy * ny + dz * nz;
      if (cos <= 0.02) continue;
      weight += cos;
      let t = AO_RANGE;
      for (let i = 0; i < boxes.length; i++) t = Math.min(t, rayBox(ox, oy, oz, dx, dy, dz, boxes[i], t));
      sum += cos * (t / AO_RANGE);
    }
    return weight > 0 ? sum / weight : 1;
  }

  /** Yönsüz ortalama: hareketli nesneler için. */
  ambient(x, y, z, out) {
    const sums = [0, 0, 0, 0, 0];
    for (const [nx, ny, nz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      this.lamps(x, y, z, nx, ny, nz, out, { ignoreProps: true });
      for (let i = 0; i < sums.length; i++) sums[i] += out[i] * 0.3;
    }
    for (let i = 0; i < sums.length; i++) out[i] = sums[i];
    return out;
  }

  /** Her lamba kanalından alınan ışık, out dizisine yazılır. */
  lamps(x, y, z, nx, ny, nz, out, { ignoreProps = false } = {}) {
    for (let i = 0; i < CHANNELS.length; i++) out[i] = 0;
    const ox = x + nx * LIFT;
    const oy = y + ny * LIFT;
    const oz = z + nz * LIFT;
    for (const { emitter: e, blockers } of this.#sources(ignoreProps ? 'structure' : 'withProps', ox, oy, oz)) {
      let sum = 0;
      for (const [px, py, pz] of e.points) {
        const lx = px - ox;
        const ly = py - oy;
        const lz = pz - oz;
        const d2 = lx * lx + ly * ly + lz * lz;
        if (d2 > e.range * e.range) continue;
        const d = Math.sqrt(d2) || 1e-4;
        const cos = (lx * nx + ly * ny + lz * nz) / d;
        if (cos <= 0) continue;
        let gain = cos;
        if (e.normal) gain *= Math.max(0, -(lx * e.normal[0] + ly * e.normal[1] + lz * e.normal[2]) / d);
        const fade = 1 - (d / e.range) ** 4;
        gain *= (fade * fade) / (d2 + 0.3);
        if (gain < 1e-4 || isShadowed(blockers, ox, oy, oz, lx / d, ly / d, lz / d, d)) continue;
        sum += gain;
      }
      out[e.channel] += (sum / e.points.length) * e.intensity;
    }
    return out;
  }

  /** Bu noktanın hücresine erişebilen kaynaklar ve aralarına girebilecek kutular. */
  #sources(kind, x, y, z) {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    const cz = Math.floor(z / CELL);
    const key = ((cx + 64) * 128 + (cy + 64)) * 128 + (cz + 64);
    let sources = this.cells[kind].get(key);
    if (sources) return sources;
    const cell = { x0: cx * CELL, y0: cy * CELL, z0: cz * CELL, x1: (cx + 1) * CELL, y1: (cy + 1) * CELL, z1: (cz + 1) * CELL };
    sources = [];
    for (const emitter of this.emitters) {
      if (emitter.points.every(([px, py, pz]) => distance2(cell, px, py, pz) > emitter.range ** 2)) continue;
      const span = { ...cell };
      for (const [px, py, pz] of emitter.points) {
        span.x0 = Math.min(span.x0, px);
        span.y0 = Math.min(span.y0, py);
        span.z0 = Math.min(span.z0, pz);
        span.x1 = Math.max(span.x1, px);
        span.y1 = Math.max(span.y1, py);
        span.z1 = Math.max(span.z1, pz);
      }
      const blockers = this[kind].query(span.x0, span.z0, span.x1, span.z1, [])
        .filter((b) => b.x1 >= span.x0 && b.x0 <= span.x1 && b.y1 >= span.y0 && b.y0 <= span.y1 && b.z1 >= span.z0 && b.z0 <= span.z1);
      sources.push({ emitter, blockers });
    }
    this.cells[kind].set(key, sources);
    return sources;
  }
}

/** Komşu köşeleri çoğunlukla aynı kutu gölgeler: bulunan engel listenin başına alınır. */
function isShadowed(blockers, ox, oy, oz, dx, dy, dz, distance) {
  for (let i = 0; i < blockers.length; i++) {
    const box = blockers[i];
    if (rayBox(ox, oy, oz, dx, dy, dz, box, distance) >= distance) continue;
    blockers[i] = blockers[0];
    blockers[0] = box;
    return true;
  }
  return false;
}

function canOcclude(b, x, y, z, nx, ny, nz) {
  if (b.y0 > y + AO_RANGE || b.y1 < y - AO_RANGE || b.x0 > x + AO_RANGE || b.x1 < x - AO_RANGE
    || b.z0 > z + AO_RANGE || b.z1 < z - AO_RANGE) return false;
  // Kutunun yüzey yönündeki en uç köşesi bile yüzeyin arkasındaysa ışın ona varamaz.
  return ((nx > 0 ? b.x1 : b.x0) - x) * nx + ((ny > 0 ? b.y1 : b.y0) - y) * ny + ((nz > 0 ? b.z1 : b.z0) - z) * nz > 0;
}

function distance2({ x0, y0, z0, x1, y1, z1 }, x, y, z) {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dy = Math.max(y0 - y, 0, y - y1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return dx * dx + dy * dy + dz * dz;
}

function collectEmitters(level) {
  const emitters = [];
  for (const lamp of level.lamps) {
    if (!lamp.channel) continue;
    const spread = lamp.fixture === 'tube' ? [-0.5, -0.17, 0.17, 0.5] : [-0.05, 0.05];
    emitters.push({
      channel: CHANNELS.indexOf(lamp.channel),
      intensity: lamp.intensity,
      range: lamp.range,
      normal: null,
      points: spread.map((o) => [lamp.x, lamp.y - 0.06, lamp.z + o]),
    });
  }
  // Pencereler geniş, soluk gök ışığı verir (doğrudan ay ışığı ayrı).
  for (const w of level.windows) {
    const inner = w.at + w.inward * 0.3;
    const points = [];
    for (const u of [0.25, 0.75]) {
      for (const v of [0.25, 0.75]) {
        const a = w.from + (w.to - w.from) * u;
        const h = w.bottom + (w.top - w.bottom) * v;
        points.push(w.axis === 'x' ? [a, h, inner] : [inner, h, a]);
      }
    }
    emitters.push({
      channel: CHANNELS.indexOf('window'),
      intensity: (w.to - w.from) * (w.top - w.bottom),
      range: 13,
      normal: w.axis === 'x' ? [0, 0, w.inward] : [w.inward, 0, 0],
      points,
    });
  }
  return emitters;
}

function fibonacciSphere(count) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) * 2) / count;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(golden * i) * r, y, Math.sin(golden * i) * r];
  });
}
