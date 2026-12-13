// İstatistikler sayfası
import { state } from '../state.js';
import { escapeHtml } from '../utils.js';
import { computeStats } from '../logic.js';
import { $ } from './dom.js';

const NO_DATA = '<div class="text-center text-muted">Veri yok.</div>';

function barRow(label, count, max, color, badgeClass) {
    const percent = max ? (count / max) * 100 : 0;
    return `
    <div class="bar-row">
        <div class="flex justify-between items-center"><b>${label}</b> <span class="badge ${badgeClass}">${count}</span></div>
        <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${percent}%; background:${color};"></div></div>
    </div>`;
}

function bars(entries, color, badgeClass, label = k => k) {
    if (!entries.length) return NO_DATA;
    const max = Math.max(...entries.map(e => e[1]));
    return entries.map(([k, v]) => barRow(label(k), v, max, color, badgeClass)).join('');
}

export function renderStats() {
    const s = computeStats(state.movies);
    $('statsTotal').textContent = s.total;
    $('statsMovies').textContent = s.films;
    $('statsSeries').textContent = s.series;
    $('statsStatusBreakdown').textContent = `${s.byStatus.watched} izlendi • ${s.byStatus.watching} devam • ${s.byStatus.planned} sırada`;
    $('statsAvgRating').textContent = s.avgRating.toFixed(1);

    const { hours, episodes, films } = s.watchTime;
    $('statsWatchTime').textContent = hours >= 48 ? `${(hours / 24).toFixed(1)} gün` : `${hours} sa`;
    $('statsWatchTimeDesc').textContent = (films || episodes)
        ? [films ? `${films} film` : '', episodes ? `${episodes} dizi bölümü` : ''].filter(Boolean).join(' • ')
        : 'Filmler + dizi bölümleri';

    $('statsTopGenre').textContent = s.topGenre;
    $('statsTopGenreCount').textContent = s.topGenreCount ? `${s.topGenreCount} içerik` : '';

    $('topRatedList').innerHTML = s.topRated.length
        ? s.topRated.map(m => `
            <button type="button" class="data-row" data-action="open-detail" data-id="${m.id}">
                <span><b>${escapeHtml(m.title)}</b> <span class="text-muted small">(${escapeHtml(m.type)})</span></span>
                <span class="badge badge-gray text-yellow">${Number(m.rating).toFixed(1)}</span>
            </button>`).join('')
        : '<div class="text-center text-muted">Henüz puanlanmış içerik yok.</div>';

    $('genreDistribution').innerHTML = bars(Object.entries(s.genres).sort((a, b) => b[1] - a[1]), 'var(--purple)', 'badge-purple', escapeHtml);
    $('ratingDistribution').innerHTML = bars(Object.entries(s.ratingBuckets).sort((a, b) => b[0] - a[0]), 'var(--yellow)', 'badge-gray', k => `${k} - ${Number(k) + 1} Arası`);
    $('watchingTrends').innerHTML = Object.keys(s.byYear).length
        ? bars(Object.entries(s.byYear).sort((a, b) => b[0] - a[0]), 'var(--blue)', 'badge-blue')
        : '<div class="text-center text-muted">Veri yok. İzlenme tarihi girdiğin içerikler burada görünür.</div>';
}

export function showTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.toggle('active', t.id === tabId));
    document.querySelectorAll('.tab-button').forEach(b => {
        const active = b.dataset.tab === tabId;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
    });
}
