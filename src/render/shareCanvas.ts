import {
  CATEGORIES,
  ERAS,
  FACTIONS,
  RADAR_AXES,
  RARITIES,
  formatYearSpan,
  resolveAssetUrl,
  resolveSilhouetteUrl,
} from '../data/index.ts';
import type { NavalCard, VisualMode } from '../data/index.ts';

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawCodeMatrix(ctx: CanvasRenderingContext2D, code: string, x: number, y: number, size: number, color: string): void {
  const n = 12;
  const cell = size / n;
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  ctx.fillStyle = '#0b1424';
  ctx.fillRect(x - 6, y - 6, size + 12, size + 12);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 6, y - 6, size + 12, size + 12);

  ctx.fillStyle = color;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      // Corner finder patterns
      const inCorner = (r < 3 && c < 3) || (r < 3 && c >= n - 3) || (r >= n - 3 && c < 3);
      let bit = false;
      if (inCorner) {
        bit = r === 0 || r === 2 || r === n - 1 || r === n - 3 || c === 0 || c === 2 || c === n - 1 || c === n - 3 || (r === 1 && c === 1);
      } else {
        const ch = code.charCodeAt((r * n + c) % code.length);
        bit = (((ch ^ (hash >> ((r + c) % 16))) & 1) === 1);
      }
      if (bit) {
        ctx.fillRect(x + c * cell + 1, y + r * cell + 1, cell - 2, cell - 2);
      }
    }
  }
}

export async function renderShareCardCanvas(
  card: NavalCard,
  snapshotIndex: number,
  score: number,
  shareCode: string,
  visualMode: VisualMode,
  moduleBadgeLabel: string,
): Promise<HTMLCanvasElement> {
  const W = 600;
  const H = 840;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const rarity = RARITIES[card.rarity];
  const faction = FACTIONS[card.faction];
  const era = ERAS[card.era];
  const cat = CATEGORIES[card.category];
  const snap = card.snapshots[snapshotIndex] ?? card.snapshots[0];

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#091224');
  bg.addColorStop(1, '#040811');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer rarity frame
  ctx.strokeStyle = rarity.color;
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Header
  ctx.fillStyle = rarity.color;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(rarity.key, 38, 56);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px "Noto Sans SC", system-ui, sans-serif';
  ctx.fillText(card.name, 96, 56, 360);

  ctx.fillStyle = rarity.color;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${score}`, W - 38, 56);
  ctx.textAlign = 'left';

  // Art viewport (528 x 276)
  const artX = 36;
  const artY = 78;
  const artW = 528;
  const artH = 276;
  ctx.fillStyle = '#0d1b33';
  ctx.fillRect(artX, artY, artW, artH);

  let drawnPhoto = false;
  if (visualMode === 'auto' && card.media.imagePath) {
    const img = await loadImage(resolveAssetUrl(card.media.imagePath));
    if (img) {
      ctx.drawImage(img, artX, artY, artW, artH);
      drawnPhoto = true;
    }
  }
  if (!drawnPhoto) {
    const sil = await loadImage(resolveSilhouetteUrl(card.media.silhouetteId));
    if (sil) {
      ctx.drawImage(sil, artX + 12, artY + 6, artW - 24, artH - 12);
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(artX, artY, artW, artH);

  // Meta bar
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(
    `[${moduleBadgeLabel}] · ${cat.label} · ${faction.short} · ${era.label} (${formatYearSpan(card.yearStart, card.yearEnd)})`,
    36,
    384,
    528,
  );

  // Snapshot box
  ctx.fillStyle = 'rgba(15, 29, 54, 0.85)';
  ctx.fillRect(36, 404, 528, 128);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.strokeRect(36, 404, 528, 128);

  ctx.fillStyle = rarity.color;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`服役快照 · ${snap.year < 0 ? `前${Math.abs(snap.year)}年` : `${snap.year}年`} · ${snap.title}`, 52, 434, 496);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 15px "Noto Sans SC", system-ui, sans-serif';
  const quote = `「${snap.quote}」`;
  // Simple two-line wrap
  const mid = Math.min(quote.length, 32);
  ctx.fillText(quote.slice(0, mid), 52, 466, 496);
  if (quote.length > mid) {
    ctx.fillText(quote.slice(mid, mid + 32) + (quote.length > mid + 32 ? '…' : ''), 52, 492, 496);
  }

  // Mini 6-axis summary bars on bottom-left
  const axes = RADAR_AXES[card.category];
  ctx.font = '600 14px system-ui, sans-serif';
  for (let i = 0; i < 6; i++) {
    const rowY = 568 + i * 32;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${axes[i]}`, 36, rowY);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(120, rowY - 12, 180, 14);
    ctx.fillStyle = rarity.color;
    ctx.fillRect(120, rowY - 12, (180 * card.radar[i]) / 100, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`${card.radar[i]}`, 312, rowY);
  }

  // 12x12 Share Matrix on bottom-right
  drawCodeMatrix(ctx, shareCode, 408, 558, 152, rarity.color);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(shareCode, 484, 738, 170);
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('OpenCard · 全海战史抽卡图鉴 · 导入分享码即可收录此卡', 36, 796);

  return canvas;
}
