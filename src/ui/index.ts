import {
  CATEGORIES,
  ERAS,
  FACTIONS,
  LEVEL_CELLS,
  PACK_SHELVES,
  RARITIES,
} from '../data/index.ts';
import type {
  CollectionFilter,
  DrawResultItem,
  FoilStyle,
  NavalCard,
  PackDefinition,
  PackShelf,
  RarityTier,
} from '../data/index.ts';
import type { GachaEngine } from '../engine/index.ts';
import {
  FX_PALETTES,
  FxOverlay,
  PackStageRenderer,
  SoundEngine,
  buildUrCutinView,
  formatUrCutinCopyHtml,
  getPackThumbDataUrl,
  renderCardMediaHtml,
} from '../render/index.ts';
import { bindCardTilt, renderFullCardHtml } from './cardDetail.ts';
import { ModalHost } from './modals.ts';

export { renderFullCardHtml, bindCardTilt } from './cardDetail.ts';

type TabView = 'home' | 'reveal' | 'market' | 'binder' | 'trophies';

const SHAPES = {
  star: '<path fill="currentColor" stroke="none" d="M12 1c.7 5.6 4.4 9.3 11 11-6.6 1.7-10.3 5.4-11 11-.7-5.6-4.4-9.3-11-11C7.6 10.3 11.3 6.6 12 1Z"/>',
  arrow: '<path d="M4 12h15m-5.5-5.5L19 12l-5.5 5.5"/>',
  back: '<path d="M20 12H5m5.5 5.5L5 12l5.5-5.5"/>',
  heart: '<path d="M20.5 8.7c0 4.3-8.5 9.8-8.5 9.8s-8.5-5.5-8.5-9.8A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 8.5 1.6Z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.3V5.7L7.5 9.5H4Zm11.5 0a4 4 0 0 1 0 5m2.7-7.3a7.5 7.5 0 0 1 0 9.6"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.3V5.7L7.5 9.5H4Zm12 .5 4 4m0-4-4 4"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10.3v5.2m0-8.1h.01"/>',
  share: '<rect x="8.5" y="3.5" width="11" height="14" rx="2"/><path d="M5.5 7.5v11a2 2 0 0 0 2 2h9"/>',
  specs: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8.5 3.5v17m3-12.5h4.5m-4.5 3.5h3.5"/>',
} as const;

