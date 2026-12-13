// TMDB API katmanı: istekler, hata türleri ve yanıtların uygulama biçimine çevrilmesi.

import { API, STORAGE, ALL_GENRES, TMDB_GENRE_MAP } from './constants.js';
import { rankSearchResults } from './logic.js';

export function getApiKey() {
    return (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE.TMDB_KEY))
        || (typeof window !== 'undefined' && window.CINERATE_CONFIG && window.CINERATE_CONFIG.TMDB_API_KEY)
        || '';
}

export async function tmdbFetch(path, params = {}) {
    const key = getApiKey();
    if (!key) throw new Error('NO_KEY');
    const url = new URL(API.BASE_URL + path);
    url.searchParams.set('api_key', key);
    url.searchParams.set('language', 'tr-TR');
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    }
    let res;
    try {
        res = await fetch(url);
    } catch {
        throw new Error('NETWORK');
    }
    if (!res.ok) throw new Error(res.status === 401 ? 'BAD_KEY' : `API_${res.status}`);
    return res.json();
}

// Hata türüne göre kullanıcıya gösterilecek mesaj
export function tmdbErrorMessage(error) {
    switch (error && error.message) {
        case 'NO_KEY': return ['API anahtarı yok', "TMDB anahtarını Ayarlar'dan ekleyebilirsin."];
        case 'BAD_KEY': return ['Geçersiz anahtar', "TMDB API anahtarı reddedildi. Ayarlar'dan kontrol et."];
        default: return ['Hata', 'TMDB verisi alınamadı. Bağlantını kontrol et.'];
    }
}

/** İsimle arama yapar; sonuçlar sadeleştirilmiş ve sıralanmış döner. type: 'Film' | 'Dizi' | '' */
export async function searchTmdb(query, type = '', year = '') {
    const mode = type === 'Film' ? 'movie' : type === 'Dizi' ? 'tv' : 'multi';
    const params = { query };
    if (year && mode === 'movie') params.primary_release_year = year;
    if (year && mode === 'tv') params.first_air_date_year = year;
    const data = await tmdbFetch(`/search/${mode}`, params);
    return rankSearchResults(data.results, query, { mode, year });
}

export function fetchTmdbDetail(tmdbId, mediaType) {
    return tmdbFetch(`/${mediaType}/${tmdbId}`, {
        append_to_response: 'credits,images',
        include_image_language: 'tr,en,null'
    });
}

// Detay penceresi için ekstra veriler (oturum boyunca önbelleğe alınır)
const extraCache = new Map();
export async function fetchTmdbExtra(tmdbId, mediaType) {
    const key = `${mediaType}:${tmdbId}`;
    if (extraCache.has(key)) return extraCache.get(key);
    const data = await tmdbFetch(`/${mediaType}/${tmdbId}`, {
        append_to_response: 'credits,videos,watch/providers,recommendations',
        include_video_language: 'tr,en'
    });
    // Türkçe özet yoksa İngilizcesini dene
    if (!data.overview) {
        try {
            const en = await tmdbFetch(`/${mediaType}/${tmdbId}`, { language: 'en-US' });
            data.overview = en.overview || '';
        } catch { /* özet olmadan devam */ }
    }
    extraCache.set(key, data);
    return data;
}

export function fetchRecommendations(tmdbId, mediaType) {
    return tmdbFetch(`/${mediaType}/${tmdbId}/recommendations`);
}

// TMDB detay yanıtını uygulamanın kullandığı sade bir objeye çevirir (saf fonksiyon)
export function parseTmdbDetail(d, type) {
    let posterPath = d.poster_path;
    if (d.images && d.images.posters && d.images.posters.length > 0) {
        posterPath = d.images.posters[0].file_path;
    }

    let director = '';
    if (type === 'Film') {
        const dir = d.credits && d.credits.crew ? d.credits.crew.find(p => p.job === 'Director') : null;
        director = dir ? dir.name : '';
    } else if (d.created_by && d.created_by.length) {
        director = d.created_by.map(c => c.name).slice(0, 2).join(', ');
    }

    const genreSet = new Set();
    (d.genres || []).forEach(g => (TMDB_GENRE_MAP[g.id] || []).forEach(x => genreSet.add(x)));

    const seasons = type === 'Dizi'
        ? (d.seasons || [])
            .filter(s => s.season_number > 0 && s.episode_count > 0)
            .map(s => ({ seasonNumber: s.season_number, episodeCount: s.episode_count }))
        : null;

    return {
        title: d.original_title || d.original_name || d.title || d.name || '',
        localTitle: d.title || d.name || '',
        type,
        releaseDate: d.release_date || d.first_air_date || '',
        tmdbRating: d.vote_average ? Number(d.vote_average.toFixed(1)) : null,
        poster: posterPath ? API.IMAGE_BASE_URL + posterPath : '',
        director,
        duration: type === 'Film' ? (d.runtime || null) : null,
        seasonCount: type === 'Dizi' ? (d.number_of_seasons || null) : null,
        genre: ALL_GENRES.filter(g => genreSet.has(g)),
        tmdbId: d.id,
        mediaType: type === 'Dizi' ? 'tv' : 'movie',
        overview: d.overview || '',
        seasons,
        episodeRuntime: type === 'Dizi'
            ? ((d.episode_run_time && d.episode_run_time[0]) || (d.last_episode_to_air && d.last_episode_to_air.runtime) || null)
            : null
    };
}
