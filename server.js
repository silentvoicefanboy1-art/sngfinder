// SpotVibe TRANSCENDENCE static server.
// Serves the built Vite client and exposes /api/search as an optional same-origin
// fallback proxy for Apple's public iTunes Search API (used only if the browser
// cannot reach the API directly). The app is otherwise 100% frontend.

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DIST = path.join(__dirname, 'dist');
const ITUNES = 'https://itunes.apple.com/search';

const app = express();
app.disable('x-powered-by');

app.get('/api/search', async (req, res) => {
  const term = String(req.query.term || '').slice(0, 200);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 25));
  if (!term) return res.status(400).json({ results: [], error: 'missing term' });
  const url = `${ITUNES}?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const upstream = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'SpotVibe-Transcendence/1.0' },
    });
    clearTimeout(timer);
    if (!upstream.ok) {
      return res.status(502).json({ results: [], error: 'upstream status ' + upstream.status });
    }
    const text = await upstream.text();
    res.set('Cache-Control', 'public, max-age=120');
    res.type('application/json').send(text);
  } catch (err) {
    res.status(504).json({ results: [], error: 'upstream timeout' });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'SpotVibe TRANSCENDENCE' }));

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
}

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  const indexFile = path.join(DIST, 'index.html');
  if (fs.existsSync(indexFile)) return res.sendFile(indexFile);
  return res
    .status(503)
    .send('SpotVibe TRANSCENDENCE is not built yet. Run "npm run build" first.');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SpotVibe TRANSCENDENCE listening on http://0.0.0.0:${PORT}`);
});
