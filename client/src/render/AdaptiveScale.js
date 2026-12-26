// Çözünürlüğü ekran kartının yetişebildiği yere çeker. Tek tek kareler ekran
// yenilemesine yuvarlandığı için karar pencere ortalamasından verilir.
//
// İki hedef var: 60 kareye yetişmek için çözünürlük çok düşebilir; ekran daha
// hızlıysa onun hızına (en çok 120) yetişmek için az düşer, görüntü bozulmaz.

const BUDGET = 1000 / 60;
const FAST = 1000 / 120;
const WINDOW = 700; // ms
const LOWEST = 0.55;
const FAST_LOWEST = 0.8;
const HITCH = 100; // tek başına bundan uzun kare takılma ya da arka plan sekmesidir, art arda gelirse yavaşlıktır
const FIRST_RETRY = 15000; // ms: rahat geçen bu kadar süreden sonra yukarısı denenir
const LAST_RETRY = 240000;

export class AdaptiveScale {
  /** @param {number} refresh ms: ekranın adımı; bilinmiyorsa 60 Hz sayılır */
  constructor(refresh = BUDGET) {
    this.value = 1;
    this.retry = FIRST_RETRY;
    this.calm = 0;
    this.long = false;
    this.fast = Math.min(BUDGET, Math.max(FAST, refresh));
    this.#open();
  }

  #open() {
    this.time = 0;
    this.frames = 0;
  }

  /** @returns {boolean} ölçek değişti mi */
  frame(ms, limit = 0) {
    const alone = ms > HITCH && !this.long;
    this.long = ms > HITCH;
    if (alone) return false;
    this.time += ms;
    this.frames += 1;
    if (this.time < WINDOW) return false;
    const mean = this.time / this.frames;
    const span = this.time;
    this.#open();

    // Bilerek yavaşlatılan oyun, yetişemiyor sayılmasın.
    const slow = mean > Math.max(BUDGET, limit) * 1.07;
    const budget = slow ? Math.max(BUDGET, limit) : Math.max(this.fast, limit);
    const lowest = slow ? LOWEST : Math.min(this.value, FAST_LOWEST);
    if (mean > budget * 1.07 && this.value > lowest) {
      // Yukarı denemesi tutmadıysa bir dahakine daha geç denenir: ekran gidip gelmesin.
      if (this.tried) this.retry = Math.min(LAST_RETRY, this.retry * 2);
      this.tried = false;
      this.calm = 0;
      // Süre piksel sayısıyla, o da ölçeğin karesiyle büyür.
      return this.#set(this.value * Math.max(0.78, Math.sqrt((budget * 0.94) / mean)), lowest);
    }
    this.calm += span;
    if (this.calm < this.retry) return false;
    this.calm = 0;
    this.tried = this.value < 1;
    return this.#set(this.value + 0.08, LOWEST);
  }

  #set(value, lowest) {
    const next = Math.min(1, Math.max(lowest, value));
    const changed = next !== this.value;
    this.value = next;
    return changed;
  }
}
