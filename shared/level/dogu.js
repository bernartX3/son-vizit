// Doğu kanadı: jeneratör çalışınca açılan iki kat. Her katta odalar koridora ve
// birbirine açılır; doğu ucundaki merdiven iki katı bağlar.
//
//   x=8                                              x=30  34,4
//    ┌──────────────── koridor ───────────────────────┬─────┐ z=-12
//    ┤ elektrikli kapı                                ·     │
//    ├───────────·────┬──·─────────┬────────────────·─┤ mer.│ z=-9,6
//    │ eczane    ·      laboratuvar ·       kitaplık  │     │
//    └────────────────┴────────────┴──────────────────┘     z=-1,5

import { light, link, pane, refuge, room, walls } from './layout.js';

const DOOR = -10.75;

export function eastWing(b) {
  room(b, 'dogu', 'Doğu koridoru', 0, 'koridor', 8, -12, 30, -9.6, 'terrazzo');
  room(b, 'eczane', 'Eczane', 0, 'oda', 8, -9.6, 14, -1.5);
  room(b, 'laboratuvar', 'Laboratuvar', 0, 'oda', 14, -9.6, 21.5, -1.5);
  room(b, 'kitaplik', 'Kitaplık', 0, 'oda', 21.5, -9.6, 30, -1.5, 'wood');
  room(b, 'dogu-ust', 'Çocuk servisi koridoru', 1, 'koridor', 8, -12, 30, -9.6, 'terrazzo');
  room(b, 'rontgen', 'Röntgen', 1, 'oda', 8, -9.6, 15, -1.5);
  room(b, 'cocuk', 'Çocuk koğuşu', 1, 'oda', 15, -9.6, 24, -1.5);
  room(b, 'muzik', 'Müzik odası', 1, 'oda', 24, -9.6, 30, -1.5, 'wood');
  b.area('dogu-merdiven', 'Doğu merdiveni', 0, 'koridor', 30, -12, 34.4, -4, 8);

  link(b, 'hol', 'dogu', DOOR, { id: 'east-0', lock: 'power' });
  link(b, 'hol', 'dogu-ust', DOOR, { id: 'east-1', lock: 'power' });
  link(b, 'dogu', 'eczane', 12.6, { id: 'pharmacy' });
  link(b, 'dogu', 'laboratuvar', 16, { id: 'laboratory' });
  link(b, 'dogu', 'kitaplik', 28, { id: 'library' });
  link(b, 'eczane', 'laboratuvar', -3.2);
  link(b, 'laboratuvar', 'kitaplik', -3);
  link(b, 'dogu-ust', 'rontgen', 10.5, { id: 'xray' });
  link(b, 'dogu-ust', 'cocuk', 17, { id: 'children', width: 1.4 });
  link(b, 'dogu-ust', 'muzik', 28, { id: 'music' });
  link(b, 'rontgen', 'cocuk', -7.8);
  link(b, 'cocuk', 'muzik', -3.5);
  link(b, 'dogu', 'dogu-merdiven', DOOR, { id: 'stairs-east-0' });
  link(b, 'dogu-ust', 'dogu-merdiven', DOOR, { id: 'stairs-east-1' });

  for (const id of ['dogu', 'dogu-ust']) for (const x of [18.4, 25.4]) pane(b, id, 'z0', x);
  pane(b, 'eczane', 'z1', 11);
  for (const x of [16.4, 19.4]) pane(b, 'laboratuvar', 'z1', x);
  for (const x of [24, 27.4]) pane(b, 'kitaplik', 'z1', x, 1.8);
  pane(b, 'rontgen', 'z1', 9.9);
  for (const x of [17.3, 21.2]) pane(b, 'cocuk', 'z1', x, 1.8);
  pane(b, 'muzik', 'z1', 27, 1.9);
  for (const id of ['dogu', 'eczane', 'laboratuvar', 'kitaplik', 'dogu-ust', 'rontgen', 'cocuk', 'muzik']) walls(b, id);

  eastStairs(b);
  groundRooms(b);
  upperRooms(b);
}

function eastStairs(b) {
  walls(b, 'dogu-merdiven', 'concrete', ['x1', 'z0', 'z1'], 7.1);
  for (const y of [0, 4]) {
    b.face('concrete', 'z', 30, 1, -12, -4, y, y ? 7.1 : 4, [{ from: DOOR - 0.65, to: DOOR + 0.65, bottom: y, top: y + 2.3 }]);
    light(b, 'dogu-merdiven', 32.2, -11.7, y + 2.8, 'bulb');
  }
  b.slab('concrete', 30, -12, 34.4, -4, 0).slab('concrete', 30, -12, 34.4, -10, 4)
    .slab('concrete', 30, -12, 34.4, -4, 7.35, 0.25);
  // Ara sahanlığın altı dolu; ikinci kolun altı saklanacak kadar yüksek.
  b.solid('concrete', 30.15, 0, -6, 34.25, 2, -4.15);
  for (let i = 0; i < 10; i++) {
    const up = (i + 1) * 0.2;
    b.solid('concrete', 30.15, Math.max(0, up - 0.35), -10 + i * 0.4, 32.1, up, -9.6 + i * 0.4);
    b.solid('concrete', 32.3, up + 1.65, -6.4 - i * 0.4, 34.25, up + 2, -6 - i * 0.4);
  }
  b.solid('concrete', 32.1, 0, -10, 32.3, 5, -6);
  b.prop('railing', 31.12, 4, -10, 0, { length: 1.96 }).barrier(30.15, 4, -10.04, 32.1, 5, -9.96);
  refuge(b, 'east-stair-locker', 'locker', 33.3, 0, -6.84, 2);
}

