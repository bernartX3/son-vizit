// Derlenmiş istemciyi sunan küçük dosya sunucusu.

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.bin': 'application/octet-stream',
};

export function createStaticHandler(directory) {
  const base = resolve(directory);

  return async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return end(response, 405, 'Yöntem desteklenmiyor');
    let path;
    try {
      path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    } catch {
      return end(response, 400, 'Geçersiz adres');
    }
    const file = resolve(join(base, path === '/' ? 'index.html' : path));
    if (file !== base && !file.startsWith(base + sep)) return end(response, 403, 'Yasak');

    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) {
      return end(response, 404, path === '/' ? 'İstemci derlenmemiş. Önce: npm run build' : 'Bulunamadı');
    }
    // Vite'ın assets/ dosyalarının adı içerik özetidir, sonsuza dek saklanabilir.
    // Ses bankası ve modeller büyük: değişmediyse yalnız "aynı" yanıtı gider.
    const tag = `"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`;
    const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    if (request.headers['if-none-match'] === tag) {
      response.writeHead(304, { etag: tag, 'cache-control': cache });
      return response.end();
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'content-length': info.size,
      'x-content-type-options': 'nosniff',
      'cache-control': cache,
      etag: tag,
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  };
}

function end(response, status, text) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(text);
}
