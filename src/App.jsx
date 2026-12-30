import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SOUND_PROFILES,
  RARITY_OPTIONS,
  ERA_OPTIONS,
  VIBE_PRESETS,
  ROULETTE_SEEDS,
  searchVibes,
  searchMixtape,
  MIXTAPE_SCENARIOS,
  applyFilters,
  platformLinks,
} from './lib/itunes.js';
import engine, { SPEED_MODES, CHOP_KEYS } from './lib/audioEngine.js';
import { extractPalette, applyAuraVars } from './lib/colors.js';
import {
  loadVibes,
  saveVibes,
  loadCrates,
  saveCrates,
  loadActiveCrateId,
  saveActiveCrateId,
  loadSkipped,
  addSkipped,
  clearSkipped,
  uid,
} from './lib/storage.js';
import { Pill, Label, Skeletons, Toast } from './components/ui.jsx';
import SongCard from './components/SongCard.jsx';
import { AuraCanvas } from './components/Visualizer.jsx';
import { PrimeCanvas, PrimeTheater } from './components/AuraPrime.jsx';
import StudioDock from './components/StudioDock.jsx';
import { THEMES, loadTheme, applyTheme, decodeMix, downloadBlob } from './lib/prime.js';
import { createSynth, createMasterCapture } from './lib/primeStudio.js';
import PlayerBar from './components/PlayerBar.jsx';
import BeatLab from './components/BeatLab.jsx';
import DjStudio from './components/DjStudio.jsx';
import SwipeDeck from './components/SwipeDeck.jsx';
import CratesVault from './components/CratesVault.jsx';

const EMPTY_DECK = { track: null, playing: false, time: 0, duration: 30, speed: 1, volume: 0.9 };
const DEFAULT_FX = {
  focus: 'full',
  spatial: false,
  tape: false,
  speed: 'normal',
  subBass: 0,
  eq: [0, 0, 0, 0, 0],
  volume: 0.9,
  customRate: 1,
  sidechain: false,
};

const MIXTAPE_MOODS = [
  'late night cruise windows down',
  'hazy pluggnb love confession',
  '3am dark melodic trap ride',
  'rainy sunday indie chill',
  'soulful 90s sample flips',
  'lo-fi study beats with vinyl dust',
];
const HOUSE_PALETTE = ['#1db954', '#8b5cf6', '#22d3ee'];

const VIEWS = [
  { id: 'grid', label: '▦ Explorer Grid' },
  { id: 'swipe', label: '🃏 Rapid Swipe' },
  { id: 'dj', label: '🎧 DJ Mashup' },
];

