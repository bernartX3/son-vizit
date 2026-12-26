import { yard } from './bahce.js';
import { hide, light, link, pane, refuge, room, walls } from './layout.js';
import { addKabul } from './kabul.js';

export function groundFloor(b) {
  addKabul(b, true);
  const { level } = b;
  level.spawns.push(level.spawn, { x: -1.6, y: 0, z: -1.8, yaw: -0.2 },
    { x: 1.6, y: 0, z: -1.8, yaw: 0.2 }, { x: 0, y: 0, z: -2.7, yaw: 0 });
  for (const { zone, id, type, x, y, z } of level.pickups) b.in(zone).item(id, type, x, y, z);
  level.pickups.length = 0;

  room(b, 'bashemsire', 'Başhemşire', 0, 'oda', 1.35, -26, 7.2, -20.5, 'wood');
  room(b, 'yemek', 'Yemekhane', 0, 'oda', 1.35, -32, 10, -26, 'terrazzo');
  room(b, 'sundurma', 'Giriş sahanlığı', 0, 'hol', -1.6, 0, 1.6, 1.9, 'concrete');
  yard(b);
  link(b, 'koridor', 'yemek', -29.6, { id: 'kantin', width: 1.5 });
  link(b, 'bashemsire', 'yemek', 5.6, { width: 1.5 });
  pane(b, 'bashemsire', 'x1', -22.3);
  pane(b, 'yemek', 'z0', 6.6, 2.1);
  walls(b, 'koridor', 'wall', undefined, 3);
  walls(b, 'muayene', 'wall', ['x0'], 3);
  walls(b, 'arsiv', 'wall', ['x1'], 3);
  walls(b, 'kogus', 'wall', ['x1'], 3);
  walls(b, 'bashemsire');
  walls(b, 'yemek');
  link(b, 'sundurma', 'bahce', 0, { width: 1.42, height: 2.5, y: 0 });
  walls(b, 'sundurma', 'concrete', ['x0', 'x1', 'z1']);
  // Holle ortak duvarın bu yanı: kapı kapalıyken hol çizilmez.
  for (const [x0, x1, y0] of [[-1.6, -1.2, 0], [1.2, 1.6, 0], [-1.2, 1.2, 2.6]]) {
    b.in('sundurma').solid('concrete', x0, y0, 0.15, x1, 3.1, 0.17, { collide: false });
  }
  b.in('hol').station('chain', 0, 1.1, -0.12, 1.35, 0.43, 0.2);
  b.item('reception-key', 'key:kat1', -3.11, 1.1, -6.77, 0.5);
  b.item('bench-fuse', 'fuse', 2.25, 0.465, -3.05);
  hide(b, 'gallery-bed', 'bed', 2.6, 4, -11.3);
  b.in('muayene').item('exam-key', 'key:kat1', 3.2, 0.76, -15.13);
  hide(b, 'exam-bed', 'bed', 5.6, 0, -19.6);
  b.in('hol').item('waiting-fuse', 'fuse', -4.5, 0.465, -0.5);
  b.in('arsiv').item('file-key', 'key:kat1', -1.9, 0.76, -20.15);
  b.in('kogus').item('lost-dose', 'pills', -3.05, 0.6, -15.26);
  hide(b, 'missing-patient', 'bed', -3.2, 0, -15.15, 2);
  light(b, 'hol', 0, -5.4, 4.93, null);
  light(b, 'hol', -2.1, -10.4, 7.49);
  light(b, 'muayene', 4.5, -17.2, 2.89);
  light(b, 'arsiv', -3, -24, 2.89);
  light(b, 'kogus', -4.6, -16.7, 2.89);

  b.in('bashemsire').prop('table', 4.6, 0, -21.1).prop('chair', 4.8, 0, -21.96, 2)
    .prop('shelf', 3.3, 0, -25.56).prop('papers', 5.4, 0, -22.6, 0, { count: 16, radius: 1.2 })
    .prop('cart', 6.64, 0, -24.55, 3);
  refuge(b, 'office-coats', 'locker', 2.15, 0, -21.2, 1);
  b.item('nurse-key', 'key:kat1', 4.35, 0.76, -21.2, -0.7)
    .item('nurse-fuse', 'fuse', 6.55, 0.86, -24.46);
  light(b, 'bashemsire', 4.5, -23.3);

  b.in('yemek').prop('dining', 3.65, 0, -27.45, 0, { meal: true })
    .prop('chair', 3.12, 0, -28.32).prop('chair', 4.3, 0, -26.62, 2)
    .prop('bench', 5.6, 0, -31.5).prop('cart', 9.45, 0, -27, 3)
    .prop('chair', 6.83, 0, -30.2, 1).prop('radiator', 7.5, 0, -31.73);
  refuge(b, 'last-supper', 'dining', 7.75, 0, -29.55, 1);
  b.item('tray-fuse', 'fuse', 4.3, 0.8, -27.62)
    .item('lunch-cell', 'battery', 5.85, 0.465, -31.41)
    .item('tray-dose', 'pills', 9.34, 0.86, -27);
  light(b, 'yemek', 4, -29.8);
  light(b, 'yemek', 8, -28.1);
}
