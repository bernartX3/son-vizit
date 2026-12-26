import { light, link, pane, refuge, room, walls } from './layout.js';

export function secondFloor(b) {
  room(b, 'cerrahi', 'Cerrahi koridoru', 2, 'koridor', -1.65, -32, 1.65, -14, 'terrazzo');
  room(b, 'bashekim', 'Başhekim odası', 2, 'oda', -8, -14, 4, -8, 'wood');
  room(b, 'sok', 'Elektroşok', 2, 'oda', -9, -32, -1.65, -23);
  room(b, 'ayilma', 'Ayılma odası', 2, 'oda', 1.65, -32, 9, -26);
  room(b, 'ameliyat', 'Ameliyathane', 2, 'oda', 1.65, -26, 9, -14);
  room(b, 'teras', 'Yangın terası', 2, 'cati', 9, -24, 14, -14, 'concrete', false);
  b.level.zones.at(-1).box.y1 = 16;
  link(b, 'cerrahi', 'kule', 0, { id: 'stairs-2', lock: 'power' });
  link(b, 'cerrahi', 'bashekim', 0, { id: 'chief', lock: 'power' });
  link(b, 'cerrahi', 'sok', -26, { id: 'shock' });
  link(b, 'cerrahi', 'ayilma', -29.73, { id: 'recovery' });
  link(b, 'cerrahi', 'ameliyat', -18.65, { width: 2, height: 2.5 });
  link(b, 'ayilma', 'ameliyat', 7.1, { width: 1.9 });
  link(b, 'ameliyat', 'teras', -16.12, { id: 'terrace', swing: -1 });
  cells(b);
  pane(b, 'bashekim', 'z1', -5.6, 2);
  pane(b, 'bashekim', 'z1', 1.65);
  pane(b, 'sok', 'x0', -28);
  pane(b, 'ayilma', 'z0', 6);
  for (const id of ['cerrahi', 'bashekim', 'sok', 'ayilma', 'ameliyat']) walls(b, id);
  walls(b, 'teras', 'concrete', ['x0'], 12);
  walls(b, 'teras', 'concrete', ['x1', 'z0', 'z1'], 9.1);
  b.in('teras').prop('rubble', 10.55, 8, -19.6, 0, { count: 23, radius: 1.36 })
    .prop('vent', 12.63, 8, -22.55).prop('bench', 11.95, 8, -14.53, 2)
    .item('terrace-cell', 'battery', 11.25, 8.465, -14.59);
  // Koşarak atlayan oyuncu parapeti havada aşamasın.
  b.barrier(13.85, 9, -24, 14, 16, -14);
  for (const z of [-24, -14.15]) b.barrier(9, 9, z, 14, 16, z + 0.15);

  b.in('cerrahi').prop('wheelchair', 0.95, 8, -24.4, 2)
    .prop('papers', -0.06, 8, -16, 0, { count: 17, radius: 1.2 });
  for (const z of [-29.7, -23.6, -16.5]) light(b, 'cerrahi', 0, z);
  surgery(b);
  chief(b);
}

function cells(b) {
  for (let i = 0; i < 3; i++) {
    const z = -23 + 3 * i;
    const id = 'cell-' + (i + 1);
    room(b, id, 'Tecrit ' + (i + 1), 2, 'oda', -6.8 + i * 0.7, z, -1.65, z + 3, 'concrete');
    link(b, 'cerrahi', id, z + 1.36, { id: 'isolation-' + i, width: 1.08 });
    walls(b, id, 'plaster');
    b.prop('tally', -4.15, 8, z + 0.16, 0, { count: [19, 8, 3][i] });
    if (i === 0) b.prop('bed', -5.45, 8, z + 2.29).item('cell-dose', 'pills', -5.4, 8.6, z + 2.18);
    if (i === 1) b.prop('chair', -5.34, 8, z + 1.3, 3);
    if (i === 2) b.prop('papers', -4, 8, z + 1.6, 0, { count: 20, radius: 1 });
    if (i === 1) light(b, id, -3.65, z + 1.5, 10.98, 'bulb');
  }
}

function surgery(b) {
  b.in('sok').prop('shock', -7.79, 8, -30.26, 1).prop('chair', -6.61, 8, -30.27, 2)
    .prop('bed', -5.55, 8, -27.84).prop('ivstand', -6.86, 8, -27.64)
    .prop('cart', -4.23, 8, -31.31).item('shock-cell', 'battery', -4.4, 8.86, -31.2);
  refuge(b, 'shock-screen', 'screen', -7.46, 8, -25);
  light(b, 'sok', -5.08, -27.62);

  b.in('ayilma').prop('stretcher', 6.95, 8, -31.06, 0, { shroud: true })
    .prop('cart', 3.9, 8, -26.77, 2).item('recovery-tag', 'tag', 3.9, 8.86, -26.87);
  refuge(b, 'recovery-bed', 'bed', 5.2, 8, -28.93);
  light(b, 'ayilma', 5.36, -29.82);

  b.in('ameliyat').prop('operating', 5.68, 8, -20.9, 1).prop('surgicalLight', 5.68, 8, -20.46)
    .prop('ivstand', 6.41, 8, -20.09).prop('cart', 4.41, 8, -21.32, 1)
    .prop('cabinet', 2.25, 8, -24.84, 1).prop('table', 4.97, 8, -14.73, 2)
    .prop('screen', 7.93, 8, -23.34, 3)
    .item('surgery-tag', 'tag', 4.97, 8.76, -14.83)
    .item('surgery-dose', 'pills', 4.53, 8.86, -21.39);
  light(b, 'ameliyat', 4.15, -23.56);
  light(b, 'ameliyat', 5.68, -20.46, 10.18, null);
  light(b, 'ameliyat', 6.38, -16.86);
}

function chief(b) {
  b.in('bashekim').prop('reception', -4.44, 8, -11.06, 2)
    .prop('chair', -4.97, 8, -10, 2).prop('shelf', -5.48, 8, -13.52)
    .prop('papers', -3.15, 8, -10.51, 0, { count: 31, radius: 1.64 })
    .prop('chair', 1.26, 8, -9, 2).prop('chair', 2.03, 8, -9, 2)
    .prop('table', -7.38, 8, -10.21, 1)
    .prop('kasa', -7.46, 8, -13.48).station('kasa', -7.46, 8.6, -13.44, 0.8, 1.2, 0.8)
    .item('chief-cell', 'battery', -3.28, 9.1, -11.13)
    .item('chief-tag', 'tag', -7.25, 8.76, -10.2, Math.PI / 2);
  refuge(b, 'chief-locker', 'locker', 3.15, 8, -13.1, 3);
  light(b, 'bashekim', -4.3, -11.8);
  light(b, 'bashekim', 1.2, -10.74);
}
