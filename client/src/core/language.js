// Seçili dil ve sayfadaki yazılar. Dil oyun açıkken değişebilir: yazı düğümleri
// hangi cümleden geldiklerini hatırlar, tabelalar gibi çizilen yazılar haber alır.

import { LANGUAGES, pickLanguage, translate } from '../../../shared/i18n/translate.js';
import { loadWords } from '../../../shared/i18n/words.js';

const SOURCE = Symbol('cümle');
const ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt'];

let words = {};
let language = 'tr';
const listeners = new Set();

/** @param {string|[string, object?]} message */
export const t = (message, values) => translate(words, values ? [message, values] : message);

/** Tabelaların yazı tipi; Latin olmayan dillerde styles.css başka bir tip seçer. */
export const signFont = (size) => `${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--sign')}`;

export const currentLanguage = () => language;

/** Dil değişince yeniden çizilecek şeyler (tabelalar, menünün hesaplanan yazıları). */
export function onLanguage(listener) {
  listeners.add(listener);
}

/** @param {string} choice '' ise işletim sisteminin dili */
export async function setLanguage(choice) {
  const next = Object.hasOwn(LANGUAGES, choice) ? choice : pickLanguage(globalThis.navigator?.languages ?? []);
  words = await loadWords(next);
  language = next;
  if (typeof document === 'undefined') return;
  document.documentElement.lang = { pt: 'pt-BR', zh: 'zh-Hans' }[next] ?? next;
  translatePage();
  for (const listener of listeners) listener();
}

/** Öğenin yazısını değiştirir; dil değişince kendiliğinden yenilenir. */
export function put(element, message, values) {
  const source = values ? [message, values] : message;
  element.textContent = t(source);
  if (element.firstChild) element.firstChild[SOURCE] = source;
  fit(element);
}

export const percent = (value) => new Intl.NumberFormat(language, { style: 'percent' }).format(Math.round(value * 100) / 100);
export const decimal = (value) => value.toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const listNames = (names) => new Intl.ListFormat(language).format(names);

/** Sayfada yazılı duran cümleler. İlk geçişte Türkçe hâlleri saklanır. */
function translatePage() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node[SOURCE] === undefined) {
      // Tuş, oyuncu adı ve betikle yazılanlar çevrilmez; yalnız sayfanın kendi cümleleri.
      if (translatePage.done || !node.data.trim() || node.parentElement.closest('[data-key], script')) continue;
      node[SOURCE] = node.data.trim();
      node.pad = node.data.match(/^\s*|\s*$/g).map((space) => (space ? ' ' : ''));
    }
    const [before, after] = node.pad ?? ['', ''];
    node.data = before + t(node[SOURCE]) + after;
  }
  for (const name of ATTRIBUTES) {
    for (const element of document.querySelectorAll(`[${name}]`)) {
      const saved = (element[SOURCE] ??= {});
      if (translatePage.done && saved[name] === undefined) continue;
      saved[name] ??= element.getAttribute(name);
      element.setAttribute(name, t(saved[name]));
    }
  }
  translatePage.done = true;
  for (const element of document.querySelectorAll('.sign, h1')) fit(element);
}

/** Levhadaki yazı uzun dillerde de levhaya sığar. */
export function fit(element) {
  if (!element.matches('.sign, h1')) return;
  element.style.removeProperty('--fit');
  const { paddingLeft, paddingRight } = getComputedStyle(element);
  const room = element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  if (room <= 0) return; // görünmüyor; açılınca yeniden ölçülür
  const range = document.createRange();
  range.selectNodeContents(element);
  const width = range.getBoundingClientRect().width / (element.currentCSSZoom ?? 1);
  if (width > room) element.style.setProperty('--fit', (room / width).toFixed(3));
}
