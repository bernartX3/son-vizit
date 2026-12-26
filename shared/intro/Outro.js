// Kaçışın sonu: araba kalkar, orman yolundan eve dönülür, yataklara yatılır ve
// ekran uykuyla kararır. Kimse kovalamaz.

import { TICK_DT } from '../constants.js';
import { createCar, stepCar } from './car.js';
import { Journey, NOBODY, place } from './Journey.js';
import { GATE, onRoad, ROAD } from './land.js';
import { BEDS, spotFor } from './roadLevel.js';
import { ARRIVAL_D, FACING, LEAVE_CUES, LEAVE_SECONDS, RETURN_D, SLEEP_CUES, SLEEP_SECONDS } from './script.js';

const REVERSE = 3.7; // sn: araba geri geri çıkmaya başlar
const LIGHTS = [1.9, 4.9]; // sn: farların içinde Başhekim'in görüldüğü aralık
const BED_WAIT = 35; // sn: ilk yatandan sonra ötekiler bu kadar beklenir
const NIGHT = 100; // sn: kimse yatmasa da uyku bastırır

export class Outro extends Journey {
  /** @param {{riders:string[], tale:object}} options tale: son ekranda yazacaklar { away, total, seconds } */
  constructor({ riders, tale, ...options }) {
    super(options);
    this.tale = tale;
    this.lost = [...this.players.keys()].filter((id) => !riders.includes(id));
    // Binemeyenler de yolculuğu boş bir koltuktan izler; gövdeleri görünmez.
    this.seats = [...riders, ...this.lost, null, null, null, null].slice(0, 4);
    this.gate = true;
    this.homeward = true;
    this.#enter('kalkis');
  }

  #enter(chapter) {
    this.turn(chapter, { kalkis: LEAVE_CUES, uyku: SLEEP_CUES }[chapter]);
    if (chapter === 'kalkis') this.car = createCar(ARRIVAL_D);
    else if (chapter === 'donus') this.car = createCar(RETURN_D, true);
    else this.car = createCar(ROAD.parked, true);
    if (chapter === 'gece') this.empty();
    [...this.players.values()].forEach(({ body }, i) => {
      if (chapter === 'gece') place(body, spotFor(this.lost.includes(body.id) ? 'izle' : 'gece', i), FACING.gece);
    });
    if (chapter === 'kalkis' || chapter === 'donus') {
      this.manWheel();
      this.carry();
    }
    this.arrange();
  }

  next() {
    if (this.chapter === 'uyku') this.done = true;
    else this.#enter(this.chapter === 'gece' ? 'uyku' : 'gece');
  }

  arrive() {
    this.#enter('gece');
  }

  touch(body, id) {
    if (!id.startsWith('yatak-')) return;
    const bed = Number(id.at(-1));
    if (!this.sit(body, bed)) return;
    place(body, BEDS[bed], BEDS[bed].yaw);
    this.emit(null, 'cue', { cue: 'yatak', bed });
  }

  remove(id) {
    super.remove(id);
    if (this.present.length === 0 && [...this.players.keys()].every((other) => this.lost.includes(other))) this.done = true;
  }

  act(dt) {
    if (this.chapter === 'kalkis') this.#leave(dt);
    else if (this.chapter === 'gece') {
      const up = this.present.filter((id) => !this.seats.includes(id));
      const lying = this.firstSeat !== null;
      if ((lying && (up.length === 0 ? this.t - this.lastSeat() > 2.2 : this.t - this.firstSeat > BED_WAIT)) || this.t > NIGHT) this.#enter('uyku');
    } else if (this.t >= SLEEP_SECONDS) this.done = true;
  }

  /** Son yatanın yattığı an. */
  lastSeat() {
    const lying = this.seats.filter(Boolean).length;
    if (lying !== this.counted) [this.counted, this.laid] = [lying, this.t];
    return this.laid;
  }

  #leave(dt) {
    this.figure = this.t > LIGHTS[0] && this.t < LIGHTS[1] ? { ...AT_GATE, targetId: null } : NOBODY;
    this.dark = this.t < LIGHTS[0];
    if (this.t > REVERSE) for (let left = dt; left > TICK_DT / 2; left -= TICK_DT) stepCar(this.car, { gas: -1, wheel: 0 }, TICK_DT);
    this.carry();
    if (this.t >= LEAVE_SECONDS) this.#enter('donus');
  }

  /** Dönüşte acele vardır, eve yaklaşınca yavaşlar. */
  cruise({ id }) {
    const d = this.car.z - GATE.z;
    if (id === 'eve') return Math.min(9.5, Math.sqrt(2.6 * Math.max(0, ROAD.parked - d)));
    return id === 'kacis' ? 11.5 : 9;
  }

  snapshot() {
    const state = super.snapshot();
    if (this.chapter === 'uyku') state.r = this.tale;
    return state;
  }
}

/** Kapının içinde durur, peşlerinden gelmez. */
const AT_GATE = Object.freeze({ x: onRoad(-8).x, y: 0, z: GATE.z - 8, yaw: Math.PI, mode: 'still', speed: 0 });
