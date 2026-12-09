import { describe, expect, it } from 'vitest';
import { RARITIES } from '../src/data/index.ts';
import { createDefaultRegistry } from '../src/modules/index.ts';
import {
  computeCardScore,
  computeLevelWeights,
  createGachaEngine,
  createInitialSave,
  decodeShareCard,
  encodeShareCard,
  filterPackCards,
  rollTierWithPity,
} from '../src/engine/index.ts';

describe('OpenCard Naval Gacha Engine', () => {
  it('interpolates level weights smoothly from Lv.1 to Lv.100', () => {
    const lv1 = computeLevelWeights(1);
    const lv50 = computeLevelWeights(50);
    const lv100 = computeLevelWeights(100);

    expect(lv1).toEqual([62, 26, 9.5, 2.2, 0.3]);
    expect(lv100).toEqual([42, 34, 17.5, 5.5, 1]);
    expect(lv50[0]).toBeLessThan(lv1[0]);
    expect(lv50[3]).toBeGreaterThan(lv1[3]);
    expect(lv50[4]).toBeLessThan(lv100[4]);
  });

  it('enforces SR(10), SSR(70), and UR(180) hard pity and SSR soft pity', () => {
    const base: [number, number, number, number, number] = [62, 26, 9.5, 2.2, 0.3];

    const sr = rollTierWithPity(base, { sinceSR: 9, sinceSSR: 10, sinceUR: 10 }, () => 0.5);
    expect(sr.tier).toBeGreaterThanOrEqual(2);
    expect(sr.triggeredPity).toBe('SR');

    const ssr = rollTierWithPity(base, { sinceSR: 9, sinceSSR: 69, sinceUR: 69 }, () => 0.99);
    expect(ssr.tier).toBe(3);
    expect(ssr.triggeredPity).toBe('SSR');

    const ur = rollTierWithPity(base, { sinceSR: 9, sinceSSR: 69, sinceUR: 179 }, () => 0.99);
    expect(ur.tier).toBe(4);
    expect(ur.triggeredPity).toBe('UR');
  });

  it('clamps card scores within each rarity band', () => {
    const registry = createDefaultRegistry();
    const traitMap = registry.getTraitMap(true);
    for (const card of registry.getCards(true)) {
      const score = computeCardScore(card, traitMap, 0);
      const meta = RARITIES[card.rarity];
      expect(score).toBeGreaterThanOrEqual(meta.minScore);
      expect(score).toBeLessThanOrEqual(meta.maxScore);
    }
  });

  it('handles empty rarity buckets gracefully via fallback when opening a narrow pack', () => {
    const registry = createDefaultRegistry();
    const save = createInitialSave();
    save.packs['hist:pack:ancient_sail'] = 2;
    save.pity.sinceUR = 179; // Force UR pity even if an era pack is opened
    const engine = createGachaEngine(registry, save, () => 0.42);
    const res = engine.openPack('hist:pack:ancient_sail', 1);
    expect(res.items.length).toBe(5);
    expect(res.items.every((i) => i.card.era === 'ancient' || i.card.era === 'sail')).toBe(true);
  });

  it('isolates game-wows packs and cards when module is disabled', () => {
    const registry = createDefaultRegistry(['history-core']);
    const engine = createGachaEngine(registry, createInitialSave(['history-core']));
    const packs = engine.getAvailablePacks();
    expect(packs.some((p) => p.moduleId === 'game-wows')).toBe(false);
    expect(engine.getAllActiveCards().some((c) => c.moduleId === 'game-wows')).toBe(false);

    engine.setModuleEnabled('game-wows', true);
    expect(engine.getAvailablePacks().some((p) => p.moduleId === 'game-wows')).toBe(true);
    expect(engine.getAllActiveCards().some((c) => c.moduleId === 'game-wows')).toBe(true);
  });

  it('encodes and decodes share card codes and rejects tampered codes', () => {
    const registry = createDefaultRegistry();
    const code = encodeShareCard('hist:ship:yamato', 1);
    const decoded = decodeShareCard(code, (id) => registry.findCardById(id));
    expect(decoded?.card.id).toBe('hist:ship:yamato');
    expect(decoded?.snapshotIndex).toBe(1);

    const tampered = `${code.slice(0, -1)}X`;
    expect(decodeShareCard(tampered, (id) => registry.findCardById(id))).toBeNull();
  });

  it('validates save JSON import/export roundtrip and rejects invalid schema', () => {
    const registry = createDefaultRegistry();
    const engine = createGachaEngine(registry, createInitialSave());
    engine.openPack('hist:pack:all_eras', 1);
    const exported = engine.exportSaveJson();

    const engine2 = createGachaEngine(registry, createInitialSave());
    expect(engine2.importSaveJson(exported)).toEqual({ ok: true });
    expect(engine2.getSave().player.totalDraws).toBe(5);

    const bad = engine2.importSaveJson('{"schemaVersion":99}');
    expect(bad.ok).toBe(false);
  });

  it('ensures every registered pack matches at least 1 card', () => {
    const registry = createDefaultRegistry();
    const allCards = registry.getCards(true);
    for (const pack of registry.getPacks(true)) {
      expect(filterPackCards(pack, allCards).length).toBeGreaterThan(0);
    }
  });
});
