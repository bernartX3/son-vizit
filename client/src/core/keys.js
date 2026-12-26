// Oyuncunun değiştirebildiği tuşlar. Klavye harfe değil tuşun yerine göre
// saklanır (event.code), fare düğmeleri "Mouse2" gibi yazılır.

import { t } from './language.js';
import { shell } from './shell.js';

export const ACTIONS = Object.freeze([
  { id: 'ileri', label: 'İleri', code: 'KeyW' },
  { id: 'geri', label: 'Geri', code: 'KeyS' },
  { id: 'sol', label: 'Sola', code: 'KeyA' },
  { id: 'sag', label: 'Sağa', code: 'KeyD' },
  { id: 'kos', label: 'Koş', code: 'ShiftLeft' },
  { id: 'comel', label: 'Çömel', code: 'KeyC' },
  { id: 'etkiles', label: 'Aç, al, saklan', code: 'KeyE' },
  { id: 'fener', label: 'Fener', code: 'KeyF' },
  { id: 'pil', label: 'Pil değiştir', code: 'KeyR' },
  { id: 'ilac', label: 'İlaç iç', code: 'KeyQ' },
  { id: 'konus', label: 'Bas konuş', code: 'KeyV' },
]);

const NAMES = {
  ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Space: 'Boşluk', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps Lock', Backspace: 'Geri sil',
  ArrowUp: 'Yukarı ok', ArrowDown: 'Aşağı ok', ArrowLeft: 'Sol ok', ArrowRight: 'Sağ ok',
  Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
  NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num ,',
  Mouse1: 'Orta tık', Mouse2: 'Sağ tık', Mouse3: 'Yan tuş 1', Mouse4: 'Yan tuş 2',
};
let layout = null; // klavye düzeni: tuşun yeri -> üstünde yazan harf

export const defaultKeys = () => Object.fromEntries(ACTIONS.map(({ id, code }) => [id, code]));

/** Olayın tuşu. İki Shift tek tuş sayılır, iki Ctrl de. */
export function keyOf(event) {
  if (event.button !== undefined) return `Mouse${event.button}`;
  return { ShiftRight: 'ShiftLeft', ControlRight: 'ControlLeft' }[event.code] ?? event.code;
}

/** Tuş atanamıyorsa nedeni, atanabiliyorsa null. */
export function refusal(code) {
  if (!code || code === 'Unidentified') return 'Bu tuş okunamadı, başka bir tuş dene.';
  if (/^(Alt|Meta|ContextMenu|OS)/.test(code)) return 'Bu tuşu Windows kullanıyor, başka bir tuş dene.';
  if (code === 'F3' || code === 'F11') return 'Bu tuş oyunda başka işe ayrılmış, başka bir tuş dene.';
  if (!shell && code.startsWith('Control')) return 'Ctrl olmaz: Ctrl ve W birlikte pencereyi kapatır.';
  if (!shell && /^F\d+$/.test(code)) return 'F tuşlarını tarayıcı kullanıyor, başka bir tuş dene.';
  if (code === 'Escape' || code === 'Mouse0') return 'Bu tuş menü için ayrılmış.';
  return null;
}

/**
 * Tuşu işe bağlar. Tuş başka işteyse ikisi yer değiştirir: hiçbir iş tuşsuz kalmaz.
 * @returns {string|null} tuşu değişen öteki iş
 */
export function assign(keys, action, code) {
  const other = ACTIONS.find(({ id }) => id !== action && keys[id] === code)?.id ?? null;
  if (other) keys[other] = keys[action];
  keys[action] = code;
  return other;
}

/** Kayıttan okur; eksik, bozuk ya da çakışan kayıtta varsayılanlara döner. */
export function readKeys(saved) {
  const keys = defaultKeys();
  for (const { id } of ACTIONS) {
    if (typeof saved?.[id] === 'string' && refusal(saved[id]) === null) keys[id] = saved[id];
  }
  return new Set(Object.values(keys)).size === ACTIONS.length ? keys : defaultKeys();
}

/** Harfler klavyenin üstünde yazdığı gibi görünsün diye düzeni okur. */
export async function loadLayout() {
  layout = await globalThis.navigator?.keyboard?.getLayoutMap?.().catch(() => null) ?? null;
}

export function keyName(code) {
  if (NAMES[code]) return t(NAMES[code]);
  if (/^Numpad\d$/.test(code)) return `Num ${code.at(-1)}`;
  if (/^Mouse\d+$/.test(code)) return t('Fare {n}', { n: Number(code.slice(5)) + 1 });
  const printed = layout?.get(code) ?? code.replace(/^(Key|Digit)/, '');
  // Türkçe klavyede i ile ı ayrı tuşlardır, ötekilerde ı yoktur.
  return layout?.get('KeyI') === 'ı' ? printed.toLocaleUpperCase('tr') : printed.toUpperCase();
}
