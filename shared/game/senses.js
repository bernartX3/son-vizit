import { PLAYER } from '../constants.js';

const EYE = 1.76;
const CONE = Math.cos(55 * Math.PI / 180);
const BEAM = Math.cos(20 * Math.PI / 180);
// Sesin geçebildiği pay. Bağırış, ayak sesinin aksine duvarın ve katın ardından da seçilir.
const CARRY = { step: { storey: 0.45, door: 0.62, wall: 0.35 }, speech: { storey: 0.6, door: 0.85, wall: 0.7 } };
const BETRAYED = 8; // s: saklanırken konuşanın yeri bu kadar akılda kalır

export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

export function active(player) {
  return player?.status === 'ok' || player?.status === 'hurt';
}

function ray(world, from, height, to, endHeight) {
  const dx = to.x - from.x;
  const dy = to.y + endHeight - from.y - height;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (!length) return null;
  return world.raycast(from.x, from.y + height, from.z, dx / length, dy / length, dz / length, length).box;
}

export function withinReach(world, from, to, range) {
  return Math.abs(from.y - to.y) <= 0.5 && distance(from, to) <= range
    && !ray(world, from, 1.2, to, to.crouched ? 0.6 : 1);
}

function illuminated(player, from, eye) {
  const pitch = player.pitch ?? 0;
  const dy = from.y + EYE - player.y - eye;
  const dx = player.x - from.x;
  const dz = player.z - from.z;
  const dot = (dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)) * Math.cos(pitch)
    + dy * Math.sin(pitch);
  return dot >= BEAM * Math.hypot(dx, dy, dz);
}

// Saniyede dolan farkındalık. Fenerin ışığı gövdenin göründüğü bir
// aralıktan geçmeyebilir, bu yüzden doğrudan ışık için göz ışını şart.
export function sight(world, from, player, power) {
  if (!active(player) || player.hidden != null) return 0;
  const range = (player.flashlightOn ? 16 : power ? 13 : 7) * (player.crouched ? 0.55 : 1);
  const d = distance(from, player);
  if (d > range) return 0;
  const dx = from.x - player.x;
  const dz = from.z - player.z;
  if (dx * Math.sin(from.yaw) + dz * Math.cos(from.yaw) < CONE * Math.hypot(dx, dz)) return 0;

  const eye = player.eye ?? (player.crouched ? PLAYER.crouchEye : PLAYER.standEye);
  const head = !ray(world, from, EYE, player, eye);
  const torso = !ray(world, from, EYE, player, eye * 0.6);
  if (!head && !torso) return 0;
  if (head && player.flashlightOn && illuminated(player, from, eye)) return Infinity;
  return 1 / (0.12 + 0.11 * d);
}

export function listen(world, from, noise, random) {
  const urgent = noise.kind === 'generator' || noise.kind === 'chain';
  const carry = CARRY[noise.kind] ?? CARRY.step;
  const d = distance(from, noise);
  let range = noise.radius;
  if (Math.abs(from.y - noise.y) > 2) range *= carry.storey;
  if (!urgent && d > range) return null;
  const obstacle = ray(world, from, 1.4, noise, 1);
  if (obstacle) range *= obstacle.door != null ? carry.door : carry.wall;
  if (!urgent && d > range) return null;

  const angle = random() * 2 * Math.PI;
  const error = Math.min(urgent ? 0.75 : 3, d * 0.14) * Math.sqrt(random());
  return {
    x: noise.x + error * Math.sin(angle), y: noise.y, z: noise.z + error * Math.cos(angle),
    kind: noise.kind, playerId: noise.playerId, urgent, strength: range / (1 + d),
  };
}

export class Senses {
  constructor(world, spots) {
    this.world = world;
    this.spots = new Map(spots.map((spot) => [spot.id, spot]));
    this.memory = new Map();
    this.uses = new Map();
  }

  observe(dt, from, view, director) {
    const noticed = [];
    let witness = null;
    for (const id of this.memory.keys()) {
      if (!view.players.some((p) => p.id === id)) this.memory.delete(id);
    }
    for (const p of view.players) {
      const attention = director ? director.attention(p.id) : 0;
      let m = this.memory.get(p.id);
      if (!m) {
        m = { exposure: 0, visible: false, hidden: null, betrayed: 0 };
        this.memory.set(p.id, m);
      }
      const spot = this.spots.get(p.hidden);
      // Yalnız giriş anı ipucudur. İçeride geçirilen süre kullanım sayılmaz.
      if (p.hidden !== m.hidden && spot && active(p)) {
        this.uses.set(p.hidden, (this.uses.get(p.hidden) ?? 0) + 1);
        m.witnessed = attention && m.visible && distance(m, spot.enter) <= 1.5;
        if (m.witnessed) witness = spot;
      }
      if (!spot || !active(p) || !attention) m.witnessed = false;
      m.betrayed = spot && active(p) && attention ? Math.max(0, m.betrayed - dt) : 0;
      m.hidden = p.hidden;
      const rate = attention ? sight(this.world, from, p, view.power) : 0;
      m.visible = rate > 0;
      if (m.visible) {
        m.x = p.x;
        m.y = p.y;
        m.z = p.z;
        m.exposure = Math.min(1, m.exposure + dt * rate * attention);
        if (m.exposure === 1) noticed.push(p);
      } else {
        m.exposure = attention && !spot && active(p) ? Math.max(0, m.exposure - dt * 1.6) : 0;
      }
    }
    return { noticed, witness };
  }

  /** Saklanan oyuncu konuştu: hangi yerde olduğu anlaşıldı. */
  betray(id) {
    const m = this.memory.get(id);
    const spot = this.spots.get(m?.hidden);
    if (spot) m.betrayed = BETRAYED;
    return spot;
  }

  searchPoints(center, random) {
    const points = [];
    for (const spot of this.spots.values()) {
      if (Math.abs(spot.enter.y - center.y) < 1 && distance(spot.enter, center) <= 4) {
        points.push({ ...spot.enter, spot });
      }
    }
    points.sort((a, b) => distance(a, center) - distance(b, center));
    const count = 2 + Math.floor(random() * 3);
    const start = random() * 2 * Math.PI;
    for (let i = 0; i < count; i++) {
      const angle = start + 2 * Math.PI * i / count;
      const r = 1.5 + random() * 2;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      // Duvarın öteki yüzündeki rastgele nokta uzun bir dolambaca dönüşmesin.
      const hit = this.world.raycast(center.x, center.y + 1, center.z, dx, 0, dz, r);
      const reach = hit.box ? Math.max(0, hit.distance - 0.35) : r;
      points.push({ x: center.x + reach * dx, y: center.y, z: center.z + reach * dz });
    }
    return points;
  }

  inspect(spot, players, random, solo) {
    const occupant = players.find((p) => p.hidden === spot.id && active(p));
    if (!occupant) return null;
    const m = this.memory.get(occupant.id);
    const repeat = (this.uses.get(spot.id) ?? 1) - 1;
    const chance = Math.min(0.8, 0.1 + 0.18 * repeat) * (solo ? 0.75 : 1);
    const found = m.witnessed || m.betrayed > 0 || random() < chance;
    m.witnessed = false;
    m.betrayed = 0;
    return found ? occupant : null;
  }
}
