import { formatYear } from '../data/index.ts';
import type { CardCategory, NavalCard } from '../data/index.ts';

export type UrCutinTheme = CardCategory;

export interface UrCutinView {
  theme: UrCutinTheme;
  subVariant: string;
  kicker: string;
  quote: string;
  isLongQuote: boolean;
  stageHtml: string;
}

const CATEGORY_SEAL: Record<CardCategory, string> = {
  ship: '传奇舰影',
  figure: '沧海列传',
  battle: '史诗会战',
  equipment: '传奇武装',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickShipVariant(card: NavalCard): 'sail' | 'carrier' | 'submarine' | 'battleship' {
  const sil = card.media.silhouetteId || '';
  if (
    sil === 'ship_galleon' ||
    sil === 'ship_junk' ||
    sil === 'ship_trireme' ||
    sil === 'ship_turtle' ||
    card.era === 'ancient' ||
    card.era === 'sail'
  ) {
    return 'sail';
  }
  if (sil === 'ship_cv_ww2' || sil === 'ship_cv_modern') {
    return 'carrier';
  }
  if (sil === 'ship_sub_ww2' || sil === 'ship_sub_nuclear') {
    return 'submarine';
  }
  return 'battleship';
}

function pickFigureVariant(card: NavalCard): 'sail' | 'ancient' | 'modern' {
  const sil = card.media.silhouetteId || '';
  const role = card.category === 'figure' ? card.detail.role : undefined;
  if (sil === 'fig_ancient_commander' || card.era === 'ancient') {
    return 'ancient';
  }
  if (
    sil === 'fig_admiral_sail' ||
    role === 'explorer' ||
    role === 'corsair' ||
    card.era === 'sail'
  ) {
    return 'sail';
  }
  return 'modern';
}

function pickEquipmentVariant(card: NavalCard): 'aircraft' | 'ordnance' {
  const sil = card.media.silhouetteId || '';
  const equipType = card.category === 'equipment' ? card.detail.equipType : undefined;
  if (sil === 'equip_aircraft' || equipType === 'aircraft') {
    return 'aircraft';
  }
  return 'ordnance';
}

function renderShipSvg(variant: 'sail' | 'carrier' | 'submarine' | 'battleship'): string {
  if (variant === 'sail') {
    // Three-masted full-rigged galleon facing right, gliding across luminous golden waves
    return `
      <svg class="ur-sil-svg ur-sil-ship" viewBox="0 0 920 300" aria-hidden="true">
        <defs>
          <linearGradient id="urShipHull" x1="0" y1="0" x2="920" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1c1846"/>
            <stop offset="65%" stop-color="#0d0b24"/>
            <stop offset="100%" stop-color="#241b4e"/>
          </linearGradient>
          <linearGradient id="urGoldRim" x1="120" y1="0" x2="820" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#9fe8ff"/>
            <stop offset="35%" stop-color="#ffe7a3"/>
            <stop offset="70%" stop-color="#ffb85c"/>
            <stop offset="100%" stop-color="#ffd5f0"/>
          </linearGradient>
          <linearGradient id="urSailGlow" x1="0" y1="30" x2="0" y2="230" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#2c2560"/>
            <stop offset="100%" stop-color="#100d2a"/>
          </linearGradient>
          <linearGradient id="urWake" x1="60" y1="248" x2="760" y2="248" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffe6a3" stop-opacity="0"/>
            <stop offset="55%" stop-color="#ffe6a3" stop-opacity="0.72"/>
            <stop offset="92%" stop-color="#ffffff" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#9ee9ff" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <g class="ur-ship-vessel">
          <!-- Backlit rigging & masts -->
          <g stroke="url(#urGoldRim)" stroke-opacity="0.65" stroke-width="2" fill="none">
            <line x1="305" y1="50" x2="305" y2="215"/>
            <line x1="448" y1="18" x2="448" y2="218"/>
            <line x1="580" y1="44" x2="580" y2="212"/>
            <line x1="652" y1="186" x2="778" y2="122" stroke-width="3.2"/>
            <path d="M305 58 L448 28 L580 54 L768 126" stroke-opacity="0.38" stroke-width="1.4"/>
            <path d="M236 168 L305 58 L390 198 M365 202 L448 30 L526 200 M518 198 L580 54 L670 186" stroke-opacity="0.3" stroke-width="1.3"/>
          </g>
          <!-- Streaming royal pennants -->
          <path d="M448 20 Q484 11 520 22 Q486 26 448 30 Z" fill="url(#urGoldRim)" opacity="0.9"/>
          <path d="M580 46 Q610 38 638 48 Q610 52 580 55 Z" fill="url(#urGoldRim)" opacity="0.8"/>
          <path d="M305 52 Q334 44 358 52 Q334 56 305 60 Z" fill="url(#urGoldRim)" opacity="0.75"/>
          <!-- Full billowing sails (3 masts + jibs) -->
          <g fill="url(#urSailGlow)" stroke="url(#urGoldRim)" stroke-width="2.1" stroke-linejoin="round">
            <path d="M268 74 Q324 72 344 76 Q356 100 342 124 Q314 122 266 126 Q280 100 268 74 Z"/>
            <path d="M248 134 Q316 130 356 136 Q372 164 352 192 Q308 188 242 194 Q264 164 248 134 Z"/>
            <path d="M402 44 Q464 40 498 46 Q514 70 498 94 Q462 90 400 96 Q418 70 402 44 Z"/>
            <path d="M388 104 Q468 98 512 106 Q532 132 512 156 Q464 152 384 158 Q404 130 388 104 Z"/>
            <path d="M372 164 Q468 158 524 166 Q544 192 522 214 Q462 208 368 214 Q392 188 372 164 Z"/>
            <path d="M542 66 Q596 62 624 68 Q638 92 624 114 Q594 110 540 116 Q556 92 542 66 Z"/>
            <path d="M532 124 Q600 118 638 126 Q656 156 638 186 Q596 180 528 188 Q548 156 532 124 Z"/>
            <path d="M636 86 Q698 118 730 144 Q690 156 648 164 Q656 124 636 86 Z"/>
            <path d="M674 118 Q734 134 766 146 Q734 166 686 178 Q696 148 674 118 Z"/>
          </g>
          <!-- Tall stern castle + curved galleon hull -->
          <path d="M214 176 L264 176 L278 198 L334 204 L574 204 L668 186 L720 198 Q694 232 652 246 L252 246 Q226 232 214 176 Z"
                fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2.4" stroke-linejoin="round"/>
          <!-- Illuminated gunports along hull -->
          <g fill="#ffe39b" opacity="0.85">
            <rect x="330" y="218" width="9" height="5" rx="1.5"/>
            <rect x="360" y="219" width="9" height="5" rx="1.5"/>
            <rect x="390" y="220" width="9" height="5" rx="1.5"/>
            <rect x="420" y="220" width="9" height="5" rx="1.5"/>
            <rect x="450" y="220" width="9" height="5" rx="1.5"/>
            <rect x="480" y="220" width="9" height="5" rx="1.5"/>
            <rect x="510" y="219" width="9" height="5" rx="1.5"/>
            <rect x="540" y="218" width="9" height="5" rx="1.5"/>
            <rect x="570" y="216" width="9" height="5" rx="1.5"/>
            <rect x="234" y="192" width="12" height="10" rx="2"/>
          </g>
          <!-- Luminous bow splash & wake trail -->
          <path d="M76 248 Q220 242 440 248 Q640 252 736 242 Q710 258 640 256 Q420 258 76 248 Z" fill="url(#urWake)"/>
          <path d="M680 245 Q710 225 742 239 Q722 246 752 248 Q716 254 680 245 Z" fill="#fff6d6" opacity="0.9"/>
        </g>
        <line x1="20" y1="250" x2="900" y2="250" stroke="url(#urGoldRim)" stroke-opacity="0.45" stroke-width="1.4"/>
        <path d="M140 264 Q340 258 540 265 T820 263" fill="none" stroke="#9be6ff" stroke-opacity="0.32" stroke-width="1.6" stroke-dasharray="28 18"/>
        <path d="M210 278 Q440 273 680 279" fill="none" stroke="#ffe194" stroke-opacity="0.22" stroke-width="1.2" stroke-dasharray="18 22"/>
      </svg>`;
  }

  if (variant === 'carrier') {
    // Aircraft carrier with angled flight deck, tall radar mast + 3 jets streaking overhead
    return `
      <svg class="ur-sil-svg ur-sil-ship" viewBox="0 0 920 300" aria-hidden="true">
        <defs>
          <linearGradient id="urShipHull" x1="0" y1="0" x2="920" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1c1846"/>
            <stop offset="65%" stop-color="#0d0b24"/>
            <stop offset="100%" stop-color="#241b4e"/>
          </linearGradient>
          <linearGradient id="urGoldRim" x1="120" y1="0" x2="820" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#9fe8ff"/>
            <stop offset="40%" stop-color="#ffe7a3"/>
            <stop offset="75%" stop-color="#ffb85c"/>
            <stop offset="100%" stop-color="#ffd5f0"/>
          </linearGradient>
          <linearGradient id="urWake" x1="40" y1="248" x2="780" y2="248" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#9fe8ff" stop-opacity="0"/>
            <stop offset="65%" stop-color="#ffe6a3" stop-opacity="0.72"/>
            <stop offset="94%" stop-color="#ffffff" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#9ee9ff" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <g class="ur-ship-jets">
          <path d="M370 116 L572 48" stroke="url(#urGoldRim)" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="12 8"/>
          <path d="M438 142 L676 74" stroke="#9be6ff" stroke-opacity="0.45" stroke-width="1.8" stroke-dasharray="10 8"/>
          <path d="M510 154 L768 96" stroke="url(#urGoldRim)" stroke-opacity="0.42" stroke-width="1.6" stroke-dasharray="8 8"/>
          <path d="M568 42 L606 38 L586 52 L592 59 L576 54 L564 59 L572 50 Z" fill="#fff3cc" stroke="url(#urGoldRim)" stroke-width="1.2"/>
          <path d="M674 68 L716 63 L694 78 L700 86 L682 80 L668 86 L678 76 Z" fill="#fff3cc" stroke="url(#urGoldRim)" stroke-width="1.2"/>
          <path d="M766 90 L800 86 L782 98 L788 104 L773 100 L762 104 L770 96 Z" fill="#d9f4ff" stroke="#9be6ff" stroke-width="1"/>
        </g>
        <g class="ur-ship-vessel">
          <polygon points="410,126 760,34 830,118" fill="url(#urGoldRim)" opacity="0.1"/>
          <path d="M366 196 L372 150 L396 142 L426 142 L434 162 L448 164 L452 196 Z"
                fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
          <!-- Visible tall radar mast & crossbars (userSpaceOnUse gradient) -->
          <line x1="406" y1="142" x2="406" y2="96" stroke="url(#urGoldRim)" stroke-width="2.6"/>
          <line x1="388" y1="112" x2="424" y2="112" stroke="url(#urGoldRim)" stroke-width="2"/>
          <line x1="394" y1="124" x2="418" y2="124" stroke="url(#urGoldRim)" stroke-width="1.6"/>
          <rect x="401" y="92" width="10" height="6" rx="1.5" fill="#ffe7a3"/>
          <path d="M138 196 L798 190 L776 206 L746 210 L718 246 L186 246 L160 212 Z"
                fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2.4" stroke-linejoin="round"/>
          <line x1="148" y1="195" x2="788" y2="190" stroke="#fff2c2" stroke-width="2.6" opacity="0.85"/>
          <g fill="#ffe39b" opacity="0.72">
            <rect x="242" y="214" width="38" height="8" rx="2"/>
            <rect x="304" y="214" width="38" height="8" rx="2"/>
            <rect x="520" y="214" width="46" height="8" rx="2"/>
          </g>
          <path d="M52 248 Q260 243 490 248 Q690 251 774 242 Q748 258 672 256 Q440 258 52 248 Z" fill="url(#urWake)"/>
          <path d="M724 244 Q754 226 786 239 Q766 246 796 248 Q760 255 724 244 Z" fill="#fff6d6" opacity="0.9"/>
        </g>
        <line x1="20" y1="250" x2="900" y2="250" stroke="url(#urGoldRim)" stroke-opacity="0.45" stroke-width="1.4"/>
        <path d="M120 266 Q380 260 660 266 T860 264" fill="none" stroke="#9be6ff" stroke-opacity="0.34" stroke-width="1.6" stroke-dasharray="30 16"/>
      </svg>`;
  }

  if (variant === 'submarine') {
    // Sleek submarine cruising through glowing sonar pulses with crisp periscopes
    return `
      <svg class="ur-sil-svg ur-sil-ship" viewBox="0 0 920 300" aria-hidden="true">
        <defs>
          <linearGradient id="urShipHull" x1="0" y1="0" x2="920" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#13223e"/>
            <stop offset="65%" stop-color="#0a1026"/>
            <stop offset="100%" stop-color="#172c4d"/>
          </linearGradient>
          <linearGradient id="urSonarRim" x1="140" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6ef2ff"/>
            <stop offset="50%" stop-color="#ffe6a3"/>
            <stop offset="100%" stop-color="#8bf7ff"/>
          </linearGradient>
        </defs>
        <g class="ur-sonar-rings" fill="none" stroke="url(#urSonarRim)">
          <circle cx="480" cy="186" r="66" stroke-width="1.6" stroke-opacity="0.55"/>
          <circle cx="480" cy="186" r="118" stroke-width="1.3" stroke-opacity="0.35" stroke-dasharray="14 10"/>
          <circle cx="480" cy="186" r="172" stroke-width="1" stroke-opacity="0.22"/>
        </g>
        <g class="ur-ship-vessel">
          <!-- Periscopes & radar snorkel (userSpaceOnUse so vertical masts render crisp!) -->
          <line x1="474" y1="138" x2="474" y2="82" stroke="url(#urSonarRim)" stroke-width="3" stroke-linecap="round"/>
          <line x1="494" y1="138" x2="494" y2="98" stroke="url(#urSonarRim)" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="510" y1="138" x2="510" y2="112" stroke="#8ff6ff" stroke-opacity="0.7" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M474 82 L488 82" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <path d="M430 184 L444 138 L522 138 L544 184 Z"
                fill="url(#urShipHull)" stroke="url(#urSonarRim)" stroke-width="2.3" stroke-linejoin="round"/>
          <path d="M498 158 L548 156 L544 164 L496 164 Z" fill="#182a4c" stroke="url(#urSonarRim)" stroke-width="1.4"/>
          <path d="M186 196 L156 168 L174 168 L208 190 L264 184 L668 184 Q756 184 786 208 Q756 232 668 232 L254 232 L204 222 L172 246 L156 246 L186 218 Z"
                fill="url(#urShipHull)" stroke="url(#urSonarRim)" stroke-width="2.5" stroke-linejoin="round"/>
          <line x1="274" y1="208" x2="682" y2="208" stroke="#8ff6ff" stroke-opacity="0.4" stroke-width="1.6" stroke-dasharray="16 12"/>
          <g fill="#9ef8ff" opacity="0.68">
            <circle cx="136" cy="206" r="4.5"/>
            <circle cx="114" cy="200" r="3.4"/>
            <circle cx="96" cy="212" r="2.8"/>
            <circle cx="72" cy="204" r="2.4"/>
            <circle cx="48" cy="198" r="2"/>
          </g>
        </g>
        <line x1="20" y1="256" x2="900" y2="256" stroke="url(#urSonarRim)" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="22 14"/>
      </svg>`;
  }

  // Default: Iconic Battleship / Dreadnought / Heavy Cruiser silhouette facing right with tall mast, searchlights & triple turrets
  return `
    <svg class="ur-sil-svg ur-sil-ship" viewBox="0 0 920 300" aria-hidden="true">
      <defs>
        <linearGradient id="urShipHull" x1="0" y1="0" x2="920" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1c1846"/>
          <stop offset="62%" stop-color="#0d0b24"/>
          <stop offset="100%" stop-color="#241b4e"/>
        </linearGradient>
        <linearGradient id="urGoldRim" x1="120" y1="0" x2="820" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9fe8ff"/>
          <stop offset="35%" stop-color="#ffe7a3"/>
          <stop offset="72%" stop-color="#ffb85c"/>
          <stop offset="100%" stop-color="#ffd5f0"/>
        </linearGradient>
        <linearGradient id="urBeam" x1="460" y1="110" x2="880" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fff4c4" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#9be6ff" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="urWake" x1="40" y1="248" x2="810" y2="248" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9fe8ff" stop-opacity="0"/>
          <stop offset="58%" stop-color="#ffe6a3" stop-opacity="0.72"/>
          <stop offset="93%" stop-color="#ffffff" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#9ee9ff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <g class="ur-ship-vessel">
        <polygon class="ur-ship-beam" points="484,98 830,12 886,84" fill="url(#urBeam)"/>
        <polygon class="ur-ship-beam" points="434,112 720,4 786,52" fill="url(#urBeam)" opacity="0.65"/>
        <path d="M402 128 Q326 98 228 104 Q158 108 86 92 Q158 124 252 126 Q334 128 398 144 Z"
              fill="#a398ff" opacity="0.14"/>
        <!-- Rear mast, cross-yards & stern crane -->
        <path d="M294 196 L310 112 L320 112 L326 196 Z" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="1.8"/>
        <line x1="315" y1="112" x2="315" y2="76" stroke="url(#urGoldRim)" stroke-width="2.2"/>
        <line x1="292" y1="96" x2="338" y2="96" stroke="url(#urGoldRim)" stroke-width="1.8"/>
        <line x1="202" y1="200" x2="176" y2="162" stroke="url(#urGoldRim)" stroke-width="2"/>
        <!-- Aerial wires between masts -->
        <path d="M315 80 Q395 94 473 50" fill="none" stroke="#ffe7a3" stroke-opacity="0.32" stroke-width="1.2"/>
        <!-- Raked funnel -->
        <path d="M376 196 L392 124 L424 124 L414 196 Z" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <!-- Towering Pagoda Bridge + Radar Director + Mast -->
        <path d="M430 198 L442 120 L458 96 L486 96 L498 118 L510 144 L524 198 Z"
              fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="454" y="76" width="38" height="20" rx="2" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <line x1="473" y1="76" x2="473" y2="34" stroke="url(#urGoldRim)" stroke-width="2.6"/>
        <line x1="448" y1="54" x2="498" y2="54" stroke="url(#urGoldRim)" stroke-width="2"/>
        <line x1="458" y1="43" x2="488" y2="43" stroke="url(#urGoldRim)" stroke-width="1.6"/>
        <!-- Aft turret (C) -->
        <path d="M224 208 L234 190 L278 190 L286 208 Z" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <line x1="230" y1="196" x2="166" y2="188" stroke="url(#urGoldRim)" stroke-width="3.6" stroke-linecap="round"/>
        <line x1="232" y1="201" x2="172" y2="195" stroke="url(#urGoldRim)" stroke-width="2.4" stroke-linecap="round"/>
        <!-- Superfiring forward turret (B) -->
        <path d="M532 194 L540 174 L588 174 L596 194 Z" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <line x1="588" y1="180" x2="664" y2="164" stroke="url(#urGoldRim)" stroke-width="3.8" stroke-linecap="round"/>
        <line x1="588" y1="186" x2="658" y2="173" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Forward turret (A) -->
        <path d="M600 208 L608 190 L656 190 L664 208 Z" fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <line x1="656" y1="196" x2="736" y2="182" stroke="url(#urGoldRim)" stroke-width="4" stroke-linecap="round"/>
        <line x1="656" y1="202" x2="728" y2="191" stroke="url(#urGoldRim)" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Colossal Battleship Hull -->
        <path d="M126 212 L198 206 L690 204 L818 184 L772 246 L160 246 Z"
              fill="url(#urShipHull)" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linejoin="round"/>
        <g fill="#ffe69c" opacity="0.85">
          <rect x="462" y="84" width="22" height="4" rx="1.5"/>
          <rect x="454" y="108" width="32" height="4" rx="1.5"/>
          <circle cx="348" cy="222" r="2.2"/><circle cx="378" cy="222" r="2.2"/><circle cx="408" cy="222" r="2.2"/>
          <circle cx="438" cy="222" r="2.2"/><circle cx="468" cy="222" r="2.2"/><circle cx="498" cy="222" r="2.2"/>
          <circle cx="528" cy="222" r="2.2"/><circle cx="558" cy="222" r="2.2"/>
        </g>
        <path d="M40 248 Q260 242 520 248 Q710 251 802 240 Q774 258 696 256 Q440 259 40 248 Z" fill="url(#urWake)"/>
        <path d="M746 244 Q778 220 812 234 Q792 244 824 247 Q786 254 746 244 Z" fill="#fff7db" opacity="0.92"/>
      </g>
      <line x1="20" y1="250" x2="900" y2="250" stroke="url(#urGoldRim)" stroke-opacity="0.45" stroke-width="1.4"/>
      <path d="M100 265 Q360 259 640 266 T860 263" fill="none" stroke="#9be6ff" stroke-opacity="0.34" stroke-width="1.6" stroke-dasharray="32 18"/>
      <path d="M180 279 Q460 274 740 280" fill="none" stroke="#ffe194" stroke-opacity="0.22" stroke-width="1.2" stroke-dasharray="20 22"/>
    </svg>`;
}

function renderFigureSvg(variant: 'sail' | 'ancient' | 'modern'): string {
  // Sculpted anatomical three-quarter / heroic standing naval silhouettes with natural necks, shoulders, hats & windswept cloaks
  let hatAndBody = '';
  if (variant === 'sail') {
    // Age-of-Sail Admiral / Navigator / Corsair: sculpted side-facing heroic silhouette with classic curved bicorne hat,
    // high naval collar, strong shoulders, spyglass raised in right hand, and flowing cape streaming back in the sea wind!
    hatAndBody = `
      <!-- Wind-swept greatcoat & cape flowing back to left -->
      <path class="ur-fig-cape-flutter"
            d="M270 198 C222 204 166 226 118 286 C100 308 88 332 82 354 L236 354 C244 306 258 264 276 224 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2" stroke-linejoin="round" opacity="0.94"/>
      <!-- Sculpted Admiral torso, neck, high collar, shoulder & spyglass arm -->
      <path class="ur-fig-cloak"
            d="M214 354
               C218 302 226 250 242 214
               C252 194 268 184 286 178
               L286 164
               C275 156 271 142 273 116
               L330 116
               C333 130 336 140 339 148
               C340 151 337 154 334 155
               C335 162 332 169 324 173
               L320 180
               C344 188 364 198 378 214
               L422 192 L456 176 L460 186 L422 206
               C408 224 394 240 384 252
               C390 284 396 318 402 354 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linejoin="round"/>
      <!-- Brass spyglass gleam held toward horizon -->
      <path d="M418 194 L468 170 L472 178 L422 202 Z" fill="url(#urGoldRim)" opacity="0.92"/>
      <!-- Admiral collar & braided gold epaulette -->
      <path d="M276 184 L302 228 L328 184" fill="none" stroke="url(#urGoldRim)" stroke-width="2" stroke-opacity="0.72"/>
      <path d="M242 200 Q264 188 286 196 L282 208 Q260 204 238 212 Z" fill="url(#urGoldRim)" opacity="0.88"/>
      <path d="M336 194 Q358 190 376 204 L368 214 Q352 204 332 206 Z" fill="url(#urGoldRim)" opacity="0.82"/>
      <!-- Classic Napoleonic curved Bicorne Admiral Hat seated cleanly on brow -->
      <path d="M222 132
               C234 98 268 76 308 76
               C348 76 378 96 388 128
               C356 120 328 118 302 120
               C276 122 248 128 222 132 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M240 126 C272 112 334 110 374 124" fill="none" stroke="#fff0bc" stroke-width="1.5" stroke-opacity="0.65"/>
      <circle cx="316" cy="100" r="6.5" fill="#ffe7a3" opacity="0.9"/>
    `;
  } else if (variant === 'ancient') {
    // Ancient Naval Commander (Zheng He / Classical Strategist): flowing battle banner + tall imperial guan/helm + armored shoulders
    hatAndBody = `
      <!-- Tall war standard & fluttering banner behind shoulder -->
      <line x1="186" y1="54" x2="186" y2="354" stroke="url(#urGoldRim)" stroke-width="2.8" stroke-opacity="0.78"/>
      <path class="ur-fig-cape-flutter"
            d="M186 72 C142 84 106 110 82 148 C118 152 146 168 172 192 L186 178 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2" opacity="0.86"/>
      <!-- Sculpted ancient commander silhouette: helmet crest, neck, layered pauldrons, commanding sleeve -->
      <path class="ur-fig-cloak"
            d="M188 354
               C196 294 206 242 228 210
               C244 192 266 184 284 178
               L284 162
               C272 152 270 132 276 118
               C282 104 292 98 302 98
               C314 98 326 106 330 120
               C334 134 332 154 318 164
               L318 178
               C338 184 362 192 378 210
               C400 242 412 294 420 354 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linejoin="round"/>
      <!-- Layered armor pauldrons & chest sash -->
      <path d="M214 218 Q246 190 282 204 L274 226 Q240 220 206 234 Z" fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.2"/>
      <path d="M390 218 Q358 190 322 204 L330 226 Q364 220 398 234 Z" fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.2"/>
      <path d="M254 226 L350 328 M350 226 L254 328" stroke="url(#urGoldRim)" stroke-opacity="0.42" stroke-width="2"/>
      <!-- Imperial naval crown / crested helmet & streaming plume -->
      <path d="M270 118 C272 86 286 70 302 68 C318 70 332 86 334 118 C314 110 290 110 270 118 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.4"/>
      <path d="M302 68 C332 54 362 62 384 86 C356 80 336 86 322 96"
            fill="none" stroke="url(#urGoldRim)" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else {
    // Modern / WW2 Fleet Admiral: crisp heroic three-quarter silhouette with sculpted jaw/neck, peaked officer cap,
    // double-breasted bridge coat & windswept draped admiral cloak!
    hatAndBody = `
      <!-- Draped admiral coat cape sweeping gracefully in the bridge wind -->
      <path class="ur-fig-cape-flutter"
            d="M340 198 C392 208 442 238 486 300 C500 320 510 338 516 354 L388 354 C378 308 364 264 342 224 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2" stroke-linejoin="round" opacity="0.92"/>
      <!-- Sculpted Admiral head profile, neck, squared naval uniform shoulders & torso -->
      <path class="ur-fig-cloak"
            d="M192 354
               C198 302 208 244 224 212
               C236 192 262 184 282 178
               L282 162
               C270 152 268 134 272 122
               L330 122
               C333 130 337 137 340 143
               C340 147 336 150 333 151
               C334 159 330 166 322 170
               L320 178
               C344 184 368 192 380 212
               C396 244 406 302 412 354 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.5" stroke-linejoin="round"/>
      <!-- Squared gold Fleet Admiral shoulder boards -->
      <path d="M226 196 L278 186 L280 202 L222 212 Z" fill="url(#urGoldRim)" opacity="0.9"/>
      <path d="M376 196 L324 186 L322 202 L380 212 Z" fill="url(#urGoldRim)" opacity="0.9"/>
      <!-- Sharp double-breasted collar lapels & brass buttons -->
      <path d="M276 184 L301 244 L326 184" fill="none" stroke="url(#urGoldRim)" stroke-width="2.1" stroke-opacity="0.78"/>
      <path d="M272 208 L294 234 M330 208 L308 234" stroke="url(#urGoldRim)" stroke-width="1.6" stroke-opacity="0.55"/>
      <g fill="#ffe7a3" opacity="0.85">
        <circle cx="276" cy="264" r="3.2"/><circle cx="326" cy="264" r="3.2"/>
        <circle cx="276" cy="292" r="3.2"/><circle cx="326" cy="292" r="3.2"/>
        <circle cx="276" cy="320" r="3.2"/><circle cx="326" cy="320" r="3.2"/>
      </g>
      <!-- Authentic Peaked Naval Officer Cap (slight heroic tilt, crisp visor) -->
      <path d="M250 112
               C252 86 276 76 304 76
               C332 76 354 88 356 112
               L346 122 L262 122 Z"
            fill="url(#urFigFill)" stroke="url(#urGoldRim)" stroke-width="2.4" stroke-linejoin="round"/>
      <!-- Glossy cap visor projecting forward to right -->
      <path d="M266 120 L356 120 C366 120 368 127 354 130 C328 134 292 132 266 126 Z"
            fill="#141132" stroke="url(#urGoldRim)" stroke-width="2"/>
      <!-- Golden cap oak-leaf anchor emblem -->
      <polygon points="304,88 311,99 304,107 297,99" fill="#ffe7a3"/>
    `;
  }

  return `
    <svg class="ur-sil-svg ur-sil-figure" viewBox="0 0 600 360" aria-hidden="true">
      <defs>
        <linearGradient id="urFigFill" x1="0" y1="60" x2="0" y2="354" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1e194c"/>
          <stop offset="58%" stop-color="#0d0b24"/>
          <stop offset="100%" stop-color="#07061a"/>
        </linearGradient>
        <linearGradient id="urGoldRim" x1="100" y1="60" x2="500" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9fe8ff"/>
          <stop offset="35%" stop-color="#fff0bc"/>
          <stop offset="70%" stop-color="#ffb85c"/>
          <stop offset="100%" stop-color="#ffd5f0"/>
        </linearGradient>
        <radialGradient id="urEclipse" cx="300" cy="178" r="172" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffe8a6" stop-opacity="0.46"/>
          <stop offset="46%" stop-color="#8b6eff" stop-opacity="0.2"/>
          <stop offset="100%" stop-color="#07061a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <!-- Backlight eclipse halo & rotating celestial astrolabe ring -->
      <circle cx="300" cy="178" r="172" fill="url(#urEclipse)"/>
      <g class="ur-fig-halo" fill="none" stroke="url(#urGoldRim)">
        <circle cx="300" cy="178" r="126" stroke-width="1.6" stroke-opacity="0.52"/>
        <circle cx="300" cy="178" r="146" stroke-width="1.1" stroke-opacity="0.32" stroke-dasharray="10 12"/>
        <path d="M300 22 L308 48 L300 42 L292 48 Z M300 334 L308 308 L300 314 L292 308 Z M144 178 L170 170 L164 178 L170 186 Z M456 178 L430 170 L436 178 L430 186 Z"
              fill="#ffe7a3" fill-opacity="0.65" stroke="none"/>
      </g>
      <g class="ur-fig-hero">
        ${hatAndBody}
      </g>
      <line x1="60" y1="354" x2="540" y2="354" stroke="url(#urGoldRim)" stroke-opacity="0.42" stroke-width="1.4"/>
    </svg>`;
}

function renderBattleSvg(isCinema: boolean): string {
  // Two ornate curved naval sabers slashing in and crossing at center with blazing clash star
  const cinemaBeams = isCinema
    ? `
      <g opacity="0.2">
        <polygon points="80,350 280,18 360,18 160,350" fill="url(#urGoldRim)"/>
        <polygon points="560,350 360,18 280,18 480,350" fill="url(#urGoldRim)"/>
      </g>`
    : '';

  return `
    <svg class="ur-sil-svg ur-sil-battle" viewBox="0 0 640 360" aria-hidden="true">
      <defs>
        <linearGradient id="urBladeL" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stop-color="#3b346c"/>
          <stop offset="45%" stop-color="#d8e9ff"/>
          <stop offset="78%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#ffe7a3"/>
        </linearGradient>
        <linearGradient id="urBladeR" x1="1" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#3b346c"/>
          <stop offset="45%" stop-color="#ffe6a8"/>
          <stop offset="78%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#9ee9ff"/>
        </linearGradient>
        <linearGradient id="urGoldRim" x1="140" y1="40" x2="500" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9fe8ff"/>
          <stop offset="38%" stop-color="#fff0b8"/>
          <stop offset="72%" stop-color="#ffb85c"/>
          <stop offset="100%" stop-color="#ffd5f0"/>
        </linearGradient>
        <linearGradient id="urHiltGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff3c4"/>
          <stop offset="45%" stop-color="#f2c45a"/>
          <stop offset="100%" stop-color="#b87822"/>
        </linearGradient>
        <radialGradient id="urClashGlow" cx="320" cy="182" r="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
          <stop offset="28%" stop-color="#ffe89c" stop-opacity="0.72"/>
          <stop offset="62%" stop-color="#ff8ec8" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#07061a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${cinemaBeams}
      <!-- Rotating nautical crest behind crossed blades -->
      <g class="ur-battle-crest" fill="none" stroke="url(#urGoldRim)">
        <circle cx="320" cy="182" r="120" stroke-width="1.5" stroke-opacity="0.45"/>
        <circle cx="320" cy="182" r="142" stroke-width="1.1" stroke-opacity="0.28" stroke-dasharray="8 10"/>
        <polygon points="320,38 332,162 456,182 332,202 320,326 308,202 184,182 308,162"
                 fill="#ffe6a3" fill-opacity="0.1" stroke="url(#urGoldRim)" stroke-opacity="0.35" stroke-width="1"/>
      </g>
      <!-- Expanding shockwave rings at exact blade impact -->
      <circle class="ur-clash-ring" cx="320" cy="182" r="108" fill="none" stroke="#fff3c4" stroke-width="3"/>
      <circle class="ur-clash-ring ur-clash-ring-2" cx="320" cy="182" r="136" fill="none" stroke="#9be6ff" stroke-width="1.8"/>

      <!-- Left Naval Saber (bottom-left hilt -> top-right tip) -->
      <g class="ur-saber-left">
        <g transform="translate(320 182) rotate(44)">
          <path d="M-8 66 L-10 -150 Q-4 -186 4 -202 Q10 -174 8 -144 L8 66 Z"
                fill="url(#urBladeL)" stroke="#0d0b24" stroke-width="2" stroke-linejoin="round"/>
          <line x1="0" y1="54" x2="0" y2="-156" stroke="#1c1946" stroke-opacity="0.55" stroke-width="2.2"/>
          <path d="M-30 66 L32 66 L26 78 L-24 78 Z" fill="url(#urHiltGold)" stroke="#1b1436" stroke-width="1.5"/>
          <path d="M24 72 Q42 104 20 132 L10 128 Q26 104 14 78 Z" fill="url(#urHiltGold)" opacity="0.95"/>
          <rect x="-8" y="78" width="16" height="48" rx="4" fill="#171236" stroke="url(#urHiltGold)" stroke-width="2"/>
          <line x1="-8" y1="90" x2="8" y2="96" stroke="#ffe7a3" stroke-width="1.4"/>
          <line x1="-8" y1="104" x2="8" y2="110" stroke="#ffe7a3" stroke-width="1.4"/>
          <circle cx="0" cy="134" r="10" fill="url(#urHiltGold)" stroke="#1b1436" stroke-width="1.5"/>
        </g>
      </g>

      <!-- Right Naval Saber (bottom-right hilt -> top-left tip) -->
      <g class="ur-saber-right">
        <g transform="translate(320 182) rotate(-44)">
          <path d="M-8 66 L-8 -144 Q-10 -174 -4 -202 Q4 -186 10 -150 L8 66 Z"
                fill="url(#urBladeR)" stroke="#0d0b24" stroke-width="2" stroke-linejoin="round"/>
          <line x1="0" y1="54" x2="0" y2="-156" stroke="#1c1946" stroke-opacity="0.55" stroke-width="2.2"/>
          <path d="M-32 66 L30 66 L24 78 L-26 78 Z" fill="url(#urHiltGold)" stroke="#1b1436" stroke-width="1.5"/>
          <path d="M-24 72 Q-42 104 -20 132 L-10 128 Q-26 104 -14 78 Z" fill="url(#urHiltGold)" opacity="0.95"/>
          <rect x="-8" y="78" width="16" height="48" rx="4" fill="#171236" stroke="url(#urHiltGold)" stroke-width="2"/>
          <line x1="-8" y1="96" x2="8" y2="90" stroke="#ffe7a3" stroke-width="1.4"/>
          <line x1="-8" y1="110" x2="8" y2="104" stroke="#ffe7a3" stroke-width="1.4"/>
          <circle cx="0" cy="134" r="10" fill="url(#urHiltGold)" stroke="#1b1436" stroke-width="1.5"/>
        </g>
      </g>

      <!-- Blazing X-clash spark flash at exact blade intersection -->
      <g class="ur-clash-spark">
        <circle cx="320" cy="182" r="82" fill="url(#urClashGlow)"/>
        <polygon points="320,96 329,170 404,182 329,194 320,268 311,194 236,182 311,170" fill="#ffffff"/>
        <polygon points="320,148 336,182 320,216 304,182" fill="#fff7d6"/>
        <!-- Clean outer flying sparks that never collide with hilt guards -->
        <g stroke="#fff2bf" stroke-width="2.4" stroke-linecap="round">
          <line x1="320" y1="84" x2="320" y2="54"/>
          <line x1="418" y1="182" x2="452" y2="182"/>
          <line x1="222" y1="182" x2="188" y2="182"/>
          <line x1="362" y1="112" x2="380" y2="88"/>
          <line x1="278" y1="112" x2="260" y2="88"/>
        </g>
      </g>
    </svg>`;
}

function renderEquipmentSvg(variant: 'aircraft' | 'ordnance'): string {
  if (variant === 'aircraft') {
    return `
      <svg class="ur-sil-svg ur-sil-equip" viewBox="0 0 880 300" aria-hidden="true">
        <defs>
          <linearGradient id="urEquipFill" x1="0" y1="0" x2="880" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1c1946"/>
            <stop offset="100%" stop-color="#0b0922"/>
          </linearGradient>
          <linearGradient id="urGoldRim" x1="240" y1="0" x2="720" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#8bf2ff"/>
            <stop offset="45%" stop-color="#fff0bc"/>
            <stop offset="100%" stop-color="#ff99d6"/>
          </linearGradient>
          <linearGradient id="urTrail" x1="90" y1="260" x2="600" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#9be6ff" stop-opacity="0"/>
            <stop offset="70%" stop-color="#ffe7a3" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.95"/>
          </linearGradient>
        </defs>
        <g class="ur-equip-hud" fill="none" stroke="url(#urGoldRim)">
          <circle cx="440" cy="156" r="108" stroke-width="1.4" stroke-opacity="0.45" stroke-dasharray="18 10"/>
          <circle cx="440" cy="156" r="72" stroke-width="1" stroke-opacity="0.3"/>
          <path d="M312 156 H356 M524 156 H568 M440 28 V72 M440 240 V284" stroke-width="1.6" stroke-opacity="0.5"/>
        </g>
        <g class="ur-equip-flight">
          <path d="M92 252 L478 134" stroke="url(#urTrail)" stroke-width="6" stroke-linecap="round"/>
          <path d="M120 264 L486 148" stroke="url(#urTrail)" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
          <path d="M230 278 L606 168" stroke="url(#urTrail)" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
          <g transform="translate(506 130) rotate(-17)">
            <path d="M98 0 L38 -12 L-14 -72 L-38 -70 L-12 -14 L-66 -12 L-84 -32 L-96 -30 L-82 -4 L-82 4 L-96 30 L-84 32 L-66 12 L-12 14 L-38 70 L-14 72 L38 12 Z"
                  fill="url(#urEquipFill)" stroke="url(#urGoldRim)" stroke-width="2.4" stroke-linejoin="round"/>
            <ellipse cx="46" cy="0" rx="18" ry="5" fill="#fff2c2" opacity="0.75"/>
          </g>
          <g transform="translate(626 166) rotate(-17) scale(0.68)">
            <path d="M98 0 L38 -12 L-14 -72 L-38 -70 L-12 -14 L-66 -12 L-84 -32 L-96 -30 L-82 -4 L-82 4 L-96 30 L-84 32 L-66 12 L-12 14 L-38 70 L-14 72 L38 12 Z"
                  fill="url(#urEquipFill)" stroke="url(#urGoldRim)" stroke-width="2.6" stroke-linejoin="round"/>
          </g>
        </g>
      </svg>`;
  }

  return `
    <svg class="ur-sil-svg ur-sil-equip" viewBox="0 0 880 300" aria-hidden="true">
      <defs>
        <linearGradient id="urEquipFill" x1="0" y1="0" x2="880" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1c1946"/>
          <stop offset="100%" stop-color="#0b0922"/>
        </linearGradient>
        <linearGradient id="urGoldRim" x1="220" y1="0" x2="760" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#8bf2ff"/>
          <stop offset="45%" stop-color="#fff0bc"/>
          <stop offset="100%" stop-color="#ffb85c"/>
        </linearGradient>
      </defs>
      <g class="ur-equip-hud" fill="none" stroke="url(#urGoldRim)">
        <circle cx="440" cy="162" r="112" stroke-width="1.5" stroke-opacity="0.48" stroke-dasharray="16 10"/>
        <circle cx="440" cy="162" r="76" stroke-width="1" stroke-opacity="0.28"/>
        <path d="M294 162 H346 M534 162 H586 M440 24 V70 M440 254 V290" stroke-width="1.6" stroke-opacity="0.5"/>
      </g>
      <g class="ur-equip-turret">
        <line x1="466" y1="154" x2="736" y2="76" stroke="url(#urGoldRim)" stroke-width="11" stroke-linecap="round"/>
        <line x1="472" y1="168" x2="748" y2="96" stroke="#131032" stroke-width="11" stroke-linecap="round"/>
        <line x1="472" y1="168" x2="748" y2="96" stroke="url(#urGoldRim)" stroke-width="7.5" stroke-linecap="round"/>
        <line x1="474" y1="182" x2="738" y2="118" stroke="url(#urGoldRim)" stroke-width="9" stroke-linecap="round"/>
        <polygon points="750,86 756,96 768,98 756,102 750,114 744,102 732,98 744,96" fill="#fff6d2"/>
        <path d="M262 238 L286 154 L344 134 L468 134 L506 164 L518 238 Z"
              fill="url(#urEquipFill)" stroke="url(#urGoldRim)" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="318" y="114" width="96" height="20" rx="3" fill="url(#urEquipFill)" stroke="url(#urGoldRim)" stroke-width="2"/>
        <rect x="242" y="238" width="298" height="22" rx="4" fill="url(#urEquipFill)" stroke="url(#urGoldRim)" stroke-width="2.4"/>
      </g>
      <line x1="90" y1="262" x2="790" y2="262" stroke="url(#urGoldRim)" stroke-opacity="0.4" stroke-width="1.4"/>
    </svg>`;
}

function visualUnits(text: string): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.54;
  }
  return units;
}

/**
 * Compact encyclopedic / overly long quotes into a punchy 1-2 line cinema cut-in subtitle
 * without altering the underlying card archive data.
 */
export function compactCutinQuote(raw: string, fallbackName: string): { quote: string; isLong: boolean } {
  let text = (raw || '').trim();
  if (!text) return { quote: fallbackName, isLong: visualUnits(fallbackName) > 16 };

  // Strip Wikipedia citation markers & lengthy foreign-language / lifespan parentheticals
  text = text
    .replace(/\[[^\]]{1,8}\]/g, '')
    .replace(/（[^）]{6,}）/g, '')
    .replace(/\([^)]{12,}\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[，、,;；]+\s*([，。！？；,.!?])/g, '$1')
    .replace(/^[，。、,;；:\s]+/, '')
    .trim();

  if (!text) text = fallbackName;

  const MAX_UNITS = 26; // ~24-26 Chinese chars or ~48 English chars -> strictly 1-2 clean lines on mobile & desktop
  if (visualUnits(text) > MAX_UNITS) {
    // 1) Prefer first complete sentence/clause ending in 。/；/！/？/. if informative enough
    const firstSentence = text.match(/^(.+?)(?:[。；！？]|(?:\.\s))/);
    if (firstSentence && visualUnits(firstSentence[1]) >= 8 && visualUnits(firstSentence[1]) <= MAX_UNITS + 2) {
      text = firstSentence[1].trim();
    } else {
      // 2) Truncate gracefully at a natural punctuation or word boundary within MAX_UNITS
      let acc = '';
      let units = 0;
      let lastBreakIdx = -1;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const u = /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.54;
        if (units + u > MAX_UNITS - 1) break;
        acc += ch;
        units += u;
        if (/[，、,；;—\s]/.test(ch) && units >= 10) {
          lastBreakIdx = acc.length - 1;
        }
      }
      const sliced = (lastBreakIdx > 0 ? acc.slice(0, lastBreakIdx) : acc)
        .replace(/\b(?:with|at|of|the|a|an|in|on|to|by|and|for|from|as|into|during|between|after|before)\s*$/i, '')
        .replace(/[，、,;；—:\s]+$/, '')
        .trim();
      text = sliced ? `${sliced}…` : fallbackName;
    }
  }

  // Strip outer quotes if already wrapped so we don't double-wrap 「「...」」
  text = text.replace(/^[「『"“]+|[」』"”]+$/g, '').trim() || fallbackName;
  const wrapped = `「${text}」`;
  return { quote: wrapped, isLong: visualUnits(text) > 16 };
}

export function buildUrCutinView(card: NavalCard, snapIndex: number): UrCutinView {
  const snap = card.snapshots[snapIndex] ?? card.snapshots[0];
  const compacted = snap?.quote
    ? compactCutinQuote(snap.quote, card.name)
    : { quote: card.name, isLong: visualUnits(card.name) > 16 };
  const quote = compacted.quote;
  const isLongQuote = compacted.isLong;
  const yearLabel = snap ? formatYear(snap.year) : '';
  const seal = card.moduleId === 'media-cinema' ? '银幕传奇' : CATEGORY_SEAL[card.category];
  const kicker = yearLabel ? `UR · ${yearLabel} · ${seal}` : `UR · ${seal}`;

  if (card.category === 'ship') {
    const subVariant = pickShipVariant(card);
    return {
      theme: 'ship',
      subVariant,
      kicker,
      quote,
      isLongQuote,
      stageHtml: renderShipSvg(subVariant),
    };
  }

  if (card.category === 'figure') {
    const subVariant = pickFigureVariant(card);
    return {
      theme: 'figure',
      subVariant,
      kicker,
      quote,
      isLongQuote,
      stageHtml: renderFigureSvg(subVariant),
    };
  }

  if (card.category === 'battle') {
    const isCinema = card.moduleId === 'media-cinema';
    return {
      theme: 'battle',
      subVariant: isCinema ? 'cinema' : 'clash',
      kicker,
      quote,
      isLongQuote,
      stageHtml: renderBattleSvg(isCinema),
    };
  }

  const subVariant = pickEquipmentVariant(card);
  return {
    theme: 'equipment',
    subVariant,
    kicker,
    quote,
    isLongQuote,
    stageHtml: renderEquipmentSvg(subVariant),
  };
}

export function formatUrCutinCopyHtml(view: UrCutinView): string {
  const cls = view.isLongQuote ? ' class="compact"' : '';
  return `<span class="ur-cutin-kicker">✦ ${escapeHtml(view.kicker)} ✦</span><p${cls}>${escapeHtml(view.quote)}</p><span class="ur-cutin-rule" aria-hidden="true"></span>`;
}
