// Keşfet: favorilere ve yüksek puanlılara göre kişisel öneriler.
import { state } from '../state.js';
import { escapeHtml } from '../utils.js';
import { pickSeeds, aggregateRecommendations, mediaTypeOf } from '../logic.js';
import { fetchRecommendations, tmdbErrorMessage } from '../tmdb.js';
import { $ } from './dom.js';
import { showNotification } from './notify.js';
import { recoCardHtml } from './templates.js';

let cache = { key: null, items: [] };

function setEmpty(title, text) {
    $('discoverGrid').innerHTML = '';
    $('discoverEmpty').classList.remove('hidden');
    $('discoverEmptyTitle').textContent = title;
    $('discoverEmptyText').textContent = text;
}

export async function renderDiscover(force = false) {
    const seeds = pickSeeds(state.movies);
    if (!seeds.length) {
        setEmpty('Henüz öneri yok', 'Öneri alabilmek için "Bul" ile TMDB\'den eklediğin içerikleri favorile ya da 7 ve üzeri puan ver.');
        return;
    }

    const key = `${state.activeProfileId}|${seeds.map(s => s.id).join(',')}`;
    if (!force && cache.key === key) { draw(cache.items); return; }

    $('discoverEmpty').classList.add('hidden');
    $('discoverGrid').innerHTML = '<div class="loading-text grid-full">Öneriler hazırlanıyor…</div>';

    const results = await Promise.allSettled(seeds.map(seed =>
        fetchRecommendations(seed.tmdbId, mediaTypeOf(seed)).then(d => ({ seed, results: d.results }))
    ));
    const ok = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!ok.length) {
        const err = results[0].reason;
        console.warn('TMDB hatası:', err);
        showNotification(...tmdbErrorMessage(err), 'error');
        setEmpty('Öneriler alınamadı', 'TMDB\'ye bağlanılamadı. API anahtarını ve bağlantını kontrol et.');
        return;
    }

    cache = { key, items: aggregateRecommendations(ok, state.movies) };
    if (state.currentPage === 'discover') draw(cache.items);
}

function draw(items) {
    // Önbellekten çizerken bu arada koleksiyona eklenenleri gösterme
    const visible = items.filter(e => !state.movies.some(m => m.tmdbId === e.r.id && mediaTypeOf(m) === e.r.media_type));
    if (!visible.length) {
        setEmpty('Yeni öneri kalmadı', 'Önerilen her şey zaten koleksiyonunda görünüyor. Daha fazla içerik puanladıkça liste yenilenir.');
        return;
    }
    $('discoverEmpty').classList.add('hidden');
    $('discoverGrid').innerHTML = visible.map(e =>
        recoCardHtml(e.r, e.r.media_type, `Benzer: ${e.because.map(escapeHtml).join(', ')}`)
    ).join('');
}
