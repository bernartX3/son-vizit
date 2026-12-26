// Açılışın senaryosu: bölümler, siyah ekranda okunan hikâye, yolun kesimleri.
// Süreler burada tek yerdedir ki dört kişinin ekranı aynı anda değişsin.

import { onRoad } from './land.js';

/** hikaye: siyah ekran, ev: orman evi, yol: araba, bahce: kapıdan binaya, kilit: hol. */
export const CHAPTERS = Object.freeze(['hikaye', 'ev', 'yol', 'bahce', 'kilit']);

/** Bölüm başında herkesin baktığı yön. */
export const FACING = Object.freeze({
  hikaye: Math.PI / 2, ev: Math.PI / 2, yol: 0, bahce: onRoad(9).yaw, kilit: Math.PI - 0.35,
  kalkis: onRoad(9).yaw, donus: Math.PI, gece: -Math.PI / 2, uyku: -Math.PI / 2,
});

/** page: aynı sayfanın satırları üst üste birikir. at: göründüğü saniye. */
export const STORY = Object.freeze([
  { page: 0, at: 1.2, text: 'Karaçam Asabiye Hastanesi 1934’te, kasabadan uzağa, çamların içine kuruldu.' },
  { page: 0, at: 6.4, text: 'Başhekim her gece üç kez vizite çıkardı: on birde, birde ve üçte.' },
  { page: 0, at: 11.6, text: '1961 kışında yol karla kapandı. On dokuz gün kimse gidip gelemedi.' },
  { page: 0, at: 17, text: 'Yol açıldığında yataklar toplanmış, koridorlar silinmişti. İçeride kimse yoktu.' },
  { page: 0, at: 22.8, text: 'Hastane kapatıldı. Kasabalılar geceleri hâlâ vizit zilini duyar.', bell: true },
  { page: 1, at: 29.4, text: 'Siz orada son çalışanlardınız. Bu akşam kapınızın altından bir kâğıt atıldı.' },
  { page: 1, at: 35.2, text: 'Gece viziti, saat 03.00. Eksiksiz gelinecek.', note: true },
]);
export const STORY_PAGE = 28.4; // sn: ikinci sayfaya geçiş
export const STORY_SECONDS = 41;

/** Yolun kesimleri. until: kapıya kaç metre kala biter, auto: araba kendi gider. */
const SECTIONS = Object.freeze([
  { id: 'cikis', until: 640, auto: true },
  { id: 'orman', until: 400, auto: false },
  { id: 'golge', until: 318, auto: true },
  { id: 'sis', until: 84, auto: false },
  { id: 'varis', until: 9, auto: true },
]);
/** Dönüş: aynı yol, kapıdan uzaklaşarak. until: kapıdan kaç metre sonra biter. */
const RETURN = Object.freeze([
  { id: 'kacis', until: 112, auto: true },
  { id: 'geri', until: 604, auto: false },
  { id: 'eve', until: 700, auto: true },
]);
export const RETURN_D = 34; // m: kararmadan sonra arabanın yolda göründüğü yer

/** Arabanın gittiği iki bölüm. radio: araba o metreyi geçince radyoda duyulan. */
export const ROUTES = Object.freeze({
  yol: {
    sections: SECTIONS,
    radio: [
      { d: 662, text: '“…Karaçam yolu bu gece ulaşıma kapalıdır. Vatandaşların evlerinden çıkmaması…”' },
      { d: 566, text: '“Vadide sis yoğunlaştı. Görüş mesafesi yer yer elli metrenin altında.”' },
      { d: 292, text: '“Bir numaralı yatak, dolu. İki numaralı yatak, dolu. Üç numaralı yatak…”' },
      { d: 206, text: '“…dört numaralı yatak boş. Dört numaralı yatak hâlâ boş.”' },
      { d: 122, text: '“Saat iki elli sekiz. Vizite iki dakika.”' },
    ],
  },
  donus: {
    sections: RETURN,
    radio: [
      { d: 176, text: '“…burası bölge radyosu. Yayınımıza kısa bir aradan sonra devam ediyoruz.”' },
      { d: 372, text: '“Sis dağılıyor. Karaçam yolu yeniden ulaşıma açıldı.”' },
      { d: 566, text: '“Günün ilk haberlerinden önce, sizin için bir ninni.”', song: true },
    ],
  },
});

/** Kapının önünden kalkış: marş, farlar, geri vites. */
export const LEAVE_CUES = Object.freeze([
  { at: 0.25, cue: 'mars' }, { at: 1.9, cue: 'farlar' }, { at: 2.15, cue: 'seen-gate' }, { at: 3.7, cue: 'geri' },
]);
export const LEAVE_SECONDS = 6.4;

/** Uyku: göz kapanır, yazılar, sabah. Saniyeler bölümün başından sayılır. */
export const SLEEP = Object.freeze({ shut: 4.6, words: [5.4, 9.2], morning: 13.2 });
export const SLEEP_SECONDS = 21;
export const SLEEP_CUES = Object.freeze([{ at: SLEEP.shut, cue: 'ninni' }]);

export const FIGURE_D = 331; // m: farların önünde duran adam
export const STOP_D = 344; // m: arabanın onu görünce durduğu yer
export const ARRIVAL_D = 9; // m: arabanın kapının önünde durduğu yer

/** Holün ortası: kapıya da galeriye de görüşü açık. */
export const HALL_SPOTS = Object.freeze([
  { x: 0, y: 0, z: -3.9 }, { x: -1.5, y: 0, z: -4.1 }, { x: 0.8, y: 0, z: -5.3 }, { x: -0.8, y: 0, z: -5.4 },
]);
