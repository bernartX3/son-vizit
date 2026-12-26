import { bed, wheelchair, stretcher, cart } from './props/ward.js';
import { tub, operating, surgicalLight, shock } from './props/surgery.js';
import { locker, cabinet, shelf, drawers } from './props/storage.js';
import { chair, reception, table, bench, dining } from './props/office.js';
import { boiler, generator, fusebox } from './props/engine.js';
import { coalBin, pipes, radiator, tank, vent, washer } from './props/plant.js';
import { screen, railing, ivstand, pillar, tally, papers, rubble } from './props/other.js';
import { evCatisi } from './props/cabin.js';
import { tubeBody, bulbBody, deskBody, pendant } from './props/fixtures.js';
import { rontgen, isikliPano, kunyePanosu, labTezgah, eczaneDolabi, iskelet, disciKoltugu } from './props/clinic.js';
import { kasa, piyano, besik, dosek, ocak, saksi, ciceklik, sira, kursu } from './props/annex.js';

export { itemParts, chainParts } from './props/portable.js';
export { doorParts } from './props/door.js';
export { partGeometry } from './props/geometry.js';

const models = {
  reception, table, chair, bench, bed, wheelchair, cabinet, shelf, ivstand, radiator, pillar,
  railing, pendant, papers, rubble, locker, screen, dining, cart, stretcher, tub, operating,
  surgicalLight, shock, boiler, pipes, generator, fusebox, washer, drawers, coalBin, tank, vent,
  tally, evCatisi, tubeBody, bulbBody, deskBody,
  rontgen, isikliPano, kunyePanosu, labTezgah, eczaneDolabi, iskelet, disciKoltugu,
  kasa, piyano, besik, dosek, ocak, saksi, ciceklik, sira, kursu,
};

export const MODEL_TYPES = Object.keys(models);

export function modelParts(type, options = {}) {
  let state = ((options.seed ?? 1) * 47621 + 71) >>> 0;
  const random = () => (state = Math.imul(state,1664525) + 1013904223 >>> 0) / 4294967296;
  const parts = models[type]({ ...options, random });
  for (const part of parts) {
    if (!part.uv) {
      part.offset = [random(), random()];
      continue;
    }
    // Düz malzeme hücrelerinden farklı kesitler al; kadran ve etiketlerin çerçevesini koru.
    const [u,v,r,t] = part.uv;
    const cell = Math.floor(u*4) + (3-Math.floor(v*4))*4;
    if ([7,8,9,10,13,14,15].includes(cell)) {
      const crop = (r-u)*(.045+random()*.25);
      const x = random()*crop, y = random()*crop;
      part.uv = [u+x,v+y,r-crop+x,t-crop+y];
    }
  }
  return parts;
}