export default function App() {
  // ---------- persisted vault ----------
  const [crates, setCrates] = useState(() => loadCrates());
  const [activeCrateId, setActiveCrateId] = useState(() => loadActiveCrateId());
  const [vibes, setVibes] = useState(() => loadVibes());
  const [skipped, setSkipped] = useState(() => loadSkipped());

  // ---------- discovery ----------
  const [seedA, setSeedA] = useState(VIBE_PRESETS[0].a);
  const [seedB, setSeedB] = useState('');
  const [blender, setBlender] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tracks, setTracks] = useState([]);
  const [streams, setStreams] = useState([]);
  const [searchedTerm, setSearchedTerm] = useState('');
  const [profile, setProfile] = useState('all');
  const [rarity, setRarity] = useState('all');
  const [era, setEra] = useState('all');
  const [view, setView] = useState('grid');
  const [searchCount, setSearchCount] = useState(0);
  const [keyFilter, setKeyFilter] = useState('all');
  const [mixtapeMode, setMixtapeMode] = useState(false);

  // ---------- PRIME studio ----------
  const [theme, setTheme] = useState(() => loadTheme());
  const [dockTab, setDockTab] = useState(null);
  const [recAudio, setRecAudio] = useState(false);
  const [recVideo, setRecVideo] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // ---------- player ----------
  const [nowPlaying, setNowPlaying] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [fx, setFx] = useState(DEFAULT_FX);
  const [loopA, setLoopA] = useState(null);
  const [loopB, setLoopB] = useState(null);
  const [loopActive, setLoopActive] = useState(false);
  const [chopOn, setChopOn] = useState(false);
  const [beatOpen, setBeatOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [theater, setTheater] = useState(false);
  const [digTrack, setDigTrack] = useState(null);
  const [palette, setPalette] = useState(HOUSE_PALETTE);
  const [toast, setToast] = useState('');

  // ---------- dual decks ----------
  const [deckA, setDeckA] = useState(EMPTY_DECK);
  const [deckB, setDeckB] = useState(EMPTY_DECK);
  const [crossfader, setCrossfader] = useState(0.5);
  const [autoDj, setAutoDj] = useState(false);
  const [activeDeck, setActiveDeck] = useState('A');

  // ---------- refs ----------
  const mainAudioRef = useRef(null);
  const synthRef = useRef(null);
  const captureRef = useRef(null);
  const videoCanvasRef = useRef(null);
  const recAudioRef = useRef(false);
  const recVideoRef = useRef(false);
  const deckARef = useRef(null);
  const deckBRef = useRef(null);
  const fxRef = useRef(fx);
  const loopRef = useRef({ a: null, b: null, active: false });
  const nowPlayingRef = useRef(null);
  const filteredRef = useRef([]);
  const skippedRef = useRef(skipped);
  const xfRef = useRef(crossfader);
  const decksRef = useRef({ A: deckA, B: deckB });
  const activeDeckRef = useRef(activeDeck);
  const transitioningRef = useRef(false);
  const toastTimer = useRef(0);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }, []);

  // ---------- ref sync ----------
  useEffect(() => {
    fxRef.current = fx;
  }, [fx]);
  useEffect(() => {
    loopRef.current = { a: loopA, b: loopB, active: loopActive };
  }, [loopA, loopB, loopActive]);
  useEffect(() => {
    nowPlayingRef.current = nowPlaying;
  }, [nowPlaying]);
  useEffect(() => {
    decksRef.current = { A: deckA, B: deckB };
  }, [deckA, deckB]);
  useEffect(() => {
    activeDeckRef.current = activeDeck;
  }, [activeDeck]);
  useEffect(() => {
    skippedRef.current = skipped;
  }, [skipped]);

  // ---------- persistence ----------
  useEffect(() => {
    saveVibes(vibes);
  }, [vibes]);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Import a shared #mix= mixtape link on first load.
  useEffect(() => {
    try {
      const mix = decodeMix(window.location.hash);
      if (mix && Array.isArray(mix.tracks) && mix.tracks.length) {
        const id = uid('crate');
        setCrates((prev) => [...prev, { id, name: mix.name || 'Shared Mixtape', createdAt: Date.now(), tracks: mix.tracks }]);
        setActiveCrateId(id);
        showToast(`🔗 Loaded shared mixtape "${mix.name || 'Shared Mixtape'}" (${mix.tracks.length} cuts)`);
      }
    } catch (err) {}
  }, [showToast]);
  useEffect(() => {
    saveCrates(crates);
  }, [crates]);
  useEffect(() => {
    saveActiveCrateId(activeCrateId);
  }, [activeCrateId]);

  useEffect(() => {
    return () => clearTimeout(toastTimer.current);
  }, []);

  // ---------- crate helpers ----------
  const activeCrate = useMemo(
    () => crates.find((c) => c.id === activeCrateId) || crates[0],
    [crates, activeCrateId]
  );
  const activeCrateName = activeCrate ? activeCrate.name : 'Crate';
  const activeCrateTrackIds = useMemo(
    () => new Set(((activeCrate && activeCrate.tracks) || []).map((t) => t.id)),
    [activeCrate]
  );
  const isInCrate = useCallback((id) => activeCrateTrackIds.has(id), [activeCrateTrackIds]);

  const toggleInCrate = useCallback(
    (track) => {
      if (!track || !activeCrate) return;
      const has = activeCrateTrackIds.has(track.id);
      const crateId = activeCrate.id;
      setCrates((prev) =>
        prev.map((c) => {
          if (c.id !== crateId) return c;
          if (has) return { ...c, tracks: c.tracks.filter((t) => t.id !== track.id) };
          return { ...c, tracks: [track, ...c.tracks] };
        })
      );
      showToast(has ? `Removed from ${activeCrate.name}` : `💾 Saved to ${activeCrate.name}`);
    },
    [activeCrate, activeCrateTrackIds, showToast]
  );

  const createCrate = useCallback(
    (name) => {
      const id = uid('crate');
      setCrates((prev) => [...prev, { id, name, createdAt: Date.now(), tracks: [] }]);
      setActiveCrateId(id);
      showToast(`New crate: ${name}`);
    },
    [showToast]
  );

  const deleteCrate = useCallback(
    (id) => {
      setCrates((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (next.length) {
          setActiveCrateId((cur) => (cur === id ? next[0].id : cur));
        }
        return next.length ? next : prev;
      });
      showToast('Crate deleted');
    },
    [showToast]
  );

  const clearCrate = useCallback(
    (id) => {
      setCrates((prev) => prev.map((c) => (c.id === id ? { ...c, tracks: [] } : c)));
      showToast('Crate cleared');
    },
    [showToast]
  );

  const removeFromCrate = useCallback((crateId, trackId) => {
    setCrates((prev) =>
      prev.map((c) => (c.id === crateId ? { ...c, tracks: c.tracks.filter((t) => t.id !== trackId) } : c))
    );
  }, []);

  const resetSkipped = useCallback(() => {
    const next = clearSkipped();
    skippedRef.current = next;
    setSkipped(next);
    showToast('Skipped list cleared — those tracks can appear again');
  }, [showToast]);

  // ---------- discovery ----------
  const skippedSet = useMemo(() => new Set(skipped.map(String)), [skipped]);

  const filteredRaw = useMemo(
    () => applyFilters(tracks, { profile, rarity, era, key: keyFilter }),
    [tracks, profile, rarity, era, keyFilter]
  );
  const visibleTracks = useMemo(() => {
    const list = filteredRaw.filter((t) => !skippedSet.has(t.id));
    return mixtapeMode ? list.slice(0, 15) : list;
  }, [filteredRaw, skippedSet, mixtapeMode]);
  const allKeys = useMemo(
    () => [...new Set(tracks.map((t) => t.camelot).filter((k) => k && k !== '—'))].slice(0, 12),
    [tracks]
  );
  useEffect(() => {
    filteredRef.current = visibleTracks;
  }, [visibleTracks]);

  const runSearch = useCallback(
    async (aInput = '', bInput = '') => {
      const a = String(aInput || '').trim();
      const b = String(bInput || '').trim();
      if (!a && !b) {
        showToast('Type a vibe, artist or sound first');
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await searchVibes(a || b, b, skippedRef.current);
        setTracks(res.tracks || []);
        setStreams(res.streams || []);
        setSearchedTerm(a + (b ? ' × ' + b : ''));
        setSearchCount((n) => n + 1);
        if (!res.tracks || res.tracks.length === 0) {
          setErrorMsg(
            'No playable 30s previews came back for that vibe. Try a different seed, or reset the skipped list in the Crate Vault.'
          );
        }
      } catch (err) {
        setErrorMsg('Discovery streams could not complete. Check your connection and hit Search again.');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  // First load: hydrate the grid with the house vibe.
  useEffect(() => {
    runSearch(VIBE_PRESETS[0].a, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSearchSubmit = (e) => {
    e.preventDefault();
    runSearch(seedA, blender ? seedB : '');
  };

  const roulette = () => {
    const pool = ROULETTE_SEEDS.slice();
    const i = Math.floor(Math.random() * pool.length);
    const j = Math.floor(Math.random() * pool.length);
    const a = pool[i];
    const b = pool[j === i ? (j + 1) % pool.length : j];
    const useBlend = Math.random() < 0.45;
    setSeedA(a);
    setSeedB(b);
    setBlender(useBlend);
    showToast(useBlend ? `🎲 Roulette: ${a} × ${b}` : `🎲 Roulette: ${a}`);
    runSearch(a, useBlend ? b : '');
  };

  const saveVibe = () => {
    const a = seedA.trim();
    const b = blender ? seedB.trim() : '';
    if (!a && !b) {
      showToast('Nothing to save — type a seed first');
      return;
    }
    const label = a + (b ? ' × ' + b : '');
    if (vibes.some((v) => v.label.toLowerCase() === label.toLowerCase())) {
      showToast('That vibe pill is already pinned');
      return;
    }
    setVibes((prev) => [{ id: uid('vibe'), label, a, b }, ...prev].slice(0, 24));
    showToast(`📌 Pinned "${label}" to Quick Vibe Pills`);
  };

  const removeVibe = (id) => {
    setVibes((prev) => prev.filter((v) => v.id !== id));
    showToast('Vibe pill removed');
  };

  const applyVibe = (a, b) => {
    setSeedA(a);
    setSeedB(b || '');
    setBlender(Boolean(b));
    setProfile('all');
    setRarity('all');
    setEra('all');
    runSearch(a, b || '');
  };

  // ---------- player ----------
  const playTrack = useCallback(
    async (track) => {
      if (!track || !track.preview) {
        showToast('No preview available for this track');
        return;
      }
      const el = mainAudioRef.current;
      if (!el) return;
      try {
        engine.ensureCtx();
        engine.attachMain(el);
        const cur = nowPlayingRef.current;
        if (cur && cur.id === track.id) {
          if (el.paused) {
            try {
              await el.play();
            } catch (err) {}
          } else {
            try {
              el.pause();
            } catch (err) {}
          }
          return;
        }
        nowPlayingRef.current = track;
        setNowPlaying(track);
        setTime(0);
        const approx = track.durationMs ? Math.min(30, track.durationMs / 1000) : 30;
        setDuration(approx > 1 ? approx : 30);
        setLoopA(null);
        setLoopB(null);
        setLoopActive(false);

        const ok = await engine.loadMain(track.preview);
        if (!ok) {
          showToast('Preview stream unavailable — try another cut');
          return;
        }
        const mode = SPEED_MODES[fxRef.current.speed] || SPEED_MODES.normal;
        try {
          el.playbackRate = mode.rate;
          if ('preservesPitch' in el) el.preservesPitch = false;
          await el.play();
        } catch (err) {}
      } catch (err) {
        showToast('Playback failed — try another track');
      }
    },
    [showToast]
  );

  const togglePlay = useCallback(() => {
    const el = mainAudioRef.current;
    if (!el) return;
    if (!nowPlayingRef.current) {
      const first = filteredRef.current[0];
      if (first) playTrack(first);
      else showToast('Search a vibe first, then press play');
      return;
    }
    try {
      engine.ensureCtx();
      engine.attachMain(el);
      if (el.paused) el.play().catch(() => {});
      else el.pause();
    } catch (err) {}
  }, [playTrack, showToast]);

  const stepTrack = useCallback(
    (dir) => {
      const list = filteredRef.current;
      if (!list.length) return;
      const cur = nowPlayingRef.current;
      const idx = cur ? list.findIndex((t) => t.id === cur.id) : -1;
      let nextIdx;
      if (idx === -1) nextIdx = dir > 0 ? 0 : list.length - 1;
      else nextIdx = (idx + dir + list.length) % list.length;
      playTrack(list[nextIdx]);
    },
    [playTrack]
  );

  const seek = useCallback((t) => {
    const el = mainAudioRef.current;
    if (!el) return;
    try {
      const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : 30;
      el.currentTime = Math.max(0, Math.min(dur - 0.05, t));
      setTime(el.currentTime);
    } catch (err) {}
  }, []);

  // Main audio element events (loop enforcement lives here).
  useEffect(() => {
    const el = mainAudioRef.current;
    if (!el) return undefined;
    const onTime = () => {
      try {
        const l = loopRef.current;
        if (l.active && l.a != null && l.b != null && l.b > l.a + 0.15 && el.currentTime >= l.b) {
          el.currentTime = l.a;
        }
      } catch (err) {}
      setTime(el.currentTime || 0);
    };
    const onMeta = () => {
      setDuration(isFinite(el.duration) && el.duration > 0 ? el.duration : 30);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      const list = filteredRef.current;
      if (list.length > 1) stepTrack(1);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('durationchange', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('durationchange', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, [stepTrack]);

  // Album color sync.
  useEffect(() => {
    let cancelled = false;
    const art = nowPlaying && nowPlaying.art;
    if (!art) return () => {};
    extractPalette(art)
      .then((p) => {
        if (!cancelled && Array.isArray(p) && p.length) {
          setPalette(p);
          applyAuraVars(p);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [nowPlaying]);

  // FX handler — pushes straight into the live Web Audio graph.
  const onFx = useCallback((patch) => {
    setFx((prev) => {
      const next = { ...prev, ...patch };
      try {
        if ('focus' in patch) engine.applyFocus(next.focus);
        if ('spatial' in patch) engine.applySpatial(next.spatial);
        if ('tape' in patch) engine.applyTape(next.tape);
        if ('speed' in patch) {
          engine.applySpeed(next.speed, true);
          const el = mainAudioRef.current;
          if (el) {
            const mode = next.speed === 'custom'
              ? { rate: next.customRate || 1 }
              : (SPEED_MODES[next.speed] || SPEED_MODES.normal);
            el.playbackRate = mode.rate;
            if ('preservesPitch' in el) el.preservesPitch = false;
          }
        }
        if ('subBass' in patch) engine.applySubBass(next.subBass);
        if ('eq' in patch && Array.isArray(patch.eq)) {
          patch.eq.forEach((v, i) => engine.applyEq(i, v));
        }
        if ('volume' in patch) engine.applyVolume(next.volume);
        if ('customRate' in patch) {
          engine.setCustomRate(next.customRate);
          const el = mainAudioRef.current;
          if (el) {
            el.playbackRate = next.customRate;
            if ('preservesPitch' in el) el.preservesPitch = false;
          }
        }
        if ('sidechain' in patch) engine.setSidechain(next.sidechain);
      } catch (err) {}
      return next;
    });
  }, []);

  // Loop + chop.
  const setLoopAatCurrent = useCallback(() => {
    const el = mainAudioRef.current;
    if (!el || !nowPlayingRef.current) return;
    const t = Math.round((el.currentTime || 0) * 100) / 100;
    setLoopA(t);
    if (loopB != null && loopB <= t + 0.15) {
      setLoopB(null);
      showToast(`Loop A set at ${t.toFixed(2)}s — pick a later B point`);
    } else {
      showToast(`Loop A set at ${t.toFixed(2)}s`);
    }
  }, [loopB, showToast]);

  const setLoopBatCurrent = useCallback(() => {
    const el = mainAudioRef.current;
    if (!el || !nowPlayingRef.current) return;
    const t = Math.round((el.currentTime || 0) * 100) / 100;
    if (loopA == null) {
      setLoopA(0);
      setLoopB(t);
      showToast(`Loop A defaulted to 0.00s · B set at ${t.toFixed(2)}s`);
      return;
    }
    if (t <= loopA + 0.15) {
      showToast('Loop B must be after Loop A — let the track play a bit more');
      return;
    }
    setLoopB(t);
    setLoopActive(true);
    showToast(`🔁 Looping ${loopA.toFixed(2)}s → ${t.toFixed(2)}s`);
  }, [loopA, showToast]);

  const clearLoop = useCallback(() => {
    setLoopA(null);
    setLoopB(null);
    setLoopActive(false);
  }, []);

  const dur = duration > 0 ? duration : 30;
  const chopSegments = useMemo(
    () => Array.from({ length: 8 }, (_, i) => ({ start: (i * dur) / 8, end: ((i + 1) * dur) / 8 })),
    [dur]
  );

  const chopTo = useCallback(
    (i) => {
      const el = mainAudioRef.current;
      if (!el || !nowPlayingRef.current) return;
      const seg = chopSegments[i];
      if (!seg) return;
      try {
        el.currentTime = seg.start + 0.01;
        setTime(seg.start);
        if (el.paused) el.play().catch(() => {});
      } catch (err) {}
      setChopOn(true);
    },
    [chopSegments]
  );

  // ---------- decks ----------
  const setDeck = useCallback((id, patch) => {
    const apply = (prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) });
    if (id === 'A') setDeckA(apply);
    else setDeckB(apply);
  }, []);

  const loadDeckRaw = useCallback(
    async (id, track) => {
      const el = id === 'A' ? deckARef.current : deckBRef.current;
      if (!el || !track || !track.preview) return false;
      try {
        engine.ensureCtx();
        engine.attachDeck(id, el);
        const cur = decksRef.current[id] || EMPTY_DECK;
        setDeck(id, {
          track,
          playing: false,
          time: 0,
          duration: 30,
          speed: cur.speed,
          volume: cur.volume,
        });
        const ok = await engine.loadDeck(el, track.preview);
        if (!ok) return false;
        try {
          el.playbackRate = cur.speed;
          if ('preservesPitch' in el) el.preservesPitch = false;
        } catch (err) {}
        engine.applyCrossfader(xfRef.current);
        try {
          await el.play();
        } catch (err) {}
        return true;
      } catch (err) {
        return false;
      }
    },
    [setDeck]
  );

  const loadDeck = useCallback(
    async (id, track) => {
      setView((v) => (v === 'grid' ? 'dj' : v));
      const ok = await loadDeckRaw(id, track);
      if (ok) showToast(`Deck ${id} ▶ ${track.title}`);
      else showToast(`Deck ${id}: preview unavailable for that cut`);
    },
    [loadDeckRaw, showToast]
  );

  const toggleDeck = useCallback(
    async (id) => {
      const el = id === 'A' ? deckARef.current : deckBRef.current;
      if (!el) return;
      const cur = decksRef.current[id];
      if (!cur || !cur.track) {
        showToast(`Load a track into Deck ${id} first`);
        return;
      }
      try {
        engine.ensureCtx();
        engine.attachDeck(id, el);
        engine.applyCrossfader(xfRef.current);
        if (el.paused) {
          await el.play();
          setActiveDeck(id);
        } else {
          el.pause();
        }
      } catch (err) {}
    },
    [showToast]
  );

  const deckSpeed = useCallback(
    (id, v) => {
      const el = id === 'A' ? deckARef.current : deckBRef.current;
      try {
        if (el) {
          el.playbackRate = v;
          if ('preservesPitch' in el) el.preservesPitch = false;
        }
      } catch (err) {}
      setDeck(id, { speed: v });
    },
    [setDeck]
  );

  const deckVolume = useCallback(
    (id, v) => {
      try {
        engine.setDeckVolume(id, v);
      } catch (err) {}
      setDeck(id, { volume: v });
    },
    [setDeck]
  );

  const deckSeek = useCallback(
    (id, t) => {
      const el = id === 'A' ? deckARef.current : deckBRef.current;
      if (!el) return;
      try {
        const d = isFinite(el.duration) && el.duration > 0 ? el.duration : 30;
        el.currentTime = Math.max(0, Math.min(d - 0.05, t));
        setDeck(id, { time: el.currentTime });
      } catch (err) {}
    },
    [setDeck]
  );

  const deckEject = useCallback(
    (id) => {
      const el = id === 'A' ? deckARef.current : deckBRef.current;
      try {
        if (el) {
          el.pause();
          el.removeAttribute('src');
          el.load();
        }
      } catch (err) {}
      setDeck(id, { track: null, playing: false, time: 0, duration: 30 });
    },
    [setDeck]
  );

  const onCrossfader = useCallback((v) => {
    const val = Math.max(0, Math.min(1, v));
    xfRef.current = val;
    setCrossfader(val);
    try {
      engine.applyCrossfader(val);
    } catch (err) {}
  }, []);

  // Deck element events.
  useEffect(() => {
    const attached = [];
    const attach = (id, el) => {
      if (!el) return;
      const onTime = () => {
        setDeck(id, {
          time: el.currentTime || 0,
          duration: isFinite(el.duration) && el.duration > 0 ? el.duration : 30,
        });
      };
      const onPlay = () => {
        setDeck(id, { playing: true });
        setActiveDeck(id);
      };
      const onPause = () => setDeck(id, { playing: false });
      const onEnded = () => setDeck(id, { playing: false });
      el.addEventListener('timeupdate', onTime);
      el.addEventListener('play', onPlay);
      el.addEventListener('pause', onPause);
      el.addEventListener('ended', onEnded);
      attached.push([el, onTime, onPlay, onPause, onEnded]);
    };
    attach('A', deckARef.current);
    attach('B', deckBRef.current);
    return () => {
      attached.forEach(([el, onTime, onPlay, onPause, onEnded]) => {
        el.removeEventListener('timeupdate', onTime);
        el.removeEventListener('play', onPlay);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('ended', onEnded);
      });
    };
  }, [setDeck]);

  // Auto-DJ crossfade: when the live deck is ~2.4s from the end, load the next
  // result into the idle deck and slide the crossfader across.
  useEffect(() => {
    if (!autoDj) return undefined;
    const timer = setInterval(async () => {
      if (transitioningRef.current) return;
      try {
        const cur = activeDeckRef.current;
        const el = cur === 'A' ? deckARef.current : deckBRef.current;
        const other = cur === 'A' ? 'B' : 'A';
        const curTrack = (decksRef.current[cur] || {}).track;
        if (!el || !curTrack || el.paused) return;
        if (!isFinite(el.duration) || el.duration <= 0) return;
        const remaining = el.duration - el.currentTime;
        if (remaining > 2.4 || remaining < 0.05) return;
        const list = filteredRef.current;
        if (!list || list.length < 2) return;
        const idx = list.findIndex((t) => t.id === curTrack.id);
        const nextTrack = list[(idx + 1 + list.length) % list.length];
        if (!nextTrack || nextTrack.id === curTrack.id) return;
        transitioningRef.current = true;
        const ok = await loadDeckRaw(other, nextTrack);
        if (ok) {
          const from = cur === 'A' ? 0 : 1;
          const to = cur === 'A' ? 1 : 0;
          try {
            engine.sweepFilter(1800);
          } catch (err) {}
          xfRef.current = from;
          setCrossfader(from);
          try {
            engine.applyCrossfader(from);
          } catch (err) {}
          const steps = 20;
          for (let i = 1; i <= steps; i += 1) {
            // eslint-disable-next-line no-await-in-loop
            await new Promise((r) => setTimeout(r, 90));
            const v = from + (to - from) * (i / steps);
            xfRef.current = v;
            setCrossfader(v);
            try {
              engine.applyCrossfader(v);
            } catch (err) {}
          }
          activeDeckRef.current = other;
          setActiveDeck(other);
          try {
            el.pause();
          } catch (err) {}
          showToast(`🎚 Auto-DJ → ${nextTrack.title}`);
        }
        transitioningRef.current = false;
      } catch (err) {
        transitioningRef.current = false;
      }
    }, 250);
    return () => clearInterval(timer);
  }, [autoDj, activeDeck, deckA.track, deckB.track, filteredRaw, loadDeckRaw, showToast]);

  // Initial crossfader + bag.
  useEffect(() => {
    try {
      engine.applyCrossfader(0.5);
    } catch (err) {}
  }, []);

  // ---------- skip / dig / deck send ----------
  const skipTrack = useCallback((track) => {
    if (!track) return;
    const next = addSkipped(track.id);
    skippedRef.current = next;
    setSkipped(next);
  }, []);

  const openDig = useCallback((track) => setDigTrack(track), []);

  const digInto = (a, b) => {
    setDigTrack(null);
    setView('grid');
    setSeedA(a);
    setSeedB(b || '');
    setBlender(Boolean(b));
    setProfile('all');
    setRarity('all');
    setEra('all');
    runSearch(a, b || '');
  };

  // ---------- PRIME handlers ----------
  const pickTheme = useCallback(
    (id) => {
      applyTheme(id);
      setTheme(id);
      const t = THEMES.find((x) => x.id === id);
      showToast(`🎨 Theme → ${t ? t.label : id}`);
    },
    [showToast]
  );

  const bendTrack = useCallback((rate) => {
    const el = mainAudioRef.current;
    if (!el) return;
    try {
      el.playbackRate = Math.max(0.5, Math.min(2, rate));
      if ('preservesPitch' in el) el.preservesPitch = false;
    } catch (err) {}
  }, []);

  const brakeTrack = useCallback(() => {
    const el = mainAudioRef.current;
    if (!el || !nowPlayingRef.current) {
      showToast('Play a track first, then hit the brake');
      return;
    }
    showToast('🛑 Turntable Brake — spinning down…');
    try {
      const start = el.playbackRate || 1;
      let step = 0;
      const timer = setInterval(() => {
        step += 1;
        try {
          el.playbackRate = Math.max(0.25, start * (1 - step / 12));
          if (step >= 12) {
            clearInterval(timer);
            el.pause();
            const mode = SPEED_MODES[fxRef.current.speed] || SPEED_MODES.normal;
            el.playbackRate = mode.rate;
          }
        } catch (err) {
          clearInterval(timer);
        }
      }, 55);
    } catch (err) {}
  }, [showToast]);

  const getSynth = useCallback(() => {
    if (!synthRef.current) {
      try {
        synthRef.current = createSynth();
      } catch (err) {
        synthRef.current = null;
      }
    }
    return synthRef.current;
  }, []);

  const registerCanvas = useCallback((canvas) => {
    videoCanvasRef.current = canvas || null;
  }, []);

  const toggleRecAudio = useCallback(async () => {
    try {
      if (!captureRef.current) captureRef.current = createMasterCapture();
      const cap = captureRef.current;
      if (!cap) {
        showToast('Recorder unavailable in this browser');
        return;
      }
      if (recAudioRef.current) {
        recAudioRef.current = false;
        setRecAudio(false);
        const blob = await cap.stopAudio();
        if (blob) {
          downloadBlob('spotvibe-master-' + Date.now() + '.webm', blob);
          showToast('\uD83D\uDCBE Master audio downloaded');
        }
      } else {
        const res = cap.startAudio();
        showToast(res && res.msg ? res.msg : 'Audio recorder toggled');
        if (res && res.ok) {
          recAudioRef.current = true;
          setRecAudio(true);
        }
      }
    } catch (err) {
      recAudioRef.current = false;
      setRecAudio(false);
      showToast('Audio recorder unavailable in this browser');
    }
  }, [showToast]);

  const toggleRecVideo = useCallback(async () => {
    try {
      if (!captureRef.current) captureRef.current = createMasterCapture();
      const cap = captureRef.current;
      if (!cap) {
        showToast('Recorder unavailable in this browser');
        return;
      }
      if (recVideoRef.current) {
        recVideoRef.current = false;
        setRecVideo(false);
        const blob = await cap.stopVideo();
        if (blob) {
          downloadBlob('spotvibe-visualizer-' + Date.now() + '.webm', blob);
          showToast('\uD83C\uDFA5 Visualizer video downloaded');
        }
      } else {
        const res = cap.startVideo(videoCanvasRef.current);
        showToast(res && res.msg ? res.msg : 'Video recorder toggled');
        if (res && res.ok) {
          recVideoRef.current = true;
          setRecVideo(true);
        }
      }
    } catch (err) {
      recVideoRef.current = false;
      setRecVideo(false);
      showToast('Open Theater Mode first, then try REC Video');
    }
  }, [showToast]);

  const toggleMixtape = useCallback(async () => {
    if (mixtapeMode) {
      setMixtapeMode(false);
      showToast('\u26A1 15-Track Mixtape Builder off');
      return;
    }
    setMixtapeMode(true);
    setLoading(true);
    setErrorMsg('');
    try {
      const typed = String(seedA || '').trim();
      const scenario = typed || MIXTAPE_SCENARIOS[Math.floor(Math.random() * MIXTAPE_SCENARIOS.length)];
      const res = await searchMixtape(scenario, skippedRef.current, 15);
      setTracks(res.tracks || []);
      setStreams(res.streams || []);
      setSearchedTerm('\u26A1 Mixtape: ' + scenario);
      setSearchCount((n) => n + 1);
      setProfile('all');
      setRarity('all');
      setEra('all');
      setKeyFilter('all');
      showToast('\u26A1 15-Track Mixtape built for "' + scenario + '"');
    } catch (err) {
      setErrorMsg('Mixtape builder could not reach the discovery streams. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, [mixtapeMode, seedA, showToast]);

  const createCrateWithTracks = useCallback(
    (name, list) => {
      try {
        const id = uid('crate');
        const ordered = Array.isArray(list) ? list : [];
        setCrates((prev) => [
          ...prev,
          { id, name: String(name || 'Auto Energy Setlist').slice(0, 60), createdAt: Date.now(), tracks: ordered },
        ]);
        setActiveCrateId(id);
        showToast('\uD83D\uDDC4 Saved ' + ordered.length + ' tracks to "' + String(name || 'Auto Energy Setlist') + '"');
      } catch (err) {
        showToast('Could not save that crate');
      }
    },
    [showToast]
  );

  const importBackup = useCallback(
    (parsed) => {
      try {
        if (!parsed) {
          showToast('That backup file was not valid JSON');
          return;
        }
        if (Array.isArray(parsed.crates) && parsed.crates.length) {
          setCrates(parsed.crates);
          setActiveCrateId(parsed.crates[0].id);
        }
        if (Array.isArray(parsed.vibes) && parsed.vibes.length) setVibes(parsed.vibes);
        if (parsed.fx) onFx(parsed.fx);
        if (parsed.theme) pickTheme(parsed.theme);
        showToast('\uD83D\uDCE5 Studio backup restored');
      } catch (err) {
        showToast('Could not import that backup');
      }
    },
    [onFx, pickTheme, showToast]
  );

  const loadLocalFile = useCallback(
    async (file) => {
      try {
        if (!file) return;
        if (file.size > 45 * 1024 * 1024) {
          showToast('File too large \u2014 keep local drops under 45 MB');
          return;
        }
        const url = URL.createObjectURL(file);
        const track = {
          id: 'local-' + Date.now(),
          title: String(file.name || 'Local Track').replace(/\.[^.]+$/, ''),
          artist: 'Local File',
          album: 'Local Drop \u2014 Deck A',
          year: new Date().getFullYear(),
          genre: 'Local',
          preview: url,
          art: '',
          duration: 0,
          profiles: [],
          isGem: false,
          bpm: 0,
          camelot: '\u2014',
        };
        const ok = await loadDeckRaw('A', track);
        if (!ok) {
          showToast('Could not decode that local audio file');
          return;
        }
        try {
          const el = deckARef.current;
          if (el) {
            el.loop = false;
            const p = el.play();
            if (p && p.catch) p.catch(() => {});
          }
        } catch (err) {}
        showToast('\uD83D\uDCA5 Loaded ' + file.name + ' \u2192 Deck A + studio FX');
      } catch (err) {
        showToast('Unsupported local file \u2014 use MP3 or WAV');
      }
    },
    [loadDeckRaw, showToast]
  );

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e) => {
      const target = e.target || {};
      const tag = String(target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) return;
      if (chopOn && nowPlaying && CHOP_KEYS.includes(e.key.toUpperCase())) {
        e.preventDefault();
        chopTo(CHOP_KEYS.indexOf(e.key.toUpperCase()));
        return;
      }
      if (beatOpen && /^[1-8]$/.test(e.key)) {
        e.preventDefault();
        try {
          engine.triggerSfx(['subdrop', 'rewind', 'laser', 'riser', 'stab', 'rim', 'slide', 'airhorn'][Number(e.key) - 1]);
        } catch (err) {}
        return;
      }
      if (e.key === 'Escape') {
        if (theater) setTheater(false);
        else if (digTrack) setDigTrack(null);
        else if (vaultOpen) setVaultOpen(false);
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setDockTab((v) => (v === 'help' ? null : 'help'));
        return;
      }
      if (e.key === 'Escape' && dockTab) {
        setDockTab(null);
        return;
      }
      if (e.key === ' ' && view !== 'swipe' && view !== 'dj') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chopOn, nowPlaying, chopTo, beatOpen, theater, vaultOpen, digTrack, togglePlay, view, dockTab]);

  // ---------- render ----------
  const swipeResetKey = `${searchedTerm}|${profile}|${rarity}|${era}|${searchCount}`;
  const deckCandidates = filteredRaw;

  return (
    <div
      className="relative min-h-screen overflow-x-hidden pb-[236px] sm:pb-[168px]"
      onDragOver={(e) => {
        if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          if (!dragOver) setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        try {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (file) loadLocalFile(file);
        } catch (err) {}
      }}
    >
      <AuraCanvas palette={palette} variant="ambient" />
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-black/70 backdrop-blur-sm">
          <div className="rounded-3xl border-2 border-dashed border-[#22d3ee] px-10 py-8 text-center">
            <p className="text-3xl">🎵</p>
            <p className="mt-2 text-sm font-black text-white">Drop MP3 / WAV to load into Deck A studio FX</p>
          </div>
        </div>
      )}

      {/* ======= HEADER ======= */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#020204]/85 backdrop-blur-2xl">
        <div className="mx-auto max-w-[1600px] px-3 py-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#1db954] via-[#22d3ee] to-[#8b5cf6] text-base font-black text-black shadow-[0_0_24px_-6px_#1db954]">
                SV
              </span>
              <div className="leading-none">
                <h1 className="text-lg font-black tracking-tight text-white sm:text-xl">
                  SpotVibe <span className="grad-text">PRIME</span>
                </h1>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                  Zero login · Zero keys · Pure browser studio
                </p>
              </div>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <label
                title="Load local MP3/WAV files — drag & drop onto the page or pick here"
                className="cursor-pointer rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/10 px-3 py-1.5 text-[11px] font-black text-[#a5f3fc] hover:bg-[#22d3ee]/20"
              >
                📂 Local MP3/WAV
                <input
                  type="file"
                  accept=".mp3,.wav,.m4a,.ogg,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    try {
                      const f = e.target.files && e.target.files[0];
                      if (f) loadLocalFile(f);
                      e.target.value = '';
                    } catch (err) {}
                  }}
                />
              </label>
              <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1 md:flex">
                {VIEWS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setView(v.id)}
                    className={
                      'rounded-full px-3 py-1.5 text-[11px] font-black transition ' +
                      (view === v.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white')
                    }
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-black text-zinc-200 hover:bg-white/10"
              >
                🗄 Crate Vault
                <span className="ml-1.5 rounded-full bg-[#1db954]/20 px-1.5 py-0.5 text-[10px] text-[#7ee2a4]">
                  {activeCrate ? activeCrate.tracks.length : 0}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleMixtape}
                title="15-Track Mixtape Builder"
                className={
                  'rounded-full border px-3 py-1.5 text-[11px] font-black transition ' +
                  (mixtapeMode
                    ? 'border-amber-300/60 bg-amber-400/20 text-amber-100'
                    : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10')
                }
              >
                ⚡ 15-Track Mixtape
              </button>
              <button
                type="button"
                onClick={() => setDockTab('synth')}
                title="Live Synth · Loop Station · Vocal Booth"
                className="rounded-full border border-[#a855f7]/40 bg-[#a855f7]/10 px-3 py-1.5 text-[11px] font-black text-[#e9d5ff] hover:bg-[#a855f7]/20"
              >
                🎛 Studio
              </button>
              <button
                type="button"
                onClick={toggleRecAudio}
                className={
                  'rounded-full border px-3 py-1.5 text-[11px] font-black transition ' +
                  (recAudio
                    ? 'animate-pulse border-red-400/70 bg-red-500/30 text-red-100'
                    : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10')
                }
              >
                {recAudio ? '■ Stop Audio' : '● REC Master Audio'}
              </button>
              <button
                type="button"
                onClick={toggleRecVideo}
                className={
                  'rounded-full border px-3 py-1.5 text-[11px] font-black transition ' +
                  (recVideo
                    ? 'animate-pulse border-red-400/70 bg-red-500/30 text-red-100'
                    : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10')
                }
              >
                {recVideo ? '■ Stop Video' : '🎥 REC Visualizer Video'}
              </button>
              <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickTheme(t.id)}
                    title={t.label}
                    aria-label={'Theme ' + t.label}
                    className={
                      'h-4 w-4 rounded-full transition ' +
                      (theme === t.id
                        ? 'ring-2 ring-white ring-offset-1 ring-offset-[#020204]'
                        : 'opacity-60 hover:opacity-100')
                    }
                    style={{ background: t.color }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDockTab('help')}
                title="Keyboard shortcuts (?)"
                className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-[11px] font-black text-zinc-300 hover:bg-white/10"
              >
                ?
              </button>
            </div>
          </div>

          {/* Search / blender row */}
          <form onSubmit={onSearchSubmit} className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2">
              <input
                value={seedA}
                onChange={(e) => setSeedA(e.target.value)}
                placeholder="Artist, track, producer or sound…"
                aria-label="Seed A search"
                className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/60 px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#1db954]/70 focus:shadow-[0_0_0_3px_rgba(29,185,84,0.12)]"
              />
              {blender && (
                <>
                  <span className="shrink-0 text-xs font-black text-[#8b5cf6]">×</span>
                  <input
                    value={seedB}
                    onChange={(e) => setSeedB(e.target.value)}
                    placeholder="Seed B — blend it…"
                    aria-label="Seed B search"
                    className="min-w-0 flex-1 rounded-full border border-[#8b5cf6]/40 bg-black/60 px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#8b5cf6]"
                  />
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBlender((b) => !b)}
                title="Blend two artists or sounds together"
                className={
                  'rounded-full border px-3 py-2 text-[11px] font-black transition ' +
                  (blender
                    ? 'border-[#8b5cf6]/60 bg-[#8b5cf6]/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10')
                }
              >
                {blender ? '🎨 Vibe Blender ON' : '🎨 Vibe Blender'}
              </button>
              <button
                type="submit"
                className="rounded-full bg-gradient-to-r from-[#1db954] to-[#0f8f3f] px-4 py-2 text-xs font-black text-white shadow-[0_0_22px_-6px_#1db954] transition hover:brightness-110"
              >
                🔍 Search 5 Streams
              </button>
              <button
                type="button"
                onClick={roulette}
                className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] font-black text-zinc-200 hover:bg-white/10"
              >
                🎲 Roulette
              </button>
              <button
                type="button"
                onClick={saveVibe}
                className="rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/10 px-3 py-2 text-[11px] font-black text-[#a5f3fc] hover:bg-[#22d3ee]/20"
              >
                + Save Vibe
              </button>
            </div>
          </form>

          {/* Mobile view switcher */}
          <div className="mt-2 flex gap-1 md:hidden">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={
                  'flex-1 rounded-full px-2 py-1.5 text-[10px] font-black transition ' +
                  (view === v.id ? 'bg-white text-black' : 'bg-white/5 text-zinc-400')
                }
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ======= MAIN ======= */}
      <main className="relative z-10 mx-auto max-w-[1600px] px-3 pt-4 sm:px-4">
        {/* Quick Vibe Pills */}
        <section className="mb-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <Label>⚡ Quick Vibe Pills</Label>
            <span className="text-[10px] font-bold text-zinc-600">tap to search instantly</span>
          </div>
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {VIBE_PRESETS.map((p) => (
              <Pill
                key={p.id}
                active={searchedTerm === p.a && !loading}
                tone="green"
                onClick={() => applyVibe(p.a, p.b)}
              >
                {p.label}
              </Pill>
            ))}
            {vibes.map((v) => (
              <span key={v.id} className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => applyVibe(v.a, v.b)}
                  className={
                    'rounded-l-full border border-r-0 px-3.5 py-1.5 text-xs font-semibold tracking-wide transition ' +
                    (searchedTerm === v.label
                      ? 'border-[#22d3ee]/50 bg-[#22d3ee]/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-[#a5f3fc] hover:bg-white/10')
                  }
                >
                  📌 {v.label}
                </button>
                <button
                  type="button"
                  aria-label={'Remove vibe ' + v.label}
                  onClick={() => removeVibe(v.id)}
                  className="rounded-r-full border border-l-0 border-white/10 bg-white/[0.03] px-2 py-1.5 text-[10px] font-black text-zinc-500 hover:text-[#fda4af]"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        </section>

        {/* Filters */}
        <section className="glass mb-4 space-y-2.5 rounded-2xl border border-white/10 p-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <span className="w-[110px] shrink-0 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Sound Profile
            </span>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {SOUND_PROFILES.map((p) => (
                <Pill key={p.id} active={profile === p.id} tone="violet" onClick={() => setProfile(p.id)}>
                  {p.label}
                </Pill>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <span className="w-[110px] shrink-0 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Rarity
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RARITY_OPTIONS.map((r) => (
                <Pill key={r.id} active={rarity === r.id} tone="cyan" onClick={() => setRarity(r.id)}>
                  {r.label}
                </Pill>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <span className="w-[110px] shrink-0 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Era
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ERA_OPTIONS.map((r) => (
                <Pill key={r.id} active={era === r.id} tone="green" onClick={() => setEra(r.id)}>
                  {r.label}
                </Pill>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <span className="w-[110px] shrink-0 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Harmonic Key
            </span>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              <Pill active={keyFilter === 'all'} tone="cyan" onClick={() => setKeyFilter('all')}>
                All
              </Pill>
              {allKeys.map((k) => (
                <Pill key={k} active={keyFilter === k} tone="cyan" onClick={() => setKeyFilter(k)}>
                  {k}
                </Pill>
              ))}
            </div>
          </div>
        </section>

        {/* Result meta */}
        <section className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
          <span className="font-bold text-zinc-300">
            {loading ? 'Scanning 5 streams…' : `${visibleTracks.length} playable cuts`}
          </span>
          {searchedTerm && <span>· vibe “{searchedTerm}”</span>}
          <span>· {tracks.length} unique previews found</span>
          {skipped.length > 0 && <span>· {skipped.length} skipped</span>}
          {streams.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {streams.slice(0, 5).map((s) => (
                <span
                  key={s.id}
                  title={s.term}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-bold text-zinc-400"
                >
                  {s.label || s.id}
                </span>
              ))}
            </span>
          )}
        </section>

        {/* Content */}
        {loading ? (
          <Skeletons count={10} />
        ) : view === 'grid' ? (
          errorMsg && visibleTracks.length === 0 ? (
            <div className="glass mx-auto max-w-xl rounded-2xl border border-white/10 p-8 text-center">
              <p className="text-3xl">🛰️</p>
              <p className="mt-2 text-sm font-bold text-white">{errorMsg}</p>
              <button
                type="button"
                onClick={() => runSearch(seedA, blender ? seedB : '')}
                className="mt-4 rounded-full bg-gradient-to-r from-[#1db954] to-[#22d3ee] px-5 py-2 text-xs font-black text-black"
              >
                ↺ Retry discovery
              </button>
            </div>
          ) : visibleTracks.length === 0 ? (
            <div className="glass mx-auto max-w-xl rounded-2xl border border-white/10 p-8 text-center">
              <p className="text-3xl">🎛️</p>
              <p className="mt-2 text-sm font-bold text-white">
                No tracks match this filter combination.
              </p>
              <button
                type="button"
                onClick={() => {
                  setProfile('all');
                  setRarity('all');
                  setEra('all');
                }}
                className="mt-4 rounded-full bg-white/5 px-5 py-2 text-xs font-black text-zinc-200 hover:bg-white/10"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleTracks.map((t) => (
                <SongCard
                  key={t.id}
                  track={t}
                  isActive={nowPlaying && nowPlaying.id === t.id}
                  isPlaying={playing}
                  inCrate={isInCrate(t.id)}
                  onPlay={playTrack}
                  onDig={openDig}
                  onDeck={loadDeck}
                  onCrate={toggleInCrate}
                />
              ))}
            </div>
          )
        ) : view === 'swipe' ? (
          <SwipeDeck
            tracks={filteredRaw}
            resetKey={swipeResetKey}
            nowPlayingId={nowPlaying ? nowPlaying.id : null}
            playing={playing}
            onPlay={playTrack}
            onSkip={skipTrack}
            onSave={toggleInCrate}
            onDig={openDig}
            onDeck={loadDeck}
            isInCrate={isInCrate}
            crateName={activeCrateName}
          />
        ) : (
          <DjStudio
            decks={{ A: deckA, B: deckB }}
            crossfader={crossfader}
            onCrossfader={onCrossfader}
            autoDj={autoDj}
            onToggleAutoDj={() => {
              setAutoDj((v) => {
                showToast(!v ? 'Auto-DJ armed — crossfades into the next cut' : 'Auto-DJ off');
                return !v;
              });
            }}
            activeDeck={activeDeck}
            candidates={deckCandidates}
            onToggleDeck={toggleDeck}
            onDeckSpeed={deckSpeed}
            onDeckVolume={deckVolume}
            onDeckSeek={deckSeek}
            onDeckEject={deckEject}
            onLoadDeck={loadDeck}
          />
        )}
      </main>

      {/* ======= PLAYER ======= */}
      <PlayerBar
        track={nowPlaying}
        playing={playing}
        time={time}
        duration={duration}
        onToggle={togglePlay}
        onSeek={seek}
        onNext={() => stepTrack(1)}
        onPrev={() => stepTrack(-1)}
        hasNext={visibleTracks.length > 1}
        hasPrev={visibleTracks.length > 1}
        loopA={loopA}
        loopB={loopB}
        loopActive={loopActive}
        onSetA={setLoopAatCurrent}
        onSetB={setLoopBatCurrent}
        onToggleLoop={() => setLoopActive((v) => !v)}
        onClearLoop={clearLoop}
        chopOn={chopOn}
        onToggleChop={() => setChopOn((v) => !v)}
        onChop={chopTo}
        chopSegments={chopSegments}
        fx={fx}
        onFx={onFx}
        onOpenTheater={() => setTheater(true)}
        onOpenBeatLab={() => setBeatOpen((v) => !v)}
        onOpenVault={() => setVaultOpen(true)}
        onDig={openDig}
        onSendDeck={loadDeck}
        beatOpen={beatOpen}
        vaultOpen={vaultOpen}
        onBend={bendTrack}
        onBrake={brakeTrack}
      />

      {/* ======= DRAWERS / OVERLAYS ======= */}
      {beatOpen && <BeatLab onClose={() => setBeatOpen(false)} />}

      {vaultOpen && (
        <CratesVault
          crates={crates}
          activeCrateId={activeCrate ? activeCrate.id : activeCrateId}
          palette={palette}
          skippedCount={skipped.length}
          onClose={() => setVaultOpen(false)}
          onSelectCrate={(id) => setActiveCrateId(id)}
          onCreateCrate={createCrate}
          onDeleteCrate={deleteCrate}
          onClearCrate={clearCrate}
          onRemoveTrack={removeFromCrate}
          onResetSkipped={resetSkipped}
          onPlay={playTrack}
          toast={showToast}
        />
      )}

      {theater && (
        <PrimeTheater
          track={nowPlaying}
          palette={palette}
          playing={playing}
          onClose={() => setTheater(false)}
          canvasCb={registerCanvas}
          onRecVideo={toggleRecVideo}
          videoRec={recVideo}
        />
      )}

      {dockTab && (
        <StudioDock
          tab={dockTab}
          setTab={setDockTab}
          onClose={() => setDockTab(null)}
          synth={getSynth()}
          onToast={showToast}
          vault={{
            crates,
            vibes,
            activeCrate,
            fx,
            theme,
            onCreateCrate: createCrateWithTracks,
            onImportBackup: importBackup,
            onSetTheme: pickTheme,
          }}
          localFile={{ onFile: loadLocalFile }}
        />
      )}

      {digTrack && (
        <div
          className="fixed inset-0 z-[85] overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setDigTrack(null)}
        >
          <div
            role="dialog"
            aria-label="Dig Deeper"
            className="glass-strong mx-auto mt-[8vh] w-full max-w-lg rounded-3xl border border-white/10 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#22d3ee]">
                  🔎 Dig Deeper rabbit hole
                </p>
                <h3 className="mt-1 text-lg font-black leading-tight text-white">{digTrack.title}</h3>
                <p className="text-xs font-bold text-[#1db954]">
                  {digTrack.artist} · {digTrack.album}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDigTrack(null)}
                className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10"
              >
                Close ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => digInto(digTrack.artist, '')}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm font-bold text-zinc-100 hover:border-[#1db954]/50 hover:bg-white/[0.08]"
              >
                More from {digTrack.artist}
                <span className="block text-[10px] font-bold text-zinc-500">
                  full discography sweep across 5 streams
                </span>
              </button>
              <button
                type="button"
                onClick={() => digInto(digTrack.genre + ' deep cuts', digTrack.artist)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm font-bold text-zinc-100 hover:border-[#8b5cf6]/50 hover:bg-white/[0.08]"
              >
                {digTrack.genre} deep cuts
                <span className="block text-[10px] font-bold text-zinc-500">
                  blended with {digTrack.artist}
                </span>
              </button>
              <button
                type="button"
                onClick={() => digInto(digTrack.title + ' ' + digTrack.genre, '')}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm font-bold text-zinc-100 hover:border-[#22d3ee]/50 hover:bg-white/[0.08]"
              >
                Sounds like “{digTrack.title}”
                <span className="block text-[10px] font-bold text-zinc-500">
                  same title / genre / producer energy
                </span>
              </button>
              <button
                type="button"
                onClick={() => digInto(digTrack.album || digTrack.title, digTrack.artist)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm font-bold text-zinc-100 hover:border-[#1db954]/50 hover:bg-white/[0.08]"
              >
                Album rabbit hole: {digTrack.album || digTrack.title}
                <span className="block text-[10px] font-bold text-zinc-500">
                  instrumental, type-beat and B-side variants
                </span>
              </button>
              <button
                type="button"
                onClick={() => digInto(digTrack.title + ' remix', digTrack.artist)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm font-bold text-zinc-100 hover:border-[#8b5cf6]/50 hover:bg-white/[0.08]"
              >
                Remix / sample flip of {digTrack.title}
                <span className="block text-[10px] font-bold text-zinc-500">
                  chopped, flipped and slowed edits
                </span>
              </button>
            </div>

            <p className="mt-4 mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              Open outside SpotVibe
            </p>
            <div className="flex flex-wrap gap-1.5">
              {platformLinks(digTrack).map((l) => (
                <a
                  key={l.id}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold transition hover:bg-white/10"
                  style={{ color: l.color }}
                >
                  {l.label} ↗
                </a>
              ))}
              {digTrack.viewUrl && (
                <a
                  href={digTrack.viewUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10"
                >
                  Apple Music ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <Toast message={toast} />

      {/* Hidden audio elements */}
      <audio ref={mainAudioRef} preload="none" />
      <audio ref={deckARef} preload="none" />
      <audio ref={deckBRef} preload="none" />
    </div>
  );
}
