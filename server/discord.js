// Discord'daki "oynuyor" bilgisi. Discord masaüstü programı aynı bilgisayarda bir
// adlı boru açar; oyun oradan ne yaptığını söyler. Discord kapalıysa arada bir
// yeniden bakılır, oyun hiçbir şey fark etmez.

import { connect } from 'node:net';

const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };
const RETRY = 20_000; // ms: Discord sonradan açılabilir
const GAP = 4_000; // ms: Discord 20 saniyede beşten fazla değişikliği yok sayar
const REJECTED = new Set([4000, 4004]); // tanınmayan uygulama ya da sürüm: yeniden denemek boşuna
const LIMIT = 64 * 1024;

export const PIPES = Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);

export class DiscordPresence {
  /** @param {{appId:string, pipes?:string[], retry?:number, gap?:number, onError?:(error:Error) => void}} options */
  constructor({ appId, pipes = PIPES, retry = RETRY, gap = GAP, onError = () => {} }) {
    Object.assign(this, { appId, pipes, retry, gap, onError });
    this.activity = null;
    this.socket = null;
    this.ready = false;
    this.sentAt = -Infinity;
    this.nonce = 0;
  }

  /** @param {object|null} activity null: bilgiyi kaldırır */
  set(activity) {
    this.activity = activity;
    if (this.ready) this.#send();
    else if (activity && !this.socket && !this.waiting) this.#open(0);
  }

  close() {
    this.closed = true;
    clearTimeout(this.waiting);
    clearTimeout(this.sending);
    this.socket?.destroy(); // boru kapanınca Discord bilgiyi kendisi siler
  }

  #open(index) {
    if (this.closed) return;
    this.waiting = null;
    if (index >= this.pipes.length) return this.#later();
    const socket = connect(this.pipes[index]);
    this.socket = socket;
    let opened = false;
    let buffer = Buffer.alloc(0);
    socket.once('connect', () => {
      opened = true;
      this.#write(OP.HANDSHAKE, { v: 1, client_id: this.appId });
    });
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const size = buffer.readUInt32LE(4);
        if (size > LIMIT) return socket.destroy();
        if (buffer.length < 8 + size) return;
        this.#receive(buffer.readUInt32LE(0), buffer.subarray(8, 8 + size));
        buffer = buffer.subarray(8 + size);
      }
    });
    socket.on('error', () => {}); // ardından 'close' gelir
    socket.once('close', () => {
      this.ready = false;
      this.socket = null;
      if (opened) this.#later();
      else this.#open(index + 1);
    });
  }

  #later() {
    if (this.closed || this.waiting) return;
    this.waiting = setTimeout(() => this.#open(0), this.retry);
    this.waiting.unref();
  }

  #receive(op, body) {
    let message;
    try {
      message = JSON.parse(body.toString('utf8'));
    } catch {
      return this.socket.destroy();
    }
    if (op === OP.PING) this.#write(OP.PONG, message);
    else if (op === OP.CLOSE) {
      this.onError(new Error(`Discord bağlantıyı kapattı: ${message.code} ${message.message}`));
      if (REJECTED.has(message.code)) this.close();
    } else if (op === OP.FRAME && message.evt === 'READY') {
      this.ready = true;
      this.#send();
    } else if (op === OP.FRAME && message.evt === 'ERROR') {
      this.onError(new Error(`Discord bilgiyi kabul etmedi: ${message.data?.message}`));
    }
  }

  /** Sık değişen bilgide yalnız sonuncusu gider. */
  #send() {
    if (this.sending) return;
    this.sending = setTimeout(() => {
      this.sending = null;
      if (!this.ready) return;
      this.sentAt = performance.now();
      const args = { pid: process.pid, activity: this.activity ?? undefined };
      this.#write(OP.FRAME, { cmd: 'SET_ACTIVITY', args, nonce: String(this.nonce += 1) });
    }, Math.max(0, this.sentAt + this.gap - performance.now()));
    this.sending.unref();
  }

  #write(op, data) {
    const body = Buffer.from(JSON.stringify(data));
    const head = Buffer.alloc(8);
    head.writeUInt32LE(op, 0);
    head.writeUInt32LE(body.length, 4);
    this.socket.write(Buffer.concat([head, body]));
  }
}
