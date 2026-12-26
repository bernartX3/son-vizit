// Konuşma paketinin biçimi: bir bayt tür, bir bayt gürlük, ardından Opus verisi.
// Sunucu sesi açmaz; boyunu ve hızını denetleyip odadakilere iletir, gürlüğü ise
// yaratığın duyması için kullanır.

export const VOICE = Object.freeze({
  rate: 48000, // Hz
  frame: 1920, // örnek: 40 ms
  bitrate: 28000,
  maxBytes: 600,
  perSecond: 32, // kesintisiz konuşma saniyede 25 pakettir
  burst: 60,
});

/** Gürlük 0-1 arasıdır; bunun altında konuşanı yaratık hiç duymaz. */
export const LOUD = 0.5;

const DATA = 0;
const END = 1;

/** @param {number} level gürlük (0-1); söz yoksa 0 */
export function packVoice(opus, level) {
  const packet = new Uint8Array(opus.byteLength + 2);
  packet[0] = DATA;
  packet[1] = Math.round(Math.min(Math.max(level, 0), 1) * 255);
  packet.set(opus, 2);
  return packet;
}

/** @param {Uint8Array} packet isVoice'tan geçmiş paket */
export function voiceLevel(packet) {
  return packet[0] === DATA ? packet[1] / 255 : 0;
}

/** Sözün bittiğini bildirir: alıcı kalan sesi hemen çalar, kopma sanmaz. */
export const VOICE_END = Uint8Array.of(END);

/** @returns {{end:boolean, opus:Uint8Array}|null} */
export function unpackVoice(packet) {
  const bytes = packet instanceof ArrayBuffer ? new Uint8Array(packet) : packet;
  if (!(bytes instanceof Uint8Array) || !isVoice(bytes)) return null;
  return { end: bytes[0] === END, opus: bytes.subarray(2) };
}

export function isVoice(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > VOICE.maxBytes) return false;
  return bytes[0] === DATA ? bytes.length > 2 : bytes[0] === END && bytes.length === 1;
}
