// My Crate drawer: vibe-arc auto-sequencing, 1-click Spotify playlist export,
// copy tracklist, shareable mixtape link, JSON backup and PNG poster.

import React, { useMemo, useRef, useState } from 'react';
import { Badge, Btn, Icon, Pill, cx, fmtTime } from './ui.jsx';
import { energyOf } from '../lib/catalog.js';

export default function CrateDrawer({
  open,
  onClose,
  crates = [],
  activeCrateId,
  onSelectCrate,
  onNewCrate,
  onDeleteCrate,
  tracks = [],
  onRemove,
  onClear,
  onPlay,
  currentId = '',
  isPlaying = false,
  likedIds = [],
  onLike,
  onAutoSequence,
  onCreateSpotify,
  onCopyTracklist,
  onShare,
  onExportJson,
  onImportFile,
  onPoster,
  spotifyConnected = false,
  onSpotifyConnect,
  note = '',
}) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const fileRef = useRef(null);

  const totalMin = useMemo(
    () => tracks.reduce((a, t) => a + (Number(t.duration) || 200), 0) / 60,
    [tracks]
  );
  const peak = useMemo(() => {
    if (!tracks.length) return 0;
    return Math.max(...tracks.map((t) => energyOf(t)));
  }, [tracks]);

  const toast = (m) => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 3600);
  };

  const run = async (key, fn, okMsg) => {
    if (!fn) return;
    try {
      setBusy(key);
      const res = await fn();
      if (typeof res === 'string' && res) toast(res);
      else if (okMsg) toast(okMsg);
    } catch (err) {
      toast(err?.message || 'Something went wrong — try again');
    } finally {
      setBusy('');
    }
  };

  const createCrate = () => {
    const n = name.trim();
    if (!n) return;
    onNewCrate && onNewCrate(n);
    setName('');
  };

  return (
    <>
      {/* scrim */}
      <div
        onClick={onClose}
        className={cx(
          'fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        aria-hidden={!open}
      />
      <aside
        data-testid="crate-drawer"
        role="dialog"
        aria-label="My Crate"
        aria-hidden={!open}
        className={cx(
          'fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-white/8 bg-[#121212] shadow-[0_0_80px_rgba(0,0,0,0.7)] transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        {/* header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/8 px-4 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent-2)]">My Crate</p>
            <h2 className="text-lg font-black text-white">
              {crates.find((c) => c.id === activeCrateId)?.name || 'Crate'} <span className="text-white/35">· {tracks.length} tracks</span>
            </h2>
            <p className="mt-0.5 text-[11px] text-white/40">
              {tracks.length ? `≈ ${totalMin.toFixed(1)} min · peak energy ${Math.round(peak * 100)}%` : 'Save tracks from any view to build your set.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crate drawer"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#242424] text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <Icon name="x" size={15} />
          </button>
        </div>

        {/* crate tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/8 px-4 py-2.5">
          {crates.map((c) => (
            <span key={c.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onSelectCrate && onSelectCrate(c.id)}
                className={cx(
                  'rounded-full px-3 py-1 text-[11.5px] font-bold transition',
                  c.id === activeCrateId ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[#242424] text-white/65 hover:text-white'
                )}
              >
                {c.name}
              </button>
              {crates.length > 1 ? (
                <button
                  type="button"
                  onClick={() => onDeleteCrate && onDeleteCrate(c.id)}
                  title={`Delete crate ${c.name}`}
                  className="ml-0.5 rounded-full px-1 text-[11px] text-white/30 hover:text-red-400"
                >
                  ×
                </button>
              ) : null}
            </span>
          ))}
          <span className="inline-flex items-center gap-1">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createCrate()}
              placeholder="New crate name"
              aria-label="New crate name"
              className="w-28 rounded-full border border-white/10 bg-[#181818] px-2.5 py-1 text-[11px] text-white placeholder:text-white/30 focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={createCrate}
              disabled={!name.trim()}
              className="rounded-full border border-white/10 bg-[#242424] px-2.5 py-1 text-[11px] font-bold text-white/75 hover:bg-white/15 disabled:opacity-35"
            >
              + Crate
            </button>
          </span>
        </div>

        {/* playlist export bar */}
        <div className="space-y-2 border-b border-white/8 px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="vibe-arc"
              disabled={!tracks.length || busy === 'arc'}
              onClick={() => run('arc', () => (onAutoSequence ? onAutoSequence() : '') , 'Vibe Arc sequenced: chill opener → peak energy.')}
              title="Order tracks from chill opener to peak energy"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#242424] px-3 py-1.5 text-[12px] font-bold text-white/85 transition hover:bg-white/15 disabled:opacity-35"
            >
              <Icon name="spark" size={13} />
              Auto-Sequence Vibe Arc
            </button>
            {spotifyConnected ? (
              <button
                type="button"
                data-testid="create-playlist"
                disabled={!tracks.length || busy === 'pl'}
                onClick={() =>
                  run(
                    'pl',
                    () => (onCreateSpotify ? onCreateSpotify() : ''),
                    'Playlist created in your Spotify account.'
                  )
                }
                title="Create a real Spotify playlist from this crate"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[12px] font-black text-[var(--accent-ink)] shadow-[0_0_28px_-8px_var(--accent)] transition hover:scale-[1.03] disabled:opacity-40"
              >
                <Icon name="spotify" size={13} />
                {busy === 'pl' ? 'Creating…' : 'Create Spotify Playlist'}
              </button>
            ) : (
              <button
                type="button"
                data-testid="copy-tracklist"
                disabled={!tracks.length}
                onClick={() => run('copy', () => (onCopyTracklist ? onCopyTracklist() : ''), 'Tracklist copied as Artist - Track.')}
                title="Copy the tracklist as Artist - Track for Spotify"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[12px] font-black text-[var(--accent-ink)] shadow-[0_0_28px_-8px_var(--accent)] transition hover:scale-[1.03] disabled:opacity-40"
              >
                <Icon name="copy" size={13} />
                {busy === 'copy' ? 'Copying…' : 'Copy Tracklist for Spotify'}
              </button>
            )}
          </div>
          {!spotifyConnected && tracks.length ? (
            <p className="text-[10.5px] leading-relaxed text-white/40">
              Zero-Login Mode: copy the tracklist and paste into Spotify, or{' '}
              <button type="button" onClick={onSpotifyConnect} className="font-bold text-[var(--accent-2)] underline-offset-2 hover:underline">
                Connect Spotify
              </button>{' '}
              for 1-click real playlist creation.
            </p>
          ) : null}
          {tracks.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge>Arc: chill → peak</Badge>
              <Badge tone="accent">♥ {likedIds.length} liked everywhere</Badge>
              <Pill onClick={() => { setBusy(''); onClear && onClear(); }} title="Remove every track from this crate">
                Clear crate
              </Pill>
            </div>
          ) : null}
        </div>

        {/* track list */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {!tracks.length ? (
            <div className="mt-10 text-center">
              <p className="text-4xl opacity-50">🗂️</p>
              <h3 className="mt-2 text-sm font-extrabold text-white">Your crate is empty</h3>
              <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-white/45">
                Hit <span className="font-bold text-white/70">+ Crate</span> on any track card, or swipe right in the Swipe Deck.
              </p>
            </div>
          ) : (
            <ol className="space-y-1" data-testid="crate-list">
              {tracks.map((t, i) => {
                const isCur = currentId === t.id;
                const liked = likedIds.includes(t.id);
                return (
                  <li
                    key={t.id}
                    className={cx(
                      'group flex items-center gap-2 rounded-lg px-2 py-1.5 transition',
                      isCur ? 'bg-[var(--accent)]/12' : 'hover:bg-[#242424]'
                    )}
                  >
                    <span className={cx('w-5 shrink-0 text-right text-[11px] font-bold tabular-nums', isCur ? 'text-[var(--accent-2)]' : 'text-white/35')}>
                      {isCur && isPlaying ? '▶' : i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlay && onPlay(t)}
                      title={`Play ${t.title}`}
                      className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-[#242424]"
                    >
                      {t.art ? <img src={t.art} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full w-full place-items-center text-white/25">♪</span>}
                      <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100">
                        <Icon name={isCur && isPlaying ? 'pause' : 'play'} size={14} />
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cx('truncate text-[12.5px] font-bold', isCur ? 'text-[var(--accent-2)]' : 'text-white')}>{t.title}</p>
                      <p className="truncate text-[11px] text-white/45">
                        {t.artist} · {t.bpm} BPM · {t.camelot}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-white/35">{fmtTime(t.duration || 0)}</span>
                    <button
                      type="button"
                      onClick={() => onLike && onLike(t)}
                      title={liked ? 'Unlike' : 'Like'}
                      className={cx('shrink-0 px-1 text-[14px]', liked ? 'text-[var(--accent)]' : 'text-white/30 hover:text-white')}
                    >
                      {liked ? '♥' : '♡'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove && onRemove(t.id)}
                      title="Remove from crate"
                      className="shrink-0 px-1 text-[13px] text-white/30 hover:text-red-400"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* footer: share / backup / poster */}
        <div className="space-y-2 border-t border-white/8 px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            <Pill onClick={() => run('share', () => (onShare ? onShare() : ''), 'Mixtape link with #mix= copied to clipboard.')} title="Encode this crate into a shareable #mix= URL">
              🔗 Share Mixtape (#mix=)
            </Pill>
            <Pill onClick={() => onExportJson && onExportJson()} title="Download full studio .json backup">
              ⬇ .JSON Studio Backup
            </Pill>
            <Pill onClick={() => fileRef.current && fileRef.current.click()} title="Import a studio .json backup">
              ⬆ Import .JSON
            </Pill>
            <Pill onClick={() => run('poster', () => (onPoster ? onPoster() : ''), 'Crate Poster PNG downloaded.')} title="Download Spotify-Wrapped-style crate poster">
              🖼 Crate Poster PNG
            </Pill>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && onImportFile) onImportFile(f);
              e.target.value = '';
            }}
          />
          {msg || note ? (
            <p className="text-[11px] font-semibold text-[var(--accent-2)]" data-testid="crate-msg">
              {msg || note}
            </p>
          ) : (
            <p className="text-[10.5px] text-white/35">Nothing is uploaded — every export is generated locally in your browser.</p>
          )}
        </div>
      </aside>
    </>
  );
}
