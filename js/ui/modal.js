// Açılır pencere (modal) yönetimi.
import { $ } from './dom.js';
import { emit } from '../events.js';

let zTop = 1000;
let pendingConfirm = null;
const returnFocus = new Map(); // pencere kapanınca odağı açan öğeye geri vermek için

// Pencere açıkken arkadaki içerik "inert" olur: klavye odağı ve ekran okuyucu pencerede kalır
function syncInert() {
    const anyOpen = Boolean(document.querySelector('.modal.show'));
    document.querySelectorAll('.header, .footer, .page').forEach(el => { el.inert = anyOpen; });
    const open = [...document.querySelectorAll('.modal.show')]
        .sort((a, b) => Number(a.style.zIndex || 0) - Number(b.style.zIndex || 0));
    const top = open[open.length - 1];
    open.forEach(m => { m.inert = m !== top; }); // yalnızca en üstteki pencere etkileşimli
    if (!anyOpen) document.querySelectorAll('.modal').forEach(m => { m.inert = false; });
}

// Pencereyi açar; her açılan pencere öncekilerin önünde durur (iç içe pencerelerde onay kutusu arkada kalmasın)
export function openModal(id) {
    const modal = $(id);
    zTop += 1;
    modal.style.zIndex = String(zTop);
    if (!modal.classList.contains('show') && document.activeElement && document.activeElement !== document.body) {
        returnFocus.set(id, document.activeElement);
    }
    modal.classList.add('show');
    modal.inert = false;
    syncInert();
    // Odağı pencereye taşı (önce form alanı, yoksa kapat butonu)
    const focusTarget = modal.querySelector('input:not([type=file]), select, textarea, .picker-item') || modal.querySelector('.close-btn');
    if (focusTarget && !modal.contains(document.activeElement)) focusTarget.focus({ preventScroll: true });
    emit('modal:open', id);
}

export function closeModal(id) {
    const modal = $(id);
    if (!modal.classList.contains('show')) return;
    modal.classList.remove('show');
    syncInert();
    emit('modal:close', id);
    if (!document.querySelector('.modal.show')) zTop = 1000;
    const back = returnFocus.get(id);
    returnFocus.delete(id);
    if (back && back.isConnected && !back.closest('[inert]')) back.focus({ preventScroll: true });
}

export function isOpen(id) {
    return $(id).classList.contains('show');
}

// "Emin misiniz?" onay penceresi. Kullanıcı onaylarsa callback çalışır.
export function confirmAction(message, callback) {
    $('confirmMessage').textContent = message;
    pendingConfirm = callback;
    openModal('confirmModal');
}

export function resolveConfirm(accepted) {
    const cb = pendingConfirm;
    pendingConfirm = null;
    closeModal('confirmModal');
    if (accepted && cb) cb();
}

// Arka plana tıklayınca veya Esc'e basınca en üstteki pencere kapanır
export function initModals() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('mousedown', e => {
            if (e.target === modal) modal.id === 'confirmModal' ? resolveConfirm(false) : closeModal(modal.id);
        });
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const open = [...document.querySelectorAll('.modal.show')]
            .sort((a, b) => Number(a.style.zIndex || 0) - Number(b.style.zIndex || 0))
            .pop();
        if (!open) return;
        if (open.id === 'confirmModal') resolveConfirm(false);
        else closeModal(open.id);
    });
}
