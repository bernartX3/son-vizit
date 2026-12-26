// Açılışın ve dönüşün ortak kısmı: bölümler, araba, koltuklar, atlama oyu.
// Room gibi otoritedir ve onunla birlikte ilerler; sürerken görevler, akıl
// sağlığı ve yaratık işlemez.

import { PLAYER, TICK_DT } from '../constants.js';
import { BUTTON, stepPlayer } from '../player.js';
import { findTarget, setDoor, settleDoors } from '../world.js';
import { autopilot, carPoint, carPose, SEAT_EYE, SEATS, stepCar } from './car.js';
import { GATE } from './land.js';
import { createRoadWorld } from './roadLevel.js';
import { ROUTES } from './script.js';

const IDLE_WHEEL = 12; // sn: direksiyondaki gaza basmazsa araba kendi gider
export const NOBODY = Object.freeze({ x: 0, y: -100, z: 0, yaw: 0, mode: 'dormant', speed: 0, targetId: null });

export class Journey {
  /**
   * @param {object} options
   * @param {Map<string, {body:object, away:boolean}>} options.players Room'un oyuncuları
   * @param {(target:string|null, type:string, data:object) => void} options.emit
   */
  constructor({ players, emit }) {
    Object.assign(this, { players, emit });
    this.world = createRoadWorld();
    this.votes = new Set();
    this.lost = []; // arabaya binemeyenler: yalnız izler
    this.done = false;
    this.empty();
  }

  /** @returns {number} şimdi kaçıncı koltuk ya da yatak; -1 ayakta */
  seatOf(id) {
    return this.seats.indexOf(id);
  }

  empty() {
    this.seats = [null, null, null, null];
    this.firstSeat = null;
  }

  /** Her bölümün başında sıfırlananlar. */
  turn(chapter, cues = []) {
    this.chapter = chapter;
    this.t = 0;
    this.votes.clear();
    this.figure = NOBODY;
    this.dark = false; // farlar söndü
    this.auto = true;
    this.cues = [...cues];
    const route = ROUTES[chapter];
    if (!route) return;
    this.section = 0;
    this.sectionTime = 0;
    this.idle = 0;
    this.stopped = 0;
    this.scraping = 0;
    this.radio = [...route.radio];
  }

  arrange() {
    this.world.arrange({ chapter: this.chapter, seats: this.seats, gate: this.gate });
  }

  // ---------- Oyuncu ----------

  /** Oyuncunun bir girdi adımı (60 Hz). */
  step({ body }, input, pressed) {
    if (pressed & BUTTON.SKIP) this.vote(body.id);
    if (this.done) return;
    const seat = this.seatOf(body.id);
    if (walks({ chapter: this.chapter, seat, entering: this.entered != null, lost: this.lost.includes(body.id) })) {
      stepPlayer(body, input, TICK_DT, this.world.collision);
      if (pressed & BUTTON.INTERACT) this.use(body);
      return;
    }
    look(body, input);
    const route = ROUTES[this.chapter];
    if (seat === 0 && route && !route.sections[this.section].auto) this.drive(input);
  }

  drive({ moveX, moveZ }) {
    if (moveZ) this.idle = 0;
    this.auto = this.idle > IDLE_WHEEL;
    if (!this.auto) stepCar(this.car, { gas: moveZ, wheel: moveX }, TICK_DT);
  }

  use(body) {
    const target = findTarget(this.world, body);
    if (!target) return;
    const { kind, id, entity } = target;
    if (kind === 'door') {
      const open = !entity.open;
      if (setDoor(this.world, id, open, this.walkers())) this.emit(null, 'door', { id, open });
    } else if (kind === 'station') this.touch(body, id);
  }

  /** @returns {boolean} yer boştu ve oturdu */
  sit(body, seat) {
    if (this.seats[seat] !== null) return false;
    this.seats[seat] = body.id;
    this.firstSeat ??= this.t;
    this.arrange();
    return true;
  }

  vote(id) {
    if (this.votes.has(id)) return;
    this.votes.add(id);
    if (this.votes.size >= this.needed) this.next();
  }

  /** Atlamak için yarıdan fazlası istemeli; kopmuş oyuncu sayılmaz. */
  get needed() {
    return Math.floor([...this.players.values()].filter((p) => !p.away).length / 2) + 1;
  }

  /** Sahnede olan, bağlantısı kopmamış oyuncular. */
  get present() {
    return [...this.players.values()].filter((p) => !p.away && !this.lost.includes(p.body.id)).map((p) => p.body.id);
  }

  walkers() {
    return [...this.players.values()].map((p) => p.body).filter(({ id }) => !this.seats.includes(id));
  }

