// SAF İŞ MANTIĞI
// Bu dosyadaki fonksiyonlar DOM'a, veritabanına veya ağa dokunmaz: girdi alır, sonuç döndürür.
// Bu sayede tarayıcı olmadan, Node üzerinde birim testleriyle doğrulanabilirler (tests/unit).

import { STATUS_LABELS } from './constants.js';
import { foldText, getYear } from './utils.js';

// ===== KAYIT NORMALLEŞTİRME & MİGRASYON =====

// ----- Alan temizleme yardımcıları -----
// Veriler yedekten (dışarıdan gelen bir dosya) de yüklenebildiği için her alan beklenen türe zorlanır.
// Böylece sayı olması gereken bir alana yazılmış HTML, ekrana basıldığında çalışamaz.
const toNumber = (v, { min = -Infinity, max = Infinity } = {}) => {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};
const toInt = (v, opts) => { const n = toNumber(v, opts); return n === null ? null : Math.trunc(n); };
const toText = v => (typeof v === 'string' ? v : (typeof v === 'number' ? String(v) : ''));
const toDate = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');

function sanitizeMovie(m) {
    m.title = toText(m.title);
    m.localTitle = toText(m.localTitle);
    m.director = toText(m.director);
    m.overview = toText(m.overview);
    m.poster = toText(m.poster);
    m.type = m.type === 'Dizi' ? 'Dizi' : 'Film';
    m.releaseDate = toDate(m.releaseDate);
    m.watchedDate = toDate(m.watchedDate);
    m.genre = (Array.isArray(m.genre) ? m.genre : (m.genre ? [m.genre] : [])).filter(g => typeof g === 'string');
    m.favorite = Boolean(m.favorite);
    m.rating = toNumber(m.rating, { min: 0, max: 10 }) || 0;
    m.tmdbRating = toNumber(m.tmdbRating, { min: 0, max: 10 });
    m.duration = toInt(m.duration, { min: 1 });
    m.seasonCount = toInt(m.seasonCount, { min: 1 });
    m.episodeRuntime = toInt(m.episodeRuntime, { min: 1 });
    m.tmdbId = toInt(m.tmdbId, { min: 1 });
    if (m.mediaType !== 'movie' && m.mediaType !== 'tv') delete m.mediaType;
    m.seasons = Array.isArray(m.seasons)
        ? m.seasons
            .map(x => (x && typeof x === 'object' ? { seasonNumber: toInt(x.seasonNumber, { min: 0 }), episodeCount: toInt(x.episodeCount, { min: 0 }) } : null))
            .filter(x => x && x.seasonNumber !== null && x.episodeCount !== null)
        : null;
    if (m.progress && typeof m.progress === 'object') {
        m.progress = { season: toInt(m.progress.season, { min: 1 }) ?? 1, episode: toInt(m.progress.episode, { min: 0 }) ?? 0 };
    } else {
        m.progress = null;
    }
    if (m.addedAt !== undefined && (typeof m.addedAt !== 'string' || isNaN(Date.parse(m.addedAt)))) delete m.addedAt;
    return m;
}

/**
 * Eski sürümlerden kalan ya da yedekten gelen kayıtları güncel ve güvenli biçime getirir (yerinde değiştirir).
 * idMap verilirse, değiştirilmek zorunda kalınan ID'ler eski→yeni olarak buraya yazılır (listeleri eşlemek için).
 */
export function normalizeMovies(movies, now = Date.now(), idMap = null) {
    const list = Array.isArray(movies) ? movies.filter(m => m && typeof m === 'object') : [];
    const used = new Set();
    list.forEach(m => {
        const original = m.id;
        let id = typeof original === 'string' && /^\d+$/.test(original) ? Number(original) : original;
        if (!Number.isSafeInteger(id) || id <= 0 || used.has(id)) {
            id = now;
            while (used.has(id) || list.some(o => o !== m && o.id === id)) id++;
        }
        if (id !== original && idMap && original !== undefined && original !== null && original !== '') {
            idMap.set(String(original), id);
        }
        m.id = id;
        used.add(id);
        if (!STATUS_LABELS[m.status]) m.status = m.watchlist ? 'planned' : 'watched';
        delete m.watchlist;                                              // artık kullanılmayan alan
        sanitizeMovie(m);
    });
    return list;
}

