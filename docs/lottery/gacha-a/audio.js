// 効果音は WebAudio で合成（音源ファイル不要・オフラインで鳴る）
// 3D の物質感に合わせて、低めの帯域・短い残響で「金属・プラスチックの実物の音」に寄せる
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI ノート番号 → Hz

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.clock = null; // 動画書き出し時は演出の時計に合わせる
  }

  unlock() {
    if (this.offline) return;
    if (!this.ctx) this.setup(new AudioContext());
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // 動画用: seconds 秒分をオフラインで録る。clock は演出側の経過秒を返す関数
  useOffline(seconds, clock) {
    this.offline = true;
    this.clock = clock;
    this.setup(new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000));
  }

  render() {
    return this.ctx.startRendering();
  }

  setup(ctx) {
    this.ctx = ctx;
    // 出口: なだらかに高域を落とす → コンプで粒をそろえる
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 9000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master.connect(tone).connect(comp).connect(ctx.destination);
    // 残響（小さめの部屋）
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(1.6, 3.2);
    this.send = ctx.createGain();
    this.send.gain.value = 0.35;
    this.send.connect(this.verb).connect(this.master);
    const len = ctx.sampleRate * 4;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  impulse(seconds, decay) {
    const sr = this.ctx.sampleRate, n = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        lp += 0.35 * ((Math.random() * 2 - 1) - lp); // 高域を少し丸める
        d[i] = lp * Math.pow(1 - i / n, decay);
      }
    }
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }

  now() {
    if (!this.ctx) return 0;
    return this.clock ? this.clock() : this.ctx.currentTime;
  }

  out(node, wet = 0) {
    node.connect(this.master);
    if (wet > 0) {
      const g = this.ctx.createGain();
      g.gain.value = wet;
      node.connect(g).connect(this.send);
    }
  }

  env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  noise(t, { type = 'bandpass', freq = 1000, to, q = 1, peak = 0.3, attack = 0.002, decay = 0.05, wet = 0 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    src.connect(f).connect(g);
    this.out(g, wet);
    src.start(t, Math.random() * Math.max(0, 3.9 - attack - decay)); // 素材の途中で切れないように
    src.stop(t + attack + decay + 0.05);
  }

  tone(t, { freq, to, type = 'sine', peak = 0.2, attack = 0.003, decay = 0.2, wet = 0, cutoff }) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    if (cutoff) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      o.connect(f).connect(g);
    } else {
      o.connect(g);
    }
    this.out(g, wet);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  // 金属のラチェット 1 回分（爪が歯を乗り越える「カチッ」と、筐体に響く低い「コッ」）
  click(t, k = 1) {
    this.noise(t, { freq: 1500 + Math.random() * 250, q: 7, peak: 0.22 * k, decay: 0.025, wet: 0.08 });
    this.noise(t, { freq: 3100 + Math.random() * 300, q: 14, peak: 0.035 * k, decay: 0.07 });
    this.tone(t, { freq: 120, to: 80, peak: 0.22 * k, decay: 0.06 });
  }

  // ハンドルを回す（ギアの低い唸り＋ラチェット）
  ratchet(duration, count = 12) {
    if (!this.ctx) return;
    const t0 = this.now();
    for (let i = 0; i < count; i++) {
      const p = (i + 0.5) / count;
      this.click(t0 + duration * (0.5 - 0.5 * Math.cos(Math.PI * p)), 0.8 + Math.random() * 0.3);
    }
    this.noise(t0, { type: 'lowpass', freq: 180, q: 4, peak: 0.12, attack: duration * 0.4, decay: duration * 0.6 });
  }

  // ドームの中でカプセル同士がぶつかる（中空のプラスチック）
  rattle(duration) {
    if (!this.ctx) return;
    const t0 = this.now();
    const n = Math.floor(duration * 22);
    for (let i = 0; i < n; i++) {
      const t = t0 + Math.random() * duration;
      const f = 650 + Math.random() * 500;
      this.noise(t, { freq: f, q: 4, peak: 0.05 + Math.random() * 0.05, decay: 0.035, wet: 0.15 });
      this.tone(t, { freq: f * 0.42, peak: 0.025, decay: 0.04 });
    }
  }

  // カプセルが取り出し口に落ち、床に当たって小さく弾む
  drop() {
    if (!this.ctx) return;
    const t = this.now();
    this.noise(t, { freq: 900, q: 2, peak: 0.18, decay: 0.06, wet: 0.15 });
    this.tone(t, { freq: 210, to: 140, peak: 0.22, decay: 0.09 });
    const hit = (dt, k) => {
      this.tone(t + dt, { freq: 92, to: 58, peak: 0.42 * k, decay: 0.22 });
      this.noise(t + dt, { type: 'lowpass', freq: 520, peak: 0.22 * k, decay: 0.09, wet: 0.12 });
      this.noise(t + dt, { freq: 1200, q: 3, peak: 0.06 * k, decay: 0.03 });
    };
    hit(0.3, 1);
    hit(0.52, 0.35);
    hit(0.64, 0.15);
  }

  // 床を転がる（低い連続音＋継ぎ目のコトコト）
  roll(duration) {
    if (!this.ctx) return;
    const t0 = this.now();
    this.noise(t0, { type: 'lowpass', freq: 160, q: 6, peak: 0.16, attack: 0.05, decay: duration });
    const n = Math.floor(duration / 0.09);
    for (let i = 0; i < n; i++) {
      this.tone(t0 + i * 0.09 * (1 + i * 0.06), { freq: 130, peak: 0.06 * (1 - i / n), decay: 0.04 });
    }
  }

  // 空気が動く（カメラの移動）
  whoosh() {
    if (!this.ctx) return;
    const t = this.now();
    this.noise(t, { freq: 220, to: 520, q: 0.9, peak: 0.07, attack: 0.35, decay: 0.45 });
  }

  // カプセルが開く → 当選
  pop(rank) {
    if (!this.ctx) return;
    const t = this.now();
    // パキッ（嵌合が外れる）＋ ポン（中空の胴鳴り）
    this.noise(t, { type: 'highpass', freq: 2400, peak: 0.3, decay: 0.012 });
    this.noise(t, { freq: 1300, q: 5, peak: 0.22, decay: 0.04, wet: 0.2 });
    this.tone(t, { freq: 260, to: 130, peak: 0.28, decay: 0.14 });
    // 重さのある着地（サブベース）
    const isA = rank === 'A';
    this.tone(t + 0.02, { freq: isA ? 62 : 70, to: isA ? 38 : 45, peak: isA ? 0.55 : 0.38, attack: 0.01, decay: isA ? 1.6 : 0.9 });
    this.noise(t + 0.02, { type: 'lowpass', freq: 380, to: 120, peak: isA ? 0.25 : 0.15, decay: isA ? 1.2 : 0.6, wet: 0.4 });
    // 低めのベル（基音＋金属的な倍音）
    const chord = rank === 'A' ? [60, 64, 67, 72, 76] : rank === 'B' ? [62, 66, 69, 74] : [64, 67, 71, 76];
    chord.forEach((n, i) => {
      const f = NOTE(n - 12), tt = t + 0.1 + i * 0.065;
      this.tone(tt, { freq: f, peak: 0.07, decay: 2.2, wet: 0.6 });
      this.tone(tt, { freq: f * 2.76, peak: 0.018, decay: 0.7, wet: 0.6 });
      this.tone(tt, { freq: f * 5.4, peak: 0.006, decay: 0.25, wet: 0.6 });
    });
    if (isA) {
      // A賞: 低いパッドがふくらむ
      [36, 43, 48, 52, 55].forEach((n, i) => {
        const f = NOTE(n);
        for (const det of [-4, 4]) {
          this.tone(t + 0.35, { freq: f * Math.pow(2, det / 1200), type: 'sawtooth', cutoff: 900 + i * 150, peak: 0.035, attack: 0.5, decay: 2.6, wet: 0.5 });
        }
      });
      this.noise(t + 0.35, { type: 'highpass', freq: 5000, peak: 0.03, attack: 0.4, decay: 1.6, wet: 0.6 });
    }
  }
}
