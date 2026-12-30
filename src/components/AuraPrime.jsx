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

/**
 * SpotVibe PRIME — Aura Theater canvas.
 * Album-palette-tinted 3D-style starfield, wireframe orb, live oscilloscope
 * and 64-bar spectrum, all driven by the real Web Audio analyser (with a
 * synthetic fallback so visuals never freeze when audio is idle/CORS-blocked).
 */
export function PrimeCanvas({ palette, canvasCb, className }) {
  const ref = useRef(null);
  const palRef = useRef(palette);
  palRef.current = palette;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return undefined;
    if (canvasCb) canvasCb(cv);
    let raf = 0;
    let w = 0;
    let h = 0;
    const t0 = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const stars = Array.from({ length: 170 }, (_, i) => ({
      x: Math.sin(i * 43.7) * 1,
      y: Math.cos(i * 17.3) * 1,
      z: (i * 0.137) % 1 || 0.05,
      s: 0.4 + ((i * 0.71) % 1) * 1.4,
    }));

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
        const p0 = pal[0];
        const p1 = pal[1] || pal[0];
        const p2 = pal[2] || pal[0];

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#020204';
        ctx.fillRect(0, 0, w, h);

        // Deep aura glow blobs
        for (let i = 0; i < 3; i++) {
          const cx = w * (0.2 + 0.3 * i) + Math.sin(t * 0.2 + i) * w * 0.05;
          const cy = h * (0.4 + 0.12 * i) + Math.cos(t * 0.17 + i * 1.3) * h * 0.07;
          const r = Math.max(w, h) * (0.28 + bass * 0.12);
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          rg.addColorStop(0, hexA(pal[i % 3], 0.3));
          rg.addColorStop(1, hexA(pal[i % 3], 0));
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3D-style particle starfield flying toward the viewer
        ctx.globalCompositeOperation = 'lighter';
        for (const st of stars) {
          st.z -= 0.0022 + bass * 0.0026;
          if (st.z <= 0.02) st.z = 1;
          const scale = 1 / st.z;
          const sx = w / 2 + (st.x * w * 0.52) * scale + Math.sin(t * 0.3) * 12;
          const sy = h * 0.46 + (st.y * h * 0.4) * scale;
          if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
          const size = Math.min(4.5, st.s * scale * 0.9);
          ctx.fillStyle = hexA(pal[Math.floor(st.z * 97) % 3], Math.min(0.9, 0.18 + (1 - st.z) * 0.7));
          ctx.beginPath();
          ctx.arc(sx, sy, size, 0, Math.PI * 2);
          ctx.fill();
        }

        // Wireframe orb (rotating latitude/longitude sphere)
        const orbX = w * 0.5;
        const orbY = h * 0.43;
        const orbR = Math.min(w, h) * (0.17 + bass * 0.035);
        const rotY = t * 0.5;
        const rotX = Math.sin(t * 0.35) * 0.45;
        const project = (lat, lon) => {
          const cy1 = Math.cos(lat);
          const x1 = Math.sin(lon) * cy1;
          const y1 = Math.sin(lat);
          const z1 = Math.cos(lon) * cy1;
          const x2 = x1 * Math.cos(rotY) - z1 * Math.sin(rotY);
          const z2 = x1 * Math.sin(rotY) + z1 * Math.cos(rotY);
          const y2 = y1 * Math.cos(rotX) - z2 * Math.sin(rotX);
          return { x: orbX + x2 * orbR, y: orbY + y2 * orbR, z: z2 };
        };
        ctx.lineWidth = 1.1;
        for (let ring = -3; ring <= 3; ring++) {
          const lat = (ring / 4) * (Math.PI / 2);
          ctx.beginPath();
          for (let k = 0; k <= 44; k++) {
            const lon = (k / 44) * Math.PI * 2;
            const pt = project(lat, lon);
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.strokeStyle = hexA(p2, 0.22 + ring * 0.03 + bass * 0.18);
          ctx.stroke();
        }
        for (let m = 0; m < 10; m++) {
          const lon = (m / 10) * Math.PI * 2;
          ctx.beginPath();
          for (let k = 0; k <= 30; k++) {
            const lat = -Math.PI / 2 + (k / 30) * Math.PI;
            const pt = project(lat, lon);
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.strokeStyle = hexA(p0, 0.16 + bass * 0.2);
          ctx.stroke();
        }
        // Core glow
        const core = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, orbR * 1.1);
        core.addColorStop(0, hexA(p1, 0.35 + bass * 0.25));
        core.addColorStop(1, hexA(p1, 0));
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(orbX, orbY, orbR * 1.1, 0, Math.PI * 2);
        ctx.fill();

        // Live oscilloscope wave (real analyser time-domain trace)
        let wave = null;
        try {
          if (engine.analyser) {
            wave = new Uint8Array(engine.analyser.fftSize);
            engine.analyser.getByteTimeDomainData(wave);
          }
        } catch (e) {}
        ctx.beginPath();
        const waveW = w * 0.72;
        const waveX0 = (w - waveW) / 2;
        const waveY = h * 0.72;
        const N = wave ? wave.length : 64;
        for (let i = 0; i < N; i++) {
          const v = wave ? (wave[i] - 128) / 128 : Math.sin(i * 0.2 + t * 6) * 0.25;
          const x = waveX0 + (i / (N - 1)) * waveW;
          const y = waveY + v * h * 0.075;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = hexA(p2, 0.85);
        ctx.lineWidth = 2;
        ctx.stroke();

        // 64-bar spectrum
        ctx.globalCompositeOperation = 'source-over';
        const bw = w / 64;
        const maxH = h * 0.26;
        const grad = ctx.createLinearGradient(0, h - maxH, 0, h);
        grad.addColorStop(0, hexA(p1, 0.95));
        grad.addColorStop(0.55, hexA(p0, 0.85));
        grad.addColorStop(1, hexA(p2, 0.35));
        ctx.fillStyle = grad;
        for (let i = 0; i < 64; i++) {
          const bh = Math.max(2, bars[i] * maxH);
          ctx.fillRect(i * bw + bw * 0.14, h - bh, Math.max(1.5, bw * 0.72), bh);
        }
      } catch (err) {
        // never let a canvas hiccup kill the loop
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [canvasCb]);

  return <canvas ref={ref} aria-hidden="true" className={className || 'absolute inset-0 h-full w-full'} />;
}

export function PrimeTheater({ track, palette, playing, onClose, canvasCb, onRecVideo, videoRec }) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#020204]">
      <PrimeCanvas palette={palette} canvasCb={canvasCb} />

      <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-4 sm:px-10">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[#8b5cf6] text-sm font-black text-black">
            SV
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-zinc-400">Aura Theater · PRIME</p>
            <p className="text-sm font-bold text-white">
              {playing ? '3D starfield · orb · oscilloscope · live' : 'Visualizer idle — press play'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onRecVideo && (
            <button
              type="button"
              onClick={onRecVideo}
              className={
                'rounded-full px-4 py-2 text-xs font-bold transition ' +
                (videoRec ? 'bg-red-500 text-white' : 'glass-strong text-white hover:bg-white/10')
              }
            >
              {videoRec ? '■ Stop Video' : '🎥 REC Visualizer Video'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="glass-strong rounded-full px-4 py-2 text-xs font-bold text-white transition hover:bg-white/10"
          >
            Exit Theater ✕
          </button>
        </div>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-5 pb-10 sm:flex-row sm:gap-12 sm:px-12">
        {track && (
          <div className="relative shrink-0">
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-[var(--brand)]/30 via-[#22d3ee]/20 to-[#8b5cf6]/30 blur-3xl" />
            {track.art ? (
              <img
                src={track.art}
                alt={track.title + ' cover art'}
                width="600"
                height="600"
                className="floaty relative aspect-square w-[min(64vw,40vh)] rounded-3xl object-cover shadow-[0_30px_120px_-20px_rgba(0,0,0,0.9)] sm:w-[min(32vw,46vh)]"
              />
            ) : (
              <div className="relative grid aspect-square w-[min(64vw,40vh)] place-items-center rounded-3xl bg-[#0b0b10] text-6xl">
                ♫
              </div>
            )}
          </div>
        )}

        <div className="max-w-lg text-center sm:text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#22d3ee]">
            {track ? track.genre : 'SpotVibe'} · {track?.year || '—'} · {track?.bpm || '—'} BPM · {track?.camelot || '—'} {track?.key || ''}
          </p>
          <h2 className="mt-2 text-3xl font-black leading-tight text-white sm:text-5xl">
            {track ? track.title : 'Nothing playing'}
          </h2>
          <p className="mt-2 text-lg font-semibold text-zinc-300">{track ? track.artist : 'Pick a track to begin'}</p>
          {track?.album && <p className="mt-1 text-sm text-zinc-500">{track.album}</p>}
          <p className="mt-8 text-xs leading-relaxed text-zinc-500">
            Album color-synced starfield, wireframe orb, oscilloscope and 64-bar spectrum — all reacting to the real
            Web Audio analyser. Hit REC Visualizer Video to capture the canvas plus master audio.
          </p>
        </div>
      </div>
    </div>
  );
}