// Koleksiyonda benzersiz sayısal ID üretir (Date.now tabanlı; çakışırsa bir artırır)
export function newMovieId(movies, now = Date.now()) {
    let id = now;
    const used = new Set(movies.map(m => m.id));
    while (used.has(id)) id++;
    return id;
}

/**
 * Listeleri güncel biçime taşır:
 *  - Eski sürümde listeler filmin tam KOPYASINI tutuyordu; artık yalnızca film ID'si tutulur.
 *  - Koleksiyonda karşılığı olmayan kopyalar kaybolmasın diye koleksiyona geri eklenir.
 *  - ID'si olmayan listelere ID verilir.
 * @returns {{lists, movies, listsChanged, moviesChanged}}
 */
export function migrateLists(lists, movies, { makeListId, now = Date.now() } = {}) {
    let listsChanged = false;
    let moviesChanged = false;
    const outMovies = [...movies];
    const outLists = (Array.isArray(lists) ? lists : []).map(list => {
        const l = { ...list };
        if (!l.id) { l.id = makeListId ? makeListId() : `list_${now}_${Math.random().toString(36).slice(2, 8)}`; listsChanged = true; }
        if (!Array.isArray(l.items)) { l.items = []; listsChanged = true; }
        const ids = [];
        l.items.forEach(item => {
            if (item && typeof item === 'object') {
                listsChanged = true;
                let found = outMovies.find(m => m.id == item.id)
                    || outMovies.find(m => m.title === item.title && m.type === item.type);
                if (!found) {
                    found = { ...item, id: newMovieId(outMovies, now), status: item.rating > 0 ? 'watched' : 'planned' };
                    delete found.watchlist;
                    if (!Array.isArray(found.genre)) found.genre = found.genre ? [found.genre] : [];
                    outMovies.push(found);
                    moviesChanged = true;
                }
                ids.push(found.id);
            } else if (item != null) {
                ids.push(item);
            }
        });
        const unique = [...new Set(ids)];
        if (unique.length !== ids.length) listsChanged = true;
        l.items = unique;
        return l;
    });
    return { lists: outLists, movies: outMovies, listsChanged, moviesChanged };
}

// ===== TEKRAR KONTROLÜ =====

/**
 * Koleksiyonda aynı yapım var mı?
 *  - TMDB ID'si ve tipi aynıysa KESİN tekrar (certain: true) → kayıt engellenir.
 *  - Aksi hâlde isim + tip + yıl aynıysa OLASI tekrar (certain: false) → kullanıcıya sorulur
 *    (ör. aynı adlı iki farklı ev videosu ya da tarih girilmemiş farklı yapımlar olabilir).
 * @returns {{movie, certain} | null}
 */
export function findDuplicate(movies, candidate, ignoreId = null) {
    const others = movies.filter(m => ignoreId == null || m.id != ignoreId);
    if (candidate.tmdbId) {
        const exact = others.find(m => m.tmdbId === candidate.tmdbId && m.type === candidate.type);
        if (exact) return { movie: exact, certain: true };
    }
    const similar = others.find(m =>
        !(candidate.tmdbId && m.tmdbId) // ikisi de TMDB'ye bağlı ve ID'leri farklıysa farklı yapımlardır
        && foldText(m.title) === foldText(candidate.title)
        && m.type === candidate.type
        && getYear(m.releaseDate) === getYear(candidate.releaseDate));
    return similar ? { movie: similar, certain: false } : null;
}

// ===== DİZİ İLERLEMESİ =====

// Dizinin ilerlemesini hesaplar: kaçıncı sezon/bölümde, toplam bölümün yüzde kaçı izlendi
export function getSeriesProgress(movie) {
    if (!movie || !movie.progress) return null;
    const { season, episode } = movie.progress;
    let watched = 0, total = 0;
    (movie.seasons || []).forEach(s => {
        total += s.episodeCount;
        if (s.seasonNumber < season) watched += s.episodeCount;
        else if (s.seasonNumber === season) watched += Math.min(episode, s.episodeCount);
    });
    return { season, episode, watched, total, percent: total ? Math.round((watched / total) * 100) : null };
}

