// Zemin kat, kabul bölümü (ilk oynanabilir dilim).
//
//                 z=-32  ┌────┐ bodrum kapısı (kilitli)
//                        │    │
//        ┌───────────────┤    │
//        │ arşiv         ·    ┤ (kilitli)
//        ├───·───────────┤ k  ├──────────────┐
//        │ kapalı koğuş  ┤ o  ·  muayene     │
//        └───────────────┤ r. ├──────────────┘
//        ┌───────────────┴─  ─┴──────────────┐ z=-12
//        │ galeri (y=4)                      │
//        │- - - - - - - - - - - - - - -┌─────┤ z=-8,6
//        │ hol, 8 m yüksek             │ mer.│
//        │                             │     │
//        └──────────────┤giriş├─────────────-┘ z=0
//       x=-8                                x=8

import { LevelBuilder } from './builder.js';

const STOREY = 4;
const HALL_TOP = 7.6;
const LOW = 3; // koridor ve oda tavanı
const GALLERY_Z = -8.6;

export function buildKabul() {
  const b = new LevelBuilder('kabul');
  addKabul(b);
  return b.build();
}

export function addKabul(b, full = false) {
  const { level } = b;
  level.spawn = { x: 0, y: 0, z: -1.3, yaw: 0 };
  b.area('hol', 'Kabul ve galeri', 0, 'hol', -8, -12, 8, 0, 8);
  b.area('koridor', 'Poliklinikler', 0, 'koridor', -1.35, -32, 1.35, -12);
  b.area('muayene', 'Muayene', 0, 'oda', 1.35, -20.5, 7.2, -14.5);
  b.area('kogus', 'Kapalı koğuş', 0, 'oda', -7.2, -19, -1.35, -14.5);
  b.area('arsiv', 'Arşiv', 0, 'oda', -7.2, -27, -1.35, -19);
  b.opening('hol', 'koridor', 'x', -12, -1.2, 1.2, 0, LOW);
  b.opening('arsiv', 'kogus', 'x', -19, -5.6, -4.4, 0, 1.15);

  const moon = { x: 0.72, y: -0.62, z: -0.3 };
  const length = Math.hypot(moon.x, moon.y, moon.z);
  level.moon = { x: moon.x / length, y: moon.y / length, z: moon.z / length };

  hall(b, full);
  gallery(b, full);
  stairs(b);
  corridor(b, full);
  examRoom(b);
  closedWard(b);
  archive(b);
}

