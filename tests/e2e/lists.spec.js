import { test, expect, openApp, nav, toast, card, addFromTmdb } from './helpers.js';

async function createList(page, name, description = '') {
    await nav(page, 'Listeler');
    await page.getByRole('button', { name: 'Yeni Liste Oluştur' }).click();
    await page.fill('#listName', name);
    if (description) await page.fill('#listDescription', description);
    await page.locator('#createListModal').getByRole('button', { name: 'Oluştur' }).click();
    await expect(page.locator('#createListModal')).not.toHaveClass(/show/);
}

async function addToList(page, title, listName) {
    await nav(page, 'Koleksiyonum');
    await card(page, title).getByTitle('Listeye Ekle').click();
    await expect(page.locator('#addToListModal')).toHaveClass(/show/);
    if (listName) await page.selectOption('#selectList', { label: listName });
    await page.locator('#addToListModal').getByRole('button', { name: 'Kaydet' }).click();
    await expect(toast(page)).toContainText('Eklendi');
}

test.describe('Özel listeler', () => {
    test('liste yokken + butonu yönlendirir', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await card(page, 'Interstellar').getByTitle('Listeye Ekle').click();
        await expect(toast(page)).toContainText('Önce');
        await expect(page.locator('#addToListModal')).not.toHaveClass(/show/);
    });

    test('liste oluşturma, ekleme, görüntüleme, tekrar ekleme engeli', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 9 });
        await addFromTmdb(page, { query: 'pulp' });
        await createList(page, 'Favori <b>Filmler</b>', 'Açıklama');

        const listCard = page.locator('.list-card').first();
        await expect(listCard.locator('.list-title')).toHaveText('Favori <b>Filmler</b>'); // HTML olarak yorumlanmaz
        await expect(listCard).toContainText('0 içerik');

        await addToList(page, 'Interstellar');
        await addToList(page, 'Pulp Fiction');

        await card(page, 'Interstellar').getByTitle('Listeye Ekle').click();
        await expect(page.locator('#selectList option').first()).toHaveText(/zaten ekli/);
        await expect(page.locator('#selectList option').first()).toBeDisabled();
        await page.keyboard.press('Escape');

        await nav(page, 'Listeler');
        await expect(listCard).toContainText('2 içerik');
        await expect(listCard.locator('.list-poster')).toHaveCount(2);
        await listCard.getByRole('button', { name: 'Görüntüle' }).click();
        const items = page.locator('#viewListContent .draggable-item');
        await expect(items).toHaveCount(2);
        await expect(items.first()).toContainText('Interstellar');
        await expect(items.first()).toContainText('★ 9.0');
    });

    test('sürükle-bırak ile sıralama kalıcıdır', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await addFromTmdb(page, { query: 'pulp' });
        await addFromTmdb(page, { query: 'forrest' });
        await createList(page, 'Sıralı');
        for (const t of ['Interstellar', 'Pulp Fiction', 'Forrest Gump']) await addToList(page, t);

        await nav(page, 'Listeler');
        await page.getByRole('button', { name: 'Görüntüle' }).click();
        const items = page.locator('#viewListContent .draggable-item');
        await items.nth(2).dragTo(items.nth(0));
        await expect(items.locator('b')).toHaveText(['Forrest Gump', 'Interstellar', 'Pulp Fiction']);
        await page.reload();
        await nav(page, 'Listeler');
        await page.getByRole('button', { name: 'Görüntüle' }).click();
        await expect(page.locator('#viewListContent .draggable-item b')).toHaveText(['Forrest Gump', 'Interstellar', 'Pulp Fiction']);
    });

    test('listeden kaldırma; filmi silmek onu listelerden de çıkarır', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar' });
        await addFromTmdb(page, { query: 'pulp' });
        await createList(page, 'A');
        await addToList(page, 'Interstellar');
        await addToList(page, 'Pulp Fiction');

        await nav(page, 'Listeler');
        await page.getByRole('button', { name: 'Görüntüle' }).click();
        await page.locator('#viewListContent .draggable-item', { hasText: 'Pulp Fiction' }).getByRole('button', { name: 'Kaldır' }).click();
        await expect(page.locator('#viewListContent .draggable-item')).toHaveCount(1);
        await page.keyboard.press('Escape');

        await nav(page, 'Koleksiyonum');
        await card(page, 'Interstellar').getByTitle('Sil').click();
        await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        await nav(page, 'Listeler');
        await expect(page.locator('.list-card')).toContainText('0 içerik');
    });

    test('düzenlenen film listede güncel görünür; listeyi silmek filmleri silmez', async ({ page }) => {
        await openApp(page);
        await addFromTmdb(page, { query: 'interstellar', rating: 6 });
        await createList(page, 'B');
        await addToList(page, 'Interstellar');

        await card(page, 'Interstellar').getByTitle('Düzenle').click();
        await page.fill('#title', 'Interstellar (Yönetmen Kurgusu)');
        await page.fill('#rating', '9.5');
        await page.click('#saveBtn');

        await nav(page, 'Listeler');
        await page.getByRole('button', { name: 'Görüntüle' }).click();
        await expect(page.locator('#viewListContent')).toContainText('Interstellar (Yönetmen Kurgusu)');
        await expect(page.locator('#viewListContent')).toContainText('★ 9.5');
        await page.locator('#viewListContent').getByRole('button', { name: 'Detay' }).click();
        await expect(page.locator('#movieDetailModal')).toHaveClass(/show/);
        await expect(page.locator('#viewListModal')).not.toHaveClass(/show/);
        await page.keyboard.press('Escape');

        await page.locator('.list-card').getByRole('button', { name: 'Sil' }).click();
        await page.locator('#confirmModal').getByRole('button', { name: /Evet/ }).click();
        await expect(page.locator('#emptyLists')).toBeVisible();
        await nav(page, 'Koleksiyonum');
        await expect(page.locator('.movie-card')).toHaveCount(1);
    });
});
