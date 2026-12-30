// Collapsible Studio Lab: 16-step drum sequencer, live synth keys (Z–M), chord
// arpeggiator and USB WebMIDI. Kept tucked in a top drawer so the main Spotify
// screen stays clean. All scheduling is guarded; nothing runs until started.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Btn, Icon, Pill, cx } from './ui.jsx';
import { engine } from '../lib/audioEngine.js';

const DRUMS = [
  { id: 'kick', label: '808 Sub' },
  { id: 'snare', label: 'Trap Snare' },
  { id: 'hat', label: 'Hi-Hat' },
  { id: 'clap', label: 'Clap' },
];

const PRESETS = [
  { id: '808', label: '808 Glide' },
  { id: 'bell', label: 'Pluggnb Bell' },
  { id: 'pad', label: 'Ambient Pad' },
];

const KEYS = [
  { key: 'z', note: 'C4', sem: 0 },
  { key: 'x', note: 'C#4', sem: 1 },
  { key: 'c', note: 'D4', sem: 2 },
  { key: 'v', note: 'D#4', sem: 3 },
  { key: 'b', note: 'E4', sem: 4 },
  { key: 'n', note: 'F4', sem: 5 },
  { key: 'm', note: 'F#4', sem: 6 },
  { key: 'q', note: 'G4', sem: 7 },
  { key: 'w', note: 'G#4', sem: 8 },
  { key: 'e', note: 'A4', sem: 9 },
  { key: 'r', note: 'A#4', sem: 10 },
  { key: 't', note: 'B4', sem: 11 },
  { key: 'y', note: 'C5', sem: 12 },
];

const CHORDS = [
  { id: 'minor9', label: 'Min9', semis: [0, 3, 7, 10, 14] },
  { id: 'maj7', label: 'Maj7', semis: [0, 4, 7, 11] },
  { id: 'min7', label: 'Min7', semis: [0, 3, 7, 10] },
  { id: 'sus2', label: 'Sus2', semis: [0, 2, 7, 14] },
];

const EMPTY_PATTERN = () => DRUMS.map(() => Array(16).fill(false));
const EMPTY_VEL = () => DRUMS.map(() => Array(16).fill(0.85));

