// İçerik üzerindeki işlemler (favori, silme, durum, bölüm ilerletme, öneriden ekleme).
// Ekranları doğrudan çağırmaz; işlem sonrası 'data:changed' olayı yayınlar.
import { state, findMovie } from '../state.js';
import { saveMovies, saveLists } from '../store.js';
import { emit } from '../events.js';
import { STATUS_LABELS } from '../constants.js';
import { todayISO } from '../utils.js';
import { applyStatus, nextEpisode, newMovieId } from '../logic.js';
import { fetchTmdbDetail, parseTmdbDetail, tmdbErrorMessage } from '../tmdb.js';
import { showNotification } from './notify.js';
import { confirmAction } from './modal.js';

export async function toggleFavorite(id) {
    const movie = findMovie(id);
    if (!movie) return;
    movie.favorite = !movie.favorite;
    await saveMovies();
    emit('data:changed', { id: movie.id });
    showNotification(
        movie.favorite ? 'Favorilere Eklendi' : 'Favorilerden Çıkarıldı',
        `"${movie.title}" güncellendi.`,
        movie.favorite ? 'success' : 'info'
    );
}

export function deleteMovie(id) {
    const movie = findMovie(id);
    if (!movie) return;
    confirmAction('Bu içeriği koleksiyonunuzdan silmek istediğinizden emin misiniz?', async () => {
        state.movies = state.movies.filter(m => m.id != movie.id);
        // Silinen içeriği tüm listelerden de çıkar
        state.lists.forEach(l => { l.items = l.items.filter(itemId => itemId != movie.id); });
        await saveMovies();
        await saveLists();
        emit('data:changed', { id: movie.id, deleted: true });
        showNotification('Başarılı', 'İçerik silindi.', 'success');
    });
}

export async function setStatus(id, status) {
    const movie = findMovie(id);
    if (!movie || !STATUS_LABELS[status]) return;
    Object.assign(movie, applyStatus(movie, status, todayISO()));
    await saveMovies();
    emit('data:changed', { id: movie.id });
    showNotification('Durum güncellendi', `"${movie.title}" → ${STATUS_LABELS[status]}`, 'success');
}

// "+1 Bölüm": sezon sonuna gelinirse sonraki sezona geçer, son bölümde diziyi "İzledim" yapar
export async function advanceEpisode(id) {
    const movie = findMovie(id);
    if (!movie) return;
    const next = nextEpisode(movie);
    movie.progress = next.progress;
    movie.status = next.status;
    if (next.finished && !movie.watchedDate) movie.watchedDate = todayISO();
    await saveMovies();
    emit('data:changed', { id: movie.id });
    if (next.finished) {
        showNotification('Tebrikler! 🎉', `"${movie.title}" dizisini bitirdin. Puan vermeyi unutma.`, 'success');
    } else {
        showNotification('İlerleme kaydedildi', `"${movie.title}" — ${next.progress.season}. Sezon ${next.progress.episode}. Bölüm`, 'success');
    }
}

// Öneriden tek tıkla "İzleyeceğim" olarak koleksiyona ekleme
export async function quickAddFromTmdb(tmdbId, mediaType, btn) {
    const type = mediaType === 'tv' ? 'Dizi' : 'Film';
    if (state.movies.some(m => m.tmdbId === tmdbId && m.type === type)) {
        showNotification('Zaten var', 'Bu içerik koleksiyonunda mevcut.', 'info');
        return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Ekleniyor…'; }
    try {
        const info = parseTmdbDetail(await fetchTmdbDetail(tmdbId, mediaType), type);
        const movie = {
            ...info, id: newMovieId(state.movies), status: 'planned', watchedDate: '', rating: 0,
            favorite: false, progress: null, addedAt: new Date().toISOString()
        };
        state.movies.push(movie);
        await saveMovies();
        if (btn) btn.textContent = 'Eklendi ✓';
        showNotification('Eklendi', `"${movie.title}" İzleyeceklerim'e eklendi.`, 'success');
        emit('data:changed', { id: movie.id, added: true, silent: true });
    } catch (error) {
        if (btn) { btn.disabled = false; btn.textContent = '+ İzleyeceğim'; }
        console.warn('TMDB hatası:', error);
        showNotification(...tmdbErrorMessage(error), 'error');
    }
}
