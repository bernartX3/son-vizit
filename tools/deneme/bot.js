// Haritayı bilmeyen bir oyuncu gibi oynayan bot: yerleri tek tek arar, yalnız
// gördüğünü bilir, yaratıktan kaçıp saklanır. Amaç, maçın gerçekten
// bitirilebildiğini ve ne kadar sürdüğünü insan denemeden önce ölçmek.

import { SLOTS } from '../../shared/game/objectives.js';
import { ROOM_DT } from '../../shared/game/room.js';
import { BUTTON, STATUS } from '../../shared/player.js';
import { findTarget } from '../../shared/world.js';

const SIGHT = 6; // fenerle küçük eşyayı fark etme mesafesi
const LOOK_SECONDS = 1.6; // bir masayı, dolabı gözden geçirme
const TALK = { seconds: [1.5, 4], pause: [5, 14], level: [0.1, 0.62] }; // sesli sohbetteki bir oyuncu: arada sesi yükselir
const HUMAN_PAUSE = 0.12; // köşelerde durup dinleyen insanın yavaşlığı

const memory = new WeakMap(); // durma noktaları haritaya bağlıdır, maçtan maça değişmez

const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 2.5, a.z - b.z);

/** Takımın ortak bilgisi: oyuncular konuşuyor sayılır. */
export class Team {
  /** @param {'sus'|'temkinli'|'geveze'} talk temkinli: yaratık yakınken ve saklanırken susar */
  constructor(room, nav, random, talk = 'sus') {
    this.talk = talk;
    this.room = room;
    this.nav = nav;
    this.random = random;
    this.searched = new Set();
    this.seen = new Set();
    if (!memory.has(nav)) memory.set(nav, new Map());
    this.stands = memory.get(nav);
    this.log = [];
    // Masa üstleri de yürünebilir düğümdür ama kopuktur: yalnız ana bölge sayılır.
    const { x, y, z } = room.level.spawn ?? room.level.spawns[0];
    this.region = nav.region[nav.nearest(x, y, z)];
    this.bots = [...room.players.keys()].map((id) => new Bot(this, id));
  }

  doorCost = (id) => {
    const door = this.room.world.doors.get(id);
    if (door.open) return 0;
    if (!this.room.objectives.isLocked(door)) return 1;
    return this.room.objectives.keys.has(door.def.lock) ? 1 : Infinity;
  };

  path(from, to) {
    const path = this.nav.findPath(from, to, this.doorCost);
    if (!path) return null;
    // Izgara açık kanatları bilmez: kanadın içinden geçen adım ucundan dolaşır.
    const out = [];
    let last = from;
    const leaves = [...this.room.world.doors.values()].filter((door) => door.open);
    path.forEach((node, i) => {
      if (!node.door && i < path.length - 1 && leaves.some(({ openBox }) => touches(openBox, node))) return; // kanadın içinde durulmaz
      for (const { def, open } of leaves) {
        if (!open || Math.abs(def.y - node.y) > 0.5 || !crossesLeaf(def, last, node)) continue;
        const along = def.hinge + def.dir * def.thickness / 2;
        const across = def.at + def.swing * (def.width + 0.5);
        out.push(def.axis === 'x' ? { x: along, y: node.y, z: across, door: null } : { x: across, y: node.y, z: along, door: null });
      }
      out.push(node);
      last = node;
    });
    return out;
  }

  /** Hedefin çevresinde ayakta durulabilen noktalar, yakından uzağa. */
  around(target, reach) {
    const { nav } = this;
    const options = [];
    for (let n = 0; n < nav.count; n++) {
      if (nav.region[n] !== this.region || nav.door[n] >= 0) continue;
      const p = { x: nav.x[n], y: nav.y[n], z: nav.z[n] };
      const d = Math.hypot(p.x - target.x, p.z - target.z);
      if (d < reach && d > 0.25 && target.y - p.y < 2.3 && target.y - p.y > -0.5) options.push([d, p]);
    }
    return options.sort((a, b) => a[0] - b[0]);
  }

