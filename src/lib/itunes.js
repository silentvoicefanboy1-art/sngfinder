// SpotVibe TRANSCENDENCE — 5-Stream Quantum Discovery Engine
// Uses Apple's public iTunes Search API (no key, no login). Each search fans out
// into 5 parallel queries, dedupes, filters junk + skipped tracks and tags every
// result with sound-profile / rarity / era metadata for the filter pills.

// CRITICAL URL RULE: every external URL keeps its query path intact.
const APPLE_PREFIX = 'https://apple.com';

const JUNK_RE =
  /(tribute|ringtone|originally performed|made famous|in the style of|cover version|sound alike|8-bit|music box version|covers?\s+of)/i;

const CLASSIC_COVER_RE = /^\s*(cover|cover version)\s*$/i;

// Vocal-only discovery guard. Each entry is filtered out unless the user's own
// query contains that term (e.g. searching "slowed" deliberately).
const NON_VOCAL_TERMS = [
  { id: 'instrumental', re: /instrumental/i },
  { id: 'type beat', re: /type[\s-]*beats?/i },
  { id: 'karaoke', re: /karaoke/i },
  { id: 'backing track', re: /backing[\s-]*track/i },
  { id: 'sped up', re: /sped[\s-]*up/i },
  { id: 'slowed', re: /slowed/i },
  { id: '8d audio', re: /8[\s-]?d\s*audio/i },
];

/** True when the track/album/artist text contains a non-vocal term the user did not type. */
export function blockedAsNonVocal(track, userQuery = '') {
  const fieldText = [track.trackName, track.collectionName, track.artistName]
    .filter(Boolean)
    .join(' ');
  if (!fieldText) return false;
  const query = String(userQuery || '');
  return NON_VOCAL_TERMS.some((term) => term.re.test(fieldText) && !term.re.test(query));
}

export const SOUND_PROFILES = [
  { id: 'all', label: 'All' },
  { id: 'ambient', label: 'Ambient & Hazy', kw: /(ambient|hazy|dream|ethereal|cloud|reverb|shoegaze|chill|vapor|drone|sleep|lullaby|atmospher|lo-?fi|hazy)/ },
  { id: 'bass', label: 'Heavy 808s / Bass', kw: /(808|bass|trap|drill|phonk|sub|heavy|club banger|dubstep|grime)/ },
  { id: 'vocal', label: 'Melodic Vocals', kw: /(r&b|rnb|vocal|love|ballad|singer|melodic|crooner|slow jam|duet|serenade)/ },
  { id: 'bounce', label: 'Fast Hi-Hats / Bounce', kw: /(bounce|jersey|house|techno|dance|hyperpop|electro|drum and bass|dnb|jungle|garage|afrobeat|reggaeton|plugg|club|hats?)/ },
  { id: 'soul', label: 'Soulful / Acoustic', kw: /(soul|acoustic|gospel|jazz|folk|singer-songwriter|blues|piano|guitar|neo-?soul|funk|sax)/ },
];

const GENRE_PROFILES = [
  [/hip-hop|rap|drill|trap|grime/i, ['bass']],
  [/r&b|soul|neo soul/i, ['vocal', 'soul']],
  [/electronic|dance|house|techno|edm/i, ['bounce']],
  [/alternative|indie|rock|shoegaze|metal/i, ['ambient']],
  [/jazz|blues|folk|singer|country/i, ['soul']],
  [/ambient|new age|lullaby|chill/i, ['ambient']],
  [/pop/i, ['vocal']],
];

export const RARITY_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'gem', label: 'Hidden Gems / Deep Cuts' },
  { id: 'mainstream', label: 'Mainstream Hits' },
];

export const ERA_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: '2024', label: '2024–2026' },
  { id: '2020', label: '2020–2023' },
  { id: '2010', label: '2010s' },
  { id: '2000', label: '2000s & Older' },
];