// İlerleme, dizinin son sezonunun son bölümü mü? (Sezon bilgisi yoksa bilinemez → false)
export function isFinalEpisode(progress, seasons) {
    if (!progress || !seasons || !seasons.length) return false;
    const last = [...seasons].sort((a, b) => a.seasonNumber - b.seasonNumber)[seasons.length - 1];
    return progress.season === last.seasonNumber && progress.episode >= last.episodeCount;
}

// İlerlemeyi dizinin gerçek sezon/bölüm sınırlarına çeker (sezon bilgisi yoksa yalnızca negatifleri düzeltir)
export function clampProgress(progress, seasons) {
    let season = Math.max(1, Math.trunc(Number(progress && progress.season) || 1));
    let episode = Math.max(0, Math.trunc(Number(progress && progress.episode) || 0));
    const sorted = [...(seasons || [])].sort((a, b) => a.seasonNumber - b.seasonNumber);
    if (!sorted.length) return { season, episode };
    const last = sorted[sorted.length - 1];
    if (season > last.seasonNumber) season = last.seasonNumber;
    if (season < sorted[0].seasonNumber) season = sorted[0].seasonNumber;
    const current = sorted.find(s => s.seasonNumber === season);
    if (current) episode = Math.min(episode, current.episodeCount);
    return { season, episode };
}

/**
 * "+1 Bölüm" sonrası durumu hesaplar. Sezon sonuna gelinirse sonraki sezona geçer;
 * son sezonun son bölümüne ulaşılınca (ya da son sezonun ötesindeyse) dizi bitmiş sayılır.
 * @returns {{progress, status, finished}}
 */
export function nextEpisode(movie) {
    let { season, episode } = movie.progress || { season: 1, episode: 0 };
    const seasons = [...(movie.seasons || [])].sort((a, b) => a.seasonNumber - b.seasonNumber);
    const last = seasons[seasons.length - 1];
    const done = { progress: null, status: 'watched', finished: true };

    if (last && season > last.seasonNumber) return done;               // olmayan (fazla) bir sezonda kalmış
    let current = seasons.find(s => s.seasonNumber === season);
    if (seasons.length && !current) {                                  // aradaki olmayan sezon: sonrakine geç
        current = seasons.find(s => s.seasonNumber > season);
        season = current.seasonNumber;
        episode = 0;
    }

    episode += 1;
    if (current && episode > current.episodeCount) {
        const next = seasons.find(s => s.seasonNumber > season);
        if (next) { season = next.seasonNumber; episode = 1; }
    }

    const finished = Boolean(last && season === last.seasonNumber && episode >= last.episodeCount);
    return finished ? done : { progress: { season, episode }, status: 'watching', finished: false };
}

// Durum değişikliğinin kayda etkisi (hangi alanlar güncellenecek)
export function applyStatus(movie, status, today) {
    const patch = { status };
    if (status === 'watched') {
        patch.progress = null;
        if (!movie.watchedDate) patch.watchedDate = today;
    } else if (status === 'watching' && movie.type === 'Dizi' && !movie.progress) {
        const first = [...(movie.seasons || [])].sort((a, b) => a.seasonNumber - b.seasonNumber)[0];
        patch.progress = { season: first ? first.seasonNumber : 1, episode: 0 };
    }
    return patch;
}

// ===== FİLTRELEME, ARAMA, SIRALAMA, SAYFALAMA =====

export function movieMatches(movie, foldedQuery) {
    return [movie.title, movie.localTitle, movie.director].some(t => t && foldText(t).includes(foldedQuery));
}

export function filterMovies(movies, { status = 'all', filter = 'all', search = '' } = {}) {
    let out = movies;
    if (status !== 'all') out = out.filter(m => m.status === status);
    if (filter === 'favorite') out = out.filter(m => m.favorite);
    else if (filter !== 'all') out = out.filter(m => m.type === filter);
    const q = foldText(search.trim());
    if (q) out = out.filter(m => movieMatches(m, q));
    return out;
}

function addedTime(m) {
    // Eski kayıtlarda addedAt yok; ID'ler Date.now() ile üretildiği için yedek olarak kullanılabilir
    return m.addedAt ? Date.parse(m.addedAt) : (Number(m.id) || 0);
}

