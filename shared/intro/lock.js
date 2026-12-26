// Holdeki sahne: Başhekim girişi zincirler, oyuncuların yanından geçip
// merdivenden galeriye koşar, koğuş kapısını arkasından kilitler.

export const WARD_DOOR = 'kogus-ust';
const PACE = 6.6; // m/sn
const TURN = 3.7; // zincir bitti, döner
const DASH = 5.3; // koşu başlar

/** [x, y, z]: giriş kapısı, sıraların önü, merdiven, korkuluk boyu, koğuş kapısı. */
const PATH = [
  [0, 0, -0.78], [1.6, 0, -1.3], [5.7, 0, -1.1], [6.95, 0, -1.6], [7.02, 4, -8.7],
  [6.1, 4, -9.25], [-3.1, 4, -9.25], [-4, 4, -10.4], [-4, 4, -13.6],
];
const LENGTHS = PATH.slice(1).map((p, i) => Math.hypot(...p.map((v, k) => v - PATH[i][k])));
const TOTAL = LENGTHS.reduce((sum, v) => sum + v, 0);
const AWAY = DASH + TOTAL / PACE;
const FACING_DOOR = Math.PI;

/** Sahnenin sesleri ve kapıları, sırayla. */
export const LOCK_CUES = Object.freeze([
  { at: 0.15, cue: 'slam' },
  { at: 1.1, cue: 'chain' }, { at: 1.95, cue: 'chain' }, { at: 2.8, cue: 'chain' },
  { at: 3.4, cue: 'chain-lock' },
  { at: 4.5, cue: 'seen' },
  { at: AWAY - 1.15, door: WARD_DOOR, open: true },
  { at: AWAY + 0.05, door: WARD_DOOR, open: false },
  { at: AWAY + 0.75, cue: 'ward-lock' },
]);
export const LOCK_SECONDS = AWAY + 2.4;

/** @returns {{x:number,y:number,z:number,yaw:number,mode:string,speed:number}|null} gittiyse null */
export function lockScene(t) {
  if (t < DASH) {
    const turned = smooth((t - TURN) / 0.55);
    return { x: PATH[0][0], y: 0, z: PATH[0][2], yaw: FACING_DOOR * (1 - turned), mode: t < TURN ? 'lock' : 'still', speed: 0 };
  }
  const run = (t - DASH) * PACE * smooth(0.35 + (t - DASH) * 1.6);
  if (run >= TOTAL) return null;
  const [x, y, z] = along(run);
  const ahead = along(Math.min(run + 0.45, TOTAL));
  const back = along(Math.max(run - 0.2, 0));
  return { x, y, z, yaw: Math.atan2(-(ahead[0] - back[0]), -(ahead[2] - back[2])), mode: 'flee', speed: PACE };
}

function along(distance) {
  let left = distance;
  for (let i = 0; i < LENGTHS.length; i++) {
    if (left <= LENGTHS[i] || i === LENGTHS.length - 1) {
      const f = Math.min(1, left / LENGTHS[i]);
      return PATH[i].map((v, k) => v + (PATH[i + 1][k] - v) * f);
    }
    left -= LENGTHS[i];
  }
  return PATH[0];
}

function smooth(t) {
  const v = Math.min(Math.max(t, 0), 1);
  return v * v * (3 - 2 * v);
}
