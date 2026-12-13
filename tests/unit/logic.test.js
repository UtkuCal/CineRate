// Saf iş mantığı için birim testleri. Çalıştırma: npm test  (Node 18+ yerleşik test aracı, bağımlılık yok)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeMovies, newMovieId, migrateLists, findDuplicate, getSeriesProgress, nextEpisode, applyStatus,
    clampProgress, isFinalEpisode,
    filterMovies, sortMovies, paginate, pageButtons, countByStatus, countGenres, ratingBuckets, watchedByYear,
    watchTime, computeStats, pickSeeds, aggregateRecommendations, rankSearchResults, pickTrailer, movieMatches
} from '../../js/logic.js';
import { foldText } from '../../js/utils.js';

const dark = (progress, status = 'watching') => ({
    id: 1, title: 'Dark', type: 'Dizi', status, progress, episodeRuntime: 55,
    seasons: [{ seasonNumber: 1, episodeCount: 10 }, { seasonNumber: 2, episodeCount: 8 }, { seasonNumber: 3, episodeCount: 8 }]
});

describe('normalizeMovies (eski kayıtları güncelleme)', () => {
    test('eksik id, tek metin tür ve durum tamamlanır; watchlist alanı kaldırılır', () => {
        const [a, b, c] = normalizeMovies([
            { title: 'A', genre: 'Drama' },
            { id: 5, title: 'B', watchlist: true },
            { id: 6, title: 'C', status: 'watching', genre: ['Komedi'] }
        ], 1000);
        assert.equal(a.id, 1000);
        assert.deepEqual(a.genre, ['Drama']);
        assert.equal(a.status, 'watched');
        assert.equal(b.status, 'planned');
        assert.ok(!('watchlist' in b));
        assert.deepEqual(b.genre, []);
        assert.equal(c.status, 'watching');
    });
    test('null girdi boş dizi döner', () => assert.deepEqual(normalizeMovies(null), []));
});

describe('normalizeMovies: yedekten gelen alanları temizleme (HTML enjeksiyonu)', () => {
    const evil = '<img src=x onerror="alert(1)">';

    test('sayı olması gereken alanlar sayıya çevrilir, olmuyorsa null olur', () => {
        const [m] = normalizeMovies([{
            id: 5, title: 'A', type: 'Film', duration: evil, seasonCount: '3', episodeRuntime: evil,
            tmdbRating: '8.4', rating: '15', tmdbId: '27205x'
        }]);
        assert.equal(m.duration, null);
        assert.equal(m.seasonCount, 3);
        assert.equal(m.episodeRuntime, null);
        assert.equal(m.tmdbRating, 8.4);
        assert.equal(m.rating, 10, 'puan 0-10 aralığına sıkıştırılır');
        assert.equal(m.tmdbId, null);
    });

    test('ilerleme ve sezon bilgisi tamsayıya çevrilir; bozuk sezonlar atılır', () => {
        const [m] = normalizeMovies([{
            id: 1, title: 'D', type: 'Dizi', progress: { season: evil, episode: '4' },
            seasons: [{ seasonNumber: '1', episodeCount: 10 }, { seasonNumber: evil, episodeCount: 3 }, 'çöp']
        }]);
        assert.deepEqual(m.progress, { season: 1, episode: 4 });
        assert.deepEqual(m.seasons, [{ seasonNumber: 1, episodeCount: 10 }]);
    });

    test('metin olmayan alanlar ve geçersiz tip/tür/medya düzeltilir', () => {
        const [m] = normalizeMovies([{ id: 1, title: { x: 1 }, type: '<b>', genre: ['Drama', 5, null], mediaType: 'javascript', favorite: 'evet' }]);
        assert.equal(typeof m.title, 'string');
        assert.equal(m.type, 'Film');
        assert.deepEqual(m.genre, ['Drama']);
        assert.equal(m.mediaType, undefined);
        assert.equal(m.favorite, true);
    });

    test('sayı olmayan ID yenisiyle değiştirilir ve eşleme döndürülür (listeler için)', () => {
        const idMap = new Map();
        const [a, b] = normalizeMovies([{ id: '1" data-x="y', title: 'A' }, { id: 7, title: 'B' }], 1000, idMap);
        assert.ok(Number.isSafeInteger(a.id));
        assert.equal(idMap.get('1" data-x="y'), a.id);
        assert.equal(b.id, 7);
        assert.equal(idMap.has('7'), false);
    });

    test('sayısal metin ID ("12") sayıya çevrilir', () => {
        const idMap = new Map();
        const [m] = normalizeMovies([{ id: '12', title: 'A' }], 1000, idMap);
        assert.equal(m.id, 12);
        assert.equal(idMap.get('12'), 12);
    });

    test('aynı ID iki kez geçerse ikincisi yeni ID alır', () => {
        const [a, b] = normalizeMovies([{ id: 3, title: 'A' }, { id: 3, title: 'B' }], 1000);
        assert.notEqual(a.id, b.id);
    });
});

