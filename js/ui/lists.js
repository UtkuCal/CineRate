// Özel listeler: oluşturma, görüntüleme, sürükle-bırak sıralama, listeye ekleme/çıkarma.
import { state, findMovie, findList } from '../state.js';
import { escapeHtml, generateId, formatDateTR } from '../utils.js';
import { saveLists } from '../store.js';
import { $ } from './dom.js';
import { showNotification } from './notify.js';
import { openModal, closeModal, confirmAction } from './modal.js';
import { posterHtml, statusLabel } from './templates.js';

const listMovies = list => list.items.map(findMovie).filter(Boolean);

export function renderLists() {
    const grid = $('listsGrid');
    if (!state.lists.length) {
        $('emptyLists').classList.remove('hidden');
        grid.innerHTML = '';
        return;
    }
    $('emptyLists').classList.add('hidden');
    grid.innerHTML = state.lists.map(list => {
        const movies = listMovies(list);
        const previews = movies.slice(0, 4);
        return `
        <div class="card list-card">
            <div class="list-header">
                ${previews.length ? `<div class="list-posters">${previews.map(m => posterHtml(m, 'list-poster')).join('')}</div>` : ''}
                <h3 class="list-title">${escapeHtml(list.name)}</h3>
                ${list.description ? `<p class="list-description">${escapeHtml(list.description)}</p>` : ''}
                <div class="list-meta">${movies.length} içerik &bull; ${formatDateTR(list.createdAt)}</div>
            </div>
            <div class="list-actions flex gap-2">
                <button class="btn btn-secondary flex-1" data-action="view-list" data-list-id="${escapeHtml(list.id)}">Görüntüle</button>
                <button class="btn btn-danger flex-1" data-action="delete-list" data-list-id="${escapeHtml(list.id)}">Sil</button>
            </div>
        </div>`;
    }).join('');
}

export function openCreateList() {
    openModal('createListModal'); // odak, pencere açılınca ilk alana (liste adı) otomatik taşınır
}

export async function createList(event) {
    event.preventDefault();
    const name = $('listName').value.trim();
    if (!name) {
        showNotification('Eksik bilgi', 'Liste adı boş olamaz.', 'error');
        $('listName').focus();
        return;
    }
    state.lists.push({ id: generateId(), name, description: $('listDescription').value.trim(), items: [], createdAt: new Date().toISOString() });
    await saveLists();
    event.target.reset();
    closeModal('createListModal');
    renderLists();
}

export function deleteList(listId) {
    confirmAction('Bu listeyi silmek istediğinizden emin misiniz? (İçerikler koleksiyonda kalır)', async () => {
        state.lists = state.lists.filter(l => l.id !== listId);
        await saveLists();
        renderLists();
        showNotification('Başarılı', 'Liste silindi.', 'success');
    });
}

export function viewList(listId) {
    const list = findList(listId);
    if (!list) return;
    list.items = list.items.filter(id => findMovie(id)); // silinmiş içeriklerin izlerini temizle
    $('viewListTitle').textContent = list.name;
    const content = $('viewListContent');
    content.dataset.listId = list.id;

    content.innerHTML = list.items.length
        ? list.items.map((id, i) => {
            const m = findMovie(id);
            return `
            <div class="draggable-item flex justify-between items-center" draggable="true" data-index="${i}">
                <div class="flex items-center gap-2 no-pointer">
                    ${posterHtml(m, 'list-item-poster')}
                    <div>
                        <b>${escapeHtml(m.title)}</b>
                        <div class="list-item-sub">${escapeHtml(m.type)} • ${statusLabel(m.status)}${m.rating ? ' • ★ ' + Number(m.rating).toFixed(1) : ''}</div>
                    </div>
                </div>
                <div class="flex gap-1">
                    <button class="btn btn-ghost" data-action="open-detail" data-id="${m.id}">Detay</button>
                    <button class="btn btn-ghost text-red" data-action="remove-from-list" data-index="${i}">Kaldır</button>
                </div>
            </div>`;
        }).join('')
        : '<div class="text-center text-muted">Liste boş. Koleksiyondaki kartlarda "+" butonuyla içerik ekleyebilirsin.</div>';
    openModal('viewListModal');
}

export async function removeFromList(index) {
    const list = findList($('viewListContent').dataset.listId);
    if (!list) return;
    const removedId = list.items.splice(index, 1)[0];
    await saveLists();
    viewList(list.id);
    const removed = findMovie(removedId);
    showNotification('Başarılı', `Çıkarıldı: ${removed ? removed.title : ''}`, 'success');
}

// Sürükle-bırak: olaylar liste kapsayıcısına bir kez bağlanır (olay delegasyonu)
export function initListDragAndDrop() {
    const container = $('viewListContent');
    let dragged = null;
    container.addEventListener('dragstart', e => {
        const item = e.target.closest('.draggable-item');
        if (!item) return;
        dragged = Number(item.dataset.index);
        item.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
    });
    container.addEventListener('dragover', e => {
        const item = e.target.closest('.draggable-item');
        if (!item) return;
        e.preventDefault();
        if (Number(item.dataset.index) !== dragged) item.classList.add('drag-over');
    });
    container.addEventListener('dragleave', e => e.target.closest('.draggable-item')?.classList.remove('drag-over'));
    container.addEventListener('dragend', () => container.querySelectorAll('.dragging, .drag-over').forEach(el => el.classList.remove('dragging', 'drag-over')));
    container.addEventListener('drop', async e => {
        const target = e.target.closest('.draggable-item');
        if (!target) return;
        e.preventDefault();
        const drop = Number(target.dataset.index);
        const from = dragged;
        dragged = null;
        if (from === null || from === drop) return;
        const list = findList(container.dataset.listId);
        const [moved] = list.items.splice(from, 1);
        list.items.splice(drop, 0, moved);
        await saveLists();
        viewList(list.id);
    });
}

// ===== LİSTEYE EKLEME PENCERESİ =====
export function openAddToList(movieId) {
    const movie = findMovie(movieId);
    if (!movie) return;
    if (!state.lists.length) {
        showNotification('Liste yok', 'Önce "Listeler" sayfasından bir liste oluştur.', 'info');
        return;
    }
    const select = $('selectList');
    select.innerHTML = state.lists.map(list => {
        const already = list.items.some(id => id == movie.id);
        return `<option value="${escapeHtml(list.id)}" ${already ? 'disabled' : ''}>${escapeHtml(list.name)}${already ? ' (zaten ekli)' : ''}</option>`;
    }).join('');
    const firstFree = [...select.options].find(o => !o.disabled);
    if (firstFree) select.value = firstFree.value;
    state.selectedMovieId = movie.id;
    openModal('addToListModal');
}

export async function confirmAddToList() {
    const list = findList($('selectList').value);
    const movie = findMovie(state.selectedMovieId);
    if (!list || !movie) return;
    if (list.items.some(id => id == movie.id)) {
        showNotification('Hata', `"${movie.title}" zaten bu listede var.`, 'error');
        return;
    }
    list.items.push(movie.id);
    await saveLists();
    closeModal('addToListModal');
    showNotification('Başarılı', `Eklendi: ${list.name}`, 'success');
    state.selectedMovieId = null;
}

// Açık liste penceresindeki listenin ID'si (sekmeler arası yenileme için)
export function openListId() {
    return $('viewListContent').dataset.listId || null;
}
