// Büyük koleksiyonla performans ölçümü (2.000 içerik). Eşikler, sıradan bir dizüstünde rahatça karşılanacak şekilde cömerttir.
import { test, expect, openApp, nav, importBackup, makeBackup } from './helpers.js';

function bigCollection(n) {
    const genres = ['Drama', 'Komedi', 'Aksiyon', 'Bilim Kurgu', 'Gerilim'];
    return Array.from({ length: n }, (_, i) => ({
        id: 1_000_000 + i, title: `Yapım ${i}`, type: i % 3 ? 'Film' : 'Dizi',
        status: ['watched', 'watching', 'planned'][i % 3], genre: [genres[i % 5], genres[(i + 2) % 5]],
        director: `Yönetmen ${i % 50}`, releaseDate: `${1950 + (i % 75)}-06-01`, watchedDate: `${2015 + (i % 10)}-01-01`,
        poster: '', tmdbRating: (i % 90) / 10, rating: i % 3 === 0 ? 0 : (i % 10) + 1, favorite: i % 17 === 0,
        duration: i % 3 ? 100 + (i % 60) : null, seasonCount: i % 3 ? null : 3, episodeRuntime: 45,
        seasons: i % 3 ? null : [{ seasonNumber: 1, episodeCount: 10 }, { seasonNumber: 2, episodeCount: 10 }],
        progress: i % 3 === 1 && !(i % 3) ? { season: 1, episode: 3 } : null, addedAt: new Date(Date.UTC(2024, 0, 1) + i * 60000).toISOString()
    }));
}

test('2.000 içerikte arayüz hızlı kalır', async ({ page }) => {
    test.setTimeout(120_000);
    await openApp(page);
    await importBackup(page, makeBackup(bigCollection(2000)));
    await expect(page.locator('#collectionStats')).toContainText('2000 içerik');

    const measure = async (label, action, done) => {
        const t0 = Date.now();
        await action();
        await done();
        const ms = Date.now() - t0;
        console.log(`  ⏱  ${label}: ${ms} ms`);
        return ms;
    };

    const results = {};
    results.reload = await measure('Sayfa açılışı (2000 içerik yükleme + çizim)', () => page.reload(), () => expect(page.locator('.movie-card')).toHaveCount(12));
    results.sort = await measure('Puana göre sıralama', () => page.selectOption('#sortSelect', 'rating-desc'), () => expect(page.locator('.movie-card').first()).toContainText('10.0'));
    results.filter = await measure('Durum filtresi', () => page.locator('.status-tab[data-status=planned]').click(), () => expect(page.locator('#totalCount')).toHaveText('666'));
    await page.locator('.status-tab[data-status=all]').click();
    results.search = await measure('Arama ("yönetmen 7", gecikme dahil)', () => page.fill('#searchInput', 'yönetmen 7'), async () => {
        await expect(page.locator('.movie-card').first()).toContainText('Yönetmen 7');
        await expect(page.locator('.page-btn', { hasText: /^4$/ })).toBeVisible(); // 40 sonuç = 4 sayfa
    });
    results.stats = await measure('İstatistik sayfası', () => nav(page, 'İstatistikler'), () => expect(page.locator('#statsTotal')).toHaveText('2000'));
    await nav(page, 'Koleksiyonum');
    await page.fill('#searchInput', '');
    await page.waitForTimeout(1200); // arama temizlenince oynayan giriş animasyonu bitsin
    results.fav = await measure('Favori değiştirme (kayıt + yeniden çizim)', () => page.locator('.movie-card').first().getByTitle('Favori').click(), () => expect(page.locator('#notification.show')).toBeVisible());

    expect(results.reload).toBeLessThan(3000);
    for (const k of ['sort', 'filter', 'stats', 'fav']) expect(results[k], k).toBeLessThan(1000);
    expect(results.search).toBeLessThan(1500);
});
