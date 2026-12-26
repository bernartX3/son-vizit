// Batı: holün yanından kış bahçesine, oradan ayrı duran eski pavyona geçilir.
// Kapısının anahtarı başhekimin kasasındadır.
//
//   x=-33                x=-22,4 -20          -13,5         -8
//    ┌──────────────────────┬────┬── dişçi ─────┐
//    │ mutfak               ·    ·              │ z=-12
//    ├──·───────────────────┤ p  ├──────────────┴────────────┐
//    │ anfi                 │ a  ·        kış bahçesi         ┤ hol
//    │                      ·  v ├───────────────────────────┘ z=-7,5
//    └──────────────────────┴────┘ z=-2

import { light, link, pane, refuge, room, walls } from './layout.js';

const PATH = -9.75;

/** Kış bahçesinin demir iskeleti; camı ve eğik çatısı dış dünyada çizilir. open: kuzey camının başladığı x. */
export const GLASSHOUSE = Object.freeze({ x0: -20, x1: -8, z0: -11.92, z1: -7.58, sill: 0.7, rail: 2, eave: 3.05, ridge: 4.3, bay: 1.5, open: -13.5 });

export function westWing(b) {
  room(b, 'limonluk', 'Kış bahçesi', 0, 'cati', -20, -12, -8, -7.5, 'terrazzo', false);
  room(b, 'bati', 'Batı pavyonu', 0, 'koridor', -22.4, -16, -20, -2, 'terrazzo');
  room(b, 'mutfak', 'Mutfak', 0, 'oda', -33, -16, -22.4, -9.5);
  room(b, 'anfi', 'Ders anfisi', 0, 'oda', -33, -9.5, -22.4, -2, 'wood');
  room(b, 'disci', 'Dişçi', 0, 'oda', -20, -17, -13.5, -12);

  link(b, 'limonluk', 'hol', PATH, { id: 'winter-garden', lock: 'key:bati', swing: -1 });
  link(b, 'limonluk', 'bati', PATH, { id: 'pavilion', width: 1.4 });
  link(b, 'bati', 'disci', -14.2, { id: 'dentist' });
  link(b, 'bati', 'mutfak', -14.2, { id: 'kitchen', width: 1.5 });
  link(b, 'bati', 'anfi', -3.7, { id: 'theatre' });
  link(b, 'mutfak', 'anfi', -31.4);
  pane(b, 'mutfak', 'z0', -26.2, 1.8);
  pane(b, 'mutfak', 'x0', -15, 1.2);
  for (const x of [-29.6, -25.6]) pane(b, 'anfi', 'z1', x, 1.8);
  pane(b, 'anfi', 'x0', -5.6, 1.8);
  pane(b, 'bati', 'z1', -21.2, 1.3);
  pane(b, 'disci', 'z0', -16.6);
  for (const id of ['bati', 'mutfak', 'anfi', 'disci']) walls(b, id);

  winterGarden(b);
  pavilion(b);
}

