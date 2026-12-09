import '../ui/styles.css';
import './editor.css';
import {
  CATEGORIES,
  ERAS,
  FACTIONS,
  RADAR_AXES,
  RARITIES,
  SILHOUETTE_CATALOG,
} from '../data/index.ts';
import type {
  CardCategory,
  FactionId,
  NavalCard,
  NavalEra,
  RarityTier,
  VisualMode,
  VisualOrigin,
} from '../data/index.ts';
import { createDefaultRegistry } from '../modules/index.ts';
import { createGachaEngine } from '../engine/index.ts';
import { bindCardTilt, renderFullCardHtml } from '../ui/index.ts';

function buildBlankCard(category: CardCategory): NavalCard {
  const base = {
    id: `hist:${category}:new_card`,
    moduleId: 'history-core',
    name: '新海战档案卡',
    nameEn: 'New Naval Card',
    subtitle: '待编辑副标题',
    era: 'ww2' as NavalEra,
    faction: 'intl' as FactionId,
    rarity: 2 as RarityTier,
    yearStart: 1941,
    yearEnd: 1945 as number | null,
    radar: [75, 75, 75, 65, 70, 80] as [number, number, number, number, number, number],
    traitIds: ['trait:fast_capital'],
    synergyTags: ['era:ww2'],
    snapshots: [
      {
        year: 1942,
        month: 6,
        title: '关键服役节点',
        quote: '在这里填写一段极具历史临场感的瞬间记录或电报。',
        weight: 1,
      },
    ],
    summary: '填写该舰船、装备、人物或海战的简要百科说明（建议不超过 120 字）。',
    media: {
      origin: 'silhouette_only' as VisualOrigin,
      silhouetteId:
        category === 'ship'
          ? 'ship_bb_ww2'
          : category === 'equipment'
            ? 'equip_cannon'
            : category === 'figure'
              ? 'fig_admiral_modern'
              : 'battle_fleet_line',
      accentColor: '#38bdf8',
    },
  };

  if (category === 'ship') {
    return {
      ...base,
      category: 'ship',
      detail: {
        shipType: '战列舰',
        shipClassName: '示例级首舰',
        displacementTons: 45000,
        speedKnots: 28,
        mainArmament: '380mm 双联装 × 4',
        fate: 'museum',
      },
    };
  }
  if (category === 'equipment') {
    return {
      ...base,
      category: 'equipment',
      detail: {
        equipType: 'gun',
        specSummary: '核心口径与射程规格',
        notableCarriers: ['代表搭载舰'],
      },
    };
  }
  if (category === 'figure') {
    return {
      ...base,
      category: 'figure',
      detail: {
        role: 'admiral',
        rankTitle: '海军上将',
        flagships: ['旗舰名称'],
        notableBattles: ['代表战役'],
      },
    };
  }
  return {
    ...base,
    category: 'battle',
    detail: {
      theater: '太平洋海域',
      dateText: '1942年6月',
      belligerents: ['甲方舰队', '乙方舰队'],
      outcome: '决定性胜利',
      keyParticipants: ['核心舰船与将领'],
    },
  };
}

function validateDraft(card: NavalCard, allTraitIds: Set<string>): string[] {
  const errs: string[] = [];
  if (!/^[a-z0-9_-]+:[a-z]+:[a-z0-9_-]+$/.test(card.id)) {
    errs.push('ID 需符合 <module>:<category>:<slug> 格式（小写字母/数字/下划线）');
  }
  if (!card.name.trim()) errs.push('中文名称不能为空');
  if (!card.nameEn.trim()) errs.push('英文名称不能为空');
  if (card.traitIds.length === 0) errs.push('至少选择 1 个词条');
  for (const tid of card.traitIds) {
    if (!allTraitIds.has(tid)) errs.push(`未知词条 ID: ${tid}`);
  }
  if (card.snapshots.length === 0) errs.push('至少保留 1 条时间快照');
  if (card.media.imagePath && card.moduleId === 'history-core' && !card.media.credit?.author) {
    errs.push('史实原图建议填写版权作者与协议字段');
  }
  return errs;
}

