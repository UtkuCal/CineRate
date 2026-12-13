// CSP'nin gerçekten koruduğunu gösteren test: kaçış atlanıp HTML'e olay işleyicisi eklense bile çalışmaz.
// (Bu test, CSP ihlalinin konsola düşmesini beklediği için ortak "hata yok" kontrolünü kullanmaz.)
import { test, expect } from '@playwright/test';

test('HTML\'e enjekte edilen satır içi kod çalışmaz', async ({ page }) => {
    await page.route('**/config.js', r => r.fulfill({ status: 404, body: '' }));
    await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto('/index.html');
    await expect(page.locator('#genreTags .genre-tag').first()).toBeAttached();
    const result = await page.evaluate(async () => {
        const violations = [];
        document.addEventListener('securitypolicyviolation', e => violations.push(e.violatedDirective));
        window.__calisti = false;
        const div = document.createElement('div');
        div.innerHTML = '<img src="data:," onerror="window.__calisti = true">';
        document.body.appendChild(div);
        const s = document.createElement('script');
        s.textContent = 'window.__calisti = true';
        document.body.appendChild(s);
        await new Promise(r => setTimeout(r, 300));
        return { ran: window.__calisti, violations };
    });
    expect(result.ran).toBe(false);
    expect(result.violations.some(v => v.startsWith('script-src'))).toBe(true);
});
