// SpotVibe TRANSCENDENCE — Web Audio engine
// One graph powers the FX rack (focus, 8D, tape/vinyl, speed, EQ), the dual decks,
// the 16-step Beat Lab sequencer, the 8 SFX pads and the spectrum analyser.
// Every node operation is wrapped in try/catch so a browser quirk can never mute
// the studio or crash the UI.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const SPEED_MODES = {
  normal: { id: 'normal', label: 'Normal', rate: 1.0, wet: 0, delayWet: 0, sub: '1.0x' },
  slowed: { id: 'slowed', label: 'Slowed + Reverb', rate: 0.84, wet: 0.45, delayWet: 0.18, sub: '0.84x' },
  chopped: { id: 'chopped', label: 'Chopped', rate: 0.74, wet: 0, delayWet: 0.14, sub: '0.74x' },
  nightcore: { id: 'nightcore', label: 'Nightcore', rate: 1.2, wet: 0, delayWet: 0, sub: '1.20x' },
};

export const EQ_BANDS = [
  { freq: 60, label: '60' },
  { freq: 230, label: '230' },
  { freq: 910, label: '910' },
  { freq: 4000, label: '4k' },
  { freq: 14000, label: '14k' },
];

export const VOICES = [
  { id: 'sub', label: '808 Sub' },
  { id: 'snare', label: 'Trap Snare' },
  { id: 'hat', label: 'Closed Hat' },
  { id: 'ohat', label: 'Open Hat' },
  { id: 'clap', label: 'Clap' },
];

export const SFX_PADS = [
  { id: 'subdrop', key: '1', label: 'Sub Drop' },
  { id: 'rewind', key: '2', label: 'Vinyl Rewind' },
  { id: 'laser', key: '3', label: 'Laser' },
  { id: 'riser', key: '4', label: 'Riser' },
  { id: 'stab', key: '5', label: 'Chord Stab' },
  { id: 'rim', key: '6', label: 'Rimshot' },
  { id: 'slide', key: '7', label: '808 Slide' },
  { id: 'airhorn', key: '8', label: 'Airhorn' },
];

