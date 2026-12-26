// cikti/*.wav → client/public/sesler/banka.bin (SVS1: dizin + bitişik WebM/Opus parçaları).
// Kodlayıcı tarayıcının kendisi: node tools/ses/paketle.mjs [chrome.exe yolu]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = new URL('./', import.meta.url);
const target = new URL('../../client/public/sesler/', here);
const manifest = JSON.parse(readFileSync(new URL('cikti/banka.json', here)));
const browser = [
  process.argv[2], process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!browser) throw Error('Chrome veya Edge bulunamadı');

const parts = new Map();
let finish;
const finished = new Promise((resolve) => { finish = resolve; });
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.slice(1));
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      if (path === 'bitti') finish(JSON.parse(body));
      else parts.set(path, body);
      res.end();
    });
    return;
  }
  if (path === '') {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><script type="module" src="/kodla.js"></script>');
  } else if (path === 'kodla.js') {
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.end(readFileSync(new URL('kodla.js', here)));
  } else if (path === 'banka.json') res.end(JSON.stringify(manifest));
  else if (Object.hasOwn(manifest, path)) res.end(readFileSync(new URL(`cikti/${path}.wav`, here)));
  else res.writeHead(404).end();
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

const profile = mkdtempSync(join(tmpdir(), 'sv-ses-'));
const child = spawn(browser, ['--headless=new', '--mute-audio', '--no-first-run', `--user-data-dir=${profile}`,
  `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
const timer = setTimeout(() => finish({ error: 'Süre doldu' }), 110000);
const { error, report } = await finished;
clearTimeout(timer);
child.kill();
server.close();
await new Promise((resolve) => (child.exitCode === null && !child.signalCode ? child.once('exit', resolve) : resolve()));
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch { /* Tarayıcı kilidi geç bırakırsa klasör sistemin geçici dizininde kalır. */ }
if (error) throw Error(error);

const sesler = {};
const content = [];
let bas = 0;
for (const { name, loop, lag, error: noise } of report) {
  const part = parts.get(name);
  if (Math.abs(lag) > 700 || noise > -9) throw Error(`${name}: kodlama bozuk (kayma ${lag}, hata ${noise} dB)`);
  sesler[name] = { bas, boy: part.length, dongu: loop };
  bas += part.length;
  content.push(part);
}
const json = Buffer.from(JSON.stringify({ sesler }));
const prefix = Buffer.alloc(8);
prefix.write('SVS1');
prefix.writeUInt32LE(json.length, 4);
mkdirSync(target, { recursive: true });
writeFileSync(new URL('banka.bin', target), Buffer.concat([prefix, json, ...content]));

const worst = report.toSorted((a, b) => b.error - a.error).slice(0, 5);
console.log(`${report.length} ses, ${(bas / 1e6).toFixed(2)} MB`);
console.log('kaymalar', [...new Set(report.map((r) => r.lag))].join(' '));
console.log('en çok kaybedenler', worst.map((r) => `${r.name} ${r.error.toFixed(1)} dB`).join(', '));
