import { rayBox } from '../../../../shared/collision.js';

const nearby = [];

export function clearSight(collision, from, x, y, z) {
  const dx = x - from.x;
  const dy = y - from.y;
  const dz = z - from.z;
  collision.query(Math.min(from.x, x), Math.min(from.z, z), Math.max(from.x, x), Math.max(from.z, z), nearby);
  for (let i = 0; i < nearby.length; i++) {
    if (rayBox(from.x, from.y, from.z, dx, dy, dz, nearby[i], 1) < 1) return false;
  }
  return true;
}
