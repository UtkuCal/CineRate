// CineRate giriş noktası: uygulamayı başlatır ve tüm kullanıcı etkileşimlerini tek yerden yönlendirir.
//
// HTML'de inline onclick="..." yerine data-action="..." kullanılır. Tek bir tıklama dinleyicisi,
// tıklanan öğenin data-action değerine bakıp aşağıdaki ACTIONS tablosundan ilgili fonksiyonu çağırır.
// Böylece fonksiyonların global (window) olmasına gerek kalmaz ve HTML ile JS gevşek bağlı olur.

import { STORAGE, SORT_OPTIONS } from './constants.js';
import { state, findMovie, findList } from './state.js';
import { debounce, isLocalHost } from './utils.js';
import { loadProfiles, loadProfileData, reloadProfiles } from './store.js';
import { onOtherTabChange } from './sync.js';
import { on } from './events.js';
import { $ } from './ui/dom.js';
import { openModal, closeModal, initModals, resolveConfirm, isOpen } from './ui/modal.js';
import { registerPage, showPage, refreshCurrentPage } from './ui/router.js';
import {
    renderCollection, setTypeFilter, setStatusFilter, setSort, goToPage, applySearch, clearSearch,
    renderSearchDropdown, hideSearchDropdown
} from './ui/collection.js';
import {
    renderGenreTags, toggleGenre, updateFormVisibility, onAddPageShown, editMovie, cancelEdit, saveMovie,
    searchFromForm, pickResult, searchFromShortcut, resetMovieForm, handleEditedMovieRemoved
} from './ui/form.js';
import { toggleFavorite, deleteMovie, setStatus, advanceEpisode, quickAddFromTmdb } from './ui/movies.js';
import { showMovieDetail, onDetailClosed } from './ui/detail.js';
import {
    renderLists, openCreateList, createList, deleteList, viewList, removeFromList, initListDragAndDrop,
    openAddToList, confirmAddToList, openListId
} from './ui/lists.js';
import { renderDiscover } from './ui/discover.js';
import { renderStats, showTab } from './ui/stats.js';
import { renderProfiles, createProfile, switchProfile, deleteProfile, openEditProfile, updateProfile, previewAvatar } from './ui/profiles.js';
import { setTheme, updateApiKeyStatus, saveApiKey, exportData, importData } from './ui/settings.js';
import { initPwa, installApp } from './pwa.js';

const id = el => el.dataset.id;

// data-action → yapılacak iş
const ACTIONS = {
    // Gezinme ve pencereler
    'nav': el => showPage(el.dataset.page),
    'open-modal': el => openModal(el.dataset.modal),
    'close-modal': el => el.dataset.modal === 'confirmModal' ? resolveConfirm(false) : closeModal(el.dataset.modal),
    'confirm-yes': () => resolveConfirm(true),

    // Koleksiyon
    'filter-type': el => setTypeFilter(el.dataset.filter),
    'filter-status': el => setStatusFilter(el.dataset.status),
    'page': el => goToPage(Number(el.dataset.pageNum)),
    'clear-search': () => clearSearch(),
    'open-from-search': el => { $('searchInput').value = ''; hideSearchDropdown(); applySearch(); showMovieDetail(id(el)); },
    'search-tmdb-shortcut': () => {
        const term = $('searchInput').value.trim();
        $('searchInput').value = '';
        hideSearchDropdown();
        applySearch();
        searchFromShortcut(term);
    },

    // İçerik işlemleri (kartlar ve detay penceresi)
    'open-detail': el => { if (isOpen('viewListModal')) closeModal('viewListModal'); showMovieDetail(id(el)); },
    'edit': el => { if (isOpen('movieDetailModal')) closeModal('movieDetailModal'); editMovie(id(el)); },
    'delete': el => deleteMovie(id(el)),
    'fav': el => toggleFavorite(id(el)),
    'add-to-list': el => openAddToList(id(el)),
    'advance': el => advanceEpisode(id(el)),
    'set-status': el => setStatus(id(el), el.dataset.status),
    'quick-add': el => quickAddFromTmdb(Number(el.dataset.tmdbId), el.dataset.media, el),

    // Ekle formu
    'tmdb-search': () => searchFromForm(),
    'pick-result': el => pickResult(Number(el.dataset.index)),
    'toggle-genre': el => toggleGenre(el.dataset.genre),
    'cancel-edit': () => cancelEdit(),

    // Listeler
    'create-list': () => openCreateList(),
    'view-list': el => viewList(el.dataset.listId),
    'delete-list': el => deleteList(el.dataset.listId),
    'remove-from-list': el => removeFromList(Number(el.dataset.index)),
    'confirm-add-to-list': () => confirmAddToList(),

    // Keşfet ve istatistik
    'refresh-discover': () => renderDiscover(true),
    'stats-tab': el => showTab(el.dataset.tab),

    // Profiller
    'create-profile': () => createProfile(),
    'switch-profile': el => switchProfile(el.dataset.profileId),
    'edit-profile': el => openEditProfile(el.dataset.profileId),
    'delete-profile': el => deleteProfile(el.dataset.profileId),
    'update-profile': () => updateProfile(),

    // Ayarlar
    'set-theme': el => setTheme(el.dataset.theme),
    'save-api-key': () => saveApiKey(),
    'export': () => exportData(),
    'install-app': () => installApp()
};

