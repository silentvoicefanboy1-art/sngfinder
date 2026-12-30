import React, { useState } from 'react';
import { fmtTime } from './ui.jsx';

function DeckPanel({ id, deck, onToggle, onSpeed, onVolume, onSeek, onEject, accent, gain, active }) {
  const t = deck.track;
  const dur = deck.duration > 0 ? deck.duration : 30;
  const pct = Math.max(0, Math.min(100, (deck.time / dur) * 100));

  return (
    <div
      className={
        'glass rounded-2xl border p-3 transition ' +
        (active ? 'border-[#1db954]/60 shadow-[0_0_30px_-12px_#1db954]' : 'border-white/10')
      }
    >
      <div className="mb-2 flex items-center justify-between">
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-black tracking-widest"
          style={{ background: accent + '22', color: accent }}
        >
          DECK {id}
        </span>
        <span className="text-[10px] font-bold text-zinc-500">gain {Math.round(gain * 100)}%</span>
      </div>

      <div className="flex gap-3">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black/60">
          {t && t.art ? (
            <img
              src={t.art}
              alt={t.title}
              className={'h-full w-full object-cover ' + (deck.playing ? 'animate-spin-slow' : '')}
              onError={(e) => {
                e.currentTarget.style.opacity = '0';
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl">🎚️</div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black text-white">{t ? t.title : 'Empty deck'}</p>
          <p className="truncate text-xs text-zinc-400">{t ? t.artist : 'Send a track here from any card'}</p>

          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={!t}
              onClick={onToggle}
              className={
                'rounded-full px-3 py-1 text-[11px] font-black transition disabled:opacity-30 ' +
                (deck.playing ? 'bg-white text-black' : 'bg-[#1db954] text-black')
              }
            >
              {deck.playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            <button
              type="button"
              disabled={!t}
              onClick={onEject}
              className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 disabled:opacity-30"
            >
              Eject
            </button>
            <span className="ml-auto text-[11px] font-mono text-zinc-400">
              {fmtTime(deck.time)} / {fmtTime(dur)}
            </span>
          </div>
        </div>
      </div>

      {/* Seek bar */}
      <div
        role="slider"
        aria-label={'Deck ' + id + ' position'}
        aria-valuenow={Math.round(pct)}
        tabIndex={0}
        onClick={(e) => {
          try {
            const rect = e.currentTarget.getBoundingClientRect();
            const r = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(r * dur);
          } catch (err) {}
        }}
        className="mt-2 h-1.5 cursor-pointer overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: pct + '%', background: accent }} />
      </div>

      {/* Pitch + volume */}
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 flex justify-between text-[10px] font-bold text-zinc-500">
            <span>PITCH</span>
            <span className="text-zinc-300">{deck.speed.toFixed(2)}x</span>
          </span>
          <input
            type="range"
            min="0.75"
            max="1.25"
            step="0.01"
            value={deck.speed}
            disabled={!t}
            onChange={(e) => onSpeed(Number(e.target.value))}
            className="h-1 w-full accent-[#22d3ee]"
          />
        </label>
        <label className="block">
          <span className="mb-1 flex justify-between text-[10px] font-bold text-zinc-500">
            <span>VOLUME</span>
            <span className="text-zinc-300">{Math.round(deck.volume * 100)}%</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={deck.volume}
            disabled={!t}
            onChange={(e) => onVolume(Number(e.target.value))}
            className="h-1 w-full accent-[#8b5cf6]"
          />
        </label>
      </div>
    </div>
  );
}

export default function DjStudio({
  decks,
  crossfader,
  onCrossfader,
  autoDj,
  onToggleAutoDj,
  activeDeck,
  candidates,
  onToggleDeck,
  onDeckSpeed,
  onDeckVolume,
  onDeckSeek,
  onDeckEject,
  onLoadDeck,
}) {
  const [pick, setPick] = useState('A');
  const gainFor = (id) => {
    const t = (crossfader - (id === 'A' ? 0 : 1)) / 0.5;
    const c = Math.max(0, Math.min(1, t));
    return 0.5 + 0.5 * Math.cos(c * Math.PI);
  };

  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl border border-white/10 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black tracking-wide text-white">🎧 DJ Crossfader Studio</h2>
          <button
            type="button"
            onClick={onToggleAutoDj}
            className={
              'rounded-full px-3 py-1 text-[11px] font-black transition ' +
              (autoDj
                ? 'bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee] text-black shadow-[0_0_18px_-4px_#22d3ee]'
                : 'bg-white/5 text-zinc-300 hover:bg-white/10')
            }
          >
            {autoDj ? '● Auto-DJ Transition: ON' : '○ Auto-DJ Transition: OFF'}
          </button>
        </div>

        <div className="grid gap-3 lg:grid-cols-[1fr_260px_1fr]">
          <DeckPanel
            id="A"
            deck={decks.A}
            active={activeDeck === 'A'}
            gain={gainFor('A')}
            accent="#1db954"
            onToggle={() => onToggleDeck('A')}
            onSpeed={(v) => onDeckSpeed('A', v)}
            onVolume={(v) => onDeckVolume('A', v)}
            onSeek={(t) => onDeckSeek('A', t)}
            onEject={() => onDeckEject('A')}
          />

          <div className="flex flex-col justify-center gap-3 rounded-2xl border border-white/10 bg-black/40 p-3">
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Crossfader</p>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={crossfader}
              aria-label="Crossfader"
              onChange={(e) => onCrossfader(Number(e.target.value))}
              className="h-2 w-full accent-[#1db954]"
            />
            <div className="-mt-1 flex justify-between text-[10px] font-black">
              <button type="button" onClick={() => onCrossfader(0)} className="text-[#1db954] hover:underline">
                ◀ A only
              </button>
              <button type="button" onClick={() => onCrossfader(0.5)} className="text-zinc-400 hover:underline">
                Center
              </button>
              <button type="button" onClick={() => onCrossfader(1)} className="text-[#22d3ee] hover:underline">
                B only ▶
              </button>
            </div>
            <p className="text-center text-[10px] leading-snug text-zinc-500">
              Auto-DJ fades the next result into the idle deck when the live one is ~2s from the end.
            </p>
          </div>

          <DeckPanel
            id="B"
            deck={decks.B}
            active={activeDeck === 'B'}
            gain={gainFor('B')}
            accent="#22d3ee"
            onToggle={() => onToggleDeck('B')}
            onSpeed={(v) => onDeckSpeed('B', v)}
            onVolume={(v) => onDeckVolume('B', v)}
            onSeek={(t) => onDeckSeek('B', t)}
            onEject={() => onDeckEject('B')}
          />
        </div>
      </div>

      <div className="glass rounded-2xl border border-white/10 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Send to deck</p>
          <div className="flex gap-1">
            {['A', 'B'].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setPick(id)}
                className={
                  'rounded-full px-3 py-1 text-[11px] font-black ' +
                  (pick === id ? 'bg-[#1db954] text-black' : 'bg-white/5 text-zinc-300 hover:bg-white/10')
                }
              >
                → Deck {id}
              </button>
            ))}
          </div>
        </div>
        {candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">Search for a vibe to load tracks here.</p>
        ) : (
          <ul className="grid max-h-[320px] gap-1.5 overflow-y-auto sm:grid-cols-2">
            {candidates.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onLoadDeck(pick, t)}
                  className="flex w-full items-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-1.5 text-left hover:border-[#1db954]/50 hover:bg-white/[0.07]"
                >
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-black/50">
                    {t.art ? (
                      <img
                        src={t.art}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                      />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-white">{t.title}</span>
                    <span className="block truncate text-[10px] text-zinc-400">{t.artist}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-black text-zinc-300">
                    → {pick}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
