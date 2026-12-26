// Harita yazım yardımcıları. Harita saf veridir: istemci bundan görüntüyü,
// sunucu ve istemci birlikte çarpışmayı üretir.

import { PROP_BOXES } from './props.js';

const WALL_HALF = 0.15;
const FRAME = 0.07; // kapı/pencere kasası genişliği
const FRAME_DEPTH = WALL_HALF + 0.03;
const LOCKS = {
  never: 'Kapı içeriden sürgülü.',
  power: 'Elektrikli kilit. Jeneratör çalışmadan açılmaz.',
  chain: 'Zinciri kesmek için demir makası gerekiyor.',
  'key:kat1': 'Kilitli. Anahtarı başhemşirede olmalı.',
  'key:bodrum': 'Bodrum anahtarı gerekiyor.',
  'key:bati': 'Kilitli. Batı kanadının anahtarı başhekimin kasasında olmalı.',
};

export class LevelBuilder {
  constructor(name) {
    this.level = {
      name,
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      spawns: [],
      entitySpawn: null,
      bounds: null,
      zones: [],
      portals: [],
      hideSpots: [],
      itemSpots: [],
      stations: [],
      rounds: [],
      moon: { x: 0, y: -1, z: 0 }, // ay ışığının gidiş yönü (birim)
      solids: [],
      props: [],
      doors: [],
      pickups: [],
      lamps: [],
      windows: [],
      signs: [],
    };
    this.zone = 'default';
  }

  /** Sonraki parçaların ait olduğu bölge (bölge = tek seferde çizilen/elenen grup). */
  in(zone) {
    this.zone = zone;
    return this;
  }

  area(id, name, storey, ambience, x0, z0, x1, z1, y1 = storey * 4 + 4) {
    const box = { x0, y0: storey * 4, z0, x1, y1, z1 };
    this.level.zones.push({ id, name, storey, ambience, box });
    return this.in(id);
  }

  portal(a, b, box, door = null) {
    this.level.portals.push({ a, b, box, door });
    return this;
  }

  opening(a, b, axis, at, from, to, bottom, top, door = null) {
    return this.portal(a, b, axis === 'x'
      ? { x0: from, x1: to, y0: bottom, y1: top, z0: at - WALL_HALF, z1: at + WALL_HALF }
      : { z0: from, z1: to, y0: bottom, y1: top, x0: at - WALL_HALF, x1: at + WALL_HALF }, door);
  }

  item(id, kind, x, y, z, yaw = 0) {
    this.level.itemSpots.push({ id, zone: this.zone, kinds: [kind], x, y, z, yaw });
    return this;
  }

  station(type, x, y, z, width, height, depth) {
    const box = {
      x0: x - width / 2, x1: x + width / 2, y0: y - height / 2, y1: y + height / 2,
      z0: z - depth / 2, z1: z + depth / 2,
    };
    this.level.stations.push({ id: type, type, zone: this.zone, x, y, z, box });
    return this;
  }

  solid(material, x0, y0, z0, x1, y1, z1, options = {}) {
    this.level.solids.push({
      zone: this.zone, material, x0, y0, z0, x1, y1, z1,
      collide: options.collide !== false,
      render: options.render !== false,
      tint: options.tint ?? 1,
    });
    return this;
  }

  /** Görünmeyen engel. */
  barrier(x0, y0, z0, x1, y1, z1) {
    return this.solid('none', x0, y0, z0, x1, y1, z1, { render: false });
  }

  slab(material, x0, z0, x1, z1, top, thickness = 0.3, options) {
    return this.solid(material, x0, top - thickness, z0, x1, top, z1, options);
  }

