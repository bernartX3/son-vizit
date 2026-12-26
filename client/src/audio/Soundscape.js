import { Howler } from 'howler';
import { BEDS, FAR, SOUND } from './names.js';

const ROOMS = Object.values(BEDS);
const INNER = new Set([
  ...SOUND.HEART, SOUND.HELD, ...SOUND.TIRED, SOUND.RING, ...SOUND.WHISPER,
  SOUND.DRONE, SOUND.BOW, SOUND.PULSE,
]);
const TURN = 2 * Math.PI * 0.074;
// Tavandaki adımlar üst kattan, gök gürültüsü çatının üstünden gelir.
const HEIGHT = { far_ceiling: 2.65, far_thunder: 9 };
const WET = ['far_pipe', 'far_drop', 'far_sheet', 'far_bolt', 'far_drag', 'far_groan', 'far_gate'];

export function isInner(name) {
  return INNER.has(name);
}

export function distortion(sanity) {
  return Math.min(1, Math.max(0, 1 - 2 * sanity) ** 1.45);
}

function around(listener, angle, radius, height = 0) {
  return {
    x: listener.x + Math.sin(angle) * radius,
    y: listener.y + height,
    z: listener.z + Math.cos(angle) * radius,
  };
}

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.options = { gain: 0, rate: 1 };
    this.levels = new Float64Array(ROOMS.length);
    this.from = new Float64Array(ROOMS.length);
    this.hum = this.tension = this.heat = this.duck = 0;
    this.heart = this.breath = this.fatigue = 0;
    this.far = 6 + Math.random() * 9;
    this.whisper = 3;
    this.steps = 5;
    this.ear = {};
    this.head = {};
    this.focus = this.hold = this.elapsed = 0;
    this.turn = 0;
  }

  foreground(seconds) {
    this.hold = Math.max(this.hold, seconds);
  }

  update(dt, state, strain) {
    this.elapsed += dt;
    this.focus += (Number(this.hold > 0) - this.focus) * (1 - Math.exp(-dt / (this.hold > 0 ? 0.05 : 0.66)));
    this.hold -= dt;
    const { listener, ambience, threat = 0, power, entity } = state;
    this.#danger(dt, threat, entity);
    this.#room(dt, ambience, power);
    this.#body(dt, state);
    this.#wheel(entity);
    this.#distant(dt, listener, ambience);
    this.#illusions(dt, listener, strain);
  }

  #layer(name, gain, rate = 1, position = null, id = name) {
    if (gain < 0.0001) return this.audio.stopLoop(id);
    this.options.gain = gain;
    this.options.rate = rate;
    this.audio.loop(id, name, position, this.options);
  }

  #room(dt, ambience, power) {
    const target = BEDS[ambience] ?? BEDS.hol;
    if (target !== this.room) {
      this.room = target;
      this.from.set(this.levels);
      this.fade = 0;
    }
    this.fade = Math.min(1, this.fade + dt / 2);
    const f = this.fade * this.fade * (3 - 2 * this.fade);
    const volume = 0.72 - 0.31 * this.duck - 0.24 * this.focus;
    for (let i = 0; i < ROOMS.length; i++) {
      const level = this.from[i] + f * (Number(ROOMS[i] === target) - this.from[i]);
      this.levels[i] = level;
      if (level > 0 || this.from[i] > 0) {
        const drift = Math.sin(this.elapsed * 0.27 + i) + 0.51 * Math.sin(this.elapsed * 0.69);
        this.#layer(ROOMS[i], level * volume, 0.956 + drift * 0.021);
      }
    }
    this.hum = power ? Math.min(1, this.hum + dt / 2) : Math.max(0, this.hum - dt / 2);
    this.#layer(BEDS.bodrum, this.hum * volume * 0.32, 1.17, null, 'mains');
  }

  #danger(dt, threat, entity) {
    const chasing = entity?.mode === 'hunt' || entity?.mode === 'attack';
    if (this.chasing && !chasing) this.lost = true;
    if (chasing || this.tension < 0.02) this.lost = false;
    this.chasing = chasing;
    const target = chasing ? 1 : Math.max(0, Math.min(1, threat));
    const tau = target > this.tension ? 0.22 : this.lost ? 3.8 : 1.5;
    this.tension += (target - this.tension) * (chasing ? 1 : 1 - Math.exp(-dt / tau));
    this.duck += (Number(chasing) - this.duck) * (1 - Math.exp(-dt / (chasing ? 0.12 : 1.6)));
    const t = this.tension;
    const music = 1 - 0.28 * this.focus;
    this.#layer(SOUND.DRONE, music * 0.46 * t, 0.89 + 0.13 * t);
    this.#layer(SOUND.BOW, music * 0.31 * t ** 2.6, 0.79 + 0.23 * t);
    this.heat = chasing ? Math.min(1, this.heat + dt * 3) : Math.max(0, this.heat - dt * 2);
    if (chasing) {
      this.head.x = entity.x;
      this.head.y = entity.y + 1.63;
      this.head.z = entity.z;
    }
    this.#layer(SOUND.ENTITY.CHASE, this.heat, 1, this.head);
  }

  #body(dt, { hidden, hurt, sprinting }) {
    const t = this.tension;
    this.fatigue = sprinting ? Math.min(1, this.fatigue + dt * 0.7) : Math.max(0, this.fatigue - dt * 0.28);
    if ((this.heart -= dt) <= 0 && (hurt || t > 0.32)) {
      this.heart = 60 / (66 + t * 82);
      if (hurt || hidden) this.audio.play(SOUND.HEART, null, { gain: 0.47, rate: 1 + t * 0.24 });
      if (t > 0.32) this.audio.play(SOUND.PULSE, null, { gain: 0.61 * t * t, rate: 0.85 + t * 0.2 });
    }
    if (Boolean(hidden) !== this.hidden) this.breath = 0;
    this.hidden = Boolean(hidden);
    if ((this.breath -= dt) > 0) return;
    if (hidden) {
      this.audio.play(SOUND.HELD, null, { gain: 0.62 + t * 0.23 });
      this.breath = 3.7 + Math.random() * 2.2;
    } else if (this.fatigue > 0.04) {
      const rate = 1 + this.fatigue * 0.16;
      this.audio.play(SOUND.TIRED, null, { gain: this.fatigue * 0.64, rate });
      this.breath = (1.34 - this.fatigue * 0.2) / rate + Math.random() * 0.09;
    }
  }

  #wheel(entity) {
    if (!entity || (entity.mode !== 'patrol' && entity.mode !== 'investigate')) {
      this.cart = false;
      this.turn = 0;
      return;
    }
    const { x, y, z, yaw } = entity;
    const mx = x - this.cartX, mz = z - this.cartZ;
    this.cartX = x;
    this.cartZ = z;
    if (!this.cart) {
      this.cart = true;
      return;
    }
    const travel = Math.hypot(mx, mz);
    if (travel < 0.00001) return;
    if (travel > 1.5) {
      this.turn = 0;
      return;
    }
    this.turn -= travel;
    if (this.turn > 0) return;
    this.turn = TURN + this.turn % TURN;
    const dx = yaw == null ? mx / travel : -Math.sin(yaw);
    const dz = yaw == null ? mz / travel : -Math.cos(yaw);
    const wheel = { x: x + 1.255 * dx + 0.236 * dz, y: y + 0.074, z: z + 1.255 * dz - 0.236 * dx };
    this.audio.play(SOUND.WHEEL, wheel, { gain: 1.13, rate: entity.mode === 'investigate' ? 1.14 : 1 });
  }

  #distant(dt, listener, ambience) {
    this.far -= dt;
    if (this.far > 0 || this.chasing) return;
    const wet = ambience === 'islak' || ambience === 'tunel';
    const pool = wet && Math.random() < 0.5 ? WET : FAR;
    let i = Math.floor(Math.random() * pool.length);
    if (pool[i] === this.lastEvent) i = (i + 1) % pool.length;
    this.lastEvent = pool[i];
    const point = around(listener, Math.random() * Math.PI * 2, 8 + Math.random() * 12,
      HEIGHT[this.lastEvent] ?? 0);
    this.audio.play(this.lastEvent, point, { gain: 0.75, rate: 0.9 + Math.random() * 0.14 });
    this.far = 11 + Math.random() * 19;
  }

  #illusions(dt, listener, strain) {
    if (strain <= 0) {
      this.whisper = 3;
      this.steps = 5;
      return;
    }
    const yaw = listener.yaw ?? 0;
    const speed = 0.28 + strain * 1.35;
    this.whisper -= dt * speed;
    this.steps -= dt * speed;
    if (this.whisper <= 0) {
      this.side = Math.random() < 0.5 ? 1 : -1;
      this.age = -dt;
      this.voice = this.audio.play(SOUND.WHISPER, around(listener, yaw + this.side * 1.4, 0.38),
        { gain: 0.2 + 0.52 * strain });
      this.whisper = 5 + Math.random() * 9;
    }
    if (this.voice && this.audio.voices.has(this.voice)) {
      this.age += dt;
      const angle = yaw + this.side * 1.4 * Math.cos(2.6 * this.age);
      this.ear.x = listener.x + Math.sin(angle) * 0.38;
      this.ear.y = listener.y;
      this.ear.z = listener.z + Math.cos(angle) * 0.38;
      this.voice.space.move(this.ear, Howler.ctx.currentTime);
    } else this.voice = null;
    if (this.steps <= 0) {
      this.audio.footstep('tile', around(listener, yaw, 1.08, -1.33));
      this.steps = 9 + Math.random() * 11;
    }
  }
}