describe('newMovieId', () => {
    test('çakışma varsa bir sonraki boş sayıyı verir', () => {
        assert.equal(newMovieId([{ id: 100 }, { id: 101 }], 100), 102);
        assert.equal(newMovieId([], 100), 100);
    });
});

describe('migrateLists (kopya → ID)', () => {
    const movies = [{ id: 1, title: 'Matrix', type: 'Film' }, { id: 2, title: 'Dark', type: 'Dizi' }];

    test('kopya nesneler ID ile, ID yoksa isim+tip ile eşleşir', () => {
        const r = migrateLists([{ name: 'L', items: [{ id: 1, title: 'eski ad', type: 'Film' }, { title: 'Dark', type: 'Dizi' }] }], movies, { makeListId: () => 'x' });
        assert.deepEqual(r.lists[0].items, [1, 2]);
        assert.equal(r.lists[0].id, 'x');
        assert.equal(r.listsChanged, true);
        assert.equal(r.moviesChanged, false);
    });

    test('koleksiyonda olmayan kopya kaybolmaz, puana göre durumla eklenir', () => {
        const r = migrateLists([{ id: 'l', items: [{ title: 'Yeni', type: 'Film', rating: 0, genre: 'Drama' }, { title: 'Puanlı', type: 'Film', rating: 8 }] }], movies, { now: 500 });
        assert.equal(r.movies.length, 4);
        assert.equal(r.movies[2].status, 'planned');
        assert.deepEqual(r.movies[2].genre, ['Drama']);
        assert.equal(r.movies[3].status, 'watched');
        assert.notEqual(r.movies[2].id, r.movies[3].id);
        assert.equal(r.moviesChanged, true);
        assert.equal(movies.length, 2, 'girdi dizisi değiştirilmemeli');
    });

    test('tekrar eden ID ayıklanır; güncel listeler değişmez', () => {
        assert.deepEqual(migrateLists([{ id: 'l', items: [1, 1, 2] }], movies).lists[0].items, [1, 2]);
        const clean = migrateLists([{ id: 'l', items: [1, 2] }], movies);
        assert.equal(clean.listsChanged, false);
        assert.equal(clean.moviesChanged, false);
    });

    test('bozuk veri: liste dizisi değilse ve items yoksa', () => {
        assert.deepEqual(migrateLists(null, movies).lists, []);
        assert.deepEqual(migrateLists([{ id: 'l' }], movies).lists[0].items, []);
    });
});

describe('findDuplicate', () => {
    const movies = [
        { id: 1, title: 'Inception', type: 'Film', releaseDate: '2010-07-15', tmdbId: 27205 },
        { id: 2, title: 'Ev Videom', type: 'Film', releaseDate: '2020-01-01' }
    ];
    test('TMDB ID ve tip aynıysa tekrar sayılır', () => {
        assert.equal(findDuplicate(movies, { title: 'Başka', type: 'Film', tmdbId: 27205 }).movie.id, 1);
        assert.equal(findDuplicate(movies, { title: 'X', type: 'Dizi', tmdbId: 27205 }), null);
    });
    test('TMDB yoksa isim (büyük/küçük harf ve Türkçe I duyarsız) + tip + yıl', () => {
        assert.equal(findDuplicate(movies, { title: 'EV VİDEOM', type: 'Film', releaseDate: '2020-05-05' }).movie.id, 2);
        assert.equal(findDuplicate(movies, { title: 'ev videom', type: 'Film', releaseDate: '2021-01-01' }), null);
    });
    test('düzenlenen kaydın kendisi yok sayılır', () => {
        assert.equal(findDuplicate(movies, { title: 'Inception', type: 'Film', tmdbId: 27205 }, 1), null);
    });
});

