// Akıl sağlığı: karanlık, yalnızlık ve yaratık yıpratır; ışık, arkadaş ve ilaç toparlar.

const LAMP_REACH = 5.5;

/** Bölge başına yanabilen lambalar. */
export function groupLamps(level) {
  const byZone = new Map();
  for (const lamp of level.lamps) {
    if (!lamp.channel) continue;
    if (!byZone.has(lamp.zone)) byZone.set(lamp.zone, []);
    byZone.get(lamp.zone).push(lamp);
  }
  return byZone;
}

export function zoneAt(level, x, y, z) {
  for (const zone of level.zones ?? []) {
    const b = zone.box;
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && y >= b.y0 - 0.1 && y < b.y1) return zone;
  }
  return null;
}

export function isLit(lampsByZone, zoneId, power, { x, y, z }) {
  const lamps = lampsByZone.get(zoneId);
  if (!lamps) return false;
  return lamps.some((lamp) => (lamp.channel !== 'power' || power)
    && Math.hypot(lamp.x - x, lamp.y - y - 1, lamp.z - z) < LAMP_REACH);
}

/**
 * Saniyedeki değişim.
 * @param {{lit:boolean, flashlightOn:boolean, ambience:string, friendNear:boolean, solo:boolean,
 *          hidden:boolean, menace:number, status:string}} s  menace: 0..1 yaratığın baskısı
 */
export function sanityRate(s) {
  let rate = 0;
  if (s.lit) rate += 1 / 110;
  else if (s.flashlightOn) rate -= 1 / 620;
  else rate -= 1 / 170;
  if (s.ambience === 'tunel') rate -= 1 / 300;
  if (s.friendNear) rate += 1 / 260;
  else if (!s.solo) rate -= 1 / 700;
  if (s.hidden) rate -= 1 / 240;
  if (s.status === 'hurt') rate -= 1 / 500;
  rate -= s.menace * (s.hidden ? 1 / 34 : 1 / 22);
  return rate;
}
