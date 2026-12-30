import React, { useEffect, useRef, useState } from 'react';
import { SOUND_PROFILES, RARITY_OPTIONS } from '../lib/itunes.js';
import { fmtTime } from './ui.jsx';

export default function SwipeDeck({
  tracks,
  resetKey,
  nowPlayingId,
  playing,
  onPlay,
  onSkip,
  onSave,
  onDig,
  onDeck,
  isInCrate,
  crateName,
}) {
  const [index, setIndex] = useState(0);
  const [stats, setStats] = useState({ seen: 0, saved: 0 });
  const [flash, setFlash] = useState(null);
  const autoRef = useRef('');

  // Reset the deck whenever a new search / filter set is applied.
  useEffect(() => {
    autoRef.current = '';
    setIndex(0);
    setStats({ seen: 0, saved: 0 });
  }, [resetKey]);

  const track = tracks[index];

  // Auto-play the current hook (once per card).
  useEffect(() => {
    if (!track) return;
    if (autoRef.current === track.id) return;
    autoRef.current = track.id;
    onPlay(track);
  }, [track, onPlay]);

  const doSkip = () => {
    if (!track) return;
    try {
      onSkip(track);
    } catch (err) {}
    setStats((s) => ({ ...s, seen: s.seen + 1 }));
    setFlash('skip');
    setIndex((i) => i + 1);
    setTimeout(() => setFlash(null), 260);
  };

  const doSave = () => {
    if (!track) return;
    try {
      onSave(track);
    } catch (err) {}
    setStats((s) => ({ ...s, saved: s.saved + 1 }));
    setFlash('save');
    setIndex((i) => i + 1);
    setTimeout(() => setFlash(null), 260);
  };

  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        doSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        doSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!track) {
    return (
      <div className="glass mx-auto max-w-lg rounded-3xl border border-white/10 p-8 text-center">
        <p className="text-3xl">🃏</p>
        <p className="mt-2 text-lg font-black text-white">
          {tracks.length ? 'Deck cleared — you heard every cut' : 'No tracks to swipe'}
        </p>
        <p className="mt-1 text-sm text-zinc-400">
          {tracks.length
            ? `Skipped ${stats.seen} · Saved ${stats.saved}. Restart to hear them again.`
            : 'Search a vibe in Explorer Grid, then come back to swipe hooks.'}
        </p>
        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => {
              autoRef.current = '';
              setIndex(0);
              setStats({ seen: 0, saved: 0 });
            }}
            className="mt-4 rounded-full bg-gradient-to-r from-[#1db954] to-[#22d3ee] px-5 py-2 text-sm font-black text-black"
          >
            ↺ Restart Swipe Deck
          </button>
        )}
      </div>
    );
  }

  const isCurrent = nowPlayingId === track.id;
  const isPlaying = isCurrent && playing;
  const gemLabel = (RARITY_OPTIONS.find((r) => r.id === (track.isGem ? 'gem' : 'mainstream')) || {}).label;
  const profiles = track.profiles
    .map((p) => (SOUND_PROFILES.find((s) => s.id === p) || {}).label)
    .filter(Boolean)
    .slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-3 flex items-center justify-between text-[11px] font-bold text-zinc-400">
        <span>
          Card <span className="text-white">{index + 1}</span> / {tracks.length}
        </span>
        <span className="flex gap-3">
          <span>⏭ Skipped {stats.seen}</span>
          <span className="text-[#1db954]">💾 Saved {stats.saved}</span>
        </span>
      </div>

      <article
        className={
          'glass relative overflow-hidden rounded-3xl border p-4 transition-all duration-200 sm:p-6 ' +
          (flash === 'save'
            ? 'translate-x-4 border-[#1db954] opacity-80'
            : flash === 'skip'
              ? '-translate-x-4 border-[#f43f5e] opacity-80'
              : 'border-white/10')
        }
      >
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="relative shrink-0">
            <div className="absolute -inset-3 rounded-3xl bg-gradient-to-br from-[#1db954]/30 via-[#8b5cf6]/25 to-[#22d3ee]/25 blur-2xl" />
            <div className="relative h-52 w-52 overflow-hidden rounded-2xl bg-black/60 sm:h-60 sm:w-60">
              {track.art ? (
                <img
                  src={track.art}
                  alt={track.title + ' cover art'}
                  width="600"
                  height="600"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0';
                  }}
                />
              ) : (
                <div className="grid h-full w-full place-items-center text-4xl">💿</div>
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <h2 className="text-xl font-black leading-tight text-white sm:text-2xl">{track.title}</h2>
            <p className="mt-1 text-sm font-bold text-[#1db954]">{track.artist}</p>
            <p className="mt-0.5 truncate text-xs text-zinc-400">
              {track.album} · {track.year || '—'} · {track.genre}
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-1.5 sm:justify-start">
              {track.isGem && (
                <span className="rounded-full bg-[#8b5cf6]/20 px-2 py-0.5 text-[10px] font-black text-[#c4b5fd]">
                  💎 {gemLabel}
                </span>
              )}
              {profiles.map((p) => (
                <span key={p} className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                  {p}
                </span>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button
                type="button"
                onClick={() => onPlay(track)}
                className="rounded-full bg-gradient-to-r from-[#1db954] to-[#22d3ee] px-4 py-2 text-xs font-black text-black"
              >
                {isPlaying ? '❚❚ Pause Hook' : isCurrent ? '▶ Resume Hook' : '▶ Play 30s Hook'}
              </button>
              <button
                type="button"
                onClick={() => onDeck('A', track)}
                className="rounded-full bg-white/5 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
              >
                → Deck A
              </button>
              <button
                type="button"
                onClick={() => onDeck('B', track)}
                className="rounded-full bg-white/5 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
              >
                → Deck B
              </button>
              <button
                type="button"
                onClick={() => onDig(track)}
                className="rounded-full bg-white/5 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
              >
                🔎 Dig Deeper
              </button>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              {isInCrate(track.id) ? `✓ Already in ${crateName}` : `Saves into ${crateName}`}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={doSkip}
            className="rounded-2xl border border-[#f43f5e]/40 bg-[#f43f5e]/10 py-3 text-sm font-black text-[#fda4af] transition hover:bg-[#f43f5e]/20"
          >
            ← Skip <span className="hidden sm:inline text-[10px] font-bold text-zinc-400">(Left Arrow)</span>
          </button>
          <button
            type="button"
            onClick={doSave}
            className="rounded-2xl border border-[#1db954]/50 bg-[#1db954]/15 py-3 text-sm font-black text-[#7ee2a4] transition hover:bg-[#1db954]/25"
          >
            Save to Crate → <span className="hidden sm:inline text-[10px] font-bold text-zinc-400">(Right Arrow)</span>
          </button>
        </div>
      </article>
    </div>
  );
}
