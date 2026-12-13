// İçerik güvenlik politikası (CSP) ve API anahtarının yüklenme biçimi.
// Enjekte edilen kodun gerçekten engellendiğini gösteren test: csp-block.spec.js
import { test, expect, openApp, nav, card, addFromTmdb, openSettings } from './helpers.js';

test('CSP tanımlı ve uygulama onunla hatasız çalışıyor', async ({ page }) => {
    // CSP ihlali konsola hata yazarsa test otomatik olarak başarısız olur (helpers.js)
    await openApp(page);
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç' });
    await card(page, 'Inception').locator('.movie-poster-wrapper').click();
    await expect(page.locator('#detailExtra iframe')).toHaveCount(1); // fragman CSP'ye takılmıyor
    await expect(page.locator('#detailExtra .provider-logos img').first()).toBeVisible();
});

test('config.js satır içi script etiketiyle değil, yalnızca yerelde yüklenir', async ({ page }) => {
    await expect.poll(async () => (await (await page.request.get('/index.html')).text()).includes('src="config.js"')).toBe(false);
    // Yerelde config.js varsa anahtar oradan okunur
    await page.unroute('**/config.js');
    await page.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: "window.CINERATE_CONFIG = { TMDB_API_KEY: 'test-key' };" }));
    await page.addInitScript(() => localStorage.setItem('cinerate-test-no-key', '1'));
    await openApp(page);
    await page.evaluate(() => localStorage.removeItem('cinerate-tmdb-key'));
    await page.reload();
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
    await openSettings(page);
    await expect(page.locator('#tmdbApiKeyStatus')).toContainText('config.js');
    await page.keyboard.press('Escape');
    await nav(page, 'Ekle');
    await page.fill('#title', 'interstellar');
    await page.click('#tmdbSearchBtn');
    await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
});
