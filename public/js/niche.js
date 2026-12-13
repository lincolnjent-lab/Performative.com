// "Niche or Not": the first quiz. Type three artists you know from three different genres,
// one at a time, then keep going if you like (up to 10 the first time; no limit after).
// Each round counts: coming back for a second round is what takes the profile to 100%.
// Each one gets its genre, and three similar artists (Deezer) show up on the right of it:
//   click one       "yes, I know them" (click again to take it back)
//   No Likey on     the chips shiver; click one and it shatters: never suggested again
//   left unclicked  you don't know them yet, so they go to the front of your picks
// Done folds it all into your saved taste (or starts one if there isn't any yet).

import { GENRES, findArtist as fromList, genreFromApple } from './artists.js';
import { findArtist as onDeezer, related } from './weird.js';
import { searchApple, squash } from './itunes.js';

const CHEERS = ['Got it.', 'Nice.', 'Noted.', 'Good one.', 'Love that.', 'Keep going.'];
const START = 3;        // artists before you can finish
const FIRST_LIMIT = 10; // the most on your first round

export function initNiche({ $, say, saved, onDone }) {
  const panel = $('nn');
  const form = $('nn-form');
  const input = $('nn-input');
  const list = $('nn-list');
  const error = $('nn-error');
  const done = $('nn-done');
  const noLikey = $('nn-nolikey');

  let entries = []; // { name, genre, fans, similar: [{ name, fans, known, disliked }] }
  let used = new Set();
  let firstRound = true;
  const full = () => firstRound && entries.length >= FIRST_LIMIT;
  const lockInput = (on) => {
    input.disabled = on;
    form.querySelector('button[type="submit"]').disabled = on;
    input.placeholder = on ? 'That\'s 10 for now. Press Done!' : 'An artist you know';
  };

  $('nn-start').addEventListener('click', () => {
    entries = [];
    const base = saved()?.result;
    firstRound = !rounds(base);
    used = new Set([...(base?.favorites || []), ...(base?.known || [])].map((a) => squash(a.name)));
    lockInput(false);
    $('nn-intro').innerHTML = firstRound
      ? '<strong>Start with three artists you know, from three different genres.</strong> Type one, hit Enter, repeat. Want to keep going? Add up to 10 this first time. Three similar artists pop up next to each one: click the ones you know too.'
      : '<strong>Round two!</strong> Add as many artists as you like, no limit this time. Three similar artists pop up next to each one: click the ones you know too.';
    list.replaceChildren();
    done.hidden = true;
    noLikey.hidden = true;
    setNoLikey(false);
    error.hidden = true;
    done.textContent = 'Done';
    $('style-start').hidden = true;
    panel.hidden = false;
    say(firstRound
      ? 'Niche or Not: three artists you know, from three different genres. Type one and hit Enter.'
      : "Welcome back! Hit me with more artists. This round finishes your profile.");
    input.focus();
  });

  $('nn-cancel').addEventListener('click', () => {
    close();
    say('No worries. Come back and rattle off more artists anytime.');
  });

  function close() {
    panel.hidden = true;
    $('style-start').hidden = false;
    setNoLikey(false);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const typed = input.value.trim();
    if (!typed || full()) return;
    if (entries.some((x) => squash(x.name) === squash(typed))) {
      error.textContent = 'Already on your list. Try someone else.';
      error.hidden = false;
      return;
    }
    error.hidden = true;
    input.value = '';
    const entry = { name: typed, genre: null, fans: null, similar: [] };
    entries.push(entry);
    const row = makeRow(entry);
    list.prepend(row);
    done.hidden = entries.length < START;
    done.textContent = `Done · ${entries.length}`;
    noLikey.hidden = false;
    if (full()) lockInput(true);
    else input.focus();

    const [genreHit, dz] = await Promise.all([lookUpGenre(typed), onDeezer(typed)]);
    if (genreHit?.name) entry.name = genreHit.name;
    entry.genre = genreHit?.genre || null;
    if (dz) {
      entry.name = genreHit?.name || dz.name;
      entry.fans = dz.nb_fan;
      entry.img = dz.picture_medium;
      // Three similar artists: the closest ones you haven't told me about yet.
      const near = (await related(dz))
        .filter((a) => !used.has(squash(a.name)) && !entries.some((x) => squash(x.name) === squash(a.name)))
        .slice(0, 3);
      entry.similar = near.map((a) => ({ name: a.name, fans: a.nb_fan, known: false, disliked: false }));
      near.forEach((a) => used.add(squash(a.name)));
    }
    used.add(squash(entry.name));
    fillRow(row, entry);
    const n = entries.indexOf(entry) + 1;
    const cheer = `${entry.name}. ${CHEERS[(n - 1) % CHEERS.length]}`;
    // The first three should cover three genres: say so if this one repeats a genre.
    const twin = n <= START && entry.genre && entries.slice(0, n - 1).find((x) => x.genre === entry.genre);
    let more = '';
    if (twin) more = ` That's ${entry.genre} again, like ${twin.name}. Try a different genre next?`;
    else if (n < START) more = ` ${START - n} more, from ${START - n === 1 ? 'another genre' : 'other genres'}.`;
    else if (n === START) more = ' That\'s three! Press Done, or keep going.';
    else if (full()) more = ` That's ${FIRST_LIMIT} for your first round. Press Done, and come back for more later!`;
    else if (n % 5 === 0) more = ` ${n} artists in. I'm getting your style.`;
    say(`${cheer}${more}${entry.similar.length && !full() ? ' Know any of the similar ones?' : ''}`);
  });

  function makeRow(entry) {
    const li = document.createElement('li');
    li.className = 'nn-row is-loading';
    li.innerHTML = `
      <div class="nn-main"><b class="nn-name"></b><span class="nn-verdict">Looking up…</span></div>
      <div class="nn-similar"><span class="nn-ask">Finding similar artists…</span></div>`;
    li.querySelector('.nn-name').textContent = entry.name;
    return li;
  }

  function fillRow(li, entry) {
    li.classList.remove('is-loading');
    li.querySelector('.nn-name').textContent = entry.name;
    const tag = li.querySelector('.nn-verdict');
    tag.textContent = entry.genre || 'Added';
    if (entry.genre) tag.style.setProperty('--genre', GENRES[entry.genre]?.color || 'var(--accent)');
    tag.classList.toggle('has-genre', Boolean(entry.genre));
    const box = li.querySelector('.nn-similar');
    if (!entry.similar.length) {
      box.innerHTML = '<span class="nn-ask">No similar artists found.</span>';
      return;
    }
    box.innerHTML = '<span class="nn-ask">Know these?</span>';
    entry.similar.forEach((sim) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'nn-chip';
      chip.setAttribute('aria-pressed', 'false');
      chip.innerHTML = '<span class="nn-chip-name"></span>';
      chip.querySelector('.nn-chip-name').textContent = sim.name;
      chip.style.setProperty('--shiver-delay', `${-Math.random() * 0.16}s`);
      chip.addEventListener('click', () => {
        if (noLikey.getAttribute('aria-pressed') === 'true') return dislike(chip, sim);
        sim.known = !sim.known;
        chip.setAttribute('aria-pressed', String(sim.known));
        say(sim.known ? `You know ${sim.name} too. Noted.` : `Okay, ${sim.name} is new to you.`);
      });
      box.append(chip);
    });
  }

  // ---- No Likey ----
  function setNoLikey(on) {
    noLikey.setAttribute('aria-pressed', String(on));
    panel.classList.toggle('is-nolikey', on);
  }
  noLikey.addEventListener('click', () => {
    const on = noLikey.getAttribute('aria-pressed') !== 'true';
    setNoLikey(on);
    if (on) say('No Likey is on. Click an artist you can\'t stand.');
  });

  function dislike(chip, sim) {
    setNoLikey(false);
    sim.disliked = true;
    sim.known = false;
    say(`No more ${sim.name}. They're off your list for good.`);
    shatter(chip);
    chip.classList.add('is-gone');
    chip.disabled = true;
    setTimeout(() => chip.remove(), 350); // the others close the gap
  }

  // ---- Done ----
  done.addEventListener('click', () => {
    if (entries.length < START) return;
    const result = merge(saved()?.result, entries);
    const n = entries.length;
    close();
    say(`Got it: ${n} artist${n === 1 ? '' : 's'}. I know your style a lot better now.`); // app.js then says what's next
    onDone(result, n);
  });
}

