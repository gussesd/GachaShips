import { SILHOUETTE_MAP } from './constants.ts';

function readBaseUrl(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } })?.env;
    if (metaEnv && typeof metaEnv.BASE_URL === 'string') {
      return metaEnv.BASE_URL;
    }
  } catch {
    // Non-Vite runtime fallback (e.g. Node tsx scripts / Vitest)
  }
  return '/';
}

export function isExternalAssetPath(pathOrUrl: string): boolean {
  return (
    pathOrUrl.startsWith('https://') ||
    pathOrUrl.startsWith('http://') ||
    pathOrUrl.startsWith('wm:') ||
    pathOrUrl.startsWith('wmo:')
  );
}

/**
 * Resolve either:
 * - Local relative path (`assets/cards/...`) against Vite BASE_URL
 * - Direct Wikimedia Commons 500px CDN shorthand (`wm:<h0>/<h01>/<File_Name.jpg>`)
 * - Direct Wikimedia Commons original file shorthand (`wmo:<h0>/<h01>/<File_Name.jpg>`)
 * - Full external HTTPS image URL from any wiki / CDN (`https://...`)
 */
export function resolveAssetUrl(relativePath: string): string {
  if (!relativePath) return '';
  if (relativePath.startsWith('https://') || relativePath.startsWith('http://')) {
    return relativePath;
  }
  if (relativePath.startsWith('wm:')) {
    const rest = relativePath.slice(3);
    const parts = rest.split('/');
    if (parts.length >= 3) {
      const h0 = parts[0];
      const h01 = parts[1];
      const rawFile = parts.slice(2).join('/');
      const enc = encodeURIComponent(rawFile).replace(/%2F/g, '/');
      const isWebp = /\.webp$/i.test(rawFile);
      const thumbFile = isWebp ? `500px-${enc}.png` : `500px-${enc}`;
      return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h0}/${h01}/${enc}/${thumbFile}`;
    }
  }
  if (relativePath.startsWith('wmo:')) {
    const rest = relativePath.slice(4);
    const parts = rest.split('/');
    if (parts.length >= 3) {
      const h0 = parts[0];
      const h01 = parts[1];
      const enc = encodeURIComponent(parts.slice(2).join('/')).replace(/%2F/g, '/');
      return `https://upload.wikimedia.org/wikipedia/commons/${h0}/${h01}/${enc}`;
    }
  }
  const cleanPath = relativePath.replace(/^\/+/, '');
  const base = readBaseUrl();
  if (!base || base === './') {
    return `./${cleanPath}`;
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanPath}`;
}

export function resolveSilhouetteUrl(silhouetteId: string): string {
  const spec = SILHOUETTE_MAP.get(silhouetteId);
  const path = spec ? spec.path : 'assets/silhouettes/ship_bb_ww2.svg';
  return resolveAssetUrl(path);
}

export function formatYear(year: number): string {
  if (year < 0) return `前${Math.abs(year)}年`;
  return `${year}年`;
}

export function formatYearSpan(yearStart: number, yearEnd: number | null): string {
  if (yearEnd === null) return `${formatYear(yearStart)} — 至今/未完工`;
  if (yearStart === yearEnd) return formatYear(yearStart);
  return `${formatYear(yearStart)} — ${formatYear(yearEnd)}`;
}
