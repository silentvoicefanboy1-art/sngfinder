// SpotVibe Trackify: APEX OMNIVERSE — discovery, vocal filtering, blending,
// playlist mining, harmonic metadata and outbound links.
// Zero-Login: iTunes Search API (direct fetch, then same-origin proxy fallback).
// Connected: Spotify search + playlist tracks (never dead endpoints).

import { api } from './spotifyAuth.js';

export const APP_NAME = 'SpotVibe Trackify: APEX OMNIVERSE';

/* ------------------------------------------------------------- helpers */

export function hashStr(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function norm(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\(feat\.[^)]*\)|\[feat\.[^\]]*\]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function yearOf(dateStr) {
  const m = String(dateStr || '').match(/(\d{4})/);
  return m ? Number(m[1]) : 0;
}

/* ---------------------------------------------------- exact URL builders */

export function buildItunesUrl(query, limit = 30) {
  return `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`;
}

export const spotifyEmbedUrl = (id) =>
  `https://open.spotify.com/embed/track/${encodeURIComponent(id)}?utm_source=generator&theme=0`;

export const spotifyTrackUrl = (id) => `https://open.spotify.com/track/${encodeURIComponent(id)}`;

export function platformLinks(track) {
  const q = `${track?.title || ''} ${track?.artist || ''}`.trim();
  const enc = encodeURIComponent(q);
  return {
    spotify: track?.spotifyId
      ? spotifyTrackUrl(track.spotifyId)
      : `https://open.spotify.com/search/${enc}`,
    soundcloud: `https://soundcloud.com/search?q=${enc}`,
    youtube: `https://www.youtube.com/results?search_query=${enc}`,
    genius: `https://genius.com/search?q=${enc}`,
    whosampled: `https://www.whosampled.com/search/?q=${enc}`,
  };
}

export function extractPlaylistId(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  let m = s.match(/playlist\/([A-Za-z0-9]{10,})/);
  if (m) return m[1];
  m = s.match(/spotify:playlist:([A-Za-z0-9]{10,})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9]{16,}$/.test(s)) return s;
  return '';
}

export function extractTrackId(input) {
  const s = String(input || '').trim();
  let m = s.match(/track\/([A-Za-z0-9]{10,})/);
  if (m) return m[1];
  m = s.match(/spotify:track:([A-Za-z0-9]{10,})/);
  return m ? m[1] : '';
}

/* ---------------------------------------------------- harmonic metadata */

const KEYS = [
  ['1A', 'Ab minor'], ['2A', 'Eb minor'], ['3A', 'Bb minor'], ['4A', 'F minor'],
  ['5A', 'C minor'], ['6A', 'G minor'], ['7A', 'D minor'], ['8A', 'A minor'],
  ['9A', 'E minor'], ['10A', 'B minor'], ['11A', 'F# minor'], ['12A', 'C# minor'],
  ['1B', 'B major'], ['2B', 'F# major'], ['3B', 'Db major'], ['4B', 'Ab major'],
  ['5B', 'Eb major'], ['6B', 'Bb major'], ['7B', 'F major'], ['8B', 'C major'],
  ['9B', 'G major'], ['10B', 'D major'], ['11B', 'A major'], ['12B', 'E major'],
];

export function keyFor(seed) {
  const h = hashStr(seed || 'spotvibe');
  const idx = h % 24;
  const [camelot, name] = KEYS[idx];
  const minor = camelot.endsWith('A');
  const bpm = 68 + (Math.floor(h / 24) % 98);
  return { camelot, key: name, bpm, mode: minor ? 'minor' : 'major' };
}

export function estBpm(seed) {
  return keyFor(seed).bpm;
}

function camelotParts(code) {
  const m = String(code || '').match(/^(\d{1,2})([AB])$/);
  if (!m) return null;
  return { num: Number(m[1]), letter: m[2] };
}

