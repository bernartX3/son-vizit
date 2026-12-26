// Oda kodlu lobi ve maç döngüsü. Oyun kuralı bilmez: kuralların hepsi Room'dadır.

import { randomInt, randomUUID } from 'node:crypto';

import { MAX_PLAYERS, Room, ROOM_DT } from '../shared/game/room.js';
import { CODE_LENGTH, CODE_LETTERS, EVENT, NAME_LENGTH } from '../shared/protocol.js';
import { voiceLevel } from '../shared/voice.js';

const SEAT_KEPT = { lobby: 15_000, playing: 60_000 }; // kopan oyuncunun yeri ne kadar tutulur (ms)
const VOICE_BACKLOG = 40; // hattı yavaş oyuncuda bekleyen paket bunu geçerse konuşma atlanır, oyun bilgisi gecikmez
const GONE = new Set(['dead', 'escaped']);
const MAX_LAG = 250; // döngü bundan fazla geride kalırsa yetişmeye çalışmaz (ms)

export class LobbyError extends Error {}

/** Bütün odalar. Harita ve yol ızgarası değişmez veridir, odalar paylaşır. */
export class Lobbies {
  constructor({ io, level, nav, maxLobbies = 100, seatKept = SEAT_KEPT, intro = true }) {
    Object.assign(this, { io, level, nav, maxLobbies, seatKept, intro });
    this.byCode = new Map();
  }

  create(socket, name) {
    if (this.byCode.size >= this.maxLobbies) throw new LobbyError('Sunucu dolu. Biraz sonra yeniden dene.');
    const lobby = new Lobby(this, this.#freeCode());
    this.byCode.set(lobby.code, lobby);
    return lobby.join(socket, name);
  }

  join(socket, code, name) {
    return this.#find(code).join(socket, name);
  }

  resume(socket, code, token) {
    return this.#find(code).resume(socket, token);
  }

  drop(lobby) {
    this.byCode.delete(lobby.code);
  }

  close() {
    for (const lobby of this.byCode.values()) lobby.dispose();
    this.byCode.clear();
  }

  #find(code) {
    const lobby = typeof code === 'string' ? this.byCode.get(code.trim().toLocaleUpperCase('en')) : null;
    if (!lobby) throw new LobbyError('Bu kodla açık bir oda yok.');
    return lobby;
  }

  #freeCode() {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
      if (!this.byCode.has(code)) return code;
    }
  }
}

class Lobby {
  constructor(lobbies, code) {
    this.lobbies = lobbies;
    this.code = code;
    this.members = new Map(); // id -> { id, token, name, color, ready, socket, timer }
    this.host = null;
    this.match = null;
    this.loop = null;
    this.nextId = 1;
  }

  get state() {
    return this.match ? 'playing' : 'lobby';
  }

  // ---------- Üyeler ----------

  join(socket, name) {
    if (this.match) throw new LobbyError('Maç başladı. Bitince katılabilirsin.');
    if (this.members.size >= MAX_PLAYERS) throw new LobbyError('Oda dolu.');
    const used = new Set([...this.members.values()].map((m) => m.color));
    const member = {
      id: `p${this.nextId++}`,
      token: randomUUID(),
      name: this.#uniqueName(cleanName(name)),
      color: [0, 1, 2, 3].find((c) => !used.has(c)),
      ready: false,
      socket: null,
      timer: null,
    };
    this.members.set(member.id, member);
    this.host ??= member.id;
    return this.#seat(socket, member);
  }

  resume(socket, token) {
    const member = [...this.members.values()].find((m) => m.token === token);
    if (!member) throw new LobbyError('Yerin doldu. Odaya yeniden katıl.');
    return this.#seat(socket, member);
  }

  /** Soketi üyeye bağlar; üyenin eski soketi varsa yerini bırakır. */
  #seat(socket, member) {
    clearTimeout(member.timer);
    if (member.socket && member.socket !== socket) {
      member.socket.data.seat = null;
      member.socket.disconnect(true);
    }
    member.socket = socket;
    socket.data.seat = { lobby: this, member };
    socket.join(this.code);
    this.match?.setAway(member.id, false);
    this.#announce();
    return { code: this.code, token: member.token, you: member.id, match: this.#matchFor(member) };
  }

  /** Bağlantı koptu: yer bir süre tutulur. */
  disconnected(member) {
    member.socket = null;
    member.ready = false;
    this.match?.setAway(member.id, true);
    if (this.host === member.id) this.#passHost();
    member.timer = setTimeout(() => this.leave(member), this.lobbies.seatKept[this.state]);
    this.#announce();
  }