  /** Bir yeri arayan oyuncunun durduğu nokta. */
  lookout(spot) {
    const key = `spot:${spot.id}`;
    if (!this.stands.has(key)) this.stands.set(key, this.around(spot, 3)[0]?.[1] ?? null);
    return this.stands.get(key);
  }

  /** Hedefe elin yettiği ve önünün açık olduğu durma noktası. */
  stand(kind, id, target) {
    const key = `${kind}:${id}`;
    if (this.stands.has(key)) return this.stands.get(key);
    const { world } = this.room;
    const options = this.around(target, 1.7);
    let found = null;
    for (const crouched of [false, true]) {
      for (const [, p] of options) {
        const body = { ...p, eye: crouched ? 0.86 : 1.62, ...aim({ ...p, eye: crouched ? 0.86 : 1.62 }, target) };
        const hit = findTarget(world, body, []);
        if (hit?.kind !== kind || hit.id !== id) continue;
        found = { ...p, crouched };
        break;
      }
      if (found) break;
    }
    this.stands.set(key, found);
    return found;
  }

  tick() {
    for (const bot of this.bots) bot.tick();
  }
}

function touches(box, { x, y, z }) {
  const r = 0.27;
  return Math.abs(box.y0 - y) < 0.5 && x > box.x0 - r && x < box.x1 + r && z > box.z0 - r && z < box.z1 + r;
}

/** Adım, açık kanadın çizgisini (gövde payıyla) kesiyor mu? */
function crossesLeaf({ axis, at, hinge, dir, swing, width, thickness }, a, b) {
  const [along, across] = axis === 'x' ? ['x', 'z'] : ['z', 'x'];
  const line = hinge + dir * thickness / 2;
  const da = a[along] - line;
  const db = b[along] - line;
  if (da * db > 0 && Math.min(Math.abs(da), Math.abs(db)) > 0.05) return false;
  const t = Math.abs(da - db) < 1e-6 ? 0 : da / (da - db);
  const reach = (a[across] + (b[across] - a[across]) * t - at) * swing;
  return reach > 0.05 && reach < width + 0.32;
}

function aim(body, target) {
  const dx = target.x - body.x;
  const dz = target.z - body.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(target.y - (body.y + body.eye), Math.hypot(dx, dz)) };
}

const centre = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 });

/** Bahçe: gezinme ızgarasının dışında, açık alanda düz çizgiler. Havuzun doğusundan dolaşılır. */
const PORCH = { x: 0, y: 0, z: 1.2 };
const YARD_RUN = [[0, 3.4], [5, 15], [5, 28], [0, 40], [0, 47]];
const ROUND_CAR = [[-0.8, 48.6], [-1.5, 51.2]]; // soldaki koltuklar için burnun önünden

class Bot {
  constructor(team, id) {
    this.team = team;
    this.room = team.room;
    this.id = id;
    this.seq = 0;
    this.job = null;
    this.think = team.random() * 0.4;
    this.wait = 0;
    this.press = 0;
    this.stuck = 0;
    this.hideTime = 0;
    this.stats = { hides: 0, strikes: 0, chased: 0 };
  }

  get p() {
    return this.room.players.get(this.id);
  }

  get body() {
    return this.p.body;
  }

  tick() {
    const { body, room } = this;
    this.out = { move: 0, yaw: body.yaw, pitch: body.pitch, buttons: body.battery > 0 ? BUTTON.FLASHLIGHT : 0 };
    if (body.battery <= 0 && body.spares > 0) this.out.buttons |= BUTTON.RELOAD;
    if (body.status === STATUS.OK || body.status === STATUS.HURT) this.#act();
    this.#chat();
    const { move, yaw, pitch, buttons } = this.out;
    this.seq += 3;
    room.input(this.id, { s: this.seq - 2, i: [0, 1, 2].map(() => [0, move, yaw, pitch, buttons]) });
  }

