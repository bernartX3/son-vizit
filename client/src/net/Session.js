// Süren maçın istemcideki kopyası. Kendi oyuncusunu beklemeden oynatır, sunucunun
// sözü gelince düzeltir; başkalarını ve yaratığı biraz geçmişten, akıcı gösterir.
// DOM ve Three.js bilmez: testler Node'da çalıştırır.

import { TICK_DT } from '../../../shared/constants.js';
import { OWN_FIELDS } from '../../../shared/game/room.js';
import { carPose, createCar } from '../../../shared/intro/car.js';
import { ARRIVAL_D } from '../../../shared/intro/script.js';
import { createPlayer, STATUS, stepPlayer } from '../../../shared/player.js';
import { addItem, createWorld, findTarget, setDoor, settleDoors } from '../../../shared/world.js';
import { IntroCopy, sitIn } from './IntroCopy.js';

export const INTERP_DELAY = 0.1; // sn: iki anlık görüntü payı
const STRIDE = 0.78;
const TICKS_PER_PACKET = 2;
const MAX_PENDING = 180;
/** Hastanenin kapısında bekleyen arabanın duruşu. */
export const PARKED = Object.freeze({ ...carPose(createCar(ARRIVAL_D)), speed: 0, steer: 0 });
const SNAP_DISTANCE = 2; // bundan uzağa sıçrayan (saklanan, taşınan) kaydırılmaz

export class Session {
  /**
   * @param {object} options
   * @param {object} options.level
   * @param {object} options.link { send(packet), update(dt), close(), onGame, onSnapshot, onMatch }
   * @param {{you:string, state:object}} options.match
   */
  constructor({ level, link, match, solo }) {
    this.level = level;
    this.link = link;
    this.solo = solo;
    this.onCorrection = () => {};
    this.events = [];
    link.onGame = (type, data) => this.#apply(type, data);
    link.onSnapshot = (snap) => this.#receive(snap);
    link.onMatch = (next) => this.resync(next);
    this.resync(match);
  }

  /** Maçın tam durumunu baştan kurar: başlangıçta ve bağlantı geri gelince. */
  resync({ you, state }) {
    this.you = you;
    this.world = createWorld(this.level);
    this.goals = state.goals;
    this.intro = state.intro ? new IntroCopy(you, state.intro) : null;
    this.players = new Map(state.players.map((p) => [p.id, { ...p, away: false, pose: null }]));
    for (const id of state.doors) setDoor(this.world, id, true);
    for (const item of state.items) addItem(this.world, item);
    for (const { id, hidden } of state.players) if (hidden) this.world.hideSpots.get(hidden).user = id;
    this.player = Object.assign(createPlayer(this.players.get(you)), { id: you, sanity: 1, pills: 0 });
    this.entity = { x: 0, y: -100, z: 0, yaw: 0, mode: 'dormant', speed: 0, targetId: null };
    this.hold = null;
    this.bleed = 0;
    this.seq = 0;
    this.pending = [];
    this.outbox = [];
    this.buffer = [];
    this.clock = state.time;
    this.ended = null;
    this.events.push(['sync', {}]);
  }

  /** Oyuncunun bulunduğu dünya: açılışta orman evi ve bahçe, sonra hastane. */
  get place() {
    return this.intro?.outdoors ? this.intro.world : this.world;
  }

  /** Kaçış arabasında, ötekilerin binmesini bekliyor. */
  get aboard() {
    return seatOf(this.player.hidden) >= 0;
  }

  get others() {
    return [...this.players.values()].filter((p) => p.id !== this.you);
  }

  /** Bakılan şey. Saklanırken yalnız çıkılabilir. */
  target() {
    if (this.player.status !== STATUS.OK && this.player.status !== STATUS.HURT) return null;
    if (this.intro) return this.intro.walking ? findTarget(this.intro.world, this.player) : null;
    if (this.player.hidden) return { kind: 'leave', id: this.player.hidden };
    return findTarget(this.world, this.player, this.others.filter((p) => p.pose).map((p) => ({ ...p.pose, id: p.id, status: p.status })));
  }

  // ---------- Kendi oyuncusu ----------

