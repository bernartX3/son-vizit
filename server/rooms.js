// Oda sunucusu. `npm run build` yapılmışsa istemciyi de kendisi sunar; böylece
// tek adres yeter.

import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

import { buildHospital } from '../shared/level/hastane.js';
import { NavGrid } from '../shared/nav.js';
import { EVENT, PROTOCOL_VERSION } from '../shared/protocol.js';
import { isVoice, VOICE } from '../shared/voice.js';
import { Lobbies, LobbyError } from './lobby.js';
import { createStaticHandler } from './static.js';

const LOBBY_CALLS = { burst: 12, perSecond: 2 }; // soket başına oda işlemi sınırı (kod denemeye karşı)
const FAREWELL = 150; // ms: kapanma haberinin gitmesi için
const DIST = fileURLToPath(new URL('../dist', import.meta.url));

export function startServer({ port = 3100, host, origins = [], dist = DIST, level = buildHospital(), seatKept, intro = true } = {}) {
  const serveStatic = createStaticHandler(dist);
  const http = createServer((request, response) => {
    if (request.url === '/saglik') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true, protocol: PROTOCOL_VERSION, players: io.engine.clientsCount, rooms: lobbies.byCode.size }));
      return;
    }
    serveStatic(request, response);
  });

  const io = new Server(http, {
    cors: origins.length > 0 ? { origin: origins } : undefined,
    maxHttpBufferSize: 16 * 1024, // oyun paketleri küçüktür
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  io.use((socket, next) => {
    const ok = socket.handshake.auth?.protocol === PROTOCOL_VERSION;
    next(ok ? undefined : new Error('Sürüm uyuşmuyor. Sayfayı yenile.'));
  });

  const lobbies = new Lobbies({ io, level, nav: new NavGrid(level), seatKept, intro });
  io.on('connection', (socket) => bindSocket(socket, lobbies));

  return new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, () => resolve({ io, port: http.address().port, close }));
  });

  async function close() {
    lobbies.close();
    // io.close() hattı habersiz keser, oyuncular boşuna yeniden bağlanmayı dener.
    io.disconnectSockets();
    if (io.engine.clientsCount > 0) await new Promise((flushed) => { setTimeout(flushed, FAREWELL); });
    await io.close();
  }
}

function bindSocket(socket, lobbies) {
  socket.on(EVENT.PING, (reply) => {
    if (typeof reply === 'function') reply();
  });
  socket.on(EVENT.INPUT, (packet) => {
    const seat = socket.data.seat;
    seat?.lobby.match?.input(seat.member.id, packet);
  });

  const mayTalk = createLimiter(VOICE);
  socket.on(EVENT.VOICE, (packet) => {
    const { seat } = socket.data;
    if (seat && isVoice(packet) && mayTalk()) seat.lobby.relayVoice(seat.member, packet);
  });

  const allow = createLimiter(LOBBY_CALLS);
  /** Onaylı oda işlemi: beklenen hatalar oyuncuya metin olarak döner. */
  const handle = (event, action) => socket.on(event, (data, reply) => {
    if (typeof reply !== 'function') return;
    try {
      if (!allow()) throw new LobbyError('Çok hızlı. Birkaç saniye bekle.');
      reply({ ok: true, ...action(data ?? {}) });
    } catch (error) {
      if (!(error instanceof LobbyError)) console.error(error);
      reply({ ok: false, error: error instanceof LobbyError ? error.message : 'Sunucuda bir hata oldu.' });
    }
  });
  const vacate = () => {
    const { seat } = socket.data;
    seat?.lobby.leave(seat.member);
  };
  const seated = (action) => (data) => {
    const { seat } = socket.data;
    if (!seat) throw new LobbyError('Bir odada değilsin.');
    return action(seat, data);
  };

  handle(EVENT.CREATE, ({ name }) => {
    vacate();
    return lobbies.create(socket, name);
  });
  handle(EVENT.JOIN, ({ code, name }) => {
    vacate();
    return lobbies.join(socket, code, name);
  });
  handle(EVENT.RESUME, ({ code, token }) => lobbies.resume(socket, code, token));
  handle(EVENT.LEAVE, seated(vacate));
  handle(EVENT.READY, seated(({ lobby, member }, { ready }) => lobby.setReady(member, ready)));
  handle(EVENT.START, seated(({ lobby, member }) => lobby.start(member)));

  socket.on('disconnect', () => {
    const { seat } = socket.data;
    socket.data.seat = null;
    seat?.lobby.disconnected(seat.member);
  });
}

function createLimiter({ burst, perSecond }) {
  let tokens = burst;
  let last = performance.now();
  return () => {
    const now = performance.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
