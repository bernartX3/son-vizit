import { percent } from '../core/language.js';
import { ALL_NAMES, LOOPS } from './names.js';
import { impulses } from './impulses.js';

export function parseBank(bytes) {
  const view = new DataView(bytes);
  if (view.byteLength < 8 || view.getUint32(0) !== 0x53565331) throw Error('SVS1 bekleniyor');
  const size = view.getUint32(4, true);
  const start = 8 + size;
  if (start >= bytes.byteLength) throw Error('Kesik banka');
  const json = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes, 8, size));
  const { sesler } = JSON.parse(json);
  if (!sesler || typeof sesler !== 'object' || Array.isArray(sesler)) throw Error('Eksik dizin');
  const entries = Object.entries(sesler).sort((a, b) => a[1].bas - b[1].bas);
  let cursor = 0;
  for (const [name, { bas, boy, dongu }] of entries) {
    if (!name || bas !== cursor || !Number.isSafeInteger(boy) || boy <= 0 || start + bas + boy > bytes.byteLength) {
      throw Error('Bozuk parça sınırı');
    }
    if (dongu !== null && (!Array.isArray(dongu) || dongu.length !== 2 ||
        !dongu.every(Number.isFinite) || dongu[0] < 0 || dongu[0] >= dongu[1])) throw Error('Geçersiz döngü');
    cursor += boy;
  }
  if (start + cursor !== bytes.byteLength) throw Error('Banka uzunluğu tutmuyor');
  return { start, entries };
}

const step = (pct) => ['Sesler hazırlanıyor {yuzde}', { yuzde: percent(pct / 100) }];

export async function loadBank(ctx, progress = () => {}) {
  await progress(step(0));
  const response = await fetch('/sesler/banka.bin');
  if (!response.ok) throw Error('Ses bankası alınamadı');
  const bytes = await response.arrayBuffer();
  const { start, entries } = parseBank(bytes);
  const buffers = new Map();
  const loops = new Map();
  const required = new Set(ALL_NAMES);
  for (const [name, { dongu }] of entries) {
    if (required.delete(name) && LOOPS.has(name) !== Boolean(dongu)) throw Error('Eksik döngü bilgisi');
    if (dongu) loops.set(name, dongu);
  }
  if (required.size) throw Error('Eksik kayıt');

  let index = 0;
  let next = 10;
  let failed = false;
  async function decode() {
    while (!failed && index < entries.length) {
      const [name, { bas, boy, dongu }] = entries[index++];
      // decodeAudioData verilen tamponu devralır. Asıl banka diğer çözücülerde kalmalı.
      const buffer = await ctx.decodeAudioData(bytes.slice(start + bas, start + bas + boy));
      if (!buffer?.duration || (dongu && dongu[1] > buffer.duration)) throw Error('Kesik ses');
      buffers.set(name, buffer);
      if (!failed && next < 100 && buffers.size * 100 >= next * entries.length) {
        const pct = next;
        next += 10;
        await progress(step(pct));
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: 6 }, decode));
  } catch (error) {
    failed = true;
    throw error;
  }
  const rooms = impulses(ctx);
  await progress(step(100));
  return { buffers, loops, impulses: rooms };
}
