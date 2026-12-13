// Ekle / Düzenle formu ve TMDB sonuç seçici.
import { ALL_GENRES } from '../constants.js';
import { state, findMovie } from '../state.js';
import { escapeHtml, safeUrl, getYear } from '../utils.js';
import { findDuplicate, newMovieId, clampProgress, isFinalEpisode } from '../logic.js';
import { todayISO } from '../utils.js';
import { searchTmdb, fetchTmdbDetail, parseTmdbDetail, tmdbErrorMessage } from '../tmdb.js';
import { saveMovies } from '../store.js';
import { emit } from '../events.js';
import { $, show } from './dom.js';
import { showNotification } from './notify.js';
import { openModal, closeModal, confirmAction } from './modal.js';
import { showPage } from './router.js';

// ===== TÜR ETİKETLERİ =====
export function renderGenreTags(selected = state.selectedGenres) {
    state.selectedGenres = [...selected];
    $('genreTags').innerHTML = ALL_GENRES.map(g => {
        const active = state.selectedGenres.includes(g);
        return `<button type="button" class="genre-tag ${active ? 'active' : ''}" data-action="toggle-genre" data-genre="${escapeHtml(g)}" aria-pressed="${active}">${escapeHtml(g)}</button>`;
    }).join('');
}

export function toggleGenre(genre) {
    const list = state.selectedGenres;
    renderGenreTags(list.includes(genre) ? list.filter(g => g !== genre) : [...list, genre]);
}

// ===== FORM GÖRÜNÜMÜ =====

// Tip ve izleme durumuna göre form alanlarını göster/gizle
export function updateFormVisibility() {
    const type = $('type').value;
    const status = $('status').value;
    show('seasonCountGroup', type === 'Dizi');
    show('durationGroup', type === 'Film');
    show('progressGroup', type === 'Dizi' && status === 'watching');
    show('watchedDateGroup', status !== 'planned');
    show('ratingGroup', status !== 'planned');
}

// Bilinen sezon sayısına göre "Kaldığın Sezon" alanına üst sınır koy
function updateProgressLimits() {
    const seasons = (state.pendingTmdb && state.pendingTmdb.seasons) || [];
    const max = seasons.length ? Math.max(...seasons.map(s => s.seasonNumber)) : null;
    if (max) $('progressSeason').max = String(max);
    else $('progressSeason').removeAttribute('max');
}

function renderTmdbLinkInfo() {
    updateProgressLimits();
    const el = $('tmdbLinkInfo');
    const t = state.pendingTmdb;
    if (t && t.tmdbId) {
        el.innerHTML = `✓ TMDB ile bağlandı${t.localTitle ? `: <b>${escapeHtml(t.localTitle)}</b>` : ''}`;
        el.classList.remove('hidden');
    } else {
        el.innerHTML = '';
        el.classList.add('hidden');
    }
}

// Formu tamamen sıfırlar (yeni ekleme, iptal ve kaydetme sonrası)
export function resetMovieForm() {
    state.editingId = null;
    state.pendingTmdb = null;
    $('movieForm').reset();
    $('status').value = 'watched';
    $('addPageTitle').textContent = 'Film/Dizi Ekle';
    $('saveBtn').textContent = 'Koleksiyona Ekle';
    renderGenreTags([]);
    renderTmdbLinkInfo();
    updateFormVisibility();
}

// Ekle sayfası açılınca: düzenleme yapılmıyorsa temiz form
export function onAddPageShown() {
    if (state.editingId == null) resetMovieForm();
}

export function editMovie(id) {
    const movie = findMovie(id);
    if (!movie) return;
    resetMovieForm();
    state.editingId = movie.id;
    // Kayıtlı TMDB bağlantısını forma taşı (yeniden "Bul" yapılmazsa korunur)
    state.pendingTmdb = movie.tmdbId ? {
        tmdbId: movie.tmdbId, mediaType: movie.mediaType, overview: movie.overview,
        seasons: movie.seasons, episodeRuntime: movie.episodeRuntime, localTitle: movie.localTitle
    } : null;
    showPage('add');

    $('addPageTitle').textContent = 'Düzenle';
    $('saveBtn').textContent = 'Güncelle';
    $('title').value = movie.title || '';
    $('type').value = movie.type || 'Film';
    $('status').value = movie.status || 'watched';
    $('director').value = movie.director || '';
    $('releaseDate').value = movie.releaseDate || '';
    $('watchedDate').value = movie.watchedDate || '';
    $('poster').value = movie.poster || '';
    $('seasonCount').value = movie.seasonCount || '';
    $('duration').value = movie.duration || '';
    $('tmdbRating').value = movie.tmdbRating || '';
    $('rating').value = movie.rating || '';
    $('progressSeason').value = movie.progress ? movie.progress.season : '';
    $('progressEpisode').value = movie.progress ? movie.progress.episode : '';
    renderGenreTags(movie.genre || []);
    renderTmdbLinkInfo();
    updateFormVisibility();
}

