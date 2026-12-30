import React, { useEffect, useRef, useState } from 'react';
import engine from '../lib/audioEngine.js';
import {
  SYNTH_PRESETS,
  SYNTH_KEYS,
  CHORD_STYLES,
  keyMidi,
  midiName,
  initMidi,
  createAutoChords,
  vocalBooth,
  createLoopStation,
} from '../lib/primeStudio.js';
import { THEMES, buildSetlist, encodeMix, buildBackup, parseBackup, downloadBlob, safeFileName } from '../lib/prime.js';

const TABS = [
  { id: 'synth', label: '🎹 Live Synth' },
  { id: 'loops', label: '🔁 Loop Station' },
  { id: 'vocals', label: '🎙 Vocal Booth' },
  { id: 'vault', label: '📦 Vault Tools' },
  { id: 'help', label: '? Shortcuts' },
];

const SHORTCUTS = [
  ['Q W E R T Y U I', 'Trigger the 8 sample-chop pads (when Chop is ON)'],
  ['1 – 8', 'Fire the 8 SFX soundboard pads (Beat Lab open)'],
  ['Z S X D C V G B H N J M', 'Play the 12-key synth (Live Synth open)'],
  ['Space', 'Play / pause the main deck'],
  ['← / →', 'Swipe Deck: skip / save to crate'],
  ['Esc', 'Close theater, drawers or dialogs'],
  ['Drag cover art', 'Turntable scrub + real-time pitch bend'],
  ['Hold STUTTER', '1/8 or 1/16 beat-repeat DJ stutter'],
];

function Slider({ label, value, min, max, step = 0.01, onChange, suffix = '' }) {
  return (
    <label className="flex items-center gap-2 text-[11px] font-semibold text-zinc-300">
      <span className="w-24 shrink-0">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 flex-1 accent-[var(--brand)]"
      />
      <span className="w-12 text-right text-[10px] tabular-nums text-zinc-400">
        {typeof value === 'number' && step < 1 ? value.toFixed(2) : value}
        {suffix}
      </span>
    </label>
  );
}

