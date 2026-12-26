// Maçtan önceki açılış: siyah ekranda hikâye, orman evi, araba yolculuğu, bahçe
// ve holde kapıların kilitlenmesi.

import { PLAYER } from '../constants.js';
import { carPose, createCar } from './car.js';
import { Journey, NOBODY, place } from './Journey.js';
import { GATE, onRoad } from './land.js';
import { LOCK_CUES, LOCK_SECONDS, lockScene, WARD_DOOR } from './lock.js';
import { spotFor } from './roadLevel.js';
import { ARRIVAL_D, CHAPTERS, FACING, FIGURE_D, HALL_SPOTS, STOP_D, STORY, STORY_SECONDS } from './script.js';

const SEAT_WAIT = 40; // sn: ilk binenden sonra ötekiler bu kadar beklenir
const ENTRANCE_SECONDS = 1.6; // kapı açılır, ekran kararır
const STORY_CUES = STORY.filter((line) => line.bell).map(({ at }) => ({ at: at + 2.6, cue: 'far-bell' }));

export class Intro extends Journey {
  /** @param {object} options Journey'in seçenekleri ve moveDoor(id, open): hastanedeki kapıyı oynatır */
  constructor({ moveDoor, ...options }) {
    super(options);
    this.moveDoor = moveDoor;
    this.#enter(CHAPTERS[0]);
  }

  #enter(chapter) {
    this.turn(chapter, { kilit: LOCK_CUES, hikaye: STORY_CUES }[chapter]);
    if (chapter === 'hikaye') {
      this.empty();
      this.entered = null;
      this.gate = false;
      this.car = createCar();
    } else if (chapter === 'bahce') {
      this.car = createCar(ARRIVAL_D);
      this.empty();
    }
    [...this.players.values()].forEach(({ body }, i) => {
      if (chapter !== 'yol') place(body, chapter === 'kilit' ? HALL_SPOTS[i] : spotFor(chapter, i), FACING[chapter]);
    });
    this.arrange();
  }

  next() {
    // Yolculuk tek parça sayılır: atlayan doğrudan hole iner.
    if (this.chapter === 'hikaye') this.#enter('ev');
    else if (this.chapter === 'kilit') this.#finish();
    else this.#enter('kilit');
  }

  arrive() {
    this.#enter('bahce');
  }

  #finish() {
    for (const { body } of this.players.values()) {
      Object.assign(body, { battery: 1, spares: 1, stamina: 1, exhausted: false, eye: PLAYER.standEye });
    }
    if (this.cues.some(({ door }) => door)) this.moveDoor(WARD_DOOR, false); // sahne kapı açıkken atlandı
    this.done = true;
  }

  cue({ cue, door, open }) {
    if (door) this.moveDoor(door, open);
    else super.cue({ cue });
  }

  touch(body, id) {
    if (id.startsWith('koltuk-')) {
      const seat = Number(id.at(-1));
      if (this.sit(body, seat)) this.emit(null, 'cue', { cue: 'car-door', seat });
    } else if (id === 'bahce-kapisi') {
      this.gate = true;
      this.arrange();
      this.emit(null, 'cue', { cue: 'gate' });
    } else if (id === 'giris') {
      this.entered = this.t;
      this.emit(null, 'cue', { cue: 'entrance' });
    }
  }

  act() {
    if (this.chapter === 'hikaye') {
      if (this.t >= STORY_SECONDS) this.next();
    } else if (this.chapter === 'ev') {
      this.carry();
      this.#board();
    } else if (this.chapter === 'bahce') {
      if (this.entered !== null && this.t - this.entered >= ENTRANCE_SECONDS) this.#enter('kilit');
    } else {
      const doctor = lockScene(this.t);
      this.figure = doctor ? { ...doctor, targetId: null } : NOBODY;
      if (this.t >= LOCK_SECONDS) this.#finish();
    }
  }

  #board() {
    const waiting = this.present.filter((id) => !this.seats.includes(id));
    if (!this.seats.some(Boolean) || (waiting.length > 0 && this.t - this.firstSeat < SEAT_WAIT)) return;
    for (const { body } of this.players.values()) {
      if (!this.seats.includes(body.id)) this.seats[this.seats.indexOf(null)] = body.id;
    }
    this.manWheel();
    this.#enter('yol');
  }

  /** Kendi giden arabanın o andaki hızı. */
  cruise({ id }, dt) {
    const d = this.car.z - GATE.z;
    if (id === 'cikis') return this.sectionTime < 3.4 ? 0 : 8.5;
    if (id === 'varis') return Math.min(7.5, Math.sqrt(2.6 * Math.max(0, d - ARRIVAL_D)));
    if (id !== 'golge') return 8;
    if (this.stopped < 4.2) this.figure = this.stopped < 2 ? { ...figureOnRoad(), targetId: null } : NOBODY;
    this.dark = this.stopped > 1.25 && this.stopped < 2.7;
    if (this.stopped > 4.2) return 8.5;
    if (d < STOP_D + 1 && this.car.speed < 0.3) {
      const before = this.stopped;
      this.stopped += dt;
      if (before <= 1.25 && this.stopped > 1.25) this.emit(null, 'cue', { cue: 'dark' });
      if (before <= 2.7 && this.stopped > 2.7) this.emit(null, 'cue', { cue: 'light' });
    }
    return Math.min(9, Math.sqrt(5.5 * Math.max(0, d - STOP_D)));
  }
}

function figureOnRoad() {
  const { x, z, yaw } = onRoad(FIGURE_D);
  return { x, y: carPose({ x, z, yaw }).y, z, yaw: yaw + Math.PI, mode: 'still', speed: 0 };
}
