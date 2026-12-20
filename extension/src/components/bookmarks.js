function faviconCandidatesFor(urlStr) {
  const list = [];
  try {
    const u = new URL(urlStr);
    list.push(`${u.origin}/favicon.ico`);
    list.push(`https://favicon.im/${encodeURIComponent(u.hostname)}`);
    list.push(`https://www.google.com/s2/favicons?sz=32&domain_url=${encodeURIComponent(u.origin)}`);
    const isChromiumExt =
      typeof chrome !== 'undefined' &&
      Boolean(chrome.runtime?.getURL) &&
      !navigator.userAgent.includes('Firefox');
    if (isChromiumExt) {
      list.push(chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(u.href)}&size=32`));
    }
  } catch {
    // Ignore
  }
  return list;
}

export class BookmarksController {
  constructor({ updateSettings, shortcutsCtrl, panelsCtrl }) {
    this.updateSettings = updateSettings;
    this.shortcutsCtrl = shortcutsCtrl;
    this.panelsCtrl = panelsCtrl;
    this.searchQuery = '';
    this.showAddForm = false;
    this.collapsedIds = new Set();
    this.initializedCollapse = false;
  }

  hasApi() {
    return typeof chrome !== 'undefined' && Boolean(chrome.bookmarks?.getTree);
  }

  flattenFolders(nodes, prefix = '', out = []) {
    for (const node of nodes || []) {
      if (node.url) continue;
      const title = node.title || (node.id === '1' || node.id === 'toolbar_____' ? '收藏夹栏' : node.id === '2' || node.id === 'unfiled_____' ? '其他收藏夹' : '');
      const pathLabel = prefix && title ? `${prefix} / ${title}` : title || prefix;
      const directBookmarks = (node.children || []).filter((c) => Boolean(c.url));
      const isRootFolder =
        node.id === '1' ||
        node.id === '2' ||
        node.id === 'toolbar_____' ||
        node.id === 'menu________' ||
        node.id === 'unfiled_____';
      if (title && (directBookmarks.length > 0 || isRootFolder)) {
        out.push({
          id: node.id,
          title: pathLabel || '书签',
          rawTitle: title,
          bookmarks: directBookmarks,
        });
      }
      if (node.children?.length) {
        this.flattenFolders(node.children, pathLabel, out);
      }
    }
    return out;
  }

  async addBookmarkToDesktop(bm) {
    await this.updateSettings((draft) => {
      const idx = draft.shortcuts.length;
      const pos = this.shortcutsCtrl.computeGridSlotCoord(idx, idx + 1);
      draft.shortcuts.push({
        id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: bm.title || bm.url,
        url: bm.url,
        icon: '',
        fit: 'contain',
        scale: 1,
        absPos: true,
        x: pos.x,
        y: pos.y,
      });
    });
    this.shortcutsCtrl.render();
  }

  async importFolderAsPanel(folder) {
    if (!folder.bookmarks?.length) return;
    const cols = Math.min(4, Math.max(2, folder.bookmarks.length));
    const items = folder.bookmarks.slice(0, 24).map((bm, idx) => ({
      id: `sc-${Date.now()}-${idx}`,
      name: bm.title || bm.url,
      url: bm.url,
      icon: '',
      fit: 'contain',
      scale: 1,
      gridCol: idx % cols,
      gridRow: Math.floor(idx / cols),
    }));

    const panel = {
      id: `panel-${Date.now()}`,
      name: folder.rawTitle || '书签组',
      x: -220,
      y: 60,
      layout: 'grid',
      columns: cols,
      customWidth: 0,
      customHeight: 0,
      glassBlur: 18,
      glassAlpha: 0.48,
      borderOpacity: 0.16,
      radius: 18,
      tint: '#141622',
      showHeader: true,
      items,
    };

    await this.updateSettings((draft) => {
      if (!Array.isArray(draft.panels)) draft.panels = [];
      draft.panels.push(panel);
    });
    this.panelsCtrl.render();
  }

  async renderInto(container, rerender) {
    container.innerHTML = '';

    if (!this.hasApi()) {
      const card = document.createElement('div');
      card.className = 'panel-card';
      card.innerHTML = `
        <div class="panel-card-title"><span>浏览器书签管理</span></div>
        <p class="panel-desc">未检测到书签访问权限，请在浏览器扩展管理页重新启用或刷新扩展。</p>
      `;
      container.appendChild(card);
      return;
    }

    const tree = await chrome.bookmarks.getTree();
    const folders = this.flattenFolders(tree);

    // On first load, if there are many bookmarks across multiple folders, start collapsed so lower folders are instantly reachable
    if (!this.initializedCollapse) {
      this.initializedCollapse = true;
      const totalBm = folders.reduce((sum, f) => sum + f.bookmarks.length, 0);
      if (folders.length > 1 && totalBm > 12) {
        for (const f of folders) this.collapsedIds.add(f.id);
      }
    }

    // Top search, expand/collapse all & create toolbar
    const topCard = document.createElement('div');
    topCard.className = 'panel-card';

    const bar = document.createElement('div');
    bar.className = 'bm-toolbar';
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.placeholder = '搜索书签标题或网址...';
    searchInput.value = this.searchQuery;
    searchInput.addEventListener('input', () => {
      this.searchQuery = searchInput.value.trim();
      renderList();
    });

    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = 'btn-ghost';
    const syncToggleAllLabel = () => {
      const allCollapsed = folders.length > 0 && folders.every((f) => this.collapsedIds.has(f.id));
      toggleAllBtn.textContent = allCollapsed ? '展开全部' : '收起全部';
    };
    syncToggleAllLabel();
    toggleAllBtn.addEventListener('click', () => {
      const allCollapsed = folders.every((f) => this.collapsedIds.has(f.id));
      if (allCollapsed) {
        this.collapsedIds.clear();
      } else {
        for (const f of folders) this.collapsedIds.add(f.id);
      }
      syncToggleAllLabel();
      renderList();
    });

    const addToggleBtn = document.createElement('button');
    addToggleBtn.type = 'button';
    addToggleBtn.className = 'btn-primary';
    addToggleBtn.textContent = this.showAddForm ? '收起' : '＋ 新建';
    addToggleBtn.addEventListener('click', () => {
      this.showAddForm = !this.showAddForm;
      rerender();
    });

    bar.append(searchInput, toggleAllBtn, addToggleBtn);
    topCard.appendChild(bar);

    if (this.showAddForm) {
      const formWrap = document.createElement('div');
      formWrap.style.display = 'flex';
      formWrap.style.flexDirection = 'column';
      formWrap.style.gap = '8px';

      const titleIn = document.createElement('input');
      titleIn.type = 'text';
      titleIn.placeholder = '书签标题（如：Bilibili）';
      titleIn.style.cssText = 'padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:rgba(17,17,27,0.56);color:#cdd6f4;font-size:12px;';

      const urlIn = document.createElement('input');
      urlIn.type = 'url';
      urlIn.placeholder = '网址（留空则新建文件夹）';
      urlIn.style.cssText = titleIn.style.cssText;

      const folderSel = document.createElement('select');
      folderSel.style.cssText = titleIn.style.cssText;
      for (const f of folders) {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.title;
        folderSel.appendChild(opt);
      }

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.className = 'btn-primary';
      submitBtn.textContent = '保存到浏览器书签';
      submitBtn.addEventListener('click', async () => {
        const title = titleIn.value.trim();
        let url = urlIn.value.trim();
        if (!title) return;
        if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
        await chrome.bookmarks.create({
          ...(folderSel.value ? { parentId: folderSel.value } : {}),
          title,
          ...(url ? { url } : {}),
        });
        this.showAddForm = false;
        rerender();
      });

      formWrap.append(titleIn, urlIn, folderSel, submitBtn);
      topCard.appendChild(formWrap);
    }

    container.appendChild(topCard);

    const listWrap = document.createElement('div');
    listWrap.style.display = 'flex';
    listWrap.style.flexDirection = 'column';
    listWrap.style.gap = '10px';
    container.appendChild(listWrap);

    const renderList = () => {
      listWrap.innerHTML = '';
      const q = this.searchQuery.toLowerCase();

      for (const folder of folders) {
        const matched = folder.bookmarks.filter(
          (bm) =>
            !q ||
            (bm.title || '').toLowerCase().includes(q) ||
            (bm.url || '').toLowerCase().includes(q)
        );
        if (q && matched.length === 0) continue;

        const isCollapsed = !q && this.collapsedIds.has(folder.id);

        const box = document.createElement('div');
        box.className = 'bm-folder';

        const head = document.createElement('div');
        head.className = 'bm-folder-head bm-folder-toggle';
        const titleSpan = document.createElement('span');
        titleSpan.textContent = `${isCollapsed ? '▸' : '▾'} 📁 ${folder.title} (${matched.length})`;
        titleSpan.style.cursor = 'pointer';
        titleSpan.addEventListener('click', () => {
          if (this.collapsedIds.has(folder.id)) this.collapsedIds.delete(folder.id);
          else this.collapsedIds.add(folder.id);
          syncToggleAllLabel();
          renderList();
        });

        const actions = document.createElement('div');
        actions.className = 'bm-folder-actions';

        if (matched.length > 0) {
          const toPanelBtn = document.createElement('button');
          toPanelBtn.type = 'button';
          toPanelBtn.className = 'bm-mini-btn';
          toPanelBtn.textContent = '▣ 生成 Panel';
          toPanelBtn.title = '将该文件夹内书签一键生成桌面 Panel';
          toPanelBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await this.importFolderAsPanel({ ...folder, bookmarks: matched });
            toPanelBtn.textContent = '✓ 已生成';
            setTimeout(() => {
              toPanelBtn.textContent = '▣ 生成 Panel';
            }, 1200);
          });
          actions.appendChild(toPanelBtn);
        }

        head.append(titleSpan, actions);
        box.appendChild(head);

        if (isCollapsed) {
          listWrap.appendChild(box);
          continue;
        }

        for (const bm of matched) {
          const row = document.createElement('div');
          row.className = 'bm-item';

          const a = document.createElement('a');
          a.className = 'bm-link';
          a.href = bm.url;
          a.title = `${bm.url}\n左键后台新标签页打开`;
          a.addEventListener('click', (e) => {
            if (e.button !== 0 || e.shiftKey || e.altKey) return;
            e.preventDefault();
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
              chrome.tabs.create({ url: bm.url, active: false }).catch(() => {
                window.open(bm.url, '_blank', 'noopener,noreferrer');
              });
            } else {
              window.open(bm.url, '_blank', 'noopener,noreferrer');
            }
          });
          const img = document.createElement('img');
          const favList = faviconCandidatesFor(bm.url);
          let favIdx = 0;
          img.loading = 'lazy';
          img.addEventListener('error', () => {
            favIdx += 1;
            if (favIdx < favList.length) img.src = favList[favIdx];
          });
          if (favList.length) img.src = favList[0];
          const label = document.createElement('span');
          label.textContent = bm.title || bm.url;
          a.append(img, label);

          const itemActions = document.createElement('div');
          itemActions.className = 'bm-folder-actions';

          const toDeskBtn = document.createElement('button');
          toDeskBtn.type = 'button';
          toDeskBtn.className = 'bm-mini-btn';
          toDeskBtn.textContent = '＋桌面';
          toDeskBtn.title = '添加到桌面图标';
          toDeskBtn.addEventListener('click', async () => {
            await this.addBookmarkToDesktop(bm);
            toDeskBtn.textContent = '✓';
            setTimeout(() => {
              toDeskBtn.textContent = '＋桌面';
            }, 1000);
          });

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'bm-mini-btn';
          editBtn.textContent = '✎';
          editBtn.title = '重命名书签';
          editBtn.addEventListener('click', async () => {
            const nextTitle = window.prompt('修改书签名称：', bm.title || '');
            if (nextTitle === null || !nextTitle.trim()) return;
            await chrome.bookmarks.update(bm.id, { title: nextTitle.trim() });
            rerender();
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'bm-mini-btn danger';
          delBtn.textContent = '✕';
          delBtn.title = '删除此书签';
          delBtn.addEventListener('click', async () => {
            await chrome.bookmarks.remove(bm.id);
            rerender();
          });

          itemActions.append(toDeskBtn, editBtn, delBtn);
          row.append(a, itemActions);
          box.appendChild(row);
        }

        listWrap.appendChild(box);
      }
    };

    renderList();
  }
}
