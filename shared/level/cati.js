import { light, link, pane, refuge, room, walls } from './layout.js';

export function roof(b) {
  room(b, 'dam', 'Çatı sahanlığı', 3, 'cati', -9, -32, 9, -24, 'concrete', false);
  room(b, 'baca', 'Havalandırma', 3, 'cati', -9, -24, -3, -16, 'concrete', false);
  room(b, 'depo', 'Su deposu', 3, 'cati', -3, -24, 9, -16, 'concrete', false);
  room(b, 'nobet', 'Nöbet yolu', 3, 'cati', -9, -16, 3, -8, 'concrete', false);
  room(b, 'kulube', 'Bekçi kulübesi', 3, 'oda', 3, -16, 9, -8, 'wood');
  link(b, 'dam', 'kule', 0, { id: 'stairs-roof', lock: 'power' });
  link(b, 'nobet', 'kulube', -10.73, { id: 'guard' });
  pane(b, 'kulube', 'z0', 6.12);
  pane(b, 'kulube', 'x0', -14.08);
  walls(b, 'kulube', 'wood');
  walls(b, 'nobet', 'wood', ['x1']);
  b.in('depo').face('wood', 'x', -16, -1, 3, 9, 12, 15.1,
    [{ from: 5.37, to: 6.87, bottom: 13.05, top: 14.73 }]);
  walls(b, 'dam', 'concrete', ['x0', 'x1'], 13.08);
  walls(b, 'baca', 'concrete', ['x0'], 13.08);
  walls(b, 'nobet', 'concrete', ['x0', 'z1'], 13.08);
  b.in('dam').face('concrete', 'x', -32, 1, -9, -2.4, 12, 13.08, [])
    .face('concrete', 'x', -32, 1, 2.4, 9, 12, 13.08, [])
    .face('concrete', 'x', -32, 1, -2.4, 2.4, 12, 15.1, [{ from: -0.65, to: 0.65, bottom: 12, top: 14.3 }]);

  // Açık gökyüzünde kameranın göz hizasından daha yüksek görüş aralıkları gerekir.
  link(b, 'dam', 'baca', -6, { width: 6, height: 4 });
  link(b, 'dam', 'depo', 3, { width: 12, height: 4 });
  link(b, 'baca', 'nobet', -6, { width: 6, height: 4 });
  link(b, 'depo', 'nobet', 0, { width: 6, height: 4 });
  link(b, 'baca', 'depo', -20, { width: 8, height: 4 });
  link(b, 'depo', 'teras', -20, { width: 8, height: 4 });
  b.in('depo').solid('concrete', 8.85, 12, -24, 9, 13.08, -21)
    .solid('concrete', 8.85, 12, -18, 9, 13.08, -16)
    .prop('rubble', 8.23, 12, -19.5, 0, { count: 25, radius: 0.66 })
    .prop('tank', 0, 12, -20.5).prop('pipes', -1.86, 12, -20.51, 3)
    .prop('vent', 5.23, 12, -17.93);
  refuge(b, 'roof-cover', 'locker', 3.97, 12, -16.67, 2);
  b.in('baca').prop('vent', -6.91, 12, -21.52).prop('vent', -6.91, 12, -18.58, 2)
    .prop('pipes', -8.58, 12, -20.4, 1);
  b.in('dam').prop('vent', -3.65, 12, -26.22).prop('vent', 4.7, 12, -28.42, 1)
    .prop('table', -6.58, 12, -30.99).item('roof-tag', 'tag', -6.54, 12.76, -30.89);
  light(b, 'dam', 1.66, -31.78, 14.6, 'bulb');
  b.in('nobet').prop('bench', -5.25, 12, -8.48, 2)
    .prop('papers', -3.48, 12, -11.91, 0, { count: 12, radius: 1.6 })
    .item('roof-cell', 'battery', -5.8, 12.465, -8.56);
  refuge(b, 'watch-table', 'dining', -1.96, 12, -10.51, 2);

  b.in('kulube').prop('table', 6.41, 12, -15.37, 0).prop('chair', 6.86, 12, -14.57, 2)
    .prop('bed', 7.48, 12, -8.9, 2).prop('radiator', 3.32, 12, -14.38, 1)
    .item('watch-tag', 'tag', 6.23, 12.76, -15.28)
    .item('watch-dose', 'pills', 7.23, 12.6, -9.02);
  refuge(b, 'watch-coats', 'locker', 8.28, 12, -12.82, 3);
  light(b, 'kulube', 5.88, -12);
}