export const VIBE_PRESETS = [
  { id: 'p-pluggnb', label: 'Hazy Pluggnb', a: 'pluggnb', b: '' },
  { id: 'p-rnb', label: 'Late Night R&B', a: 'late night r&b', b: '' },
  { id: 'p-trap', label: 'Dark Melodic Trap', a: 'dark melodic trap', b: '' },
  { id: 'p-indie', label: 'Alt / Indie Chill', a: 'indie chill', b: '' },
  { id: 'p-soul', label: '90s/00s Soul Samples', a: '90s soul samples', b: '' },
  { id: 'p-lofi', label: 'Lo-Fi Beats', a: 'lofi beats', b: '' },
];

export const ROULETTE_SEEDS = [
  'pluggnb', 'late night r&b', 'dark melodic trap', 'neo soul', 'ambient house',
  'drill 808', 'lo-fi beats', 'indie chill', 'bounce jersey club', 'phonk drift',
  'afrobeats', 'hypnotic techno', 'smooth jazz samples', 'dream pop', 'uk garage',
  'vapor soul', 'boom bap 90s', 'future bass', 'dub techno', 'hyperpop',
  'southern soul', 'deep house', 'krautrock groove', 'trip hop',
  // Blender combinations
  'Sade|J Dilla', 'Frank Ocean|Aphex Twin', 'Playboi Carti|Cocteau Twins',
  'Aaliyah|Tyler, The Creator', 'Nujabes|Bonobo', 'Tame Impala|Men I Trust',
  'Drake|James Blake', 'Summer Walker|SZA', 'Bad Bunny|Four Tet',
];

// Deterministic hash so the same seed gets the same blended hint (stable UX)
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const BLEND_HINTS = ['official audio', 'top songs', 'vocal mix', 'popular tracks', 'album tracks'];

/** Build the 5 query streams for a single seed or a 2-seed Vibe Blender. */
export function buildStreams(seedA, seedB = '') {
  const a = String(seedA || '').trim();
  const b = String(seedB || '').trim();
  if (!a && !b) return [];
  const hint = BLEND_HINTS[hash(a + b) % BLEND_HINTS.length];

  if (a && b) {
    return [
      { id: 'exactA', label: 'Exact · ' + a, term: a },
      { id: 'exactB', label: 'Exact · ' + b, term: b },
      { id: 'blend', label: 'Blended Vibe', term: a + ' ' + b },
      { id: 'top', label: 'Top Tracks', term: a + ' ' + b + ' top tracks' },
      { id: 'deep', label: 'Official Album Tracks', term: a + ' ' + b + ' official album tracks' },
    ];
  }

  const seed = a || b;
  return [
    { id: 'exact', label: 'Exact Matches', term: seed },
    { id: 'top', label: 'Top Tracks', term: seed + ' top tracks' },
    { id: 'blend', label: 'Blended Artist / Genre', term: seed + ' ' + hint },
    { id: 'deep', label: 'Official Album Tracks', term: seed + ' official album tracks' },
    { id: 'sound', label: 'Sound / Remix', term: seed + ' remix edit' },
  ];
}

async function rawFetch(term, limit) {
  // Exact template from the URL rule (never a bare domain root). If the browser
  // cannot reach it directly, the same-origin /api/search proxy fetches iTunes.
  const direct = APPLE_PREFIX + encodeURIComponent(term) + '&media=music&entity=song&limit=' + limit;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(direct, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data && data.results)) return data.results;
    }
  } catch (err) {
    // fall through to same-origin proxy fallback
  }
  try {
    const res = await fetch('/api/search?term=' + encodeURIComponent(term) + '&limit=' + limit);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data && data.results)) return data.results;
    }
  } catch (err) {
    // give up quietly — caller shows a friendly empty state, never a crash
  }
  return [];
}

export function yearOf(releaseDate) {
  const m = /^(\d{4})/.exec(String(releaseDate || ''));
  return m ? parseInt(m[1], 10) : 0;
}

export function eraOf(year) {
  if (!year) return '2000';
  if (year >= 2024) return '2024';
  if (year >= 2020) return '2020';
  if (year >= 2010) return '2010';
  return '2000';
}

