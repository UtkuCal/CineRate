import { readFile } from 'node:fs/promises';
import { test, expect, openApp, nav, toast, card, addFromTmdb, openSettings, importBackup, makeBackup, writeRawDb, readRawDb } from './helpers.js';

// 15 içerikli örnek koleksiyon (sayfalama, sıralama ve istatistik testleri için)
function sampleMovies() {
    const out = [];
    for (let i = 1; i <= 15; i++) {
        out.push({
            id: 1000 + i, title: `Film ${String(i).padStart(2, '0')}`, type: i % 4 === 0 ? 'Dizi' : 'Film',
            status: i <= 12 ? 'watched' : 'planned', genre: [i % 2 ? 'Drama' : 'Komedi'],
            director: i === 7 ? 'Ayşe Yönetmen' : 'Ali', releaseDate: `${1990 + i}-01-01`,
            watchedDate: i <= 12 ? `${2020 + (i % 3)}-05-01` : '', poster: '',
            tmdbRating: 5 + (i % 5), rating: i <= 12 ? (i % 10) + 1 : 0, favorite: i === 3,
            duration: i % 4 === 0 ? null : 100, seasonCount: i % 4 === 0 ? 1 : null, progress: null,
            addedAt: new Date(Date.UTC(2025, 0, i)).toISOString()
        });
    }
    return out;
}

test.describe('Arama, sıralama, sayfalama', () => {
    test.beforeEach(async ({ page }) => {
        await openApp(page);
        await importBackup(page, makeBackup(sampleMovies()));
    });

    test('sayfalama 12 içerikte bir sayfa değiştirir', async ({ page }) => {
        await expect(page.locator('.movie-card')).toHaveCount(12);
        await page.locator('.page-btn', { hasText: '2' }).click();
        await expect(page.locator('.movie-card')).toHaveCount(3);
        await expect(page.locator('.page-btn.active')).toHaveText('2');
    });

    test('isim ve yönetmene göre arama; açılır öneri; temizleme', async ({ page }) => {
        await page.locator('#searchInput').pressSequentially('ayşe');
        await expect(page.locator('.movie-card .movie-title')).toHaveText(['Film 07']);
        await expect(page.locator('#searchDropdown .search-dropdown-item').first()).toContainText('Film 07');
        await page.locator('#clearSearchBtn').click();
        await expect(page.locator('.movie-card')).toHaveCount(12);
        await page.locator('#searchInput').pressSequentially('film 1');
        await expect(page.locator('.movie-card')).toHaveCount(6); // 10-15
        await page.locator('#searchDropdown .search-dropdown-item').first().click();
        await expect(page.locator('#movieDetailModal')).toHaveClass(/show/);
    });

    test('sıralama seçenekleri çalışır ve hatırlanır', async ({ page }) => {
        const titles = () => page.locator('.movie-card .movie-title').allInnerTexts();
        await page.selectOption('#sortSelect', 'rating-desc');
        expect((await titles())[0]).toBe('Film 09'); // puan 10
        await page.selectOption('#sortSelect', 'releaseDate-desc');
        expect((await titles())[0]).toBe('Film 15');
        await page.selectOption('#sortSelect', 'added-desc');
        expect((await titles())[0]).toBe('Film 15');
        await page.selectOption('#sortSelect', 'title-asc');
        expect((await titles())[0]).toBe('Film 01');
        await page.selectOption('#sortSelect', 'tmdbRating-desc');
        await page.reload();
        await expect(page.locator('#sortSelect')).toHaveValue('tmdbRating-desc');
    });

    test('istatistikler doğru hesaplanır', async ({ page }) => {
        await nav(page, 'İstatistikler');
        await expect(page.locator('#statsTotal')).toHaveText('15');
        await expect(page.locator('#statsStatusBreakdown')).toContainText('12 izlendi');
        await expect(page.locator('#statsStatusBreakdown')).toContainText('3 sırada');
        // İzlenen 12'nin puanları: (i%10)+1, i=1..12 → 2..10,1,2,3 → toplam 60, ort 5.0
        await expect(page.locator('#statsAvgRating')).toHaveText('5.0');
        await expect(page.locator('#statsTopGenre')).not.toHaveText('-');
        await expect(page.locator('#topRatedList > *')).toHaveCount(5);
        await page.getByRole('tab', { name: 'Puanlar' }).click();
        await expect(page.locator('#ratingDistribution')).toContainText('9 - 10 Arası');
        await expect(page.locator('#ratingDistribution')).not.toContainText('10 - 11');
        await page.getByRole('tab', { name: 'Trendler' }).click();
        await expect(page.locator('#watchingTrends > div')).toHaveCount(3);
        await page.getByRole('tab', { name: 'Türler' }).click();
        await expect(page.locator('#genreDistribution > div')).toHaveCount(2);
    });
});