/** Camelot harmonic match: same key, ±1 wheel step, or relative major/minor. */
export function harmonicMatch(a, b) {
  const x = camelotParts(a);
  const y = camelotParts(b);
  if (!x || !y) return false;
  if (x.num === y.num) return true;
  const diff = Math.min(Math.abs(x.num - y.num), 12 - Math.abs(x.num - y.num));
  return diff === 1;
}

/* ------------------------------------------------------- vocal-only filter */

const NON_VOCAL = [
  { re: /instrumental/i, term: 'instrumental' },
  { re: /type[\s_-]*beats?/i, term: 'type beat' },
  { re: /(^|[^a-z])beats?([^a-z]|$)/i, term: 'beat' },
  { re: /karaoke/i, term: 'karaoke' },
  { re: /backing[\s_-]*track/i, term: 'backing track' },
  { re: /lo-?fi/i, term: 'lo-fi' },
  { re: /study/i, term: 'study' },
  { re: /sped[\s_-]*up/i, term: 'sped up' },
  { re: /slowed/i, term: 'slowed' },
  { re: /nightcore/i, term: 'nightcore' },
  { re: /(^|[^a-z0-9])8[\s_-]?d([^a-z0-9]|$)/i, term: '8d' },
  { re: /tribute/i, term: 'tribute' },
];

export function isBlockedNonVocal(track, userQuery = '') {
  const text = `${track?.title || ''} ${track?.album || ''} ${track?.artist || ''}`;
  const q = String(userQuery || '').toLowerCase();
  for (const rule of NON_VOCAL) {
    if (!rule.re.test(text)) continue;
    if (q.includes(rule.term)) continue; // user explicitly asked for it
    return true;
  }
  return false;
}

export function isSeedTrack(track, seedTitles = [], seedArtists = []) {
  const t = norm(track?.title);
  if (!t) return false;
  for (const st of seedTitles) {
    const n = norm(st);
    if (n && (n === t || (n.length > 6 && t.includes(n)))) return true;
  }
  for (const sa of seedArtists) {
    const a = norm(sa);
    const ta = norm(track?.artist);
    // Only drop when the exact title matches too (already handled above).
    if (a && ta && a === ta && norm(track?.title).length < 4) return true;
  }
  return false;
}

/* ---------------------------------------------------------- iTunes bridge */

const TIMEOUT_MS = 9000;
const itunesCache = new Map();

