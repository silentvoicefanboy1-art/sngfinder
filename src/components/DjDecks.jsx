// Dual-Deck DJ Crossfader: Deck A + Deck B with local .mp3/.wav file drop,
// crossfader EQ curve, Auto-DJ filter-sweep crossfade, and result picker.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Btn, Icon, Pill, clamp, fmtTime } from './ui.jsx';
import { engine } from '../lib/audioEngine.js';
import { extractPalette } from '../lib/colors.js';

function Deck({ id, otherTitle, onTitle }) {
  const audioRef = useRef(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [err, setErr] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [rate, setRate] = useState(1);

  const loadFile = useCallback(
    (file) => {
      try {
        if (!file) return;
        const ok = /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(file.name || '') || (file.type || '').startsWith('audio');
        if (!ok) {
          setErr('Drop a .mp3 or .wav file');
          return;
        }
        setErr('');
        if (url) URL.revokeObjectURL(url);
        const u = URL.createObjectURL(file);
        setUrl(u);
        setName(file.name.replace(/\.[^.]+$/, ''));
        onTitle && onTitle(file.name.replace(/\.[^.]+$/, ''));
        setPlaying(false);
        setTime(0);
        setDur(0);
      } catch (e) {
        setErr('Could not read that file');
      }
    },
    [url, onTitle]
  );

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !url) return undefined;
    const onMeta = () => {
      setDur(Number(el.duration) || 0);
      try {
        engine.attachDeck(id, el);
      } catch (e) {}
    };
    const onTime = () => setTime(Number(el.currentTime) || 0);
    const onEnd = () => setPlaying(false);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnd);
    };
  }, [url, id]);

  useEffect(() => {
    return () => {
      try {
        engine.detachDeck(id);
      } catch (e) {}
    };
  }, [id]);

  const toggle = async () => {
    const el = audioRef.current;
    if (!el || !url) return;
    try {
      if (playing) {
        el.pause();
        setPlaying(false);
      } else {
        engine.ensure && engine.ensure();
        try {
          engine.attachDeck(id, el);
        } catch (e) {}
        await el.play();
        setPlaying(true);
      }
    } catch (e) {
      setErr('Browser blocked playback — press Play again');
      setPlaying(false);
    }
  };

  const setSpeed = (r) => {
    try {
      if (audioRef.current) {
        audioRef.current.playbackRate = r;
        audioRef.current.preservesPitch = r === 1;
      }
      setRate(r);
    } catch (e) {}
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer?.files?.[0];
        if (f) loadFile(f);
      }}
      data-testid={`deck-${id}`}
      className="rounded-2xl border border-white/8 bg-[#181818] p-4"
      style={{
        boxShadow: dragOver ? '0 0 0 2px var(--accent) inset' : undefined,
      }}
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-black tracking-wider text-white">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)]">{id}</span>
          DECK {id}
        </span>
        {playing ? <Badge tone="accent">● LIVE</Badge> : <Badge>CUE</Badge>}
        {otherTitle ? <span className="max-w-[45%] truncate text-[10px] text-white/30">vs {otherTitle}</span> : null}
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-white/12 bg-[#121212] px-3 py-6 text-center">
        <p className="text-3xl opacity-60">🎛️</p>
        <p className="mt-1 truncate text-sm font-bold text-white" data-testid={`deck-${id}-title`}>
          {name || `Drop an .mp3 / .wav onto Deck ${id}`}
        </p>
        <p className="mt-0.5 text-[11px] text-white/40">Local files stay in your browser — nothing is uploaded.</p>
        <input
          id={`deck-file-${id}`}
          type="file"
          accept="audio/*,.mp3,.wav"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) loadFile(f);
            e.target.value = '';
          }}
        />
        <label
          htmlFor={`deck-file-${id}`}
          className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-[#242424] px-3 py-1.5 text-[12px] font-semibold text-white/80 transition hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
        >
          <Icon name="upload" size={12} />
          Load audio file
        </label>
      </div>

      <audio ref={audioRef} src={url || undefined} preload="metadata" crossOrigin="anonymous" className="hidden" />

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={!url}
          title={playing ? 'Pause deck' : 'Play deck (manual click only)'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-[0_0_22px_-8px_var(--accent)] transition hover:scale-105 disabled:opacity-35"
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[var(--accent)]" style={{ width: `${dur ? clamp(time / dur, 0, 1) * 100 : 0}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] tabular-nums text-white/45">
            <span>{fmtTime(time)}</span>
            <span>{fmtTime(dur)}</span>
          </div>
        </div>
        <input
          type="range"
          className="rng w-20"
          min={0}
          max={Math.max(1, dur)}
          step={0.01}
          value={Math.min(time, dur || 1)}
          aria-label={`Seek deck ${id}`}
          onChange={(e) => {
            const el = audioRef.current;
            if (el) {
              try {
                el.currentTime = Number(e.target.value);
              } catch (err) {}
            }
          }}
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <Pill active={rate === 1} onClick={() => setSpeed(1)}>1.00x</Pill>
        <Pill active={rate === 0.84} onClick={() => setSpeed(0.84)}>0.84x</Pill>
        <Pill active={rate === 0.74} onClick={() => setSpeed(0.74)}>0.74x</Pill>
        <Pill active={rate === 1.2} onClick={() => setSpeed(1.2)}>1.20x</Pill>
      </div>
      {err ? <p className="mt-2 text-[11px] text-amber-300/80">{err}</p> : null}
    </section>
  );
}

