import { test, expect, openApp, nav, toast, card, addFromTmdb, addManual } from './helpers.js';

test.describe('Detay penceresi', () => {
    test('TMDB detayları: özet, fragman, platformlar, oyuncular, öneriler', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç', rating: 9 });
        await card(page, 'Inception').locator('.movie-poster-wrapper').click();

        const modal = page.locator('#movieDetailModal');
        await expect(modal).toHaveClass(/show/);
        await expect(modal.locator('.detail-title')).toHaveText('Inception');
        await expect(modal.locator('.detail-subtitle')).toHaveText('Başlangıç');
        await expect(modal.locator('#detailOverview')).toContainText('Rüyaların içine');
        await expect(modal.locator('.trailer-wrap iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/YoHD9XEInc0/);
        await expect(modal.locator('.provider-group')).toHaveCount(2);
        await expect(modal.locator('.provider-logos img').first()).toHaveAttribute('alt', 'Netflix');
        await expect(modal.locator('.cast-item')).toHaveCount(10);
        await expect(modal.locator('.reco-card')).toHaveCount(3);
        await expect(modal).toContainText('Veri: JustWatch');
    });

    test('özet Türkçe yoksa İngilizcesi gösterilir', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Interstellar').locator('.movie-poster-wrapper').click();
        await expect(page.locator('#detailOverview')).toHaveText('English fallback overview.');
    });

    test('öneriden İzleyeceğim olarak ekleme ve koleksiyondakine geçiş', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç' });
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Inception').locator('.movie-poster-wrapper').click();

        const reco = page.locator('#detailExtra .reco-card', { hasText: 'Kara Şövalye' });
        await reco.getByRole('button', { name: '+ İzleyeceğim' }).click();
        await expect(reco.getByRole('button')).toHaveText('Eklendi ✓');
        await expect(toast(page)).toContainText("İzleyeceklerim'e eklendi");

        await page.locator('#detailExtra .reco-card', { hasText: 'Yıldızlararası' }).getByRole('button', { name: /Koleksiyonda/ }).click();
        await expect(page.locator('#movieDetailModal .detail-title')).toHaveText('Interstellar');
        await page.keyboard.press('Escape');

        await expect(page.locator('#plannedCount')).toHaveText('1');
        await expect(card(page, 'The Dark Knight').locator('.movie-status-badge')).toHaveText('İzleyeceğim');
    });

    test('durum değiştirme, favori ve kapanınca fragmanın durması', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Interstellar').locator('.movie-poster-wrapper').click();
        await page.selectOption('#detailStatus', 'planned');
        await expect(toast(page)).toContainText('İzleyeceğim');
        await page.getByRole('button', { name: /Favorilere Ekle/ }).click();
        await expect(page.getByRole('button', { name: /Favorilerden Çıkar/ })).toBeVisible();
        await expect(page.locator('#movieDetailModal iframe')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('#movieDetailModal')).not.toHaveClass(/show/);
        await expect(page.locator('#movieDetailModal iframe')).toHaveCount(0); // video DOM'dan kaldırıldı
        await expect(card(page, 'Interstellar').locator('.movie-status-badge')).toHaveText('İzleyeceğim');
        await expect(page.locator('#favoriteCount')).toHaveText('1');
    });

    test('dizi ilerlemesi detayda gösterilir ve ilerletilir', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'breaking', status: 'watching', season: 2, episode: 3 });
        await card(page, 'Breaking Bad').locator('.movie-poster-wrapper').click();
        const box = page.locator('#movieDetailContent .progress-box');
        await expect(box).toContainText('2. Sezon 3. Bölüm');
        await expect(box).toContainText('10/62');
        await box.getByRole('button', { name: '+1 Bölüm' }).click();
        await expect(box).toContainText('2. Sezon 4. Bölüm');
    });

    test('TMDB bağlantısı olmayan içerikte bilgi notu, Düzenle butonu çalışır', async ({ page }) => {
        await openApp(page);
        await addManual(page, { title: 'Ev Videom' });
        await card(page, 'Ev Videom').locator('.movie-poster-wrapper').click();
        await expect(page.locator('#detailExtra')).toContainText('TMDB ile bağlantılı değil');
        await page.locator('#movieDetailContent').getByRole('button', { name: 'Düzenle' }).click();
        await expect(page.locator('#addPage')).toBeVisible();
        await expect(page.locator('#title')).toHaveValue('Ev Videom');
        await expect(page.locator('#movieDetailModal')).not.toHaveClass(/show/);
    });

    test('arka plana tıklamak pencereyi kapatır', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Interstellar').locator('.movie-poster-wrapper').click();
        await expect(page.locator('#movieDetailModal')).toHaveClass(/show/);
        await page.mouse.click(5, 5);
        await expect(page.locator('#movieDetailModal')).not.toHaveClass(/show/);
    });
});

test.describe('Keşfet', () => {
    test('öneri yokken yönlendirici boş durum', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 5 });
        await nav(page, 'Keşfet');
        await expect(page.locator('#discoverEmpty')).toBeVisible();
        await expect(page.locator('#discoverEmptyTitle')).toHaveText('Henüz öneri yok');
    });

    test('favori ve yüksek puanlılara göre öneriler, koleksiyondakiler hariç', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç', rating: 9 });
        await addFromTmdb(page, { query: 'breaking', rating: 8 });
        await nav(page, 'Keşfet');
        const grid = page.locator('#discoverGrid');
        // Inception → Interstellar, Dark Knight, Pulp Fiction; Breaking Bad → Dark, Pulp Fiction
        await expect(grid.locator('.reco-card')).toHaveCount(4);
        await expect(grid.locator('.reco-card').first()).toContainText('Ucuz Roman'); // iki kaynakta da çıktığı için en üstte
        await expect(grid.locator('.reco-card').first()).toContainText('Inception');
        await expect(grid.locator('.reco-title', { hasText: 'Breaking Bad' })).toHaveCount(0);

        await grid.locator('.reco-card', { hasText: 'Dark' }).filter({ hasText: 'Dizi' }).getByRole('button').click();
        await expect(toast(page)).toContainText('eklendi');
        await page.getByRole('button', { name: 'Önerileri Yenile' }).click();
        await expect(grid.locator('.reco-card')).toHaveCount(3);
    });
});
