import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const serverPort = 3100; // package.json'daki dev:server ile aynı; PORT yalnız yayında geçerli

export default defineConfig({
  root: `${root}client`,
  envDir: root,
  resolve: { alias: { '@shared': `${root}shared` } },
  server: {
    port: 5180,
    strictPort: true,
    fs: { allow: [root] },
    proxy: { '/socket.io': { target: `http://127.0.0.1:${serverPort}`, ws: true } },
  },
  build: {
    outDir: `${root}dist`,
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1000, // three.js tek parça
  },
});