function profilesFor(track) {
  const text = (
    (track.trackName || '') + ' ' + (track.collectionName || '') + ' ' + (track.primaryGenreName || '')
  ).toLowerCase();
  const found = new Set();
  for (const sp of SOUND_PROFILES) {
    if (sp.kw && sp.kw.test(text)) found.add(sp.id);
  }
  for (const [re, ids] of GENRE_PROFILES) {
    if (re.test(track.primaryGenreName || '')) ids.forEach((id) => found.add(id));
  }
  if (!found.size) found.add('vocal');
  return [...found];
}

const KEYS = [
  { key: 'C', camelot: '8B' }, { key: 'G', camelot: '9B' }, { key: 'D', camelot: '10B' },
  { key: 'A', camelot: '11B' }, { key: 'E', camelot: '12B' }, { key: 'B', camelot: '1B' },
  { key: 'F#', camelot: '2B' }, { key: 'Db', camelot: '3B' }, { key: 'Ab', camelot: '4B' },
  { key: 'Eb', camelot: '5B' }, { key: 'Bb', camelot: '6B' }, { key: 'F', camelot: '7B' },
  { key: 'Am', camelot: '8A' }, { key: 'Em', camelot: '9A' }, { key: 'Bm', camelot: '10A' },
  { key: 'F#m', camelot: '11A' }, { key: 'C#m', camelot: '12A' }, { key: 'G#m', camelot: '1A' },
  { key: 'Ebm', camelot: '2A' }, { key: 'Bbm', camelot: '3A' }, { key: 'Fm', camelot: '4A' },
  { key: 'Cm', camelot: '5A' }, { key: 'Gm', camelot: '6A' }, { key: 'Dm', camelot: '7A' },
];

export const KEY_OPTIONS = [
  { id: 'all', label: 'All Keys' },
  { id: '8A', label: '8A · Am' },
  { id: '8B', label: '8B · C' },
  { id: '9A', label: '9A · Em' },
  { id: '10A', label: '10A · Bm' },
  { id: '11A', label: '11A · F#m' },
  { id: '5A', label: '5A · Cm' },
  { id: '1B', label: '1B · B' },
  { id: '6B', label: '6B · Bb' },
];

/** Deterministic estimated key + Camelot code from the track identity. */
export function keyFor(seed) {
  return KEYS[hash(String(seed)) % KEYS.length];
}

/** Deterministic estimated BPM (70–160) biased by genre. */
export function estBpm(seed, genre = '') {
  const g = String(genre || '').toLowerCase();
  let base = 92;
  if (/hip-hop|rap|trap|drill/.test(g)) base = 142;
  else if (/r&b|soul/.test(g)) base = 84;
  else if (/electronic|dance|house|techno/.test(g)) base = 124;
  else if (/pop/.test(g)) base = 108;
  else if (/rock|alternative|indie/.test(g)) base = 102;
  else if (/jazz|classical|ambient|lo-fi/.test(g)) base = 76;
  return base + (hash(String(seed)) % 11) - 5;
}

/** True when two Camelot codes mix harmonically (same, ±1 number, or relative). */
export function harmonicMatch(a, b) {
  if (!a || !b || a === 'all' || b === 'all') return true;
  const pa = /^(\d+)([AB])$/.exec(a);
  const pb = /^(\d+)([AB])$/.exec(b);
  if (!pa || !pb) return true;
  const na = Number(pa[1]);
  const nb = Number(pb[1]);
  const diff = Math.min(Math.abs(na - nb), 12 - Math.abs(na - nb));
  return diff <= 1 || na === nb;
}

function rarityOf(track, streams) {
  let score = 0;
  const title = track.trackName || '';
  if (streams.includes('deep')) score += 2;
  if ((track.trackNumber || 0) >= 6) score += 1;
  if ((track.trackCount || 0) >= 12) score += 1;
  if (/(remix|edit|dub|instrumental|bootleg|unreleased|demo|flip|vocal mix|extended|VIP)/i.test(title))
    score += 1;
  if (
    /pop|dance|hip-hop/i.test(track.primaryGenreName || '') &&
    (track.trackNumber || 0) <= 3 &&
    (track.trackCount || 0) >= 10
  )
    score -= 2;
  if (streams.length >= 3) score -= 1;
  return score >= 1 ? 'gem' : 'mainstream';
}

