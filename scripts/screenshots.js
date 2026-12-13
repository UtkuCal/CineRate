// README ekran görüntülerini üretir: npm run screenshots  →  docs/screenshots/*.jpg
// TMDB yerine testlerdeki sahte API kullanılır; afişler, oyuncu ve platform görselleri
// telif içermeyen, burada çizilen SVG yer tutuculardır. Gerçek API anahtarı gerekmez.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startServer } from '../tests/serve.js';
import { installTmdbMock } from '../tests/fixtures/tmdb-mock.js';

const PORT = 8123;
const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const IMG = 'https://image.tmdb.org/t/p/w500';

const COLLECTION = [
    { id: 1, tmdbId: 27205, mediaType: 'movie', type: 'Film', title: 'Inception', localTitle: 'Başlangıç', director: 'Christopher Nolan', releaseDate: '2010-07-15', duration: 148, tmdbRating: 8.4, genre: ['Aksiyon', 'Bilim Kurgu', 'Macera'], status: 'watched', rating: 9.5, favorite: true, watchedDate: '2024-03-10', poster: `${IMG}/m27205.jpg` },
    { id: 2, tmdbId: 1396, mediaType: 'tv', type: 'Dizi', title: 'Breaking Bad', director: 'Vince Gilligan', releaseDate: '2008-01-20', tmdbRating: 8.9, genre: ['Drama', 'Suç'], status: 'watching', rating: 0, episodeRuntime: 47, seasonCount: 5, seasons: [7, 13, 13, 13, 16].map((n, i) => ({ seasonNumber: i + 1, episodeCount: n })), progress: { season: 3, episode: 7 }, poster: `${IMG}/t1396.jpg` },
    { id: 3, tmdbId: 157336, mediaType: 'movie', type: 'Film', title: 'Interstellar', localTitle: 'Yıldızlararası', director: 'Christopher Nolan', releaseDate: '2014-11-05', duration: 169, tmdbRating: 8.4, genre: ['Macera', 'Drama', 'Bilim Kurgu'], status: 'watched', rating: 9, favorite: true, watchedDate: '2025-01-18', poster: `${IMG}/m157336.jpg` },
    { id: 4, tmdbId: 155, mediaType: 'movie', type: 'Film', title: 'The Dark Knight', localTitle: 'Kara Şövalye', director: 'Christopher Nolan', releaseDate: '2008-07-16', duration: 152, tmdbRating: 8.5, genre: ['Drama', 'Aksiyon', 'Suç', 'Gerilim'], status: 'watched', rating: 8.5, watchedDate: '2023-11-02', poster: `${IMG}/m155.jpg` },
    { id: 5, tmdbId: 70523, mediaType: 'tv', type: 'Dizi', title: 'Dark', director: 'Baran bo Odar, Jantje Friese', releaseDate: '2017-12-01', tmdbRating: 8.4, genre: ['Suç', 'Drama', 'Bilim Kurgu', 'Gizem'], status: 'watched', rating: 9, watchedDate: '2025-06-21', episodeRuntime: 55, seasonCount: 2, seasons: [{ seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 2, episodeCount: 2 }], poster: `${IMG}/t70523.jpg` },
    { id: 6, tmdbId: 680, mediaType: 'movie', type: 'Film', title: 'Pulp Fiction', localTitle: 'Ucuz Roman', director: 'Quentin Tarantino', releaseDate: '1994-09-10', duration: 154, tmdbRating: 8.5, genre: ['Gerilim', 'Suç'], status: 'planned', rating: 0, poster: `${IMG}/m680.jpg` },
    { id: 7, tmdbId: 13, mediaType: 'movie', type: 'Film', title: 'Forrest Gump', director: 'Robert Zemeckis', releaseDate: '1994-06-23', duration: 142, tmdbRating: 8.5, genre: ['Komedi', 'Drama', 'Romantik'], status: 'watched', rating: 8, watchedDate: '2024-08-30', poster: `${IMG}/m13.jpg` },
    { id: 8, type: 'Film', title: 'Ev Videom', director: 'Utku', releaseDate: '2021-05-04', duration: 12, genre: ['Belgesel'], status: 'watched', rating: 7.3, watchedDate: '2025-05-04', poster: '' }
];
const LISTS = [{ id: 'l1', name: 'Nolan Maratonu', items: [1, 3, 4], createdAt: '2025-01-01T00:00:00Z' }];

