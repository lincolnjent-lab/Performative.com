import { setAccent } from './accent.js';
import { POOL } from './songs.js';
import { getService, serviceText, onServiceChange } from './service.js';
import { preview, forget } from './player.js';
import { linkNow, findLink } from './links.js';
import { fans } from './weird.js';
import { isLiked, toggleLike } from './album.js';

// Song cards: click to flip the card over, bottom up. Real songs have a play button
// in the middle of the cover for their 30-second preview. Every button works on one press.
// Hovering, focusing or playing a song sends a "song-focus" event so the guide can say why it was picked.
//   Open in Apple    opens the song in Apple Music (or an Apple Music search if it isn't found);
//                    in Spotify mode it's "Open in Spotify" and opens a Spotify search for the song
//   I like it        the card turns into a heart that says "Saved", the song goes on your
//                    album (Know your style), and a new song takes its place
//   Something Else   rejects the artist and swaps in a song by a different artist

const STORE = 'freshfinds-feedback-v2';
const state = Object.assign({ heard: [], rejected: [] }, JSON.parse(localStorage.getItem(STORE) || '{}'));
const save = () => localStorage.setItem(STORE, JSON.stringify(state));
const keyOf = (s) => `${s.artist}|${s.title}`.toLowerCase();

const shown = new Set(); // songs on screen right now
const isFree = (s) => !shown.has(keyOf(s)) && !state.heard.includes(keyOf(s)) && !state.rejected.includes(s.artist) && !isLiked(s);

// Rename and re-point the "Open in …" links when the service changes.
onServiceChange(() => {
  document.querySelectorAll('.back-btn[data-act="apple"]').forEach((btn) => {
    btn.querySelector('.back-label').textContent = serviceText('open');
  });
  document.querySelectorAll('.card').forEach((card) => card.refreshLink?.());
});

// Fill the grids. `songs` is { main: [...], rare: [...] }: the sample songs until
// the quiz finds real ones (see recs.js), which can call this again.
// Only the grids named in `songs` are refilled; the others keep their cards.
// When a grid's songs run out, `more(group, ask)` finds new ones, so picks never run dry.
let more = null;
const SHOW = 4; // cards per row: 2 by 2 on phones, 4 across on wider screens
export function setMore(fn) { more = fn; }

export function initCards(announce, songs = POOL) {
  document.querySelectorAll('.grid[data-group]').forEach((grid) => {
    if (!(grid.dataset.group in songs)) return;
    grid.querySelectorAll('.card').forEach((c) => shown.delete(c.dataset.key));
    const pool = songs[grid.dataset.group] || [];
    const picks = [];
    // One song per artist to start, skipping anything already heard or rejected.
    for (const s of pool) {
      if (picks.length === SHOW) break;
      if (isFree(s) && !picks.some((p) => p.artist === s.artist)) { picks.push(s); shown.add(keyOf(s)); }
    }
    // Not enough different artists left? Let an artist repeat rather than leave a gap.
    for (const s of pool) {
      if (picks.length === SHOW) break;
      if (isFree(s) && !picks.includes(s) && !shown.has(keyOf(s))) { picks.push(s); shown.add(keyOf(s)); }
    }
    grid.pool = pool;
    grid.replaceChildren(...picks.map((song) => makeCard(song, pool, announce, grid.dataset.group)));
    if (picks.length < SHOW) fillUp(grid, pool, announce);
  });
}

// Still short (the list ran dry): find more songs and add cards until the row has SHOW.
async function fillUp(grid, pool, announce) {
  if (!more) return;
  const group = grid.dataset.group;
  try {
    const genres = [...new Set(pool.map((s) => s.genre).filter(Boolean))];
    const avoid = [...new Set([...pool.map((s) => s.artist), ...state.rejected])];
    const found = await more(group, { genres, avoid });
    if (grid.pool !== pool) return; // the row was refilled meanwhile
    const have = new Set(pool.map(keyOf));
    (found || []).forEach((x) => { if (!have.has(keyOf(x))) { have.add(keyOf(x)); pool.push(x); } });
    const onRow = () => [...grid.querySelectorAll('.card')];
    for (const x of pool) {
      if (onRow().length >= SHOW) break;
      if (isFree(x) && !shown.has(keyOf(x)) && !onRow().some((c) => c.dataset.key.split('|')[0] === x.artist.toLowerCase())) {
        shown.add(keyOf(x));
        grid.append(makeCard(x, pool, announce, group));
      }
    }
  } catch { /* offline: the row stays as it is */ }
}

// Reshuffle: every card on screen swaps to a different song it hasn't shown right now.
// The old songs aren't marked as heard, so they can come back another time.
export async function reshuffle(grids) {
  const cards = grids.flatMap((g) => [...g.querySelectorAll('.card')]);
  const away = new Set(cards.map((c) => c.dataset.key));
  // One card at a time, so no two cards land on the same artist.
  for (const [i, c] of cards.entries()) await c.reshuffle?.(away, i);
  await new Promise((r) => setTimeout(r, cards.length * 70 + 50)); // let the ripple finish
}

