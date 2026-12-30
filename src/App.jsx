// SpotVibe Trackify: APEX OMNIVERSE — application shell.
// 100% browser-side music workstation: dual-engine discovery (Zero-Login +
// optional Spotify PKCE), strict manual playback (zero autoplay), Pro mastering
// FX rack, triple view switcher, Studio Lab, Aura Theater, crate + exports.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TrackCard from './components/TrackCard.jsx';
import FilterBar from './components/FilterBar.jsx';
import PlayerBar from './components/PlayerBar.jsx';
import SwipeDeck from './components/SwipeDeck.jsx';
import DjDecks from './components/DjDecks.jsx';
import StudioLab from './components/StudioLab.jsx';
import CrateDrawer from './components/CrateDrawer.jsx';
import AuraTheater from './components/Visualizer.jsx';
import HelpHud from './components/HelpHud.jsx';
import { Badge, Btn, Icon, Pill, clamp, cx } from './components/ui.jsx';
import engine, { DEFAULT_FX } from './lib/audioEngine.js';
import { THEMES } from './lib/themes.js';
import {
  loadCrates,
  saveCrates,
  loadActiveCrateId,
  saveActiveCrateId,
  loadLiked,
  saveLiked,
  loadSkipped,
  saveSkipped,
  loadSavedSearches,
  saveSavedSearches,
  loadSpotify,
  saveSpotify,
  uid,
} from './lib/storage.js';
import {
  APP_NAME,
  discoverTracks,
  applyFilters,
  buildVibeArc,
  tracklistText,
  createSpotifyPlaylist,
  keyFor,
} from './lib/catalog.js';
import {
  buildAuthorizeUrl,
  exchangeCode,
  refreshAccessToken,
  api,
  clearAuthQuery,
} from './lib/spotifyAuth.js';
import {
  decodeMix,
  buildMixUrl,
  exportStudioBackup,
  readStudioBackup,
  renderCratePoster,
  downloadBlob,
  copyText,
} from './lib/exporters.js';

/* --------------------------------------------------------------- helpers */

const THEME_KEY = 'svt2:theme';
const CHOP_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];
const SYNTH_KEYS = new Set(['z', 'x', 'c', 'v', 'b', 'n', 'm', 'q', 'w', 'e', 'r', 't', 'y']);
const DEFAULT_FILTERS = {
  artistMix: 'other',
  rarity: 'all',
  era: 'all',
  keyMatch: false,
  excludeIds: [],
};

function loadThemeId() {
  try {
    return localStorage.getItem(THEME_KEY) || 'green';
  } catch (err) {
    return 'green';
  }
}

function applyThemeId(id) {
  try {
    document.documentElement.setAttribute('data-theme', id);
    localStorage.setItem(THEME_KEY, id);
  } catch (err) {}
}

