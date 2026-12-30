// localStorage vault — vibes, crates, skipped tracks. Every access is guarded so
// private-mode / quota errors can never break the studio.

const KEYS = {
  vibes: 'svt:vibes:v1',
  crates: 'svt:crates:v1',
  skipped: 'svt:skipped:v1',
  active: 'svt:activeCrate:v1',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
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

export function loadVibes() {
  const v = read(KEYS.vibes, []);
  return Array.isArray(v) ? v.filter((x) => x && x.label && (x.a || x.b)) : [];
}
export function saveVibes(list) {
  return write(KEYS.vibes, list);
}

export function loadCrates() {
  const v = read(KEYS.crates, null);
  if (Array.isArray(v) && v.length) return v;
  const seeded = [
    { id: 'crate-default', name: 'Main Crate', createdAt: Date.now(), tracks: [] },
  ];
  write(KEYS.crates, seeded);
  return seeded;
}
export function saveCrates(crates) {
  return write(KEYS.crates, crates);
}
export function loadActiveCrateId() {
  return read(KEYS.active, 'crate-default');
}
export function saveActiveCrateId(id) {
  return write(KEYS.active, id);
}

export function loadSkipped() {
  const v = read(KEYS.skipped, []);
  return Array.isArray(v) ? v.map(String) : [];
}
export function addSkipped(id) {
  const cur = loadSkipped();
  const next = [String(id), ...cur.filter((x) => x !== String(id))].slice(0, 600);
  write(KEYS.skipped, next);
  return next;
}
export function clearSkipped() {
  write(KEYS.skipped, []);
  return [];
}

export function uid(prefix = 'id') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}