export function cancelEdit() {
    resetMovieForm();
    showPage('collection');
}

// ===== KAYDETME =====
export function saveMovie(event) {
    event.preventDefault();
    return persistMovie();
}

// Düzenlenen içerik bu arada başka bir sekmede silindiyse formu kapat (yoksa kaydedince yeni kayıt gibi geri dirilirdi)
export function handleEditedMovieRemoved() {
    if (state.editingId == null || findMovie(state.editingId)) return false;
    showNotification('İçerik bulunamadı', 'Düzenlediğin içerik başka bir sekmede silindi.', 'error');
    resetMovieForm();
    showPage('collection');
    return true;
}

async function persistMovie({ confirmedDuplicate = false } = {}) {
    if (handleEditedMovieRemoved()) return;
    const prev = state.editingId != null ? findMovie(state.editingId) : null;
    const title = $('title').value.trim();
    if (!title) { // "zorunlu alan" kontrolü sadece boşluklardan oluşan ismi geçerli sayar
        showNotification('Eksik bilgi', 'İçerik adı boş olamaz.', 'error');
        $('title').focus();
        return;
    }
    const type = $('type').value;
    let status = $('status').value || 'watched';
    const tmdb = state.pendingTmdb || {};

    // Formdaki verilerden obje oluştur (önceki kayıttaki ekstra alanlar korunur)
    const movie = {
        ...(prev || {}),
        id: prev ? prev.id : newMovieId(state.movies),
        title,
        type,
        status,
        genre: [...state.selectedGenres],
        director: $('director').value.trim(),
        releaseDate: $('releaseDate').value,
        watchedDate: status === 'planned' ? '' : $('watchedDate').value,
        poster: $('poster').value.trim(),
        tmdbRating: parseFloat($('tmdbRating').value) || null,
        rating: status === 'planned' ? 0 : (parseFloat($('rating').value) || 0),
        favorite: prev ? !!prev.favorite : false,
        duration: type === 'Film' ? (parseInt($('duration').value, 10) || null) : null,
        seasonCount: type === 'Dizi' ? (parseInt($('seasonCount').value, 10) || null) : null,
        addedAt: prev && prev.addedAt ? prev.addedAt : new Date().toISOString()
    };

    if (tmdb.tmdbId) {
        Object.assign(movie, {
            tmdbId: tmdb.tmdbId, mediaType: tmdb.mediaType, overview: tmdb.overview,
            seasons: tmdb.seasons, episodeRuntime: tmdb.episodeRuntime, localTitle: tmdb.localTitle
        });
    }

    // Dizi bölüm ilerlemesi yalnızca "İzliyorum" durumunda tutulur.
    // Girilen sezon/bölüm dizinin gerçek sınırlarına çekilir (ör. 2 sezonluk diziye "9. sezon").
    movie.progress = type === 'Dizi' && status === 'watching'
        ? clampProgress({ season: $('progressSeason').value, episode: $('progressEpisode').value }, movie.seasons)
        : null;

    // Son bölüm girildiyse dizi bitmiş demektir
    let finishedNow = false;
    if (movie.progress && isFinalEpisode(movie.progress, movie.seasons)) {
        status = movie.status = 'watched';
        movie.progress = null;
        if (!movie.watchedDate) movie.watchedDate = todayISO();
        finishedNow = true;
    }

    const dup = findDuplicate(state.movies, movie, prev ? prev.id : null);
    if (dup && dup.certain) {
        showNotification('Zaten var', `"${dup.movie.title}" koleksiyonunda zaten mevcut.`, 'error');
        return;
    }
    if (dup && !confirmedDuplicate) {
        confirmAction(`"${dup.movie.title}" adında bir ${dup.movie.type === 'Dizi' ? 'dizi' : 'film'} koleksiyonunda zaten var. Yine de eklensin mi?`,
            () => persistMovie({ confirmedDuplicate: true }));
        return;
    }

    if (prev) state.movies[state.movies.indexOf(prev)] = movie;
    else state.movies.push(movie);

    await saveMovies();
    if (finishedNow) showNotification('Tebrikler! 🎉', `Son bölümü işaretledin; "${movie.title}" İzledim'e alındı.`, 'success');
    else showNotification('Kaydedildi', `"${movie.title}" ${prev ? 'güncellendi' : 'koleksiyona eklendi'}.`, 'success');
    resetMovieForm();
    emit('data:changed', { id: movie.id, silent: true });
    showPage('collection');
}

