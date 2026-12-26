// Oyuncunun görebileceği bütün Türkçe cümleler, bulundukları yerden toplanır.
// Sözlüklerin eksiksizliği buna göre denetlenir (i18n.test.js).

import { readFileSync } from 'node:fs';

import { buildRoadLevel } from '../shared/intro/roadLevel.js';
import { ROUTES, STORY } from '../shared/intro/script.js';
import { buildHospital } from '../shared/level/hastane.js';
import { PROGRAM } from '../tools/exe/cumleler.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const CODE = [
  'client/src/main.js', 'client/src/audio/load.js', 'client/src/core/Game.js', 'client/src/core/keys.js', 'client/src/net/connection.js',
  'client/src/net/local.js', 'client/src/render/RenderPipeline.js', 'client/src/ui/Hud.js', 'client/src/ui/KeyPanel.js', 'client/src/ui/Menu.js',
  'client/src/ui/Prologue.js', 'client/src/ui/clock.js', 'client/src/voice/Microphone.js', 'client/src/voice/VoiceChat.js',
  'client/src/world/actors/apparitions.js', 'client/src/world/outside/building.js', 'client/src/world/outside/entrance.js',
  'client/src/world/outside/roadside.js', 'shared/game/objectives.js', 'shared/game/room.js', 'shared/level/builder.js',
  'server/desktop.js', 'server/lobby.js', 'server/presence.js', 'server/rooms.js', 'server/tunnel.js',
];
/** Çevrilmeyen adlar, tuş ve olay kodları, geliştiriciye yazılanlar. */
const SKIP = /^(Son Vizit|\d+ FPS|Esc|F3|F11|YXZ|NFC|Ses sıkıştırılamadı:|SVS1 .*|Kesik .*|Eksik .*|Bozuk .*|Geçersiz.*|Banka .*|Ses bankası .*|Boş kapı .*|Yasak|POST|Escape|Enter|Tab|Insert|Delete|Home|End|Shift|Ctrl|Caps Lock|Page (Up|Down)|Num .*|(Key|Mouse|Arrow|Control|Shift|Meta|Alt|Numpad|Space|Unidentified|Audio)\w*|E(ADDR|ACC|BUSY)\w*|KOĞUŞ|Işık|\{ad\}(: \{esya\})?|[A-Z][a-z]+(Error|Event)|TGVU)$/;

export function sentences() {
  const found = new Set();
  const add = (text) => { if (/\p{L}/u.test(text) && !SKIP.test(text)) found.add(text); };

  const page = read('client/index.html').replace(/<head>[\s\S]*<\/head>/, '').replace(/<(\w+)[^>]* data-key="[^"]*"[^>]*>[^<]*<\/\1>/g, '<b></b>');
  for (const [, text] of page.matchAll(/>([^<]+)</g)) add(text.trim());
  for (const [, text] of page.matchAll(/ (?:aria-label|placeholder|title|data-title)="([^"]+)"/g)) add(text);

  for (const path of CODE) {
    const code = read(path).replace(/^import .*$/gm, '').replace(/(^|\s)\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, text] of code.matchAll(/'([^'\n]*)'/g)) if (/^[“…]*(\{\w+\}.*\s|\p{Lu}|\d+\. )/u.test(text)) add(text);
  }
  for (const level of [buildHospital(), buildRoadLevel()]) for (const { text } of level.signs) add(text);
  for (const { text } of [...STORY, ...ROUTES.yol.radio, ...ROUTES.donus.radio]) add(text);
  for (const text of PROGRAM) add(text);
  return [...found];
}