function hall(b, full) {
  b.in('hol');
  b.slab('tile', -8.15, -12, 8.15, 0.15, 0);
  b.slab('plaster', -8.15, -12.15, 8.15, 0.15, HALL_TOP + 0.3);

  // Batı duvarı: ay ışığını alan yüksek pencereler.
  const lowWindows = [-2.4, -5.6].map((c) => ({ from: c - 0.8, to: c + 0.8, bottom: 1.1, top: 3.4 }));
  const highWindows = [-2.4, -5.6].map((c) => ({ from: c - 0.8, to: c + 0.8, bottom: 4.9, top: 7.4 }));
  const doorway = (y) => (full ? [{ from: -11.4, to: -10.1, bottom: y, top: y + 2.3 }] : []); // doğu kanadı
  const garden = full ? [{ from: -10.4, to: -9.1, bottom: 0, top: 2.3 }] : []; // kış bahçesi
  b.face('wall', 'z', -8, 1, -11.85, -0.15, 0, STOREY, [...lowWindows, ...garden]);
  b.wallZ('plaster', { x: -8, z0: -12, z1: 0, y0: STOREY, y1: HALL_TOP, openings: highWindows });
  for (const w of [...lowWindows, ...highWindows]) b.window({ axis: 'z', at: -8, inward: 1, ...w });

  b.face('wall', 'z', 8, -1, -11.85, -0.15, 0, STOREY, doorway(0));
  b.face('plaster', 'z', 8, -1, -11.85, -0.15, STOREY, HALL_TOP, doorway(STOREY));

  // Güney duvarı: zincirli giriş ve üstünde iki pencere.
  const southWindows = [-4.4, 4.4].map((c) => ({ from: c - 0.9, to: c + 0.9, bottom: 4.9, top: 7.4 }));
  b.wallX('wall', { z: 0, x0: -8, x1: 8, y0: 0, y1: STOREY, openings: [{ from: -1.2, to: 1.2, bottom: 0, top: 2.6 }] });
  b.wallX('plaster', { z: 0, x0: -8, x1: 8, y0: STOREY, y1: HALL_TOP, openings: southWindows });
  for (const w of southWindows) b.window({ axis: 'x', at: 0, inward: -1, ...w });
  const to = full ? 'sundurma' : null;
  b.door({ id: 'giris-sol', axis: 'x', at: 0, hinge: -1.2, dir: 1, swing: -1, width: 1.2, height: 2.6, lock: 'chain', to });
  b.door({ id: 'giris-sag', axis: 'x', at: 0, hinge: 1.2, dir: -1, swing: -1, width: 1.2, height: 2.6, lock: 'chain', to });
  b.sign('ÇIKIŞ', { x: 0, y: 2.86, z: -0.16, facing: '-z', width: 0.7 });

  // Kuzey duvarı: koridor ağzı, üstte koğuş kapısı.
  b.face('wall', 'x', -12, 1, -8.15, 8.15, 0, STOREY, [{ from: -1.2, to: 1.2, bottom: 0, top: LOW }]);
  b.face('wall', 'x', -12, 1, -8.15, 8.15, STOREY, HALL_TOP, [{ from: -4.5, to: -3.5, bottom: STOREY, top: STOREY + 2.2 }]);
  b.sign('POLİKLİNİKLER', { x: 0, y: 3.32, z: -11.84, facing: '+z', width: 1.7, height: 0.3 });

  for (const z of [-3.95, -7.95]) b.solid('plaster', -7.85, 7.55, z - 0.15, 7.85, HALL_TOP, z + 0.15);

  // Danışma: masa lambası hâlâ yanıyor.
  b.prop('reception', -4.3, 0, -6.9, 0);
  b.prop('chair', -4.6, 0, -7.75, 0);
  b.lamp({ x: -5.35, y: 1.5, z: -6.95, channel: 'desk', intensity: 1.5, range: 7, fixture: 'desk' });
  b.sign('DANIŞMA', { x: -4.3, y: 0.62, z: -6.515, facing: '+z', width: 1, height: 0.26 });
  b.sign('GECE VİZİTİ|23.00  yapıldı|01.00  yapıldı|03.00', { x: -6.2, y: 1.75, z: -11.83, facing: '+z', width: 1.3, height: 1, style: 'board' });

  b.prop('bench', 2.7, 0, -3.1, 0);
  b.prop('bench', 2.7, 0, -4.7, 0);
  b.prop('bench', -4.6, 0, -0.45, 2);
  b.prop('radiator', -7.72, 0, -2.4, 1);
  b.prop('radiator', -7.72, 0, -5.6, 1);
  b.prop('pendant', 0, 5, -5.4, 0, { length: HALL_TOP - 5 });
  b.prop('wheelchair', 4.7, 0, -7.1, 3);
  b.prop('papers', -2.2, 0, -5.4, 0, { count: 22, radius: 1.9 });
  b.prop('papers', 0.4, 0, -10.2, 0, { count: 12, radius: 1.3 });
  b.prop('rubble', 3.9, 0, -5.9, 0, { count: 26, radius: 1.1 });
  b.prop('rubble', -7.1, 0, -10.9, 0, { count: 18, radius: 0.8 });
}

function gallery(b, full) {
  b.in('hol');
  b.slab('terrazzo', -7.85, -12, 7.85, GALLERY_Z, STOREY);
  b.prop('pillar', -3.6, 0, -8.95);
  b.prop('pillar', 3.6, 0, -8.95);

  // Korkuluğun ortası kırık: aşağı atlanabilir.
  const railZ = GALLERY_Z - 0.06;
  for (const [x0, x1] of [[-7.85, -0.9], [0.8, 6.1]]) {
    b.prop('railing', (x0 + x1) / 2, STOREY, railZ, 0, { length: x1 - x0 });
    b.barrier(x0, STOREY, railZ - 0.04, x1, STOREY + 1, railZ + 0.04);
  }

  b.door({ id: 'kogus-ust', axis: 'x', at: -12, hinge: -4.5, dir: 1, swing: -1, y: STOREY, lock: 'key:kat1', to: full ? 'banko' : null });
  b.sign('1. KAT KOĞUŞLARI', { x: -4, y: STOREY + 2.45, z: -11.84, facing: '+z', width: 1.4 });
  b.prop('bed', 2.6, STOREY, -11.3, 0);
  b.prop('bench', -6.6, STOREY, -11.5, 0);
  b.prop('papers', 0, STOREY, -10.2, 0, { count: 9, radius: 0.9 });
  b.pickup('pil-galeri', 'battery', -6.3, STOREY + 0.47, -11.45);
}