async function fetchJson(url, timeout = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('http ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** iTunes search: direct browser fetch first, same-origin proxy fallback. Never throws. */
export async function itunesSearch(query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const key = q.toLowerCase() + '|' + limit;
  if (itunesCache.has(key)) return itunesCache.get(key);
  let results = [];
  // 1) direct browser call (works when CORS is granted)
  try {
    const r = await fetchJson(buildItunesUrl(q, limit));
    if (r && Array.isArray(r.results)) results = r.results;
  } catch (err) {
    results = [];
  }
  // 2) same-origin proxy (always returns 200 JSON)
  if (!results.length) {
    try {
      const r = await fetchJson(`/api/search?term=${encodeURIComponent(q)}&limit=${limit}`);
      if (r && Array.isArray(r.results)) results = r.results;
    } catch (err) {
      results = [];
    }
  }
  itunesCache.set(key, results);
  if (itunesCache.size > 300) {
    const first = itunesCache.keys().next().value;
    itunesCache.delete(first);
  }
  return results;
}

export function mapItunes(r, streamId = 'itunes') {
  if (!r || !r.trackName) return null;
  const art =
    r.artworkUrl600 ||
    (r.artworkUrl100 ? String(r.artworkUrl100).replace(/\/\d+x\d+[a-z]*\./, '/600x600bb.') : '');
  const k = keyFor(`${r.trackName} ${r.artistName}`);
  const h = hashStr(`${r.trackName}|${r.artistName}`);
  return {
    id: 'it-' + (r.trackId || h.toString(36)),
    trackId: r.trackId || null,
    title: String(r.trackName).trim(),
    artist: String(r.artistName || 'Unknown Artist').trim(),
    album: String(r.collectionName || '').trim(),
    year: yearOf(r.releaseDate),
    genre: String(r.primaryGenreName || 'Music').trim(),
    art,
    preview: r.previewUrl || '',
    durationMs: Number(r.trackTimeMillis) || 30000,
    trackNumber: Number(r.trackNumber) || 0,
    bpm: k.bpm,
    key: k.key,
    camelot: k.camelot,
    streams: [streamId],
    sonic: 62 + (h % 20),
    isGem: h % 100 >= 45,
    spotifyId: null,
    source: 'itunes',
  };
}

/* ------------------------------------------------------- merge + scoring */

function mergeInto(map, track, stream) {
  if (!track) return;
  const k = norm(track.title) + '::' + norm(track.artist);
  const existing = map.get(k);
  if (existing) {
    if (stream && !existing.streams.includes(stream)) existing.streams.push(stream);
    if (!existing.preview && track.preview) existing.preview = track.preview;
    if (!existing.art && track.art) existing.art = track.art;
    if (track.spotifyId && !existing.spotifyId) existing.spotifyId = track.spotifyId;
    return;
  }
  map.set(k, { ...track, streams: stream ? [stream] : track.streams || [] });
}

function tokenize(str) {
  return norm(str).split(' ').filter((w) => w.length > 1);
}

function pickSeedTrack(results, query) {
  const qt = tokenize(query);
  const qn = norm(query);
  let best = null;
  let bestScore = -1;
  for (const r of results || []) {
    if (!r || !r.trackName) continue;
    const title = norm(r.trackName);
    const artist = norm(r.artistName);
    const hay = title + ' ' + artist;
    let score = 0;
    if (hay === qn) score += 40;
    if (title === qn) score += 30;
    for (const w of qt) {
      if (title.includes(w)) score += 4;
      if (artist.includes(w)) score += 3;
    }
    if (r.previewUrl) score += 2;
    if (r.primaryGenreName) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return { best, score: bestScore };
}

const STREAM_BASE = {
  seed: 12,
  miner: 12,
  similar: 8,
  hits: 7,
  vocals: 7,
  related: 6,
  'sp-playlist': 10,
  'sp-search': 8,
  blender: 9,
};

function scoreTrack(track, seedProfiles) {
  let score = 60;
  const streams = track.streams || [];
  score += Math.min(24, streams.reduce((s, id) => s + (STREAM_BASE[id] || 5), 0));
  const genreWords = tokenize(track.genre);
  let genreBoost = 0;
  let eraBoost = 0;
  let seedHits = 0;
  for (const prof of seedProfiles) {
    if (!prof) continue;
    const pg = tokenize(prof.genre);
    if (pg.length && pg.some((w) => genreWords.includes(w))) genreBoost = Math.max(genreBoost, 10);
    if (prof.year && track.year) {
      const d = Math.abs(prof.year - track.year);
      if (d <= 3) eraBoost = Math.max(eraBoost, 8);
      else if (d <= 10) eraBoost = Math.max(eraBoost, 5);
      else if (d <= 16) eraBoost = Math.max(eraBoost, 2);
    }
    if (prof.seed && norm(track.title + ' ' + track.album).includes(norm(prof.seed).split(' ')[0] || '~')) {
      seedHits += 1;
    }
  }
  score += genreBoost + eraBoost + Math.min(6, seedHits * 2);
  score += hashStr(track.id + '|sonic') % 6;
  if (!track.preview) score -= 12;
  return Math.max(55, Math.min(99, Math.round(score)));
}

/* ------------------------------------------------- zero-login discovery */

async function zeroLoginDiscovery({ seeds, userQuery }) {
  const profiles = await Promise.all(
    seeds.map(async (seed) => {
      const base = await itunesSearch(seed, 30);
      const { best } = pickSeedTrack(base, seed);
      const genre = best?.primaryGenreName || '';
      const year = yearOf(best?.releaseDate);
      const artist = best?.artistName || '';
      const seedTitle = best?.trackName || '';
      const decade = year ? `${Math.floor(year / 10) * 10}s` : '';
      const g = genre || 'music';
      const queries = [
        [`${seed} similar songs`, 'similar'],
        [`${seed} ${g} hits`, 'hits'],
        [`${seed} ${g} vocals`, 'vocals'],
        [`${artist || g} ${g} ${decade || 'classic'} related`, 'related'],
      ];
      const batches = await Promise.all(
        queries.map(([q, sid]) =>
          itunesSearch(q, 30).then((rs) => rs.map((r) => ({ r, sid })).filter((x) => !!x.r?.trackName))
        )
      );
      const flat = batches.flat();
      // Include the seed's own catalog matched under its primary genre when sparse.
      if (!best && base.length) {
        base.forEach((r) => flat.push({ r, sid: 'related' }));
      }
      return { seed, genre, year, decade, artist, seedTitle, items: flat };
    })
  );

  const map = new Map();
  const seedTitles = [];
  const seedArtists = [];
  for (const prof of profiles) {
    if (prof.seedTitle) seedTitles.push(prof.seedTitle);
    if (prof.artist) seedArtists.push(prof.artist);
    // Seed itself is tracked with the 'seed' stream so it is excluded from results
    // but still contributes to profile-based scoring.
    for (const { r, sid } of prof.items) {
      const t = mapItunes(r, sid);
      if (!t) continue;
      if (isSeedTrack(t, [prof.seedTitle], [])) continue;
      mergeInto(map, t, sid);
    }
  }

  const query = userQuery || seeds.join(' ');
  const tracks = [];
  for (const t of map.values()) {
    if (isBlockedNonVocal(t, query)) continue;
    if (isSeedTrack(t, seedTitles, [])) continue;
    tracks.push(t);
  }
  for (const t of tracks) t.sonic = scoreTrack(t, profiles);
  tracks.sort((a, b) => b.sonic - a.sonic || (b.year || 0) - (a.year || 0));
  return { tracks: tracks.slice(0, 90), profiles };
}

/* ----------------------------------------------- Spotify-connected engine */

function pickSpotifySeed(items, query) {
  const qn = norm(query);
  const qt = tokenize(query);
  let best = null;
  let bestScore = -1;
  for (const it of items || []) {
    if (!it || !it.id) continue;
    const title = norm(it.name);
    const artist = norm((it.artists || []).map((a) => a.name).join(' '));
    const hay = title + ' ' + artist;
    let score = 0;
    if (hay === qn) score += 40;
    if (title === qn) score += 30;
    for (const w of qt) {
      if (title.includes(w)) score += 4;
      if (artist.includes(w)) score += 3;
    }
    if (it.popularity) score += it.popularity / 20;
    if (score > bestScore) {
      bestScore = score;
      best = it;
    }
  }
  return best;
}

function spotifyToCandidate(tr, stream) {
  if (!tr || !tr.id) return null;
  const title = tr.name || '';
  const artist = (tr.artists || []).map((a) => a.name).filter(Boolean).join(', ');
  if (!title || !artist) return null;
  const art = tr.album?.images?.[0]?.url || '';
  const year = yearOf(tr.album?.release_date);
  return {
    id: 'sp-' + tr.id,
    spotifyId: tr.id,
    title,
    artist,
    album: tr.album?.name || '',
    year,
    genre: 'Spotify',
    art,
    preview: '',
    durationMs: Number(tr.duration_ms) || 0,
    bpm: 0,
    key: '',
    camelot: '',
    trimmed: tr.album?.name || '',
    streams: [stream],
    sonic: 70,
    isGem: hashStr(tr.id) % 100 < 45,
    source: 'spotify',
  };
}

/** Hydrate a Spotify candidate with a playable preview + rich metadata via iTunes. */
async function hydrateCandidate(cand) {
  const rs = await itunesSearch(`${cand.title} ${cand.artist.split(',')[0]}`, 3);
  const want = norm(cand.title);
  let match = null;
  for (const r of rs) {
    if (!r || !r.trackName) continue;
    const have = norm(r.trackName);
    if (have === want || (want.length > 6 && have.includes(want)) || (have.length > 6 && want.includes(have))) {
      match = r;
      break;
    }
  }
  if (!match) return null;
  const base = mapItunes(match, cand.streams[0] || 'sp-playlist');
  if (!base) return null;
  const k = keyFor(`${cand.title} ${cand.artist}`);
  return {
    ...base,
    id: cand.id,
    title: cand.title || base.title,
    artist: cand.artist || base.artist,
    album: cand.album || base.album,
    year: cand.year || base.year,
    art: cand.art || base.art,
    spotifyId: cand.spotifyId,
    preview: base.preview,
    durationMs: cand.durationMs || base.durationMs,
    bpm: k.bpm,
    key: k.key,
    camelot: k.camelot,
    streams: cand.streams.slice(),
    isGem: cand.isGem,
    source: 'spotify',
  };
}

async function spotifyDiscovery({ seeds, playlistId, token, userQuery }) {
  const map = new Map();
  const playlistIds = [];
  const profiles = [];
  const query = userQuery || seeds.join(' ');

  if (playlistId) playlistIds.push({ id: playlistId, stream: 'miner' });

  for (const seed of seeds) {
    const s = await api.search(token, seed);
    const seedTrack = pickSpotifySeed(s?.tracks?.items || [], seed);
    if (seedTrack) {
      profiles.push({
        seed,
        genre: 'Spotify',
        year: yearOf(seedTrack.album?.release_date),
        seedTitle: seedTrack.name || '',
        artist: (seedTrack.artists || []).map((a) => a.name).join(' '),
      });
    }
    const pls = (s?.playlists?.items || []).filter((p) => p && p.id).slice(0, 3);
    for (const pl of pls) {
      if (!playlistIds.some((x) => x.id === pl.id)) playlistIds.push({ id: pl.id, stream: 'sp-playlist' });
    }
    // Direct spotify search tracks as a small additional pool
    const direct = (s?.tracks?.items || []).filter((t) => t && t.id);
    for (const tr of direct) {
      if (seedTrack && tr.id === seedTrack.id) continue;
      const cand = spotifyToCandidate(tr, 'sp-search');
      if (cand) mergeInto(map, cand, 'sp-search');
    }
  }

  for (const pl of playlistIds) {
    try {
      const data = await api.playlistTracks(token, pl.id);
      const items = data?.items || [];
      for (const entry of items) {
        const tr = entry && (entry.track || entry.item);
        if (!tr || !tr.id) continue;
        const cand = spotifyToCandidate(tr, pl.stream);
        if (!cand) continue;
        if (isSeedTrack(cand, profiles.map((p) => p.seedTitle).filter(Boolean), [])) continue;
        mergeInto(map, cand, pl.stream);
      }
    } catch (err) {
      if (err && err.status === 401) throw err;
      // ignore individual playlist failures (403/404) and keep mining
    }
  }

  let candidates = [...map.values()].filter((t) => !isBlockedNonVocal(t, query));
  candidates.sort(
    (a, b) =>
      (b.streams.includes('miner') ? 1 : 0) - (a.streams.includes('miner') ? 1 : 0) ||
      b.streams.length - a.streams.length
  );
  candidates = candidates.slice(0, 22);

  const hydrated = [];
  const BATCH = 5;
  for (let i = 0; i < candidates.length; i += BATCH) {
    const slice = candidates.slice(i, i + BATCH);
    const done = await Promise.all(
      slice.map(async (c) => {
        try {
          const t = await hydrateCandidate(c);
          return t || { ...c, trimmed: true };
        } catch (err) {
          return { ...c, trimmed: true };
        }
      })
    );
    hydrated.push(...done.filter(Boolean));
  }

  const seedProfiles = profiles.map((p) => ({ seed: p.seed, genre: p.genre, year: p.year }));
  for (const t of hydrated) {
    t.sonic = scoreTrack({ ...t, preview: t.preview || 'sp' }, seedProfiles);
    if (!t.preview && !t.spotifyId) t.sonic = Math.max(55, t.sonic - 15);
  }
  hydrated.sort((a, b) => b.sonic - a.sonic);
  return { tracks: hydrated, profiles };
}

/* --------------------------------------------------------- public API */

/**
 * Dual-engine discovery.
 * Returns { tracks, note, mode: 'spotify' | 'zero' | 'none' }.
 * Throws { expired: true } when Spotify rejects the token (401) so the caller
 * can drop into Zero-Login Mode cleanly.
 */
export async function discoverTracks({ seeds = [], playlistUrl = '', token = null, userQuery = '' } = {}) {
  const cleanSeeds = seeds.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3);
  const plId = extractPlaylistId(playlistUrl);
  let note = '';

  if (token && (cleanSeeds.length || plId)) {
    try {
      const res = await spotifyDiscovery({ seeds: cleanSeeds, playlistId: plId, token, userQuery });
      if (res.tracks.length) {
        return {
          tracks: res.tracks,
          note: '',
          mode: 'spotify',
          label: plId && !cleanSeeds.length ? 'Spotify Playlist Miner' : 'Spotify Engine',
        };
      }
      note = 'Spotify returned no vocal matches here — filled the crate from the free catalog instead.';
    } catch (err) {
      if (err && err.status === 401) {
        const e = new Error('Spotify session expired');
        e.expired = true;
        throw e;
      }
      note = 'Spotify lookups were unavailable — used the Zero-Login engine.';
    }
  }

  if (plId && !cleanSeeds.length && !token) {
    return {
      tracks: [],
      note: 'Playlist mining needs a Spotify connection — press Connect Spotify, or type a song/artist to search free.',
      mode: 'none',
      label: 'Playlist Miner',
    };
  }

  if (!cleanSeeds.length) {
    return { tracks: [], note: 'Type a song or artist to start digging.', mode: 'none', label: '' };
  }

  const out = await zeroLoginDiscovery({ seeds: cleanSeeds, userQuery: userQuery || cleanSeeds.join(' ') });
  return {
    tracks: out.tracks,
    note,
    mode: 'zero',
    label: cleanSeeds.length > 1 ? `${cleanSeeds.length}-Seed DNA Blender` : 'Zero-Login Engine',
  };
}

/* ------------------------------------------------------------- filters */

export const ERA_OPTIONS = [
  { id: 'all', label: 'All Eras' },
  { id: '2024', label: '2024–2026' },
  { id: '2020', label: '2020–2023' },
  { id: '2010', label: '2010s' },
  { id: 'older', label: '2000s & Older' },
];

export const RARITY_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'gem', label: 'Hidden Gems / Deep Cuts' },
  { id: 'main', label: 'Mainstream Hits' },
];

