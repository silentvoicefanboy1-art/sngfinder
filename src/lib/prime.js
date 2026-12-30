// SpotVibe PRIME — cross-cutting helpers: live theme switcher, energy setlist
// builder, shareable #mix= URLs and .json studio backup.

export const THEMES = [
  { id: 'green', label: 'Spotify Green', short: 'Green', color: '#1DB954', accent2: '#22d3ee', accent3: '#8b5cf6' },
  { id: 'violet', label: 'Pluggnb Violet', short: 'Violet', color: '#A855F7', accent2: '#f0abfc', accent3: '#6366f1' },
  { id: 'orange', label: 'SoundCloud Orange', short: 'Orange', color: '#FF5500', accent2: '#fbbf24', accent3: '#ef4444' },
  { id: 'cyan', label: 'Cyber Cyan', short: 'Cyan', color: '#06B6D4', accent2: '#818cf8', accent3: '#22d3ee' },
];

export function loadTheme() {
  try {
    const saved = localStorage.getItem('spotvibe.prime.theme');
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch (err) {}
  return 'green';
}

export function applyTheme(id) {
  const theme = THEMES.find((t) => t.id === id) || THEMES[0];
  try {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.style.setProperty('--brand', theme.color);
    root.style.setProperty('--aura-1', theme.color);
    root.style.setProperty('--aura-2', theme.accent2);
    root.style.setProperty('--aura-3', theme.accent3);
    localStorage.setItem('spotvibe.prime.theme', theme.id);
  } catch (err) {}
  return theme;
}

/** Energy value used to sequence a setlist from warm-up to peak to cool-down. */
export function energyOf(track) {
  let e = 50;
  const g = String(track.genre || '').toLowerCase();
  if (/hip-hop|rap|trap|dance|electronic|house|drill/.test(g)) e += 26;
  if (/rock|punk|metal/.test(g)) e += 20;
  if (/r&b|soul|jazz|acoustic|singer/.test(g)) e -= 10;
  if (/ambient|classical|new age|lo-fi/.test(g)) e -= 24;
  if (track.isGem) e -= 8;
  e += ((track.bpm || 100) - 100) * 0.45;
  if (/(remix|nightcore|club|edit|VIP|flip)/i.test(track.title || '')) e += 12;
  if (/(slowed|reverb|sad|lonely|cry|ghost|dream|sleep)/i.test(track.title || '')) e -= 12;
  return Math.round(Math.max(0, Math.min(100, e)));
}

/** Sequence tracks as a DJ-style arch: opener → build → peak → cool-down. */
export function buildSetlist(tracks) {
  const list = (tracks || []).filter((t) => t && t.preview);
  if (list.length < 2) return list.slice();
  const sorted = list.slice().sort((a, b) => energyOf(a) - energyOf(b));
  const peak = sorted[sorted.length - 1];
  const rest = sorted.slice(0, -1);
  const n = rest.length;
  const half = Math.floor(n / 2);
  const low = rest.slice(0, half);
  const high = rest.slice(half);
  // Warm-up alternates low-energy cuts, peak closes the build, cool-down mirrors it.
  const out = [];
  const maxLen = Math.max(low.length, high.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (high[i]) out.push(high[i]);
    if (low[i]) out.push(low[i]);
  }
  out.splice(Math.ceil(out.length / 2), 0, peak);
  return out;
}

/** Encode a crate into a compact URL-safe #mix= hash. */
export function encodeMix(crate) {
  try {
    const payload = {
      v: 1,
      name: crate.name || 'Shared Mix',
      t: (crate.tracks || []).slice(0, 60).map((t) => ({
        i: t.id,
        t: t.title,
        a: t.artist,
        al: t.album,
        y: t.year,
        g: t.genre,
        p: t.preview,
        r: t.art,
      })),
    };
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (err) {
    return '';
  }
}

/** Decode a #mix= hash back into a crate object (or null when invalid). */
export function decodeMix(hash) {
  try {
    const raw = String(hash || '').replace(/^#?mix=/, '');
    if (!raw) return null;
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (!payload || payload.v !== 1 || !Array.isArray(payload.t)) return null;
    const tracks = payload.t.map((x) => ({
      id: String(x.i || Math.random().toString(36).slice(2)),
      title: x.t || 'Unknown Track',
      artist: x.a || 'Unknown Artist',
      album: x.al || '',
      year: x.y || 0,
      genre: x.g || 'Music',
      preview: x.p || '',
      art: x.r || '',
      durationMs: 30000,
      profiles: ['vocal'],
      isGem: false,
      streams: ['mix'],
      bpm: 96,
      key: 'C',
      camelot: '8B',
    }));
    return { id: 'mix-' + raw.slice(0, 10), name: payload.name || 'Shared Mix', tracks, shared: true };
  } catch (err) {
    return null;
  }
}

/** Build the full studio backup (.json) from all studio state. */
export function buildBackup({ crates, vibes, activeCrateId, fx, theme }) {
  return {
    app: 'SpotVibe PRIME',
    version: 1,
    exportedAt: new Date().toISOString(),
    crates: crates || [],
    vibes: vibes || [],
    activeCrateId: activeCrateId || '',
    fx: fx || null,
    theme: theme || 'green',
  };
}

/** Parse a studio backup file and return a safe normalized object or null. */
export function parseBackup(text) {
  try {
    const data = JSON.parse(String(text || ''));
    if (!data || typeof data !== 'object') return null;
    if (!Array.isArray(data.crates) && !Array.isArray(data.vibes)) return null;
    return {
      crates: Array.isArray(data.crates)
        ? data.crates
            .filter((c) => c && typeof c === 'object' && Array.isArray(c.tracks))
            .map((c) => ({
              id: String(c.id || 'crate-' + Math.random().toString(36).slice(2)),
              name: String(c.name || 'Imported Crate'),
              tracks: c.tracks.filter((t) => t && typeof t === 'object' && t.id),
            }))
        : [],
      vibes: Array.isArray(data.vibes)
        ? data.vibes.filter((v) => v && v.a).map((v) => ({ id: v.id || String(Math.random()), label: v.label || v.a, a: v.a, b: v.b || '' }))
        : [],
      theme: typeof data.theme === 'string' ? data.theme : null,
      fx: data.fx && typeof data.fx === 'object' ? data.fx : null,
    };
  } catch (err) {
    return null;
  }
}

/** Trigger a browser download (never throws). */
export function downloadBlob(filename, blob) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (err) {}
    }, 1500);
    return true;
  } catch (err) {
    return false;
  }
}

export function safeFileName(name) {
  return String(name || 'spotvibe').replace(/[^\w.-]+/g, '_').slice(0, 60) || 'spotvibe';
}