  /** X ekseni boyunca duvar; boşluklar { from, to, bottom, top }. */
  wallX(material, { z, x0, x1, y0, y1, openings = [] }) {
    this.#wall(openings, x0 - WALL_HALF, x1 + WALL_HALF, y0, y1, (a, b, lo, hi) =>
      this.solid(material, a, lo, z - WALL_HALF, b, hi, z + WALL_HALF));
    return this;
  }

  /** Z ekseni boyunca duvar. Uçları X duvarlarına dayanır, içlerine girmez. */
  wallZ(material, { x, z0, z1, y0, y1, openings = [] }) {
    this.#wall(openings, z0 + WALL_HALF, z1 - WALL_HALF, y0, y1, (a, b, lo, hi) =>
      this.solid(material, x - WALL_HALF, lo, a, x + WALL_HALF, hi, b));
    return this;
  }

  // İki oda ayrı ayrı elenebildiği için ortak duvarın her yüzü kendi odasına ait.
  face(material, axis, at, inward, start, end, y0, y1, openings) {
    const lo = Math.min(at, at + inward * WALL_HALF);
    const hi = Math.max(at, at + inward * WALL_HALF);
    this.#wall(openings, start, end, y0, y1, (a, b, bottom, top) => {
      if (axis === 'x') this.solid(material, a, bottom, lo, b, top, hi);
      else this.solid(material, lo, bottom, a, hi, top, b);
    });
    return this;
  }

  #wall(openings, start, end, y0, y1, emit) {
    let cursor = start;
    for (const o of [...openings].sort((a, b) => a.from - b.from)) {
      if (o.from > cursor) emit(cursor, o.from, y0, y1);
      if (o.bottom > y0) emit(o.from, o.to, y0, o.bottom);
      if (o.top < y1) emit(o.from, o.to, o.top, y1);
      cursor = o.to;
    }
    if (cursor < end) emit(cursor, end, y0, y1);
  }

  /** Boşluğun çevresine kasa. axis: duvarın uzandığı eksen, at: duvarın öbür eksendeki yeri. */
  #frame(material, axis, at, from, to, bottom, top, withSill, threshold = false) {
    const put = (a, b, lo, hi) => (axis === 'x'
      ? this.solid(material, a, lo, at - FRAME_DEPTH, b, hi, at + FRAME_DEPTH, { collide: false })
      : this.solid(material, at - FRAME_DEPTH, lo, a, at + FRAME_DEPTH, hi, b, { collide: false }));
    put(from, from + FRAME, bottom, top);
    put(to - FRAME, to, bottom, top);
    put(from + FRAME, to - FRAME, top - FRAME, top);
    if (withSill) put(from + FRAME, to - FRAME, bottom, bottom + FRAME);
    // Kapı kapalıyken komşu odanın zemini çizilmez; eşik o şeridi kapatır.
    if (threshold) put(from + FRAME, to - FRAME, bottom - 0.05, bottom + 0.005);
  }

  /**
   * Kapı. hinge: menteşenin duvar eksenindeki yeri, dir: kanadın uzandığı yön,
   * swing: açıldığı taraf (duvara dik eksende +1/-1).
   */
  door({ id, axis, at, hinge, dir, swing, width = 1, height = 2.2, y = 0,
    lock = null, locked = LOCKS[lock] ?? null, frame = true, to }) {
    const from = Math.min(hinge, hinge + dir * width);
    if (to) this.opening(this.zone, to, axis, at, from, from + width, y, y + height, id);
    if (frame) {
      this.#frame('wood', axis, at, from, from + width, y, y + height, false, Boolean(to));
      // Karşı bölge de aynı pervazı taşır: kapı kapalıyken bu bölge hiç çizilmez.
      if (to) {
        const { zone } = this;
        this.zone = to;
        this.#frame('wood', axis, at, from, from + width, y, y + height, false, true);
        this.zone = zone;
      }
    }
    const inset = frame ? FRAME : 0.004;
    this.level.doors.push({
      id, zone: this.zone, axis, at, dir, swing, y, lock, locked,
      hinge: hinge + dir * inset,
      width: width - inset * 2,
      height: height - inset,
      thickness: 0.05,
    });
    return this;
  }

  /** Demir parmaklıklı pencere. Boşluğu duvarda ayrıca açılmış olmalı. */
  window({ axis, at, from, to, bottom, top, inward, columns = 3, rows = 4 }) {
    const glass = 0.012;
    const bar = 0.022;
    this.#frame('wood', axis, at, from, to, bottom, top, true);
    const put = (a, b, lo, hi, half) => (axis === 'x'
      ? this.solid('metal', a, lo, at - half, b, hi, at + half, { collide: false, tint: 0.35 })
      : this.solid('metal', at - half, lo, a, at + half, hi, b, { collide: false, tint: 0.35 }));
    for (let i = 1; i < columns; i++) {
      const c = from + ((to - from) * i) / columns;
      put(c - bar, c + bar, bottom, top, bar);
    }
    for (let i = 1; i < rows; i++) {
      const c = bottom + ((top - bottom) * i) / rows;
      put(from, to, c - bar, c + bar, bar * 0.9);
    }
    if (axis === 'x') this.barrier(from, bottom, at - 0.05, to, top, at + 0.05);
    else this.barrier(at - 0.05, bottom, from, at + 0.05, top, to);
    this.level.windows.push({ zone: this.zone, axis, at: at - inward * (bar + glass), from, to, bottom, top, inward });
    return this;
  }

  /** Eşya. turn: çeyrek dönüş sayısı (0-3). */
  prop(type, x, y, z, turn = 0, options = {}) {
    if (!(type in PROP_BOXES)) throw new Error(`Bilinmeyen eşya: ${type}`);
    this.level.props.push({ type, zone: this.zone, x, y, z, turn, seed: this.level.props.length + 1, ...options });
    return this;
  }

  lamp(lamp) {
    this.level.lamps.push({ zone: this.zone, intensity: 1, range: 9, fixture: null, ...lamp });
    return this;
  }

  pickup(id, type, x, y, z) {
    this.level.pickups.push({ id, type, x, y, z, zone: this.zone });
    return this;
  }

  /** Tabela. facing: '+x' | '-x' | '+z' | '-z' (yüzün baktığı yön). */
  sign(text, { x, y, z, facing, width = 0.9, height = 0.24, style = 'enamel' }) {
    this.level.signs.push({ text, x, y, z, facing, width, height, style, zone: this.zone });
    return this;
  }

  build() {
    const { solids, zones, spawn, spawns } = this.level;
    // Sınırlar binanındır: ayın gölgesi ve yol ızgarası açık bahçeye yayılmaz.
    const outside = new Set(zones.filter((zone) => zone.outdoors).map((zone) => zone.id));
    const boxes = [...solids.filter((solid) => !outside.has(solid.zone)), ...zones.filter((zone) => !zone.outdoors).map((zone) => zone.box)];
    const bounds = {};
    for (const axis of ['x', 'y', 'z']) {
      bounds[axis + '0'] = Math.min(...boxes.map((box) => box[axis + '0']));
      bounds[axis + '1'] = Math.max(...boxes.map((box) => box[axis + '1']));
    }
    this.level.bounds = bounds;
    if (!spawns.length) spawns.push(spawn);
    return this.level;
  }
}

