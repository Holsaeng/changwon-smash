// All sounds are synthesized locally, including spatialized & delayed impacts.
class AudioFX {
  constructor() {
    this.enabled = true;
    this.voices = new Set();
    this.nextCrack = 0;
    this.camera = null;
    this.heavy = null;
    this.amb = null;
    this.lastLoud = -10;
    this.bgmOn = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmGain = null;
  }
  unlock() {
    if (!this.enabled || typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = (this.ctx = new AC());
        const out = (this.out = ctx.createGain());
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 9;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.22;
        out.gain.value = 0.52;
        out.connect(comp).connect(ctx.destination);
        // Soft-saturation bus for punchy heavy impacts.
        if (typeof ctx.createWaveShaper === 'function') {
          const shaper = ctx.createWaveShaper();
          const curve = new Float32Array(256);
          for (let i = 0; i < 256; i++) {
            const x = (i * 2) / 255 - 1;
            curve[i] = Math.tanh(x * 1.85);
          }
          shaper.curve = curve;
          shaper.oversample = '2x';
          const hg = ctx.createGain();
          hg.gain.value = 0.86;
          shaper.connect(hg).connect(out);
          this.heavy = shaper;
        }
        this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.5), ctx.sampleRate);
        const a = this.noise.getChannelData(0);
        for (let i = 0; i < a.length; i++) a[i] = rand(-1, 1);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) {
      this.enabled = false;
      this.ctx = null;
    }
  }
  set(enabled) {
    this.enabled = !!enabled;
    if (!enabled) {
      this.stop();
      if (this.amb && this.ctx) {
        const t = this.ctx.currentTime;
        this.amb.master.gain.cancelScheduledValues(t);
        this.amb.master.gain.setValueAtTime(0, t);
      }
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
    }
    if (this.ctx) this.out.gain.setTargetAtTime(enabled ? 0.52 : 0, this.ctx.currentTime, 0.012);
  }
  bgmNote(type, freq, gain, dur, delay = 0) {
    if (!this.ctx || !this.bgmGain || !this.enabled || !this.bgmOn) return;
    try {
      const ctx = this.ctx,
        t = ctx.currentTime + delay;
      const osc = ctx.createOscillator(),
        amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.014);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(amp).connect(this.bgmGain);
      osc.onended = () => {
        try {
          osc.disconnect();
          amp.disconnect();
        } catch (e) {}
      };
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) {}
  }
  bgmTick() {
    if (!this.bgmOn || !this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    if (!this.bgmGain) {
      try {
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.09;
        this.bgmGain.connect(this.out);
      } catch (e) {
        return;
      }
    }
    const now = this.ctx.currentTime;
    const ducked = now - this.lastLoud < 0.9;
    this.bgmGain.gain.setTargetAtTime(ducked ? 0.026 : 0.09, now, ducked ? 0.06 : 0.35);
    // Warm 4-bar C-major pentatonic arcade/lo-fi groove (32 eighth-note steps)
    const step = this.bgmStep++ % 32;
    const bar = (step >> 3) & 3,
      beat = step & 7;
    const bass = [174.61, 196.0, 164.81, 220.0][bar] * 0.5; // F2, G2, E2, A2
    if (beat === 0 || beat === 3 || beat === 6) this.bgmNote('triangle', bass, 0.55, 0.26);
    const chords = [
      [261.63, 329.63, 440.0], // C4 E4 A4
      [293.66, 392.0, 493.88], // D4 G4 B4
      [261.63, 329.63, 392.0], // C4 E4 G4
      [220.0, 329.63, 392.0], // A3 E4 G4
    ][bar];
    if (beat === 0) {
      for (const f of chords) this.bgmNote('sine', f, 0.16, 0.72);
    }
    const mel = [
      523.25, 0, 587.33, 659.25, 0, 783.99, 659.25, 0, 587.33, 0, 659.25, 783.99, 880.0, 0, 783.99, 0,
      659.25, 0, 587.33, 523.25, 0, 659.25, 587.33, 0, 523.25, 587.33, 659.25, 0, 440.0, 0, 523.25, 0,
    ][step];
    if (mel) this.bgmNote('triangle', mel, 0.22, 0.22);
  }
  setBgm(on) {
    this.bgmOn = !!on;
    if (typeof window === 'undefined' || typeof setInterval === 'undefined') return;
    if (this.bgmOn) {
      if (this.enabled) this.unlock();
      if (!this.bgmTimer) {
        this.bgmStep = 0;
        this.bgmTimer = setInterval(() => this.bgmTick(), 240);
      }
      if (this.bgmGain && this.ctx && this.enabled) {
        this.bgmGain.gain.setTargetAtTime(0.09, this.ctx.currentTime, 0.08);
      }
    } else {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
    }
  }
  disposeBgm() {
    this.bgmOn = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmGain) {
      try {
        this.bgmGain.disconnect();
      } catch (e) {}
      this.bgmGain = null;
    }
  }
  initAmbient() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.amb) return;
    try {
      const ctx = this.ctx,
        sr = ctx.sampleRate,
        len = Math.ceil(sr * 3);
      const buf = ctx.createBuffer(1, len, sr),
        d = buf.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = rand(-1, 1);
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
      }
      const fade = Math.min(Math.floor(sr * 0.1), Math.floor(len * 0.1));
      for (let i = 0; i < fade; i++) {
        const u = i / fade;
        d[i] = d[i] * u + d[len - fade + i] * (1 - u);
      }
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(this.out);
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = buf;
      breezeSrc.loop = true;
      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 340;
      breezeFilter.Q.value = 1.55;
      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0;
      breezeSrc.connect(breezeFilter).connect(breezeGain).connect(master);
      breezeSrc.start();
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = buf;
      waterSrc.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'lowpass';
      waterFilter.frequency.value = 190;
      waterFilter.Q.value = 0.7;
      const waterGain = ctx.createGain();
      waterGain.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.18;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 55;
      lfo.connect(lfoDepth).connect(waterFilter.frequency);
      lfo.start();
      waterSrc.connect(waterFilter).connect(waterGain).connect(master);
      waterSrc.start(0, 1.25);
      this.amb = {
        master,
        breezeSrc,
        breezeFilter,
        breezeGain,
        waterSrc,
        waterFilter,
        waterGain,
        lfo,
        lfoDepth,
      };
    } catch (e) {
      this.amb = null;
    }
  }
  updateAmbient(camDist, nearWater, isNight, loud) {
    if (!this.ctx || !this.enabled) {
      if (this.amb && this.ctx) this.amb.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      return;
    }
    if (this.ctx.state !== 'running') return;
    if (!this.amb) this.initAmbient();
    if (!this.amb) return;
    const now = this.ctx.currentTime;
    const dist = Number.isFinite(camDist) ? camDist : 600;
    const high = sat((dist - 700) / 1350);
    const breezeG = (0.005 + high * 0.052) * (isNight ? 0.76 : 1);
    const breezeF = 285 + high * 175;
    const waterG = nearWater ? (isNight ? 0.042 : 0.054) : 0;
    const ducked = !!loud || now - this.lastLoud < 0.85;
    const masterG = ducked ? 0.14 : 1;
    this.amb.breezeFilter.frequency.setTargetAtTime(breezeF, now, 0.35);
    this.amb.breezeGain.gain.setTargetAtTime(breezeG, now, 0.4);
    this.amb.waterGain.gain.setTargetAtTime(waterG, now, 0.55);
    this.amb.master.gain.setTargetAtTime(masterG, now, ducked ? 0.08 : 0.55);
  }
  disposeAmbient() {
    if (!this.amb) return;
    const a = this.amb;
    this.amb = null;
    for (const n of [a.breezeSrc, a.waterSrc, a.lfo]) {
      try {
        n.stop();
      } catch (e) {}
    }
    for (const n of [
      a.breezeSrc,
      a.breezeFilter,
      a.breezeGain,
      a.waterSrc,
      a.waterFilter,
      a.waterGain,
      a.lfo,
      a.lfoDepth,
      a.master,
    ]) {
      try {
        n.disconnect();
      } catch (e) {}
    }
  }
  stop() {
    for (const v of this.voices) {
      try {
        v.stop();
      } catch (e) {}
    }
    this.voices.clear();
    this.nextCrack = 0;
  }
  spatial(x, y, z) {
    const cam = this.camera;
    if (!cam || !cam.matrixWorld || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    _proj.set(x, Number.isFinite(y) ? y : 0, z);
    const dist = _camPos.setFromMatrixPosition(cam.matrixWorld).distanceTo(_proj);
    _proj.project(cam);
    const pan = Math.max(-0.85, Math.min(0.85, _proj.z > 1 ? -_proj.x : _proj.x));
    const distGain = Math.max(0.24, Math.min(1.06, 1.16 / (1 + dist / 950)));
    const distFreq = Math.max(1200, Math.min(18000, 18000 / (1 + dist / 480)));
    return { pan, distGain, distFreq };
  }
  // Envelope with a short attack and an exponential tail. Bounded polyphony.
  note(type, f0, f1, gain, duration, delay = 0, attack = 0.005, q = 0.8, opts = null) {
    if (!this.ctx || !this.enabled || this.voices.size > 72) return;
    const ctx = this.ctx,
      dur = Math.max(0.025, duration),
      att = Math.min(attack, dur * 0.85);
    const t = ctx.currentTime + Math.max(0, delay),
      amp = ctx.createGain();
    const noisy = type === 'lowpass' || type === 'bandpass';
    const v = noisy ? ctx.createBufferSource() : ctx.createOscillator();
    let f,
      filter = null,
      panner = null;
    let startF = Math.max(20, f0),
      endF = Math.max(20, f1);
    if (noisy && opts && opts.distFreq) {
      startF = Math.min(startF, opts.distFreq);
      endF = Math.min(endF, opts.distFreq);
    }
    if (noisy) {
      v.buffer = this.noise;
      filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      f = filter.frequency;
      v.connect(filter).connect(amp);
    } else {
      v.type = type;
      f = v.frequency;
      v.connect(amp);
    }
    const gFinal = Math.max(0.0002, gain * (opts && opts.distGain ? opts.distGain : 1));
    f.setValueAtTime(startF, t);
    f.exponentialRampToValueAtTime(endF, t + dur);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(gFinal, t + att);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const dest = opts && opts.heavy && this.heavy ? this.heavy : this.out;
    if (opts && Math.abs(opts.pan || 0) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(opts.pan, t);
      amp.connect(panner).connect(dest);
    } else {
      amp.connect(dest);
    }
    this.voices.add(v);
    v.onended = () => {
      this.voices.delete(v);
      try {
        amp.disconnect();
        v.disconnect();
        if (filter) filter.disconnect();
        if (panner) panner.disconnect();
      } catch (e) {}
    };
    if (noisy) v.start(t, rand(0, Math.max(0.01, 2.44 - dur)));
    else v.start(t);
    v.stop(t + dur + 0.02);
  }
  play(kind, x, y, z, meta) {
    if (!this.enabled || !this.ctx) return;
    if (kind === 'crack' && this.ctx.currentTime <= this.nextCrack) return;
    if (kind !== 'restore' && kind !== 'crack') this.lastLoud = this.ctx.currentTime;
    const p = rand(0.91, 1.1),
      sp = this.spatial(x, y, z);
    const heavy = sp
      ? { pan: sp.pan, distGain: sp.distGain, distFreq: sp.distFreq, heavy: true }
      : { heavy: true };
    if (kind === 'smash') {
      this.note('triangle', 196 * p, 41, 0.64, 0.29, 0, 0.005, 0.8, heavy);
      this.note('lowpass', 4800, 200, 0.7, 0.29, 0, 0.005, 0.8, heavy);
      this.note('bandpass', 990 * p, 120, 0.39, 0.36, 0.035, 0.005, 0.8, sp);
      this.note('sine', 76 * p, 36, 0.47, 0.47, 0.012, 0.005, 0.8, heavy);
    } else if (kind === 'meteor') {
      this.note('bandpass', 420, 4100, 0.58, 0.74, 0, 0.444, 1.7, sp);
      this.note('sine', 425, 80, 0.21, 0.62, 0.04, 0.364, 0.8, sp);
    } else if (kind === 'impact') {
      this.note('lowpass', 7200, 120, 0.94, 0.82, 0, 0.005, 0.8, heavy);
      this.note('triangle', 190, 33, 0.53, 0.62, 0, 0.005, 0.8, heavy);
      this.note('sine', 91, 30, 0.77, 0.99, 0.04, 0.036, 0.8, heavy);
      this.note('lowpass', 460, 70, 0.85, 1.39, 0.09, 0.14, 0.8, heavy);
      this.note('bandpass', 1300, 180, 0.47, 0.99, 0.13, 0.03, 0.8, sp);
    } else if (kind === 'vortex') {
      this.note('lowpass', 760, 139, 0.72, 2.32, 0, 0.74, 0.8, sp);
      this.note('triangle', 64, 178, 0.17, 1.56, 0, 0.75, 0.8, sp);
      for (let i = 0; i < 4; i++)
        this.note('bandpass', 220 + 140 * i, 1400 + 500 * i, 0.31, 0.83, 0.29 * i, 0.29, 2.25, sp);
    } else if (kind === 'quake') {
      this.note('lowpass', 280, 52, 0.92, 1.95, 0, 0.12, 1.2, heavy);
      this.note('sine', 64 * p, 24, 0.82, 1.65, 0.02, 0.08, 0.8, heavy);
      this.note('triangle', 92 * p, 28, 0.55, 1.35, 0.06, 0.06, 0.8, heavy);
      for (let i = 0; i < 5; i++)
        this.note('bandpass', rand(480, 1450), rand(90, 260), 0.36, 0.42, 0.18 * i + 0.04, 0.02, 1.6, sp);
    } else if (kind === 'bolt') {
      this.note('triangle', 210 * p, 1600, 0.2, 0.15, 0, 0.103, 0.8, sp);
      this.note('bandpass', 640, 5300, 0.36, 0.15, 0, 0.102, 2.2, sp);
    } else if (kind === 'thunder') {
      this.note('bandpass', 6800, 310, 0.85, 0.28, 0, 0.002, 1.2, sp);
      this.note('triangle', 224 * p, 37, 0.65, 0.46, 0, 0.004, 0.8, heavy);
      this.note('lowpass', 1300, 52, 0.76, 1.08, 0.018, 0.027, 1.25, heavy);
      this.note('lowpass', 310, 74, 0.36, 0.84, 0.21, 0.13, 0.9, heavy);
    } else if (kind === 'arc') {
      this.note('bandpass', 3600, 820, 0.3, 0.115, 0, 0.002, 2.7, sp);
      this.note('triangle', meta.pitch, meta.pitch * 0.52, 0.19, 0.14, 0, 0.002, 0.8, sp);
    } else if (kind === 'bolt_end') {
      this.note('bandpass', 3800, 165, 0.68, 0.36, 0, 0.002, 1.5, sp);
      this.note('triangle', 196 * p, 42, 0.64, 0.5, 0, 0.004, 0.8, heavy);
      this.note('sine', 96, 31, 0.65, 0.86, 0.01, 0.019, 0.8, heavy);
      this.note('lowpass', 770, 78, 0.68, 1.26, 0.047, 0.092, 1, heavy);
    } else if (kind === 'laser') {
      this.note('sawtooth', 1280 * p, 290, 0.36, 1.18, 0, 0.02, 0.8, sp);
      this.note('sine', 2400 * p, 620, 0.26, 1.05, 0.01, 0.015, 0.8, sp);
      this.note('bandpass', 3800, 820, 0.58, 1.15, 0.03, 0.03, 2.4, sp);
      this.note('triangle', 155, 44, 0.52, 0.45, 0, 0.01, 0.8, heavy);
    } else if (kind === 'singularity') {
      this.note('sine', 48, 185, 0.44, 2.05, 0, 0.65, 0.8, sp);
      this.note('triangle', 118, 390, 0.24, 2.05, 0.08, 0.75, 0.8, sp);
      this.note('bandpass', 180, 1900, 0.48, 2.05, 0, 0.8, 2.8, sp);
    } else if (kind === 'singularity_boom') {
      this.note('sine', 120, 22, 0.96, 1.35, 0, 0.012, 0.8, heavy);
      this.note('lowpass', 6800, 80, 0.98, 1.25, 0, 0.008, 0.8, heavy);
      this.note('triangle', 260, 34, 0.62, 0.85, 0.02, 0.01, 0.8, heavy);
      this.note('bandpass', 2400, 220, 0.54, 1.05, 0.05, 0.02, 1.8, sp);
    } else if (kind === 'splash') {
      this.note('lowpass', 3400, 280, 0.56, 0.58, 0, 0.018, 0.9, sp);
      this.note('bandpass', 1600 * p, 420, 0.44, 0.42, 0.02, 0.012, 1.9, sp);
      this.note('sine', 320 * p, 92, 0.22, 0.19, 0, 0.008, 0.8, sp);
    } else if (kind === 'steel') {
      this.note('triangle', 142 * p, 44 * p, 0.78, 0.92, 0, 0.004, 0.8, heavy);
      this.note('sawtooth', 268 * p, 72 * p, 0.34, 1.38, 0.04, 0.03, 0.8, heavy);
      this.note('sine', 418 * p, 295 * p, 0.24, 1.15, 0.01, 0.005, 0.8, sp);
      this.note('sine', 692 * p, 510 * p, 0.16, 0.88, 0.02, 0.004, 0.8, sp);
      this.note('triangle', 1620 * p, 520 * p, 0.22, 0.24, 0.015, 0.003, 0.8, sp);
      this.note('bandpass', 2200 * p, 320, 0.62, 1.12, 0.05, 0.015, 2.2, heavy);
      this.note('lowpass', 3800, 110, 0.82, 1.45, 0.08, 0.02, 0.9, heavy);
    } else if (kind === 'chain') {
      this.note('lowpass', 5200, 140, 0.72, 0.58, 0, 0.006, 0.8, heavy);
      this.note('sine', 95 * p, 32, 0.62, 0.66, 0.01, 0.012, 0.8, heavy);
      this.note('bandpass', 1700 * p, 240, 0.35, 0.48, 0.04, 0.01, 1.4, sp);
    } else if (kind === 'kaiju') {
      this.note('sawtooth', 138 * p, 54, 0.42, 1.15, 0, 0.06, 0.8, heavy);
      this.note('bandpass', 760 * p, 180, 0.68, 1.1, 0.04, 0.08, 2.1, heavy);
      this.note('sine', 74 * p, 28, 0.75, 1.2, 0, 0.05, 0.8, heavy);
    } else if (kind === 'kaiju_step') {
      this.note('sine', 78 * p, 24, 0.78, 0.42, 0, 0.008, 0.8, heavy);
      this.note('lowpass', 920, 95, 0.66, 0.36, 0, 0.006, 0.9, heavy);
      this.note('triangle', 124 * p, 34, 0.45, 0.32, 0.01, 0.005, 0.8, heavy);
    } else if (kind === 'kaiju_breath') {
      this.note('sawtooth', 340 * p, 145, 0.38, 0.92, 0, 0.04, 0.8, heavy);
      this.note('bandpass', 2800 * p, 580, 0.62, 0.95, 0.02, 0.04, 2.4, sp);
      this.note('sine', 1480 * p, 520, 0.26, 0.88, 0.02, 0.03, 0.8, sp);
      this.note('sine', 92, 32, 0.64, 0.82, 0, 0.02, 0.8, heavy);
    } else if (kind === 'ufo') {
      this.note('sine', 320 * p, 740 * p, 0.28, 0.65, 0, 0.04, 0.8, sp);
      this.note('triangle', 690 * p, 310 * p, 0.22, 0.62, 0.06, 0.04, 0.8, sp);
      this.note('sine', 1180 * p, 1560 * p, 0.14, 0.42, 0.12, 0.03, 0.8, sp);
    } else if (kind === 'ufo_pulse') {
      this.note('sine', 480 * p, 860 * p, 0.22, 0.34, 0, 0.02, 0.8, sp);
      this.note('bandpass', 1900 * p, 580, 0.32, 0.36, 0.01, 0.02, 2.2, sp);
      this.note('triangle', 180 * p, 88, 0.26, 0.28, 0, 0.01, 0.8, sp);
    } else if (kind === 'firework') {
      this.note('sine', 185 * p, 62, 0.36, 0.24, 0, 0.004, 0.8, sp);
      this.note('bandpass', 2600 * p, 460, 0.44, 0.32, 0, 0.004, 1.3, sp);
      for (let i = 0; i < 4; i++)
        this.note(
          'bandpass',
          rand(4200, 7200),
          rand(1600, 2900),
          0.14,
          0.11,
          0.06 + i * 0.055 + rand(0, 0.03),
          0.003,
          2.2,
          sp,
        );
    } else if (kind === 'restore') {
      // The scan can miss. Reserve the resolving chime for repairSuccess().
      this.note('bandpass', 390, 2100, 0.16, 0.28, 0, 0.065, 1.8, sp);
    } else if (kind === 'crack') {
      this.nextCrack = this.ctx.currentTime + rand(0.055, 0.118);
      const vol = meta && meta.vol ? meta.vol : 1;
      const combo = meta && meta.combo ? meta.combo : 1;
      const pitchScale = Math.max(0.68, Math.min(1.25, 1.12 - Math.log10(Math.max(1, vol)) * 0.12));
      const comboShift = Math.pow(2, Math.min(Math.max(0, combo - 1), 14) / 24);
      [0, 0.037, 0.064, 0.136].forEach((t, i) => {
        this.note(
          'bandpass',
          rand(1500, 4900) * pitchScale,
          rand(200, 900) * pitchScale,
          (0.16 - i * 0.023) * Math.min(1.25, 0.85 + vol * 0.004),
          rand(0.06, 0.21),
          t + 0.045,
          0.005,
          0.8,
          sp,
        );
      });
      this.note(
        'triangle',
        rand(540, 910) * pitchScale * comboShift,
        135 * pitchScale,
        0.052,
        0.072,
        0.086,
        0.005,
        0.8,
        sp,
      );
      if (vol > 14)
        this.note('sine', Math.max(40, 96 * pitchScale), 32, 0.26, 0.24, 0.02, 0.008, 0.8, heavy);
      if (combo >= 3)
        this.note('sine', 440 * comboShift, 660 * comboShift, 0.045, 0.13, 0.01, 0.004, 0.8, sp);
    }
  }
}
