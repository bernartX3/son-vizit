// Uzaktaki fırtına: ara sıra bulutların ardında çakan şimşek. Ay ışığını, göğü
// ve ufku birlikte aydınlatır; gürültüsü birkaç saniye sonra gelir.

import { WEATHER } from './outside/air.js';

const FIRST = 9; // sn: ilk çakış
const WAIT = [16, 44];
const LIFT = 1.5; // en parlak anda ay ışığının artışı
const DELAY = [1.8, 4.2];
const PULSES = [[0, 0.09, 0.55], [0.17, 0.42, 1]]; // [başlangıç, sönüm, güç]: önce zayıf, sonra asıl çakış

export class Storm {
  /** @param {{moon: THREE.Light, sky: Sky, calm: boolean}} options calm: hareket azaltılmışsa çakmaz */
  constructor({ moon, sky, calm }) {
    this.moon = moon;
    this.sky = sky;
    this.calm = calm;
    this.base = moon.intensity;
    this.wait = FIRST;
    this.age = Infinity;
    this.thunder = Infinity;
    this.onThunder = () => {};
  }

  /** @param {boolean} open gökyüzü görünüyor mu */
  update(dt, open) {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = between(WAIT);
      if (open && !this.calm) this.#strike();
    }
    this.age += dt;
    this.thunder -= dt;
    if (this.thunder <= 0) {
      this.thunder = Infinity;
      this.onThunder();
    }
    let flash = 0;
    for (const [from, fade, power] of PULSES) {
      const t = this.age - from;
      if (t > 0 && t < fade * 5) flash = Math.max(flash, power * Math.min(1, t / 0.03) * Math.exp(-t / fade));
    }
    WEATHER.flash.value = flash;
    this.moon.intensity = this.base * (1 + LIFT * flash);
  }

  #strike() {
    this.age = 0;
    this.thunder = between(DELAY);
    this.sky.strike(Math.random() * Math.PI * 2);
  }
}

const between = ([a, b]) => a + Math.random() * (b - a);
