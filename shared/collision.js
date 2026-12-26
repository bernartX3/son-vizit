// Özel çarpışma: dikey silindir (oyuncu) ile eksen hizalı kutular (bina).
// Bina dik açılı olduğu için genel amaçlı bir fizik motoruna gerek yok; bu kod
// hem tarayıcıda hem Node'da aynı sonucu verir.

const EPS = 1e-4;
const SKIN = 0.004; // dikey sorgularda duvara sürtünen yarıçap payı

export class CollisionWorld {
  /** @param {{x0,y0,z0,x1,y1,z1}[]} boxes */
  constructor(boxes = [], cellSize = 4) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.stamp = 0;
    this.scratch = [];
    for (const box of boxes) this.add(box);
  }

  add(box) {
    const entry = { ...box, enabled: box.enabled !== false, stamp: 0 };
    const s = this.cellSize;
    for (let cx = Math.floor(entry.x0 / s); cx <= Math.floor(entry.x1 / s); cx++) {
      for (let cz = Math.floor(entry.z0 / s); cz <= Math.floor(entry.z1 / s); cz++) {
        const key = cellKey(cx, cz);
        let list = this.cells.get(key);
        if (!list) this.cells.set(key, (list = []));
        list.push(entry);
      }
    }
    return entry;
  }

  /** Verilen dikdörtgene değen hücrelerdeki açık kutular (kopyasız). */
  query(x0, z0, x1, z1, out) {
    out.length = 0;
    const s = this.cellSize;
    const stamp = ++this.stamp;
    const cx1 = Math.floor(x1 / s);
    const cz1 = Math.floor(z1 / s);
    for (let cx = Math.floor(x0 / s); cx <= cx1; cx++) {
      for (let cz = Math.floor(z0 / s); cz <= cz1; cz++) {
        const list = this.cells.get(cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const box = list[i];
          if (box.stamp === stamp || !box.enabled) continue;
          box.stamp = stamp;
          out.push(box);
        }
      }
    }
    return out;
  }

  /**
   * Işın ile ilk kesişme. Yön birim vektör olmalı.
   * @returns {{distance:number, box:object|null}}
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDistance, ignore = null) {
    const ex = ox + dx * maxDistance;
    const ez = oz + dz * maxDistance;
    const boxes = this.query(
      Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez), this.scratch,
    );
    let distance = maxDistance;
    let hit = null;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box === ignore) continue;
      const t = rayBox(ox, oy, oz, dx, dy, dz, box, distance);
      if (t < distance) {
        distance = t;
        hit = box;
      }
    }
    return { distance, box: hit };
  }
}

function cellKey(cx, cz) {
  return (cx + 2048) * 4096 + (cz + 2048);
}

/** Işın-kutu kesişme uzaklığı; kesişmiyorsa Infinity. Kutunun içinden başlarsa 0. */
export function rayBox(ox, oy, oz, dx, dy, dz, box, maxDistance = Infinity) {
  let near = 0;
  let far = maxDistance;

  if (Math.abs(dx) < 1e-9) {
    if (ox < box.x0 || ox > box.x1) return Infinity;
  } else {
    const a = (box.x0 - ox) / dx;
    const b = (box.x1 - ox) / dx;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < box.y0 || oy > box.y1) return Infinity;
  } else {
    const a = (box.y0 - oy) / dy;
    const b = (box.y1 - oy) / dy;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz < box.z0 || oz > box.z1) return Infinity;
  } else {
    const a = (box.z0 - oz) / dz;
    const b = (box.z1 - oz) / dz;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

const nearby = [];

function circleTouches(box, x, z, radius) {
  const dx = x - Math.min(Math.max(x, box.x0), box.x1);
  const dz = z - Math.min(Math.max(z, box.z0), box.z1);
  return dx * dx + dz * dz < radius * radius;
}

/** Silindir bu konumda bir şeye gömülüyor mu? (tabana değen kutular sayılmaz) */
export function isBlocked(world, x, y, z, radius, height) {
  world.query(x - radius, z - radius, x + radius, z + radius, nearby);
  for (let i = 0; i < nearby.length; i++) {
    const box = nearby[i];
    if (box.y1 <= y + EPS || box.y0 >= y + height - EPS) continue;
    if (circleTouches(box, x, z, radius - SKIN)) return true;
  }
  return false;
}

/** [minY, maxY] aralığındaki en yüksek zemin; yoksa null. */
export function findGround(world, x, z, radius, minY, maxY) {
  world.query(x - radius, z - radius, x + radius, z + radius, nearby);
  let best = null;
  for (let i = 0; i < nearby.length; i++) {
    const box = nearby[i];
    if (box.y1 > maxY + EPS || box.y1 < minY - EPS) continue;
    if (best !== null && box.y1 <= best) continue;
    if (circleTouches(box, x, z, radius - SKIN)) best = box.y1;
  }
  return best;
}

/** Silindiri yan yüzeylerden dışarı iter ve duvara giren hızı siler. */
function pushOut(world, body, radius, height, step) {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    world.query(body.x - radius, body.z - radius, body.x + radius, body.z + radius, nearby);
    for (let i = 0; i < nearby.length; i++) {
      const box = nearby[i];
      if (box.y1 <= body.y + step + EPS || box.y0 >= body.y + height - EPS) continue;

      let nx = body.x - Math.min(Math.max(body.x, box.x0), box.x1);
      let nz = body.z - Math.min(Math.max(body.z, box.z0), box.z1);
      const d2 = nx * nx + nz * nz;
      if (d2 >= radius * radius - 1e-9) continue;

      let depth;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        nx /= d;
        nz /= d;
        depth = radius - d;
      } else {
        // Merkez kutunun içinde: en yakın yüze doğru çık.
        const left = body.x - box.x0;
        const right = box.x1 - body.x;
        const back = body.z - box.z0;
        const front = box.z1 - body.z;
        const least = Math.min(left, right, back, front);
        nx = least === left ? -1 : least === right ? 1 : 0;
        nz = nx !== 0 ? 0 : least === back ? -1 : 1;
        depth = least + radius;
      }
      body.x += nx * depth;
      body.z += nz * depth;
      const into = body.vx * nx + body.vz * nz;
      if (into < 0) {
        body.vx -= into * nx;
        body.vz -= into * nz;
      }
      moved = true;
    }
    if (!moved) return true;
  }
  return false;
}

