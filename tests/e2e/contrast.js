// WCAG kontrast denetimi. axe, arka planı renk geçişli (gradient) öğelerde kontrastı hesaplayamayıp
// "belirsiz" diye geçiyor; bu yardımcı her görünür yazının rengini, arkasındaki gerçek arka plan rengiyle karşılaştırır.
export async function contrastProblems(page, rootSelector) {
    return page.evaluate(root => {
        const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
        const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
        // Öğenin arkasındaki rengi bul: yukarı doğru yarı saydam katmanları üst üste birleştir
        const bgOf = el => {
            const layers = [];
            for (let n = el; n; n = n.parentElement) {
                const c = parse(getComputedStyle(n).backgroundColor);
                if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
            }
            let color = { r: 255, g: 255, b: 255, a: 1 };
            for (let i = layers.length - 1; i >= 0; i--) color = blend(layers[i], color);
            return color;
        };
        const out = [];
        document.querySelectorAll(`${root} *`).forEach(el => {
            if (el.closest('.movie-poster-wrapper, .reco-poster, .trailer-wrap, svg, .hidden, [aria-hidden="true"]')) return;
            const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
            if (!hasText) return;
            const r = el.getBoundingClientRect(); const st = getComputedStyle(el);
            if (!r.width || !r.height || st.visibility === 'hidden' || Number(st.opacity) === 0) return;
            if (el.disabled || el.closest('[disabled]')) return;       // devre dışı öğeler kontrast kuralından muaftır
            const fg = parse(st.color); if (!fg) return;
            if (st.webkitTextFillColor && st.webkitTextFillColor.includes('rgba(0, 0, 0, 0)')) return; // renk geçişli yazı (logo)
            const bg = bgOf(el);
            const fgSolid = blend(fg, bg);
            const L1 = lum(fgSolid), L2 = lum(bg);
            const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
            const size = parseFloat(st.fontSize); const bold = Number(st.fontWeight) >= 700;
            const large = size >= 24 || (bold && size >= 18.66);
            const need = large ? 3 : 4.5;
            if (ratio < need) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${el.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)} < ${need}`);
        });
        return [...new Set(out)];
    }, rootSelector);
}
