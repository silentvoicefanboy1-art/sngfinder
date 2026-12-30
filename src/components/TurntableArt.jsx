import React, { useRef, useState } from 'react';

/**
 * SpotVibe PRIME — interactive vinyl turntable.
 * Drag across the spinning cover art to scrub audio AND bend pitch in real
 * time (left = slow / pitch down, right = fast / pitch up). Release snaps
 * back to normal speed. Includes a Turntable Brake that spins playback down
 * to a full stop.
 */
export default function TurntableArt({
  track,
  playing,
  time,
  duration,
  onScrub,
  onBend,
  onBrake,
  size = 'h-14 w-14 rounded-xl',
}) {
  const wrapRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startTime: 0 });
  const [bending, setBending] = useState(0);

  const onPointerDown = (e) => {
    if (!track) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
    dragRef.current = { active: true, startX: e.clientX, startTime: time || 0 };
    setBending(0);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    const rect = wrapRef.current ? wrapRef.current.getBoundingClientRect() : { width: 120 };
    const dx = (e.clientX - d.startX) / Math.max(40, rect.width);
    // Pitch bend: ±0.5x across a full art width, clamped 0.5–1.6
    const bend = Math.max(0.5, Math.min(1.6, 1 + dx * 0.5));
    setBending(bend);
    try {
      if (onBend) onBend(bend);
    } catch (err) {}
  };

  const finish = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setBending(0);
    try {
      if (onBend) onBend(1);
    } catch (err) {}
  };

  return (
    <div
      ref={wrapRef}
      role="slider"
      tabIndex={0}
      aria-label="Turntable — drag to scrub and bend pitch"
      title="Drag like a vinyl record: scrub + pitch bend"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onPointerLeave={finish}
      className={
        size +
        ' relative shrink-0 cursor-grab touch-none select-none overflow-hidden border border-white/15 bg-[#0b0b10] shadow-[0_0_20px_-6px_var(--brand)] active:cursor-grabbing'
      }
    >
      {track?.art ? (
        <img
          src={track.art}
          alt={track.title + ' spinning vinyl art'}
          draggable="false"
          className={'h-full w-full object-cover ' + (playing ? 'vinyl-spin' : '')}
        />
      ) : (
        <div className="grid h-full w-full place-items-center bg-[#0b0b10] text-lg">💿</div>
      )}
      {/* Vinyl hole */}
      <span className="pointer-events-none absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black ring-2 ring-white/30" />
      {bending !== 0 && (
        <span className="pointer-events-none absolute bottom-0 left-0 right-0 bg-black/80 py-0.5 text-center text-[8px] font-black text-[#22d3ee]">
          {bending.toFixed(2)}x
        </span>
      )}
      {onBrake && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onBrake();
          }}
          title="Turntable Brake — slow playback to a stop"
          className="absolute right-0.5 top-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[8px] font-black text-[#f0abfc] hover:bg-black"
        >
          BRAKE
        </button>
      )}
    </div>
  );
}
