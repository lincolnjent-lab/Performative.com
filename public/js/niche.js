// "Niche or Not": type artists you know that might be niche, one at a time.
// Each one gets a verdict from its fan count (Deezer), and three similar artists show up
// on the right of it:
//   click one       "yes, I know them" (click again to take it back)
//   No Likey on     the chips shiver; click one and it shatters: never suggested again
//   left unclicked  you don't know them yet, so they go to the front of your picks
// Done folds it all into your saved taste (or starts one if there isn't any yet).

import { GENRES, findArtist as fromList, genreFromApple } from './artists.js';
import { findArtist as onDeezer, related, fans } from './weird.js';
import { searchApple, squash } from './itunes.js';

const NICHE = 50000;      // fewer fans than this: niche
const KINDA = 500000;     // fewer than this: kinda niche

export function verdict(count) {
  if (count == null) return { label: 'Unknown', tone: 'unknown' };
  if (count < NICHE) return { label: 'Niche', tone: 'niche' };
  if (count < KINDA) return { label: 'Kinda niche', tone: 'kinda' };
  return { label: 'Not niche', tone: 'not' };
}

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

  $('nn-start').addEventListener('click', () => {
    entries = [];
    const base = saved()?.result;
    used = new Set([...(base?.favorites || []), ...(base?.known || [])].map((a) => squash(a.name)));
    list.replaceChildren();
    done.hidden = true;
    noLikey.hidden = true;
    setNoLikey(false);
    error.hidden = true;
    $('style-start').hidden = true;
    panel.hidden = false;
    say('Niche or Not: show me your deep cuts. Type an artist you think is niche.');
    input.focus();
  });

  $('nn-cancel').addEventListener('click', () => {
    close();
    say('No worries. Come back with your deep cuts anytime.');
  });

  function close() {
    panel.hidden = true;
    $('style-start').hidden = false;
    setNoLikey(false);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const typed = input.value.trim();
    if (!typed) return;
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
    done.hidden = false;
    noLikey.hidden = false;
    say(`Looking up ${typed}…`);

    const [genreHit, dz] = await Promise.all([lookUpGenre(typed), onDeezer(typed)]);
    if (genreHit?.name) entry.name = genreHit.name;
    entry.genre = genreHit?.genre || null;
    if (dz) {
      entry.name = genreHit?.name || dz.name;
      entry.fans = dz.nb_fan;
      entry.img = dz.picture_medium;
      // Three similar artists: from the closest dozen or so, the least known ones.
      const near = (await related(dz))
        .slice(0, 15)
        .filter((a) => !used.has(squash(a.name)) && !entries.some((x) => squash(x.name) === squash(a.name)))
        .sort((a, b) => a.nb_fan - b.nb_fan)
        .slice(0, 3);
      entry.similar = near.map((a) => ({ name: a.name, fans: a.nb_fan, known: false, disliked: false }));
      near.forEach((a) => used.add(squash(a.name)));
    }
    used.add(squash(entry.name));
    fillRow(row, entry);
    const v = verdict(entry.fans);
    const lines = {
      niche: `${entry.name}: only ${fans(entry.fans)}. Certified niche.`,
      kinda: `${entry.name}: ${fans(entry.fans)}. Kinda niche. Respect.`,
      not: `${entry.name}: ${fans(entry.fans)}. Not niche, sorry. Still a great pick.`,
      unknown: `I couldn't find ${entry.name}'s numbers, but I'll remember you like them.`
    };
    say(`${lines[v.tone]}${entry.similar.length ? ' Know any of these similar ones?' : ''}`);
  });

  function makeRow(entry) {
    const li = document.createElement('li');
    li.className = 'nn-row is-loading';
    li.innerHTML = `
      <div class="nn-main"><b class="nn-name"></b><span class="nn-verdict">Checking…</span></div>
      <div class="nn-similar"><span class="nn-ask">Finding similar artists…</span></div>`;
    li.querySelector('.nn-name').textContent = entry.name;
    return li;
  }

  function fillRow(li, entry) {
    li.classList.remove('is-loading');
    li.querySelector('.nn-name').textContent = entry.name;
    const v = verdict(entry.fans);
    const tag = li.querySelector('.nn-verdict');
    tag.className = `nn-verdict is-${v.tone}`;
    tag.textContent = entry.fans == null ? v.label : `${v.label} · ${fans(entry.fans)}`;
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
      chip.innerHTML = '<span class="nn-chip-name"></span><small></small>';
      chip.querySelector('.nn-chip-name').textContent = sim.name;
      chip.querySelector('small').textContent = fans(sim.fans);
      chip.style.setProperty('--shiver-delay', `${-Math.random() * 0.16}s`);
      chip.addEventListener('click', () => {
        if (noLikey.getAttribute('aria-pressed') === 'true') return dislike(chip, sim);
        sim.known = !sim.known;
        chip.setAttribute('aria-pressed', String(sim.known));
        say(sim.known ? `You know ${sim.name}? Nice, that's a deep one.` : `Okay, ${sim.name} is new to you.`);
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
    if (!entries.length) return;
    const result = merge(saved()?.result, entries);
    const n = entries.length;
    close();
    say(`Got it: ${n} artist${n === 1 ? '' : 's'} and your niche is noted.`);
    onDone(result, n);
  });
}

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
  // With no saved taste yet, the artists typed here count as your favorites.
  const favorites = out.favorites.length ? out.favorites : entries.slice(0, 3).map((e) => ({ name: e.name, genre: e.genre }));
  const favNames = new Set(favorites.map((f) => f.name));
  return {
    ...out,
    favorites,
    known: known.filter((a) => !favNames.has(a.name)),
    unheard: unheard.filter((a) => !names.has(a.name) && !disliked.has(a.name)),
    disliked: [...disliked],
    genres: Object.entries(weights).filter(([g, w]) => GENRES[g] && w > 0 && !questioned.has(g)).sort((a, b) => b[1] - a[1]),
    niche: (out.niche || 0) + entries.length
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