  /** Bir simülasyon adımı (60 Hz). */
  tick(input) {
    // Sunucuya giden sayı ile tahminde kullanılan sayı birebir aynı olmalı.
    const row = [input.moveX, input.moveZ, round4(input.yaw), round4(input.pitch), input.buttons];
    this.seq += 1;
    this.pending.push({ seq: this.seq, row });
    if (this.pending.length > MAX_PENDING) this.pending.shift();
    this.outbox.push(row);
    const before = Math.floor(this.player.stride / STRIDE);
    this.#step(row);
    this.intro?.drive(row);
    if (Math.floor(this.player.stride / STRIDE) !== before) this.events.push(['step', { id: this.you, pose: this.player }]);
    if (this.player.impact > 3) this.events.push(['land', { id: this.you, pose: this.player, speed: this.player.impact }]);
    if (this.outbox.length >= TICKS_PER_PACKET) {
      this.link.send({ s: this.seq - this.outbox.length + 1, i: this.outbox });
      this.outbox = [];
    }
  }

  #step(row) {
    if (this.intro) {
      this.intro.step(this.player, row);
      return;
    }
    const [moveX, moveZ, yaw, pitch, buttons] = row;
    stepPlayer(this.player, { moveX, moveZ, yaw, pitch, buttons }, TICK_DT, this.world.collision);
  }

  /** Açılışın bölümü değişince oyuncu ışınlanır, dünya değişir. */
  #followIntro(state) {
    if (!this.intro && !state) return false;
    const before = this.intro?.chapter;
    if (!this.intro) this.#leaveHospital(state);
    else if (state) this.intro.receive(state);
    else this.intro = null;
    const chapter = state?.c ?? null;
    if (chapter === before) return false;
    this.events.push(['chapter', { chapter }]);
    return true;
  }

  /** Araba kalktı: yolculuk başlar, içeride kalanlar artık görünmez. */
  #leaveHospital(state) {
    this.intro = new IntroCopy(this.you, state);
    this.hold = null;
    for (const p of this.players.values()) {
      p.hidden = null;
      p.status = state.l.includes(p.id) ? STATUS.DEAD : STATUS.OK;
    }
  }

  #reconcile(snap, moved) {
    const { player } = this;
    const { x, y, z, yaw, pitch, hidden } = player;
    OWN_FIELDS.forEach((key, i) => { player[key] = snap.me[i]; });
    while (this.pending.length > 0 && this.pending[0].seq <= snap.a) this.pending.shift();
    for (const { row } of this.pending) this.#step(row);
    this.intro?.reconcile(this.pending);
    Object.assign(player, { yaw, pitch, impact: 0 });
    if (this.intro?.riding) return; // yerini araba belirler
    const dx = player.x - x;
    const dy = player.y - y;
    const dz = player.z - z;
    if (dx !== 0 || dy !== 0 || dz !== 0) this.onCorrection(dx, dy, dz, moved || hidden !== player.hidden || snap.a === 0);
  }

  // ---------- Gelenler ----------

  #receive(snap) {
    this.#reconcile(snap, this.#followIntro(snap.i));
    this.hold = snap.h && { kind: snap.h[0], type: snap.h[1], progress: snap.h[2] };
    this.bleed = snap.b;
    const error = snap.t - this.clock;
    this.clock += Math.abs(error) > 0.3 ? error : error * 0.1;
    const poses = new Map();
    for (const [id, px, py, pz, pyaw, pitch, speed, stride, bits] of snap.p) {
      poses.set(id, {
        x: px, y: py, z: pz, yaw: pyaw, pitch, speed, stride,
        crouched: (bits & 1) !== 0, sprinting: (bits & 2) !== 0, flashlightOn: (bits & 4) !== 0, away: (bits & 16) !== 0,
      });
    }
    const [ex, ey, ez, eyaw, mode, speed, targetId] = snap.e;
    this.buffer.push({ t: snap.t, poses, entity: { x: ex, y: ey, z: ez, yaw: eyaw, mode, speed, targetId }, intro: snap.i });
    if (this.buffer.length > 40) this.buffer.shift();
  }

  /** Room olayı: kopyayı günceller, sonra sese ve göstergelere bırakır. */
  #apply(type, data) {
    const { world } = this;
    if (type === 'door') setDoor(this.holding(data.id), data.id, data.open, this.#bodies());
    else if (type === 'item') {
      const item = world.items.get(data.id);
      if (item) item.taken = true;
    } else if (type === 'goals') this.goals = data;
    else if (type === 'power') this.goals = { ...this.goals, power: true };
    else if (type === 'chain-cut') this.goals = { ...this.goals, chainCut: true };
    else if (type === 'status') {
      const p = this.players.get(data.id);
      if (p) p.status = data.status;
    } else if (type === 'hide') this.#moveToHide(data);
    else if (type === 'left') this.players.delete(data.id);
    else if (type === 'end') this.ended = data;
    this.events.push([type, data]);
  }

  /** Bu kapının bulunduğu dünya. */
  holding(doorId) {
    return this.place.doors.has(doorId) ? this.place : this.world;
  }

  #moveToHide({ id, spot }) {
    for (const place of this.world.hideSpots.values()) if (place.user === id) place.user = null;
    if (spot) this.world.hideSpots.get(spot).user = id;
    const p = this.players.get(id);
    if (p) p.hidden = spot;
  }

  #bodies() {
    return [this.player, ...this.others.filter((p) => p.pose && !p.hidden).map((p) => p.pose)];
  }

  // ---------- Kare başına ----------

  /** @param {number} alpha son simülasyon adımından beri geçen pay (0-1) */
  update(dt, alpha = 1) {
    this.link.update(dt);
    this.clock += dt;
    settleDoors(this.place, this.#bodies());

    const time = this.clock - INTERP_DELAY;
    const { buffer } = this;
    if (buffer.length === 0) {
      this.intro?.update(dt, null, null, 0, alpha);
      return;
    }
    while (buffer.length > 2 && buffer[1].t <= time) buffer.shift();
    const a = buffer[0];
    const b = buffer[1] ?? a;
    const ahead = b === a ? 0 : Math.max((time - a.t) / (b.t - a.t), 0);
    const f = Math.min(ahead, 1);
    this.entity = blend(a.entity, b.entity, f);
    this.#rideAlong(dt, a.intro, b.intro, Math.min(ahead, 2.5), alpha);
    for (const p of this.others) {
      const from = a.poses.get(p.id);
      const to = b.poses.get(p.id) ?? from;
      if (!to) continue;
      const strideBefore = p.pose ? Math.floor(p.pose.stride / STRIDE) : null;
      p.pose = blend(from ?? to, to, f);
      p.away = p.pose.away;
      if (strideBefore !== null && Math.floor(p.pose.stride / STRIDE) > strideBefore && !p.hidden) {
        this.events.push(['step', { id: p.id, pose: p.pose }]);
      }
      const { intro } = this;
      if (!intro) {
        const waiting = seatOf(p.hidden);
        if (waiting >= 0) sitIn(p.pose, waiting, PARKED);
        continue;
      }
      const seat = intro.state.w.indexOf(p.id);
      if (seat >= 0 && intro.riding) intro.place(p.pose, seat);
      else p.pose.lying = seat >= 0;
    }
  }

  #rideAlong(dt, a, b, f, alpha) {
    const { intro, player } = this;
    if (!intro) return;
    intro.update(dt, a, b, f, alpha);
    if (intro.riding && intro.seat >= 0) intro.place(player, intro.seat);
    else player.seated = false;
  }

  /** Son çağrıdan beri olanlar: [tür, veri] dizisi. */
  drain() {
    return this.events.splice(0);
  }

  close() {
    this.link.close();
  }
}

/** Saklandığı yer arabanın bir koltuğu mu? */
function seatOf(hidden) {
  return hidden?.startsWith('koltuk-') ? Number(hidden.at(-1)) : -1;
}

/** İki duruş arası; sayılmayan alanlar yakın olandan gelir. */
function blend(a, b, f) {
  const near = f < 0.5 ? a : b;
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > SNAP_DISTANCE) return { ...near };
  const mix = (key) => a[key] + (b[key] - a[key]) * f;
  const out = { ...near, x: mix('x'), y: mix('y'), z: mix('z'), yaw: mixAngle(a.yaw, b.yaw, f), speed: mix('speed') };
  if (a.pitch !== undefined) out.pitch = mix('pitch');
  if (a.stride !== undefined) out.stride = mix('stride');
  return out;
}

function mixAngle(a, b, f) {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * f;
}

function round4(value) {
  return Math.round(value * 10000) / 10000;
}