// data-change → değer değişince yapılacak iş (select ve dosya girişleri)
const CHANGES = {
    'sort': el => setSort(el.value),
    'detail-status': el => setStatus(id(el), el.value),
    'form-visibility': () => updateFormVisibility(),
    'import': el => importData(el),
    'avatar-preview': el => previewAvatar(el, el.dataset.preview)
};

function bindEvents() {
    document.addEventListener('click', e => {
        const el = e.target.closest('[data-action]');
        if (el && !el.disabled && ACTIONS[el.dataset.action]) {
            e.preventDefault();
            ACTIONS[el.dataset.action](el, e);
        }
        // Arama kutusu dışına tıklanınca hızlı sonuç listesini kapat
        if (!e.target.closest('.search-wrapper')) hideSearchDropdown();
    });

    document.addEventListener('change', e => {
        const el = e.target.closest('[data-change]');
        if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el, e);
    });

    $('movieForm').addEventListener('submit', saveMovie);
    $('createListForm').addEventListener('submit', createList);

    // Arama alanlarında Enter: formu kaydetmek yerine TMDB'de arama yap
    for (const inputId of ['title', 'searchYear']) {
        $(inputId).addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); searchFromForm(); }
        });
    }

    const search = $('searchInput');
    const debouncedSearch = debounce(() => { renderSearchDropdown(); applySearch(); }, 250);
    search.addEventListener('input', debouncedSearch);
    search.addEventListener('keydown', e => { if (e.key === 'Escape') hideSearchDropdown(); });

    initModals();
    initListDragAndDrop();
}

function bindAppEvents() {
    // Veri değişince görünen ekranları ve (açıksa) detay penceresini yenile
    on('data:changed', ({ id: changedId, silent, deleted } = {}) => {
        if (state.currentPage === 'collection') renderCollection(); // animasyonsuz güncelle
        else if (!silent) refreshCurrentPage();
        if (silent) return;
        if (isOpen('movieDetailModal') && state.detailMovieId == changedId) {
            if (deleted) closeModal('movieDetailModal');
            else showMovieDetail(changedId);
        }
    });
    on('profile:changed', () => {
        if (state.currentPage === 'add') resetMovieForm();
        refreshCurrentPage();
    });
    on('modal:open', modalId => { if (modalId === 'settingsModal') updateApiKeyStatus(); });
    on('modal:close', modalId => { if (modalId === 'movieDetailModal') onDetailClosed(); });

    // Başka bir sekmede veri değişti: veritabanından yeniden yükle ve görünen her şeyi tazele
    onOtherTabChange(async ({ kind, profileId }) => {
        if (kind === 'reload') { location.reload(); return; }
        if (kind === 'profiles') {
            await reloadProfiles();
            if (!state.profiles.some(p => p.id === state.activeProfileId)) { await switchProfile(state.profiles[0].id); return; }
            renderProfiles();
            return;
        }
        if (kind !== 'data' || profileId !== state.activeProfileId) return;
        await loadProfileData();
        if (state.currentPage === 'add' && handleEditedMovieRemoved()) return;
        if (state.currentPage === 'collection') renderCollection();
        else if (state.currentPage !== 'add') refreshCurrentPage(); // doldurulan formu silmemek için Ekle sayfası yenilenmez
        if (isOpen('movieDetailModal')) {
            if (findMovie(state.detailMovieId)) showMovieDetail(state.detailMovieId);
            else closeModal('movieDetailModal');
        }
        if (isOpen('viewListModal')) {
            const listId = openListId();
            if (findList(listId)) viewList(listId); else closeModal('viewListModal');
        }
    });

    registerPage('collection', () => renderCollection({ animate: true }));
    registerPage('add', onAddPageShown);
    registerPage('lists', renderLists);
    registerPage('discover', () => renderDiscover());
    registerPage('stats', renderStats);
}

async function init() {
    initPwa(); // önce: aşağıdaki bekleme service worker kaydını geciktirmesin
    // config.js (git'e eklenmeyen, API anahtarlı dosya) yalnızca kendi bilgisayarında aranır.
    // GitHub Pages'te istenmez; böylece orada her açılışta konsola 404 hatası düşmez.
    if (isLocalHost(location.hostname)) await import('../config.js').catch(() => {});
    // Tarayıcıdan, disk dolduğunda bu sitenin verilerini silmemesini iste (tek kopya burada duruyor)
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    bindEvents();
    bindAppEvents();

    await loadProfiles();
    await loadProfileData();
    renderProfiles();
    renderGenreTags([]);
    setTheme(localStorage.getItem(STORAGE.THEME) || 'dark');

    const savedSort = localStorage.getItem(STORAGE.SORT_BY);
    state.currentSort = SORT_OPTIONS.includes(savedSort) ? savedSort : 'title-asc';
    $('sortSelect').value = state.currentSort;

    updateFormVisibility();
    // Ana ekran kısayolları (ör. "./#add") belirli bir sayfayı açabilir
    const fromHash = location.hash.slice(1);
    showPage(fromHash && $(`${fromHash}Page`) ? fromHash : (localStorage.getItem(STORAGE.CURRENT_PAGE) || 'collection'));
    if (fromHash) history.replaceState(null, '', location.pathname + location.search);
}

init().catch(error => {
    console.error('CineRate başlatılamadı:', error);
    document.body.insertAdjacentHTML('afterbegin',
        '<div class="fatal-error">Uygulama başlatılamadı. Tarayıcınız IndexedDB\'yi engelliyor olabilir (ör. gizli sekme). Sayfayı yenilemeyi deneyin.</div>');
});
