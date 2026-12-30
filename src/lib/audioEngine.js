// SpotVibe Trackify: APEX OMNIVERSE — Web Audio engine.
// One guarded AudioContext builds: focus filters → 5-band EQ → sub-bass →
// reverb/delay (slowed+reverb) → 8D panner → master → analyser + recorder tap.
// Every public method is wrapped so a missing/blocked Web Audio API never breaks UI.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const DEFAULT_FX = {
  focus: 'full', // 'full' | 'vocal' | 'beat'
  subBass: 0, // 0..15 dB at 80Hz
  speed: 'normal', // 'normal' | 'slowed' | 'chopped' | 'nightcore'
  spatial: false, // 8D panner
  vinyl: false, // analog crackle
  eq: [0, 0, 0, 0, 0], // 5 bands: 80, 250, 1k, 4k, 12k (dB -12..+12)
  volume: 0.9,
  muted: false,
};

export const SPEED_RATES = { normal: 1, slowed: 0.84, chopped: 0.74, nightcore: 1.2 };

export const EQ_BANDS = [
  { freq: 80, label: 'Sub', type: 'lowshelf' },
  { freq: 250, label: 'Bass', type: 'peaking' },
  { freq: 1000, label: 'Mid', type: 'peaking' },
  { freq: 4000, label: 'Pres', type: 'peaking' },
  { freq: 12000, label: 'Air', type: 'highshelf' },
];

function safeDisconnect(node) {
  try {
    if (node) node.disconnect();
  } catch (err) {}
}

class StudioEngine {
  constructor() {
    this.ctx = null;
    this.built = false;
    this.nodes = null;
    this.fx = { ...DEFAULT_FX };
    this._mainEl = null;
    this._mainSrc = null;
    this.mainBypass = false;
    this.decks = {};
    this.crossfader = 0.5;
    this.mic = null;
    this.crackle = null;
    this.audioRec = null;
    this.audioChunks = [];
    this.videoRec = null;
    this.videoChunks = [];
    this._noiseBuf = null;
    this.seqTimer = null;
  }

  /** Lazily create / resume the AudioContext. Returns ctx or null (never throws). */
  ensure() {
    try {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this._build();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch (err) {
      return null;
    }
  }

  _gain(v) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  _biquad(type, freq, q = 1, gain = 0) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = freq;
    if (type === 'peaking') b.Q.value = q;
    b.gain.value = gain;
    return b;
  }

  _build() {
    const ctx = this.ctx;
    const n = {};

    n.input = this._gain(1);

    // Focus filters
    n.focusLow = this._biquad('lowshelf', 120, 1, 0);
    n.focusHigh = this._biquad('highshelf', 6500, 1, 0);
    n.focusMid = this._biquad('peaking', 2600, 1.1, 0);
    n.focusScoop = this._biquad('peaking', 700, 1.0, 0);

    // 5-band EQ
    n.eq = EQ_BANDS.map((b) => this._biquad(b.type, b.freq, 1.1, 0));

    // Sub-bass boost at 80Hz
    n.sub = this._biquad('peaking', 80, 1.4, 0);

    // Tape warmth / lowpass for slowed modes
    n.tape = this._biquad('lowpass', 20000, 0.7, 0);

    n.dry = this._gain(1);
    n.sum = this._gain(1);

    // Convolver reverb
    n.conv = ctx.createConvolver();
    n.conv.buffer = this._makeImpulse(2.2, 2.6);
    n.wet = this._gain(0);

    // Delay
    n.delay = ctx.createDelay(1.2);
    n.delay.delayTime.value = 0.34;
    n.delayFb = this._gain(0.32);
    n.delayWet = this._gain(0);

    // 8D spatial panner with LFO
    n.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    n.lfo = ctx.createOscillator();
    n.lfo.frequency.value = 0.16;
    n.lfoGain = this._gain(0);
    try {
      if (n.panner) {
        n.lfo.connect(n.lfoGain);
        n.lfoGain.connect(n.panner.pan);
      }
      n.lfo.start();
    } catch (err) {}

    // Master
    n.master = this._gain(DEFAULT_FX.volume);
    n.analyser = ctx.createAnalyser();
    n.analyser.fftSize = 512;
    n.analyser.smoothingTimeConstant = 0.78;

    // Recorder tap
    try {
      n.recDest = ctx.createMediaStreamDestination();
    } catch (err) {
      n.recDest = null;
    }

    // Wire: input → focus → eq → sub → tape → dry → sum → panner → master → analyser → out
    let chain = n.input;
    chain = this._link(chain, n.focusScoop);
    chain = this._link(chain, n.focusMid);
    chain = this._link(chain, n.focusLow);
    chain = this._link(chain, n.focusHigh);
    for (const b of n.eq) chain = this._link(chain, b);
    chain = this._link(chain, n.sub);
    chain = this._link(chain, n.tape);
    this._link(chain, n.dry);
    this._link(n.dry, n.sum);

    // Wet sends
    this._link(n.tape, n.conv);
    this._link(n.conv, n.wet);
    this._link(n.wet, n.sum);

    this._link(n.tape, n.delay);
    this._link(n.delay, n.delayFb);
    this._link(n.delayFb, n.delay);
    this._link(n.delay, n.delayWet);
    this._link(n.delayWet, n.sum);

    if (n.panner) {
      this._link(n.sum, n.panner);
      this._link(n.panner, n.master);
    } else {
      this._link(n.sum, n.master);
    }
    this._link(n.master, n.analyser);
    this._link(n.analyser, ctx.destination);
    if (n.recDest) {
      try {
        n.master.connect(n.recDest);
      } catch (err) {}
    }

    this.nodes = n;
    this.built = true;
    this.applyFx(this.fx);
  }