describe('findDuplicate: kesin ve olası tekrar', () => {
    const movies = [
        { id: 1, title: 'Inception', type: 'Film', tmdbId: 27205, releaseDate: '2010-07-15' },
        { id: 2, title: 'Doğum Günü', type: 'Film', releaseDate: '' }
    ];
    test('TMDB ID eşleşmesi kesin tekrar', () => {
        assert.deepEqual(findDuplicate(movies, { title: 'X', type: 'Film', tmdbId: 27205 }), { movie: movies[0], certain: true });
    });
    test('isim eşleşmesi olası tekrar (onay istenir)', () => {
        assert.deepEqual(findDuplicate(movies, { title: 'doğum günü', type: 'Film', releaseDate: '' }), { movie: movies[1], certain: false });
    });
    test('eşleşme yoksa null', () => {
        assert.equal(findDuplicate(movies, { title: 'Başka', type: 'Film' }), null);
    });
});

describe('dizi ilerlemesi', () => {
    test('getSeriesProgress: izlenen/toplam ve yüzde', () => {
        assert.deepEqual(getSeriesProgress(dark({ season: 2, episode: 3 })), { season: 2, episode: 3, watched: 13, total: 26, percent: 50 });
        assert.equal(getSeriesProgress(dark(null)), null);
        assert.equal(getSeriesProgress({ progress: { season: 2, episode: 4 } }).percent, null, 'sezon bilgisi yoksa yüzde yok');
    });
    test('bölüm sayısından büyük değer toplamı aşmaz', () => {
        assert.equal(getSeriesProgress(dark({ season: 1, episode: 99 })).watched, 10);
    });
    test('nextEpisode: sezon içinde ilerler', () => {
        assert.deepEqual(nextEpisode(dark({ season: 1, episode: 4 })), { progress: { season: 1, episode: 5 }, status: 'watching', finished: false });
    });
    test('nextEpisode: sezon sonunda sonraki sezona geçer', () => {
        assert.deepEqual(nextEpisode(dark({ season: 1, episode: 10 })).progress, { season: 2, episode: 1 });
    });
    test('nextEpisode: son bölümde bitirir', () => {
        assert.deepEqual(nextEpisode(dark({ season: 3, episode: 7 })), { progress: null, status: 'watched', finished: true });
    });
    test('nextEpisode: sezon bilgisi yoksa sınırsız ilerler, ilerleme yoksa 1. bölümden başlar', () => {
        assert.deepEqual(nextEpisode({ progress: { season: 4, episode: 20 } }).progress, { season: 4, episode: 21 });
        assert.deepEqual(nextEpisode({}).progress, { season: 1, episode: 1 });
    });
    test('nextEpisode: sezon numaraları sırasız gelse de doğru sonraki sezonu bulur', () => {
        const m = { progress: { season: 1, episode: 2 }, seasons: [{ seasonNumber: 3, episodeCount: 2 }, { seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 2, episodeCount: 2 }] };
        assert.deepEqual(nextEpisode(m).progress, { season: 2, episode: 1 });
    });
});

describe('dizi ilerlemesi: sınır durumları', () => {
    const darkSeasons = [{ seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 2, episodeCount: 2 }];

    test('clampProgress sezonu ve bölümü gerçek sınırlara çeker', () => {
        assert.deepEqual(clampProgress({ season: 9, episode: 1 }, darkSeasons), { season: 2, episode: 1 });
        assert.deepEqual(clampProgress({ season: 1, episode: 99 }, darkSeasons), { season: 1, episode: 2 });
        assert.deepEqual(clampProgress({ season: 0, episode: -3 }, darkSeasons), { season: 1, episode: 0 });
        assert.deepEqual(clampProgress({ season: 9, episode: 1 }, []), { season: 9, episode: 1 }, 'sezon bilgisi yoksa dokunulmaz');
    });

    test('nextEpisode: son sezondan büyük bir sezondaysa dizi bitmiş sayılır', () => {
        assert.equal(nextEpisode({ seasons: darkSeasons, progress: { season: 9, episode: 5 } }).finished, true);
    });

    test('nextEpisode: arada olmayan bir sezondaysa sonraki gerçek sezona geçer', () => {
        const gap = { seasons: [{ seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 3, episodeCount: 2 }], progress: { season: 2, episode: 0 } };
        assert.deepEqual(nextEpisode(gap).progress, { season: 3, episode: 1 });
    });
});

