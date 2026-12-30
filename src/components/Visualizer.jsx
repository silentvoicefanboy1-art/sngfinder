import React, { useEffect, useRef } from 'react';
import engine from '../lib/audioEngine.js';

function hexA(hex, alpha) {
  try {
    const h = String(hex || '#1db954').replace('#', '');
    const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(n.slice(0, 2), 16) || 29;
    const g = parseInt(n.slice(2, 4), 16) || 185;
    const b = parseInt(n.slice(4, 6), 16) || 84;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  } catch (e) {
    return 'rgba(29,185,84,' + alpha + ')';
  }
}

export function AuraCanvas({ palette, variant = 'ambient' }) {
  const ref = useRef(null);
  const palRef = useRef(palette);
  palRef.current = palette;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return undefined;
    let raf = 0;
    let w = 0;
    let h = 0;
    const t0 = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      try {
        w = cv.clientWidth || window.innerWidth;
        h = cv.clientHeight || window.innerHeight;
        cv.width = Math.max(1, Math.floor(w * dpr));
        cv.height = Math.max(1, Math.floor(h * dpr));
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } catch (e) {}
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      try {
        const ctx = cv.getContext('2d');
        if (!ctx || !w || !h) return;
        const t = (now - t0) / 1000;
        const bars = engine.getSpectrum(64, t);
        const bass = Math.min(1, (bars[1] + bars[2] + bars[3]) / 1.6);
        const pal = palRef.current && palRef.current.length ? palRef.current : ['#1db954', '#8b5cf6', '#22d3ee'];
        const theater = variant === 'theater';

        ctx.clearRect(0, 0, w, h);
        if (theater) {
          ctx.fillStyle = '#020204';
          ctx.fillRect(0, 0, w, h);
        }

        // Aura glow blobs tinted by the album palette
        const blobs = theater ? 3 : 2;
        for (let i = 0; i < blobs; i++) {
          const cx = w * (0.18 + 0.32 * i) + Math.sin(t * 0.2 + i) * w * 0.05;
          const cy = h * (0.36 + 0.16 * i) + Math.cos(t * 0.17 + i * 1.3) * h * 0.07;
          const r = Math.max(w, h) * (0.32 + bass * 0.12);
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          rg.addColorStop(0, hexA(pal[i % 3], theater ? 0.36 : 0.18));
          rg.addColorStop(1, hexA(pal[i % 3], 0));
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Interactive particle wave
        ctx.globalCompositeOperation = 'lighter';
        const count = theater ? 170 : 96;
        for (let i = 0; i < count; i++) {
          const phase = i / count;
          const x = (phase * w + t * (14 + 22 * phase)) % w;
          const bin = Math.min(63, Math.floor(phase * 64));
          const amp = (theater ? 74 : 42) + bass * 92 + bars[bin] * 62;
          const y =
            h * (theater ? 0.56 : 0.6) +
            Math.sin(phase * Math.PI * 4 + t * 0.9) * amp * 0.5 +
            Math.sin(t * 0.55 + i * 0.7) * (theater ? 20 : 12);
          const size = (theater ? 2.7 : 1.7) + bars[bin] * (theater ? 5.5 : 3.4);
          ctx.fillStyle = hexA(pal[i % 3], 0.5);
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';

        // 64-bar spectrum
        const bw = w / 64;
        const maxH = h * (theater ? 0.42 : 0.32);
        const grad = ctx.createLinearGradient(0, h - maxH, 0, h);
        grad.addColorStop(0, hexA(pal[2] || pal[0], 0.95));
        grad.addColorStop(0.5, hexA(pal[0], 0.85));
        grad.addColorStop(1, hexA(pal[1], 0.35));
        ctx.fillStyle = grad;
        ctx.globalAlpha = theater ? 0.95 : 0.55;
        for (let i = 0; i < 64; i++) {
          const bh = Math.max(1.5, bars[i] * maxH);
          ctx.fillRect(i * bw + bw * 0.14, h - bh, Math.max(1, bw * 0.72), bh);
        }
        ctx.globalAlpha = 1;
      } catch (err) {
        // never let a canvas hiccup kill the loop
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [variant]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={
        variant === 'theater'
          ? 'absolute inset-0 h-full w-full'
          : 'pointer-events-none fixed inset-0 -z-10 h-full w-full'
      }
    />
  );
}

export function TheaterOverlay({ track, palette, playing, onClose }) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#020204]">
      <AuraCanvas palette={palette} variant="theater" />

      <div className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-10">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#1db954] to-[#8b5cf6] text-sm font-black text-black">
            SV
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-zinc-400">Aura Theater</p>
            <p className="text-sm font-bold text-white">
              {playing ? 'Live reactive visualizer' : 'Visualizer idle — press play'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="glass-strong rounded-full px-4 py-2 text-xs font-bold text-white transition hover:bg-white/10"
        >
          Exit Theater ✕
        </button>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-5 pb-10 sm:flex-row sm:gap-12 sm:px-12">
        {track && (
          <div className="relative shrink-0">
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-[#1db954]/30 via-[#22d3ee]/20 to-[#8b5cf6]/30 blur-3xl" />
            {track.art ? (
              <img
                src={track.art}
                alt={track.title + ' cover art'}
                width="600"
                height="600"
                className="floaty relative aspect-square w-[min(68vw,46vh)] rounded-3xl object-cover shadow-[0_30px_120px_-20px_rgba(0,0,0,0.9)] sm:w-[min(36vw,52vh)]"
              />
            ) : (
              <div className="relative grid aspect-square w-[min(68vw,46vh)] place-items-center rounded-3xl bg-[#0d0d12] text-6xl">
                ♫
              </div>
            )}
          </div>
        )}

        <div className="max-w-lg text-center sm:text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#22d3ee]">
            {track ? track.genre : 'SpotVibe'} · {track?.year || '—'}
          </p>
          <h2 className="mt-2 text-3xl font-black leading-tight text-white sm:text-5xl">
            {track ? track.title : 'Nothing playing'}
          </h2>
          <p className="mt-2 text-lg font-semibold text-zinc-300">{track ? track.artist : 'Pick a track to begin'}</p>
          {track?.album && <p className="mt-1 text-sm text-zinc-500">{track.album}</p>}

          <div className="mt-6 flex flex-wrap justify-center gap-2 sm:justify-start">
            {track?.profiles?.map((p) => (
              <span
                key={p}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-300"
              >
                {p}
              </span>
            ))}
          </div>

          <p className="mt-8 text-xs leading-relaxed text-zinc-500">
            64-bar spectrum · album color sync · particle wave. Drag the FX rack sliders while watching
            the response — the bars are driven by the live Web Audio analyser.
          </p>
        </div>
      </div>
    </div>
  );
}
