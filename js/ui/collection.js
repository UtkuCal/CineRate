// Koleksiyon sayfası: filtreler, arama, sıralama, sayfalama ve içerik kartları.
import { ITEMS_PER_PAGE, STORAGE } from '../constants.js';
import { state } from '../state.js';
import { escapeHtml, safeGenreText, getYear, foldText } from '../utils.js';
import { filterMovies, sortMovies, paginate, pageButtons, countByStatus, getSeriesProgress, movieMatches } from '../logic.js';
import { $ } from './dom.js';
import { posterHtml, statusLabel, ICONS } from './templates.js';

// animate: kartların giriş animasyonu yalnızca görünüm değişince (sayfa, filtre, arama) oynar;
// favori/+1 bölüm gibi küçük güncellemelerde tüm kartların yeniden canlanıp titremesini önler.
export function renderCollection({ animate = false } = {}) {
    $('movieGrid').classList.toggle('animate', animate);
    const filtered = filterMovies(state.movies, {
        status: state.currentStatus, filter: state.currentFilter, search: state.searchTerm
    });
    const { items, page, totalPages } = paginate(sortMovies(filtered, state.currentSort), state.collectionPage, ITEMS_PER_PAGE);
    state.collectionPage = page;

    renderCards(items);
    renderPagination(page, totalPages);
    renderCounts();
}

function renderCounts() {
    const all = state.movies;
    const scope = state.currentStatus === 'all' ? all : all.filter(m => m.status === state.currentStatus);
    const films = all.filter(m => m.type === 'Film').length;
    $('totalCount').textContent = scope.length;
    $('movieCount').textContent = scope.filter(m => m.type === 'Film').length;
    $('seriesCount').textContent = scope.filter(m => m.type === 'Dizi').length;
    $('favoriteCount').textContent = scope.filter(m => m.favorite).length;

    const byStatus = countByStatus(all);
    $('watchedCount').textContent = byStatus.watched;
    $('watchingCount').textContent = byStatus.watching;
    $('plannedCount').textContent = byStatus.planned;

    $('collectionStats').textContent = all.length
        ? `${all.length} içerik (${films} film, ${all.length - films} dizi)`
        : 'Henüz hiç içerik eklemediniz';
}

