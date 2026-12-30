import React, { useState } from 'react';
import { platformLinks, RARITY_OPTIONS, SOUND_PROFILES } from '../lib/itunes.js';

export default function SongCard({
  track,
  isActive,
  isPlaying,
  inCrate,
  onPlay,
  onDig,
  onDeck,
  onCrate,
}) {
  const [artFailed, setArtFailed] = useState(false);
  const links = platformLinks(track);
  const profileLabels = track.profiles
    .map((p) => (SOUND_PROFILES.find((s) => s.id === p) || {}).label)
    .filter(Boolean)
    .slice(0, 2);

  return (
    <article
      className={
        'group glass relative flex flex-col overflow-hidden rounded-2xl transition-all duration-300 hover:-translate-y-1 hover:border-white/20 ' +
        (isActive ? 'aura-glow border-[#1db954]/60' : '')
      }
    >
      {/* Artwork */}
      <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#0d0d12] via-[#111120] to-[#0d0d12]">
        {track.art && !artFailed ? (
          <img
            src={track.art}
            alt={track.title + ' cover art'}
            loading="lazy"
            width="600"
            height="600"
            onError={() => setArtFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl opacity-40">♫</div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020204] via-transparent to-transparent opacity-80" />

        {/* Badges */}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#1db954] backdrop-blur">
            {track.year || '—'}
          </span>
          {track.isGem && (
            <span className="rounded-full bg-[#8b5cf6]/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
              ◆ Deep Cut
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-label={'Play ' + track.title}
          className={
            'absolute bottom-2 right-2 grid h-11 w-11 place-items-center rounded-full text-white shadow-xl transition-all duration-200 ' +
            (isActive && isPlaying
              ? 'bg-gradient-to-br from-[#1db954] to-[#22d3ee] scale-100'
              : 'bg-[#1db954] opacity-90 hover:scale-110 group-hover:opacity-100')
          }
        >
          {isActive && isPlaying ? (
            <span className="flex gap-[3px]">
              <span className="h-4 w-[3px] rounded bg-black/80" />
              <span className="h-4 w-[3px] rounded bg-black/80" />
            </span>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="translate-x-[1px]">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
      </div>

      {/* Meta */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-white" title={track.title}>
            {track.title}
          </h3>
          <p className="truncate text-xs font-medium text-zinc-400" title={track.artist}>
            {track.artist}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500" title={track.album}>
            {track.album}
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {track.bpm ? (
            <span className="rounded-md bg-[#22d3ee]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#22d3ee]">
              {track.bpm} BPM
            </span>
          ) : null}
          {track.camelot && track.camelot !== '—' ? (
            <span className="rounded-md bg-[#8b5cf6]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#c4b5fd]">
              {track.camelot}
              {track.key && track.key !== '—' ? ' · ' + track.key : ''}
            </span>
          ) : null}
          <span className="rounded-md bg-[#1db954]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#1db954]">
            {track.genre}
          </span>
          {profileLabels.map((l) => (
            <span key={l} className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-400">
              {l}
            </span>
          ))}
        </div>

        {/* Core actions */}
        <div className="mt-auto grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onPlay(track)}
            className="rounded-lg bg-[#1db954]/15 py-1.5 text-[11px] font-bold text-[#1db954] transition hover:bg-[#1db954]/25"
          >
            Play
          </button>
          <button
            type="button"
            onClick={() => onDig(track)}
            className="rounded-lg bg-[#22d3ee]/12 py-1.5 text-[11px] font-bold text-[#22d3ee] transition hover:bg-[#22d3ee]/22"
          >
            Dig Deeper
          </button>
          <button
            type="button"
            onClick={() => onDeck('A', track)}
            className="rounded-lg bg-white/[0.06] py-1.5 text-[11px] font-bold text-zinc-300 transition hover:bg-[#8b5cf6]/30 hover:text-white"
          >
            Deck A
          </button>
          <button
            type="button"
            onClick={() => onDeck('B', track)}
            className="rounded-lg bg-white/[0.06] py-1.5 text-[11px] font-bold text-zinc-300 transition hover:bg-[#8b5cf6]/30 hover:text-white"
          >
            Deck B
          </button>
        </div>

        <button
          type="button"
          onClick={() => onCrate(track)}
          className={
            'w-full rounded-lg py-1.5 text-[11px] font-bold transition ' +
            (inCrate
              ? 'bg-[#8b5cf6]/25 text-[#c4b5fd]'
              : 'bg-white/[0.04] text-zinc-300 hover:bg-[#8b5cf6]/20 hover:text-white')
          }
        >
          {inCrate ? '✓ In Crate' : '+ Crate'}
        </button>

        {/* 5-platform instant launchers */}
        <div className="flex items-center justify-between gap-1 border-t border-white/5 pt-2">
          {links.map((l) => (
            <a
              key={l.id}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              title={'Search ' + l.label + ': ' + track.title + ' ' + track.artist}
              style={{ color: l.color }}
              className="flex-1 rounded-md bg-white/[0.04] px-1 py-1 text-center text-[9px] font-bold uppercase tracking-wide transition hover:bg-white/[0.12]"
            >
              {l.id === 'soundcloud' ? 'SC' : l.id === 'whosampled' ? 'WS' : l.id === 'youtube' ? 'YT' : l.id === 'genius' ? 'GEN' : 'SPT'}
            </a>
          ))}
        </div>
      </div>
    </article>
  );
}
