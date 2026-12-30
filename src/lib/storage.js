// localStorage vault for SpotVibe Trackify: APEX OMNIVERSE.
// Every access is guarded so private-mode / quota errors never break the studio.

const K = {
  crates: 'svt2:crates',
  activeCrate: 'svt2:activeCrate',
  liked: 'svt2:liked',
  skipped: 'svt2:skipped',
  searches: 'svt2:searches',
  spotify: 'svt2:spotify',
  pkce: 'svt2:pkce',
  vibes: 'svt2:vibes',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed == null ? fallback : parsed;
  } catch (err) {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    return false;
  }
}

export function uid(prefix = 'id') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

/* ---------------------------------------------------------------- crates */

export function loadCrates() {
  const v = read(K.crates, null);
  const list = Array.isArray(v) ? v.filter((c) => c && Array.isArray(c.tracks)) : [];
  if (list.length) return list;
  const seeded = [{ id: 'crate-main', name: 'Main Crate', createdAt: Date.now(), tracks: [] }];
  write(K.crates, seeded);
  return seeded;
}
export function saveCrates(list) {
  return write(K.crates, Array.isArray(list) ? list : []);
}
export function loadActiveCrateId() {
  const v = read(K.activeCrate, 'crate-main');
  return typeof v === 'string' ? v : 'crate-main';
}
export function saveActiveCrateId(id) {
  return write(K.activeCrate, String(id || 'crate-main'));
}

/* ---------------------------------------------------- liked / skipped */

export function loadLiked() {
  const v = read(K.liked, []);
  return Array.isArray(v) ? v.filter((t) => t && t.id) : [];
}
export function saveLiked(list) {
  return write(K.liked, Array.isArray(list) ? list : []);
}

export function loadSkipped() {
  const v = read(K.skipped, []);
  return Array.isArray(v) ? v.map(String) : [];
}
export function saveSkipped(list) {
  return write(K.skipped, Array.isArray(list) ? list.slice(0, 500) : []);
}

/* ------------------------------------------------------ saved searches */

export function loadSavedSearches() {
  const v = read(K.searches, []);
  return Array.isArray(v) ? v.filter((s) => s && s.label) : [];
}
export function saveSavedSearches(list) {
  return write(K.searches, Array.isArray(list) ? list : []);
}

export function loadVibes() {
  const v = read(K.vibes, []);
  return Array.isArray(v) ? v.filter((v2) => v2 && v2.label && (v2.seed1 || v2.seed2)) : [];
}
export function saveVibes(list) {
  return write(K.vibes, Array.isArray(list) ? list : []);
}

/* ------------------------------------------------------------ Spotify */

export function loadSpotify() {
  const v = read(K.spotify, null);
  if (!v || typeof v !== 'object') return { clientId: '', token: '', refresh: '', expiresAt: 0 };
  return {
    clientId: typeof v.clientId === 'string' ? v.clientId : '',
    token: typeof v.token === 'string' ? v.token : '',
    refresh: typeof v.refresh === 'string' ? v.refresh : '',
    expiresAt: Number(v.expiresAt) || 0,
  };
}
export function saveSpotify(patch) {
  const cur = loadSpotify();
  return write(K.spotify, { ...cur, ...(patch || {}) });
}

export function loadPkce() {
  return read(K.pkce, null);
}
export function savePkce(data) {
  return write(K.pkce, data || null);
}
