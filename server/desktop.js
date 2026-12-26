// Masaüstü sürümü: sayfayı bu bilgisayardan açar, odaları da burada çalıştırır.
// İki ayrı kapı vardır: tünel yalnız oda sunucusunu dışarı açar, sayfanın
// kendi istekleri (tünel açma, Discord) dışarıdan ulaşılamaz.

import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { loadWords } from '../shared/i18n/words.js';
import { Directory, isCode } from './directory.js';
import { DiscordPresence } from './discord.js';
import { describe, readState } from './presence.js';
import { startServer } from './rooms.js';
import { createStaticHandler } from './static.js';
import { Tunnel } from './tunnel.js';

const LOCAL = '127.0.0.1';
const PORTS = [47831, 47832, 47833, 0]; // sabit kapı: oyuncunun ayarları adrese bağlı saklanır
const LOCAL_PAGE = /^http:\/\/localhost:\d+$/;
const BODY_LIMIT = 1024;

/**
 * @param {{dist:string, tunnel:{command:string, args?:string[]}, ports?:number[], level?:object,
 *   discord?:{appId:string}|null, onError?:(error:Error) => void}} options
 */
export async function startDesktop({
  dist, tunnel, ports = PORTS, level, discord = null, directory = new Directory(), onError = () => {},
}) {
  const rooms = await startServer({ port: 0, host: LOCAL, dist, level, origins: [LOCAL_PAGE] });
  const line = new Tunnel({ ...tunnel, port: rooms.port });
  const page = (await readFile(join(dist, 'index.html'), 'utf8'))
    .replace('<head>', `<head>\n    <meta name="oda-sunucusu" content="http://localhost:${rooms.port}" />${discord ? '\n    <meta name="discord" content="var" />' : ''}`);
  const files = createStaticHandler(dist);

  /** Hattı açar, adresini kodun altına yazar. Rehbere yazılamazsa bağlantı yine geçerlidir. */
  const invite = async (request, response) => {
    const { code } = await body(request) ?? {};
    if (!isCode(code)) return json(response, 400, { error: 'Geçersiz' });
    let url;
    try {
      url = await line.open();
    } catch (error) {
      onError(error);
      return json(response, 503, { error: error.message });
    }
    const listed = await directory.list(code, url).then(() => true, (error) => {
      onError(error);
      return false;
    });
    return json(response, 200, { url, listed });
  };

  const find = async (request, response) => {
    const { code } = await body(request) ?? {};
    if (!isCode(code)) return json(response, 400, { error: 'Geçersiz' });
    try {
      const url = await directory.find(code);
      return url ? json(response, 200, { url }) : json(response, 404, { error: 'Bu kodla açık bir oda yok. Harfleri arkadaşına bir daha sor.' });
    } catch (error) {
      onError(error);
      return json(response, 503, { error: 'Kod şu an aranamıyor. Arkadaşından davet bağlantısını iste.' });
    }
  };

  const presence = discord && new DiscordPresence({ onError, ...discord });
  const session = { party: randomUUID(), place: null, since: 0 };
  const report = async (request, response) => {
    const data = await body(request);
    const state = data === null ? null : readState(data);
    if (!presence || (data !== null && !state)) return json(response, 400, { error: 'Geçersiz' });
    if (state && state.place !== session.place) Object.assign(session, { place: state.place, since: Date.now() });
    presence.set(state && describe(state, session, await loadWords(state.language)));
    json(response, 200, {});
  };

  const http = createServer((request, response) => {
    const own = `localhost:${http.address().port}`;
    // Başka bir site bu kapıya istek attıramasın.
    if (request.headers.host !== own) return json(response, 403, { error: 'Yasak' });
    const local = { '/yerel/davet': invite, '/yerel/bul': find, '/yerel/durum': report }[request.url];
    if (local) {
      if (request.method !== 'POST' || request.headers.origin !== `http://${own}`) return json(response, 403, { error: 'Yasak' });
      return local(request, response);
    }
    if (new URL(request.url, 'http://x').pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return response.end(page);
    }
    return files(request, response);
  });
  const port = await listen(http, ports);

  return {
    port,
    rooms,
    async close() {
      presence?.close();
      await Promise.all([rooms.close(), Promise.race([directory.close(), new Promise((resolve) => { setTimeout(resolve, 1500).unref(); })])]);
      // "Oda kapandı" haberi tünelden çıkabilsin.
      if (line.child) await new Promise((resolve) => { setTimeout(resolve, 500); });
      line.close();
      http.closeAllConnections();
      await new Promise((resolve) => { http.close(resolve); });
    },
  };
}

async function listen(http, ports) {
  for (const port of ports) {
    try {
      await new Promise((resolve, reject) => {
        http.once('error', reject);
        http.listen(port, LOCAL, () => {
          http.off('error', reject);
          resolve();
        });
      });
      return http.address().port;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') throw error;
    }
  }
  throw new Error('Boş kapı bulunamadı.');
}

/** Küçük bir JSON gövdesi; bozuk ya da uzunsa undefined. */
async function body(request) {
  let text = '';
  try {
    for await (const chunk of request) {
      text += chunk;
      if (text.length > BODY_LIMIT) return undefined;
    }
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function json(response, status, data) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify(data));
}