function stairs(b) {
  b.in('hol');
  const x0 = 6.2;
  const x1 = 7.85;
  const startZ = -1.6;
  const steps = 20;
  const rise = STOREY / steps;
  const tread = (startZ - GALLERY_Z) / steps;
  for (let i = 0; i < steps; i++) {
    const top = rise * (i + 1);
    // Üst yarının altı boş: merdiven altı saklanma yeri.
    const bottom = i < 8 ? 0 : top - 0.45;
    const front = startZ - tread * i;
    b.solid('terrazzo', x0, bottom, front - tread, x1, top, front);
    b.barrier(x0 - 0.05, top, front - tread, x0, top + 1, front);
  }
  b.solid('wall', x0, 0, startZ - tread * 8 - 0.12, x1, rise * 8, startZ - tread * 8);
  b.prop('railing', x0 - 0.03, 0, (startZ + GALLERY_Z) / 2, 1, {
    length: startZ - GALLERY_Z, climb: STOREY, base: rise,
  });
  b.prop('rubble', 7, 0, -7.6, 0, { count: 12, radius: 0.6 });
}

function corridorWalls(b) {
  b.in('koridor');

  b.wallZ('wall', {
    x: 1.35, z0: -32, z1: -12, y0: 0, y1: LOW,
    openings: [
      { from: -17.6, to: -16.6, bottom: 0, top: 2.2 },
      { from: -24.5, to: -23.5, bottom: 0, top: 2.2 },
    ],
  });
  b.wallZ('wall', {
    x: -1.35, z0: -32, z1: -12, y0: 0, y1: LOW,
    openings: [
      { from: -17.2, to: -16.2, bottom: 0, top: 2.2 },
      { from: -23.6, to: -22.6, bottom: 0, top: 2.2 },
    ],
  });
  b.wallX('wall', { z: -32, x0: -1.35, x1: 1.35, y0: 0, y1: LOW, openings: [{ from: -0.6, to: 0.6, bottom: 0, top: 2.3 }] });

}

function corridor(b, full) {
  b.in('koridor');
  b.slab('tile', -1.5, -32, 1.5, -12, 0);
  b.slab('plaster', -1.5, -32, 1.5, -12, LOW + 0.3);
  if (!full) corridorWalls(b);

  b.door({ id: 'muayene', axis: 'z', at: 1.35, hinge: -17.6, dir: 1, swing: 1, to: 'muayene' });
  b.door({ id: 'arsiv', axis: 'z', at: -1.35, hinge: -23.6, dir: 1, swing: -1, to: 'arsiv' });
  b.door({ id: 'kogus-3', axis: 'z', at: -1.35, hinge: -16.2, dir: -1, swing: -1, lock: 'never', to: 'kogus', locked: 'Kapı içeriden sürgülü. Başka bir yol olmalı.' });
  b.door({ id: 'hemsire', axis: 'z', at: 1.35, hinge: -24.5, dir: 1, swing: 1, lock: full ? null : 'never', to: full ? 'bashemsire' : null });
  b.door({ id: 'bodrum', axis: 'x', at: -32, hinge: -0.6, dir: 1, swing: -1, width: 1.2, height: 2.3, lock: 'power', to: full ? 'kule' : null });

  b.sign('MUAYENE', { x: 1.19, y: 2.42, z: -17.1, facing: '-x' });
  b.sign('ARŞİV', { x: -1.19, y: 2.42, z: -23.1, facing: '+x' });
  b.sign('3. KOĞUŞ', { x: -1.19, y: 2.42, z: -16.7, facing: '+x' });
  b.sign('4 hasta', { x: -1.19, y: 2.225, z: -16.7, facing: '+x', width: 0.5, height: 0.13 });
  b.sign('BAŞHEMŞİRE', { x: 1.19, y: 2.42, z: -24, facing: '-x' });
  b.sign('BODRUM', { x: 0, y: 2.56, z: -31.84, facing: '+z' });

  b.lamp({ x: 0, y: 2.86, z: -15.4, channel: 'flicker', intensity: 1.5, range: 10, fixture: 'tube' });
  b.lamp({ x: 0, y: 2.86, z: -21.5, channel: 'power', fixture: 'tube' });
  b.lamp({ x: 0, y: 2.86, z: -27.5, channel: 'power', fixture: 'tube' });
  b.lamp({ x: 0.95, y: 2.5, z: -31.7, channel: 'emergency', intensity: 0.75, range: 9, fixture: 'bulb' });

  b.prop('bed', -0.72, 0, -13.9, 1);
  b.prop('wheelchair', 0.45, 0, -26.8, 0);
  b.prop('papers', 0, 0, -19.5, 0, { count: 16, radius: 1 });
  b.prop('rubble', 0.7, 0, -21.6, 0, { count: 16, radius: 0.5 });
}

