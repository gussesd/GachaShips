import { RADAR_AXES } from '../data/index.ts';
import type { NavalCard } from '../data/index.ts';

const SLOPE = Math.sqrt(3) / 2;
const DIRS: readonly [number, number][] = [
  [0, -1],
  [SLOPE, -0.5],
  [SLOPE, 0.5],
  [0, 1],
  [-SLOPE, 0.5],
  [-SLOPE, -0.5],
];

const LABEL_POS: readonly [number, number][] = [
  [50, 6],
  [88, 30],
  [88, 70],
  [50, 94],
  [12, 70],
  [12, 30],
];

function statGradeClass(val: number): 'N' | 'R' | 'SR' | 'SSR' | 'UR' {
  if (val >= 96) return 'UR';
  if (val >= 88) return 'SSR';
  if (val >= 78) return 'SR';
  if (val >= 68) return 'R';
  return 'N';
}

export function renderRadarSvg(card: NavalCard): string {
  const axes = RADAR_AXES[card.category];
  const cx = 120;
  const cy = 80;
  const r = 52;

  const rings = [0.33, 0.66, 1]
    .map((scale) => {
      const pts = DIRS.map(([dx, dy]) => `${(cx + dx * r * scale).toFixed(1)},${(cy + dy * r * scale).toFixed(1)}`).join(' ');
      return `<polygon class="radar-grid${scale === 1 ? ' radar-limit' : ''}" points="${pts}"/>`;
    })
    .join('');

  const spokes = DIRS.map(([dx, dy]) =>
    `<line class="radar-axis" x1="${cx}" y1="${cy}" x2="${(cx + dx * r).toFixed(1)}" y2="${(cy + dy * r).toFixed(1)}"/>`,
  ).join('');

  const coords = card.radar.map((val, i) => {
    const ratio = Math.max(0.1, Math.min(1, val / 100));
    const [dx, dy] = DIRS[i];
    return [cx + dx * r * ratio, cy + dy * r * ratio] as const;
  });

  const shapePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const dots = coords
    .map(([x, y], i) => {
      const g = statGradeClass(card.radar[i]);
      return `<circle class="radar-dot ${g}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`;
    })
    .join('');

  const labels = axes
    .map((name, i) => {
      const val = card.radar[i];
      const g = statGradeClass(val);
      const [lx, ly] = LABEL_POS[i];
      return `<div class="radar-label ${g}" data-attribute="${i}" style="--label-x:${lx}%;--label-y:${ly}%">
        <span>${name}</span>
        <span class="radar-readout"><b>${val}</b></span>
      </div>`;
    })
    .join('');

  return `<div class="radar" role="img" aria-label="六维属性雷达图">
    <svg viewBox="0 0 240 160" aria-hidden="true">
      ${rings}
      ${spokes}
      <polygon class="radar-shape" points="${shapePts}"/>
      ${dots}
    </svg>
    ${labels}
  </div>`;
}
