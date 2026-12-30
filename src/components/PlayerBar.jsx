// Docked Spotify bottom player + Pro Mastering Audio FX rack + vinyl scratch
// cover + Loop A/B + 8-pad chop. Manual playback only; nothing here autoplays.

import React, { useCallback, useRef } from 'react';
import { Badge, Btn, Icon, Pill, clamp, cx, fmtTime } from './ui.jsx';
import { MiniSpectrum } from './Visualizer.jsx';
import { EQ_BANDS } from '../lib/audioEngine.js';

const CHOP_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];

function Range({ value, min, max, step, onChange, className = '', title, ariaLabel }) {
  return (
    <input
      type="range"
      className={cx('rng', className)}
      value={value}
      min={min}
      max={max}
      step={step}
      title={title}
      aria-label={ariaLabel || title}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export default function PlayerBar({
  track,
  isPlaying = false,
  onTogglePlay,
  currentTime = 0,
  duration = 0,
  onSeek,
  fx,
  setFx,
  fxOpen,
  setFxOpen,
  autoNext = false,
  setAutoNext,
  onNext,
  onPrev,
  loopA,
  loopB,
  setLoopA,
  setLoopB,
  clearLoops,
  chopOn,
  setChopOn,
  chopPad,
  onChopPad,
  onScratch,
  onScratchEnd,
  onTheater,
  liked = false,
  onLike,
  inCrate = false,
  onCrate,
  queueCount = 0,
}) {
  const artRef = useRef(null);
  const dragRef = useRef({ down: false, lastX: 0 });
  const scrubRef = useRef(null);

  const patchFx = useCallback((p) => setFx((f) => ({ ...f, ...p })), [setFx]);
  const patchEq = useCallback(
    (i, v) =>
      setFx((f) => {
        const eq = Array.isArray(f.eq) ? f.eq.slice(0, 5) : [0, 0, 0, 0, 0];
        while (eq.length < 5) eq.push(0);
        eq[i] = v;
        return { ...f, eq };
      }),
    [setFx]
  );

  /* Vinyl scratch: horizontal drag over spinning cover bends playback rate. */
  const onArtDown = (e) => {
    dragRef.current = { down: true, lastX: e.clientX };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
  };
  const onArtMove = (e) => {
    if (!dragRef.current.down) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    if (Math.abs(dx) > 0 && onScratch) onScratch(dx);
  };
  const onArtUp = (e) => {
    if (!dragRef.current.down) return;
    dragRef.current.down = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (err) {}
    if (onScratchEnd) onScratchEnd();
  };

  const seekFromEvent = (e) => {
    const el = scrubRef.current;
    if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const frac = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    if (onSeek) onSeek(frac * duration);
  };

  const onScrubDown = (e) => {
    seekFromEvent(e);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
  };
  const onScrubMove = (e) => {
    if (e.buttons !== 1) return;
    seekFromEvent(e);
  };

  const hasTrack = !!track;
  const progress = duration > 0 ? clamp(currentTime / duration, 0, 1) : 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40">
      {/* Chop 8-pad tray */}
      {chopOn ? (
        <div className="border-t border-white/8 bg-[#141414]/95 px-3 py-2 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Chop Track · 8 Pads</span>
            {CHOP_KEYS.map((k, i) => (
              <button
                key={k}
                type="button"
                onClick={() => onChopPad && onChopPad(i)}
                title={`Stab slice ${i + 1} (key ${k})`}
                className={cx(
                  'chop-pad flex-1 min-w-[52px] rounded-lg border px-2 py-2 text-[11px] font-black tracking-wider transition active:scale-95',
                  chopPad === i
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-white/10 bg-[#242424] text-white/75 hover:border-[var(--accent)]/50 hover:text-white'
                )}
              >
                {k}
                <span className="ml-1 text-[9px] font-semibold opacity-60">S{i + 1}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* FX Rack */}
      {fxOpen ? (
        <div className="max-h-[46vh] overflow-y-auto border-t border-white/8 bg-[#181818]/97 px-3 py-3 backdrop-blur-xl">
          <div className="mx-auto grid max-w-6xl gap-3 lg:grid-cols-3">
            {/* Vocal / Beat focus */}
            <div className="rounded-xl border border-white/5 bg-[#121212] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Vocal / Beat Focus</p>
              <div className="flex flex-wrap gap-1.5">
                <Pill active={fx.focus === 'full'} onClick={() => patchFx({ focus: 'full' })}>
                  Full Mix
                </Pill>
                <Pill active={fx.focus === 'vocal'} onClick={() => patchFx({ focus: 'vocal' })}>
                  Vocal Focus
                </Pill>
                <Pill active={fx.focus === 'beat'} onClick={() => patchFx({ focus: 'beat' })}>
                  Beat / Bass Focus
                </Pill>
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-white/65">
                  <span>
                    <Icon name="fx" size={11} className="mr-1 -mt-0.5 inline" />
                    Sub-Bass Boost · 80Hz
                  </span>
                  <Badge tone="accent">+{Number(fx.subBass) || 0} dB</Badge>
                </div>
                <Range value={Number(fx.subBass) || 0} min={0} max={15} step={0.5} onChange={(v) => patchFx({ subBass: v })} title="Sub-bass boost at 80Hz (0 to +15dB)" className="mt-1 w-full" />
              </div>

              <div className="mt-3">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Speed FX</p>
                <div className="flex flex-wrap gap-1.5">
                  <Pill active={fx.speed === 'normal'} onClick={() => patchFx({ speed: 'normal' })}>
                    Normal
                  </Pill>
                  <Pill active={fx.speed === 'slowed'} onClick={() => patchFx({ speed: 'slowed' })} title="0.84x + reverb + echo">
                    Slowed + Reverb
                  </Pill>
                  <Pill active={fx.speed === 'chopped'} onClick={() => patchFx({ speed: 'chopped' })} title="0.74x slowed chop">
                    Chopped
                  </Pill>
                  <Pill active={fx.speed === 'nightcore'} onClick={() => patchFx({ speed: 'nightcore' })} title="1.20x nightcore">
                    Nightcore
                  </Pill>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Pill active={!!fx.spatial} onClick={() => patchFx({ spatial: !fx.spatial })} title="Auto-panning 8D spatial panner">
                  8D Spatial Panner
                </Pill>
                <Pill active={!!fx.vinyl} onClick={() => patchFx({ vinyl: !fx.vinyl })} title="Analog vinyl crackle bed">
                  Analog Vinyl Crackle
                </Pill>
              </div>
            </div>

            {/* 5-band EQ */}
            <div className="rounded-xl border border-white/5 bg-[#121212] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">5-Band Mastering EQ</p>
              <div className="flex items-end justify-between gap-2">
                {EQ_BANDS.map((b, i) => (
                  <div key={b.freq} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-bold text-[var(--accent-2)]">{(Number(fx.eq?.[i]) || 0) > 0 ? '+' : ''}{Number(fx.eq?.[i]) || 0}dB</span>
                    <Range value={Number(fx.eq?.[i]) || 0} min={-12} max={12} step={1} onChange={(v) => patchEq(i, v)} title={`${b.label} ${b.freq}Hz`} className="eq-range" />
                    <span className="text-[9.5px] font-semibold text-white/45">{b.label}</span>
                    <span className="text-[9px] text-white/25">{b.freq >= 1000 ? `${b.freq / 1000}k` : b.freq}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => patchFx({ eq: [0, 0, 0, 0, 0] })}
                className="mt-2 rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/60 hover:text-white"
              >
                Reset EQ
              </button>
            </div>

            {/* Live spectrum + how-to */}
            <div className="rounded-xl border border-white/5 bg-[#121212] p-3">
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Live 48-Bar Spectrum</p>
                <Badge tone="accent">Master Bus</Badge>
              </div>
              <MiniSpectrum bars={48} height={72} className="rounded-lg bg-black/40" />
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/40">
                All FX route through one Web Audio master bus, so recordings capture the exact sound you hear. Drag the spinning cover art to scratch.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Player bar */}
      <div className="border-t border-white/10 bg-[#121212]/97 backdrop-blur-xl">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-4 gap-y-2 px-3 py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)_minmax(0,1fr)]">
          {/* LEFT: art + meta */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0">
              <div
                onPointerDown={onArtDown}
                onPointerMove={onArtMove}
                onPointerUp={onArtUp}
                onPointerCancel={onArtUp}
                title="Drag horizontally to scratch the record"
                data-testid="vinyl-cover"
                className={cx(
                  'relative h-[54px] w-[54px] cursor-grab touch-none select-none overflow-hidden rounded-full border-2 border-black/60 shadow-lg',
                  isPlaying ? 'vinyl-spin' : ''
                )}
              >
                {track?.art ? (
                  <img src={track.art} alt="" className="h-full w-full object-cover" draggable="false" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#242424] text-white/30">♪</div>
                )}
                <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/50 bg-[#121212]" />
              </div>
              <button
                type="button"
                onClick={onTheater}
                title="Open full-screen Aura Theater visualizer"
                className="absolute -bottom-1 -right-1 rounded-full border border-white/10 bg-[#242424] p-1 text-white/75 transition hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
              >
                <Icon name="theater" size={11} />
              </button>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-white" data-testid="now-playing-title">
                {track?.title || 'Nothing playing'}
              </p>
              <p className="truncate text-[11.5px] text-white/55">{track?.artist || 'Press Play on any track — zero autoplay'}</p>
              {track ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLike && onLike(track)}
                    title={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                    className={cx('text-[15px] leading-none transition', liked ? 'text-[var(--accent)]' : 'text-white/45 hover:text-white')}
                  >
                    {liked ? '♥' : '♡'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCrate && onCrate(track)}
                    title={inCrate ? 'Remove from crate' : 'Add to crate'}
                    className={cx('text-[10.5px] font-bold transition', inCrate ? 'text-[var(--accent-2)]' : 'text-white/45 hover:text-white')}
                  >
                    {inCrate ? '✓ In Crate' : '+ Crate'}
                  </button>
                  {track.bpm ? <span className="text-[10px] font-semibold text-white/35">{track.bpm} BPM · {track.camelot}</span> : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* CENTER: transport + scrubber + loops */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-center gap-2">
              <Btn tone="ghost" onClick={onPrev} title="Previous track" disabled={!hasTrack}>
                ⏮
              </Btn>
              <button
                type="button"
                onClick={onTogglePlay}
                disabled={!hasTrack}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                data-testid="player-play-toggle"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-[0_0_22px_-6px_var(--accent)] transition hover:scale-105 active:scale-95 disabled:opacity-40"
              >
                <Icon name={isPlaying ? 'pause' : 'play'} size={18} />
              </button>
              <Btn tone="ghost" onClick={onNext} title="Next track" disabled={!hasTrack}>
                ⏭
              </Btn>

              <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />

              <Pill
                active={autoNext}
                onClick={() => setAutoNext((v) => !v)}
                title="Auto-Play Next is OFF by default — turn on only if you want hands-free playback"
                className="!text-[10.5px]"
              >
                Auto-Play Next: {autoNext ? 'ON' : 'OFF'}
              </Pill>
              <Pill active={!!loopA} onClick={() => setLoopA && setLoopA()} title="Loop A — set loop start at current time" className="!text-[10.5px]">
                Loop A
              </Pill>
              <Pill active={!!loopB} onClick={() => setLoopB && setLoopB()} title="Loop B — set loop end at current time" className="!text-[10.5px]">
                Loop B
              </Pill>
              {loopA != null || loopB != null ? (
                <button type="button" onClick={clearLoops} title="Clear A/B hook loop" className="text-[10.5px] font-semibold text-white/45 hover:text-white">
                  clear ×
                </button>
              ) : null}
              <Pill active={chopOn} onClick={() => setChopOn && setChopOn(!chopOn)} title="Chop Track into 8 pads (keys Q–I)" className="!text-[10.5px]">
                Chop 8 Pads
              </Pill>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-9 text-right text-[10.5px] tabular-nums text-white/45">{fmtTime(currentTime)}</span>
              <div
                ref={scrubRef}
                onPointerDown={onScrubDown}
                onPointerMove={onScrubMove}
                role="slider"
                aria-label="Seek"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration) || 0}
                aria-valuenow={Math.round(currentTime) || 0}
                title="Click or drag to seek"
                className="relative h-2 flex-1 cursor-pointer touch-none rounded-full bg-white/12"
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
                  style={{ width: `${progress * 100}%` }}
                />
                <span
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
                  style={{ left: `${progress * 100}%` }}
                />
                {loopA != null && duration ? (
                  <span className="absolute top-1/2 h-3 w-[2px] -translate-y-1/2 bg-violet-300" style={{ left: `${clamp(loopA / duration, 0, 1) * 100}%` }} title="Loop A" />
                ) : null}
                {loopB != null && duration ? (
                  <span className="absolute top-1/2 h-3 w-[2px] -translate-y-1/2 bg-cyan-300" style={{ left: `${clamp(loopB / duration, 0, 1) * 100}%` }} title="Loop B" />
                ) : null}
              </div>
              <span className="w-9 text-[10.5px] tabular-nums text-white/45">{fmtTime(duration)}</span>
            </div>
            {!track?.preview && track ? (
              <p className="text-center text-[10px] text-amber-300/70">No free preview for this result — open its Spotify Embed or Connect Spotify for full playback.</p>
            ) : null}
          </div>

          {/* RIGHT: FX + spectrum + volume + queue */}
          <div className="flex items-center justify-end gap-2">
            <MiniSpectrum bars={20} height={26} className="hidden w-24 shrink-0 lg:block" />
            <Btn
              tone={fxOpen ? 'accent' : 'chip'}
              active={fxOpen}
              onClick={() => setFxOpen((v) => !v)}
              title="Open the Pro Mastering Audio FX rack"
            >
              <Icon name="fx" size={13} />
              Audio FX
            </Btn>
            <button
              type="button"
              onClick={() => patchFx({ muted: !fx.muted })}
              title={fx.muted ? 'Unmute' : 'Mute'}
              className="rounded-full p-1.5 text-white/65 transition hover:bg-[#242424] hover:text-white"
            >
              {fx.muted || !fx.volume ? '🔇' : '🔊'}
            </button>
            <input
              type="range"
              className="rng w-20"
              min={0}
              max={1}
              step={0.01}
              value={fx.muted ? 0 : Number(fx.volume) || 0}
              title={`Volume ${Math.round((fx.muted ? 0 : Number(fx.volume) || 0) * 100)}%`}
              aria-label="Volume"
              onChange={(e) => patchFx({ volume: Number(e.target.value), muted: false })}
            />
            <span className="hidden text-[10.5px] font-semibold tabular-nums text-white/40 xl:inline" title="Tracks in the active crate / queue">
              {queueCount} in crate
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
