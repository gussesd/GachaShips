import type { FoilStyle, PackDefinition } from '../data/index.ts';

const TAU = Math.PI * 2;

type FoilTone = 'blue' | 'purple' | 'gold' | 'prismatic';

const FOILS: Record<FoilTone, [string[], string]> = {
  blue: [['#bfe0ff', '#5b93f0', '#1f4db8', '#7fb4ff', '#cfe8ff', '#3f73d8'], '#0f2a6e'],
  purple: [['#e2c8ff', '#9a63ee', '#4a1ba6', '#b488fa', '#ecd8ff', '#7038d0'], '#2a0d5e'],
  gold: [['#ffe9a0', '#eab53a', '#a66a08', '#f2cc5e', '#ffefb8', '#c98a18'], '#4a2c05'],
  prismatic: [['#ffd6ec', '#a98cff', '#4b3ec2', '#70d6ff', '#ffe9a6', '#d870ff'], '#25104e'],
};

const PACK_SKIES: Record<string, [string[], string[]]> = {
  base: [
    ['#2a2f74', '#1a1c52', '#0e1136'],
    ['#7b52d6', '#2f7fc0', '#c25aa6', '#3a4fd0', '#5ad0d0'],
  ],
  ocean: [
    ['#12455e', '#0c2b44', '#061526'],
    ['#2fd6d0', '#3a7ae6', '#8af0e6', '#1f9ab0', '#d6fff8'],
  ],
  steel: [
    ['#203754', '#14253b', '#0a1322'],
    ['#5aa2e6', '#6a5ad6', '#8ad6f0', '#2f5fb0', '#c8dcff'],
  ],
  crimson: [
    ['#541e30', '#321222', '#180912'],
    ['#e65a6e', '#f0a64a', '#ff9ab0', '#8a3052', '#ffd8a8'],
  ],
};

const PACK_CHIPS: Record<'N' | 'R' | 'SR' | 'SSR' | 'UR', [string, string, string]> = {
  N: ['#d9d1c1', '#f3ede1', '#5a5046'],
  R: ['#1d4590', '#4a86e6', '#eef6ff'],
  SR: ['#4f2796', '#9c6cf0', '#f8efff'],
  SSR: ['#a86c0d', '#f6d470', '#3a2500'],
  UR: ['#ff3d7f', '#f5c400', '#ffffff'],
};

const PACK_GLOW_BY_FOIL: Record<FoilStyle, [number, number, number]> = {
  paper: [0.85, 0.78, 0.62],
  steel: [0.65, 0.78, 0.96],
  cobalt: [0.28, 0.56, 1.0],
  amethyst: [0.65, 0.38, 1.0],
  gold: [1.0, 0.7, 0.2],
  prismatic: [1.0, 0.52, 0.85],
};

function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function shade(hex: string, k: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) =>
    Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))),
  );
  return `rgb(${r},${g},${b})`;
}

function resolveFoilTone(pack: PackDefinition): FoilTone | null {
  if (pack.foilStyle === 'gold') return 'gold';
  if (pack.foilStyle === 'prismatic') return 'prismatic';
  if (pack.foilStyle === 'amethyst') return 'purple';
  if (
    pack.foilStyle === 'cobalt' &&
    (pack.shelf === 'rare' || pack.shelf === 'game' || pack.shelf === 'legend' || pack.shelf === 'cinema')
  ) {
    return 'blue';
  }
  return null;
}

function resolvePackTiers(pack: PackDefinition): ('N' | 'R' | 'SR' | 'SSR' | 'UR')[] {
  const keys: ('N' | 'R' | 'SR' | 'SSR' | 'UR')[] = ['N', 'R', 'SR', 'SSR', 'UR'];
  const minR = pack.filter.minRarity ?? 0;
  const weights = pack.weightsOverride;
  return keys.filter((_, idx) => {
    if (idx < minR) return false;
    if (weights && weights[idx] <= 0) return false;
    return true;
  });
}

