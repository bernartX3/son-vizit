import { light, walls } from './layout.js';

export function tower(b) {
  walls(b, 'kule', 'concrete', ['x0', 'x1', 'z0'], 15.1);
  b.in('kule').slab('concrete', -2.4, -40, 2.4, -32, 15.35, 0.25);
  // Aynı duvar boyunca üst üste kapılar var. Her sahanlık yalnız kendi eşiğini keser.
  for (let y = -4; y <= 12; y += 4) {
    const door = b.level.doors.find((d) => d.at === -32 && d.axis === 'x' && d.y === y);
    const half = door.width / 2 + 0.07;
    b.face('concrete', 'x', -32, -1, -2.4, 2.4, y, y === 12 ? 15.1 : y + 4,
      [{ from: -half, to: half, bottom: y, top: y + door.height + 0.07 }]);
    b.slab('concrete', -2.4, -34, 2.4, -32, y);
    b.sign(['B', 'Z', '1', '2', 'Ç'][y / 4 + 1], {
      x: 1.29, y: y + 1.6, z: -32.16, facing: '-z', width: 0.2, height: 0.2,
    });
    light(b, 'kule', -1.71, -32.34, y + 2.82, 'bulb');
    if (y === 12) break;
    b.slab('concrete', -2.4, -40, 2.4, -38, y + 2);
    for (let i = 0; i < 10; i++) {
      const top = y + (i + 1) * 0.2;
      const front = -34 - i * 0.4;
      const back = -38 + i * 0.4;
      b.solid('concrete', -2.25, y === -4 ? -4.3 : top - 0.35, front - 0.4, -0.1, top, front);
      b.solid('concrete', 0.1, y === -4 ? -4.3 : top + 1.65, back, 2.25, top + 2, back + 0.4);
    }
  }
  b.solid('concrete', -0.1, -4, -38, 0.1, 15.1, -34);
  // Alt ve üst uçta merdivenin olmayan kolu da kapalı kalmalı.
  b.solid('concrete', -2.25, -4.3, -39.85, 2.25, -2.25, -38);
  b.prop('railing', -1.17, 12, -34, 0, { length: 2.16 })
    .barrier(-2.25, 12, -34.04, -0.1, 13, -33.96);
}

export function cellarSteps(b) {
  walls(b, 'alt-gecit', 'concrete', undefined, -0.9);
  b.in('alt-gecit').slab('concrete', -1.5, -12, 1.5, -2, -0.65, 0.25);
  b.slab('concrete', -1.5, -12, 1.5, -10, -4);
  b.slab('concrete', -1.5, -4, 1.5, -2, -8);
  for (let i = 0; i < 20; i++) {
    const z = -4 - i * 0.3;
    b.solid('concrete', -1.35, -8.3, z - 0.3, 1.35, -8 + (i + 1) * 0.2, z);
  }
  b.prop('railing', -1.22, -8, -7, 1, { length: 6, climb: 4, base: 0.2 });
  light(b, 'alt-gecit', 1.15, -3.25, -5.35, 'bulb');
  light(b, 'alt-gecit', 0, -9.26, -1.01);
}
