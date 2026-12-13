// Sayfa geçişleri (tek sayfa uygulama). Sayfalar açılınca çalışacak fonksiyonları main.js kaydeder.
import { STORAGE } from '../constants.js';
import { state } from '../state.js';
import { $ } from './dom.js';

const handlers = {};

export function registerPage(name, onShow) {
    handlers[name] = onShow;
}

export function showPage(page) {
    if (!page || !$(`${page}Page`)) page = 'collection'; // bilinmeyen/eski sayfa adı kaydedildiyse koleksiyona dön
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    $(`${page}Page`).classList.remove('hidden');
    state.currentPage = page;
    localStorage.setItem(STORAGE.CURRENT_PAGE, page);

    document.querySelectorAll('.nav-item').forEach(btn => {
        const active = btn.dataset.page === page;
        btn.classList.toggle('active', active);
        if (active) { btn.setAttribute('aria-current', 'page'); scrollNavTo(btn); } else btn.removeAttribute('aria-current');
    });

    if (handlers[page]) handlers[page]();
}

// Şu an görünen sayfayı yeniden çizer (veri değişince)
export function refreshCurrentPage() {
    const h = handlers[state.currentPage];
    if (h && state.currentPage !== 'add') h();
}

// Mobilde menü yatay kaydırılabilir: aktif sekme görünür alanın dışındaysa menüyü ona kaydır
// (scrollIntoView sayfayı da kaydırabileceği için yalnızca menünün kendi kaydırma konumu değiştirilir)
function scrollNavTo(btn) {
    const nav = btn.parentElement;
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    const left = btn.offsetLeft - nav.offsetLeft;
    if (left < nav.scrollLeft) nav.scrollLeft = left - 8;
    else if (left + btn.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = left + btn.offsetWidth - nav.clientWidth + 8;
}
