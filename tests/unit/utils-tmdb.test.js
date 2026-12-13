import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, safeUrl, safeGenreText, foldText, getYear, todayISO, debounce, generateId, tmdbImage, posterAttrs, isLocalHost } from '../../js/utils.js';
import { parseTmdbDetail, tmdbErrorMessage } from '../../js/tmdb.js';
import { validateBackup } from '../../js/ui/settings.js';

describe('güvenlik yardımcıları', () => {
    test('escapeHtml tüm özel karakterleri kaçırır; null/undefined boş döner', () => {
        assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#039;b&#039;)&quot;&gt;&amp;');
        assert.equal(escapeHtml(null), '');
        assert.equal(escapeHtml(undefined), '');
        assert.equal(escapeHtml(0), '0');
    });
    test('safeUrl yalnızca http(s) ve base64 resme izin verir', () => {
        assert.equal(safeUrl('https://image.tmdb.org/a.jpg'), 'https://image.tmdb.org/a.jpg');
        assert.equal(safeUrl('https://x.com/a.jpg?a=1&b="2"'), 'https://x.com/a.jpg?a=1&amp;b=&quot;2&quot;');
        assert.equal(safeUrl('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
        for (const bad of ['javascript:alert(1)', '" onerror="alert(1)', 'data:text/html;base64,PHNjcmlwdD4=', '//evil.com/x.js', '', null]) {
            assert.equal(safeUrl(bad), '', String(bad));
        }
    });
    test('safeGenreText', () => {
        assert.equal(safeGenreText(['<b>x</b>', 'Drama']), '&lt;b&gt;x&lt;/b&gt;, Drama');
        assert.equal(safeGenreText('Suç'), 'Suç');
        assert.equal(safeGenreText(undefined), '');
    });
});

describe('metin ve tarih yardımcıları', () => {
    test('foldText Türkçe I/ı/İ/i ve aksanları eşitler', () => {
        assert.equal(foldText('Inception'), foldText('inception'));
        assert.equal(foldText('İSTANBUL'), 'istanbul');
        assert.equal(foldText('ışık'), 'isik');
        assert.equal(foldText('Şeker Çağı Ögün'), 'seker cagi ogun');
        assert.equal(foldText(null), '');
    });
    test('getYear', () => {
        assert.equal(getYear('2010-07-15'), 2010);
        assert.equal(getYear(''), '');
        assert.equal(getYear('saçma'), '');
    });
    test('todayISO yerel tarihi verir', () => {
        assert.match(todayISO(), /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(todayISO(new Date(2026, 0, 2, 0, 30)), '2026-01-02');
    });
    test('generateId benzersiz', () => {
        const ids = new Set(Array.from({ length: 500 }, generateId));
        assert.equal(ids.size, 500);
    });
    test('debounce yalnızca son çağrıyı çalıştırır', async () => {
        const calls = [];
        const fn = debounce(x => calls.push(x), 20);
        fn(1); fn(2); fn(3);
        await new Promise(r => setTimeout(r, 50));
        assert.deepEqual(calls, [3]);
    });
});

describe('parseTmdbDetail', () => {
    test('film: yönetmen, süre, tür ID eşlemesi, Türkçe afiş', () => {
        const info = parseTmdbDetail({
            id: 27205, title: 'Başlangıç', original_title: 'Inception', release_date: '2010-07-15', vote_average: 8.369,
            runtime: 148, poster_path: '/a.jpg', overview: 'Özet', images: { posters: [{ file_path: '/tr.jpg' }] },
            genres: [{ id: 28 }, { id: 878 }, { id: 99999 }], credits: { crew: [{ job: 'Writer', name: 'X' }, { job: 'Director', name: 'Nolan' }] }
        }, 'Film');
        assert.equal(info.title, 'Inception');
        assert.equal(info.localTitle, 'Başlangıç');
        assert.equal(info.tmdbRating, 8.4);
        assert.equal(info.poster, 'https://image.tmdb.org/t/p/w500/tr.jpg');
        assert.equal(info.director, 'Nolan');
        assert.equal(info.duration, 148);
        assert.equal(info.seasonCount, null);
        assert.deepEqual(info.genre, ['Aksiyon', 'Bilim Kurgu']);
        assert.equal(info.mediaType, 'movie');
        assert.equal(info.seasons, null);
    });
    test('dizi: yaratıcılar, birleşik türler, özel bölümler hariç sezonlar, bölüm süresi yedeği', () => {
        const info = parseTmdbDetail({
            id: 1, name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01', number_of_seasons: 2,
            created_by: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], genres: [{ id: 10765 }, { id: 10759 }, { id: 18 }],
            seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 0 }],
            episode_run_time: [], last_episode_to_air: { runtime: 52 }
        }, 'Dizi');
        assert.equal(info.director, 'A, B');
        assert.deepEqual(info.genre, ['Aksiyon', 'Drama', 'Bilim Kurgu', 'Fantastik', 'Macera']);
        assert.deepEqual(info.seasons, [{ seasonNumber: 1, episodeCount: 10 }]);
        assert.equal(info.episodeRuntime, 52);
        assert.equal(info.duration, null);
        assert.equal(info.mediaType, 'tv');
        assert.equal(info.poster, '');
        assert.equal(info.tmdbRating, null);
    });
    test('hata mesajları', () => {
        assert.equal(tmdbErrorMessage(new Error('NO_KEY'))[0], 'API anahtarı yok');
        assert.equal(tmdbErrorMessage(new Error('BAD_KEY'))[0], 'Geçersiz anahtar');
        assert.equal(tmdbErrorMessage(new Error('NETWORK'))[0], 'Hata');
        assert.equal(tmdbErrorMessage(undefined)[0], 'Hata');
    });
});

