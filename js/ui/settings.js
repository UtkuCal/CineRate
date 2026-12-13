// Ayarlar: tema, TMDB API anahtarı, yedekleme (dışa/içe aktarma).
import { STORAGE, RESTORABLE_SETTINGS } from '../constants.js';
import { dbGetAll, dbReplaceAll } from '../db.js';
import { $ } from './dom.js';
import { showNotification } from './notify.js';
import { confirmAction } from './modal.js';
import { notifyOtherTabs } from '../sync.js';

export function setTheme(theme) {
    const light = theme === 'light';
    document.body.classList.toggle('light', light);
    localStorage.setItem(STORAGE.THEME, light ? 'light' : 'dark');
    for (const [id, on] of [['btnThemeLight', light], ['btnThemeDark', !light]]) {
        const btn = $(id);
        btn.classList.toggle('btn-primary', on);
        btn.classList.toggle('btn-secondary', !on);
        btn.setAttribute('aria-pressed', String(on));
    }
}

export function updateApiKeyStatus() {
    const el = $('tmdbApiKeyStatus');
    if (localStorage.getItem(STORAGE.TMDB_KEY)) el.textContent = '✓ Ayarlardan girilen anahtar kullanılıyor.';
    else if (window.CINERATE_CONFIG && window.CINERATE_CONFIG.TMDB_API_KEY) el.textContent = '✓ config.js içindeki anahtar kullanılıyor.';
    else el.textContent = 'Henüz anahtar tanımlı değil.';
}

export function saveApiKey() {
    const input = $('tmdbApiKeyInput');
    const val = input.value.trim();
    if (val) {
        localStorage.setItem(STORAGE.TMDB_KEY, val);
        showNotification('Kaydedildi', 'TMDB API anahtarı kaydedildi.', 'success');
    } else {
        localStorage.removeItem(STORAGE.TMDB_KEY);
        showNotification('Silindi', 'Kayıtlı API anahtarı kaldırıldı.', 'info');
    }
    input.value = '';
    updateApiKeyStatus();
}

export async function exportData() {
    try {
        const all = await dbGetAll();
        if (!Object.keys(all).length) { showNotification('Bilgi', 'Aktarılacak veri yok.', 'info'); return; }
        for (const key of RESTORABLE_SETTINGS) all[key] = localStorage.getItem(key);

        const blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `cinerate-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        showNotification('Başarılı', 'Yedek indirildi.', 'success');
    } catch (error) {
        console.warn('Dışa aktarma hatası:', error);
        showNotification('Hata', 'İşlem başarısız oldu.', 'error');
    }
}

// Yedeğin temel yapısını doğrular: profiller dizisi ve her profil için koleksiyon dizisi
export function validateBackup(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (!Array.isArray(data.profiles) || !data.profiles.length) return false;
    return data.profiles.every(p => p && typeof p.id === 'string' && typeof p.name === 'string'
        && (data[`movies_${p.id}`] === undefined || Array.isArray(data[`movies_${p.id}`])));
}

export function importData(input) {
    const file = input.files && input.files[0];
    input.value = ''; // aynı dosya tekrar seçilebilsin
    if (!file) return;
    confirmAction('UYARI: Mevcut verileriniz silinecektir. Emin misiniz?', async () => {
        try {
            const data = JSON.parse(await file.text());
            if (!validateBackup(data)) throw new Error('Geçersiz dosya formatı.');
            const dbEntries = {};
            for (const [key, value] of Object.entries(data)) {
                if (key.startsWith('cinerate-')) {
                    if (RESTORABLE_SETTINGS.includes(key) && value != null) localStorage.setItem(key, value);
                } else {
                    dbEntries[key] = value;
                }
            }
            await dbReplaceAll(dbEntries);
            notifyOtherTabs('reload'); // açık diğer sekmeler de yeni veriyle yenilensin
            showNotification('Başarılı', 'Veriler yüklendi. Sayfa yenileniyor...', 'success');
            setTimeout(() => window.location.reload(), 1200);
        } catch (error) {
            console.warn('İçe aktarma hatası:', error);
            showNotification('Hata', 'Dosya bozuk veya geçerli bir CineRate yedeği değil.', 'error');
        }
    });
}
