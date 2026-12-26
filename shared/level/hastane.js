import { LevelBuilder } from './builder.js';
import { groundFloor } from './zemin.js';
import { firstFloor } from './kat1.js';
import { secondFloor } from './kat2.js';
import { basement } from './bodrum.js';
import { tunnel } from './tunel.js';
import { tower } from './merdiven.js';
import { roof } from './cati.js';
import { eastWing } from './dogu.js';
import { westWing } from './bati.js';

export function buildHospital() {
  const b = new LevelBuilder('Karaçam Asabiye Hastanesi');
  b.area('kule', 'Arka merdiven', -1, 'koridor', -2.4, -40, 2.4, -32, 16);
  b.area('alt-gecit', 'Morg merdiveni', -2, 'tunel', -1.5, -12, 1.5, -2, 0);
  groundFloor(b);
  eastWing(b);
  westWing(b);
  firstFloor(b);
  secondFloor(b);
  roof(b);
  basement(b);
  tunnel(b);
  tower(b);
  rounds(b.level);
  labels(b);
  return b.build();
}

function rounds(level) {
  level.entitySpawn = { x: -1.4, y: 4, z: -14.5, yaw: Math.PI / 2 };
  const stops = [
    ['banko', -3.25, -15, 3], ['kadin', -5.5, -23, 4], ['banyo', -4, -29, 2],
    ['erkek', 5, -23.5, 5], ['ayilma', 3.65, -30, 2], ['ameliyat', 4, -19.75, 4],
    ['sok', -4.25, -26, 3], ['depo', 4.5, -21, 2], ['kulube', 5.25, -11.5, 4],
    ['motor', 5.5, -26.5, 3], ['camasir', -4.5, -21.5, 2], ['morg', -6.5, -17.5, 6],
    ['yemek', 5.5, -29.5, 2], ['arsiv', -2.75, -23.5, 3], ['muayene', 4.5, -17.5, 4],
    ['laboratuvar', 15.3, -6.5, 3], ['kitaplik', 26.6, -2.7, 3], ['muzik', 28.2, -7.6, 3],
    ['cocuk', 18.3, -7.2, 4], ['limonluk', -14, -11, 3], ['mutfak', -29.4, -10.8, 3],
    ['anfi', -26.8, -6, 5], ['hol', -3, -5, 5],
  ];
  for (const [zone, x, z, wait] of stops) {
    const { name, box } = level.zones.find((area) => area.id === zone);
    level.rounds.push({ id: 'visit-' + zone, name, x, y: box.y0, z, wait });
  }
}

function labels(b) {
  for (const [id, text, width] of [
    ['kantin', 'YEMEKHANE', 0.62], ['men', 'ERKEKLER', 0.62], ['women', 'KADINLAR', 0.62],
    ['baths', 'HİDROTERAPİ', 0.64], ['stairs-1', 'BODRUM ↓', 0.54],
    ['chief', 'BAŞHEKİM', 0.58], ['shock', 'ELEKTROŞOK', 0.64],
    ['pharmacy', 'ECZANE', 0.5], ['laboratory', 'LABORATUVAR', 0.72], ['library', 'KİTAPLIK', 0.58],
    ['xray', 'RÖNTGEN', 0.56], ['children', 'ÇOCUK KOĞUŞU', 0.78], ['music', 'MÜZİK', 0.44],
    ['dentist', 'DİŞÇİ', 0.42], ['kitchen', 'MUTFAK', 0.5], ['theatre', 'ANFİ', 0.42],
    ['plant', 'JENERATÖR', 0.6], ['wash', 'ÇAMAŞIRHANE', 0.7],
  ]) {
    const d = b.level.doors.find((door) => door.id === id);
    const along = d.hinge + d.dir * d.width / 2;
    const across = d.at - d.swing * 0.16;
    const [x, z] = d.axis === 'x' ? [along, across] : [across, along];
    const facing = (d.swing > 0 ? '-' : '+') + (d.axis === 'x' ? 'z' : 'x');
    b.in(d.zone).sign(text, { x, y: d.y + 2.48, z, facing, width, height: 0.14 });
  }
  b.in('cerrahi').sign('AMELİYATHANE', { x: 1.49, y: 10.68, z: -18.65, facing: '-x', width: 0.72, height: 0.14 });
  b.in('hol').sign('DOĞU KANADI', { x: 7.84, y: 2.48, z: -10.75, facing: '-x', width: 1.2 })
    .sign('ÇOCUK SERVİSİ', { x: 7.84, y: 6.48, z: -10.75, facing: '-x', width: 1.2 })
    .sign('KIŞ BAHÇESİ', { x: -7.84, y: 2.48, z: -9.75, facing: '+x', width: 1.2 });
  b.in('mahzen').sign('MORG', { x: 0, y: -1.13, z: -12.16, facing: '-z', width: 0.4, height: 0.14 });
  // Boylu boyunca sıralı tabelalar atlasta boşluk bırakmaz.
  b.level.signs.sort((a, b) => b.height - a.height || b.width - a.width);
}
