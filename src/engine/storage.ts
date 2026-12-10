import { INITIAL_STARDUST, PACK_OPEN_SHOP_EXP } from '../data/index.ts';
import type { NavalCard, SaveDataV1, ShopStateV1 } from '../data/index.ts';
import {
  isIndexedDBSupported,
  readSaveFromIndexedDB,
  writeSaveToIndexedDB,
} from './idbStorage.ts';
import { computeShopLevel, createInitialShopState } from './shop.ts';

export const SAVE_STORAGE_KEY = 'opencard-naval-v1';
const LOCAL_STORAGE_MAX_BYTES = 3_500_000; // Leave headroom under 5MB browser quota; IndexedDB stores 100k–1M+ cards
let lastStorageBackend: 'indexeddb+local' | 'indexeddb' | 'local' = 'local';

export function getStorageBackendName(): 'indexeddb+local' | 'indexeddb' | 'local' {
  return lastStorageBackend;
}

const DEFAULT_BUILTIN_MODULES = [
  'history-core',
  'legend-voyage',
  'media-cinema',
  'game-wows',
  'game-azurlane',
  'game-kancolle',
  'game-wsg',
];

export function createInitialSave(enabledModules: string[] = DEFAULT_BUILTIN_MODULES): SaveDataV1 {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    settings: {
      visualMode: 'auto',
      enabledModules: [...enabledModules],
      knownModules: [...enabledModules],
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
    stardust: INITIAL_STARDUST,
    shop: createInitialShopState(Date.now(), 0),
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
      'al:pack:all': 2,
      'kc:pack:all': 2,
      'wsg:pack:all': 2,
      'leg:pack:all': 2,
      'cin:pack:all': 2,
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
    const probe = JSON.parse(raw) as { __idbOnly?: boolean };
    if (probe && probe.__idbOnly) {
      const placeholder = createInitialSave(defaultModules);
      placeholder.updatedAt = 0; // IndexedDB hydration will immediately overwrite
      lastStorageBackend = 'indexeddb';
      return placeholder;
    }
    const parsed = parseSaveJson(raw, defaultModules);
    return parsed.ok ? parsed.data : createInitialSave(defaultModules);
  } catch {
    return createInitialSave(defaultModules);
  }
}

export function persistSaveToLocalStorage(save: SaveDataV1): void {
  const serialized = JSON.stringify(save);
  const hasIdb = isIndexedDBSupported();

  // Always mirror into IndexedDB for 100k–1M+ collection durability
  if (hasIdb) {
    void writeSaveToIndexedDB(serialized);
  }

  try {
    if (typeof localStorage === 'undefined') {
      lastStorageBackend = hasIdb ? 'indexeddb' : 'local';
      return;
    }
    if (serialized.length <= LOCAL_STORAGE_MAX_BYTES) {
      localStorage.setItem(SAVE_STORAGE_KEY, serialized);
      lastStorageBackend = hasIdb ? 'indexeddb+local' : 'local';
    } else {
      // Save exceeded 3.5MB: keep a lightweight sentinel in localStorage and persist full state in IndexedDB
      localStorage.setItem(
        SAVE_STORAGE_KEY,
        JSON.stringify({ schemaVersion: 1, __idbOnly: true, updatedAt: save.updatedAt }),
      );
      lastStorageBackend = 'indexeddb';
    }
  } catch {
    lastStorageBackend = hasIdb ? 'indexeddb' : 'local';
  }
}