export default function StudioLab({
  open,
  onToggle,
  onRecordToggle,
  recording = false,
  stepBpm = 92,
  onBpmChange,
  droppedKeys = new Set(),
}) {
  const [pattern, setPattern] = useState(EMPTY_PATTERN);
  const [vel, setVel] = useState(EMPTY_VEL);
  const [running, setRunning] = useState(false);
  const [curStep, setCurStep] = useState(-1);
  const [preset, setPreset] = useState('bell');
  const [chord, setChord] = useState('minor9');
  const [arpOn, setArpOn] = useState(false);
  const [root, setRoot] = useState(60);
  const [held, setHeld] = useState({});
  const [midiName, setMidiName] = useState('No MIDI device');
  const [midiOk, setMidiOk] = useState(false);
  const [midiErr, setMidiErr] = useState('');
  const [arpHint, setArpHint] = useState('');
  const timerRef = useRef(null);
  const stepRef = useRef(0);
  const patRef = useRef(pattern);
  const velRef = useRef(vel);
  const arpRef = useRef({ on: arpOn, chord, root, step: 0 });

  useEffect(() => {
    patRef.current = pattern;
  }, [pattern]);
  useEffect(() => {
    velRef.current = vel;
  }, [vel]);
  useEffect(() => {
    arpRef.current = { on: arpOn, chord, root, step: arpRef.current.step };
  }, [arpOn, chord, root]);

  const playDrum = useCallback((id, idx, useVel = true) => {
    try {
      const ctx = engine.ensure();
      if (!ctx) return;
      const v = useVel ? velRef.current[DRUMS.findIndex((d) => d.id === id)]?.[idx] ?? 0.85 : 0.9;
      engine.drumHit(id, ctx.currentTime + 0.01, v);
    } catch (e) {}
  }, []);

  const triggerStep = useCallback(
    (s) => {
      const cur = patRef.current;
      const ctx = (() => {
        try {
          return engine.ensure();
        } catch (e) {
          return null;
        }
      })();
      const when = ctx ? ctx.currentTime + 0.01 : 0;
      DRUMS.forEach((d, row) => {
        if (cur[row]?.[s]) {
          try {
            engine.drumHit(d.id, when, velRef.current[row]?.[s] ?? 0.85);
          } catch (e) {}
        }
      });
      const a = arpRef.current;
      if (a.on) {
        const ch = CHORDS.find((c) => c.id === a.chord) || CHORDS[0];
        const semis = ch.semis;
        const note = a.root + semis[a.step % semis.length];
        try {
          engine.synthNote(preset === 'pad' ? 'bell' : preset, note, when, 0.22, 0.6);
        } catch (e) {}
        a.step = (a.step + 1) % semis.length;
      }
    },
    [preset]
  );

  // Transport clock: only runs after an explicit Start press.
  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      setCurStep(-1);
      return undefined;
    }
    const stepMs = 60000 / Math.max(40, stepBpm) / 4;
    timerRef.current = setInterval(() => {
      const s = stepRef.current % 16;
      stepRef.current = (stepRef.current + 1) % 16;
      setCurStep(s);
      triggerStep(s);
    }, stepMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [running, stepBpm, triggerStep]);

  const toggleCell = (row, col) => {
    setPattern((p) => {
      const next = p.map((r) => r.slice());
      next[row][col] = !next[row][col];
      if (next[row][col]) {
        setVel((v) => {
          const nv = v.map((r) => r.slice());
          nv[row][col] = 0.85;
          return nv;
        });
      }
      return next;
    });
    // Manual preview when transport is stopped (explicit user click).
    if (!running) {
      const cur = patRef.current[row][col];
      if (!cur) playDrum(DRUMS[row].id, col, false);
    }
  };

  const note = useCallback(
    (sem, velo = 0.85) => {
      try {
        engine.ensure();
        engine.synthNote(preset, root + sem, undefined, preset === 'pad' ? 1.1 : 0.45, velo);
      } catch (e) {}
    },
    [preset, root]
  );

  // Computer keyboard synth (Z–M row) + space for transport.
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => {
      if (e.repeat) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = KEYS.find((kk) => kk.key === e.key.toLowerCase());
      if (k) {
        setHeld((h) => ({ ...h, [k.key]: true }));
        note(k.sem);
      }
    };
    const up = (e) => {
      const k = KEYS.find((kk) => kk.key === e.key.toLowerCase());
      if (k) setHeld((h) => ({ ...h, [k.key]: false }));
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [open, note]);

  // Preset patterns
  const applyPreset = (id) => {
    const p = EMPTY_PATTERN();
    const v = EMPTY_VEL();
    if (id === 'trap') {
      [0, 6, 10, 12].forEach((i) => (p[0][i] = true));
      [4, 12].forEach((i) => (p[1][i] = true));
      for (let i = 0; i < 16; i += 2) p[2][i] = true;
      [3, 11].forEach((i) => {
        p[2][i] = true;
        v[2][i] = 0.5;
      });
      [8].forEach((i) => (p[3][i] = true));
    } else if (id === 'plugg') {
      [0, 7, 10].forEach((i) => (p[0][i] = true));
      [4, 12].forEach((i) => (p[1][i] = true));
      [0, 2, 4, 6, 8, 10, 12, 13, 14].forEach((i) => (p[2][i] = true));
      [12].forEach((i) => (p[3][i] = true));
    } else if (id === 'house') {
      [0, 4, 8, 12].forEach((i) => (p[0][i] = true));
      [4, 12].forEach((i) => (p[3][i] = true));
      [2, 6, 10, 14].forEach((i) => (p[2][i] = true));
    }
    setPattern(p);
    setVel(v);
  };

  // WebMIDI (USB pads/keyboards) — optional and fully guarded.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    let access = null;
    const onMsg = (e) => {
      try {
        const [status, d1, d2] = e.data || [];
        const type = status & 0xf0;
        if (type === 0x90 && d2 > 0) {
          const sem = Math.max(0, Math.min(12, d1 - root));
          note(sem, (d2 / 127) * 0.9);
        }
      } catch (err) {}
    };
    (async () => {
      if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) {
        setMidiErr('WebMIDI not supported in this browser');
        return;
      }
      try {
        access = await navigator.requestMIDIAccess({ sysex: false });
        if (cancelled) return;
        setMidiOk(true);
        const names = [];
        access.inputs.forEach((inp) => {
          names.push(inp.name || 'MIDI input');
          inp.onmidimessage = onMsg;
        });
        setMidiName(names.length ? names.join(', ') : 'MIDI ready — plug in a controller');
        access.onstatechange = () => {
          const n = [];
          access.inputs.forEach((inp) => {
            n.push(inp.name || 'MIDI input');
            inp.onmidimessage = onMsg;
          });
          setMidiName(n.length ? n.join(', ') : 'MIDI ready — plug in a controller');
        };
      } catch (err) {
        setMidiErr('MIDI permission not granted');
      }
    })();
    return () => {
      cancelled = true;
      try {
        if (access) {
          access.inputs.forEach((inp) => {
            inp.onmidimessage = null;
          });
          access.onstatechange = null;
        }
      } catch (err) {}
    };
  }, [open, note, root]);

  const meter = useMemo(() => {
    let n = 0;
    pattern.forEach((row) => row.forEach((b) => b && (n += 1)));
    return n;
  }, [pattern]);

  return (
    <section className="relative z-30 border-b border-white/5 bg-[#101010]" data-testid="studio-lab">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        data-testid="studio-lab-toggle"
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-[#181818] sm:px-6"
      >
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent)]/15 text-base">🎛️</span>
          <span>
            <span className="block text-[13px] font-extrabold tracking-wide text-white">Studio Lab</span>
            <span className="hidden text-[11px] text-white/40 sm:block">
              16-step sequencer · synth keys Z–M · chord arpeggiator · WebMIDI{midiOk ? ' · MIDI ready' : ''}
            </span>
          </span>
          {running ? (
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-2)]">
              ● RUNNING · {stepBpm} BPM
            </span>
          ) : null}
        </span>
        <span className="flex items-center gap-2 text-[11px] text-white/50">
          {open ? 'Hide' : 'Open drawer'}
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={14} />
        </span>
      </button>

      {open ? (
        <div className="grid gap-4 border-t border-white/5 px-4 pb-5 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {/* Sequencer */}
          <div className="rounded-2xl border border-white/8 bg-[#181818] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">16-Step Beat Sequencer</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Btn tone="accent" active={running} onClick={() => setRunning((v) => !v)} data-testid="seq-play">
                  <Icon name={running ? 'pause' : 'play'} size={13} />
                  {running ? 'Pause' : 'Start'}
                </Btn>
                <Pill onClick={() => applyPreset('trap')}>Trap</Pill>
                <Pill onClick={() => applyPreset('plugg')}>Pluggnb</Pill>
                <Pill onClick={() => applyPreset('house')}>House</Pill>
                <Pill
                  onClick={() => {
                    setPattern(EMPTY_PATTERN());
                    setVel(EMPTY_VEL());
                  }}
                >
                  Clear
                </Pill>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-white/50">
              <label className="flex items-center gap-2">
                <span className="font-bold uppercase tracking-wider text-white/40">BPM</span>
                <input type="range" className="rng w-28" min={60} max={160} step={1} value={stepBpm} onChange={(e) => onBpmChange && onBpmChange(Number(e.target.value))} aria-label="Sequencer BPM" />
                <span className="w-8 tabular-nums font-bold text-white/80">{stepBpm}</span>
              </label>
              <Pill active={arpOn} onClick={() => setArpOn((v) => !v)} title="One-click chord arpeggiator synced to the 16-step clock">
                Chord Arpeggiator: {arpOn ? 'ON' : 'OFF'}
              </Pill>
              <select
                value={chord}
                onChange={(e) => setChord(e.target.value)}
                aria-label="Arpeggiator chord"
                className="rounded-md border border-white/10 bg-[#242424] px-2 py-1 text-[11px] font-semibold text-white/80"
              >
                {CHORDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <span className="text-[10.5px] text-white/35">
                {meter} steps active{recording ? ' · REC live' : ''}
              </span>
            </div>

            <div className="mt-3 overflow-x-auto pb-1">
              <div className="min-w-[560px]">
                <div className="mb-1 flex gap-1 pl-[74px]">
                  {Array.from({ length: 16 }).map((_, c) => (
                    <span
                      key={c}
                      className={cx(
                        'flex h-4 flex-1 items-center justify-center rounded text-[9px] font-bold tabular-nums',
                        curStep === c ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : c % 4 === 0 ? 'text-white/55' : 'text-white/25'
                      )}
                    >
                      {c + 1}
                    </span>
                  ))}
                </div>
                {DRUMS.map((d, row) => (
                  <div key={d.id} className="mt-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => playDrum(d.id, row, false)}
                      title={`Audition ${d.label}`}
                      className="w-[70px] shrink-0 rounded-md bg-[#242424] px-1 py-1.5 text-left text-[10.5px] font-bold text-white/75 hover:text-white"
                    >
                      {d.label}
                    </button>
                    {Array.from({ length: 16 }).map((_, c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCell(row, c)}
                        aria-label={`${d.label} step ${c + 1}`}
                        aria-pressed={!!pattern[row][c]}
                        className={cx(
                          'h-7 flex-1 rounded-md border transition',
                          pattern[row][c]
                            ? 'border-[var(--accent)] bg-[var(--accent)] shadow-[0_0_10px_-2px_var(--accent)]'
                            : 'border-white/5 bg-[#242424] hover:bg-[#2c2c2c]',
                          curStep === c ? 'outline outline-1 outline-white/40' : ''
                        )}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Synth + arp + MIDI */}
          <div className="rounded-2xl border border-white/8 bg-[#181818] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Live Synth Keys (Z–M row)</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <Pill key={p.id} active={preset === p.id} onClick={() => setPreset(p.id)}>
                  {p.label}
                </Pill>
              ))}
            </div>

            <div className="mt-3 flex gap-1">
              {KEYS.map((k, idx) => (
                <button
                  key={k.key}
                  type="button"
                  onPointerDown={() => {
                    setHeld((h) => ({ ...h, [k.key]: true }));
                    note(k.sem);
                  }}
                  onPointerUp={() => setHeld((h) => ({ ...h, [k.key]: false }))}
                  onPointerLeave={() => setHeld((h) => ({ ...h, [k.key]: false }))}
                  title={`${k.note} — key ${k.key.toUpperCase()}`}
                  className={cx(
                    'relative flex h-24 flex-1 flex-col items-center justify-end rounded-b-lg rounded-t-md pb-2 text-[9.5px] font-bold transition',
                    k.note.includes('#')
                      ? 'bg-[#0c0c0e] text-white/60 hover:bg-[#1a1a1e]'
                      : 'bg-gradient-to-b from-[#f4f4f5] to-[#c7c7cc] text-black/70 hover:from-white',
                    held[k.key] ? '!bg-[var(--accent)] !text-[var(--accent-ink)]' : ''
                  )}
                >
                  <span>{k.key.toUpperCase()}</span>
                  <span className="text-[8px] opacity-60">{idx === 0 ? 'C4' : k.note}</span>
                  {droppedKeys.has(k.key) ? <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" /> : null}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-[11px] text-white/50">
                <span className="font-bold uppercase tracking-wider text-white/40">Root</span>
                <input type="range" className="rng w-28" min={48} max={72} step={1} value={root} onChange={(e) => setRoot(Number(e.target.value))} aria-label="Synth root note" />
                <span className="w-20 tabular-nums text-white/75">{['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][root % 12]} C{Math.floor(root / 12) - 1}</span>
              </label>
              <Btn
                tone="chip"
                onClick={() => {
                  const ch = CHORDS.find((c) => c.id === chord) || CHORDS[0];
                  ch.semis.forEach((s, i) => {
                    window.setTimeout(() => note(s, 0.8), i * 70);
                  });
                  setArpHint(`Played ${ch.label} root ${['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][root % 12]}`);
                }}
                title="Play the selected chord from the keyboard"
              >
                Strum chord
              </Btn>
              {arpHint ? <span className="text-[10.5px] text-white/45">{arpHint}</span> : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/5 bg-[#121212] px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">WebMIDI</span>
              <span className={cx('text-[11px] font-semibold', midiOk ? 'text-[var(--accent-2)]' : 'text-white/50')}>
                {midiErr || midiName}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Btn tone={recording ? 'accent' : 'chip'} active={recording} onClick={() => onRecordToggle && onRecordToggle()}>
                <Icon name={recording ? 'pause' : 'play'} size={13} />
                {recording ? 'Recording sequencer audio…' : 'Record sequencer into master'}
              </Btn>
              <span className="text-[10.5px] text-white/35">Plug MIDI notes map to the current root.</span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
