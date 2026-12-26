// Yeni tünelin adı, hat kurulduktan birkaç saniye sonra internette bulunur.
// Erken soran bilgisayar "yok" yanıtını bir süre hatırlar; bu yüzden aradaki
// önbelleklere değil, yalnız alan adının kendi sunucularına sorulur.

import { Resolver, resolve4, resolveNs } from 'node:dns/promises';

const EVERY = 400; // ms
const BLIND = 6000; // ms: DNS sorgusu engelliyse yayılma için beklenen süre
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** @returns {Promise<void>} ad bulununca ya da süre dolunca biter, hata vermez */
export async function named(host, within = 15_000) {
  const end = performance.now() + within;
  try {
    const servers = await resolveNs(host.split('.').slice(-2).join('.'));
    const addresses = (await Promise.all(servers.map((name) => resolve4(name).catch(() => [])))).flat();
    const resolver = new Resolver({ timeout: 1500, tries: 1 });
    resolver.setServers(addresses.slice(0, 3));
    while (performance.now() < end) {
      try {
        await resolver.resolve4(host);
        return;
      } catch (error) {
        if (error.code !== 'ENOTFOUND' && error.code !== 'ENODATA') throw error;
      }
      await sleep(EVERY);
    }
  } catch {
    await sleep(BLIND);
  }
}
