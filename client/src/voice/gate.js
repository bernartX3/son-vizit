// Sürekli açık mikrofonda konuşma ile oda gürültüsünü ayırır.

const HOLD = 10; // dilim: kelime araları kesilmesin (400 ms)
const LOUD = 0.08; // en düşük duyarlıkta konuşma sayılan düzey
const RANGE = 0.0375; // en yüksek duyarlıktaki düzeyin buna oranı

export class SpeechGate {
  constructor() {
    this.setSense(0.8);
    this.floor = 0.004;
    this.left = 0;
  }

  /** @param {number} sense 0-1; altındaki düzey hiç konuşma sayılmaz */
  setSense(sense) {
    this.quiet = LOUD * RANGE ** sense;
  }

  get threshold() {
    return Math.max(this.quiet, this.floor * 2.8);
  }

  /** @param {number} level dilimin etkin değeri @returns {boolean} konuşma sürüyor mu */
  feed(level) {
    // Gürültü tabanı hızlı iner, konuşurken neredeyse kıpırdamaz.
    this.floor += (level - this.floor) * (level < this.floor ? 0.3 : 0.008);
    if (level > this.threshold) this.left = HOLD;
    else if (this.left > 0) this.left -= 1;
    return this.left > 0;
  }
}

export function loudness(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}
