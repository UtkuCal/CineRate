// Service worker'ın önbellek listesi güncel mi? Yeni bir JS dosyası eklenip listeye yazılmazsa
// uygulama çevrimdışıyken açılmaz; bu test bunu yakalar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSwVersion } from '../../scripts/sw-version.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

async function listJs(dir) {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...await listJs(full));
        else if (entry.name.endsWith('.js')) out.push(relative(ROOT, full).split('\\').join('/'));
    }
    return out;
}

async function appFiles() {
    const sw = await readFile(join(ROOT, 'sw.js'), 'utf8');
    const block = sw.match(/const APP_FILES = \[([\s\S]*?)\];/)[1];
    return [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
}

test('js/ altındaki her dosya service worker önbellek listesinde', async () => {
    const listed = await appFiles();
    for (const file of await listJs(join(ROOT, 'js'))) {
        assert.ok(listed.includes(file), `${file} sw.js APP_FILES listesinde yok`);
    }
});

test('önbellek listesindeki her dosya gerçekten var', async () => {
    for (const file of await appFiles()) {
        if (file === './') continue;
        await access(join(ROOT, file));
    }
});

test('manifest simgeleri mevcut', async () => {
    const manifest = JSON.parse(await readFile(join(ROOT, 'manifest.webmanifest'), 'utf8'));
    for (const icon of manifest.icons) await access(join(ROOT, icon.src));
});

test('service worker sürümü dosya içeriğiyle güncel (değilse: npm run sw:version)', async () => {
    const sw = await readFile(join(ROOT, 'sw.js'), 'utf8');
    const current = sw.match(/const VERSION = '([^']+)'/)[1];
    assert.equal(current, await computeSwVersion(), "sw.js içindeki VERSION güncel değil. 'npm run sw:version' çalıştır.");
});
