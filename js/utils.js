// Genel amaçlı, DOM'a bağımlı olmayan yardımcı fonksiyonlar.

// Benzersiz (unique) ID oluşturucu: profilleri ve listeleri isim yerine ID ile takip etmek için
export function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Debounce: hızlı yazarken her tuşta çalışmayı engeller, kullanıcı duraksayınca bir kez çalışır
export function debounce(func, delay) {
    let timeoutId;
    return function (...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

// XSS koruması: kullanıcı verisini HTML'e basarken etiketleri etkisiz hale getirir
export function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Görsel URL'leri için güvenli kaçış: yalnızca http(s) ve base64 resim verisine izin verir.
// İçe aktarılan bozuk/kötü niyetli bir yedekteki "javascript:" ya da tırnak içeren değerler böylece etkisiz kalır.
export function safeUrl(url) {
    if (!url) return '';
    const s = String(url).trim();
    if (/^https?:\/\//i.test(s) || /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(s)) {
        return escapeHtml(s);
    }
    return '';
}

// TMDB resim adresinin boyutunu değiştirir (ör. .../t/p/w500/x.jpg → .../t/p/w342/x.jpg).
// TMDB dışındaki (kullanıcının elle girdiği) adreslere dokunmaz.
const TMDB_IMG = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.+)$/;
export function tmdbImage(url, size) {
    const m = TMDB_IMG.exec(String(url || ''));
    return m ? m[1] + size + m[3] : (url || '');
}

// <img> için src + srcset öznitelikleri: tarayıcı ekran yoğunluğuna göre en küçük yeterli boyutu seçer.
// TMDB dışı adreslerde yalnızca src döner.
export function posterAttrs(url, sizes, widths) {
    const safe = safeUrl(url);
    if (!safe) return '';
    if (!TMDB_IMG.test(String(url))) return `src="${safe}"`;
    const srcset = widths.map(w => `${safeUrl(tmdbImage(url, `w${w}`))} ${w}w`).join(', ');
    return `src="${safeUrl(tmdbImage(url, `w${widths[0]}`))}" srcset="${srcset}" sizes="${sizes}"`;
}

export function safeGenreText(genre) {
    const arr = Array.isArray(genre) ? genre : (genre ? [genre] : []);
    return arr.map(escapeHtml).join(', ');
}

// Arama/karşılaştırma için metni sadeleştirir: Türkçe büyük/küçük harf farkı (I/ı/İ/i) ve
// aksanlar yok sayılır. Böylece "inception" → "Inception", "sogan" → "Soğan" eşleşir.
export function foldText(text) {
    return String(text || '')
        .toLocaleLowerCase('tr-TR')
        .replace(/ı/g, 'i')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '');
}

// Kendi bilgisayarında/yerel ağda mı çalışıyor? (config.js yalnızca burada aranır; GitHub Pages'te istenmez)
export function isLocalHost(hostname) {
    const h = String(hostname || '').toLowerCase();
    return h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '[::1]'
        || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
}

export function getYear(dateStr) {
    if (!dateStr) return '';
    const y = new Date(dateStr).getFullYear();
    return isNaN(y) ? '' : y;
}

// Yerel saate göre bugünün tarihi (YYYY-MM-DD)
export function todayISO(now = new Date()) {
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function formatDateTR(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return isNaN(d) ? '-' : d.toLocaleDateString('tr-TR');
}

// Profil fotoğraflarını Canvas ile küçültüp sıkıştırır (veritabanı şişmesin diye)
export function resizeAndCompressImage(file, maxWidth, maxHeight, quality) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = event => {
            const img = new Image();
            img.onerror = () => reject(new Error('Görsel okunamadı'));
            img.onload = () => {
                let { width, height } = img;
                // En-boy oranını koruyarak yeniden boyutlandırma
                if (width > height) {
                    if (width > maxWidth) { height = Math.round((height * maxWidth) / width); width = maxWidth; }
                } else if (height > maxHeight) {
                    width = Math.round((width * maxHeight) / height); height = maxHeight;
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
                resolve(canvas.toDataURL(mimeType, mimeType === 'image/png' ? 1 : quality));
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}
