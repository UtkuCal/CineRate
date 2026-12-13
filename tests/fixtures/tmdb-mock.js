// TMDB API'sinin test için sahte (mock) karşılığı.
// Gerçek API'ye gitmeden, gerçekçi yanıtlarla uygulamanın tüm akışlarını test etmeyi sağlar.

export const MOVIES = {
    27205: { title: 'Başlangıç', original_title: 'Inception', release_date: '2010-07-15', runtime: 148, vote_average: 8.4, genres: [28, 878, 12], director: 'Christopher Nolan', overview: 'Rüyaların içine sızan bir hırsız son bir iş kabul eder.', popularity: 90 },
    157336: { title: 'Yıldızlararası', original_title: 'Interstellar', release_date: '2014-11-05', runtime: 169, vote_average: 8.4, genres: [12, 18, 878], director: 'Christopher Nolan', overview: '', popularity: 85 },
    155: { title: 'Kara Şövalye', original_title: 'The Dark Knight', release_date: '2008-07-16', runtime: 152, vote_average: 8.5, genres: [18, 28, 80, 53], director: 'Christopher Nolan', overview: "Batman, Joker'e karşı.", popularity: 80 },
    64690: { title: 'Inception: The Cobol Job', original_title: 'Inception: The Cobol Job', release_date: '2010-12-07', runtime: 15, vote_average: 7.0, genres: [16, 28], director: 'Jon Doe', overview: '', popularity: 5 },
    680: { title: 'Ucuz Roman', original_title: 'Pulp Fiction', release_date: '1994-09-10', runtime: 154, vote_average: 8.5, genres: [53, 80], director: 'Quentin Tarantino', overview: 'Suç dünyasından iç içe geçen hikâyeler.', popularity: 70 },
    13: { title: 'Forrest Gump', original_title: 'Forrest Gump', release_date: '1994-06-23', runtime: 142, vote_average: 8.5, genres: [35, 18, 10749], director: 'Robert Zemeckis', overview: 'Hayat bir kutu çikolata gibidir.', popularity: 60 }
};