export default function StudioDock({ tab, setTab, onClose, synth, onToast, vault, localFile }) {
  /* ------------------------------------------------------------- synth state */
  const [preset, setPreset] = useState('pluggnb');
  const [octave, setOctave] = useState(3);
  const [held, setHeld] = useState([]);
  const [midiStatus, setMidiStatus] = useState('Not connected');
  const [arpOn, setArpOn] = useState(true);
  const [chordStyle, setChordStyle] = useState('pluggnb');
  const [arpRunning, setArpRunning] = useState(false);
  const [bpm, setBpm] = useState(() => {
    try {
      return engine.seq.bpm || 120;
    } catch (e) {
      return 120;
    }
  });
  const chordsRef = useRef(null);
  const midiRef = useRef(null);

  /* ------------------------------------------------------- loop station state */
  const [loops, setLoops] = useState([
    { state: 'empty', muted: false, level: 0.9 },
    { state: 'empty', muted: false, level: 0.9 },
    { state: 'empty', muted: false, level: 0.9 },
    { state: 'empty', muted: false, level: 0.9 },
  ]);
  const stationRef = useRef(null);
  const [recCount, setRecCount] = useState(0);

  /* --------------------------------------------------------- vocal booth state */
  const [vocalOn, setVocalOn] = useState(false);
  const [humOn, setHumOn] = useState(false);
  const [pitch, setPitch] = useState({ note: '—', freq: 0, level: 0 });
  const [reverb, setReverb] = useState(0.4);
  const [delay, setDelay] = useState(0.3);

  /* ----------------------------------------------------------- vault tools state */
  const [importMsg, setImportMsg] = useState('');
  const fileRef = useRef(null);

  const show = (msg) => {
    if (onToast) onToast(msg);
  };

  /* --------------------------------------------------- init chords + loop station */
  useEffect(() => {
    if (!synth) return undefined;
    const chords = createAutoChords(synth);
    chordsRef.current = chords;
    return () => {
      try {
        chords.stop();
      } catch (err) {}
      chordsRef.current = null;
    };
  }, [synth]);

  useEffect(() => {
    const station = createLoopStation((snapshot) => {
      setLoops(snapshot.map((t) => ({ state: t.state, muted: t.muted, level: t.level })));
    });
    stationRef.current = station;
    return () => {
      try {
        station.stopAll();
      } catch (err) {}
      stationRef.current = null;
    };
  }, []);

  // Keep the BPM readout in sync with Beat Lab while the dock is open.
  useEffect(() => {
    const id = setInterval(() => {
      try {
        if (engine.seq && engine.seq.bpm && engine.seq.bpm !== bpm) setBpm(engine.seq.bpm);
      } catch (err) {}
    }, 800);
    return () => clearInterval(id);
  }, [bpm]);

  /* ------------------------------------------- global synth keys (dock open) */
  useEffect(() => {
    if (!synth) return undefined;
    const down = (e) => {
      const target = e.target || {};
      const tag = String(target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = String(e.key || '').toUpperCase();
      if (!SYNTH_KEYS.includes(key)) return;
      e.preventDefault();
      if (e.repeat) return;
      const midi = keyMidi(key, octave);
      if (midi == null) return;
      // Synth keys work whenever the Synth tab is open OR always while dock is open.
      synth.noteOn(midi, preset, octave, 2.2);
      setHeld((h) => (h.includes(key) ? h : [...h, key]));
    };
    const up = (e) => {
      const key = String(e.key || '').toUpperCase();
      if (!SYNTH_KEYS.includes(key)) return;
      const midi = keyMidi(key, octave);
      if (midi != null) synth.noteOff(midi);
      setHeld((h) => h.filter((k) => k !== key));
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [synth, preset, octave]);

  /* ------------------------------------------------------------ MIDI hook-up */
  const connectMidi = async () => {
    if (!synth) return;
    if (midiRef.current) {
      try {
        midiRef.current.disconnect();
      } catch (err) {}
      midiRef.current = null;
      setMidiStatus('MIDI disconnected');
      return;
    }
    setMidiStatus('Requesting MIDI access…');
    const handle = await initMidi(
      (midi, isDown) => {
        if (isDown) {
          synth.noteOn(midi, preset, octave, 2.6);
          setHeld((h) => (h.includes('midi' + midi) ? h : [...h, 'midi' + midi]));
        } else {
          synth.noteOff(midi);
          setHeld((h) => h.filter((k) => k !== 'midi' + midi));
        }
      },
      (status) => setMidiStatus(status.msg)
    );
    midiRef.current = handle;
    if (!handle) setMidiStatus((s) => (s.startsWith('Requesting') ? 'MIDI unavailable on this browser/device' : s));
  };

  /* ----------------------------------------------------------- vocal controls */
  const toggleVocal = async () => {
    if (vocalOn) {
      vocalBooth.stop();
      setVocalOn(false);
      setHumOn(false);
      setPitch({ note: '—', freq: 0, level: 0 });
      show('🎙 Vocal Booth closed');
      return;
    }
    const res = await vocalBooth.start((p) => setPitch(p));
    if (!res.ok) {
      show('⚠ ' + res.msg);
      return;
    }
    vocalBooth.setReverb(reverb);
    vocalBooth.setDelay(delay);
    setVocalOn(true);
    show('🎙 Vocal Booth live — reverb, slapback & compressor on the master');
  };

  const toggleHum = () => {
    const next = !humOn;
    if (next && !vocalOn) {
      show('Start the Vocal Booth first, then enable Hum-to-Synth');
      return;
    }
    vocalBooth.setHum(next);
    setHumOn(next);
    show(next ? '🎵 Hum-to-Synth ON — hum a melody' : 'Hum-to-Synth off');
  };

  useEffect(() => {
    return () => {
      try {
        if (vocalBooth.active) vocalBooth.stop();
      } catch (err) {}
    };
  }, []);

  useEffect(() => {
    if (vocalOn) {
      vocalBooth.setReverb(reverb);
      vocalBooth.setDelay(delay);
    }
  }, [reverb, delay, vocalOn]);

  /* ------------------------------------------------------------ vault actions */
  const active = vault && vault.activeCrate;
  const runSetlist = () => {
    if (!active || !active.tracks || active.tracks.length < 2) {
      show('Add at least 2 tracks to a crate first');
      return;
    }
    const ordered = buildSetlist(active.tracks);
    const name = '⚡ Energy Setlist ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    vault.onCreateCrate(name, ordered);
    show('⚡ Energy Setlist built — ' + ordered.length + ' tracks sequenced low → peak → cool-down');
  };

  const copyShare = async () => {
    if (!active || !active.tracks.length) {
      show('Nothing to share — add tracks to a crate');
      return;
    }
    const url = window.location.origin + window.location.pathname + '#mix=' + encodeMix(active);
    try {
      await navigator.clipboard.writeText(url);
      show('🔗 Shareable #mix= URL copied (' + active.tracks.length + ' tracks)');
    } catch (err) {
      try {
        window.location.hash = 'mix=' + encodeMix(active);
        show('🔗 #mix= URL written to the address bar');
      } catch (e) {
        show('Could not copy the share link in this browser');
      }
    }
  };

  const exportJson = () => {
    try {
      const backup = buildBackup({
        crates: vault.crates,
        vibes: vault.vibes,
        activeCrateId: active ? active.id : '',
        fx: vault.fx,
        theme: vault.theme,
      });
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      downloadBlob('spotvibe-prime-' + safeFileName(new Date().toISOString().slice(0, 10)) + '.json', blob);
      show('💾 Studio backup .json downloaded');
    } catch (err) {
      show('Backup export failed');
    }
  };

  const importJson = async (file) => {
    try {
      const text = await file.text();
      const parsed = parseBackup(text);
      if (!parsed) {
        setImportMsg('Not a valid SpotVibe PRIME backup.');
        show('Import failed — invalid backup file');
        return;
      }
      vault.onImportBackup(parsed);
      setImportMsg('Imported ' + parsed.crates.length + ' crates & ' + parsed.vibes.length + ' vibes.');
      show('📂 Studio backup imported');
    } catch (err) {
      setImportMsg('Could not read that file.');
    }
  };

  const dropFile = (file) => {
    if (!file || !localFile) return;
    const ok = /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(file.name || '') || /^audio\//.test(file.type || '');
    if (!ok) {
      show('Drop an .mp3 or .wav file');
      return;
    }
    localFile.onFile(file);
  };

  if (!vault) return null;

  return (
    <div className="glass-strong fixed inset-x-0 bottom-0 z-[70] max-h-[78vh] overflow-y-auto border-t border-white/10 px-3 pb-4 pt-2 sm:px-5">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={
                'rounded-full px-3 py-1.5 text-[11px] font-black transition ' +
                (tab === t.id ? 'bg-gradient-to-r from-[var(--brand)] to-[var(--brand-2)] text-black' : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
              }
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-full bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            Close ✕
          </button>
        </div>

        {/* ============================== LIVE SYNTH ============================== */}
        {tab === 'synth' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Synth Preset</p>
              <div className="grid grid-cols-2 gap-1.5">
                {SYNTH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={
                      'rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                      (preset === p.id ? 'text-black' : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
                    }
                    style={preset === p.id ? { background: p.color } : undefined}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">Octave</span>
                {[2, 3, 4, 5].map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setOctave(o)}
                    className={
                      'rounded-full px-2.5 py-1 text-[11px] font-black transition ' +
                      (octave === o ? 'bg-[var(--brand)] text-black' : 'bg-white/[0.05] text-zinc-300')
                    }
                  >
                    C{o}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={connectMidi}
                className="w-full rounded-lg bg-[#8b5cf6]/20 px-2 py-2 text-[11px] font-bold text-[#c4b5fd] hover:bg-[#8b5cf6]/30"
              >
                🎹 {midiRef.current ? 'Disconnect USB MIDI' : 'Connect USB MIDI Keyboard'}
              </button>
              <p className="text-[10px] text-zinc-500">{midiStatus}</p>
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                1-Octave Keyboard · {midiName(12 * (octave + 1))}–{midiName(12 * (octave + 1) + 11)}
              </p>
              <div className="flex gap-1">
                {SYNTH_KEYS.map((k) => {
                  const midi = keyMidi(k, octave);
                  const activeKey = held.includes(k);
                  const isBlack = [1, 3, 6, 8, 10].includes(midi % 12);
                  return (
                    <button
                      key={k}
                      type="button"
                      onMouseDown={() => {
                        if (synth) synth.noteOn(midi, preset, octave, 2.2);
                        setHeld((h) => [...h, k]);
                      }}
                      onMouseUp={() => {
                        if (synth) synth.noteOff(midi);
                        setHeld((h) => h.filter((x) => x !== k));
                      }}
                      onMouseLeave={() => {
                        if (held.includes(k)) {
                          if (synth) synth.noteOff(midi);
                          setHeld((h) => h.filter((x) => x !== k));
                        }
                      }}
                      className={
                        'flex h-20 flex-1 flex-col items-center justify-between rounded-lg border py-1 text-[9px] font-black transition ' +
                        (activeKey
                          ? 'border-[var(--brand)] bg-[var(--brand)] text-black'
                          : isBlack
                            ? 'border-white/10 bg-[#0b0b10] text-zinc-300 hover:bg-white/10'
                            : 'border-white/10 bg-white/[0.08] text-white hover:bg-white/15')
                      }
                    >
                      <span>{k}</span>
                      <span className="text-[8px] opacity-60">{midiName(midi)}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-zinc-500">
                Keys Z S X D C V G B H N J M map to 12 semitones. Presets are synthesized live with Web Audio — no samples.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">1-Click Auto-Chords &amp; Arp</p>
              <div className="grid grid-cols-2 gap-1.5">
                {CHORD_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setChordStyle(s.id);
                      if (arpRunning && synth) {
                        chordsRef.current && chordsRef.current.start({ style: s.id, bpm, octave, preset, arp: arpOn });
                      }
                    }}
                    className={
                      'rounded-lg px-2 py-2 text-[11px] font-bold transition ' +
                      (chordStyle === s.id
                        ? 'bg-gradient-to-r from-[#8b5cf6] to-[#22d3ee] text-black'
                        : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setArpOn((v) => !v)}
                  className={
                    'rounded-lg px-2.5 py-1.5 text-[11px] font-bold ' +
                    (arpOn ? 'bg-[#22d3ee] text-black' : 'bg-white/[0.05] text-zinc-300')
                  }
                >
                  Arp {arpOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (arpRunning) {
                      chordsRef.current && chordsRef.current.stop();
                      setArpRunning(false);
                    } else {
                      // Sync to Beat Lab BPM at the moment of starting.
                      const live = (engine.seq && engine.seq.bpm) || bpm;
                      setBpm(live);
                      chordsRef.current && chordsRef.current.start({ style: chordStyle, bpm: live, octave, preset, arp: arpOn });
                      setArpRunning(true);
                    }
                  }}
                  className={
                    'flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition ' +
                    (arpRunning ? 'bg-red-500 text-white' : 'bg-gradient-to-r from-[var(--brand)] to-[var(--brand-2)] text-black')
                  }
                >
                  {arpRunning ? '■ Stop Auto-Chords' : '▶ Generate Chords & Arp'}
                </button>
              </div>
              <p className="text-[10px] text-zinc-500">Synced to Beat Lab BPM · current {bpm} BPM</p>
            </div>
          </div>
        )}

        {/* ============================== LOOP STATION ============================== */}
        {tab === 'loops' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-black text-white">🔁 4-Track Live Loop Station</p>
              <span className="text-[10px] text-zinc-500">
                Record the master bus (mic, decks, synth &amp; loops) — lay down a loop, then record the next on top.
              </span>
              <button
                type="button"
                onClick={() => {
                  const s = stationRef.current;
                  if (!s) return;
                  s.stopAll();
                  show('All loops stopped');
                }}
                className="ml-auto rounded-full bg-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-300 hover:bg-white/10"
              >
                ■ Stop All
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => {
                const t = loops[i] || {};
                return (
                  <div key={i} className="glass rounded-2xl border border-white/10 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-black text-white">Loop {i + 1}</span>
                      <span
                        className={
                          'rounded-full px-2 py-0.5 text-[9px] font-black uppercase ' +
                          (t.state === 'recording'
                            ? 'bg-red-500 text-white'
                            : t.state === 'playing'
                              ? 'bg-[var(--brand)] text-black'
                              : t.state === 'ready'
                                ? 'bg-[#22d3ee]/20 text-[#22d3ee]'
                                : 'bg-white/5 text-zinc-500')
                        }
                      >
                        {t.state || 'empty'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const s = stationRef.current;
                          if (!s) return;
                          if (t.state === 'recording') {
                            s.stopRecord(i);
                            show('Loop ' + (i + 1) + ' captured');
                          } else {
                            const res = s.startRecord(i);
                            if (res && !res.ok) show('⚠ ' + (res.msg || 'Recording failed'));
                            else setRecCount((c) => c + 1);
                          }
                        }}
                        className={
                          'rounded-lg px-2 py-1.5 text-[11px] font-black transition ' +
                          (t.state === 'recording' ? 'bg-red-500 text-white' : 'bg-white/[0.06] text-zinc-200 hover:bg-red-500/30')
                        }
                      >
                        {t.state === 'recording' ? '■ Stop' : '● REC'}
                      </button>
                      <button
                        type="button"
                        disabled={t.state === 'empty' || t.state === 'recording'}
                        onClick={() => stationRef.current && stationRef.current.togglePlay(i)}
                        className="rounded-lg bg-white/[0.06] px-2 py-1.5 text-[11px] font-black text-zinc-200 transition hover:bg-[var(--brand)]/30 disabled:opacity-30"
                      >
                        {t.state === 'playing' ? '⏸ Pause' : '▶ Play'}
                      </button>
                      <button
                        type="button"
                        disabled={t.state === 'empty' || t.state === 'recording'}
                        onClick={() => stationRef.current && stationRef.current.toggleMute(i)}
                        className={
                          'rounded-lg px-2 py-1 text-[10px] font-bold transition disabled:opacity-30 ' +
                          (t.muted ? 'bg-[#8b5cf6]/30 text-[#c4b5fd]' : 'bg-white/[0.06] text-zinc-300')
                        }
                      >
                        {t.muted ? '🔇 Muted' : '🔊 Live'}
                      </button>
                      <button
                        type="button"
                        disabled={t.state === 'empty'}
                        onClick={() => stationRef.current && stationRef.current.clear(i)}
                        className="rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-bold text-zinc-400 transition hover:bg-white/15 hover:text-white disabled:opacity-30"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="mt-2">
                      <Slider label="Level" value={t.level ?? 0.9} min={0} max={1} step={0.01} onChange={(v) => stationRef.current && stationRef.current.setLevel(i, v)} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-zinc-500">
              Loop recording uses MediaRecorder on the master stream. Sessions: {recCount}. Loops live for this session only.
            </p>
          </div>
        )}

        {/* ============================== VOCAL BOOTH ============================== */}
        {tab === 'vocals' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-3">
              <p className="text-sm font-black text-white">🎙 Vocal Booth</p>
              <button
                type="button"
                onClick={toggleVocal}
                className={
                  'w-full rounded-lg px-3 py-2.5 text-xs font-black transition ' +
                  (vocalOn ? 'bg-red-500 text-white' : 'bg-gradient-to-r from-[var(--brand)] to-[var(--brand-2)] text-black')
                }
              >
                {vocalOn ? '■ Close Vocal Booth' : '🎙 Open Vocal Booth (Mic In)'}
              </button>
              <p className="text-[10px] text-zinc-500">
                Routes mic input through a compressor, stereo reverb and slapback delay straight into the master mix.
              </p>
              <Slider label="Stereo Reverb" value={reverb} min={0} max={1} step={0.01} onChange={setReverb} />
              <Slider label="Slapback Delay" value={delay} min={0} max={1} step={0.01} onChange={setDelay} />
            </div>
            <div className="space-y-3">
              <p className="text-sm font-black text-white">🎵 Hum-to-Synth Pitch Tracker</p>
              <button
                type="button"
                onClick={toggleHum}
                className={
                  'w-full rounded-lg px-3 py-2.5 text-xs font-black transition ' +
                  (humOn ? 'bg-[#22d3ee] text-black' : 'bg-white/[0.06] text-zinc-200 hover:bg-white/10')
                }
              >
                {humOn ? 'Hum-to-Synth ON' : 'Enable Hum-to-Synth'}
              </button>
              <div className="glass rounded-2xl border border-white/10 p-4 text-center">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Live Pitch</p>
                <p className="mt-1 text-3xl font-black text-[var(--brand)]">{pitch.note}</p>
                <p className="text-[11px] tabular-nums text-zinc-400">{pitch.freq ? pitch.freq.toFixed(1) + ' Hz' : '— Hz'}</p>
                <div className="mx-auto mt-2 h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--brand)] to-[#22d3ee]"
                    style={{ width: Math.min(100, Math.round((pitch.level || 0) * 400)) + '%' }}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-2 text-[11px] leading-relaxed text-zinc-400">
              <p className="text-sm font-black text-white">How to use it</p>
              <p>1. Open the Vocal Booth and allow mic permission in your browser.</p>
              <p>2. Sing or speak — adjust Reverb and Slapback Delay live while it plays through the master mix.</p>
              <p>3. Enable Hum-to-Synth and hum a melody — matching Pluggnb Bell synth notes trigger automatically.</p>
              <p>4. Capture it all with ● REC Master Audio or record loops in the Loop Station.</p>
              <p className="text-zinc-600">If mic permission is denied, the booth stays safely off and the rest of the studio keeps working.</p>
            </div>
          </div>
        )}

        {/* ============================== VAULT TOOLS ============================== */}
        {tab === 'vault' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <p className="text-sm font-black text-white">⚡ Energy Setlist &amp; Sharing</p>
              <p className="text-[11px] text-zinc-400">
                Active crate: <span className="font-bold text-white">{active ? active.name : '—'}</span> ·{' '}
                {active ? active.tracks.length : 0} tracks
              </p>
              <button
                type="button"
                onClick={runSetlist}
                className="w-full rounded-lg bg-gradient-to-r from-[var(--brand)] to-[var(--brand-2)] px-3 py-2 text-[11px] font-black text-black"
              >
                ⚡ Auto-Build Energy Setlist
              </button>
              <button
                type="button"
                onClick={copyShare}
                className="w-full rounded-lg bg-[#22d3ee]/15 px-3 py-2 text-[11px] font-black text-[#a5f3fc] hover:bg-[#22d3ee]/25"
              >
                🔗 Copy Shareable #mix= URL
              </button>
              <p className="text-[10px] text-zinc-500">
                Setlist sequences warm-up → peak → cool-down using estimated energy. Share links encode the whole crate
                in the URL hash — anyone opening them gets the crate in their Vault.
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-black text-white">💾 Studio Backup (.json)</p>
              <button
                type="button"
                onClick={exportJson}
                className="w-full rounded-lg bg-white/[0.06] px-3 py-2 text-[11px] font-black text-zinc-200 hover:bg-white/10"
              >
                Export All Crates + Vibes + FX as .json
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files && e.target.files[0];
                  if (f) importJson(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current && fileRef.current.click()}
                className="w-full rounded-lg bg-white/[0.06] px-3 py-2 text-[11px] font-black text-zinc-200 hover:bg-white/10"
              >
                Import Studio Backup .json
              </button>
              {importMsg && <p className="text-[11px] text-[#7ee2a4]">{importMsg}</p>}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-black text-white">🎨 Live Theme</p>
              <div className="grid grid-cols-2 gap-1.5">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => vault.onSetTheme(t.id)}
                    className={
                      'flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11px] font-bold transition ' +
                      (vault.theme === t.id ? 'bg-white text-black' : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10')
                    }
                  >
                    <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-zinc-500">Themes re-tint gradients, glows and panels across the studio.</p>
            </div>
          </div>
        )}

        {/* ============================== SHORTCUTS ============================== */}
        {tab === 'help' && (
          <div className="grid gap-2 sm:grid-cols-2">
            {SHORTCUTS.map(([key, desc]) => (
              <div key={key} className="glass flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2">
                <span className="shrink-0 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] font-bold text-[var(--brand)]">
                  {key}
                </span>
                <span className="text-[11px] text-zinc-300">{desc}</span>
              </div>
            ))}
            <div className="glass rounded-xl border border-white/10 px-3 py-2 sm:col-span-2">
              <p className="text-[11px] text-zinc-400">
                Press <span className="font-mono font-bold text-white">?</span> anywhere to toggle this shortcut
                overlay. Local .mp3/.wav drops go to the target chosen in the header (Main / Deck A / Deck B).
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
