// SonVizit.exe'nin çalıştırdığı süreç. Hazır olunca kapısını yazar; exe
// kapanınca ya da çökünce kendiliğinden biter.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { startDesktop } from './desktop.js';

const beside = (path) => fileURLToPath(new URL(path, import.meta.url));
const discordFile = beside('./discord.txt'); // yalnız uygulama numarası tanımlıysa pakete girer
let closing = false;

const app = await startDesktop({
  dist: beside('./oyun'),
  tunnel: { command: beside('./cloudflared.exe') },
  discord: existsSync(discordFile) ? { appId: readFileSync(discordFile, 'utf8').trim() } : null,
  onError: (error) => console.error(error.message, error.reason ?? ''),
});
console.log(`HAZIR ${app.port}`);
process.stdin.on('end', stop).on('error', stop).resume(); // exe kapanınca boru kopar

async function stop() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(0), 3000).unref();
  await app?.close();
  process.exit(0);
}