describe('isFinalEpisode (son bölüm)', () => {
    const seasons = [{ seasonNumber: 1, episodeCount: 2 }, { seasonNumber: 2, episodeCount: 3 }];
    test('son sezonun son bölümü', () => {
        assert.equal(isFinalEpisode({ season: 2, episode: 3 }, seasons), true);
        assert.equal(isFinalEpisode({ season: 2, episode: 2 }, seasons), false);
        assert.equal(isFinalEpisode({ season: 1, episode: 2 }, seasons), false);
        assert.equal(isFinalEpisode({ season: 2, episode: 3 }, []), false, 'sezon bilgisi yoksa bilinemez');
        assert.equal(isFinalEpisode(null, seasons), false);
    });
});

describe('applyStatus', () => {
    test('İzledim: ilerleme temizlenir, tarih yoksa bugün', () => {
        assert.deepEqual(applyStatus(dark({ season: 1, episode: 1 }), 'watched', '2026-01-01'), { status: 'watched', progress: null, watchedDate: '2026-01-01' });
        assert.ok(!('watchedDate' in applyStatus({ watchedDate: '2020-01-01' }, 'watched', '2026-01-01')));
    });
    test('İzliyorum: dizi ilk sezonun başından başlar; film için ilerleme yok', () => {
        assert.deepEqual(applyStatus({ ...dark(null), seasons: [{ seasonNumber: 2, episodeCount: 5 }] }, 'watching').progress, { season: 2, episode: 0 });
        assert.ok(!('progress' in applyStatus({ type: 'Film' }, 'watching')));
    });
});

