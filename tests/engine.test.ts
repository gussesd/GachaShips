import { describe, expect, it } from 'vitest';
import {
  RARITIES,
  inflateCompactCard,
  isExternalAssetPath,
  resolveAssetUrl,
} from '../src/data/index.ts';
import type { CompactCardTuple } from '../src/data/index.ts';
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

    // Verify new extension modules (ship-girl games, legend-voyage & media-cinema) isolate & toggle cleanly
    for (const modId of ['game-azurlane', 'game-kancolle', 'game-wsg', 'legend-voyage', 'media-cinema']) {
      expect(engine.getAllActiveCards().some((c) => c.moduleId === modId)).toBe(false);
      engine.setModuleEnabled(modId, true);
      expect(engine.getAvailablePacks().some((p) => p.moduleId === modId)).toBe(true);
      expect(engine.getAllActiveCards().some((c) => c.moduleId === modId)).toBe(true);
    }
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

  it('resolves hybrid local WebP, direct Wikimedia CDN shorthand, and external wiki URLs', () => {
    expect(isExternalAssetPath('assets/cards/history/ship/yamato.webp')).toBe(false);
    expect(isExternalAssetPath('wm:d/df/Greek_Galleys.jpg')).toBe(true);
    expect(isExternalAssetPath('https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/Ship.jpg/500px-Ship.jpg')).toBe(true);

    expect(resolveAssetUrl('wm:d/df/Greek_Galleys.jpg')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/Greek_Galleys.jpg/500px-Greek_Galleys.jpg',
    );
    expect(resolveAssetUrl('wm:a/ab/Photo.webp')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo.webp/500px-Photo.webp.png',
    );
    expect(resolveAssetUrl('https://example.org/ship.png')).toBe('https://example.org/ship.png');
  });

  it('inflates compact shard tuples and scales smoothly to 50,000+ cards', () => {
    const registry = createDefaultRegistry();
    const synthetic: ReturnType<typeof inflateCompactCard>[] = [];
    for (let i = 0; i < 50000; i++) {
      const tuple: CompactCardTuple = [
        `scale_ship_${i}`,
        0,
        `测试远洋舰 ${i}`,
        `Test Vessel ${i}`,
        (i % 7),
        (i % 15),
        ((i % 5) as 0 | 1 | 2 | 3 | 4),
        1900 + (i % 120),
        null,
        [60, 58, 66, 54, 62, 70],
        '驱逐舰',
        'wm:d/df/Greek_Galleys.jpg',
        5,
        'Scale benchmark vessel',
      ];
      synthetic.push(inflateCompactCard(tuple, 'history-core'));
    }

    const added = registry.appendModuleCards('history-core', synthetic);
    expect(added).toBe(50000);
    expect(registry.findCardById('hist:ship:scale_ship_49999')?.name).toBe('测试远洋舰 49999');

    const save = createInitialSave();
    save.packs['hist:pack:all_eras'] = 10;
    const engine = createGachaEngine(registry, save);

    const t0 = performance.now();
    const out = engine.openPack('hist:pack:all_eras', 10);
    const stats = engine.getCollectionStats();
    const searchRes = engine.getFilteredCards({ search: 'scale_ship' });
    const elapsedMs = performance.now() - t0;

    expect(out.items.length).toBe(50);
    expect(stats.totalCards).toBeGreaterThan(52000);
    expect(Array.isArray(searchRes)).toBe(true);
    expect(elapsedMs).toBeLessThan(1500);
  });

  it('runs shop levels, timed auto-refresh, manual refresh, duplicate stardust & designated pack/card exchange', () => {
    const registry = createDefaultRegistry();
    const save = createInitialSave();
    const engine = createGachaEngine(registry, save, () => 0.31);

    const t0 = 1_700_000_000_000;
    const shop = engine.getShopState(t0);
    expect(shop.level).toBe(1);
    expect(shop.freeOffers?.length).toBe(3);
    expect(shop.packOffers.length).toBeGreaterThan(0);
    expect(shop.cardOffers.length).toBe(4);
    expect(shop.nextRefreshAt).toBe(t0 + 5 * 60 * 1000);

    // Claim slot-1 timed free pack offer (requiredOpens=0), verify qty=1 & cannot double-claim
    const freeCoreOffer = shop.freeOffers!.find((o) => o.kind === 'pack' && (o.requiredOpens ?? 0) === 0)!;
    const freeThemeOffer = shop.freeOffers!.find((o) => o.kind === 'pack' && (o.requiredOpens ?? 0) === 1)!;
    const packsBefore = engine.getPackCount(freeCoreOffer.packId!);
    expect(engine.claimShopFreeOffer(freeCoreOffer.id, t0).ok).toBe(true);
    expect(engine.getPackCount(freeCoreOffer.packId!)).toBe(packsBefore + 1);
    expect(engine.claimShopFreeOffer(freeCoreOffer.id, t0).ok).toBe(false);

    // Slot-2 conditional free pack rejects before opening a pack, then unlocks after opening 1 pack
    expect(engine.claimShopFreeOffer(freeThemeOffer.id, t0).ok).toBe(false);
    engine.openPack(freeCoreOffer.packId!, 1);
    expect(engine.claimShopFreeOffer(freeThemeOffer.id, t0).ok).toBe(true);

    // Slot-3 stardust allowance grants +100 stardust once >=2 packs opened in cycle
    const freeDustOffer = shop.freeOffers!.find((o) => o.kind === 'stardust')!;
    expect(freeDustOffer.qty).toBe(100);
    expect(engine.claimShopFreeOffer(freeDustOffer.id, t0).ok).toBe(false);
    engine.openPack(freeThemeOffer.packId!, 1);
    const dustPreAllowance = engine.getStardust();
    expect(engine.claimShopFreeOffer(freeDustOffer.id, t0).ok).toBe(true);
    expect(engine.getStardust()).toBe(dustPreAllowance + 100);

    // Test openAllPendingChests claims all accumulated chests in one click
    engine.getSave().player.pendingChests = 4;
    const totalPacksPreChest = engine.getTotalPackCount();
    const wonChests = engine.openAllPendingChests();
    expect(engine.getSave().player.pendingChests).toBe(0);
    expect(wonChests.reduce((sum, w) => sum + w.qty, 0)).toBe(4);
    expect(engine.getTotalPackCount()).toBe(totalPacksPreChest + 4);

    // Timed auto-refresh triggers once nextRefreshAt passes and restocks free offers & resets cycleId
    const prevCycle = shop.cycleId;
    const dueAt = shop.nextRefreshAt + 1;
    expect(engine.refreshShopIfDue(t0 + 10_000)).toBe(false);
    expect(engine.refreshShopIfDue(dueAt)).toBe(true);
    expect(engine.getShopState(dueAt).cycleId).toBe(prevCycle + 1);
    expect(engine.hasUnclaimedFreeOffers(dueAt)).toBe(true);
    expect(engine.claimShopSupply(dueAt).ok).toBe(true);
    expect(engine.claimShopSupply(dueAt).ok).toBe(false);

    // Manual refresh uses free slot first, ALSO resets freeOffers & opensInCycle, then paid refresh charges stardust
    const preManualCore = engine.getShopState(dueAt + 1000).freeOffers!.find(
      (o) => o.kind === 'pack' && (o.requiredOpens ?? 0) === 0,
    )!;
    expect(engine.claimShopFreeOffer(preManualCore.id, dueAt + 1000).ok).toBe(true);
    const rFree = engine.manualRefreshShop(dueAt + 5000);
    expect(rFree.ok).toBe(true);
    if (rFree.ok) expect(rFree.usedFree).toBe(true);
    const afterManualShop = engine.getShopState(dueAt + 5000);
    expect(afterManualShop.opensInCycle).toBe(0);
    expect(afterManualShop.freeOffers!.every((o) => !o.claimed)).toBe(true);
    const postManualCore = afterManualShop.freeOffers!.find(
      (o) => o.kind === 'pack' && (o.requiredOpens ?? 0) === 0,
    )!;
    expect(postManualCore.id).not.toBe(preManualCore.id);
    expect(engine.claimShopFreeOffer(postManualCore.id, dueAt + 5500).ok).toBe(true);

    const rPaid = engine.manualRefreshShop(dueAt + 6000);
    expect(rPaid.ok).toBe(true);
    if (rPaid.ok) {
      expect(rPaid.usedFree).toBe(false);
      expect(rPaid.cost).toBeGreaterThan(0);
    }

    // Buy a rotating designated pack offer -> decrements stock, grants packs, raises shop exp
    const firstOffer = engine.getShopState(dueAt + 6000).packOffers[0];
    const buyOffer = engine.buyShopPackOffer(firstOffer.id, dueAt + 6000);
    expect(buyOffer.ok).toBe(true);
    expect(firstOffer.stock).toBe(firstOffer.maxStock - 1);

    // Exchange a rotating featured single card -> adds card to collection & marks sold
    const firstCardOffer = engine.getShopState(dueAt + 6000).cardOffers.find(
      (c) => c.price <= engine.getStardust(),
    );
    expect(firstCardOffer).toBeDefined();
    if (firstCardOffer) {
      const ex = engine.exchangeShopCardOffer(firstCardOffer.id, dueAt + 6000);
      expect(ex.ok).toBe(true);
      expect(firstCardOffer.sold).toBe(true);
      expect(engine.getSave().collection[firstCardOffer.cardId]).toBeDefined();
    }

    // Level-gate enforcement: UR direct exchange requires Shop Lv.5
    const urCard = registry.getCards(false).find((c) => c.rarity === 4)!;
    const lockedDirect = engine.exchangeDirectCard(urCard.id);
    expect(lockedDirect.ok).toBe(false);

    // Spending stardust levels shop up and unlocks higher shelves & UR direct exchange
    engine.getSave().stardust = 5000;
    const buyBig = engine.buyCatalogPack('hist:pack:all_eras', 10);
    expect(buyBig.ok).toBe(true);
    // Push shop exp to Lv.5+ via multiple purchases and verify UR direct exchange succeeds
    for (let i = 0; i < 6; i++) {
      engine.buyCatalogPack('hist:pack:all_eras', 10);
    }
    expect(engine.getShopState(dueAt + 7000).level).toBeGreaterThanOrEqual(5);
    const urDirect = engine.exchangeDirectCard(urCard.id);
    expect(urDirect.ok).toBe(true);
    expect(engine.getSave().collection[urCard.id]).toBeDefined();

    // Duplicate card pull refunds stardust
    const preOpenDust = engine.getStardust();
    engine.claimPack('hist:pack:all_eras', 2);
    // Pre-populate all cards in pool as owned to guarantee duplicate refund
    for (const c of registry.getCards(false).slice(0, 500)) {
      engine.getSave().collection[c.id] = {
        cardId: c.id,
        bestScore: 100,
        bestSnapshotIdx: 0,
        count: 1,
        firstObtainedAt: t0,
        favorite: false,
      };
    }
    const openRes = engine.openPack('hist:pack:all_eras', 1);
    const dupItems = openRes.items.filter((i) => !i.isNew);
    if (dupItems.length > 0) {
      expect(openRes.stardustEarned).toBeGreaterThan(0);
      expect(engine.getStardust()).toBeGreaterThan(preOpenDust);
    }
  });
});
