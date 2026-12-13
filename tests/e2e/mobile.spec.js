import { test, expect, openApp, nav, card, addFromTmdb, openSettings } from './helpers.js';

// Sayfa veya bir kapsayıcı yatayda taşıyor mu?
async function overflowX(locator) {
    return locator.evaluate(el => el.scrollWidth - el.clientWidth);
}

test.describe('Mobil görünüm', () => {
    test('sayfalar yatay taşmaz', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'breaking', status: 'watching', season: 1, episode: 1 });
        for (const name of ['Koleksiyonum', 'Ekle', 'Listeler', 'Keşfet', 'İstatistikler', 'Hakkında']) {
            await nav(page, name);
            expect(await overflowX(page.locator('html')), `${name} sayfası taşıyor`).toBeLessThanOrEqual(0);
        }
    });

    test('detay penceresi ekrana sığar', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç' });
        await card(page, 'Inception').locator('.movie-poster-wrapper').click();
        await expect(page.locator('#detailExtra .cast-item').first()).toBeVisible();
        const content = page.locator('#movieDetailModal .modal-content');
        expect(await overflowX(content)).toBeLessThanOrEqual(0);
        const poster = await page.locator('#movieDetailContent .detail-poster').boundingBox();
        const box = await content.boundingBox();
        expect(poster.x).toBeGreaterThanOrEqual(box.x);
        expect(poster.x + poster.width).toBeLessThanOrEqual(box.x + box.width);
    });

    test('ayarlar penceresindeki butonlar kenardan taşmaz', async ({ page }) => {
        await openApp(page);
        await openSettings(page);
        const content = page.locator('#settingsModal .modal-content');
        const box = await content.boundingBox();
        const pad = await content.evaluate(el => parseFloat(getComputedStyle(el).paddingRight));
        for (const btn of await page.locator('#settingsModal .action-grid > *').all()) {
            const b = await btn.boundingBox();
            expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width - pad + 1);
        }
    });
});

test('masaüstünde de ayar butonları hizalı', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 850 });
    await openApp(page);
    await openSettings(page);
    const content = page.locator('#settingsModal .modal-content');
    const box = await content.boundingBox();
    const pad = await content.evaluate(el => parseFloat(getComputedStyle(el).paddingRight));
    for (const btn of await page.locator('#settingsModal .action-grid > *').all()) {
        const b = await btn.boundingBox();
        expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width - pad + 1);
    }
});

test('mobilde üst menü kompakt ve aktif sayfa görünür', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    const h = await page.locator('.header').evaluate(el => el.getBoundingClientRect().height);
    expect(h, 'üst menü yüksekliği').toBeLessThanOrEqual(140);
    await nav(page, 'Hakkında');
    const btn = await page.locator('.nav [data-page="about"]').boundingBox();
    const navBox = await page.locator('.nav').boundingBox();
    expect(btn.x + btn.width).toBeLessThanOrEqual(navBox.x + navBox.width + 1); // aktif sekme kaydırılarak görünür alana gelir
    expect(btn.x).toBeGreaterThanOrEqual(navBox.x - 1);
});
