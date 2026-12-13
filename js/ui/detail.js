// İçerik detay penceresi: temel bilgiler + TMDB'den özet, fragman, platformlar, oyuncular, öneriler.
import { API, STATUS_LABELS } from '../constants.js';
import { state, findMovie } from '../state.js';
import { escapeHtml, safeUrl, safeGenreText, getYear, formatDateTR } from '../utils.js';
import { getSeriesProgress, pickTrailer, mediaTypeOf } from '../logic.js';
import { fetchTmdbExtra } from '../tmdb.js';
import { $ } from './dom.js';
import { openModal, isOpen } from './modal.js';
import { posterHtml, recoCardHtml, ICONS } from './templates.js';

export function showMovieDetail(id) {
    const movie = findMovie(id);
    if (!movie) return;
    const sameMovie = state.detailMovieId == movie.id && isOpen('movieDetailModal');
    state.detailMovieId = movie.id;

    const progress = getSeriesProgress(movie);
    $('movieDetailContent').innerHTML = `
        <div>
            ${posterHtml(movie, 'detail-poster')}
            <div class="status-select-wrap">
                <label class="form-label" for="detailStatus">İzleme Durumu</label>
                <select id="detailStatus" class="form-select" data-change="detail-status" data-id="${movie.id}">
                    ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${movie.status === k ? 'selected' : ''}>${v}</option>`).join('')}
                </select>
            </div>
        </div>
        <div>
            <h3 class="detail-title" id="detailTitle">${escapeHtml(movie.title)}</h3>
            ${movie.localTitle && movie.localTitle !== movie.title ? `<div class="detail-subtitle">${escapeHtml(movie.localTitle)}</div>` : ''}
            <div class="detail-meta">
                <span class="badge badge-gray">${escapeHtml(movie.type)}</span>
                <span>${getYear(movie.releaseDate) || '-'}</span>
                ${movie.duration ? `<span>${movie.duration} dk</span>` : ''}
                ${movie.seasonCount ? `<span>${movie.seasonCount} Sezon</span>` : ''}
                ${movie.episodeRuntime ? `<span>~${movie.episodeRuntime} dk/bölüm</span>` : ''}
            </div>
            <div class="detail-ratings">
                <span class="detail-rating" title="Senin Puanın">${ICONS.star} ${movie.rating ? Number(movie.rating).toFixed(1) : '-'}</span>
                <span class="detail-tmdb">TMDB: ${movie.tmdbRating ? Number(movie.tmdbRating).toFixed(1) : '-'}</span>
            </div>
            <div class="info-row"><strong>${movie.type === 'Dizi' ? 'Yaratıcı' : 'Yönetmen'}:</strong> ${escapeHtml(movie.director) || '-'}</div>
            <div class="info-row"><strong>Tür:</strong> ${safeGenreText(movie.genre) || '-'}</div>
            ${movie.status !== 'planned' ? `<div class="info-row"><strong>İzlenme Tarihi:</strong> ${formatDateTR(movie.watchedDate)}</div>` : ''}

            ${progress ? `
            <div class="progress-box">
                <div class="flex justify-between items-center">
                    <span class="progress-label">${progress.season}. Sezon ${progress.episode}. Bölüm${progress.total ? ` <span class="text-muted">— ${progress.watched}/${progress.total} bölüm (%${progress.percent})</span>` : ''}</span>
                    <button class="btn btn-mini" data-action="advance" data-id="${movie.id}">+1 Bölüm</button>
                </div>
                ${progress.percent !== null ? `<div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${progress.percent}%; background:var(--accent-primary);"></div></div>` : ''}
            </div>` : ''}

            <p id="detailOverview" class="detail-overview">${movie.overview ? escapeHtml(movie.overview) : ''}</p>

            <div class="form-actions mt-4 border-top">
                <button class="btn btn-primary" data-action="edit" data-id="${movie.id}">${ICONS.edit} Düzenle</button>
                <button class="btn btn-ghost" data-action="fav" data-id="${movie.id}" aria-pressed="${!!movie.favorite}">${movie.favorite ? '♥ Favorilerden Çıkar' : '♡ Favorilere Ekle'}</button>
                <button class="btn btn-ghost" data-action="add-to-list" data-id="${movie.id}">+ Listeye Ekle</button>
            </div>
        </div>
        <div id="detailExtra" class="detail-extra" aria-live="polite">
            ${movie.tmdbId
                ? '<div class="loading-text">TMDB bilgileri yükleniyor…</div>'
                : '<div class="hint-text">Bu içerik TMDB ile bağlantılı değil. Oyuncular, fragman ve öneriler için Düzenle → "Bul" ile eşleştirebilirsin.</div>'}
        </div>`;

    if (!isOpen('movieDetailModal')) openModal('movieDetailModal');
    if (!sameMovie) document.querySelector('#movieDetailModal .modal-content').scrollTop = 0;
    if (movie.tmdbId) loadExtra(movie);
}

