// Bağımlılıksız basit statik sunucu: `npm start` → http://localhost:8000
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

/**
 * İstenen yolu proje klasörü içinde çözer; dışarı çıkıyorsa null döner.
 * Not: Yalnızca "startsWith(root)" kontrolü yetmez — "/home/u/cinerate-gizli" de "/home/u/cinerate" ile başlar.
 * Bu yüzden ya kökün kendisi ya da "kök + ayraç" ile başlayan yollar kabul edilir.
 */
export function resolveSafePath(root, urlPath) {
    const file = normalize(join(root, urlPath));
    return file === root || file.startsWith(root.endsWith(sep) ? root : root + sep) ? file : null;
}

export function startServer(port = Number(process.env.PORT) || 8000, root = ROOT) {
    return createServer(async (req, res) => {
        try {
            const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
            let file = resolveSafePath(root, urlPath);
            if (!file) { res.writeHead(403).end(); return; }
            if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
            const body = await readFile(file);
            res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
            res.end(body);
        } catch {
            res.writeHead(404).end('Not found');
        }
    }).listen(port, () => console.log(`CineRate: http://localhost:${port}`));
}

// Doğrudan çalıştırıldıysa (node tests/serve.js) sunucuyu başlat; testlerden içe aktarılınca başlatma
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    startServer();
}
