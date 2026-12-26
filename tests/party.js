// Açılış ve dönüş testlerinin ortak oyuncuları: gerçek girdi paketleriyle oynarlar.

import assert from 'node:assert/strict';

import { Session } from '../client/src/net/Session.js';
import { Room, ROOM_DT } from '../shared/game/room.js';
import { buildHospital } from '../shared/level/hastane.js';
import { NavGrid } from '../shared/nav.js';
import { BUTTON } from '../shared/player.js';

export const level = buildHospital();
export const nav = new NavGrid(level);
export const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** Gerçek girdi paketleriyle oynayan oyuncular. */
export class Party {
  constructor(count, { intro = true } = {}) {
    this.events = [];
    this.room = new Room({ level, nav, random: seeded(7), emit: (to, type, data) => this.events.push([type, data, to]) });
    this.ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    this.room.start(this.ids.map((id, color) => ({ id, name: id, color })), { intro });
    this.seq = Object.fromEntries(this.ids.map((id) => [id, 1]));
    this.seconds = 0;
  }

  get intro() { return this.room.intro; }

  body(id) { return this.room.players.get(id).body; }

  /** play(id) -> { moveX, moveZ, yaw, pitch, buttons } */
  tick(play = () => ({})) {
    for (const id of this.ids) {
      if (!this.room.players.has(id) || this.room.players.get(id).away) continue;
      const { moveX = 0, moveZ = 0, yaw = this.body(id).yaw, pitch = 0, buttons = 0 } = play(id) ?? {};
      const row = [moveX, moveZ, yaw, pitch, buttons];
      this.room.input(id, { s: this.seq[id], i: [row, row, row] });
      this.seq[id] += 3;
    }
    this.room.tick();
    this.seconds += ROOM_DT;
  }

  until(done, play, limit = 120) {
    const end = this.seconds + limit;
    while (!done()) {
      assert.ok(this.seconds < end, `${limit} sn içinde olmadı: ${JSON.stringify(this.intro?.snapshot())} ${this.room.bodies.map(({ x, y, z }) => [x, y, z].map((v) => v.toFixed(2))).join(' | ')}`);
      this.tick(play);
    }
  }

  vote(...ids) {
    this.tick((id) => (ids.includes(id) ? { buttons: BUTTON.SKIP } : {}));
    this.tick();
  }

  toChapter(name) {
    const order = { ev: 1, kilit: 2 };
    for (let i = 0; i < order[name]; i++) this.vote(...this.ids);
    assert.equal(this.intro.chapter, name);
  }
}

/** Hedefe doğru yürüyen, yanına varınca kullanan oyuncu. */
export function walker(party, points, use) {
  const at = Object.fromEntries(party.ids.map((id) => [id, 0]));
  const beat = {};
  return (id) => {
    const body = party.body(id);
    const path = points(id);
    const goal = () => path[Math.min(at[id], path.length - 1)];
    if (at[id] < path.length - 1 && Math.hypot(goal()[0] - body.x, goal()[1] - body.z) < 0.35) at[id] += 1;
    const [x, z, y] = goal();
    const distance = Math.hypot(x - body.x, z - body.z);
    const yaw = Math.atan2(-(x - body.x), -(z - body.z));
    const pitch = y === undefined ? 0 : Math.atan2(y - body.y - body.eye, Math.max(distance, 0.2));
    const using = use(id, at[id]);
    beat[id] = (beat[id] ?? 0) + 1;
    return { moveZ: distance > (using ? 0.75 : 0.2) ? 1 : 0, yaw, pitch, buttons: using && beat[id] % 4 < 2 ? BUTTON.INTERACT : 0 };
  };
}

/** İki istemci, tek oda; her yön `delay` saniye gecikir, anlık görüntülerin bir kısmı kaybolur. */
export function remote(count, delay, loss = 0, { intro = true } = {}) {
  const random = seeded(23); // odanın
  const weather = seeded(41); // ağın: oda bir çekiş fazla yapınca kayıplar kaymasın
  const wire = [];
  const links = {};
  let now = 0;
  const later = (run) => wire.push({ at: now + delay, run });
  const room = new Room({
    level, nav, random,
    emit: (to, type, data) => {
      const text = JSON.stringify(data);
      later(() => { for (const id of to ? [to] : Object.keys(links)) links[id].onGame(type, JSON.parse(text)); });
    },
  });
  const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  room.start(ids.map((id, color) => ({ id, name: id, color })), { intro });
  const sessions = ids.map((id) => {
    links[id] = { send: (packet) => { const text = JSON.stringify(packet); later(() => room.input(id, JSON.parse(text))); }, update() {}, close() {} };
    return new Session({ level, link: links[id], match: JSON.parse(JSON.stringify({ you: id, state: room.fullState() })), solo: false });
  });
  let wait = 0;
  const frame = (dt, inputs) => {
    now += dt;
    wait += dt;
    while (wire.length > 0 && wire[0].at <= now) wire.shift().run();
    if (wait >= ROOM_DT) {
      wait -= ROOM_DT;
      room.tick();
      ids.forEach((id) => {
        if (weather() < loss) return;
        const text = JSON.stringify(room.snapshotFor(id));
        later(() => links[id].onSnapshot(JSON.parse(text)));
      });
    }
    sessions.forEach((session, i) => {
      session.tick({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0, ...inputs?.(session, i) });
      session.update(dt);
    });
  };
  return { room, sessions, frame, cut: () => { wire.length = 0; } };
}
