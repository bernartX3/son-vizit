import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { Objectives } from '../shared/game/objectives.js';
import { DEFAULT_LANGUAGE, LANGUAGES, pickLanguage, translate } from '../shared/i18n/translate.js';
import { loadWords } from '../shared/i18n/words.js';
import { PROGRAM, programTable } from '../tools/exe/cumleler.mjs';
import { sentences } from './cumleler.js';

const wanted = sentences();
const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

for (const [code, name] of Object.entries(LANGUAGES)) {
  if (code === 'tr') continue;
  test(`${name} sözlüğü eksiksiz, değişkenleri ve satırları aynı`, async () => {
    const words = await loadWords(code);
    assert.deepEqual(wanted.filter((text) => !Object.hasOwn(words, text)), [], 'çevirisi yok');
    assert.deepEqual(Object.keys(words).filter((text) => !wanted.includes(text)), [], 'artık kullanılmıyor');
    for (const [text, translation] of Object.entries(words)) {
      assert.ok(translation.trim(), text);
      assert.deepEqual(holes(translation), holes(text), text);
      assert.equal(translation.split('|').length, text.split('|').length, text);
    }
    assert.ok([...words['Nöbetçi']].length <= 14, 'ad kutusuna sığmalı');
  });
}

test('mesaj değişkenleriyle, içindeki mesaj da çevrilerek yazılır', async () => {
  const words = await loadWords('en');
  assert.equal(translate(words, ['Al: {esya}', { esya: ['Sigorta'] }]), 'Take: Fuse');
  assert.equal(translate(words, ['{ad}: {esya}', { ad: 'Pil', esya: ['Pil'] }]), 'Pil: Battery', 'oyuncu adı çevrilmez');
  assert.equal(translate({}, ['Araba {n} saniye sonra kalkıyor.', { n: 0 }]), 'Araba 0 saniye sonra kalkıyor.');
  assert.equal(translate(words, 'constructor'), 'constructor');
  assert.equal(translate(words, 'Bilinmeyen cümle'), 'Bilinmeyen cümle');
});

test('görevler çevrilebilen mesajlardır', async () => {
  const goals = new Objectives();
  goals.take('key:kat1');
  goals.take('fuse');
  const words = await loadWords('en');
  assert.deepEqual(goals.tasks().map((message) => translate(words, message)), ['Find the fuses: 1/3', 'Find the basement key on floor 1']);
});

test('dil, istenenler arasından ilk bilinendir', () => {
  assert.equal(pickLanguage(['tr-TR', 'en']), 'tr');
  assert.equal(pickLanguage(['sv', 'pt-PT']), 'pt');
  assert.equal(pickLanguage(['zh-Hant-TW']), 'zh');
  assert.equal(pickLanguage(['sv']), DEFAULT_LANGUAGE);
  assert.equal(pickLanguage([]), DEFAULT_LANGUAGE);
});

test('programın bütün cümleleri gömülen tabloda', async () => {
  const folder = new URL('../tools/exe/program/src/', import.meta.url);
  const used = readdirSync(folder).flatMap((name) => [...readFileSync(new URL(name, folder), 'utf8').matchAll(/\bt\("([^"]+)"\)/g)].map(([, text]) => text));
  assert.deepEqual([...new Set(used)].sort(), [...PROGRAM].sort());
  const rows = (await programTable()).split('\n');
  assert.equal(rows.length, PROGRAM.length * Object.keys(LANGUAGES).length);
  assert.ok(rows.every((row) => row.split('\t').length === 3));
});
