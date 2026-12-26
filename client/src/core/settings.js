// Tarayıcıda saklanan oyuncu ayarları.

import { defaultKeys, readKeys } from './keys.js';
import { shell } from './shell.js';

const KEY = 'son-vizit.ayarlar';

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULTS = {
  name: '',
  language: '', // boş: işletim sisteminin dili
  volume: 0.8,
  ambience: 1, // uğultu, rüzgâr ve uzak sesler
  scares: 1, // ani korkutma sesleri
  sensitivity: 1,
  invertY: false,
  crouchHold: false, // çömelme tuşu basılı tutulunca
  sprintToggle: false, // koşma tuşuna bir kez basınca
  brightness: 1,
  fov: 72,
  frameLimit: '0', // saniyede kare; 0: ekranın hızı
  fullscreen: shell !== null, // programda oyun tam ekran açılır
  showFps: false,
  hudScale: 1,
  effects: !still, // korku ve yaralanmada ekranın dalgalanması
  quality: 'orta',
  micMode: 'kapali', // 'kapali' | 'bas' (tuşa basılıyken) | 'acik' (konuşunca)
  micTalk: 'bas', // lobideki düğme mikrofonu bu biçimle açar
  micDevice: '', // boş: işletim sisteminin seçtiği
  micGain: 1,
  micSense: 0.8, // otomatik açılma: 1 fısıltıda, 0 yalnız yüksek seste
  micLoud: 6, // dB: olağan konuşmanın bu kadar üstünü Başhekim duyar
  output: '', // kulaklık ya da hoparlör; boş: işletim sisteminin seçtiği
  voiceVolume: 1,
  voiceNear: true, // maçta ses arkadaşın bulunduğu yerden gelir
  discord: true, // masaüstü: oynadığı Discord'da görünsün
  headBob: !still,
};

export function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    // Bozuk kayıt ya da kapalı depolama: varsayılanlar yeter.
  }
  const settings = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    if (typeof saved[key] === typeof DEFAULTS[key]) settings[key] = saved[key];
  }
  settings.keys = readKeys(saved.keys);
  return settings;
}

/** Ad ve dil dışında her şeyi ilk hâline getirir. */
export function resetSettings(settings) {
  const { name, language } = settings;
  Object.assign(settings, DEFAULTS, { name, language, keys: defaultKeys() });
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Gizli pencerede depolama kapalı olabilir; ayar bu oturumda yine geçerli.
  }
}
