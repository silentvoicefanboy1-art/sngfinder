// SpotVibe PRIME — live studio engines: Vocal Booth + Hum-to-Synth, USB MIDI,
// Live Synth / Auto-Chords, 4-Track Loop Station and master A/V recorders.
// Everything is guarded: unsupported browsers degrade into a friendly message.

import engine from './audioEngine.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const SYNTH_PRESETS = [
  { id: 'sub808', label: '808 Sub Glide', color: '#1db954' },
  { id: 'pluggnb', label: 'Pluggnb Bell', color: '#a855f7' },
  { id: 'pad', label: 'Ambient Synth Pad', color: '#06b6d4' },
  { id: 'saw', label: 'Saw Lead', color: '#ff5500' },
];

export const SYNTH_KEYS = ['Z', 'S', 'X', 'D', 'C', 'V', 'G', 'B', 'H', 'N', 'J', 'M'];
export const SEMITONES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToFreq(m) {
  return 440 * Math.pow(2, (Number(m) - 69) / 12);
}

export function midiName(m) {
  const n = Number(m);
  return NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
}

export function keyMidi(key, octave) {
  const idx = SYNTH_KEYS.indexOf(String(key).toUpperCase());
  if (idx < 0) return null;
  // 1-octave keyboard: 12 keys map to 12 semitones, with the black-key layout gaps
  return 12 * (Number(octave) + 1) + SEMITONES[idx];
}

export const CHORD_STYLES = [
  { id: 'pluggnb', label: 'Hazy Pluggnb', chords: [[0, [0, 3, 7, 10]], [8, [0, 3, 7, 10]], [3, [0, 4, 7, 11]], [10, [0, 3, 7, 10]]] },
  { id: 'rnb', label: 'Late Night R&B', chords: [[9, [0, 4, 7, 11]], [2, [0, 3, 7, 10]], [5, [0, 4, 7, 10]], [0, [0, 4, 7]]] },
  { id: 'trap', label: 'Dark Trap', chords: [[0, [0, 3, 7]], [0, [0, 3, 7]], [8, [0, 3, 7]], [10, [0, 3, 7]]] },
  { id: 'ambient', label: 'Ethereal Ambient', chords: [[0, [0, 4, 7, 14]], [4, [0, 3, 7, 14]], [5, [0, 4, 7, 14]], [7, [0, 4, 7, 10]]] },
];

/* ------------------------------------------------------------------ synth */

export function createSynth() {
  const voices = new Map(); // midi -> handle
  return {
    voices,
    noteOn(midi, preset = 'pluggnb', octave = 3, dur = 4) {
      try {
        if (voices.has(midi)) return;
        const handle = engine.synthNote(preset, midi, null, dur, 0.9);
        if (handle) voices.set(midi, handle);
      } catch (err) {}
    },
    noteOff(midi) {
      try {
        const h = voices.get(midi);
        if (h) {
          h.stop();
          voices.delete(midi);
        }
      } catch (err) {}
    },
    releaseAll() {
      try {
        voices.forEach((h) => {
          try {
            h.stop();
          } catch (e) {}
        });
        voices.clear();
      } catch (err) {}
    },
  };
}