export default function DjDecks({ tracks = [] }) {
  const [cross, setCross] = useState(0.5);
  const [autoDj, setAutoDj] = useState(false);
  const dirRef = useRef(1);
  const [names, setNames] = useState({ A: '', B: '' });
  const timerRef = useRef(null);

  const setX = useCallback((v) => {
    const val = clamp(v, 0, 1);
    setCross(val);
    try {
      engine.setCrossfader(val);
    } catch (e) {}
  }, []);

  useEffect(() => {
    try {
      engine.setCrossfader(cross);
    } catch (e) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!autoDj) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      return undefined;
    }
    timerRef.current = setInterval(() => {
      setCross((c) => {
        let next = c + 0.02 * dirRef.current;
        if (next >= 1) {
          next = 1;
          dirRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
        }
        try {
          engine.setCrossfader(next);
        } catch (e) {}
        return next;
      });
    }, 90);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [autoDj]);

  return (
    <div className="mx-auto max-w-5xl failing">
      <div className="grid gap-4 md:grid-cols-2">
        <Deck id="A" otherTitle="" onTitle={(n) => setNames((s) => ({ ...s, A: n }))} />
        <Deck id="B" otherTitle="" onTitle={(n) => setNames((s) => ({ ...s, B: n }))} />
      </div>

      {/* Crossfader + Auto-DJ */}
      <div className="mt-4 rounded-2xl border border-white/8 bg-[#181818] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">DJ Crossfader</p>
          <div className="flex items-center gap-2">
            <Pill active={autoDj} onClick={() => setAutoDj((v) => !v)} title="Sweeps the crossfader automatically between decks">
              Auto-DJ Filter-Sweep Crossfade: {autoDj ? 'ON' : 'OFF'}
            </Pill>
            <Btn tone="chip" onClick={() => { dirRef.current = 1; setX(0); }} title="Snap to Deck A">
              A
            </Btn>
            <Btn tone="chip" onClick={() => setX(0.5)} title="Center crossfader">
              C
            </Btn>
            <Btn tone="chip" onClick={() => { dirRef.current = -1; setX(1); }} title="Snap to Deck B">
              B
            </Btn>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="w-16 text-[11px] font-bold text-white/55">A · {Math.round((1 - cross) * 100)}%</span>
          <div className="relative flex-1">
            <div
              className="h-3 rounded-full bg-gradient-to-r from-[var(--accent)] via-white/25 to-[var(--accent-2)]"
              title="Crossfader curve"
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={cross}
              aria-label="DJ crossfader"
              title="DJ crossfader — left is Deck A, right is Deck B"
              onChange={(e) => setX(Number(e.target.value))}
              className="rng rng-thin absolute inset-0 h-3 w-full"
            />
            <span
              className="pointer-events-none absolute -top-1 h-5 w-2 -translate-x-1/2 rounded-sm bg-white shadow-[0_0_12px_var(--accent)]"
              style={{ left: `${cross * 100}%` }}
            />
          </div>
          <span className="w-16 text-right text-[11px] font-bold text-white/55">{Math.round(cross * 100)}% · B</span>
        </div>

        <p className="mt-2 text-[10.5px] leading-relaxed text-white/40">
          Load any local .mp3/.wav on each deck, press each deck’s Play button, then sweep or enable Auto-DJ for a filter-sweep crossfade. Decks route through the same master bus as the FX rack, so records capture them too.
        </p>
      </div>

      {tracks.length ? (
        <div className="mt-4 rounded-2xl border border-white/8 bg-[#181818] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Quick play from current results</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tracks.slice(0, 12).map((t) => (
              <span key={t.id} className="max-w-[220px] truncate rounded-full border border-white/8 bg-[#242424] px-2.5 py-1 text-[11px] text-white/60" title={`${t.artist} — ${t.title}`}>
                {t.artist} — {t.title}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] text-white/35">
            Preview links are 30-second and stream cross-origin, so the DJ decks work best with local files dropped above.
          </p>
        </div>
      ) : null}
    </div>
  );
}
