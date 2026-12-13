// Veri kalıcılığı: profilleri, koleksiyonu ve listeleri IndexedDB'den yükler/kaydeder.
import { STORAGE } from './constants.js';
import { dbGet, dbSet, dbDelete } from './db.js';
import { state } from './state.js';
import { generateId } from './utils.js';
import { normalizeMovies, migrateLists } from './logic.js';
import { notifyOtherTabs } from './sync.js';

// Uygulama açılışında profilleri yükler; eski sürümlerden kalan yapıları taşır
export async function loadProfiles() {
    let profiles = await dbGet('profiles');

    // 1) Çok eski sürüm: profiller localStorage'da isim dizisi olarak tutuluyordu
    if (!profiles) {
        let legacy = [];
        try { legacy = JSON.parse(localStorage.getItem(STORAGE.PROFILES) || '[]'); } catch { legacy = []; }
        if (!legacy.length || typeof legacy[0] === 'string') {
            legacy = legacy.map(name => ({ id: generateId(), name, avatar: '' }));
        }
        profiles = legacy.length ? legacy : [{ id: generateId(), name: 'Ana Profil', avatar: '' }];
    }

    // 2) ID migrasyonu: veriler "movies_<isim>" anahtarlarındaysa "movies_<id>"ye taşı
    if (profiles.length && !profiles[0].id) {
        const activeName = localStorage.getItem(STORAGE.ACTIVE_PROFILE);
        const migrated = [];
        for (const p of profiles) {
            const newId = generateId();
            migrated.push({ id: newId, name: p.name, avatar: p.avatar || '' });
            for (const prefix of ['movies_', 'lists_']) {
                const old = await dbGet(prefix + p.name);
                if (old) { await dbSet(prefix + newId, old); await dbDelete(prefix + p.name); }
            }
            if (p.name === activeName) localStorage.setItem(STORAGE.ACTIVE_PROFILE, newId);
        }
        profiles = migrated;
    }

    await dbSet('profiles', profiles);
    state.profiles = profiles;

    // Aktif profili ayarla, yoksa ilk profili aktif yap
    let active = localStorage.getItem(STORAGE.ACTIVE_PROFILE);
    if (!active || !profiles.some(p => p.id === active)) {
        active = profiles[0].id;
        localStorage.setItem(STORAGE.ACTIVE_PROFILE, active);
    }
    state.activeProfileId = active;
}

export async function saveProfiles() {
    await dbSet('profiles', state.profiles);
    notifyOtherTabs('profiles');
}

// Diğer sekmede profil listesi değişince yeniden oku
export async function reloadProfiles() {
    state.profiles = (await dbGet('profiles')) || state.profiles;
}

// Aktif profilin koleksiyonunu ve listelerini yükler (gerekirse eski biçimden taşır)
export async function loadProfileData() {
    const pid = state.activeProfileId;
    const rawMovies = (await dbGet(`movies_${pid}`)) || [];
    const before = JSON.stringify(rawMovies);
    const idMap = new Map(); // temizlik sırasında değişen ID'ler (eski → yeni)
    state.movies = normalizeMovies(rawMovies, Date.now(), idMap);
    const sanitized = JSON.stringify(state.movies) !== before;

    // Listelerdeki ID'leri de yeni ID'lere eşle
    let rawLists = (await dbGet(`lists_${pid}`)) || [];
    if (idMap.size && Array.isArray(rawLists)) {
        rawLists = rawLists.map(l => (l && Array.isArray(l.items)
            ? { ...l, items: l.items.map(item => (item !== null && typeof item !== 'object' && idMap.has(String(item)) ? idMap.get(String(item)) : item)) }
            : l));
    }
    const result = migrateLists(rawLists, state.movies, { makeListId: generateId });
    // Eski listelerden koleksiyona geri eklenen kopyalar da aynı temizlikten geçsin
    state.movies = result.moviesChanged ? normalizeMovies(result.movies) : result.movies;
    state.lists = result.lists;
    if (sanitized || idMap.size || result.moviesChanged) await dbSet(`movies_${pid}`, state.movies);
    if (idMap.size || result.listsChanged) await dbSet(`lists_${pid}`, state.lists);
}

export async function saveMovies() {
    await dbSet(`movies_${state.activeProfileId}`, state.movies);
    notifyOtherTabs('data', state.activeProfileId);
}

export async function saveLists() {
    await dbSet(`lists_${state.activeProfileId}`, state.lists);
    notifyOtherTabs('data', state.activeProfileId);
}

export async function deleteProfileData(profileId) {
    await dbDelete(`movies_${profileId}`);
    await dbDelete(`lists_${profileId}`);
}