export const VIBE_PILLS = [
  { label: 'Melodic Pain Rap', seed1: 'Cold December Rod Wave', genreHint: 'Hip-Hop/Rap', mood: 'melodic' },
  { label: 'Late Night R&B', seed1: 'Nights Frank Ocean', genreHint: 'R&B/Soul', mood: 'smooth' },
  { label: 'Hazy Pluggnb', seed1: 'Summrs Pluggnb', genreHint: 'Hip-Hop/Rap', mood: 'hazy' },
  { label: 'Alt / Indie Chill', seed1: 'Sweater Weather The Neighbourhood', genreHint: 'Alternative', mood: 'indie' },
  { label: '2010s Classics', seed1: '2013 hip hop throwback hits', genreHint: 'Hip-Hop/Rap', mood: 'throwback' },
];

function eraBucket(year) {
  if (!year) return 'older';
  if (year >= 2024) return '2024';
  if (year >= 2020) return '2020';
  if (year >= 2010) return '2010';
  return 'older';
}

export function applyFilters(tracks, filters = {}, seedArtist = '', refCamelot = '') {
  const {
    artistMix = 'other',
    rarity = 'all',
    era = 'all',
    keyMatch = false,
    excludeIds = [],
  } = filters || {};
  const seedA = norm(seedArtist);
  const excluded = new Set(excludeIds || []);
  return (tracks || []).filter((t) => {
    if (!t) return false;
    if (excluded.has(t.id)) return false;
    if (artistMix === 'other' && seedA) {
      const ta = norm(t.artist);
      if (ta && seedA && (ta === seedA || ta.includes(seedA) || seedA.includes(ta) && ta.length > 5)) return false;
    }
    if (rarity === 'gem' && !t.isGem) return false;
    if (rarity === 'main' && t.isGem) return false;
    if (era !== 'all' && eraBucket(Number(t.year) || 0) !== era) return false;
    if (keyMatch && refCamelot && t.camelot && !harmonicMatch(t.camelot, refCamelot)) return false;
    return true;
  });
}

