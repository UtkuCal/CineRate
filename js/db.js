// IndexedDB katmanı. LocalStorage'ın ~5MB sınırı (özellikle base64 avatarlar) yüzünden veriler burada tutulur.
// Eski sürümde her okuma/yazma için veritabanı yeniden açılıyordu; artık tek bağlantı önbelleğe alınır.

const DB_NAME = 'CineRateDB';
const DB_VERSION = 1;
const STORE = 'data';

let dbPromise = null;

function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => { dbPromise = null; reject(request.error); };
        request.onsuccess = () => {
            const db = request.result;
            // Başka bir sekme veritabanını yükseltirse bağlantıyı bırak ve bir sonraki çağrıda yeniden aç
            db.onversionchange = () => { db.close(); dbPromise = null; };
            resolve(db);
        };
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
    });
    return dbPromise;
}

async function run(mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let result;
        Promise.resolve(fn(store, r => { result = r; })).catch(reject);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

export function dbGet(key) {
    return run('readonly', (store, done) => {
        const req = store.get(key);
        req.onsuccess = () => done(req.result);
    });
}

export function dbSet(key, value) {
    return run('readwrite', store => { store.put(value, key); });
}

export function dbDelete(key) {
    return run('readwrite', store => { store.delete(key); });
}

// Tüm kayıtları { anahtar: değer } olarak döndürür (yedekleme için)
export function dbGetAll() {
    return run('readonly', (store, done) => {
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        valsReq.onsuccess = () => done(Object.fromEntries(keysReq.result.map((k, i) => [k, valsReq.result[i]])));
    });
}

// Tüm veriyi tek işlemde (transaction) siler ve verilenlerle değiştirir: yarıda kalırsa hiçbir şey değişmez
export function dbReplaceAll(entries) {
    return run('readwrite', store => {
        store.clear();
        for (const [key, value] of Object.entries(entries)) store.put(value, key);
    });
}
