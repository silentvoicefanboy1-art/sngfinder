// Live 48-bar spectrum, oscilloscope, and the full-screen 3D "Aura Theater"
// (audio-reactive particle tunnel + wave + spectrum + spinning cover).

import React, { useEffect, useRef } from 'react';
import { engine } from '../lib/audioEngine.js';
import { Icon, Btn } from './ui.jsx';

function cssAccents() {
  try {
    const cs = getComputedStyle(document.documentElement);
    const a = cs.getPropertyValue('--accent').trim() || '#1DB954';
    const b = cs.getPropertyValue('--accent-2').trim() || '#1ED760';
    const c = cs.getPropertyValue('--accent-3').trim() || '#14833B';
    return [a, b, c];
  } catch (err) {
    return ['#1DB954', '#1ED760', '#14833B'];
  }
}

function fitCanvas(canvas, dprCap = 2) {
  const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

/** Compact 48-bar live spectrum used in the docked player. */
export function MiniSpectrum({ bars = 24, className = '', height = 28 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let raf = 0;
    let tick = 0;
    let colors = cssAccents();
    const draw = () => {
      raf = requestAnimationFrame(draw);
      tick += 1;
      if (tick % 60 === 0) colors = cssAccents();
      const { w, h, dpr } = fitCanvas(canvas, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let data = [];
      try {
        data = engine.getSpectrum(bars) || [];
      } catch (err) {
        data = [];
      }
      const bw = w / bars;
      for (let i = 0; i < bars; i += 1) {
        const v = Math.max(0.04, Math.min(1, Number(data[i]) || 0));
        const bh = v * (h - 3) + 2;
        ctx.fillStyle = i > bars * 0.68 ? colors[0] : colors[1];
        ctx.globalAlpha = 0.35 + v * 0.65;
        const x = i * bw;
        const y = h - bh;
        const r = Math.min(2, bw * 0.35);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x + 0.6, y, Math.max(1, bw - 1.2), bh, r);
        else ctx.rect(x + 0.6, y, Math.max(1, bw - 1.2), bh);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [bars]);

  return <canvas ref={ref} className={className} style={{ height, width: '100%', display: 'block' }} aria-hidden="true" />;
}

/** Full-screen Aura Theater 3D visualizer. */
export default function AuraTheater({ open, track, onClose, registerCanvas, videoRecOn = false, onVideoRec }) {
  const ref = useRef(null);
  const stateRef = useRef(null);

  useEffect(() => {
    if (!open) {
      if (registerCanvas) registerCanvas(null);
      return undefined;
    }
    const canvas = ref.current;
    if (registerCanvas) registerCanvas(canvas);
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    // Particle tunnel state
    const N = 210;
    const parts = [];
    for (let i = 0; i < N; i += 1) {
      parts.push({
        a: Math.random() * Math.PI * 2,
        r: 0.42 + Math.random() * 0.58,
        z: 0.3 + Math.random() * 3.7,
        sp: 0.55 + Math.random() * 0.8,
        tone: i % 3,
        size: 1.2 + Math.random() * 2.4,
      });
    }
    let art = null;
    let artUrl = '';
    const artUrlNow = track?.art || '';
    if (artUrlNow && artUrlNow !== artUrl) {
      artUrl = artUrlNow;
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          art = img;
        };
        img.onerror = () => {
          art = null;
        };
        img.src = artUrlNow;
      } catch (err) {
        art = null;
      }
    }
    stateRef.current = { t: 0, raf: 0 };
    let last = performance.now();

    const draw = (now) => {
      stateRef.current.raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      stateRef.current.t += dt;
      const { w, h, dpr } = fitCanvas(canvas, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const st = stateRef.current;
      const [c1, c2, c3] = st.colors || (st.colors = cssAccents());
      let spec = [];
      let wave = null;
      try {
        spec = engine.getSpectrum(48) || [];
        wave = engine.getWave(256);
      } catch (err) {}
      const bass = Math.max(...(spec.slice(0, 7) || [0]), 0);
      const energy = spec.length ? spec.reduce((a, b) => a + b, 0) / spec.length : 0;

      // Background
      const g = ctx.createRadialGradient(w / 2, h * 0.46, 10, w / 2, h * 0.5, Math.max(w, h) * 0.78);
      g.addColorStop(0, '#141923');
      g.addColorStop(0.55, '#0b0d12');
      g.addColorStop(1, '#020203');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 3D particle tunnel
      const cx = w / 2;
      const cy = h * 0.48;
      const focal = Math.min(w, h) * (0.62 + bass * 0.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tones = [c1, c2, c3];
      for (const p of parts) {
        p.z -= dt * (0.6 + energy * 2.4) * p.sp;
        if (p.z < 0.3) {
          p.z = 4.0;
          p.a = Math.random() * Math.PI * 2;
        }
        p.a += dt * 0.06;
        const X = Math.cos(p.a) * p.r * 1.1;
        const Y = Math.sin(p.a) * p.r * 1.1;
        const persp = focal / p.z;
        const px = cx + X * persp * 0.55;
        const py = cy + Y * persp * 0.55;
        if (px < -40 || px > w + 40 || py < -40 || py > h + 40) continue;
        const fade = Math.max(0, 1 - p.z / 4);
        const sz = Math.max(0.6, (p.size * fade * (1.2 + bass)) * 0.95);
        ctx.globalAlpha = Math.min(1, fade * (0.55 + energy * 0.7));
        ctx.fillStyle = tones[p.tone];
        ctx.beginPath();
        ctx.arc(px, py, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // Pulsing halo behind art
      const ringR = Math.min(w, h) * (0.2 + bass * 0.025);
      const halo = ctx.createRadialGradient(cx, cy, ringR * 0.7, cx, cy, ringR * 1.9);
      halo.addColorStop(0, c1 + '33');
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(cx - ringR * 2, cy - ringR * 2, ringR * 4, ringR * 4);

      // Center album art inside a spinning ring
      const artSize = Math.min(w, h) * 0.36;
      const ax = cx - artSize / 2;
      const ay = cy - artSize / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(st.t * 0.12);
      ctx.strokeStyle = c1;
      ctx.globalAlpha = 0.55 + bass * 0.4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, artSize / 2 + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (art) {
        try {
          ctx.save();
          if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(ax, ay, artSize, artSize, 20);
            ctx.clip();
          }
          ctx.drawImage(art, ax, ay, artSize, artSize);
          ctx.restore();
        } catch (err) {}
      } else {
        ctx.fillStyle = '#181818';
        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(ax, ay, artSize, artSize, 20);
          ctx.fill();
        } else ctx.fillRect(ax, ay, artSize, artSize);
      }
      // Art border
      ctx.strokeStyle = c1 + '88';
      ctx.lineWidth = 1.5;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(ax, ay, artSize, artSize, 20);
        ctx.stroke();
      }

      // Oscilloscope wave across the middle-lower band
      if (wave && wave.length) {
        ctx.save();
        ctx.strokeStyle = c2;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.85;
        ctx.shadowBlur = 14;
        ctx.shadowColor = c1;
        ctx.beginPath();
        const midY = h * 0.79;
        const amp = h * 0.07;
        const n = wave.length;
        const cols = Math.min(280, Math.floor(w / 4));
        for (let i = 0; i < cols; i += 1) {
          const idx = Math.floor((i / cols) * n);
          const x = (i / (cols - 1)) * w;
          const y = midY + (Number(wave[idx]) || 0) * amp;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Spectrum bars along the bottom (mirrored)
      if (spec && spec.length) {
        const bw = w / spec.length;
        ctx.save();
        for (let i = 0; i < spec.length; i += 1) {
          const v = Math.max(0.03, Math.min(1, spec[i] || 0));
          const bh = v * h * 0.26;
          const x = i * bw;
          const grd = ctx.createLinearGradient(0, h, 0, h - bh - 20);
          grd.addColorStop(0, c1);
          grd.addColorStop(1, c2);
          ctx.fillStyle = grd;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(x + 1, h - bh, Math.max(1, bw - 2), bh);
          ctx.globalAlpha = 0.14;
          ctx.fillRect(x + 1, h, Math.max(1, bw - 2), bh * 0.35);
        }
        ctx.restore();
      }

      // Vignette
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, 'rgba(0,0,0,0.6)');
      vg.addColorStop(0.18, 'rgba(0,0,0,0)');
      vg.addColorStop(0.75, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.68)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    };
    stateRef.current.raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(stateRef.current?.raf || 0);
      if (registerCanvas) registerCanvas(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose && onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[85] bg-black" data-testid="aura-theater">
      <canvas ref={ref} className="h-full w-full" />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--accent)]">Aura Theater · 3D Omniverse</p>
          <h2 className="mt-1 max-w-[70vw] truncate text-xl font-extrabold text-white sm:text-3xl">{track?.title || 'Nothing playing'}</h2>
          <p className="text-sm text-white/60">{track?.artist || 'Pick a track and press Play'}</p>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          {onVideoRec ? (
            <Btn tone={videoRecOn ? 'danger' : 'card'} onClick={onVideoRec} title="Record the visualizer + master audio to .webm">
              <Icon name="film" size={14} />
              {videoRecOn ? 'Stop Rec' : 'REC Video'}
            </Btn>
          ) : null}
          <Btn tone="card" onClick={onClose} title="Exit Aura Theater (Esc)">
            <Icon name="close" size={14} />
            Exit
          </Btn>
        </div>
      </div>
      <p className="pointer-events-none absolute bottom-4 left-0 right-0 text-center text-[11px] font-medium text-white/40">
        Audio-reactive particle tunnel · oscilloscope · 48-bar spectrum · Esc to exit
      </p>
    </div>
  );
}
