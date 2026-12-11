import {
  CATEGORIES,
  DUPLICATE_STARDUST,
  EQUIP_TYPE_LABELS,
  ERAS,
  FACTIONS,
  FATE_LABELS,
  FIGURE_ROLE_LABELS,
  RARITIES,
  SHOP_LEVELS,
  formatYearSpan,
} from '../data/index.ts';
import type { NavalCard, TraitDefinition } from '../data/index.ts';
import type { GachaEngine } from '../engine/index.ts';
import { renderShareCardCanvas } from '../render/index.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ModalHost {
  private root: HTMLElement;
  private onChanged: () => void;
  private onShowCard: (card: NavalCard, snapIndex: number) => void;
  private onToast: (msg: string) => void;

  constructor(
    root: HTMLElement,
    callbacks: {
      onChanged: () => void;
      onShowCard: (card: NavalCard, snapIndex: number) => void;
      onToast: (msg: string) => void;
    },
  ) {
    this.root = root;
    this.onChanged = callbacks.onChanged;
    this.onShowCard = callbacks.onShowCard;
    this.onToast = callbacks.onToast;
  }

  close(): void {
    this.root.innerHTML = '';
  }

  private openBox(title: string, bodyHtml: string): HTMLElement {
    this.root.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <div class="modal-head">
            <h2>${escapeHtml(title)}</h2>
            <button type="button" class="modal-close" data-modal-close>关闭</button>
          </div>
          <div class="dialog-body">${bodyHtml}</div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-modal-close]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-modal-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    return this.root.querySelector('.dialog-body')!;
  }

  openShopLevelsModal(engine: GachaEngine): void {
    const shop = engine.getShopState();
    const dupLine = RARITIES.map((r, i) => `${r.key} +${DUPLICATE_STARDUST[i]}`).join(' · ');
    const rows = SHOP_LEVELS.map((cfg) => {
      const current = cfg.level === shop.level;
      const unlocked = cfg.level <= shop.level;
      const discText = cfg.discountPct > 0 ? `${(100 - cfg.discountPct) / 10}折` : '原价';
      const maxR = RARITIES[cfg.maxFeaturedRarity].key;
      const maxDirect = RARITIES[cfg.maxDirectExchangeRarity].key;
      return `
        <div class="shop-lv-row ${current ? 'is-cur' : unlocked ? 'is-done' : 'is-lock'}">
          <div class="shop-lv-head">
            <b>Lv.${cfg.level}</b>
            <span>门槛 ${cfg.expRequired} 经验</span>
            <em class="shop-lv-tags">${discText} · ${cfg.refreshMinutes}分刷新 · 精选${cfg.featuredCardSlots}槽(最高${maxR}) · 直兑最高${maxDirect}</em>
          </div>
          <p>${escapeHtml(cfg.unlockSummary)}</p>
        </div>
      `;
    }).join('');

    this.openBox(
      '商店等级与星辰说明',
      `
        <div class="modal-paper-card" style="margin-bottom:10px;">
          <h3>免费获取卡包 & 商店刷新说明</h3>
          <p><strong>1. 免费领包规则（仅商店内）</strong>：每 <strong>5 分钟</strong>自动刷新一轮免费货架，按阶梯领取：① <strong>免费综合包 ×1</strong>（直接限领 1 包）；② <strong>免费主题包 ×1</strong>（需本轮先开包 ≥1 次）；③ <strong>活跃星辰津贴 +100✦</strong>（需本轮开包 ≥2 次）。</p>
          <p style="margin-top:4px;"><strong>2. 定时刷新 &amp; 手动刷新</strong>：每 5 分钟倒计时归零自动换新；点击「刷新」也会同步重置本轮免费领取（含免费包与 +100 星辰津贴），并更换新的折上折指定卡包与精选单卡。</p>
          <p style="margin-top:4px;"><strong>3. 星辰与升级</strong>：重复卡自动转化星辰（<strong>${dupLine}</strong>），激活羁绊 +15 星辰；商店消费 1 星辰 = +1 经验，开 1 包 = +3 经验；点击主页宝箱可一键领取全部累计宝箱卡包。</p>
        </div>
        <div class="shop-lv-list">${rows}</div>
      `,
    );
  }

  openOddsModal(engine: GachaEngine, packId: string): void {
    const preview = engine.getPackOddsPreview(packId);
    if (!preview) return;

    const rows = preview.probabilities
      .map((pct, idx) => {
        const r = RARITIES[idx];
        return `
          <div class="odds-row">
            <span class="rarity ${r.key}">${r.key} · ${r.label}</span>
            <b>${pct.toFixed(2)}%</b>
          </div>`;
      })
      .join('');

    this.openBox(
      `概率 · ${preview.pack.name}`,
      `
        <p style="margin:0 0 10px;">
          当前卡池 <strong>${preview.poolCount}</strong> 张 · 等级 <strong>Lv.${engine.getSave().player.level}</strong>
        </p>
        <div class="odds">${rows}</div>
        <div class="modal-paper-card">
          <h3>当前保底计数</h3>
          <p>
            距上次 SR+：<strong>${preview.pity.sinceSR}</strong> / 10 抽必出<br/>
            距上次 SSR+：<strong>${preview.pity.sinceSSR}</strong> / 70 抽必出（50抽起每抽 +4.5%）<br/>
            距上次 UR：<strong>${preview.pity.sinceUR}</strong> / 180 抽必出
          </p>
        </div>
      `,
    );
  }

  openModulesModal(engine: GachaEngine): void {
    const manifests = engine.getAllManifests();
    const save = engine.getSave();

    const rows = manifests
      .map((m) => {
        const enabled = engine.getEnabledModuleIds().includes(m.id);
        const locked = m.kind === 'core';
        return `
          <div class="modal-paper-card">
            <h3>
              <span>[${escapeHtml(m.badge.label)}] ${escapeHtml(m.name)} v${escapeHtml(m.version)}</span>
              ${
                locked
                  ? '<span class="rarity N">核心</span>'
                  : `<button type="button" class="modal-pill ${enabled ? 'on' : ''}" data-toggle-mod="${m.id}">
                      ${enabled ? '已启用' : '已停用'}
                     </button>`
              }
            </h3>
            <p>${escapeHtml(m.description)}</p>
            <p style="font-size:11px;color:var(--dim);">${escapeHtml(m.licenseNotice)}</p>
          </div>
        `;
      })
      .join('');

    const totalCards = engine.getTotalCatalogCount();
    const storageBackend = engine.getStorageBackendName();
    const storageLabel =
      storageBackend === 'indexeddb+local'
        ? 'IndexedDB + localStorage 双层持久化'
        : storageBackend === 'indexeddb'
          ? 'IndexedDB 大容量模式（突破 5MB 上限）'
          : 'localStorage 本地持久化';

    const body = this.openBox(
      '关于与内容模块',
      `
        <div class="modal-pill-row">
          <button type="button" class="modal-pill ${save.settings.visualMode === 'auto' ? 'on' : ''}" data-set-vis="auto">原图优先</button>
          <button type="button" class="modal-pill ${save.settings.visualMode === 'silhouette' ? 'on' : ''}" data-set-vis="silhouette">纯海军剪影</button>
          <button type="button" class="modal-pill ${save.settings.reducedMotion ? 'on' : ''}" data-toggle-motion>
            减弱动效：${save.settings.reducedMotion ? '开' : '关'}
          </button>
          <a href="./editor.html" class="modal-pill">本地配卡预览器 ↗</a>
        </div>
        <div class="modal-paper-card">
          <h3>百万级图鉴底座状态</h3>
          <p>
            当前已加载档案：<strong>${totalCards.toLocaleString()}</strong> 张（分片按需流式加载 + O(1) 索引）<br/>
            存档引擎：<strong>${storageLabel}</strong><br/>
            图像策略：<strong>600 MB 稀有度优先本地 WebP</strong> + 多 Wiki / Wikimedia CDN + 本地 SVG 剪影兜底
          </p>
        </div>
        ${rows}
      `,
    );

    body.querySelectorAll<HTMLElement>('[data-toggle-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleMod!;
        const isOn = engine.getEnabledModuleIds().includes(id);
        engine.setModuleEnabled(id, !isOn);
        this.onChanged();
        this.openModulesModal(engine);
      });
    });

    body.querySelectorAll<HTMLElement>('[data-set-vis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.setVisualMode(btn.dataset.setVis as 'auto' | 'silhouette');
        this.onChanged();
        this.openModulesModal(engine);
      });
    });

    body.querySelector('[data-toggle-motion]')?.addEventListener('click', () => {
      engine.setReducedMotion(!engine.getSave().settings.reducedMotion);
      this.onChanged();
      this.openModulesModal(engine);
    });
  }

  openGiftModal(engine: GachaEngine): void {
    const body = this.openBox(
      '礼物 · 兑换分享码',
      `
        <p style="margin:0 0 10px;">
          输入好友发来的卡片分享码（<code>OC1.xxxx.xxxx</code>），即可直接将该张海战档案卡收录进图鉴。
        </p>
        <input type="text" id="giftCodeInput" class="gift-input" placeholder="粘贴 OC1.xxxx.xxxx 分享码" />
        <div class="share-actions">
          <button type="button" class="claim" id="giftRedeemBtn">兑换收录</button>
        </div>
        <p id="giftMsg" style="font-size:12px;color:#8a5a1c;margin:10px 0 0;"></p>
      `,
    );

    const input = body.querySelector<HTMLInputElement>('#giftCodeInput')!;
    const msg = body.querySelector<HTMLElement>('#giftMsg')!;

    body.querySelector('#giftRedeemBtn')?.addEventListener('click', () => {
      const res = engine.redeemShareCode(input.value);
      if (!res) {
        msg.textContent = '分享码校验失败，请确认粘贴完整。';
        return;
      }
      this.onChanged();
      this.close();
      this.onShowCard(res.card, res.snapshotIndex);
      this.onToast(res.isNew ? `解锁新卡：${res.card.name}！` : `已再次收录：${res.card.name}`);
    });
  }

  openSaveModal(engine: GachaEngine): void {
    const saveJson = engine.exportSaveJson();
    const save = engine.getSave();

    const body = this.openBox(
      '存档数据',
      `
        <p style="margin:0 0 10px;">
          Lv.${save.player.level} · 已抽 <strong>${save.player.totalDraws}</strong> 次 · 图鉴 <strong>${Object.keys(save.collection).length}</strong> 张
        </p>
        <textarea id="saveJsonArea" class="data-box" rows="7">${escapeHtml(saveJson)}</textarea>
        <div class="share-actions">
          <button type="button" class="claim" id="copySaveBtn">复制存档</button>
          <button type="button" class="claim" id="downloadSaveBtn">下载 JSON</button>
        </div>
        <div class="share-actions">
          <button type="button" class="claim" id="importTextBtn">导入上方文本</button>
          <label class="claim" style="cursor:pointer;">
            选择文件<input type="file" id="importFileInput" accept=".json" hidden />
          </label>
        </div>
        <div class="share-actions">
          <button type="button" class="claim danger" id="resetSaveBtn">清空全部存档（双击确认）</button>
        </div>
        <p id="saveMsg" style="font-size:12px;color:#8a5a1c;margin:8px 0 0;"></p>
      `,
    );

    const msgEl = body.querySelector<HTMLElement>('#saveMsg')!;
    const area = body.querySelector<HTMLTextAreaElement>('#saveJsonArea')!;

    body.querySelector('#copySaveBtn')?.addEventListener('click', async () => {
      await navigator.clipboard?.writeText(area.value).catch(() => {});
      msgEl.textContent = '已复制存档 JSON 到剪贴板。';
    });

    body.querySelector('#downloadSaveBtn')?.addEventListener('click', () => {
      const blob = new Blob([engine.exportSaveJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `opencard-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      msgEl.textContent = '已开始下载存档 JSON。';
    });

    body.querySelector('#importTextBtn')?.addEventListener('click', () => {
      const res = engine.importSaveJson(area.value);
      if (!res.ok) {
        msgEl.textContent = res.error;
        return;
      }
      this.onChanged();
      this.close();
      this.onToast('存档导入成功！');
    });

    body.querySelector<HTMLInputElement>('#importFileInput')?.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = engine.importSaveJson(text);
      if (!res.ok) {
        msgEl.textContent = res.error;
        return;
      }
      this.onChanged();
      this.close();
      this.onToast('存档文件导入成功！');
    });

    let armed = false;
    body.querySelector('#resetSaveBtn')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      if (!armed) {
        armed = true;
        btn.textContent = '再次点击确认清空';
        return;
      }
      engine.resetSave();
      this.onChanged();
      this.close();
      this.onToast('已重置为初始存档');
    });
  }

  openCardSpecsModal(card: NavalCard, traitMap: ReadonlyMap<string, TraitDefinition>): void {
    const specs: [string, string][] = [
      ['分类与时代', `${CATEGORIES[card.category].label} · ${ERAS[card.era].label}`],
      ['阵营与年代', `${FACTIONS[card.faction].label} (${formatYearSpan(card.yearStart, card.yearEnd)})`],
    ];

    if (card.category === 'ship') {
      const d = card.detail;
      specs.push(['舰种与舰级', `${d.shipType} · ${d.shipClassName}`]);
      specs.push(['主要武备', d.mainArmament]);
      if (d.displacementTons || d.speedKnots) {
        specs.push([
          '排水量 / 航速',
          [d.displacementTons ? `${d.displacementTons.toLocaleString()} t` : '', d.speedKnots ? `${d.speedKnots} 节` : '']
            .filter(Boolean)
            .join(' · '),
        ]);
      }
      specs.push(['历史归宿', FATE_LABELS[d.fate] ?? d.fate]);
      if (d.gameMeta) {
        specs.push([
          'WoWS 分级/消耗品',
          `Tier ${d.gameMeta.tier === 11 ? '★' : d.gameMeta.tier} · ${d.gameMeta.consumables.join(' / ')}`,
        ]);
      }
    } else if (card.category === 'equipment') {
      const d = card.detail;
      specs.push(['装备类别', EQUIP_TYPE_LABELS[d.equipType]]);
      specs.push(['核心规格', d.specSummary]);
      specs.push(['典型搭载', d.notableCarriers.join(' / ') || '通用列装']);
    } else if (card.category === 'figure') {
      const d = card.detail;
      specs.push(['职务头衔', `${FIGURE_ROLE_LABELS[d.role]} · ${d.rankTitle}`]);
      specs.push(['旗舰/指挥舰', d.flagships.join(' / ') || '—']);
      specs.push(['代表战役', d.notableBattles.join(' / ') || '—']);
    } else {
      const d = card.detail;
      specs.push(['战区海域', d.theater]);
      specs.push(['交战日期', d.dateText]);
      specs.push(['参战双方', d.belligerents.join(' vs ')]);
      specs.push(['战役结局', d.outcome]);
    }

    const traitsHtml = card.traitIds
      .map((tid) => {
        const t = traitMap.get(tid);
        if (!t) return '';
        const g = RARITIES[t.tier].key;
        return `
          <div class="modal-paper-card">
            <h3><span>${escapeHtml(t.name)}</span><span class="rarity ${g}">${g} +${t.scoreBonus}</span></h3>
            <p>${escapeHtml(t.description)}</p>
          </div>
        `;
      })
      .join('');

    const credit = card.media.credit;
    const creditHtml = credit
      ? `${escapeHtml(credit.license)} · ${escapeHtml(credit.author)}（${escapeHtml(credit.sourceTitle)}）`
      : card.moduleId === 'game-wows'
        ? 'World of Warships Wiki 公开透明渲染图（仅用于非商业展示）'
        : 'OpenCard 内置海军识别剪影（MIT）';

    this.openBox(
      `${card.name} · 档案详情`,
      `
        <div class="specs-grid">
          ${specs.map(([k, v]) => `<div class="spec-kv"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`).join('')}
        </div>
        <div class="modal-paper-card">
          <h3>历史档案</h3>
          <p>${escapeHtml(card.summary)}</p>
        </div>
        ${traitsHtml}
        <p style="font-size:11px;color:var(--dim);margin:8px 0 0;">素材溯源：${creditHtml}</p>
      `,
    );
  }

  async openShareModal(engine: GachaEngine, card: NavalCard, snapshotIndex: number): Promise<void> {
    const code = engine.generateShareCode(card.id, snapshotIndex);
    const score = engine.computeScore(card, snapshotIndex);
    const mod = engine.getAllManifests().find((m) => m.id === card.moduleId);

    const body = this.openBox(
      `分享 · ${card.name}`,
      `
        <div id="sharePreviewWrap" style="text-align:center;margin-bottom:10px;">
          <p style="color:var(--dim);font-size:12px;">正在生成同域名分享卡图...</p>
        </div>
        <input type="text" readonly value="${escapeHtml(code)}" class="gift-input" />
        <div class="share-actions">
          <button type="button" class="claim" id="copyCodeBtn">复制分享码</button>
          <button type="button" class="claim" id="downloadPngBtn" disabled>下载分享图 (PNG)</button>
        </div>
      `,
    );

    body.querySelector('#copyCodeBtn')?.addEventListener('click', async () => {
      await navigator.clipboard?.writeText(code).catch(() => {});
      this.onToast('分享码已复制！');
    });

    const canvas = await renderShareCardCanvas(
      card,
      snapshotIndex,
      score,
      code,
      engine.getVisualMode(),
      mod?.badge.label ?? '史实',
    );
    const wrap = body.querySelector('#sharePreviewWrap');
    if (wrap) {
      canvas.className = 'share-picture';
      wrap.innerHTML = '';
      wrap.appendChild(canvas);
    }

    const dlBtn = body.querySelector<HTMLButtonElement>('#downloadPngBtn');
    if (dlBtn) {
      dlBtn.disabled = false;
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${card.id.replace(/:/g, '_')}.png`;
        a.click();
      });
    }
  }
}