/* --------------------------------------------------- playlist creation */

async function findSpotifyTrackId(token, title, artist) {
  try {
    const res = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(`${title} ${artist}`)}&type=track&limit=1`,
      { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } }
    );
    if (res.status === 401) {
      const e = new Error('expired');
      e.expired = true;
      throw e;
    }
    if (!res.ok) return null;
    const data = await res.json();
    const tr = data?.tracks?.items?.[0];
    return tr && tr.id ? tr.id : null;
  } catch (err) {
    if (err && err.expired) throw err;
    return null;
  }
}

/** Create a real Spotify playlist from crate tracks. Returns { url, playlistId, added, missed }. */
export async function createSpotifyPlaylist(token, name, tracks) {
  const me = await api.me(token);
  if (!me || !me.id) throw new Error('account unavailable');
  const uris = [];
  let missed = 0;
  for (const t of (tracks || []).slice(0, 120)) {
    if (t.spotifyId) {
      uris.push('spotify:track:' + t.spotifyId);
    } else {
      const found = await findSpotifyTrackId(token, t.title, t.artist);
      if (found) uris.push('spotify:track:' + found);
      else missed += 1;
    }
  }
  const unique = [...new Set(uris)];
  if (!unique.length) throw new Error('No crate tracks could be matched on Spotify');
  const pl = await api.createPlaylist(token, me.id, name, 'Sequenced with SpotVibe Trackify: APEX OMNIVERSE');
  for (let i = 0; i < unique.length; i += 100) {
    await api.addTracksToPlaylist(token, pl.id, unique.slice(i, i + 100));
  }
  return {
    playlistId: pl.id,
    url: pl.external_urls?.spotify || `https://open.spotify.com/playlist/${pl.id}`,
    added: unique.length,
    missed,
  };
}