function renderPagination(page, totalPages) {
    const container = $('pagination');
    if (totalPages <= 1) { container.innerHTML = ''; return; }
    container.innerHTML = `
        <button class="page-btn" ${page === 1 ? 'disabled' : ''} data-action="page" data-page-num="${page - 1}" aria-label="Önceki sayfa">&laquo;</button>
        ${pageButtons(page, totalPages).map(p => p === '…'
            ? '<span class="page-ellipsis">…</span>'
            : `<button class="page-btn ${p === page ? 'active' : ''}" data-action="page" data-page-num="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`).join('')}
        <button class="page-btn" ${page === totalPages ? 'disabled' : ''} data-action="page" data-page-num="${page + 1}" aria-label="Sonraki sayfa">&raquo;</button>`;
}

// Kartta duruma göre gösterilen hızlı işlem / ilerleme alanı
function statusArea(movie) {
    if (movie.status === 'watching' && movie.type === 'Dizi') {
        const p = getSeriesProgress(movie) || { season: 1, episode: 0, watched: 0, total: 0, percent: null };
        return `
        <div class="progress-box">
            <div class="flex justify-between items-center">
                <span class="progress-label">S${p.season} • B${p.episode}${p.total ? ` <span class="text-muted">(${p.watched}/${p.total})</span>` : ''}</span>
                <button class="btn btn-mini" data-action="advance" data-id="${movie.id}" title="Sıradaki bölümü izledim">+1 Bölüm</button>
            </div>
            ${p.percent !== null ? `<div class="stat-bar-bg" role="progressbar" aria-label="İzleme ilerlemesi" aria-valuenow="${p.percent}" aria-valuemin="0" aria-valuemax="100"><div class="stat-bar-fill" style="width:${p.percent}%; background:var(--accent-primary);"></div></div>` : ''}
        </div>`;
    }
    if (movie.status === 'planned') {
        return movie.type === 'Dizi'
            ? `<button class="btn btn-mini btn-block" data-action="set-status" data-status="watching" data-id="${movie.id}">▶ İzlemeye Başla</button>`
            : `<button class="btn btn-mini btn-block" data-action="set-status" data-status="watched" data-id="${movie.id}">✓ İzledim</button>`;
    }
    if (movie.status === 'watching') {
        return `<button class="btn btn-mini btn-block" data-action="set-status" data-status="watched" data-id="${movie.id}">✓ Bitirdim</button>`;
    }
    return '';
}

function cardHtml(movie) {
    const title = escapeHtml(movie.title);
    const director = escapeHtml(movie.director);
    const genre = safeGenreText(movie.genre);
    const year = getYear(movie.releaseDate);
    return `
    <article class="movie-card">
        <button class="movie-poster-wrapper" data-action="open-detail" data-id="${movie.id}">
            ${posterHtml(movie, 'movie-poster')}
            <span class="movie-badges">
                <span class="movie-type-badge">${escapeHtml(movie.type)}</span>
                <span class="movie-status-badge status-${movie.status}">${statusLabel(movie.status)}</span>
            </span>
        </button>
        <div class="movie-content">
            <h3 class="movie-title">${title}</h3>
            <div class="movie-info mt-2">
                ${genre ? `<div class="info-row"><strong>Tür:</strong> ${genre}</div>` : ''}
                ${director ? `<div class="info-row"><strong>${movie.type === 'Dizi' ? 'Yaratıcı' : 'Yönetmen'}:</strong> ${director}</div>` : ''}
                ${year ? `<div class="info-row"><strong>Yayın:</strong> ${year}</div>` : ''}
                ${movie.type === 'Film' && movie.duration ? `<div class="info-row"><strong>Süre:</strong> ${movie.duration} dk</div>` : ''}
                ${movie.type === 'Dizi' && movie.seasonCount ? `<div class="info-row"><strong>Sezon:</strong> ${movie.seasonCount}</div>` : ''}
            </div>
            ${statusArea(movie)}
            <div class="rating card-section flex justify-between items-center">
                <span class="rating-number" title="Senin Puanın">${ICONS.star} ${movie.rating ? Number(movie.rating).toFixed(1) : '-'}</span>
                ${movie.tmdbRating ? `<span class="badge badge-gray" title="TMDB Puanı">TMDB: ${Number(movie.tmdbRating).toFixed(1)}</span>` : ''}
            </div>
            <div class="movie-actions card-section">
                <button class="btn btn-ghost" data-action="edit" data-id="${movie.id}" title="Düzenle" aria-label="Düzenle">${ICONS.edit}</button>
                <button class="btn btn-ghost" data-action="delete" data-id="${movie.id}" title="Sil" aria-label="Sil">${ICONS.trash}</button>
                <button class="btn btn-ghost" data-action="fav" data-id="${movie.id}" title="Favori" aria-label="${movie.favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}" aria-pressed="${!!movie.favorite}">${ICONS.heart(movie.favorite)}</button>
                <button class="btn btn-ghost" data-action="add-to-list" data-id="${movie.id}" title="Listeye Ekle" aria-label="Listeye Ekle">${ICONS.plus}</button>
            </div>
        </div>
    </article>`;
}

function renderCards(movies) {
    const grid = $('movieGrid');
    const empty = $('emptyState');
    if (!movies.length) {
        grid.innerHTML = '';
        empty.classList.remove('hidden');
        const hasAny = state.movies.length > 0;
        empty.querySelector('.empty-title').textContent = hasAny ? 'Sonuç Yok' : 'Koleksiyonunuz Boş';
        empty.querySelector('.empty-text').textContent = hasAny
            ? 'Bu filtre veya aramayla eşleşen içerik bulunamadı.'
            : 'İzlediğiniz ilk film veya diziyi ekleyerek arşivinizi oluşturmaya başlayın.';
        empty.querySelector('.btn').classList.toggle('hidden', hasAny);
        return;
    }
    empty.classList.add('hidden');
    grid.innerHTML = movies.map(cardHtml).join('');
}

// ===== FİLTRE / ARAMA / SIRALAMA KONTROLLERİ =====

export function setTypeFilter(filter) {
    state.currentFilter = filter;
    state.collectionPage = 1;
    document.querySelectorAll('.filters [data-filter]').forEach(b => {
        b.classList.toggle('active', b.dataset.filter === filter);
        b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
    });
    renderCollection({ animate: true });
}

export function setStatusFilter(status) {
    state.currentStatus = status;
    state.collectionPage = 1;
    document.querySelectorAll('.status-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.status === status);
        b.setAttribute('aria-pressed', String(b.dataset.status === status));
    });
    renderCollection({ animate: true });
}

export function setSort(sort) {
    state.currentSort = sort;
    state.collectionPage = 1;
    localStorage.setItem(STORAGE.SORT_BY, sort);
    renderCollection({ animate: true });
}

export function goToPage(page) {
    state.collectionPage = page;
    renderCollection({ animate: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function applySearch() {
    state.searchTerm = $('searchInput').value;
    $('clearSearchBtn').classList.toggle('hidden', state.searchTerm.trim() === '');
    state.collectionPage = 1;
    renderCollection({ animate: true });
}

export function clearSearch() {
    $('searchInput').value = '';
    hideSearchDropdown();
    applySearch();
}

export function hideSearchDropdown() {
    $('searchDropdown').classList.add('hidden');
}

// Arama kutusunun altındaki hızlı sonuç listesi (ilk 5) + TMDB'de arama kısayolu
export function renderSearchDropdown() {
    const raw = $('searchInput').value.trim();
    const dropdown = $('searchDropdown');
    if (!raw) { hideSearchDropdown(); return; }

    const q = foldText(raw);
    const results = state.movies.filter(m => movieMatches(m, q)).slice(0, 5);
    let html = results.map(m => `
        <button type="button" class="search-dropdown-item" data-action="open-from-search" data-id="${m.id}">
            ${posterHtml(m, 'search-dropdown-poster')}
            <span>
                <span class="dropdown-title">${escapeHtml(m.title)}</span>
                <span class="dropdown-sub">${escapeHtml(m.type)} • ${getYear(m.releaseDate) || '-'} • ${statusLabel(m.status)}</span>
            </span>
        </button>`).join('');
    if (!results.length) html = '<div class="dropdown-empty">Koleksiyonda sonuç bulunamadı</div>';
    html += `<button type="button" class="search-dropdown-item search-dropdown-tmdb" data-action="search-tmdb-shortcut"><span>🔍 "<b>${escapeHtml(raw)}</b>" için TMDB'de ara ve ekle</span></button>`;

    dropdown.innerHTML = html;
    dropdown.classList.remove('hidden');
}
