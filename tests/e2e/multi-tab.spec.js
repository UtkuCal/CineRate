// Aynı uygulama birden fazla sekmede açıkken veriler tutarlı kalır (BroadcastChannel senkronizasyonu).
import { test, expect, openApp, card, addFromTmdb } from './helpers.js';
import { installTmdbMock } from '../fixtures/tmdb-mock.js';

async function secondTab(context) {
    const b = await context.newPage();
    await installTmdbMock(b);
    await b.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
    await b.goto('/index.html');
    await expect(b.locator('#genreTags .genre-tag').first()).toBeAttached();
    return b;
}

test('iki sekmede ekleme yapınca hiçbir içerik kaybolmaz', async ({ page, context }) => {
    await openApp(page);
    const b = await secondTab(context);

    await addFromTmdb(page, { query: 'interstellar' });       // A sekmesi
    await expect(card(b, 'Interstellar')).toBeVisible();      // B sekmesi yenilemeden görür
    await addFromTmdb(b, { query: 'pulp' });                   // B sekmesi
    await expect(card(page, 'Pulp Fiction')).toBeVisible();   // A sekmesi de görür

    await page.reload();
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
    await expect(page.locator('.movie-card .movie-title')).toHaveText(['Interstellar', 'Pulp Fiction']);
    await b.close();
});

test('diğer sekmede yapılan silme yansır', async ({ page, context }) => {
    await openApp(page);
    await addFromTmdb(page, { query: 'interstellar' });
    const b = await secondTab(context);
    await card(b, 'Interstellar').getByTitle('Sil').click();
    await b.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
    await expect(page.locator('.movie-card')).toHaveCount(0);
    await b.close();
});

test('başka sekmede silinen içerik düzenlenirken uyarılır ve geri gelmez', async ({ page, context }) => {
    await openApp(page);
    await addFromTmdb(page, { query: 'interstellar', rating: 6 });
    const b = await secondTab(context);
    await card(b, 'Interstellar').getByTitle('Düzenle').click();
    await card(page, 'Interstellar').getByTitle('Sil').click();
    await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
    await expect(b.locator('#notification.show')).toContainText('başka bir sekmede silindi');
    await expect(b.locator('#collectionPage')).toBeVisible();
    await page.reload();
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
    await expect(page.locator('.movie-card')).toHaveCount(0);
    await b.close();
});
