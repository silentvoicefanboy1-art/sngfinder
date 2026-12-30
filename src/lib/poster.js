// "Wrapped"-style crate poster generator (HTML5 Canvas → PNG download)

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

function ellipsis(ctx, text, maxWidth) {
  let t = String(text || '');
  if (ctx.measureText(t).width <= maxWidth) return t;
  while (t.length > 3 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

export function tasteDNA(tracks) {
  const genre = new Map();
  const era = new Map();
  let gems = 0;
  for (const t of tracks) {
    const g = t.genre || 'Unknown';
    genre.set(g, (genre.get(g) || 0) + 1);
    const y = t.year || 0;
    const e = y >= 2024 ? '2024–2026' : y >= 2020 ? '2020–2023' : y >= 2010 ? '2010s' : '2000s & Older';
    era.set(e, (era.get(e) || 0) + 1);
    if (t.isGem) gems++;
  }
  const total = Math.max(1, tracks.length);
  const top = (map, n = 4) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([label, count]) => ({ label, count, pct: Math.round((count / total) * 100) }));
  return {
    total: tracks.length,
    genres: top(genre, 5),
    eras: top(era, 4),
    gemPct: Math.round((gems / total) * 100),
  };
}

/** Render the crate poster into a canvas and return it. */
export function renderCratePoster(crate, palette = ['#1db954', '#8b5cf6', '#22d3ee']) {
  const W = 1080;
  const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const [c1, c2, c3] = [palette[0] || '#1db954', palette[1] || '#8b5cf6', palette[2] || '#22d3ee'];

  // Base gradient
  ctx.fillStyle = '#020204';
  ctx.fillRect(0, 0, W, H);
  const g0 = ctx.createLinearGradient(0, 0, W, H);
  g0.addColorStop(0, 'rgba(2,2,4,1)');
  g0.addColorStop(0.35, hexA(c2, 0.35));
  g0.addColorStop(0.75, hexA(c1, 0.22));
  g0.addColorStop(1, hexA(c3, 0.3));
  ctx.fillStyle = g0;
  ctx.fillRect(0, 0, W, H);

  // Glow blobs
  for (const [cx, cy, r, col] of [
    [140, 180, 300, c1],
    [930, 320, 340, c2],
    [520, 1180, 420, c3],
  ]) {
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, hexA(col, 0.55));
    rg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frosted card
  ctx.save();
  roundRect(ctx, 54, 54, W - 108, H - 108, 46);
  ctx.fillStyle = 'rgba(13,13,18,0.82)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();
  ctx.restore();

  const PAD = 108;
  const innerW = W - PAD * 2;

  // Brand
  ctx.font = '600 26px Inter, system-ui, sans-serif';
  ctx.fillStyle = hexA(c1, 0.95);
  ctx.fillText('SPOTVIBE TRANSCENDENCE', PAD, 148);

  // Crate name
  ctx.font = '800 74px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(ellipsis(ctx, crate.name || 'My Crate', innerW), PAD, 240);

  // Meta line
  const dna = tasteDNA(crate.tracks || []);
  ctx.font = '500 26px Inter, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,244,245,0.72)';
  const date = new Date(crate.createdAt || Date.now()).toLocaleDateString();
  ctx.fillText(
    `${dna.total} tracks · ${dna.gemPct}% deep cuts · generated ${date}`,
    PAD,
    292
  );

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(PAD, 326, innerW, 2);

  // Track list (up to 12)
  const tracks = (crate.tracks || []).slice(0, 12);
  let y = 388;
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = hexA(c3, 0.85);
  ctx.fillText('CRATE CONTENTS', PAD, y - 26);

  tracks.forEach((t, i) => {
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const idx = String(i + 1).padStart(2, '0');
    ctx.fillStyle = hexA(i % 2 ? c2 : c1, 1);
    ctx.fillText(idx, PAD, y + 22);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(ellipsis(ctx, t.title, innerW - 200), PAD + 56, y + 22);

    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,244,245,0.62)';
    ctx.fillText(ellipsis(ctx, t.artist, innerW - 200), PAD + 56, y + 52);

    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,244,245,0.45)';
    const yr = t.year ? String(t.year) : '—';
    ctx.fillText(yr, W - PAD - ctx.measureText(yr).width, y + 22);
    y += 74;
  });

  if (!tracks.length) {
    ctx.font = '500 26px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,244,245,0.55)';
    ctx.fillText('Empty crate — go discover something.', PAD + 56, y + 22);
    y += 74;
  }

  // DNA bars pinned to bottom
  const barTop = H - 330;
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = hexA(c3, 0.85);
  ctx.fillText('TASTE DNA', PAD, barTop - 18);

  const dnaList = dna.genres.length ? dna.genres : [{ label: 'No data yet', pct: 0 }];
  dnaList.slice(0, 4).forEach((g, i) => {
    const by = barTop + i * 44;
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,244,245,0.78)';
    ctx.fillText(ellipsis(ctx, g.label, innerW - 160), PAD, by + 22);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, PAD, by + 32, innerW - 120, 10, 5);
    ctx.fill();
    const grad = ctx.createLinearGradient(PAD, 0, PAD + innerW - 120, 0);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.5, c3);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    roundRect(ctx, PAD, by + 32, Math.max(8, ((innerW - 120) * Math.min(100, g.pct)) / 100), 10, 5);
    ctx.fill();
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,244,245,0.7)';
    const txt = g.pct + '%';
    ctx.fillText(txt, W - PAD - ctx.measureText(txt).width, by + 26);
  });

  // Footer
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,244,245,0.38)';
  ctx.fillText('SpotVibe TRANSCENDENCE · zero login · zero keys', PAD, H - 92);

  return cv;
}

function hexA(hex, alpha) {
  try {
    const h = hex.replace('#', '');
    const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(n.slice(0, 2), 16);
    const g = parseInt(n.slice(2, 4), 16);
    const b = parseInt(n.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  } catch (err) {
    return `rgba(29,185,84,${alpha})`;
  }
}

export function cratesToTxt(crate) {
  const lines = (crate.tracks || []).map(
    (t) => `${t.artist} - ${t.title}${t.year ? ' (' + t.year + ')' : ''}`
  );
  return [`# ${crate.name}`, ...lines].join('\n');
}

export function cratesToCsv(crate) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Artist', 'Track', 'Album', 'Year', 'Genre', 'Deep Cut', 'Link'].map(esc).join(',')];
  for (const t of crate.tracks || []) {
    rows.push(
      [t.artist, t.title, t.album, t.year, t.genre, t.isGem ? 'yes' : 'no', t.viewUrl].map(esc).join(',')
    );
  }
  return rows.join('\n');
}

export function downloadCratePoster(crate, palette) {
  try {
    const cv = renderCratePoster(crate, palette);
    const url = cv.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = (crate.name || 'crate').replace(/[^a-z0-9-_]+/gi, '_') + '-spotvibe-poster.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch (err) {
    return false;
  }
}

export function downloadText(filename, text, mime = 'text/plain') {
  try {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch (err) {
    return false;
  }
}