  _link(a, b) {
    try {
      a.connect(b);
    } catch (err) {}
    return b;
  }

  _makeImpulse(seconds = 2, decay = 2.5) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    return buf;
  }

  getNoiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const ctx = this.ensure();
    if (!ctx) return null;
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  /* --------------------------------------------- main media attachment */

  /** Route an <audio> element through the rack. Element must already be CORS-clean. */
  attachMain(el) {
    try {
      const ctx = this.ensure();
      if (!ctx || !el || !this.built) return false;
      if (this._mainEl === el && this._mainSrc) return true;
      if (this._mainSrc) {
        safeDisconnect(this._mainSrc);
        this._mainSrc = null;
      }
      this._mainEl = el;
      this._mainSrc = ctx.createMediaElementSource(el);
      this._mainSrc.connect(this.nodes.input);
      this.mainBypass = false;
      return true;
    } catch (err) {
      this.mainBypass = true;
      return false;
    }
  }

  /** Set playback rate directly on the element (keeps pitch shifting). */
  applySpeedTo(el, mode) {
    try {
      if (!el) return;
      const rate = SPEED_RATES[mode] || 1;
      el.playbackRate = rate;
      el.preservesPitch = mode === 'normal';
      el.mozPreservesPitch = mode === 'normal';
      el.webkitPreservesPitch = mode === 'normal';
    } catch (err) {}
  }

  applyFx(fx) {
    this.fx = { ...DEFAULT_FX, ...fx };
    if (!this.ctx || !this.built || !this.nodes) return;
    const ctx = this.ctx;
    const n = this.nodes;
    const t = ctx.currentTime;
    const f = this.fx;
    const set = (param, v) => {
      try {
        param.setTargetAtTime(v, t, 0.02);
      } catch (err) {
        try {
          param.value = v;
        } catch (e) {}
      }
    };
    // Focus: full / vocal / beat
    if (f.focus === 'vocal') {
      set(n.focusLow.gain, -8);
      set(n.focusHigh.gain, 1.5);
      set(n.focusMid.gain, 4.5);
      set(n.focusScoop.gain, -1.5);
    } else if (f.focus === 'beat') {
      set(n.focusLow.gain, 6);
      set(n.focusHigh.gain, -1);
      set(n.focusMid.gain, -3);
      set(n.focusScoop.gain, 0);
    } else {
      set(n.focusLow.gain, 0);
      set(n.focusHigh.gain, 0);
      set(n.focusMid.gain, 0);
      set(n.focusScoop.gain, 0);
    }
    // EQ
    for (let i = 0; i < 5; i += 1) {
      set(n.eq[i].gain, Number(f.eq?.[i]) || 0);
    }
    // Sub-bass 0..15 dB at 80Hz
    set(n.sub.gain, clamp(Number(f.subBass) || 0, 0, 15));

    // Speed modes → reverb / delay / tape
    const mode = f.speed || 'normal';
    if (mode === 'slowed') {
      set(n.wet.gain, 0.46);
      set(n.delayWet.gain, 0.34);
      set(n.delay.delayTime, 0.46);
      set(n.tape.frequency, 7200);
    } else if (mode === 'chopped') {
      set(n.wet.gain, 0.22);
      set(n.delayWet.gain, 0.2);
      set(n.delay.delayTime, 0.4);
      set(n.tape.frequency, 9000);
    } else if (mode === 'nightcore') {
      set(n.wet.gain, 0.1);
      set(n.delayWet.gain, 0.08);
      set(n.delay.delayTime, 0.25);
      set(n.tape.frequency, 20000);
    } else {
      set(n.wet.gain, 0.001);
      set(n.delayWet.gain, 0.001);
      set(n.delay.delayTime, 0.34);
      set(n.tape.frequency, 20000);
    }

    // 8D panner
    set(n.lfoGain.gain, f.spatial ? 0.95 : 0);
    if (n.panner) set(n.panner.pan, 0);
    try {
      n.lfo.frequency.setTargetAtTime(f.spatial ? 0.17 : 0.05, t, 0.05);
    } catch (err) {}

    // Vinyl crackle bed
    if (f.vinyl && !this.crackle) this._startCrackle();
    if (!f.vinyl && this.crackle) this._stopCrackle();
    if (this.crackle) set(this.crackle.gain.gain, f.vinyl ? 0.085 : 0);

    // Master volume / mute
    const vol = f.muted ? 0 : clamp(Number(f.volume), 0, 1);
    set(n.master.gain, vol);
    if (this.mainBypass && this._mainEl) {
      try {
        this._mainEl.volume = vol;
      } catch (err) {}
    }
  }

  _startCrackle() {
    try {
      const ctx = this.ctx;
      const buf = this.getNoiseBuffer();
      if (!buf || !ctx) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const hp = this._biquad('highpass', 900, 0.7, 0);
      const lp = this._biquad('lowpass', 6500, 0.7, 0);
      const g = this._gain(0.085);
      const lfo = ctx.createOscillator();
      lfo.type = 'sawtooth';
      lfo.frequency.value = 0.44;
      const lfoG = this._gain(0.02);
      lfo.connect(lfoG);
      lfoG.connect(g.gain);
      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.nodes.input);
      src.start();
      lfo.start();
      this.crackle = { src, lfo, gain: g };
    } catch (err) {
      this.crackle = null;
    }
  }

  _stopCrackle() {
    try {
      if (!this.crackle) return;
      this.crackle.src.stop();
      this.crackle.lfo.stop();
      safeDisconnect(this.crackle.gain);
    } catch (err) {}
    this.crackle = null;
  }

  /* ---------------------------------------------------------- scratch */

  /** Turntable scratch: dx (px) bends the playback rate in real time. */
  scratchBend(el, dx) {
    try {
      if (!el) return;
      const base = SPEED_RATES[this.fx.speed] || 1;
      const bend = clamp(dx * 0.035, -1.6, 2.6);
      const rate = clamp(base + bend, 0.15, 3.6);
      el.playbackRate = rate;
    } catch (err) {}
  }

  restoreRate(el) {
    try {
      if (el) this.applySpeedTo(el, this.fx.speed);
    } catch (err) {}
  }

  /* --------------------------------------------------------- DJ decks */

  attachDeck(id, el) {
    try {
      const ctx = this.ensure();
      if (!ctx || !el || !this.built) return false;
      if (this.decks[id] && this.decks[id].el === el && this.decks[id].src) return true;
      const existing = this.decks[id];
      if (existing?.src) safeDisconnect(existing.src);
      const src = ctx.createMediaElementSource(el);
      const gain = this._gain(0.7);
      src.connect(gain);
      gain.connect(this.nodes.input);
      this.decks[id] = { el, src, gain };
      this._applyCrossfader();
      return true;
    } catch (err) {
      return false;
    }
  }

  detachDeck(id) {
    const d = this.decks[id];
    if (!d) return;
    safeDisconnect(d.src);
    safeDisconnect(d.gain);
    delete this.decks[id];
  }

  setCrossfader(v) {
    this.crossfader = clamp(Number(v), 0, 1);
    this._applyCrossfader();
  }

  _applyCrossfader() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const a = Math.cos((this.crossfader * Math.PI) / 2);
    const b = Math.sin((this.crossfader * Math.PI) / 2);
    for (const id of ['A', 'B']) {
      const d = this.decks[id];
      if (!d) continue;
      const v = id === 'A' ? a : b;
      try {
        d.gain.gain.setTargetAtTime(v, t, 0.04);
      } catch (err) {}
    }
  }

  /* -------------------------------------------------------- spectrum IO */

  getSpectrum(bars = 48) {
    try {
      const n = this.nodes;
      if (!n || !n.analyser) return new Array(bars).fill(0);
      const arr = new Uint8Array(n.analyser.frequencyBinCount);
      n.analyser.getByteFrequencyData(arr);
      const out = [];
      const usable = Math.max(8, Math.floor(arr.length * 0.82));
      for (let b = 0; b < bars; b += 1) {
        const lo = Math.floor(Math.pow(b / bars, 1.55) * usable);
        const hi = Math.max(lo + 1, Math.floor(Math.pow((b + 1) / bars, 1.55) * usable));
        let sum = 0;
        for (let i = lo; i < hi && i < arr.length; i += 1) sum += arr[i];
        const avg = sum / Math.max(1, hi - lo);
        out.push(Math.min(1, (avg / 255) * 1.18));
      }
      return out;
    } catch (err) {
      return new Array(bars).fill(0);
    }
  }

  getWave(points = 256) {
    try {
      const n = this.nodes;
      if (!n || !n.analyser) return new Float32Array(points);
      const arr = new Uint8Array(n.analyser.fftSize);
      n.analyser.getByteTimeDomainData(arr);
      const out = new Float32Array(points);
      const step = Math.max(1, Math.floor(arr.length / points));
      for (let i = 0; i < points; i += 1) {
        out[i] = (arr[i * step] - 128) / 128;
      }
      return out;
    } catch (err) {
      return new Float32Array(points);
    }
  }

  /* ------------------------------------------------ mic / vocal booth */

  async startMic() {
    try {
      if (this.mic) return true;
      const ctx = this.ensure();
      if (!ctx) return false;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no getUserMedia');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const src = ctx.createMediaStreamSource(stream);
      const hp = this._biquad('highpass', 95, 0.7, 0);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -22;
      comp.ratio.value = 4;
      const out = this._gain(0.85);
      const wet = this._gain(0.42);
      const dly = ctx.createDelay(0.8);
      dly.delayTime.value = 0.28;
      const fb = this._gain(0.24);
      const dlyWet = this._gain(0.22);
      src.connect(hp);
      hp.connect(comp);
      comp.connect(out);
      out.connect(this.nodes.master);
      out.connect(this.nodes.conv);
      this.nodes.conv.connect(wet);
      wet.connect(this.nodes.master);
      out.connect(dly);
      dly.connect(fb);
      fb.connect(dly);
      dly.connect(dlyWet);
      dlyWet.connect(this.nodes.master);
      this.mic = { stream, src, nodes: [hp, comp, out, wet, dly, fb, dlyWet] };
      return true;
    } catch (err) {
      this.mic = null;
      return false;
    }
  }

  stopMic() {
    try {
      if (!this.mic) return;
      this.mic.stream.getTracks().forEach((t) => t.stop());
      safeDisconnect(this.mic.src);
      this.mic.nodes.forEach(safeDisconnect);
    } catch (err) {}
    this.mic = null;
  }

  /* ---------------------------------------------------- master recorders */

  _pickMime(kind) {
    const list =
      kind === 'video'
        ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    for (const m of list) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
      } catch (err) {}
    }
    return '';
  }

  startAudioRec() {
    try {
      const ctx = this.ensure();
      if (!ctx || !this.nodes?.recDest || !window.MediaRecorder) return false;
      if (this.audioRec) return true;
      const mime = this._pickMime('audio');
      const rec = new MediaRecorder(this.nodes.recDest.stream, mime ? { mimeType: mime } : undefined);
      this.audioChunks = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size) this.audioChunks.push(e.data);
      };
      rec.start(250);
      this.audioRec = rec;
      return true;
    } catch (err) {
      this.audioRec = null;
      return false;
    }
  }

  stopAudioRec() {
    return new Promise((resolve) => {
      try {
        const rec = this.audioRec;
        if (!rec) return resolve(null);
        rec.onstop = () => {
          try {
            const blob = new Blob(this.audioChunks, { type: rec.mimeType || 'audio/webm' });
            this.audioChunks = [];
            this.audioRec = null;
            resolve(blob.size ? blob : null);
          } catch (err) {
            this.audioRec = null;
            resolve(null);
          }
        };
        if (rec.state !== 'inactive') rec.stop();
        else {
          this.audioRec = null;
          resolve(null);
        }
      } catch (err) {
        this.audioRec = null;
        resolve(null);
      }
    });
  }

  startVideoRec(canvas) {
    try {
      const ctx = this.ensure();
      if (!ctx || !canvas || !window.MediaRecorder || !canvas.captureStream) return false;
      if (this.videoRec) return true;
      const stream = canvas.captureStream(30);
      if (this.nodes?.recDest?.stream) {
        this.nodes.recDest.stream.getAudioTracks().forEach((t) => {
          try {
            stream.addTrack(t);
          } catch (err) {}
        });
      }
      const mime = this._pickMime('video');
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      this.videoChunks = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size) this.videoChunks.push(e.data);
      };
      rec.start(250);
      this.videoRec = { rec, stream };
      return true;
    } catch (err) {
      this.videoRec = null;
      return false;
    }
  }

  stopVideoRec() {
    return new Promise((resolve) => {
      try {
        const handle = this.videoRec;
        if (!handle) return resolve(null);
        const { rec, stream } = handle;
        rec.onstop = () => {
          try {
            const blob = new Blob(this.videoChunks, { type: rec.mimeType || 'video/webm' });
            this.videoChunks = [];
            this.videoRec = null;
            try {
              stream.getTracks().forEach((t) => {
                if (t.kind === 'video') t.stop();
              });
            } catch (err) {}
            resolve(blob.size ? blob : null);
          } catch (err) {
            this.videoRec = null;
            resolve(null);
          }
        };
        if (rec.state !== 'inactive') rec.stop();
        else {
          this.videoRec = null;
          resolve(null);
        }
      } catch (err) {
        this.videoRec = null;
        resolve(null);
      }
    });
  }

  /* ----------------------------------------------- sequencer + synth */

  /** Synth voice. Returns handle with stop(when). */
  synthNote(preset, midi, when = 0, dur = 0.6, vel = 0.8) {
    try {
      const ctx = this.ensure();
      if (!ctx || !this.nodes) return null;
      const t0 = Math.max(ctx.currentTime, when || ctx.currentTime);
      const freq = 440 * Math.pow(2, (Number(midi) - 69) / 12);
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(this.nodes.input);
      const stops = [];
      const osc = (type, f, dest, gainVal, detune = 0) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        if (detune) o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = gainVal;
        o.connect(g);
        g.connect(dest || out);
        o.start(t0);
        stops.push({ o, g });
        return o;
      };

      if (preset === '808') {
        const o = osc('sine', freq * 2.1, out, 1);
        try {
          o.frequency.setValueAtTime(freq * 2.1, t0);
          o.frequency.exponentialRampToValueAtTime(Math.max(20, freq), t0 + 0.09);
        } catch (err) {}
        const end = t0 + Math.max(0.35, dur * 1.4);
        out.gain.setValueAtTime(0.0001, t0);
        out.gain.linearRampToValueAtTime(vel, t0 + 0.008);
        out.gain.exponentialRampToValueAtTime(0.0001, end);
        stops.forEach((s) => {
          try {
            s.o.stop(end + 0.05);
          } catch (err) {}
        });
        return { stop: () => {} };
      }

      if (preset === 'bell') {
        const o1 = osc('sine', freq, out, 0.6);
        const o2 = osc('sine', freq * 2.005, out, 0.28);
        const o3 = osc('triangle', freq * 3.01, out, 0.12);
        const end = t0 + Math.max(0.5, dur * 1.6);
        out.gain.setValueAtTime(0.0001, t0);
        out.gain.linearRampToValueAtTime(vel, t0 + 0.01);
        out.gain.exponentialRampToValueAtTime(0.0001, end);
        stops.forEach((s) => {
          try {
            s.o.stop(end + 0.05);
          } catch (err) {}
        });
        return { stop: () => {} };
      }

      // Ambient pad (default)
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      lp.connect(out);
      osc('sawtooth', freq, lp, 0.32, -9);
      osc('sawtooth', freq, lp, 0.32, 9);
      osc('triangle', freq * 0.5, lp, 0.28, 0);
      const end = t0 + Math.max(0.5, dur);
      out.gain.setValueAtTime(0.0001, t0);
      out.gain.linearRampToValueAtTime(vel * 0.85, t0 + 0.14);
      out.gain.setValueAtTime(vel * 0.85, Math.max(t0 + 0.15, end - 0.35));
      out.gain.exponentialRampToValueAtTime(0.0001, end + 0.25);
      stops.forEach((s) => {
        try {
          s.o.stop(end + 0.35);
        } catch (err) {}
      });
      return { stop: () => {} };
    } catch (err) {
      return null;
    }
  }

  /** One drum voice at time `when`. */
  drumHit(voice, when, vel = 0.9) {
    try {
      const ctx = this.ensure();
      if (!ctx || !this.nodes) return;
      const t = Math.max(ctx.currentTime, when || ctx.currentTime);
      if (voice === 'kick') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.115);
        g.gain.setValueAtTime(vel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(g);
        g.connect(this.nodes.input);
        o.start(t);
        o.stop(t + 0.36);
        return;
      }
      const noise = () => {
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer();
        src.loop = true;
        return src;
      };
      if (voice === 'snare') {
        const src = noise();
        const hp = this._biquad('highpass', 1700, 0.8, 0);
        const g = this._gain(vel * 0.6);
        g.gain.setValueAtTime(vel * 0.6, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.nodes.input);
        const o = ctx.createOscillator();
        const og = this._gain(vel * 0.35);
        o.type = 'triangle';
        o.frequency.setValueAtTime(190, t);
        o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
        og.gain.setValueAtTime(vel * 0.35, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(og);
        og.connect(this.nodes.input);
        src.start(t);
        src.stop(t + 0.2);
        o.start(t);
        o.stop(t + 0.12);
        return;
      }
      if (voice === 'hat') {
        const src = noise();
        const hp = this._biquad('highpass', 7200, 0.7, 0);
        const g = this._gain(vel * 0.22);
        g.gain.setValueAtTime(vel * 0.22, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.nodes.input);
        src.start(t);
        src.stop(t + 0.07);
        return;
      }
      if (voice === 'clap') {
        for (let i = 0; i < 3; i += 1) {
          const src = noise();
          const bp = this._biquad('bandpass', 1300, 1.1, 0);
          const g = this._gain(vel * 0.42);
          const start = t + i * 0.012;
          g.gain.setValueAtTime(vel * 0.42, start);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
          src.connect(bp);
          bp.connect(g);
          g.connect(this.nodes.input);
          src.start(start);
          src.stop(start + 0.13);
        }
      }
    } catch (err) {}
  }

  /* ------------------------------------------------------------- reset */

  suspend() {
    try {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
    } catch (err) {}
  }
}

export const engine = new StudioEngine();
export default engine;