export function sortMovies(movies, sort) {
    const arr = [...movies];
    const byTitle = (a, b) => (a.title || '').localeCompare(b.title || '', 'tr', { sensitivity: 'base' });
    switch (sort) {
        case 'rating-desc': return arr.sort((a, b) => (b.rating || 0) - (a.rating || 0) || byTitle(a, b));
        case 'tmdbRating-desc': return arr.sort((a, b) => (b.tmdbRating || 0) - (a.tmdbRating || 0) || byTitle(a, b));
        case 'releaseDate-desc': return arr.sort((a, b) => {
            if (!a.releaseDate && !b.releaseDate) return byTitle(a, b);
            if (!a.releaseDate) return 1;
            if (!b.releaseDate) return -1;
            return new Date(b.releaseDate) - new Date(a.releaseDate);
        });
        case 'added-desc': return arr.sort((a, b) => addedTime(b) - addedTime(a));
        case 'title-asc':
        default: return arr.sort(byTitle);
    }
}

export function paginate(items, page, perPage) {
    const totalPages = Math.max(1, Math.ceil(items.length / perPage));
    const current = Math.min(Math.max(1, page), totalPages);
    const start = (current - 1) * perPage;
    return { items: items.slice(start, start + perPage), page: current, totalPages };
}

// Sayfalama butonları: ilk, son ve aktif sayfanın ±1 komşusu; aradakiler '...' ile kısaltılır
export function pageButtons(page, totalPages) {
    const out = [];
    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) out.push(i);
        else if (i === page - 2 || i === page + 2) out.push('…');
    }
    return out;
}

export function countByStatus(movies) {
    const counts = { all: movies.length, watched: 0, watching: 0, planned: 0 };
    movies.forEach(m => { if (counts[m.status] !== undefined) counts[m.status]++; });
    return counts;
}

// ===== İSTATİSTİKLER =====

export function countGenres(movies) {
    const genres = {};
    movies.forEach(m => {
        const arr = Array.isArray(m.genre) ? m.genre : (m.genre ? [m.genre] : []);
        arr.forEach(g => { genres[g] = (genres[g] || 0) + 1; });
    });
    return genres;
}

// Puan dağılımı: 8.5 → "8" kovası. 10 puan ayrı bir "10-11" aralığı açmasın diye 9'a dahil edilir.
export function ratingBuckets(movies) {
    const buckets = {};
    movies.forEach(m => {
        if (typeof m.rating === 'number' && m.rating > 0) {
            const key = Math.min(9, Math.floor(m.rating));
            buckets[key] = (buckets[key] || 0) + 1;
        }
    });
    return buckets;
}

export function watchedByYear(movies) {
    const years = {};
    movies.forEach(m => {
        const y = getYear(m.watchedDate);
        if (y) years[y] = (years[y] || 0) + 1;
    });
    return years;
}

// Toplam izleme süresi: izlenen film süreleri + izlenen bölüm sayısı x bölüm süresi
export function watchTime(movies) {
    let minutes = 0, episodes = 0, films = 0;
    movies.forEach(m => {
        if (m.status === 'planned') return;
        if (m.type === 'Film') {
            if (m.status === 'watched' && m.duration) { minutes += m.duration; films++; }
        } else if (m.type === 'Dizi') {
            let eps = 0;
            if (m.status === 'watching') {
                const p = getSeriesProgress(m);
                eps = p ? (p.total ? p.watched : p.episode) : 0;
            } else if (m.seasons && m.seasons.length) {
                eps = m.seasons.reduce((sum, s) => sum + s.episodeCount, 0);
            }
            episodes += eps;
            minutes += eps * (m.episodeRuntime || 0);
        }
    });
    return { minutes, hours: Math.round(minutes / 60), episodes, films };
}