// Detay penceresi kapanınca içeriği temizle (fragman videosu arka planda çalmaya devam etmesin)
export function onDetailClosed() {
    $('movieDetailContent').innerHTML = '';
    state.detailMovieId = null;
}

async function loadExtra(movie) {
    const mediaType = mediaTypeOf(movie);
    let data;
    try {
        data = await fetchTmdbExtra(movie.tmdbId, mediaType);
    } catch (error) {
        const box = $('detailExtra');
        if (box && state.detailMovieId == movie.id) {
            box.innerHTML = `<div class="hint-text">TMDB bilgileri yüklenemedi${error.message === 'NO_KEY' ? " (API anahtarı Ayarlar'dan eklenmeli)" : ''}.</div>`;
        }
        return;
    }
    // Kullanıcı bu arada başka bir içeriğe geçtiyse eski sonucu basma
    const box = $('detailExtra');
    if (!box || state.detailMovieId != movie.id) return;

    const overview = $('detailOverview');
    if (overview && !movie.overview && data.overview) overview.textContent = data.overview;

    box.innerHTML = [trailerHtml(data), providersHtml(data), castHtml(data), recsHtml(data, mediaType)].join('')
        || '<div class="hint-text">TMDB\'de ek bilgi bulunamadı.</div>';
}

function trailerHtml(data) {
    const trailer = pickTrailer(data.videos && data.videos.results);
    if (!trailer) return '';
    return `
    <h4 class="section-title">Fragman</h4>
    <div class="trailer-wrap">
        <iframe src="https://www.youtube-nocookie.com/embed/${trailer.key}" title="${escapeHtml(trailer.name || 'Fragman')}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>
    </div>`;
}

// Türkiye'de nerede izlenir (JustWatch verisi)
function providersHtml(data) {
    const tr = data['watch/providers'] && data['watch/providers'].results && data['watch/providers'].results.TR;
    if (!tr) return '';
    const groups = [['flatrate', 'Abonelikle'], ['free', 'Ücretsiz'], ['ads', 'Reklamlı'], ['rent', 'Kirala'], ['buy', 'Satın Al']];
    const parts = groups.filter(([k]) => tr[k] && tr[k].length).map(([k, label]) => `
        <div class="provider-group">
            <span class="provider-label">${label}</span>
            <div class="provider-logos">
                ${tr[k].map(p => `<img src="${safeUrl(API.LOGO_URL + p.logo_path)}" alt="${escapeHtml(p.provider_name)}" title="${escapeHtml(p.provider_name)}" loading="lazy">`).join('')}
            </div>
        </div>`).join('');
    if (!parts) return '';
    return `
    <h4 class="section-title">Türkiye'de Nerede İzlenir?</h4>
    <div class="providers">${parts}</div>
    <div class="hint-text">Veri: JustWatch. ${tr.link ? `<a href="${safeUrl(tr.link)}" target="_blank" rel="noopener">Tüm seçenekleri gör →</a>` : ''}</div>`;
}

function castHtml(data) {
    const cast = ((data.credits && data.credits.cast) || []).slice(0, 10);
    if (!cast.length) return '';
    return `
    <h4 class="section-title">Oyuncular</h4>
    <div class="cast-row" tabindex="0" aria-label="Oyuncular listesi">
        ${cast.map(c => `
            <div class="cast-item">
                ${c.profile_path
                    ? `<img src="${safeUrl(API.IMAGE_SMALL_URL + c.profile_path)}" alt="${escapeHtml(c.name)}" loading="lazy">`
                    : `<div class="cast-noimg" aria-hidden="true">${escapeHtml((c.name || '?').charAt(0))}</div>`}
                <div class="cast-name">${escapeHtml(c.name)}</div>
                <div class="cast-role">${escapeHtml(c.character || '')}</div>
            </div>`).join('')}
    </div>`;
}

function recsHtml(data, mediaType) {
    const recs = ((data.recommendations && data.recommendations.results) || []).filter(r => r.poster_path).slice(0, 8);
    if (!recs.length) return '';
    return `
    <h4 class="section-title">Bunu Sevenler Bunları da İzledi</h4>
    <div class="reco-row" tabindex="0" aria-label="Benzer yapımlar">${recs.map(r => recoCardHtml(r, mediaType)).join('')}</div>`;
}