// How many rounds of Niche or Not you've done (saved results from before rounds were
// counted have niche > 0: that's one).
export const rounds = (r) => r?.nicheRounds || (r?.niche ? 1 : 0);
// Whether Who are you? is done (results from before the flag existed came only from it).
export const whoDone = (r) => Boolean(r && (r.who || !r.nicheOnly));

// What you told Niche or Not, on top of your saved taste (or a fresh one).
export function merge(base, entries) {
  const out = base ? { ...base } : { favorites: [], known: [], skipped: [], genres: [], disliked: [], questioned: [], nicheOnly: true };
  const weights = Object.fromEntries(out.genres || []);
  const questioned = new Set(out.questioned || []);
  const names = new Set([...out.favorites, ...out.known].map((a) => a.name));
  const known = [...out.known];
  const unheard = [...(out.unheard || [])];
  const disliked = new Set(out.disliked || []);
  const addKnown = (a, w) => {
    if (a.genre && !questioned.has(a.genre)) weights[a.genre] = (weights[a.genre] || 0) + w;
    if (!names.has(a.name)) { names.add(a.name); known.push({ name: a.name, genre: a.genre }); }
  };
  entries.forEach((e) => {
    addKnown(e, 2);
    e.similar.forEach((s) => {
      const a = { name: s.name, genre: e.genre };
      if (s.disliked) disliked.add(s.name);
      else if (s.known) addKnown(a, 1);
      else if (e.genre && !unheard.some((u) => u.name === s.name)) unheard.push(a);
    });
  });
  // With no saved taste yet, the artists typed here count as your favorites:
  // three from different genres if there are, else the first three.
  const spread = [];
  entries.forEach((e) => { if (spread.length < 3 && !spread.some((x) => x.genre === e.genre)) spread.push(e); });
  entries.forEach((e) => { if (spread.length < 3 && !spread.includes(e)) spread.push(e); });
  const favorites = out.favorites.length ? out.favorites : spread.map((e) => ({ name: e.name, genre: e.genre }));
  const favNames = new Set(favorites.map((f) => f.name));
  return {
    ...out,
    favorites,
    known: known.filter((a) => !favNames.has(a.name)),
    unheard: unheard.filter((a) => !names.has(a.name) && !disliked.has(a.name)),
    disliked: [...disliked],
    genres: Object.entries(weights).filter(([g, w]) => GENRES[g] && w > 0 && !questioned.has(g)).sort((a, b) => b[1] - a[1]),
    niche: (out.niche || 0) + entries.length,
    nicheRounds: rounds(base) + 1
  };
}

