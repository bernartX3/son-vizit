import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUTTON, createInput } from '../shared/player.js';

import { ACTIONS, assign, defaultKeys, keyName, keyOf, loadLayout, readKeys, refusal } from '../client/src/core/keys.js';

test('başka işte kullanılan tuş yer değiştirir, hiçbir iş tuşsuz kalmaz', () => {
  const keys = defaultKeys();
  assert.equal(assign(keys, 'konus', 'KeyT'), null);
  assert.equal(assign(keys, 'konus', 'KeyF'), 'fener');
  assert.equal(keys.konus, 'KeyF');
  assert.equal(keys.fener, 'KeyT');
  assert.equal(assign(keys, 'konus', 'KeyF'), null);
  assert.equal(new Set(Object.values(keys)).size, ACTIONS.length);
});

test('bozuk, yasak ya da çakışan kayıt varsayılana döner', () => {
  for (const bad of [undefined, null, 5, 'x', { konus: 7 }, { konus: 'ControlLeft' }, { konus: 'Escape' }, { konus: 'KeyF' }]) {
    assert.deepEqual(readKeys(bad), defaultKeys());
  }
  assert.deepEqual(readKeys({ konus: 'Mouse3', fazla: 'KeyZ' }), { ...defaultKeys(), konus: 'Mouse3' });
  for (const { code } of ACTIONS) assert.equal(refusal(code), null);
  for (const code of ['', 'F3', 'F5', 'F11', 'AltRight', 'MetaLeft', 'ControlRight', 'Mouse0', 'Escape']) assert.ok(refusal(code), code);
});

test('tuş adları klavyenin düzenine uyar', async () => {
  assert.equal(keyOf({ code: 'ShiftRight' }), 'ShiftLeft');
  assert.equal(keyOf({ button: 3 }), 'Mouse3');
  assert.deepEqual(['KeyV', 'Digit4', 'Numpad7', 'Mouse2', 'Mouse6', 'Space'].map(keyName), ['V', '4', 'Num 7', 'Sağ tık', 'Fare 7', 'Boşluk']);
  const { navigator } = globalThis;
  const use = async (pairs) => {
    Object.defineProperty(globalThis, 'navigator', { value: { keyboard: { getLayoutMap: async () => new Map(pairs) } }, configurable: true });
    await loadLayout();
  };
  await use([['KeyI', 'ı'], ['Quote', 'i'], ['BracketLeft', 'ğ']]);
  assert.deepEqual(['KeyI', 'Quote', 'BracketLeft'].map(keyName), ['I', 'İ', 'Ğ']);
  await use([['KeyI', 'i']]);
  assert.equal(keyName('KeyI'), 'I');
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true });
  await loadLayout();
});

test('girdi, atanan tuşları ve basılı tut ya da aç/kapat seçimini izler', async () => {
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: null, exitPointerLock() {} });
  globalThis.window = new EventTarget();
  const { Input } = await import('../client/src/core/Input.js');
  const settings = { keys: defaultKeys(), sensitivity: 1, invertY: false, crouchHold: false, sprintToggle: false };
  const canvas = {};
  const input = new Input(canvas, settings);
  document.pointerLockElement = canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  const send = (type, data) => document.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
  const down = (code) => send('keydown', { code });
  const up = (code) => send('keyup', { code });
  const read = () => input.sample(createInput());

  assign(settings.keys, 'etkiles', 'Mouse2');
  send('mousedown', { button: 2 });
  assert.ok(read().buttons & BUTTON.INTERACT);
  assert.ok(read().buttons & BUTTON.INTERACT, 'basılı tutulan düğme sürmeli');
  send('mouseup', { button: 2 });
  assert.equal(read().buttons, 0);
  down('KeyE');
  assert.equal(read().buttons, 0, 'eski tuş artık iş yapmamalı');

  down('KeyC');
  up('KeyC');
  assert.equal(read().buttons, BUTTON.CROUCH);
  settings.crouchHold = true;
  assert.equal(read().buttons, 0);
  down('KeyC');
  assert.equal(read().buttons, BUTTON.CROUCH);
  up('KeyC');

  settings.sprintToggle = true;
  input.reset(0);
  down('KeyW');
  down('ShiftRight');
  up('ShiftRight');
  assert.equal(read().buttons, BUTTON.SPRINT);
  up('KeyW');
  assert.equal(read().moveZ, 0);
  down('KeyW');
  assert.equal(read().buttons, 0, 'durunca koşma kapanmalı');

  send('mousemove', { movementX: 0, movementY: 100 });
  const { pitch } = input;
  settings.invertY = true;
  send('mousemove', { movementX: 0, movementY: 100 });
  assert.ok(pitch < 0 && Math.abs(input.pitch) < 1e-9);
  delete globalThis.document;
  delete globalThis.window;
});
