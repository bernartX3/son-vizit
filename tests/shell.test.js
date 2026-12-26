import assert from 'node:assert/strict';
import { test } from 'node:test';

// Sayfa kendi programının içinde: WebView2'nin verdiği hat açılıştan önce hazırdır.
const sent = [];
const host = Object.assign(new EventTarget(), { postMessage: (message) => sent.push(message) });
globalThis.chrome = { webview: host };
globalThis.window = { matchMedia: () => ({ matches: false }) };
globalThis.localStorage = { getItem: () => null };

const { canFullscreen, setFullscreen, watchFullscreen } = await import('../client/src/core/fullscreen.js');
const { keyName, keyOf, readKeys, refusal } = await import('../client/src/core/keys.js');
const { loadSettings } = await import('../client/src/core/settings.js');

test('tam ekranı pencere yapar, F11 ile değişince sayfa öğrenir', async () => {
  const heard = [];
  watchFullscreen((on) => heard.push(on));
  assert.equal(canFullscreen, true);
  assert.equal(loadSettings().fullscreen, true, 'program tam ekran açılır');
  await setFullscreen(false);
  await setFullscreen(true);
  assert.deepEqual(sent, ['tamekran 0', 'tamekran 1']);
  for (const data of ['tamekran 1', 'başka', 'tamekran 0']) host.dispatchEvent(Object.assign(new Event('message'), { data }));
  assert.deepEqual(heard, [true, false]);
});

test('tarayıcı kısayolu olmayınca Ctrl ve F tuşları atanabilir', () => {
  assert.equal(refusal('ControlLeft'), null);
  assert.equal(refusal('F5'), null);
  assert.ok(refusal('F11'), 'pencerenin tuşu');
  assert.ok(refusal('F3'), 'oyunun tuşu');
  assert.equal(keyOf({ code: 'ControlRight' }), 'ControlLeft');
  assert.equal(keyName('ControlLeft'), 'Ctrl');
  assert.equal(readKeys({ comel: 'ControlLeft' }).comel, 'ControlLeft');
});
