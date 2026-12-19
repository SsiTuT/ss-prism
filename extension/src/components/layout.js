import { computeAndRenderAlignment, clearAlignmentGuides } from '../utils/align.js';

const MODULE_MAP = [
  { key: 'statusbar', id: 'status-bar' },
  { key: 'clock', id: 'hero-clock' },
  { key: 'search', id: 'search-container' },
  { key: 'dock', id: 'bottom-dock' },
];

export const LAYOUT_PRESETS = {
  centered: {
    label: '居中平衡',
    offsets: {
      statusbar: { x: 0, y: 0 },
      clock: { x: 0, y: 0 },
      search: { x: 0, y: 0 },
      dock: { x: 0, y: 0 },
    },
  },
  'top-focus': {
    label: '顶部留白',
    offsets: {
      statusbar: { x: 0, y: 0 },
      clock: { x: 0, y: -36 },
      search: { x: 0, y: -56 },
      dock: { x: 0, y: 4 },
    },
  },
  'bottom-docked': {
    label: '重心下沉',
    offsets: {
      statusbar: { x: 0, y: 0 },
      clock: { x: 0, y: 48 },
      search: { x: 0, y: 78 },
      dock: { x: 0, y: 0 },
    },
  },
};

export class LayoutController {
  constructor({ getSettings, updateSettings, onTidyIcons, onAddIcon, onAddPanel, onExitEditMode }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.onTidyIcons = onTidyIcons;
    this.onAddIcon = onAddIcon;
    this.onAddPanel = onAddPanel;
    this.onExitEditMode = onExitEditMode;

    this.editMode = false;
    this.bannerEl = document.getElementById('layout-banner');
    this.addIconBtn = document.getElementById('layout-add-icon-btn');
    this.addPanelBtn = document.getElementById('layout-add-panel-btn');
    this.tidyIconsBtn = document.getElementById('layout-tidy-icons-btn');
    this.resetBtn = document.getElementById('layout-reset-btn');
    this.doneBtn = document.getElementById('layout-done-btn');
    this.activeDragCleanup = null;
  }

  init() {
    for (const mod of MODULE_MAP) {
      const el = document.getElementById(mod.id);
      if (!el) continue;
      el.classList.add('layout-draggable');
      el.dataset.layoutKey = mod.key;
      el.addEventListener('dragstart', (e) => e.preventDefault());

      const startModuleDrag = (downEvent) => {
        if (this.activeDragCleanup) this.activeDragCleanup();
        const cur = this.getSettings().layout?.offsets?.[mod.key] || { x: 0, y: 0 };
        const origRect = el.getBoundingClientRect();
        const startX = downEvent.clientX;
        const startY = downEvent.clientY;
        let lastX = cur.x;
        let lastY = cur.y;
        let finished = false;
        el.classList.add('dragging-module');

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
          const snap = computeAndRenderAlignment(candidateRect, 'module', [el]);
          lastX = Math.round(cur.x + rawDx + snap.dx);
          lastY = Math.round(cur.y + rawDy + snap.dy);
          el.style.setProperty('--drag-x', `${lastX}px`);
          el.style.setProperty('--drag-y', `${lastY}px`);
        };

        const cleanup = () => {
          el.classList.remove('dragging-module');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('blur', onCancel);
          clearAlignmentGuides();
          if (this.activeDragCleanup === onCancel) this.activeDragCleanup = null;
        };

        const onUp = () => {
          if (finished) return;
          finished = true;
          cleanup();
          this.updateSettings((draft) => {
            draft.layout.preset = 'custom';
            draft.layout.offsets[mod.key] = { x: lastX, y: lastY };
          });
        };

        const onCancel = () => {
          if (finished) return;
          finished = true;
          cleanup();
        };

        this.activeDragCleanup = onCancel;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('blur', onCancel);
      };

      el.addEventListener('pointerdown', (e) => {
        if (!this.editMode || e.button !== 0) return;
        if (mod.key === 'dock' && e.target.closest('.dock-item, #dock-launchpad-btn')) return;
        e.preventDefault();
        e.stopPropagation();
        startModuleDrag(e);
      });

      // Dragging #dock-drag-handle moves Dock immediately; long-press on empty Dock background also unlocks and drags Dock
      if (mod.key === 'dock') {
        el.addEventListener('pointerdown', (e) => {
          if (this.editMode || e.button !== 0 || e.target.closest('.dock-item, #dock-launchpad-btn')) return;
          if (e.target.closest('#dock-drag-handle')) {
            e.preventDefault();
            e.stopPropagation();
            this.toggleEditMode(true);
            startModuleDrag(e);
            return;
          }
          const sx = e.clientX;
          const sy = e.clientY;
          let timer = setTimeout(() => {
            cleanupHold();
            this.toggleEditMode(true);
            startModuleDrag({ clientX: sx, clientY: sy });
          }, 320);

          const onHoldMove = (me) => {
            if (Math.hypot(me.clientX - sx, me.clientY - sy) > 7) cleanupHold();
          };
          const cleanupHold = () => {
            if (timer) clearTimeout(timer);
            timer = null;
            window.removeEventListener('pointermove', onHoldMove);
            window.removeEventListener('pointerup', cleanupHold);
            window.removeEventListener('pointercancel', cleanupHold);
          };

          window.addEventListener('pointermove', onHoldMove);
          window.addEventListener('pointerup', cleanupHold);
          window.addEventListener('pointercancel', cleanupHold);
        });
      }
    }

    this.addIconBtn?.addEventListener('click', () => this.onAddIcon?.());
    this.addPanelBtn?.addEventListener('click', () => this.onAddPanel?.());
    this.tidyIconsBtn?.addEventListener('click', () => this.onTidyIcons?.());
    this.resetBtn.addEventListener('click', () => this.resetAllPositions());
    this.doneBtn.addEventListener('click', () => this.toggleEditMode(false));

    this.apply();
  }

  apply() {
    const layout = this.getSettings().layout || {};
    const offsets = layout.offsets || {};

    for (const mod of MODULE_MAP) {
      const el = document.getElementById(mod.id);
      if (!el) continue;
      const pos = offsets[mod.key] || { x: 0, y: 0 };
      el.style.setProperty('--drag-x', `${pos.x}px`);
      el.style.setProperty('--drag-y', `${pos.y}px`);
    }

    document.getElementById('search-container')?.classList.toggle('hidden', layout.showSearch === false);
    document.getElementById('desktop-icons-layer')?.classList.toggle('hidden', layout.showShortcuts === false);
    document.getElementById('custom-panels-layer')?.classList.toggle('hidden', layout.showPanels === false);
    const dockEl = document.getElementById('bottom-dock');
    dockEl?.classList.toggle('hidden', layout.showDock === false);
  }

  toggleEditMode(force) {
    this.editMode = typeof force === 'boolean' ? force : !this.editMode;
    document.body.classList.toggle('layout-edit-mode', this.editMode);
    this.bannerEl.classList.toggle('hidden', !this.editMode);
    if (!this.editMode) {
      if (this.activeDragCleanup) this.activeDragCleanup();
      this.onExitEditMode?.();
    }
    this.apply();
  }

  async applyPreset(presetKey) {
    const preset = LAYOUT_PRESETS[presetKey] || LAYOUT_PRESETS.centered;
    await this.updateSettings((draft) => {
      draft.layout.preset = presetKey;
      draft.layout.offsets = structuredClone(preset.offsets);
    });
    this.apply();
  }

  async resetAllPositions() {
    await this.applyPreset('centered');
    this.onTidyIcons?.();
  }
}
