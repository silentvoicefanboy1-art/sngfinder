import React, { useEffect, useRef, useState } from 'react';
import engine, { VOICES, SFX_PADS } from '../lib/audioEngine.js';

const DEFAULT_PATTERN = {
  sub:   [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat:   [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1],
  ohat:  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  clap:  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
};

const clone = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.slice()]));
const STEPS = 16;

export default function BeatLab({ onClose }) {
  const [bpm, setBpm] = useState(96);
  const [pattern, setPattern] = useState(() => clone(DEFAULT_PATTERN));
  const [playing, setPlaying] = useState(false);
  const [uiStep, setUiStep] = useState(-1);
  const [flashPad, setFlashPad] = useState(null);
  const rafRef = useRef(0);
  const flashTimer = useRef(0);

  // Push pattern + bpm into the audio engine whenever they change.
  useEffect(() => {
    try {
      engine.setPattern(pattern);
      engine.setBpm(bpm);
    } catch (err) {}
  }, [pattern, bpm]);

  // Highlight the playing step while the sequencer runs.
  useEffect(() => {
    if (!playing) {
      setUiStep(-1);
      return undefined;
    }
    const tick = () => {
      try {
        const s = engine.seq.uiStep;
        setUiStep(Number.isFinite(s) ? s : -1);
      } catch (err) {}
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing]);

  useEffect(() => {
    return () => {
      try {
        engine.stopSeq();
      } catch (err) {}
      cancelAnimationFrame(rafRef.current);
      clearTimeout(flashTimer.current);
    };
  }, []);

  const toggleCell = (voiceId, step) => {
    setPattern((prev) => {
      const next = clone(prev);
      const row = next[voiceId] || new Array(STEPS).fill(0);
      row[step] = row[step] ? 0 : 1;
      next[voiceId] = row;
      return next;
    });
    // Audition the hit right away so the grid feels tactile.
    if (!playing) {
      try {
        engine.setPattern(pattern);
        engine.triggerVoice(voiceId);
      } catch (err) {}
    }
  };

  const togglePlay = () => {
    setPlaying((was) => {
      const on = !was;
      try {
        if (on) {
          engine.setPattern(pattern);
          engine.setBpm(bpm);
          engine.startSeq();
        } else {
          engine.stopSeq();
        }
      } catch (err) {
        return was;
      }
      return on;
    });
  };

  const randomize = () => {
    const next = {};
    VOICES.forEach((v, vi) => {
      const row = new Array(STEPS).fill(0);
      for (let s = 0; s < STEPS; s += 1) {
        const chance = v.id === 'hat' ? 0.5 : v.id === 'snare' || v.id === 'clap' ? 0.14 : 0.24;
        if (Math.random() < chance) row[s] = 1;
      }
      // Keep a hit on beat 1 for the kick so the loop always locks in.
      if (vi === 0) row[0] = 1;
      next[v.id] = row;
    });
    setPattern(next);
  };

  const pressPad = (pad) => {
    try {
      engine.triggerSfx(pad.id);
    } catch (err) {}
    setFlashPad(pad.id);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashPad(null), 220);
  };

  return (
    <section
      aria-label="Beat Lab"
      className="glass-strong fixed inset-x-2 bottom-[228px] z-[60] max-h-[52vh] overflow-y-auto rounded-2xl border border-white/10 p-3 shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-[138px] sm:w-[600px]"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-black tracking-wide text-white">🥁 Beat Lab</span>
          <span className="rounded-full bg-[#8b5cf6]/20 px-2 py-0.5 text-[10px] font-bold text-[#c4b5fd]">
            16-step sequencer
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 hover:text-white"
        >
          Close ✕
        </button>
      </div>

      {/* Transport */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          className={
            'rounded-full px-4 py-1.5 text-xs font-black transition ' +
            (playing
              ? 'bg-gradient-to-r from-[#f43f5e] to-[#db2777] text-white shadow-[0_0_18px_-4px_#f43f5e]'
              : 'bg-gradient-to-r from-[#1db954] to-[#22d3ee] text-black shadow-[0_0_18px_-4px_#1db954]')
          }
        >
          {playing ? '■ Stop Loop' : '▶ Run Loop'}
        </button>
        <label className="flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300">
          <span className="text-zinc-500">BPM</span>
          <input
            type="range"
            min="70"
            max="170"
            step="1"
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="h-1 w-28 accent-[#1db954] sm:w-36"
          />
          <span className="w-8 text-right text-white">{bpm}</span>
        </label>
        <button
          type="button"
          onClick={randomize}
          className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 hover:text-white"
        >
          🎲 Randomize
        </button>
        <button
          type="button"
          onClick={() => setPattern(clone(DEFAULT_PATTERN))}
          className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/10 hover:text-white"
        >
          ↺ Reset
        </button>
      </div>

      {/* Sequencer grid */}
      <div className="mb-3 overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-2">
        <div className="min-w-[330px]">
          <div className="mb-1 grid grid-cols-[70px_repeat(16,minmax(0,1fr))] items-center gap-1">
            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-600">Step</span>
            {Array.from({ length: STEPS }, (_, s) => (
              <span
                key={s}
                className={
                  'text-center text-[9px] font-bold ' +
                  (uiStep === s ? 'text-[#1db954]' : s % 4 === 0 ? 'text-zinc-400' : 'text-zinc-600')
                }
              >
                {s + 1}
              </span>
            ))}
          </div>

          {VOICES.map((v) => (
            <div key={v.id} className="mb-1 grid grid-cols-[70px_repeat(16,minmax(0,1fr))] items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  try {
                    engine.triggerVoice(v.id);
                  } catch (err) {}
                }}
                className="truncate text-left text-[10px] font-bold tracking-tight text-zinc-300 hover:text-[#1db954]"
                title={'Audition ' + v.label}
              >
                {v.label}
              </button>
              {pattern[v.id].map((on, s) => (
                <button
                  key={s}
                  type="button"
                  aria-label={v.label + ' step ' + (s + 1)}
                  onClick={() => toggleCell(v.id, s)}
                  className={
                    'aspect-square w-full rounded-[4px] border transition ' +
                    (on
                      ? 'border-[#1db954]/70 bg-gradient-to-br from-[#1db954] to-[#0f8f3f] shadow-[0_0_10px_-2px_#1db954]'
                      : 'border-white/5 bg-white/[0.04] hover:bg-white/10') +
                    (uiStep === s ? ' ring-1 ring-[#22d3ee]/80' : '')
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* SFX soundboard */}
      <div>
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          SFX Soundboard · keys 1–8
        </p>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
          {SFX_PADS.map((pad) => (
            <button
              key={pad.id}
              type="button"
              onClick={() => pressPad(pad)}
              className={
                'rounded-xl border px-1 py-2 text-[10px] font-black leading-tight transition ' +
                (flashPad === pad.id
                  ? 'scale-105 border-[#22d3ee] bg-gradient-to-br from-[#8b5cf6] to-[#22d3ee] text-black'
                  : 'border-white/10 bg-white/[0.05] text-zinc-200 hover:border-[#8b5cf6]/60 hover:bg-white/10')
              }
            >
              <span className="mb-0.5 block text-[9px] font-bold text-zinc-500">{pad.key}</span>
              {pad.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