// ---- Telifsiz yer tutucu görseller ----
const PALETTES = [['#0f766e', '#042f2e'], ['#7c3aed', '#1e1b4b'], ['#b45309', '#1c1917'], ['#be123c', '#1f0a12'], ['#1d4ed8', '#0b1229'], ['#4d7c0f', '#111a05'], ['#a21caf', '#1a0620']];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function wrap(text, max) {
    const lines = [];
    for (const word of text.split(' ')) {
        const last = lines[lines.length - 1];
        if (last && (last + ' ' + word).length <= max) lines[lines.length - 1] = last + ' ' + word;
        else lines.push(word);
    }
    return lines;
}

function posterSvg(key) {
    const item = COLLECTION.find(m => m.poster.endsWith(`/${key}.jpg`));
    const title = item ? item.title : 'CineRate';
    const year = item?.releaseDate?.slice(0, 4) || '';
    const n = [...key].reduce((a, c) => a + c.charCodeAt(0), 0);
    const [c1, c2] = PALETTES[n % PALETTES.length];
    const lines = wrap(title.toUpperCase(), 11);
    const size = lines.some(l => l.length > 8) ? 54 : 68;
    const y0 = 640 - (lines.length - 1) * size * 1.05;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 750" width="500" height="750">
<defs><linearGradient id="g" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<radialGradient id="r" cx="0.7" cy="0.3" r="0.6"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="500" height="750" fill="url(#g)"/><rect width="500" height="750" fill="url(#r)"/>
<circle cx="${150 + (n % 200)}" cy="${260 + (n % 90)}" r="${110 + (n % 60)}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
<circle cx="${330 - (n % 120)}" cy="${330 - (n % 70)}" r="${60 + (n % 40)}" fill="#fff" fill-opacity=".07"/>
<rect x="24" y="24" width="452" height="702" fill="none" stroke="#fff" stroke-opacity=".25"/>
<text x="44" y="${y0 - size * 0.9}" fill="#fff" fill-opacity=".75" font-family="Plus Jakarta Sans, sans-serif" font-size="22" letter-spacing="6">${esc(year)}</text>
${lines.map((l, i) => `<text x="40" y="${y0 + i * size * 1.05}" fill="#fff" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="${size}">${esc(l)}</text>`).join('')}
</svg>`;
}

function avatarSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150"><rect width="100" height="150" fill="#334155"/>
<circle cx="50" cy="58" r="22" fill="#64748b"/><path d="M12 150c4-36 20-52 38-52s34 16 38 52z" fill="#64748b"/></svg>`;
}