function icon(name: keyof typeof SHAPES): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPES[name]}</svg>`;
}

const ENTRY_ICONS = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9.5 20v-6h5v6"/></svg>',
  binder:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="6.5" width="11" height="14" rx="1.8" transform="rotate(-8 9 13.5)"/><rect x="9.5" y="4" width="11" height="14" rx="1.8" transform="rotate(8 15 11)" fill="#1c1630"/><path d="M15.2 8.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" stroke-width="1.1"/></svg>',
  trophy:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 5.5h-3c0 3 1.2 4.6 3.4 5M16.5 5.5h3c0 3-1.2 4.6-3.4 5"/><path d="M12 13.5V17"/><path d="M8.5 20h7M9.5 17h5v3h-5z"/></svg>',
  market:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5l1.6-5h12.8l1.6 5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0"/><path d="M5.5 12.5V20h13v-7.5"/><path d="M10 20v-4.5h4V20"/></svg>',
  gift: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><rect x="4" y="10" width="16" height="11" rx="2" fill="#dd737d" stroke="#a34658" stroke-width=".8"/><rect x="2.5" y="7.5" width="19" height="4.5" rx="1.3" fill="#ee9b91" stroke="#a34658" stroke-width=".8"/><path d="M10 7.5h4V21h-4z" fill="#f6d57f"/><path d="M12 7.5C8 7.5 5.3 5.9 6.8 3.9 8.3 1.9 11 5 12 7.5Zm0 0c4 0 6.7-1.6 5.2-3.6C15.7 1.9 13 5 12 7.5Z" stroke="#c79538" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.3 9h13.4" stroke="#fff" stroke-opacity=".35" stroke-linecap="round"/></svg>',
} as const;

const CHEST_SVG = `<svg viewBox="0 0 32 30" aria-hidden="true"><defs>
<linearGradient id="chE" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f3270"/><stop offset=".6" stop-color="#241c47"/><stop offset="1" stop-color="#140f28"/></linearGradient>
<linearGradient id="chL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a57a8"/><stop offset=".6" stop-color="#3a2d6c"/><stop offset="1" stop-color="#2a2052"/></linearGradient>
<linearGradient id="chG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".3" stop-color="#f1c75e"/><stop offset=".65" stop-color="#b07a26"/><stop offset="1" stop-color="#f3d27a"/></linearGradient>
<linearGradient id="chJ" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe1f6"/><stop offset=".4" stop-color="#c08bff"/><stop offset="1" stop-color="#5a2bd8"/></linearGradient>
<radialGradient id="chH" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a6" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a6" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="16" cy="16" rx="16" ry="14" fill="url(#chH)"/>
<ellipse cx="16" cy="27.6" rx="12" ry="1.2" fill="#221b25" opacity=".2"/>
<path d="M3.5 15h25v8.9a2.6 2.6 0 0 1-2.6 2.6H6.1a2.6 2.6 0 0 1-2.6-2.6z" fill="url(#chE)" stroke="url(#chG)" stroke-width=".9"/>
<path d="M8.6 15v11.5M23.4 15v11.5" stroke="url(#chG)" stroke-width="1.5"/>
<path d="M3.5 23.6v.3a2.6 2.6 0 0 0 2.6 2.6h1.6M28.5 23.6v.3a2.6 2.6 0 0 1-2.6 2.6h-1.6" fill="none" stroke="url(#chG)" stroke-width="1.7" stroke-linecap="round"/>
<g>
<path d="M3.5 15v-3.1C3.5 8.6 8.5 6.5 16 6.5s12.5 2.1 12.5 5.4V15z" fill="url(#chL)" stroke="url(#chG)" stroke-width=".9" stroke-linejoin="round"/>
<path d="M8.6 7.8V15M23.4 7.8V15" stroke="url(#chG)" stroke-width="1.5"/>
<path d="M5.6 10.6c2.2-1.6 5.2-2.4 8.4-2.5" fill="none" stroke="#ffffff66" stroke-width=".9" stroke-linecap="round"/>
<path d="M3.2 15h25.6" stroke="url(#chG)" stroke-width="1.7" stroke-linecap="round"/>
</g>
<circle cx="16" cy="16.4" r="3.6" fill="url(#chG)"/>
<path d="M16 13.7l2.1 2.5-2.1 3-2.1-3z" fill="url(#chJ)"/>
<path d="M16 14.5l.9 1.1-.9.7-.9-.7z" fill="#fff" opacity=".8"/>
</svg>`;

const TROPHY_GRADES: readonly [string, string][] = [
  ['#f6f8fb', '#8d98ac'],
  ['#6aa8ff', '#1d4fc0'],
  ['#b98cff', '#5a2ac0'],
  ['#ffb347', '#c96a08'],
  ['#ffffff', '#7a3fe0'],
];

let cupSeq = 0;
function renderCupIcon(grade: number): string {
  const g = Math.min(Math.max(grade, 0), TROPHY_GRADES.length - 1);
  const rainbow = g === 4;
  const id = `cupg${++cupSeq}`;
  const [a, b] = TROPHY_GRADES[g];
  const fill = rainbow ? `url(#${id})` : a;
  const line = rainbow ? '#8a63d2' : b;
  const defs = rainbow
    ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0" spreadMethod="repeat">${['#ff3d7f', '#ff9f0a', '#f5c400', '#18c98f', '#2f9bff', '#a855f7', '#ff3d7f']
      .map((c, i) => `<stop offset="${(i / 6).toFixed(3)}" stop-color="${c}"/>`)
      .join('')}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="-1 0" dur="2.6s" repeatCount="indefinite"/></linearGradient></defs>`
    : '';
  const bowl = 'M9 5h14v7a7 7 0 0 1-14 0z';
  const base =
    'M11.2 23h9.6a1.2 1.2 0 0 1 1.2 1.2v1.2a1.2 1.2 0 0 1-1.2 1.2h-9.6a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2z';
  return `<svg class="cup" viewBox="0 0 32 32" aria-hidden="true">${defs}<path d="M9 7H5.5c0 4 1.6 6.4 4.6 6.9M23 7h3.5c0 4-1.6 6.4-4.6 6.9" fill="none" stroke="${line}" stroke-width="2" stroke-linecap="round"/><path d="${bowl}" fill="${fill}" stroke="${line}" stroke-width="1"/><path d="M14.2 18.5h3.6l.7 4.5h-5z" fill="${line}"/><path d="${base}" fill="${fill}" stroke="${line}" stroke-width="1"/><path d="M12 7.5v4.5a4 4 0 0 0 1.6 3.2" fill="none" stroke="#ffffffc0" stroke-width="1.4" stroke-linecap="round"/></svg>`;
}

function shelfThemeForFoil(foil: FoilStyle): string {
  if (foil === 'cobalt') return 'shelf-blue';
  if (foil === 'amethyst' || foil === 'prismatic') return 'shelf-purple';
  if (foil === 'gold') return 'shelf-gold';
  return '';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const BINDER_PAGE_SIZE = 20;

export interface AppUIHandle {
  setCatalogSyncStatus(text: string | null): void;
  onCatalogUpdated(): void;
  onSaveHydrated(): void;
}

export function mountAppUI(root: HTMLElement, engine: GachaEngine): AppUIHandle {
  const sound = new SoundEngine();
  sound.setEnabled(engine.getSave().settings.soundEnabled);

  const fxCanvas = document.getElementById('fxCanvas') as HTMLCanvasElement;
  const fx = new FxOverlay(fxCanvas);
  fx.setReducedMotion(engine.getSave().settings.reducedMotion);

  const dimEl = document.getElementById('dim');
  const raysEl = document.getElementById('rays');
  const beatEl = document.getElementById('beat');
  const flashEl = document.getElementById('flash');
  const tenBeamEl = document.getElementById('tenBeam');
  const tenFeatureEl = document.getElementById('tenFeature');
  const urCutinEl = document.getElementById('urCutin');
  const urCutinStage = urCutinEl?.querySelector<HTMLElement>('.ur-cutin-stage') ?? null;
  const urCutinCopy = urCutinEl?.querySelector<HTMLElement>('.ur-cutin-copy') ?? null;
  const urSplashEl = document.getElementById('urSplash');

  root.innerHTML = `
    <header class="topbar" id="topBar"></header>
    <div id="catalogSyncPill" class="catalog-sync-pill" hidden aria-live="polite"></div>
    <main id="mainView"></main>
    <footer id="sharedDock" class="shared-dock"></footer>
    <div id="modalRoot"></div>
    <div id="toastEl" class="toast" hidden></div>
  `;

  const topBar = root.querySelector<HTMLElement>('#topBar')!;
  const catalogSyncPill = root.querySelector<HTMLElement>('#catalogSyncPill')!;
  const mainView = root.querySelector<HTMLElement>('#mainView')!;
  const sharedDock = root.querySelector<HTMLElement>('#sharedDock')!;
  const modalRoot = root.querySelector<HTMLElement>('#modalRoot')!;
  const toastEl = root.querySelector<HTMLElement>('#toastEl')!;

  let activeTab: TabView = 'home';
  let binderSubTab: 'all' | 'favorites' | 'synergies' = 'all';
  let binderPage = 0;
  let selectedPackId = engine.getAvailablePacks()[0]?.id ?? 'hist:pack:all_eras';
  let batchCount = 1;
  let packRenderer: PackStageRenderer | null = null;
  let trayCleanup: (() => void) | null = null;
  let savedTrayScrollLeft = 0;

  type BatchPhase = 'beam' | 'fly' | 'flip' | 'wait' | 'show' | 'highlight' | 'done';
  interface BatchSession {
    packId: string;
    packName: string;
    packCount: number;
    items: DrawResultItem[];
    totalNew: number;
    leveledUp: number;
    stardustEarned: number;
    bestTier: RarityTier;
    up: boolean[];
    phase: BatchPhase;
    next: number;
    waiting: number;
  }

  interface SinglePackDeck {
    packId: string;
    packName: string;
    items: DrawResultItem[];
    index: number;
    totalNew: number;
    leveledUp: number;
    stardustEarned: number;
  }

  let revealBatch: BatchSession | null = null;
  let revealDeck: SinglePackDeck | null = null;
  let revealAnimate = false;
  let singleCeremonyLive: { tier: RarityTier } | null = null;
  let activeBatchTapHandler: ((target: EventTarget | null) => boolean) | null = null;
  let skipClickUntil = 0;
  let singleDetail: {
    card: NavalCard;
    snapIndex: number;
    score: number;
    isNew?: boolean;
    triggeredPity?: 'none' | 'SR' | 'SSR' | 'UR';
    stardustRefund?: number;
  } | null = null;
  let returnTabAfterDetail: TabView = 'home';

  type ShopSubTab = 'timed' | 'packs' | 'cards';
  type ShopPackFilter = 'all' | 'core' | 'faction' | 'legend' | 'cinema' | 'game';
  let shopSubTab: ShopSubTab = 'timed';
  let shopPackFilter: ShopPackFilter = 'all';
  let shopDirectPage = 0;
  let shopDirectSearch = '';
  let shopDirectModule = 'all';
  let shopDirectCategory: CollectionFilter['category'] = 'all';
  let shopDirectRarity: CollectionFilter['rarity'] = 'all';
  let shopDirectUnownedOnly = true;
  let shopCountdownTimer: number | null = null;

  function stopShopTimer(): void {
    if (shopCountdownTimer !== null) {
      window.clearInterval(shopCountdownTimer);
      shopCountdownTimer = null;
    }
  }

  function formatCountdown(ms: number): string {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  const binderFilter: CollectionFilter = {
    moduleId: 'all',
    category: 'all',
    era: 'all',
    faction: 'all',
    rarity: 'all',
    favoriteOnly: false,
    ownedOnly: false,
    search: '',
  };

  let toastTimer = 0;
  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3000);
  }

  let ceremonyTimers: number[] = [];
  function scheduleCeremony(ms: number, run: () => void): number {
    const id = window.setTimeout(() => {
      ceremonyTimers = ceremonyTimers.filter((t) => t !== id);
      run();
    }, ms);
    ceremonyTimers.push(id);
    return id;
  }

  function clearCeremonyTimers(): void {
    for (const id of ceremonyTimers) window.clearTimeout(id);
    ceremonyTimers = [];
  }

  function dimTo(opacity: number): void {
    if (dimEl) dimEl.style.opacity = String(opacity);
  }

  function hideCutin(): void {
    if (!urCutinEl) return;
    urCutinEl.classList.remove('go', 'hush');
    urCutinEl.removeAttribute('data-theme');
    urCutinEl.removeAttribute('data-variant');
  }

  function clearFeatureOverlay(): void {
    if (!tenFeatureEl) return;
    tenFeatureEl.className = 'ten-feature';
    const box = tenFeatureEl.querySelector<HTMLElement>('.tf-card');
    if (box) {
      box.getAnimations?.().forEach((a) => a.cancel());
      box.innerHTML = '';
    }
  }

  function clearCeremony(): void {
    clearCeremonyTimers();
    singleCeremonyLive = null;
    dimTo(0);
    raysEl?.classList.remove('go');
    beatEl?.classList.remove('go');
    flashEl?.classList.remove('go');
    urSplashEl?.classList.remove('go', 'ur', 'ssr');
    if (tenBeamEl) tenBeamEl.className = 'ten-beam';
    clearFeatureOverlay();
    hideCutin();
    fx.clear();
  }

  function fireFlash(tier: RarityTier): void {
    if (!flashEl) return;
    const r = RARITIES[tier];
    flashEl.className = `flash ${r.key}`;
    flashEl.style.setProperty('--glow', r.color);
    flashEl.style.setProperty('--glow2', tier >= 3 ? '#fff3c4' : '#ffffff');
    void flashEl.offsetWidth;
    flashEl.classList.add('go');
  }

  function fireSplash(text: 'SSR' | 'UR', cls: 'ssr' | 'ur'): void {
    if (!urSplashEl) return;
    const b = urSplashEl.querySelector('b');
    if (b) b.textContent = text;
    urSplashEl.className = `ur-splash ${cls}`;
    void urSplashEl.offsetWidth;
    urSplashEl.classList.add('go');
  }

  function scheduleUrCutin(card: NavalCard, snapIndex: number, startMs = 0): void {
    const view = buildUrCutinView(card, snapIndex);
    scheduleCeremony(startMs + 380, () => {
      if (!urCutinEl || !urCutinStage || !urCutinCopy) return;
      urCutinEl.dataset.theme = view.theme;
      urCutinEl.dataset.variant = view.subVariant;
      urCutinStage.innerHTML = view.stageHtml;
      urCutinCopy.innerHTML = formatUrCutinCopyHtml(view);
      urCutinEl.classList.remove('hush', 'go');
      void urCutinEl.offsetWidth;
      urCutinEl.classList.add('go');
      sound.playUrCutinAccent(card.category);
    });
    scheduleCeremony(startMs + 2000, () => {
      urCutinEl?.classList.add('hush');
    });
  }

  function skipSingleCeremony(): boolean {
    if (!singleCeremonyLive || activeTab !== 'reveal' || !singleDetail) return false;
    const tier = singleCeremonyLive.tier;
    clearCeremony();
    mainView.querySelector('#resultView')?.classList.remove('ceremony-hold');
    const cardEl = mainView.querySelector<HTMLElement>('[data-tilt-card]');
    if (cardEl) {
      cardEl.classList.remove('hold', 'foil', 'dissolve');
      cardEl.classList.add(`reveal-${tier}`, 'skipped');
    }
    if (tier === 4) raysEl?.classList.add('go');
    return true;
  }

  function runSingleCeremony(card: NavalCard, snapIndex: number): void {
    clearCeremony();
    const tier = card.rarity;
    const cardEl = mainView.querySelector<HTMLElement>('[data-tilt-card]');
    const present = () => {
      mainView.querySelector('#resultView')?.classList.remove('ceremony-hold');
      if (!cardEl) return;
      cardEl.classList.remove('hold');
      cardEl.classList.add(`reveal-${tier}`);
    };

    if (engine.getSave().settings.reducedMotion) {
      present();
      return;
    }

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    const big = Math.max(window.innerWidth, window.innerHeight);
    const colors = FX_PALETTES.tier[tier];
    singleCeremonyLive = { tier };

    if (tier === 0) {
      present();
      sound.playReveal(0);
      scheduleCeremony(550, () => {
        singleCeremonyLive = null;
      });
      return;
    }

    if (tier === 1) {
      present();
      sound.playFlip();
      scheduleCeremony(540, () => {
        sound.playReveal(1);
        fx.ripples(cx, cy, colors, 2, big * 0.52, 1.5, 0.24);
        fx.floatDots(cx, cy, 1, 24, 220);
      });
      scheduleCeremony(1100, () => {
        singleCeremonyLive = null;
      });
      return;
    }

    if (tier === 2) {
      // SR: darkened stage, dual violet aurora waves & rising bubbles -> spin flip -> violet burst
      dimTo(0.48);
      sound.playSwell(2);
      fx.band(FX_PALETTES.srBand, { duration: 1.5, thick: 0.45, amp: 18, alpha: 0.55 });
      fx.band(FX_PALETTES.srBand2, { duration: 1.7, thick: 0.28, amp: 12, alpha: 0.42, delay: 0.2 });
      fx.bubble(cx, window.innerHeight + 10, 28, {
        colors,
        spreadX: window.innerWidth * 0.48,
        size: [3, 11],
        rise: [120, 250],
        life: [1.8, 3.0],
        window: 1.0,
      });
      scheduleCeremony(560, () => {
        present();
        sound.playFlip();
      });
      scheduleCeremony(1600, () => {
        sound.playReveal(2);
        fx.ripples(cx, cy, colors, 4, big * 0.82, 1.9, 0.22);
        fx.floatDots(cx, cy, 2, 60, 280);
      });
      for (const d of [1720, 1920, 2140]) scheduleCeremony(d, () => sound.playBloop(2));
      scheduleCeremony(2300, () => {
        singleCeremonyLive = null;
      });
      scheduleCeremony(3800, () => dimTo(0));
      return;
    }

    if (tier === 3) {
      // SSR: gold aurora waves, golden SSR splash, bloom spin -> shards + falling petals
      dimTo(0.68);
      sound.playSsrIntro();
      fx.band(FX_PALETTES.gold, { duration: 2.3, thick: 1.25, amp: 24, alpha: 0.82 });
      fx.band([...FX_PALETTES.gold].reverse(), { duration: 2.5, thick: 0.55, amp: 18, alpha: 0.45, delay: 0.22 });
      fx.bubble(cx, window.innerHeight + 10, 50, {
        colors,
        spreadX: window.innerWidth * 0.52,
        size: [4, 15],
        rise: [140, 300],
        life: [2.0, 3.2],
        window: 1.8,
      });
      scheduleCeremony(320, () => fireSplash('SSR', 'ssr'));
      scheduleCeremony(1850, () => {
        fireFlash(3);
        present();
        sound.playFlip();
      });
      scheduleCeremony(3050, () => {
        sound.playReveal(3);
        fx.ripples(cx, cy, FX_PALETTES.gold, 6, big * 0.95, 2.2, 0.2);
        fx.floatDots(cx, cy, 3, 72, 320);
        fx.shardBurst(cx, cy, 10);
        fx.petalRain(14);
      });
      scheduleCeremony(3400, () => {
        singleCeremonyLive = null;
      });
      scheduleCeremony(5600, () => dimTo(0));
      return;
    }

    // UR: heartbeat rainbow pulses -> black speed-line historic quote cut-in -> UR drop explosion -> holographic foil dissolve
    dimTo(0.88);
    sound.playUrBuild();
    raysEl?.classList.add('go');
    const pulse = (k: number, scale: number) => {
      fx.ripples(cx, cy, [FX_PALETTES.holo[k % 6]], 1, big * scale, 0.9, 0);
      if (beatEl) {
        beatEl.classList.remove('go');
        void beatEl.offsetWidth;
        beatEl.classList.add('go');
      }
    };
    [0, 620, 1200, 1620].forEach((d, i) => scheduleCeremony(d + 280, () => pulse(i, 0.34 + i * 0.1)));
    scheduleUrCutin(card, snapIndex, 0);

    scheduleCeremony(2220, () => {
      hideCutin();
      sound.playUrDrop();
      fireSplash('UR', 'ur');
      fireFlash(4);
      fx.shardBurst(cx, cy, 26);
      fx.band(FX_PALETTES.holo, { duration: 2.8, thick: 1.4, amp: 28, alpha: 0.88 });
      fx.band([...FX_PALETTES.holo].reverse(), { duration: 3.0, thick: 0.7, amp: 20, alpha: 0.48, delay: 0.25 });
      fx.bubble(cx, window.innerHeight + 10, 48, {
        colors: FX_PALETTES.tier[4],
        spreadX: window.innerWidth * 0.55,
        size: [4, 15],
        rise: [150, 320],
        life: [2.2, 3.4],
        window: 1.9,
      });
    });

    scheduleCeremony(3470, () => {
      cardEl?.classList.add('foil');
      present();
    });

    scheduleCeremony(4370, () => {
      sound.playUrShimmer();
      cardEl?.classList.add('dissolve');
      const rect = cardEl?.getBoundingClientRect();
      if (rect) {
        const start = performance.now();
        const dur = 1200;
        const shed = () => {
          const k = (performance.now() - start) / dur;
          if (k > 1 || activeTab !== 'reveal' || !singleDetail) return;
          const y = rect.top + rect.height * k;
          fx.emit(rect.left + rect.width * 0.5, y, 5, {
            colors: FX_PALETTES.holo,
            angle: -Math.PI / 2,
            spread: 1.5,
            speed: [45, 160],
            life: [0.65, 1.3],
            size: [1.4, 3.2],
            gravity: -50,
            drag: 1.6,
            jitter: rect.width,
          });
          scheduleCeremony(35, shed);
        };
        shed();
      }
    });

    scheduleCeremony(5620, () => {
      cardEl?.classList.remove('foil', 'dissolve');
      sound.playReveal(4);
      fx.ripples(cx, cy, FX_PALETTES.holo, 6, big * 1.05, 2.3, 0.2);
      fx.floatDots(cx, cy, 4, 80, 360);
      fx.shardBurst(cx, cy, 24);
      fx.petalRain(42);
      scheduleCeremony(700, () => fx.petalRain(22));
      singleCeremonyLive = null;
    });

    scheduleCeremony(7800, () => dimTo(0));
  }

  const modals = new ModalHost(modalRoot, {
    onChanged: () => {
      sound.setEnabled(engine.getSave().settings.soundEnabled);
      fx.setReducedMotion(engine.getSave().settings.reducedMotion);
      renderAll();
    },
    onShowCard: (card, snapIndex) => {
      openSingleCard(card, snapIndex, engine.computeScore(card, snapIndex), activeTab === 'reveal' ? 'home' : activeTab);
    },
    onToast: showToast,
  });

  function moduleBadgeFor(moduleId: string): { label: string; color: string } {
    return engine.getAllManifests().find((m) => m.id === moduleId)?.badge ?? { label: '史实', color: '#a7772f' };
  }

  function ensureValidSelectedPack(): PackDefinition | undefined {
    const available = engine.getAvailablePacks();
    if (available.length === 0) return undefined;
    const current = available.find((p) => p.id === selectedPackId);
    if (current && engine.getPackCount(current.id) > 0) return current;
    const ownedFirst = available.find((p) => engine.getPackCount(p.id) > 0);
    if (ownedFirst) {
      selectedPackId = ownedFirst.id;
      return ownedFirst;
    }
    const fallback = current ?? available[0];
    selectedPackId = fallback.id;
    return fallback;
  }

  function renderTopBar(): void {
    const soundOn = engine.getSave().settings.soundEnabled;
    topBar.innerHTML = `
      <div class="tools">
        <button type="button" class="icon-button" id="soundButton" aria-label="${soundOn ? '关闭音效' : '开启音效'}" title="${soundOn ? '关闭音效' : '开启音效'}">
          ${icon(soundOn ? 'sound' : 'mute')}
        </button>
      </div>
    `;
    topBar.querySelector('#soundButton')?.addEventListener('click', () => {
      const next = !engine.getSave().settings.soundEnabled;
      engine.setSoundEnabled(next);
      sound.setEnabled(next);
      if (next) sound.playClick();
      renderTopBar();
    });
  }

  function renderSharedDock(): void {
    const isTab = activeTab !== 'reveal';
    sharedDock.hidden = !isTab;
    if (!isTab) return;

    const stats = engine.getCollectionStats();
    const vis = engine.getVisualMode();
    const hasSupply = engine.hasUnclaimedFreeOffers();

    sharedDock.innerHTML = `
      <nav class="home-entries" aria-label="主导航">
        <button type="button" class="entry ${activeTab === 'home' ? 'selected' : ''}" data-tab="home">
          <span class="entry-icon">${ENTRY_ICONS.home}</span><span>主页</span>
        </button>
        <button type="button" class="entry ${activeTab === 'binder' ? 'selected' : ''}" data-tab="binder">
          <span class="entry-icon">${ENTRY_ICONS.binder}</span><span>图鉴</span>
        </button>
        <button type="button" class="entry ${activeTab === 'trophies' ? 'selected' : ''}" data-tab="trophies">
          <span class="entry-icon">${ENTRY_ICONS.trophy}</span><span>奖杯</span>
        </button>
        <button type="button" class="entry ${activeTab === 'market' ? 'selected' : ''}" data-tab="market">
          <span class="entry-icon">${ENTRY_ICONS.market}${hasSupply ? '<em class="entry-dot" aria-hidden="true"></em>' : ''}</span><span>商店</span>
        </button>
      </nav>
      <div class="home-foot">
        <div class="foot-left">
          <button type="button" class="about-button" id="dockAboutBtn" aria-label="关于与模块" title="关于、视觉模式与可插拔模块">${icon('info')}</button>
          <button type="button" class="about-button" id="dockSaveBtn" aria-label="存档数据" title="存档导入 / 导出">${icon('file')}</button>
          <button type="button" class="lang-button ${vis === 'silhouette' ? 'on' : ''}" id="dockVisBtn" title="一键切换原图/海军剪影">
            ${vis === 'auto' ? '原图' : '剪影'}
          </button>
        </div>
        <p class="counter">已收集 <strong>${stats.ownedCards}</strong> / ${stats.totalCards}</p>
        <button type="button" class="lang-button gift-button" id="dockGiftBtn" aria-label="礼物">
          <span class="gift-color-icon">${ENTRY_ICONS.gift}</span><span>礼物</span>
        </button>
      </div>
    `;

    sharedDock.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        clearCeremony();
        revealDeck = null;
        revealBatch = null;
        singleDetail = null;
        activeTab = btn.dataset.tab as TabView;
        mainView.scrollTop = 0;
        renderAll();
      });
    });

    sharedDock.querySelector('#dockAboutBtn')?.addEventListener('click', () => {
      sound.playClick();
      modals.openModulesModal(engine);
    });

    sharedDock.querySelector('#dockSaveBtn')?.addEventListener('click', () => {
      sound.playClick();
      modals.openSaveModal(engine);
    });

    sharedDock.querySelector('#dockVisBtn')?.addEventListener('click', () => {
      sound.playClick();
      const next = engine.getVisualMode() === 'auto' ? 'silhouette' : 'auto';
      engine.setVisualMode(next);
      renderAll();
      showToast(next === 'auto' ? '已切换：原图优先（无图自动剪影）' : '已切换：海军识别剪影蓝图模式');
    });

    sharedDock.querySelector('#dockGiftBtn')?.addEventListener('click', () => {
      sound.playClick();
      modals.openGiftModal(engine);
    });
  }

  function destroyPackStage(): void {
    const existingTray = mainView.querySelector<HTMLElement>('#tray');
    if (existingTray) {
      savedTrayScrollLeft = existingTray.scrollLeft;
    }
    if (trayCleanup) {
      trayCleanup();
      trayCleanup = null;
    }
    if (packRenderer) {
      packRenderer.destroy();
      packRenderer = null;
    }
  }

  function performOpenPack(pack: PackDefinition, count: number): void {
    try {
      sound.playTearStart();
      const outcome = engine.openPack(pack.id, count);
      revealAnimate = true;

      if (outcome.newlyUnlockedSynergies.length > 0) {
        showToast(`激活羁绊：${outcome.newlyUnlockedSynergies.map((s) => s.definition.name).join('、')}！（+${outcome.newlyUnlockedSynergies.length * 15} 星辰）`);
      } else if (outcome.shopLeveledUp) {
        sound.playLevelUp();
        showToast(`商店升级至 Lv.${engine.getShopState().level}！已解锁新折扣与货架权益`);
      } else if (outcome.leveledUp > 0) {
        sound.playLevelUp();
        showToast(`等级提升至 Lv.${engine.getSave().player.level}！获赠升级宝箱！`);
      }

      if (count === 1) {
        const first = outcome.items[0];
        revealBatch = null;
        revealDeck = {
          packId: pack.id,
          packName: pack.name,
          items: outcome.items,
          index: 0,
          totalNew: outcome.items.filter((it) => it.isNew).length,
          leveledUp: outcome.leveledUp,
          stardustEarned: outcome.stardustEarned,
        };
        returnTabAfterDetail = 'home';
        singleDetail = {
          card: first.card,
          snapIndex: first.snapshotIndex,
          score: first.score,
          isNew: first.isNew,
          triggeredPity: first.triggeredPity,
          stardustRefund: first.stardustRefund,
        };
      } else {
        const reduced = engine.getSave().settings.reducedMotion;
        const bestTier = Math.max(...outcome.items.map((it) => it.card.rarity)) as RarityTier;
        revealDeck = null;
        revealBatch = {
          packId: pack.id,
          packName: pack.name,
          packCount: count,
          items: outcome.items,
          totalNew: outcome.items.filter((it) => it.isNew).length,
          leveledUp: outcome.leveledUp,
          stardustEarned: outcome.stardustEarned,
          bestTier,
          up: outcome.items.map(() => reduced),
          phase: reduced ? 'done' : 'beam',
          next: 0,
          waiting: -1,
        };
        singleDetail = null;
        returnTabAfterDetail = 'home';
      }

      activeTab = 'reveal';
      mainView.scrollTop = 0;
      renderAll();
    } catch (err) {
      showToast((err as Error).message);
      packRenderer?.resetTear();
    }
  }

  function renderHomeView(): void {
    destroyPackStage();
    const pack = ensureValidSelectedPack();
    if (!pack) {
      mainView.innerHTML = '<section id="homeView"><p style="margin:40px auto;color:var(--dim);">当前没有可用卡包。</p></section>';
      return;
    }

    const save = engine.getSave();
    const stats = engine.getCollectionStats();
    const owned = engine.getPackCount(pack.id);
    const maxBatch = Math.min(10, Math.max(1, owned));
    if (batchCount > maxBatch) batchCount = maxBatch;

    const cellsHtml = Array.from({ length: LEVEL_CELLS }, (_, i) => `<i class="${i < save.player.expCells ? 'on' : ''}"></i>`).join('');

    const batchBtns = [1, 2, 5, 10]
      .map((n) => {
        const disabled = owned < n;
        const on = batchCount === n && !disabled;
        const label = n === 1 ? '单开' : `${n}连`;
        return `<button type="button" class="multi-btn ${on ? 'on' : ''}" data-batch="${n}" ${disabled ? 'disabled' : ''}>${label}</button>`;
      })
      .join('');

    const ownedPacks = engine.getAvailablePacks().filter((p) => engine.getPackCount(p.id) > 0);
    const trayHtml = ownedPacks
      .map((p) => {
        const c = engine.getPackCount(p.id);
        const thumbUrl = getPackThumbDataUrl(p);
        return `
          <button type="button" class="tray-pack ${p.id === pack.id ? 'selected' : ''}" data-pick-pack="${p.id}" title="${escapeHtml(p.name)} (${c}包)">
            <span class="tray-art"><img src="${thumbUrl}" alt="${escapeHtml(p.name)}" draggable="false" /></span>
            <span class="tray-count notranslate" translate="no">×${c}</span>
          </button>
        `;
      })
      .join('');

    const totalOpenCards = batchCount * pack.cardsPerPack;

    mainView.innerHTML = `
      <section id="homeView" aria-labelledby="gameTitle">
        <div class="intro">
          <h1 id="gameTitle"><span class="number">沧海</span>图志</h1>
          <p class="tagline">揽三千年帆影与名舰 · 共 ${stats.totalCards} 张</p>
        </div>

        <div class="level-row">
          <b class="level-num notranslate" translate="no">Lv.${save.player.level}</b>
          <button type="button" class="level-info notranslate" translate="no" id="levelInfo" aria-label="抽卡概率">i</button>
          <div class="level-bar" aria-hidden="true">${cellsHtml}</div>
          <button type="button" class="level-chest ${save.player.pendingChests > 0 ? 'has' : ''}" id="levelChest" aria-label="升级宝箱（点击一键领取全部）" title="${save.player.pendingChests > 0 ? `点击一键开启全部 ${save.player.pendingChests} 个宝箱` : '升级宝箱'}">
            ${CHEST_SVG}
            ${save.player.pendingChests > 0 ? `<i class="chest-badge notranslate" translate="no">${save.player.pendingChests}</i>` : ''}
          </button>
        </div>

        <div class="stage ${owned <= 0 ? 'no-packs' : ''}" id="stage">
          <b class="pile-count notranslate" translate="no">×${owned}</b>
          <div class="pack-shadow"></div>
          <div class="pack-wrap" id="packWrap">
            <canvas id="pack3d" aria-hidden="true"></canvas>
            <button type="button" class="pouch" id="pouch" aria-label="点击开包，或向右拖动封口">
              <span class="mouth" aria-hidden="true"></span>
              <i class="hint" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <p class="pack-caption"><strong>${escapeHtml(pack.name)}</strong>${batchCount > 1 ? `已选 ${batchCount} 包 · 共 ${totalOpenCards} 张` : escapeHtml(pack.subtitle)}</p>

        <div class="multi-row">
          ${batchBtns}
        </div>

        ${
          ownedPacks.length > 0
            ? `<div class="tray-wrap">
                <button type="button" class="tray-arrow" id="trayPrev" aria-label="向左滑动卡包槽">‹</button>
                <div class="tray-shell">
                  <div class="tray" id="tray" role="list" aria-label="已拥有的卡包">
                    ${trayHtml}
                  </div>
                </div>
                <button type="button" class="tray-arrow" id="trayNext" aria-label="向右滑动卡包槽">›</button>
              </div>`
            : `<p class="tray-empty-hint">当前暂无已拥有的卡包，请前往底栏「商店」获取</p>`
        }
      </section>
    `;

    const trayEl = mainView.querySelector<HTMLElement>('#tray');
    const trayPrev = mainView.querySelector<HTMLButtonElement>('#trayPrev');
    const trayNext = mainView.querySelector<HTMLButtonElement>('#trayNext');
    let suppressTrayClick = false;

    if (trayEl) {
      if (savedTrayScrollLeft > 0) {
        trayEl.scrollLeft = savedTrayScrollLeft;
      }

      const updateTrayArrows = () => {
        savedTrayScrollLeft = trayEl.scrollLeft;
        if (trayPrev) trayPrev.disabled = trayEl.scrollLeft <= 2;
        if (trayNext) trayNext.disabled = trayEl.scrollLeft + trayEl.clientWidth >= trayEl.scrollWidth - 2;
      };

      // 1. Mouse wheel horizontal scroll on PC
      trayEl.addEventListener(
        'wheel',
        (e) => {
          if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) && e.deltaY !== 0) {
            e.preventDefault();
            trayEl.scrollLeft += e.deltaY;
            updateTrayArrows();
          }
        },
        { passive: false },
      );

      trayEl.addEventListener('scroll', updateTrayArrows, { passive: true });

      // 2. Left / right arrow nudge buttons
      trayPrev?.addEventListener('click', () => {
        trayEl.scrollBy({ left: -210, behavior: 'smooth' });
      });
      trayNext?.addEventListener('click', () => {
        trayEl.scrollBy({ left: 210, behavior: 'smooth' });
      });

      // 3. Mouse drag-to-scroll on PC (leaves touch pan-x native)
      let dragging = false;
      let dragStartX = 0;
      let dragStartScroll = 0;

      trayEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        dragging = true;
        suppressTrayClick = false;
        dragStartX = e.clientX;
        dragStartScroll = trayEl.scrollLeft;
        trayEl.classList.add('grabbing');
      });

      const onWinMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - dragStartX;
        if (Math.abs(dx) > 6) suppressTrayClick = true;
        if (suppressTrayClick) {
          trayEl.scrollLeft = dragStartScroll - dx;
          updateTrayArrows();
        }
      };

      const onWinUp = () => {
        if (!dragging) return;
        dragging = false;
        trayEl.classList.remove('grabbing');
        window.setTimeout(() => {
          suppressTrayClick = false;
        }, 40);
      };

      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);
      trayCleanup = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
      };

      requestAnimationFrame(updateTrayArrows);
    }

    const canvas = mainView.querySelector<HTMLCanvasElement>('#pack3d')!;
    const pouch = mainView.querySelector<HTMLButtonElement>('#pouch')!;
    const packWrap = mainView.querySelector<HTMLElement>('#packWrap')!;
    const hintEl = pouch.querySelector<HTMLElement>('.hint');

    packRenderer = new PackStageRenderer(
      canvas,
      {
        onTearProgress: (p) => {
          packWrap.style.setProperty('--tear', `${(p * 100).toFixed(1)}%`);
          packWrap.style.setProperty('--shine', Math.min(1, p * 2.8).toFixed(3));
          if (hintEl) hintEl.style.opacity = p > 0.05 ? '0' : '';
        },
        onTearComplete: () => {
          if (engine.getPackCount(pack.id) >= batchCount) {
            performOpenPack(pack, batchCount);
          } else {
            showToast('该卡包余量不足，请前往底栏「商店」获取卡包！');
            packRenderer?.resetTear();
            packWrap.style.setProperty('--tear', '0%');
            packWrap.style.setProperty('--shine', '0');
            if (hintEl) hintEl.style.opacity = '';
          }
        },
      },
      pouch,
    );
    packRenderer.setPack(pack, batchCount);

    mainView.querySelector('#levelInfo')?.addEventListener('click', () => {
      sound.playClick();
      modals.openOddsModal(engine, pack.id);
    });

    mainView.querySelector('#levelChest')?.addEventListener('click', () => {
      const pendingCount = engine.getSave().player.pendingChests;
      if (pendingCount <= 0) {
        showToast('每攒满 10 格经验升级，即可获赠 1 个稀有卡包宝箱！');
        return;
      }
      const wonList = engine.openAllPendingChests();
      if (wonList.length > 0) {
        sound.playLevelUp();
        fx.burst(window.innerWidth * 0.5, 110, 3);
        selectedPackId = wonList[0].pack.id;
        const totalGot = wonList.reduce((sum, w) => sum + w.qty, 0);
        const detailText = wonList
          .slice(0, 3)
          .map((w) => `「${w.pack.name}」×${w.qty}`)
          .join('、');
        const tail = wonList.length > 3 ? ` 等共 ${totalGot} 包` : '';
        showToast(`已开启全部 ${pendingCount} 个宝箱！获得 ${detailText}${tail}`);
        renderAll();
      }
    });

    mainView.querySelectorAll<HTMLElement>('[data-batch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        batchCount = Number(btn.dataset.batch) || 1;
        renderHomeView();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-pick-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (suppressTrayClick) return;
        sound.playClick();
        selectedPackId = btn.dataset.pickPack!;
        batchCount = 1;
        renderHomeView();
      });
    });
  }

  function openSingleCard(
    card: NavalCard,
    snapIndex: number,
    score: number,
    backTo: TabView,
    isNew = false,
    triggeredPity: 'none' | 'SR' | 'SSR' | 'UR' = 'none',
  ): void {
    if (backTo !== 'reveal') {
      revealBatch = null;
      revealDeck = null;
    }
    revealAnimate = false;
    returnTabAfterDetail = backTo;
    singleDetail = { card, snapIndex, score, isNew, triggeredPity };
    activeTab = 'reveal';
    mainView.scrollTop = 0;
    renderAll();
  }

  function renderBatchGridView(): void {
    if (!revealBatch) {
      activeTab = 'home';
      renderAll();
      return;
    }

    const batch = revealBatch;
    const isDoneInitial = batch.phase === 'done';

    const tierStatsHtml = ([4, 3, 2, 1, 0] as RarityTier[])
      .map((tier) => {
        const subset = batch.items.filter((it) => it.card.rarity === tier);
        if (subset.length === 0) return '';
        const newCnt = subset.filter((it) => it.isNew).length;
        const r = RARITIES[tier];
        return `
          <span class="batch-tier-stat notranslate" translate="no">
            <span class="rarity ${r.key}">${r.key}</span>
            <b>${subset.length}</b>
            ${newCnt > 0 ? `<em class="batch-new-cnt">新${newCnt}</em>` : ''}
          </span>
        `;
      })
      .join('');

    const dupCount = batch.items.length - batch.totalNew;
    const metaText = [
      batch.totalNew > 0 ? `新收录 ${batch.totalNew} 张` : '',
      batch.stardustEarned > 0
        ? `重复的卡换回 ${batch.stardustEarned} 星辰`
        : dupCount > 0
          ? `重复 ${dupCount} 张`
          : '',
      batch.leveledUp > 0 ? `升级至 Lv.${engine.getSave().player.level}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const cardsHtml = batch.items
      .map((item, idx) => {
        const grade = RARITIES[item.card.rarity].key;
        const badge = moduleBadgeFor(item.card.moduleId);
        const pillText = item.isNew
          ? '新收录'
          : item.stardustRefund && item.stardustRefund > 0
            ? `+${item.stardustRefund} 星辰`
            : `${item.score}分`;
        const isUp = batch.up[idx];
        return `
          <button type="button" class="batch-card ${grade} ${isUp ? 'up' : 'down'}" data-batch-idx="${idx}" style="--i:${idx}">
            <span class="bc-flip">
              <span class="bc-face rarity-frame ${grade}">
                <span class="batch-media-wrap">
                  ${renderCardMediaHtml(item.card, engine.getVisualMode(), badge, 'tile')}
                  <span class="batch-pill notranslate ${item.isNew ? 'is-new' : item.stardustRefund ? 'is-dust' : ''}" translate="no">${pillText}</span>
                </span>
                ${item.card.rarity >= 3 ? '<span class="bc-holo" aria-hidden="true"></span>' : ''}
                <span class="batch-card-name" title="${escapeHtml(item.card.name)}">${escapeHtml(item.card.name)}</span>
              </span>
              <span class="bc-back" aria-hidden="true">
                <span class="bc-back-emblem">${item.card.rarity >= 4 ? '✦' : '⚓'}</span>
                <b>${item.card.rarity >= 3 ? '点击揭晓' : ''}</b>
              </span>
            </span>
            <span class="bc-glow" aria-hidden="true"></span>
          </button>
        `;
      })
      .join('');

    const pack = engine.getPackById(batch.packId);
    const remainingOwned = pack ? engine.getPackCount(pack.id) : 0;
    const canAgain = Boolean(pack && remainingOwned >= batch.packCount);

    mainView.innerHTML = `
      <section class="batch-view ${isDoneInitial ? '' : 'batch-pre'}" id="batchView" aria-label="连开结果总览">
        <p class="batch-title-live" id="batchLiveTitle" ${isDoneInitial ? 'hidden' : ''}>${escapeHtml(batch.packName)} · ${batch.packCount}包 ${batch.items.length}张</p>
        <div class="batch-summary" id="batchSummary" ${isDoneInitial ? '' : 'hidden'}>
          <p class="batch-summary-title">开了 ${batch.packCount} 包 · ${batch.items.length} 张卡</p>
          <div class="batch-rarity-row">${tierStatsHtml}</div>
          <p class="batch-meta-line">${escapeHtml(batch.packName)}${metaText ? ` · ${metaText}` : ''}</p>
        </div>

        <div class="batch-grid" id="batchGrid">${cardsHtml}</div>
        <p class="batch-hint" id="batchHint">${isDoneInitial ? '点卡片查看详情' : '点击跳过动画'}</p>

        <div class="batch-actions">
          <button type="button" class="back" id="batchBackHome">${icon('back')}<span>返回开包</span></button>
          <button type="button" class="batch-skip" id="batchSkipBtn" ${isDoneInitial ? 'hidden' : ''}>跳过</button>
          <button type="button" class="primary" id="batchAgainBtn" ${isDoneInitial ? '' : 'hidden'}>
            <span class="lead">${icon('star')}</span>
            <span>${canAgain ? `再来 ${batch.packCount} 包` : '返回补领卡包'}</span>
            <span class="arrow">${icon('arrow')}</span>
          </button>
        </div>
      </section>
    `;

    const batchViewEl = mainView.querySelector<HTMLElement>('#batchView')!;
    const gridEl = mainView.querySelector<HTMLElement>('#batchGrid')!;
    const liveTitleEl = mainView.querySelector<HTMLElement>('#batchLiveTitle')!;
    const summaryEl = mainView.querySelector<HTMLElement>('#batchSummary')!;
    const hintEl = mainView.querySelector<HTMLElement>('#batchHint')!;
    const skipBtn = mainView.querySelector<HTMLButtonElement>('#batchSkipBtn')!;
    const againBtn = mainView.querySelector<HTMLButtonElement>('#batchAgainBtn')!;

    const tileAt = (idx: number) => gridEl.children[idx] as HTMLElement | undefined;

    const syncBatchChrome = () => {
      const done = batch.phase === 'done';
      liveTitleEl.hidden = done;
      summaryEl.hidden = !done;
      skipBtn.hidden = done;
      againBtn.hidden = !done;
      hintEl.textContent =
        batch.phase === 'wait'
          ? '点击发光卡背揭晓 SSR / UR'
          : done
            ? '点卡片查看详情'
            : '点一下跳过';
    };

    const startBatchAmbience = () => {
      if (engine.getSave().settings.reducedMotion) return;
      if (!batch.items.some((it) => it.card.rarity >= 3)) return;
      let wait = 0;
      fx.addHook((dt) => {
        if (revealBatch !== batch || activeTab !== 'reveal' || singleDetail || batch.phase !== 'done') return false;
        if ((wait -= dt) > 0) return true;
        wait = 0.24;
        const rareIdxs = batch.items.map((it, idx) => (it.card.rarity >= 3 ? idx : -1)).filter((x) => x >= 0);
        const pick = rareIdxs[Math.floor(Math.random() * rareIdxs.length)];
        const tile = tileAt(pick);
        if (!tile) return true;
        const r = tile.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return true;
        const x = r.left + Math.random() * r.width;
        const y = r.top + Math.random() * r.height * 0.9;
        const tier = batch.items[pick].card.rarity;
        if (Math.random() < 0.45) {
          fx.emit(x, y, 1, {
            colors: FX_PALETTES.sakura,
            angle: Math.PI / 2,
            spread: 1.2,
            speed: [10, 38],
            life: [1.5, 2.3],
            size: [1.6, 2.4],
            gravity: 30,
            drag: 1,
            shape: 'petal',
          });
        } else {
          fx.emit(x, y, 1, {
            colors: tier === 4 ? FX_PALETTES.prism : FX_PALETTES.gold,
            spread: Math.PI * 2,
            speed: [8, 30],
            life: [1.1, 1.9],
            size: [1.2, 2.2],
            gravity: -24,
            drag: 1,
            shape: tier === 4 ? 'shard' : null,
          });
        }
        return true;
      });
    };

    const finishBatch = () => {
      if (revealBatch !== batch) return;
      batch.phase = 'done';
      batch.waiting = -1;
      batch.next = batch.items.length;
      syncBatchChrome();
      if (batch.bestTier === 4) raysEl?.classList.add('go');
      startBatchAmbience();
    };

    const burstTile = (idx: number, big = true) => {
      const it = batch.items[idx];
      const tile = tileAt(idx);
      if (!tile || !it) return;
      tile.classList.remove('landed');
      void tile.offsetWidth;
      tile.classList.add('landed');
      const r = tile.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const maxDim = Math.max(window.innerWidth, window.innerHeight);
      if (it.card.rarity === 4) {
        fx.ripples(x, y, FX_PALETTES.holo, big ? 4 : 2, maxDim * (big ? 0.65 : 0.38), 1.5, 0.16);
        fx.shardBurst(x, y, big ? 22 : 12);
        fx.emit(x, y, big ? 38 : 18, {
          colors: FX_PALETTES.holo,
          spread: Math.PI * 2,
          speed: [60, 300],
          life: [0.7, 1.3],
          size: [1.4, 3.2],
          gravity: -25,
          drag: 2,
          jitter: r.width * 0.5,
        });
        fx.petalRain(big ? 18 : 10);
      } else {
        fx.ripples(x, y, FX_PALETTES.gold, big ? 3 : 2, maxDim * (big ? 0.48 : 0.28), 1.35, 0.18);
        fx.emit(x, y, big ? 32 : 16, {
          colors: FX_PALETTES.gold,
          spread: Math.PI * 2,
          speed: [60, 280],
          life: [0.6, 1.2],
          size: [1.1, 2.8],
          gravity: 55,
          drag: 2,
          jitter: r.width * 0.5,
        });
        fx.shardBurst(x, y, big ? 8 : 5);
        if (big) fx.petalRain(8);
      }
    };

    const flipTile = (idx: number, quiet = false) => {
      const it = batch.items[idx];
      const tile = tileAt(idx);
      if (!tile || !it) return;
      batch.up[idx] = true;
      tile.classList.remove('down', 'waiting');
      tile.classList.add('up');
      if (quiet) return;
      if (it.card.rarity >= 2) {
        sound.playBloop(it.card.rarity);
      } else {
        sound.playFlip();
      }
      if (it.card.rarity === 2) {
        // SR violet ring flash + violet sparkles
        tile.classList.remove('sr-glow');
        void tile.offsetWidth;
        tile.classList.add('sr-glow');
        const r = tile.getBoundingClientRect();
        fx.emit(r.left + r.width / 2, r.top + r.height / 2, 14, {
          colors: FX_PALETTES.tier[2],
          spread: Math.PI * 2,
          speed: [45, 145],
          life: [0.38, 0.72],
          size: [1.3, 2.7],
          gravity: -20,
          drag: 2.1,
          jitter: r.width * 0.45,
        });
      }
    };

    const showFeatureCard = (item: DrawResultItem) => {
      if (!tenFeatureEl) return;
      const grade = RARITIES[item.card.rarity].key;
      const box = tenFeatureEl.querySelector<HTMLElement>('.tf-card');
      if (!box) return;
      box.getAnimations?.().forEach((a) => a.cancel());
      box.className = `tf-card rarity-frame ${grade}`;
      const badge = moduleBadgeFor(item.card.moduleId);
      const sub = `${ERAS[item.card.era].label} · ${FACTIONS[item.card.faction].short} · ${item.score}分`;
      box.innerHTML = `
        <div class="tf-art">${renderCardMediaHtml(item.card, engine.getVisualMode(), badge, 'tile')}</div>
        <div class="tf-name"><span class="rarity notranslate ${grade}" translate="no">${grade}</span><b>${escapeHtml(item.card.name)}</b></div>
        <small class="tf-work">${escapeHtml(sub)}</small>
      `;
      tenFeatureEl.className = `ten-feature shade ${grade}`;
      void tenFeatureEl.offsetWidth;
      tenFeatureEl.classList.add('go');
    };

    const flyFeatureToTile = (idx: number, then: () => void) => {
      const box = tenFeatureEl?.querySelector<HTMLElement>('.tf-card');
      const tile = tileAt(idx);
      if (!tenFeatureEl || !box || !tile || typeof box.animate !== 'function') {
        clearFeatureOverlay();
        then();
        return;
      }
      const a = box.getBoundingClientRect();
      const b = tile.getBoundingClientRect();
      const k = b.width / Math.max(1, a.width);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      tenFeatureEl.classList.add('leaving');
      box.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: 0.25 },
        ],
        { duration: 360, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' },
      );
      scheduleCeremony(360, () => {
        clearFeatureOverlay();
        then();
      });
    };

    const flipNext = () => {
      if (revealBatch !== batch || batch.phase !== 'flip') return;
      while (batch.next < batch.items.length && batch.up[batch.next]) batch.next++;
      const idx = batch.next;
      if (idx >= batch.items.length) {
        finishBatch();
        return;
      }
      const it = batch.items[idx];
      if (it.card.rarity >= 3) {
        batch.phase = 'wait';
        batch.waiting = idx;
        const tile = tileAt(idx);
        tile?.classList.add('waiting');
        tile?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        sound.playBloop(it.card.rarity);
        syncBatchChrome();
        return;
      }
      flipTile(idx);
      batch.next = idx + 1;
      scheduleCeremony(batch.items.length > 10 ? 58 : 115, flipNext);
    };

    const revealRareTile = (idx: number) => {
      const it = batch.items[idx];
      const tile = tileAt(idx);
      if (!it || !tile) return;
      batch.phase = 'show';
      batch.waiting = -1;
      syncBatchChrome();
      tile.classList.remove('waiting');
      tile.classList.add('charging');

      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.45;
      const big = Math.max(window.innerWidth, window.innerHeight);

      const landAfter = (ms: number) => {
        scheduleCeremony(ms, () => {
          flyFeatureToTile(idx, () => {
            tile.classList.remove('charging');
            flipTile(idx, true);
            burstTile(idx, true);
            batch.phase = 'flip';
            batch.next = idx + 1;
            scheduleCeremony(220, flipNext);
          });
        });
      };

      if (it.card.rarity === 3) {
        // SSR: golden aurora sweep -> flash + golden center spotlight + shards & petals -> fly into slot
        sound.playSsrIntro();
        fx.band(FX_PALETTES.gold, { duration: 1.5, thick: 0.8, amp: 20, alpha: 0.48 });
        scheduleCeremony(340, () => {
          showFeatureCard(it);
          fireFlash(3);
          fx.ripples(cx, cy, FX_PALETTES.gold, 3, big * 0.68, 1.55, 0.18);
          fx.emit(cx, cy, 56, {
            colors: FX_PALETTES.gold,
            spread: Math.PI * 2,
            speed: [80, 400],
            life: [0.75, 1.5],
            size: [1.2, 3.1],
            gravity: 40,
            drag: 2,
            jitter: 60,
          });
          fx.shardBurst(cx, cy, 10);
          fx.petalRain(12);
        });
        landAfter(1750);
        return;
      }

      // UR: dark veil -> 4 rainbow heartbeat pulses -> black speed-line historic quote cut-in -> rainbow explosion + spotlight -> fly into slot
      sound.playUrBuild();
      if (tenFeatureEl) {
        tenFeatureEl.className = 'ten-feature UR';
        void tenFeatureEl.offsetWidth;
        tenFeatureEl.classList.add('shade');
      }
      [0, 620, 1200, 1620].forEach((d, k) =>
        scheduleCeremony(d + 280, () => fx.ripples(cx, cy, [FX_PALETTES.holo[k % 6]], 1, big * (0.34 + k * 0.1), 0.9, 0)),
      );
      scheduleUrCutin(it.card, it.snapshotIndex, 0);
      scheduleCeremony(2220, () => {
        hideCutin();
        sound.playUrDrop();
        fireFlash(4);
        showFeatureCard(it);
        fx.ripples(cx, cy, FX_PALETTES.holo, 6, big * 1.05, 2.1, 0.16);
        fx.shardBurst(cx, cy, 28);
        fx.emit(cx, cy, 84, {
          colors: FX_PALETTES.holo,
          spread: Math.PI * 2,
          speed: [110, 580],
          life: [0.85, 1.7],
          size: [1.4, 3.8],
          gravity: 30,
          drag: 1.8,
          jitter: 40,
        });
        fx.band(FX_PALETTES.holo, { duration: 2.3, thick: 0.85, amp: 24, alpha: 0.55 });
        fx.petalRain(36);
        scheduleCeremony(650, () => fx.petalRain(18));
      });
      landAfter(3950);
    };

    const skipBatchCeremony = () => {
      if (revealBatch !== batch || batch.phase === 'done') return;
      if (batch.phase === 'highlight') {
        clearCeremonyTimers();
        batch.items.forEach((_, idx) => {
          if (!batch.up[idx]) flipTile(idx, true);
        });
        finishBatch();
        return;
      }
      clearCeremonyTimers();
      hideCutin();
      if (tenBeamEl) tenBeamEl.className = 'ten-beam';
      clearFeatureOverlay();
      fx.clear();
      batchViewEl.classList.remove('batch-pre');
      for (let i = 0; i < gridEl.children.length; i++) {
        const tile = gridEl.children[i] as HTMLElement;
        tile.getAnimations?.().forEach((a) => a.finish());
        tile.classList.remove('waiting', 'charging');
      }
      const rarePending: number[] = [];
      batch.items.forEach((it, idx) => {
        if (batch.up[idx]) return;
        if (it.card.rarity >= 3) rarePending.push(idx);
        else flipTile(idx, true);
      });
      if (rarePending.length === 0) {
        finishBatch();
        return;
      }
      batch.phase = 'highlight';
      syncBatchChrome();
      rarePending.forEach((idx, k) => {
        scheduleCeremony(140 + k * 460, () => {
          flipTile(idx, true);
          burstTile(idx, false);
          sound.playReveal(batch.items[idx].card.rarity);
        });
      });
      scheduleCeremony(140 + rarePending.length * 460 + 220, finishBatch);
    };

    const startFlyIn = () => {
      if (revealBatch !== batch) return;
      batch.phase = 'fly';
      tenBeamEl?.classList.add('out');
      batchViewEl.classList.remove('batch-pre');
      const tiles = Array.from(gridEl.children) as HTMLElement[];
      const rects = tiles.map((t) => t.getBoundingClientRect());
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.45;
      const stagger = 58 * Math.min(1, 10 / Math.max(1, tiles.length));
      const flyDur = 480;

      tiles.forEach((tile, i) => {
        const r = rects[i];
        const dx = cx - (r.left + r.width / 2);
        const dy = cy - (r.top + r.height / 2);
        const turn = ((i % 5) - 2) * 8;
        const delay = i * stagger;
        if (typeof tile.animate === 'function') {
          tile.animate(
            [
              { transform: `translate(${dx}px,${dy}px) scale(.3) rotate(${turn}deg)`, opacity: 0 },
              { opacity: 1, offset: 0.2 },
              { transform: 'translate(0,-6px) scale(1.06) rotate(0deg)', offset: 0.72 },
              { transform: 'translate(0,2px) scale(.97)', offset: 0.88 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: flyDur, delay, easing: 'cubic-bezier(.22,.7,.3,1)', fill: 'backwards' },
          );
        }
        scheduleCeremony(delay + flyDur * 0.72, () => {
          sound.playClick();
          const q = tile.getBoundingClientRect();
          fx.emit(q.left + q.width / 2, q.bottom, 4, {
            colors: FX_PALETTES.beam[batch.items[i].card.rarity],
            angle: -Math.PI / 2,
            spread: 2.4,
            speed: [30, 105],
            life: [0.28, 0.55],
            size: [1, 2],
            gravity: 200,
            drag: 2,
          });
        });
      });

      scheduleCeremony((tiles.length - 1) * stagger + flyDur + 160, () => {
        if (tenBeamEl) tenBeamEl.className = 'ten-beam';
        batch.phase = 'flip';
        flipNext();
      });
    };

    const startBeam = () => {
      clearCeremony();
      const best = batch.bestTier;
      const cx = window.innerWidth / 2;
      const colors = FX_PALETTES.beam[best];
      if (tenBeamEl) {
        tenBeamEl.className = `ten-beam ${RARITIES[best].key}`;
        void tenBeamEl.offsetWidth;
        tenBeamEl.classList.add('go');
      }
      sound.playCharge();
      for (let k = 0; k < 6; k++) {
        scheduleCeremony(k * 88, () => {
          fx.emit(cx, window.innerHeight + 8, best >= 3 ? 14 : 9, {
            colors,
            angle: -Math.PI / 2,
            spread: 0.16,
            speed: [420, 880],
            life: [0.58, 1.05],
            size: [1.3, 3.2],
            gravity: -120,
            drag: 0.9,
            jitter: window.innerWidth * 0.08,
          });
        });
      }
      scheduleCeremony(560, () => {
        sound.playReveal(best);
        fx.ring(cx, window.innerHeight * 0.45, colors[0], Math.max(window.innerWidth, window.innerHeight) * 0.55, 1.05);
        if (best >= 3) fx.shardBurst(cx, window.innerHeight * 0.45, best === 4 ? 22 : 10, [160, 460]);
      });
      scheduleCeremony(680, startFlyIn);
    };

    // Expose active batch tap handler for skipping / revealing waiting SSR/UR
    activeBatchTapHandler = (target: EventTarget | null) => {
      if (revealBatch !== batch || batch.phase === 'done') return false;
      if (target instanceof HTMLElement && target.closest('#batchBackHome, #batchSkipBtn, #batchAgainBtn, #soundButton')) {
        return false;
      }
      if (batch.phase === 'wait' && batch.waiting >= 0) {
        revealRareTile(batch.waiting);
        return true;
      }
      skipBatchCeremony();
      return true;
    };

    mainView.querySelectorAll<HTMLElement>('[data-batch-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.batchIdx);
        if (batch.phase === 'wait' && idx === batch.waiting) {
          revealRareTile(idx);
          return;
        }
        if (!batch.up[idx]) return;
        sound.playClick();
        const it = batch.items[idx];
        if (it) {
          openSingleCard(it.card, it.snapshotIndex, it.score, 'reveal', it.isNew, it.triggeredPity);
        }
      });
    });

    skipBtn.addEventListener('click', () => {
      sound.playClick();
      skipBatchCeremony();
    });

    mainView.querySelector('#batchBackHome')?.addEventListener('click', () => {
      sound.playClick();
      clearCeremony();
      activeBatchTapHandler = null;
      revealBatch = null;
      singleDetail = null;
      activeTab = 'home';
      mainView.scrollTop = 0;
      renderAll();
    });

    againBtn.addEventListener('click', () => {
      sound.playClick();
      if (canAgain && pack) {
        performOpenPack(pack, batch.packCount);
      } else {
        clearCeremony();
        activeBatchTapHandler = null;
        revealBatch = null;
        singleDetail = null;
        activeTab = 'home';
        mainView.scrollTop = 0;
        renderAll();
      }
    });

    if (isDoneInitial) {
      if (batch.bestTier === 4) raysEl?.classList.add('go');
      startBatchAmbience();
    } else if (revealAnimate) {
      revealAnimate = false;
      startBeam();
    }
  }

  function renderRevealView(): void {
    activeBatchTapHandler = null;
    if (!singleDetail && revealBatch) {
      renderBatchGridView();
      return;
    }

    if (!singleDetail) {
      activeTab = 'home';
      renderAll();
      return;
    }

    const { card, snapIndex, score, isNew, triggeredPity } = singleDetail;
    const grade = RARITIES[card.rarity].key;
    const entry = engine.getSave().collection[card.id];
    const linked = card.linkedCardId ? engine.getCardById(card.linkedCardId) : undefined;
    const shouldCeremony = revealAnimate && !engine.getSave().settings.reducedMotion;
    const holdForBuild = shouldCeremony && card.rarity >= 2;

    const cardHtml = renderFullCardHtml({
      card,
      snapshotIndex: snapIndex,
      score,
      visualMode: engine.getVisualMode(),
      moduleBadge: moduleBadgeFor(card.moduleId),
      traitMap: engine.getTraitMap(),
      isFavorite: Boolean(entry?.favorite),
      isOwned: Boolean(entry),
      count: entry?.count ?? 0,
      isNew,
      triggeredPity,
      linkedCardName: linked?.name,
      animate: shouldCeremony && !holdForBuild,
      holdReveal: holdForBuild,
    });

    const isViewingDeckCard = Boolean(revealDeck && returnTabAfterDetail === 'home');
    const deck = isViewingDeckCard ? revealDeck : null;
    const deckTotal = deck ? deck.items.length : 1;
    const deckIdx = deck ? deck.index : 0;
    const remainingInDeck = deck ? Math.max(0, deckTotal - 1 - deckIdx) : 0;
    const showStack = Boolean(deck && remainingInDeck > 0);
    const stackLayers = Math.min(3, remainingInDeck);
    const stackHtml = showStack
      ? `<div class="card-stack" aria-hidden="true">${Array.from(
          { length: stackLayers },
          (_, k) => `<i class="stack-sheet" style="--d:${stackLayers - k}"></i>`,
        ).join('')}</div>`
      : '';

    const deckProgressHtml =
      deck && deckTotal > 1
        ? `<span class="result-progress notranslate" translate="no">${deckIdx + 1} / ${deckTotal}</span>`
        : '';

    const deckDotsHtml =
      deck && deckTotal > 1
        ? `<span class="again-dots" aria-hidden="true">${deck.items
            .map((_, i) => `<i class="${i <= deckIdx ? 'on' : ''}"></i>`)
            .join('')}</span>`
        : '';

    const primaryLabel = deck && remainingInDeck > 0 ? '下一张' : '返回开包';

    const backLabel =
      returnTabAfterDetail === 'reveal' && revealBatch
        ? '返回本轮结果'
        : returnTabAfterDetail === 'reveal' && revealDeck
          ? '返回当前开包'
          : returnTabAfterDetail === 'binder'
            ? '返回图鉴'
            : returnTabAfterDetail === 'market'
              ? '返回商店'
              : '返回开包';

    const shareRowHtml =
      returnTabAfterDetail === 'home'
        ? deck && deckTotal > 1 && remainingInDeck === 0
          ? `<div class="share-row">
               <button type="button" class="share-button" id="deckSummaryBtn"><span>本包汇总 (${deckTotal}张)</span></button>
             </div>`
          : ''
        : `<div class="share-row">
            <button type="button" class="share-button" data-action="inspect-specs">
              ${icon('specs')}<span>档案参数</span>
            </button>
            ${
              linked
                ? `<button type="button" class="share-button linked" data-action="jump-linked" data-card-id="${linked.id}">对照：${escapeHtml(linked.name)} ↔</button>`
                : ''
            }
            ${
              entry
                ? `<button type="button" class="share-button" data-action="open-share">${icon('share')}<span>分享卡片</span></button>`
                : ''
            }
          </div>`;

    mainView.innerHTML = `
      <section class="result ${holdForBuild ? 'ceremony-hold' : ''}" id="resultView" aria-label="海战档案卡">
        <div class="result-bar">
          <button type="button" class="back" id="resultBack">${icon('back')}<span>${backLabel}</span></button>
          ${deckProgressHtml}
          ${entry
        ? `<button type="button" class="icon-button favorite" id="favoriteButton" aria-label="收藏档案" aria-pressed="${entry.favorite ? 'true' : 'false'}">${icon('heart')}</button>`
        : '<span style="width:32px"></span>'
      }
        </div>

        <div class="card-stage ${grade} ${showStack ? 'with-stack' : ''}">
          <div class="pool" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="aura" aria-hidden="true"></div>
          ${stackHtml}
          ${cardHtml}
        </div>

        ${shareRowHtml}

        ${returnTabAfterDetail === 'home'
        ? `<div class="cta-row">
                <button type="button" class="primary" id="againButton">
                  <span class="lead">${icon('star')}</span>
                  <span>${primaryLabel}</span>
                  ${deckDotsHtml}
                  <span class="arrow">${icon('arrow')}</span>
                </button>
              </div>`
        : ''
      }
      </section>
    `;

    bindCardTilt(mainView);

    if (revealAnimate) {
      revealAnimate = false;
      runSingleCeremony(card, snapIndex);
    } else if (card.rarity === 4) {
      raysEl?.classList.add('go');
    } else {
      raysEl?.classList.remove('go');
    }

    const advanceDeckNext = () => {
      if (!deck || deck.index >= deck.items.length - 1) return false;
      clearCeremony();
      sound.playFlip();
      deck.index += 1;
      const nextItem = deck.items[deck.index];
      singleDetail = {
        card: nextItem.card,
        snapIndex: nextItem.snapshotIndex,
        score: nextItem.score,
        isNew: nextItem.isNew,
        triggeredPity: nextItem.triggeredPity,
        stardustRefund: nextItem.stardustRefund,
      };
      revealAnimate = true;
      mainView.scrollTop = 0;
      renderRevealView();
      return true;
    };

    mainView.querySelector('#resultBack')?.addEventListener('click', () => {
      sound.playClick();
      if (returnTabAfterDetail === 'reveal' && revealBatch) {
        clearCeremony();
        singleDetail = null;
        mainView.scrollTop = 0;
        renderAll();
        return;
      }
      if (returnTabAfterDetail === 'reveal' && revealDeck) {
        clearCeremony();
        const cur = revealDeck.items[revealDeck.index];
        returnTabAfterDetail = 'home';
        revealAnimate = false;
        singleDetail = {
          card: cur.card,
          snapIndex: cur.snapshotIndex,
          score: cur.score,
          isNew: cur.isNew,
          triggeredPity: cur.triggeredPity,
        };
        mainView.scrollTop = 0;
        renderAll();
        return;
      }
      clearCeremony();
      singleDetail = null;
      revealBatch = null;
      revealDeck = null;
      activeTab = returnTabAfterDetail;
      mainView.scrollTop = 0;
      renderAll();
    });

    mainView.querySelector('#favoriteButton')?.addEventListener('click', () => {
      sound.playClick();
      engine.toggleFavorite(card.id);
      renderRevealView();
    });

    mainView.querySelector('#deckSummaryBtn')?.addEventListener('click', () => {
      if (!deck) return;
      sound.playClick();
      clearCeremony();
      const bestTier = Math.max(...deck.items.map((it) => it.card.rarity)) as RarityTier;
      revealBatch = {
        packId: deck.packId,
        packName: deck.packName,
        packCount: 1,
        items: deck.items,
        totalNew: deck.totalNew,
        leveledUp: deck.leveledUp,
        stardustEarned: deck.stardustEarned,
        bestTier,
        up: deck.items.map(() => true),
        phase: 'done',
        next: deck.items.length,
        waiting: -1,
      };
      revealDeck = null;
      singleDetail = null;
      mainView.scrollTop = 0;
      renderAll();
    });

    mainView.querySelector('#againButton')?.addEventListener('click', () => {
      if (deck && remainingInDeck > 0) {
        advanceDeckNext();
        return;
      }
      sound.playClick();
      clearCeremony();
      revealBatch = null;
      revealDeck = null;
      singleDetail = null;
      activeTab = 'home';
      mainView.scrollTop = 0;
      renderAll();
    });

    mainView.querySelectorAll<HTMLElement>('[data-action="inspect-specs"]').forEach((el) => {
      el.addEventListener('click', () => {
        sound.playClick();
        modals.openCardSpecsModal(card, engine.getTraitMap());
      });
    });

    mainView.querySelector('[data-action="cycle-snap"]')?.addEventListener('click', () => {
      sound.playClick();
      const nextIdx = (snapIndex + 1) % card.snapshots.length;
      const nextScore = engine.computeScore(card, nextIdx);
      if (singleDetail) {
        singleDetail = { ...singleDetail, snapIndex: nextIdx, score: nextScore };
      }
      renderRevealView();
    });

    mainView.querySelector('[data-action="open-share"]')?.addEventListener('click', () => {
      sound.playClick();
      modals.openShareModal(engine, card, snapIndex);
    });

    const linkBtn = mainView.querySelector<HTMLElement>('[data-action="jump-linked"]');
    linkBtn?.addEventListener('click', () => {
      sound.playClick();
      const targetId = linkBtn.dataset.cardId!;
      const targetCard = engine.getCardById(targetId);
      if (targetCard) {
        const backTarget: TabView = deck ? 'reveal' : returnTabAfterDetail;
        openSingleCard(targetCard, 0, engine.computeScore(targetCard, 0), backTarget);
      }
    });
  }

  function renderShopDirectGrid(): void {
    const gridHost = mainView.querySelector<HTMLElement>('#shopDirectGrid');
    const pagerHost = mainView.querySelector<HTMLElement>('#shopDirectPager');
    if (!gridHost || !pagerHost) return;

    const save = engine.getSave();
    const stardust = engine.getStardust();
    const allMatched = engine.getFilteredCards({
      moduleId: shopDirectModule,
      category: shopDirectCategory,
      rarity: shopDirectRarity,
      search: shopDirectSearch,
    });
    const filtered = shopDirectUnownedOnly
      ? allMatched.filter((c) => !save.collection[c.id])
      : allMatched;

    const pageSize = 12;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (shopDirectPage >= totalPages) shopDirectPage = totalPages - 1;
    if (shopDirectPage < 0) shopDirectPage = 0;
    const pageCards = filtered.slice(shopDirectPage * pageSize, (shopDirectPage + 1) * pageSize);

    if (pageCards.length === 0) {
      gridHost.innerHTML = `<p class="shop-empty">没有符合条件的卡牌，试试放宽筛选或取消「仅看未收录」。</p>`;
      pagerHost.innerHTML = '';
      return;
    }

    gridHost.innerHTML = pageCards
      .map((card) => {
        const grade = RARITIES[card.rarity].key;
        const badge = moduleBadgeFor(card.moduleId);
        const owned = Boolean(save.collection[card.id]);
        const pricing = engine.getDirectCardPrice(card);
        const canAfford = pricing.unlocked && stardust >= pricing.price;
        const sub = `${badge.label} · ${FACTIONS[card.faction].short} · ${CATEGORIES[card.category].short}`;
        const btnHtml = !pricing.unlocked
          ? `<button type="button" class="shop-buy-btn is-locked" disabled>🔒 Lv.${pricing.unlockLevel} 解锁</button>`
          : `<button type="button" class="shop-buy-btn ${canAfford ? '' : 'is-poor'}" data-direct-exchange="${card.id}">兑换 · ✦${pricing.price}</button>`;
        const discHtml =
          pricing.price < pricing.basePrice
            ? `<s class="shop-orig-price">✦${pricing.basePrice}</s>`
            : '';
        return `
          <div class="shop-card-item ${grade} ${!pricing.unlocked ? 'is-locked' : ''}">
            <button type="button" class="shop-card-media" data-shop-preview="${card.id}" title="点击预览完整档案卡">
              ${renderCardMediaHtml(card, engine.getVisualMode(), badge, 'tile')}
              <span class="shop-card-tag ${owned ? 'is-owned' : 'is-new'}">${owned ? '已收录' : '未收录'}</span>
            </button>
            <div class="shop-card-info">
              <strong title="${escapeHtml(card.name)}">${escapeHtml(card.name)}</strong>
              <small>${escapeHtml(sub)}</small>
              <div class="shop-price-line">${discHtml}${btnHtml}</div>
            </div>
          </div>
        `;
      })
      .join('');

    pagerHost.innerHTML =
      totalPages > 1
        ? `
          <button type="button" class="pager-btn" id="shopDirPrev" ${shopDirectPage <= 0 ? 'disabled' : ''}>上一页</button>
          <span class="pager-meta notranslate" translate="no">第 ${shopDirectPage + 1} / ${totalPages} 页 · 共 ${filtered.length.toLocaleString()} 张</span>
          <button type="button" class="pager-btn" id="shopDirNext" ${shopDirectPage >= totalPages - 1 ? 'disabled' : ''}>下一页</button>
        `
        : `<span class="pager-meta notranslate" translate="no">共 ${filtered.length.toLocaleString()} 张可定向检索</span>`;

    gridHost.querySelectorAll<HTMLElement>('[data-shop-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const card = engine.getCardById(btn.dataset.shopPreview!);
        if (card) {
          openSingleCard(card, 0, engine.computeScore(card, 0), 'market');
        }
      });
    });

    gridHost.querySelectorAll<HTMLElement>('[data-direct-exchange]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.directExchange!;
        const card = engine.getCardById(cid);
        if (!card) return;
        const res = engine.exchangeDirectCard(cid);
        if (!res.ok) {
          sound.playClick();
          showToast(res.error);
          return;
        }
        sound.playReveal(card.rarity);
        if (res.shopLeveledUp) {
          sound.playLevelUp();
          showToast(`成功兑换「${card.name}」（-${res.cost} 星辰）！商店升至 Lv.${engine.getShopState().level}！`);
        } else {
          showToast(`成功兑换「${card.name}」${res.isNew ? '（新收录！）' : ''}（-${res.cost} 星辰）`);
        }
        renderTopBar();
        renderMarketView();
        renderSharedDock();
      });
    });

    pagerHost.querySelector('#shopDirPrev')?.addEventListener('click', () => {
      sound.playClick();
      shopDirectPage = Math.max(0, shopDirectPage - 1);
      renderShopDirectGrid();
    });
    pagerHost.querySelector('#shopDirNext')?.addEventListener('click', () => {
      sound.playClick();
      shopDirectPage = Math.min(totalPages - 1, shopDirectPage + 1);
      renderShopDirectGrid();
    });
  }

  function renderMarketView(): void {
    stopShopTimer();
    const shop = engine.getShopState();
    const cfg = engine.getShopLevelConfig(shop.level);
    const nextCfg = engine.getNextShopLevelConfig(shop.level);
    const stardust = engine.getStardust();
    const refreshCost = engine.getManualRefreshCost();
    const freeOffers = shop.freeOffers ?? [];
    const opensInCycle = shop.opensInCycle ?? 0;
    const eligibleFreeCount = freeOffers.filter((o) => !o.claimed && opensInCycle >= (o.requiredOpens ?? 0)).length;

    const prevExp = cfg.expRequired;
    const nextExp = nextCfg ? nextCfg.expRequired : cfg.expRequired;
    const expPct = nextCfg
      ? Math.max(4, Math.min(100, Math.round(((shop.exp - prevExp) / Math.max(1, nextExp - prevExp)) * 100)))
      : 100;
    const discountLabel = cfg.discountPct > 0 ? `全店 ${(100 - cfg.discountPct) / 10}折` : '标准定价';
    const countdownText = formatCountdown(shop.nextRefreshAt - Date.now());

    const refreshBtnText =
      shop.freeRefreshesLeft > 0
        ? `免费刷新 (${shop.freeRefreshesLeft})`
        : `手动刷新 · ✦${refreshCost}`;

    let bodyHtml = '';

    if (shopSubTab === 'timed') {
      // 0) Slow, paced conditional Free Offers (restocked every 5 minutes, Shop-only)
      const freeOffersHtml = freeOffers
        .map((offer) => {
          const req = offer.requiredOpens ?? 0;
          const lockedByCond = !offer.claimed && opensInCycle < req;
          const btnDisabled = offer.claimed || lockedByCond;
          if (offer.kind === 'stardust') {
            const btnText = offer.claimed
              ? '本轮已领'
              : lockedByCond
                ? `需开包 ${opensInCycle}/${req}`
                : `免费领 +${offer.qty}✦`;
            return `
              <div class="offer offer-free ${offer.claimed ? 'is-soldout' : lockedByCond ? 'is-locked' : ''}">
                <span class="offer-ribbon ${lockedByCond ? '' : 'is-free'}">${lockedByCond ? `条件 ${opensInCycle}/${req}` : '免费'}</span>
                <div class="offer-dust-art" aria-hidden="true">
                  <span class="dust-orb">✦</span>
                  <b>+${offer.qty}</b>
                </div>
                <div class="offer-name">${escapeHtml(offer.title)}</div>
                <div class="offer-sub">${escapeHtml(offer.subtitle)}</div>
                <button type="button" class="claim is-free-btn" data-claim-free="${offer.id}" ${btnDisabled ? 'disabled' : ''}>
                  ${btnText}
                </button>
              </div>
            `;
          }
          const pack = offer.packId ? engine.getPackById(offer.packId) : undefined;
          if (!pack) return '';
          const theme = shelfThemeForFoil(pack.foilStyle);
          const thumb = getPackThumbDataUrl(pack);
          const owned = engine.getPackCount(pack.id);
          const btnText = offer.claimed
            ? '本轮已领'
            : lockedByCond
              ? `需开包 ${opensInCycle}/${req}`
              : `免费领 ×${offer.qty}`;
          return `
            <div class="offer ${theme} offer-free ${offer.claimed ? 'is-soldout' : lockedByCond ? 'is-locked' : ''}">
              <span class="offer-ribbon ${lockedByCond ? '' : 'is-free'}">${lockedByCond ? `条件 ${opensInCycle}/${req}` : '免费'}</span>
              <button type="button" class="offer-pack" data-go-open="${pack.id}" title="点击切换至该卡包并开包">
                <img src="${thumb}" alt="${escapeHtml(pack.name)}" />
                <i class="offer-shine" aria-hidden="true"></i>
              </button>
              <div class="offer-name" title="${escapeHtml(pack.name)}">${escapeHtml(pack.name)}</div>
              <div class="offer-sub">持有 ${owned} · ${escapeHtml(offer.subtitle)}</div>
              <button type="button" class="claim is-free-btn" data-claim-free="${offer.id}" ${btnDisabled ? 'disabled' : ''}>
                ${btnText}
              </button>
            </div>
          `;
        })
        .join('');

      // 1) Rotating Designated Pack Offers
      const packOffersHtml = shop.packOffers
        .map((offer) => {
          const pack = engine.getPackById(offer.packId);
          if (!pack) return '';
          const theme = shelfThemeForFoil(pack.foilStyle);
          const thumb = getPackThumbDataUrl(pack);
          const owned = engine.getPackCount(pack.id);
          const soldOut = offer.stock <= 0;
          const canAfford = !soldOut && stardust >= offer.price;
          const origHtml = offer.price < offer.basePrice ? `<s class="offer-orig">✦${offer.basePrice}</s>` : '';
          return `
            <div class="offer ${theme} ${soldOut ? 'is-soldout' : ''}">
              ${offer.tag ? `<span class="offer-ribbon">${escapeHtml(offer.tag)}</span>` : ''}
              <button type="button" class="offer-pack" data-go-open="${pack.id}" title="点击切换至该卡包并开包">
                <img src="${thumb}" alt="${escapeHtml(pack.name)}" />
                <i class="offer-shine" aria-hidden="true"></i>
              </button>
              <div class="offer-name" title="${escapeHtml(pack.name)}">${escapeHtml(pack.name)}</div>
              <div class="offer-sub">持有 ${owned} · 限购 ${offer.stock}/${offer.maxStock}</div>
              <button type="button" class="claim ${canAfford ? '' : 'is-dim'}" data-buy-offer="${offer.id}" ${soldOut ? 'disabled' : ''}>
                ${soldOut ? '本轮售罄' : `${origHtml}✦${offer.price} · ×${offer.bundleQty}`}
              </button>
            </div>
          `;
        })
        .join('');

      // 2) Rotating Featured Single Cards
      const save = engine.getSave();
      const cardOffersHtml = shop.cardOffers
        .map((offer) => {
          const card = engine.getCardById(offer.cardId);
          if (!card) return '';
          const grade = RARITIES[card.rarity].key;
          const badge = moduleBadgeFor(card.moduleId);
          const owned = Boolean(save.collection[card.id]);
          const canAfford = !offer.sold && stardust >= offer.price;
          const origHtml = offer.price < offer.basePrice ? `<s class="shop-orig-price">✦${offer.basePrice}</s>` : '';
          const sub = `${badge.label} · ${FACTIONS[card.faction].short} · ${CATEGORIES[card.category].short}`;
          return `
            <div class="shop-card-item ${grade} ${offer.sold ? 'is-sold' : ''}">
              <button type="button" class="shop-card-media" data-shop-preview="${card.id}" title="点击预览完整档案卡">
                ${renderCardMediaHtml(card, engine.getVisualMode(), badge, 'tile')}
                <span class="shop-card-tag ${offer.rarity === 4 ? 'is-ur' : owned ? 'is-owned' : 'is-new'}">
                  ${escapeHtml(offer.tag ?? (owned ? '已收录' : '未收录'))}
                </span>
              </button>
              <div class="shop-card-info">
                <strong title="${escapeHtml(card.name)}">${escapeHtml(card.name)}</strong>
                <small>${escapeHtml(sub)}</small>
                <div class="shop-price-line">
                  ${origHtml}
                  <button type="button" class="shop-buy-btn ${offer.sold ? 'is-sold' : canAfford ? '' : 'is-poor'}" data-buy-card-offer="${offer.id}" ${offer.sold ? 'disabled' : ''}>
                    ${offer.sold ? '已兑换' : `兑换 · ✦${offer.price}`}
                  </button>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="market-group market-group-free">
          本轮免费领取<span>每 5 分钟或点击刷新重置 · 本轮已开 ${opensInCycle} 包</span>
          ${eligibleFreeCount > 1 ? `<button type="button" class="free-all-btn" id="claimAllFreeBtn">一键领取(${eligibleFreeCount})</button>` : ''}
        </div>
        <div class="market-row">${freeOffersHtml}</div>
        <div class="market-group">限时特惠指定卡包<span>每轮随机 6 款折上折 · 点上方刷新可换新</span></div>
        <div class="market-row">${packOffersHtml}</div>
        <div class="market-group">本期精选单卡兑换<span>${shop.cardOffers.length} 槽位 · 优先刷出未收录 · 最高 ${RARITIES[cfg.maxFeaturedRarity].key}</span></div>
        <div class="shop-card-grid">${cardOffersHtml}</div>
      `;
    } else if (shopSubTab === 'packs') {
      const packs = engine.getAvailablePacks();
      const filterPills: Array<{ key: ShopPackFilter; label: string }> = [
        { key: 'all', label: '全部卡包' },
        { key: 'core', label: '综合 / 时代 / 品类' },
        { key: 'faction', label: '各国海军' },
        { key: 'legend', label: '神话传奇' },
        { key: 'cinema', label: '航海影史' },
        { key: 'game', label: '游戏专题' },
      ];
      const pillBar = filterPills
        .map(
          (fp) =>
            `<button type="button" class="binder-toggle-pill ${shopPackFilter === fp.key ? 'on' : ''}" data-shop-pfilter="${fp.key}">${fp.label}</button>`,
        )
        .join('');

      const matchesFilter = (p: PackDefinition): boolean => {
        if (shopPackFilter === 'all') return true;
        if (shopPackFilter === 'core') return p.shelf === 'featured' || p.shelf === 'era' || p.shelf === 'category' || p.shelf === 'rare';
        return p.shelf === shopPackFilter;
      };

      const shelves: PackShelf[] = ['featured', 'faction', 'legend', 'cinema', 'game', 'era', 'category', 'rare'];
      const renderPackCards = (list: PackDefinition[]) =>
        list
          .map((p) => {
            const count = engine.getPackCount(p.id);
            const poolCount = engine.getPackCardCount(p.id);
            const theme = shelfThemeForFoil(p.foilStyle);
            const thumb = getPackThumbDataUrl(p);
            const pricing = engine.getPackShopPrice(p);
            const bundle3Price = Math.max(1, Math.round(pricing.price * 3 * 0.92));
            const canBuy1 = pricing.unlocked && stardust >= pricing.price;
            const canBuy3 = pricing.unlocked && stardust >= bundle3Price;
            return `
              <div class="offer ${theme} ${pricing.unlocked ? '' : 'is-locked'}">
                ${!pricing.unlocked ? `<span class="offer-lock-badge">🔒 商店 Lv.${pricing.unlockLevel}</span>` : ''}
                <button type="button" class="offer-pack" data-go-open="${p.id}" title="点击切换至该卡包并开包">
                  <img src="${thumb}" alt="${escapeHtml(p.name)}" />
                  <i class="offer-shine" aria-hidden="true"></i>
                </button>
                <div class="offer-name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</div>
                <div class="offer-sub">持有 ${count} · 池${poolCount}</div>
                ${
                  pricing.unlocked
                    ? `<div class="offer-buy-pair">
                        <button type="button" class="claim ${canBuy1 ? '' : 'is-dim'}" data-catalog-buy="${p.id}" data-qty="1">✦${pricing.price} ×1</button>
                        <button type="button" class="claim sub-claim ${canBuy3 ? '' : 'is-dim'}" data-catalog-buy="${p.id}" data-qty="3">✦${bundle3Price} ×3</button>
                      </div>`
                    : `<button type="button" class="claim is-dim" disabled>需 Lv.${pricing.unlockLevel}</button>`
                }
              </div>
            `;
          })
          .join('');

      const groupsHtml = shelves
        .map((shelf) => {
          const list = packs.filter((p) => p.shelf === shelf && matchesFilter(p));
          if (list.length === 0) return '';
          if (shelf === 'game') {
            const byMod = new Map<string, PackDefinition[]>();
            for (const p of list) {
              const arr = byMod.get(p.moduleId) ?? [];
              arr.push(p);
              byMod.set(p.moduleId, arr);
            }
            const manifests = new Map(engine.getAllManifests().map((m) => [m.id, m.name]));
            return Array.from(byMod.entries())
              .map(
                ([modId, modPacks]) => `
                  <div class="market-group">${escapeHtml(manifests.get(modId) ?? PACK_SHELVES[shelf])}<span>${modPacks.length} 款</span></div>
                  <div class="market-row">${renderPackCards(modPacks)}</div>
                `,
              )
              .join('');
          }
          return `
            <div class="market-group">${PACK_SHELVES[shelf]}<span>${list.length} 款</span></div>
            <div class="market-row">${renderPackCards(list)}</div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="shop-filter-pills">${pillBar}</div>
        ${groupsHtml || '<p class="shop-empty">当前筛选下暂无卡包。</p>'}
      `;
    } else {
      const manifests = engine.getAllManifests().filter((m) => engine.getEnabledModuleIds().includes(m.id));
      const modOpts = [
        '<option value="all">全部模块</option>',
        ...manifests.map((m) => `<option value="${m.id}" ${shopDirectModule === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`),
      ].join('');
      const catOpts = [
        '<option value="all">全部品类</option>',
        ...(['ship', 'equipment', 'figure', 'battle'] as const).map(
          (k) => `<option value="${k}" ${shopDirectCategory === k ? 'selected' : ''}>${CATEGORIES[k].label}</option>`,
        ),
      ].join('');
      const rarOpts = [
        '<option value="all">全部稀有度</option>',
        ...([4, 3, 2, 1, 0] as RarityTier[]).map(
          (r) => `<option value="${r}" ${shopDirectRarity === r ? 'selected' : ''}>${RARITIES[r].key} · ${RARITIES[r].label}</option>`,
        ),
      ].join('');

      bodyHtml = `
        <div class="shop-direct-note">
          <span>在全部 <strong>${engine.getTotalCatalogCount().toLocaleString()}</strong> 张已启用图鉴中检索并直兑指定卡牌（当前最高可直兑 <strong>${RARITIES[cfg.maxDirectExchangeRarity].key}</strong>，Lv.3 解锁 SSR、Lv.5 解锁 UR）</span>
        </div>
        <div class="binder-tools shop-direct-tools">
          <input type="search" id="shopDirectSearch" class="binder-search" placeholder="输入舰名 / 人物 / 电影 / 角色名检索兑换..." value="${escapeHtml(shopDirectSearch)}" />
          <div class="binder-selects">
            <select id="shopDirMod">${modOpts}</select>
            <select id="shopDirCat">${catOpts}</select>
            <select id="shopDirRar">${rarOpts}</select>
            <button type="button" class="binder-toggle-pill ${shopDirectUnownedOnly ? 'on' : ''}" id="shopDirUnowned">仅未收录</button>
          </div>
        </div>
        <div class="shop-card-grid" id="shopDirectGrid"></div>
        <div class="binder-pager" id="shopDirectPager"></div>
      `;
    }

    mainView.innerHTML = `
      <section class="market shop-page" id="marketView" aria-labelledby="marketTitle">
        <div class="shop-head-row">
          <h2 id="marketTitle">商店</h2>
          <span class="shop-dust-badge notranslate" translate="no"><i>✦</i><b>${stardust.toLocaleString()}</b> 星辰</span>
        </div>

        <div class="shop-hero">
          <div class="shop-hero-top">
            <div class="shop-lv-badge">
              <strong class="notranslate" translate="no">商店 Lv.${shop.level}</strong>
              <span class="shop-disc-pill">${discountLabel}</span>
            </div>
            <button type="button" class="shop-info-btn" id="shopLevelsBtn">等级权益表</button>
          </div>

          <div class="shop-exp-bar" aria-label="商店升级进度">
            <i style="width:${expPct}%"></i>
          </div>
          <div class="shop-exp-meta">
            <span>${escapeHtml(cfg.unlockSummary)}</span>
            <b class="notranslate" translate="no">${nextCfg ? `${shop.exp} / ${nextCfg.expRequired}` : 'MAX'}</b>
          </div>

          <div class="shop-timer-row">
            <span class="shop-timer-text">⏱ <strong id="shopCountdown" class="notranslate" translate="no">${countdownText}</strong> 后补货并换新</span>
            <div class="shop-timer-actions">
              <button type="button" class="shop-action-btn refresh" id="shopRefreshBtn" title="立刻更换新的限时特惠卡包与精选未收录单卡">${refreshBtnText}</button>
            </div>
          </div>
          <p class="shop-refresh-tip">定时刷新自动补货「本轮免费福利」并换新货架；点击刷新可立刻换一批特惠指定包与精选单卡（含打折未收录 SSR/UR）。</p>
        </div>

        <div class="shop-tabs" role="tablist" aria-label="商店分区">
          <button type="button" class="shop-tab ${shopSubTab === 'timed' ? 'on' : ''}" data-shop-tab="timed">限时轮换</button>
          <button type="button" class="shop-tab ${shopSubTab === 'packs' ? 'on' : ''}" data-shop-tab="packs">指定卡包</button>
          <button type="button" class="shop-tab ${shopSubTab === 'cards' ? 'on' : ''}" data-shop-tab="cards">指定卡兑换</button>
        </div>

        ${bodyHtml}
      </section>
    `;

    // Live 1-second countdown + automatic timed refresh when due
    shopCountdownTimer = window.setInterval(() => {
      if (activeTab !== 'market') {
        stopShopTimer();
        return;
      }
      const now = Date.now();
      if (engine.refreshShopIfDue(now)) {
        if (shopSubTab === 'timed') {
          showToast('商店货架已定时自动刷新！');
          renderMarketView();
        } else {
          showToast('限时轮换货架已自动刷新！');
          const el = mainView.querySelector<HTMLElement>('#shopCountdown');
          if (el) el.textContent = formatCountdown(engine.getShopState(now).nextRefreshAt - now);
        }
        renderSharedDock();
        return;
      }
      const el = mainView.querySelector<HTMLElement>('#shopCountdown');
      if (el) {
        el.textContent = formatCountdown(engine.getShopState(now).nextRefreshAt - now);
      }
    }, 1000);

    mainView.querySelector('#shopLevelsBtn')?.addEventListener('click', () => {
      sound.playClick();
      modals.openShopLevelsModal(engine);
    });

    mainView.querySelectorAll<HTMLElement>('[data-claim-free]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = engine.claimShopFreeOffer(btn.dataset.claimFree!);
        if (!res.ok) {
          sound.playClick();
          showToast(res.error);
          return;
        }
        sound.playLevelUp();
        if (res.offer.kind === 'stardust') {
          showToast(`已免费领取 +${res.offer.qty} 星辰！`);
        } else {
          showToast(`已免费领取「${res.pack?.name ?? res.offer.title}」×${res.offer.qty}！`);
        }
        renderTopBar();
        renderMarketView();
        renderSharedDock();
      });
    });

    mainView.querySelector('#claimAllFreeBtn')?.addEventListener('click', () => {
      const curShop = engine.getShopState();
      const curOpens = curShop.opensInCycle ?? 0;
      const pending = (curShop.freeOffers ?? []).filter((o) => !o.claimed && curOpens >= (o.requiredOpens ?? 0));
      if (pending.length === 0) return;
      let packsGot = 0;
      let dustGot = 0;
      for (const o of pending) {
        const res = engine.claimShopFreeOffer(o.id);
        if (res.ok) {
          if (res.offer.kind === 'stardust') dustGot += res.offer.qty;
          else packsGot += res.offer.qty;
        }
      }
      sound.playLevelUp();
      showToast(`已一键领取本轮免费福利：卡包 ×${packsGot}${dustGot > 0 ? ` + ${dustGot} 星辰` : ''}！`);
      renderTopBar();
      renderMarketView();
      renderSharedDock();
    });

    mainView.querySelector('#shopRefreshBtn')?.addEventListener('click', () => {
      const res = engine.manualRefreshShop();
      if (!res.ok) {
        sound.playClick();
        showToast(res.error);
        return;
      }
      sound.playFlip();
      if (res.shopLeveledUp) {
        sound.playLevelUp();
        showToast(`全店与免费领取已刷新！商店升至 Lv.${engine.getShopState().level}！`);
      } else {
        showToast(res.usedFree ? '已免费刷新全店货架与本轮免费领取！' : `消耗 ${res.cost} 星辰刷新全店货架与本轮免费领取！`);
      }
      renderTopBar();
      renderMarketView();
      renderSharedDock();
    });

    mainView.querySelectorAll<HTMLElement>('[data-shop-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        shopSubTab = btn.dataset.shopTab as ShopSubTab;
        renderMarketView();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-shop-pfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        shopPackFilter = btn.dataset.shopPfilter as ShopPackFilter;
        renderMarketView();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-buy-offer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = engine.buyShopPackOffer(btn.dataset.buyOffer!);
        if (!res.ok) {
          sound.playClick();
          showToast(res.error);
          return;
        }
        sound.playClick();
        if (res.shopLeveledUp) {
          sound.playLevelUp();
          showToast(`购入「${res.pack.name}」×${res.qty}，商店升至 Lv.${engine.getShopState().level}！`);
        } else {
          showToast(`消耗 ${res.cost} 星辰购入「${res.pack.name}」×${res.qty}`);
        }
        renderTopBar();
        renderMarketView();
        renderSharedDock();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-catalog-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.catalogBuy!;
        const qty = Number(btn.dataset.qty) || 1;
        const res = engine.buyCatalogPack(pid, qty);
        if (!res.ok) {
          sound.playClick();
          showToast(res.error);
          return;
        }
        sound.playClick();
        if (res.shopLeveledUp) {
          sound.playLevelUp();
          showToast(`购入「${res.pack.name}」×${res.qty}，商店升至 Lv.${engine.getShopState().level}！`);
        } else {
          showToast(`消耗 ${res.cost} 星辰购入「${res.pack.name}」×${res.qty}`);
        }
        renderTopBar();
        renderMarketView();
        renderSharedDock();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-buy-card-offer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = engine.exchangeShopCardOffer(btn.dataset.buyCardOffer!);
        if (!res.ok) {
          sound.playClick();
          showToast(res.error);
          return;
        }
        sound.playReveal(res.card.rarity);
        if (res.shopLeveledUp) {
          sound.playLevelUp();
          showToast(`成功兑换「${res.card.name}」（-${res.cost} 星辰）！商店升至 Lv.${engine.getShopState().level}！`);
        } else {
          showToast(`成功兑换「${res.card.name}」${res.isNew ? '（新收录！）' : ''}（-${res.cost} 星辰）`);
        }
        renderTopBar();
        renderMarketView();
        renderSharedDock();
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-shop-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const card = engine.getCardById(btn.dataset.shopPreview!);
        if (card) {
          openSingleCard(card, 0, engine.computeScore(card, 0), 'market');
        }
      });
    });

    mainView.querySelectorAll<HTMLElement>('[data-go-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const pid = btn.dataset.goOpen!;
        selectedPackId = pid;
        batchCount = 1;
        activeTab = 'home';
        mainView.scrollTop = 0;
        renderAll();
      });
    });

    if (shopSubTab === 'cards') {
      renderShopDirectGrid();
      const searchEl = mainView.querySelector<HTMLInputElement>('#shopDirectSearch');
      let searchDebounce = 0;
      searchEl?.addEventListener('input', () => {
        shopDirectSearch = searchEl.value;
        shopDirectPage = 0;
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => renderShopDirectGrid(), 120);
      });
      mainView.querySelector<HTMLSelectElement>('#shopDirMod')?.addEventListener('change', (e) => {
        shopDirectModule = (e.target as HTMLSelectElement).value;
        shopDirectPage = 0;
        renderShopDirectGrid();
      });
      mainView.querySelector<HTMLSelectElement>('#shopDirCat')?.addEventListener('change', (e) => {
        shopDirectCategory = (e.target as HTMLSelectElement).value as CollectionFilter['category'];
        shopDirectPage = 0;
        renderShopDirectGrid();
      });
      mainView.querySelector<HTMLSelectElement>('#shopDirRar')?.addEventListener('change', (e) => {
        const v = (e.target as HTMLSelectElement).value;
        shopDirectRarity = v === 'all' ? 'all' : (Number(v) as RarityTier);
        shopDirectPage = 0;
        renderShopDirectGrid();
      });
      mainView.querySelector('#shopDirUnowned')?.addEventListener('click', () => {
        sound.playClick();
        shopDirectUnownedOnly = !shopDirectUnownedOnly;
        shopDirectPage = 0;
        mainView.querySelector('#shopDirUnowned')?.classList.toggle('on', shopDirectUnownedOnly);
        renderShopDirectGrid();
      });
    }
  }

  function renderBinderCardsArea(): void {
    const listHost = mainView.querySelector<HTMLElement>('#binderList');
    const pagerHost = mainView.querySelector<HTMLElement>('#binderPager');
    if (!listHost || !pagerHost) return;

    const effectiveFilter: CollectionFilter = {
      ...binderFilter,
      favoriteOnly: binderSubTab === 'favorites',
    };
    const filtered = engine.getFilteredCards(effectiveFilter);
    const totalPages = Math.max(1, Math.ceil(filtered.length / BINDER_PAGE_SIZE));
    if (binderPage >= totalPages) binderPage = totalPages - 1;
    if (binderPage < 0) binderPage = 0;

    const pageItems = filtered.slice(binderPage * BINDER_PAGE_SIZE, (binderPage + 1) * BINDER_PAGE_SIZE);
    const saveCol = engine.getSave().collection;

    if (pageItems.length === 0) {
      listHost.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--dim);padding:24px 0;">暂无符合条件的档案卡。</p>';
    } else {
      listHost.innerHTML = pageItems
        .map((c) => {
          const entry = saveCol[c.id];
          const owned = Boolean(entry);
          const grade = RARITIES[c.rarity].key;
          const badge = moduleBadgeFor(c.moduleId);
          return `
            <div class="binder-card rarity-frame ${grade} ${owned ? '' : 'unowned'}">
              <button type="button" class="binder-open" data-binder-card="${c.id}">
                ${renderCardMediaHtml(c, engine.getVisualMode(), badge, 'thumb')}
                <span class="binder-meta">
                  <strong title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</strong>
                  <small>${CATEGORIES[c.category].short} · ${FACTIONS[c.faction].short} · ${owned ? `${entry.bestScore}分` : '未收录'}</small>
                </span>
              </button>
              ${owned
              ? `<button type="button" class="binder-favorite" data-fav-card="${c.id}" aria-pressed="${entry.favorite ? 'true' : 'false'}" aria-label="收藏">${icon('heart')}</button>`
              : ''
            }
            </div>
          `;
        })
        .join('');
    }

    listHost.querySelectorAll<HTMLElement>('[data-binder-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const cid = btn.dataset.binderCard!;
        const card = engine.getCardById(cid);
        if (!card) return;
        const entry = engine.getSave().collection[cid];
        const snapIdx = entry?.bestSnapshotIdx ?? 0;
        const score = entry?.bestScore ?? engine.computeScore(card, snapIdx);
        openSingleCard(card, snapIdx, score, 'binder');
      });
    });

    listHost.querySelectorAll<HTMLElement>('[data-fav-card]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sound.playClick();
        engine.toggleFavorite(btn.dataset.favCard!);
        renderBinderCardsArea();
      });
    });

    if (totalPages <= 1) {
      pagerHost.hidden = true;
      pagerHost.innerHTML = '';
    } else {
      pagerHost.hidden = false;
      pagerHost.innerHTML = `
        <button type="button" id="pagerFirst" ${binderPage <= 0 ? 'disabled' : ''} aria-label="首页">«</button>
        <button type="button" id="pagerPrev" ${binderPage <= 0 ? 'disabled' : ''} aria-label="上一页">${icon('back')}</button>
        <span class="pager-jump-wrap notranslate" translate="no">
          <input type="number" id="pagerJump" class="pager-jump-input" min="1" max="${totalPages}" value="${binderPage + 1}" aria-label="跳转页码" />
          / ${totalPages} · ${filtered.length.toLocaleString()}张
        </span>
        <button type="button" id="pagerNext" ${binderPage >= totalPages - 1 ? 'disabled' : ''} aria-label="下一页">${icon('arrow')}</button>
        <button type="button" id="pagerLast" ${binderPage >= totalPages - 1 ? 'disabled' : ''} aria-label="末页">»</button>
      `;
      const goPage = (p: number) => {
        const next = Math.max(0, Math.min(totalPages - 1, p));
        if (next === binderPage) return;
        binderPage = next;
        renderBinderCardsArea();
        mainView.scrollTop = 0;
      };
      pagerHost.querySelector('#pagerFirst')?.addEventListener('click', () => goPage(0));
      pagerHost.querySelector('#pagerPrev')?.addEventListener('click', () => goPage(binderPage - 1));
      pagerHost.querySelector('#pagerNext')?.addEventListener('click', () => goPage(binderPage + 1));
      pagerHost.querySelector('#pagerLast')?.addEventListener('click', () => goPage(totalPages - 1));
      const jumpInput = pagerHost.querySelector<HTMLInputElement>('#pagerJump');
      jumpInput?.addEventListener('change', () => {
        const parsed = parseInt(jumpInput.value, 10);
        if (!Number.isNaN(parsed)) goPage(parsed - 1);
      });
      jumpInput?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          const parsed = parseInt(jumpInput.value, 10);
          if (!Number.isNaN(parsed)) goPage(parsed - 1);
        }
      });
    }
  }

  function renderBinderView(): void {
    const stats = engine.getCollectionStats();
    const synergies = engine.getSynergyStates();
    const unlockedSyn = synergies.filter((s) => s.unlocked).length;

    const moduleOptions = [
      '<option value="all">全部模块</option>',
      ...engine
        .getAllManifests()
        .map((m) => `<option value="${m.id}" ${binderFilter.moduleId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`),
    ].join('');

    const catOptions = [
      '<option value="all">全部品类</option>',
      ...Object.entries(CATEGORIES).map(
        ([k, v]) => `<option value="${k}" ${binderFilter.category === k ? 'selected' : ''}>${v.label}</option>`,
      ),
    ].join('');

    const eraOptions = [
      '<option value="all">全部时代</option>',
      ...Object.entries(ERAS).map(
        ([k, v]) => `<option value="${k}" ${binderFilter.era === k ? 'selected' : ''}>${v.label}</option>`,
      ),
    ].join('');

    const factionOptions = [
      '<option value="all">全部国籍</option>',
      ...Object.entries(FACTIONS).map(
        ([k, v]) => `<option value="${k}" ${binderFilter.faction === k ? 'selected' : ''}>${v.short}</option>`,
      ),
    ].join('');

    const tierChips = RARITIES.map((r) => {
      const pressed = binderFilter.rarity === r.tier;
      return `<button type="button" class="rarity ${r.key}" data-tier="${r.tier}" aria-pressed="${pressed ? 'true' : 'false'}">${r.key}</button>`;
    }).join('');

    const synergyHtml = synergies
      .map((s) => {
        const pct = Math.min(100, Math.round((s.current / Math.max(1, s.target)) * 100));
        return `
          <div class="trophy-row ${s.unlocked ? 'done' : 'none'}">
            ${renderCupIcon(s.unlocked ? 3 : 0)}
            <div class="t-main">
              <div class="t-head"><b>${escapeHtml(s.definition.name)}</b></div>
              <div class="t-bar"><i style="width:${pct}%"></i></div>
              <div class="t-goal">${escapeHtml(s.definition.description)}</div>
            </div>
            <span class="t-num">${s.unlocked ? '已激活' : `${s.current}/${s.target}`}</span>
          </div>
        `;
      })
      .join('');

    mainView.innerHTML = `
      <section class="binder" id="binderView" aria-labelledby="binderTitle">
        <h2 id="binderTitle">图鉴</h2>
        <p>已收录 ${stats.ownedCards} / ${stats.totalCards} · 舰船 ${stats.byCategory.ship.owned}/${stats.byCategory.ship.total} · 装备 ${stats.byCategory.equipment.owned}/${stats.byCategory.equipment.total} · 人物 ${stats.byCategory.figure.owned}/${stats.byCategory.figure.total} · 战役 ${stats.byCategory.battle.owned}/${stats.byCategory.battle.total}</p>

        <div class="binder-tabs">
          <button type="button" data-sub="all" aria-pressed="${binderSubTab === 'all' ? 'true' : 'false'}">全部</button>
          <button type="button" data-sub="favorites" aria-pressed="${binderSubTab === 'favorites' ? 'true' : 'false'}">已收藏</button>
          <button type="button" data-sub="synergies" aria-pressed="${binderSubTab === 'synergies' ? 'true' : 'false'}">羁绊 ${unlockedSyn}/${synergies.length}</button>
        </div>

        ${binderSubTab === 'synergies'
        ? `<div class="trophy-list">${synergyHtml}</div>`
        : `
              <div class="tier-filter ${binderFilter.rarity !== 'all' ? 'active' : ''}" id="tierFilter">
                ${tierChips}
              </div>
              <div class="binder-filters">
                <select id="fMod">${moduleOptions}</select>
                <select id="fFaction">${factionOptions}</select>
                <select id="fCat">${catOptions}</select>
                <select id="fEra">${eraOptions}</select>
                <button type="button" class="binder-toggle-pill ${binderFilter.ownedOnly ? 'on' : ''}" id="fOwned">仅已收录</button>
                <input type="search" id="fSearch" placeholder="搜索舰名 / 装备 / 人物 / 战役..." value="${escapeHtml(binderFilter.search ?? '')}" />
              </div>
              <div id="binderList" class="binder-list"></div>
              <nav class="pager" id="binderPager" hidden aria-label="翻页"></nav>
            `
      }
      </section>
    `;

    mainView.querySelectorAll<HTMLElement>('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        binderSubTab = btn.dataset.sub as 'all' | 'favorites' | 'synergies';
        binderPage = 0;
        renderBinderView();
      });
    });

    if (binderSubTab !== 'synergies') {
      mainView.querySelectorAll<HTMLElement>('[data-tier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.playClick();
          const t = Number(btn.dataset.tier) as RarityTier;
          binderFilter.rarity = binderFilter.rarity === t ? 'all' : t;
          binderPage = 0;
          renderBinderView();
        });
      });

      mainView.querySelector<HTMLSelectElement>('#fMod')?.addEventListener('change', (e) => {
        binderFilter.moduleId = (e.target as HTMLSelectElement).value;
        binderPage = 0;
        renderBinderCardsArea();
      });

      mainView.querySelector<HTMLSelectElement>('#fFaction')?.addEventListener('change', (e) => {
        binderFilter.faction = (e.target as HTMLSelectElement).value as CollectionFilter['faction'];
        binderPage = 0;
        renderBinderCardsArea();
      });

      mainView.querySelector<HTMLSelectElement>('#fCat')?.addEventListener('change', (e) => {
        binderFilter.category = (e.target as HTMLSelectElement).value as CollectionFilter['category'];
        binderPage = 0;
        renderBinderCardsArea();
      });

      mainView.querySelector<HTMLSelectElement>('#fEra')?.addEventListener('change', (e) => {
        binderFilter.era = (e.target as HTMLSelectElement).value as CollectionFilter['era'];
        binderPage = 0;
        renderBinderCardsArea();
      });

      mainView.querySelector('#fOwned')?.addEventListener('click', () => {
        sound.playClick();
        binderFilter.ownedOnly = !binderFilter.ownedOnly;
        binderPage = 0;
        renderBinderView();
      });

      let searchDebounce = 0;
      mainView.querySelector<HTMLInputElement>('#fSearch')?.addEventListener('input', (e) => {
        binderFilter.search = (e.target as HTMLInputElement).value;
        binderPage = 0;
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => {
          renderBinderCardsArea();
        }, 120);
      });

      renderBinderCardsArea();
    }
  }

  function renderTrophyView(): void {
    const trophies = engine.getTrophyStates();
    let totalReached = 0;
    let totalSteps = 0;

    const rowsHtml = trophies
      .map((t) => {
        const reached = t.steps.filter((s) => t.currentValue >= s.goal).length;
        totalReached += reached;
        totalSteps += t.steps.length;
        const done = reached >= t.steps.length;
        const target = t.nextGoal ?? t.steps[t.steps.length - 1].goal;
        const pct = done ? 100 : Math.min(100, Math.round((t.currentValue / Math.max(1, target)) * 100));
        const pipsHtml = t.steps.map((_, i) => `<i class="${i < reached ? 'on' : ''}"></i>`).join('');

        return `
          <div class="trophy-row ${done ? 'done' : ''} ${t.unlockedGrade < 0 ? 'none' : ''}">
            ${renderCupIcon(t.unlockedGrade)}
            <div class="t-main">
              <div class="t-head">
                <b>${escapeHtml(t.name)}</b>
                <span class="t-pips" aria-hidden="true">${pipsHtml}</span>
              </div>
              <div class="t-bar"><i style="width:${pct}%"></i></div>
              <div class="t-goal">${escapeHtml(t.description)}</div>
            </div>
            <span class="t-num">${t.currentValue} / ${target}</span>
          </div>
        `;
      })
      .join('');

    mainView.innerHTML = `
      <section class="market trophy" id="trophyView" aria-labelledby="trophyTitle">
        <h2 id="trophyTitle">奖杯 <span class="trophy-count">${totalReached} / ${totalSteps}</span></h2>
        <div class="trophy-list">${rowsHtml}</div>
      </section>
    `;
  }

  function renderMain(): void {
    destroyPackStage();
    if (activeTab !== 'market') {
      stopShopTimer();
    }
    const isWideBatch = activeTab === 'reveal' && !singleDetail && Boolean(revealBatch);
    root.classList.toggle('wide-reveal', isWideBatch);
    if (activeTab !== 'reveal') {
      clearCeremony();
      activeBatchTapHandler = null;
    }
    if (activeTab === 'home') renderHomeView();
    else if (activeTab === 'reveal') renderRevealView();
    else if (activeTab === 'market') renderMarketView();
    else if (activeTab === 'binder') renderBinderView();
    else renderTrophyView();
  }

  function renderAll(): void {
    renderTopBar();
    renderMain();
    renderSharedDock();
  }

  // Global tap / keyboard skip & SSR/UR reveal handlers (ani.linxy.dev feel)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button > 0 || modalRoot.innerHTML !== '') return;
      if (e.target instanceof HTMLElement && e.target.closest('#soundButton, #stardustPill')) return;
      if (activeTab === 'reveal' && singleCeremonyLive && skipSingleCeremony()) {
        skipClickUntil = performance.now() + 450;
        return;
      }
      if (activeTab === 'reveal' && !singleDetail && activeBatchTapHandler?.(e.target)) {
        skipClickUntil = performance.now() + 450;
      }
    },
    { capture: true },
  );

  document.addEventListener(
    'click',
    (e) => {
      if (performance.now() < skipClickUntil) {
        skipClickUntil = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    { capture: true },
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || modalRoot.innerHTML !== '') return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape' || e.key === 'ArrowRight') {
        if (activeTab === 'reveal' && singleCeremonyLive && e.key !== 'ArrowRight' && skipSingleCeremony()) {
          e.preventDefault();
          return;
        }
        if (activeTab === 'reveal' && !singleDetail && e.key !== 'ArrowRight' && activeBatchTapHandler?.(null)) {
          e.preventDefault();
          return;
        }
        if (
          (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') &&
          activeTab === 'reveal' &&
          !singleCeremonyLive &&
          revealDeck &&
          returnTabAfterDetail === 'home' &&
          revealDeck.index < revealDeck.items.length - 1
        ) {
          e.preventDefault();
          mainView.querySelector<HTMLButtonElement>('#againButton')?.click();
          return;
        }
        if (e.key === 'Escape' && activeTab === 'reveal' && singleDetail && returnTabAfterDetail === 'reveal' && (revealBatch || revealDeck)) {
          e.preventDefault();
          mainView.querySelector<HTMLButtonElement>('#resultBack')?.click();
        }
      }
    },
    { capture: true },
  );

  renderAll();

  return {
    setCatalogSyncStatus(text: string | null): void {
      if (!text) {
        catalogSyncPill.hidden = true;
        catalogSyncPill.textContent = '';
      } else {
        catalogSyncPill.textContent = text;
        catalogSyncPill.hidden = false;
      }
    },
    onCatalogUpdated(): void {
      if (activeTab === 'binder') {
        const stats = engine.getCollectionStats();
        const subEl = mainView.querySelector<HTMLElement>('#binderView > p');
        if (subEl) {
          subEl.textContent = `已收录 ${stats.ownedCards.toLocaleString()} / ${stats.totalCards.toLocaleString()} · 舰船 ${stats.byCategory.ship.owned}/${stats.byCategory.ship.total.toLocaleString()} · 装备 ${stats.byCategory.equipment.owned}/${stats.byCategory.equipment.total.toLocaleString()} · 人物 ${stats.byCategory.figure.owned}/${stats.byCategory.figure.total.toLocaleString()} · 战役 ${stats.byCategory.battle.owned}/${stats.byCategory.battle.total.toLocaleString()}`;
        }
        if (binderSubTab !== 'synergies') {
          renderBinderCardsArea();
        }
      } else if (activeTab === 'market') {
        renderMarketView();
      }
    },
    onSaveHydrated(): void {
      sound.setEnabled(engine.getSave().settings.soundEnabled);
      fx.setReducedMotion(engine.getSave().settings.reducedMotion);
      if (activeTab !== 'reveal') {
        renderAll();
      }
    },
  };
}