  /** Oyuncu maçtan çıktı. */
  remove(id) {
    this.votes.delete(id);
    this.lost = this.lost.filter((other) => other !== id);
    const seat = this.seatOf(id);
    if (seat < 0) return;
    this.seats[seat] = null;
    if (ROUTES[this.chapter]) this.manWheel();
    this.arrange();
  }

  // ---------- Zaman ----------

  tick(dt) {
    this.t += dt;
    while (this.cues.length > 0 && this.cues[0].at <= this.t) this.cue(this.cues.shift());
    if (this.chapter in ROUTES) this.travel(dt);
    else {
      settleDoors(this.world, this.walkers());
      this.act(dt);
    }
  }

  cue({ cue }) {
    this.emit(null, 'cue', { cue });
  }

  /** Direksiyon boş ya da başındaki kopuksa oturanlardan biri geçer. */
  manWheel() {
    const { present } = this;
    if (present.includes(this.seats[0])) return;
    const next = this.seats.findIndex((id, i) => i > 0 && present.includes(id));
    if (next > 0) [this.seats[0], this.seats[next]] = [this.seats[next], this.seats[0]];
  }

  /** Oturanlar arabayla birlikte gider: arkadaşlarının sesi koltuktan gelir. */
  carry() {
    const pose = carPose(this.car);
    this.seats.forEach((id, i) => {
      const body = this.players.get(id)?.body;
      if (body) Object.assign(body, carPoint(pose, SEATS[i]), { eye: SEAT_EYE });
    });
  }

  travel(dt) {
    const { car } = this;
    const { sections } = ROUTES[this.chapter];
    this.sectionTime += dt;
    this.idle += dt;
    this.manWheel();
    const section = sections[this.section];
    if (section.auto) this.auto = true;
    else if (!this.present.includes(this.seats[0])) this.idle = Infinity;
    if (!section.auto && this.idle > IDLE_WHEEL) this.auto = true;
    if (this.auto) {
      const target = this.cruise(section, dt);
      for (let left = dt; left > TICK_DT / 2; left -= TICK_DT) stepCar(car, autopilot(car, target), TICK_DT);
    }
    this.rumble();
    this.carry();

    const d = car.z - GATE.z;
    const past = (mark) => (car.home ? d >= mark : d <= mark);
    while (this.radio.length > 0 && past(this.radio[0].d)) {
      const { text, song = false } = this.radio.shift();
      this.emit(null, 'cue', { cue: 'radyo', text, song });
    }
    if (this.section === sections.length - 1) {
      if ((past(car.home ? section.until - 1 : section.until + 0.6) && Math.abs(car.speed) < 0.15) || this.sectionTime > 30) {
        this.stopped += dt;
        if (this.stopped > 1.8) this.arrive();
      }
    } else if (past(section.until)) {
      this.section += 1;
      this.sectionTime = 0;
      this.stopped = 0;
      this.idle = 0;
      this.auto = sections[this.section].auto;
    }
  }

  rumble() {
    const { scrape } = this.car;
    if (scrape > 3 && this.scraping <= 0) {
      this.emit(null, 'cue', { cue: 'bump', force: Math.min(1, scrape / 10) });
      this.scraping = 14; // tik: sürtünme boyunca tek ses
    }
    this.scraping -= 1;
  }

  // ---------- Yayın ----------

  snapshot() {
    const { x, z, yaw, speed, steer, home } = this.car;
    return {
      c: this.chapter, t: round(this.t), s: this.section ?? 0, u: round(this.sectionTime ?? 0), a: this.auto,
      k: [x, z, yaw, speed, steer, home ? 1 : 0], w: this.seats, v: this.votes.size, n: this.needed, g: this.gate, d: this.dark,
      o: [...this.world.doors].filter(([, door]) => door.open).map(([id]) => id), f: this.entered != null && this.chapter === 'bahce',
      l: this.lost,
    };
  }
}

/** Oyuncu kendi ayağıyla yürüyor mu? Sunucu ile istemcinin tahmini aynı soruyu sorar. */
export function walks({ chapter, seat, entering, lost = false }) {
  return !lost && seat < 0 && (chapter === 'ev' || chapter === 'gece' || (chapter === 'bahce' && !entering));
}

/** Oturan ya da sahneyi izleyen oyuncu: yalnız başını çevirir. */
export function look(body, { yaw, pitch }) {
  if (Number.isFinite(yaw)) body.yaw = yaw;
  if (Number.isFinite(pitch)) body.pitch = Math.min(Math.max(pitch, -1.5), 1.5);
  Object.assign(body, { vx: 0, vy: 0, vz: 0, impact: 0, sprinting: false, crouched: false, flashlightOn: false });
}

export function place(body, { x, y, z }, yaw) {
  Object.assign(body, { x, y, z, yaw, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, crouched: false, sprinting: false, eye: PLAYER.standEye, impact: 0 });
}

const round = (value) => Math.round(value * 1000) / 1000;
