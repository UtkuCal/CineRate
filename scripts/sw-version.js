// Service worker sürümünü, önbelleğe alınan dosyaların içeriğinden otomatik üretir.
// Bir dosya değişince özet (hash) değişir → yeni sürüm → kullanıcılarda eski önbellek temizlenir.
// Kullanım: npm run sw:version   (birim testi, sürüm güncel değilse hatırlatır)
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SW = join(ROOT, 'sw.js');
const TEXT = /\.(js|html|css|json|svg|webmanifest|md)$/i;

export async function computeSwVersion() {
    const sw = await readFile(SW, 'utf8');
    const files = [...sw.match(/const APP_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    const hash = createHash('sha256');
    // sw.js'nin VERSION satırı hariç kendisi de özete girer (strateji değişirse de yeni sürüm olsun)
    hash.update(sw.replace(/\r\n/g, '\n').replace(/const VERSION = '[^']*';/, ''));
    for (const file of files) {
        const path = join(ROOT, file === './' ? 'index.html' : file);
        const buf = await readFile(path);
        // Windows'ta git satır sonlarını CRLF'ye çevirebilir; aynı içerik aynı özeti versin diye LF'ye normalleştir
        hash.update(file).update(TEXT.test(path) ? buf.toString('utf8').replace(/\r\n/g, '\n') : buf);
    }
    return 'h' + hash.digest('hex').slice(0, 10);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const version = await computeSwVersion();
    const sw = await readFile(SW, 'utf8');
    await writeFile(SW, sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
    console.log(`sw.js VERSION = ${version}`);
}
