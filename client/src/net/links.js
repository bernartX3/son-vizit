// Oturumun odayla konuştuğu iki yol: aynı sekmedeki oda ya da sunucudaki oda.

import { NavGrid } from '../../../shared/nav.js';
import { Room, ROOM_DT } from '../../../shared/game/room.js';
import { EVENT } from '../../../shared/protocol.js';

class Link {
  onGame = () => {};
  onSnapshot = () => {};
  onMatch = () => {};
  send() {}
  update() {}
  close() {}
}

let nav = null; // ızgara pahalı, harita değişmez: bir kez kurulur

/** Yol ızgarasını önceden kurar ki tek kişilik oyun beklemeden açılsın. */
export function prepareLocal(level) {
  nav ??= new NavGrid(level);
}

/** Tek başına oyun: oda tarayıcıda döner, sunucu gerekmez. */
export class LocalLink extends Link {
  /** @param {{random?:() => number, intro?:boolean}} options intro: hikâyeli açılış oynansın */
  constructor(level, name, { random = Math.random, intro = false } = {}) {
    super();
    prepareLocal(level);
    this.room = new Room({ level, nav, random, emit: (to, type, data) => this.onGame(type, data) });
    this.room.start([{ id: 'p1', name, color: 0 }], { intro });
    this.match = { you: 'p1', state: this.room.fullState() };
    this.wait = 0;
  }

  send(packet) {
    this.room.input('p1', packet);
  }

  /** @param {number} strain mikrofondaki gürlük */
  speak(strain) {
    this.room.speak('p1', strain);
  }

  update(dt) {
    this.wait += dt;
    while (this.wait >= ROOM_DT && !this.room.result) {
      this.wait -= ROOM_DT;
      this.room.tick();
      this.onSnapshot(this.room.snapshotFor('p1'));
    }
  }
}

export class RemoteLink extends Link {
  constructor(socket) {
    super();
    this.socket = socket;
    this.handlers = {
      [EVENT.GAME]: (type, data) => this.onGame(type, data),
      [EVENT.SNAPSHOT]: (snap) => this.onSnapshot(snap),
    };
    for (const [event, handler] of Object.entries(this.handlers)) socket.on(event, handler);
  }

  send(packet) {
    // Kopukken biriken eski girdiler geri dönünce oynatılmasın.
    if (this.socket.connected) this.socket.emit(EVENT.INPUT, packet);
  }

  close() {
    for (const [event, handler] of Object.entries(this.handlers)) this.socket.off(event, handler);
  }
}
