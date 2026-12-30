// Tinder-style Swipe Deck: ← Skip, → Save. ZERO autoplay — swiping never starts
// audio. Preview only plays from an explicit Play press.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Btn, Icon, clamp, cx } from './ui.jsx';
import { platformLinks, spotifyEmbedUrl } from '../lib/catalog.js';

export default function SwipeDeck({
  tracks = [],
  onSkip,
  onSave,
  onPlay,
  onLike,
  currentId = '',
  isPlaying = false,
  likedIds = [],
  crateIds = [],
  onCrate,
}) {
  const [i, setI] = useState(0);
  const [drag, setDrag] = useState({ x: 0, active: false, anim: false });
  const dragRef = useRef({ x: 0, active: false, startX: 0, moved: 0 });
  const [embed, setEmbed] = useState(false);

  useEffect(() => {
    setI((v) => (tracks.length ? Math.min(v, tracks.length - 1) : 0));
    setEmbed(false);
  }, [tracks.length, tracks]);

  const card = tracks[i];

  const commit = useCallback(
    (dir) => {
      if (!card) return;
      setDrag({ x: dir * 520, active: false, anim: true });
      if (dir > 0 && onSave) onSave(card);
      if (dir < 0 && onSkip) onSkip(card);
      window.setTimeout(() => {
        setDrag({ x: 0, active: false, anim: false });
        setI((v) => Math.min(v + 1, tracks.length));
        setEmbed(false);
      }, 200);
    },
    [card, onSave, onSkip, tracks.length]
  );

  const onDown = (e) => {
    if (!card) return;
    dragRef.current = { x: 0, active: true, startX: e.clientX, moved: 0 };
    setDrag({ x: 0, active: true, anim: false });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
  };
  const onMove = (e) => {
    if (!dragRef.current.active) return;
    const x = e.clientX - dragRef.current.startX;
    dragRef.current.x = x;
    dragRef.current.moved = Math.max(dragRef.current.moved, Math.abs(x));
    setDrag({ x, active: true, anim: false });
  };
  const onUp = (e) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (err) {}
    const x = dragRef.current.x;
    if (x > 110) commit(1);
    else if (x < -110) commit(-1);
    else setDrag({ x: 0, active: false, anim: true });
  };

  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        commit(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commit(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commit]);

  if (!tracks.length) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 bg-[#181818] px-4 py-12 text-center text-sm text-white/50">
        Nothing left in the Swipe Deck — run a discovery or hit “More Like This” to keep swiping.
      </div>
    );
  }

  if (!card) {
    return (
      <div className="rounded-xl border border-white/5 bg-[#181818] px-4 py-12 text-center" data-testid="swipe-done">
        <p className="text-3xl">🎉</p>
        <h3 className="mt-2 text-lg font-extrabold text-white">Deck cleared</h3>
        <p className="mt-1 text-sm text-white/50">You swiped through all {tracks.length} tracks. Saved tracks are waiting in your crate.</p>
        <Btn tone="accent" active className="mt-4 !px-4 !py-2" onClick={() => setI(0)}>
          <Icon name="loop" size={13} />
          Start Deck Over
        </Btn>
      </div>
    );
  }

  const links = platformLinks(card);
  const liked = likedIds.includes(card.id);
  const inCrate = crateIds.includes(card.id);
  const rot = clamp(drag.x * 0.06, -14, 14);
  const tint = drag.x > 30 ? 'save' : drag.x < -30 ? 'skip' : '';

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="relative h-[540px] select-none">
        {/* Stacked next cards */}
        {tracks.slice(i + 1, i + 3).map((t, k) => (
          <div
            key={t.id}
            className="absolute inset-x-0 top-0 overflow-hidden rounded-2xl border border-white/5 bg-[#181818]"
            style={{
              height: '520px',
              transform: `translateY(${(k + 1) * 12}px) scale(${1 - (k + 1) * 0.035})`,
              opacity: 0.75 - k * 0.3,
              zIndex: 0,
            }}
          >
            {t.art ? <img src={t.art} alt="" className="h-full w-full object-cover opacity-30" draggable="false" /> : null}
          </div>
        ))}

        {/* Active card */}
        <div
          key={card.id}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          data-testid="swipe-card"
          className="absolute inset-x-0 top-0 z-10 cursor-grab touch-none overflow-hidden rounded-2xl border border-white/10 bg-[#181818] shadow-2xl active:cursor-grabbing"
          style={{
            transform: `translateX(${drag.x}px) rotate(${rot}deg)`,
            transition: drag.anim ? 'transform 200ms ease-out' : 'none',
          }}
        >
          <div className="relative h-[320px] bg-[#242424]">
            {card.art ? (
              <img src={card.art} alt={`${card.title} cover`} className="h-full w-full object-cover" draggable="false" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-6xl text-white/15">♪</div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-black/30" />

            {tint === 'save' ? (
              <span className="absolute left-4 top-4 -rotate-12 rounded-lg border-4 border-[var(--accent)] px-3 py-1 text-xl font-black uppercase tracking-widest text-[var(--accent)]">
                Save
              </span>
            ) : null}
            {tint === 'skip' ? (
              <span className="absolute right-4 top-4 rotate-12 rounded-lg border-4 border-red-400 px-3 py-1 text-xl font-black uppercase tracking-widest text-red-400">
                Skip
              </span>
            ) : null}

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <Badge tone="accent" className="!bg-black/70 !text-[12px] backdrop-blur">
                {card.sonic}% SONIC MATCH
              </Badge>
              <div className="flex gap-1.5">
                <Badge tone="accent" className="backdrop-blur">{card.bpm} BPM</Badge>
                <Badge tone="violet" className="backdrop-blur">{card.camelot}</Badge>
              </div>
            </div>
          </div>

          <div className="px-4 pb-4 pt-3">
            <h3 className="truncate text-lg font-extrabold text-white">{card.title}</h3>
            <p className="truncate text-sm font-medium text-white/60">{card.artist}</p>
            <p className="mt-0.5 truncate text-[11px] text-white/35">
              {card.year ? `${card.year} · ` : ''}
              {card.album || card.genre || 'Single'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Btn tone="accent" active onClick={() => onPlay && onPlay(card)} title={isPlaying && currentId === card.id ? 'Pause' : 'Play preview (manual)'}>
                <Icon name={isPlaying && currentId === card.id ? 'pause' : 'play'} size={13} />
                {isPlaying && currentId === card.id ? 'Pause' : 'Play'}
              </Btn>
              {card.spotifyId ? (
                <Btn onClick={() => setEmbed((v) => !v)} title="Toggle official Spotify embed">
                  <Icon name="spotify" size={13} />
                  {embed ? 'Hide Embed' : 'Embed'}
                </Btn>
              ) : null}
              <a href={links.spotify} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-white/5 bg-[#242424] px-2.5 py-1.5 text-[12px] font-semibold text-white/80 hover:text-white">
                <Icon name="external" size={12} /> Spotify
              </a>
              <button type="button" onClick={() => onLike && onLike(card)} title="Like" className={cx('rounded-full px-2 py-1 text-[15px]', liked ? 'text-[var(--accent)]' : 'text-white/40 hover:text-white')}>
                {liked ? '♥' : '♡'}
              </button>
              <button type="button" onClick={() => onCrate && onCrate(card)} className={cx('rounded-full border px-2.5 py-1 text-[11.5px] font-semibold', inCrate ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent-2)]' : 'border-white/5 bg-[#242424] text-white/65 hover:text-white')}>
                {inCrate ? '✓ Crate' : '+ Crate'}
              </button>
            </div>

            {embed && card.spotifyId ? (
              <div className="mt-2 overflow-hidden rounded-lg border border-white/10 bg-black">
                <iframe title={`Spotify embed ${card.title}`} src={spotifyEmbedUrl(card.spotifyId)} width="100%" height="152" frameBorder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Controls — no autoplay on swipe */}
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => commit(-1)}
          title="Skip (←)"
          className="inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-5 py-2.5 text-sm font-bold text-red-300 transition hover:bg-red-500/25 active:scale-95"
        >
          ← Skip
        </button>
        <span className="text-[11px] font-semibold text-white/35">
          {i + 1} / {tracks.length}
        </span>
        <button
          type="button"
          onClick={() => commit(1)}
          title="Save to crate (→)"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-ink)] shadow-[0_0_26px_-8px_var(--accent)] transition hover:scale-[1.03] active:scale-95"
        >
          → Save
        </button>
      </div>
      <p className="mt-2 text-center text-[10.5px] text-white/35">Drag the card or use ← / → keys. Swiping never starts playback.</p>
    </div>
  );
}