  leave(member) {
    clearTimeout(member.timer);
    if (!this.members.delete(member.id)) return;
    if (member.socket) {
      member.socket.leave(this.code);
      member.socket.data.seat = null;
    }
    this.match?.remove(member.id);
    if (this.members.size === 0) {
      this.dispose();
      this.lobbies.drop(this);
      return;
    }
    if (this.host === member.id) this.#passHost();
    this.#announce();
  }

  #passHost() {
    const members = [...this.members.values()];
    this.host = (members.find((m) => m.socket) ?? members[0])?.id ?? null;
  }

  #uniqueName(name) {
    const taken = new Set([...this.members.values()].map((m) => m.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) {
      const suffix = ` ${i}`;
      const candidate = name.slice(0, NAME_LENGTH - suffix.length) + suffix;
      if (!taken.has(candidate)) return candidate;
    }
  }

  // ---------- Lobi ----------

  setReady(member, ready) {
    if (this.match) return;
    member.ready = ready === true;
    this.#announce();
  }

  start(member) {
    if (this.match) throw new LobbyError('Maç zaten başladı.');
    if (member.id !== this.host) throw new LobbyError('Maçı oda sahibi başlatır.');
    const members = [...this.members.values()];
    if (members.some((m) => m.id !== this.host && !m.ready)) throw new LobbyError('Herkes hazır değil.');

    const { io, level, nav, intro } = this.lobbies;
    this.match = new Room({
      level,
      nav,
      random: Math.random,
      emit: (to, type, data) => {
        if (to === null) io.to(this.code).emit(EVENT.GAME, type, data);
        else this.members.get(to)?.socket?.emit(EVENT.GAME, type, data);
      },
    });
    this.match.start(members.map(({ id, name, color }) => ({ id, name, color })), { intro });
    for (const m of members) m.socket?.emit(EVENT.MATCH, this.#matchFor(m));
    this.#announce();
    this.#runLoop();
  }

  #matchFor(member) {
    return this.match ? { you: member.id, state: this.match.fullState() } : null;
  }

  #announce() {
    this.lobbies.io.to(this.code).emit(EVENT.LOBBY, {
      code: this.code,
      host: this.host,
      state: this.state,
      members: [...this.members.values()].map(({ id, name, color, ready, socket }) => ({ id, name, color, ready, away: !socket })),
    });
  }

  // ---------- Konuşma ----------

  /** Sesi odadakilere iletir. Maçtan düşenler birbirini duyar, oynayanlara ses veremez. */
  relayVoice(speaker, packet) {
    this.match?.speak(speaker.id, voiceLevel(packet));
    const gone = this.#isGone(speaker);
    for (const member of this.members.values()) {
      if (member === speaker || !member.socket || (gone && !this.#isGone(member))) continue;
      if (member.socket.conn.writeBuffer.length < VOICE_BACKLOG) member.socket.emit(EVENT.VOICE, speaker.id, packet);
    }
  }

  /** Dönüş yolunda herkes arabadadır, birbirini duyar. */
  #isGone(member) {
    return !this.match?.intro?.homeward && GONE.has(this.match?.players.get(member.id)?.body.status);
  }

  // ---------- Maç ----------

  /** Zamanlayıcı hassas değildir; hedef saat tutularak ortalama hız doğru kalır. */
  #runLoop() {
    const period = ROOM_DT * 1000;
    let due = performance.now() + period;
    const beat = () => {
      const now = performance.now();
      if (now - due > MAX_LAG) due = now;
      while (due <= now) {
        due += period;
        this.match.tick();
        if (this.match.result) {
          this.#finish();
          return;
        }
      }
      for (const { id, socket } of this.members.values()) {
        if (socket && this.match.players.has(id)) socket.volatile.emit(EVENT.SNAPSHOT, this.match.snapshotFor(id));
      }
      this.loop = setTimeout(beat, Math.max(1, due - performance.now()));
    };
    this.loop = setTimeout(beat, period);
  }

  #finish() {
    this.match = null;
    for (const member of this.members.values()) member.ready = false;
    this.#announce();
  }

  dispose() {
    clearTimeout(this.loop);
    for (const member of this.members.values()) clearTimeout(member.timer);
    this.match = null;
  }
}

function cleanName(name) {
  const text = typeof name === 'string' ? name.normalize('NFC').replace(/[\p{C}\p{Z}]+/gu, ' ').trim() : '';
  return [...text].slice(0, NAME_LENGTH).join('').trim() || 'Nöbetçi';
}
