// Masaüstünde Discord'a gidecek durumu yerel programa bildirir. Ağ paketi değil:
// istek bu bilgisayardan çıkmaz.

import { local } from './local.js';

let last = '';

/** @param {{place:'menu'|'lobby'|'match'|'solo', players?:number, stage?:number}|null} state null: gösterme */
export function report(state) {
  if (!local?.discord) return;
  const body = JSON.stringify(state);
  if (body === last) return;
  last = body;
  fetch('/yerel/durum', { method: 'POST', body }).catch(() => { last = ''; });
}
