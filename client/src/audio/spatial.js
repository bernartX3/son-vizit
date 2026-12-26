import { rayBox } from '../../../shared/collision.js';

const REFERENCE = 2.4;
const ROLLOFF = 0.56;
const RAY_INTERVAL = 0.125;

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// Öncelik hesabı da PannerNode'un koridordaki yavaş sönümünü kullanır.
export function distanceGain(metres) {
  return REFERENCE / (REFERENCE + ROLLOFF * Math.max(0, metres - REFERENCE));
}

function obstacle(world, a, b, d) {
  const x = (b.x - a.x) / d;
  const y = (b.y - a.y) / d;
  const z = (b.z - a.z) / d;
  if (!world.query) return world.raycast(a.x, a.y, a.z, x, y, z, d - 0.06).box;
  // CollisionWorld.raycast her ışında bir sonuç nesnesi ayırır.
  const boxes = world.query(Math.min(a.x, b.x), Math.min(a.z, b.z),
    Math.max(a.x, b.x), Math.max(a.z, b.z), world.scratch);
  let hit = null, limit = d - 0.06;
  for (let i = 0; i < boxes.length; i++) {
    const t = rayBox(a.x, a.y, a.z, x, y, z, boxes[i], limit);
    if (t < limit) {
      hit = boxes[i];
      limit = t;
    }
  }
  return hit;
}

export function obstruction(listener, point, collision, result = {}) {
  const d = distance(listener, point);
  const dy = point.y - listener.y;
  const hit = d > 0.09 && collision && obstacle(collision, listener, point, d);
  // Ayak ve kulak aynı katta da farklı yüksekliklerdedir.
  const floor = Math.min(1, Math.max(0, (Math.abs(dy) - 1.92) / 0.9));
  result.gain = (hit ? hit.door != null ? 0.33 : 0.42 : 1) * (1 - 0.47 * floor);
  result.frequency = (hit ? hit.door != null ? 790 : 1190 : 18000) / (1 + floor * (hit ? 1.3 : 6));
  return result;
}

function move(node, point, now, initial) {
  if (initial) {
    node.positionX.setValueAtTime(point.x, now);
    node.positionY.setValueAtTime(point.y, now);
    node.positionZ.setValueAtTime(point.z, now);
  } else {
    node.positionX.setTargetAtTime(point.x, now, 0.014);
    node.positionY.setTargetAtTime(point.y, now, 0.014);
    node.positionZ.setTargetAtTime(point.z, now, 0.014);
  }
}

export function listen(ctx, point) {
  const { yaw = 0, pitch = 0 } = point;
  const listener = ctx.listener;
  const now = ctx.currentTime;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  move(listener, point, now, false);
  listener.forwardX.setTargetAtTime(-sy * cp, now, 0.014);
  listener.forwardY.setTargetAtTime(sp, now, 0.014);
  listener.forwardZ.setTargetAtTime(-cy * cp, now, 0.014);
  listener.upX.setTargetAtTime(sy * sp, now, 0.014);
  listener.upY.setTargetAtTime(cp, now, 0.014);
  listener.upZ.setTargetAtTime(cy * sp, now, 0.014);
}

export class Spatial {
  constructor(ctx, destination, point, carry, slot = 0) {
    this.occlusion = {};
    this.point = { x: point.x, y: point.y, z: point.z };
    this.input = ctx.createPanner();
    this.input.panningModel = 'HRTF';
    this.input.distanceModel = 'inverse';
    this.input.refDistance = REFERENCE;
    this.input.rolloffFactor = carry ? 0.29 : ROLLOFF;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = -3;
    this.level = ctx.createGain();
    this.input.connect(this.filter);
    this.filter.connect(this.level);
    this.level.connect(destination);
    this.nextRay = 0;
    // Aynı karede başlayan kaynakların sonraki ışınları sekiz kareye dağılsın.
    this.offset = (slot % 8) / 64;
    move(this.input, point, ctx.currentTime, true);
  }

  move(point, now) {
    if (this.point.x === point.x && this.point.y === point.y && this.point.z === point.z) return;
    this.point.x = point.x;
    this.point.y = point.y;
    this.point.z = point.z;
    move(this.input, point, now, false);
  }

  measure(listener, collision) {
    return obstruction(listener, this.point, collision, this.occlusion);
  }

  update(listener, collision, now) {
    if (!listener || now < this.nextRay) return;
    const { gain, frequency } = this.measure(listener, collision);
    if (this.nextRay === 0) {
      this.filter.frequency.setValueAtTime(frequency, now);
      this.level.gain.setValueAtTime(gain, now);
    } else {
      this.filter.frequency.setTargetAtTime(frequency, now, 0.064);
      this.level.gain.setTargetAtTime(gain, now, 0.064);
    }
    this.nextRay = now + RAY_INTERVAL + this.offset;
    this.offset = 0;
  }

  disconnect() {
    this.input.disconnect();
    this.filter.disconnect();
    this.level.disconnect();
  }
}
