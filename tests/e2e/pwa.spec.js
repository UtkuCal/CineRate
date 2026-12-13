// PWA: manifest, service worker ve çevrimdışı çalışma
import { test, expect, openApp, addFromTmdb, card, openSettings } from './helpers.js';

test.use({ serviceWorkers: 'allow' });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Service worker'ın kendi istekleri sayfa düzeyindeki taklitleri atlar; afişleri oturum (context) düzeyinde taklit et
test.beforeEach(async ({ context }) => {
    // GitHub'daki gibi config.js yokmuş gibi davran (oturum düzeyinde: service worker'ın istekleri de görür).
    // Bu olmadan, geliştiricinin klasöründe config.js bulunduğu için yalnızca CI'da çıkan hatalar gizleniyordu.
    await context.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
    await context.route('https://image.tmdb.org/**', r => r.fulfill({
        status: 200, contentType: 'image/png', body: PNG, headers: { 'Access-Control-Allow-Origin': '*' }
    }));
    await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
});

test('manifest geçerli ve simgeler erişilebilir', async ({ page, request }) => {
    await openApp(page);
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    const res = await request.get(href);
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest.name).toContain('CineRate');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) {
        const r = await request.get(icon.src);
        expect(r.ok(), icon.src).toBe(true);
    }
});

test('service worker kurulur ve uygulama çevrimdışı açılır', async ({ page, context }) => {
    await openApp(page);
    await addFromTmdb(page, { query: 'interstellar', rating: 8 });
    // Service worker etkinleşip sayfayı kontrol edene kadar bekle
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await expect(card(page, 'Interstellar')).toBeVisible(); // afiş bu yüklemede önbelleğe alınır
    // İnterneti kesmeden önce afişin gerçekten önbelleğe yazılmasını bekle
    await expect.poll(() => page.evaluate(async () => (await (await caches.open('cinerate-images')).keys()).length)).toBeGreaterThan(0);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
    await expect(card(page, 'Interstellar').locator('.rating-number')).toContainText('8.0');
    // decode(): resim gerçekten yüklenip çözülebildiyse başarılı olur (srcset'te 1x1 test resminin naturalWidth'i 0'a yuvarlanır)
    const posterLoaded = await card(page, 'Interstellar').locator('img.movie-poster').evaluate(img => img.decode().then(() => true, () => false));
    expect(posterLoaded, 'afiş çevrimdışı da görünmeli').toBe(true);
    await context.setOffline(false);
});

test('ana ekran kısayolu doğrudan sayfa açar', async ({ page }) => {
    await page.goto('/index.html#discover');
    await expect(page.locator('#discoverPage')).toBeVisible();
    expect(page.url()).not.toContain('#');
});

test('yükleme bölümü tarayıcı izin vermeden görünmez', async ({ page }) => {
    await openApp(page);
    await openSettings(page);
    await expect(page.locator('#installSection')).toBeHidden();
});

test('Chrome uygulamayı kurulabilir buluyor', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Kurulabilirlik denetimi yalnızca Chromium\'da var');
    await openApp(page);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    // Test tarayıcısı gizli pencere modunda çalışır; Chrome orada kuruluma hiç izin vermez. Bu tek neden uygulamayla ilgili değil.
    expect(installabilityErrors.filter(e => e.errorId !== 'in-incognito')).toEqual([]);
    const { url, data } = await cdp.send('Page.getAppManifest');
    expect(url).toContain('manifest.webmanifest');
    expect(data).toContain('CineRate');
});
