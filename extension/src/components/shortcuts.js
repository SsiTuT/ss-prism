import { computeAndRenderAlignment, clearAlignmentGuides } from '../utils/align.js';

const SNAP_RADIUS_PX = 22;

function buildFaviconCandidates(urlStr, customIcon) {
  const list = [];
  if (customIcon) list.push({ url: customIcon, isNativeCache: false });
  try {
    const u = new URL(urlStr);
    // Prefer real online favicons first so unvisited sites on a fresh browser profile
    // don't get stuck on Chromium's 64x64 generic grey globe placeholder.
    list.push({ url: `${u.origin}/favicon.ico`, isNativeCache: false });
    list.push({ url: `https://favicon.im/${encodeURIComponent(u.hostname)}?larger=true`, isNativeCache: false });
    list.push({ url: `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(u.origin)}`, isNativeCache: false });
    list.push({ url: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(u.hostname)}.ico`, isNativeCache: false });
    const isChromiumExt =
      typeof chrome !== 'undefined' &&
      Boolean(chrome.runtime?.getURL) &&
      !navigator.userAgent.includes('Firefox');
    if (isChromiumExt) {
      // Keep Chromium's local /_favicon/ cache as the final offline fallback before the letter badge
      list.push({
        url: chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(u.href)}&size=64`),
        isNativeCache: true,
      });
    }
  } catch {
    // Invalid URL — rely on customIcon or letter fallback
  }
  return list;
}

function resolveFavicon(urlStr, customIcon) {
  const candidates = buildFaviconCandidates(urlStr, customIcon);
  return candidates[0]?.url || '';
}

function compressImageToDataUrl(file, maxSize = 160) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.9));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function distanceToRect(cx, cy, rect) {
  const dx = Math.max(rect.left - cx, 0, cx - rect.right);
  const dy = Math.max(rect.top - cy, 0, cy - rect.bottom);
  return {
    dist: Math.hypot(dx, dy),
    clampedX: Math.min(Math.max(cx, rect.left + 16), rect.right - 16),
    clampedY: Math.min(Math.max(cy, rect.top + 16), rect.bottom - 16),
  };
}

export class ShortcutsController {
  constructor({ getSettings, updateSettings, onEnterEditMode, onAfterMutate, onOpenLaunchpad }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.onEnterEditMode = onEnterEditMode;
    this.onAfterMutate = onAfterMutate;
    this.onOpenLaunchpad = onOpenLaunchpad;

    this.desktopLayerEl = document.getElementById('desktop-icons-layer');
    this.dockEl = document.getElementById('bottom-dock');
    this.modalBackdrop = document.getElementById('modal-backdrop');
    this.modalTitle = document.getElementById('modal-title');
    this.nameInput = document.getElementById('sc-name');
    this.urlInput = document.getElementById('sc-url');
    this.iconInput = document.getElementById('sc-icon');
    this.iconFileInput = document.getElementById('sc-icon-file');
    this.iconUploadBtn = document.getElementById('sc-icon-upload');
    this.iconClearBtn = document.getElementById('sc-icon-clear');
    this.iconPreview = document.getElementById('sc-icon-preview');
    this.iconFitSelect = document.getElementById('sc-icon-fit');
    this.scaleInput = document.getElementById('sc-scale');
    this.scaleVal = document.getElementById('sc-scale-val');
    this.targetSelect = document.getElementById('sc-target');
    this.deleteBtn = document.getElementById('sc-delete');
    this.cancelBtn = document.getElementById('sc-cancel');
    this.saveBtn = document.getElementById('sc-save');

    this.editing = null;
    this.suppressNextClickUntil = 0;
    this.dropPreviewEl = null;
    this.lastPreviewKey = '';
    this.activeSnapEl = null;
    this.activeDragCleanup = null;
  }