// The artist's genre: our list first, then Apple's search (from the browser, then our server).
async function lookUpGenre(typed) {
  const found = fromList(typed);
  if (found) return found;
  try {
    const results = await searchApple({ term: typed, entity: 'musicArtist', limit: '5' }, 5000);
    const hit = results.find((r) => squash(r.artistName) === squash(typed)) || results[0];
    if (hit) return { name: hit.artistName, genre: genreFromApple(hit.primaryGenreName) };
  } catch { /* try our server */ }
  try {
    const res = await fetch(`/api/genre?${new URLSearchParams({ artist: typed })}`);
    if (res.ok) {
      const { name, genre } = await res.json();
      return { name: name || typed, genre: genreFromApple(genre) };
    }
  } catch { /* offline */ }
  return null;
}

// The chip breaks into pieces, like No Likey in "Who are you?".
function shatter(chip) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = chip.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'shards is-chip';
  Object.assign(layer.style, { left: `${r.left + window.scrollX}px`, top: `${r.top + window.scrollY}px`, width: `${r.width}px`, height: `${r.height}px` });
  layer.style.setProperty('--song', '#ff4d4d');
  const cuts = 8;
  for (let i = 0; i < cuts; i++) {
    const a1 = (i / cuts) * Math.PI * 2;
    const a2 = ((i + 1) / cuts) * Math.PI * 2;
    const mid = (a1 + a2) / 2;
    const pt = (a) => `${50 + 75 * Math.cos(a)}% ${50 + 75 * Math.sin(a)}%`;
    const shard = document.createElement('i');
    shard.style.clipPath = `polygon(50% 50%, ${pt(a1)}, ${pt(a2)})`;
    const dist = 40 + Math.random() * 50;
    shard.style.setProperty('--dx', `${Math.cos(mid) * dist}px`);
    shard.style.setProperty('--dy', `${Math.sin(mid) * dist + 24}px`);
    shard.style.setProperty('--rot', `${(Math.random() - 0.5) * 200}deg`);
    layer.append(shard);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 750);
}