function makeCard(first, pool, announce, group) {
  const card = document.createElement('li');
  card.className = 'card';
  card.innerHTML = `
    <div class="flip">
      <button class="face front" type="button"><span class="art"></span><span class="title"></span><span class="artist"></span></button>
      <div class="play-zone"><button class="play" type="button" hidden><span class="play-icon" aria-hidden="true"></span></button></div>
      <div class="face back" inert>
        <button class="flip-back" type="button">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg>
        </button>
        <div class="back-actions">
          ${action('apple', serviceText('open'))}
          ${action('like', 'I like it')}
          ${action('familiar', 'Something Else')}
        </div>
      </div>
    </div>`;
  const flip = card.querySelector('.flip');
  const front = card.querySelector('.front');
  const back = card.querySelector('.back');
  let song = first;
  let angle = 0;
  const play = card.querySelector('.play');
  let audio = null;
  const playing = (on) => card.classList.toggle('is-playing', on);

  function show(s) {
    song = s;
    card.style.setProperty('--song', s.color);
    card.querySelector('.title').textContent = s.title;
    card.dataset.key = keyOf(s);
    card.querySelector('.artist').textContent = s.artist;
    if (s.fans != null) {
      const f = document.createElement('span');
      f.className = 'fans';
      f.textContent = fans(s.fans);
      card.querySelector('.artist').append(f);
    }
    // Real songs have a cover; the sample songs are just their color.
    card.querySelector('.art').style.backgroundImage = s.art ? `url("${s.art}")` : '';
    front.setAttribute('aria-label', `${s.title} by ${s.artist}. Flip for options.`);
    card.querySelector('.flip-back').setAttribute('aria-label', `Flip ${s.title} back over`);
    // A new song stops the old one's preview.
    forget(audio);
    audio = null;
    playing(false);
    play.hidden = !s.preview;
    card.classList.toggle('has-preview', Boolean(s.preview));
    play.setAttribute('aria-label', `Play a preview of ${s.title}`);
    refreshLink();
  }

  // The "Open in …" link: the best address straight away, then the song's exact page
  // as soon as it's found.
  const openLink = card.querySelector('.back-btn[data-act="apple"]');
  function refreshLink() {
    const service = getService();
    const current = song;
    openLink.href = linkNow(current, service);
    // Look up the exact page once the back is showing, before you can tap it.
    // (Not for every card on screen: song.link only answers about 10 lookups a minute.)
    if (!card.classList.contains('is-flipped')) return;
    findLink(current, service).then((better) => {
      if (better && song === current && getService() === service) openLink.href = linkNow(current, service);
    });
  }
  card.refreshLink = refreshLink;
  show(first);

  play.addEventListener('click', () => {
    if (!audio) {
      audio = preview(song.preview);
      audio.addEventListener('play', () => { playing(true); play.setAttribute('aria-label', `Pause ${song.title}`); });
      audio.addEventListener('pause', () => { playing(false); play.setAttribute('aria-label', `Play a preview of ${song.title}`); });
      audio.addEventListener('ended', () => playing(false));
    }
    if (audio.paused) audio.play().catch(() => playing(false));
    else audio.pause();
  });

  const isFlipped = () => Math.abs(angle / 180) % 2 === 1;
  // Always the same way: the bottom edge comes up and over.
  function turn() {
    angle += 180;
    flip.style.setProperty('--turn', `${angle}deg`);
    front.inert = isFlipped();
    play.inert = isFlipped();
    card.classList.toggle('is-flipped', isFlipped()); // hides the play button while the back shows
    back.inert = !isFlipped();
    if (isFlipped()) refreshLink();
    (isFlipped() ? back.querySelector('.back-btn') : front).focus({ preventScroll: true });
  }
  front.addEventListener('click', () => turn());
  back.addEventListener('click', (e) => {
    if (e.target.closest('.back-btn')) return; // the action buttons don't flip
    turn();
  });
  back.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') turn();
  });


  const tellWhy = () => { if (song.why) document.dispatchEvent(new CustomEvent('song-focus', { detail: song })); };
  front.addEventListener('mouseenter', tellWhy);
  front.addEventListener('focus', tellWhy);
  play.addEventListener('click', tellWhy);
  front.addEventListener('mouseenter', () => setAccent(song.color));
  front.addEventListener('focus', () => setAccent(song.color));
  front.addEventListener('mouseleave', () => setAccent());
  front.addEventListener('blur', () => setAccent());

  // Swap this card's song and flip it back to the front.
  function replaceWith(next, message) {
    shown.delete(keyOf(song));
    shown.add(keyOf(next));
    card.classList.add('is-swapping');
    setTimeout(() => card.classList.remove('is-swapping'), 450);
    show(next);
    if (isFlipped()) turn(false);
    announce(message);
  }

  const acts = {
    apple() {
      // It's a real link, so the browser (or the app) takes it from here.
      announce(`Opening ${song.title} in ${getService() === 'spotify' ? 'Spotify' : 'Apple Music'}.`);
      // Then the card turns back over, so it's ready when you come back.
      setTimeout(() => { if (isFlipped()) turn(); }, 250);
    },
    async like(btn) {
      if (card.classList.contains('is-saving')) return;
      const was = song;
      if (!isLiked(was)) toggleLike(was);
      // The card folds into a heart that says "Saved"; meanwhile the next song is picked.
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const heart = still ? null : savedHeart(card);
      const waited = new Promise((r) => setTimeout(r, still ? 0 : 1000));
      const onScreen = () => new Set([...shown].map((k) => k.split('|')[0]));
      const fresh = () => pool.find((s) => isFree(s) && !onScreen().has(s.artist.toLowerCase()));
      if (!fresh()) await topUp(btn, {});
      await waited;
      const next = fresh() || pool.find(isFree);
      if (next && song === was) replaceWith(next, `Saved ${was.title} to your album. Here's ${next.title} by ${next.artist}.`);
      else announce(`Saved ${was.title} to your album.`);
      if (heart) {
        heart.classList.add('is-out');
        card.classList.remove('is-saving');
        setTimeout(() => heart.remove(), 450);
      }
    },
    async familiar(btn) {
      const was = song;
      if (!state.rejected.includes(was.artist)) state.rejected.push(was.artist);
      save();
      // Rejected artists are filtered out by isFree; prefer an artist who isn't on screen yet.
      const onScreen = () => new Set([...shown].map((k) => k.split('|')[0]));
      const fresh = () => pool.find((s) => isFree(s) && !onScreen().has(s.artist.toLowerCase()));
      if (!fresh()) await topUp(btn, {});
      if (song !== was) return;
      const next = fresh() || pool.find(isFree);
      if (!next) return flash(btn, 'Try again in a bit');
      replaceWith(next, `Rejected ${was.title}. No more ${was.artist}. Here's ${next.title} by ${next.artist}.`);
    }
  };

  // Out of songs here: find more (new artists in the same genres, or more by this artist).
  async function topUp(btn, ask) {
    if (!more) return;
    const label = btn.querySelector('.back-label');
    const old = label.textContent;
    label.textContent = 'Finding more…';
    btn.classList.add('is-finding');
    try {
      const genres = [...new Set(pool.map((s) => s.genre).filter(Boolean))];
      const avoid = [...new Set([...pool.map((s) => s.artist), ...state.rejected])];
      const found = await more(group, { ...ask, genres, avoid });
      const have = new Set(pool.map(keyOf));
      (found || []).forEach((s) => { if (!have.has(keyOf(s))) { have.add(keyOf(s)); pool.push(s); } });
    } catch { /* offline: the old message below */ }
    label.textContent = old;
    btn.classList.remove('is-finding');
  }

  back.querySelectorAll('.back-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-finding')) return; // still looking for more
      if (btn.dataset.act === 'familiar') {
        btn.classList.add('is-go');
        setTimeout(() => btn.classList.remove('is-go'), 350);
      }
      acts[btn.dataset.act](btn);
    });
  });

  card.reshuffle = async (away, i) => {
    const onScreen = () => new Set([...shown].map((k) => k.split('|')[0]));
    const ok = (s) => isFree(s) && !away.has(keyOf(s)) && !onScreen().has(s.artist.toLowerCase());
    const pickOne = () => {
      const all = pool.filter(ok);
      return all[Math.floor(Math.random() * all.length)];
    };
    if (!pickOne()) await topUp(back.querySelector('.back-btn[data-act="familiar"]'), {});
    const next = pickOne() || pool.find((s) => isFree(s) && !away.has(keyOf(s)));
    if (!next) return;
    shown.delete(keyOf(song));
    shown.add(keyOf(next)); // taken now, so the next card picks someone else
    setTimeout(() => { // the swaps ripple across, one after another
      card.classList.add('is-swapping');
      setTimeout(() => card.classList.remove('is-swapping'), 450);
      show(next);
      if (isFlipped()) turn(false);
    }, i * 70);
  };

  return card;
}

function action(act, label) {
  if (act === 'apple') {
    return `<a class="back-btn" data-act="${act}" href="#" target="_blank" rel="noopener"><span class="back-label">${label}</span></a>`;
  }
  return `<button class="back-btn" type="button" data-act="${act}"><span class="back-label">${label}</span></button>`;
}

// "I like it": the card shrinks away and a heart in its color grows in its place, saying "Saved".
function savedHeart(card) {
  const layer = document.createElement('span');
  layer.className = 'saved-heart';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 21s-8.2-5-8.2-11.1A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 8.2 2.9C20.2 16 12 21 12 21Z"></path></svg><b>Saved</b>';
  card.append(layer);
  card.classList.add('is-saving');
  return layer;
}

function flash(btn, text) {
  const label = btn.querySelector('.back-label');
  const old = label.textContent;
  label.textContent = text;
  setTimeout(() => { label.textContent = old; }, 1400);
}
