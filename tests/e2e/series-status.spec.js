import { test, expect, openApp, nav, toast, card, addFromTmdb, importBackup, makeBackup } from './helpers.js';

test.describe('İzleme durumu ve bölüm takibi', () => {
    test('durum alanları forma göre gizlenir/gösterilir', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await expect(page.locator('#progressGroup')).toBeHidden();
        await page.selectOption('#type', 'Dizi');
        await expect(page.locator('#seasonCountGroup')).toBeVisible();
        await expect(page.locator('#durationGroup')).toBeHidden();
        await page.selectOption('#status', 'watching');
        await expect(page.locator('#progressGroup')).toBeVisible();
        await page.selectOption('#status', 'planned');
        await expect(page.locator('#progressGroup')).toBeHidden();
        await expect(page.locator('#ratingGroup')).toBeHidden();
        await expect(page.locator('#watchedDateGroup')).toBeHidden();
        await page.selectOption('#type', 'Film');
        await expect(page.locator('#durationGroup')).toBeVisible();
    });

    test('koleksiyon aramasından TMDB kısayolu ile dizi eklenir', async ({ page }) => {
        await openApp(page);
        await page.locator('#searchInput').pressSequentially('breaking');
        const shortcut = page.locator('.search-dropdown-tmdb');
        await expect(shortcut).toBeVisible();
        await shortcut.click();
        await expect(page.locator('#addPage')).toBeVisible();
        await expect(page.locator('#title')).toHaveValue('Breaking Bad');
        await expect(page.locator('#type')).toHaveValue('Dizi');
        await expect(page.locator('#director')).toHaveValue('Vince Gilligan');
        await expect(page.locator('#searchInput')).toHaveValue('');
    });

    test('+1 Bölüm sezon geçişini ve bitirmeyi yönetir', async ({ page }) => {
        await openApp(page);
        // Dark: 2 sezon x 2 bölüm (özel bölümler sayılmaz)
        await addFromTmdb(page, { query: 'dark', type: 'Dizi', status: 'watching', season: 1, episode: 1 });
        const c = card(page, 'Dark');
        await expect(c.locator('.movie-status-badge')).toHaveText('İzliyorum');
        await expect(c.locator('.progress-label')).toContainText('S1 • B1');
        await expect(c.locator('.progress-label')).toContainText('(1/4)');

        await c.getByRole('button', { name: '+1 Bölüm' }).click();
        await expect(c.locator('.progress-label')).toContainText('S1 • B2');
        await c.getByRole('button', { name: '+1 Bölüm' }).click();
        await expect(c.locator('.progress-label')).toContainText('S2 • B1'); // sonraki sezona geçti
        await expect(c.locator('.progress-label')).toContainText('(3/4)');
        await c.getByRole('button', { name: '+1 Bölüm' }).click();

        await expect(toast(page)).toContainText('bitirdin');
        await expect(c.locator('.movie-status-badge')).toHaveText('İzledim');
        await expect(c.locator('.progress-box')).toHaveCount(0);
        await expect(page.locator('#watchedCount')).toHaveText('1');
        await expect(page.locator('#watchingCount')).toHaveText('0');
    });

    test('İzleyeceğim → hızlı butonlar ve tarih', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', status: 'planned' });
        await addFromTmdb(page, { query: 'breaking', status: 'planned' });
        await expect(page.locator('#plannedCount')).toHaveText('2');

        await card(page, 'Interstellar').getByRole('button', { name: /İzledim/ }).click();
        await expect(card(page, 'Interstellar').locator('.movie-status-badge')).toHaveText('İzledim');

        await card(page, 'Breaking Bad').getByRole('button', { name: /İzlemeye Başla/ }).click();
        const bb = card(page, 'Breaking Bad');
        await expect(bb.locator('.progress-label')).toContainText('S1 • B0');
        await expect(bb.locator('.progress-label')).toContainText('(0/62)');
        await expect(bb.getByRole('button', { name: /Bitirdim/ })).toHaveCount(0); // dizi izlenirken ilerleme kutusu gösterilir

        // Interstellar'ın izlenme tarihi bugün olarak dolmalı
        await card(page, 'Interstellar').locator('.movie-poster-wrapper').click();
        const today = new Date().toLocaleDateString('tr-TR');
        await expect(page.locator('#movieDetailContent')).toContainText(`İzlenme Tarihi: ${today}`);
    });

    test('durum sekmeleri ve tip filtreleri birlikte çalışır', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await addFromTmdb(page, { query: 'pulp', status: 'planned' });
        await addFromTmdb(page, { query: 'dark', type: 'Dizi', status: 'watching' });

        await page.locator('.status-tab[data-status=planned]').click();
        await expect(page.locator('.movie-card .movie-title')).toHaveText(['Pulp Fiction']);
        await expect(page.locator('#totalCount')).toHaveText('1');
        await page.locator('.filters [data-filter=Dizi]').click();
        await expect(page.locator('.movie-card')).toHaveCount(0);
        await page.locator('.status-tab[data-status=watching]').click();
        await expect(page.locator('.movie-card .movie-title')).toHaveText(['Dark']);
        await page.locator('.status-tab[data-status=all]').click();
        await page.locator('.filters [data-filter=all]').click();
        await expect(page.locator('.movie-card')).toHaveCount(3);
    });

    test('İzleyeceğim seçilince puan ve izlenme tarihi kaydedilmez', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.fill('#title', 'interstellar');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
        await page.fill('#rating', '9');
        await page.fill('#watchedDate', '2024-01-01');
        await page.selectOption('#status', 'planned');
        await page.click('#saveBtn');
        await expect(card(page, 'Interstellar').locator('.rating-number')).toContainText('-');
    });
});

