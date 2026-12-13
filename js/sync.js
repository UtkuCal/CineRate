// Sekmeler arası senkron.
// Her sekme koleksiyonu bellekte tutup kaydederken tamamını yazdığı için, iki sekme açıkken
// biri diğerinin eklediğini silebiliyordu. Artık her kayıttan sonra diğer sekmelere haber verilir;
// onlar da veriyi veritabanından yeniden yükler.

const CHANNEL = 'cinerate-sync';
let channel = null;

// Kanal ilk ihtiyaçta açılır (modül yüklenir yüklenmez açılsaydı Node'daki testler kapanmazdı)
function getChannel() {
    if (!channel && typeof BroadcastChannel !== 'undefined') channel = new BroadcastChannel(CHANNEL);
    return channel;
}

/** @param {'data'|'profiles'|'reload'} kind  @param {string} [profileId] */
export function notifyOtherTabs(kind, profileId) {
    getChannel()?.postMessage({ kind, profileId });
}

export function onOtherTabChange(handler) {
    getChannel()?.addEventListener('message', e => handler(e.data || {}));
}
