// Tam ekran. Programda pencerenin kendisi büyür; tarayıcı ise yalnız tıklama ya da
// tuşla birlikte izin verir.

import { shell } from './shell.js';

export const canFullscreen = shell !== null || Boolean(globalThis.document?.fullscreenEnabled);

export async function setFullscreen(on) {
  if (shell) {
    shell.tell(`tamekran ${Number(on)}`);
    return;
  }
  if (!canFullscreen || on === Boolean(document.fullscreenElement)) return;
  if (!on) {
    await document.exitFullscreen();
    return;
  }
  await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  // Esc yalnız duraklatsın, tam ekrandan çıkarmasın. Basılı tutmak yine çıkarır.
  await navigator.keyboard?.lock?.(['Escape']).catch(() => {});
}

/** Tam ekran başka yoldan (F11, Alt+Enter, Esc) değişince de haber verir. */
export function watchFullscreen(changed) {
  if (shell) {
    shell.listen((message) => {
      if (message.startsWith('tamekran ')) changed(message.endsWith('1'));
    });
  } else {
    document.addEventListener('fullscreenchange', () => changed(Boolean(document.fullscreenElement)));
  }
}
