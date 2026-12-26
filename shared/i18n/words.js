// Dillerin sözlükleri. Yalnız istenen dil yüklenir; paketleyiciler bulabilsin diye
// dosyalar tek tek yazılıdır.

const FILES = {
  en: () => import('./sozluk/en.js'), de: () => import('./sozluk/de.js'), es: () => import('./sozluk/es.js'),
  fr: () => import('./sozluk/fr.js'), it: () => import('./sozluk/it.js'), pt: () => import('./sozluk/pt.js'),
  nl: () => import('./sozluk/nl.js'), pl: () => import('./sozluk/pl.js'), az: () => import('./sozluk/az.js'),
  ru: () => import('./sozluk/ru.js'), uk: () => import('./sozluk/uk.js'), ja: () => import('./sozluk/ja.js'),
  ko: () => import('./sozluk/ko.js'), zh: () => import('./sozluk/zh.js'),
};

/** @returns {Promise<Record<string, string>>} Türkçe için boş: cümleler zaten Türkçedir */
export async function loadWords(language) {
  return Object.hasOwn(FILES, language) ? (await FILES[language]()).default : {};
}