function groundRooms(b) {
  b.in('dogu').prop('bench', 13.9, 0, -11.55).prop('wheelchair', 20.6, 0, -11.2, 1)
    .prop('papers', 17, 0, -10.8, 0, { count: 14, radius: 0.9 })
    .prop('rubble', 27.2, 0, -11.2, 0, { count: 16, radius: 0.6 })
    .item('east-bench-dose', 'pills', 14.3, 0.465, -11.45);
  refuge(b, 'east-bier', 'stretcher', 23, 0, -11.48);
  light(b, 'dogu', 12.4, -10.8);
  b.lamp({ x: 23.6, y: 2.99, z: -10.8, channel: 'flicker', fixture: 'tube', intensity: 1.2 });

  b.in('eczane').prop('eczaneDolabi', 8.37, 0, -7.7, 1).prop('eczaneDolabi', 8.37, 0, -5.2, 1)
    .prop('eczaneDolabi', 13.63, 0, -6.3, 3).prop('reception', 10.95, 0, -5.7, 3)
    .prop('chair', 9.9, 0, -5.3, 1).prop('cart', 13.2, 0, -1.95, 2)
    .prop('papers', 11.4, 0, -3.2, 0, { count: 12, radius: 0.9 })
    .item('pharmacy-film', 'film', 10.92, 1.1, -5.1)
    .item('pharmacy-dose', 'pills', 10.95, 1.1, -6.6)
    .item('pharmacy-cart', 'pills', 13.1, 0.86, -1.95);
  refuge(b, 'pharmacy-coats', 'locker', 9, 0, -2.05, 2);
  light(b, 'eczane', 11, -4.4);

  b.in('laboratuvar').prop('labTezgah', 18.7, 0, -9.09).prop('labTezgah', 17.1, 0, -5.4, 1)
    .prop('labTezgah', 19.3, 0, -5, 1).prop('cabinet', 20.85, 0, -9.22)
    .prop('iskelet', 14.65, 0, -8.9).prop('radiator', 16.4, 0, -1.75, 2)
    .prop('chair', 18.2, 0, -5.7, 1)
    .item('laboratory-film', 'film', 17.1, 0.92, -4.9)
    .item('laboratory-cell', 'battery', 19.3, 0.92, -5.7);
  refuge(b, 'laboratory-screen', 'screen', 20.75, 0, -7.6, 3);
  light(b, 'laboratuvar', 18, -4.4);

  b.in('kitaplik').prop('shelf', 24.4, 0, -8.1).prop('shelf', 24.4, 0, -6.2, 2)
    .prop('table', 27.7, 0, -4.7).prop('chair', 27.5, 0, -4, 2).prop('chair', 28.75, 0, -4.8, 3)
    .prop('bench', 29.6, 0, -7.2, 3).prop('papers', 26.8, 0, -5.8, 0, { count: 26, radius: 1.7 })
    .item('library-film', 'film', 27.55, 0.76, -4.75)
    .item('library-cell', 'battery', 29.58, 0.465, -6.8);
  refuge(b, 'reading-table', 'dining', 24.3, 0, -3.35);
  light(b, 'kitaplik', 26.6, -5.2);
}

function upperRooms(b) {
  b.in('dogu-ust').prop('cart', 19.6, 4, -11.5).prop('bed', 23, 4, -11.36)
    .prop('papers', 14.2, 4, -10.7, 0, { count: 10, radius: 0.8 })
    .item('children-cart-film', 'film', 19.7, 4.86, -11.5)
    .item('children-hall-dose', 'pills', 22.8, 4.6, -11.3);
  b.lamp({ x: 13.4, y: 6.99, z: -10.8, channel: 'flicker', fixture: 'tube', intensity: 1.2 });
  light(b, 'dogu-ust', 23.6, -10.8);

  b.in('rontgen').prop('rontgen', 9.35, 4, -5.7, 1).prop('isikliPano', 12.7, 4, -1.72, 2)
    .prop('cabinet', 8.4, 4, -9, 1).prop('table', 13.2, 4, -9.12).prop('chair', 13.1, 4, -8.4, 2)
    .prop('papers', 12, 4, -4.4, 0, { count: 12, radius: 1.1 })
    .item('xray-cell', 'battery', 13.4, 4.76, -9.1)
    .station('pano', 12.7, 5.4, -1.74, 2, 0.9, 0.22);
  refuge(b, 'lead-apron', 'locker', 14.44, 4, -5, 3);
  light(b, 'rontgen', 11.6, -6.4);

  b.in('cocuk').prop('besik', 16.3, 4, -2.1, 2).prop('besik', 18.6, 4, -2.1, 2).prop('besik', 20.9, 4, -2.1, 2)
    .prop('bed', 19.5, 4, -8.98).prop('sira', 20.3, 4, -5.5).prop('chair', 17.6, 4, -5.2, 1)
    .prop('papers', 18.4, 4, -6.6, 0, { count: 18, radius: 1.4 })
    .item('children-film', 'film', 19.7, 4.6, -8.95)
    .item('children-cell', 'battery', 20.9, 4.85, -5.55);
  refuge(b, 'last-bed', 'bed', 22.7, 4, -8.98);
  light(b, 'cocuk', 20, -6.8);

  b.in('muzik').prop('piyano', 29.5, 4, -5.6, 3).prop('chair', 28.7, 4, -5.6, 1)
    .prop('sira', 26.2, 4, -6.4).prop('sira', 26.2, 4, -4.9)
    .prop('papers', 27.6, 4, -4, 0, { count: 16, radius: 1.2 })
    .item('piano-film', 'film', 29.55, 5.3, -5.15)
    .item('pew-dose', 'pills', 25.5, 4.85, -4.95);
  refuge(b, 'music-locker', 'locker', 24.57, 4, -8.1, 1);
}