test.describe('Yedekleme ve ayarlar', () => {
    test('dışa aktarılan yedek içe aktarılınca aynı koleksiyon gelir', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 8 });
        await addFromTmdb(page, { query: 'breaking', status: 'watching', season: 1, episode: 2 });
        await openSettings(page);
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Dışa Aktar' }).click()
        ]);
        expect(download.suggestedFilename()).toMatch(/^cinerate-backup-\d{4}-\d{2}-\d{2}\.json$/);
        const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
        expect(backup.profiles).toHaveLength(1);
        expect(JSON.stringify(backup)).not.toContain('test-key'); // API anahtarı yedeğe girmez

        // Her şeyi sil, yedeği geri yükle
        await page.keyboard.press('Escape');
        for (const t of ['Interstellar', 'Breaking Bad']) {
            await card(page, t).getByTitle('Sil').click();
            await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        }
        await expect(page.locator('.movie-card')).toHaveCount(0);
        await importBackup(page, backup);
        await nav(page, 'Koleksiyonum');
        await expect(page.locator('.movie-card')).toHaveCount(2);
        await expect(card(page, 'Breaking Bad').locator('.progress-label')).toContainText('S1 • B2');
    });

    test('geçersiz yedek reddedilir, veri bozulmaz', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await openSettings(page);
        await page.locator('#settingsModal input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"foo": 1}') });
        await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        await expect(toast(page)).toContainText('geçerli bir CineRate yedeği değil');
        await page.keyboard.press('Escape');
        await expect(page.locator('.movie-card')).toHaveCount(1);
    });

    test('tema tercihi kalıcıdır', async ({ page }) => {
        await openApp(page);
        await openSettings(page);
        await page.locator('#btnThemeLight').click();
        await expect(page.locator('body')).toHaveClass(/light/);
        await page.reload();
        await expect(page.locator('body')).toHaveClass(/light/);
        await openSettings(page);
        await page.locator('#btnThemeDark').click();
        await expect(page.locator('body')).not.toHaveClass(/light/);
    });

    test('API anahtarı yokken ve hatalıyken anlaşılır uyarı', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('cinerate-test-no-key', '1'));
        await openApp(page);
        await page.evaluate(() => localStorage.removeItem('cinerate-tmdb-key'));
        await page.reload();
        await openSettings(page);
        await expect(page.locator('#tmdbApiKeyStatus')).toHaveText('Henüz anahtar tanımlı değil.');
        await page.keyboard.press('Escape');
        await nav(page, 'Ekle');
        await page.fill('#title', 'inception');
        await page.click('#tmdbSearchBtn');
        await expect(toast(page)).toContainText('API anahtarı yok');

        await openSettings(page);
        await page.fill('#tmdbApiKeyInput', 'bad-key');
        await page.locator('#settingsModal').getByRole('button', { name: 'Kaydet' }).click();
        await expect(page.locator('#tmdbApiKeyStatus')).toContainText('Ayarlardan girilen');
        await expect(page.locator('#tmdbApiKeyInput')).toHaveValue('');
        await page.keyboard.press('Escape');
        await page.click('#tmdbSearchBtn');
        await expect(toast(page)).toContainText('Geçersiz anahtar');

        await openSettings(page);
        await page.fill('#tmdbApiKeyInput', 'test-key');
        await page.locator('#settingsModal').getByRole('button', { name: 'Kaydet' }).click();
        await page.keyboard.press('Escape');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#tmdbPickerModal')).toHaveClass(/show/);
    });
});