describe('filtreleme, arama, sıralama, sayfalama', () => {
    const list = [
        { id: 1, title: 'Inception', type: 'Film', status: 'watched', rating: 9, tmdbRating: 8.4, releaseDate: '2010-07-15', director: 'Christopher Nolan', addedAt: '2025-01-02T00:00:00Z' },
        { id: 2, title: 'Şeker Portakalı', type: 'Film', status: 'planned', rating: 0, releaseDate: '', favorite: true, addedAt: '2025-01-03T00:00:00Z' },
        { id: 3, title: 'Dark', type: 'Dizi', status: 'watching', rating: 7, tmdbRating: 8.4, releaseDate: '2017-12-01', localTitle: 'Karanlık' },
        { id: 4, title: 'ırmak', type: 'Film', status: 'watched', rating: 9, releaseDate: '1999-01-01', addedAt: '2025-01-01T00:00:00Z' }
    ];
    test('durum, tip ve favori filtreleri', () => {
        assert.deepEqual(filterMovies(list, { status: 'watched' }).map(m => m.id), [1, 4]);
        assert.deepEqual(filterMovies(list, { filter: 'Dizi' }).map(m => m.id), [3]);
        assert.deepEqual(filterMovies(list, { filter: 'favorite' }).map(m => m.id), [2]);
        assert.deepEqual(filterMovies(list, { status: 'watched', filter: 'Dizi' }), []);
    });
    test('arama: Türkçe karakter/aksan ve büyük-küçük harf duyarsız; yönetmen ve Türkçe başlıkta da arar', () => {
        assert.deepEqual(filterMovies(list, { search: 'INCEPTION' }).map(m => m.id), [1]);
        assert.deepEqual(filterMovies(list, { search: 'seker' }).map(m => m.id), [2]);
        assert.deepEqual(filterMovies(list, { search: 'IRMAK' }).map(m => m.id), [4]);
        assert.deepEqual(filterMovies(list, { search: 'nolan' }).map(m => m.id), [1]);
        assert.deepEqual(filterMovies(list, { search: 'karanlık' }).map(m => m.id), [3]);
        assert.equal(filterMovies(list, { search: '   ' }).length, 4);
    });
    test('sıralamalar', () => {
        assert.deepEqual(sortMovies(list, 'title-asc').map(m => m.id), [3, 1, 4, 2]);
        assert.deepEqual(sortMovies(list, 'rating-desc').map(m => m.id), [1, 4, 3, 2], 'eşit puanda isme göre');
        assert.deepEqual(sortMovies(list, 'releaseDate-desc').map(m => m.id), [3, 1, 4, 2], 'tarihsiz en sonda');
        assert.deepEqual(sortMovies(list, 'added-desc').map(m => m.id), [2, 1, 4, 3], 'addedAt yoksa ID kullanılır (küçük ID → eski)');
        const legacy = { id: Date.parse('2025-01-05T00:00:00Z'), title: 'Eski kayıt' }; // eski kayıtlarda ID = Date.now()
        assert.equal(sortMovies([...list, legacy], 'added-desc')[0], legacy);
        assert.deepEqual(sortMovies(list, 'bilinmeyen').map(m => m.id), [3, 1, 4, 2]);
        assert.equal(list[0].id, 1, 'girdi değiştirilmemeli');
    });
    test('paginate sınırları düzeltir', () => {
        const items = Array.from({ length: 25 }, (_, i) => i);
        assert.deepEqual(paginate(items, 3, 12), { items: [24], page: 3, totalPages: 3 });
        assert.equal(paginate(items, 99, 12).page, 3);
        assert.equal(paginate(items, 0, 12).page, 1);
        assert.deepEqual(paginate([], 1, 12), { items: [], page: 1, totalPages: 1 });
    });
    test('pageButtons kısaltma', () => {
        assert.deepEqual(pageButtons(1, 3), [1, 2, 3]);
        assert.deepEqual(pageButtons(5, 10), [1, '…', 4, 5, 6, '…', 10]);
    });
    test('countByStatus', () => {
        assert.deepEqual(countByStatus(list), { all: 4, watched: 2, watching: 1, planned: 1 });
    });
    test('movieMatches katlanmış sorgu bekler', () => {
        assert.equal(movieMatches(list[0], foldText('İNCEP')), true);
    });
});

describe('istatistikler', () => {
    const movies = [
        { type: 'Film', status: 'watched', rating: 10, duration: 120, genre: ['Drama', 'Suç'], watchedDate: '2024-03-01' },
        { type: 'Film', status: 'watched', rating: 8.5, duration: 90, genre: ['Drama'], watchedDate: '2025-03-01' },
        { type: 'Film', status: 'planned', rating: 0, duration: 200, genre: ['Komedi'] },
        { ...dark({ season: 2, episode: 2 }), rating: 0, genre: 'Gizem' },
        { type: 'Dizi', status: 'watched', rating: 6, episodeRuntime: 30, seasons: [{ seasonNumber: 1, episodeCount: 10 }], genre: [] }
    ];
    test('türler (tek metin tür dahil)', () => assert.deepEqual(countGenres(movies), { Drama: 2, Suç: 1, Komedi: 1, Gizem: 1 }));
    test('puan kovaları: 10 → 9-10 aralığı', () => assert.deepEqual(ratingBuckets(movies), { 9: 1, 8: 1, 6: 1 }));
    test('yıllara göre', () => assert.deepEqual(watchedByYear(movies), { 2024: 1, 2025: 1 }));
    test('izleme süresi: planlananlar sayılmaz; dizide izlenen bölüm x süre', () => {
        // Filmler 120+90=210; Dark: 12 bölüm x 55 = 660; bitmiş dizi: 10 x 30 = 300 → 1170 dk
        assert.deepEqual(watchTime(movies), { minutes: 1170, hours: 20, episodes: 22, films: 2 });
    });
    test('computeStats özet', () => {
        const s = computeStats(movies);
        assert.equal(s.total, 5);
        assert.equal(s.films, 3);
        assert.equal(s.series, 2);
        assert.equal(s.avgRating.toFixed(2), '8.17');
        assert.equal(s.topGenre, 'Drama');
        assert.equal(s.topGenreCount, 2);
        assert.deepEqual(s.topRated.map(m => m.rating), [10, 8.5, 6]);
        assert.ok(!('Komedi' in s.genres), 'planlanan içeriğin türü sayılmaz');
    });
    test('boş koleksiyon', () => {
        const s = computeStats([]);
        assert.equal(s.avgRating, 0);
        assert.equal(s.topGenre, '-');
    });
});

