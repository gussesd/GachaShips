import type { RarityTier } from '../data/index.ts';

const TAU = Math.PI * 2;

export const FX_PALETTES = {
  tier: [
    ['#a9b6cc', '#c9d3e3', '#8e9bb3'],
    ['#2f7bff', '#6fb0ff', '#1d5fe0'],
    ['#8b4dff', '#b98cff', '#ff6fd0', '#6a35e0'],
    ['#ff9f0a', '#ffc93c', '#ff7a1a', '#ffd978'],
    ['#ff3d7f', '#ff9f0a', '#ffd60a', '#22d39a', '#2f9bff', '#a855f7'],
  ] as readonly string[][],
  beam: [
    ['#e6ecff', '#b4c3ec', '#ffffff'],
    ['#e6ecff', '#9fb6f0', '#ffffff'],
    ['#efe4ff', '#a77bff', '#ffffff'],
    ['#fff1c4', '#ffc341', '#ffffff'],
    ['#ff8fc8', '#ffd36b', '#7ef0c8', '#8cc4ff', '#c3a1ff', '#ffffff'],
  ] as readonly string[][],
  srBand: ['#efe4ff', '#b98cff', '#8b4dff', '#efe4ff'],
  srBand2: ['#fbf6ff', '#d9c2ff', '#fbf6ff'],
  gold: ['#fff1cc', '#ffd36b', '#f5a623', '#ff7a1a', '#ffd36b', '#fff1cc'],
  holo: ['#e8437f', '#f08a2c', '#e8c22a', '#2fc08c', '#3b82f6', '#8b5cf6', '#e8437f'],
  prism: ['#ffffff', '#ff8fc8', '#ffd36b', '#7ef0c8', '#8cc4ff', '#c3a1ff'],
  sakura: ['#ffc6dd', '#ffb0cf', '#ffdbe9', '#ff9cc4', '#fff0f6'],
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
  drag: number;
  color: string;
  spin: number;
  turn: number;
  flip: number;
  star: boolean;
  shape: 'petal' | 'shard' | null;
}

interface ShockRing {
  x: number;
  y: number;
  color: string;
  radius: number;
  span: number;
  age: number;
}

interface BubbleMote {
  x: number;
  y: number;
  r: number;
  vy: number;
  amp: number;
  freq: number;
  phase: number;
  age: number;
  life: number;
  color: string;
}

interface LightBand {
  colors: string[];
  duration: number;
  thick: number;
  amp: number;
  alpha: number;
  age: number;
  phase: number;
}

