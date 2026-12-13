// PWA: service worker kaydı ve "Uygulamayı Yükle" butonu.
import { $ } from './ui/dom.js';
import { showNotification } from './ui/notify.js';

let installPrompt = null;

export function initPwa() {
    // Service worker yalnızca http(s) üzerinde çalışır (file:// değil)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        const register = () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker kaydedilemedi:', err));
        // Sayfa zaten yüklendiyse "load" olayı bir daha gelmez: hemen kaydet
        if (document.readyState === 'complete') register();
        else window.addEventListener('load', register, { once: true });
    }

    // Tarayıcı uygulamanın kurulabileceğini bildirince kendi butonumuzu göster
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        installPrompt = e;
        $('installSection').classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
        installPrompt = null;
        $('installSection').classList.add('hidden');
        showNotification('Yüklendi 🎉', "CineRate artık uygulamalarının arasında.", 'success');
    });

    window.addEventListener('offline', () => showNotification('Çevrimdışı', 'Koleksiyonun görüntülenebilir; TMDB araması için internet gerekir.', 'info'));
    window.addEventListener('online', () => showNotification('Tekrar çevrimiçi', 'TMDB özellikleri yeniden kullanılabilir.', 'success'));
}

export async function installApp() {
    if (!installPrompt) {
        showNotification('Bilgi', "Tarayıcı menüsünden \"Ana ekrana ekle\" / \"Uygulamayı yükle\" seçeneğini kullanabilirsin.", 'info');
        return;
    }
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    if (outcome !== 'accepted') $('installSection').classList.add('hidden');
}
