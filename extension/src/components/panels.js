import { computeAndRenderAlignment, computeEdgeResizeAlignment, clearAlignmentGuides } from '../utils/align.js';

function hexToRgb(hex) {
  const clean = (hex || '#141622').replace('#', '');
  if (clean.length !== 6) return [20, 22, 34];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [20, 22, 34];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class PanelsController {
  constructor({ getSettings, updateSettings, shortcutsCtrl }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.shortcutsCtrl = shortcutsCtrl;

    this.layerEl = document.getElementById('custom-panels-layer');
    this.modalBackdrop = document.getElementById('panel-modal-backdrop');
    this.nameInput = document.getElementById('pm-name');
    this.layoutSelect = document.getElementById('pm-layout');
    this.colsInput = document.getElementById('pm-cols');
    this.colsVal = document.getElementById('pm-cols-val');
    this.blurInput = document.getElementById('pm-blur');
    this.blurVal = document.getElementById('pm-blur-val');
    this.alphaInput = document.getElementById('pm-alpha');
    this.alphaVal = document.getElementById('pm-alpha-val');
    this.borderInput = document.getElementById('pm-border');
    this.borderVal = document.getElementById('pm-border-val');
    this.radiusInput = document.getElementById('pm-radius');
    this.radiusVal = document.getElementById('pm-radius-val');
    this.tintInput = document.getElementById('pm-tint');
    this.showHeaderInput = document.getElementById('pm-show-header');
    this.cornerBtnsWrap = document.getElementById('pm-corner-btns');
    this.dissolveBtn = document.getElementById('pm-dissolve');
    this.deleteBtn = document.getElementById('pm-delete');
    this.cancelBtn = document.getElementById('pm-cancel');
    this.saveBtn = document.getElementById('pm-save');

    this.editingPanelId = null;
    this.editingSnapshot = null;
  }

  init() {
    this.render();

    this.cancelBtn.addEventListener('click', () => this.cancelModal());
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.cancelModal();
    });
    this.saveBtn.addEventListener('click', () => this.saveModal());
    this.dissolveBtn?.addEventListener('click', () => this.deleteEditingPanel({ keepIcons: true }));
    this.deleteBtn.addEventListener('click', () => this.deleteEditingPanel({ keepIcons: false }));

    if (this.cornerBtnsWrap) {
      this.cornerBtnsWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-corner]');
        if (!btn || !this.editingPanelId) return;
        this.snapPanelToCorner(this.editingPanelId, btn.dataset.corner);
      });
    }

    const liveInputs = [
      this.nameInput,
      this.layoutSelect,
      this.colsInput,
      this.blurInput,
      this.alphaInput,
      this.borderInput,
      this.radiusInput,
      this.tintInput,
      this.showHeaderInput,
    ];
    for (const inp of liveInputs) {
      inp.addEventListener('input', () => this.previewModalLive());
      inp.addEventListener('change', () => this.previewModalLive());
    }
  }

  async snapPanelToCorner(panelId, corner) {
    const el = this.layerEl.querySelector(`[data-panel-id="${panelId}"]`);
    const panel = (this.getSettings().panels || []).find((p) => p.id === panelId);
    if (!el || !panel) return;
    const rect = el.getBoundingClientRect();
    const padX = 28;
    const padTop = 86;
    const padBottom = 28;
    const halfW = rect.width / 2;
    const halfH = rect.height / 2;

    let targetCenterX = window.innerWidth / 2;
    let targetCenterY = window.innerHeight / 2;
    if (corner === 'tl' || corner === 'bl') targetCenterX = padX + halfW;
    if (corner === 'tr' || corner === 'br') targetCenterX = window.innerWidth - padX - halfW;
    if (corner === 'tl' || corner === 'tr') targetCenterY = padTop + halfH;
    if (corner === 'bl' || corner === 'br') targetCenterY = window.innerHeight - padBottom - halfH;

    const nx = Math.round(targetCenterX - window.innerWidth / 2);
    const ny = Math.round(targetCenterY - window.innerHeight / 2);
    panel.x = nx;
    panel.y = ny;
    el.style.setProperty('--panel-x', `${nx}px`);
    el.style.setProperty('--panel-y', `${ny}px`);
  }

  async createPanel(atClientPos = null) {
    const panels = this.getSettings().panels || [];
    const idx = panels.length + 1;
    const x = atClientPos ? Math.round(atClientPos.x - window.innerWidth / 2) : -260 + idx * 24;
    const y = atClientPos ? Math.round(atClientPos.y - window.innerHeight / 2) : 40 + idx * 24;
    const panel = {
      id: `panel-${Date.now()}`,
      name: `自定义 Panel ${idx}`,
      x,
      y,
      layout: 'grid',
      columns: 3,
      customWidth: 0,
      customHeight: 0,
      glassBlur: 18,
      glassAlpha: 0.48,
      borderOpacity: 0.16,
      radius: 18,
      tint: '#141622',
      showHeader: true,
      items: [],
    };
    await this.updateSettings((draft) => {
      if (!Array.isArray(draft.panels)) draft.panels = [];
      draft.panels.push(panel);
    });
    this.render();
    this.openModal(panel.id);
    return panel;
  }

  applyPanelStyle(el, panel) {
    const [r, g, b] = hexToRgb(panel.tint || '#141622');
    const blur = Number(panel.glassBlur ?? 18);
    const alpha = Number(panel.glassAlpha ?? 0.48);
    const border = Number(panel.borderOpacity ?? 0.16);
    const radius = Number(panel.radius ?? 18);

    el.style.setProperty('--panel-x', `${panel.x || 0}px`);
    el.style.setProperty('--panel-y', `${panel.y || 0}px`);
    el.style.background = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    el.style.backdropFilter = `blur(${blur}px) saturate(148%)`;
    el.style.webkitBackdropFilter = `blur(${blur}px) saturate(148%)`;
    el.style.border = `1px solid rgba(255, 255, 255, ${border})`;
    el.style.borderRadius = `${radius}px`;
    el.style.minWidth = panel.customWidth ? `${panel.customWidth}px` : '';
    el.style.minHeight = panel.customHeight ? `${panel.customHeight}px` : '';
  }

  render() {
    const panels = this.getSettings().panels || [];
    this.layerEl.innerHTML = '';

    for (const panel of panels) {
      if (panel.hidden) continue;
      const box = document.createElement('section');
      box.className = 'custom-panel';
      box.dataset.panelId = panel.id;
      box.addEventListener('dragstart', (e) => e.preventDefault());
      this.applyPanelStyle(box, panel);

      // 4-Edge + 4-Corner 8-Way Free Resize Handles
      for (const edge of ['n', 's', 'w', 'e']) {
        const edgeHandle = document.createElement('div');
        edgeHandle.className = `panel-edge-handle ${edge}`;
        edgeHandle.title = '拖动四边自由调整 Panel 大小';
        this.attachResize(edgeHandle, box, panel, edge);
        box.appendChild(edgeHandle);
      }
      for (const corner of ['nw', 'ne', 'sw', 'se']) {
        const handle = document.createElement('div');
        handle.className = `panel-corner-handle ${corner}`;
        handle.title = '拖动四角自由调整 Panel 宽高';
        this.attachResize(handle, box, panel, corner);
        box.appendChild(handle);
      }

      if (panel.showHeader !== false) {
        const header = document.createElement('div');
        header.className = 'custom-panel-header';
        header.title = '拖动移动此 Panel 栏（与其它 Panel 自动对齐） · 右键自定义外观';

        const title = document.createElement('span');
        title.className = 'custom-panel-title';
        title.textContent = panel.name || 'Panel';

        const actions = document.createElement('div');
        actions.className = 'custom-panel-actions';

        const tidyBtn = document.createElement('button');
        tidyBtn.type = 'button';
        tidyBtn.textContent = '⊞';
        tidyBtn.title = '自动整理此 Panel 内图标与尺寸';
        tidyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.tidyPanel(panel.id);
        });

        const addIconBtn = document.createElement('button');
        addIconBtn.type = 'button';
        addIconBtn.textContent = '+';
        addIconBtn.title = '添加图标到此 Panel';
        addIconBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.shortcutsCtrl.openModal(`panel:${panel.id}`, null);
        });

        const cfgBtn = document.createElement('button');
        cfgBtn.type = 'button';
        cfgBtn.textContent = '⚙';
        cfgBtn.title = '自定义 Panel 美化与布局';
        cfgBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openModal(panel.id);
        });

        actions.append(tidyBtn, addIconBtn, cfgBtn);
        header.append(title, actions);
        this.attachPanelDrag(header, box, panel);
        box.appendChild(header);
      } else {
        this.attachPanelDrag(box, box, panel, true);
      }

      const itemsWrap = document.createElement('div');
      const layoutMode = panel.layout || 'grid';
      const items = panel.items || [];
      itemsWrap.className = `custom-panel-items layout-${layoutMode}${items.length ? '' : ' is-empty'}`;

      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'custom-panel-empty';
        empty.textContent = '拖入图标或点 + 添加';
        itemsWrap.appendChild(empty);
      } else {
        const baseCols = Math.max(1, Number(panel.columns || 3));
        let maxCol = baseCols - 1;
        let maxRow = 0;

        items.forEach((item, idx) => {
          if (layoutMode === 'grid') {
            const col = Number.isInteger(item.gridCol) ? item.gridCol : idx % baseCols;
            const row = Number.isInteger(item.gridRow) ? item.gridRow : Math.floor(idx / baseCols);
            if (col > maxCol) maxCol = col;
            if (row > maxRow) maxRow = row;
          }
        });

        if (layoutMode === 'grid') {
          itemsWrap.style.gridTemplateColumns = `repeat(${maxCol + 1}, minmax(var(--icon-size), max-content))`;
        }

        items.forEach((item, idx) => {
          const a = document.createElement('a');
          a.className = 'shortcut-item';
          a.href = item.url;
          a.title = `${item.name}（拖动调整行列/移出 · 右键菜单）`;
          if (item.scale && item.scale !== 1) {
            a.style.setProperty('--item-scale', String(item.scale));
          }
          if (layoutMode === 'grid') {
            const col = Number.isInteger(item.gridCol) ? item.gridCol : idx % baseCols;
            const row = Number.isInteger(item.gridRow) ? item.gridRow : Math.floor(idx / baseCols);
            a.style.gridColumn = String(col + 1);
            a.style.gridRow = String(row + 1);
            a.dataset.gridCol = String(col);
            a.dataset.gridRow = String(row);
          }

          const tile = document.createElement('div');
          tile.className = 'shortcut-tile';
          tile.append(...this.shortcutsCtrl.createTileContent(item));

          const label = document.createElement('span');
          label.className = 'shortcut-label';
          label.textContent = item.name;

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'shortcut-edit-badge';
          editBtn.textContent = '✎';
          editBtn.title = '编辑';
          editBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.shortcutsCtrl.openModal(`panel:${panel.id}`, item);
          });

          a.append(tile, label, editBtn);
          this.shortcutsCtrl.attachItemDragHandlers(a, `panel:${panel.id}`, item);
          itemsWrap.appendChild(a);
        });
      }

      box.appendChild(itemsWrap);
      this.layerEl.appendChild(box);
    }
  }

  async tidyPanel(panelId) {
    await this.updateSettings((draft) => {
      const target = (draft.panels || []).find((p) => p.id === panelId);
      if (!target) return;
      const items = target.items || [];
      const cols = Math.max(1, Number(target.columns || 3));
      const effectiveCols = items.length > 0 ? Math.min(cols, items.length) : cols;
      items.forEach((it, idx) => {
        it.gridCol = idx % effectiveCols;
        it.gridRow = Math.floor(idx / effectiveCols);
      });
      target.columns = effectiveCols;
      target.customWidth = 0;
      target.customHeight = 0;
    });
    this.render();
  }

  attachResize(handleEl, panelEl, panel, dir) {
    handleEl.addEventListener('dragstart', (e) => e.preventDefault());
    handleEl.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0) return;
      downEvent.preventDefault();
      downEvent.stopPropagation();

      const origRect = panelEl.getBoundingClientRect();
      const startX = downEvent.clientX;
      const startY = downEvent.clientY;
      const origWidth = origRect.width;
      const origHeight = origRect.height;
      const hasX = dir.includes('e') || dir.includes('w');
      const hasY = dir.includes('n') || dir.includes('s');
      const dirX = dir.includes('w') ? -1 : 1;
      const dirY = dir.includes('n') ? -1 : 1;

      // Pin the opposite edge(s) in viewport coordinates so they NEVER drift
      const anchorX = dirX === 1 ? origRect.left : origRect.right;
      const anchorY = dirY === 1 ? origRect.top : origRect.bottom;

      const origCols = Math.max(1, Number(panel.columns || 3));
      const layoutMode = panel.layout || 'grid';
      const itemsWrap = panelEl.querySelector('.custom-panel-items');
      const itemEls = itemsWrap ? Array.from(itemsWrap.querySelectorAll(':scope > .shortcut-item[data-sc-id]')) : [];
      const iconSize = Number(this.getSettings().appearance.iconSize || 52);
      const maxScale = (panel.items || []).reduce((m, it) => Math.max(m, Number(it.scale || 1)), 1);
      const colStep = iconSize * maxScale + 12;

      let lastWidth = Math.round(origWidth);
      let lastHeight = Math.round(origHeight);
      let lastCols = origCols;
      let lastX = Number(panel.x || 0);
      let lastY = Number(panel.y || 0);
      let reflowed = false;
      let finished = false;

      panelEl.classList.add('dragging-panel');

      const onMove = (e) => {
        if (finished) return;
        if ((e.buttons & 1) === 0) {
          onUp();
          return;
        }
        const dx = hasX ? e.clientX - startX : 0;
        const dy = hasY ? e.clientY - startY : 0;

        let desiredW = hasX ? Math.max(96, Math.min(820, Math.round(origWidth + dx * dirX))) : Math.round(origWidth);
        let desiredH = hasY ? Math.max(76, Math.min(720, Math.round(origHeight + dy * dirY))) : Math.round(origHeight);

        // Snap moving edge(s) to other Panels & Widgets along X / Y axes
        const movingEdgeX = hasX ? (dirX === 1 ? anchorX + desiredW : anchorX - desiredW) : null;
        const movingEdgeY = hasY ? (dirY === 1 ? anchorY + desiredH : anchorY - desiredH) : null;
        const edgeSnap = computeEdgeResizeAlignment({ edgeX: movingEdgeX, edgeY: movingEdgeY }, 'panel', [panelEl]);
        if (hasX && edgeSnap.dx) {
          desiredW = Math.max(96, Math.min(820, desiredW + edgeSnap.dx * dirX));
        }
        if (hasY && edgeSnap.dy) {
          desiredH = Math.max(76, Math.min(720, desiredH + edgeSnap.dy * dirY));
        }

        // Live reflow grid items when horizontal resize changes column count
        if (hasX && itemsWrap && !itemsWrap.classList.contains('is-empty') && layoutMode === 'grid') {
          const innerAvail = Math.max(iconSize, desiredW - 32);
          const nextCols = Math.max(1, Math.min(10, Math.floor((innerAvail + 12) / colStep)));
          if (nextCols !== lastCols) {
            lastCols = nextCols;
            reflowed = true;
            itemsWrap.style.gridTemplateColumns = `repeat(${lastCols}, minmax(var(--icon-size), max-content))`;
            itemEls.forEach((itemEl, idx) => {
              const col = idx % lastCols;
              const row = Math.floor(idx / lastCols);
              itemEl.style.gridColumn = String(col + 1);
              itemEl.style.gridRow = String(row + 1);
              itemEl.dataset.gridCol = String(col);
              itemEl.dataset.gridRow = String(row);
            });
          }
        }

        // Apply desired minWidth/minHeight, then measure ACTUAL rendered size
        if (hasX) panelEl.style.minWidth = `${desiredW}px`;
        if (hasY) panelEl.style.minHeight = `${desiredH}px`;
        const actualW = panelEl.offsetWidth;
        const actualH = panelEl.offsetHeight;

        const newCenterX = hasX
          ? (dirX === 1 ? anchorX + actualW / 2 : anchorX - actualW / 2)
          : origRect.left + actualW / 2;
        const newCenterY = hasY
          ? (dirY === 1 ? anchorY + actualH / 2 : anchorY - actualH / 2)
          : origRect.top + actualH / 2;

        lastWidth = Math.round(actualW);
        lastHeight = Math.round(actualH);
        lastX = Math.round(newCenterX - window.innerWidth / 2);
        lastY = Math.round(newCenterY - window.innerHeight / 2);

        panelEl.style.setProperty('--panel-x', `${lastX}px`);
        panelEl.style.setProperty('--panel-y', `${lastY}px`);
      };

      const cleanup = () => {
        panelEl.classList.remove('dragging-panel');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('blur', onCancel);
        clearAlignmentGuides();
      };

      const onUp = () => {
        if (finished) return;
        finished = true;
        cleanup();
        panelEl.style.minWidth = `${lastWidth}px`;
        panelEl.style.minHeight = `${lastHeight}px`;
        this.updateSettings((draft) => {
          const target = (draft.panels || []).find((p) => p.id === panel.id);
          if (target) {
            target.customWidth = lastWidth;
            target.customHeight = lastHeight;
            target.columns = lastCols;
            target.x = lastX;
            target.y = lastY;
            if (reflowed && layoutMode === 'grid' && Array.isArray(target.items)) {
              target.items.forEach((it, idx) => {
                it.gridCol = idx % lastCols;
                it.gridRow = Math.floor(idx / lastCols);
              });
            }
          }
        });
      };

      const onCancel = () => {
        if (finished) return;
        finished = true;
        cleanup();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('blur', onCancel);
    });
  }

  attachPanelDrag(handleEl, panelEl, panel, ignoreItems = false) {
    handleEl.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0 || downEvent.target.closest('button, .panel-corner-handle, .panel-edge-handle')) return;
      if (ignoreItems && downEvent.target.closest('.shortcut-item')) return;
      downEvent.preventDefault();
      downEvent.stopPropagation();

      const origRect = panelEl.getBoundingClientRect();
      const startX = downEvent.clientX;
      const startY = downEvent.clientY;
      const origX = Number(panel.x || 0);
      const origY = Number(panel.y || 0);
      let lastX = origX;
      let lastY = origY;
      let finished = false;
      panelEl.classList.add('dragging-panel');

      const onMove = (e) => {
        if (finished) return;
        if ((e.buttons & 1) === 0) {
          onUp();
          return;
        }
        const rawDx = e.clientX - startX;
        const rawDy = e.clientY - startY;
        const candidateRect = {
          left: origRect.left + rawDx,
          right: origRect.right + rawDx,
          top: origRect.top + rawDy,
          bottom: origRect.bottom + rawDy,
          width: origRect.width,
          height: origRect.height,
        };
        const snap = computeAndRenderAlignment(candidateRect, 'panel', [panelEl]);
        lastX = Math.round(origX + rawDx + snap.dx);
        lastY = Math.round(origY + rawDy + snap.dy);
        panelEl.style.setProperty('--panel-x', `${lastX}px`);
        panelEl.style.setProperty('--panel-y', `${lastY}px`);
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('blur', onCancel);
        panelEl.classList.remove('dragging-panel');
        clearAlignmentGuides();
      };

      const onUp = () => {
        if (finished) return;
        finished = true;
        cleanup();
        this.updateSettings((draft) => {
          const target = (draft.panels || []).find((p) => p.id === panel.id);
          if (target) {
            target.x = lastX;
            target.y = lastY;
          }
        });
      };

      const onCancel = () => {
        if (finished) return;
        finished = true;
        cleanup();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('blur', onCancel);
    });
  }

  openModal(panelId) {
    const panel = (this.getSettings().panels || []).find((p) => p.id === panelId);
    if (!panel) return;
    this.editingPanelId = panelId;
    this.editingSnapshot = structuredClone(panel);

    this.nameInput.value = panel.name || '';
    this.layoutSelect.value = panel.layout || 'grid';
    this.colsInput.value = String(panel.columns || 3);
    this.blurInput.value = String(panel.glassBlur ?? 18);
    this.alphaInput.value = String(panel.glassAlpha ?? 0.48);
    this.borderInput.value = String(panel.borderOpacity ?? 0.16);
    this.radiusInput.value = String(panel.radius ?? 18);
    this.tintInput.value = panel.tint || '#141622';
    this.showHeaderInput.checked = panel.showHeader !== false;

    const hasItems = (panel.items || []).length > 0;
    if (this.dissolveBtn) {
      this.dissolveBtn.classList.toggle('hidden', !hasItems);
    }
    this.deleteBtn.textContent = hasItems ? '连同图标删除' : '删除 Panel';

    this.syncValueLabels();
    this.modalBackdrop.classList.remove('hidden');
  }

  syncValueLabels() {
    this.colsVal.textContent = `${this.colsInput.value} 列`;
    this.blurVal.textContent = `${this.blurInput.value}px`;
    this.alphaVal.textContent = `${Math.round(Number(this.alphaInput.value) * 100)}%`;
    this.borderVal.textContent = `${Math.round(Number(this.borderInput.value) * 100)}%`;
    this.radiusVal.textContent = `${this.radiusInput.value}px`;
  }

  readFormValues() {
    return {
      name: this.nameInput.value.trim() || '自定义 Panel',
      layout: this.layoutSelect.value,
      columns: Number(this.colsInput.value),
      glassBlur: Number(this.blurInput.value),
      glassAlpha: Number(this.alphaInput.value),
      borderOpacity: Number(this.borderInput.value),
      radius: Number(this.radiusInput.value),
      tint: this.tintInput.value,
      showHeader: this.showHeaderInput.checked,
    };
  }

  previewModalLive() {
    if (!this.editingPanelId) return;
    this.syncValueLabels();
    const el = this.layerEl.querySelector(`[data-panel-id="${this.editingPanelId}"]`);
    const panel = (this.getSettings().panels || []).find((p) => p.id === this.editingPanelId);
    if (!el || !panel) return;
    const vals = this.readFormValues();
    this.applyPanelStyle(el, { ...panel, ...vals });
    const titleEl = el.querySelector('.custom-panel-title');
    if (titleEl) titleEl.textContent = vals.name;
    const wrap = el.querySelector('.custom-panel-items');
    if (wrap && !wrap.classList.contains('is-empty')) {
      wrap.className = `custom-panel-items layout-${vals.layout}`;
      wrap.style.gridTemplateColumns =
        vals.layout === 'grid' ? `repeat(${vals.columns}, minmax(var(--icon-size), max-content))` : '';
    }
  }

  async cancelModal() {
    if (this.editingPanelId && this.editingSnapshot) {
      await this.updateSettings((draft) => {
        const idx = (draft.panels || []).findIndex((p) => p.id === this.editingPanelId);
        if (idx !== -1) draft.panels[idx] = this.editingSnapshot;
      });
      this.render();
    }
    this.editingPanelId = null;
    this.editingSnapshot = null;
    this.modalBackdrop.classList.add('hidden');
  }

  async saveModal() {
    if (!this.editingPanelId) return;
    const vals = this.readFormValues();
    await this.updateSettings((draft) => {
      const target = (draft.panels || []).find((p) => p.id === this.editingPanelId);
      if (target) Object.assign(target, vals);
    });
    this.editingPanelId = null;
    this.editingSnapshot = null;
    this.modalBackdrop.classList.add('hidden');
    this.render();
  }

  async deleteEditingPanel({ keepIcons = false } = {}) {
    if (!this.editingPanelId) return;
    const id = this.editingPanelId;
    await this.deletePanel(id, { keepIcons });
    this.editingPanelId = null;
    this.editingSnapshot = null;
    this.modalBackdrop.classList.add('hidden');
  }

  async setPanelHidden(panelId, hidden) {
    await this.updateSettings((draft) => {
      const target = (draft.panels || []).find((p) => p.id === panelId);
      if (target) target.hidden = Boolean(hidden);
    });
    this.render();
  }

  async showAllPanels() {
    await this.updateSettings((draft) => {
      draft.layout.showPanels = true;
      for (const p of draft.panels || []) {
        p.hidden = false;
      }
    });
    this.render();
  }

  async deletePanel(panelId, { keepIcons = true } = {}) {
    const capturedPos = new Map();
    if (keepIcons) {
      const panelEl = this.layerEl.querySelector(`[data-panel-id="${panelId}"]`);
      if (panelEl) {
        for (const itemEl of panelEl.querySelectorAll('[data-sc-id]')) {
          const rect = itemEl.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            capturedPos.set(itemEl.dataset.scId, {
              x: Math.round(rect.left + rect.width / 2 - window.innerWidth / 2),
              y: Math.round(rect.top + rect.height / 2 - window.innerHeight / 2),
            });
          }
        }
      }
    }

    await this.updateSettings((draft) => {
      const idx = (draft.panels || []).findIndex((p) => p.id === panelId);
      if (idx === -1) return;
      const [removed] = draft.panels.splice(idx, 1);
      if (keepIcons && removed?.items?.length) {
        const iconSize = Number(draft.appearance?.iconSize || 52);
        const step = iconSize + Number(draft.appearance?.iconGap ?? 18);
        const cols = Math.max(1, Number(removed.columns || 3));
        const baseX = Number(removed.x || 0);
        const baseY = Number(removed.y || 0);

        removed.items.forEach((item, i) => {
          const live = capturedPos.get(item.id);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = live ? live.x : Math.round(baseX + (col - (cols - 1) / 2) * step);
          const y = live ? live.y : Math.round(baseY + row * step);
          const released = { ...item, x, y, absPos: true };
          delete released.gridCol;
          delete released.gridRow;
          draft.shortcuts.push(released);
        });
      }
    });
    this.render();
    this.shortcutsCtrl.render();
  }
}
