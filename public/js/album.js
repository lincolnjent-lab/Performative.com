// "Your album": every song you hit "I like it" on, kept like a record at the bottom of
// Know your style, newest first. A cover made from the four newest covers, then the track list, where
// each song plays its preview, opens in Apple Music or Spotify, or comes off the album.
// Saved in this browser only (freshfinds-album-v1).
import { getService, serviceText, onServiceChange } from './service.js';
import { preview, forget } from './player.js';
import { linkNow, findLink } from './links.js';

const KEY = 'freshfinds-album-v1';
const keyOf = (s) => `${s.artist}|${s.title}`.toLowerCase();

export function albumSongs() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

function store(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full or private */ }
  document.dispatchEvent(new CustomEvent('album-change'));
}

export const isLiked = (song) => albumSongs().some((s) => keyOf(s) === keyOf(song));

// Like or unlike. Returns true if the song is on the album now.
export function toggleLike(song) {
  const list = albumSongs();
  const i = list.findIndex((s) => keyOf(s) === keyOf(song));
  if (i >= 0) {
    list.splice(i, 1);
    store(list);
    return false;
  }
  const { title, artist, album, art, thumb, preview: clip, url, spotifyUrl, deezerUrl, color, genre, why, fans } = song;
  list.push({ title, artist, album, art, thumb, preview: clip, url, spotifyUrl, deezerUrl, color, genre, why, fans });
  store(list);
  return true;
}

// Remember a song's exact page once it's found, so it opens straight away next time.
function keepLink(song) {
  const list = albumSongs();
  const saved = list.find((x) => keyOf(x) === keyOf(song));
  if (!saved) return;
  saved.url = song.url || saved.url;
  saved.spotifyUrl = song.spotifyUrl || saved.spotifyUrl;
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full or private */ }
}

export function initAlbum($) {
  const box = $('album');
  const cover = $('album-cover');
  const tracks = $('album-tracks');
  const meta = $('album-meta');
  let audio = null;
  let playingKey = null;

  function stop() {
    forget(audio);
    audio = null;
    playingKey = null;
  }

  function draw() {
    const list = albumSongs().reverse(); // newest first
    box.classList.toggle('is-empty', !list.length);
    meta.textContent = list.length
      ? `${list.length} track${list.length === 1 ? '' : 's'} · liked by you`
      : 'No tracks yet';
    // The cover: four squares, from the first four songs (their art, or their color).
    cover.replaceChildren(...[0, 1, 2, 3].map((i) => {
      const order = list.length === 2 ? [0, 1, 1, 0] : [0, 1, 2, 3]; // two songs: a checkerboard
      const s = list[order[i] % Math.max(list.length, 1)];
      const tile = document.createElement('span');
      if (s) {
        tile.style.background = s.art ? `center / cover url("${s.art}")` : (s.color || 'var(--accent)');
      }
      return tile;
    }));
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'album-empty';
      li.textContent = 'Flip any song card and hit "I like it". It lands here, like a track on your own album.';
      tracks.replaceChildren(li);
      return;
    }
    tracks.replaceChildren(...list.map((s, i) => {
      const li = document.createElement('li');
      li.className = 'album-track';
      li.style.setProperty('--song', s.color || 'var(--accent)');
      li.innerHTML = `
        <span class="album-no"></span>
        <button class="album-play" type="button"><span class="play-icon" aria-hidden="true"></span></button>
        <span class="album-text"><b></b><small></small></span>
        <a class="album-open" target="_blank" rel="noopener"></a>
        <button class="album-remove" type="button">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></path></svg>
        </button>`;
      li.querySelector('.album-no').textContent = String(i + 1).padStart(2, '0');
      li.querySelector('b').textContent = s.title;
      li.querySelector('small').textContent = s.artist;
      const open = li.querySelector('.album-open');
      const service = getService();
      open.href = linkNow(s, service);
      findLink(s, service).then((better) => { if (better && getService() === service) { open.href = linkNow(s, service); keepLink(s); } });
      open.textContent = serviceText('open');
      const play = li.querySelector('.album-play');
      play.hidden = !s.preview;
      play.setAttribute('aria-label', `Play a preview of ${s.title}`);
      li.classList.toggle('is-playing', playingKey === keyOf(s) && audio && !audio.paused);
      play.addEventListener('click', () => {
        if (playingKey === keyOf(s) && audio) {
          if (audio.paused) audio.play().catch(() => {});
          else audio.pause();
          return;
        }
        stop();
        audio = preview(s.preview);
        playingKey = keyOf(s);
        const mark = (on) => li.classList.toggle('is-playing', on);
        audio.addEventListener('play', () => mark(true));
        audio.addEventListener('pause', () => mark(false));
        audio.addEventListener('ended', () => mark(false));
        audio.play().catch(() => mark(false));
      });
      const remove = li.querySelector('.album-remove');
      remove.setAttribute('aria-label', `Take ${s.title} off your album`);
      remove.addEventListener('click', () => {
        if (playingKey === keyOf(s)) stop();
        li.classList.add('is-leaving');
        setTimeout(() => toggleLike(s), 220);
      });
      return li;
    }));
  }

  document.addEventListener('album-change', draw);
  onServiceChange(draw);
  draw();
  return { draw };
}
