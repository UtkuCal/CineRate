import { test, expect, openApp, nav, toast, card, addFromTmdb, addManual } from './helpers.js';

test.describe('İlk açılış ve gezinme', () => {
    test('boş koleksiyon karşılama ekranı gösterilir', async ({ page }) => {
        await openApp(page);
        await expect(page.locator('#emptyState')).toBeVisible();
        await expect(page.locator('#emptyState .empty-title')).toHaveText('Koleksiyonunuz Boş');
        await expect(page.locator('#collectionStats')).toHaveText('Henüz hiç içerik eklemediniz');
        await expect(page.locator('#watchedCount')).toHaveText('0');
    });

    test('tüm sayfalar menüden açılır ve son sayfa hatırlanır', async ({ page }) => {
        await openApp(page);
        for (const [name, id] of [['Ekle', 'addPage'], ['Listeler', 'listsPage'], ['Keşfet', 'discoverPage'], ['İstatistikler', 'statsPage'], ['Hakkında', 'aboutPage'], ['Koleksiyonum', 'collectionPage']]) {
            await nav(page, name);
            await expect(page.locator(`#${id}`)).toBeVisible();
            await expect(page.locator('.page:not(.hidden)')).toHaveCount(1);
        }
        await nav(page, 'İstatistikler');
        await page.reload();
        await expect(page.locator('#statsPage')).toBeVisible();
    });

    test('yeni kullanıcıda varsayılan liste oluşturulmaz', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Listeler');
        await expect(page.locator('#emptyLists')).toBeVisible();
    });
});

test.describe('Film ekleme (TMDB)', () => {
    test('arama → seçici → seçim formu doldurur ve kaydeder', async ({ page }) => {
        await openApp(page);
        await page.getByRole('button', { name: 'İlk İçeriği Ekle' }).click();
        await page.fill('#title', 'inception');
        await page.press('#title', 'Enter'); // Enter formu kaydetmemeli, arama yapmalı

        const picker = page.locator('#tmdbPickerModal');
        await expect(picker).toHaveClass(/show/);
        await expect(picker.locator('.picker-item')).toHaveCount(2); // kişi sonucu elenir
        await expect(picker.locator('.picker-item').first()).toContainText('Başlangıç'); // tam eşleşme en üstte
        await picker.locator('.picker-item', { hasText: 'Başlangıç' }).click();

        await expect(page.locator('#title')).toHaveValue('Inception');
        await expect(page.locator('#type')).toHaveValue('Film');
        await expect(page.locator('#director')).toHaveValue('Christopher Nolan');
        await expect(page.locator('#duration')).toHaveValue('148');
        await expect(page.locator('#tmdbRating')).toHaveValue('8.4');
        await expect(page.locator('#releaseDate')).toHaveValue('2010-07-15');
        await expect(page.locator('#genreTags .genre-tag.active')).toHaveText(['Aksiyon', 'Bilim Kurgu', 'Macera']);
        await expect(page.locator('#tmdbLinkInfo')).toContainText('Başlangıç');

        await page.fill('#rating', '9');
        await page.click('#saveBtn');

        await expect(page.locator('#collectionPage')).toBeVisible();
        await expect(toast(page)).toContainText('koleksiyona eklendi');
        const c = card(page, 'Inception');
        await expect(c).toContainText('Christopher Nolan');
        await expect(c).toContainText('148 dk');
        await expect(c.locator('.rating-number')).toContainText('9.0');
        await expect(c.locator('.movie-status-badge')).toHaveText('İzledim');
        await expect(page.locator('#collectionStats')).toHaveText('1 içerik (1 film, 0 dizi)');
    });

    test('tek sonuçlu aramada seçici açılmadan form dolar', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.fill('#title', 'interstellar');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#director')).toHaveValue('Christopher Nolan');
        await expect(page.locator('#tmdbPickerModal')).not.toHaveClass(/show/);
    });

    test('yıl filtresi ve tip seçimi aramayı daraltır', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.selectOption('#type', 'Film');
        await page.fill('#title', 'inception');
        await page.fill('#searchYear', '2010');
        await page.press('#searchYear', 'Enter');
        await expect(page.locator('#tmdbPickerModal .picker-item')).toHaveCount(2);
        await page.keyboard.press('Escape');
        await page.fill('#title', 'dark');
        await page.selectOption('#type', 'Dizi');
        await page.fill('#searchYear', '');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#seasonCount')).toHaveValue('2');
        await expect(page.locator('#durationGroup')).toBeHidden();
    });

    test('sonuç bulunamazsa uyarı verir, boş aramada uyarır', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.click('#tmdbSearchBtn');
        await expect(toast(page)).toContainText('içerik adı');
        await page.fill('#title', 'xqzw');
        await page.click('#tmdbSearchBtn');
        await expect(toast(page)).toContainText('bulunamadı');
    });

    test('aynı yapım ikinci kez eklenemez', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await nav(page, 'Ekle');
        await page.fill('#title', 'interstellar');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
        await page.click('#saveBtn');
        await expect(toast(page)).toContainText('zaten mevcut');
        await expect(page.locator('#addPage')).toBeVisible();
        await nav(page, 'Koleksiyonum');
        await expect(page.locator('.movie-card')).toHaveCount(1);
    });

    test('TMDB olmadan elle ekleme ve tip zorunluluğu', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.fill('#title', 'Ev Videom');
        await page.click('#saveBtn');
        await expect(page.locator('#addPage')).toBeVisible(); // tip seçilmeden kaydedilmez
        await expect(page.locator('#type')).toHaveJSProperty('validity.valid', false);

        await addManual(page, { title: 'Ev Videom', type: 'Film', rating: 6.5, director: 'Ben', duration: 30 });
        const c = card(page, 'Ev Videom');
        await expect(c).toContainText('Yönetmen: Ben');
        await expect(c.locator('.rating-number')).toContainText('6.5');
    });

    test('iptal formu temizler', async ({ page }) => {
        await openApp(page);
        await nav(page, 'Ekle');
        await page.fill('#title', 'interstellar');
        await page.click('#tmdbSearchBtn');
        await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
        await page.getByRole('button', { name: 'İptal' }).click();
        await expect(page.locator('#collectionPage')).toBeVisible();
        await nav(page, 'Ekle');
        await expect(page.locator('#title')).toHaveValue('');
        await expect(page.locator('#tmdbLinkInfo')).toBeHidden();
        await expect(page.locator('#genreTags .genre-tag.active')).toHaveCount(0);
    });
});

