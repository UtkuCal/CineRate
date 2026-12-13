// CineRate Service Worker
// Uygulamanın internet yokken de açılmasını sağlar.
//
// Strateji:
//  - Uygulama dosyaları (HTML/CSS/JS/simgeler): ÖNCE AĞ, olmazsa önbellek.
//    İnternet varken her zaman en güncel sürüm gelir; yokken son kaydedilen sürüm açılır.
//  - TMDB afişleri: ÖNCE ÖNBELLEK. Bir kez görülen afiş çevrimdışıyken de görünür (en fazla ~400 resim).
//  - Google Fonts: önbellekten hemen ver, arkada güncelle.
//  - TMDB API (arama, detaylar): HİÇ önbelleğe alınmaz, her zaman ağdan gelir.
//
// Uygulama dosyası eklenince/silinince APP_FILES listesini güncelle.
// VERSION elle yazılmaz: dosyalar değişince `npm run sw:version` çalıştır (içerik özetinden üretilir).
// Birim testleri, js/ altındaki her dosyanın listede olduğunu ve VERSION'ın güncel olduğunu kontrol eder.

const VERSION = 'h53a3e03e88';
const APP_CACHE = `cinerate-app-${VERSION}`;
const IMAGE_CACHE = 'cinerate-images';
const FONT_CACHE = 'cinerate-fonts';
const MAX_IMAGES = 400;

const APP_FILES = [
    './',
    'index.html',
    'styles.css',
    'manifest.webmanifest',
    'icons/icon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png',
    'js/main.js',
    'js/constants.js',
    'js/utils.js',
    'js/logic.js',
    'js/tmdb.js',
    'js/db.js',
    'js/store.js',
    'js/state.js',
    'js/events.js',
    'js/ui/dom.js',
    'js/ui/notify.js',
    'js/ui/modal.js',
    'js/ui/router.js',
    'js/ui/templates.js',
    'js/ui/collection.js',
    'js/ui/form.js',
    'js/ui/movies.js',
    'js/ui/detail.js',
    'js/ui/lists.js',
    'js/ui/discover.js',
    'js/ui/stats.js',
    'js/ui/profiles.js',
    'js/ui/settings.js',
    'js/pwa.js',
    'js/sync.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(APP_CACHE)
            .then(cache => cache.addAll(APP_FILES))
            .then(() => self.skipWaiting()) // yeni sürüm beklemeden devreye girsin
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys
                .filter(k => k.startsWith('cinerate-app-') && k !== APP_CACHE) // eski sürüm önbelleklerini sil
                .map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);

    if (url.hostname === 'api.themoviedb.org') return;                 // API: tarayıcı normal şekilde halletsin
    if (url.hostname === 'image.tmdb.org') { event.respondWith(imageCacheFirst(request)); return; }
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(staleWhileRevalidate(request, FONT_CACHE));
        return;
    }
    if (url.origin === self.location.origin) event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
    const cache = await caches.open(APP_CACHE);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
    } catch {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Çevrimdışıyken herhangi bir sayfa isteğine ana sayfayı ver
        if (request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
        return Response.error();
    }
}

async function imageCacheFirst(request) {
    const cache = await caches.open(IMAGE_CACHE);
    const cached = await cache.match(request.url);
    if (cached) return cached;
    let response;
    try {
        // CORS ile iste: "opak" yanıtlar tarayıcı kotasında çok yer kaplar, CORS yanıtı gerçek boyutuyla saklanır
        response = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    } catch {
        try {
            response = await fetch(request); // sunucu CORS'a izin vermiyorsa normal (opak) istek
        } catch {
            return Response.error();
        }
    }
    if (response.ok || response.type === 'opaque') {
        await cache.put(request.url, response.clone());
        trimCache(cache, MAX_IMAGES);
    }
    return response;
}

async function staleWhileRevalidate(request, cacheName) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    const network = fetch(request)
        .then(response => { if (response.ok || response.type === 'opaque') cache.put(request, response.clone()); return response; })
        .catch(() => cached || Response.error());
    return cached || network;
}

// Önbellek sınırı aşılınca en eski kayıtları sil
async function trimCache(cache, max) {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
