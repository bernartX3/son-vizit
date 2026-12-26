// Rust programının kendi pencerelerinde geçen cümleler. Çevirileri oyununkilerle
// aynı sözlüktedir; derleme sırasında programa gömülür.

import { LANGUAGES } from '../../shared/i18n/translate.js';
import { loadWords } from '../../shared/i18n/words.js';

export const PROGRAM = [
  'Açılıyor',
  'Kuruluyor',
  'Son Vizit beklenmedik biçimde durdu.',
  'Son Vizit açılamadı.',
  'Ayrıntı:',
  'Dosya eksik inmiş. Yeniden indir.',
  'Oda sunucusu başlamadı.',
  'Görüntü bileşeni durdu. Oyunu yeniden aç.',
  'Odayı sen açtın. Çıkarsan arkadaşlarının oyunu da biter. Yine de çıkılsın mı?',
  'Oyunun görüntüsü için Microsoft WebView2 gerekiyor ama bu bilgisayarda yok. Microsoft’un sitesinden indirilsin mi? Kurduktan sonra oyunu yeniden aç.',
  'Son Vizit bu bilgisayardan kaldırılsın mı?',
  'Önce oyunu kapat, sonra yeniden dene.',
];

/** Satır başına bir çeviri: dil, cümle, karşılığı. */
export async function programTable() {
  const lines = [];
  for (const language of Object.keys(LANGUAGES)) {
    const words = await loadWords(language);
    for (const text of PROGRAM) lines.push([language, text, words[text] ?? text].join('\t'));
  }
  return lines.join('\n');
}
