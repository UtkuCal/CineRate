// E2E testleri için ortak yardımcılar.
// Bilerek yalnızca kullanıcının yapabileceği şeyleri yapar (tıklama, yazma, dosya yükleme);
// uygulamanın iç fonksiyonlarını çağırmaz. Böylece kod yeniden düzenlense de testler geçerli kalır.
import { test as base, expect } from '@playwright/test';
import { installTmdbMock } from '../fixtures/tmdb-mock.js';

export const test = base.extend({
    page: async ({ page }, use, testInfo) => {
        const errors = [];
        page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
        page.on('console', m => {
            if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(`console: ${m.text()}`);
        });
        page.on('dialog', d => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });

        await installTmdbMock(page);
        // Yerel config.js'i yok say: testler CI'daki gibi anahtarı Ayarlar'dan (localStorage) alır
        await page.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
        await page.addInitScript(() => {
            if (!localStorage.getItem('cinerate-test-no-key') && !localStorage.getItem('cinerate-tmdb-key')) {
                localStorage.setItem('cinerate-tmdb-key', 'test-key');
            }
        });

        await use(page);

        // Her testin sonunda: beklenmeyen JS hatası, alert vb. olmamalı
        expect(errors, 'Sayfada beklenmeyen hata oluştu').toEqual([]);
    }
});
export { expect };

export async function openApp(page) {
    await page.goto('/index.html');
    // Uygulama başlatıldığında tür etiketleri çizilir; bunu "hazır" işareti olarak kullanıyoruz
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
}

export async function nav(page, name) {
    await page.locator('.nav').getByRole('button', { name, exact: true }).click();
}

export function toast(page) {
    return page.locator('#notification.show');
}

export function card(page, title) {
    return page.locator('.movie-card').filter({ has: page.locator('.movie-title', { hasText: title }) });
}

/**
 * Ekle sayfasından TMDB araması yaparak içerik ekler.
 * @param {object} o  query, pick (seçicide tıklanacak metin), type, status, rating, season, episode, watchedDate
 */
export async function addFromTmdb(page, o) {
    await nav(page, 'Ekle');
    if (o.type) await page.selectOption('#type', o.type);
    if (o.status) await page.selectOption('#status', o.status);
    await page.fill('#title', o.query);
    await page.click('#tmdbSearchBtn');
    if (o.pick) {
        await expect(page.locator('#tmdbPickerModal')).toHaveClass(/show/);
        await page.locator('.picker-item', { hasText: o.pick }).first().click();
    }
    await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
    if (o.rating != null) await page.fill('#rating', String(o.rating));
    if (o.watchedDate) await page.fill('#watchedDate', o.watchedDate);
    if (o.season != null) await page.fill('#progressSeason', String(o.season));
    if (o.episode != null) await page.fill('#progressEpisode', String(o.episode));
    await page.click('#saveBtn');
    await expect(page.locator('#collectionPage')).toBeVisible();
}

// Elle (TMDB'siz) içerik ekleme
export async function addManual(page, { title, type = 'Film', status, rating, director, releaseDate, watchedDate, duration }) {
    await nav(page, 'Ekle');
    await page.selectOption('#type', type);
    if (status) await page.selectOption('#status', status);
    await page.fill('#title', title);
    if (director) await page.fill('#director', director);
    if (releaseDate) await page.fill('#releaseDate', releaseDate);
    if (watchedDate) await page.fill('#watchedDate', watchedDate);
    if (duration) await page.fill('#duration', String(duration));
    if (rating != null) await page.fill('#rating', String(rating));
    await page.click('#saveBtn');
    await expect(page.locator('#collectionPage')).toBeVisible();
}

export async function openSettings(page) {
    await page.getByTitle('Ayarlar').click();
    await expect(page.locator('#settingsModal')).toHaveClass(/show/);
}

// Ayarlar → İçe Aktar ile bir yedek dosyası yükler (koleksiyonu hızlıca doldurmak için de kullanılır)
export async function importBackup(page, data) {
    await openSettings(page);
    await page.locator('#settingsModal input[type=file]').setInputFiles({
        name: 'yedek.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
    });
    await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
    await page.waitForEvent('load');
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
}

// IndexedDB'ye uygulamadan bağımsız, ham olarak veri yazar (eski sürüm verisi simülasyonu için)
export async function writeRawDb(page, entries) {
    await page.evaluate(async entries => {
        const db = await new Promise((res, rej) => {
            const r = indexedDB.open('CineRateDB', 1);
            r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('data')) r.result.createObjectStore('data'); };
            r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
        });
        await new Promise((res, rej) => {
            const tx = db.transaction('data', 'readwrite');
            for (const [k, v] of Object.entries(entries)) tx.objectStore('data').put(v, k);
            tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
        db.close();
    }, entries);
}

export async function readRawDb(page) {
    return page.evaluate(async () => {
        const db = await new Promise((res, rej) => {
            const r = indexedDB.open('CineRateDB', 1);
            r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
        });
        const out = await new Promise((res, rej) => {
            const tx = db.transaction('data', 'readonly');
            const store = tx.objectStore('data');
            const keys = store.getAllKeys(); const vals = store.getAll();
            tx.oncomplete = () => res(Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]])));
            tx.onerror = () => rej(tx.error);
        });
        db.close();
        return out;
    });
}

// Yedek dosyası formatında örnek koleksiyon üretir
export function makeBackup(movies, lists = [], profileName = 'Ana Profil') {
    const pid = 'p_test';
    return {
        profiles: [{ id: pid, name: profileName, avatar: '' }],
        [`movies_${pid}`]: movies,
        [`lists_${pid}`]: lists,
        'cinerate-active-profile': pid
    };
}
