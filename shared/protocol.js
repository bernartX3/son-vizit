// Ağ sözleşmesi. İstemci ile sunucunun sürümü uyuşmazsa sunucu bağlantıyı reddeder.

export const PROTOCOL_VERSION = 7;

export const EVENT = Object.freeze({
  // istemci -> sunucu; hepsi onaylıdır ve { ok:true, ... } ya da { ok:false, error } döner
  PING: 'ping:rtt', // yanıtı boştur, gecikme ölçer
  CREATE: 'room:create', // { name }
  JOIN: 'room:join', // { code, name }
  RESUME: 'room:resume', // { code, token }: kopan ya da sayfayı yenileyen oyuncu yerine döner
  LEAVE: 'room:leave',
  READY: 'room:ready', // { ready }
  START: 'room:start',

  // istemci -> sunucu, onaysız
  INPUT: 'input', // { s, i:[[moveX, moveZ, yaw, pitch, buttons], ...] }
  VOICE: 'voice', // shared/voice.js paketi; sunucu odadakilere (konuşanın kimliği, paket) olarak iletir

  // sunucu -> istemci
  LOBBY: 'lobby', // { code, host, state, members:[{ id, name, color, ready, away }] }
  MATCH: 'match', // { you, state }: maç başladı ya da maça dönüldü
  GAME: 'game', // tür, veri: Room olayları, sıralı ve güvenilir
  SNAPSHOT: 'snap', // Room.snapshotFor(), kaybolabilir
});

export const NAME_LENGTH = 14;
export const CODE_LENGTH = 4;
/** Birbirine karışan harfler (I, O, Q, W, X) ve rakamlar yok: kod sesli söylenebilsin. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';
