// Yayın ve geliştirme sunucusunu başlatır. Oyun ile sunucu ayrı yerlerdeyse
// (Vercel + Railway) CLIENT_ORIGIN ayarlanır.

import { startServer } from './rooms.js';

const origins = (process.env.CLIENT_ORIGIN ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const server = await startServer({ port: Number(process.argv[2] ?? process.env.PORT) || 3100, origins });
console.log(`Son Vizit sunucusu: http://localhost:${server.port}`);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close().then(() => process.exit(0)));
}
