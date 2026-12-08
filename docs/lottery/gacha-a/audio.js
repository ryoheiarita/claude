// 効果音は WebAudio で合成（音源ファイル不要・オフラインで鳴る）
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  }

  env(node, t, peak, attack, decay) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  noise(t, { type = 'bandpass', freq = 2000, q = 1, peak = 0.5, attack = 0.002, decay = 0.05 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + decay + 0.05);
  }

  tone(t, { freq, to, type = 'sine', peak = 0.3, attack = 0.005, decay = 0.3 }) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ハンドルのラチェット音（1 回転で count 回）
  ratchet(duration, count = 8) {
    if (!this.ctx) return;
    const t0 = this.now();
    for (let i = 0; i < count; i++) {
      const p = i / count;
      const t = t0 + duration * (0.5 - 0.5 * Math.cos(Math.PI * p)); // 回転の加減速に合わせる
      this.noise(t, { freq: 2600 + Math.random() * 600, q: 3, peak: 0.35, decay: 0.035 });
      this.tone(t, { freq: 900, type: 'square', peak: 0.04, decay: 0.02 });
    }
  }

  drop() {
    if (!this.ctx) return;
    const t = this.now();
    this.tone(t, { freq: 160, to: 70, peak: 0.5, decay: 0.18 });
    this.noise(t, { type: 'lowpass', freq: 900, peak: 0.4, decay: 0.08 });
    this.noise(t + 0.12, { type: 'lowpass', freq: 700, peak: 0.15, decay: 0.05 });
  }

  roll(duration) {
    if (!this.ctx) return;
    const t0 = this.now();
    const n = Math.floor(duration / 0.06);
    for (let i = 0; i < n; i++) {
      this.noise(t0 + i * 0.06, { type: 'lowpass', freq: 500, peak: 0.12 * (1 - i / n) + 0.01, decay: 0.05 });
    }
  }

  rattle(duration) {
    if (!this.ctx) return;
    const t0 = this.now();
    const n = Math.floor(duration / 0.07);
    for (let i = 0; i < n; i++) {
      this.noise(t0 + i * 0.07 + Math.random() * 0.02, { freq: 3200, q: 4, peak: 0.12, decay: 0.03 });
    }
  }

  pop(rank) {
    if (!this.ctx) return;
    const t = this.now();
    this.noise(t, { type: 'highpass', freq: 1500, peak: 0.6, decay: 0.12 });
    this.tone(t, { freq: 500, to: 1400, peak: 0.25, decay: 0.12 });
    // 当選のきらめき
    const base = rank === 'A' ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568] : rank === 'B' ? [587.33, 739.99, 880, 1174.7] : [659.25, 830.61, 987.77, 1318.5];
    base.forEach((f, i) => {
      this.tone(t + 0.08 + i * 0.07, { freq: f, type: 'triangle', peak: 0.16, decay: 0.9 });
      this.tone(t + 0.08 + i * 0.07, { freq: f * 2, type: 'sine', peak: 0.05, decay: 0.6 });
    });
    if (rank === 'A') {
      [261.63, 329.63, 392, 523.25].forEach((f) => {
        this.tone(t + 0.5, { freq: f, type: 'sawtooth', peak: 0.06, attack: 0.05, decay: 1.8 });
      });
      this.noise(t + 0.5, { type: 'highpass', freq: 6000, peak: 0.12, attack: 0.05, decay: 1.5 });
    }
  }

  whoosh() {
    if (!this.ctx) return;
    const t = this.now();
    this.noise(t, { type: 'bandpass', freq: 600, q: 0.7, peak: 0.12, attack: 0.25, decay: 0.5 });
  }
}