export const TV = {
    1396: { name: 'Breaking Bad', original_name: 'Breaking Bad', first_air_date: '2008-01-20', vote_average: 8.9, genres: [18, 80], creators: ['Vince Gilligan'], seasons: [7, 13, 13, 13, 16], runtime: 47, popularity: 200 },
    70523: { name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01', vote_average: 8.4, genres: [80, 18, 10765, 9648], creators: ['Baran bo Odar', 'Jantje Friese'], seasons: [2, 2], runtime: 55, popularity: 60 }
};

// Her içerik için öneri listesi (Keşfet ve detay penceresi bunları kullanır)
const RECOMMENDATIONS = {
    'movie:27205': [['movie', 157336], ['movie', 155], ['movie', 680]],
    'movie:157336': [['movie', 27205], ['movie', 13]],
    'movie:155': [['movie', 680], ['movie', 27205]],
    'movie:680': [['movie', 155], ['movie', 13]],
    'movie:13': [['movie', 680]],
    'tv:1396': [['tv', 70523], ['movie', 680]],
    'tv:70523': [['tv', 1396]]
};

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function movieResult(id) {
    const m = MOVIES[id];
    return { id, media_type: 'movie', title: m.title, original_title: m.original_title, release_date: m.release_date, vote_average: m.vote_average, popularity: m.popularity, poster_path: `/m${id}.jpg` };
}
function tvResult(id) {
    const t = TV[id];
    return { id, media_type: 'tv', name: t.name, original_name: t.original_name, first_air_date: t.first_air_date, vote_average: t.vote_average, popularity: t.popularity, poster_path: `/t${id}.jpg` };
}
function recs(key) {
    return (RECOMMENDATIONS[key] || []).map(([type, id]) => (type === 'movie' ? movieResult(id) : tvResult(id)));
}

function movieDetail(id, lang) {
    const m = MOVIES[id];
    return {
        id, title: m.title, original_title: m.original_title, release_date: m.release_date, runtime: m.runtime,
        vote_average: m.vote_average, poster_path: `/m${id}.jpg`,
        overview: lang === 'en-US' ? 'English fallback overview.' : m.overview,
        genres: m.genres.map(g => ({ id: g, name: 'x' })),
        credits: {
            crew: [{ job: 'Director', name: m.director }],
            cast: Array.from({ length: 12 }, (_, k) => ({ name: `Oyuncu ${k}`, character: `Rol ${k}`, profile_path: k % 3 ? `/c${k}.jpg` : null }))
        },
        images: { posters: [] },
        videos: { results: [{ site: 'YouTube', type: 'Trailer', iso_639_1: 'en', key: 'YoHD9XEInc0', name: 'Fragman' }] },
        'watch/providers': { results: { TR: { link: 'https://www.themoviedb.org/movie/x/watch', flatrate: [{ provider_name: 'Netflix', logo_path: '/n.jpg' }], rent: [{ provider_name: 'Apple TV', logo_path: '/a.jpg' }] } } },
        recommendations: { results: recs(`movie:${id}`) }
    };
}
function tvDetail(id) {
    const t = TV[id];
    return {
        id, name: t.name, original_name: t.original_name, first_air_date: t.first_air_date, vote_average: t.vote_average,
        poster_path: `/t${id}.jpg`, number_of_seasons: t.seasons.length, episode_run_time: [t.runtime],
        overview: 'Dizi özeti.', genres: t.genres.map(g => ({ id: g, name: 'x' })),
        created_by: t.creators.map(name => ({ name })),
        seasons: [{ season_number: 0, episode_count: 3 }, ...t.seasons.map((n, k) => ({ season_number: k + 1, episode_count: n }))],
        credits: { cast: [{ name: 'Bryan Cranston', character: 'Walter White', profile_path: '/b.jpg' }] },
        images: { posters: [] }, videos: { results: [] },
        'watch/providers': { results: { TR: { flatrate: [{ provider_name: 'Netflix', logo_path: '/n.jpg' }] } } },
        recommendations: { results: recs(`tv:${id}`) }
    };
}

export function tmdbResponse(urlString) {
    const url = new URL(urlString);
    const path = url.pathname.replace(/^\/3/, '');
    const q = url.searchParams;
    if (!q.get('api_key')) return { status: 401, body: { status_message: 'Invalid API key' } };
    if (q.get('api_key') === 'bad-key') return { status: 401, body: { status_message: 'Invalid API key' } };

    let m;
    if ((m = path.match(/^\/search\/(multi|movie|tv)$/))) {
        const kind = m[1];
        const query = (q.get('query') || '').toLowerCase();
        let results = [];
        if (kind !== 'tv') results.push(...Object.keys(MOVIES).map(Number).filter(id => `${MOVIES[id].title} ${MOVIES[id].original_title}`.toLowerCase().includes(query)).map(movieResult));
        if (kind !== 'movie') results.push(...Object.keys(TV).map(Number).filter(id => TV[id].name.toLowerCase().includes(query)).map(tvResult));
        if (kind === 'multi') results.push({ id: 1, media_type: 'person', name: query });
        const year = q.get('primary_release_year') || q.get('first_air_date_year');
        if (year) results = results.filter(r => (r.release_date || r.first_air_date || '').startsWith(year));
        if (kind !== 'multi') results = results.map(r => { const { media_type, ...rest } = r; return rest; });
        return { status: 200, body: { results } };
    }
    if ((m = path.match(/^\/(movie|tv)\/(\d+)\/recommendations$/))) {
        return { status: 200, body: { results: recs(`${m[1]}:${m[2]}`) } };
    }
    if ((m = path.match(/^\/movie\/(\d+)$/)) && MOVIES[m[1]]) return { status: 200, body: movieDetail(Number(m[1]), q.get('language')) };
    if ((m = path.match(/^\/tv\/(\d+)$/)) && TV[m[1]]) return { status: 200, body: tvDetail(Number(m[1])) };
    return { status: 404, body: { status_message: 'Not found' } };
}

// Playwright sayfasına TMDB, resim, YouTube ve font isteklerini taklit eden yönlendirmeleri ekler
export async function installTmdbMock(page) {
    await page.route('https://api.themoviedb.org/**', route => {
        const { status, body } = tmdbResponse(route.request().url());
        route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await page.route('https://image.tmdb.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await page.route(/https:\/\/(www\.)?youtube(-nocookie)?\.com\/.*/, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>video</body></html>' }));
    await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
}