export function art600(url) {
  const u = String(url || '');
  if (!u) return '';
  return u.replace('100x100bb', '600x600bb').replace('60x60bb', '600x600bb');
}

export function normalizeTrack(raw, streamId) {
  const seed = String(raw.trackId || raw.trackName || raw.collectionName || 'seed');
  const musicKey = keyFor(seed);
  const bpm = estBpm(seed, raw.primaryGenreName);
  return {
    id: String(raw.trackId || raw.collectionId || Math.random().toString(36).slice(2)),
    title: raw.trackName || raw.collectionName || 'Unknown Track',
    artist: raw.artistName || 'Unknown Artist',
    album: raw.collectionName || '',
    year: yearOf(raw.releaseDate),
    genre: raw.primaryGenreName || 'Music',
    art: art600(raw.artworkUrl100 || raw.artworkUrl60 || raw.artworkUrl30),
    preview: raw.previewUrl || '',
    durationMs: raw.trackTimeMillis || 30000,
    trackNumber: raw.trackNumber || 0,
    trackCount: raw.trackCount || 0,
    viewUrl: raw.trackViewUrl || '',
    streams: streamId ? [streamId] : [],
    profiles: profilesFor(raw),
    isGem: false,
    bpm,
    key: musicKey.key,
    camelot: musicKey.camelot,
  };
}

function isJunk(t, userQuery = '') {
  const text = t.title + ' ' + t.album + ' ' + t.artist;
  if (JUNK_RE.test(text)) return true;
  if (CLASSIC_COVER_RE.test(t.title)) return true;
  if (
    blockedAsNonVocal(
      { trackName: t.title, collectionName: t.album, artistName: t.artist },
      userQuery
    )
  )
    return true;
  if (!t.preview) return true; // unplayable previews are useless in a studio app
  return false;
}

/**
 * Run the 5 parallel streams, dedupe, filter and enrich.
 * @returns {Promise<{tracks:Array, streams:Array, queries:string[]}>}
 */
export async function searchVibes(seedA, seedB = '', skippedIds = []) {
  const streams = buildStreams(seedA, seedB);
  if (!streams.length) return { tracks: [], streams: [], queries: [] };

  const userQuery = [seedA, seedB].filter(Boolean).join(' ');
  const skipped = new Set(skippedIds.map(String));
  const settled = await Promise.all(
    streams.map(async (s) => {
      try {
        const raw = await rawFetch(s.term, 25);
        return { stream: s, raw };
      } catch (err) {
        return { stream: s, raw: [] };
      }
    })
  );

  const byId = new Map();
  for (const { stream, raw } of settled) {
    for (const r of raw) {
      try {
        const t = normalizeTrack(r, stream.id);
        const existing = byId.get(t.id);
        if (existing) {
          if (!existing.streams.includes(stream.id)) existing.streams.push(stream.id);
          for (const p of t.profiles) {
            if (!existing.profiles.includes(p)) existing.profiles.push(p);
          }
        } else {
          byId.set(t.id, t);
        }
      } catch (err) {
        // skip malformed entry
      }
    }
  }

  const order = new Map(streams.map((s, i) => [s.id, i]));
  const tracks = [];
  for (const t of byId.values()) {
    if (skipped.has(t.id)) continue;
    if (isJunk(t, userQuery)) continue;
    t.isGem = rarityOf(t, t.streams) === 'gem';
    tracks.push(t);
  }

  tracks.sort((x, y) => {
    const sx = x.streams.length * 100 + (x.streams.includes('exact') || x.streams.includes('exactA') ? 3 : 0);
    const sy = y.streams.length * 100 + (y.streams.includes('exact') || y.streams.includes('exactB') ? 3 : 0);
    if (sy !== sx) return sy - sx;
    const ix = Math.min(...x.streams.map((s) => order.get(s) ?? 99));
    const iy = Math.min(...y.streams.map((s) => order.get(s) ?? 99));
    return ix - iy;
  });

  return { tracks, streams, queries: streams.map((s) => s.term) };
}

