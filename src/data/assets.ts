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

export function resolveAssetUrl(relativePath: string): string {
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
