// Oyuncu simülasyonu. Saf fonksiyon: aynı durum + aynı girdi = aynı sonuç.
// İkinci adımda sunucu bunu otorite olarak, istemci ise tahmin için çalıştıracak.

import { FLASHLIGHT, PLAYER, STAMINA } from './constants.js';
import { isBlocked, moveBody } from './collision.js';

/** Girdi paketindeki düğme bitleri (ağda tek bayt). */
export const BUTTON = Object.freeze({
  SPRINT: 1 << 0,
  CROUCH: 1 << 1,
  FLASHLIGHT: 1 << 2, // fener açık olsun isteği
  RELOAD: 1 << 3, // basıldığı tik için
  INTERACT: 1 << 4, // basılı tutulduğu sürece
  PILL: 1 << 5, // basıldığı tik için
  SKIP: 1 << 6, // açılışı atlama oyu
});

/** Sağlık durumları. */
export const STATUS = Object.freeze({ OK: 'ok', HURT: 'hurt', DOWN: 'down', DEAD: 'dead', ESCAPED: 'escaped' });

export function createInput() {
  return { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, buttons: 0 };
}

export function createPlayer({ x = 0, y = 0, z = 0, yaw = 0 } = {}) {
  return {
    x, y, z,
    vx: 0, vy: 0, vz: 0,
    yaw,
    pitch: 0,
    grounded: true,
    crouched: false,
    sprinting: false,
    eye: PLAYER.standEye, // yumuşak geçen göz yüksekliği: görüntü ve etkileşim ışını aynı yerden çıkar

    status: STATUS.OK,
    hidden: null, // saklanma yeri kimliği

    stamina: 1,
    exhausted: false,
    staminaRest: 0, // koşu bittikten sonra geçen süre

    flashlightOn: false,
    battery: 1,
    spares: 1,

    stride: 0, // yerde alınan toplam yol: kafa sallanması ve adım sesi için
    impact: 0, // bu tikte yere çarpma hızı
  };
}

export function eyeHeight(player) {
  return player.crouched ? PLAYER.crouchEye : PLAYER.standEye;
}

export function bodyHeight(player) {
  return player.crouched ? PLAYER.crouchHeight : PLAYER.standHeight;
}

export function stepPlayer(player, input, dt, world) {
  if (Number.isFinite(input.yaw)) player.yaw = input.yaw;
  if (Number.isFinite(input.pitch)) player.pitch = Math.min(Math.max(input.pitch, -1.5), 1.5);

  if (player.hidden || player.status === STATUS.DEAD || player.status === STATUS.ESCAPED) {
    rest(player, dt);
    updateFlashlight(player, input, dt);
    return;
  }

  updateCrouch(player, input, world);
  player.eye += (eyeHeight(player) - player.eye) * (1 - Math.exp(-11 * dt));
  const wish = wishDirection(player, input);
  updateStamina(player, input, wish, dt);
  accelerate(player, wish, dt);

  const px = player.x;
  const pz = player.z;
  player.impact = moveBody(world, player, dt, PLAYER.radius, bodyHeight(player), PLAYER);
  if (player.grounded) player.stride += Math.hypot(player.x - px, player.z - pz);

  updateFlashlight(player, input, dt);
}

function updateCrouch(player, input, world) {
  const wantsCrouch = (input.buttons & BUTTON.CROUCH) !== 0 || player.status === STATUS.DOWN;
  if (wantsCrouch) {
    player.crouched = true;
  } else if (player.crouched) {
    // Tavan alçaksa çömelik kal.
    player.crouched = isBlocked(world, player.x, player.y, player.z, PLAYER.radius, PLAYER.standHeight);
  }
}

function wishDirection(player, input) {
  let mx = clampUnit(input.moveX);
  let mz = clampUnit(input.moveZ);
  const length = Math.hypot(mx, mz);
  if (length > 1) {
    mx /= length;
    mz /= length;
  }
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  // yaw = 0 iken ileri -Z yönüdür.
  return { x: mx * cos - mz * sin, z: -mx * sin - mz * cos, forward: mz, length: Math.min(length, 1) };
}

function clampUnit(value) {
  return Number.isFinite(value) ? Math.min(Math.max(value, -1), 1) : 0;
}

/** Hareketsiz kalınan durumlar: yalnız dinlenir. */
function rest(player, dt) {
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.impact = 0;
  player.sprinting = false;
  recover(player, dt);
}

function updateStamina(player, input, wish, dt) {
  const wants = (input.buttons & BUTTON.SPRINT) !== 0;
  player.sprinting = wants && wish.forward > 0.1 && player.grounded
    && !player.crouched && !player.exhausted && player.stamina > 0;

  if (player.sprinting) {
    player.staminaRest = 0;
    player.stamina = Math.max(0, player.stamina - STAMINA.drainPerSecond * dt);
    if (player.stamina === 0) player.exhausted = true;
    return;
  }
  recover(player, dt);
}

function recover(player, dt) {
  player.staminaRest += dt;
  if (player.staminaRest >= STAMINA.regenDelay) {
    player.stamina = Math.min(1, player.stamina + STAMINA.regenPerSecond * dt);
  }
  if (player.exhausted && player.stamina >= STAMINA.recoverAt) player.exhausted = false;
}

function accelerate(player, wish, dt) {
  let speed = player.crouched ? PLAYER.crouchSpeed
    : player.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (player.status === STATUS.HURT) speed *= PLAYER.hurtScale;
  if (player.status === STATUS.DOWN) speed = PLAYER.crawlSpeed;
  const blend = 1 - Math.exp(-(player.grounded ? PLAYER.groundAccel : PLAYER.airAccel) * dt);
  player.vx += (wish.x * speed - player.vx) * blend;
  player.vz += (wish.z * speed - player.vz) * blend;
}

function updateFlashlight(player, input, dt) {
  if (player.status === STATUS.DOWN || player.hidden) {
    player.flashlightOn = false;
    return;
  }
  if ((input.buttons & BUTTON.RELOAD) !== 0 && player.spares > 0 && player.battery < 0.95) {
    player.spares -= 1;
    player.battery = 1;
  }
  player.flashlightOn = (input.buttons & BUTTON.FLASHLIGHT) !== 0 && player.battery > 0;
  if (player.flashlightOn) {
    player.battery = Math.max(0, player.battery - FLASHLIGHT.drainPerSecond * dt);
    if (player.battery === 0) player.flashlightOn = false;
  }
}
