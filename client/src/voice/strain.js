// Sesin "az" mı "çok" mu olduğu. Mikrofonların yükseltmesi birbirini tutmaz; bu
// yüzden sabit bir düzeye değil, oyuncunun kendi olağan konuşmasına oranlanır.

import { LOUD } from '../../../shared/voice.js';

const USUAL = { start: 0.03, least: 0.008, most: 0.07 }; // olağan konuşmanın etkin değeri
const LEARN = { first: 0.02, later: 0.0035, loud: 0.0004 }; // dilim başına öğrenme payı
const WARM = 75; // dilim: ilk 3 saniyelik konuşmada çabuk alışır
const SPAN = 4; // göstergenin iki ucu arası (ikiye katlanma sayısı)

export class StrainMeter {
  constructor() {
    this.usual = USUAL.start;
    this.heard = 0;
    this.setLimit(6);
  }

  /** @param {number} decibels olağan konuşmanın ne kadar üstü yüksek ses sayılır */
  setLimit(decibels) {
    this.ratio = 10 ** (decibels / 20);
  }

  /** @param {number} level dilimin etkin değeri @returns {number} 0-1; LOUD ve üstünü yaratık duyar */
  feed(level, speaking) {
    const strain = this.#of(level);
    if (speaking && level > 0) {
      this.heard += 1;
      // Bağıran oyuncu sınırı kendisiyle birlikte yukarı taşımasın.
      const pace = strain >= LOUD ? LEARN.loud : this.heard < WARM ? LEARN.first : LEARN.later;
      const next = this.usual * (level / this.usual) ** pace;
      this.usual = Math.min(USUAL.most, Math.max(USUAL.least, next));
    }
    return strain;
  }

  #of(level) {
    if (level <= 0) return 0;
    return Math.min(1, Math.max(0, LOUD + Math.log2(level / (this.usual * this.ratio)) / SPAN));
  }
}
