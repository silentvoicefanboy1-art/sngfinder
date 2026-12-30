// SpotVibe Trackify: APEX OMNIVERSE — minimal same-origin server.
// The app runs 100% in the browser; this server only ships the built client and
// two safe, never-5xx helper endpoints:
//   /api/health  -> liveness JSON
//   /api/search  -> iTunes Search proxy (ALWAYS HTTP 200 JSON, empty on failure)
//   /api/audio   -> same-origin preview stream for CORS-clean Web Audio playback
// The Spotify API is called directly from the browser with the user's PKCE token.

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  } catch (e) {}
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'SpotVibe Trackify: APEX OMNIVERSE', time: Date.now() });
});

/* ---------------------------------------- iTunes Search proxy (never fails) */

const ALLOWED_AUDIO_HOSTS = [
  'audio-ssl.itunes.apple.com',
  'audio.itunes.apple.com',
  'mzstatic.com',
  'apple.com',
  'itunes.apple.com',
];

function hostAllowed(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    return ALLOWED_AUDIO_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h));
  } catch (e) {
    return false;
  }
}

app.get('/api/search', async (req, res) => {
  try {
    const term = String(req.query.term || '').slice(0, 180).trim();
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 30));
    const country = String(req.query.country || 'US').slice(0, 2).toUpperCase() || 'US';
    if (!term) return res.status(200).json({ resultCount: 0, results: [], fallback: true });
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=${limit}&country=${country}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 7000);
    try {
      const upstream = await fetch(url, {
        signal: ctrl.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'SpotVibeTrackify/1.0' },
      });
      clearTimeout(t);
      if (!upstream.ok) return res.status(200).json({ resultCount: 0, results: [], fallback: true });
      const data = await upstream.json().catch(() => null);
      const results = Array.isArray(data?.results) ? data.results : [];
      return res.status(200).json({ resultCount: results.length, results, fallback: false });
    } catch (err) {
      clearTimeout(t);
      return res.status(200).json({ resultCount: 0, results: [], fallback: true });
    }
  } catch (err) {
    return res.status(200).json({ resultCount: 0, results: [], fallback: true });
  }
});

/* ---------------------------------------- same-origin preview audio stream */

app.get('/api/audio', async (req, res) => {
  try {
    const target = String(req.query.url || '');
    if (!target || !hostAllowed(target)) return res.status(404).end();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    try {
      const upstream = await fetch(target, {
        signal: ctrl.signal,
        headers: {
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.5',
          Range: String(req.headers.range || 'bytes=0-'),
          'User-Agent': 'SpotVibeTrackify/1.0',
        },
      });
      clearTimeout(t);
      const passthrough = upstream.status === 206 ? 206 : upstream.ok ? 200 : 0;
      if (!passthrough) return res.status(404).end();
      res.status(passthrough);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.end(buf);
    } catch (err) {
      clearTimeout(t);
      return res.status(404).end();
    }
  } catch (err) {
    return res.status(404).end();
  }
});

/* ------------------------------------------------------------ static client */

app.use(
  express.static(DIST, {
    index: false,
    maxAge: '1h',
    setHeaders: (res, p) => {
      if (p.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  })
);

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  const indexFile = path.join(DIST, 'index.html');
  res.setHeader('Cache-Control', 'no-cache');
  return res.sendFile(indexFile, (err) => {
    if (err) {
      res
        .status(503)
        .type('text/html')
        .send(
          '<!doctype html><html><body style="background:#121212;color:#fff;font-family:system-ui;padding:40px"><h1>SpotVibe Trackify: APEX OMNIVERSE</h1><p>The client bundle has not been built yet. Run <code>npm run build</code>.</p></body></html>'
        );
    }
  });
});

app.listen(PORT, HOST, () => {
  console.log(`[APEX OMNIVERSE] listening on http://${HOST}:${PORT}`);
});