export function createAutoChords(synthHandle) {
  let timer = null;
  let step = 0;
  let state = { style: 'pluggnb', bpm: 120, octave: 3, preset: 'pluggnb', arp: true };
  let held = [];
  const releaseHeld = () => {
    held.forEach((m) => synthHandle.noteOff(m));
    held = [];
  };
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    releaseHeld();
  };
  const start = (opts = {}) => {
    stop();
    state = { ...state, ...opts };
    const style = CHORD_STYLES.find((s) => s.id === state.style) || CHORD_STYLES[0];
    const beatMs = 60000 / clamp(Number(state.bpm) || 120, 70, 170);
    step = 0;
    const base = 12 * (state.octave + 1);
    const tick = () => {
      try {
        releaseHeld();
        const chord = style.chords[Math.floor(step / 2) % style.chords.length];
        const [rootOffset, intervals] = chord;
        if (state.arp) {
          // Arpeggio: one note per 8th, cycling chord tones
          const idx = step % intervals.length;
          const midi = base + rootOffset + intervals[idx];
          synthHandle.noteOn(midi, state.preset, state.octave, (beatMs / 1000) * 0.9);
          held.push(midi);
        } else if (step % 2 === 0) {
          intervals.forEach((iv) => {
            const midi = base + rootOffset + iv;
            synthHandle.noteOn(midi, state.preset, state.octave, (beatMs / 1000) * 1.9);
            held.push(midi);
          });
        }
      } catch (err) {}
      step += 1;
    };
    tick();
    timer = setInterval(tick, beatMs / 2);
  };
  return {
    start,
    stop,
    isRunning: () => Boolean(timer),
    getState: () => ({ ...state }),
  };
}

/* -------------------------------------------------------------------- MIDI */

export async function initMidi(onNote, onStatus) {
  try {
    if (!navigator.requestMIDIAccess) {
      onStatus && onStatus({ ok: false, msg: 'Web MIDI is not supported in this browser — use Chrome/Edge or the on-screen keys.' });
      return null;
    }
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const handler = (e) => {
      try {
        const [status, d1, d2] = e.data || [];
        const cmd = status & 0xf0;
        if (cmd === 0x90 && d2 > 0) onNote && onNote(d1, true);
        else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) onNote && onNote(d1, false);
      } catch (err) {}
    };
    const bind = () => {
      let count = 0;
      access.inputs.forEach((input) => {
        input.onmidimessage = handler;
        count += 1;
      });
      onStatus && onStatus({ ok: true, count, msg: count ? `${count} MIDI input${count > 1 ? 's' : ''} connected` : 'MIDI ready — plug in a USB keyboard' });
    };
    bind();
    access.onstatechange = bind;
    return {
      disconnect: () => {
        try {
          access.inputs.forEach((input) => {
            input.onmidimessage = null;
          });
          access.onstatechange = null;
        } catch (err) {}
      },
    };
  } catch (err) {
    onStatus && onStatus({ ok: false, msg: 'MIDI access was refused or no device is paired.' });
    return null;
  }
}

/* ------------------------------------------------------------ vocal booth */

