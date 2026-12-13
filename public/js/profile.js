// "Your style profile", under the quiz buttons in Know your style: how much of the
// profile is filled in (a quarter per step: the three quizzes in order, then a second
// round of Niche or Not, so nobody hits 100% without coming back), your top genres, a few counts and the artists
// you've told us about. Before any quiz it shows a faded preview of what will fill in.

import { GENRES } from './artists.js';
import { rounds, whoDone } from './niche.js';

const QUIZZES = [
  { key: 'niche', name: 'NICHE OR NOT', todo: 'Three artists, three genres', start: 'nn-start' },
  { key: 'who', name: 'WHO ARE YOU?', todo: 'Click every artist you know', start: 'who-start' },
  { key: 'super', name: 'MUSIC MATCHER', todo: 'Who you actually like', start: 'ss-start' },
  { key: 'again', name: 'NICHE OR NOT, round 2', todo: 'Come back and add more artists', start: 'nn-start' }
];
const PREVIEW = [['Indie', 5], ['R&B', 4], ['Hip-Hop', 3], ['Folk', 2]];

export function renderProfile($, saved) {
  const r = saved?.result || null;
  const pending = (() => { try { return JSON.parse(localStorage.getItem('freshfinds-super-v2') || '[]').length; } catch { return 0; } })();
  const done = {
    niche: rounds(r) >= 1,
    who: whoDone(r),
    super: Boolean(r?.swipes),
    again: rounds(r) >= 2
  };
  const count = Object.values(done).filter(Boolean).length;
  const pct = Math.round((count / QUIZZES.length) * 100);
  $('sp-pct').textContent = `${pct}% complete`;
  $('sp-bar').style.width = `${Math.max(pct, 3)}%`;
  $('sp-progress').setAttribute('aria-valuenow', String(pct));
  $('style-profile').classList.toggle('is-empty', !r);

  $('sp-steps').replaceChildren(...QUIZZES.map((q) => {
    const li = document.createElement('li');
    // The first step not done yet gets a highlight, so it's clear where to go next.
    const nextKey = QUIZZES.find((x) => !done[x.key])?.key;
    li.className = done[q.key] ? 'is-done' : q.key === nextKey ? 'is-next' : '';
    const status = done[q.key] ? 'Done' : q.key === 'super' && pending ? `${pending} swipe${pending === 1 ? '' : 's'} saved` : q.todo;
    // Each step is a button: click it to start that quiz (a locked one points at what's first).
    li.innerHTML = '<button type="button" class="sp-go"><b aria-hidden="true"></b><span><strong></strong><small></small></span></button>';
    const start = $(q.start);
    const locked = start.disabled;
    li.classList.toggle('is-locked', locked && !done[q.key]);
    li.querySelector('b').textContent = done[q.key] ? '✓' : String(QUIZZES.indexOf(q) + 1);
    li.querySelector('strong').textContent = q.name;
    li.querySelector('small').textContent = locked && !done[q.key] ? 'Locked for now' : status;
    li.querySelector('.sp-go').setAttribute('aria-label', `${q.name}: ${locked ? 'locked' : done[q.key] ? 'done, take it again' : 'start'}`);
    li.querySelector('.sp-go').addEventListener('click', () => {
      if (!start.disabled) return start.click();
      // Locked: the quiz buttons' own note says what to finish first.
      const note = document.querySelector('.style-start .ss-lock:not([hidden])');
      if (!note) return;
      note.classList.remove('is-flash');
      void note.offsetWidth;
      note.classList.add('is-flash');
      note.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return li;
  }));

  // The quiz to take next is filled in on the quiz buttons too.
  const nextKey = QUIZZES.find((x) => !done[x.key]);
  ['nn-start', 'who-start', 'ss-start'].forEach((id) => $(id).classList.toggle('is-next', nextKey?.start === id));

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
    ['Artists you like', r?.liked?.length || 0],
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
