// TMDB SÖZLEŞME TESTİ — gerçek TMDB API'sine istek atar.
// Uygulamanın kullandığı alanların hâlâ beklenen biçimde geldiğini doğrular; TMDB yanıt biçimini değiştirirse
// diğer testler (taklit veriyle çalıştıkları için) bunu fark etmez, bu test eder.
//
// Çalıştırma:  TMDB_API_KEY=anahtarın npm run test:contract
// Anahtar yoksa test atlanır. GitHub'da depo ayarlarına TMDB_API_KEY adlı bir "secret" eklenirse CI'da da çalışır.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseTmdbDetail } from '../../js/tmdb.js';
import { rankSearchResults } from '../../js/logic.js';

const KEY = process.env.TMDB_API_KEY;
const BASE = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';
const skip = KEY ? false : 'TMDB_API_KEY tanımlı değil';

async function tmdb(path, params = {}) {
    const url = new URL(BASE + path);
    url.searchParams.set('api_key', KEY);
    url.searchParams.set('language', 'tr-TR');
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url);
    assert.equal(res.status, 200, `${path} → HTTP ${res.status}`);
    return res.json();
}

const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

describe('TMDB sözleşmesi', { skip }, () => {
    test('arama: sonuç biçimi ve sıralama (Inception en üstte)', async () => {
        const data = await tmdb('/search/multi', { query: 'Inception' });
        assert.ok(Array.isArray(data.results) && data.results.length > 0);
        for (const r of data.results.slice(0, 5)) {
            assert.equal(typeof r.id, 'number');
            assert.ok(['movie', 'tv', 'person'].includes(r.media_type), `media_type: ${r.media_type}`);
        }
        const ranked = rankSearchResults(data.results, 'inception');
        assert.equal(ranked[0].id, 27205, 'tam eşleşme ilk sırada olmalı');
    });

    test('film detayı: uygulamanın kullandığı tüm alanlar', async () => {
        const d = await tmdb('/movie/27205', {
            append_to_response: 'credits,images,videos,watch/providers,recommendations',
            include_image_language: 'tr,en,null', include_video_language: 'tr,en'
        });
        assert.equal(typeof d.title, 'string');
        assert.equal(typeof d.original_title, 'string');
        assert.ok(isDate(d.release_date));
        assert.equal(typeof d.runtime, 'number');
        assert.equal(typeof d.vote_average, 'number');
        assert.ok(Array.isArray(d.genres) && d.genres.every(g => typeof g.id === 'number'));
        assert.ok(d.credits && Array.isArray(d.credits.crew) && Array.isArray(d.credits.cast));
        assert.ok(d.images && Array.isArray(d.images.posters));
        assert.ok(d.videos && Array.isArray(d.videos.results));
        assert.ok(d['watch/providers'] && typeof d['watch/providers'].results === 'object');
        assert.ok(d.recommendations && Array.isArray(d.recommendations.results));

        const info = parseTmdbDetail(d, 'Film');
        assert.equal(info.title, 'Inception');
        assert.ok(info.director.length > 0, 'yönetmen bulunmalı');
        assert.ok(info.duration > 100);
        assert.ok(info.genre.includes('Aksiyon') && info.genre.includes('Bilim Kurgu'), `türler: ${info.genre}`);
        assert.match(info.poster, /^https:\/\/image\.tmdb\.org\/t\/p\/w500\//);
    });

    test('dizi detayı: sezonlar, yaratıcılar, bölüm süresi', async () => {
        const d = await tmdb('/tv/1396', { append_to_response: 'credits,images' });
        assert.equal(typeof d.name, 'string');
        assert.ok(isDate(d.first_air_date));
        assert.equal(typeof d.number_of_seasons, 'number');
        assert.ok(Array.isArray(d.seasons) && d.seasons.every(s => typeof s.season_number === 'number' && typeof s.episode_count === 'number'));
        assert.ok(Array.isArray(d.created_by));

        const info = parseTmdbDetail(d, 'Dizi');
        assert.ok(info.seasons.length >= 5, 'Breaking Bad en az 5 sezon');
        assert.ok(info.seasons.every(s => s.seasonNumber > 0), 'özel bölümler (0. sezon) hariç');
        assert.ok(info.director.includes('Vince Gilligan'));
    });

    test('öneriler uç noktası', async () => {
        const d = await tmdb('/movie/27205/recommendations');
        assert.ok(Array.isArray(d.results));
    });
});
