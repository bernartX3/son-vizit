// Çok katlı yürünebilirlik ızgarası ve A* yol bulma. Çarpışma dünyasından
// otomatik çıkar; haritaya elle yol noktası koymak gerekmez.
//
// Kapılar engel sayılmaz: içinden geçtikleri düğümler kapı kimliğiyle
// işaretlenir, geçilip geçilemeyeceğine arama sırasında karar verilir.

import { PLAYER } from './constants.js';
import { CollisionWorld, isBlocked } from './collision.js';
import { levelColliders } from './level/builder.js';

const CELL = 0.25;
const STEP = PLAYER.stepHeight;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class NavGrid {
  /**
   * @param {object} level harita verisi
   * @param {{radius?:number, height?:number}} body yol bulacak gövde
   */
  constructor(level, { radius = 0.3, height = 2 } = {}) {
    this.collision = new CollisionWorld(levelColliders(level));
    this.doorIds = level.doors.map((d) => d.id);
    this.x = [];
    this.y = [];
    this.z = [];
    this.columns = new Map(); // hücre -> o sütundaki düğümler

    this.#collectNodes(level, radius, height);
    this.count = this.x.length;
    this.#link(radius, height);
    this.#tagDoors(level);
    this.#labelRegions();

    this.cost = new Float32Array(this.count);
    this.from = new Int32Array(this.count);
    this.visit = new Int32Array(this.count);
    this.closed = new Int32Array(this.count);
    this.search = 0;
    this.heap = new Heap();
  }

  #collectNodes(level, radius, height) {
    const outside = new Set(level.zones.filter((zone) => zone.outdoors).map((zone) => zone.id));
    const boxes = levelColliders(level).filter((box) => !outside.has(box.zone)); // yaratık bahçeye çıkmaz
    const seen = new Set();
    for (const box of boxes) {
      const y = box.y1;
      for (let i = Math.ceil(box.x0 / CELL); i <= Math.floor(box.x1 / CELL); i++) {
        for (let k = Math.ceil(box.z0 / CELL); k <= Math.floor(box.z1 / CELL); k++) {
          const id = `${i},${k},${Math.round(y * 100)}`;
          if (seen.has(id)) continue;
          seen.add(id);
          const x = i * CELL;
          const z = k * CELL;
          // Basamak payı kadar alçak çıkıntılar engel değildir.
          if (isBlocked(this.collision, x, y + STEP, z, radius, height - STEP)) continue;
          const key = columnKey(i, k);
          let column = this.columns.get(key);
          if (!column) this.columns.set(key, (column = []));
          // Aynı yerde basamak payı içinde daha yüksek zemin varsa yalnız o kalır.
          const near = column.find((n) => Math.abs(this.y[n] - y) <= STEP);
          if (near !== undefined) {
            this.y[near] = Math.max(this.y[near], y);
            continue;
          }
          column.push(this.x.length);
          this.x.push(x);
          this.y.push(y);
          this.z.push(z);
        }
      }
    }
  }

  #link(radius, height) {
    this.links = new Int32Array(this.count * 8).fill(-1);
    this.weight = new Float32Array(this.count);
    for (let n = 0; n < this.count; n++) {
      const i = Math.round(this.x[n] / CELL);
      const k = Math.round(this.z[n] / CELL);
      let open = 0;
      for (let d = 0; d < 8; d++) {
        const [di, dk] = NEIGHBOURS[d];
        const m = this.#nodeAt(i + di, k + dk, this.y[n]);
        if (m < 0) continue;
        if (d > 3) {
          // Köşe kesme: iki yan hücre de açık olmalı.
          if (this.#nodeAt(i + di, k, this.y[n]) < 0 || this.#nodeAt(i, k + dk, this.y[n]) < 0) continue;
        }
        const mid = Math.max(this.y[n], this.y[m]);
        if (isBlocked(this.collision, (this.x[n] + this.x[m]) / 2, mid + STEP, (this.z[n] + this.z[m]) / 2, radius - 0.02, height - STEP)) continue;
        this.links[n * 8 + d] = m;
        open++;
      }
      this.weight[n] = 1 + (8 - open) * 0.09; // duvara sürtünmek yerine ortadan yürü
    }
  }

  #nodeAt(i, k, y) {
    const column = this.columns.get(columnKey(i, k));
    if (!column) return -1;
    for (const n of column) if (Math.abs(this.y[n] - y) <= STEP + 0.01) return n;
    return -1;
  }

  #tagDoors(level) {
    this.door = new Int16Array(this.count).fill(-1);
    level.doors.forEach((d, index) => {
      const a0 = Math.min(d.hinge, d.hinge + d.dir * d.width) - 0.1;
      const a1 = a0 + d.width + 0.2;
      for (let n = 0; n < this.count; n++) {
        const along = d.axis === 'x' ? this.x[n] : this.z[n];
        const across = d.axis === 'x' ? this.z[n] : this.x[n];
        if (along >= a0 && along <= a1 && Math.abs(across - d.at) <= 0.26 && Math.abs(this.y[n] - d.y) < 0.5) this.door[n] = index;
      }
    });
  }

  /** Bütün kapılar açık sayılınca birbirine bağlı parçalar. */
  #labelRegions() {
    this.region = new Int32Array(this.count).fill(-1);
    let label = 0;
    const stack = [];
    for (let s = 0; s < this.count; s++) {
      if (this.region[s] >= 0) continue;
      this.region[s] = label;
      stack.push(s);
      while (stack.length > 0) {
        const n = stack.pop();
        for (let d = 0; d < 8; d++) {
          const m = this.links[n * 8 + d];
          if (m >= 0 && this.region[m] < 0) {
            this.region[m] = label;
            stack.push(m);
          }
        }
      }
      label++;
    }
  }

  /** Noktaya en yakın düğüm; yoksa -1. */
  nearest(x, y, z, reach = 1.5) {
    const ci = Math.round(x / CELL);
    const ck = Math.round(z / CELL);
    const rings = Math.ceil(reach / CELL);
    let best = -1;
    let bestDistance = reach * reach;
    for (let r = 0; r <= rings; r++) {
      if (best >= 0 && ((r - 1) * CELL) ** 2 > bestDistance) break;
      for (let di = -r; di <= r; di++) {
        for (let dk = -r; dk <= r; dk++) {
          if (Math.max(Math.abs(di), Math.abs(dk)) !== r) continue;
          const column = this.columns.get(columnKey(ci + di, ck + dk));
          if (!column) continue;
          for (const n of column) {
            const dy = this.y[n] - y;
            if (Math.abs(dy) > 1) continue;
            const distance = (this.x[n] - x) ** 2 + (this.z[n] - z) ** 2 + dy * dy;
            if (distance < bestDistance) {
              bestDistance = distance;
              best = n;
            }
          }
        }
      }
    }
    return best;
  }

  /**
   * @param {{x,y,z}} from
   * @param {{x,y,z}} to
   * @param {(doorId:string)=>number} doorCost geçiş bedeli (metre); Infinity ise geçilemez
   * @returns {{x:number,y:number,z:number,door:string|null}[]|null} köşeleri sadeleştirilmiş yol
   */
  findPath(from, to, doorCost = () => 0) {
    const start = this.nearest(from.x, from.y, from.z);
    const goal = this.nearest(to.x, to.y, to.z);
    if (start < 0 || goal < 0 || this.region[start] !== this.region[goal]) return null;

    const stamp = ++this.search;
    const { heap, links, cost } = this;
    const doorPrice = this.doorIds.map(() => -1);
    heap.clear();
    cost[start] = 0;
    this.from[start] = -1;
    this.visit[start] = stamp;
    heap.push(start, this.#estimate(start, goal));

    while (heap.size > 0) {
      const n = heap.pop();
      if (this.closed[n] === stamp) continue;
      this.closed[n] = stamp;
      if (n === goal) return this.#trace(goal);
      for (let d = 0; d < 8; d++) {
        const m = links[n * 8 + d];
        if (m < 0 || this.closed[m] === stamp) continue;
        let step = (d < 4 ? CELL : CELL * Math.SQRT2) * this.weight[m] + Math.abs(this.y[m] - this.y[n]) * 0.5;
        const door = this.door[m];
        if (door >= 0 && this.door[n] !== door) {
          if (doorPrice[door] < 0) doorPrice[door] = doorCost(this.doorIds[door]);
          if (doorPrice[door] === Infinity) continue;
          step += doorPrice[door];
        }
        const total = cost[n] + step;
        if (this.visit[m] === stamp && total >= cost[m]) continue;
        this.visit[m] = stamp;
        cost[m] = total;
        this.from[m] = n;
        heap.push(m, total + this.#estimate(m, goal));
      }
    }
    return null;
  }

  #estimate(n, goal) {
    return Math.hypot(this.x[n] - this.x[goal], this.y[n] - this.y[goal], this.z[n] - this.z[goal]);
  }

  #trace(goal) {
    const nodes = [];
    for (let n = goal; n >= 0; n = this.from[n]) nodes.push(n);
    nodes.reverse();
    // Aynı doğrultudaki ara düğümler atılır; kapı ve yükseklik değişimleri kalır.
    const path = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const a = nodes[i - 1];
      const b = nodes[i + 1];
      const keep = a === undefined || b === undefined
        || this.door[n] !== this.door[a]
        || Math.abs((this.x[n] - this.x[a]) - (this.x[b] - this.x[n])) > 1e-6
        || Math.abs((this.z[n] - this.z[a]) - (this.z[b] - this.z[n])) > 1e-6
        || Math.abs((this.y[n] - this.y[a]) - (this.y[b] - this.y[n])) > 1e-6;
      if (keep) path.push({ x: this.x[n], y: this.y[n], z: this.z[n], door: this.door[n] >= 0 ? this.doorIds[this.door[n]] : null });
    }
    return path;
  }

  /** İki nokta (kapılar açılabildiğinde) birbirine bağlı mı? */
  connected(a, b) {
    const m = this.nearest(a.x, a.y, a.z);
    const n = this.nearest(b.x, b.y, b.z);
    return m >= 0 && n >= 0 && this.region[m] === this.region[n];
  }
}

function columnKey(i, k) {
  return (i + 2048) * 4096 + (k + 2048);
}

class Heap {
  constructor() {
    this.items = [];
    this.keys = [];
  }

  get size() {
    return this.items.length;
  }

  clear() {
    this.items.length = 0;
    this.keys.length = 0;
  }

  push(item, key) {
    const { items, keys } = this;
    let i = items.length;
    items.push(item);
    keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      items[i] = items[p];
      keys[i] = keys[p];
      i = p;
    }
    items[i] = item;
    keys[i] = key;
  }

  pop() {
    const { items, keys } = this;
    const top = items[0];
    const item = items.pop();
    const key = keys.pop();
    const n = items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        items[i] = items[c];
        keys[i] = keys[c];
        i = c;
      }
      items[i] = item;
      keys[i] = key;
    }
    return top;
  }
}
