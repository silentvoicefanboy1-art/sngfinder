// SpotVibe Trackify: APEX OMNIVERSE — shareable mixtape links, JSON studio
// backups and Spotify-Wrapped-style PNG crate posters. All guarded.

import { APP_NAME, buildVibeArc, energyOf } from './catalog.js';

/* ------------------------------------------------------------- download */

export function downloadBlob(blob, filename) {
  try {
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'spotvibe-export';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch (err) {}
    }, 4000);
    return true;
  } catch (err) {
    return false;
  }
}

export async function copyText(text) {
  const value = String(text || '');
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (err) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

/* --------------------------------------------------- shareable #mix= link */

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  let s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const MIX_FIELDS = ['id', 'title', 'artist', 'album', 'year', 'genre', 'art', 'preview', 'spotifyId', 'videoId', 'durationMs', 'bpm', 'key', 'camelot', 'sonic', 'isGem', 'source'];

export function compactTrack(t) {
  const out = {};
  for (const f of MIX_FIELDS) {
    if (t && t[f] !== undefined && t[f] !== null && t[f] !== '') out[f] = t[f];
  }
  return out;
}

export function encodeMix(name, tracks) {
  const payload = {
    v: 1,
    n: String(name || 'SpotVibe Mixtape').slice(0, 80),
    t: (tracks || []).slice(0, 60).map(compactTrack),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeMix(hash) {
  try {
    const raw = String(hash || '').replace(/^#?mix=/, '');
    if (!raw) return null;
    const data = JSON.parse(fromBase64Url(raw));
    if (!data || !Array.isArray(data.t)) return null;
    const tracks = data.t
      .filter((t) => t && t.title)
      .map((t) => ({
        ...t,
        id: t.id || 'mix-' + Math.abs(JSON.stringify(t).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)),
        streams: ['shared'],
        sonic: Number(t.sonic) || 82,
        year: Number(t.year) || 0,
        bpm: Number(t.bpm) || 0,
      }));
    return { name: String(data.n || 'Shared Mixtape'), tracks };
  } catch (err) {
    return null;
  }
}

export function buildMixUrl(name, tracks) {
  const enc = encodeMix(name, tracks);
  const base = window.location.origin + window.location.pathname;
  return `${base}#mix=${enc}`;
}

/* ------------------------------------------------------- JSON backup IO */

export function exportStudioBackup(state) {
  const payload = {
    app: APP_NAME,
    kind: 'studio-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    crates: state.crates || [],
    liked: state.liked || [],
    skipped: state.skipped || [],
    searches: state.searches || [],
    current: {
      tracks: state.tracks || [],
      seed1: state.seed1 || '',
      seed2: state.seed2 || '',
      seed3: state.seed3 || '',
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  return downloadBlob(blob, `spotvibe-trackify-backup-${Date.now()}.json`);
}

export async function readStudioBackup(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') return null;
    return {
      crates: Array.isArray(data.crates)
        ? data.crates
            .filter((c) => c && Array.isArray(c.tracks))
            .map((c) => ({ id: c.id || 'crate-import', name: String(c.name || 'Imported Crate'), createdAt: c.createdAt || Date.now(), tracks: c.tracks.filter((t) => t && t.title) }))
        : [],
      liked: Array.isArray(data.liked) ? data.liked.filter((t) => t && t.title) : [],
      skipped: Array.isArray(data.skipped) ? data.skipped.map(String) : [],
      searches: Array.isArray(data.searches) ? data.searches.filter((s) => s && s.label) : [],
      current: data.current && Array.isArray(data.current.tracks) ? data.current : null,
    };
  } catch (err) {
    return null;
  }
}

/* --------------------------------------------------- PNG crate poster */

function loadImage(url) {
  return new Promise((resolve) => {
    try {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
      setTimeout(() => resolve(null), 3500);
    } catch (err) {
      resolve(null);
    }
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Draw a 1080x1350 Wrapped-style crate poster. Returns Blob or null. */
export async function renderCratePoster(name, tracks, theme) {
  try {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const accent = theme?.accent || '#1DB954';
    const accent2 = theme?.accent2 || '#1ED760';
    const cover = tracks?.[0]?.art ? await loadImage(tracks[0].art) : null;

    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, W, H);

    // Ambient gradient glow
    const glow = ctx.createRadialGradient(W * 0.85, 40, 40, W * 0.85, 40, 900);
    glow.addColorStop(0, accent + '55');
    glow.addColorStop(0.45, accent + '18');
    glow.addColorStop(1, '#12121200');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Top bar
    roundRect(ctx, 64, 64, 62, 62, 16);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#0b0b0b';
    ctx.font = 'bold 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SV', 95, 98);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Inter, system-ui, sans-serif';
    ctx.fillText('SpotVibe Trackify', 144, 84);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText('APEX OMNIVERSE · CRATE POSTER', 144, 112);

    // Crate title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 70px Inter, system-ui, sans-serif';
    const cleanName = String(name || 'My Crate').slice(0, 26);
    ctx.fillText(cleanName, 64, 190);
    ctx.fillStyle = accent;
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    const totalMs = tracks.reduce((s, t) => s + (Number(t.durationMs) || 0), 0);
    const mins = Math.max(1, Math.round(totalMs / 60000) || tracks.length * 2);
    ctx.fillText(`${tracks.length} TRACKS · ~${mins} MIN · CURATED MIXTAPE`, 64, 250);

    // Cover art hero
    const heroY = 300;
    roundRect(ctx, 64, heroY, 320, 320, 26);
    ctx.save();
    ctx.clip();
    if (cover) {
      ctx.drawImage(cover, 64, heroY, 320, 320);
    } else {
      const g = ctx.createLinearGradient(64, heroY, 384, heroY + 320);
      g.addColorStop(0, accent);
      g.addColorStop(1, '#242424');
      ctx.fillStyle = g;
      ctx.fillRect(64, heroY, 320, 320);
    }
    ctx.restore();

    // Energy profile
    const arc = buildVibeArc(tracks);
    const px = 430;
    const py = heroY + 190;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText('VIBE ARC', px, py - 70);
    const n = Math.max(1, arc.length);
    const maxE = Math.max(0.1, ...arc.map((t) => energyOf(t)));
    for (let i = 0; i < Math.min(arc.length, 28); i += 1) {
      const h = 18 + (energyOf(arc[i]) / maxE) * 96;
      const bx = px + i * 20;
      ctx.fillStyle = i === Math.min(arc.length, 28) - 1 ? accent : accent + 'AA';
      roundRect(ctx, bx, py + 110 - h, 12, h, 6);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('Chill opener → peak energy', px, py + 160);

    // Tracklist
    let y = 700;
    const rows = tracks.slice(0, 13);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    rows.forEach((t, i) => {
      ctx.fillStyle = accent;
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillText(String(i + 1).padStart(2, '0'), 64, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 26px Inter, system-ui, sans-serif';
      const title = String(t.title || '').slice(0, 38);
      ctx.fillText(title, 118, y - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = '500 20px Inter, system-ui, sans-serif';
      ctx.fillText(String(t.artist || '').slice(0, 44), 118, y + 22);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(64, y + 46, W - 128, 1);
      y += 50;
    });
    if (tracks.length > rows.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '600 20px Inter, system-ui, sans-serif';
      ctx.fillText(`+ ${tracks.length - rows.length} more tracks in the crate`, 118, y + 6);
    }

    // Footer
    ctx.fillStyle = accent2;
    ctx.fillRect(64, H - 96, W - 128, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.fillText('SpotVibe Trackify: APEX OMNIVERSE', 64, H - 56);
    ctx.textAlign = 'right';
    ctx.fillText(new Date().toLocaleDateString(), W - 64, H - 56);

    return await new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob || null), 'image/png');
      } catch (err) {
        resolve(null);
      }
    });
  } catch (err) {
    return null;
  }
}