// ===== TMDB ARAMA & SEÇİCİ =====
export async function searchFromForm() {
    const query = $('title').value.trim();
    if (!query) {
        showNotification('Uyarı', 'Lütfen içerik adı girin.', 'info');
        return;
    }
    const btn = $('tmdbSearchBtn');
    if (btn.disabled) return; // arka arkaya basılırsa ikinci aramayı başlatma
    const original = btn.innerHTML;
    btn.innerHTML = 'Aranıyor...';
    btn.disabled = true;
    try {
        const results = await searchTmdb(query, $('type').value, $('searchYear').value.trim());
        if (!results.length) {
            showNotification('Bulunamadı', `"${query}" bulunamadı.`, 'error');
            return;
        }
        state.pickerResults = results.slice(0, 12);
        if (state.pickerResults.length === 1) await pickResult(0);
        else showPicker();
    } catch (error) {
        console.warn('TMDB hatası:', error);
        showNotification(...tmdbErrorMessage(error), 'error');
    } finally {
        btn.innerHTML = original;
        btn.disabled = false;
    }
}

function showPicker() {
    $('tmdbPickerContent').innerHTML = state.pickerResults.map((r, i) => {
        const title = r.title || r.name || '';
        const original = r.original_title || r.original_name || '';
        const year = getYear(r.release_date || r.first_air_date);
        const poster = r.poster_path ? `https://image.tmdb.org/t/p/w154${r.poster_path}` : ''; // 54px önizleme
        return `
        <button type="button" class="picker-item" data-action="pick-result" data-index="${i}">
            ${poster ? `<img src="${safeUrl(poster)}" alt="" loading="lazy">` : `<span class="picker-noposter" aria-hidden="true">${escapeHtml(title.charAt(0))}</span>`}
            <span class="picker-info">
                <span class="picker-title">${escapeHtml(title)}</span>
                ${original && original !== title ? `<span class="picker-sub">${escapeHtml(original)}</span>` : ''}
                <span class="picker-sub">${r.media_type === 'tv' ? 'Dizi' : 'Film'}${year ? ' • ' + year : ''}${r.vote_average ? ' • ★ ' + r.vote_average.toFixed(1) : ''}</span>
            </span>
        </button>`;
    }).join('');
    openModal('tmdbPickerModal');
    $('tmdbPickerContent').querySelector('.picker-item')?.focus();
}

export async function pickResult(index) {
    const r = state.pickerResults[index];
    if (!r) return;
    closeModal('tmdbPickerModal');
    const type = r.media_type === 'tv' ? 'Dizi' : 'Film';
    try {
        fillForm(parseTmdbDetail(await fetchTmdbDetail(r.id, r.media_type), type));
    } catch (error) {
        console.warn('TMDB hatası:', error);
        showNotification(...tmdbErrorMessage(error), 'error');
    }
}

function fillForm(info) {
    state.pendingTmdb = info;
    $('type').value = info.type;
    $('title').value = info.title;
    $('releaseDate').value = info.releaseDate || '';
    $('tmdbRating').value = info.tmdbRating ?? '';
    $('poster').value = info.poster || '';
    $('director').value = info.director || '';
    $('duration').value = info.duration || '';
    $('seasonCount').value = info.seasonCount || '';
    renderGenreTags(info.genre);
    renderTmdbLinkInfo();
    updateFormVisibility();
    showNotification('Başarılı', `"${info.title}" bulundu!`, 'success');
}

// Koleksiyon aramasındaki "TMDB'de ara" kısayolu
export function searchFromShortcut(term) {
    resetMovieForm();
    showPage('add');
    $('title').value = term;
    searchFromForm();
}
