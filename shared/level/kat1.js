import { light, link, pane, refuge, room, walls } from './layout.js';

export function firstFloor(b) {
  room(b, 'banko', 'Hemşire bankosu', 1, 'koridor', -9, -17, 2, -12, 'terrazzo');
  room(b, 'noroloji', 'Koğuş koridoru', 1, 'koridor', -1.5, -32, 2, -17, 'terrazzo');
  room(b, 'kadin', 'Kadınlar koğuşu', 1, 'oda', -9, -26, -1.5, -17);
  room(b, 'banyo', 'Hidroterapi', 1, 'islak', -9, -32, -1.5, -26, 'water');
  room(b, 'erkek', 'Erkekler koğuşu', 1, 'oda', 2, -27, 9, -14);
  room(b, 'servis', 'Servis geçidi', 1, 'koridor', 2, -14, 9, -12, 'wood');
  room(b, 'keten', 'Gizli çarşaf deposu', 1, 'oda', 2, -32, 9, -27, 'wood');

  link(b, 'banko', 'noroloji', 0.25, { width: 2.3, height: 2.9 });
  link(b, 'banko', 'servis', -13, { width: 1.35 });
  link(b, 'servis', 'erkek', 7.6);
  link(b, 'noroloji', 'erkek', -22, { id: 'men' });
  link(b, 'noroloji', 'kadin', -19, { id: 'women', dir: -1 });
  link(b, 'kadin', 'banyo', -7.4, { width: 1.5 });
  link(b, 'noroloji', 'banyo', -29.1, { id: 'baths' });
  link(b, 'erkek', 'keten', 4, { height: 1.16 });
  link(b, 'noroloji', 'keten', -30, { id: 'linen', lock: 'never' });
  link(b, 'noroloji', 'kule', 0, { id: 'stairs-1' });
  for (const z of [-23.9, -19]) pane(b, 'kadin', 'x0', z);
  for (const z of [-24, -20.5, -16.7]) pane(b, 'erkek', 'x1', z);
  pane(b, 'banyo', 'z0', -6.2, 2.1);
  pane(b, 'banko', 'x0', -14.7);
  for (const id of ['banko', 'noroloji', 'servis', 'erkek', 'kadin', 'keten', 'banyo']) walls(b, id);

  b.in('banko').prop('reception', -6.75, 4, -15.48).prop('chair', -7.45, 4, -16.36)
    .prop('papers', -5.1, 4, -14, 0, { count: 14, radius: 1.2 })
    .prop('cart', 0.8, 4, -12.7, 2)
    .item('shift-key', 'key:bodrum', -7.8, 5.1, -15.39)
    .item('shift-fuse', 'fuse', 0.94, 4.86, -12.87);
  light(b, 'banko', -4, -14.5);
  b.in('noroloji').prop('bench', 1.53, 4, -18.4, 3)
    .prop('wheelchair', -0.83, 4, -25.1, 1)
    .item('hall-cell', 'battery', 1.45, 4.465, -18.1)
    .item('hall-fuse', 'fuse', 1.45, 4.465, -18.92);
  for (const z of [-20, -27]) light(b, 'noroloji', 0.25, z);
  b.lamp({ x: -1, y: 6.95, z: -31.5, fixture: 'bulb', channel: 'emergency', intensity: 0.65 });
  b.in('servis').prop('pipes', 4.6, 4, -13.66)
    .prop('rubble', 6.2, 4, -12.75, 0, { count: 9, radius: 0.52 });
  light(b, 'servis', 5, -13, 6.93, 'bulb');
  wards(b);
  baths(b);
}

function wards(b) {
  b.in('kadin');
  refuge(b, 'flower-bed', 'bed', -7.6, 4, -24);
  b.prop('bed', -7.6, 4, -21.2).prop('bed', -7.6, 4, -18.55)
    .prop('ivstand', -6.22, 4, -21.3).prop('cart', -4.88, 4, -25.45)
    .prop('table', -2.1, 4, -22, 1).prop('chair', -2.86, 4, -21.83, 1)
    .item('letter-key', 'key:bodrum', -2.22, 4.76, -22.37)
    .item('ward-fuse', 'fuse', -4.75, 4.86, -25.35)
    .item('bed-dose', 'pills', -7.4, 4.6, -21.02);
  refuge(b, 'veil', 'screen', -4.65, 4, -20.54, 3);
  light(b, 'kadin', -5, -22.8);
  light(b, 'kadin', -5, -18.8);

  b.in('erkek').prop('bed', 7.53, 4, -25.4, 2).prop('bed', 7.53, 4, -22.15, 2)
    .prop('bed', 7.53, 4, -19, 2).prop('bed', 3.65, 4, -16)
    .prop('ivstand', 6.27, 4, -25.66).prop('table', 2.58, 4, -19.8, 1)
    .prop('rubble', 4, 4, -26.8, 0, { count: 16, radius: 0.64 })
    .item('pillow-key', 'key:bodrum', 3.85, 4.6, -15.88)
    .item('male-fuse', 'fuse', 2.7, 4.76, -19.6)
    .item('male-cell', 'battery', 7.26, 4.6, -22.32);
  refuge(b, 'nightshirt', 'locker', 2.73, 4, -24.2, 1);
  light(b, 'erkek', 5.2, -23.6);
  light(b, 'erkek', 5.8, -17.8);

  b.in('keten').prop('shelf', 5.45, 4, -31.53).prop('cabinet', 8.4, 4, -28, 3)
    .prop('stretcher', 6.9, 4, -29.7, 1, { shroud: true })
    .prop('papers', 3.8, 4, -29, 0, { count: 9, radius: 0.9 })
    .prop('table', 3.62, 4, -31.34)
    .item('linen-cell', 'battery', 3.51, 4.76, -31.24);
}

function baths(b) {
  b.in('banyo').slab('water', -8.85, -31.85, -1.65, -26.15, 4.017, 0.016, { collide: false })
    .prop('tub', -7.35, 4, -30.96, 0, { sheet: true }).prop('tub', -4.46, 4, -30.96)
    .prop('tub', -5.83, 4, -27.02, 2).prop('cart', -2.28, 4, -27.22, 3)
    .prop('pipes', -8.65, 4, -28.68, 1)
    .item('bath-key', 'key:bodrum', -2.4, 4.86, -27.04);
  b.prop('table', -2.5, 4, -31.38).item('bath-fuse', 'fuse', -2.59, 4.76, -31.21);
  light(b, 'banyo', -5, -29);
}
