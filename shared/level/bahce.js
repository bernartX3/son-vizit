// Kaçışta koşulan bahçe. Görüntüsü dış dünyanındır; burada yalnız bölgeleri,
// zemini, engelleri ve kapıda bekleyen arabanın koltukları vardır.

import { carPose, createCar } from '../intro/car.js';
import { GATE } from '../intro/land.js';
import { besideSeat, carBoxes, insideSeat, seatBox } from '../intro/parked.js';
import { ARRIVAL_D } from '../intro/script.js';
import { fenceYard } from '../intro/yard.js';

const WIDE = 21;
const STEP = 1.9; // sundurmanın önü
const PORCH = 1.6;

export function yard(b) {
  const area = (id, name, x0, z0, x1, z1) => {
    b.level.zones.push({ id, name, storey: 0, ambience: 'cati', outdoors: true, box: { x0, y0: -0.3, z0, x1, y1: 12, z1 } });
    b.in(id);
  };
  area('bahce-bati', 'Cephe önü', -WIDE - 0.5, 0, -PORCH, STEP);
  area('bahce-dogu', 'Cephe önü', PORCH, 0, WIDE + 0.5, STEP);
  area('bahce', 'Bahçe', -WIDE - 0.5, STEP, WIDE + 0.5, GATE.z + 18);
  b.opening('bahce-bati', 'bahce', 'x', STEP, -WIDE - 0.5, -PORCH, -0.3, 12);
  b.opening('bahce-dogu', 'bahce', 'x', STEP, PORCH, WIDE + 0.5, -0.3, 12);
  fenceYard(b, { wide: WIDE, ground: 0 });
  for (const side of [-1, 1]) {
    const [near, far] = [side * PORCH, side * (WIDE + 0.5)];
    b.barrier(Math.min(near, far), -0.1, -0.12, Math.max(near, far), 6, 0.1);
  }
  for (const { material, ...box } of carBoxes(ARRIVAL_D)) {
    b.solid(material, box.x0, box.y0, box.z0, box.x1, box.y1, box.z1, { render: false });
  }
  const { yaw } = carPose(createCar(ARRIVAL_D));
  for (let i = 0; i < 4; i++) {
    const { eye, ...inside } = insideSeat(ARRIVAL_D, i);
    b.level.hideSpots.push({
      id: `koltuk-${i}`, type: 'koltuk', zone: 'bahce', seat: i, enter: besideSeat(ARRIVAL_D, i), inside, eye, yaw, box: seatBox(ARRIVAL_D, i),
    });
  }
}
