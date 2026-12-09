import {
  FACTIONS,
  RARITIES,
  formatYear,
  resolveAssetUrl,
  resolveSilhouetteUrl,
} from '../data/index.ts';
import type { NavalCard, VisualMode } from '../data/index.ts';

function toRomanTier(tier: number): string {
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', '★'];
  return romans[Math.max(0, Math.min(10, tier - 1))] ?? String(tier);
}

export function renderCardMediaHtml(
  card: NavalCard,
  visualMode: VisualMode,
  moduleBadge: { label: string; color: string },
  variant: 'portrait' | 'thumb' | 'tile' = 'portrait',
): string {
  const rarity = RARITIES[card.rarity];
  const faction = FACTIONS[card.faction];
  const silUrl = resolveSilhouetteUrl(card.media.silhouetteId);
  const usePhoto = visualMode === 'auto' && Boolean(card.media.imagePath);
  const imgUrl = usePhoto && card.media.imagePath ? resolveAssetUrl(card.media.imagePath) : '';

  const isGame = card.moduleId.startsWith('game-');
  const gameTier = card.category === 'ship' && card.detail.gameMeta ? toRomanTier(card.detail.gameMeta.tier) : '';
  const serialText =
    card.moduleId === 'game-wows'
      ? `WoWS · ${gameTier}级`
      : isGame
        ? `${moduleBadge.label} · ${faction.short}`
        : `${moduleBadge.label} · ${formatYear(card.yearStart)} · ${faction.short}`;

  if (variant === 'tile') {
    return `
      <div class="batch-media card-media ${isGame ? 'is-game' : 'is-history'} ${usePhoto ? 'mode-photo' : 'mode-silhouette'}"
           style="--rarity-color:${rarity.color}; --badge-color:${moduleBadge.color};">
        <div class="media-blueprint-grid" aria-hidden="true"></div>
        <div class="media-silhouette-wrap">
          <img class="media-silhouette-img" src="${silUrl}" alt="${card.name} 海军剪影" loading="lazy" draggable="false" />
        </div>
        ${
          usePhoto && !isGame
            ? `<img class="media-photo-blur" src="${imgUrl}" alt="" aria-hidden="true" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" />`
            : ''
        }
        ${
          usePhoto
            ? `<img class="media-photo-img" src="${imgUrl}" alt="${card.name}" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false"
                 onerror="const box=this.closest('.card-media');box?.classList.remove('mode-photo');box?.classList.add('mode-silhouette');box?.querySelector('.media-photo-blur')?.remove();this.remove();" />`
            : ''
        }
        <span class="rarity batch-grade notranslate ${rarity.key}" translate="no">${rarity.key}</span>
      </div>
    `;
  }

  const wrapClass = variant === 'thumb' ? 'thumb card-media' : 'portrait card-media';

  return `
    <div class="${wrapClass} ${isGame ? 'is-game' : 'is-history'} ${usePhoto ? 'mode-photo' : 'mode-silhouette'}"
         style="--rarity-color:${rarity.color}; --badge-color:${moduleBadge.color};">
      <div class="media-blueprint-grid" aria-hidden="true"></div>
      <div class="media-radar-sweep" aria-hidden="true"></div>

      <div class="media-silhouette-wrap">
        <img class="media-silhouette-img" src="${silUrl}" alt="${card.name} 海军剪影" loading="lazy" draggable="false" />
      </div>

      ${
        usePhoto
          ? `<img class="media-photo-img" src="${imgUrl}" alt="${card.name}" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false"
               onerror="this.closest('.card-media')?.classList.remove('mode-photo');this.closest('.card-media')?.classList.add('mode-silhouette');this.remove();" />`
          : ''
      }

      <div class="portrait-meta ${variant === 'thumb' ? 'binder-portrait-meta' : ''}">
        <span class="serial">${serialText}</span>
        ${variant === 'thumb' ? `<span class="rarity card-grade notranslate ${rarity.key}" translate="no">${rarity.key}</span>` : ''}
      </div>
    </div>
  `;
}
