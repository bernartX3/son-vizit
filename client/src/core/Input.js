// Klavye ve fareden simülasyonun girdisi. Hangi tuşun ne yaptığı ayarlardadır.

import { BUTTON } from '../../../shared/player.js';

import { keyOf } from './keys.js';

const MAX_MOUSE_STEP = 350; // kilit alınırken bazı tarayıcılar tek seferde dev sıçrama yollar

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.crouch = false;
    this.sprint = false; // koşma tuşu aç/kapat kipindeyken
    this.ran = false;
    this.flashlight = false;
    this.reload = false;
    this.interact = false; // kısa basış iki örnek arasında kaybolmasın
    this.pill = false;
    this.skip = false;
    this.arc = null;
    this.active = false;
    this.onClick = () => {};
    this.onLockChange = () => {};
    this.onDebugKey = () => {};

    for (const type of ['keydown', 'mousedown']) document.addEventListener(type, this.#press);
    for (const type of ['keyup', 'mouseup']) document.addEventListener(type, this.#lift);
    document.addEventListener('mousemove', this.#mouseMove);
    document.addEventListener('contextmenu', (event) => {
      if (!event.target.matches?.('input')) event.preventDefault(); // davet sağ tıkla yapıştırılabilsin
    });
    document.addEventListener('pointerlockchange', () => {
      this.active = document.pointerLockElement === canvas;
      if (!this.active) this.#release();
      this.onLockChange(this.active);
    });
    window.addEventListener('blur', () => this.#release());
  }

  #release() {
    this.keys.clear();
    this.sprint = false;
    this.reload = false;
    this.interact = false;
    this.pill = false;
    this.skip = false;
  }

  /** Yeni maç: bakış yönü doğuş noktasından, duruş ve fener baştan. */
  reset(yaw) {
    this.#release();
    this.yaw = yaw;
    this.pitch = 0;
    this.crouch = false;
    this.flashlight = false;
    this.arc = null;
  }

  /** Saklanırken baş yalnız deliğin, koltukta ön camın çevresinde döner. arc: { yaw, half, reach } ya da null */
  confine(arc) {
    this.arc = arc;
    if (!arc) return;
    this.yaw = arc.yaw;
    this.pitch = 0;
  }

  /** Araba döndü: içindekinin bakışı da onunla döner. */
  turnWith(yaw) {
    const { arc } = this;
    if (!arc) return;
    const turned = Math.atan2(Math.sin(yaw - arc.yaw), Math.cos(yaw - arc.yaw));
    this.yaw += turned;
    arc.yaw += turned;
  }

  /** Fareyi kilitler. Tarayıcı reddederse false döner. */
  async lock() {
    try {
      // Ham girdi: işletim sisteminin fare ivmesi karışmaz.
      await this.canvas.requestPointerLock({ unadjustedMovement: true });
      return true;
    } catch (error) {
      if (error?.name !== 'NotSupportedError') return false;
    }
    try {
      await this.canvas.requestPointerLock();
      return true;
    } catch {
      return false;
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  #press = (event) => {
    if (event.code === 'F3') {
      event.preventDefault();
      if (!event.repeat) this.onDebugKey();
      return;
    }
    if (event.button > 2) event.preventDefault(); // yan tuşlar sayfayı geri götürmesin
    if (!this.active) return;
    const code = keyOf(event);
    if (code === 'Escape') { // tam ekranda Esc tarayıcıya değil buraya gelir
      this.unlock();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    if (code === 'Mouse0') this.onClick();
    if (code === 'Enter') this.skip = true;
    this.keys.add(code);
    const { keys } = this.settings;
    if (code === keys.comel) {
      this.crouch = !this.crouch;
      this.sprint = false;
    } else if (code === keys.kos) this.sprint = !this.sprint;
    else if (code === keys.fener) this.flashlight = !this.flashlight;
    else if (code === keys.pil) this.reload = true;
    else if (code === keys.etkiles) this.interact = true;
    else if (code === keys.ilac) this.pill = true;
  };

  #lift = (event) => {
    if (event.button > 2) event.preventDefault();
    this.keys.delete(keyOf(event));
  };

  #mouseMove = (event) => {
    if (!this.active) return;
    if (Math.abs(event.movementX) > MAX_MOUSE_STEP || Math.abs(event.movementY) > MAX_MOUSE_STEP) return;
    const scale = 0.0021 * this.settings.sensitivity;
    const down = event.movementY * scale * (this.settings.invertY ? -1 : 1);
    this.yaw -= event.movementX * scale;
    const reach = this.arc?.reach ?? (this.arc ? 0.5 : 1.5);
    this.pitch = Math.min(Math.max(this.pitch - down, -reach), reach);
    if (this.arc) this.yaw = Math.min(Math.max(this.yaw, this.arc.yaw - this.arc.half), this.arc.yaw + this.arc.half);
  };

  /** Bir simülasyon adımının girdisi. Tek seferlik tuşlar burada tüketilir. */
  sample(out) {
    const { keys, crouchHold, sprintToggle } = this.settings;
    const held = (action) => (this.keys.has(keys[action]) ? 1 : 0);
    out.moveX = held('sag') - held('sol');
    out.moveZ = held('ileri') - held('geri');
    out.yaw = this.yaw;
    out.pitch = this.pitch;
    const sprint = sprintToggle ? this.sprint : held('kos') === 1;
    if (sprint && out.moveZ > 0) {
      this.crouch = false; // koşmaya kalkınca doğrul
      this.ran = true;
    } else if (this.ran) { // durunca koşma kapanır
      this.ran = false;
      this.sprint = false;
    }
    const crouch = crouchHold ? held('comel') === 1 : this.crouch;
    out.buttons = (sprint ? BUTTON.SPRINT : 0)
      | (crouch ? BUTTON.CROUCH : 0)
      | (this.flashlight ? BUTTON.FLASHLIGHT : 0)
      | (this.reload ? BUTTON.RELOAD : 0)
      | (this.interact || held('etkiles') ? BUTTON.INTERACT : 0)
      | (this.pill ? BUTTON.PILL : 0)
      | (this.skip ? BUTTON.SKIP : 0);
    this.reload = false;
    this.interact = false;
    this.pill = false;
    this.skip = false;
    return out;
  }
}
