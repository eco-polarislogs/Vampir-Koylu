import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.apk': 'application/vnd.android.package-archive',
};

/**
 * Oyunun web sürümünü (expo export -p web) ve indirilebilir APK'yı sunar.
 * Klasör yoksa (ör. testlerde, yerel geliştirmede) hiçbir isteği üstlenmez.
 * Uzantısız bilinmeyen yollar (/join, /room/ABCD) tek sayfalık uygulamaya düşer.
 */
export function createStaticSite(rootDir: string | undefined) {
  const root = rootDir ? resolve(rootDir) : undefined;
  const enabled = !!root && existsSync(join(root, 'index.html'));

  function send(res: ServerResponse, file: string, method: string) {
    const ext = extname(file).toLowerCase();
    const size = statSync(file).size;
    const headers: Record<string, string | number> = {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'content-length': size,
      // Derleme çıktısındaki dosya adları içerik özeti taşır: sonsuza dek önbelleklenebilir.
      'cache-control': file.includes(`${sep}_expo${sep}`)
        ? 'public, max-age=31536000, immutable'
        : ext === '.apk'
          ? 'public, max-age=300'
          : 'no-cache',
    };
    if (ext === '.apk') headers['content-disposition'] = 'attachment; filename="gece-yarisi.apk"';
    res.writeHead(200, headers);
    if (method === 'HEAD') return void res.end();
    createReadStream(file).pipe(res);
  }

  /** İsteği üstlendiyse true döner. */
  function handle(req: IncomingMessage, res: ServerResponse): boolean {
    if (!enabled || !root) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      return false;
    }
    if (path.startsWith('/socket.io')) return false;

    const file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return false; // ../ ile kaçış yok
    if (existsSync(file) && statSync(file).isFile()) {
      send(res, file, req.method);
      return true;
    }
    const html = `${file}.html`; // /indir → indir.html
    if (existsSync(html)) {
      send(res, html, req.method);
      return true;
    }
    if (!extname(path)) {
      send(res, join(root, 'index.html'), req.method);
      return true;
    }
    return false;
  }

  return { enabled, handle };
}
