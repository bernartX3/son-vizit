function variants(prefix, count) {
  return Array.from({ length: count }, (_, i) => prefix + '_' + (i + 1));
}

export const STEPS = {};
for (const floor of ['tile', 'wood', 'terrazzo', 'concrete', 'metal', 'water', 'plaster', 'gravel']) {
  const base = 'step_' + floor;
  STEPS[floor] = {
    walk: variants(base + '_walk', 6),
    crouch: variants(base + '_crouch', 4),
    sprint: variants(base + '_sprint', 4),
  };
}

function doors(material) {
  return {
    open: variants(material + '_open', 3),
    close: variants(material + '_close', 3),
    locked: variants(material + '_locked', 3),
  };
}

export const BEDS = {};
for (const room of ['hol', 'koridor', 'oda', 'islak', 'bodrum', 'tunel', 'cati']) BEDS[room] = 'bed_' + room;
export const FAR = [
  'drop', 'door', 'parquet', 'metal', 'sheet', 'drag', 'cough', 'phone',
  'window', 'ceiling', 'cabinet', 'rattle', 'pipe', 'bolt',
  'scream', 'gate', 'thunder', 'groan',
].map((s) => 'far_' + s);
export const ENTITY_STEPS = variants('entity_step', 6);
export const SCARES = variants('scare', 6);
const ENTITY = {
  PATROL: variants('patrol', 4), SUSPECT: variants('suspect', 3),
  ROAR: variants('roar', 3), ATTACK: variants('attack', 3),
  LOST: variants('lost', 2), CHASE: 'pursuit', STEP: ENTITY_STEPS,
};

export const SOUND = Object.freeze({
  STEPS, ENTITY, BEDS, FAR, SCARES,
  DOORS: { wood: doors('wood'), metal: doors('metal') },
  WHEEL: variants('wheel', 4),
  BOLT: 'bolt', KEY: 'key', FUSE: 'fuse', PICKUP: 'pickup', BATTERY: 'battery',
  FLASHLIGHT: 'flashlight', PILLS: 'pills',
  CRANK: variants('crank', 3), GENERATOR_FAIL: 'generator_fail',
  IGNITION: 'ignition', GENERATOR_RUN: 'generator_run',
  CHAIN_CUT: variants('chain_cut', 3), CHAIN_BREAK: 'chain_break',
  CAR: { START: 'car_start', RUN: 'car_run', ROAD: 'car_road', STOP: 'car_stop', DOOR: variants('car_door', 2), BUMP: variants('car_bump', 2) },
  GATE: 'gate_open', RADIO: 'radyo', LULLABY: 'ninni', BEDDING: 'yatak',
  POWER: 'power', BELL: 'bell', DRAG: 'drag',
  HEART: variants('heart', 2), TIRED: variants('tired', 4), HELD: 'held', HURT: 'hurt',
  RING: 'ring', WHISPER: variants('whisper', 4),
  DRONE: 'drone', BOW: 'bow', PULSE: 'pulse',
  // Hallucinations tek ad veya çeşit kümesi gönderebilir.
  MUTTER: ENTITY.PATROL, AIR: 'far_window', SCARE_SHRIEK: SCARES[2],
});

export const LOOPS = new Set([...Object.values(BEDS), SOUND.GENERATOR_RUN, SOUND.CAR.RUN, SOUND.CAR.ROAD, ENTITY.CHASE, SOUND.DRONE, SOUND.BOW]);

function names(value) {
  return typeof value === 'string' ? [value] : Object.values(value).flatMap(names);
}
export const ALL_NAMES = new Set(names(SOUND));