test.describe('Düzenleme, silme, favori', () => {
    test('düzenleme mevcut değerleri yükler ve günceller', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 7 });
        await card(page, 'Interstellar').getByTitle('Düzenle').click();
        await expect(page.locator('#addPageTitle')).toHaveText('Düzenle');
        await expect(page.locator('#saveBtn')).toHaveText('Güncelle');
        await expect(page.locator('#rating')).toHaveValue('7');
        await expect(page.locator('#tmdbLinkInfo')).toBeVisible(); // TMDB bağlantısı korunur
        await page.fill('#rating', '10');
        await page.locator('#genreTags .genre-tag', { hasText: 'Drama' }).click(); // türü kaldır
        await page.click('#saveBtn');
        const c = card(page, 'Interstellar');
        await expect(c.locator('.rating-number')).toContainText('10.0');
        await expect(c).not.toContainText('Drama');
        await expect(page.locator('.movie-card')).toHaveCount(1);
    });

    test('silme onay ister; vazgeçince silinmez', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Interstellar').getByTitle('Sil').click();
        await expect(page.locator('#confirmModal')).toHaveClass(/show/);
        await page.locator('#confirmModal').getByRole('button', { name: 'Vazgeç' }).click();
        await expect(page.locator('.movie-card')).toHaveCount(1);
        await card(page, 'Interstellar').getByTitle('Sil').click();
        await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        await expect(page.locator('.movie-card')).toHaveCount(0);
        await expect(page.locator('#emptyState')).toBeVisible();
    });

    test('favori ekleme/çıkarma ve favori filtresi', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await addFromTmdb(page, { query: 'pulp' });
        await card(page, 'Interstellar').getByTitle('Favori').click();
        await expect(toast(page)).toContainText('Favorilere Eklendi');
        await expect(toast(page)).not.toContainText('&'); // HTML kaçışı bildirimde görünmemeli
        await expect(page.locator('#favoriteCount')).toHaveText('1');
        await page.locator('.filters [data-filter=favorite]').click();
        await expect(page.locator('.movie-card .movie-title')).toHaveText(['Interstellar']);
        await card(page, 'Interstellar').getByTitle('Favori').click();
        await expect(page.locator('.movie-card')).toHaveCount(0);
        await expect(page.locator('#emptyState .empty-title')).toHaveText('Sonuç Yok');
    });

    test('veriler sayfa yenilenince kalır', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 8 });
        await page.reload();
        await expect(card(page, 'Interstellar').locator('.rating-number')).toContainText('8.0');
    });
});
