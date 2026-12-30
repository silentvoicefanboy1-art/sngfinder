// Official Spotify-style track card with inline Spotify embed, BPM/Camelot
// badge, Sonic Match %, harmonic highlight, platform links, like + crate.

import React, { useState } from 'react';
import { Badge, Btn, Icon, cx } from './ui.jsx';
import { platformLinks, spotifyEmbedUrl, harmonicMatch } from '../lib/catalog.js';

export default function TrackCard({
  track,
  isCurrent = false,
  isPlaying = false,
  onPlay,
  onMore,
  liked = false,
  onLike,
  inCrate = false,
  onCrate,
  seedCamelot = '',
  seedArtist = '',
}) {
  const [embed, setEmbed] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  if (!track) return null;
  const links = platformLinks(track);
  const harmonic = seedCamelot && track.camelot ? harmonicMatch(track.camelot, seedCamelot) : false;
  const playingThis = isCurrent && isPlaying;

  return (
    <article
      className={cx(
        'group relative flex flex-col overflow-hidden rounded-xl border bg-[#181818] p-3 transition-all duration-200 hover:bg-[#242424]',
        isCurrent
          ? 'border-[var(--accent)]/60 shadow-[0_0_36px_-14px_var(--accent)]'
          : 'border-white/5 hover:border-white/10'
      )}
      data-testid="track-card"
    >
      {/* Cover */}
      <div className="relative overflow-hidden rounded-lg bg-[#242424]">
        <div className="aspect-square w-full">
          {track.art && !artFailed ? (
            <img
              src={track.art}
              alt={`${track.title} cover art`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              onError={() => setArtFailed(true)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2a2a2a] to-[#181818] text-4xl text-white/20">
              ♪
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80" />

        {/* Sonic Match badge */}
        <span
          className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-black/70 px-2 py-0.5 text-[10.5px] font-extrabold text-[var(--accent-2)] backdrop-blur"
          title="Estimated sonic match to your seed blend"
        >
          {track.sonic}% MATCH
        </span>

        {harmonic ? (
          <span
            className="absolute right-2 top-2 rounded-full border border-violet-400/40 bg-violet-500/25 px-2 py-0.5 text-[10px] font-bold text-violet-100 backdrop-blur"
            title="Harmonic key match with your seed"
          >
            ⌁ KEY MATCH
          </span>
        ) : null}

        {/* Big play button — manual click only, never autoplay */}
        <button
          type="button"
          onClick={() => onPlay && onPlay(track)}
          aria-label={playingThis ? `Pause ${track.title}` : `Play ${track.title}`}
          title={track.preview ? (playingThis ? 'Pause' : 'Play preview') : 'No free preview — use Spotify Embed'}
          className={cx(
            'absolute bottom-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-lg shadow-black/50 transition-transform duration-200 hover:scale-105 active:scale-95',
            playingThis ? 'opacity-100' : 'opacity-95 group-hover:opacity-100'
          )}
        >
          <Icon name={playingThis ? 'pause' : 'play'} size={18} />
        </button>
      </div>

      {/* Meta */}
      <div className="mt-3 min-w-0">
        <h3 className="truncate text-[13.5px] font-bold text-white" title={track.title}>
          {track.title}
        </h3>
        <p className="mt-0.5 truncate text-[12px] font-medium text-white/60" title={track.artist}>
          {track.artist}
        </p>
        <p className="mt-0.5 truncate text-[10.5px] text-white/40" title={track.album}>
          {track.year ? `${track.year} · ` : ''}
          {track.album || track.genre || 'Single'}
        </p>
      </div>

      {/* Badges */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone="accent" title="Estimated tempo">
          {track.bpm || '—'} BPM
        </Badge>
        <Badge tone="violet" title={`Estimated key: ${track.key || '—'}`}>
          {track.camelot || '—'} {track.key ? String(track.key).replace(' major', '').replace(' minor', 'm') : ''}
        </Badge>
        <Badge tone={track.isGem ? 'cyan' : 'hot'} title={track.isGem ? 'Deep cut' : 'Mainstream pick'}>
          {track.isGem ? 'GEM' : 'HIT'}
        </Badge>
        {!track.preview ? <Badge tone="cyan" title="No free 30s preview — opens inline Spotify embed">EMBED</Badge> : null}
      </div>

      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Btn
          tone="accent"
          onClick={() => onPlay && onPlay(track)}
          title={playingThis ? 'Pause' : 'Play'}
          className="!px-3"
          active
        >
          <Icon name={playingThis ? 'pause' : 'play'} size={13} />
          {playingThis ? 'Pause' : 'Play'}
        </Btn>

        {track.spotifyId ? (
          <Btn
            tone={embed ? 'accentSoft' : 'chip'}
            active={false}
            onClick={() => setEmbed((v) => !v)}
            title="Toggle inline official Spotify embed player"
          >
            <Icon name="spotify" size={13} />
            {embed ? 'Hide Embed' : 'Spotify Embed'}
          </Btn>
        ) : null}

        <Btn onClick={() => onMore && onMore(track)} title="Find similar vocal songs">
          <Icon name="sparkle" size={13} />
          More Like This
        </Btn>

        <a
          href={links.spotify}
          target="_blank"
          rel="noopener noreferrer"
          title={track.spotifyId ? 'Open track on Spotify' : 'Search this track on Spotify'}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/5 bg-[#242424] px-2.5 py-1.5 text-[12px] font-semibold text-white/80 transition hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
        >
          <Icon name="external" size={12} />
          Spotify
        </a>
      </div>

      {/* Platform links + crate/like */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <a
          href={links.soundcloud}
          target="_blank"
          rel="noopener noreferrer"
          title={`Search ${track.title} on SoundCloud`}
          className="ext-chip"
        >
          SC
        </a>
        <a
          href={links.youtube}
          target="_blank"
          rel="noopener noreferrer"
          title={`Search ${track.title} on YouTube`}
          className="ext-chip"
        >
          YT
        </a>
        <a
          href={links.genius}
          target="_blank"
          rel="noopener noreferrer"
          title={`Find ${track.title} lyrics on Genius`}
          className="ext-chip"
        >
          Genius
        </a>
        <a
          href={links.whosampled}
          target="_blank"
          rel="noopener noreferrer"
          title={`See who sampled ${track.title}`}
          className="ext-chip"
        >
          WhoSampled
        </a>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => onLike && onLike(track)}
          title={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          aria-pressed={liked}
          className={cx(
            'rounded-full border px-2 py-1 text-[12px] transition',
            liked
              ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent-2)]'
              : 'border-white/5 bg-[#242424] text-white/60 hover:text-white'
          )}
        >
          <Icon name={liked ? 'heart' : 'heartLine'} size={13} />
          {liked ? 'Liked' : 'Like'}
        </button>
        <button
          type="button"
          onClick={() => onCrate && onCrate(track)}
          title={inCrate ? 'Remove from active crate' : 'Add to active crate'}
          className={cx(
            'rounded-full border px-2 py-1 text-[12px] font-semibold transition',
            inCrate
              ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent-2)]'
              : 'border-white/5 bg-[#242424] text-white/70 hover:text-white'
          )}
        >
          {inCrate ? '✓ In Crate' : '+ Crate'}
        </button>
      </div>

      {/* Inline Spotify embed (only mounted on explicit click) */}
      {embed && track.spotifyId ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-black">
          <iframe
            title={`Spotify player for ${track.title}`}
            src={spotifyEmbedUrl(track.spotifyId)}
            width="100%"
            height="160"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="block w-full"
          />
          <p className="px-2 py-1 text-[10px] text-white/40">Official Spotify embed — plays only when you press its Play button.</p>
        </div>
      ) : null}
    </article>
  );
}
