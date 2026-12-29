// Where "Open in Apple" / "Open in Spotify" goes.
// The button is a real link that already holds the address before you tap it. That way
// there's no blank tab while a link is looked up, and phones (which only hand a link to
// the Music or Spotify app when you tap a real link) open the song in the app.
//   Apple:   the song's own Apple Music page (real songs carry it; for others we ask our
//            server), else an Apple Music search. On a Mac, iPhone or iPad it asks to open
//            the Music app directly.
//   Spotify: the song's own Spotify page when our server can find it (needs the Spotify
//            keys, see src/worker.js), else a Spotify search.

const appleDevice = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const query = ({ title, artist }) => encodeURIComponent(`${title} ${artist}`);

function openInMusicApp(url) {
  if (!appleDevice) return url;
  const u = new URL(url);
  u.searchParams.set('app', 'music');
  return u.toString();
}

// The best link we have right now, without waiting.
export function linkNow(song, service) {
  if (service === 'spotify') return song.spotifyUrl || `https://open.spotify.com/search/${query(song)}`;
  return song.url ? openInMusicApp(song.url) : `https://music.apple.com/us/search?term=${query(song)}`;
}

// Looks up the song's exact page (once per song) and remembers it on the song.
// Resolves true if it found a better link than linkNow had.
//   Apple:   Apple's search, straight from your browser (our server gets turned away).
//   Spotify: our server's Spotify search if it has the keys; otherwise the song's Apple
//            or Deezer page is turned into its Spotify page by song.link (free, no key).
export async function findLink(song, service) {
  const key = service === 'spotify' ? 'spotifyUrl' : 'url';
  if (song[key]) return false;
  const tried = service === 'spotify' ? '_spotifyTried' : '_appleTried';
  song[tried] ||= (service === 'spotify' ? spotifyPage(song) : applePage(song)).catch(() => null);
  const url = await song[tried];
  if (!url) delete song[tried]; // try again next time (it may have been busy)
  if (!url || song[key]) return false;
  song[key] = url;
  return true;
}

const same = (a, b, squash) => squash(a) === squash(b);
const near = (a, b, squash) => squash(a).includes(squash(b)) || squash(b).includes(squash(a));
const bare = (s = '') => s.replace(/\s*[([].*?[)\]]/g, '');

async function applePage(song) {
  if (song.url) return song.url;
  const { searchApple, squash } = await import('./itunes.js');
  const sq = (x) => squash(bare(x));
  const results = await searchApple({ term: `${bare(song.title)} ${song.artist}`, entity: 'song', limit: '10' });
  const hit = results.find((r) => same(r.trackName, song.title, sq) && same(r.artistName, song.artist, sq))
    || results.find((r) => near(r.trackName, song.title, sq) && near(r.artistName, song.artist, sq));
  return hit?.trackViewUrl ? hit.trackViewUrl.replace('https://itunes.apple.com/', 'https://music.apple.com/').replace(/[?&]uo=\d+/, '') : null;
}

async function spotifyPage(song) {
  const ask = (params) => fetch(`/api/spotify?${new URLSearchParams(params)}`).then((r) => (r.ok ? r.json() : {})).then((j) => j.url || null);
  // 1. Our server's own Spotify search (only once the Spotify keys are added).
  const direct = await ask({ title: song.title, artist: song.artist }).catch(() => null);
  if (direct) return direct;
  // 2. song.link: give it the song's Apple Music (or Deezer) page, get back its Spotify page.
  const from = song.deezerUrl || song.url || await applePage(song).catch(() => null);
  if (!from) return null;
  try {
    const res = await fetch(`https://api.song.link/v1-alpha.1/links?${new URLSearchParams({ url: from, userCountry: 'US' })}`);
    if (res.ok) {
      const url = (await res.json()).linksByPlatform?.spotify?.url;
      if (url) return url;
    }
  } catch { /* song.link refused the browser: ask our server to ask it instead */ }
  return ask({ title: song.title, artist: song.artist, from }).catch(() => null);
}

// An artist's own page, for Music Matcher's "Artist's Profile" button.
export function artistLinkNow(artist, service) {
  const q = encodeURIComponent(artist.name);
  if (service === 'spotify') return artist.spotifyUrl || `https://open.spotify.com/search/${q}/artists`;
  return artist.appleUrl ? openInMusicApp(artist.appleUrl) : `https://music.apple.com/us/search?term=${q}`;
}

export async function findArtistLink(artist, service) {
  const key = service === 'spotify' ? 'spotifyUrl' : 'appleUrl';
  if (artist[key]) return false;
  try {
    if (service === 'spotify') {
      const res = await fetch(`/api/spotify?${new URLSearchParams({ artist: artist.name })}`);
      if (!res.ok) return false;
      const { url } = await res.json();
      if (!url) return false;
      artist.spotifyUrl = url;
    } else {
      const { searchApple, squash } = await import('./itunes.js');
      const results = await searchApple({ term: artist.name, entity: 'musicArtist', limit: '5' });
      const hit = results.find((r) => squash(r.artistName) === squash(artist.name)) || results[0];
      if (!hit?.artistLinkUrl) return false;
      artist.appleUrl = hit.artistLinkUrl.replace('https://itunes.apple.com/', 'https://music.apple.com/').replace(/\?.*$/, '');
    }
    return true;
  } catch {
    return false; // the search link stays
  }
}
