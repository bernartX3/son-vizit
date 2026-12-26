// İstemci ve sunucunun ortak sabitleri. Birimler: metre, saniye, radyan.

export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;

export const PLAYER = Object.freeze({
  radius: 0.3,
  standHeight: 1.75,
  crouchHeight: 1.0,
  standEye: 1.62,
  crouchEye: 0.86,

  walkSpeed: 2.3,
  sprintSpeed: 4.4,
  crouchSpeed: 1.15,
  crawlSpeed: 0.4,
  hurtScale: 0.86,
  groundAccel: 11,
  airAccel: 1.2,

  gravity: 18,
  stepHeight: 0.35, // yerdeyken çıkılabilen/inilebilen basamak
  airStep: 0.04,
});

export const STAMINA = Object.freeze({
  drainPerSecond: 1 / 6.5, // dolu depo 6,5 sn koşturur
  regenPerSecond: 1 / 8,
  regenDelay: 1.1,
  recoverAt: 0.3, // tükenince bu orana kadar tekrar koşulamaz
});

export const FLASHLIGHT = Object.freeze({
  drainPerSecond: 1 / 210, // bir pil 3,5 dakika
  lowAt: 0.18, // altında titremeye başlar
  maxSpares: 3,
});

export const MAX_PILLS = 2;

export const INTERACT_RANGE = 2.1;
