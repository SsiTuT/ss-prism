export class ContextMenuController {
  constructor({
    getSettings,
    updateSettings,
    statusBar,
    wallpaperEngine,
    shortcutsCtrl,
    layoutCtrl,
    panelsCtrl,
    widgetsCtrl,
    launchpadCtrl,
    onOpenDrawer,
    onTogglePure,
  }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.statusBar = statusBar;
    this.wallpaperEngine = wallpaperEngine;
    this.shortcutsCtrl = shortcutsCtrl;
    this.layoutCtrl = layoutCtrl;
    this.panelsCtrl = panelsCtrl;
    this.widgetsCtrl = widgetsCtrl;
    this.launchpadCtrl = launchpadCtrl;
    this.onOpenDrawer = onOpenDrawer;
    this.onTogglePure = onTogglePure;
    this.menuEl = document.getElementById('context-menu');
  }

  init() {
    document.addEventListener('contextmenu', (e) => {
      // Allow native context menu inside text inputs, AI response body, or modals/drawer
      if (
        e.target.closest('input, textarea, select, #ai-card-body, #settings-drawer, #shortcut-modal, #panel-modal')
      ) {
        return;
      }
      e.preventDefault();
      this.openForEvent(e);
    });

    document.addEventListener('click', (e) => {
      if (!this.menuEl.contains(e.target)) {
        this.close();
      }
    });

    window.addEventListener('blur', () => this.close());
  }

  close() {
    this.menuEl.classList.add('hidden');
  }

  isOpen() {
    return !this.menuEl.classList.contains('hidden');
  }

  addItem({ icon, label, kbd = '', danger = false, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctx-item${danger ? ' danger' : ''}`;

    const left = document.createElement('span');
    left.className = 'ctx-left';
    const ic = document.createElement('span');
    ic.className = 'ctx-icon';
    ic.textContent = icon;
    const tx = document.createElement('span');
    tx.textContent = label;
    left.append(ic, tx);

    btn.appendChild(left);
    if (kbd) {
      const k = document.createElement('span');
      k.className = 'ctx-kbd';
      k.textContent = kbd;
      btn.appendChild(k);
    }

    btn.addEventListener('click', async () => {
      this.close();
      await onClick();
    });
    this.menuEl.appendChild(btn);
  }

  addSep() {
    const sep = document.createElement('div');
    sep.className = 'ctx-sep';
    this.menuEl.appendChild(sep);
  }

  addWidgetPickerRow(pos) {
    const row = document.createElement('div');
    row.className = 'ctx-widget-row';
    const defs = [
      { type: 'todo', icon: '✓', label: '待办' },
      { type: 'note', icon: '✎', label: '便签' },
      { type: 'countdown', icon: '⏳', label: '倒数日' },
    ];
    for (const d of defs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ctx-widget-btn';
      btn.textContent = `${d.icon} ${d.label}`;
      btn.addEventListener('click', async () => {
        this.close();
        await this.widgetsCtrl.addWidget(d.type, pos);
      });
      row.appendChild(btn);
    }
    this.menuEl.appendChild(row);
  }

  openInNewWindow(url) {
    if (!url) return;
    if (typeof chrome !== 'undefined' && chrome.windows?.create) {
      chrome.windows.create({ url }).catch(() => {
        window.open(url, '_blank', 'noopener,noreferrer,width=1280,height=840');
      });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer,width=1280,height=840');
    }
  }

  openInBackgroundTab(url) {
    if (!url) return;
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url, active: false }).catch(() => {
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  openForEvent(e) {
    this.menuEl.innerHTML = '';

    const lpItemEl = e.target.closest('.lp-app-item');
    if (lpItemEl?.href) {
      this.addItem({
        icon: '🗔',
        label: '新窗口打开',
        onClick: () => this.openInNewWindow(lpItemEl.href),
      });
      this.addItem({
        icon: '↗',
        label: '后台新标签页打开',
        onClick: () => this.openInBackgroundTab(lpItemEl.href),
      });
      this.menuEl.classList.remove('hidden');
      const rect = this.menuEl.getBoundingClientRect();
      const left = Math.min(e.clientX, window.innerWidth - rect.width - 10);
      const top = Math.min(e.clientY, window.innerHeight - rect.height - 10);
      this.menuEl.style.left = `${Math.max(8, left)}px`;
      this.menuEl.style.top = `${Math.max(8, top)}px`;
      return;
    }

    const itemEl = e.target.closest('[data-sc-id]');
    if (itemEl) {
      const zone = itemEl.dataset.scZone;
      const id = itemEl.dataset.scId;
      const scItem = this.shortcutsCtrl.findItem(zone, id);
      if (scItem) {
        this.addItem({
          icon: '🗔',
          label: '新窗口打开',
          onClick: () => this.openInNewWindow(scItem.url),
        });
        this.addItem({
          icon: '↗',
          label: '后台新标签页打开',
          onClick: () => this.openInBackgroundTab(scItem.url),
        });
        this.addItem({
          icon: '✎',
          label: `编辑「${scItem.name}」`,
          onClick: () => this.shortcutsCtrl.openModal(zone, scItem),
        });
        this.addItem({
          icon: '⇄',
          label: zone === 'dock' ? '移回中间图标区' : '固定到底部 Dock',
          onClick: () => this.shortcutsCtrl.moveBetweenZones(zone, id),
        });
        this.addItem({
          icon: '🗑',
          label: '删除此图标',
          danger: true,
          onClick: () => this.shortcutsCtrl.deleteById(id),
        });
        this.addSep();
      }
    }

    const panelEl = e.target.closest('.custom-panel[data-panel-id]');
    if (panelEl) {
      const panelId = panelEl.dataset.panelId;
      const panelObj = (this.getSettings().panels || []).find((p) => p.id === panelId);
      const hasItems = (panelObj?.items || []).length > 0;
      this.addItem({
        icon: '🎨',
        label: '自定义此 Panel 外观',
        onClick: () => this.panelsCtrl.openModal(panelId),
      });
      this.addItem({
        icon: '＋',
        label: '向此 Panel 添加图标',
        onClick: () => this.shortcutsCtrl.openModal(`panel:${panelId}`, null),
      });
      this.addItem({
        icon: '🙈',
        label: '隐藏此 Panel',
        onClick: () => this.panelsCtrl.setPanelHidden(panelId, true),
      });
      if (hasItems) {
        this.addItem({
          icon: '📤',
          label: '解散 Panel，保留图标在原地',
          onClick: () => this.panelsCtrl.deletePanel(panelId, { keepIcons: true }),
        });
        this.addItem({
          icon: '🗑',
          label: '删除 Panel 及其中图标',
          danger: true,
          onClick: () => this.panelsCtrl.deletePanel(panelId, { keepIcons: false }),
        });
      } else {
        this.addItem({
          icon: '🗑',
          label: '删除此 Panel 栏',
          danger: true,
          onClick: () => this.panelsCtrl.deletePanel(panelId, { keepIcons: false }),
        });
      }
      this.addSep();
    }

    const hitSearch = e.target.closest('#search-container');
    const hitClock = e.target.closest('#hero-clock');
    const hitStatusBar = e.target.closest('#status-bar');
    const hitDockBg = e.target.closest('#bottom-dock') && !itemEl;
    if (hitClock && this.updateSettings) {
      this.addItem({
        icon: '🙈',
        label: '隐藏大号时钟',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.appearance.showHeroClock = false;
          });
          this.statusBar?.render();
        },
      });
      this.addSep();
    } else if (hitSearch && this.updateSettings) {
      this.addItem({
        icon: '🙈',
        label: '隐藏搜索框',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.layout.showSearch = false;
          });
          this.layoutCtrl.apply();
        },
      });
      this.addSep();
    } else if (hitStatusBar && this.updateSettings) {
      this.addItem({
        icon: '🙈',
        label: '隐藏顶部状态栏',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.statusbar.enabled = false;
          });
          this.statusBar?.render();
        },
      });
      this.addSep();
    } else if (hitDockBg && this.updateSettings) {
      this.addItem({
        icon: '🙈',
        label: '隐藏底部 Dock 栏',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.layout.showDock = false;
          });
          this.layoutCtrl.apply();
        },
      });
      this.addSep();
    }

    this.addItem({
      icon: '＋',
      label: '添加快捷图标',
      onClick: () => this.shortcutsCtrl.openModal('grid', null),
    });
    this.addItem({
      icon: '◫',
      label: '添加到底部 Dock',
      onClick: () => this.shortcutsCtrl.openModal('dock', null),
    });
    this.addItem({
      icon: '▣',
      label: '新建自定义 Panel 栏',
      onClick: () => this.panelsCtrl.createPanel({ x: e.clientX, y: e.clientY }),
    });
    this.addWidgetPickerRow({ x: e.clientX, y: e.clientY });
    this.addItem({
      icon: '⊞',
      label: '打开应用启动台',
      kbd: 'Alt+A',
      onClick: () => this.launchpadCtrl?.open(),
    });
    this.addItem({
      icon: '🔖',
      label: '管理浏览器书签',
      kbd: 'Ctrl+B',
      onClick: () => this.onOpenDrawer('bookmarks'),
    });
    const s = this.getSettings();
    if (s.statusbar?.enabled === false && this.updateSettings) {
      this.addItem({
        icon: '👁',
        label: '显示顶部状态栏',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.statusbar.enabled = true;
          });
          this.statusBar?.render();
        },
      });
    }
    if (!s.appearance?.showHeroClock && this.updateSettings) {
      this.addItem({
        icon: '👁',
        label: '显示大号时钟',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.appearance.showHeroClock = true;
          });
          this.statusBar?.render();
        },
      });
    }
    if (s.layout?.showSearch === false && this.updateSettings) {
      this.addItem({
        icon: '👁',
        label: '显示搜索框',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.layout.showSearch = true;
          });
          this.layoutCtrl.apply();
        },
      });
    }
    if (s.layout?.showDock === false && this.updateSettings) {
      this.addItem({
        icon: '👁',
        label: '显示底部 Dock 栏',
        onClick: async () => {
          await this.updateSettings((d) => {
            d.layout.showDock = true;
          });
          this.layoutCtrl.apply();
        },
      });
    }
    const allPanels = s.panels || [];
    const hasHiddenPanels =
      s.layout?.showPanels === false || allPanels.some((p) => p.hidden);
    if (hasHiddenPanels && this.updateSettings) {
      this.addItem({
        icon: '👁',
        label: '显示已隐藏的 Panel',
        onClick: async () => {
          await this.panelsCtrl.showAllPanels();
          this.layoutCtrl.apply();
        },
      });
    }

    this.addSep();

    const snap = this.wallpaperEngine.getSnapshot();
    const muted = this.getSettings().muted;
    this.addItem({
      icon: '🖼',
      label: '更换壁纸 / 打开壁纸库',
      onClick: () => this.onOpenDrawer('wallpapers'),
    });
    this.addItem({
      icon: '⏭',
      label: '切换下一张壁纸',
      onClick: () => this.wallpaperEngine.stepWallpaper(1),
    });
    this.addItem({
      icon: '🎲',
      label: '随机切换壁纸',
      onClick: () => this.wallpaperEngine.playRandom(),
    });
    this.addItem({
      icon: snap.isPaused ? '▶' : '⏸',
      label: snap.isPaused ? '继续播放壁纸' : '暂停壁纸动画',
      onClick: () => this.wallpaperEngine.togglePlayPause(),
    });
    this.addItem({
      icon: muted ? '🔊' : '🔇',
      label: muted ? '开启壁纸声音' : '静音壁纸',
      onClick: () => this.wallpaperEngine.toggleMute(),
    });

    this.addSep();

    this.addItem({
      icon: '✥',
      label: this.layoutCtrl.editMode ? '完成自由布局拖动' : '自由拖动布局位置',
      onClick: () => this.layoutCtrl.toggleEditMode(),
    });
    this.addItem({
      icon: '✦',
      label: document.body.classList.contains('pure-mode') ? '退出纯净模式' : '纯净壁纸模式',
      kbd: '双击',
      onClick: () => this.onTogglePure(),
    });
    this.addItem({
      icon: '⚙',
      label: '打开工作室设置',
      kbd: 'Ctrl+,',
      onClick: () => this.onOpenDrawer('appearance'),
    });

    this.menuEl.classList.remove('hidden');
    const rect = this.menuEl.getBoundingClientRect();
    const left = Math.min(e.clientX, window.innerWidth - rect.width - 10);
    const top = Math.min(e.clientY, window.innerHeight - rect.height - 10);
    this.menuEl.style.left = `${Math.max(8, left)}px`;
    this.menuEl.style.top = `${Math.max(8, top)}px`;
  }
}