describe('öneriler', () => {
    const coll = [
        { id: 1, title: 'A', tmdbId: 10, type: 'Film', status: 'watched', rating: 9 },
        { id: 2, title: 'B', tmdbId: 20, type: 'Dizi', mediaType: 'tv', status: 'watched', favorite: true, rating: 5 },
        { id: 3, title: 'C', tmdbId: 30, type: 'Film', status: 'planned', favorite: true },
        { id: 4, title: 'D', type: 'Film', status: 'watched', rating: 10 },
        { id: 5, title: 'E', tmdbId: 50, type: 'Film', status: 'watched', rating: 6 }
    ];
    test('pickSeeds: favoriler önce, sonra puan; planlanan ve TMDB\'siz hariç', () => {
        assert.deepEqual(pickSeeds(coll).map(m => m.id), [2, 1]);
    });
    test('aggregateRecommendations: tekrar edenler üstte, sahip olunanlar ve afişsizler hariç', () => {
        const out = aggregateRecommendations([
            { seed: coll[0], results: [{ id: 99, poster_path: '/a', vote_average: 6, media_type: 'movie' }, { id: 77, poster_path: '/b', vote_average: 9.9 }, { id: 30, poster_path: '/c' }, { id: 5, poster_path: null }] },
            { seed: coll[1], results: [{ id: 99, poster_path: '/a', vote_average: 6, media_type: 'movie' }, { id: 77, poster_path: '/x', vote_average: 9 }] }
        ], coll);
        assert.deepEqual(out.map(e => `${e.r.media_type}:${e.r.id}:${e.count}`), ['movie:99:2', 'movie:77:1', 'tv:77:1']);
        assert.deepEqual(out[0].because, ['A', 'B']);
    });
});

describe('TMDB arama sonuçları', () => {
    const raw = [
        { id: 1, media_type: 'movie', title: 'Inception: The Cobol Job', popularity: 99 },
        { id: 2, media_type: 'person', name: 'Inception' },
        { id: 3, media_type: 'movie', title: 'Başlangıç', original_title: 'Inception', popularity: 10, release_date: '2010-07-15' },
        { id: 4, media_type: 'tv', name: 'Inception Show', popularity: 50, first_air_date: '2011-01-01' },
        { id: 5, media_type: 'collection', name: 'x' }
    ];
    test('kişiler ve desteklenmeyen türler elenir; tam eşleşme (orijinal ad, Türkçe I) en üstte', () => {
        assert.deepEqual(rankSearchResults(raw, 'inception').map(r => r.id), [3, 1, 4]);
    });
    test('multi aramada yıl filtresi', () => {
        assert.deepEqual(rankSearchResults(raw, 'inception', { year: 2011 }).map(r => r.id), [4]);
    });
    test('tek türlü aramada media_type eklenir', () => {
        assert.deepEqual(rankSearchResults([{ id: 9, title: 'X' }], 'x', { mode: 'tv' })[0].media_type, 'tv');
    });
    test('pickTrailer: Türkçe > İngilizce > teaser; geçersiz anahtar reddedilir', () => {
        const v = [
            { site: 'YouTube', type: 'Teaser', iso_639_1: 'en', key: 't' },
            { site: 'YouTube', type: 'Trailer', iso_639_1: 'en', key: 'en1' },
            { site: 'YouTube', type: 'Trailer', iso_639_1: 'tr', key: 'tr1' },
            { site: 'Vimeo', type: 'Trailer', iso_639_1: 'tr', key: 'v' }
        ];
        assert.equal(pickTrailer(v).key, 'tr1');
        assert.equal(pickTrailer(v.slice(0, 2)).key, 'en1');
        assert.equal(pickTrailer(v.slice(0, 1)).key, 't');
        assert.equal(pickTrailer([{ site: 'YouTube', type: 'Trailer', key: '"><script>' }]), null);
        assert.equal(pickTrailer(undefined), null);
    });
});
