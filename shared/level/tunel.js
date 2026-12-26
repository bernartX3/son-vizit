import { hatchSlab } from './bodrum.js';
import { light, link, refuge, room, walls } from './layout.js';
import { cellarSteps } from './merdiven.js';

export function tunnel(b) {
  room(b, 'tunel', 'Hol altı tüneli', -2, 'tunel', -4.04, -12, -1.5, -2, 'concrete');
  room(b, 'morg', 'Morg', -2, 'tunel', -10, -23, -1.5, -12, 'tile');
  room(b, 'soguk', 'Soğuk oda', -2, 'tunel', -1.5, -23, 6, -16, 'tile', false);
  hatchSlab(b, -1.5, -23, 6, -16, -4.6);
  room(b, 'yikama', 'Gasilhane', -2, 'tunel', -1.5, -16, 6, -12, 'concrete');
  link(b, 'tunel', 'alt-gecit', -3.07, { width: 1.22 });
  link(b, 'tunel', 'morg', -2.8, { width: 1.64 });
  link(b, 'morg', 'soguk', -21.2, { id: 'cold' });
  link(b, 'soguk', 'yikama', 3.77);
  link(b, 'morg', 'yikama', -13.94, { width: 1.6 });
  b.portal('kazan', 'soguk', { x0: 2.7, x1: 4.7, z0: -20.5, z1: -18.5, y0: -4.91, y1: -3.99 });
  for (const id of ['tunel', 'morg', 'soguk', 'yikama']) walls(b, id, 'concrete');
  cellarSteps(b);
  b.in('tunel').prop('pipes', -3.65, -8, -8.53, 1)
    .prop('rubble', -2.62, -8, -4.9, 0, { count: 14, radius: 0.75 });
  light(b, 'tunel', -2.7, -7.44);
  b.lamp({ x: -2.57, y: -5.14, z: -11, channel: 'flicker', fixture: 'bulb', intensity: 0.75 });

  b.in('morg').prop('drawers', -8.61, -8, -20.71, 1)
    .prop('drawers', -8.61, -8, -17.65, 1).prop('stretcher', -6.22, -8, -20.37, 1, { shroud: true })
    .prop('cart', -4.44, -8, -22.48).item('morgue-cell', 'battery', -4.28, -7.14, -22.38);
  b.prop('kunyePanosu', -6.6, -8, -22.79).station('kunye', -6.6, -6.6, -22.77, 1.2, 0.9, 0.22);
  refuge(b, 'morgue-screen', 'screen', -8.13, -8, -13.62, 2);
  refuge(b, 'empty-bier', 'stretcher', -4.64, -8, -16.16);
  light(b, 'morg', -5.49, -19.35);
  light(b, 'morg', -5.87, -14.4);

  b.in('soguk').prop('drawers', 0.18, -8, -17.34, 2)
    .prop('rubble', 3.38, -8, -19.61, 0, { count: 27, radius: 1.2 })
    .prop('table', 3.95, -8, -22.38).item('cold-cell', 'battery', 3.63, -7.24, -22.29);
  light(b, 'soguk', 1.43, -20.63);
  b.in('yikama').prop('tub', 1.72, -8, -12.76, 2, { sheet: true })
    .prop('cart', 0.21, -8, -15.45).item('wash-dose', 'pills', 0.32, -7.14, -15.32);
  refuge(b, 'wash-coats', 'locker', 5.27, -8, -13.25, 3);
  light(b, 'yikama', 2.6, -14.08);
}
