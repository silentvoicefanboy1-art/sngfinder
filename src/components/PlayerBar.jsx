import React, { useState } from 'react';
import { SPEED_MODES, EQ_BANDS, CHOP_KEYS } from '../lib/audioEngine.js';
import engine from '../lib/audioEngine.js';
import TurntableArt from './TurntableArt.jsx';
import { fmtTime } from './ui.jsx';

function FxRack({ fx, onFx, onClose }) {
  const setEq = (i, v) => {
    const next = fx.eq.slice();
    next[i] = Number(v);
    onFx({ eq: next });
  };

  return (
    <div className="glass-strong mx-2 mb-2 max-h-[46vh] overflow-y-auto rounded-2xl border border-white/10 p-4 sm:mx-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-black tracking-wide text-white">🎛 Pro Mastering &amp; Stem FX Rack</span>
          <span className="hidden rounded-full bg-[#1db954]/15 px-2 py-0.5 text-[10px] font-bold text-[#1db954] sm:inline">
            live Web Audio chain
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 hover:text-white"
        >
          Hide ✕
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Focus switch + toggles */}
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Stem Focus</p>
            <div className="flex gap-1.5">
              {[
                { id: 'full', label: 'Full Mix' },
                { id: 'vocal', label: 'Vocal Focus' },
                { id: 'beat', label: 'Beat / Bass' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onFx({ focus: f.id })}
                  className={
                    'flex-1 rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                    (fx.focus === f.id
                      ? 'bg-gradient-to-r from-[#1db954] to-[#22d3ee] text-black'
                      : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10 hover:text-white')
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-zinc-500">
              Vocal = 1k–4kHz presence boost · Beat = sub + hi-hat lift with mid scoop
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onFx({ spatial: !fx.spatial })}
              className={
                'flex-1 rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                (fx.spatial
                  ? 'bg-[#8b5cf6] text-white shadow-[0_0_18px_-4px_#8b5cf6]'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
              }
            >
              8D Spatial {fx.spatial ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onFx({ tape: !fx.tape })}
              className={
                'flex-1 rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                (fx.tape
                  ? 'bg-[#d97706] text-black shadow-[0_0_18px_-4px_#d97706]'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
              }
            >
              Tape &amp; Vinyl {fx.tape ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Speed modes */}
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Speed &amp; Vibe</p>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.values(SPEED_MODES).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onFx({ speed: m.id })}
                className={
                  'rounded-lg px-2 py-2 text-[11px] font-bold leading-tight transition ' +
                  (fx.speed === m.id
                    ? 'bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee] text-black'
                    : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10 hover:text-white')
                }
              >
                {m.label}
                <span className="ml-1 text-[10px] opacity-70">{m.sub}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[10px] text-zinc-500">
            Slowed + Reverb adds stereo echo; Chopped drops to 0.74x; Nightcore pushes 1.20x.
          </p>
        </div>

        {/* Sub-bass */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Sub-Bass 80Hz</span>
            <span className="text-xs font-bold text-[#1db954]">+{fx.subBass.toFixed(0)} dB</span>
          </div>
          <input
            type="range"
            min="0"
            max="15"
            step="1"
            value={fx.subBass}
            onChange={(e) => onFx({ subBass: Number(e.target.value) })}
            aria-label="Sub-bass boost"
            className="w-full"
          />
          <p className="text-[10px] text-zinc-500">0 dB → +15 dB low-end shelf at 80Hz.</p>

          {/* PRIME DJ FX: sidechain pump, hold stutter, custom speed */}
          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => onFx({ sidechain: !fx.sidechain })}
              className={
                'w-full rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                (fx.sidechain
                  ? 'bg-gradient-to-r from-[#f97316] to-[#8b5cf6] text-white'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
              }
            >
              Sidechain Kick Pump {fx.sidechain ? 'ON' : 'OFF'}
            </button>
            <div className="flex gap-1.5">
              {[
                { id: '8', label: 'Stutter 1/8' },
                { id: '16', label: 'Stutter 1/16' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onPointerDown={() => engine.startStutter(s.id)}
                  onPointerUp={() => engine.stopStutter()}
                  onPointerLeave={() => engine.stopStutter()}
                  onPointerCancel={() => engine.stopStutter()}
                  className="flex-1 touch-none select-none rounded-lg bg-white/[0.05] px-2 py-2 text-[11px] font-bold text-zinc-200 transition hover:bg-[#22d3ee]/25 active:bg-[#22d3ee] active:text-black"
                >
                  ⚡ {s.label}
                </button>
              ))}
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-zinc-300">Custom Speed</span>
                <span className="font-bold text-[#22d3ee]">
                  {(fx.speed === 'custom' ? fx.customRate || 1 : 1).toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.65"
                max="1.35"
                step="0.01"
                aria-label="Custom playback speed"
                value={fx.speed === 'custom' ? fx.customRate || 1 : 1}
                onChange={(e) => onFx({ speed: 'custom', customRate: Number(e.target.value) })}
                className="w-full"
              />
              <p className="text-[10px] text-zinc-500">Hold a stutter pad for beat-repeat · drag 0.65x → 1.35x.</p>
            </div>
          </div>
        </div>
      </div>

      {/* 5-band EQ */}
      <div className="mt-4">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">5-Band Graphic EQ</p>
        <div className="grid grid-cols-5 gap-3">
          {EQ_BANDS.map((b, i) => (
            <div key={b.freq} className="flex flex-col items-center gap-1.5">
              <span className="text-[10px] font-bold text-zinc-400">
                {fx.eq[i] > 0 ? '+' : ''}
                {fx.eq[i]}dB
              </span>
              <input
                type="range"
                min="-12"
                max="12"
                step="1"
                value={fx.eq[i]}
                onChange={(e) => setEq(i, e.target.value)}
                aria-label={'EQ ' + b.label + ' Hz'}
                className="w-full"
                style={{ writingMode: 'horizontal-tb' }}
              />
              <span className="text-[11px] font-semibold text-zinc-300">{b.label}Hz</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PlayerBar({
  track,
  playing,
  time,
  duration,
  onToggle,
  onSeek,
  onNext,
  onPrev,
  hasNext,
  hasPrev,
  loopA,
  loopB,
  loopActive,
  onSetA,
  onSetB,
  onToggleLoop,
  onClearLoop,
  chopOn,
  onToggleChop,
  onChop,
  chopSegments,
  fx,
  onFx,
  onOpenTheater,
  onOpenBeatLab,
  onOpenVault,
  onDig,
  onSendDeck,
  beatOpen,
  vaultOpen,
  onBend,
  onBrake,
}) {
  const [fxOpen, setFxOpen] = useState(false);
  const dur = duration > 0 ? duration : 30;
  const pct = Math.max(0, Math.min(100, (time / dur) * 100));

  const seekFromEvent = (e) => {
    try {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      onSeek(ratio * dur);
    } catch (err) {}
  };

  const marker = (t) => (t == null ? null : Math.max(0, Math.min(100, (t / dur) * 100)));
  const activeSeg = chopOn ? Math.min(7, Math.floor((time / dur) * 8)) : -1;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50">
      {/* Chop pads */}
      {chopOn && (
        <div className="glass-strong mx-2 mb-2 rounded-2xl border border-[#22d3ee]/25 p-3 sm:mx-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-black tracking-wide text-[#22d3ee]">
              ✂ 8-Pad Sample Chopper — keys Q W E R T Y U I
            </span>
            <span className="hidden text-[10px] text-zinc-500 sm:inline">
              Each pad jumps to one slice of the 30s preview
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {chopSegments.map((seg, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onChop(i)}
                className={
                  'group rounded-xl border px-1.5 py-2.5 text-center transition-all duration-150 active:scale-95 ' +
                  (activeSeg === i
                    ? 'border-[#22d3ee] bg-gradient-to-br from-[#1db954] to-[#22d3ee] text-black'
                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-[#22d3ee]/60 hover:text-white')
                }
              >
                <span className="block text-sm font-black">{CHOP_KEYS[i]}</span>
                <span className="mt-0.5 block text-[10px] font-semibold opacity-80">
                  {fmtTime(seg.start)}–{fmtTime(seg.end)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* FX rack */}
      {fxOpen && <FxRack fx={fx} onFx={onFx} onClose={() => setFxOpen(false)} />}

      {/* Main bar */}
      <div className="glass-strong border-t border-white/10 px-2 pb-2 pt-2 sm:px-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          {/* Track identity */}
          <div className="flex min-w-0 items-center gap-3 sm:w-[26%]">
            <TurntableArt
              track={track}
              playing={playing}
              time={time}
              duration={dur}
              onScrub={onSeek}
              onBend={onBend}
              onBrake={onBrake}
              size="h-14 w-14 rounded-xl sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">
                {track ? track.title : 'Nothing playing yet'}
              </p>
              <p className="truncate text-xs text-zinc-400">
                {track ? track.artist + (track.year ? ' · ' + track.year : '') : 'Search a vibe or hit Roulette'}
              </p>
              {track && (
                <button
                  type="button"
                  onClick={() => onDig(track)}
                  className="mt-0.5 text-[10px] font-bold text-[#22d3ee] hover:underline"
                >
                  Dig Deeper →
                </button>
              )}
            </div>
          </div>

          {/* Transport + progress */}
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label="Previous track"
                className="rounded-full bg-white/[0.06] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-white/15 disabled:opacity-30"
              >
                ⏮
              </button>
              <button
                type="button"
                onClick={onToggle}
                aria-label={playing ? 'Pause' : 'Play'}
                className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-[#1db954] to-[#22d3ee] text-black shadow-[0_0_24px_-6px_#1db954] transition hover:scale-105 active:scale-95"
              >
                {playing ? (
                  <span className="flex gap-[3px]">
                    <span className="h-4 w-[3px] rounded bg-black" />
                    <span className="h-4 w-[3px] rounded bg-black" />
                  </span>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="translate-x-[1px]">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={!hasNext}
                aria-label="Next track"
                className="rounded-full bg-white/[0.06] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-white/15 disabled:opacity-30"
              >
                ⏭
              </button>

              <span className="ml-1 text-[11px] font-semibold tabular-nums text-zinc-400">
                {fmtTime(time)} / {fmtTime(dur)}
              </span>

              {/* Loop A/B */}
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSetA}
                  className="rounded-lg bg-[#22d3ee]/15 px-2 py-1 text-[11px] font-bold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
                >
                  Set Loop A
                </button>
                <button
                  type="button"
                  onClick={onSetB}
                  className="rounded-lg bg-[#8b5cf6]/15 px-2 py-1 text-[11px] font-bold text-[#c4b5fd] transition hover:bg-[#8b5cf6]/25"
                >
                  Set Loop B
                </button>
                <button
                  type="button"
                  onClick={onToggleLoop}
                  disabled={loopA == null || loopB == null}
                  className={
                    'rounded-lg px-2 py-1 text-[11px] font-bold transition disabled:opacity-30 ' +
                    (loopActive
                      ? 'bg-[#1db954] text-black'
                      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15')
                  }
                >
                  {loopActive ? '🔁 Looping' : '🔁 Loop A→B'}
                </button>
                {(loopA != null || loopB != null) && (
                  <button
                    type="button"
                    onClick={onClearLoop}
                    className="rounded-lg bg-white/[0.06] px-2 py-1 text-[11px] font-bold text-zinc-400 transition hover:bg-white/15 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Progress with loop markers */}
            <div
              className="group relative h-2 w-full cursor-pointer rounded-full bg-white/10"
              onClick={seekFromEvent}
              role="slider"
              aria-label="Seek"
              aria-valuemin="0"
              aria-valuemax={Math.round(dur)}
              aria-valuenow={Math.round(time)}
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#1db954] via-[#22d3ee] to-[#8b5cf6]"
                style={{ width: pct + '%' }}
              />
              {loopA != null && loopB != null && loopB > loopA && (
                <div
                  className="absolute inset-y-0 rounded-full bg-[#1db954]/25"
                  style={{ left: marker(loopA) + '%', width: marker(loopB) - marker(loopA) + '%' }}
                />
              )}
              {loopA != null && (
                <div
                  className="absolute -top-1 h-4 w-[2px] rounded bg-[#22d3ee]"
                  style={{ left: marker(loopA) + '%' }}
                  title={'Loop A · ' + fmtTime(loopA)}
                />
              )}
              {loopB != null && (
                <div
                  className="absolute -top-1 h-4 w-[2px] rounded bg-[#8b5cf6]"
                  style={{ left: marker(loopB) + '%' }}
                  title={'Loop B · ' + fmtTime(loopB)}
                />
              )}
              <div
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow-lg transition group-hover:opacity-100"
                style={{ left: pct + '%' }}
              />
            </div>

            {(loopA != null || loopB != null) && (
              <p className="text-[10px] font-semibold text-zinc-500">
                A: {loopA != null ? fmtTime(loopA) : '—'} · B: {loopB != null ? fmtTime(loopB) : '—'}
                {loopActive ? ' · looping' : ''}
              </p>
            )}
          </div>

          {/* Right-side tools */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
            <button
              type="button"
              onClick={() => setFxOpen((v) => !v)}
              className={
                'rounded-lg px-2.5 py-2 text-[11px] font-bold transition ' +
                (fxOpen
                  ? 'bg-gradient-to-r from-[#1db954] to-[#22d3ee] text-black'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15 hover:text-white')
              }
            >
              🎛 FX Rack
            </button>
            <button
              type="button"
              onClick={onToggleChop}
              className={
                'rounded-lg px-2.5 py-2 text-[11px] font-bold transition ' +
                (chopOn
                  ? 'bg-[#22d3ee] text-black'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15 hover:text-white')
              }
            >
              ✂ Chop (8 Pads)
            </button>
            <button
              type="button"
              onClick={onOpenBeatLab}
              className={
                'rounded-lg px-2.5 py-2 text-[11px] font-bold transition ' +
                (beatOpen
                  ? 'bg-[#8b5cf6] text-white'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15 hover:text-white')
              }
            >
              🥁 Beat Lab
            </button>
            <button
              type="button"
              onClick={onOpenTheater}
              className="rounded-lg bg-white/[0.06] px-2.5 py-2 text-[11px] font-bold text-zinc-300 transition hover:bg-gradient-to-r hover:from-[#8b5cf6] hover:to-[#22d3ee] hover:text-black"
            >
              🌌 Theater
            </button>
            <button
              type="button"
              onClick={onOpenVault}
              className={
                'rounded-lg px-2.5 py-2 text-[11px] font-bold transition ' +
                (vaultOpen
                  ? 'bg-[#1db954] text-black'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15 hover:text-white')
              }
            >
              🗄 Crate Vault
            </button>
            {track && (
              <>
                <button
                  type="button"
                  onClick={() => onSendDeck('A', track)}
                  className="rounded-lg bg-white/[0.06] px-2 py-2 text-[11px] font-bold text-zinc-300 transition hover:bg-[#8b5cf6]/30 hover:text-white"
                  title="Send current track to Deck A"
                >
                  →A
                </button>
                <button
                  type="button"
                  onClick={() => onSendDeck('B', track)}
                  className="rounded-lg bg-white/[0.06] px-2 py-2 text-[11px] font-bold text-zinc-300 transition hover:bg-[#8b5cf6]/30 hover:text-white"
                  title="Send current track to Deck B"
                >
                  →B
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