  #chat() {
    const { team, room, body } = this;
    if (team.talk === 'sus') return;
    const between = ([a, b]) => a + (b - a) * team.random();
    this.talk = (this.talk ?? -between(TALK.pause)) + ROOM_DT;
    if (this.talk < 0) return;
    this.sentence ??= between(TALK.seconds);
    if (this.talk > this.sentence) {
      this.talk = -between(TALK.pause);
      this.sentence = null;
      return;
    }
    const e = room.entity.snapshot();
    if (team.talk === 'temkinli' && (body.hidden || (e.mode !== 'dormant' && dist(e, body) < 12))) return;
    room.speak(this.id, between(TALK.level));
  }

  /** Kapıdan arabaya koşar, kendi koltuğuna biner. */
  #escape() {
    const { body, out, room, team } = this;
    if (body.hidden) return;
    const index = team.bots.indexOf(this);
    const seat = room.level.hideSpots.filter((s) => s.type === 'koltuk')[index];
    this.yard ??= [...YARD_RUN, ...(index % 2 ? [] : ROUND_CAR), [seat.enter.x, seat.enter.z]];
    const next = this.yard[0];
    if (!next) {
      Object.assign(out, aim(body, { ...centre(seat.box), y: 1.3 }));
      this.#tap();
      return;
    }
    Object.assign(out, aim(body, { x: next[0], y: body.y + 1.4, z: next[1] }), { move: 1 });
    out.buttons |= BUTTON.SPRINT;
    if (Math.hypot(next[0] - body.x, next[1] - body.z) < 0.4) this.yard.shift();
  }

  #act() {
    const { body, room } = this;
    if (this.yard || (this.job?.type === 'run' && this.job.path.length === 0)) {
      this.#escape();
      return;
    }
    if ((body.pills > 0) && (body.status === STATUS.HURT || body.sanity < 0.4) && !this.pilled) this.out.buttons |= BUTTON.PILL;
    this.pilled = (this.out.buttons & BUTTON.PILL) !== 0;
    this.#look();

    const e = room.entity.snapshot();
    const awake = e.mode !== 'dormant';
    const near = awake ? dist(e, body) : Infinity;
    const visible = near < 14 && this.#clear(e);
    const chased = (e.mode === 'hunt' || e.mode === 'attack') && e.targetId === this.id;
    if (chased) this.stats.chased += ROOM_DT;

    if (body.hidden) {
      this.hideTime += ROOM_DT;
      const safe = !chased && (near > 11 || (near > 7 && !visible));
      this.calm = safe ? (this.calm ?? 0) + ROOM_DT : 0;
      if (this.calm > 2.5 || this.hideTime > 70) {
        this.#tap();
        this.job = null;
        this.calm = 0;
        this.hideTime = 0;
      }
      return;
    }
    const danger = chased || (visible && near < 11) || (awake && near < 5.5 && Math.abs(e.y - body.y) < 1.5);
    if (danger && this.job?.type !== 'flee') this.#flee(e);
    if (this.job?.type === 'flee' && !danger && !visible && (this.job.age += ROOM_DT) > 14) this.job = null;

    this.think -= ROOM_DT;
    if (!this.job && this.think <= 0) {
      this.think = 0.5;
      this.job = this.#plan();
    }
    if (this.job) this.#follow(chased);
  }

  #clear(target) {
    const { body } = this;
    const from = { x: body.x, y: body.y + body.eye, z: body.z };
    const dx = target.x - from.x;
    const dy = target.y + 1.2 - from.y;
    const dz = target.z - from.z;
    const d = Math.hypot(dx, dy, dz);
    return d < 0.3 || !(this.room.world.collision.raycast(from.x, from.y, from.z, dx / d, dy / d, dz / d, d - 0.3).box);
  }

  /** Yakındaki görünür eşyaları takımın bilgisine ekler. */
  #look() {
    const { body, team, room } = this;
    this.glance = (this.glance ?? 0) - ROOM_DT;
    if (this.glance > 0) return;
    this.glance = 0.4;
    for (const [id, item] of room.world.items) {
      if (item.taken || team.seen.has(id)) continue;
      const d = item.def;
      if (dist(d, body) < SIGHT && this.#clear({ x: d.x, y: d.y - 1.1, z: d.z })) team.seen.add(id);
    }
  }

  #plan() {
    const { body, team, room } = this;
    const goals = room.objectives;
    const down = room.bodies.find((b) => b.status === STATUS.DOWN && !team.bots.some((o) => o !== this && o.job?.friend === b.id));
    if (down) {
      const path = team.path(body, down);
      if (path) return { type: 'hold', friend: down.id, kind: 'friend', id: down.id, stand: down, target: { x: down.x, y: down.y + 0.3, z: down.z }, path };
    }
    if (goals.chainCut) {
      return this.#go({ type: 'run', stand: PORCH });
    }
    const station = (type) => {
      const def = room.level.stations.find((s) => s.type === type);
      const target = centre(def.box);
      return this.#go({ type: 'hold', kind: 'station', id: def.id, stand: team.stand('station', def.id, target), target });
    };
    const next = {
      3: goals.isFull('fusebox') ? 'generator' : 'fusebox', 5: goals.isFull('pano') ? 'kasa' : 'pano', 7: 'kunye', 8: 'chain',
    }[goals.stage];
    if (next) return station(next);
    const wanted = [];
    for (const id of team.seen) {
      const item = room.world.items.get(id);
      if (item.taken || team.bots.some((o) => o !== this && o.job?.id === id)) continue;
      const { kind } = item.def;
      if (kind === 'battery' && body.spares >= 3) continue;
      if (kind === 'pills' && body.pills >= 2) continue;
      const slot = { fuse: 'fusebox', film: 'pano', tag: 'kunye' }[kind];
      if (slot && goals.found(slot) >= SLOTS[slot].needed) continue;
      wanted.push([dist(item.def, body), item]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [, { def }] of wanted) {
      const job = this.#go({ type: 'take', kind: 'item', id: def.id, stand: team.stand('item', def.id, def), target: def });
      if (job) return job;
    }
    return this.#explore();
  }

  #explore() {
    const { body, team, room } = this;
    const { level } = room;
    const { stage } = room.objectives;
    // Görev metni katı söylüyor; oyuncu önce orada arar.
    const asked = {
      1: ({ storey }) => storey === 0, 2: ({ storey }) => storey === 0 || storey === 1,
      4: ({ box }) => box.x0 >= 8 && box.y0 < 8, 6: ({ box, storey }) => storey >= 2 || box.x1 <= -8,
    }[stage];
    const zones = new Map(level.zones.map((z) => [z.id, z]));
    const score = (spot) => {
      const claimed = team.bots.some((o) => o !== this && o.job?.zone === spot.zone);
      return dist(spot, body) + (asked && !asked(zones.get(spot.zone)) ? 60 : 0) + (claimed ? 25 : 0) + team.random() * 4;
    };
    const spots = level.itemSpots.filter((s) => !team.searched.has(s.id)).map((s) => [score(s), s]).sort((a, b) => a[0] - b[0]);
    for (const [, spot] of spots) {
      const job = this.#go({ type: 'search', spot, zone: spot.zone, stand: team.lookout(spot), target: spot });
      if (job) return job;
    }
    // Aranacak yer kalmadı: kaçırdıklarını yeniden ara.
    if (spots.length === 0) team.searched.clear();
    return null;
  }

  #go(job) {
    if (!job.stand) return null;
    job.path = this.team.path(this.body, job.stand);
    return job.path ? job : null;
  }

  #flee(e) {
    const { room, body, team } = this;
    const options = [];
    for (const [id, spot] of room.world.hideSpots) {
      if (spot.user !== null) continue;
      const { enter } = spot.def;
      const mine = dist(enter, body);
      if (mine > 32) continue;
      options.push([mine - 0.8 * Math.min(18, dist(enter, e)) + (mine < 7 ? 6 : 0), id, spot]);
    }
    options.sort((a, b) => a[0] - b[0]);
    for (const [, id, spot] of options.slice(0, 6)) {
      const target = centre(spot.box);
      const path = team.path(body, spot.def.enter);
      if (!path) continue;
      const toward = path.slice(0, 6).some((n) => dist(n, e) < 2);
      if (toward) continue;
      this.stats.hides += 1;
      this.job = { type: 'flee', age: 0, kind: 'hide', id, stand: spot.def.enter, target, path };
      return;
    }
    this.job = null;
  }

  #tap() {
    this.press = this.press ? 0 : 1;
    if (this.press) this.out.buttons |= BUTTON.INTERACT;
  }

  #follow(chased) {
    const { body, job, room, out } = this;
    const node = job.path[0];
    if (node) {
      const door = node.door && room.world.doors.get(node.door);
      const dx = node.x - body.x;
      const dz = node.z - body.z;
      const d = Math.hypot(dx, dz);
      if (door && !door.open && d < 1.3) {
        const c = centre(door.closedBox);
        Object.assign(out, aim(body, { x: c.x, y: body.y + 1.1, z: c.z }));
        this.#tap();
        if ((this.stuck += ROOM_DT) > 6) this.#giveUp();
        return;
      }
      if (d < 0.22) {
        job.path.shift();
        this.stuck = 0;
        return;
      }
      if (this.#isStuck()) return this.#giveUp();
      Object.assign(out, aim(body, { x: node.x, y: body.y + 1.4, z: node.z }));
      out.move = 1;
      const panic = job.type === 'flee';
      if (panic || (chased && body.stamina > 0.1)) out.buttons |= BUTTON.SPRINT;
      else if (this.team.random() < HUMAN_PAUSE) out.move = 0;
      return;
    }
    this.stuck = 0;
    this.#arrive();
  }

  /** İki saniyede bir adım bile ilerlemediyse takılmıştır. */
  #isStuck() {
    const { x, y, z } = this.body;
    if (!this.mark || dist(this.mark, this.body) > 0.4) {
      this.mark = { x, y, z };
      this.stuck = 0;
    }
    this.stuck += ROOM_DT;
    return this.stuck > 2.5;
  }

  #giveUp() {
    this.stuck = 0;
    this.team.log.push(`takıldı ${this.job.type} ${this.job.id ?? this.job.spot?.id ?? ''} @${this.body.x.toFixed(1)},${this.body.y.toFixed(1)},${this.body.z.toFixed(1)}`);
    if (this.job.spot) this.team.searched.add(this.job.spot.id);
    this.job = null;
  }

  #arrive() {
    const { job, body, out, team, room } = this;
    job.time = (job.time ?? 0) + ROOM_DT;
    if (job.type === 'walk') {
      if (job.time > 1) this.job = null;
      return;
    }
    if (job.stand.crouched) out.buttons |= BUTTON.CROUCH;
    Object.assign(out, aim(body, job.target));
    if (job.type === 'search') {
      if (job.time < LOOK_SECONDS) return;
      team.searched.add(job.spot.id);
      this.job = null;
      return;
    }
    if (job.time < 0.35) return;
    if (job.type === 'hold') {
      out.buttons |= job.time > 0.5 && !(room.world.stations.get(job.id)?.def.type in SLOTS) ? BUTTON.INTERACT : 0;
      const goals = room.objectives;
      const type = room.world.stations.get(job.id)?.def.type;
      if (type in SLOTS) this.#tap();
      const done = type in SLOTS ? goals[SLOTS[type].pocket] === 0 || goals.isFull(type)
        : { generator: goals.power, kasa: goals.keys.has('key:bati'), chain: goals.chainCut }[type]
        ?? room.players.get(job.friend)?.body.status !== STATUS.DOWN;
      if (done || job.time > 20) this.job = null;
      return;
    }
    this.#tap();
    if (job.type === 'take' && (room.world.items.get(job.id).taken || job.time > 4)) {
      if (!room.world.items.get(job.id).taken) {
        team.log.push(`alınamadı ${job.id}`);
        team.seen.delete(job.id);
      }
      this.job = null;
    }
    if (job.type === 'flee' && job.time > 1.5) this.job = null;
  }
}