function mountEditor(): void {
  const root = document.getElementById('editorApp');
  if (!root) return;

  const registry = createDefaultRegistry();
  const engine = createGachaEngine(registry);
  const allCards = registry.getCards(true);
  const traitList = Array.from(registry.getTraitMap(true).values());
  const traitIdSet = new Set(traitList.map((t) => t.id));

  let draft: NavalCard = structuredClone(allCards[0] ?? buildBlankCard('ship'));
  let previewMode: VisualMode = 'auto';
  let previewSnapIdx = 0;
  let localImagePreviewUrl: string | null = null;
  let localCroppedBlob: Blob | null = null;

  function renderPreviewOnly(): void {
    const previewRoot = root!.querySelector<HTMLElement>('#previewCardHost');
    const diagEl = root!.querySelector<HTMLElement>('#diagBox');
    const jsonEl = root!.querySelector<HTMLTextAreaElement>('#jsonOutput');
    if (!previewRoot || !diagEl || !jsonEl) return;

    const cardForPreview: NavalCard = structuredClone(draft);
    if (localImagePreviewUrl && previewMode === 'auto') {
      cardForPreview.media.imagePath = undefined;
    }

    const score = engine.computeScore(cardForPreview, previewSnapIdx);
    const modBadge = registry.getManifest(draft.moduleId)?.badge ?? { label: '史实', color: '#d4a853' };
    const linked = draft.linkedCardId ? registry.findCardById(draft.linkedCardId) : undefined;

    previewRoot.innerHTML = renderFullCardHtml({
      card: cardForPreview,
      snapshotIndex: previewSnapIdx,
      score,
      visualMode: previewMode,
      moduleBadge: modBadge,
      traitMap: registry.getTraitMap(true),
      isFavorite: true,
      isOwned: true,
      count: 1,
      linkedCardName: linked?.name,
    });

    // If user dropped a local image for preview/crop, inject it into the media viewport
    if (localImagePreviewUrl && previewMode === 'auto') {
      const mediaBox = previewRoot.querySelector<HTMLElement>('.card-media');
      if (mediaBox) {
        mediaBox.classList.remove('mode-silhouette');
        mediaBox.classList.add('mode-photo');
        const img = document.createElement('img');
        img.className = 'media-photo-img';
        img.src = localImagePreviewUrl;
        mediaBox.prepend(img);
      }
    }

    bindCardTilt(previewRoot);
    previewRoot.querySelector('[data-action="cycle-snap"]')?.addEventListener('click', () => {
      previewSnapIdx = (previewSnapIdx + 1) % Math.max(1, draft.snapshots.length);
      renderPreviewOnly();
    });

    const matchedPacks = engine.getMatchedPacksForCard(draft);
    const errs = validateDraft(draft, traitIdSet);

    diagEl.innerHTML = `
      <div><strong>计算综合评分：</strong>${score} 分 (${RARITIES[draft.rarity].key})</div>
      <div style="margin-top:4px;"><strong>自动归属卡包 (${matchedPacks.length})：</strong>${
        matchedPacks.map((p) => p.name).join('、') || '暂无匹配卡包'
      }</div>
      <div style="margin-top:6px;">
        ${
          errs.length === 0
            ? '<span class="diag-ok">✓ Schema 与引用校验全部通过，可直接写入 content/*.json</span>'
            : `<div class="diag-err">校验提示：<br/>${errs.map((e) => `• ${e}`).join('<br/>')}</div>`
        }
      </div>
    `;

    jsonEl.value = JSON.stringify(draft, null, 2);
  }

  function renderAll(): void {
    const axes = RADAR_AXES[draft.category];
    const templateOptions = allCards
      .map((c) => `<option value="${c.id}" ${c.id === draft.id ? 'selected' : ''}>[${c.moduleId}] ${c.name}</option>`)
      .join('');

    const slidersHtml = axes
      .map(
        (label, idx) => `
          <div class="slider-row">
            <label>${label}: <strong id="radarVal${idx}">${draft.radar[idx]}</strong></label>
            <input type="range" min="0" max="100" value="${draft.radar[idx]}" data-radar-idx="${idx}" />
          </div>
        `,
      )
      .join('');

    const traitsHtml = traitList
      .map((t) => {
        const selected = draft.traitIds.includes(t.id);
        return `<button type="button" class="trait-check ${selected ? 'selected' : ''}" data-pick-trait="${t.id}" title="${t.description}">${t.name} (+${t.scoreBonus})</button>`;
      })
      .join('');

    const silOptions = SILHOUETTE_CATALOG.map(
      (s) => `<option value="${s.id}" ${draft.media.silhouetteId === s.id ? 'selected' : ''}>${s.label} (${s.id})</option>`,
    ).join('');

    const snapsHtml = draft.snapshots
      .map(
        (s, idx) => `
          <div class="snap-editor-row">
            <div class="form-grid">
              <div class="field"><label>年份</label><input type="number" data-snap-year="${idx}" value="${s.year}" /></div>
              <div class="field"><label>节点标题</label><input type="text" data-snap-title="${idx}" value="${s.title}" /></div>
            </div>
            <div class="field"><label>电报 / 语录</label><textarea rows="2" data-snap-quote="${idx}">${s.quote}</textarea></div>
            ${
              draft.snapshots.length > 1
                ? `<button type="button" class="pill-btn" data-del-snap="${idx}" style="justify-self:start;">删除此快照</button>`
                : ''
            }
          </div>
        `,
      )
      .join('');

    root!.innerHTML = `
      <header class="editor-header">
        <div class="brand">
          <div class="brand-mark">🛠</div>
          <div class="brand-text">
            <h1>OpenCard · 本地可视化配卡预览器</h1>
            <span>实时渲染卡面 · 自动算分 · 672×352 WebP 裁切导出</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select id="loadTemplateSelect" class="editor-select">
            ${templateOptions}
          </select>
          <button type="button" class="pill-btn" id="newBlankBtn">新建空白卡</button>
          <button type="button" class="pill-btn" id="importJsonBtn">粘贴 JSON 导入</button>
          <a href="./" class="pill-btn" style="text-decoration:none;">← 返回抽卡主页</a>
        </div>
      </header>

      <div class="editor-layout">
        <section class="editor-form-pane">
          <div class="form-section">
            <h3>1. 基础定位与分类</h3>
            <div class="form-grid">
              <div class="field"><label>唯一 ID</label><input id="fId" value="${draft.id}" /></div>
              <div class="field">
                <label>所属模块</label>
                <select id="fModule">
                  ${registry.getAllManifests().map((m) => `<option value="${m.id}" ${draft.moduleId === m.id ? 'selected' : ''}>${m.name} (${m.id})</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>卡牌大类</label>
                <select id="fCat">
                  ${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${draft.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>稀有度</label>
                <select id="fRarity">
                  ${RARITIES.map((r) => `<option value="${r.tier}" ${draft.rarity === r.tier ? 'selected' : ''}>${r.key} · ${r.label}</option>`).join('')}
                </select>
              </div>
              <div class="field"><label>中文名称</label><input id="fName" value="${draft.name}" /></div>
              <div class="field"><label>英文名称</label><input id="fNameEn" value="${draft.nameEn}" /></div>
              <div class="field">
                <label>时代分期</label>
                <select id="fEra">
                  ${Object.entries(ERAS).map(([k, v]) => `<option value="${k}" ${draft.era === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>海军阵营</label>
                <select id="fFaction">
                  ${Object.entries(FACTIONS).map(([k, v]) => `<option value="${k}" ${draft.faction === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
              </div>
              <div class="field"><label>起始年份 (负数=公元前)</label><input id="fYearStart" type="number" value="${draft.yearStart}" /></div>
              <div class="field"><label>结束年份 (留空=至今/未完工)</label><input id="fYearEnd" type="number" value="${draft.yearEnd ?? ''}" /></div>
              <div class="field full"><label>副标题</label><input id="fSub" value="${draft.subtitle ?? ''}" /></div>
              <div class="field full"><label>百科简介</label><textarea id="fSummary" rows="2">${draft.summary}</textarea></div>
            </div>
          </div>

          <div class="form-section">
            <h3>2. 6维雷达性能 (${CATEGORIES[draft.category].label})</h3>
            <div class="radar-sliders">${slidersHtml}</div>
          </div>

          <div class="form-section">
            <h3>3. 词条与标签</h3>
            <div class="trait-picker">${traitsHtml}</div>
            <div class="field" style="margin-top:8px;">
              <label>羁绊标签 (逗号分隔)</label>
              <input id="fSynTags" value="${draft.synergyTags.join(', ')}" />
            </div>
          </div>

          <div class="form-section">
            <h3>4. 历史/服役瞬间快照 <button type="button" class="pill-btn" id="addSnapBtn" style="margin-left:8px;">+ 添加一条</button></h3>
            ${snapsHtml}
          </div>

          <div class="form-section" style="border-bottom:none;margin-bottom:0;padding-bottom:0;">
            <h3>5. 视觉素材 (672×352 WebP / 剪影)</h3>
            <div class="form-grid">
              <div class="field">
                <label>海军识别剪影</label>
                <select id="fSilhouette">${silOptions}</select>
              </div>
              <div class="field">
                <label>同域名图片路径 (imagePath)</label>
                <input id="fImagePath" value="${draft.media.imagePath ?? ''}" placeholder="assets/cards/history/ship/xxx.webp" />
              </div>
              <div class="field full">
                <label>上传本地原图自动裁切为 672×352 WebP 预览与导出</label>
                <input id="fLocalImg" type="file" accept="image/*" />
              </div>
              <div class="field"><label>版权协议 (credit.license)</label><input id="fCreditLic" value="${draft.media.credit?.license ?? ''}" placeholder="PD / CC0 / CC-BY-SA" /></div>
              <div class="field"><label>作者/来源 (credit.author)</label><input id="fCreditAuth" value="${draft.media.credit?.author ?? ''}" placeholder="US Navy / Wikimedia" /></div>
            </div>
          </div>
        </section>

        <section class="editor-preview-pane">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
            <strong>实时卡面预览</strong>
            <button type="button" class="pill-btn ${previewMode === 'silhouette' ? 'active-mode' : ''}" id="togglePreviewMode">
              ${previewMode === 'auto' ? '🖼 当前：原图优先' : '📐 当前：海军剪影'}
            </button>
          </div>

          <div id="previewCardHost"></div>
          <div id="diagBox" class="diag-box"></div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
            <button type="button" class="btn-primary" id="copyJsonBtn">复制卡片 JSON</button>
            <button type="button" class="btn-secondary" id="downloadJsonBtn">下载 .json</button>
            <button type="button" class="btn-brass" id="downloadWebpBtn" ${localCroppedBlob ? '' : 'disabled'}>下载 672×352 .webp</button>
          </div>
          <textarea id="jsonOutput" class="json-out" rows="8" readonly></textarea>
        </section>
      </div>
    `;

    bindFormEvents();
    renderPreviewOnly();
  }

  function bindFormEvents(): void {
    root!.querySelector<HTMLSelectElement>('#loadTemplateSelect')?.addEventListener('change', (e) => {
      const id = (e.target as HTMLSelectElement).value;
      const found = allCards.find((c) => c.id === id);
      if (found) {
        draft = structuredClone(found);
        previewSnapIdx = 0;
        localImagePreviewUrl = null;
        localCroppedBlob = null;
        renderAll();
      }
    });

    root!.querySelector('#newBlankBtn')?.addEventListener('click', () => {
      draft = buildBlankCard(draft.category);
      previewSnapIdx = 0;
      localImagePreviewUrl = null;
      localCroppedBlob = null;
      renderAll();
    });

    root!.querySelector('#importJsonBtn')?.addEventListener('click', () => {
      const raw = window.prompt('粘贴单张卡牌 JSON：');
      if (!raw) return;
      try {
        draft = JSON.parse(raw) as NavalCard;
        previewSnapIdx = 0;
        renderAll();
      } catch (err) {
        window.alert(`JSON 解析失败: ${(err as Error).message}`);
      }
    });

    root!.querySelector<HTMLInputElement>('#fId')?.addEventListener('input', (e) => {
      draft.id = (e.target as HTMLInputElement).value.trim();
      renderPreviewOnly();
    });
    root!.querySelector<HTMLSelectElement>('#fModule')?.addEventListener('change', (e) => {
      draft.moduleId = (e.target as HTMLSelectElement).value;
      draft.media.origin = draft.moduleId === 'game-wows' ? 'game_render' : 'silhouette_only';
      renderPreviewOnly();
    });
    root!.querySelector<HTMLSelectElement>('#fCat')?.addEventListener('change', (e) => {
      const nextCat = (e.target as HTMLSelectElement).value as CardCategory;
      const blank = buildBlankCard(nextCat);
      draft = { ...blank, id: draft.id, name: draft.name, nameEn: draft.nameEn, era: draft.era, faction: draft.faction };
      renderAll();
    });
    root!.querySelector<HTMLSelectElement>('#fRarity')?.addEventListener('change', (e) => {
      draft.rarity = Number((e.target as HTMLSelectElement).value) as RarityTier;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fName')?.addEventListener('input', (e) => {
      draft.name = (e.target as HTMLInputElement).value;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fNameEn')?.addEventListener('input', (e) => {
      draft.nameEn = (e.target as HTMLInputElement).value;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLSelectElement>('#fEra')?.addEventListener('change', (e) => {
      draft.era = (e.target as HTMLSelectElement).value as NavalEra;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLSelectElement>('#fFaction')?.addEventListener('change', (e) => {
      draft.faction = (e.target as HTMLSelectElement).value as FactionId;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fYearStart')?.addEventListener('input', (e) => {
      draft.yearStart = Number((e.target as HTMLInputElement).value) || 0;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fYearEnd')?.addEventListener('input', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      draft.yearEnd = v === '' ? null : Number(v);
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fSub')?.addEventListener('input', (e) => {
      draft.subtitle = (e.target as HTMLInputElement).value || undefined;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLTextAreaElement>('#fSummary')?.addEventListener('input', (e) => {
      draft.summary = (e.target as HTMLTextAreaElement).value;
      renderPreviewOnly();
    });

    root!.querySelectorAll<HTMLInputElement>('[data-radar-idx]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.radarIdx);
        draft.radar[idx] = Number(inp.value);
        const valEl = root!.querySelector(`#radarVal${idx}`);
        if (valEl) valEl.textContent = inp.value;
        renderPreviewOnly();
      });
    });

    root!.querySelectorAll<HTMLElement>('[data-pick-trait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.pickTrait!;
        if (draft.traitIds.includes(tid)) {
          draft.traitIds = draft.traitIds.filter((id) => id !== tid);
          btn.classList.remove('selected');
        } else {
          draft.traitIds.push(tid);
          btn.classList.add('selected');
        }
        renderPreviewOnly();
      });
    });

    root!.querySelector<HTMLInputElement>('#fSynTags')?.addEventListener('input', (e) => {
      draft.synergyTags = (e.target as HTMLInputElement).value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      renderPreviewOnly();
    });

    root!.querySelector('#addSnapBtn')?.addEventListener('click', () => {
      draft.snapshots.push({ year: draft.yearStart, title: '新增节点', quote: '输入该节点历史瞬间。', weight: 1 });
      renderAll();
    });

    root!.querySelectorAll<HTMLInputElement>('[data-snap-year]').forEach((inp) => {
      inp.addEventListener('input', () => {
        draft.snapshots[Number(inp.dataset.snapYear)].year = Number(inp.value) || 0;
        renderPreviewOnly();
      });
    });
    root!.querySelectorAll<HTMLInputElement>('[data-snap-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        draft.snapshots[Number(inp.dataset.snapTitle)].title = inp.value;
        renderPreviewOnly();
      });
    });
    root!.querySelectorAll<HTMLTextAreaElement>('[data-snap-quote]').forEach((inp) => {
      inp.addEventListener('input', () => {
        draft.snapshots[Number(inp.dataset.snapQuote)].quote = inp.value;
        renderPreviewOnly();
      });
    });
    root!.querySelectorAll<HTMLElement>('[data-del-snap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.snapshots.splice(Number(btn.dataset.delSnap), 1);
        previewSnapIdx = 0;
        renderAll();
      });
    });

    root!.querySelector<HTMLSelectElement>('#fSilhouette')?.addEventListener('change', (e) => {
      draft.media.silhouetteId = (e.target as HTMLSelectElement).value;
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fImagePath')?.addEventListener('input', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      draft.media.imagePath = v || undefined;
      draft.media.origin = v ? (draft.moduleId === 'game-wows' ? 'game_render' : 'historical_photo') : 'silhouette_only';
      renderPreviewOnly();
    });

    root!.querySelector<HTMLInputElement>('#fLocalImg')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 672;
        canvas.height = 352;
        const ctx = canvas.getContext('2d')!;
        const scale = Math.max(672 / img.width, 352 / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (672 - dw) / 2, (352 - dh) / 2, dw, dh);
        localImagePreviewUrl = canvas.toDataURL('image/webp', 0.85);
        canvas.toBlob(
          (blob) => {
            localCroppedBlob = blob;
            const slug = draft.id.split(':')[2] || 'card';
            const cat = draft.id.split(':')[1] || draft.category;
            draft.media.imagePath = `assets/cards/${draft.moduleId === 'game-wows' ? 'wows' : 'history'}/${cat}/${slug}.webp`;
            draft.media.origin = draft.moduleId === 'game-wows' ? 'game_render' : 'historical_photo';
            const pathInp = root!.querySelector<HTMLInputElement>('#fImagePath');
            if (pathInp) pathInp.value = draft.media.imagePath;
            const dlBtn = root!.querySelector<HTMLButtonElement>('#downloadWebpBtn');
            if (dlBtn) dlBtn.disabled = !blob;
            renderPreviewOnly();
          },
          'image/webp',
          0.82,
        );
      };
      img.src = URL.createObjectURL(file);
    });

    root!.querySelector<HTMLInputElement>('#fCreditLic')?.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value.trim();
      if (!draft.media.credit) {
        draft.media.credit = { license: 'PD', author: '', sourceTitle: draft.nameEn };
      }
      draft.media.credit.license = (val as 'PD') || 'PD';
      renderPreviewOnly();
    });
    root!.querySelector<HTMLInputElement>('#fCreditAuth')?.addEventListener('input', (e) => {
      if (!draft.media.credit) {
        draft.media.credit = { license: 'PD', author: '', sourceTitle: draft.nameEn };
      }
      draft.media.credit.author = (e.target as HTMLInputElement).value;
      renderPreviewOnly();
    });

    root!.querySelector('#togglePreviewMode')?.addEventListener('click', () => {
      previewMode = previewMode === 'auto' ? 'silhouette' : 'auto';
      const btn = root!.querySelector('#togglePreviewMode');
      if (btn) {
        btn.classList.toggle('active-mode', previewMode === 'silhouette');
        btn.textContent = previewMode === 'auto' ? '🖼 当前：原图优先' : '📐 当前：海军剪影';
      }
      renderPreviewOnly();
    });

    root!.querySelector('#copyJsonBtn')?.addEventListener('click', async () => {
      await navigator.clipboard?.writeText(JSON.stringify(draft, null, 2)).catch(() => {});
      window.alert('已复制卡片 JSON！');
    });

    root!.querySelector('#downloadJsonBtn')?.addEventListener('click', () => {
      const slug = draft.id.split(':')[2] || 'card';
      const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${slug}.json`;
      a.click();
    });

    root!.querySelector('#downloadWebpBtn')?.addEventListener('click', () => {
      if (!localCroppedBlob) return;
      const slug = draft.id.split(':')[2] || 'card';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(localCroppedBlob);
      a.download = `${slug}.webp`;
      a.click();
    });
  }

  renderAll();
}

mountEditor();