function paintFoilBg(ctx: CanvasRenderingContext2D, w: number, h: number, tone: FoilTone, seed: number): void {
  const [stops] = FOILS[tone];
  const r = makeRng(seed ^ 0x51f0);
  const g = ctx.createLinearGradient(0, 0, w, h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const hues =
    tone === 'prismatic'
      ? ['#ff4f9a', '#ffae3d', '#fff066', '#42e8a8', '#4fa8ff', '#c07bff']
      : ['#ff7ad0', '#7ad8ff', '#fff3a0', '#9dffd0', '#c9a0ff'];
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  for (let i = 0; i < 14; i++) {
    const x = -h + (i * (w + h)) / 13;
    const bw = 3 + r() * 7;
    ctx.fillStyle = rgba(hues[i % hues.length], tone === 'prismatic' ? 0.65 : 0.5);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + bw, 0);
    ctx.lineTo(x + bw + h * 0.6, h);
    ctx.lineTo(x + h * 0.6, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  for (let i = 0; i < 5; i++) {
    const x = -h * 0.4 + (i * (w + h)) / 4;
    const s = ctx.createLinearGradient(x, 0, x + 16, 0);
    s.addColorStop(0, 'rgba(255,255,255,0)');
    s.addColorStop(0.5, 'rgba(255,255,255,.34)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.transform(1, 0, 0.6, 1, 0, 0);
    ctx.fillStyle = s;
    ctx.fillRect(x - h * 0.3, 0, 16, h);
    ctx.restore();
  }

  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h;
    const k = 0.5 + r() * 1.1;
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath();
    ctx.moveTo(x, y - k * 2);
    ctx.quadraticCurveTo(x, y, x + k * 2, y);
    ctx.quadraticCurveTo(x, y, x, y + k * 2);
    ctx.quadraticCurveTo(x, y, x - k * 2, y);
    ctx.quadraticCurveTo(x, y, x, y - k * 2);
    ctx.fill();
  }
}

function paintSpaceBg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  skyKey: keyof typeof PACK_SKIES = 'base',
): void {
  const r = makeRng(seed ^ 0x57a2c3);
  const [base, neb] = PACK_SKIES[skyKey] ?? PACK_SKIES.base;
  const g = ctx.createLinearGradient(0, 0, w * 0.6, h);
  g.addColorStop(0, base[0]);
  g.addColorStop(0.5, base[1]);
  g.addColorStop(1, base[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const blobs: [number, number, number, string, number][] = [
    [0.18, 0.22, 0.6, neb[0], 0.45],
    [0.88, 0.72, 0.62, neb[1], 0.38],
    [0.62, 0.12, 0.42, neb[2], 0.24],
    [0.22, 0.88, 0.5, neb[3], 0.32],
    [0.8, 0.35, 0.3, neb[4], 0.16],
  ];
  for (const [bx, by, rad, c, a] of blobs) {
    const n = ctx.createRadialGradient(bx * w, by * h, 0, bx * w, by * h, rad * w);
    n.addColorStop(0, rgba(c, a));
    n.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = n;
    ctx.fillRect(0, 0, w, h);
  }

  for (let i = 0; i < 240; i++) {
    const big = r() > 0.92;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.75})`;
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, big ? 0.34 + r() * 0.3 : 0.11 + r() * 0.2, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * w;
    const y = r() * h;
    const k = 0.75 + r() * 1.25;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, k * 3);
    glow.addColorStop(0, 'rgba(200,215,255,.55)');
    glow.addColorStop(1, 'rgba(200,215,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - k * 3, y - k * 3, k * 6, k * 6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, y - k * 2);
    ctx.quadraticCurveTo(x, y, x + k * 2, y);
    ctx.quadraticCurveTo(x, y, x, y + k * 2);
    ctx.quadraticCurveTo(x, y, x - k * 2, y);
    ctx.quadraticCurveTo(x, y, x, y - k * 2);
    ctx.fill();
  }
}

function paintSeigaihaBg(ctx: CanvasRenderingContext2D, w: number, h: number, cTop: string, cMid: string, cBot: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, cTop);
  g.addColorStop(0.55, cMid);
  g.addColorStop(1, cBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const R = 8;
  ctx.lineWidth = 0.34;
  for (let row = 0, y = -R; y < h + R; row++, y += R * 0.5) {
    for (let x = (row % 2 ? R : 0) - R; x < w + R; x += R * 2) {
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = `rgba(170,225,245,${0.17 - k * 0.04})`;
        ctx.beginPath();
        ctx.arc(x, y, R - k * 2.4, Math.PI, TAU);
        ctx.stroke();
      }
    }
  }
  const fog = ctx.createRadialGradient(52, 64, 4, 52, 64, 48);
  fog.addColorStop(0, 'rgba(195,235,250,.28)');
  fog.addColorStop(1, 'rgba(195,235,250,0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, w, h);
}

function paintGroundBg(ctx: CanvasRenderingContext2D, w: number, h: number, c1: string, c2: string): void {
  const g = ctx.createLinearGradient(0, 0, w * 0.3, h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const v = ctx.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, h * 0.7);
  v.addColorStop(0, 'rgba(255,255,255,.16)');
  v.addColorStop(1, 'rgba(0,0,0,.24)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

function resolveNonFoilBackground(ctx: CanvasRenderingContext2D, pack: PackDefinition, seed: number): {
  medallionDark: string;
  rim: string;
  emblemMain: string;
  emblemAccent: string;
} {
  const id = pack.id;
  if (id === 'hist:pack:all_eras') {
    paintSpaceBg(ctx, 104, 150, seed, 'base');
    return { medallionDark: '#121b48', rim: '#dce7ff', emblemMain: '#fff4cf', emblemAccent: '#78beff' };
  }
  if (id === 'hist:pack:coldwar_modern') {
    paintSpaceBg(ctx, 104, 150, seed, 'ocean');
    return { medallionDark: '#092438', rim: '#8fecf6', emblemMain: '#b8f7ff', emblemAccent: '#48c6ef' };
  }
  if (id === 'hist:pack:ancient_sail') {
    paintGroundBg(ctx, 104, 150, '#6a4124', '#2b170c');
    return { medallionDark: '#361d0e', rim: '#f4d699', emblemMain: '#fae6bc', emblemAccent: '#e2a84b' };
  }
  if (id === 'hist:pack:battles') {
    paintSeigaihaBg(ctx, 104, 150, '#16324f', '#1d4b5e', '#0c1c30');
    return { medallionDark: '#102438', rim: '#f3d9a4', emblemMain: '#fff0cc', emblemAccent: '#f08a5d' };
  }
  if (id === 'hist:pack:iron_dreadnought' || id === 'hist:pack:ww2') {
    paintSeigaihaBg(ctx, 104, 150, '#223854', '#182b42', '#0b1424');
    return { medallionDark: '#111e32', rim: '#d9e4f5', emblemMain: '#eef5ff', emblemAccent: '#79b8ff' };
  }
  if (id === 'hist:pack:uk' || id === 'wows:pack:uk') {
    paintGroundBg(ctx, 104, 150, '#1c2f6e', '#0d173c');
    return { medallionDark: '#101d4c', rim: '#ffe9a6', emblemMain: '#fff4cc', emblemAccent: '#e13a4a' };
  }
  if (id === 'hist:pack:us' || id === 'wows:pack:us') {
    paintGroundBg(ctx, 104, 150, '#1c3778', '#0e1b40');
    return { medallionDark: '#122152', rim: '#ffffff', emblemMain: '#ffffff', emblemAccent: '#e63946' };
  }
  if (id === 'hist:pack:jp' || id === 'wows:pack:jp') {
    paintSeigaihaBg(ctx, 104, 150, '#781d32', '#521222', '#260811');
    return { medallionDark: '#3a0d19', rim: '#ffd89a', emblemMain: '#ffefc8', emblemAccent: '#e63946' };
  }
  if (id === 'hist:pack:de' || id === 'wows:pack:de') {
    paintGroundBg(ctx, 104, 150, '#2a303c', '#12151c');
    return { medallionDark: '#141820', rim: '#e6d8b5', emblemMain: '#f2f5fa', emblemAccent: '#d4a853' };
  }
  if (id === 'hist:pack:ru' || id === 'wows:pack:ru') {
    paintGroundBg(ctx, 104, 150, '#5a1b24', '#1d0d14');
    return { medallionDark: '#2f0e15', rim: '#f5d0a9', emblemMain: '#fff1df', emblemAccent: '#e63946' };
  }
  if (id === 'hist:pack:fr' || id === 'wows:pack:fr') {
    paintGroundBg(ctx, 104, 150, '#233876', '#101c42');
    return { medallionDark: '#142254', rim: '#e6efff', emblemMain: '#f5f8ff', emblemAccent: '#ef4444' };
  }
  if (id === 'hist:pack:europe' || id === 'wows:pack:europe') {
    paintSeigaihaBg(ctx, 104, 150, '#184b5c', '#103443', '#091f2a');
    return { medallionDark: '#0d2b38', rim: '#f0d7a0', emblemMain: '#fff2d2', emblemAccent: '#5fd0d8' };
  }
  if (id === 'wows:pack:it') {
    paintSeigaihaBg(ctx, 104, 150, '#18543d', '#0f3828', '#082117');
    return { medallionDark: '#0d2e21', rim: '#f5e6c4', emblemMain: '#fff6e0', emblemAccent: '#e63946' };
  }
  if (id === 'wows:pack:nl') {
    paintGroundBg(ctx, 104, 150, '#8c4212', '#3a1b08');
    return { medallionDark: '#47210a', rim: '#ffe0b5', emblemMain: '#fff4e3', emblemAccent: '#fb923c' };
  }
  if (id === 'wows:pack:pan_america') {
    paintGroundBg(ctx, 104, 150, '#155e47', '#0a2d24');
    return { medallionDark: '#0c382c', rim: '#f8e18b', emblemMain: '#fef6d4', emblemAccent: '#34d399' };
  }
  if (id === 'wows:pack:es') {
    paintGroundBg(ctx, 104, 150, '#7c1d24', '#380b10');
    return { medallionDark: '#450f14', rim: '#ffd978', emblemMain: '#fff1c1', emblemAccent: '#f59e0b' };
  }
  if (id === 'wows:pack:harbor_standard') {
    paintSpaceBg(ctx, 104, 150, seed, 'ocean');
    return { medallionDark: '#0d2240', rim: '#9bd8ff', emblemMain: '#eaf6ff', emblemAccent: '#38bdf8' };
  }
  if (id === 'leg:pack:pirates_explorers') {
    paintGroundBg(ctx, 104, 150, '#78461c', '#2c1709');
    return { medallionDark: '#3d200b', rim: '#f7db9e', emblemMain: '#fff2cc', emblemAccent: '#f59e0b' };
  }
  if (id === 'cin:pack:naval_war') {
    paintSeigaihaBg(ctx, 104, 150, '#1e324a', '#132236', '#09111f');
    return { medallionDark: '#0e1a2b', rim: '#dbeafe', emblemMain: '#eff6ff', emblemAccent: '#ef4444' };
  }
  if (id === 'hist:pack:equipment') {
    paintSpaceBg(ctx, 104, 150, seed, 'steel');
    return { medallionDark: '#122036', rim: '#a8d4ff', emblemMain: '#e0f2ff', emblemAccent: '#38bdf8' };
  }
  paintSpaceBg(ctx, 104, 150, seed, 'base');
  return { medallionDark: '#141b3d', rim: '#e6eeff', emblemMain: '#ffffff', emblemAccent: '#90c2ff' };
}

function drawNavalEmblem(
  ctx: CanvasRenderingContext2D,
  emblemId: string,
  cx: number,
  cy: number,
  mainColor: string,
  accentColor: string,
  darkBg: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = mainColor;
  ctx.strokeStyle = mainColor;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const poly = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };

  if (emblemId === 'gem_gold' || emblemId === 'crown') {
    // Classic 100bcards golden crown
    const g = ctx.createLinearGradient(0, -16, 0, 14);
    g.addColorStop(0, '#fff4bf');
    g.addColorStop(0.5, '#f5c64e');
    g.addColorStop(1, '#c9891a');
    ctx.fillStyle = g;
    poly([
      [-17, 9],
      [-19, -9],
      [-9, 0],
      [0, -15],
      [9, 0],
      [19, -9],
      [17, 9],
    ]);
    ctx.fillRect(-17, 11, 34, 4);
    for (const [x, y] of [
      [-19, -10],
      [0, -16],
      [19, -10],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#d7263d';
    ctx.beginPath();
    ctx.arc(0, 3, 2.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2f7bff';
    for (const x of [-9, 9]) {
      ctx.beginPath();
      ctx.arc(x, 4.5, 1.6, 0, TAU);
      ctx.fill();
    }
  } else if (emblemId === 'gem_purple' || emblemId === 'gem_blue') {
    // Faceted 100bcards jewel
    const blue = emblemId === 'gem_blue';
    const P: [number, number][] = [
      [-9, -14],
      [9, -14],
      [18, -4],
      [0, 18],
      [-18, -4],
    ];
    const Q: [number, number][] = [...P, [0, -4]];
    const facets: [string, string, number[]][] = blue
      ? [
          ['#ffffff', '#b8dcff', [0, 1, 5]],
          ['#8cc4ff', '#3a7df0', [1, 2, 5]],
          ['#4f92f5', '#1d4fc0', [2, 3, 5]],
          ['#7cb8ff', '#2a5fd0', [3, 4, 5]],
          ['#e2f1ff', '#8cc4ff', [4, 0, 5]],
        ]
      : [
          ['#ffffff', '#d9b8ff', [0, 1, 5]],
          ['#c79bff', '#8a4df0', [1, 2, 5]],
          ['#9a5cf5', '#5a22c0', [2, 3, 5]],
          ['#b98cff', '#6a30d0', [3, 4, 5]],
          ['#f1e2ff', '#b98cff', [4, 0, 5]],
        ];
    for (const [a, b, idx] of facets) {
      const g = ctx.createLinearGradient(-18, -14, 18, 18);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.beginPath();
      idx.forEach((pIdx, k) => (k ? ctx.lineTo(...Q[pIdx]) : ctx.moveTo(...Q[pIdx])));
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    P.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    ctx.stroke();
  } else if (emblemId === 'sail') {
    // Tall ship under full sail (100bcards style)
    ctx.beginPath();
    ctx.moveTo(-18, 8);
    ctx.lineTo(20, 8);
    ctx.quadraticCurveTo(15, 17, 6, 17);
    ctx.lineTo(-10, 17);
    ctx.quadraticCurveTo(-16, 16, -18, 8);
    ctx.fill();
    ctx.fillRect(-1, -19, 2.2, 27);
    ctx.beginPath();
    ctx.moveTo(2.5, -18);
    ctx.quadraticCurveTo(18, -7, 16, 5);
    ctx.lineTo(2.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-2.5, -13);
    ctx.quadraticCurveTo(-15, -4, -13, 5);
    ctx.lineTo(-2.5, 5);
    ctx.closePath();
    ctx.fill();
  } else if (emblemId === 'wows') {
    // Stylized warship bow & superstructure crest
    poly([
      [-19, 8],
      [19, 8],
      [13, 15],
      [-13, 15],
    ]);
    poly([
      [-10, 8],
      [-7, -5],
      [7, -5],
      [10, 8],
    ]);
    ctx.fillStyle = accentColor;
    poly([
      [-5, -5],
      [-3, -15],
      [3, -15],
      [5, -5],
    ]);
    ctx.fillRect(-1.2, -21, 2.4, 7);
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, 3);
    ctx.lineTo(-21, -2);
    ctx.moveTo(15, 3);
    ctx.lineTo(21, -2);
    ctx.stroke();
  } else if (emblemId === 'compass') {
    // 8-point mariner's compass rose
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillStyle = mainColor;
      poly([
        [0, -21],
        [4.2, -4.2],
        [0, 0],
      ]);
      ctx.fillStyle = accentColor;
      poly([
        [0, -21],
        [-4.2, -4.2],
        [0, 0],
      ]);
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
      ctx.fillStyle = rgba(mainColor, 0.72);
      poly([
        [0, -13],
        [2.6, -2.6],
        [0, 0],
        [-2.6, -2.6],
      ]);
      ctx.restore();
    }
    ctx.fillStyle = darkBg;
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, TAU);
    ctx.fill();
  } else if (emblemId === 'anchor' || emblemId === 'blueprint') {
    // Admiralty fouled anchor
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, -14, 3.8, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 16);
    ctx.moveTo(-9, -6);
    ctx.lineTo(9, -6);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 4, 13, 0.28, Math.PI - 0.28);
    ctx.stroke();
    ctx.fillStyle = accentColor;
    poly([
      [-14, 7],
      [-11, 2],
      [-8, 9],
    ]);
    poly([
      [14, 7],
      [11, 2],
      [8, 9],
    ]);
  } else if (emblemId === 'turret' || emblemId === 'gear') {
    // Triple battleship turret silhouette
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.roundRect(-14, -2, 28, 15, 5);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.fillRect(-10, -18, 3.6, 17);
    ctx.fillRect(-1.8, -20, 3.6, 19);
    ctx.fillRect(6.4, -18, 3.6, 17);
    ctx.fillStyle = darkBg;
    ctx.fillRect(-8, 4, 16, 2.2);
  } else if (emblemId === 'radar') {
    // Sonar/Radar rings + sweep
    ctx.strokeStyle = rgba(mainColor, 0.65);
    ctx.lineWidth = 1.2;
    for (const r of [6, 12, 18]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.lineTo(19, 0);
    ctx.moveTo(0, -19);
    ctx.lineTo(0, 19);
    ctx.stroke();
    ctx.fillStyle = rgba(accentColor, 0.45);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 18, -1.25, -0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, -8, 2.4, 0, TAU);
    ctx.fill();
  } else if (emblemId === 'swords') {
    // Crossed naval cutlasses
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.rotate(s * 0.72);
      ctx.fillStyle = mainColor;
      poly([
        [-2.2, -16],
        [0, -21],
        [2.2, -16],
        [2.2, 6],
        [-2.2, 6],
      ]);
      ctx.fillStyle = accentColor;
      ctx.fillRect(-7, 6, 14, 2.8);
      ctx.fillStyle = mainColor;
      ctx.fillRect(-1.6, 8.8, 3.2, 7.2);
      ctx.beginPath();
      ctx.arc(0, 17, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else if (emblemId === 'medal') {
    // Admiral starburst & ribbon
    ctx.fillStyle = accentColor;
    poly([
      [-8, -18],
      [8, -18],
      [6, -4],
      [-6, -4],
    ]);
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 ? 6.5 : 14;
      const x = Math.cos(q) * rad;
      const y = 4 + Math.sin(q) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (emblemId === 'star') {
    // 5-point US Navy star
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 ? 7.5 : 18;
      const x = Math.cos(q) * rad;
      const y = Math.sin(q) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, TAU);
    ctx.fill();
  } else if (emblemId === 'sun') {
    // Maritime rising sun & wave
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, -3, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const q = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(q) * 13.5, -3 + Math.sin(q) * 13.5);
      ctx.lineTo(Math.cos(q) * 18, -3 + Math.sin(q) * 18);
      ctx.stroke();
    }
    ctx.fillStyle = mainColor;
    ctx.fillRect(-16, 11, 32, 2.5);
    ctx.fillRect(-12, 15, 24, 2);
  } else if (emblemId === 'cross') {
    // Iron Cross naval crest
    ctx.fillStyle = mainColor;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      poly([
        [-3, -2],
        [-8, -17],
        [8, -17],
        [3, -2],
      ]);
      ctx.restore();
    }
    ctx.fillStyle = darkBg;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      poly([
        [-1.8, -1.8],
        [-5.6, -14.2],
        [5.6, -14.2],
        [1.8, -1.8],
      ]);
      ctx.restore();
    }
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, TAU);
    ctx.fill();
  } else if (emblemId === 'dragon') {
    // Imperial pagoda/junk crest for Chinese Naval Heritage
    ctx.fillStyle = mainColor;
    for (let i = 0; i < 3; i++) {
      const w = 15 + i * 8;
      const y = -13 + i * 8;
      poly([
        [-w / 2 - 3, y + 4],
        [-w / 2 + 2, y],
        [w / 2 - 2, y],
        [w / 2 + 3, y + 4],
      ]);
      ctx.fillRect(-w / 2 + 1.5, y + 4, w - 3, 4.2);
    }
    ctx.fillRect(-18, 12, 36, 3);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-2.5, 4, 5, 8);
  } else {
    // Default naval shield
    poly([
      [-14, -15],
      [14, -15],
      [14, 1],
      [0, 18],
      [-14, 1],
    ]);
  }
  ctx.restore();
}

function paintTierRow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  keys: ('N' | 'R' | 'SR' | 'SSR' | 'UR')[],
  scale = 1,
): void {
  ctx.font = `800 ${3.5 * scale}px "Noto Sans SC", system-ui, sans-serif`;
  const pad = 1.5 * scale;
  const gap = 1.5 * scale;
  const h = 5.2 * scale;
  const widths = keys.map((k) => ctx.measureText(k).width + pad * 2);
  let x = cx - (widths.reduce((a, b) => a + b, 0) + gap * (keys.length - 1)) / 2;

  keys.forEach((k, i) => {
    const [a, b, ink] = PACK_CHIPS[k];
    const w = widths[i];
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    if (k === 'UR') {
      ['#ff3d7f', '#ff9f0a', '#f5c400', '#18c98f', '#2f9bff', '#a855f7'].forEach((c, j, arr) =>
        g.addColorStop(j / (arr.length - 1), c),
      );
    } else {
      g.addColorStop(0, a);
      g.addColorStop(0.5, b);
      g.addColorStop(1, a);
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y - h / 2, w, h, 1.2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k, x + w / 2, y + 0.25);
    x += w + gap;
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function paintPackLabel(
  canvas: HTMLCanvasElement,
  pack: PackDefinition,
  back: boolean,
  batchCount = 1,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const s = canvas.width / 104;
  ctx.setTransform(s, 0, 0, s, 0, 0);

  const seed = hashSeed(pack.id) + (back ? 11 : 7);
  const foil = resolveFoilTone(pack);

  let medallionDark = '#1c1238';
  let rim = '#ffffff';
  let emblemMain = '#fff4cf';
  let emblemAccent = '#a8d4ff';

  if (foil) {
    paintFoilBg(ctx, 104, 150, foil, seed);
    if (foil === 'gold') {
      medallionDark = '#3a2206';
      rim = '#ffe9a0';
      emblemMain = '#fff3b8';
      emblemAccent = '#f5c64e';
    } else if (foil === 'blue') {
      medallionDark = '#0b1e4d';
      rim = '#e6f2ff';
      emblemMain = '#ffffff';
      emblemAccent = '#78beff';
    } else {
      medallionDark = '#1e0b45';
      rim = '#ebd7ff';
      emblemMain = '#f8eeff';
      emblemAccent = '#c79bff';
    }
  } else {
    const pal = resolveNonFoilBackground(ctx, pack, seed);
    medallionDark = pal.medallionDark;
    rim = pal.rim;
    emblemMain = pal.emblemMain;
    emblemAccent = pal.emblemAccent;
  }

  // Exact 100bcards top & bottom heat-seal crimp bands
  const edgeColor = foil ? rgba(FOILS[foil][1], 0.62) : 'rgba(4,5,24,.42)';
  const sealLine = foil ? 'rgba(255,255,255,.92)' : 'rgba(225,232,255,.72)';
  ctx.fillStyle = edgeColor;
  ctx.fillRect(0, 0, 104, 13);
  ctx.fillRect(0, 137, 104, 13);
  ctx.fillStyle = sealLine;
  ctx.fillRect(0, 13, 104, 0.4);
  ctx.fillRect(0, 136.6, 104, 0.4);

  // Double white hairline foil frame (exact 100bcards foil border)
  if (foil) {
    ctx.strokeStyle = 'rgba(255,255,255,.88)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(4.5, 17.5, 95, 115);
    ctx.strokeStyle = rgba(FOILS[foil][1], 0.5);
    ctx.lineWidth = 0.35;
    ctx.strokeRect(6.3, 19.3, 91.4, 111.4);
  }

  if (back) {
    ctx.strokeStyle = sealLine;
    ctx.lineWidth = 0.35;
    if (!foil) ctx.strokeRect(8, 24, 88, 104);
    ctx.fillStyle = foil ? FOILS[foil][1] : '#ffffff';
    ctx.font = '800 7.2px "Noto Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pack.name, 52, 74, 82);
    ctx.font = '600 4.6px system-ui, sans-serif';
    ctx.globalAlpha = 0.72;
    const backBrand =
      pack.moduleId === 'game-wows'
        ? 'WORLD OF WARSHIPS'
        : pack.moduleId === 'game-azurlane'
          ? 'AZUR LANE'
          : pack.moduleId === 'game-kancolle'
            ? 'KANTAI COLLECTION'
            : pack.moduleId === 'game-wsg'
              ? 'WARSHIP GIRLS R'
              : pack.moduleId === 'legend-voyage'
                ? 'LEGEND & VOYAGE'
                : pack.moduleId === 'media-cinema'
                  ? 'MARITIME CINEMA'
                  : 'OPENCARD ARCHIVE';
    ctx.fillText(backBrand, 52, 86, 82);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    return;
  }

  // Center raised circular medallion (exact 100bcards center disc geometry)
  const cx = 52;
  const cy = 63.5;
  const rad = 28.5;

  const halo = ctx.createRadialGradient(cx, cy, rad * 0.7, cx, cy, rad + 9);
  halo.addColorStop(0, rgba(rim, 0.48));
  halo.addColorStop(1, rgba(rim, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 20, 104, 96);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,20,.48)';
  ctx.shadowBlur = 5.5;
  ctx.shadowOffsetY = 2;
  const disc = ctx.createRadialGradient(cx - 8, cy - 10, 2, cx, cy, rad);
  disc.addColorStop(0, shade(medallionDark, 0.26));
  disc.addColorStop(1, medallionDark);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 3.2, 0, TAU);
  ctx.stroke();

  drawNavalEmblem(ctx, pack.emblemId, cx, cy, emblemMain, emblemAccent, medallionDark);

  // Top-right card count white pill (exact 100bcards corner pill)
  const totalCards = pack.cardsPerPack * Math.max(1, batchCount);
  const countText = batchCount > 1 ? `${batchCount}连·${totalCards}张` : `${totalCards}张`;
  ctx.font = '800 6.8px "Noto Sans SC", system-ui, sans-serif';
  const cw = ctx.measureText(countText).width + 6;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(98 - cw, 17, cw, 10.5, 2.4);
  ctx.fill();
  ctx.fillStyle = foil ? FOILS[foil][1] : '#1a1830';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(countText, 98 - cw / 2, 22.4);

  // Lower centered nameplate pill (exact 100bcards nameplate)
  const title = pack.name;
  let fontSize = title.length <= 5 ? 9.8 : title.length <= 7 ? 8.6 : 7.6;
  ctx.font = `800 ${fontSize}px "Noto Sans SC", system-ui, sans-serif`;
  let tw = ctx.measureText(title).width;
  while (tw > 82 && fontSize > 5.4) {
    fontSize *= 0.92;
    ctx.font = `800 ${fontSize}px "Noto Sans SC", system-ui, sans-serif`;
    tw = ctx.measureText(title).width;
  }
  const pillW = Math.min(88, tw + 10);
  ctx.fillStyle = foil ? rgba(FOILS[foil][1], 0.88) : 'rgba(6,6,26,.56)';
  ctx.beginPath();
  ctx.roundRect(52 - pillW / 2, 99.5, pillW, 15.5, 3.2);
  ctx.fill();
  if (foil) {
    ctx.strokeStyle = 'rgba(255,255,255,.78)';
    ctx.lineWidth = 0.45;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 52, 107.6, 84);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Bottom 5-tier rarity chip row (exact 100bcards tier strip)
  const tiers = resolvePackTiers(pack);
  paintTierRow(ctx, 52, 124, tiers, tiers.length <= 3 ? 1.2 : 1.0);
}

export function paintPackLabelCanvas(pack: PackDefinition, count = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 416;
  canvas.height = 600;
  paintPackLabel(canvas, pack, false, count);
  return canvas;
}

function paintLabelSquare(pack: PackDefinition, back: boolean, size: number, batchCount = 1): HTMLCanvasElement {
  const label = document.createElement('canvas');
  label.width = Math.round(size * 0.8125);
  label.height = Math.round(size * 1.171875);
  paintPackLabel(label, pack, back, batchCount);

  const square = document.createElement('canvas');
  square.width = size;
  square.height = size;
  const ctx = square.getContext('2d')!;
  ctx.drawImage(label, 0, 0, size, size);
  return square;
}

// Exact 100bcards pillow-pouch WebGL shaders (with Windows ANGLE D3D11 safe pow() guards)
const PACK_VS = `
attribute vec3 aP;
uniform mat3 uM;
uniform float uTear, uPass, uFly, uAspect, uKappa, uScale;
varying vec2 vUV;
varying float vSide, vTheta;
const float HH = 1.4423;
const float V0 = 0.118;

float pillow(vec2 uv) {
  float x = abs(uv.x * 2.0 - 1.0);
  float fu = pow(max(1.0 - x * x * x, 0.0001), 0.7);
  float gv = smoothstep(0.085, 0.22, uv.y) * smoothstep(0.915, 0.78, uv.y);
  return 0.17 * fu * gv + 0.004;
}

void main() {
  vec2 uv = aP.xy;
  vec3 p = vec3(uv.x * 2.0 - 1.0, (1.0 - 2.0 * uv.y) * HH, aP.z * pillow(uv));
  float th = 0.0;
  if (uPass > 0.5) {
    float px = uTear * 2.0 - 1.0;
    float yl = (1.0 - 2.0 * V0) * HH;
    float d = max(0.0, px - p.x);
    float k = max(uKappa, 0.001);
    float h = p.y - yl;
    th = k * d;
    if (d > 0.0) {
      p.xy = vec2(px, yl) + vec2(-sin(th) / k, (1.0 - cos(th)) / k) + h * vec2(sin(th), cos(th));
      p.z += d * 0.24;
    }
    p.xy += uFly * vec2(1.5, 2.4);
    p.z += uFly * 0.9;
  }
  vTheta = th;
  vUV = uv;
  vSide = aP.z;
  vec3 q = uM * (p * uScale);
  float w = 9.0 - q.z;
  gl_Position = vec4(q.x * 4.333 / uAspect, q.y * 4.333, -q.z * 0.3, w);
}
`;

const PACK_FS = `
precision highp float;
uniform sampler2D uTex, uTexB;
uniform mat3 uM;
uniform float uTear, uPass, uTime, uAlpha;
uniform vec3 uGlow;
varying vec2 vUV;
varying float vSide, vTheta;
const float HH = 1.4423;
const float V0 = 0.118;

float tri(float x) {
  return abs(fract(x) - 0.5) * 2.0;
}

float pillow(vec2 uv) {
  float x = abs(uv.x * 2.0 - 1.0);
  float fu = pow(max(1.0 - x * x * x, 0.0001), 0.7);
  float gv = smoothstep(0.085, 0.22, uv.y) * smoothstep(0.915, 0.78, uv.y);
  return 0.17 * fu * gv + 0.004;
}

vec2 medallion(vec2 uv) {
  return (vec2(uv.x * 2.0 - 1.0, (1.0 - 2.0 * uv.y) * HH) - vec2(0.0, 0.22)) / 0.54;
}

float height(vec2 uv, float side) {
  float h = pillow(uv);
  float seal = 1.0 - smoothstep(0.083, 0.092, uv.y) * smoothstep(0.917, 0.908, uv.y);
  h += seal * 0.0055 * sin(uv.x * 276.46);
  float dS = min(abs(uv.y - 0.09), abs(uv.y - 0.91));
  h += (1.0 - seal) * 0.0024 * sin(uv.x * 58.0 + sin(uv.y * 9.0) * 1.6) * exp(-dS * 11.0);
  h += 0.0035 * sin(uv.x * 7.0 + uv.y * 5.0 + sin(uv.y * 11.0) * 2.0);
  if (side > 0.0) {
    float r2 = dot(medallion(uv), medallion(uv));
    if (r2 < 1.0) h += 0.06 * sqrt(max(1.0 - r2, 0.0001));
  }
  return h;
}

void main() {
  vec2 uv = vUV;
  float zz = 0.011 * tri(uv.x * 26.0);
  if (uv.y < zz || uv.y > 1.0 - zz) discard;

  float jag = V0 + 0.008 * (tri(uv.x * 23.7) - 0.5) + 0.005 * (tri(uv.x * 61.3 + 0.3) - 0.5);
  bool strip = uv.y < jag;
  if (uPass < 0.5) {
    if (strip && uv.x < uTear) discard;
  } else {
    if (!strip || uv.x > uTear) discard;
  }

  float e = 0.0022;
  float hx = (height(uv + vec2(e, 0.0), vSide) - height(uv - vec2(e, 0.0), vSide)) / (4.0 * e);
  float hy = -(height(uv + vec2(0.0, e), vSide) - height(uv - vec2(0.0, e), vSide)) / (4.0 * e * HH);
  vec3 N = normalize(vec3(-hx, -hy, 1.0));
  if (uPass > 0.5) {
    float c = cos(vTheta);
    float s = sin(vTheta);
    N.xy = vec2(N.x * c + N.y * s, -N.x * s + N.y * c);
  }
  if (vSide < 0.0) N = -N;
  vec3 Nw = normalize(uM * N);
  bool inner = Nw.z < 0.0;
  if (inner) Nw = -Nw;

  vec3 alb = vSide > 0.0
    ? texture2D(uTex, uv).rgb
    : texture2D(uTexB, vec2(1.0 - uv.x, uv.y)).rgb;

  vec3 L1 = normalize(vec3(-0.5, 0.75, 0.8));
  vec3 L2 = normalize(vec3(0.75, 0.15, 0.5));
  vec3 V = vec3(0.0, 0.0, 1.0);

  float diff = 0.5 + 0.5 * max(dot(Nw, L1), 0.0) + 0.12 * max(dot(Nw, L2), 0.0);
  float h1 = max(dot(Nw, normalize(L1 + V)), 0.0001);
  float h2 = max(dot(Nw, normalize(L2 + V)), 0.0001);
  float sp = pow(h1, 70.0) * 1.1 + pow(h2, 22.0) * 0.22;

  vec3 R = reflect(-V, Nw);
  float env1 = max(0.5 + 0.5 * sin(R.y * 7.0 + R.x * 3.5 + 1.2 + uTime * 0.2), 0.0001);
  float env2 = max(0.5 + 0.5 * sin(R.x * 5.0 - R.y * 2.0 + 3.0), 0.0001);
  float env = pow(env1, 7.0) * 0.27 + pow(env2, 10.0) * 0.12;
  float fres = pow(max(1.0 - Nw.z, 0.0001), 3.0);

  vec3 col = alb * diff + (sp + env) * vec3(1.0, 0.97, 0.92) + fres * vec3(0.62, 0.68, 1.0) * 0.38;
  if (inner) {
    col = vec3(0.74, 0.76, 0.9) * (0.3 + 0.45 * diff) + uGlow * 0.78 + sp * 0.3;
  }

  float edge = smoothstep(0.0055, 0.0, abs(uv.y - jag)) * step(uv.x, uTear + 0.004);
  col = mix(col, vec3(0.96, 0.95, 1.0), edge * 0.85);
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}
`;

interface PackGlState {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  vbo: WebGLBuffer;
  count: number;
  texFront: WebGLTexture;
  texBack: WebGLTexture;
  u: Record<string, WebGLUniformLocation | null>;
}

function buildPackGl(canvas: HTMLCanvasElement, nu: number, nv: number, preserveDrawingBuffer = false): PackGlState | null {
  try {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer,
    });
    if (!gl) return null;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) throw new Error('shader alloc failed');
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'shader compile failed');
      }
      return sh;
    };

    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, PACK_VS));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, PACK_FS));
    gl.bindAttribLocation(program, 0, 'aP');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    }
    gl.useProgram(program);

    const verts: number[] = [];
    for (const side of [1, -1]) {
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const u0 = i / nu;
          const u1 = (i + 1) / nu;
          const v0 = j / nv;
          const v1 = (j + 1) / nv;
          verts.push(u0, v0, side, u1, v0, side, u1, v1, side, u0, v0, side, u1, v1, side, u0, v1, side);
        }
      }
    }

    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const name of ['uM', 'uTear', 'uPass', 'uFly', 'uAspect', 'uKappa', 'uScale', 'uTime', 'uAlpha', 'uGlow', 'uTex', 'uTexB']) {
      u[name] = gl.getUniformLocation(program, name);
    }

    const texFront = gl.createTexture()!;
    const texBack = gl.createTexture()!;
    gl.uniform1i(u.uTex, 0);
    gl.uniform1i(u.uTexB, 1);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    return { gl, program, vbo, count: verts.length / 3, texFront, texBack, u };
  } catch {
    return null;
  }
}

function uploadSquareTex(gl: WebGLRenderingContext, unit: number, tex: WebGLTexture, source: HTMLCanvasElement): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function rotMatrix(yaw: number, pitch: number, roll: number): Float32Array {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const cz = Math.cos(roll);
  const sz = Math.sin(roll);
  return new Float32Array([
    cy * cz + sy * sx * sz,
    cx * sz,
    -sy * cz + cy * sx * sz,
    -cy * sz + sy * sx * cz,
    cx * cz,
    sy * sz + cy * sx * cz,
    sy * cx,
    -sx,
    cy * cx,
  ]);
}

// Offscreen 3D WebGL thumbnail renderer so tray & market packs share the exact 3D serrated foil shell!
const thumbCache = new Map<string, string>();
let miniGlCanvas: HTMLCanvasElement | null = null;
let miniGlState: PackGlState | null | undefined;

function render2DZigZagThumb(pack: PackDefinition): string {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 400;
  const ctx = c.getContext('2d')!;
  const label = document.createElement('canvas');
  label.width = 240;
  label.height = 346;
  paintPackLabel(label, pack, false, 1);

  const ox = 30;
  const oy = 27;
  const w = 240;
  const h = 346;
  const teeth = 26;
  const amp = 4;

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= teeth * 2; i++) {
    const x = ox + (w * i) / (teeth * 2);
    const y = oy + (i % 2 === 0 ? 0 : amp);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = teeth * 2; i >= 0; i--) {
    const x = ox + (w * i) / (teeth * 2);
    const y = oy + h - (i % 2 === 0 ? 0 : amp);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(label, ox, oy, w, h);

  // Subtle foil sheen
  const sheen = ctx.createLinearGradient(ox, oy, ox + w, oy + h * 0.7);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(ox, oy, w, h);
  ctx.restore();

  return c.toDataURL('image/png');
}

export function getPackThumbDataUrl(pack: PackDefinition): string {
  const cached = thumbCache.get(pack.id);
  if (cached) return cached;

  if (miniGlState === undefined) {
    miniGlCanvas = document.createElement('canvas');
    miniGlCanvas.width = 300;
    miniGlCanvas.height = 400;
    miniGlState = buildPackGl(miniGlCanvas, 28, 44, true);
  }

  let dataUrl: string;
  if (miniGlState && miniGlCanvas) {
    const { gl, u, count, texFront, texBack } = miniGlState;
    const frontSq = paintLabelSquare(pack, false, 512, 1);
    const backSq = paintLabelSquare(pack, true, 512, 1);
    uploadSquareTex(gl, 0, texFront, frontSq);
    uploadSquareTex(gl, 1, texBack, backSq);

    gl.viewport(0, 0, 300, 400);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(u.uM, false, rotMatrix(-0.18, -0.05, -0.04));
    gl.uniform1f(u.uAspect, 300 / 400);
    gl.uniform1f(u.uTear, 0);
    gl.uniform1f(u.uKappa, 0.55);
    gl.uniform1f(u.uScale, 1.3);
    gl.uniform1f(u.uTime, 1.2);
    gl.uniform3f(u.uGlow, 0, 0, 0);
    gl.uniform1f(u.uPass, 0);
    gl.uniform1f(u.uFly, 0);
    gl.uniform1f(u.uAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    dataUrl = miniGlCanvas.toDataURL('image/png');
  } else {
    dataUrl = render2DZigZagThumb(pack);
  }

  thumbCache.set(pack.id, dataUrl);
  return dataUrl;
}

export interface PackStageCallbacks {
  onTearComplete: () => void;
  onTearProgress?: (progress: number) => void;
}

export class PackStageRenderer {
  private canvas: HTMLCanvasElement;
  private hitTarget: HTMLElement;
  private glState: PackGlState | null = null;
  private fallback2d = false;
  private fallbackLabel: HTMLCanvasElement | null = null;
  private callbacks: PackStageCallbacks;

  private raf = 0;
  private destroyed = false;
  private lastNow = 0;

  private pointerTiltX = 0;
  private pointerTiltY = 0;
  private smoothTiltX = 0;
  private smoothTiltY = 0;

  private face = 0;
  private spin = 0;
  private tear = 0;
  private dragging = false;
  private tearing = false;
  private flying = false;
  private flyStart = 0;
  private torn = false;

  private dragStartX = 0;
  private dragStartY = 0;
  private currentPack: PackDefinition | null = null;
  private currentBatchCount = 1;
  private glowColor: [number, number, number] = [0.45, 0.65, 1.0];

  constructor(canvas: HTMLCanvasElement, callbacks: PackStageCallbacks, hitTarget?: HTMLElement) {
    this.canvas = canvas;
    this.hitTarget = hitTarget ?? canvas;
    this.callbacks = callbacks;

    this.glState = buildPackGl(canvas, 44, 72, false);
    if (!this.glState) {
      this.enableFallback2D();
    }

    this.bindPointer();
    this.startLoop();
  }

  private enableFallback2D(): void {
    this.fallback2d = true;
    this.glState = null;
    if (this.canvas.parentElement) {
      const replacement = document.createElement('canvas');
      replacement.id = this.canvas.id;
      replacement.className = this.canvas.className;
      replacement.setAttribute('aria-hidden', 'true');
      this.canvas.replaceWith(replacement);
      this.canvas = replacement;
    }
  }

  setPack(pack: PackDefinition, batchCount = 1): void {
    const isNewPack = this.currentPack?.id !== pack.id;
    this.currentPack = pack;
    this.currentBatchCount = batchCount;
    this.glowColor = PACK_GLOW_BY_FOIL[pack.foilStyle] ?? [0.55, 0.72, 1.0];
    this.resetTear();
    if (isNewPack) {
      this.spin = 1;
    }

    if (this.glState) {
      const frontSq = paintLabelSquare(pack, false, 1024, batchCount);
      const backSq = paintLabelSquare(pack, true, 1024, batchCount);
      uploadSquareTex(this.glState.gl, 0, this.glState.texFront, frontSq);
      uploadSquareTex(this.glState.gl, 1, this.glState.texBack, backSq);
    } else {
      const c = document.createElement('canvas');
      c.width = 416;
      c.height = 600;
      paintPackLabel(c, pack, false, batchCount);
      this.fallbackLabel = c;
    }
  }

  resetTear(): void {
    this.tear = 0;
    this.tearing = false;
    this.flying = false;
    this.flyStart = 0;
    this.torn = false;
    this.dragging = false;
    this.callbacks.onTearProgress?.(0);
  }

  triggerTear(): void {
    if (this.torn || this.tearing || this.flying) return;
    this.tearing = true;
  }

  private bindPointer(): void {
    const target = this.hitTarget;

    target.addEventListener('pointerdown', (e) => {
      if (this.torn || this.tearing || this.flying) return;
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      target.classList.add('dragging');
      target.setPointerCapture?.(e.pointerId);
    });

    target.addEventListener('pointermove', (e) => {
      const rect = target.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      this.pointerTiltY = Math.max(-0.28, Math.min(0.28, nx * 0.25));
      this.pointerTiltX = Math.max(-0.18, Math.min(0.18, ny * 0.16));

      if (this.dragging && !this.torn && !this.tearing && !this.flying) {
        const dx = Math.max(0, e.clientX - this.dragStartX);
        const absDx = Math.abs(e.clientX - this.dragStartX);
        const dist = Math.max(dx, absDx * 0.85);
        const p = Math.min(1, dist / Math.max(70, rect.width * 0.62));
        this.tear = p;
        this.callbacks.onTearProgress?.(p);
        if (p >= 0.72) {
          this.dragging = false;
          target.classList.remove('dragging');
          this.tearing = true;
        }
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      target.classList.remove('dragging');
      const moved = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (moved < 14 && !this.torn) {
        this.triggerTear();
      } else if (!this.tearing && !this.flying && this.tear < 0.72) {
        this.tear = 0;
        this.callbacks.onTearProgress?.(0);
      }
    };

    target.addEventListener('pointerup', endDrag);
    target.addEventListener('pointercancel', endDrag);
    target.addEventListener('pointerleave', () => {
      this.pointerTiltX = 0;
      this.pointerTiltY = 0;
    });
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, this.lastNow ? (now - this.lastNow) / 1000 : 0.016));
      this.lastNow = now;

      this.smoothTiltX += (this.pointerTiltX - this.smoothTiltX) * 0.14;
      this.smoothTiltY += (this.pointerTiltY - this.smoothTiltY) * 0.14;

      const targetFace = this.dragging || this.tear > 0 || this.tearing || this.flying ? 1 : 0;
      this.face += (targetFace - this.face) * (1 - Math.exp(-dt * 11));
      this.spin *= Math.exp(-dt * 3.8);
      if (this.spin < 0.001) this.spin = 0;

      if (this.tearing && !this.flying && !this.torn) {
        this.tear = Math.min(1, this.tear + dt * 3.4);
        this.callbacks.onTearProgress?.(this.tear);
        if (this.tear >= 1) {
          this.tearing = false;
          this.flying = true;
          this.flyStart = now;
        }
      }

      let fly = 0;
      if (this.flying && !this.torn) {
        fly = Math.min(1, Math.pow(Math.max(0, now - this.flyStart) / 340, 1.35));
        if (fly >= 1) {
          this.flying = false;
          this.torn = true;
          this.callbacks.onTearComplete();
        }
      }

      this.drawFrame(now / 1000, fly);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private drawFrame(t: number, fly: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width * dpr));
    const h = Math.max(320, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    if (this.fallback2d || !this.glState) {
      this.draw2DFallback(w, h, fly);
      return;
    }

    const { gl, u, count } = this.glState;
    const loose = 1 - this.face;
    const yaw = 0.42 * Math.sin(t * 0.85) * loose - 6.2 * this.spin * this.spin + this.smoothTiltY;
    const pitch = (0.09 * Math.sin(t * 0.6 + 1) - 0.05) * loose + this.smoothTiltX;
    const roll = -0.065 * loose;

    const m = rotMatrix(yaw, pitch, roll);
    const shine = Math.min(1, this.tear * 3);

    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(u.uM, false, m);
    gl.uniform1f(u.uAspect, w / h);
    gl.uniform1f(u.uTear, this.tear);
    gl.uniform1f(u.uKappa, 0.55 + 1.25 * this.tear);
    gl.uniform1f(u.uScale, 1 - 0.42 * this.spin);
    gl.uniform1f(u.uTime, t);
    gl.uniform3f(
      u.uGlow,
      this.glowColor[0] * shine,
      this.glowColor[1] * shine,
      this.glowColor[2] * shine,
    );

    // Pass 0: Main pouch body
    gl.uniform1f(u.uPass, 0);
    gl.uniform1f(u.uFly, 0);
    gl.uniform1f(u.uAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, count);

    // Pass 1: Curled & flying top tear strip
    if (this.tear > 0 && fly < 1) {
      gl.uniform1f(u.uPass, 1);
      gl.uniform1f(u.uFly, fly);
      gl.uniform1f(u.uAlpha, 1 - fly);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }
  }

  private draw2DFallback(w: number, h: number, fly: number): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx || !this.fallbackLabel) return;
    ctx.clearRect(0, 0, w, h);
    const drawW = w / 1.7;
    const drawH = h / 1.44;
    const ox = -drawW / 2;
    const oy = -drawH / 2;
    const teeth = 26;
    const amp = Math.max(3, drawH * 0.011);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(this.smoothTiltY * 0.15);
    ctx.beginPath();
    for (let i = 0; i <= teeth * 2; i++) {
      const x = ox + (drawW * i) / (teeth * 2);
      const y = oy + (i % 2 === 0 ? 0 : amp);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = teeth * 2; i >= 0; i--) {
      const x = ox + (drawW * i) / (teeth * 2);
      const y = oy + drawH - (i % 2 === 0 ? 0 : amp);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(this.fallbackLabel, ox, oy + fly * 12, drawW, drawH);
    ctx.restore();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    if (this.glState) {
      const { gl, program, vbo, texFront, texBack } = this.glState;
      gl.deleteTexture(texFront);
      gl.deleteTexture(texBack);
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.glState = null;
    }
  }

  getBatchCount(): number {
    return this.currentBatchCount;
  }
}