export const CHOP_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.main = null;
    this.analyser = null;
    this.master = null;
    this.mainEl = null;
    this.mainSrc = null;
    this.corsOk = true;
    this.decks = {};
    this.fx = {
      focus: 'full',
      spatial: false,
      tape: false,
      speed: 'normal',
      subBass: 0,
      eq: [0, 0, 0, 0, 0],
      volume: 0.9,
    };
    this.seq = {
      playing: false,
      bpm: 96,
      step: 0,
      uiStep: -1,
      pattern: null,
      timer: null,
      nextTime: 0,
    };
    this._noiseBuf = null;
    this._crackle = null;
    this._freq = null;
  }

  /* ------------------------------------------------------------------ graph */

  ensureCtx() {
    try {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this._buildMain();
      this.applyAll();
      return this.ctx;
    } catch (err) {
      return null;
    }
  }

  _buildMain() {
    const ctx = this.ctx;
    const m = {};
    const gain = (v) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const biquad = (type, freq, q, g = 0) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = freq;
      if (q != null) b.Q.value = q;
      b.gain.value = g;
      return b;
    };

    m.input = gain(1);
    m.focusLow = biquad('lowshelf', 120, 0.7, 0);
    m.midBoost = biquad('peaking', 2400, 1.1, 0);
    m.midScoop = biquad('peaking', 900, 1.0, 0);
    m.focusHigh = biquad('highshelf', 7000, 0.7, 0);
    m.eq = EQ_BANDS.map((b, i) =>
      biquad(i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking', b.freq, 1.1, 0)
    );
    m.subBass = biquad('peaking', 80, 1.4, 0);
    m.tapeLP = biquad('lowpass', 18000, 0.7, 0);

    m.shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 1.35) * 0.92;
    }
    m.shaper.curve = curve;
    m.shaper.oversample = '2x';

    m.split = gain(1);
    m.dry = gain(1);

    m.conv = ctx.createConvolver();
    m.conv.buffer = this._makeIR(2.0, 2.4);
    m.wet = gain(0);

    m.delay = ctx.createDelay(1.0);
    m.delay.delayTime.value = 0.33;
    m.delayFb = gain(0.3);
    m.delayWet = gain(0);

    m.sum = gain(1);
    m.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    m.lfo = ctx.createOscillator();
    m.lfo.type = 'sine';
    m.lfo.frequency.value = 0.22;
    m.lfoGain = gain(0);

    m.master = gain(this.fx.volume);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;
    this.analyser.minDecibels = -88;
    this.analyser.maxDecibels = -12;

    // Series chain
    let node = m.input;
    for (const next of [
      m.focusLow, m.midBoost, m.midScoop, m.focusHigh,
      m.eq[0], m.eq[1], m.eq[2], m.eq[3], m.eq[4],
      m.subBass, m.tapeLP, m.shaper, m.split,
    ]) {
      node.connect(next);
      node = next;
    }

    // Parallel wet paths + dry mix
    m.split.connect(m.dry);
    m.dry.connect(m.sum);
    m.split.connect(m.conv);
    m.conv.connect(m.wet);
    m.wet.connect(m.sum);
    m.split.connect(m.delay);
    m.delay.connect(m.delayFb);
    m.delayFb.connect(m.delay);
    m.delay.connect(m.delayWet);
    m.delayWet.connect(m.sum);

    // Output
    if (m.panner) {
      m.sum.connect(m.panner);
      m.panner.connect(m.master);
      m.lfo.connect(m.lfoGain);
      m.lfoGain.connect(m.panner.pan);
      try {
        m.lfo.start();
      } catch (e) {}
    } else {
      m.sum.connect(m.master);
    }
    m.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.main = m;
    this.master = m.master;
  }

  _makeIR(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  noise() {
    if (this._noiseBuf) return this._noiseBuf;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  /* ----------------------------------------------------------- FX parameters */

  applyAll() {
    try {
      if (!this.main) return;
      this.applyFocus(this.fx.focus);
      this.applySpatial(this.fx.spatial);
      this.applyTape(this.fx.tape);
      this.applySpeed(this.fx.speed, false);
      this.applySubBass(this.fx.subBass);
      this.fx.eq.forEach((g, i) => this.applyEq(i, g));
      this.applyVolume(this.fx.volume);
    } catch (err) {}
  }

  applyFocus(mode) {
    this.fx.focus = mode;
    const m = this.main;
    if (!m) return;
    try {
      const now = this.ctx.currentTime;
      if (mode === 'vocal') {
        // Bandpass-style boost in the 1k–4k vocal presence range
        m.focusLow.gain.setTargetAtTime(-5, now, 0.05);
        m.midBoost.frequency.setTargetAtTime(2400, now, 0.05);
        m.midBoost.Q.setTargetAtTime(0.85, now, 0.05);
        m.midBoost.gain.setTargetAtTime(9, now, 0.05);
        m.midScoop.frequency.setTargetAtTime(150, now, 0.05);
        m.midScoop.gain.setTargetAtTime(-4, now, 0.05);
        m.focusHigh.gain.setTargetAtTime(2, now, 0.05);
      } else if (mode === 'beat') {
        // Low-end + hi-hat boost with mid scoop
        m.focusLow.gain.setTargetAtTime(8, now, 0.05);
        m.midBoost.gain.setTargetAtTime(0, now, 0.05);
        m.midScoop.frequency.setTargetAtTime(900, now, 0.05);
        m.midScoop.Q.setTargetAtTime(0.8, now, 0.05);
        m.midScoop.gain.setTargetAtTime(-8, now, 0.05);
        m.focusHigh.gain.setTargetAtTime(6, now, 0.05);
      } else {
        m.focusLow.gain.setTargetAtTime(0, now, 0.05);
        m.midBoost.gain.setTargetAtTime(0, now, 0.05);
        m.midScoop.gain.setTargetAtTime(0, now, 0.05);
        m.focusHigh.gain.setTargetAtTime(0, now, 0.05);
      }
    } catch (err) {}
  }

  applySpatial(on) {
    this.fx.spatial = !!on;
    const m = this.main;
    if (!m || !m.panner) return;
    try {
      const now = this.ctx.currentTime;
      m.lfoGain.gain.setTargetAtTime(on ? 0.92 : 0, now, 0.08);
      m.lfo.frequency.setTargetAtTime(on ? 0.22 : 0.05, now, 0.08);
      if (!on) m.panner.pan.setTargetAtTime(0, now, 0.08);
    } catch (err) {}
  }

  applyTape(on) {
    this.fx.tape = !!on;
    const m = this.main;
    if (!m) return;
    try {
      const now = this.ctx.currentTime;
      m.tapeLP.frequency.setTargetAtTime(on ? 4600 : 18000, now, 0.08);
      m.tapeLP.Q.setTargetAtTime(on ? 1.4 : 0.7, now, 0.08);
      this._setCrackle(on ? 0.075 : 0);
    } catch (err) {}
  }

  _setCrackle(level) {
    const ctx = this.ctx;
    if (!ctx || !this.main) return;
    try {
      if (!this._crackle) {
        const src = ctx.createBufferSource();
        const len = Math.floor(ctx.sampleRate * 3);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const r = Math.random();
          const pop = r > 0.9965 ? (Math.random() * 2 - 1) * 0.85 : 0;
          const hiss = (Math.random() * 2 - 1) * 0.055;
          d[i] = (pop + hiss) * (0.65 + 0.35 * Math.sin(i / 2400));
        }
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(g);
        g.connect(this.main.sum);
        src.start();
        this._crackle = { src, g };
      }
      this._crackle.g.gain.setTargetAtTime(level, ctx.currentTime, 0.12);
    } catch (err) {}
  }

  applySpeed(mode, notifyElement = true) {
    const conf = SPEED_MODES[mode] || SPEED_MODES.normal;
    this.fx.speed = conf.id;
    try {
      if (this.mainEl && notifyElement) {
        this.mainEl.playbackRate = conf.rate;
        if ('preservesPitch' in this.mainEl) this.mainEl.preservesPitch = false;
      }
      if (this.main) {
        const now = this.ctx.currentTime;
        this.main.wet.gain.setTargetAtTime(conf.wet, now, 0.1);
        this.main.delayWet.gain.setTargetAtTime(conf.delayWet, now, 0.1);
      }
    } catch (err) {}
  }

  applySubBass(db) {
    this.fx.subBass = clamp(db, 0, 15);
    try {
      if (this.main) this.main.subBass.gain.setTargetAtTime(this.fx.subBass, this.ctx.currentTime, 0.05);
    } catch (err) {}
  }

  applyEq(index, db) {
    const v = clamp(db, -12, 12);
    this.fx.eq[index] = v;
    try {
      if (this.main && this.main.eq[index]) {
        this.main.eq[index].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
      }
    } catch (err) {}
  }

  applyVolume(v) {
    this.fx.volume = clamp(v, 0, 1);
    try {
      if (this.main) this.main.master.gain.setTargetAtTime(this.fx.volume, this.ctx.currentTime, 0.05);
    } catch (err) {}
  }

  /* ------------------------------------------------------- media element wiring */

  attachMain(el) {
    if (!el) return null;
    const ctx = this.ensureCtx();
    if (!ctx || !this.main) return null;
    if (this.mainEl === el && this.mainSrc) return this.mainSrc;
    try {
      this.mainSrc = ctx.createMediaElementSource(el);
      this.mainSrc.connect(this.main.input);
      this.mainEl = el;
      this.applySpeed(this.fx.speed, true);
    } catch (err) {
      // Element may already be bound elsewhere — native playback still works.
      this.mainEl = el;
    }
    return this.mainSrc;
  }

  /**
   * Load a preview URL into the main player. Tries crossOrigin="anonymous" first
   * (required for live analyzer data); if the CDN refuses CORS we retry without it
   * so the audio NEVER mutes.
   */
  async loadMain(url) {
    const el = this.mainEl;
    if (!el || !url) return false;
    try {
      el.pause();
    } catch (e) {}

    const attempt = (cross) =>
      new Promise((resolve, reject) => {
        let done = false;
        const timer = setTimeout(() => finish(false), 9000);
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          el.removeEventListener('canplay', onReady);
          el.removeEventListener('loadedmetadata', onReady);
          el.removeEventListener('error', onErr);
          ok ? resolve(true) : reject(new Error('media load failed'));
        };
        const onReady = () => finish(true);
        const onErr = () => finish(false);
        el.addEventListener('canplay', onReady);
        el.addEventListener('loadedmetadata', onReady);
        el.addEventListener('error', onErr);
        try {
          if (cross) el.crossOrigin = 'anonymous';
          else {
            el.removeAttribute('crossorigin');
            el.crossOrigin = null;
          }
          el.src = url;
          try {
            el.load();
          } catch (e) {}
        } catch (err) {
          finish(false);
        }
      });

    try {
      await attempt(true);
      this.corsOk = true;
      return true;
    } catch (e1) {
      try {
        await attempt(false);
        this.corsOk = false;
        try {
          this.ctx && this.ctx.resume().catch(() => {});
        } catch (e) {}
        return true;
      } catch (e2) {
        return false;
      }
    }
  }

  attachDeck(id, el) {
    if (!el) return null;
    const ctx = this.ensureCtx();
    if (!ctx || !this.main) return null;
    if (this.decks[id]) return this.decks[id];
    try {
      const src = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = 0.7;
      src.connect(gain);
      gain.connect(this.main.input);
      this.decks[id] = { src, gain, el, volume: 0.7 };
      return this.decks[id];
    } catch (err) {
      this.decks[id] = { src: null, gain: null, el, volume: 0.7, broken: true };
      return this.decks[id];
    }
  }

  setDeckVolume(id, v) {
    const d = this.decks[id];
    if (!d) return;
    d.volume = clamp(v, 0, 1);
    this.applyCrossfader(this._xf ?? 0.5);
  }

  applyCrossfader(x) {
    this._xf = clamp(x, 0, 1);
    try {
      const a = Math.cos((this._xf * Math.PI) / 2);
      const b = Math.sin((this._xf * Math.PI) / 2);
      if (this.decks.A && this.decks.A.gain) {
        this.decks.A.gain.gain.setTargetAtTime(a * (this.decks.A.volume ?? 0.7) * 0.9, this.ctx.currentTime, 0.03);
      }
      if (this.decks.B && this.decks.B.gain) {
        this.decks.B.gain.gain.setTargetAtTime(b * (this.decks.B.volume ?? 0.7) * 0.9, this.ctx.currentTime, 0.03);
      }
    } catch (err) {}
  }

  async loadDeck(el, url) {
    if (!el || !url) return false;
    try {
      el.pause();
    } catch (e) {}
    const attempt = (cross) =>
      new Promise((resolve, reject) => {
        let done = false;
        const timer = setTimeout(() => finish(false), 9000);
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          el.removeEventListener('canplay', onReady);
          el.removeEventListener('loadedmetadata', onReady);
          el.removeEventListener('error', onErr);
          ok ? resolve(true) : reject(new Error('deck load failed'));
        };
        const onReady = () => finish(true);
        const onErr = () => finish(false);
        el.addEventListener('canplay', onReady);
        el.addEventListener('loadedmetadata', onReady);
        el.addEventListener('error', onErr);
        try {
          if (cross) el.crossOrigin = 'anonymous';
          else {
            el.removeAttribute('crossorigin');
            el.crossOrigin = null;
          }
          el.src = url;
          try {
            el.load();
          } catch (e) {}
        } catch (err) {
          finish(false);
        }
      });
    try {
      await attempt(true);
      return true;
    } catch (e1) {
      try {
        await attempt(false);
        return true;
      } catch (e2) {
        return false;
      }
    }
  }

  /* ------------------------------------------------------------- analysis */

  getSpectrum(bars = 64, t = 0) {
    const out = new Float32Array(bars);
    let hasData = false;
    try {
      const a = this.analyser;
      if (a) {
        if (!this._freq || this._freq.length !== a.frequencyBinCount) {
          this._freq = new Uint8Array(a.frequencyBinCount);
        }
        a.getByteFrequencyData(this._freq);
        const n = this._freq.length;
        const usable = Math.max(bars, Math.floor(n * 0.8));
        for (let i = 0; i < bars; i++) {
          const start = Math.floor((i / bars) * usable);
          const end = Math.max(start + 1, Math.floor(((i + 1) / bars) * usable));
          let sum = 0;
          let cnt = 0;
          for (let j = start; j < end && j < n; j++) {
            sum += this._freq[j];
            cnt++;
          }
          const v = cnt ? sum / cnt / 255 : 0;
          out[i] = v;
          if (v > 0.004) hasData = true;
        }
      }
    } catch (err) {}
    if (!hasData) {
      // Silent / CORS-blocked / idle analyser → animated synthetic spectrum so the
      // visuals never look frozen.
      for (let i = 0; i < bars; i++) {
        const x = i / bars;
        const env = Math.sin(Math.PI * x) * 0.55;
        out[i] = Math.max(0, env * (0.4 + 0.35 * Math.sin(t * 2.2 + i * 0.35)) + 0.05 * Math.sin(t * 3.1 + i * 0.9));
      }
    }
    return out;
  }

  /* ----------------------------------------------------------- Beat Lab */

  setPattern(pattern) {
    this.seq.pattern = pattern;
  }

  setBpm(bpm) {
    this.seq.bpm = clamp(Number(bpm) || 96, 70, 170);
  }

  startSeq() {
    if (this.seq.playing) return true;
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    try {
      this.seq.playing = true;
      this.seq.step = 0;
      this.seq.uiStep = 0;
      this.seq.nextTime = ctx.currentTime + 0.08;
      clearInterval(this.seq.timer);
      this.seq.timer = setInterval(() => this._schedTick(), 25);
      return true;
    } catch (err) {
      this.seq.playing = false;
      return false;
    }
  }

  stopSeq() {
    this.seq.playing = false;
    this.seq.uiStep = -1;
    try {
      clearInterval(this.seq.timer);
    } catch (e) {}
    this.seq.timer = null;
  }

  _schedTick() {
    try {
      const ctx = this.ctx;
      if (!ctx || !this.seq.playing) return;
      const stepDur = 60 / this.seq.bpm / 4;
      while (this.seq.nextTime < ctx.currentTime + 0.12) {
        this._playStep(this.seq.step, Math.max(this.seq.nextTime, ctx.currentTime));
        this.seq.step = (this.seq.step + 1) % 16;
        this.seq.nextTime += stepDur;
      }
    } catch (err) {}
  }

  _playStep(step, when) {
    try {
      this.seq.uiStep = step;
      const pat = this.seq.pattern;
      if (!pat) return;
      for (const v of VOICES) {
        const row = pat[v.id];
        if (row && row[step]) this.triggerVoice(v.id, when);
      }
    } catch (err) {}
  }

  triggerVoice(id, when) {
    try {
      const ctx = this.ctx;
      if (!ctx) return;
      const t = when ?? ctx.currentTime;
      const out = this.main ? this.main.input : ctx.destination;
      const noise = this.noise();

      if (id === 'sub') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(78, t);
        o.frequency.exponentialRampToValueAtTime(36, t + 0.24);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.95, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.6);
      } else if (id === 'snare') {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1900;
        bp.Q.value = 0.9;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        s.connect(bp);
        bp.connect(g);
        g.connect(out);
        s.start(t, Math.random());
        s.stop(t + 0.25);

        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(210, t);
        o.frequency.exponentialRampToValueAtTime(140, t + 0.1);
        og.gain.setValueAtTime(0.35, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        o.connect(og);
        og.connect(out);
        o.start(t);
        o.stop(t + 0.16);
      } else if (id === 'hat' || id === 'ohat') {
        const open = id === 'ohat';
        const s = ctx.createBufferSource();
        s.buffer = noise;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = open ? 6800 : 8200;
        const g = ctx.createGain();
        const dec = open ? 0.32 : 0.06;
        g.gain.setValueAtTime(open ? 0.24 : 0.2, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        s.connect(hp);
        hp.connect(g);
        g.connect(out);
        s.start(t, Math.random());
        s.stop(t + dec + 0.02);
      } else if (id === 'clap') {
        for (let k = 0; k < 4; k++) {
          const st = t + k * 0.011;
          const s = ctx.createBufferSource();
          s.buffer = noise;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1250;
          bp.Q.value = 1.1;
          const g = ctx.createGain();
          g.gain.setValueAtTime(k === 3 ? 0.4 : 0.22, st);
          g.gain.exponentialRampToValueAtTime(0.0001, st + (k === 3 ? 0.16 : 0.05));
          s.connect(bp);
          bp.connect(g);
          g.connect(out);
          s.start(st, Math.random());
          s.stop(st + 0.2);
        }
      }
    } catch (err) {}
  }

  /* ------------------------------------------------------------ SFX pads */

  triggerSfx(id) {
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const t = ctx.currentTime + 0.01;
      const out = this.main ? this.main.input : ctx.destination;
      const noise = this.noise();
      const env = (g, peak, attack, decay, start = t) => {
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
      };

      if (id === 'subdrop') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(190, t);
        o.frequency.exponentialRampToValueAtTime(26, t + 1.15);
        env(g, 0.9, 0.03, 1.2);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 1.35);
      } else if (id === 'rewind') {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        s.playbackRate.setValueAtTime(0.2, t);
        s.playbackRate.exponentialRampToValueAtTime(2.6, t + 0.55);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600, t);
        bp.frequency.exponentialRampToValueAtTime(420, t + 0.55);
        bp.Q.value = 3.5;
        const g = ctx.createGain();
        env(g, 0.55, 0.06, 0.5);
        s.connect(bp);
        bp.connect(g);
        g.connect(out);
        s.start(t);
        s.stop(t + 0.66);
      } else if (id === 'laser') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(2400, t);
        o.frequency.exponentialRampToValueAtTime(180, t + 0.28);
        env(g, 0.35, 0.005, 0.3);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.34);
      } else if (id === 'riser') {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 2.2;
        bp.frequency.setValueAtTime(260, t);
        bp.frequency.exponentialRampToValueAtTime(9000, t + 1.4);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 1.35);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
        s.connect(bp);
        bp.connect(g);
        g.connect(out);
        s.start(t);
        s.stop(t + 1.6);
      } else if (id === 'stab') {
        const freqs = [220, 261.6, 329.6, 440];
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, t);
        lp.frequency.exponentialRampToValueAtTime(700, t + 0.35);
        const g = ctx.createGain();
        env(g, 0.3, 0.008, 0.42);
        lp.connect(g);
        g.connect(out);
        freqs.forEach((f) => {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = (Math.random() - 0.5) * 14;
          o.connect(lp);
          o.start(t);
          o.stop(t + 0.5);
        });
      } else if (id === 'rim') {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3100;
        bp.Q.value = 2.4;
        const g = ctx.createGain();
        env(g, 0.45, 0.002, 0.07);
        s.connect(bp);
        bp.connect(g);
        g.connect(out);
        s.start(t, Math.random());
        s.stop(t + 0.1);
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = 'square';
        o.frequency.value = 880;
        env(og, 0.2, 0.002, 0.05);
        o.connect(og);
        og.connect(out);
        o.start(t);
        o.stop(t + 0.07);
      } else if (id === 'slide') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(130, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.75);
        env(g, 0.8, 0.02, 0.8);
        o.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 0.9);
      } else if (id === 'airhorn') {
        const g = ctx.createGain();
        env(g, 0.3, 0.02, 1.0);
        g.connect(out);
        [0, 12, -12].forEach((detune) => {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(440, t);
          o.frequency.linearRampToValueAtTime(520, t + 0.18);
          o.frequency.setValueAtTime(520, t + 0.18);
          o.frequency.linearRampToValueAtTime(430, t + 0.55);
          o.frequency.linearRampToValueAtTime(500, t + 0.7);
          o.frequency.linearRampToValueAtTime(400, t + 1.0);
          o.detune.value = detune;
          o.connect(g);
          o.start(t);
          o.stop(t + 1.1);
        });
      }
    } catch (err) {}
  }
}

export const engine = new AudioEngine();
export default engine;
