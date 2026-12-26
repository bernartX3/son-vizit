// Dünyanın değişen durumu (kapılar, eşyalar) ve "neye bakıyorum" sorusu.
// Kuralları Room uygular; istemci aynı sorguyu yalnız ipucu göstermek için kullanır.

import { CollisionWorld, rayBox } from './collision.js';
import { INTERACT_RANGE, PLAYER } from './constants.js';
import { levelColliders } from './level/builder.js';
import { bodyHeight, STATUS } from './player.js';

const ITEM_REACH = 0.16; // küçük eşyayı nişan almayı kolaylaştıran pay

export function createWorld(level) {
  const collision = new CollisionWorld(levelColliders(level));
  const doors = new Map();
  for (const def of level.doors) {
    const closedBox = doorBox(def, false);
    const openBox = doorBox(def, true);
    doors.set(def.id, {
      def,
      open: false,
      locked: Boolean(def.lock ?? def.locked),
      closedBox,
      openBox,
      collider: collision.add({ ...closedBox, material: 'wood', door: def.id }),
      leaf: collision.add({ ...openBox, material: 'wood', door: def.id, enabled: false }),
    });
  }
  const world = { level, collision, doors, items: new Map(), hideSpots: new Map(), stations: new Map() };
  for (const spot of level.hideSpots ?? []) world.hideSpots.set(spot.id, { def: spot, box: hideBox(spot), user: null });
  for (const station of level.stations ?? []) world.stations.set(station.id, { def: station, box: station.box });
  for (const def of level.pickups) addItem(world, { ...def, kind: def.type });
  return world;
}

/** @param {{id:string, kind:string, x:number, y:number, z:number}} def */
export function addItem(world, def) {
  const r = ITEM_REACH;
  world.items.set(def.id, {
    def,
    taken: false,
    box: { x0: def.x - r, y0: def.y - r, z0: def.z - r, x1: def.x + r, y1: def.y + r, z1: def.z + r },
  });
}

/** Kanadın kapladığı kutu. Açıkken duvara dik durur. */
function doorBox({ axis, at, hinge, dir, swing, width, height, thickness, y }, open) {
  const half = thickness / 2;
  const alongEnd = hinge + dir * (open ? thickness : width);
  const a0 = Math.min(hinge, alongEnd);
  const a1 = Math.max(hinge, alongEnd);
  const b0 = open ? Math.min(at, at + swing * width) : at - half;
  const b1 = open ? Math.max(at, at + swing * width) : at + half;
  return axis === 'x'
    ? { x0: a0, x1: a1, z0: b0, z1: b1, y0: y, y1: y + height }
    : { z0: a0, z1: a1, x0: b0, x1: b1, y0: y, y1: y + height };
}

function hideBox({ type, inside, box }) {
  if (box) return box;
  const r = type === 'dolap' ? 0.4 : 0.65;
  const top = type === 'dolap' || type === 'perde' ? 1.9 : 0.75;
  return { x0: inside.x - r, x1: inside.x + r, y0: inside.y, y1: inside.y + top, z0: inside.z - r, z1: inside.z + r };
}

/**
 * Oyuncunun baktığı, elinin yettiği ve önü açık en yakın şey; yoksa null.
 * @param {Iterable<object>} others yerdeki arkadaşı kaldırabilmek için diğer oyuncular
 * @returns {{kind:'door'|'item'|'hide'|'station'|'friend', id:string, entity:object}|null}
 */
export function findTarget(world, player, others = []) {
  const ox = player.x;
  const oy = player.y + player.eye;
  const oz = player.z;
  const cp = Math.cos(player.pitch);
  const dx = -Math.sin(player.yaw) * cp;
  const dy = Math.sin(player.pitch);
  const dz = -Math.cos(player.yaw) * cp;

  let best = null;
  let bestDistance = INTERACT_RANGE;
  const consider = (kind, id, entity, box) => {
    const t = rayBox(ox, oy, oz, dx, dy, dz, box, bestDistance);
    if (t >= bestDistance) return;
    best = { kind, id, entity, box };
    bestDistance = t;
  };
  for (const [id, station] of world.stations) consider('station', id, station, station.box);
  for (const [id, spot] of world.hideSpots) if (spot.user === null) consider('hide', id, spot, spot.box);
  for (const [id, door] of world.doors) consider('door', id, door, door.open ? door.openBox : door.closedBox);
  for (const [id, item] of world.items) if (!item.taken) consider('item', id, item, item.box);
  for (const other of others) {
    if (other === player || other.status !== STATUS.DOWN) continue;
    consider('friend', other.id, other, {
      x0: other.x - 0.55, x1: other.x + 0.55, y0: other.y, y1: other.y + 0.7, z0: other.z - 0.55, z1: other.z + 0.55,
    });
  }
  if (!best) return null;

  const wall = world.collision.raycast(ox, oy, oz, dx, dy, dz, bestDistance);
  if (wall.distance < bestDistance - 0.02 && !belongsTo(wall.box, best)) return null;
  return best;
}

/** Işını kesen kutu hedefin kendi gövdesi mi? (kapının kanadı, dolabın sacı, panonun kasası) */
function belongsTo(box, target) {
  if (target.kind === 'door') return box.door === target.id;
  if (target.kind !== 'hide' && target.kind !== 'station') return false;
  if (box.door || box.material === 'wall') return false;
  const t = target.box;
  return box.x0 < t.x1 && box.x1 > t.x0 && box.y0 < t.y1 && box.y1 > t.y0 && box.z0 < t.z1 && box.z1 > t.z0;
}

/** @returns {boolean} kapı istenen duruma geçti mi (biri eşikte duruyorsa kapanmaz) */
export function setDoor(world, id, open, bodies = []) {
  const door = world.doors.get(id);
  if (!door || door.open === open) return false;
  if (!open && bodies.some((body) => overlapsBody(door.closedBox, body))) return false;
  door.open = open;
  door.collider.enabled = !open;
  door.leaf.enabled = false;
  settleDoor(door, bodies);
  return true;
}

/** Açılan kanat, süpürdüğü yerde kimse kalmayınca katılaşır; böylece kimse içinde sıkışmaz. */
export function settleDoors(world, bodies) {
  for (const door of world.doors.values()) {
    if (door.open && !door.leaf.enabled) settleDoor(door, bodies);
  }
}

function settleDoor(door, bodies) {
  door.leaf.enabled = door.open && !bodies.some((body) => overlapsBody(door.openBox, body));
}

function overlapsBody(box, body) {
  if (body.hidden || box.y1 <= body.y || box.y0 >= body.y + bodyHeight(body)) return false;
  const dx = body.x - Math.min(Math.max(body.x, box.x0), box.x1);
  const dz = body.z - Math.min(Math.max(body.z, box.z0), box.z1);
  const reach = PLAYER.radius + 0.02;
  return dx * dx + dz * dz < reach * reach;
}