/** Haritadaki bütün sabit çarpışma kutuları. */
export function levelColliders(level, { props = true } = {}) {
  const boxes = level.solids
    .filter((s) => s.collide)
    .map(({ x0, y0, z0, x1, y1, z1, material, zone }) => ({ x0, y0, z0, x1, y1, z1, material, zone }));
  if (!props) return boxes;
  for (const prop of level.props) {
    for (const local of PROP_BOXES[prop.type]) boxes.push(placeBox(local, prop));
  }
  return boxes;
}

/** Yerel [x0,y0,z0,x1,y1,z1] kutusunu eşyanın yerine ve çeyrek dönüşüne taşır. */
function placeBox([x0, y0, z0, x1, y1, z1], { x, y, z, turn, type, zone }) {
  // three.js ile aynı yön: +Y çevresinde 90° dönüşte (x, z) -> (z, -x)
  const spin = (px, pz) => {
    for (let i = 0; i < turn; i++) [px, pz] = [pz, -px];
    return [px, pz];
  };
  const [ax, az] = spin(x0, z0);
  const [bx, bz] = spin(x1, z1);
  return {
    x0: x + Math.min(ax, bx), y0: y + y0, z0: z + Math.min(az, bz),
    x1: x + Math.max(ax, bx), y1: y + y1, z1: z + Math.max(az, bz),
    material: type, zone,
  };
}
