// Masaüstü sürümünde oda sunucusu bu bilgisayardadır; adresi sayfaya yazılı gelir.
// Tarayıcı sürümünde `local` null'dır.

const rooms = document.querySelector('meta[name="oda-sunucusu"]')?.content;

const discord = document.querySelector('meta[name="discord"]') !== null; // programda Discord numarası tanımlı

export const local = rooms ? { rooms, openLine, findRoom, discord } : null;

/**
 * Arkadaşların ulaşacağı adresi açar ve oda kodunun altına yazar.
 * @returns {Promise<{url:string, listed:boolean}>} listed: arkadaşlar yalnız kodla bulabilir
 */
async function openLine(code) {
  const reply = await ask('/yerel/davet', code);
  if (!reply?.url) throw new Error(reply?.error ?? 'Davet hattı açılamadı. Yeniden dene.');
  return reply;
}

/** Kodun odasının adresi. */
async function findRoom(code) {
  const reply = await ask('/yerel/bul', code);
  if (!reply?.url) throw new Error(reply?.error ?? 'Oda bulunamadı. Yeniden dene.');
  return reply.url;
}

function ask(path, code) {
  return fetch(path, { method: 'POST', body: JSON.stringify({ code }) }).then((r) => r.json()).catch(() => null);
}