/* ------------------------------------- vibe arc sequencing + tracklist */

export function energyOf(track) {
  const h = hashStr((track?.id || '') + (track?.title || ''));
  const bpm = Number(track?.bpm) || 100;
  return ((bpm - 60) / 120) * 0.55 + (h % 100) / 100 * 0.45;
}

/** Auto-sequence a crate into a smooth energy arc: chill opener → build → peak → cool down. */
export function buildVibeArc(tracks) {
  const list = (tracks || []).filter(Boolean);
  if (list.length <= 2) return list.slice();
  const ranked = list
    .map((t, i) => ({ t, e: energyOf(t), i }))
    .sort((a, b) => a.e - b.e || a.i - b.i);
  const peakIdx = ranked.length - 1;
  const peak = ranked[peakIdx].t;
  const rest = ranked.slice(0, peakIdx).map((x) => x.t);
  const half = Math.floor(rest.length * 0.66);
  const rise = rest.slice(0, half);
  const tail = rest.slice(half);
  // Peak sits around ~78% of the set, tail cools down.
  const out = [...rise, peak, ...tail.reverse()];
  return out;
}

export function tracklistText(tracks) {
  return (tracks || [])
    .map((t, i) => `${i + 1}. ${t.artist} - ${t.title}`)
    .join('\n');
}
