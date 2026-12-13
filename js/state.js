// Uygulamanın anlık durumu. Eskiden window.* global değişkenleriydi; artık tek bir modülde.
export const state = {
    profiles: [],
    activeProfileId: null,
    movies: [],          // aktif profilin koleksiyonu
    lists: [],           // aktif profilin listeleri (yalnızca film ID'leri tutar)

    currentPage: 'collection',
    currentFilter: 'all',      // all | Film | Dizi | favorite
    currentStatus: 'all',      // all | watched | watching | planned
    searchTerm: '',
    currentSort: 'title-asc',
    collectionPage: 1,

    editingId: null,           // düzenlenen içeriğin ID'si (null = yeni ekleme)
    pendingTmdb: null,         // formda "Bul" ile seçilen yapımın TMDB verileri
    selectedGenres: [],
    pickerResults: [],

    detailMovieId: null,       // açık detay penceresindeki içerik
    selectedMovieId: null,     // listeye eklenecek içerik
    editingProfileId: null
};

export function findMovie(id) {
    return state.movies.find(m => m.id == id) || null;
}

export function findList(id) {
    return state.lists.find(l => l.id == id) || null;
}