test.describe('Profiller', () => {
    test('profil oluşturma, geçiş, veri ayrımı, yeniden adlandırma ve silme', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });

        await page.locator('.profile-bar').getByRole('button', { name: /Ana Profil/ }).click();
        await page.fill('#newProfileName', 'Kardeşim');
        await page.locator('#profileModal').getByRole('button', { name: 'Oluştur' }).click();
        await expect(page.locator('#currentProfile')).toHaveText('Kardeşim');
        await page.keyboard.press('Escape');
        await expect(page.locator('.movie-card')).toHaveCount(0); // yeni profil boş

        await addFromTmdb(page, { query: 'pulp' });
        await page.locator('.profile-bar').getByRole('button', { name: /Kardeşim/ }).click();
        await page.locator('#profilesList > div', { hasText: 'Ana Profil' }).getByRole('button', { name: 'Geçiş Yap' }).click();
        await expect(page.locator('#currentProfile')).toHaveText('Ana Profil');
        await page.keyboard.press('Escape');
        await expect(page.locator('.movie-card .movie-title')).toHaveText(['Interstellar']);

        // Aynı isimle profil oluşturulamaz
        await page.locator('.profile-bar').getByRole('button').first().click();
        await page.fill('#newProfileName', 'Kardeşim');
        await page.locator('#profileModal').getByRole('button', { name: 'Oluştur' }).click();
        await expect(toast(page)).toContainText('zaten var');

        // Yeniden adlandır
        await page.locator('#profilesList > div', { hasText: 'Kardeşim' }).getByTitle('Düzenle').click();
        await page.fill('#editProfileName', 'Ablam');
        await page.locator('#editProfileModal').getByRole('button', { name: 'Kaydet' }).click();
        await expect(page.locator('#profilesList')).toContainText('Ablam');

        // Sil
        await page.locator('#profilesList > div', { hasText: 'Ablam' }).getByTitle('Sil').click();
        await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        await expect(page.locator('#profilesList > div')).toHaveCount(1);

        // Son profil silinemez
        await page.locator('#profilesList > div').getByTitle('Sil').click();
        await expect(toast(page)).toContainText('silinemez');
    });
});

test.describe('Eski sürüm verisi ve güvenlik', () => {
    test('eski formattaki veriler taşınır, zararlı içerik çalışmaz', async ({ page }) => {
        await openApp(page);
        const pid = await page.evaluate(() => localStorage.getItem('cinerate-active-profile'));
        await writeRawDb(page, {
            [`movies_${pid}`]: [
                { id: 111, title: 'Eski Film', type: 'Film', genre: 'Drama', rating: 7, poster: '" onerror="alert(1)', watchedDate: '2024-05-01' },
                { id: 222, title: '<img src=x onerror=alert(2)>', type: 'Dizi', genre: ['<b>kalın</b>'], rating: 10, poster: 'javascript:alert(3)' }
            ],
            [`lists_${pid}`]: [{
                name: 'İzleme Listem', description: '', createdAt: '2025-01-01T00:00:00.000Z',
                items: [{ id: 111, title: 'Eski Film (eski kopya)', type: 'Film' }, { title: 'Silinmiş Film', type: 'Film', rating: 0 }]
            }]
        });
        await page.reload();
        await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
        await nav(page, 'Koleksiyonum');

        await expect(page.locator('.movie-card')).toHaveCount(3);
        await expect(card(page, 'Eski Film').locator('.movie-status-badge')).toHaveText('İzledim');
        await expect(card(page, 'Silinmiş Film').locator('.movie-status-badge')).toHaveText('İzleyeceğim');
        await expect(page.locator('.movie-card img[onerror]')).toHaveCount(0);
        await expect(page.locator('.movie-title', { hasText: '<img src=x' })).toHaveCount(1); // metin olarak görünür
        await expect(page.locator('.movie-info b', { hasText: 'kalın' })).toHaveCount(0);

        const db = await readRawDb(page);
        expect(db[`lists_${pid}`][0].items.every(x => typeof x !== 'object')).toBe(true);

        await nav(page, 'Listeler');
        await page.getByRole('button', { name: 'Görüntüle' }).click();
        await expect(page.locator('#viewListContent')).toContainText('Eski Film');
        await expect(page.locator('#viewListContent')).not.toContainText('eski kopya');
        // (Sayfada alert çıkmadığı, test fixture'ı tarafından otomatik doğrulanır)
    });
});