/** Alçak duvar, dik demirler ve camların yerindeki görünmez engel. */
function winterGarden(b) {
  walls(b, 'limonluk', 'plaster', ['x0', 'x1'], 4);
  b.in('limonluk').face('plaster', 'x', -12, 1, -20, -13.5, 0, 4, []);
  b.solid('concrete', -13.5, 0, -12, -8.15, 0.7, -11.8).barrier(-13.5, 0.7, -12, -8, 4, -11.85);
  b.solid('concrete', -19.85, 0, -7.7, -8.15, 0.7, -7.5).barrier(-20, 0.7, -7.65, -8, 4, -7.5);
  const { x0, x1, z0, z1, sill, rail, eave, bay, open } = GLASSHOUSE;
  const iron = (ax, y0, az, bx, y1, bz) => b.solid('metal', ax, y0, az, bx, y1, bz, { collide: false, tint: 0.5 });
  for (let x = x0; x <= x1 + 0.01; x += bay) {
    for (const z of [z0, z1]) if (z === z1 || x >= open - 0.01) iron(x - 0.035, sill, z - 0.035, x + 0.035, eave, z + 0.035);
  }
  for (const [y, half] of [[sill + 0.03, 0.06], [rail, 0.025], [eave, 0.05]]) {
    iron(x0, y - 0.03, z1 - half, x1, y + 0.03, z1 + half);
    iron(open, y - 0.03, z0 - half, x1, y + 0.03, z0 + half);
  }
  b.prop('ciceklik', -12.2, 0, PATH).prop('ciceklik', -15.8, 0, PATH, 2)
    .prop('saksi', -8.75, 0, -11.2).prop('saksi', -8.75, 0, -8.15).prop('saksi', -10.6, 0, -11.35)
    .prop('saksi', -19.4, 0, -8.2).prop('bench', -14, 0, -7.95, 2)
    .prop('rubble', -16.9, 0, -11, 0, { count: 14, radius: 0.7 })
    .item('winter-tag', 'tag', -13.6, 0.465, -8)
    .item('winter-cell', 'battery', -14.5, 0.465, -8);
  refuge(b, 'potting-table', 'dining', -18.3, 0, -11.2);
}

function pavilion(b) {
  b.in('bati').prop('bench', -20.42, 0, -6.4, 3).prop('wheelchair', -21.85, 0, -8.4, 1)
    .prop('papers', -21.2, 0, -5, 0, { count: 14, radius: 0.8 })
    .prop('rubble', -21.7, 0, -12, 0, { count: 15, radius: 0.5 })
    .item('pavilion-dose', 'pills', -20.42, 0.465, -6);
  light(b, 'bati', -21.2, -12.2);
  b.lamp({ x: -21.2, y: 2.99, z: -5.4, channel: 'flicker', fixture: 'tube', intensity: 1.1 });

  b.in('mutfak').prop('ocak', -30.7, 0, -15.4).prop('ocak', -28.7, 0, -15.4)
    .prop('labTezgah', -32.48, 0, -12.4, 1).prop('shelf', -25.2, 0, -9.89, 2)
    .prop('cabinet', -24.6, 0, -15.6).prop('chair', -27.4, 0, -13.6)
    .prop('rubble', -30, 0, -11.4, 0, { count: 20, radius: 1 })
    .item('kitchen-tag', 'tag', -32.42, 0.92, -12)
    .item('kitchen-dose', 'pills', -28.75, 0.95, -15.25)
    .item('kitchen-cell', 'battery', -27.1, 0.8, -12.5);
  refuge(b, 'kitchen-table', 'dining', -27.8, 0, -12.6);
  light(b, 'mutfak', -28.4, -13);

  b.in('anfi');
  for (const x of [-28.5, -30.4]) for (const z of [-7.25, -3.65]) b.prop('sira', x, 0, z, 1);
  b.prop('operating', -25.4, 0, -6.4, 1).prop('surgicalLight', -25.4, 0, -6.4)
    .prop('kursu', -23.3, 0, -8.3, 3).prop('iskelet', -24.6, 0, -8.9)
    .prop('cart', -26.4, 0, -8.7)
    .prop('papers', -27, 0, -4.6, 0, { count: 20, radius: 1.3 })
    .item('theatre-tag', 'tag', -25.4, 0.96, -5.9)
    .item('theatre-cell', 'battery', -28.5, 0.85, -3.2);
  refuge(b, 'theatre-screen', 'screen', -23.05, 0, -5.8, 3);
  light(b, 'anfi', -25.4, -6.4, 2.18, null);
  light(b, 'anfi', -29.4, -5.6);

  b.in('disci').prop('disciKoltugu', -16.4, 0, -14.4, 3).prop('cart', -15.2, 0, -13.5)
    .prop('cabinet', -14.25, 0, -16.61).prop('table', -17.9, 0, -16.5)
    .item('dentist-tag', 'tag', -15.15, 0.86, -13.5)
    .item('dentist-dose', 'pills', -17.7, 0.76, -16.5);
  refuge(b, 'dentist-coats', 'locker', -14.05, 0, -15, 3);
}
