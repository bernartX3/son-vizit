// Sayfanın bildirdiği duruma göre Discord'da ne yazacağı. Oda kodu, davet
// bağlantısı ve oyuncu adları bilerek yer almaz: profili herkes görebilir. Oyunun
// adı burada değil, Discord'daki uygulama kaydındadır.

import { MAX_PLAYERS } from '../shared/game/room.js';
import { DEFAULT_LANGUAGE, LANGUAGES, translate } from '../shared/i18n/translate.js';

const PLACES = new Set(['menu', 'lobby', 'match', 'solo']);
const STAGES = {
  0: 'Hastaneye gidiyor',
  1: 'Kat anahtarını arıyor',
  2: 'Bodrum anahtarı ve sigorta peşinde',
  3: 'Jeneratörü çalıştırıyor',
  4: 'Röntgen filmlerini arıyor',
  5: 'Başhekimin kasası peşinde',
  6: 'Hasta künyelerini topluyor',
  7: 'Morga iniyor',
  8: 'Zinciri kesiyor',
  9: 'Çıkışa koşuyor',
};

/** @returns {{place:string, players:number, stage:number, color:number, language:string}|null} bozuk veride null */
export function readState(data) {
  if (!data || typeof data !== 'object' || !PLACES.has(data.place)) return null;
  const { place, players = 1, stage = 1, color = 0, language = DEFAULT_LANGUAGE } = data;
  if (!Number.isInteger(players) || players < 1 || players > MAX_PLAYERS || !STAGES[stage]) return null;
  if (!Number.isInteger(color) || color < 0 || color >= MAX_PLAYERS) return null;
  if (typeof language !== 'string' || !Object.hasOwn(LANGUAGES, language)) return null;
  return { place, players, stage, color, language };
}

/**
 * @param {{party:string, since:number}} session since: bu yerin başladığı an (ms)
 * @param {Record<string, string>} words oyuncunun dilindeki sözlük
 */
export function describe({ place, players, stage, color }, { party, since }, words = {}) {
  const t = (text) => translate(words, text);
  const card = {
    timestamps: { start: Math.floor(since / 1000) },
    // Adlar, Discord'daki uygulamaya yüklenen resimlerindir (tools/exe/discord/).
    assets: {
      large_image: 'kapak', large_text: t('Karaçam Asabiye Hastanesi'),
      small_image: `nobetci${color + 1}`, small_text: t('Nöbetçi'),
    },
  };
  if (place === 'menu') return { ...card, details: t('Ana menüde'), state: t('Vizite hazırlanıyor') };
  if (place === 'solo') return { ...card, details: t(STAGES[stage]), state: t('Tek başına nöbette') };
  const size = { ...card, party: { id: party, size: [players, MAX_PLAYERS] } };
  if (place === 'lobby') return { ...size, details: t('Arkadaşlarını bekliyor'), state: t('Odada') };
  return { ...size, details: t(STAGES[stage]), state: t('Arkadaşlarıyla nöbette') };
}