export interface EmitOptions {
  colors: readonly string[];
  angle?: number;
  spread?: number;
  speed?: [number, number];
  life?: [number, number];
  size?: [number, number];
  gravity?: number;
  drag?: number;
  delay?: number;
  jitter?: number;
  shape?: 'petal' | 'shard' | null;
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class FxOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private bubbles: BubbleMote[] = [];
  private bands: LightBand[] = [];
  private hooks: ((dt: number) => boolean)[] = [];
  private raf = 0;
  private lastTime = 0;
  private dpr = 1;
  private reducedMotion = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable for FxOverlay');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) this.clear();
  }

  clear(): void {
    this.particles = [];
    this.rings = [];
    this.bubbles = [];
    this.bands = [];
    this.hooks = [];
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalAlpha = 1;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.floor(window.innerWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(window.innerHeight * this.dpr));
  }

  private wake(): void {
    if (this.reducedMotion) return;
    if (!this.raf) {
      this.lastTime = performance.now();
      this.raf = requestAnimationFrame((t) => this.loop(t));
    }
  }

  addHook(fn: (dt: number) => boolean): void {
    if (this.reducedMotion) return;
    this.hooks.push(fn);
    this.wake();
  }

  emit(x: number, y: number, count: number, opts: EmitOptions): void {
    if (this.reducedMotion || document.hidden) return;
    const {
      colors,
      angle = -Math.PI / 2,
      spread = Math.PI,
      speed = [80, 380],
      life = [0.5, 1.2],
      size = [1.5, 4],
      gravity = 360,
      drag = 2,
      delay = 0,
      jitter = 0,
      shape = null,
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed[0] + Math.random() * (speed[1] - speed[0]);
      this.particles.push({
        x: x + (Math.random() - 0.5) * jitter,
        y: y + (Math.random() - 0.5) * jitter * 0.3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: -delay - Math.random() * 0.08,
        life: life[0] + Math.random() * (life[1] - life[0]),
        size: size[0] + Math.random() * (size[1] - size[0]),
        gravity,
        drag,
        color: colors[Math.floor(Math.random() * colors.length)],
        spin: Math.random() * TAU,
        turn: (Math.random() - 0.5) * 14,
        flip: 6 + Math.random() * 10,
        star: Math.random() < 0.24,
        shape,
      });
    }
    if (this.particles.length > 520) {
      this.particles.splice(0, this.particles.length - 520);
    }
    this.wake();
  }

  ring(x: number, y: number, color: string, radius: number, span = 1.4, delay = 0): void {
    if (this.reducedMotion) return;
    this.rings.push({ x, y, color, radius, span, age: -delay });
    if (this.rings.length > 28) this.rings.shift();
    this.wake();
  }

  ripples(
    x: number,
    y: number,
    colors: readonly string[],
    count: number,
    radius: number,
    span = 1.6,
    gap = 0.24,
  ): void {
    for (let i = 0; i < count; i++) {
      this.ring(x, y, colors[i % colors.length], radius * (1 - i * 0.07), span, i * gap);
    }
  }

  bubble(
    x: number,
    y: number,
    count: number,
    opts: {
      colors: readonly string[];
      spreadX?: number;
      spreadY?: number;
      size?: [number, number];
      rise?: [number, number];
      life?: [number, number];
      window?: number;
    },
  ): void {
    if (this.reducedMotion) return;
    const {
      colors,
      spreadX = 80,
      spreadY = 16,
      size = [3, 10],
      rise = [50, 150],
      life = [1.6, 3.0],
      window: win = 0.9,
    } = opts;
    for (let i = 0; i < count; i++) {
      this.bubbles.push({
        x: x + (Math.random() - 0.5) * 2 * spreadX,
        y: y + (Math.random() - 0.5) * 2 * spreadY,
        r: size[0] + Math.random() * (size[1] - size[0]),
        vy: -(rise[0] + Math.random() * (rise[1] - rise[0])),
        amp: 3 + Math.random() * 9,
        freq: 0.8 + Math.random() * 1.4,
        phase: Math.random() * TAU,
        age: -Math.random() * win,
        life: life[0] + Math.random() * (life[1] - life[0]),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    if (this.bubbles.length > 120) {
      this.bubbles.splice(0, this.bubbles.length - 120);
    }
    this.wake();
  }

  band(
    colors: readonly string[],
    opts: { duration?: number; thick?: number; amp?: number; alpha?: number; delay?: number } = {},
  ): void {
    if (this.reducedMotion) return;
    this.bands.push({
      colors: [...colors],
      duration: opts.duration ?? 1.5,
      thick: opts.thick ?? 0.5,
      amp: opts.amp ?? 16,
      alpha: opts.alpha ?? 0.75,
      age: -(opts.delay ?? 0),
      phase: Math.random() * TAU,
    });
    if (this.bands.length > 4) this.bands.shift();
    this.wake();
  }

  shardBurst(x: number, y: number, count: number, speed: [number, number] = [180, 560]): void {
    this.emit(x, y, count, {
      colors: FX_PALETTES.prism,
      spread: TAU,
      speed,
      life: [0.8, 1.5],
      size: [2, 3.8],
      gravity: 290,
      drag: 1.7,
      shape: 'shard',
    });
  }

  petalRain(count: number): void {
    this.emit(window.innerWidth / 2, -24, count, {
      colors: FX_PALETTES.sakura,
      angle: Math.PI / 2,
      spread: 0.9,
      speed: [60, 150],
      life: [3.4, 5.0],
      size: [2.6, 4.4],
      gravity: 160,
      drag: 0.85,
      jitter: window.innerWidth * 1.1,
      shape: 'petal',
    });
  }

  floatDots(x: number, y: number, tier: RarityTier, count: number, spread: number): void {
    this.emit(x, y, count, {
      colors: FX_PALETTES.tier[tier],
      spread: TAU,
      speed: [20, 140],
      life: [1.3, 2.8],
      size: [1.4, 3.8],
      gravity: -34,
      drag: 1.4,
      jitter: spread,
    });
  }

  burst(x: number, y: number, tier: RarityTier): void {
    if (this.reducedMotion) return;
    const colors = FX_PALETTES.tier[tier];
    this.emit(x, y, 24 + tier * 16, {
      colors,
      spread: TAU,
      speed: [90, 260 + tier * 90],
      life: [0.55, 1.3],
      size: [1.8, 3.8 + tier * 0.4],
      gravity: 260,
      drag: 1.6,
    });
    this.ripples(x, y, colors, tier >= 3 ? 3 : 1, 200 + tier * 80, 1.1, 0.16);
    if (tier >= 3) this.shardBurst(x, y, tier === 4 ? 18 : 8);
  }

  private drawMote(x: number, y: number, r: number, color: string, alpha: number, star: boolean): void {
    if (r <= 0 || alpha <= 0) return;
    const ctx = this.ctx;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (star) {
      const k = r * 2.2;
      ctx.moveTo(x, y - k);
      ctx.quadraticCurveTo(x, y, x + k, y);
      ctx.quadraticCurveTo(x, y, x, y + k);
      ctx.quadraticCurveTo(x, y, x - k, y);
      ctx.quadraticCurveTo(x, y, x, y - k);
    } else {
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
  }

  private drawShapeMote(p: Particle, alpha: number): void {
    if (alpha <= 0) return;
    const ctx = this.ctx;
    const s = p.size * 2.3;
    const turn = Math.cos(p.age * p.flip * 0.45 + p.spin);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin + p.age * p.turn * 0.3);
    ctx.scale(1, Math.max(0.14, Math.abs(turn)));
    ctx.globalAlpha = Math.min(1, alpha) * (turn < 0 ? 0.78 : 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.shape === 'petal') {
      ctx.moveTo(0, s);
      ctx.bezierCurveTo(s * 0.95, s * 0.35, s * 0.78, -s * 0.72, s * 0.3, -s);
      ctx.lineTo(0, -s * 0.7);
      ctx.lineTo(-s * 0.3, -s);
      ctx.bezierCurveTo(-s * 0.78, -s * 0.72, -s * 0.95, s * 0.35, 0, s);
      ctx.fill();
    } else {
      ctx.moveTo(0, -s * 1.35);
      ctx.lineTo(s * 0.5, s * 0.55);
      ctx.lineTo(-s * 0.36, s * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha *= 0.8;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.35);
      ctx.lineTo(s * 0.5, s * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  private loop(now: number): void {
    this.raf = 0;
    const ageDt = Math.max(0, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, ageDt);
    this.lastTime = now;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const t = now / 1000;
    const ctx = this.ctx;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Sweeping light bands
    this.bands = this.bands.filter((b) => (b.age += ageDt) < b.duration);
    for (const b of this.bands) {
      if (b.age < 0) continue;
      const u = easeInOut(b.age / b.duration);
      const th = b.thick * h;
      const lead = h + b.amp * 2 - u * (h + th + b.amp * 4);
      const leadY = (x: number) =>
        lead + b.amp * Math.sin(x * 0.012 + t * 2.2 + b.phase) + b.amp * 0.45 * Math.sin(x * 0.031 - t * 3.1 + b.phase * 2);
      const trailY = (x: number) =>
        lead + th + b.amp * Math.sin(x * 0.014 - t * 2 + b.phase + 1.3) + b.amp * 0.4 * Math.sin(x * 0.027 + t * 2.6);
      const g = ctx.createLinearGradient(0, lead, 0, lead + th);
      g.addColorStop(0, hexAlpha(b.colors[0], 0));
      b.colors.forEach((c, i) => g.addColorStop(0.2 + (0.6 * i) / Math.max(1, b.colors.length - 1), c));
      g.addColorStop(1, hexAlpha(b.colors[b.colors.length - 1], 0));
      ctx.globalAlpha = b.alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let x = 0; x <= w + 16; x += 16) ctx.lineTo(x, leadY(x));
      for (let x = Math.ceil((w + 16) / 16) * 16; x >= 0; x -= 16) ctx.lineTo(x, trailY(x));
      ctx.closePath();
      ctx.fill();
    }

    // Expanding shock ripples
    this.rings = this.rings.filter((r) => (r.age += ageDt) < r.span);
    for (const r of this.rings) {
      if (r.age < 0) continue;
      const p = r.age / r.span;
      const e = 1 - Math.pow(1 - p, 4);
      const a = Math.pow(1 - p, 1.5);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a * 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * e, 0, TAU);
      ctx.stroke();
    }

    // Rising bubbles
    this.bubbles = this.bubbles.filter((b) => (b.age += ageDt) < b.life);
    for (const b of this.bubbles) {
      if (b.age < 0) continue;
      const q = b.age / b.life;
      const y = b.y + b.vy * b.age;
      const x = b.x + Math.sin(b.age * b.freq * Math.PI + b.phase) * b.amp;
      const pop = q > 0.86 ? (q - 0.86) / 0.14 : 0;
      const rad = b.r * Math.min(1, b.age * 3) * (1 + pop * 0.45);
      const a = (q < 0.12 ? q / 0.12 : 1) * (1 - pop);
      this.drawMote(x, y, Math.min(rad, 4.4), b.color, a * 0.9, b.r > 7.5);
    }

    // Particles / petals / prism shards
    this.particles = this.particles.filter((p) => (p.age += ageDt) < p.life);
    for (const p of this.particles) {
      if (p.age < 0) continue;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const t2 = p.age / p.life;
      const fade = t2 < 0.15 ? t2 / 0.15 : Math.pow(1 - t2, 1.3);
      const flicker = 0.8 + 0.2 * Math.sin(p.age * 9 + p.spin);
      if (p.shape === 'petal') {
        p.x += Math.sin(p.age * 2.1 + p.spin) * 28 * dt;
        this.drawShapeMote(p, Math.min(1, t2 / 0.06) * Math.min(1, (1 - t2) / 0.25));
      } else if (p.shape) {
        this.drawShapeMote(p, fade * flicker);
      } else {
        this.drawMote(p.x, p.y, p.size * (1.15 - 0.45 * t2), p.color, fade * flicker, p.star);
      }
    }

    // Ambient hooks
    this.hooks = this.hooks.filter((fn) => fn(dt));

    ctx.globalAlpha = 1;
    if (
      this.particles.length > 0 ||
      this.rings.length > 0 ||
      this.bubbles.length > 0 ||
      this.bands.length > 0 ||
      this.hooks.length > 0
    ) {
      this.raf = requestAnimationFrame((next) => this.loop(next));
    }
  }
}
