// Arabanın hareketi. Saf fonksiyon: sunucu ve direksiyondaki oyuncunun tahmini
// aynı sonucu bulur. Yoldan çıkılamaz, takılıp kalınamaz: bu bir yarış değil.

import { CREEK, ease, GATE, onRoad, ROAD, roadBend, roadHeight } from './land.js';

export const CAR = Object.freeze({
  half: 0.84, // m: yarı genişlik
  length: 4.3,
  wheelbase: 2.42,
  topSpeed: 13.5,
  reverseSpeed: 2.6,
});

/** Koltuklar: arabanın kendi ekseninde (ileri -Z). İlki direksiyon. */
export const SEATS = Object.freeze([
  { x: -0.39, y: 0.92, z: 0.02 },
  { x: 0.39, y: 0.92, z: 0.02 },
  { x: -0.39, y: 0.95, z: 0.98 },
  { x: 0.39, y: 0.95, z: 0.98 },
]);
export const SEAT_EYE = 0.67; // m: oturan gözün minderden yüksekliği

/** Yola devrilmiş ağaçlar: yanlarından geçilir. side: kapattığı yan (+1 sağ kenar, doğu). */
export const LOGS = Object.freeze([
  { d: 560, side: 1 }, { d: 498, side: -1 }, { d: 262, side: -1 }, { d: 196, side: 1 }, { d: 138, side: -1 },
]);

const ACCELERATION = 5.2;
const BRAKE = 9;
const STEER = { slow: 0.5, fast: 0.13, rate: 1.7 };

/** @param {boolean} home burnu hastaneye değil eve dönük */
export function createCar(d = ROAD.parked, home = false) {
  const { x, z, yaw } = onRoad(d);
  return { x, z, yaw: home ? yaw + Math.PI : yaw, speed: 0, steer: 0, scrape: 0, home };
}

/** @param {{gas:number, wheel:number}} input ikisi de -1..1; wheel + ise sağa */
export function stepCar(car, { gas, wheel }, dt) {
  const pedal = unit(gas);
  const pace = Math.min(1, Math.abs(car.speed) / CAR.topSpeed);
  const lock = STEER.slow + (STEER.fast - STEER.slow) * pace;
  const turn = -unit(wheel) * lock - car.steer;
  car.steer += Math.min(Math.max(turn, -STEER.rate * dt), STEER.rate * dt);

  if (pedal > 0) car.speed += pedal * (car.speed < 0 ? BRAKE : ACCELERATION * (1 - car.speed / CAR.topSpeed)) * dt;
  else if (pedal < 0) car.speed = Math.max(car.speed + pedal * (car.speed > 0 ? BRAKE : 2) * dt, -CAR.reverseSpeed);
  car.speed -= car.speed * 0.05 * dt;
  if (pedal === 0) car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 0.7 * dt);

  const along = onRoad(car.z - GATE.z).yaw + (car.home ? Math.PI : 0); // yolun gidiş yönü
  car.yaw += (car.speed * Math.tan(car.steer) * dt) / CAR.wheelbase;
  // Tekerlek izleri arabayı hafifçe yola çevirir: usta olmayan da sürebilsin.
  car.yaw += (along - car.yaw) * (1 - Math.exp(-0.16 * Math.abs(car.speed) * dt * (1 - Math.abs(unit(wheel)) * 0.8)));
  car.yaw = Math.min(Math.max(car.yaw, along - 0.75), along + 0.75);
  car.x -= Math.sin(car.yaw) * car.speed * dt;
  car.z -= Math.cos(car.yaw) * car.speed * dt;
  car.z = Math.min(car.z, GATE.z + ROAD.parked);

  const centre = roadBend(car.z);
  let lane = car.x - centre;
  car.scrape = 0;
  const rough = Math.abs(lane) - ROAD.half + 0.4;
  if (rough > 0) car.speed -= Math.max(0, car.speed - 4) * Math.min(1, rough) * 1.1 * dt;
  const edge = ROAD.edge - CREEK.narrow * (1 - ease((Math.abs(car.z - GATE.z - CREEK.d) - 7) / 9)); // korkuluklar
  if (Math.abs(lane) > edge) {
    lane = Math.sign(lane) * edge;
    car.scrape = Math.abs(car.speed);
    car.speed *= Math.exp(-1.3 * dt);
    car.yaw += (along - car.yaw) * (1 - Math.exp(-3 * dt));
  }
  for (const { d, side } of LOGS) {
    if (Math.abs(car.z - GATE.z - d) > CAR.length / 2 + 0.35) continue;
    const over = lane * side + CAR.half + 0.2; // kütük o yanın tamamını kaplar
    if (over <= 0) continue;
    car.scrape = Math.abs(car.speed);
    car.speed *= Math.exp(-3.6 * dt);
    lane -= side * Math.min(over, 2.4 * dt);
  }
  car.x = centre + lane;
  return car;
}

/** Kendi kendine giden arabanın girdisi. target: istenen hız (m/sn) */
export function autopilot(car, target) {
  const d = car.z - GATE.z;
  const way = car.home ? -1 : 1;
  const log = LOGS.find((one) => (d - one.d) * way > -3 && (d - one.d) * way < 6 + car.speed * 2);
  const ahead = onRoad(d - way * (5 + Math.abs(car.speed) * 0.55), log ? -log.side * 1.75 : 0);
  const off = Math.atan2(-(ahead.x - car.x), -(ahead.z - car.z)) - car.yaw;
  const wheel = -Math.atan2(Math.sin(off), Math.cos(off)) * 4.2;
  const lack = target - car.speed;
  return { gas: target < 0.05 && car.speed < 0.4 ? -car.speed : Math.min(Math.max(lack * (lack < 0 ? 0.6 : 1.4), -1), 1), wheel };
}

/** Çizim ve koltuklar için tam duruş: yükseklik ve eğim yoldan gelir. */
export function carPose({ x, z, yaw }) {
  const reach = CAR.wheelbase / 2;
  const nose = roadHeight(z - Math.cos(yaw) * reach);
  const tail = roadHeight(z + Math.cos(yaw) * reach);
  return { x, y: (nose + tail) / 2 - 0.05, z, yaw, pitch: Math.atan2(nose - tail, CAR.wheelbase) };
}

/** Arabanın kendi eksenindeki noktanın dünyadaki yeri. */
export function carPoint(pose, { x, y, z }) {
  const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
  const [ps, pc] = [Math.sin(pose.pitch), Math.cos(pose.pitch)];
  const up = y * pc - z * ps;
  const back = y * ps + z * pc;
  return { x: pose.x + x * cos + back * sin, y: pose.y + up, z: pose.z - x * sin + back * cos };
}

function unit(value) {
  return Number.isFinite(value) ? Math.min(Math.max(value, -1), 1) : 0;
}