function providerSvg(letter) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 92 92"><rect width="92" height="92" rx="18" fill="#475569"/>
<text x="46" y="60" text-anchor="middle" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="40">${letter}</text></svg>`;
}

async function routeImages(page) {
    await page.route('https://image.tmdb.org/**', route => {
        const key = new URL(route.request().url()).pathname.split('/').pop().replace(/\.\w+$/, '');
        let body;
        if (/^[mt]\d+$/.test(key)) body = posterSvg(key);
        else if (key === 'n' || key === 'a') body = providerSvg(key.toUpperCase());
        else body = avatarSvg();
        return route.fulfill({ status: 200, contentType: 'image/svg+xml', body });
    });
    // Fragman yerine sade bir oynatıcı görünümü (ağ gerekmez)
    await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({
        status: 200, contentType: 'text/html',
        body: '<body style="margin:0;background:#0b1120;display:grid;place-items:center;height:100vh"><svg width="72" height="72" viewBox="0 0 72 72"><circle cx="36" cy="36" r="36" fill="#ffffff22"/><path d="M29 22l22 14-22 14z" fill="#fff"/></svg></body>'
    }));
}

async function newPage(browser, { width, height, theme = 'dark', scale = 2 }) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, serviceWorkers: 'block', locale: 'tr-TR', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await installTmdbMock(page);
    await routeImages(page);
    await page.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
    await page.addInitScript(t => {
        localStorage.setItem('cinerate-tmdb-key', 'demo');
        localStorage.setItem('cinerate-theme', t);
        localStorage.setItem('cinerate-sort-by', 'rating-desc');
    }, theme);
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.locator('#genreTags .genre-tag').first().waitFor({ state: 'attached' });
    return page;
}

async function seed(page) {
    await page.getByTitle('Ayarlar').click();
    const backup = { profiles: [{ id: 'p_demo', name: 'Utku', avatar: '' }], movies_p_demo: COLLECTION, lists_p_demo: LISTS, 'cinerate-active-profile': 'p_demo' };
    await page.locator('#settingsModal input[type=file]').setInputFiles({ name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await Promise.all([page.waitForEvent('load'), page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click()]);
    await page.locator('.movie-card').first().waitFor();
}

async function settle(page) {
    await page.evaluate(() => document.fonts.ready);
    // Yalnızca ekranda görünen resimleri bekle (aşağıdakiler lazy yüklenir)
    await page.waitForFunction(() => [...document.images].every(i => {
        const r = i.getBoundingClientRect();
        return i.complete || r.bottom < 0 || r.top > innerHeight || r.width === 0;
    }));
    await page.waitForTimeout(300);
}

// Öğeyi sabit üst menünün hemen altına kaydırır
async function scrollUnderHeader(page, target, gap = 16) {
    const locator = typeof target === 'string' ? page.locator(target).first() : target;
    await locator.evaluate((el, gap) => {
        const header = document.querySelector('.header').getBoundingClientRect().height;
        scrollTo(0, el.getBoundingClientRect().top + scrollY - header - gap);
    }, gap);
}

async function shot(page, name) {
    await settle(page);
    // 2x çözünürlükte JPEG: keskin ama depoyu şişirmeyen boyut
    await page.screenshot({ path: `${OUT}${name}.jpg`, type: 'jpeg', quality: 88 });
    console.log(`docs/screenshots/${name}.jpg`);
}

const server = startServer(PORT);
const browser = await chromium.launch();
try {
    await mkdir(OUT, { recursive: true });

    // Masaüstü: koleksiyon, detay, istatistik (koyu tema)
    let page = await newPage(browser, { width: 1280, height: 800 });
    await seed(page);
    await scrollUnderHeader(page, '.sort-label', 24);
    await shot(page, 'collection');
    await page.locator('.movie-card', { hasText: 'Inception' }).locator('.movie-poster-wrapper').click();
    await page.locator('#detailExtra iframe').waitFor();
    await shot(page, 'detail');
    await page.keyboard.press('Escape');
    await page.locator('.nav').getByRole('button', { name: 'İstatistikler', exact: true }).click();
    await page.locator('#statsPage').waitFor();
    await scrollUnderHeader(page, '.stats-grid', 24);
    await shot(page, 'stats');
    await page.context().close();

    // Mobil: açık tema
    page = await newPage(browser, { width: 390, height: 844, theme: 'light', scale: 2 });
    await seed(page);
    // Bölüm takibini göstermek için devam eden dizinin kart gövdesi
    await scrollUnderHeader(page, page.locator('.movie-card', { hasText: 'Breaking Bad' }), -280);
    await shot(page, 'mobile');
    await page.context().close();
} finally {
    await browser.close();
    server.close();
}