function guessArtist(seed) {
  const parts = String(seed || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  return parts.slice(-2).join(' ');
}

const needsProxy = (url) => /mzstatic|apple\.com|itunes\.apple/i.test(String(url || ''));

const safeFile = (name) =>
  String(name || 'crate')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'crate';

/* ------------------------------------------------------------------ App */

export default function App() {
  /* ------------------------------------------------------------- theme */
  const [theme, setTheme] = useState(loadThemeId);
  const themeObj = useMemo(() => THEMES.find((t) => t.id === theme) || THEMES[0], [theme]);

  useEffect(() => {
    applyThemeId(theme);
  }, [theme]);

  const pickTheme = useCallback((id) => {
    if (THEMES.some((t) => t.id === id)) setTheme(id);
  }, []);

  /* ------------------------------------------------------------- toast */
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);
  const toast = useCallback((m) => {
    const msg = String(m || '');
    setToastMsg(msg);
    try {
      clearTimeout(toastTimer.current);
    } catch (err) {}
    toastTimer.current = setTimeout(() => setToastMsg(''), 3600);
  }, []);
  useEffect(
    () => () => {
      try {
        clearTimeout(toastTimer.current);
      } catch (err) {}
    },
    []
  );

  /* ----------------------------------------------------------- Spotify */
  const [auth, setAuth] = useState(() => loadSpotify());
  const authRef = useRef(auth);
  authRef.current = auth;
  const [profile, setProfile] = useState(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(() => loadSpotify().clientId || '');

  const handleExpired = useCallback(() => {
    const next = { ...loadSpotify(), token: '', expiresAt: 0 };
    saveSpotify(next);
    setAuth((a) => ({ ...a, token: '', expiresAt: 0 }));
    setProfile(null);
    toast('Spotify session expired — switched to Zero-Login mode.');
  }, [toast]);

  // PKCE callback (?code=) on load.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const err = params.get('error');
        const code = params.get('code');
        if (err) {
          clearAuthQuery();
          setNote('Spotify login was cancelled — Zero-Login mode works as usual.');
          return;
        }
        if (!code) return;
        try {
          const tok = await exchangeCode(code);
          const next = { ...loadSpotify(), ...tok };
          saveSpotify(next);
          if (alive) {
            setAuth(next);
            setNote('Spotify connected — direct Spotify discovery + playlist export unlocked.');
          }
          clearAuthQuery();
        } catch (e) {
          clearAuthQuery();
          if (alive) setNote('Spotify connection failed — continuing in Zero-Login mode.');
        }
      } catch (e) {}
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Token refresh + profile.
  useEffect(() => {
    let alive = true;
    if (!auth.token) {
      setProfile(null);
      return undefined;
    }
    (async () => {
      try {
        let token = auth.token;
        if (auth.expiresAt && auth.expiresAt < Date.now() + 60000 && auth.refresh && auth.clientId) {
          const tok = await refreshAccessToken(auth.clientId, auth.refresh);
          const next = { ...loadSpotify(), ...tok };
          saveSpotify(next);
          if (alive) setAuth(next);
          token = tok.token;
        }
        const me = await api.me(token);
        if (alive) setProfile(me);
      } catch (err) {
        if (err && err.status === 401) handleExpired();
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.token]);

  const startConnect = useCallback(async () => {
    const id = String(clientIdInput || '').trim();
    if (!id) {
      toast('Paste your Spotify Client ID first — no client secret is ever needed.');
      return;
    }
    try {
      saveSpotify({ clientId: id });
      setAuth((a) => ({ ...a, clientId: id }));
      const url = await buildAuthorizeUrl(id);
      window.location.href = url;
    } catch (err) {
      toast('Could not start Spotify login — double-check the Client ID.');
    }
  }, [clientIdInput, toast]);

  const disconnect = useCallback(() => {
    const next = { ...loadSpotify(), token: '', refresh: '', expiresAt: 0 };
    saveSpotify(next);
    setAuth(next);
    setProfile(null);
    toast('Disconnected — Zero-Login mode active.');
  }, [toast]);

  /* ------------------------------------------------------------ search */
  const [seed1, setSeed1] = useState('');
  const [seed2, setSeed2] = useState('');
  const [seed3, setSeed3] = useState('');
  const [blend, setBlend] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [typing, setTyping] = useState(false);
  const [loading, setLoading] = useState(false);
  const [raw, setRaw] = useState([]);
  const [note, setNote] = useState('');
  const [modeLabel, setModeLabel] = useState('');
  const [seedArtist, setSeedArtist] = useState('');
  const [refCamelot, setRefCamelot] = useState('');

  const filters = useState(DEFAULT_FILTERS)[0];
  const [filterState, setFilters] = useState(DEFAULT_FILTERS);
  void filters;

  const runSearch = useCallback(
    async ({ seeds, playlistUrl: pl }) => {
      const clean = (seeds || [])
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 3);
      const playlist = String(pl || '').trim();
      if (!clean.length && !playlist) {
        setNote('Type a song or artist (or paste a Spotify playlist link) to start digging.');
        return;
      }
      setLoading(true);
      setNote('');
      setSeedArtist(clean[0] ? guessArtist(clean[0]) : '');
      setRefCamelot(clean[0] ? keyFor(clean[0]).camelot : '');
      try {
        let res;
        const token = authRef.current.token || null;
        try {
          res = await discoverTracks({
            seeds: clean,
            playlistUrl: playlist,
            token,
            userQuery: clean.join(' '),
          });
        } catch (err) {
          if (err && err.expired) {
            handleExpired();
            res = await discoverTracks({
              seeds: clean,
              playlistUrl: playlist,
              token: null,
              userQuery: clean.join(' '),
            });
          } else {
            throw err;
          }
        }
        if (!res || res.mode === 'none' || !(res.tracks || []).length) {
          setRaw([]);
          setModeLabel((res && res.label) || '');
          setNote((res && res.note) || 'No vocal matches found — try another seed song.');
        } else {
          setRaw(res.tracks || []);
          setModeLabel(res.label || '');
          setNote(res.note || '');
        }
      } catch (err) {
        setRaw([]);
        setNote('Discovery hit a snag — press Search again, or try a simpler seed.');
      } finally {
        setLoading(false);
      }
    },
    [handleExpired]
  );

  const doSearch = useCallback(() => {
    const seeds = blend ? [seed1, seed2, seed3] : [seed1];
    runSearch({ seeds, playlistUrl });
  }, [blend, seed1, seed2, seed3, playlistUrl, runSearch]);

  const onSearchKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doSearch();
    }
  };

  const moreLikeThis = useCallback(
    (track) => {
      if (!track) return;
      const seed = `${track.title} ${track.artist}`.trim();
      setBlend(false);
      setSeed1(seed);
      setSeed2('');
      setSeed3('');
      runSearch({ seeds: [seed], playlistUrl: '' });
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {}
    },
    [runSearch]
  );

  /* ------------------------------------------------- collections + state */
  const [liked, setLiked] = useState(() => loadLiked());
  const likedRef = useRef(liked);
  likedRef.current = liked;
  const [skipped, setSkipped] = useState(() => loadSkipped());
  const [savedSearches, setSavedSearches] = useState(() => loadSavedSearches());
  const [crates, setCrates] = useState(() => {
    const list = loadCrates();
    return Array.isArray(list) && list.length
      ? list
      : [{ id: 'crate-main', name: 'My Crate', createdAt: Date.now(), tracks: [] }];
  });
  const [activeCrateId, setActiveCrateId] = useState(() => loadActiveCrateId() || 'crate-main');
  const [activeVibe, setActiveVibe] = useState('');

  useEffect(() => {
    saveCrates(crates);
  }, [crates]);
  useEffect(() => {
    saveActiveCrateId(activeCrateId);
  }, [activeCrateId]);
  useEffect(() => {
    saveLiked(liked);
  }, [liked]);
  useEffect(() => {
    saveSkipped(skipped);
  }, [skipped]);
  useEffect(() => {
    saveSavedSearches(savedSearches);
  }, [savedSearches]);

  const activeCrate = useMemo(() => {
    const found = crates.find((c) => c.id === activeCrateId);
    return found || crates[0] || { id: 'crate-main', name: 'My Crate', tracks: [] };
  }, [crates, activeCrateId]);
  const crateTracks = activeCrate.tracks || [];

  const likedIds = useMemo(() => new Set(liked.map((t) => t.id)), [liked]);
  const crateIds = useMemo(() => new Set(crateTracks.map((t) => t.id)), [crateTracks]);
  const skippedSet = useMemo(() => new Set((skipped || []).map(String)), [skipped]);

  const addToCrate = useCallback(
    (track) => {
      if (!track) return;
      const targetId = activeCrate.id;
      setCrates((list) =>
        list.map((c) => {
          if (c.id !== targetId) return c;
          if ((c.tracks || []).some((t) => t.id === track.id)) return c;
          return { ...c, tracks: [...(c.tracks || []), track] };
        })
      );
      toast(`Added “${track.title}” to ${activeCrate.name}.`);
    },
    [activeCrate, toast]
  );

  const toggleLike = useCallback(
    async (track) => {
      if (!track) return;
      const wasLiked = likedRef.current.some((t) => t.id === track.id);
      setLiked((list) =>
        wasLiked ? list.filter((t) => t.id !== track.id) : [...list, track]
      );
      const token = authRef.current.token;
      if (token && track.spotifyId) {
        try {
          await api.saveTracks(token, [track.spotifyId], !wasLiked);
          toast(wasLiked ? 'Removed from Spotify Liked Songs.' : 'Saved to Spotify Liked Songs.');
        } catch (err) {
          if (err && err.status === 401) handleExpired();
        }
        return;
      }
      toast(wasLiked ? 'Removed from Liked Songs.' : 'Saved to ♥ Liked Songs.');
    },
    [handleExpired, toast]
  );

  /* ------------------------------------------------------------- views */
  const [view, setView] = useState('grid');
  const viewRef = useRef(view);
  viewRef.current = view;

  const baseTracks = useMemo(
    () => applyFilters(raw, filterState, seedArtist, refCamelot),
    [raw, filterState, seedArtist, refCamelot]
  );
  const swipeTracks = useMemo(
    () => baseTracks.filter((t) => !skippedSet.has(t.id)),
    [baseTracks, skippedSet]
  );
  const visibleRef = useRef([]);
  visibleRef.current = view === 'swipe' ? swipeTracks : baseTracks;

  /* ------------------------------------------------------------ panels */
  const [studioOpen, setStudioOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [stepBpm, setStepBpm] = useState(92);

  /* ---------------------------------------------------------- playback */
  const audioRef = useRef(null);
  const [current, setCurrent] = useState(null);
  const currentRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fx, setFx] = useState({ ...DEFAULT_FX });
  const fxRef = useRef(fx);
  const [fxOpen, setFxOpen] = useState(false);
  const [autoNext, setAutoNext] = useState(false);
  const autoNextRef = useRef(false);
  const [loopA, setLoopA] = useState(null);
  const [loopB, setLoopB] = useState(null);
  const [loopOn, setLoopOn] = useState(false);
  const loopRef = useRef({ on: false, a: null, b: null });
  const [chopOn, setChopOn] = useState(false);
  const [chopPad, setChopPad] = useState(-1);
  const chopTimer = useRef(null);
  const engineReadyRef = useRef(false);
  const proxiedRef = useRef(false);
  const triedDirectRef = useRef(false);

  useEffect(() => {
    autoNextRef.current = autoNext;
  }, [autoNext]);
  useEffect(() => {
    loopRef.current = { on: loopOn, a: loopA, b: loopB };
  }, [loopOn, loopA, loopB]);

  useEffect(() => {
    fxRef.current = fx;
    try {
      engine.applyFx(fx);
    } catch (err) {}
    const el = audioRef.current;
    if (el && engineReadyRef.current) {
      try {
        engine.applySpeedTo(el, fx.speed);
      } catch (err) {}
    }
  }, [fx]);

  const connectEngine = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!engineReadyRef.current) {
      engineReadyRef.current = true;
      try {
        engine.attachMain(el);
      } catch (err) {}
    }
    try {
      engine.applyFx(fxRef.current);
    } catch (err) {}
    try {
      engine.applySpeedTo(el, fxRef.current.speed);
    } catch (err) {}
  }, []);

  const playTrack = useCallback(
    async (track) => {
      if (!track) return;
      const el = audioRef.current;
      if (!el) return;

      // Same track → manual play/pause toggle.
      if (currentRef.current && currentRef.current.id === track.id) {
        if (!el.paused) {
          el.pause();
          setIsPlaying(false);
        } else {
          connectEngine();
          try {
            await el.play();
            setIsPlaying(true);
          } catch (err) {
            setIsPlaying(false);
          }
        }
        return;
      }

      currentRef.current = track;
      setCurrent(track);
      setCurrentTime(0);
      setLoopA(null);
      setLoopB(null);
      setLoopOn(false);

      const p = String(track.preview || '');
      if (!p) {
        setIsPlaying(false);
        setDuration((Number(track.durationMs) || 0) / 1000 || 0);
        toast('No free preview for this track — toggle Spotify Embed or Open in Spotify.');
        return;
      }

      connectEngine();
      triedDirectRef.current = false;
      const useProxy = needsProxy(p);
      proxiedRef.current = useProxy;
      el.src = useProxy ? `/api/audio?url=${encodeURIComponent(p)}` : p;
      setDuration((Number(track.durationMs) || 0) / 1000 || 0);
      try {
        el.load();
      } catch (err) {}
      try {
        engine.applySpeedTo(el, fxRef.current.speed);
      } catch (err) {}
      try {
        await el.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
      }
    },
    [connectEngine, toast]
  );

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!currentRef.current || !el) {
      toast('Pick a track and press Play.');
      return;
    }
    if (!el.src) {
      playTrack(currentRef.current);
      return;
    }
    if (!el.paused) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    connectEngine();
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [connectEngine, playTrack, toast]);

  const playAdjacent = useCallback(
    (dir) => {
      const list = visibleRef.current || [];
      if (!list.length) return;
      const idx = currentRef.current
        ? list.findIndex((t) => t.id === currentRef.current.id)
        : -1;
      if (list.length === 1 && idx === 0) {
        const el = audioRef.current;
        if (el) {
          try {
            el.currentTime = 0;
          } catch (err) {}
          connectEngine();
          el.play()
            .then(() => setIsPlaying(true))
            .catch(() => {});
        }
        return;
      }
      const nextIdx = idx < 0 ? 0 : (idx + dir + list.length) % list.length;
      playTrack(list[nextIdx]);
    },
    [connectEngine, playTrack]
  );

  const onAudioError = () => {
    const el = audioRef.current;
    const tr = currentRef.current;
    if (!el || !tr) return;
    if (proxiedRef.current && !triedDirectRef.current && tr.preview) {
      triedDirectRef.current = true;
      proxiedRef.current = false;
      el.src = tr.preview;
      try {
        engine.applySpeedTo(el, fxRef.current.speed);
      } catch (err) {}
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
      return;
    }
    setIsPlaying(false);
  };

  const onTimeUpdate = () => {
    const el = audioRef.current;
    if (!el) return;
    const t = el.currentTime || 0;
    setCurrentTime(t);
    const lp = loopRef.current;
    if (lp.on && lp.a != null && lp.b != null && lp.b - lp.a > 0.3 && t >= lp.b) {
      try {
        el.currentTime = lp.a;
      } catch (err) {}
    }
  };

  const onLoadedMetadata = () => {
    const el = audioRef.current;
    if (!el) return;
    const d = Number(el.duration);
    if (isFinite(d) && d > 0) setDuration(d);
  };

  const onEnded = () => {
    setIsPlaying(false);
    if (autoNextRef.current) playAdjacent(1);
  };

  const seekTo = useCallback((sec) => {
    const el = audioRef.current;
    if (!el) return;
    const d = isFinite(el.duration) && el.duration > 0 ? el.duration : duration || 0;
    const t = clamp(Number(sec) || 0, 0, d || 0);
    try {
      el.currentTime = t;
    } catch (err) {}
    setCurrentTime(t);
  }, [duration]);

  const seekBy = useCallback(
    (delta) => {
      const el = audioRef.current;
      if (!el) return;
      seekTo((el.currentTime || 0) + delta);
    },
    [seekTo]
  );

  const nudgeVolume = useCallback((delta) => {
    setFx((f) => ({
      ...f,
      muted: false,
      volume: clamp((Number(f.volume) || 0) + delta, 0, 1),
    }));
  }, []);

  const toggleMute = useCallback(() => {
    setFx((f) => ({ ...f, muted: !f.muted }));
  }, []);

  const onScratch = useCallback((dx) => {
    const el = audioRef.current;
    if (!el) return;
    try {
      engine.scratchBend(el, dx);
    } catch (err) {}
  }, []);

  const onScratchEnd = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    try {
      engine.restoreRate(el);
      engine.applySpeedTo(el, fxRef.current.speed);
    } catch (err) {}
  }, []);

  const toggleLoop = useCallback(() => {
    if (loopOn) {
      setLoopOn(false);
      toast('Loop A/B off.');
      return;
    }
    const el = audioRef.current;
    if (loopA == null || loopB == null) {
      const t = el ? el.currentTime || 0 : 0;
      const d = el && isFinite(el.duration) && el.duration > 0 ? el.duration : duration || 30;
      setLoopA(t);
      setLoopB(Math.min(d, t + 15));
      toast('Loop A/B armed — repeating this hook.');
    } else {
      toast('Loop A/B on.');
    }
    setLoopOn(true);
  }, [loopOn, loopA, loopB, duration, toast]);

  const onChopPad = useCallback(
    (i) => {
      const el = audioRef.current;
      const d = el && isFinite(el.duration) && el.duration > 0 ? el.duration : duration || 30;
      const seg = d / 8;
      const target = clamp(seg * i, 0, Math.max(0, d - 0.05));
      setChopPad(i);
      try {
        clearTimeout(chopTimer.current);
      } catch (err) {}
      chopTimer.current = setTimeout(() => setChopPad(-1), 420);
      if (!currentRef.current || !el) return;
      connectEngine();
      try {
        el.currentTime = target;
      } catch (err) {}
      try {
        engine.applySpeedTo(el, fxRef.current.speed);
      } catch (err) {}
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
      setTimeout(() => {
        const e2 = audioRef.current;
        if (!e2 || !chopOn) return;
        e2.pause();
        setIsPlaying(false);
      }, 360);
    },
    [chopOn, connectEngine, duration]
  );

  /* -------------------------------------------------------- recorders */
  const [recording, setRecording] = useState(false);
  const [videoRecOn, setVideoRecOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const theaterCanvasRef = useRef(null);
  const pendingVideoRef = useRef(false);

  const toggleRecord = useCallback(async () => {
    if (recording) {
      const blob = await engine.stopAudioRec();
      setRecording(false);
      if (blob) {
        downloadBlob(blob, `spotvibe-master-${Date.now()}.webm`);
        toast('Master audio recording downloaded.');
      } else {
        toast('Recording was empty — nothing to save.');
      }
      return;
    }
    connectEngine();
    const ok = engine.startAudioRec();
    setRecording(!!ok);
    toast(ok ? 'Recording master audio — press again to stop.' : 'Audio recording is unavailable in this browser.');
  }, [recording, connectEngine, toast]);

  const registerCanvas = useCallback(
    (c) => {
      theaterCanvasRef.current = c;
      if (c && pendingVideoRef.current) {
        pendingVideoRef.current = false;
        try {
          const ok = engine.startVideoRec(c);
          setVideoRecOn(!!ok);
          toast(ok ? 'Recording the Aura Theater visualizer…' : 'Video recording is unavailable in this browser.');
        } catch (err) {
          setVideoRecOn(false);
        }
      }
    },
    [toast]
  );

  const toggleVideoRec = useCallback(async () => {
    if (videoRecOn) {
      const blob = await engine.stopVideoRec();
      setVideoRecOn(false);
      if (blob) {
        downloadBlob(blob, `spotvibe-visualizer-${Date.now()}.webm`);
        toast('Visualizer video downloaded.');
      } else {
        toast('Video recording was empty — nothing to save.');
      }
      return;
    }
    connectEngine();
    if (!theaterCanvasRef.current) {
      pendingVideoRef.current = true;
      setTheaterOpen(true);
      return;
    }
    try {
      const ok = engine.startVideoRec(theaterCanvasRef.current);
      setVideoRecOn(!!ok);
      toast(ok ? 'Recording the Aura Theater visualizer…' : 'Video recording is unavailable in this browser.');
    } catch (err) {
      setVideoRecOn(false);
    }
  }, [videoRecOn, connectEngine, toast]);

  const toggleMic = useCallback(async () => {
    if (micOn) {
      try {
        engine.stopMic();
      } catch (err) {}
      setMicOn(false);
      toast('Vocal Booth closed.');
      return;
    }
    try {
      const ok = await engine.startMic();
      setMicOn(!!ok);
      toast(ok ? 'Vocal Booth live — mic through stereo reverb + delay.' : 'Microphone unavailable or permission denied.');
    } catch (err) {
      setMicOn(false);
      toast('Microphone unavailable or permission denied.');
    }
  }, [micOn, toast]);

  /* --------------------------------------------------- crate actions */
  const createCrate = useCallback(
    (name) => {
      const nm = String(name || '').trim() || `Crate ${crates.length + 1}`;
      const c = { id: uid('crate'), name: nm, createdAt: Date.now(), tracks: [] };
      setCrates((list) => [...list, c]);
      setActiveCrateId(c.id);
      return `Crate “${nm}” created.`;
    },
    [crates.length]
  );

  const deleteCrate = useCallback(
    (id) => {
      const next = crates.filter((c) => c.id !== id);
      if (!next.length) {
        const fb = { id: 'crate-main', name: 'My Crate', createdAt: Date.now(), tracks: [] };
        setCrates([fb]);
        setActiveCrateId(fb.id);
        return;
      }
      setCrates(next);
      if (id === activeCrateId) setActiveCrateId(next[0].id);
    },
    [crates, activeCrateId]
  );

  const removeFromCrate = useCallback(
    (track) => {
      if (!track) return;
      setCrates((list) =>
        list.map((c) =>
          c.id === activeCrate.id
            ? { ...c, tracks: (c.tracks || []).filter((t) => t.id !== track.id) }
            : c
        )
      );
    },
    [activeCrate.id]
  );

  const clearCrate = useCallback(() => {
    setCrates((list) =>
      list.map((c) => (c.id === activeCrate.id ? { ...c, tracks: [] } : c))
    );
  }, [activeCrate.id]);

  const autoSequence = useCallback(() => {
    const arc = buildVibeArc(crateTracks);
    setCrates((list) =>
      list.map((c) => (c.id === activeCrate.id ? { ...c, tracks: arc } : c))
    );
    return `Vibe Arc sequenced — chill opener → peak energy (${arc.length} tracks).`;
  }, [activeCrate.id, crateTracks]);

  const createPlaylist = useCallback(async () => {
    const token = authRef.current.token;
    if (!token) return 'Connect Spotify first to create a real playlist.';
    if (!crateTracks.length) return 'Add tracks to your crate first.';
    try {
      const res = await createSpotifyPlaylist(
        token,
        `${activeCrate.name} — SpotVibe`,
        crateTracks
      );
      return `Spotify playlist created — ${res.added} tracks${res.missed ? ` (${res.missed} unmatched)` : ''}.`;
    } catch (err) {
      if (err && (err.status === 401 || err.expired)) {
        handleExpired();
        return 'Spotify session expired — reconnect Spotify and try again.';
      }
      return 'Playlist creation failed — Spotify rejected the request.';
    }
  }, [activeCrate.name, crateTracks, handleExpired]);

  const copyTracklist = useCallback(async () => {
    if (!crateTracks.length) return 'Your crate is empty.';
    const ok = await copyText(tracklistText(crateTracks));
    return ok ? '' : 'Clipboard blocked — copy the tracklist manually.';
  }, [crateTracks]);

  const shareMix = useCallback(async () => {
    if (!crateTracks.length) return 'Add tracks to your crate first.';
    const url = buildMixUrl(activeCrate.name || 'SpotVibe Mixtape', crateTracks);
    try {
      window.history.replaceState({}, '', url);
    } catch (err) {}
    const ok = await copyText(url);
    return ok ? 'Shareable mixtape link copied.' : 'Clipboard blocked — the link is in your address bar.';
  }, [activeCrate.name, crateTracks]);

  const exportJson = useCallback(() => {
    const ok = exportStudioBackup({
      crates,
      liked,
      skipped,
      searches: savedSearches,
      tracks: raw,
      seed1,
      seed2,
      seed3,
    });
    return ok ? '' : 'Export blocked by the browser.';
  }, [crates, liked, skipped, savedSearches, raw, seed1, seed2, seed3]);

  const importFile = useCallback(async (file) => {
    try {
      const data = await readStudioBackup(file);
      if (!data) return 'That file is not a SpotVibe studio backup.';
      if (Array.isArray(data.crates) && data.crates.length) setCrates(data.crates);
      if (Array.isArray(data.liked)) setLiked(data.liked);
      if (Array.isArray(data.skipped)) setSkipped(data.skipped);
      if (Array.isArray(data.searches)) setSavedSearches(data.searches);
      const restored = (data.current && data.current.tracks) || data.tracks || [];
      if (Array.isArray(restored) && restored.length) {
        setRaw(restored);
        setModeLabel('Backup Restore');
        setNote('Studio backup imported — your previous search results are back.');
      }
      return 'Studio backup imported.';
    } catch (err) {
      return 'Import failed — invalid backup file.';
    }
  }, []);

  const makePoster = useCallback(async () => {
    if (!crateTracks.length) return 'Your crate is empty.';
    const blob = await renderCratePoster(activeCrate.name, crateTracks, themeObj);
    if (!blob) return 'Poster render failed in this browser.';
    const ok = downloadBlob(blob, `spotvibe-${safeFile(activeCrate.name)}-poster.png`);
    return ok ? '' : 'Poster download blocked.';
  }, [activeCrate.name, crateTracks, themeObj]);

  /* ------------------------------------------- saved searches + vibes */
  const saveSearch = useCallback(() => {
    const label =
      (seed1 || '').trim() ||
      (playlistUrl || '').trim() ||
      `Search ${savedSearches.length + 1}`;
    const item = {
      id: uid('s'),
      label,
      seed1,
      seed2,
      seed3,
      filters: filterState,
    };
    setSavedSearches((list) => [item, ...list.filter((s) => s.label !== label)].slice(0, 20));
    toast(`Saved search “${label}”.`);
  }, [seed1, seed2, seed3, playlistUrl, filterState, savedSearches.length, toast]);

  const handleVibe = useCallback(
    (v) => {
      if (!v) return;
      const seeds = [v.seed1 || '', v.seed2 || '', v.seed3 || ''].filter(Boolean);
      if (v.filters && typeof v.filters === 'object') {
        setFilters((f) => ({ ...f, ...v.filters }));
      }
      setActiveVibe(v.label || '');
      if (!seeds.length) return;
      setSeed1(seeds[0] || '');
      setSeed2(seeds[1] || '');
      setSeed3(seeds[2] || '');
      setBlend(seeds.length > 1);
      setPlaylistUrl('');
      runSearch({ seeds, playlistUrl: '' });
    },
    [runSearch]
  );

  /* --------------------------------------------------- swipe deck acts */
  const onSkip = useCallback(
    (track) => {
      if (!track) return;
      setSkipped((list) => (list.includes(track.id) ? list : [...list, track.id]));
    },
    []
  );

  const resetSkipped = useCallback(() => {
    setSkipped([]);
    toast('Skipped tracks restored.');
  }, [toast]);

  /* --------------------------------------------- hash mixtape on load */
  useEffect(() => {
    try {
      const h = window.location.hash || '';
      if (!h.startsWith('#mix=')) return;
      const mix = decodeMix(h);
      if (mix && mix.tracks && mix.tracks.length) {
        setRaw(mix.tracks);
        setModeLabel(`Shared Mixtape · ${mix.name}`);
        setNote(`Loaded shared mixtape “${mix.name}” (${mix.tracks.length} tracks). Nothing autoplays — press Play.`);
      }
    } catch (err) {}
  }, []);

  /* ---------------------------------------------------- keyboard layer */
  const actionsRef = useRef({});
  actionsRef.current = {
    togglePlay,
    toggleLoop,
    toggleMute,
    nudgeVolume,
    seekBy,
    chopPad: onChopPad,
    chopOn,
    studioOpen,
    cycleTheme: () => {
      const idx = THEMES.findIndex((t) => t.id === theme);
      pickTheme(THEMES[(idx + 1) % THEMES.length].id);
    },
  };

  useEffect(() => {
    const onKey = (e) => {
      const tgt = e.target;
      const tag = (tgt && tgt.tagName) || '';
      const isTyping =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tgt && tgt.isContentEditable);
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (k === 'Escape') {
        setHelpOpen(false);
        setTheaterOpen(false);
        setDrawerOpen(false);
        setConnectOpen(false);
        return;
      }
      if (isTyping) return;
      const a = actionsRef.current;
      const up = k.length === 1 ? k.toUpperCase() : k;

      if (k === ' ' || k === 'Spacebar') {
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        a.togglePlay();
        return;
      }
      if (k === 'ArrowUp') {
        e.preventDefault();
        a.nudgeVolume(0.05);
        return;
      }
      if (k === 'ArrowDown') {
        e.preventDefault();
        a.nudgeVolume(-0.05);
        return;
      }
      if (viewRef.current === 'swipe' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        return; // SwipeDeck owns ← / →
      }
      if (k === 'ArrowLeft') {
        e.preventDefault();
        a.seekBy(-5);
        return;
      }
      if (k === 'ArrowRight') {
        e.preventDefault();
        a.seekBy(5);
        return;
      }

      // Chop Track (8 pads) — Q..I while the chopper is armed.
      if (a.chopOn) {
        const ci = CHOP_KEYS.indexOf(up);
        if (ci >= 0 && up.length === 1) {
          e.preventDefault();
          a.chopPad(ci);
        }
        return;
      }
      // Studio Lab owns Z–M and its neighbours while open.
      if (a.studioOpen && up.length === 1) return;

      switch (up) {
        case 'L':
          a.toggleLoop();
          break;
        case 'S':
          setStudioOpen((v) => !v);
          break;
        case 'F':
          setTheaterOpen((v) => !v);
          break;
        case 'M':
          a.toggleMute();
          break;
        case 'T':
          a.cycleTheme();
          break;
        case 'G':
          setView('grid');
          break;
        case 'W':
          setView('swipe');
          break;
        case 'D':
          setView('dj');
          break;
        case 'C':
          setDrawerOpen((v) => !v);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ------------------------------------------------------------ render */
  const synthKeysEmpty = useMemo(() => new Set(), []);
  const droppedKeys = typing ? SYNTH_KEYS : synthKeysEmpty;

  const emptySet = useMemo(() => new Set(), []);
  const likedList = useMemo(() => liked.map((t) => t.id), [liked]);
  const crateList = useMemo(() => crateTracks.map((t) => t.id), [crateTracks]);

  const curLiked = current ? likedIds.has(current.id) : false;

  return (
    <div className="min-h-screen bg-[#121212] text-white/90">
      <audio
        ref={audioRef}
        preload="none"
        data-testid="main-audio"
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onEnded}
        onError={onAudioError}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      {/* -------------------------------------------------------- header */}
      <header className="sticky top-0 z-40 border-b border-white/5 bg-[#121212]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
              style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Icon name="spotify" size={18} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black leading-tight tracking-tight text-white">
                {APP_NAME.replace('APEX OMNIVERSE', '')}
                <span style={{ color: 'var(--accent)' }}>APEX OMNIVERSE</span>
              </h1>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">
                Song discovery · DJ mixer · workstation · zero autoplay
              </p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-full border border-white/8 bg-[#181818] px-2 py-1" role="group" aria-label="Theme switcher">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.label}
                  aria-label={`Theme: ${t.label}`}
                  aria-pressed={theme === t.id}
                  onClick={() => pickTheme(t.id)}
                  className={cx(
                    'h-5 w-5 rounded-full border-2 transition',
                    theme === t.id ? 'scale-110 border-white' : 'border-white/15 hover:border-white/50'
                  )}
                  style={{ background: t.swatch }}
                />
              ))}
            </div>

            <Btn
              tone={auth.token ? 'accent' : 'card'}
              onClick={() => (auth.token ? disconnect() : setConnectOpen(true))}
              title={auth.token ? 'Disconnect Spotify' : 'Connect Spotify (PKCE, Client ID only)'}
            >
              <Icon name="spotify" size={13} />
              {auth.token ? profile?.display_name || 'Connected' : 'Connect Spotify'}
            </Btn>

            <Btn tone={micOn ? 'accent' : 'card'} active={micOn} onClick={toggleMic} title="Live mic → Stereo Reverb & Delay (Vocal Booth)">
              <Icon name="mic" size={13} />
              {micOn ? 'Vocal Booth ON' : 'Vocal Booth'}
            </Btn>

            <Btn tone={recording ? 'danger' : 'card'} active={recording} onClick={toggleRecord} title="Record the mastered mix to .webm">
              <Icon name={recording ? 'pause' : 'record'} size={13} />
              {recording ? 'REC…' : 'REC Master Audio'}
            </Btn>

            <Btn tone={videoRecOn ? 'danger' : 'card'} active={videoRecOn} onClick={toggleVideoRec} title="Record Aura Theater visualizer + audio to .webm">
              <Icon name="film" size={13} />
              {videoRecOn ? 'REC Video…' : 'REC Visualizer Video'}
            </Btn>

            <Btn tone={studioOpen ? 'accent' : 'card'} active={studioOpen} onClick={() => setStudioOpen((v) => !v)} title="Studio Lab: sequencer, synth, arp, MIDI (S)">
              <Icon name="sliders" size={13} />
              Studio Lab
            </Btn>

            <Btn tone="card" onClick={() => setDrawerOpen(true)} title="Open My Crate (C)">
              <Icon name="heart" size={13} />
              My Crate
              <Badge>{crateTracks.length}</Badge>
            </Btn>

            <Btn tone="card" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts (?)">
              <Icon name="help" size={13} />
              ?
            </Btn>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-4 px-4 pb-[300px] pt-4">
        {/* --------------------------------------------------- Studio Lab */}
        <StudioLab
          open={studioOpen}
          onToggle={() => setStudioOpen((v) => !v)}
          onRecordToggle={toggleRecord}
          recording={recording}
          stepBpm={stepBpm}
          onBpmChange={setStepBpm}
          droppedKeys={droppedKeys}
        />

        {/* ------------------------------------------------- Spotify Finder */}
        <section className="rounded-2xl border border-white/5 bg-[#181818] p-3.5" aria-label="Trackify discovery">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-full border border-white/10 bg-[#121212] px-3.5 py-2 focus-within:border-[var(--accent)]/60">
              <Icon name="search" size={16} className="shrink-0 text-white/40" />
              <input
                value={seed1}
                onChange={(e) => setSeed1(e.target.value)}
                onKeyDown={onSearchKey}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                placeholder='Type any song or artist — e.g. "Cold December Rod Wave" or "Nights Frank Ocean"'
                aria-label="Seed song or artist"
                className="w-full bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none"
              />
              {seed1 ? (
                <button type="button" aria-label="Clear seed" onClick={() => setSeed1('')} className="text-white/35 hover:text-white">
                  <Icon name="close" size={13} />
                </button>
              ) : null}
            </div>

            <Btn tone={blend ? 'accent' : 'chip'} active={blend} onClick={() => setBlend((v) => !v)} title="Blend up to 3 seed songs into one DNA profile">
              3-Seed DNA Blender
            </Btn>

            <Btn tone="accent" onClick={doSearch} disabled={loading} title="Find similar vocal songs">
              {loading ? 'Digging…' : 'Trackify Search'}
            </Btn>
          </div>

          {blend ? (
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#121212] px-3.5 py-1.5">
                <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--accent)' }}>
                  Seed 2
                </span>
                <input
                  value={seed2}
                  onChange={(e) => setSeed2(e.target.value)}
                  onKeyDown={onSearchKey}
                  onFocus={() => setTyping(true)}
                  onBlur={() => setTyping(false)}
                  placeholder="Second song / artist (optional)"
                  aria-label="Seed 2"
                  className="w-full bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#121212] px-3.5 py-1.5">
                <span className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: 'var(--accent)' }}>
                  Seed 3
                </span>
                <input
                  value={seed3}
                  onChange={(e) => setSeed3(e.target.value)}
                  onKeyDown={onSearchKey}
                  onFocus={() => setTyping(true)}
                  onBlur={() => setTyping(false)}
                  placeholder="Third song / artist (optional)"
                  aria-label="Seed 3"
                  className="w-full bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none"
                />
              </div>
            </div>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-full border border-white/8 bg-[#121212] px-3.5 py-1.5">
              <Icon name="spotify" size={14} className="shrink-0 text-white/40" />
              <input
                value={playlistUrl}
                onChange={(e) => setPlaylistUrl(e.target.value)}
                onKeyDown={onSearchKey}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                placeholder="…or paste a Spotify playlist link to mine its similar vocal tracks"
                aria-label="Spotify playlist URL"
                className="w-full bg-transparent text-[13px] text-white placeholder:text-white/30 focus:outline-none"
              />
            </div>
            <Badge>{auth.token ? 'Spotify Engine + Zero-Login fallback' : 'Zero-Login Mode (no account needed)'}</Badge>
            {modeLabel ? <Badge>{modeLabel}</Badge> : null}
          </div>

          {note ? (
            <p className="mt-2 rounded-lg border border-white/8 bg-[#121212]/70 px-3 py-2 text-[12px] leading-relaxed text-white/60" data-testid="discovery-note">
              {note}
            </p>
          ) : null}
        </section>

        {/* ------------------------------------------------------ FilterBar */}
        <FilterBar
          filters={filterState}
          setFilters={setFilters}
          seedArtist={seedArtist}
          refCamelot={refCamelot}
          count={baseTracks.length}
          total={raw.length}
          vibes={[]}
          savedSearches={savedSearches}
          activeVibe={activeVibe}
          onVibe={handleVibe}
          onSaveSearch={saveSearch}
          onRemoveVibe={() => {}}
          onRemoveSearch={(id) => setSavedSearches((list) => list.filter((s) => s.id !== id))}
        />

        {/* -------------------------------------------------- view switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-white/8 bg-[#181818] p-1">
            <Pill active={view === 'grid'} onClick={() => setView('grid')} title="Spotify Grid (G)">
              <Icon name="grid" size={13} /> Grid
            </Pill>
            <Pill active={view === 'swipe'} onClick={() => setView('swipe')} title="Rapid Swipe Deck (W)">
              <Icon name="layers" size={13} /> Swipe Deck
            </Pill>
            <Pill active={view === 'dj'} onClick={() => setView('dj')} title="Dual-Deck DJ Crossfader (D)">
              <Icon name="sliders" size={13} /> DJ Crossfader
            </Pill>
          </div>
          {view === 'swipe' && skipped.length ? (
            <Btn tone="chip" onClick={resetSkipped} title="Bring skipped tracks back into the Swipe Deck">
              Restore {skipped.length} skipped
            </Btn>
          ) : null}
          <span className="ml-auto text-[11px] font-semibold text-white/35">
            {baseTracks.length} vocal matches · Auto-Play Next is {autoNext ? 'ON' : 'OFF'} · nothing autoplays
          </span>
        </div>

        {/* ------------------------------------------------------- content */}
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="loading-skeletons">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-white/5 bg-[#181818] p-3">
                <div className="skeleton aspect-square w-full rounded-lg" />
                <div className="skeleton mt-3 h-3.5 w-3/4 rounded" />
                <div className="skeleton mt-2 h-3 w-1/2 rounded" />
                <div className="mt-3 flex gap-2">
                  <div className="skeleton h-7 w-16 rounded-full" />
                  <div className="skeleton h-7 w-16 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : view === 'swipe' ? (
          <SwipeDeck
            tracks={swipeTracks}
            onSkip={onSkip}
            onSave={addToCrate}
            onPlay={playTrack}
            onLike={toggleLike}
            currentId={current ? current.id : ''}
            isPlaying={isPlaying}
            likedIds={likedList}
            crateIds={crateList}
            onCrate={addToCrate}
          />
        ) : view === 'dj' ? (
          <DjDecks tracks={baseTracks} />
        ) : baseTracks.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="track-grid">
            {baseTracks.map((t) => (
              <TrackCard
                key={t.id}
                track={t}
                isCurrent={!!current && current.id === t.id}
                isPlaying={isPlaying}
                onPlay={playTrack}
                onMore={moreLikeThis}
                liked={likedIds.has(t.id)}
                onLike={toggleLike}
                inCrate={crateIds.has(t.id)}
                onCrate={addToCrate}
                seedCamelot={refCamelot}
                seedArtist={seedArtist}
              />
            ))}
          </div>
        ) : (
          <section className="rounded-2xl border border-dashed border-white/10 bg-[#181818] px-5 py-12 text-center" data-testid="empty-state">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              <Icon name="spotify" size={26} />
            </div>
            <h2 className="mt-4 text-lg font-black tracking-tight text-white">Start digging</h2>
            <p className="mx-auto mt-1.5 max-w-xl text-[13px] leading-relaxed text-white/55">
              Works instantly in <strong className="text-white/80">Zero-Login Mode</strong> — type a seed song
              or paste a Spotify playlist link. Vocal-only matches, BPM + Camelot badges, inline Spotify embeds
              and 100% manual playback.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {['Cold December Rod Wave', 'Nights Frank Ocean', 'Melodic Pain Rap', 'Late Night R&B'].map((s) => {
                const map = {
                  'Melodic Pain Rap': 'Pain Rap',
                  'Late Night R&B': 'R&B',
                };
                return (
                  <Btn
                    key={s}
                    tone="chip"
                    onClick={() => {
                      setBlend(false);
                      setSeed1(s);
                      setSeed2('');
                      setSeed3('');
                      runSearch({ seeds: [s], playlistUrl: '' });
                    }}
                  >
                    {s}
                  </Btn>
                );
              })}
              <Btn tone="chip" onClick={() => setDrawerOpen(true)} title="Open My Crate">
                My Crate
              </Btn>
              <Btn tone="chip" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts (?)">
                ? Shortcuts
              </Btn>
            </div>
            {raw.length > 0 ? (
              <p className="mt-3 text-[12px] text-white/40">
                {raw.length} tracks loaded but your filters hide them all — loosen the era, rarity or harmonic key filter.
              </p>
            ) : null}
          </section>
        )}
      </main>

      {/* ------------------------------------------------------- PlayerBar */}
      <PlayerBar
        track={current}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        currentTime={currentTime}
        duration={duration}
        onSeek={seekTo}
        fx={fx}
        setFx={setFx}
        fxOpen={fxOpen}
        setFxOpen={setFxOpen}
        autoNext={autoNext}
        setAutoNext={setAutoNext}
        onNext={() => playAdjacent(1)}
        onPrev={() => playAdjacent(-1)}
        loopA={loopA}
        loopB={loopB}
        setLoopA={setLoopA}
        setLoopB={setLoopB}
        clearLoops={() => {
          setLoopA(null);
          setLoopB(null);
          setLoopOn(false);
        }}
        chopOn={chopOn}
        setChopOn={setChopOn}
        chopPad={chopPad}
        onChopPad={onChopPad}
        onScratch={onScratch}
        onScratchEnd={onScratchEnd}
        onTheater={() => setTheaterOpen(true)}
        liked={curLiked}
        onLike={() => toggleLike(current)}
        queueCount={baseTracks.length}
      />

      {/* ----------------------------------------------------- CrateDrawer */}
      <CrateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        crates={crates}
        activeCrateId={activeCrate.id}
        onSelectCrate={(id) => setActiveCrateId(id)}
        onNewCrate={createCrate}
        onDeleteCrate={deleteCrate}
        tracks={crateTracks}
        onRemove={removeFromCrate}
        onClear={clearCrate}
        onPlay={playTrack}
        currentId={current ? current.id : ''}
        isPlaying={isPlaying}
        likedIds={likedList}
        onLike={toggleLike}
        onAutoSequence={autoSequence}
        onCreateSpotify={createPlaylist}
        onCopyTracklist={copyTracklist}
        onShare={shareMix}
        onExportJson={exportJson}
        onImportFile={importFile}
        onPoster={makePoster}
        spotifyConnected={!!auth.token}
        onSpotifyConnect={() => setConnectOpen(true)}
        note={note}
      />

      {/* ----------------------------------------------------- AuraTheater */}
      <AuraTheater
        open={theaterOpen}
        track={current}
        onClose={() => setTheaterOpen(false)}
        registerCanvas={registerCanvas}
        videoRecOn={videoRecOn}
        onVideoRec={toggleVideoRec}
      />

      {/* --------------------------------------------------------- HelpHud */}
      <HelpHud open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* ----------------------------------------------- Connect dialog */}
      {connectOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 px-4 backdrop-blur-md"
          role="dialog"
          aria-label="Connect Spotify"
          onClick={() => setConnectOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#181818] p-5 shadow-[0_30px_90px_rgba(0,0,0,0.8)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-black tracking-tight text-white">Connect Spotify</h3>
              <button type="button" aria-label="Close" className="text-white/40 hover:text-white" onClick={() => setConnectOpen(false)}>
                <Icon name="close" size={15} />
              </button>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/55">
              Authorization Code with PKCE — only your own Spotify <strong className="text-white/80">Client ID</strong> is needed
              (stored in this browser, no client secret). Add this Redirect URI in your Spotify app:
            </p>
            <code className="mt-2 block break-all rounded-lg border border-white/8 bg-[#121212] px-3 py-2 text-[11.5px] text-white/70">
              {typeof window !== 'undefined' ? window.location.origin + '/' : ''}
            </code>
            <input
              value={clientIdInput}
              onChange={(e) => setClientIdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') startConnect();
              }}
              placeholder="Spotify Client ID"
              aria-label="Spotify Client ID"
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#121212] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-[var(--accent)]/60 focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <Btn tone="chip" onClick={() => setConnectOpen(false)}>
                Cancel
              </Btn>
              <Btn tone="accent" onClick={startConnect} title="Open Spotify's PKCE consent screen">
                <Icon name="spotify" size={13} /> Connect
              </Btn>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-white/40">
              Zero-Login mode keeps working without any connection — Spotify only adds direct search,
              Liked Songs saving and real playlist export.
            </p>
          </div>
        </div>
      ) : null}

      {/* ------------------------------------------------------------ toast */}
      {toastMsg ? (
        <div
          className="pointer-events-none fixed bottom-[190px] left-1/2 z-[90] -translate-x-1/2 rounded-full border border-white/10 bg-[#242424] px-4 py-2 text-[12.5px] font-semibold text-white shadow-[0_18px_50px_rgba(0,0,0,0.7)]"
          role="status"
          data-testid="toast"
        >
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
