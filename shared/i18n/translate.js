// Çeviri: oyunun Türkçe cümlesi anahtardır, her dilin sözlüğü onu kendi cümlesine
// çevirir. Sunucu çevirmez, mesajı olduğu gibi yollar: aynı odada herkes kendi
// dilinde okur. Mesaj ya düz cümledir ya da [cümle, { değişkenler }].

/** Seçim listesindeki adlar kendi dillerindedir: dili bilmeyen de kendininkini bulur. */
export const LANGUAGES = Object.freeze({
  tr: 'Türkçe', en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano', pt: 'Português (Brasil)',
  nl: 'Nederlands', pl: 'Polski', az: 'Azərbaycanca', ru: 'Русский', uk: 'Українська', ja: '日本語', ko: '한국어', zh: '简体中文',
});

export const DEFAULT_LANGUAGE = 'en';

/**
 * @param {Record<string, string>} words boşsa cümle Türkçe kalır
 * @param {string|[string, object?]} message
 */
export function translate(words, message) {
  const [text, values] = Array.isArray(message) ? message : [message];
  const sentence = Object.hasOwn(words, text) ? words[text] : text;
  if (!values) return sentence;
  return sentence.replace(/\{(\w+)\}/g, (whole, name) => {
    const value = values[name];
    if (value === undefined) return whole;
    return Array.isArray(value) ? translate(words, value) : String(value); // dizi: içindeki de çevrilir
  });
}

/** İstenen diller arasından ilk bilineni. @param {readonly string[]} wanted "pt-BR" gibi */
export function pickLanguage(wanted) {
  for (const tag of wanted) {
    const code = String(tag).toLowerCase().split('-')[0];
    if (Object.hasOwn(LANGUAGES, code)) return code;
  }
  return DEFAULT_LANGUAGE;
}
