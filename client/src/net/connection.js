// Sunucu bağlantısı ve odadaki yer. Bağlantı koparsa socket.io yeniden bağlanır,
// burası da saklanan jetonla oyuncuyu yerine oturtur.

import { io } from 'socket.io-client';

import { EVENT, PROTOCOL_VERSION } from '@shared/protocol.js';

const PING_EVERY = 2000;
const REPLY_WITHIN = 6000;
const REACH_WITHIN = 20000; // yeni açılan hattın adı birkaç saniye bulunamayabilir
const SEAT_KEPT = 60000; // sunucu kopan oyuncunun yerini en çok bu kadar tutar
const SEAT_KEY = 'son-vizit.yer';

export class Connection {
  constructor() {
    this.seat = readSeat(); // { code, token, you, url }
    this.status = { connected: false, latency: null, error: null };
    this.onStatus = () => {};
    this.onLobby = () => {}; // (lobi)
    this.onMatch = () => {}; // ({ you, state })
    this.onSeat = () => {}; // (soket): odaya oturuldu ya da dönüldü
    this.onSeatLost = () => {}; // (neden)

    // Boşsa sayfanın kendi adresi (geliştirmede Vite vekili, tek sunuculu yayında sunucunun kendisi).
    this.url = undefined;
    this.socket = null;
    this.giveUp = null;
    setInterval(() => this.#measure(), PING_EVERY);
  }

  /** Oturulan yer varsa onun sunucusuna, yoksa verilene bağlanmaya başlar. */
  open(url) {
    this.#attach(this.seat?.url ?? url);
  }

  /** Verilen sunucuya bağlanır ve bağlantıyı bekler. */
  async reach(url) {
    if (this.socket?.connected && this.url === url) return;
    this.#attach(url);
    const { socket } = this;
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Odaya ulaşılamadı. Daveti gönderen kişinin oyunu açık mı?')), REACH_WITHIN);
        socket.once('connect', () => { clearTimeout(timer); resolve(); });
        socket.on('connect_error', (error) => {
          if (socket.active) return; // yeniden deniyor
          clearTimeout(timer);
          reject(error);
        });
      });
    } catch (error) {
      if (this.socket === socket) this.close();
      throw error;
    }
  }

  close() {
    clearTimeout(this.giveUp);
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.#setStatus({ connected: false, latency: null, error: null });
  }

  #attach(url) {
    this.close();
    this.url = url;
    const socket = io(url, {
      auth: { protocol: PROTOCOL_VERSION },
      transports: ['websocket', 'polling'],
      tryAllTransports: true, // WebSocket engelliyse polling'e düş
      reconnectionDelayMax: 8000,
      forceNew: true,
    });
    this.socket = socket;
    socket.on('connect', () => {
      clearTimeout(this.giveUp);
      this.#setStatus({ connected: true, error: null });
      this.#measure();
      if (this.seat) this.#resume();
    });
    socket.on('disconnect', (reason) => {
      this.#setStatus({ connected: false });
      const closed = reason === 'io server disconnect';
      if (this.seat && closed) this.#lose('Oda kapandı.');
      else if (this.seat) this.giveUp = setTimeout(() => this.#lose('Odaya yeniden bağlanılamadı.'), SEAT_KEPT);
      // Sunucunun kapattığı bağlantıyı socket.io kendiliğinden yenilemez.
      if (closed && this.socket === socket) socket.connect();
    });
    socket.on('connect_error', (error) => {
      // Sunucu bilerek reddettiyse (sürüm farkı) kendi cümlesini göster.
      this.#setStatus({ connected: false, error: socket.active ? null : error.message });
    });
    socket.on(EVENT.LOBBY, (lobby) => this.onLobby(lobby));
    socket.on(EVENT.MATCH, (match) => this.onMatch(match));
  }

  #lose(reason) {
    this.#keepSeat(null);
    this.onSeatLost(reason);
  }

  async create(name) {
    return this.#sit(EVENT.CREATE, { name });
  }

  async join(code, name) {
    return this.#sit(EVENT.JOIN, { code, name });
  }

  ready(ready) {
    return this.#ask(EVENT.READY, { ready });
  }

  start() {
    return this.#ask(EVENT.START);
  }

  async leave() {
    this.#keepSeat(null);
    if (this.socket?.connected) await this.#ask(EVENT.LEAVE).catch(() => {});
  }

  async #sit(event, data) {
    if (this.socket?.active && !this.socket.connected) await this.#online();
    const { code, token, you, match } = await this.#ask(event, data);
    this.#keepSeat({ code, token, you, url: this.url });
    this.onSeat(this.socket);
    if (match) this.onMatch(match);
  }

  /** Sayfa yeni açıldıysa bağlantı yoldadır: düğmeye erken basan hata görmesin. */
  #online() {
    const { socket } = this;
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        socket.off('connect', done);
        resolve();
      };
      const timer = setTimeout(done, REPLY_WITHIN);
      socket.on('connect', done);
    });
  }

  async #resume() {
    try {
      await this.#sit(EVENT.RESUME, { code: this.seat.code, token: this.seat.token });
    } catch (error) {
      if (!this.socket.connected) return; // yeniden koptu; sonraki bağlanışta denenir
      this.#lose(error.message);
    }
  }

  /** Onaylı istek; sunucunun söylediği hata Error olarak fırlar. */
  async #ask(event, data = {}) {
    if (!this.socket?.connected) throw new Error('Sunucuya bağlı değilsin. Bağlantı gelince yeniden dene.');
    let reply;
    try {
      reply = await this.socket.timeout(REPLY_WITHIN).emitWithAck(event, data);
    } catch {
      throw new Error('Sunucu yanıt vermedi. Yeniden dene.');
    }
    if (!reply.ok) throw new Error(reply.error);
    return reply;
  }

  #keepSeat(seat) {
    this.seat = seat;
    try {
      if (seat) sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat));
      else sessionStorage.removeItem(SEAT_KEY);
    } catch {
      // Depolama kapalıysa yalnız sayfa yenilemede yer kaybedilir.
    }
  }

  #setStatus(change) {
    Object.assign(this.status, change);
    this.onStatus(this.status);
  }

  async #measure() {
    if (!this.socket?.connected) return;
    const sent = performance.now();
    try {
      await this.socket.timeout(4000).emitWithAck(EVENT.PING);
      this.#setStatus({ latency: Math.round(performance.now() - sent) });
    } catch {
      // Yanıt gelmedi; kopma olduysa 'disconnect' zaten bildirir.
    }
  }
}

function readSeat() {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT_KEY));
    return typeof seat?.code === 'string' && typeof seat.token === 'string' ? seat : null;
  } catch {
    return null;
  }
}
