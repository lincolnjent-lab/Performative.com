// "Your style profile", under the quiz buttons in Know your style: how much of the
// profile is filled in (a third per quiz), your top genres, a few counts and the artists
// you've told us about. Before any quiz it shows a faded preview of what will fill in.

import { GENRES } from './artists.js';

const QUIZZES = [
  { key: 'who', name: 'WHO ARE YOU?', todo: 'Your genres and favorites' },
  { key: 'niche', name: 'NICHE OR NOT', todo: 'How deep your taste goes' },
  { key: 'super', name: 'SUPER SPECIFIC', todo: 'Who you actually like' }
];
const PREVIEW = [['Indie', 5], ['R&B', 4], ['Hip-Hop', 3], ['Folk', 2]];

export function renderProfile($, saved) {
  const r = saved?.result || null;
  const pending = (() => { try { return JSON.parse(localStorage.getItem('freshfinds-super-v2') || '[]').length; } catch { return 0; } })();
  const done = {
    who: Boolean(r && (r.who || !r.nicheOnly)),
    niche: Boolean(r?.niche),
    super: Boolean(r?.swipes)
  };
  const count = Object.values(done).filter(Boolean).length;
  const pct = Math.round((count / 3) * 100);
  $('sp-pct').textContent = `${pct}% complete`;
  $('sp-bar').style.width = `${Math.max(pct, 3)}%`;
  $('sp-progress').setAttribute('aria-valuenow', String(pct));
  $('style-profile').classList.toggle('is-empty', !r);

  $('sp-steps').replaceChildren(...QUIZZES.map((q) => {
    const li = document.createElement('li');
    li.className = done[q.key] ? 'is-done' : '';
    const status = done[q.key] ? 'Done' : q.key === 'super' && pending ? `${pending} swipe${pending === 1 ? '' : 's'} saved` : q.todo;
    li.innerHTML = '<b aria-hidden="true"></b><span><strong></strong><small></small></span>';
    li.querySelector('b').textContent = done[q.key] ? '✓' : String(QUIZZES.indexOf(q) + 1);
    li.querySelector('strong').textContent = q.name;
    li.querySelector('small').textContent = status;
    return li;
  }));

  // Top genres: one bar each in the genre's own color, longest first, share of the total.
  const genres = (r?.genres?.length ? r.genres : PREVIEW).filter(([g, w]) => GENRES[g] && w > 0).slice(0, 5);
  const total = genres.reduce((n, [, w]) => n + w, 0) || 1;
  const top = genres[0]?.[1] || 1;
  $('sp-genres').replaceChildren(...genres.map(([g, w]) => {
    const li = document.createElement('li');
    const share = Math.round((w / total) * 100);
    li.title = r ? `${g}: ${share}% of your taste` : 'Take a quiz to fill this in';
    li.innerHTML = '<span class="sp-g-name"></span><span class="sp-g-track"><i></i></span><span class="sp-g-val"></span>';
    li.querySelector('.sp-g-name').textContent = g;
    li.querySelector('i').style.width = `${(w / top) * 100}%`;
    li.querySelector('i').style.background = GENRES[g].color;
    li.querySelector('.sp-g-val').textContent = r ? `${share}%` : '–';
    return li;
  }));

  const stats = [
    ['Artists you know', r ? (r.favorites?.length || 0) + (r.known?.length || 0) : 0],
    ['To discover', r?.unheard?.length || 0],
    ['Artists you like', r?.liked?.length || 0],
    ['Niche picks', r?.niche || 0],
    ['Not for you', r?.disliked?.length || 0],
    ['Swipes', r?.swipes || 0]
  ];
  $('sp-stats').replaceChildren(...stats.map(([label, n]) => {
    const div = document.createElement('div');
    div.innerHTML = '<dt></dt><dd></dd>';
    div.querySelector('dt').textContent = label;
    div.querySelector('dd').textContent = String(n);
    return div;
  }));

  const names = r ? [...(r.favorites || []), ...(r.known || [])].map((a) => a.name) : [];
  const chips = names.slice(-12).reverse().map((n) => Object.assign(document.createElement('li'), { textContent: n }));
  if (!chips.length) chips.push(Object.assign(document.createElement('li'), { className: 'sp-none', textContent: 'Nobody yet. Take a quiz and they\'ll show up here.' }));
  else if (names.length > 12) chips.push(Object.assign(document.createElement('li'), { className: 'sp-more', textContent: `+${names.length - 12} more` }));
  $('sp-artists').replaceChildren(...chips);
}