function examRoom(b) {
  b.in('muayene');
  b.slab('tile', 1.5, -20.65, 7.35, -14.35, 0);
  b.slab('plaster', 1.5, -20.65, 7.35, -14.35, LOW + 0.3);
  b.solid('wall', 1.5, 0, -14.65, 7.35, LOW, -14.35);
  b.solid('wall', 1.5, 0, -20.5, 7.35, LOW, -20.35);
  b.wallZ('wall', { x: 7.2, z0: -20.5, z1: -14.5, y0: 0, y1: LOW });

  b.prop('bed', 5.6, 0, -19.6, 0);
  b.prop('ivstand', 4.3, 0, -19.4);
  b.prop('cabinet', 6.75, 0, -17.2, 3);
  b.prop('cabinet', 6.75, 0, -16.2, 3);
  b.prop('table', 3.6, 0, -15.05, 0);
  b.prop('chair', 3.5, 0, -15.75, 2);
  b.prop('papers', 3.8, 0, -17, 0, { count: 14, radius: 1.2 });
  b.pickup('pil-muayene', 'battery', 3.9, 0.785, -15.05);
}

function closedWard(b) {
  b.in('kogus');
  b.slab('tile', -7.35, -18.85, -1.5, -14.35, 0);
  b.slab('plaster', -7.35, -18.85, -1.5, -14.35, LOW + 0.3);
  b.solid('wall', -7.35, 0, -14.65, -1.5, LOW, -14.35);
  const windows = [{ from: -17.4, to: -16, bottom: 1.1, top: 2.6 }];
  b.wallZ('wall', { x: -7.2, z0: -19, z1: -14.5, y0: 0, y1: LOW, openings: windows });
  b.window({ axis: 'z', at: -7.2, inward: 1, rows: 3, ...windows[0] });

  b.prop('bed', -6, 0, -15.15, 0);
  b.prop('bed', -3.2, 0, -15.15, 0);
  b.prop('bed', -2.05, 0, -17.6, 1);
  b.prop('ivstand', -4.6, 0, -15);
  b.prop('papers', -4.4, 0, -17, 0, { count: 10, radius: 1 });
  b.pickup('pil-kogus', 'battery', -6.1, 0.645, -15.1);
}

function archive(b) {
  b.in('arsiv');
  b.slab('wood', -7.35, -27.15, -1.5, -18.85, 0);
  b.slab('plaster', -7.35, -27.15, -1.5, -18.85, LOW + 0.3);
  // Koğuşa geçiş: duvarın dibindeki yıkık boşluktan çömelerek.
  const hole = { from: -5.6, to: -4.4, top: 1.15 };
  b.face('wall', 'x', -19, -1, -7.35, -1.5, 0, LOW, [{ ...hole, bottom: 0 }]);
  b.in('kogus').face('wall', 'x', -19, 1, -7.35, -1.5, 0, LOW, [{ ...hole, bottom: 0 }]);
  b.in('arsiv');
  b.prop('rubble', -5, 0, -19.05, 0, { count: 24, radius: 0.75 });

  b.solid('wall', -7.35, 0, -27.15, -1.5, LOW, -26.85);
  const windows = [-21.7, -25].map((c) => ({ from: c - 0.6, to: c + 0.6, bottom: 1.1, top: 2.6 }));
  b.wallZ('wall', { x: -7.2, z0: -27, z1: -19, y0: 0, y1: LOW, openings: windows });
  for (const w of windows) b.window({ axis: 'z', at: -7.2, inward: 1, rows: 3, ...w });

  b.prop('shelf', -4.9, 0, -20.75, 0);
  b.prop('shelf', -4.9, 0, -22.85, 0);
  b.prop('shelf', -4.9, 0, -25, 0);
  b.prop('cabinet', -2.1, 0, -26.55, 0);
  b.prop('table', -1.83, 0, -20.2, 1);
  b.prop('papers', -2.7, 0, -24.4, 0, { count: 24, radius: 1.3 });
}