test.describe('Bölüm takibinde sınır durumları', () => {
    test('olmayan sezon kaydedilmez; geçerli sezonla dizi bitirilebilir', async ({ page }) => {
        await openApp(page);
        // Dark: 2 sezon x 2 bölüm
        await nav(page, 'Ekle');
        await page.selectOption('#type', 'Dizi');
        await page.selectOption('#status', 'watching');
        await page.fill('#title', 'dark');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
        await page.fill('#progressSeason', '9');
        await page.fill('#progressEpisode', '1');
        await page.click('#saveBtn');
        await expect(page.locator('#addPage')).toBeVisible();                     // tarayıcı "en fazla 2" uyarısı verir
        await expect(page.locator('#progressSeason')).toHaveJSProperty('validity.rangeOverflow', true);
        await page.fill('#progressSeason', '2');
        await page.click('#saveBtn');
        const c = card(page, 'Dark');
        await expect(c.locator('.progress-label')).toContainText('S2 • B1');
        await c.getByRole('button', { name: '+1 Bölüm' }).click();
        await expect(c.locator('.movie-status-badge')).toHaveText('İzledim');
    });

    test('yedekten gelen olmayan sezonda kalmış dizi takılı kalmaz', async ({ page }) => {
        await openApp(page);
        await importBackup(page, makeBackup([{ id: 9, title: 'Dark', type: 'Dizi', status: 'watching', genre: [],
            seasons: [{ seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 2, episodeCount: 2 }], progress: { season: 9, episode: 3 } }]));
        await card(page, 'Dark').getByRole('button', { name: '+1 Bölüm' }).click();
        await expect(card(page, 'Dark').locator('.movie-status-badge')).toHaveText('İzledim');
    });

    test('sezon alanı dizinin sezon sayısıyla sınırlı', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.selectOption('#type', 'Dizi');
        await page.selectOption('#status', 'watching');
        await page.fill('#title', 'dark');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#progressSeason')).toHaveAttribute('max', '2');
    });

    test('son bölüm formdan girilince dizi İzledim olur', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'dark', type: 'Dizi', status: 'watching', season: 2, episode: 2 });
        await expect(card(page, 'Dark').locator('.movie-status-badge')).toHaveText('İzledim');
        await expect(toast(page)).toContainText(/son bölüm/i);
    });
});
