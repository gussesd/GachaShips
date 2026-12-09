import type { NavalCard, SaveDataV1 } from '../data/index.ts';

export const SAVE_STORAGE_KEY = 'opencard-naval-v1';

export function createInitialSave(enabledModules: string[] = ['history-core', 'game-wows']): SaveDataV1 {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    settings: {
      visualMode: 'auto',
      enabledModules,
      soundEnabled: true,
      reducedMotion: false,
    },
    player: {
      level: 1,
      expCells: 0,
      pendingChests: 0,
      totalDraws: 0,
      totalPacks: 0,
      streakDays: 1,
      lastOpenDate: '',
    },
    pity: {
      sinceSR: 0,
      sinceSSR: 0,
      sinceUR: 0,
    },
    packs: {
      'hist:pack:all_eras': 6,
      'hist:pack:ww2': 2,
      'hist:pack:ancient_sail': 2,
      'wows:pack:harbor_standard': 2,
    },
    collection: {},
    unlockedSynergies: [],
    trophyStats: {},
  };
}

export function loadSaveFromLocalStorage(defaultModules: string[]): SaveDataV1 {
  try {
    if (typeof localStorage === 'undefined') return createInitialSave(defaultModules);
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createInitialSave(defaultModules);
    const parsed = parseSaveJson(raw, defaultModules);
    return parsed.ok ? parsed.data : createInitialSave(defaultModules);
  } catch {
    return createInitialSave(defaultModules);
  }
}

export function persistSaveToLocalStorage(save: SaveDataV1): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted private browsing
  }
}

const LEGACY_PACK_MIGRATION: Record<string, string> = {
  'hist:pack:cn': 'hist:pack:pan_asia',
  'hist:pack:rare_blue': 'hist:pack:all_eras',
  'hist:pack:epic_purple': 'hist:pack:all_eras',
  'hist:pack:legend_gold': 'hist:pack:all_eras',
  'wows:pack:steel_special': 'wows:pack:harbor_standard',
  'wows:pack:supership_blueprint': 'wows:pack:harbor_standard',
};

function migrateLegacyPacks(rawPacks: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawPacks)) {
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty <= 0) continue;
    const target = LEGACY_PACK_MIGRATION[k] ?? k;
    out[target] = (out[target] ?? 0) + qty;
  }
  return out;
}

export function parseSaveJson(
  raw: string,
  fallbackModules: string[] = ['history-core', 'game-wows'],
): { ok: true; data: SaveDataV1 } | { ok: false; error: string } {
  try {
    const obj = JSON.parse(raw) as Partial<SaveDataV1>;
    if (!obj || typeof obj !== 'object' || obj.schemaVersion !== 1) {
      return { ok: false, error: '无效存档版本（需要 schemaVersion: 1）' };
    }
    const base = createInitialSave(fallbackModules);
    const merged: SaveDataV1 = {
      schemaVersion: 1,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
      settings: {
        visualMode: obj.settings?.visualMode === 'silhouette' ? 'silhouette' : 'auto',
        enabledModules: Array.isArray(obj.settings?.enabledModules)
          ? obj.settings.enabledModules.filter((s): s is string => typeof s === 'string')
          : base.settings.enabledModules,
        soundEnabled: obj.settings?.soundEnabled ?? true,
        reducedMotion: obj.settings?.reducedMotion ?? false,
      },
      player: {
        level: Math.max(1, Math.min(100, Number(obj.player?.level ?? 1))),
        expCells: Math.max(0, Math.min(9, Number(obj.player?.expCells ?? 0))),
        pendingChests: Math.max(0, Number(obj.player?.pendingChests ?? 0)),
        totalDraws: Math.max(0, Number(obj.player?.totalDraws ?? 0)),
        totalPacks: Math.max(0, Number(obj.player?.totalPacks ?? 0)),
        streakDays: Math.max(0, Number(obj.player?.streakDays ?? 1)),
        lastOpenDate: typeof obj.player?.lastOpenDate === 'string' ? obj.player.lastOpenDate : '',
      },
      pity: {
        sinceSR: Math.max(0, Number(obj.pity?.sinceSR ?? 0)),
        sinceSSR: Math.max(0, Number(obj.pity?.sinceSSR ?? 0)),
        sinceUR: Math.max(0, Number(obj.pity?.sinceUR ?? 0)),
      },
      packs:
        obj.packs && typeof obj.packs === 'object'
          ? migrateLegacyPacks(obj.packs as Record<string, unknown>)
          : base.packs,
      collection:
        obj.collection && typeof obj.collection === 'object' ? obj.collection : {},
      unlockedSynergies: Array.isArray(obj.unlockedSynergies)
        ? obj.unlockedSynergies.filter((s): s is string => typeof s === 'string')
        : [],
      trophyStats:
        obj.trophyStats && typeof obj.trophyStats === 'object' ? obj.trophyStats : {},
    };
    return { ok: true, data: merged };
  } catch (err) {
    return { ok: false, error: `JSON 解析失败: ${(err as Error).message}` };
  }
}

function checksum(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).slice(0, 4).padStart(4, '0');
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeShareCard(cardId: string, snapshotIndex = 0): string {
  const payload = `${cardId}|${Math.max(0, Math.floor(snapshotIndex))}`;
  const b64 = toBase64Url(payload);
  return `OC1.${b64}.${checksum(payload)}`;
}

export function decodeShareCard(
  code: string,
  findCard: (cardId: string) => NavalCard | undefined,
): { card: NavalCard; snapshotIndex: number } | null {
  const trimmed = code.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'OC1') return null;
  try {
    const payload = fromBase64Url(parts[1]);
    if (checksum(payload) !== parts[2]) return null;
    const sep = payload.lastIndexOf('|');
    if (sep <= 0) return null;
    const cardId = payload.slice(0, sep);
    const snapIdx = Math.max(0, Number(payload.slice(sep + 1)) || 0);
    const card = findCard(cardId);
    if (!card) return null;
    return {
      card,
      snapshotIndex: Math.min(snapIdx, Math.max(0, card.snapshots.length - 1)),
    };
  } catch {
    return null;
  }
}