export const vocalBooth = {
  active: false,
  hum: false,
  nodes: null,
  stream: null,
  raf: 0,
  onPitch: null,
  _lastHum: 0,
  _lastMidi: -1,

  async start(onPitch) {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return { ok: false, msg: 'Microphone capture is not supported in this browser.' };
      }
      const ctx = engine.ensureCtx();
      if (!ctx) return { ok: false, msg: 'Web Audio is unavailable.' };
      this.onPitch = onPitch || null;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const src = ctx.createMediaStreamSource(stream);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 90;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;

      const out = ctx.createGain();
      out.gain.value = 0.85;

      // Stereo reverb
      const conv = ctx.createConvolver();
      try {
        conv.buffer = engine._makeIR(1.9, 2.2);
      } catch (e) {}
      const revWet = ctx.createGain();
      revWet.gain.value = 0.35;

      // Slapback delay
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.26;
      const dWet = ctx.createGain();
      dWet.gain.value = 0.22;

      src.connect(hp);
      hp.connect(comp);
      comp.connect(out);
      comp.connect(conv);
      conv.connect(revWet);
      revWet.connect(out);
      comp.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(dWet);
      dWet.connect(out);

      const master = engine.main ? engine.main.master : ctx.destination;
      out.connect(master);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;
      comp.connect(analyser);

      this.nodes = { src, hp, comp, out, conv, revWet, delay, fb, dWet, analyser, master };
      this.stream = stream;
      this.active = true;
      this._buf = new Float32Array(analyser.fftSize);
      this._loop();
      return { ok: true, msg: 'Vocal Booth is live — sing into the mic' };
    } catch (err) {
      return { ok: false, msg: 'Microphone permission denied or no mic available.' };
    }
  },

  _loop() {
    const run = () => {
      try {
        if (!this.active || !this.nodes) return;
        const n = this.nodes.analyser;
        n.getFloatTimeDomainData(this._buf);
        let rms = 0;
        for (let i = 0; i < this._buf.length; i += 1) rms += this._buf[i] * this._buf[i];
        rms = Math.sqrt(rms / this._buf.length);
        let freq = 0;
        if (rms > 0.012) {
          // Simple autocorrelation pitch detector
          const buf = this._buf;
          const len = buf.length;
          let best = -1;
          let bestLag = 0;
          const minLag = Math.floor(engine.ctx.sampleRate / 1000);
          const maxLag = Math.floor(engine.ctx.sampleRate / 60);
          for (let lag = minLag; lag < maxLag && lag < len; lag += 1) {
            let corr = 0;
            for (let i = 0; i < len - lag; i += 4) corr += buf[i] * buf[i + lag];
            if (corr > best) {
              best = corr;
              bestLag = lag;
            }
          }
          if (bestLag > 0 && best > 0.0001) freq = engine.ctx.sampleRate / bestLag;
        }
        let midi = -1;
        if (freq > 55 && freq < 1200) midi = Math.round(69 + 12 * Math.log2(freq / 440));
        if (this.onPitch) this.onPitch({ freq, midi, level: rms, note: midi > 0 ? midiName(midi) : '—' });
        if (this.hum && midi > 0 && midi !== this._lastMidi && engine.ctx.currentTime - this._lastHum > 0.16) {
          this._lastHum = engine.ctx.currentTime;
          this._lastMidi = midi;
          try {
            engine.synthNote('pluggnb', midi, null, 0.9, 0.7);
          } catch (e) {}
        }
        if (midi <= 0) this._lastMidi = -1;
      } catch (err) {}
      this.raf = requestAnimationFrame(run);
    };
    this.raf = requestAnimationFrame(run);
  },

  setReverb(v) {
    try {
      if (this.nodes) this.nodes.revWet.gain.setTargetAtTime(clamp(v, 0, 1) * 0.85, engine.ctx.currentTime, 0.05);
    } catch (err) {}
  },

  setDelay(v) {
    try {
      if (this.nodes) this.nodes.dWet.gain.setTargetAtTime(clamp(v, 0, 1) * 0.7, engine.ctx.currentTime, 0.05);
    } catch (err) {}
  },

  setHum(on) {
    this.hum = !!on;
  },

  stop() {
    try {
      this.active = false;
      this.hum = false;
      cancelAnimationFrame(this.raf);
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch (e) {}
        });
      }
      if (this.nodes) {
        Object.values(this.nodes).forEach((n) => {
          try {
            if (n && n.disconnect) n.disconnect();
          } catch (e) {}
        });
      }
    } catch (err) {}
    this.nodes = null;
    this.stream = null;
  },
};

/* ----------------------------------------------------------- loop station */