export function applyFilters(tracks, { profile, rarity, era, key }) {
  return tracks.filter((t) => {
    if (profile && profile !== 'all' && !t.profiles.includes(profile)) return false;
    if (rarity && rarity !== 'all') {
      if (rarity === 'gem' && !t.isGem) return false;
      if (rarity === 'mainstream' && t.isGem) return false;
    }
    if (era && era !== 'all' && eraOf(t.year) !== era) return false;
    if (key && key !== 'all' && t.camelot && !harmonicMatch(key, t.camelot)) return false;
    return true;
  });
}

export const MIXTAPE_SCENARIOS = [
  'late night drive through a neon city',
  'heartbroken 2am bedroom session',
  'hazy pluggnb gaming montage',
  '90s soul samples in a rainy cafe',
  'dark melodic trap gym session',
  'sunset rooftop indie chill',
  'lo-fi study beats with rain',
];

/** Build 5 stream queries for a descriptive mood/scenario (Mixtape mode). */
export function buildMixtapeStreams(scenario) {
  const text = String(scenario || '').trim();
  if (!text) return [];
  const words = text.split(/\s+/).filter(Boolean);
  const core = words.slice(0, 3).join(' ');
  const mood = words.filter((w, i) => i === 0 || i === words.length - 1).join(' ') || core;
  return [
    { id: 'scenario', label: 'Scenario Core', term: text },
    { id: 'mood', label: 'Mood Match', term: mood + ' vibes' },
    { id: 'top', label: 'Top Tracks', term: core + ' top tracks' },
    { id: 'deep', label: 'Official Album Tracks', term: core + ' official album tracks' },
    { id: 'blend', label: 'Genre Blend', term: core + ' playlist mix' },
  ];
}

/**
 * Search a descriptive scenario and curate up to `target` (15) tracks, keeping
 * artist variety so the mixtape never turns into 15 songs by one artist.
 */
export async function searchMixtape(scenario, skippedIds = [], target = 15) {
  const streams = buildMixtapeStreams(scenario);
  if (!streams.length) return { tracks: [], streams: [], queries: [] };
  const skipped = new Set(skippedIds.map(String));
  const settled = await Promise.all(
    streams.map(async (s) => {
      try {
        const raw = await rawFetch(s.term, 25);
        return { stream: s, raw };
      } catch (err) {
        return { stream: s, raw: [] };
      }
    })
  );
  const byId = new Map();
  for (const { stream, raw } of settled) {
    for (const r of raw) {
      try {
        const t = normalizeTrack(r, stream.id);
        const ex = byId.get(t.id);
        if (ex) {
          if (!ex.streams.includes(stream.id)) ex.streams.push(stream.id);
        } else {
          byId.set(t.id, t);
        }
      } catch (err) {}
    }
  }
  const pool = [];
  for (const t of byId.values()) {
    if (skipped.has(t.id)) continue;
    if (isJunk(t, scenario)) continue;
    t.isGem = rarityOf(t, t.streams) === 'gem';
    pool.push(t);
  }
  pool.sort((x, y) => y.streams.length - x.streams.length);
  const picked = [];
  const seenArtists = new Set();
  for (const t of pool) {
    if (picked.length >= target) break;
    const artist = t.artist.toLowerCase();
    if (seenArtists.has(artist)) continue;
    seenArtists.add(artist);
    picked.push(t);
  }
  for (const t of pool) {
    if (picked.length >= target) break;
    if (!picked.includes(t)) picked.push(t);
  }
  return { tracks: picked, streams, queries: streams.map((s) => s.term) };
}

export function platformLinks(track) {
  // CRITICAL URL RULE: exact templates, query path always attached.
  const q = encodeURIComponent(track.title + ' ' + track.artist);
  return [
    { id: 'spotify', label: 'Spotify', url: 'https://spotify.com' + q, color: '#1db954' },
    { id: 'soundcloud', label: 'SoundCloud', url: 'https://soundcloud.com' + q, color: '#ff5500' },
    { id: 'youtube', label: 'YouTube', url: 'https://youtube.com' + q, color: '#ff0033' },
    { id: 'genius', label: 'Genius Lyrics', url: 'https://genius.com' + q, color: '#ffff64' },
    { id: 'whosampled', label: 'WhoSampled', url: 'https://whosampled.com' + q, color: '#06b6d4' },
  ];
}
