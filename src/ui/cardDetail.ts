import {
  CATEGORIES,
  EQUIP_TYPE_LABELS,
  ERAS,
  FACTIONS,
  FATE_LABELS,
  FIGURE_ROLE_LABELS,
  RARITIES,
  formatYear,
  formatYearSpan,
} from '../data/index.ts';
import type { NavalCard, TraitDefinition, VisualMode } from '../data/index.ts';
import { renderCardMediaHtml, renderRadarSvg } from '../render/index.ts';

export interface CardDetailRenderOptions {
  card: NavalCard;
  snapshotIndex: number;
  score: number;
  visualMode: VisualMode;
  moduleBadge: { label: string; color: string };
  traitMap: ReadonlyMap<string, TraitDefinition>;
  isFavorite: boolean;
  isOwned: boolean;
  count: number;
  isNew?: boolean;
  triggeredPity?: 'none' | 'SR' | 'SSR' | 'UR';
  linkedCardName?: string;
  animate?: boolean;
  holdReveal?: boolean;
}

const SSR_TWINKLES_HTML = [
  { l: 8, t: 7, s: 14, d: 2.3, del: 0.1 },
  { l: 91, t: 9, s: 12, d: 2.7, del: 0.9 },
  { l: 5, t: 31, s: 10, d: 2.1, del: 1.4 },
  { l: 94, t: 28, s: 15, d: 2.6, del: 0.4 },
  { l: 15, t: 48, s: 11, d: 2.4, del: 1.8 },
  { l: 86, t: 46, s: 13, d: 2.8, del: 1.1 },
  { l: 6, t: 67, s: 12, d: 2.5, del: 0.6 },
  { l: 93, t: 69, s: 11, d: 2.2, del: 1.6 },
  { l: 12, t: 91, s: 14, d: 2.9, del: 0.3 },
  { l: 88, t: 92, s: 13, d: 2.3, del: 1.2 },
  { l: 52, t: 5, s: 10, d: 2.6, del: 0.8 },
]
  .map(
    (p) =>
      `<i style="left:${p.l}%;top:${p.t}%;--s:${p.s}px;--d:${p.d}s;--delay:${p.del}s"></i>`,
  )
  .join('');

const UR_MOTES_HTML = [
  { x: 9, d: 6.4, t: -1.2, s: 1.0, h: 330, w: 12 },
  { x: 18, d: 7.8, t: -4.1, s: 0.8, h: 35, w: -10 },
  { x: 26, d: 5.9, t: -2.6, s: 1.2, h: 55, w: 14 },
  { x: 35, d: 8.2, t: -6.0, s: 0.75, h: 158, w: -8 },
  { x: 43, d: 6.7, t: -0.9, s: 1.1, h: 205, w: 9 },
  { x: 52, d: 7.3, t: -5.2, s: 0.9, h: 268, w: -14 },
  { x: 61, d: 5.6, t: -3.4, s: 1.25, h: 320, w: 11 },
  { x: 69, d: 8.6, t: -7.1, s: 0.85, h: 24, w: -9 },
  { x: 77, d: 6.2, t: -1.8, s: 1.05, h: 145, w: 13 },
  { x: 84, d: 7.5, t: -4.7, s: 0.9, h: 215, w: -11 },
  { x: 91, d: 6.9, t: -2.9, s: 1.1, h: 280, w: 7 },
  { x: 14, d: 9.0, t: -8.3, s: 0.7, h: 48, w: 10 },
  { x: 48, d: 6.0, t: -3.8, s: 0.95, h: 340, w: -12 },
  { x: 73, d: 7.9, t: -6.4, s: 0.8, h: 185, w: 8 },
]
  .map(
    (m) =>
      `<i style="--x:${m.x}%;--d:${m.d}s;--t:${m.t}s;--s:${m.s};--h:${m.h}deg;--w:${m.w}px"></i>`,
  )
  .join('');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLifeFacts(card: NavalCard): [string, string][] {
  if (card.category === 'ship') {
    const d = card.detail;
    const perf =
      d.displacementTons && d.speedKnots
        ? `${Math.round(d.displacementTons / 1000)}kt·${d.speedKnots}节`
        : d.displacementTons
          ? `${d.displacementTons.toLocaleString()}吨`
          : d.speedKnots
            ? `${d.speedKnots} 节`
            : d.shipClassName;
    const third = d.gameMeta
      ? `Tier ${d.gameMeta.tier === 11 ? '★' : d.gameMeta.tier}`
      : (FATE_LABELS[d.fate] ?? d.fate);
    return [
      ['舰种', d.shipType],
      ['性能', perf],
      [d.gameMeta ? '分级' : '归宿', third],
    ];
  }
  if (card.category === 'equipment') {
    const d = card.detail;
    return [
      ['类别', EQUIP_TYPE_LABELS[d.equipType]],
      ['规格', d.specSummary],
      ['搭载', d.notableCarriers[0] ?? '通用列装'],
    ];
  }
  if (card.category === 'figure') {
    const d = card.detail;
    return [
      ['身份', FIGURE_ROLE_LABELS[d.role]],
      ['头衔', d.rankTitle],
      ['座舰/战役', d.flagships[0] ?? d.notableBattles[0] ?? '—'],
    ];
  }
  const d = card.detail;
  if (card.moduleId === 'media-cinema') {
    return [
      ['题材', d.theater],
      ['公映', d.dateText],
      ['主创', d.keyParticipants[0] ?? d.outcome],
    ];
  }
  return [
    ['战区', d.theater],
    ['日期', d.dateText],
    ['结局', d.outcome],
  ];
}

