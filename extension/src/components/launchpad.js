export class LaunchpadController {
  constructor({ getSettings, shortcutsCtrl }) {
    this.getSettings = getSettings;
    this.shortcutsCtrl = shortcutsCtrl;

    this.overlayEl = document.getElementById('launchpad-overlay');
    this.searchInput = document.getElementById('lp-search');
    this.addBtn = document.getElementById('lp-add-btn');
    this.closeBtn = document.getElementById('lp-close-btn');
    this.chipsEl = document.getElementById('lp-chips');
    this.gridEl = document.getElementById('lp-grid');

    this.activeFilter = 'all';
    this.searchQuery = '';
    this.cachedBookmarks = [];
  }

  init() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.overlayEl.addEventListener('click', (e) => {
      if (e.target === this.overlayEl || e.target.classList.contains('lp-shell')) {
        this.close();
      }
    });

    this.addBtn.addEventListener('click', () => {
      this.close();
      this.shortcutsCtrl.openModal('grid', null);
    });

    this.searchInput.addEventListener('input', () => {
      this.searchQuery = this.searchInput.value.trim();
      this.renderGrid();
    });

    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.close();
      } else if (e.key === 'Enter') {
        const firstLink = this.gridEl.querySelector('.lp-app-item');
        if (firstLink?.href) {
          window.location.href = firstLink.href;
        }
      }
    });
  }

  isOpen() {
    return !this.overlayEl.classList.contains('hidden');
  }

  async open() {
    this.searchQuery = '';
    this.searchInput.value = '';
    this.overlayEl.classList.remove('hidden');
    await this.loadBookmarks();
    this.renderChips();
    this.renderGrid();
    this.searchInput.focus();
  }

  close() {
    this.overlayEl.classList.add('hidden');
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  async loadBookmarks() {
    if (typeof chrome === 'undefined' || !chrome.bookmarks?.getTree) {
      this.cachedBookmarks = [];
      return;
    }
    try {
      const tree = await chrome.bookmarks.getTree();
      const out = [];
      const walk = (nodes) => {
        for (const n of nodes || []) {
          if (n.url) {
            out.push({
              id: `bm-${n.id}`,
              name: n.title || n.url,
              url: n.url,
              icon: '',
              fit: 'contain',
              group: 'bookmarks',
            });
          } else if (n.children?.length) {
            walk(n.children);
          }
        }
      };
      walk(tree);
      this.cachedBookmarks = out;
    } catch {
      this.cachedBookmarks = [];
    }
  }

  collectItems() {
    const s = this.getSettings();
    const groups = [];

    const desktopAndDock = [
      ...(s.shortcuts || []).map((x) => ({ ...x, group: 'desktop' })),
      ...(s.dock || []).map((x) => ({ ...x, group: 'desktop' })),
    ];
    groups.push({ id: 'desktop', label: '桌面 & Dock', items: desktopAndDock });

    for (const p of s.panels || []) {
      groups.push({
        id: `panel:${p.id}`,
        label: `▣ ${p.name}`,
        items: (p.items || []).map((x) => ({ ...x, group: `panel:${p.id}` })),
      });
    }

    if (this.cachedBookmarks.length > 0) {
      groups.push({
        id: 'bookmarks',
        label: `🔖 Edge 书签 (${this.cachedBookmarks.length})`,
        items: this.cachedBookmarks,
      });
    }

    return groups;
  }

  renderChips() {
    const groups = this.collectItems();
    const chips = [
      { id: 'all', label: '全部应用' },
      ...groups.map((g) => ({ id: g.id, label: g.label })),
    ];

    if (!chips.some((c) => c.id === this.activeFilter)) {
      this.activeFilter = 'all';
    }

    this.chipsEl.innerHTML = '';
    for (const c of chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-chip${this.activeFilter === c.id ? ' active' : ''}`;
      btn.textContent = c.label;
      btn.addEventListener('click', () => {
        this.activeFilter = c.id;
        this.renderChips();
        this.renderGrid();
      });
      this.chipsEl.appendChild(btn);
    }
  }

  renderGrid() {
    const groups = this.collectItems();
    const q = this.searchQuery.toLowerCase();
    let list = [];

    if (this.activeFilter === 'all') {
      // Default Launchpad view shows Start Page icons only (Desktop + Dock + Panels);
      // Edge bookmarks are searched automatically when typing, or browsed via their dedicated chip.
      const seenUrls = new Set();
      for (const g of groups) {
        if (!q && g.id === 'bookmarks') continue;
        for (const item of g.items) {
          const key = (item.url || '').toLowerCase();
          if (key && seenUrls.has(key)) continue;
          if (key) seenUrls.add(key);
          list.push(item);
        }
      }
    } else {
      const found = groups.find((g) => g.id === this.activeFilter);
      list = found ? found.items : [];
    }

    if (q) {
      list = list.filter(
        (x) =>
          (x.name || '').toLowerCase().includes(q) ||
          (x.url || '').toLowerCase().includes(q)
      );
    }

    this.gridEl.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'lp-empty';
      empty.textContent = q ? `未找到包含「${this.searchQuery}」的应用或书签` : '当前分类下暂无应用';
      this.gridEl.appendChild(empty);
      return;
    }

    for (const item of list.slice(0, 120)) {
      const a = document.createElement('a');
      a.className = 'lp-app-item';
      a.href = item.url;
      a.title = `${item.name}\n${item.url}`;

      const tile = document.createElement('div');
      tile.className = 'lp-app-tile';
      tile.append(...this.shortcutsCtrl.createTileContent(item));

      const label = document.createElement('span');
      label.className = 'lp-app-label';
      label.textContent = item.name;

      a.append(tile, label);
      this.gridEl.appendChild(a);
    }
  }
}
