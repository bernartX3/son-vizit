// Davet: arkadaşa dört harfli kod söylenir. Kodun rehberine ulaşılamazsa tünel
// adresi ile kodu birlikte taşıyan bağlantı kullanılır; o tarayıcıda da açılır.

import { CODE_LENGTH, CODE_LETTERS } from './protocol.js';

const INVITE = new RegExp(`https://([a-z0-9-]+)\\.trycloudflare\\.com/?\\?oda=([a-z]{${CODE_LENGTH}})(?![a-z])`, 'i');

const TUNNEL = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
const BARE = new RegExp(`(?<![${CODE_LETTERS}])[${CODE_LETTERS}]{${CODE_LENGTH}}(?![${CODE_LETTERS}])`, 'g');

export function isTunnel(url) {
  return TUNNEL.test(url);
}

/** Yazılan ya da yapıştırılan metindeki kod: "TGVU", "kod: tgvu", "T G V U". Emin olunamazsa null. */
export function readCode(text) {
  const upper = String(text ?? '').toLocaleUpperCase('en');
  const whole = upper.replace(/[\s-]/g, '');
  if (new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`).test(whole)) return whole;
  return (upper.match(BARE) ?? []).at(-1) ?? null;
}

export function makeInvite(url, code) {
  return `${url}/?oda=${code}`;
}

/** Sohbetten kopyalanan metnin içindeki daveti bulur; yalnız tünel adresleri kabul edilir. */
export function readInvite(text) {
  const match = INVITE.exec(String(text));
  return match && { url: `https://${match[1].toLowerCase()}.trycloudflare.com`, code: match[2].toLocaleUpperCase('en') };
}