function computeTimelinePct(card: NavalCard, snapYear: number): number {
  const start = card.yearStart;
  const end = card.yearEnd ?? Math.max(start + 20, snapYear + 5);
  const span = Math.max(1, end - start);
  const ratio = (snapYear - start) / span;
  return Math.max(14, Math.min(94, Math.round(ratio * 100)));
}

export function renderFullCardHtml(opts: CardDetailRenderOptions): string {
  const { card, snapshotIndex, score, visualMode, moduleBadge, traitMap } = opts;
  const rarity = RARITIES[card.rarity];
  const grade = rarity.key;
  const faction = FACTIONS[card.faction];
  const era = ERAS[card.era];
  const cat = CATEGORIES[card.category];
  const snap = card.snapshots[snapshotIndex] ?? card.snapshots[0];
  const revealClass = opts.holdReveal ? 'hold' : opts.animate ? `reveal-${card.rarity}` : '';

  const facts = getLifeFacts(card);
  const lifePct = computeTimelinePct(card, snap.year);

  const traits = card.traitIds
    .map((tid) => traitMap.get(tid))
    .filter((t): t is TraitDefinition => Boolean(t));

  const visibleTraits = traits.slice(0, 3);
  const tagsHtml = visibleTraits
    .map((t) => {
      const tGrade = RARITIES[t.tier].key;
      return `<button type="button" class="ability-tag ${tGrade}" data-action="inspect-specs" title="${escapeHtml(t.description)}"><b>${tGrade}</b><span>${escapeHtml(t.name)}</span></button>`;
    })
    .join('');

  const hasMultiSnap = card.snapshots.length > 1;
  const snapLabel = `${formatYear(snap.year)}${snap.month ? `.${snap.month}` : ''} · ${escapeHtml(snap.title)}`;

  const badgesHtml = [
    opts.isNew ? '<span class="new-dot">NEW</span>' : '',
    opts.triggeredPity && opts.triggeredPity !== 'none'
      ? `<span class="pity-dot">${opts.triggeredPity}保底</span>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  return `
    <article class="card rarity-frame ${grade} ${revealClass}" data-tilt-card>
      <div class="card-body">
        <i class="edge" style="--z:-1px"></i>
        <i class="edge" style="--z:-2px"></i>
        <i class="edge" style="--z:-3px"></i>
        <div class="card-inner">
          ${card.rarity === 4 ? '<div class="foil-skin" aria-hidden="true"><i></i></div>' : ''}
          ${card.rarity === 3 ? `<div class="twinkles" aria-hidden="true">${SSR_TWINKLES_HTML}</div>` : ''}
          ${card.rarity === 4 ? `<div class="ur-motes" aria-hidden="true">${UR_MOTES_HTML}</div>` : ''}

          ${renderCardMediaHtml(card, visualMode, moduleBadge, 'portrait')}

          <div class="record">
            <div class="record-content">
              <div class="name-row">
                <span class="rarity name-grade notranslate ${grade}" translate="no">${grade}</span>
                <h2 title="${escapeHtml(card.name)}">${escapeHtml(card.name)}</h2>
                <button type="button" class="card-score notranslate" translate="no" data-action="inspect-specs" title="查看完整档案参数与素材来源">${score}</button>
              </div>

              <p class="origin" title="${escapeHtml(card.nameEn)}">
                ${escapeHtml(card.nameEn)} · ${cat.short} · ${faction.short} · ${era.label} (${formatYearSpan(card.yearStart, card.yearEnd)})
              </p>

              <dl class="life">
                ${facts
      .map(
        ([dt, dd]) =>
          `<div><dt>${escapeHtml(dt)}</dt><dd title="${escapeHtml(dd)}">${escapeHtml(dd)}</dd></div>`,
      )
      .join('')}
              </dl>

              <div class="life-line ${grade}" aria-hidden="true">
                <i style="width:${lifePct}%"></i>
              </div>

              <p class="wish ${hasMultiSnap ? 'clickable' : ''}" ${hasMultiSnap ? `data-action="cycle-snap" data-card-id="${card.id}" title="点击切换时间快照"` : ''}>
                <b>${snapLabel}${hasMultiSnap ? `<span class="snap-hint">(${snapshotIndex + 1}/${card.snapshots.length} ↻)</span>` : ''}</b>
                「${escapeHtml(snap.quote)}」
              </p>

              <div class="attributes">${renderRadarSvg(card)}</div>

              <div class="tags-heading">
                <strong>词条</strong>
                ${badgesHtml}
              </div>

              ${tagsHtml ? `<div class="tag-row">${tagsHtml}</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    </article>
  `;
}

export function bindCardTilt(root: HTMLElement): void {
  const card = root.querySelector<HTMLElement>('[data-tilt-card]');
  if (!card) return;
  let restTimer = 0;

  card.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    const rect = card.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    window.clearTimeout(restTimer);
    card.classList.remove('rest');
    card.classList.add('tilting');
    card.style.setProperty('--rx', `${((0.5 - py) * 8).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((px - 0.5) * 13).toFixed(2)}deg`);
    card.style.setProperty('--mx', `${(120 - px * 150).toFixed(1)}%`);
  });

  const reset = () => {
    if (!card.classList.contains('tilting')) return;
    card.classList.remove('tilting');
    card.classList.add('rest');
    card.style.removeProperty('--rx');
    card.style.removeProperty('--ry');
    card.style.removeProperty('--mx');
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(() => card.classList.remove('rest'), 460);
  };

  card.addEventListener('pointerleave', reset);
  card.addEventListener('pointerup', reset);
  card.addEventListener('pointercancel', reset);
}