export function createLoopStation(onChange) {
  const tracks = [0, 1, 2, 3].map(() => ({
    state: 'empty', // empty | recording | ready | playing
    blob: null,
    buffer: null,
    source: null,
    gain: null,
    muted: false,
    level: 0.9,
    recorder: null,
  }));
  let chunks = [];
  let ctx = null;
  const emit = () => onChange && onChange(tracks.map((t) => ({ ...t, source: undefined, buffer: undefined })));

  const ensure = () => {
    ctx = engine.ensureCtx();
    return ctx;
  };

  const stopSource = (t) => {
    try {
      if (t.source) {
        t.source.onended = null;
        t.source.stop();
      }
    } catch (e) {}
    t.source = null;
    try {
      if (t.gain) t.gain.disconnect();
    } catch (e) {}
    t.gain = null;
  };

  const startPlayback = (t) => {
    try {
      const c = ensure();
      if (!c || !t.buffer || !engine.main) return;
      stopSource(t);
      const src = c.createBufferSource();
      src.buffer = t.buffer;
      src.loop = true;
      const g = c.createGain();
      g.gain.value = t.muted ? 0 : t.level;
      src.connect(g);
      g.connect(engine.main.input);
      src.start();
      t.source = src;
      t.gain = g;
      t.state = 'playing';
    } catch (err) {}
  };

  return {
    tracks,
    startRecord(index) {
      try {
        const dest = engine.masterDest();
        if (!dest || !dest.stream) {
          return { ok: false, msg: 'Audio capture is unavailable in this browser.' };
        }
        if (typeof MediaRecorder === 'undefined') {
          return { ok: false, msg: 'MediaRecorder is not supported in this browser.' };
        }
        const t = tracks[index];
        stopSource(t);
        const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => {
          try {
            return MediaRecorder.isTypeSupported(m);
          } catch (e) {
            return false;
          }
        });
        chunks = [];
        const rec = new MediaRecorder(dest.stream, mime ? { mimeType: mime } : undefined);
        rec.ondataavailable = (e) => {
          try {
            if (e.data && e.data.size) chunks.push(e.data);
          } catch (err) {}
        };
        rec.onstop = async () => {
          try {
            const blob = new Blob(chunks, { type: mime || 'audio/webm' });
            const arr = await blob.arrayBuffer();
            t.buffer = await new Promise((resolve, reject) => {
              try {
                engine.ctx.decodeAudioData(arr.slice(0), resolve, reject);
              } catch (err) {
                reject(err);
              }
            }).catch(() => null);
            t.blob = blob;
            t.state = t.buffer ? 'ready' : 'empty';
            emit();
          } catch (err) {
            t.state = 'empty';
            emit();
          }
        };
        rec.start(120);
        t.recorder = rec;
        t.state = 'recording';
        emit();
        return { ok: true };
      } catch (err) {
        return { ok: false, msg: 'Loop recorder could not start.' };
      }
    },
    stopRecord(index) {
      try {
        const t = tracks[index];
        if (t.recorder && t.state === 'recording') t.recorder.stop();
        t.recorder = null;
      } catch (err) {}
    },
    togglePlay(index) {
      const t = tracks[index];
      if (t.state === 'playing') {
        stopSource(t);
        t.state = 'ready';
        emit();
        return;
      }
      if (t.buffer) {
        startPlayback(t);
        emit();
      }
    },
    toggleMute(index) {
      const t = tracks[index];
      t.muted = !t.muted;
      try {
        if (t.gain && engine.ctx) t.gain.gain.setTargetAtTime(t.muted ? 0 : t.level, engine.ctx.currentTime, 0.03);
      } catch (err) {}
      emit();
    },
    setLevel(index, v) {
      const t = tracks[index];
      t.level = clamp(Number(v) || 0, 0, 1);
      try {
        if (t.gain && engine.ctx && !t.muted) t.gain.gain.setTargetAtTime(t.level, engine.ctx.currentTime, 0.03);
      } catch (err) {}
      emit();
    },
    clear(index) {
      const t = tracks[index];
      stopSource(t);
      try {
        if (t.recorder && t.state === 'recording') t.recorder.stop();
      } catch (e) {}
      t.recorder = null;
      t.blob = null;
      t.buffer = null;
      t.state = 'empty';
      emit();
    },
    stopAll() {
      tracks.forEach((t, i) => {
        if (t.state === 'recording') this.stopRecord(i);
        if (t.state === 'playing') {
          stopSource(t);
          t.state = 'ready';
        }
      });
      emit();
    },
    getBlobUrl(index) {
      try {
        const t = tracks[index];
        return t.blob ? URL.createObjectURL(t.blob) : '';
      } catch (err) {
        return '';
      }
    },
  };
}

