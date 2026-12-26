// Duran arabanın kapladığı yer: hem evin önünde hem hastane kapısında aynı
// kutular kullanılır.

import { CAR, carPoint, carPose, createCar, SEAT_EYE, SEATS } from './car.js';

const GROUND = -0.05;

/** Duran arabanın çarpışması: dönük gövde boyunca dizilmiş dört kutu. */
export function carBoxes(d) {
  const pose = carPose(createCar(d));
  const [sin, cos] = turn(pose);
  const w = CAR.half * cos + 0.5 * sin;
  const l = 0.55 * cos + CAR.half * sin;
  return [-1.6, -0.54, 0.54, 1.6].map((z) => {
    const p = carPoint(pose, { x: 0, y: 0, z });
    return { x0: p.x - w, x1: p.x + w, y0: GROUND, y1: 1.95, z0: p.z - l, z1: p.z + l, material: 'metal' };
  });
}

/** Bir koltuğun kapısı: oyuncunun bakıp bindiği kutu. */
export function seatBox(d, index) {
  const pose = carPose(createCar(d));
  const [sin, cos] = turn(pose);
  const { x, z } = SEATS[index];
  const p = carPoint(pose, { x: x + Math.sign(x) * 0.325, y: 0, z: z + (index < 2 ? 0 : 0.12) });
  const w = 0.225 * cos + 0.475 * sin;
  const l = 0.475 * cos + 0.225 * sin;
  return { x0: p.x - w, x1: p.x + w, y0: GROUND + 0.4, y1: 1.92, z0: p.z - l, z1: p.z + l };
}

/** Koltuğun önünde, arabanın dışında durulan yer. */
export function besideSeat(d, index) {
  const { x, z } = SEATS[index];
  const p = carPoint(carPose(createCar(d)), { x: Math.sign(x) * 1.5, y: 0, z: z - 0.3 });
  return { x: p.x, y: GROUND, z: p.z };
}

/** Duran arabada koltuğun kendisi. */
export function insideSeat(d, index) {
  return { ...carPoint(carPose(createCar(d)), SEATS[index]), eye: SEAT_EYE };
}

const turn = ({ yaw }) => [Math.abs(Math.sin(yaw)), Math.abs(Math.cos(yaw))];
