// Arkadaşlara gönderilecek tek dosyayı üretir: paylas/SonVizit.exe
// Rust ile yazılmış program (program/), sonuna eklenmiş bir zip taşır: Node.js,
// oda sunucusu, derlenmiş oyun, WebView2 yükleyicisi ve Cloudflare tüneli.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

import { programTable } from './cumleler.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = join(root, 'tools/exe');
const work = join(here, 'cikti');
const pack = join(work, 'paket');
const out = join(root, 'paylas');
const tunnel = join(here, 'indirilen/cloudflared.exe');
const program = join(here, 'program');
const built = join(program, 'target/release/SonVizit.exe');
const TARGET = 'x86_64-pc-windows-gnu'; // Visual Studio gerektirmeyen araç takımı

if (!existsSync(tunnel)) throw new Error(`${tunnel} yok: README.md içindeki adresten indir`);

rmSync(work, { recursive: true, force: true });
mkdirSync(pack, { recursive: true });
mkdirSync(out, { recursive: true });

await build({ configFile: join(root, 'vite.config.js'), logLevel: 'warn' });
await build({
  configFile: false,
  root,
  logLevel: 'warn',
  build: {
    ssr: join(root, 'server/app.js'),
    outDir: pack,
    target: 'node22',
    rolldownOptions: { output: { entryFileNames: 'sunucu.mjs', codeSplitting: false } },
  },
  ssr: { noExternal: true, external: ['bufferutil', 'utf-8-validate'] }, // ws'nin isteğe bağlı hızlandırıcıları
});
cpSync(join(root, 'dist'), join(pack, 'oyun'), { recursive: true });
writeFileSync(join(pack, 'LISANSLAR.txt'), licences());

const discordFile = join(here, 'discord.txt'); // Discord uygulama numarası; yoksa özellik kapalı kalır
if (existsSync(discordFile)) copyFileSync(discordFile, join(pack, 'discord.txt'));

mkdirSync(join(program, 'target'), { recursive: true });
writeFileSync(join(program, 'target/cumleler.tsv'), await programTable());
cargo(['build', '--release', '--quiet'], 'inherit');
copyFileSync(webviewLoader(), join(pack, 'WebView2Loader.dll'));

const version = fingerprint(pack);
writeFileSync(join(pack, 'surum.txt'), version);
copyFileSync(process.execPath, join(pack, 'node.exe'));
copyFileSync(tunnel, join(pack, 'cloudflared.exe'));

const zip = join(work, 'paket.zip');
execFileSync('powershell', ['-NoProfile', '-Command',
  `Add-Type -A System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory('${pack}', '${zip}', 'Optimal', $false)`]);

const exe = join(work, 'SonVizit.exe');
copyFileSync(built, exe);
appendFileSync(exe, readFileSync(zip)); // program kendi sonundaki zip'i okur
const delivered = deliver();
console.log(`${delivered}\nsürüm ${version}, ${(statSync(delivered).size / 1e6).toFixed(1)} MB`);

/** Oyun o an açıksa Windows exe'nin üstüne yazdırmaz; yenisi yanına konur. */
function deliver() {
  const target = join(out, 'SonVizit.exe');
  const beside = join(out, 'SonVizit-yeni.exe');
  try {
    copyFileSync(exe, target);
  } catch (error) {
    if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
    console.warn('SonVizit.exe şu an açık, üstüne yazılamadı.');
    copyFileSync(exe, beside);
    return beside;
  }
  rmSync(beside, { force: true });
  return target;
}

function cargo([command, ...args], output) {
  // Rust kaynak yollarını exe'ye gömer; derleyenin kullanıcı adı dağıtılan dosyada görünmesin.
  const env = { ...process.env, CARGO_ENCODED_RUSTFLAGS: `--remap-path-prefix=${homedir()}=~` };
  return execFileSync('cargo', [`+stable-${TARGET}`, command, '--locked', ...args], { cwd: program, env, stdio: ['ignore', output, 'inherit'], encoding: 'utf8', maxBuffer: 1 << 26 });
}

/** Microsoft'un yükleyicisi, Rust kütüphanesinin içinde gelir. */
function webviewLoader() {
  const { packages } = JSON.parse(cargo(['metadata', '--format-version', '1', '--filter-platform', TARGET], 'pipe'));
  return join(packages.find((p) => p.name === 'webview2-com-sys').manifest_path, '../x64/WebView2Loader.dll');
}

/** Oyun değişince sürüm değişir; exe eski kurulumu yenisiyle değiştirir. */
function fingerprint(folder) {
  const hash = createHash('sha256').update(process.version).update(readFileSync(tunnel)).update(readFileSync(built));
  for (const path of readdirSync(folder, { recursive: true }).sort()) {
    const full = join(folder, path);
    if (statSync(full).isFile()) hash.update(path).update(readFileSync(full));
  }
  return hash.digest('hex').slice(0, 10);
}

function licences() {
  const parts = [`Son Vizit şu açık kaynaklı parçaları içerir.

Node.js (${process.version}), MIT: https://github.com/nodejs/node/blob/${process.version}/LICENSE
cloudflared, Apache 2.0: https://github.com/cloudflare/cloudflared/blob/master/LICENSE
WebView2Loader.dll, Microsoft Corporation, BSD: https://www.nuget.org/packages/Microsoft.Web.WebView2
webview2-com, windows, zip, png (Rust), MIT: https://crates.io
Sesler: Joseph Sardin, https://bigsoundbank.com, CC0`];
  const modules = join(root, 'node_modules');
  for (const name of ['three', 'howler', 'socket.io', 'socket.io-client', 'ws', 'engine.io', '@fontsource/league-gothic', '@fontsource/barlow-condensed']) {
    const file = readdirSync(join(modules, name)).find((f) => /^licen[cs]e/i.test(f));
    if (file) parts.push(`${name}\n\n${readFileSync(join(modules, name, file), 'utf8').trim()}`);
  }
  return parts.join(`\n\n${'-'.repeat(60)}\n\n`);
}
