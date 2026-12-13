// Afişler gösterildiği yere uygun boyutta (srcset) istenir.
import { test, expect, openApp, nav, card, addFromTmdb } from './helpers.js';

test('afişler gösterildiği yere uygun boyutta istenir', async ({ page }) => {
    const requested = [];
    page.on('request', r => { if (r.url().startsWith('https://image.tmdb.org/')) requested.push(r.url()); });
    await openApp(page);
    await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç' });
    const img = card(page, 'Inception').locator('img.movie-poster');
    await expect(img).toHaveAttribute('src', /\/t\/p\/w342\//);
    await expect(img).toHaveAttribute('srcset', /w342\/.+ 342w, .+\/w500\/.+ 500w/);
    await expect.poll(() => img.evaluate(i => i.currentSrc)).toMatch(/\/w342\//); // 1x ekranda küçük boyut seçilir
    expect(requested.some(u => u.includes('/w500/m27205'))).toBe(false);

    await page.locator('#searchInput').pressSequentially('incep');
    await expect(page.locator('.search-dropdown-poster').first()).toHaveAttribute('src', /\/w92\//);
});

test('yüksek çözünürlüklü ekranda kartlar w500 kullanır', async ({ browser }) => {
    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1366, height: 850 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const { installTmdbMock } = await import('../fixtures/tmdb-mock.js');
    await installTmdbMock(page);
    await page.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
    await page.addInitScript(() => localStorage.setItem('cinerate-tmdb-key', 'test-key'));
    await openApp(page);
    await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç' });
    await expect.poll(() => card(page, 'Inception').locator('img.movie-poster').evaluate(i => i.currentSrc)).toMatch(/\/w500\//);
    await ctx.close();
});

test('elle girilen (TMDB dışı) afiş adresi olduğu gibi kullanılır', async ({ page }) => {
    await page.route('https://ornek-resim.test/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }));
    await openApp(page);
    await nav(page, 'Ekle');
    await page.selectOption('#type', 'Film');
    await page.fill('#title', 'Ev Videom');
    await page.fill('#poster', 'https://ornek-resim.test/afis.png');
    await page.click('#saveBtn');
    const img = card(page, 'Ev Videom').locator('img.movie-poster');
    await expect(img).toHaveAttribute('src', 'https://ornek-resim.test/afis.png');
    await expect(img).not.toHaveAttribute('srcset', /.+/);
});
