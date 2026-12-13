// Girdi doğrulama: zararlı yedek, boş adlar, tekrar eden içerik ve ondalıklı puan.
import { test, expect, openApp, nav, toast, card, addFromTmdb, addManual, importBackup, makeBackup } from './helpers.js';

test('zararlı yedek sayfaya HTML/öznitelik ekleyemez', async ({ page }) => {
    await openApp(page);
    const evil = '<img src=x class="enjekte" onerror="this.dataset.calisti=1">';
    await importBackup(page, makeBackup([
        { id: '1" data-x="y', title: 'A', type: 'Film', status: 'watched', duration: evil, rating: 5, genre: [] },
        { id: 2, title: 'B', type: 'Dizi', status: 'watching', seasonCount: evil, episodeRuntime: evil,
          progress: { season: evil, episode: 1 }, genre: [] }
    ], [{ id: 'l1', name: 'Liste', items: ['1" data-x="y', 2], createdAt: '2025-01-01T00:00:00Z' }]));
    await expect(page.locator('.movie-card')).toHaveCount(2);
    await expect(page.locator('img.enjekte')).toHaveCount(0);
    await expect(page.locator('[data-x]')).toHaveCount(0);
    await card(page, 'B').locator('.movie-poster-wrapper').click();
    await expect(page.locator('#movieDetailModal img.enjekte')).toHaveCount(0);
    await page.keyboard.press('Escape');
    // ID'si değiştirilen içerik listede hâlâ görünmeli
    await nav(page, 'Listeler');
    await page.getByRole('button', { name: 'Görüntüle' }).click();
    await expect(page.locator('#viewListContent .draggable-item')).toHaveCount(2);
});

test('sadece boşluktan oluşan isim kaydedilmez', async ({ page }) => {
    await openApp(page);
    await nav(page, 'Ekle');
    await page.selectOption('#type', 'Film');
    await page.fill('#title', '    ');
    await page.click('#saveBtn');
    await expect(toast(page)).toContainText('ad');
    await expect(page.locator('#addPage')).toBeVisible();
    await expect(page.locator('#title')).toBeFocused();
    await nav(page, 'Koleksiyonum');
    await expect(page.locator('.movie-card')).toHaveCount(0);
});

test('boş liste adında uyarı verilir', async ({ page }) => {
    await openApp(page);
    await nav(page, 'Listeler');
    await page.getByRole('button', { name: 'Yeni Liste Oluştur' }).click();
    await page.fill('#listName', '   ');
    await page.locator('#createListModal').getByRole('button', { name: 'Oluştur' }).click();
    await expect(toast(page)).toContainText('Liste adı');
    await expect(page.locator('.list-card')).toHaveCount(0);
});

test('elle eklenen aynı adlı içerik onayla eklenebilir; TMDB tekrarı yine engellenir', async ({ page }) => {
    await openApp(page);
    await addManual(page, { title: 'Doğum Günü', type: 'Film' });
    await nav(page, 'Ekle');
    await page.selectOption('#type', 'Film');
    await page.fill('#title', 'Doğum Günü');
    await page.click('#saveBtn');
    await expect(page.locator('#confirmModal')).toHaveClass(/show/);
    await expect(page.locator('#confirmMessage')).toContainText('Doğum Günü');
    await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
    await expect(page.locator('#collectionPage')).toBeVisible();
    await expect(page.locator('.movie-card')).toHaveCount(2);

    await addFromTmdb(page, { query: 'interstellar' });
    await nav(page, 'Ekle');
    await page.fill('#title', 'interstellar');
    await page.click('#tmdbSearchBtn');
    await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
    await page.click('#saveBtn');
    await expect(toast(page)).toContainText('zaten mevcut');
    await expect(page.locator('#confirmModal')).not.toHaveClass(/show/);
});

test('7,3 gibi ondalıklı puan girilebilir', async ({ page }) => {
    await openApp(page);
    await addManual(page, { title: 'Ev Videom', type: 'Film', rating: 7.3 });
    await expect(card(page, 'Ev Videom').locator('.rating-number')).toContainText('7.3');
});
