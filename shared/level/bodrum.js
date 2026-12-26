import { light, link, refuge, room, walls } from './layout.js';

// Kazan dairesindeki yük kapağı ve altındaki morg tavanı aynı boşluğu paylaşır.
export function hatchSlab(b, x0, z0, x1, z1, y) {
  b.slab('concrete', x0, z0, 2.7, z1, y)
    .slab('concrete', 4.7, z0, x1, z1, y)
    .slab('concrete', 2.7, z0, 4.7, -20.5, y)
    .slab('concrete', 2.7, -18.5, 4.7, z1, y);
}

export function basement(b) {
  room(b, 'mahzen', 'Bodrum koridoru', -1, 'bodrum', -1.5, -32, 1.5, -12, 'concrete');
  room(b, 'motor', 'Jeneratör odası', -1, 'bodrum', 1.5, -32, 9, -23, 'concrete');
  room(b, 'kazan', 'Kazan dairesi', -1, 'bodrum', 1.5, -23, 9, -12, null);
  hatchSlab(b, 1.5, -23, 9, -12, -4);
  room(b, 'komur', 'Kömürlük', -1, 'bodrum', -9, -32, -1.5, -25, 'concrete');
  room(b, 'camasir', 'Çamaşırhane', -1, 'islak', -9, -25, -1.5, -12);
  room(b, 'siginak', 'Duvar arkası', -1, 'bodrum', -13, -19, -9, -12, 'concrete');
  link(b, 'mahzen', 'kule', 0, { id: 'stairs-cellar', lock: 'key:bodrum' });
  link(b, 'mahzen', 'motor', -29.1, { id: 'plant' });
  link(b, 'mahzen', 'kazan', -15.6, { width: 1.8 });
  link(b, 'mahzen', 'komur', -27.2, { id: 'coal' });
  link(b, 'mahzen', 'camasir', -20.2, { id: 'wash' });
  link(b, 'komur', 'camasir', -7);
  link(b, 'motor', 'kazan', 6.95, { width: 1.6 });
  link(b, 'camasir', 'siginak', -14.85, { height: 1.12 });
  link(b, 'mahzen', 'alt-gecit', 0, { width: 1.85, height: 2.7 });
  for (const id of ['mahzen', 'motor', 'kazan', 'komur', 'camasir', 'siginak']) walls(b, id, 'concrete');
  b.in('mahzen').prop('pipes', -1.16, -4, -16, 1)
    .prop('stretcher', 0.86, -4, -23.2, 1);
  for (const z of [-29.63, -22.9, -15.15]) light(b, 'mahzen', 0, z);
  machinery(b);
  laundry(b);
}

function machinery(b) {
  b.in('motor').prop('generator', 6.34, -4, -28.38)
    .prop('fusebox', 3.63, -4, -31.68)
    .prop('pipes', 8.62, -4, -28.27, 3)
    .prop('table', 3.79, -4, -23.74, 2)
    .item('motor-cell', 'battery', 3.51, -3.24, -23.82)
    .station('fusebox', 3.63, -2.62, -31.46, 0.91, 1.09, 0.25)
    .station('generator', 6.34, -2.97, -27.71, 1.18, 0.78, 0.28);
  refuge(b, 'oilskins', 'locker', 8.21, -4, -24.31, 3);
  light(b, 'motor', 4.59, -28.74);
  light(b, 'motor', 7.25, -25.28);
  b.lamp({ x: 4.76, y: -1.49, z: -31.65, fixture: 'bulb', channel: 'emergency', intensity: 0.63 });

  b.in('kazan').prop('boiler', 7.46, -4, -19.5, 3)
    .prop('boiler', 7.46, -4, -16.94, 3)
    .prop('pipes', 5.49, -4, -12.36, 2)
    .prop('rubble', 2.96, -4, -18.17, 0, { count: 21, radius: 0.39 })
    .prop('railing', 3.7, -4, -20.57, 0, { length: 2.03 })
    .barrier(2.66, -4, -20.6, 4.74, -3, -20.54);
  light(b, 'kazan', 5.37, -20.5);
  light(b, 'kazan', 4.64, -15.37);
  refuge(b, 'fire-coats', 'locker', 2.23, -4, -13.11, 1);
}

function laundry(b) {
  b.in('komur').prop('coalBin', -7.58, -4, -29.48, 1).prop('coalBin', -4.66, -4, -30.96)
    .prop('rubble', -6.26, -4, -28.72, 0, { count: 28, radius: 1.1 });
  refuge(b, 'coal-coats', 'locker', -2.29, -4, -29.48, 3);
  light(b, 'komur', -5.46, -28.3);
  b.in('camasir').prop('washer', -8.1, -4, -22.59, 1).prop('washer', -8.1, -4, -20.9, 1)
    .prop('washer', -8.1, -4, -19.21, 1).prop('cabinet', -8.46, -4, -15.94, 1)
    .prop('cart', -3.3, -4, -24.39).prop('stretcher', -3.2, -4, -15.04, 1, { shroud: true })
    .item('laundry-cell', 'battery', -3.43, -3.14, -24.26);
  refuge(b, 'folding-table', 'dining', -5.44, -4, -18.17);
  light(b, 'camasir', -4.59, -21.57);
  light(b, 'camasir', -6.61, -15.64);
  b.in('siginak').prop('bed', -11.51, -4, -18.14)
    .prop('tally', -10.82, -4, -18.84, 0, { count: 29 })
    .prop('papers', -11.83, -4, -15.6, 0, { count: 11, radius: 0.87 })
    .item('refuge-dose', 'pills', -11.13, -3.4, -18);
}
