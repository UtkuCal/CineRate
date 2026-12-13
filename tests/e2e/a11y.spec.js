// Erişilebilirlik taraması (axe-core): her sayfa ve ana pencereler WCAG 2.1 AA kurallarına göre denetlenir.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, nav, card, addFromTmdb, openSettings } from './helpers.js';
import { contrastProblems } from './contrast.js';

async function scan(page, label) {
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('.trailer-wrap iframe') // YouTube içeriği bizim kontrolümüzde değil
        .analyze();
    const summary = results.violations.map(v => `${label} → [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} öğe) ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')}`);
    return summary;
}

for (const theme of ['dark', 'light']) {
    test(`erişilebilirlik (${theme} tema)`, async ({ page }) => {
        await page.addInitScript(t => localStorage.setItem('cinerate-theme', t), theme);
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç', rating: 9 });
        await addFromTmdb(page, { query: 'dark', type: 'Dizi', status: 'watching' });

        const problems = [];
        for (const name of ['Koleksiyonum', 'Ekle', 'Listeler', 'Keşfet', 'İstatistikler', 'Hakkında']) {
            await nav(page, name);
            await page.waitForTimeout(300);
            problems.push(...await scan(page, name));
        }
        await nav(page, 'Koleksiyonum');
        await card(page, 'Inception').locator('.movie-poster-wrapper').click();
        await expect(page.locator('#detailExtra .cast-item').first()).toBeVisible();
        problems.push(...await scan(page, 'Detay penceresi'));
        await page.keyboard.press('Escape');
        await openSettings(page);
        problems.push(...await scan(page, 'Ayarlar'));
        await page.keyboard.press('Escape');
        await page.locator('.profile-bar').getByRole('button').first().click();
        problems.push(...await scan(page, 'Profiller'));

        console.log(problems.join('\n') || 'Sorun yok');
        expect(problems).toEqual([]);
    });
}

test('yalnızca klavye ile içerik ekleme ve detay açma', async ({ page }) => {
    await openApp(page);
    await page.locator('.nav [data-page="add"]').focus();
    await page.keyboard.press('Enter');
    await page.locator('#title').focus();
    await page.keyboard.type('inception');
    await page.keyboard.press('Enter');                              // arama
    await expect(page.locator('#tmdbPickerModal')).toHaveClass(/show/);
    await expect(page.locator('.picker-item').first()).toBeFocused(); // odak seçiciye taşındı
    await page.keyboard.press('Enter');                              // ilk sonucu seç
    await expect(page.locator('#tmdbLinkInfo')).toBeVisible();
    await expect(page.locator('#title')).toBeFocused();              // odak arama alanına geri döndü
    await page.locator('#saveBtn').focus();
    await page.keyboard.press('Enter');
    const poster = page.locator('.movie-poster-wrapper').first();
    await poster.focus();
    await page.keyboard.press('Enter');                              // detay
    await expect(page.locator('#movieDetailModal')).toHaveClass(/show/);
    await expect(page.locator('#movieDetailModal')).toContainText('Inception');
    await page.keyboard.press('Escape');
    await expect(page.locator('#movieDetailModal')).not.toHaveClass(/show/);
    await expect(poster).toBeFocused();                              // odak açan karta geri döndü
});

// axe gradyan arka planlarda kontrastı ölçemez; contrast.js bu boşluğu kapatır.
for (const theme of ['light', 'dark']) {
    test(`${theme} temada tüm yazılar yeterli kontrastta`, async ({ page }) => {
        await page.addInitScript(t => localStorage.setItem('cinerate-theme', t), theme);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openApp(page);
        await addFromTmdb(page, { query: 'inception', pick: 'Başlangıç', rating: 9 });
        await addFromTmdb(page, { query: 'dark', type: 'Dizi', status: 'watching', season: 1, episode: 1 });
        await addFromTmdb(page, { query: 'pulp', status: 'planned' });
        const problems = [];
        for (const [name, id] of [['Koleksiyonum', '#collectionPage'], ['Ekle', '#addPage'], ['Listeler', '#listsPage'], ['Keşfet', '#discoverPage'], ['İstatistikler', '#statsPage'], ['Hakkında', '#aboutPage']]) {
            await nav(page, name);
            await page.waitForTimeout(400);
            problems.push(...(await contrastProblems(page, id)).map(p => `${name}: ${p}`));
        }
        problems.push(...(await contrastProblems(page, '.header')).map(p => `Üst menü: ${p}`));
        console.log(problems.join('\n') || 'Kontrast sorunu yok');
        expect(problems).toEqual([]);
    });
}

test('açık temada kartların arka planında koyu renk yok', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cinerate-theme', 'light'));
    await openApp(page);
    await nav(page, 'İstatistikler');
    const bg = await page.locator('.stats-card').first().evaluate(el => getComputedStyle(el).backgroundImage);
    expect(bg).not.toContain('30, 41, 59');
});
