// Birden fazla ekranın kullandığı HTML parçaları. Tüm kullanıcı verileri kaçışlı basılır.
import { API, STATUS_LABELS } from '../constants.js';
import { escapeHtml, safeUrl, getYear, posterAttrs } from '../utils.js';
import { state } from '../state.js';

// Afişin gösterildiği yere göre indirilecek boyutlar (TMDB: w92, w154, w185, w342, w500 …).
// Kartlarda en fazla w500 (eskiden her yerde w500 kullanılıyordu); küçük önizlemeler çok daha küçük.
const POSTER_SIZES = {
    'movie-poster': ['(max-width: 640px) 92vw, 300px', [342, 500]],
    'detail-poster': ['240px', [342, 500]],
    'list-poster': ['48px', [92, 154]],
    'search-dropdown-poster': ['40px', [92, 154]],
    'list-item-poster': ['32px', [92]]
};

// Afiş yoksa baş harfle gösterilen yer tutucu
export function posterHtml(movie, cls) {
    const title = movie.title || '?';
    const [sizes, widths] = POSTER_SIZES[cls] || ['300px', [500]];
    const attrs = posterAttrs(movie.poster, sizes, widths);
    return attrs
        ? `<img ${attrs} alt="${escapeHtml(title)} afişi" class="${cls}" loading="lazy">`
        : `<div class="${cls} poster-placeholder" aria-hidden="true">${escapeHtml(title.charAt(0))}</div>`;
}

export function statusLabel(status) {
    return STATUS_LABELS[status] || '';
}

// Öneri kartı (detay penceresi ve Keşfet sayfası ortak kullanır)
export function recoCardHtml(r, fallbackMediaType, reason = '') {
    const mediaType = r.media_type === 'tv' || r.media_type === 'movie' ? r.media_type : fallbackMediaType;
    const type = mediaType === 'tv' ? 'Dizi' : 'Film';
    const title = r.title || r.name || '';
    const year = getYear(r.release_date || r.first_air_date);
    const owned = state.movies.find(m => m.tmdbId === r.id && m.type === type);
    return `
    <div class="reco-card">
        <div class="reco-poster">
            <img src="${safeUrl(API.IMAGE_SMALL_URL + r.poster_path)}" alt="${escapeHtml(title)} afişi" loading="lazy">
            ${r.vote_average ? `<span class="reco-vote">★ ${r.vote_average.toFixed(1)}</span>` : ''}
        </div>
        <div class="reco-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
        <div class="reco-sub">${type}${year ? ' • ' + year : ''}</div>
        ${reason ? `<div class="reco-reason">${reason}</div>` : ''}
        ${owned
            ? `<button class="btn btn-mini btn-block" data-action="open-detail" data-id="${owned.id}">Koleksiyonda ✓</button>`
            : `<button class="btn btn-mini btn-block" data-action="quick-add" data-tmdb-id="${Number(r.id)}" data-media="${mediaType}">+ İzleyeceğim</button>`}
    </div>`;
}

export const ICONS = {
    edit: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    plus: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    star: '<svg class="icon text-yellow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    user: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-7 8-7s8 3 8 7"/></svg>',
    heart: filled => `<svg class="icon" viewBox="0 0 24 24" fill="${filled ? 'var(--red)' : 'none'}" stroke="${filled ? 'var(--red)' : 'currentColor'}" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`
};