export function computeStats(movies) {
    const seen = movies.filter(m => m.status !== 'planned'); // henüz izlenmeyenler puan/tür istatistiğine girmez
    const ratings = seen.map(m => m.rating).filter(r => r > 0);
    const genres = countGenres(seen);
    const [topGenre, topGenreCount] = Object.entries(genres).sort((a, b) => b[1] - a[1])[0] || ['-', 0];
    return {
        total: movies.length,
        films: movies.filter(m => m.type === 'Film').length,
        series: movies.filter(m => m.type === 'Dizi').length,
        byStatus: countByStatus(movies),
        avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0,
        topGenre, topGenreCount,
        genres,
        topRated: seen.filter(m => m.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 5),
        ratingBuckets: ratingBuckets(seen),
        byYear: watchedByYear(seen),
        watchTime: watchTime(movies)
    };
}

// ===== ÖNERİLER (KEŞFET) =====

// Öneri kaynağı olacak içerikler: TMDB'ye bağlı, izlenmiş/izlenen; önce favoriler, sonra yüksek puanlılar
export function pickSeeds(movies, limit = 6) {
    return movies
        .filter(m => m.tmdbId && m.status !== 'planned' && (m.favorite || m.rating >= 7))
        .sort((a, b) => (Number(b.favorite || 0) - Number(a.favorite || 0)) || ((b.rating || 0) - (a.rating || 0)))
        .slice(0, limit);
}

export function mediaTypeOf(movie) {
    return movie.mediaType || (movie.type === 'Dizi' ? 'tv' : 'movie');
}

/**
 * Birden çok kaynaktan gelen öneri listelerini birleştirir.
 * Birden fazla kaynakta çıkan yapım üste çıkar (puan = tekrar sayısı x 10 + TMDB puanı).
 * Koleksiyonda zaten olanlar ve afişi olmayanlar elenir.
 * @param {Array<{seed, results}>} sources
 */
export function aggregateRecommendations(sources, collection, limit = 24) {
    const pool = new Map();
    sources.forEach(({ seed, results }) => {
        const seedMedia = mediaTypeOf(seed);
        (results || []).forEach(r => {
            if (!r.poster_path) return;
            const mediaType = r.media_type === 'tv' || r.media_type === 'movie' ? r.media_type : seedMedia;
            const key = `${mediaType}:${r.id}`;
            const entry = pool.get(key) || { r: { ...r, media_type: mediaType }, count: 0, because: [] };
            entry.count += 1;
            if (entry.because.length < 2 && !entry.because.includes(seed.title)) entry.because.push(seed.title);
            pool.set(key, entry);
        });
    });
    const owned = new Set(collection.filter(m => m.tmdbId).map(m => `${mediaTypeOf(m)}:${m.tmdbId}`));
    return [...pool.entries()]
        .filter(([key]) => !owned.has(key))
        .map(([, e]) => e)
        .sort((a, b) => (b.count * 10 + (b.r.vote_average || 0)) - (a.count * 10 + (a.r.vote_average || 0)))
        .slice(0, limit);
}

// ===== TMDB ARAMA SONUÇLARI =====

// Arama sonuçlarını sadeleştirir ve sıralar: kişiler elenir, tam eşleşme en üste, sonra popülerlik
export function rankSearchResults(results, query, { mode = 'multi', year = '' } = {}) {
    let out = (results || [])
        .filter(m => m.media_type !== 'person')
        .map(m => ({ ...m, media_type: mode === 'multi' ? m.media_type : mode }))
        .filter(m => m.media_type === 'movie' || m.media_type === 'tv');
    if (year && mode === 'multi') {
        out = out.filter(m => (m.release_date || m.first_air_date || '').startsWith(String(year)));
    }
    const q = foldText(query);
    const isExact = m => [m.title, m.name, m.original_title, m.original_name].some(t => t && foldText(t) === q);
    return out.sort((a, b) => {
        const ea = isExact(a), eb = isExact(b);
        if (ea !== eb) return ea ? -1 : 1;
        return (b.popularity || 0) - (a.popularity || 0);
    });
}

// Fragman seçimi: önce Türkçe, sonra İngilizce resmi fragman; yoksa herhangi bir YouTube fragmanı/teaser
export function pickTrailer(videos) {
    const list = (videos || []).filter(v => v.site === 'YouTube' && /^[\w-]+$/.test(v.key || ''));
    return ['tr', 'en'].map(lang => list.find(v => v.type === 'Trailer' && v.iso_639_1 === lang)).find(Boolean)
        || list.find(v => v.type === 'Trailer' || v.type === 'Teaser')
        || null;
}