/* -------------------------------------------------------- master recorders */

export function createMasterCapture() {
  let audioRec = null;
  let videoRec = null;
  let audioChunks = [];
  let videoChunks = [];
  let canvasStream = null;

  const pickAudioMime = () =>
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch (e) {
        return false;
      }
    });

  const pickVideoMime = () =>
    ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch (e) {
        return false;
      }
    });

  return {
    isAudioRecording: () => Boolean(audioRec && audioRec.state === 'recording'),
    isVideoRecording: () => Boolean(videoRec && videoRec.state === 'recording'),

    startAudio() {
      try {
        if (typeof MediaRecorder === 'undefined') return { ok: false, msg: 'MediaRecorder unsupported in this browser.' };
        const dest = engine.masterDest();
        if (!dest) return { ok: false, msg: 'Nothing to capture yet — start a track first.' };
        audioChunks = [];
        const mime = pickAudioMime();
        audioRec = new MediaRecorder(dest.stream, mime ? { mimeType: mime } : undefined);
        audioRec.ondataavailable = (e) => {
          try {
            if (e.data && e.data.size) audioChunks.push(e.data);
          } catch (err) {}
        };
        audioRec.start(200);
        return { ok: true, msg: '● REC Master Audio roll…' };
      } catch (err) {
        return { ok: false, msg: 'Audio recorder could not start.' };
      }
    },

    stopAudio() {
      return new Promise((resolve) => {
        try {
          if (!audioRec) return resolve(null);
          audioRec.onstop = () => {
            try {
              const mime = audioRec.mimeType || 'audio/webm';
              const blob = new Blob(audioChunks, { type: mime });
              audioRec = null;
              resolve(blob);
            } catch (err) {
              resolve(null);
            }
          };
          if (audioRec.state !== 'inactive') audioRec.stop();
          else resolve(null);
        } catch (err) {
          resolve(null);
        }
      });
    },

    startVideo(canvas) {
      try {
        if (typeof MediaRecorder === 'undefined') return { ok: false, msg: 'MediaRecorder unsupported in this browser.' };
        if (!canvas || !canvas.captureStream) return { ok: false, msg: 'Canvas capture is unavailable — open Theater Mode first.' };
        const dest = engine.masterDest();
        const visual = canvas.captureStream(30);
        canvasStream = visual;
        const tracks = [...visual.getVideoTracks()];
        if (dest && dest.stream) tracks.push(...dest.stream.getAudioTracks());
        const combined = new MediaStream(tracks);
        videoChunks = [];
        const mime = pickVideoMime();
        videoRec = new MediaRecorder(combined, mime ? { mimeType: mime } : undefined);
        videoRec.ondataavailable = (e) => {
          try {
            if (e.data && e.data.size) videoChunks.push(e.data);
          } catch (err) {}
        };
        videoRec.start(250);
        return { ok: true, msg: '🎥 REC Visualizer Video rolling…' };
      } catch (err) {
        return { ok: false, msg: 'Video recorder could not start.' };
      }
    },

    stopVideo() {
      return new Promise((resolve) => {
        try {
          if (!videoRec) return resolve(null);
          videoRec.onstop = () => {
            try {
              const mime = videoRec.mimeType || 'video/webm';
              const blob = new Blob(videoChunks, { type: mime });
              videoRec = null;
              if (canvasStream) {
                canvasStream.getTracks().forEach((t) => {
                  try {
                    t.stop();
                  } catch (e) {}
                });
                canvasStream = null;
              }
              resolve(blob);
            } catch (err) {
              resolve(null);
            }
          };
          if (videoRec.state !== 'inactive') videoRec.stop();
          else resolve(null);
        } catch (err) {
          resolve(null);
        }
      });
    },
  };
}