  init() {
    this.ensureDesktopPositions(false);
    this.render();

    this.cancelBtn.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    });
    this.saveBtn.addEventListener('click', () => this.saveModal());
    this.deleteBtn.addEventListener('click', () => this.deleteCurrent());

    this.iconUploadBtn.addEventListener('click', () => this.iconFileInput.click());
    this.iconClearBtn.addEventListener('click', () => {
      this.iconInput.value = '';
      this.iconFitSelect.value = 'contain';
      this.updateModalPreview();
    });
    this.iconFileInput.addEventListener('change', async () => {
      const file = this.iconFileInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageToDataUrl(file);
        this.iconInput.value = dataUrl;
        this.iconFitSelect.value = 'cover';
        this.updateModalPreview();
      } catch {
        // Ignore invalid image
      }
      this.iconFileInput.value = '';
    });

    this.iconInput.addEventListener('input', () => this.updateModalPreview());
    this.urlInput.addEventListener('input', () => this.updateModalPreview());
    this.nameInput.addEventListener('input', () => this.updateModalPreview());
    this.scaleInput.addEventListener('input', () => {
      this.scaleVal.textContent = `${Math.round(Number(this.scaleInput.value) * 100)}%`;
    });
  }

  computeGridSlotCoord(index, totalCount) {
    const s = this.getSettings();
    const iconSize = Number(s.appearance.iconSize || 52);
    const gap = Number(s.appearance.iconGap ?? 18);
    const cols = Math.max(1, Number(s.appearance.gridColumns || 8));
    const step = iconSize + gap;

    const searchEl = document.getElementById('search-container');
    const searchRect = searchEl?.getBoundingClientRect();
    const baseTop = searchRect && searchRect.bottom > 0
      ? searchRect.bottom + 64
      : Math.round(window.innerHeight * 0.30);

    const row = Math.floor(index / cols);
    const col = index % cols;
    const itemsInRow = Math.min(cols, totalCount - row * cols);
    const rowWidth = itemsInRow * iconSize + Math.max(0, itemsInRow - 1) * gap;
    const startX = -rowWidth / 2 + iconSize / 2;

    const x = Math.round(startX + col * step);
    const y = Math.round(baseTop + row * step - window.innerHeight / 2);
    return { x, y };
  }

  ensureDesktopPositions(forceReset = false) {
    const s = this.getSettings();
    const list = s.shortcuts || [];
    let changed = false;

    list.forEach((item, idx) => {
      if (forceReset || !item.absPos) {
        const pos = this.computeGridSlotCoord(idx, list.length);
        item.x = pos.x;
        item.y = pos.y;
        item.absPos = true;
        changed = true;
      }
    });

    if (changed) {
      this.updateSettings(() => {});
    }
  }

  tidyIconsIntoGrid() {
    this.ensureDesktopPositions(true);
    this.render();
  }

  forceCancelActiveDrag() {
    if (this.activeDragCleanup) {
      this.activeDragCleanup();
      this.activeDragCleanup = null;
    }
    this.clearDropSlotPreview();
    clearAlignmentGuides();
    document.querySelectorAll('.magnetic-floating-ghost').forEach((n) => n.remove());
  }

  updateModalPreview() {
    const custom = this.iconInput.value.trim();
    const url = this.urlInput.value.trim();
    const name = this.nameInput.value.trim() || '?';
    const src = resolveFavicon(url, custom);
    this.iconPreview.innerHTML = '';
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.onerror = () => {
        this.iconPreview.textContent = name.slice(0, 1).toUpperCase();
      };
      this.iconPreview.appendChild(img);
    } else {
      this.iconPreview.textContent = name.slice(0, 1).toUpperCase();
    }
  }

  createTileContent(item) {
    const img = document.createElement('img');
    img.draggable = false;
    if (item.fit === 'cover') img.classList.add('fit-cover');

    const fallback = document.createElement('span');
    fallback.className = 'shortcut-fallback hidden';
    fallback.textContent = (item.name || '?').slice(0, 1).toUpperCase();

    const candidates = buildFaviconCandidates(item.url, item.icon);
    if (!candidates.length) {
      img.classList.add('hidden');
      fallback.classList.remove('hidden');
      return [img, fallback];
    }

    let idx = 0;
    const tryNext = () => {
      idx += 1;
      if (idx < candidates.length) {
        img.src = candidates[idx].url;
      } else {
        img.classList.add('hidden');
        fallback.classList.remove('hidden');
      }
    };

    img.alt = item.name;
    img.addEventListener('error', tryNext);
    img.addEventListener('load', () => {
      // Chromium /_favicon/ returns a 16x16 generic globe when unvisited; upgrade via online sources
      if (candidates[idx]?.isNativeCache && img.naturalWidth <= 16 && idx + 1 < candidates.length) {
        tryNext();
      }
    });
    img.src = candidates[0].url;
    return [img, fallback];
  }

  findMagneticTarget(cx, cy) {
    const candidates = [];
    if (this.dockEl && !this.dockEl.classList.contains('hidden')) {
      candidates.push({ zone: 'dock', el: this.dockEl, itemsWrap: this.dockEl });
    }
    for (const panelEl of document.querySelectorAll('.custom-panel[data-panel-id]')) {
      const itemsWrap = panelEl.querySelector('.custom-panel-items') || panelEl;
      candidates.push({
        zone: `panel:${panelEl.dataset.panelId}`,
        panelId: panelEl.dataset.panelId,
        el: panelEl,
        itemsWrap,
      });
    }

    let best = null;
    for (const c of candidates) {
      const rect = c.el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const expandedRect = c.panelId
        ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom + 24 }
        : rect;
      const info = distanceToRect(cx, cy, expandedRect);
      if (info.dist <= SNAP_RADIUS_PX && (!best || info.dist < best.dist)) {
        best = { ...c, ...info };
      }
    }
    return best;
  }

  updateDropSlotPreview(target, cx, cy, draggedId) {
    const wrap = target.itemsWrap;
    if (!wrap) return null;

    if (this.activeSnapEl && this.activeSnapEl !== target.el) {
      this.activeSnapEl.classList.remove('magnetic-snap-target');
    }
    target.el.classList.add('magnetic-snap-target');
    this.activeSnapEl = target.el;

    const emptyHint = wrap.querySelector('.custom-panel-empty');
    if (emptyHint) emptyHint.classList.add('hidden');

    if (!this.dropPreviewEl) {
      this.dropPreviewEl = document.createElement('div');
      this.dropPreviewEl.className = 'drop-slot-preview';
    }

    if (target.panelId && wrap.classList.contains('layout-grid')) {
      const panel = (this.getSettings().panels || []).find((p) => p.id === target.panelId);
      const iconSize = Number(this.getSettings().appearance.iconSize || 52);
      const otherItems = (panel?.items || []).filter((x) => x.id !== draggedId);
      const maxScale = otherItems.reduce((m, it) => Math.max(m, Number(it.scale || 1)), 1);
      const step = iconSize * maxScale + 12;
      const wrapRect = wrap.getBoundingClientRect();
      const baseCols = Math.max(1, Number(panel?.columns || 3));

      let maxRow = -1;
      let maxCol = baseCols - 1;
      otherItems.forEach((it, idx) => {
        const c = Number.isInteger(it.gridCol) ? it.gridCol : idx % baseCols;
        const r = Number.isInteger(it.gridRow) ? it.gridRow : Math.floor(idx / baseCols);
        if (r > maxRow) maxRow = r;
        if (c > maxCol) maxCol = c;
      });

      const rawCol = Math.floor((cx - wrapRect.left) / step);
      const rawRow = Math.floor((cy - wrapRect.top) / step);
      const targetCol = Math.max(0, Math.min(maxCol + 1, rawCol));
      const targetRow = Math.max(0, Math.min(maxRow + 1, rawRow));
      const key = `${target.zone}:cell:${targetCol}:${targetRow}`;

      if (this.lastPreviewKey !== key) {
        this.lastPreviewKey = key;
        wrap.classList.remove('is-empty');
        const neededCols = Math.max(baseCols, maxCol + 1, targetCol + 1);
        wrap.style.gridTemplateColumns = `repeat(${neededCols}, minmax(var(--icon-size), max-content))`;
        this.dropPreviewEl.style.gridColumn = String(targetCol + 1);
        this.dropPreviewEl.style.gridRow = String(targetRow + 1);
        if (this.dropPreviewEl.parentElement !== wrap) {
          wrap.appendChild(this.dropPreviewEl);
        }
      }

      return {
        gridCol: targetCol,
        gridRow: targetRow,
        insertIndex: null,
        previewRect: this.dropPreviewEl.getBoundingClientRect(),
      };
    }

    const children = Array.from(wrap.querySelectorAll('[data-sc-id]')).filter(
      (n) => n.dataset.scId !== draggedId
    );
    let insertBeforeEl = null;
    let insertIndex = children.length;
    const isCol = wrap.classList.contains('layout-col');

    for (let i = 0; i < children.length; i++) {
      const r = children[i].getBoundingClientRect();
      if (isCol ? cy < r.top + r.height / 2 : cx < r.left + r.width / 2) {
        insertBeforeEl = children[i];
        insertIndex = i;
        break;
      }
    }

    const key = `${target.zone}:idx:${insertIndex}`;
    if (this.lastPreviewKey !== key) {
      this.lastPreviewKey = key;
      this.dropPreviewEl.style.gridColumn = '';
      this.dropPreviewEl.style.gridRow = '';
      if (insertBeforeEl) {
        wrap.insertBefore(this.dropPreviewEl, insertBeforeEl);
      } else {
        wrap.appendChild(this.dropPreviewEl);
      }
    }

    return {
      gridCol: null,
      gridRow: null,
      insertIndex,
      previewRect: this.dropPreviewEl.getBoundingClientRect(),
    };
  }

  clearDropSlotPreview() {
    this.lastPreviewKey = '';
    if (this.dropPreviewEl) {
      const parent = this.dropPreviewEl.parentElement;
      this.dropPreviewEl.remove();
      this.dropPreviewEl = null;
      if (parent && parent.querySelectorAll('[data-sc-id]').length === 0) {
        parent.classList.add('is-empty');
        parent.style.gridTemplateColumns = '';
      }
    }
    if (this.activeSnapEl) {
      this.activeSnapEl.classList.remove('magnetic-snap-target');
      this.activeSnapEl = null;
    }
    document.querySelectorAll('.custom-panel-empty.hidden').forEach((n) => n.classList.remove('hidden'));
  }

  attachUnifiedPointerDrag(el, zone, item) {
    el.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0 || downEvent.target.closest('.shortcut-edit-badge')) return;
      downEvent.preventDefault();
      downEvent.stopPropagation();

      // Always clear any stale drag before starting a new press
      this.forceCancelActiveDrag();

      const startX = downEvent.clientX;
      const startY = downEvent.clientY;
      let dragState = null;
      let armTimer = null;
      let holdTimer = null;
      let finished = false;

      const clearTimers = () => {
        if (armTimer) clearTimeout(armTimer);
        if (holdTimer) clearTimeout(holdTimer);
        armTimer = null;
        holdTimer = null;
        el.classList.remove('long-press-arming');
      };

      const startDragging = (moveEvent) => {
        if (!document.body.classList.contains('layout-edit-mode')) {
          this.onEnterEditMode?.();
        }
        const rect = el.getBoundingClientRect();
        const ghost = el.cloneNode(true);
        ghost.classList.remove('long-press-arming');
        ghost.classList.add('magnetic-floating-ghost');
        ghost.style.width = `${rect.width}px`;
        ghost.style.margin = '0';
        ghost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.06)`;
        document.body.appendChild(ghost);

        el.style.opacity = '0.2';
        dragState = {
          ghost,
          origRect: rect,
          offsetX: startX - rect.left,
          offsetY: startY - rect.top,
          lastClientX: moveEvent.clientX,
          lastClientY: moveEvent.clientY,
          snapTarget: null,
          alignDx: 0,
          alignDy: 0,
        };
      };

      const cleanupListeners = () => {
        clearTimers();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('blur', onCancel);
        if (this.activeDragCleanup === cancelDrag) {
          this.activeDragCleanup = null;
        }
      };

      const cancelDrag = () => {
        if (finished) return;
        finished = true;
        cleanupListeners();
        if (dragState) {
          dragState.ghost.remove();
          dragState = null;
        }
        el.style.opacity = '';
        this.clearDropSlotPreview();
        clearAlignmentGuides();
      };

      const onMove = (e) => {
        if (finished) return;
        // Safety: if primary button is no longer held, finish immediately (prevents stuck state!)
        if ((e.buttons & 1) === 0) {
          onUp();
          return;
        }

        if (!dragState) {
          if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
            clearTimers();
            this.suppressNextClickUntil = Date.now() + 600;
            startDragging(e);
          }
          return;
        }

        dragState.lastClientX = e.clientX;
        dragState.lastClientY = e.clientY;

        let left = e.clientX - dragState.offsetX;
        let top = e.clientY - dragState.offsetY;
        const cx = left + dragState.origRect.width / 2;
        const cy = top + dragState.origRect.height / 2;

        const snap = this.findMagneticTarget(cx, cy);
        dragState.snapTarget = snap;

        if (snap) {
          clearAlignmentGuides();
          dragState.alignDx = 0;
          dragState.alignDy = 0;
          const slotInfo = this.updateDropSlotPreview(snap, cx, cy, item.id);
          snap.insertIndex = slotInfo?.insertIndex ?? null;
          snap.gridCol = slotInfo?.gridCol ?? null;
          snap.gridRow = slotInfo?.gridRow ?? null;

          const targetX = slotInfo?.previewRect?.width
            ? slotInfo.previewRect.left + slotInfo.previewRect.width / 2
            : snap.clampedX;
          const targetY = slotInfo?.previewRect?.height
            ? slotInfo.previewRect.top + slotInfo.previewRect.height / 2
            : snap.clampedY;

          const pull = 0.28;
          left = left + (targetX - dragState.origRect.width / 2 - left) * pull;
          top = top + (targetY - dragState.origRect.height / 2 - top) * pull;
        } else {
          this.clearDropSlotPreview();
          const candidateRect = {
            left,
            right: left + dragState.origRect.width,
            top,
            bottom: top + dragState.origRect.height,
            width: dragState.origRect.width,
            height: dragState.origRect.height,
          };
          const align = computeAndRenderAlignment(candidateRect, 'icon', [el]);
          dragState.alignDx = align.dx;
          dragState.alignDy = align.dy;
          left += align.dx;
          top += align.dy;
        }

        dragState.ghost.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0) scale(1.06)`;
      };

      const onUp = () => {
        if (finished) return;
        finished = true;
        cleanupListeners();

        if (!dragState) return;
        const { ghost, origRect, lastClientX, lastClientY, snapTarget, alignDx, alignDy } = dragState;
        dragState = null;
        ghost.remove();
        el.style.opacity = '';
        this.clearDropSlotPreview();
        clearAlignmentGuides();
        this.suppressNextClickUntil = Date.now() + 320;

        const dropCenterX = lastClientX - (startX - (origRect.left + origRect.width / 2)) + alignDx;
        const dropCenterY = lastClientY - (startY - (origRect.top + origRect.height / 2)) + alignDy;

        if (snapTarget) {
          this.moveItemToZone(zone, item.id, snapTarget.zone, {
            insertIndex: snapTarget.insertIndex,
            gridCol: snapTarget.gridCol,
            gridRow: snapTarget.gridRow,
          });
          return;
        }

        if (zone === 'grid') {
          const nx = Math.round(dropCenterX - window.innerWidth / 2);
          const ny = Math.round(dropCenterY - window.innerHeight / 2);
          const s = this.getSettings();
          const target = s.shortcuts.find((x) => x.id === item.id);
          if (target) {
            target.x = nx;
            target.y = ny;
            target.absPos = true;
            el.style.setProperty('--item-x', `${nx}px`);
            el.style.setProperty('--item-y', `${ny}px`);
          }
          this.updateSettings(() => {});
          return;
        }

        this.popOutToDesktop(zone, item.id, dropCenterX, dropCenterY);
      };

      const onCancel = () => cancelDrag();

      this.activeDragCleanup = cancelDrag;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('blur', onCancel);

      armTimer = setTimeout(() => {
        if (!finished && !dragState) el.classList.add('long-press-arming');
      }, 130);
      holdTimer = setTimeout(() => {
        if (!finished && !dragState) {
          clearTimers();
          this.suppressNextClickUntil = Date.now() + 500;
          this.onEnterEditMode?.();
        }
      }, 380);
    });

    el.addEventListener('click', (e) => {
      if (Date.now() < this.suppressNextClickUntil || document.body.classList.contains('layout-edit-mode')) {
        e.preventDefault();
      }
    });
  }

  assignPanelGridCell(panel, movedItem, desiredCol, desiredRow) {
    const baseCols = Math.max(1, Number(panel.columns || 3));
    const items = panel.items || [];

    items.forEach((it, idx) => {
      if (!Number.isInteger(it.gridCol)) it.gridCol = idx % baseCols;
      if (!Number.isInteger(it.gridRow)) it.gridRow = Math.floor(idx / baseCols);
    });

    const occupied = new Set(items.map((it) => `${it.gridCol}:${it.gridRow}`));
    let col = Number.isInteger(desiredCol) ? desiredCol : 0;
    let row = Number.isInteger(desiredRow) ? desiredRow : 0;

    if (!Number.isInteger(desiredCol) || !Number.isInteger(desiredRow)) {
      let found = false;
      for (let r = 0; r < 20 && !found; r++) {
        for (let c = 0; c < baseCols && !found; c++) {
          if (!occupied.has(`${c}:${r}`)) {
            col = c;
            row = r;
            found = true;
          }
        }
      }
    } else if (occupied.has(`${col}:${row}`)) {
      const displaced = items.find((it) => it.gridCol === col && it.gridRow === row);
      if (displaced) {
        let placed = false;
        for (let r = row; r < row + 20 && !placed; r++) {
          for (let c = 0; c < Math.max(baseCols, col + 1) && !placed; c++) {
            if (`${c}:${r}` !== `${col}:${row}` && !occupied.has(`${c}:${r}`)) {
              displaced.gridCol = c;
              displaced.gridRow = r;
              placed = true;
            }
          }
        }
      }
    }

    movedItem.gridCol = col;
    movedItem.gridRow = row;
    items.push(movedItem);
  }

  async moveItemToZone(fromZone, id, toZone, opts = {}) {
    await this.updateSettings((draft) => {
      let moved = null;
      if (fromZone === 'grid') {
        const idx = draft.shortcuts.findIndex((x) => x.id === id);
        if (idx !== -1) [moved] = draft.shortcuts.splice(idx, 1);
      } else if (fromZone === 'dock') {
        const idx = draft.dock.findIndex((x) => x.id === id);
        if (idx !== -1) [moved] = draft.dock.splice(idx, 1);
      } else if (fromZone.startsWith('panel:')) {
        const pid = fromZone.slice(6);
        const p = (draft.panels || []).find((x) => x.id === pid);
        if (p) {
          const idx = (p.items || []).findIndex((x) => x.id === id);
          if (idx !== -1) [moved] = p.items.splice(idx, 1);
        }
      }
      if (!moved) return;

      const cleanMoved = { ...moved, x: 0, y: 0 };
      if (toZone === 'dock') {
        delete cleanMoved.gridCol;
        delete cleanMoved.gridRow;
        delete cleanMoved.absPos;
        const pos = opts.insertIndex == null ? draft.dock.length : Math.min(opts.insertIndex, draft.dock.length);
        draft.dock.splice(pos, 0, cleanMoved);
      } else if (toZone.startsWith('panel:')) {
        const pid = toZone.slice(6);
        const p = (draft.panels || []).find((x) => x.id === pid);
        if (p) {
          if (!Array.isArray(p.items)) p.items = [];
          delete cleanMoved.absPos;
          if ((p.layout || 'grid') === 'grid') {
            this.assignPanelGridCell(p, cleanMoved, opts.gridCol, opts.gridRow);
          } else {
            delete cleanMoved.gridCol;
            delete cleanMoved.gridRow;
            const pos = opts.insertIndex == null ? p.items.length : Math.min(opts.insertIndex, p.items.length);
            p.items.splice(pos, 0, cleanMoved);
          }
        }
      } else {
        delete cleanMoved.gridCol;
        delete cleanMoved.gridRow;
        const pos = this.computeGridSlotCoord(draft.shortcuts.length, draft.shortcuts.length + 1);
        draft.shortcuts.push({ ...cleanMoved, absPos: true, x: pos.x, y: pos.y });
      }
    });
    this.render();
    this.onAfterMutate?.();
  }

  popOutToDesktop(fromZone, id, dropCenterX, dropCenterY) {
    const s = this.getSettings();
    let moved = null;
    if (fromZone === 'dock') {
      const idx = s.dock.findIndex((x) => x.id === id);
      if (idx !== -1) [moved] = s.dock.splice(idx, 1);
    } else if (fromZone.startsWith('panel:')) {
      const pid = fromZone.slice(6);
      const p = (s.panels || []).find((x) => x.id === pid);
      if (p) {
        const idx = (p.items || []).findIndex((x) => x.id === id);
        if (idx !== -1) [moved] = p.items.splice(idx, 1);
      }
    }
    if (!moved) return;

    delete moved.gridCol;
    delete moved.gridRow;
    moved.absPos = true;
    moved.x = Math.round(dropCenterX - window.innerWidth / 2);
    moved.y = Math.round(dropCenterY - window.innerHeight / 2);
    s.shortcuts.push(moved);

    this.render();
    this.onAfterMutate?.();
    this.updateSettings(() => {});
  }

  attachItemDragHandlers(el, zone, item) {
    el.dataset.scZone = zone;
    el.dataset.scId = item.id;
    el.draggable = false;
    // Prevent Firefox native HTML5 link/image drag from hijacking pointermove and firing pointercancel
    el.addEventListener('dragstart', (e) => e.preventDefault());
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0 && !e.target.closest('.shortcut-edit-badge')) {
        e.preventDefault();
      }
    });
    this.attachUnifiedPointerDrag(el, zone, item);
  }

  render() {
    const s = this.getSettings();
    const { shortcuts, dock } = s;

    // Independent desktop icons (zero parent box!)
    this.desktopLayerEl.innerHTML = '';
    for (const item of shortcuts) {
      const a = document.createElement('a');
      a.className = 'shortcut-item';
      a.href = item.url;
      a.title = `${item.name}（拖动自由摆放/吸附 · 右键菜单）`;
      if (item.scale && item.scale !== 1) {
        a.style.setProperty('--item-scale', String(item.scale));
      }
      a.style.setProperty('--item-x', `${item.x || 0}px`);
      a.style.setProperty('--item-y', `${item.y || 0}px`);

      const tile = document.createElement('div');
      tile.className = 'shortcut-tile';
      tile.append(...this.createTileContent(item));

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
        this.openModal('grid', item);
      });

      a.append(tile, label, editBtn);
      this.attachItemDragHandlers(a, 'grid', item);
      this.desktopLayerEl.appendChild(a);
    }

    // Bottom Dock
    this.dockEl.innerHTML = '';
    const grip = document.createElement('div');
    grip.id = 'dock-drag-handle';
    grip.title = '按住拖动整个 Dock 栏';
    grip.textContent = '⋮⋮';
    this.dockEl.appendChild(grip);

    // macOS-style Master App Launchpad button
    const lpBtn = document.createElement('button');
    lpBtn.id = 'dock-launchpad-btn';
    lpBtn.type = 'button';
    lpBtn.title = '应用启动台 / 全部应用 (Alt+A)';
    lpBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
        <rect x="3" y="3" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="9.6" y="3" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="16.2" y="3" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="3" y="9.6" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="16.2" y="9.6" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="3" y="16.2" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="9.6" y="16.2" width="4.8" height="4.8" rx="1.4"></rect>
        <rect x="16.2" y="16.2" width="4.8" height="4.8" rx="1.4"></rect>
      </svg>
    `;
    lpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenLaunchpad?.();
    });
    this.dockEl.appendChild(lpBtn);

    if (dock.length) {
      const sep = document.createElement('span');
      sep.className = 'dock-sep';
      this.dockEl.appendChild(sep);
    }

    if (!dock.length) {
      const emptyDock = document.createElement('div');
      emptyDock.className = 'custom-panel-empty';
      emptyDock.textContent = '拖入图标固定到 Dock';
      this.dockEl.appendChild(emptyDock);
    } else {
      for (const item of dock) {
        const a = document.createElement('a');
        a.className = 'dock-item';
        a.href = item.url;
        a.title = `${item.name}（拖动移出/吸附 · 右键菜单）`;
        if (item.scale && item.scale !== 1) {
          a.style.setProperty('--item-scale', String(item.scale));
        }

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'shortcut-edit-badge';
        editBtn.textContent = '✎';
        editBtn.title = '编辑';
        editBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openModal('dock', item);
        });

        a.append(...this.createTileContent(item), editBtn);
        this.attachItemDragHandlers(a, 'dock', item);
        this.dockEl.appendChild(a);
      }
    }
  }

  findItem(zone, id) {
    const s = this.getSettings();
    if (zone === 'dock') return s.dock.find((x) => x.id === id) || null;
    if (zone.startsWith('panel:')) {
      const pid = zone.slice(6);
      const p = (s.panels || []).find((x) => x.id === pid);
      return p?.items?.find((x) => x.id === id) || null;
    }
    return s.shortcuts.find((x) => x.id === id) || null;
  }

  async moveBetweenZones(fromZone, id) {
    const toZone = fromZone === 'dock' ? 'grid' : 'dock';
    await this.moveItemToZone(fromZone, id, toZone);
  }

  async deleteById(id) {
    await this.updateSettings((draft) => {
      draft.shortcuts = draft.shortcuts.filter((x) => x.id !== id);
      draft.dock = draft.dock.filter((x) => x.id !== id);
      for (const p of draft.panels || []) {
        p.items = (p.items || []).filter((x) => x.id !== id);
      }
    });
    this.render();
    this.onAfterMutate?.();
  }

  populateTargetSelect(currentZone) {
    this.targetSelect.innerHTML = `
      <option value="grid">独立桌面图标</option>
      <option value="dock">底部 Dock 栏</option>
    `;
    for (const p of this.getSettings().panels || []) {
      const opt = document.createElement('option');
      opt.value = `panel:${p.id}`;
      opt.textContent = `Panel：${p.name}`;
      this.targetSelect.appendChild(opt);
    }
    this.targetSelect.value = currentZone;
  }

  openModal(target, item) {
    this.editing = item ? { target, id: item.id } : null;
    this.modalTitle.textContent = item ? '编辑快捷方式' : '添加快捷方式';
    this.nameInput.value = item?.name || '';
    this.urlInput.value = item?.url || '';
    this.iconInput.value = item?.icon || '';
    this.iconFitSelect.value = item?.fit || (item?.icon?.startsWith('data:') ? 'cover' : 'contain');
    const scale = Number(item?.scale || 1);
    this.scaleInput.value = String(scale);
    this.scaleVal.textContent = `${Math.round(scale * 100)}%`;
    this.populateTargetSelect(target);
    this.deleteBtn.classList.toggle('hidden', !item);
    this.modalBackdrop.classList.remove('hidden');
    this.updateModalPreview();
    this.nameInput.focus();
  }

  closeModal() {
    this.modalBackdrop.classList.add('hidden');
    this.editing = null;
  }

  async saveModal() {
    const name = this.nameInput.value.trim();
    let url = this.urlInput.value.trim();
    const icon = this.iconInput.value.trim();
    const fit = this.iconFitSelect.value;
    const scale = Number(this.scaleInput.value || 1);
    const target = this.targetSelect.value;

    if (!name || !url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

    await this.updateSettings((draft) => {
      let prevX = null;
      let prevY = null;
      let hadAbsPos = false;
      if (this.editing) {
        const all = [
          ...draft.shortcuts,
          ...draft.dock,
          ...(draft.panels || []).flatMap((p) => p.items || []),
        ];
        const existing = all.find((x) => x.id === this.editing.id);
        if (existing?.absPos) {
          prevX = existing.x;
          prevY = existing.y;
          hadAbsPos = true;
        }
        draft.shortcuts = draft.shortcuts.filter((x) => x.id !== this.editing.id);
        draft.dock = draft.dock.filter((x) => x.id !== this.editing.id);
        for (const p of draft.panels || []) {
          p.items = (p.items || []).filter((x) => x.id !== this.editing.id);
        }
      }
      const id = this.editing?.id || `sc-${Date.now()}`;
      const record = { id, name, url, icon, fit, scale };
      if (target === 'dock') {
        draft.dock.push({ ...record, x: 0, y: 0 });
      } else if (target.startsWith('panel:')) {
        const pid = target.slice(6);
        const p = (draft.panels || []).find((x) => x.id === pid);
        if (p) {
          if (!Array.isArray(p.items)) p.items = [];
          if ((p.layout || 'grid') === 'grid') {
            this.assignPanelGridCell(p, { ...record, x: 0, y: 0 }, null, null);
          } else {
            p.items.push({ ...record, x: 0, y: 0 });
          }
        } else {
          const pos = this.computeGridSlotCoord(draft.shortcuts.length, draft.shortcuts.length + 1);
          draft.shortcuts.push({ ...record, absPos: true, x: pos.x, y: pos.y });
        }
      } else {
        const pos = hadAbsPos
          ? { x: prevX, y: prevY }
          : this.computeGridSlotCoord(draft.shortcuts.length, draft.shortcuts.length + 1);
        draft.shortcuts.push({ ...record, absPos: true, x: pos.x, y: pos.y });
      }
    });

    this.closeModal();
    this.render();
    this.onAfterMutate?.();
  }

  async deleteCurrent() {
    if (!this.editing) return;
    await this.deleteById(this.editing.id);
    this.closeModal();
  }
}
