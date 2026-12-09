import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const RAW_ROOT = path.join(ROOT, 'raw-assets');
const PUBLIC_CARDS_ROOT = path.join(ROOT, 'public', 'assets', 'cards');
const TARGET_W = 672;
const TARGET_H = 352;
const MAX_TARGET_BYTES = 50 * 1024;
const SUPPORTED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.avif']);
const CONCURRENCY = 10;

async function walkFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const list: string[] = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        list.push(...(await walkFiles(full)));
      } else if (SUPPORTED_EXT.has(path.extname(entry.name).toLowerCase())) {
        list.push(full);
      }
    }
    return list;
  } catch {
    return [];
  }
}

async function encodeAdaptiveWebp(pipeline: sharp.Sharp, dstPath: string): Promise<{ bytes: number; quality: number }> {
  const qualities = [80, 74, 68, 60, 52, 44, 36, 28];
  let bestBuf: Buffer | null = null;
  let chosenQ = 80;
  for (const q of qualities) {
    const buf = await pipeline.clone().webp({ quality: q, effort: 5 }).toBuffer();
    bestBuf = buf;
    chosenQ = q;
    if (buf.length <= MAX_TARGET_BYTES) break;
  }
  if (bestBuf && bestBuf.length > MAX_TARGET_BYTES) {
    for (const [sigma, q] of [
      [0.65, 48],
      [1.0, 38],
      [1.3, 30],
    ] as const) {
      const buf = await pipeline.clone().blur(sigma).webp({ quality: q, effort: 5 }).toBuffer();
      bestBuf = buf;
      chosenQ = q;
      if (buf.length <= MAX_TARGET_BYTES) break;
    }
  }
  await fs.writeFile(dstPath, bestBuf!);
  return { bytes: bestBuf!.length, quality: chosenQ };
}

async function buildBlurredBackdropComposite(
  srcPath: string,
  srcW: number,
  srcH: number,
  isPortrait: boolean,
): Promise<sharp.Sharp> {
  let fgPipeline = sharp(srcPath).rotate().flatten({ background: '#0c1628' });
  if (isPortrait && srcH > srcW * 1.4) {
    const keepH = Math.round(Math.min(srcH, srcW * 1.32));
    fgPipeline = fgPipeline.extract({ left: 0, top: 0, width: srcW, height: keepH });
  }

  const fgBuf = await fgPipeline
    .resize(TARGET_W, TARGET_H, { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer();

  const bgBuf = await sharp(srcPath)
    .rotate()
    .flatten({ background: '#0c1628' })
    .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'centre' })
    .blur(20)
    .modulate({ brightness: 0.48, saturation: 0.85 })
    .png()
    .toBuffer();

  return sharp(bgBuf).composite([{ input: fgBuf, gravity: 'centre' }]);
}

async function compressFile(srcPath: string, dstPath: string): Promise<{ bytes: number; mode: string; quality: number }> {
  const relNorm = path.relative(RAW_ROOT, srcPath).replace(/\\/g, '/');
  const isWows = relNorm.startsWith('wows/');
  const isFigure = relNorm.includes('/fig/');

  const meta = await sharp(srcPath).rotate().metadata();
  const srcW = meta.width || TARGET_W;
  const srcH = meta.height || TARGET_H;
  const aspect = srcW / srcH;

  await fs.mkdir(path.dirname(dstPath), { recursive: true });

  let pipeline: sharp.Sharp;
  let mode: string;

  if (isWows) {
    pipeline = sharp(srcPath)
      .rotate()
      .resize(TARGET_W, TARGET_H, {
        fit: 'contain',
        background: { r: 10, g: 22, b: 42, alpha: 0 },
      });
    mode = 'contain-alpha';
  } else if (isFigure || aspect < 1.15) {
    pipeline = await buildBlurredBackdropComposite(srcPath, srcW, srcH, true);
    mode = 'portrait-frame';
  } else if (aspect > 2.45) {
    pipeline = await buildBlurredBackdropComposite(srcPath, srcW, srcH, false);
    mode = 'ultrawide-frame';
  } else {
    pipeline = sharp(srcPath).rotate().flatten({ background: '#0c1628' }).resize(TARGET_W, TARGET_H, {
      fit: 'cover',
      position: 'centre',
    });
    mode = 'cover-centre';
  }

  const encoded = await encodeAdaptiveWebp(pipeline, dstPath);
  return { bytes: encoded.bytes, mode, quality: encoded.quality };
}

async function main(): Promise<void> {
  const forceAll = process.argv.includes('--force');
  const files = await walkFiles(RAW_ROOT);
  if (files.length === 0) {
    console.log('No raw assets found in raw-assets/. Nothing to compress.');
    return;
  }

  let totalBytes = 0;
  let compressed = 0;
  let skipped = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      const idx = cursor++;
      const src = files[idx];
      const rel = path.relative(RAW_ROOT, src);
      const parsed = path.parse(rel);
      const dst = path.join(PUBLIC_CARDS_ROOT, parsed.dir, `${parsed.name}.webp`);

      if (!forceAll) {
        try {
          const [sStat, dStat] = await Promise.all([fs.stat(src), fs.stat(dst)]);
          if (dStat.size >= 3072 && dStat.size <= 55 * 1024 && dStat.mtimeMs >= sStat.mtimeMs) {
            totalBytes += dStat.size;
            skipped++;
            continue;
          }
        } catch {
          // needs compression
        }
      }

      try {
        const res = await compressFile(src, dst);
        totalBytes += res.bytes;
        compressed++;
        if (compressed % 100 === 0) {
          console.log(`[webp] progress: compressed=${compressed}, skipped=${skipped} / ${files.length}`);
        }
      } catch (err) {
        failed++;
        console.warn(`[warn] failed ${rel}: ${(err as Error).message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(
    `\nAssets build complete: total=${files.length}, compressed=${compressed}, reused=${skipped}, failed=${failed}, disk=${(totalBytes / (1024 * 1024)).toFixed(2)} MB`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