describe('yedek doğrulama', () => {
    test('geçerli yedek', () => {
        assert.equal(validateBackup({ profiles: [{ id: 'a', name: 'A' }], movies_a: [] }), true);
        assert.equal(validateBackup({ profiles: [{ id: 'a', name: 'A' }] }), true);
    });
    test('geçersiz yedekler', () => {
        for (const bad of [null, [], {}, { profiles: [] }, { profiles: 'x' }, { profiles: [{ name: 'A' }] }, { profiles: [{ id: 'a', name: 'A' }], movies_a: 'x' }]) {
            assert.equal(validateBackup(bad), false, JSON.stringify(bad));
        }
    });
});

describe('afiş boyutları', () => {
    test('tmdbImage yalnızca TMDB adresinin boyutunu değiştirir', () => {
        assert.equal(tmdbImage('https://image.tmdb.org/t/p/w500/a.jpg', 'w342'), 'https://image.tmdb.org/t/p/w342/a.jpg');
        assert.equal(tmdbImage('https://image.tmdb.org/t/p/original/a.jpg', 'w92'), 'https://image.tmdb.org/t/p/w92/a.jpg');
        assert.equal(tmdbImage('https://ornek.com/w500/a.jpg', 'w342'), 'https://ornek.com/w500/a.jpg');
        assert.equal(tmdbImage('', 'w342'), '');
    });
    test('posterAttrs: TMDB için srcset, diğerleri için yalnızca src; güvensiz adres boş', () => {
        assert.equal(posterAttrs('https://image.tmdb.org/t/p/w500/a.jpg', '300px', [342, 500]),
            'src="https://image.tmdb.org/t/p/w342/a.jpg" srcset="https://image.tmdb.org/t/p/w342/a.jpg 342w, https://image.tmdb.org/t/p/w500/a.jpg 500w" sizes="300px"');
        assert.equal(posterAttrs('https://ornek.com/a.jpg', '300px', [342]), 'src="https://ornek.com/a.jpg"');
        assert.equal(posterAttrs('javascript:alert(1)', '300px', [342]), '');
    });
});

describe('isLocalHost', () => {
    test('yerel adresler', () => {
        for (const h of ['localhost', '127.0.0.1', '[::1]', '::1', 'cinerate.localhost', '192.168.1.20']) assert.equal(isLocalHost(h), true, h);
        for (const h of ['utkucal.github.io', 'example.com', '']) assert.equal(isLocalHost(h), false, h);
    });
});
