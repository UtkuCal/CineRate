// Uygulama genelinde kullanılan sabitler. Sihirli kelimeleri (magic strings) tek yerden yönetmek için.

export const STORAGE = {
    PROFILES: 'cinerate-profiles',            // (eski sürüm) profil listesi localStorage'da tutuluyordu
    ACTIVE_PROFILE: 'cinerate-active-profile',
    THEME: 'cinerate-theme',
    CURRENT_PAGE: 'cinerate-current-page',
    SORT_BY: 'cinerate-sort-by',
    TMDB_KEY: 'cinerate-tmdb-key'
};

// Yedekten geri yüklenmesine izin verilen ayar anahtarları (API anahtarı bilerek hariç)
export const RESTORABLE_SETTINGS = [STORAGE.ACTIVE_PROFILE, STORAGE.THEME, STORAGE.SORT_BY];

export const API = {
    BASE_URL: 'https://api.themoviedb.org/3',
    IMAGE_BASE_URL: 'https://image.tmdb.org/t/p/w500',
    IMAGE_SMALL_URL: 'https://image.tmdb.org/t/p/w185',
    LOGO_URL: 'https://image.tmdb.org/t/p/w92'
};

export const ITEMS_PER_PAGE = 12;

export const ALL_GENRES = ['Aksiyon', 'Komedi', 'Drama', 'Bilim Kurgu', 'Animasyon', 'Fantastik', 'Korku', 'Romantik', 'Belgesel', 'Macera', 'Gerilim', 'Suç', 'Gizem', 'Aile', 'Tarih', 'Biyografi', 'Müzik', 'Savaş', 'Western'];

// TMDB tür ID'lerini bizim etiketlerimize eşleyen tablo.
// İsim karşılaştırması ("Bilim-Kurgu" vs "Bilim Kurgu", "Aksiyon & Macera" gibi) bazı türleri kaçırdığı için ID kullanıyoruz.
export const TMDB_GENRE_MAP = {
    28: ['Aksiyon'], 12: ['Macera'], 16: ['Animasyon'], 35: ['Komedi'], 80: ['Suç'],
    99: ['Belgesel'], 18: ['Drama'], 10751: ['Aile'], 14: ['Fantastik'], 36: ['Tarih'],
    27: ['Korku'], 10402: ['Müzik'], 9648: ['Gizem'], 10749: ['Romantik'], 878: ['Bilim Kurgu'],
    53: ['Gerilim'], 10752: ['Savaş'], 37: ['Western'],
    // Dizilere özel türler
    10759: ['Aksiyon', 'Macera'], 10762: ['Aile'], 10765: ['Bilim Kurgu', 'Fantastik'],
    10766: ['Drama'], 10768: ['Savaş']
};

export const STATUS_LABELS = { watched: 'İzledim', watching: 'İzliyorum', planned: 'İzleyeceğim' };

export const SORT_OPTIONS = ['title-asc', 'rating-desc', 'tmdbRating-desc', 'releaseDate-desc', 'added-desc'];
