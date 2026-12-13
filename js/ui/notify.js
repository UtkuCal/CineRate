// Sağ altta beliren bildirim (toast)
import { $ } from './dom.js';

let timer = null;

export function showNotification(title, message, type = 'success') {
    const notif = $('notification');
    $('notificationTitle').textContent = title;
    $('notificationMessage').textContent = message;
    notif.className = `notification show notification-${type}`;
    // Art arda gelen bildirimlerde önceki zamanlayıcı yenisini erken kapatmasın
    clearTimeout(timer);
    timer = setTimeout(() => notif.classList.remove('show'), 3000);
}
