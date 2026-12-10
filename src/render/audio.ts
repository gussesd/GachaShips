import type { CardCategory, RarityTier } from '../data/index.ts';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    start: number,
    dur: number,
    vol: number,
    attack = 0.02,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.linearRampToValueAtTime(vol, start + Math.min(attack, dur * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  playClick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 'triangle', 540, 280, ctx.currentTime, 0.048, 0.055, 0.006);
  }

  playFlip(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 320, 620, now, 0.07, 0.04, 0.01);
  }

  playBloop(tier: RarityTier): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const pitches = [440, 523.25, 659.25, 880, 1046.5];
    const f = pitches[tier] ?? 523.25;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', f, f * 1.12, now, 0.18, 0.055, 0.012);
    if (tier >= 2) {
      this.tone(ctx, 'triangle', f * 1.5, f * 1.5, now + 0.035, 0.22, 0.035, 0.015);
    }
  }

  playCharge(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 190, 680, now, 0.62, 0.06, 0.14);
    this.tone(ctx, 'triangle', 380, 1140, now + 0.06, 0.56, 0.04, 0.18);
  }

  playSwell(tier: RarityTier): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = tier >= 3 ? [261.63, 329.63, 392, 523.25] : [220, 261.63, 329.63, 440];
    freqs.forEach((f, i) => {
      this.tone(ctx, 'sine', f, f * 1.03, now + i * 0.06, 0.85, 0.038, 0.22);
    });
  }

  playSsrIntro(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Quick golden shimmer rise, brief breath, then radiant golden chord
    this.tone(ctx, 'sine', 260, 880, now, 0.24, 0.045, 0.06);
    const drop = now + 0.34;
    this.tone(ctx, 'sine', 110, 38, drop, 0.45, 0.22, 0.01);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(ctx, 'triangle', f, f, drop + i * 0.045, 0.85, 0.065, 0.02);
    });
    setTimeout(() => this.playShipBell(784), 480);
  }

  playUrBuild(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Three escalating waves (IV -> V -> vi) over 1.75s, leaving a breath before 2.0s drop
    const waves: [number, number[]][] = [
      [0, [174.61, 220, 261.63, 349.23]],
      [0.65, [196, 246.94, 293.66, 392]],
      [1.22, [220, 261.63, 329.63, 440]],
    ];
    for (const [offset, chord] of waves) {
      this.tone(ctx, 'sine', 92, 42, now + offset, 0.28, 0.14, 0.01);
      chord.forEach((f) => {
        this.tone(ctx, 'triangle', f, f * 1.02, now + offset, 0.55, 0.036, 0.12);
      });
    }
  }

  playUrCutinAccent(category: CardCategory): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (category === 'battle') {
      // Timed +0.22s to exact saber crossing impact: bright steel clang + metallic harmonic shimmer
      const hit = now + 0.22;
      const dur = 0.22;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ch.length * 0.25));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3600, hit);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, hit);
      g.gain.exponentialRampToValueAtTime(0.0008, hit + dur);
      noise.connect(bp).connect(g).connect(ctx.destination);
      noise.start(hit);

      this.tone(ctx, 'triangle', 1780, 1690, hit, 0.52, 0.065, 0.004);
      this.tone(ctx, 'sine', 2680, 2610, hit + 0.008, 0.44, 0.048, 0.004);
      this.tone(ctx, 'sine', 4180, 3980, hit + 0.014, 0.3, 0.03, 0.004);
      return;
    }

    if (category === 'ship') {
      // Distant majestic ship horn harmonic fifth as the hull glides beneath the quote
      const t = now + 0.08;
      this.tone(ctx, 'triangle', 110, 108.5, t, 1.15, 0.075, 0.24);
      this.tone(ctx, 'sine', 164.81, 163, t + 0.04, 1.08, 0.055, 0.26);
      this.tone(ctx, 'sine', 220, 218, t + 0.08, 0.95, 0.032, 0.24);
      return;
    }

    if (category === 'figure') {
      // Solemn backlit heroic fifth swell
      const t = now + 0.06;
      [293.66, 440, 587.33].forEach((f, idx) => {
        this.tone(ctx, 'sine', f * 0.985, f, t + idx * 0.05, 0.92, 0.036, 0.22);
      });
      return;
    }

    // Equipment: sleek radar/turbine sweep
    this.tone(ctx, 'sine', 460, 1420, now + 0.05, 0.62, 0.048, 0.12);
    this.tone(ctx, 'triangle', 920, 1840, now + 0.14, 0.46, 0.03, 0.1);
  }

  playUrDrop(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep naval sub drop + lush rainbow arpeggio + crystalline bells
    this.tone(ctx, 'sine', 105, 30, now, 1.1, 0.3, 0.01);
    this.tone(ctx, 'sine', 68, 28, now + 0.03, 0.9, 0.18, 0.01);
    const notes = [261.63, 329.63, 392, 493.88, 587.33, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, idx) => {
      this.tone(ctx, idx % 2 === 0 ? 'triangle' : 'sine', f, f, now + idx * 0.048, 1.1, 0.055, 0.02);
    });
    setTimeout(() => this.playShipBell(880), 180);
    setTimeout(() => this.playShipBell(1174.66), 420);
  }

  playUrShimmer(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sparkle = [880, 1046.5, 1174.66, 1318.5, 1567.98, 1760, 2093];
    sparkle.forEach((f, i) => {
      this.tone(ctx, 'sine', f, f * 1.04, now + i * 0.09, 0.35, 0.032, 0.015);
    });
  }

  playTearStart(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.48));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(4200, now + dur);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  playShipBell(pitch = 660): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const ratio of [1, 2.02, 3.15]) {
      this.tone(ctx, 'sine', pitch * ratio, pitch * ratio, now, 0.85 / ratio, 0.085 / ratio, 0.005);
    }
  }

  playReveal(tier: RarityTier): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (tier >= 2) {
      this.tone(ctx, 'sine', 115, 36, now, 0.38, tier >= 3 ? 0.24 : 0.14, 0.008);
    }

    const chords: Record<RarityTier, number[]> = {
      0: [392, 493.88],
      1: [440, 554.37, 659.25],
      2: [440, 523.25, 659.25, 880],
      3: [523.25, 659.25, 783.99, 1046.5],
      4: [523.25, 659.25, 783.99, 987.77, 1318.5],
    };

    const notes = chords[tier];
    notes.forEach((freq, idx) => {
      this.tone(ctx, tier >= 3 ? 'triangle' : 'sine', freq, freq, now + idx * 0.055, 0.65, 0.072, 0.02);
    });

    if (tier >= 3) {
      setTimeout(() => this.playShipBell(tier === 4 ? 880 : 698), 160);
    }
  }

  playLevelUp(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(ctx, 'triangle', f, f, now + i * 0.07, 0.45, 0.08, 0.015);
    });
  }
}
