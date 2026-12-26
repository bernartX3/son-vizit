// Cloudflare'ın hesapsız tüneli: odayı kuranın bilgisayarına modem ayarı
// yapmadan dışarıdan ulaşılır. Yalnız verilen kapıyı açar.

import { spawn } from 'node:child_process';

import { named } from './named.js';

const ADDRESS = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;
const REGISTERED = /Registered tunnel connection/;
const FAILED = 'Davet hattı açılamadı. İnternetini denetle ve yeniden dene.';

export class Tunnel {
  /** @param {{command:string, args?:string[], port:number, within?:number, known?:(host:string) => Promise<void>}} options */
  constructor({ command, args = [], port, within = 30_000, known = named }) {
    Object.assign(this, { command, args, port, within, known });
    this.child = null;
    this.address = null;
  }

  /** Açıksa aynı adresi verir; düşmüşse yenisini açar. */
  open() {
    this.address ??= this.#start();
    return this.address;
  }

  close() {
    this.child?.kill();
    this.child = null;
    this.address = null;
  }

  #start() {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, [...this.args, 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${this.port}`], {
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
      });
      this.child = child;
      const timer = setTimeout(() => fail('zaman aşımı'), this.within);
      const fail = (reason) => {
        clearTimeout(timer);
        child.kill();
        if (this.child === child) this.child = this.address = null;
        reject(Object.assign(new Error(FAILED), { reason: `${reason}\n${log}` }));
      };

      let log = '';
      let ready = false;
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (text) => {
        if (ready) return;
        log += text;
        // Adres, bağlantı kurulmadan önce yazılır; o anda açılırsa hata sayfası gelir.
        const address = ADDRESS.exec(log)?.[0];
        if (!address || !REGISTERED.test(log)) return;
        ready = true;
        log = '';
        clearTimeout(timer);
        resolve(this.known(new URL(address).host).then(() => address));
      });
      child.on('error', (error) => fail(error.message));
      child.on('exit', (code) => fail(`tünel kapandı (${code})`));
    });
  }
}