/**
 * Gövdeyi bir adım ilerletir: yatay kayma, basamak çıkma/inme, düşme.
 * body: { x, y, z, vx, vy, vz, grounded }
 * @returns {number} yere çarpma hızı (inmediyse 0)
 */
export function moveBody(world, body, dt, radius, height, { stepHeight, airStep, gravity }) {
  const travel = Math.hypot(body.vx, body.vz) * dt;
  const slices = Math.max(1, Math.ceil(travel / (radius * 0.5)));
  const h = dt / slices;

  for (let i = 0; i < slices; i++) {
    const px = body.x;
    const pz = body.z;
    body.x += body.vx * h;
    body.z += body.vz * h;

    const settled = pushOut(world, body, radius, height, body.grounded ? stepHeight : airStep);
    if (!settled && isBlocked(world, body.x, body.y + stepHeight, body.z, radius, height - stepHeight)) {
      body.x = px;
      body.z = pz;
      break;
    }
    if (!body.grounded) continue;

    const ground = findGround(world, body.x, body.z, radius, body.y - stepHeight, body.y + stepHeight);
    if (ground === null) {
      body.grounded = false;
      body.vy = 0;
    } else if (ground > body.y + EPS && isBlocked(world, body.x, ground, body.z, radius, height)) {
      // Basamağın üstünde baş mesafesi yok.
      body.x = px;
      body.z = pz;
      body.vx = 0;
      body.vz = 0;
      break;
    } else {
      body.y = ground;
    }
  }

  if (body.grounded) {
    body.vy = 0;
    return 0;
  }

  body.vy -= gravity * dt;
  const nextY = body.y + body.vy * dt;
  const ground = findGround(world, body.x, body.z, radius, nextY, body.y + airStep);
  if (ground === null) {
    body.y = nextY;
    return 0;
  }
  const impact = -body.vy;
  body.y = ground;
  body.vy = 0;
  body.grounded = true;
  return impact;
}
