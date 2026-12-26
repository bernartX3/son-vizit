/** Geçen süre, çevrilecek mesaj olarak: "12 dk 5 sn". */
export function clock(seconds) {
  return ['{dk} dk {sn} sn', { dk: Math.floor(seconds / 60), sn: seconds % 60 }];
}
