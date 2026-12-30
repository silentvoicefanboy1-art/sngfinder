// Spotify Authorization Code + PKCE (no client secret, client ID kept in localStorage)
// plus guarded Spotify Web API helpers. Dead endpoints (/v1/recommendations and
// /v1/artists/{id}/related-artists) are never called.

const AUTH_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API_BASE = 'https://api.spotify.com/v1';

export const SPOTIFY_SCOPES = [
  'user-read-private',
  'user-read-email',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-public',
  'playlist-modify-private',
].join(' ');

function b64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(len = 64) {
  const bytes = new Uint8Array(len);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
  else for (let i = 0; i < len; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return b64url(bytes).slice(0, len);
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const buf = await window.crypto.subtle.digest('SHA-256', data);
  return b64url(new Uint8Array(buf));
}

export function redirectUri() {
  try {
    return window.location.origin + '/';
  } catch (err) {
    return '';
  }
}

/** Build the authorize URL and persist the PKCE verifier for the callback. */
export async function buildAuthorizeUrl(clientId) {
  const id = String(clientId || '').trim();
  if (!id) throw new Error('missing client id');
  if (!window.crypto || !window.crypto.subtle) throw new Error('crypto unavailable');
  const verifier = randomString(64);
  const challenge = await sha256(verifier);
  const state = randomString(16);
  try {
    localStorage.setItem('svt2:pkce', JSON.stringify({ verifier, state, clientId: id, redirect: redirectUri() }));
  } catch (err) {}
  const params = new URLSearchParams({
    client_id: id,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SPOTIFY_SCOPES,
    state,
    show_dialog: 'false',
  });
  return `${AUTH_URL}?${params.toString()}`;
}

async function tokenRequest(body) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) {
    const err = new Error('token request failed: ' + res.status);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/** Exchange the ?code= callback for tokens. Returns {token, refresh, expiresAt}. */
export async function exchangeCode(code) {
  let pkce = null;
  try {
    pkce = JSON.parse(localStorage.getItem('svt2:pkce') || 'null');
  } catch (err) {}
  if (!pkce || !pkce.clientId || !pkce.verifier) throw new Error('missing PKCE verifier');
  const data = await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: pkce.redirect || redirectUri(),
    client_id: pkce.clientId,
    code_verifier: pkce.verifier,
  });
  try {
    localStorage.removeItem('svt2:pkce');
  } catch (err) {}
  return {
    token: data.access_token || '',
    refresh: data.refresh_token || '',
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
}

export async function refreshAccessToken(clientId, refresh) {
  const data = await tokenRequest({
    grant_type: 'refresh_token',
    refresh_token: refresh,
    client_id: String(clientId || '').trim(),
  });
  return {
    token: data.access_token || '',
    refresh: data.refresh_token || refresh,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
}

/* ---------------------------------------------------------------- Web API */

function apiError(status, message) {
  const err = new Error(message || 'spotify ' + status);
  err.status = status;
  return err;
}

export async function spotifyFetch(token, path, opts = {}) {
  if (!token) throw apiError(401, 'no token');
  const url = path.startsWith('http') ? path : API_BASE + path;
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
  });
  if (res.status === 401) throw apiError(401, 'token expired');
  if (res.status === 403) throw apiError(403, 'forbidden');
  if (res.status === 429) throw apiError(429, 'rate limited');
  if (!res.ok) throw apiError(res.status, 'spotify request failed');
  if (res.status === 204) return {};
  return res.json();
}

export const api = {
  me: (token) => spotifyFetch(token, '/me'),

  search: (token, query) =>
    spotifyFetch(
      token,
      `/search?q=${encodeURIComponent(query)}&type=track,playlist&limit=10&market=from_token`
    ),

  playlistTracks: (token, playlistId) =>
    spotifyFetch(
      token,
      `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=25&market=from_token`
    ),

  likedContains: (token, ids) =>
    spotifyFetch(
      token,
      `/me/tracks/contains?ids=${encodeURIComponent((ids || []).slice(0, 50).join(','))}`
    ),

  saveTracks: (token, ids, add = true) =>
    spotifyFetch(token, `/me/tracks?ids=${encodeURIComponent((ids || []).slice(0, 50).join(','))}`, {
      method: add ? 'PUT' : 'DELETE',
      body: JSON.stringify({ ids: ids || [] }),
    }),

  createPlaylist: (token, userId, name, description = '') =>
    spotifyFetch(token, `/users/${encodeURIComponent(userId)}/playlists`, {
      method: 'POST',
      body: JSON.stringify({ name, description, public: false }),
    }),

  addTracksToPlaylist: (token, playlistId, uris) =>
    spotifyFetch(token, `/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ uris }),
    }),
};

/** Clean the ?code= / ?state= out of the URL after the callback. */
export function clearAuthQuery() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    url.searchParams.delete('error');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch (err) {}
}
