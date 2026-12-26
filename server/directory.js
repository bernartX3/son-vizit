// Kısa kodun rehberi: odayı kuranın tünel adresini, arkadaşının yalnız dört
// harfle bulabileceği yere bırakır. Kendi merkezî sunucumuz olmadığı için açık
// ve hesapsız ntfy.sh kullanılır. Orada ne kod ne adres okunur: konu adı kodun
// özeti, içerik koddan türetilen anahtarla şifreli metindir.

import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

import { isTunnel } from '../shared/invite.js';
import { CODE_LENGTH, CODE_LETTERS } from '../shared/protocol.js';

const SERVICE = 'https://ntfy.sh';
const SALT = 'son-vizit-rehberi-1';
const KEPT = '12h'; // hizmet iletileri bu kadar saklar
const RENEW = 3 * 60 * 60 * 1000; // ms: uzun süren gecede kayıt düşmesin
const WITHIN = 7000; // ms
const SETTLE = 6000; // ms: hizmet yazılanı bir iki saniye sonra gösterir
const CLOSED = 'kapandi';
const CODE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);
const derive = promisify(scrypt);

export function isCode(text) {
  return typeof text === 'string' && CODE.test(text);
}

export class Directory {
  /** @param {{service?:string, fetch?:typeof fetch}} options */
  constructor({ service = SERVICE, fetch = globalThis.fetch } = {}) {
    Object.assign(this, { service, fetch });
    this.listed = null; // { code, url }
    this.timer = null;
  }

  /** Adresi kodun altına yazar; oda açık kaldıkça tazeler. */
  async list(code, url) {
    if (this.listed?.code === code && this.listed.url === url) return;
    if (this.listed && this.listed.code !== code) this.#write(this.listed.code, CLOSED).catch(() => {});
    await this.#write(code, url);
    await this.#settled(code, url);
    this.listed = { code, url };
    clearInterval(this.timer);
    this.timer = setInterval(() => this.#write(code, url).catch(() => {}), RENEW);
    this.timer.unref();
  }

  /** @returns {Promise<string|null>} odanın adresi; kayıt yoksa ya da oda kapandıysa null */
  async find(code) {
    const { topic, key } = await secrets(code);
    const reply = await this.#ask(`${this.service}/${topic}/json?poll=1&since=${KEPT}`);
    const lines = (await reply.text()).split('\n').filter(Boolean);
    for (const line of lines.reverse()) {
      const text = open(line, key);
      if (text === CLOSED) return null;
      if (text && isTunnel(text)) return text;
    }
    return null;
  }

  /** Kod söylenmeden önce gerçekten bulunabildiğine bakar. */
  async #settled(code, url) {
    const end = performance.now() + SETTLE;
    while (await this.find(code) !== url) {
      if (performance.now() > end) throw new Error('Rehber yazılanı göstermiyor');
      await sleep(500);
    }
  }

  /** Oda kapandı: kod artık bir yere çıkmaz. */
  async close() {
    clearInterval(this.timer);
    const { listed } = this;
    this.listed = null;
    if (listed) await this.#write(listed.code, CLOSED).catch(() => {});
  }

  async #write(code, text) {
    const { topic, key } = await secrets(code);
    await this.#ask(`${this.service}/${topic}`, { method: 'POST', body: seal(text, key), headers: { firebase: 'no' } });
  }

  async #ask(url, options = {}) {
    const reply = await this.fetch(url, { ...options, signal: AbortSignal.timeout(WITHIN) });
    if (!reply.ok) throw new Error(`Rehber ${reply.status}`);
    return reply;
  }
}

/** Yavaş türetme: bütün kodları tek tek denemek pahalı olsun. */
async function secrets(code) {
  const bytes = await derive(code, SALT, 48);
  return { topic: `sv${bytes.subarray(0, 16).toString('hex')}`, key: bytes.subarray(16) };
}

function seal(text, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** Konuya başkası da yazabilir: anahtarla açılmayan her şey yok sayılır. */
function open(line, key) {
  try {
    const { event, message } = JSON.parse(line);
    if (event !== 'message') return null;
    const bytes = Buffer.from(message, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return decipher.update(bytes.subarray(28), undefined, 'utf8') + decipher.final('utf8');
  } catch {
    return null;
  }
}
