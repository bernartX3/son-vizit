// Açılışın ve eve dönüşün istemcideki kopyası. Direksiyondaki kendi arabasını beklemeden sürer,
// yolcular sunucunun arabasını biraz geçmişten ve akıcı görür.

import { TICK_DT } from '../../../shared/constants.js';
import { carPoint, carPose, SEAT_EYE, SEATS, stepCar } from '../../../shared/intro/car.js';
import { look, walks } from '../../../shared/intro/Journey.js';
import { createRoadWorld } from '../../../shared/intro/roadLevel.js';
import { ROUTES } from '../../../shared/intro/script.js';
import { stepPlayer } from '../../../shared/player.js';
import { setDoor } from '../../../shared/world.js';

const CATCH_UP = 3.2; // 1/sn: tahminle gerçek arasındaki farkın kapanma hızı

const HOMEWARD = new Set(['kalkis', 'donus', 'gece', 'uyku']);

export class IntroCopy {
  constructor(you, state) {
    this.you = you;
    this.world = createRoadWorld();
    this.car = null; // direksiyondakinin tahmini
    this.before = null;
    this.shown = readCar(state.k);
    this.lag = { x: 0, z: 0, yaw: 0 };
    this.t = state.t;
    for (const id of state.o) setDoor(this.world, id, true);
    this.receive(state);
  }

  get chapter() { return this.state.c; }

  get seat() { return this.state.w.indexOf(this.you); }

  /** Arabayla gidilen bölümlerin kesimleri; başka bölümde yoktur. */
  get route() { return ROUTES[this.chapter]; }

  get riding() { return Boolean(this.route) || this.chapter === 'kalkis' || (this.chapter === 'ev' && this.seat >= 0); }

  get driving() { return Boolean(this.route) && this.seat === 0 && !this.state.a; }

  /** Kaçıştan sonrası: kalkış, yol, ev ve uyku. */
  get homeward() { return HOMEWARD.has(this.chapter); }

  /** Yatakta. */
  get lying() { return (this.chapter === 'gece' || this.chapter === 'uyku') && this.seat >= 0; }

  /** Arabaya yetişemedi, yalnız izliyor. */
  get lost() { return this.state.l.includes(this.you); }

  get outdoors() { return this.chapter !== 'kilit'; }

  get walking() { return walks({ chapter: this.chapter, seat: this.seat, entering: this.state.f, lost: this.lost }); }

  /** Oyuncunun yönetmediği, sinema bantlarıyla gösterilen an. */
  get scene() { return this.chapter === 'kilit' || this.chapter === 'kalkis' || this.chapter === 'uyku' || Boolean(this.route?.sections[this.state.s].auto); }

  receive(state) {
    const old = this.state;
    const moved = !old || old.c !== state.c || old.g !== state.g || String(old.w) !== String(state.w);
    this.state = state;
    if (moved) this.world.arrange({ chapter: state.c, seats: state.w, gate: state.g });
    if (old?.c !== state.c || Math.abs(state.t - this.t) > 0.3) this.t = state.t;
    else this.t += (state.t - this.t) * 0.1;
  }

  /** Sunucunun arabasını alır, henüz ona ulaşmamış girdileri üstüne işler. */
  reconcile(pending) {
    const predicted = this.car;
    this.car = this.driving ? readCar(this.state.k) : null;
    if (!this.car) return;
    for (const { row } of pending) this.#drive(row);
    if (!predicted) {
      this.before = { ...this.car };
      this.#absorb(this.shown, this.car);
      return;
    }
    this.#absorb(predicted, this.car);
    for (const key of ['x', 'z', 'yaw']) this.before[key] += this.car[key] - predicted[key];
  }

  /** Görünen araba olduğu yerde kalır, fark zamanla kapanır. */
  #absorb(from, to) {
    for (const key of ['x', 'z', 'yaw']) this.lag[key] += from[key] - to[key];
  }

  /** Birkaç görüntü birden gecikince araba sıçramaz: beklenen yerden farkı sonraya yayılır. */
  #smooth(goal, dt) {
    const last = this.goal;
    if (!last) return;
    const [x, z] = [last.x - Math.sin(goal.yaw) * goal.speed * dt, last.z - Math.cos(goal.yaw) * goal.speed * dt];
    const off = Math.hypot(goal.x - x, goal.z - z);
    if (off > 0.12 && off < 6) this.#absorb({ x, z, yaw: last.yaw }, goal);
  }

  #drive([moveX, moveZ]) {
    stepCar(this.car, { gas: moveZ, wheel: moveX }, TICK_DT);
  }

  step(player, row) {
    const [moveX, moveZ, yaw, pitch, buttons] = row;
    if (this.walking) stepPlayer(player, { moveX, moveZ, yaw, pitch, buttons }, TICK_DT, this.world.collision);
    else look(player, { yaw, pitch });
  }

  /** Yalnız canlı girdi: yeniden oynatılanlar reconcile'dan geçer. */
  drive(row) {
    if (!this.car) return;
    this.before = { ...this.car };
    this.#drive(row);
  }

  /**
   * @param {object|null} a,b iki anlık görüntüdeki açılış durumu
   * @param {number} f aralarındaki yer; 1'i geçerse araba geciken görüntüyü beklemeden yürür
   * @param {number} alpha son tikten beri geçen pay
   */
  update(dt, a, b, f, alpha) {
    this.t += dt;
    let goal;
    if (this.car) goal = mixCar(this.before, this.car, alpha);
    else {
      const near = a?.c === this.chapter && b?.c === this.chapter;
      goal = near ? mixCar(readCar(a.k), readCar(b.k), f) : readCar(this.state.k);
      if (this.before) { // direksiyon elden gitti: sunucunun arabasına kay
        this.before = null;
        this.lag = { x: 0, z: 0, yaw: 0 };
        this.#absorb(this.shown, goal);
      } else this.#smooth(goal, dt);
    }
    this.goal = goal;
    if (Math.hypot(this.lag.x, this.lag.z) > 12) Object.assign(this.lag, { x: 0, z: 0, yaw: 0 }); // kesme: kaydırma yok
    const keep = Math.exp(-CATCH_UP * dt);
    for (const key of ['x', 'z', 'yaw']) this.lag[key] *= keep;
    this.shown = { ...goal, x: goal.x + this.lag.x, z: goal.z + this.lag.z, yaw: goal.yaw + this.lag.yaw };
    this.pose = { ...carPose(this.shown), speed: goal.speed, steer: goal.steer };
  }

  place(body, seat) {
    sitIn(body, seat, this.pose);
  }
}

/** Oturan oyuncunun gövdesi ve gözü arabayla gider. */
export function sitIn(body, seat, pose) {
  Object.assign(body, carPoint(pose, SEATS[seat]), { eye: SEAT_EYE, seated: true, base: pose.yaw, seat, steer: pose.steer ?? 0 });
}

function readCar([x, z, yaw, speed, steer, home]) {
  return { x, z, yaw, speed, steer, home: home === 1, scrape: 0 };
}

function mixCar(a, b, f) {
  if (Math.hypot(b.x - a.x, b.z - a.z) > 4) return { ...b };
  const mix = (key) => a[key] + (b[key] - a[key]) * f;
  return { x: mix('x'), z: mix('z'), yaw: mix('yaw'), speed: mix('speed'), steer: mix('steer'), home: b.home, scrape: 0 };
}