export async function loadSaveFromIndexedDB(defaultModules: string[]): Promise<SaveDataV1 | null> {
  const raw = await readSaveFromIndexedDB();
  if (!raw) return null;
  const parsed = parseSaveJson(raw, defaultModules);
  if (!parsed.ok) return null;
  lastStorageBackend = 'indexeddb+local';
  return parsed.data;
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
  fallbackModules: string[] = DEFAULT_BUILTIN_MODULES,
): { ok: true; data: SaveDataV1 } | { ok: false; error: string } {
  try {
    const obj = JSON.parse(raw) as Partial<SaveDataV1>;
    if (!obj || typeof obj !== 'object' || obj.schemaVersion !== 1) {
      return { ok: false, error: '无效存档版本（需要 schemaVersion: 1）' };
    }
    const base = createInitialSave(fallbackModules);
    const savedEnabled = Array.isArray(obj.settings?.enabledModules)
      ? obj.settings.enabledModules.filter((s): s is string => typeof s === 'string')
      : base.settings.enabledModules;
    // Auto-enable newly shipped extension modules for older saves that hadn't seen them yet
    const prevKnown = Array.isArray(obj.settings?.knownModules)
      ? new Set(obj.settings.knownModules.filter((s): s is string => typeof s === 'string'))
      : new Set(['history-core', 'game-wows']);
    const mergedEnabled = [...savedEnabled];
    for (const modId of fallbackModules) {
      if (!prevKnown.has(modId) && !mergedEnabled.includes(modId)) {
        mergedEnabled.push(modId);
      }
    }
    const nextKnown = Array.from(new Set([...prevKnown, ...fallbackModules, ...mergedEnabled]));
    const totalPacks = Math.max(0, Number(obj.player?.totalPacks ?? 0));
    const stardust =
      typeof obj.stardust === 'number' && Number.isFinite(obj.stardust)
        ? Math.max(0, Math.floor(obj.stardust))
        : INITIAL_STARDUST;

    const rawShop = obj.shop as Partial<ShopStateV1> | undefined;
    const defaultShop = createInitialShopState(Date.now(), totalPacks * PACK_OPEN_SHOP_EXP);
    const shopExp =
      rawShop && typeof rawShop.exp === 'number' && Number.isFinite(rawShop.exp)
        ? Math.max(0, Math.floor(rawShop.exp))
        : defaultShop.exp;
    const shopLevel = computeShopLevel(shopExp);
    const shop: ShopStateV1 = {
      exp: shopExp,
      level: shopLevel,
      cycleId:
        rawShop && typeof rawShop.cycleId === 'number' && Number.isFinite(rawShop.cycleId)
          ? Math.max(0, Math.floor(rawShop.cycleId))
          : 0,
      nextRefreshAt:
        rawShop && typeof rawShop.nextRefreshAt === 'number' && Number.isFinite(rawShop.nextRefreshAt)
          ? rawShop.nextRefreshAt
          : 0,
      opensInCycle:
        rawShop && typeof rawShop.opensInCycle === 'number' && Number.isFinite(rawShop.opensInCycle)
          ? Math.max(0, Math.floor(rawShop.opensInCycle))
          : 0,
      freeRefreshesLeft:
        rawShop && typeof rawShop.freeRefreshesLeft === 'number' && Number.isFinite(rawShop.freeRefreshesLeft)
          ? Math.max(0, Math.floor(rawShop.freeRefreshesLeft))
          : defaultShop.freeRefreshesLeft,
      paidRefreshesUsed:
        rawShop && typeof rawShop.paidRefreshesUsed === 'number' && Number.isFinite(rawShop.paidRefreshesUsed)
          ? Math.max(0, Math.floor(rawShop.paidRefreshesUsed))
          : 0,
      supplyClaimedCycle:
        rawShop && typeof rawShop.supplyClaimedCycle === 'number' && Number.isFinite(rawShop.supplyClaimedCycle)
          ? Math.max(0, Math.floor(rawShop.supplyClaimedCycle))
          : 0,
      freeOffers: Array.isArray(rawShop?.freeOffers) ? rawShop.freeOffers : [],
      packOffers: Array.isArray(rawShop?.packOffers) ? rawShop.packOffers : [],
      cardOffers: Array.isArray(rawShop?.cardOffers) ? rawShop.cardOffers : [],
    };

    const merged: SaveDataV1 = {
      schemaVersion: 1,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
      settings: {
        visualMode: obj.settings?.visualMode === 'silhouette' ? 'silhouette' : 'auto',
        enabledModules: mergedEnabled,
        knownModules: nextKnown,
        soundEnabled: obj.settings?.soundEnabled ?? true,
        reducedMotion: obj.settings?.reducedMotion ?? false,
      },
      player: {
        level: Math.max(1, Math.min(100, Number(obj.player?.level ?? 1))),
        expCells: Math.max(0, Math.min(9, Number(obj.player?.expCells ?? 0))),
        pendingChests: Math.max(0, Number(obj.player?.pendingChests ?? 0)),
        totalDraws: Math.max(0, Number(obj.player?.totalDraws ?? 0)),
        totalPacks,
        streakDays: Math.max(0, Number(obj.player?.streakDays ?? 1)),
        lastOpenDate: typeof obj.player?.lastOpenDate === 'string' ? obj.player.lastOpenDate : '',
      },
      stardust,
      shop,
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
