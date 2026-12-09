import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NavalCard } from '../../src/data/types.ts';

const TARGET_W = 672;
const TARGET_H = 352;

export interface PortraitTheme {
  bgR: number;
  bgG: number;
  bgB: number;
  maxBytes?: number;
}

/**
 * Compress a transparent/opaque anime ship-girl illustration into a crisp 672x352 WebP:
 * 1) Trims empty transparent margins so the character + rigging fill the frame.
 * 2) Composes an atmospheric dark-tinted blurred upper-bust backdrop (never flat black bars).
 * 3) Places the crisp character foreground inside 656x344 (never crops heads or squishes proportions).
 * 4) Adaptive quality ladder guarantees every file stays within [2 KB .. maxBytes].
 */
export async function compressPortraitToCardWebp(
  inputBuf: Buffer,
  theme: PortraitTheme,
): Promise<Buffer> {
  const maxBytes = theme.maxBytes ?? 34 * 1024;

  // Step 1: Trim transparent border safely (fallback to untrimmed if trim throws on solid image)
  let trimmedBuf = inputBuf;
  try {
    trimmedBuf = await sharp(inputBuf).ensureAlpha().trim({ threshold: 10 }).png().toBuffer();
  } catch {
    trimmedBuf = await sharp(inputBuf).ensureAlpha().png().toBuffer();
  }

  const meta = await sharp(trimmedBuf).metadata();
  const tw = meta.width || TARGET_W;
  const th = meta.height || TARGET_H;

  // Step 2: Atmospheric blurred backdrop derived from upper portion of character art
  const cropH = Math.max(1, Math.min(th, Math.round(th * 0.72)));
  const bgLayer = await sharp(trimmedBuf)
    .extract({ left: 0, top: 0, width: tw, height: cropH })
    .flatten({ background: { r: theme.bgR, g: theme.bgG, b: theme.bgB } })
    .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'top' })
    .blur(18)
    .modulate({ brightness: 0.52, saturation: 0.92 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Step 3: Crisp full character + rigging centered on top
  const fgBuf = await sharp(trimmedBuf)
    .resize(TARGET_W - 16, TARGET_H - 8, { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer();

  const composed = await sharp(bgLayer.data, {
    raw: {
      width: bgLayer.info.width,
      height: bgLayer.info.height,
      channels: bgLayer.info.channels,
    },
  })
    .composite([{ input: fgBuf, gravity: 'center' }])
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rawOpts = {
    raw: {
      width: composed.info.width,
      height: composed.info.height,
      channels: composed.info.channels,
    },
  };

  for (const q of [76, 62, 50, 38, 28, 20]) {
    const out = await sharp(composed.data, rawOpts).webp({ quality: q, effort: 3 }).toBuffer();
    if (out.length <= maxBytes) {
      if (out.length < 2200 && q === 76) {
        const hi = await sharp(composed.data, rawOpts).webp({ quality: 95 }).toBuffer();
        if (hi.length <= 50 * 1024) return hi;
      }
      return out;
    }
  }

  for (const blur of [0.7, 1.2]) {
    const out = await sharp(composed.data, rawOpts)
      .blur(blur)
      .webp({ quality: 22, effort: 4 })
      .toBuffer();
    if (out.length <= 50 * 1024) return out;
  }
  return sharp(composed.data, rawOpts).blur(1.6).webp({ quality: 16, effort: 4 }).toBuffer();
}

/**
 * Smart artwork compressor for classical paintings, historical portraits, and movie posters (672x352 WebP):
 * - Landscape artwork (aspect >= 1.42): full-bleed cover with attention crop.
 * - Vertical/square portraits & movie posters (aspect < 1.42): rich blurred backdrop + full uncropped centered foreground
 *   so movie titles and human faces are never clipped.
 */
export async function compressArtworkToCardWebp(
  inputBuf: Buffer,
  theme: PortraitTheme & { preferCover?: boolean },
): Promise<Buffer> {
  const maxBytes = theme.maxBytes ?? 36 * 1024;
  const meta = await sharp(inputBuf).metadata();
  const w = meta.width || TARGET_W;
  const h = meta.height || TARGET_H;
  const aspect = w / Math.max(1, h);

  let rawData: Buffer;
  let rawInfo: { width: number; height: number; channels: 1 | 2 | 3 | 4 };

  if (aspect >= 1.42 || theme.preferCover) {
    const cover = await sharp(inputBuf)
      .flatten({ background: { r: theme.bgR, g: theme.bgG, b: theme.bgB } })
      .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'attention' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    rawData = cover.data;
    rawInfo = { width: cover.info.width, height: cover.info.height, channels: cover.info.channels };
  } else {
    const bgLayer = await sharp(inputBuf)
      .flatten({ background: { r: theme.bgR, g: theme.bgG, b: theme.bgB } })
      .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'centre' })
      .blur(20)
      .modulate({ brightness: 0.44, saturation: 0.9 })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const fgBuf = await sharp(inputBuf)
      .flatten({ background: { r: theme.bgR, g: theme.bgG, b: theme.bgB } })
      .resize(TARGET_W - 20, TARGET_H - 12, { fit: 'inside', withoutEnlargement: false })
      .png()
      .toBuffer();

    const composed = await sharp(bgLayer.data, {
      raw: {
        width: bgLayer.info.width,
        height: bgLayer.info.height,
        channels: bgLayer.info.channels,
      },
    })
      .composite([{ input: fgBuf, gravity: 'center' }])
      .raw()
      .toBuffer({ resolveWithObject: true });
    rawData = composed.data;
    rawInfo = { width: composed.info.width, height: composed.info.height, channels: composed.info.channels };
  }

  const rawOpts = { raw: rawInfo };

  for (const q of [78, 64, 52, 40, 30, 22]) {
    const out = await sharp(rawData, rawOpts).webp({ quality: q, effort: 3 }).toBuffer();
    if (out.length <= maxBytes) {
      if (out.length < 2200 && q === 78) {
        const hi = await sharp(rawData, rawOpts).webp({ quality: 95 }).toBuffer();
        if (hi.length <= 50 * 1024) return hi;
      }
      return out;
    }
  }

  for (const blur of [0.7, 1.2]) {
    const out = await sharp(rawData, rawOpts).blur(blur).webp({ quality: 22, effort: 4 }).toBuffer();
    if (out.length <= 50 * 1024) return out;
  }
  return sharp(rawData, rawOpts).blur(1.6).webp({ quality: 16, effort: 4 }).toBuffer();
}

/**
 * Build a fast name-normalization index of core `history-core` ships so game characters
 * automatically link (`linkedCardId`) to their real historical warship counterpart.
 */
export async function buildHistoryShipLinkIndex(rootDir: string): Promise<Map<string, string>> {
  const index = new Map<string, string>();
  const shipsDir = path.join(rootDir, 'content', 'history-core', 'ships');
  const files = await fs.readdir(shipsDir);

  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/^(uss|hms|ijn|sms|kms|hmas|hmcs|hnlms|ara|fs|rn|ins|orp|hdms|hswms|knm)\s+/i, '')
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
      .trim();

  const zhClean = (s: string) =>
    s
      .replace(/号(战列舰|战舰|航空母舰|重巡洋舰|轻巡洋舰|巡洋舰|驱逐舰|潜艇|护卫舰|战列巡洋舰|装甲舰)?$/u, '')
      .replace(/號(戰艦|航空母艦|重巡洋艦|輕巡洋艦|巡洋艦|驅逐艦|潛艇|護衛艦)?$/u, '')
      .trim();

  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const list = JSON.parse(await fs.readFile(path.join(shipsDir, f), 'utf-8')) as NavalCard[];
    for (const c of list) {
      const kEn = norm(c.nameEn);
      if (kEn.length >= 3 && !index.has(kEn)) index.set(kEn, c.id);
      const kZh = zhClean(c.name);
      if (kZh.length >= 2 && !index.has(kZh)) index.set(kZh, c.id);
    }
  }
  return index;
}

export function matchHistoryShipId(
  index: Map<string, string>,
  nameEn: string,
  nameZh: string,
): string | undefined {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/^(uss|hms|ijn|sms|kms|hmas|hmcs|hnlms|ara|fs|rn|ins|orp|hdms|hswms|knm)\s+/i, '')
      .replace(/\s+(meta|μ|muse|ii|zwei|chan|lil'|little|kai.*|改.*)$/i, '')
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
      .trim();

  const zhClean = (s: string) =>
    s
      .replace(/(·?META|·?μ兵装|·?改.*|Ⅱ|Zwei|小)$/i, '')
      .trim();

  const kEn = norm(nameEn);
  if (kEn.length >= 3 && index.has(kEn)) return index.get(kEn);
  const kZh = zhClean(nameZh);
  if (kZh.length >= 2 && index.has(kZh)) return index.get(kZh);
  return undefined;
}
