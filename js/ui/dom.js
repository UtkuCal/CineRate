// Küçük DOM yardımcıları
export const $ = id => document.getElementById(id);

export function show(id, visible) {
    const el = $(id);
    if (el) el.style.display = visible ? '' : 'none';
}
