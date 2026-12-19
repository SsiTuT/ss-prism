import { DEFAULT_SETTINGS, AI_SEARCH_ENGINES, buildAiSystemPrompt, mergeWithDefaults } from '../utils/storage.js';
import { LAYOUT_PRESETS } from './layout.js';
import { testAiConnection } from '../services/ai.js';
import { searchDeepSeek } from '../services/websearch.js';
import { checkForUpdates, getCurrentVersion } from '../services/updater.js';

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function makeCardTitle(text, rightNode = null) {
  const title = makeEl('div', 'panel-card-title');
  title.appendChild(makeEl('span', '', text));
  if (rightNode) title.appendChild(rightNode);
  return title;
}

function makeSliderRowEl(label, min, max, step, value, formatted) {
  const row = makeEl('div', 'slider-row');
  row.appendChild(makeEl('span', '', label));
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  const valEl = makeEl('span', 'val', formatted);
  row.append(input, valEl);
  return { row, input, valEl };
}

function makeToggleRowEl(label, checked) {
  const row = makeEl('label', 'toggle-row');
  row.appendChild(makeEl('span', '', label));
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  row.appendChild(input);
  return { row, input };
}

const AI_PRESETS = [
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', price: 0.6 },
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', price: 0.28 },
  { name: 'SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-72B-Instruct', price: 0.5 },
  { name: 'OpenRouter 联网', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash:online', price: 0.6 },
  { name: 'Gemini 兼容', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', price: 0.35 },
  { name: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', price: 0 },
];

export class SettingsDrawer {
  constructor({
    getSettings,
    updateSettings,
    wallpaperEngine,
    layoutCtrl,
    panelsCtrl,
    bookmarksCtrl,
    widgetsCtrl,
    onPreviewIntro,
    onAppearanceChanged,
    onStatusbarChanged,
    onAiChanged,
    onShortcutsChanged,
  }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.wallpaperEngine = wallpaperEngine;
    this.layoutCtrl = layoutCtrl;
    this.panelsCtrl = panelsCtrl;
    this.bookmarksCtrl = bookmarksCtrl;
    this.widgetsCtrl = widgetsCtrl;
    this.onPreviewIntro = onPreviewIntro;
    this.onAppearanceChanged = onAppearanceChanged;
    this.onStatusbarChanged = onStatusbarChanged;
    this.onAiChanged = onAiChanged;
    this.onShortcutsChanged = onShortcutsChanged;

    this.backdrop = document.getElementById('drawer-backdrop');
    this.drawer = document.getElementById('settings-drawer');
    this.closeBtn = document.getElementById('drawer-close');
    this.contentEl = document.getElementById('drawer-content');
    this.tabBtns = Array.from(document.querySelectorAll('.drawer-tab'));
    this.activeTab = 'wallpapers';
    this.wpFilter = 'all';
    this.wpSearch = '';
  }

  init() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', () => this.close());
    for (const btn of this.tabBtns) {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this.syncTabs();
        this.render();
      });
    }
    this.wallpaperEngine.onChange(() => {
      if (!this.drawer.classList.contains('hidden') && this.activeTab === 'wallpapers') {
        this.render();
      }
    });
  }

  open(tab = 'wallpapers') {
    this.activeTab = tab;
    this.syncTabs();
    this.backdrop.classList.remove('hidden');
    this.drawer.classList.remove('hidden');
    this.render();
  }

  close() {
    this.backdrop.classList.add('hidden');
    this.drawer.classList.add('hidden');
  }

  isOpen() {
    return !this.drawer.classList.contains('hidden');
  }

  syncTabs() {
    for (const btn of this.tabBtns) {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    }
  }

  render() {
    this.contentEl.innerHTML = '';
    if (this.activeTab === 'wallpapers') this.renderWallpapersTab();
    else if (this.activeTab === 'bookmarks') this.bookmarksCtrl.renderInto(this.contentEl, () => this.render());
    else if (this.activeTab === 'appearance') this.renderAppearanceTab();
    else if (this.activeTab === 'ai') this.renderAiTab();
    else if (this.activeTab === 'shortcuts') this.renderShortcutsAndBarTab();
  }

  renderWallpapersTab() {
    const settings = this.getSettings();
    const snap = this.wallpaperEngine.getSnapshot();

    // Card 1: Wallpaper Engine Local Helper
    const helperCard = makeEl('div', 'panel-card');
    const helperBadge = makeEl('span', '', snap.helperOnline ? '● 已连接' : '○ 未连接');
    helperBadge.style.cssText = `color:${snap.helperOnline ? 'var(--ctp-green)' : 'var(--ctp-yellow)'};font-family:var(--font-mono);font-size:11px;`;
    helperCard.appendChild(makeCardTitle('Wallpaper Engine 本地服务', helperBadge));
    helperCard.appendChild(
      makeEl(
        'p',
        'panel-desc',
        snap.helperOnline
          ? `已自动扫描 ${snap.helperDirs.length} 个目录，发现 ${snap.helperItems.length} 个壁纸项目。`
          : '启动本地配套服务即可自动读取 Steam Wallpaper Engine 动态壁纸库，支持 Windows / Linux 一键开机自启。'
      )
    );
    const helperRow = document.createElement('div');
    helperRow.className = 'btn-row';
    const reconnectBtn = document.createElement('button');
    reconnectBtn.type = 'button';
    reconnectBtn.className = 'btn-primary';
    reconnectBtn.textContent = '刷新 / 重连服务';
    reconnectBtn.addEventListener('click', () => this.wallpaperEngine.refreshHelper());
    helperRow.appendChild(reconnectBtn);
    if (!snap.helperOnline) {
      const dlHelperBtn = document.createElement('button');
      dlHelperBtn.type = 'button';
      dlHelperBtn.className = 'btn-ghost';
      dlHelperBtn.textContent = '📥 下载本地配套工具';
      dlHelperBtn.addEventListener('click', () => {
        window.open('https://github.com/SsiTuT/ss-prism/releases', '_blank', 'noopener,noreferrer');
      });
      helperRow.appendChild(dlHelperBtn);
    }
    helperCard.appendChild(helperRow);

    // Card 2: Local Media & Folder Import
    const localCard = document.createElement('div');
    localCard.className = 'panel-card';
    localCard.innerHTML = `
      <div class="panel-card-title">
        <span>本地壁纸与文件夹导入</span>
      </div>
      <p class="panel-desc">直接导入本地 MP4 / WebM 视频与高清图片，或授权本地壁纸文件夹即刻播放。</p>
    `;
    const localBtns = document.createElement('div');
    localBtns.className = 'btn-row';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.multiple = true;
    fileInput.accept = 'video/*,image/*';
    fileInput.className = 'hidden';
    fileInput.addEventListener('change', async () => {
      if (fileInput.files?.length) {
        await this.wallpaperEngine.importLocalFiles(fileInput.files);
      }
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'btn-primary';
    importBtn.textContent = '导入本地视频 / 图片';
    importBtn.addEventListener('click', () => fileInput.click());

    const dirFallbackInput = document.createElement('input');
    dirFallbackInput.type = 'file';
    dirFallbackInput.multiple = true;
    dirFallbackInput.setAttribute('webkitdirectory', '');
    dirFallbackInput.className = 'hidden';
    dirFallbackInput.addEventListener('change', async () => {
      if (dirFallbackInput.files?.length) {
        await this.wallpaperEngine.importLocalFiles(dirFallbackInput.files);
      }
      dirFallbackInput.value = '';
    });

    const pickDirBtn = document.createElement('button');
    pickDirBtn.type = 'button';
    pickDirBtn.className = 'btn-ghost';
    pickDirBtn.textContent = snap.folderNeedsPermission
      ? '重新授权文件夹'
      : snap.folderLinked
      ? '更换壁纸文件夹'
      : '选择壁纸文件夹';
    pickDirBtn.addEventListener('click', async () => {
      if (!('showDirectoryPicker' in window)) {
        dirFallbackInput.click();
        return;
      }
      try {
        if (snap.folderNeedsPermission) await this.wallpaperEngine.refreshFolderItems(true);
        else await this.wallpaperEngine.pickLocalDirectory();
      } catch {
        // User cancelled picker
      }
    });

    localBtns.append(fileInput, dirFallbackInput, importBtn, pickDirBtn);
    if (snap.folderLinked) {
      const unlinkBtn = document.createElement('button');
      unlinkBtn.type = 'button';
      unlinkBtn.className = 'btn-danger';
      unlinkBtn.textContent = '取消文件夹绑定';
      unlinkBtn.addEventListener('click', () => this.wallpaperEngine.unlinkFolder());
      localBtns.appendChild(unlinkBtn);
    }
    localCard.appendChild(localBtns);

    // Card 3: Playback Controls
    const playCard = document.createElement('div');
    playCard.className = 'panel-card';
    playCard.innerHTML = `<div class="panel-card-title"><span>播放控制</span></div>`;
    const { row: volRow, input: volInput, valEl: volVal } = makeSliderRowEl(
      '视频音量',
      0,
      1,
      0.05,
      settings.volume,
      `${Math.round(settings.volume * 100)}%`
    );
    volInput.addEventListener('input', async () => {
      const v = Number(volInput.value);
      volVal.textContent = `${Math.round(v * 100)}%`;
      this.wallpaperEngine.setVolume(v);
      await this.updateSettings((d) => {
        d.volume = v;
      });
    });

    const rotField = document.createElement('label');
    rotField.className = 'field';
    rotField.innerHTML = `
      <span>自动轮播间隔</span>
      <select>
        <option value="0">关闭自动轮播</option>
        <option value="1">每 1 分钟切换</option>
        <option value="5">每 5 分钟切换</option>
        <option value="15">每 15 分钟切换</option>
        <option value="30">每 30 分钟切换</option>
      </select>
    `;
    const rotSelect = rotField.querySelector('select');
    rotSelect.value = String(settings.autoRotateMinutes || 0);
    rotSelect.addEventListener('change', async () => {
      await this.updateSettings((d) => {
        d.autoRotateMinutes = Number(rotSelect.value);
      });
      this.wallpaperEngine.configureAutoRotate();
    });
    const randomField = document.createElement('label');
    randomField.className = 'field';
    randomField.innerHTML = `
      <span>随机壁纸模式</span>
      <select>
        <option value="off">关闭</option>
        <option value="all">全部随机</option>
        <option value="favorites">仅随机收藏</option>
      </select>
    `;
    const randomSel = randomField.querySelector('select');
    randomSel.value = settings.randomMode || 'off';
    randomSel.addEventListener('change', async () => {
      await this.updateSettings((d) => {
        d.randomMode = randomSel.value;
      });
    });

    const { row: randomNewTabRow } = makeToggleRowEl('每次新建标签页自动随机换一张', settings.randomOnNewTab);
    randomNewTabRow.querySelector('input').addEventListener('change', async (e) => {
      await this.updateSettings((d) => {
        d.randomOnNewTab = e.target.checked;
        if (e.target.checked && d.randomMode === 'off') {
          d.randomMode = 'all';
          randomSel.value = 'all';
        }
      });
    });

    const randomNowBtn = document.createElement('button');
    randomNowBtn.type = 'button';
    randomNowBtn.className = 'btn-ghost';
    randomNowBtn.textContent = '🎲 立即随机换一张';
    randomNowBtn.addEventListener('click', () => this.wallpaperEngine.playRandom());

    const { row: webInterRow } = makeToggleRowEl('网页壁纸鼠标 / 点击互动', settings.webInteractive);
    webInterRow.querySelector('input').addEventListener('change', async (e) => {
      await this.updateSettings((d) => {
        d.webInteractive = e.target.checked;
      });
      this.onAppearanceChanged();
    });

    // Wallpaper Fit & Position Controls
    const app = settings.appearance;
    const fitField = document.createElement('label');
    fitField.className = 'field';
    fitField.innerHTML = `
      <span>壁纸显示方式</span>
      <select>
        <option value="cover">填充裁切</option>
        <option value="contain">适应屏幕</option>
        <option value="fill">拉伸铺满</option>
        <option value="tile">平铺重复</option>
        <option value="none">原始大小居中</option>
      </select>
    `;
    const fitSel = fitField.querySelector('select');
    fitSel.value = app.wallpaperFit || 'cover';
    fitSel.addEventListener('change', async () => {
      await this.updateSettings((d) => {
        d.appearance.wallpaperFit = fitSel.value;
      });
      this.onAppearanceChanged();
    });

    const { row: posXRow, input: posXIn, valEl: posXVal } = makeSliderRowEl(
      '水平位置',
      0,
      100,
      1,
      app.wallpaperPosX ?? 50,
      `${app.wallpaperPosX ?? 50}%`
    );
    posXIn.addEventListener('input', async () => {
      const v = Number(posXIn.value);
      posXVal.textContent = `${v}%`;
      await this.updateSettings((d) => {
        d.appearance.wallpaperPosX = v;
      });
      this.onAppearanceChanged();
    });

    const { row: posYRow, input: posYIn, valEl: posYVal } = makeSliderRowEl(
      '垂直位置',
      0,
      100,
      1,
      app.wallpaperPosY ?? 50,
      `${app.wallpaperPosY ?? 50}%`
    );
    posYIn.addEventListener('input', async () => {
      const v = Number(posYIn.value);
      posYVal.textContent = `${v}%`;
      await this.updateSettings((d) => {
        d.appearance.wallpaperPosY = v;
      });
      this.onAppearanceChanged();
    });

    const resetPosBtn = document.createElement('button');
    resetPosBtn.type = 'button';
    resetPosBtn.className = 'bm-mini-btn';
    resetPosBtn.style.alignSelf = 'flex-end';
    resetPosBtn.textContent = '重置居中';
    resetPosBtn.addEventListener('click', async () => {
      posXIn.value = '50';
      posYIn.value = '50';
      posXVal.textContent = '50%';
      posYVal.textContent = '50%';
      await this.updateSettings((d) => {
        d.appearance.wallpaperPosX = 50;
        d.appearance.wallpaperPosY = 50;
      });
      this.onAppearanceChanged();
    });

    playCard.append(volRow, rotField, randomField, randomNewTabRow, randomNowBtn, webInterRow, fitField, posXRow, posYRow, resetPosBtn);

    // Card 4: Wallpaper Library Grid with Search + Filter Tag Chips + Favorites Pinning
    const favCount = snap.allPlayable.filter((x) => this.wallpaperEngine.isFavorite(x.id)).length;
    const tagCounts = new Map();
    for (const item of snap.allPlayable) {
      for (const t of item.tags || []) {
        if (!t || t === 'Builtin') continue;
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag]) => tag);

    const filterDefs = [
      { id: 'all', label: `全部 (${snap.allPlayable.length})` },
      { id: 'fav', label: `★ 收藏 (${favCount})` },
      { id: 'video', label: '视频' },
      { id: 'web', label: '网页' },
      { id: 'local', label: '本地导入' },
      ...topTags.map((t) => ({ id: `tag:${t}`, label: `#${t}` })),
    ];

    const filtered = snap.allPlayable.filter((item) => {
      if (this.wpSearch) {
        const q = this.wpSearch.toLowerCase();
        const hitTitle = (item.title || '').toLowerCase().includes(q);
        const hitTag = (item.tags || []).some((t) => String(t).toLowerCase().includes(q));
        if (!hitTitle && !hitTag) return false;
      }
      if (this.wpFilter === 'fav') return this.wallpaperEngine.isFavorite(item.id);
      if (this.wpFilter === 'video') return item.type === 'video';
      if (this.wpFilter === 'web') return item.type === 'web';
      if (this.wpFilter === 'local') return item.source === 'local-db' || item.source === 'folder';
      if (this.wpFilter.startsWith('tag:')) {
        const targetTag = this.wpFilter.slice(4);
        return (item.tags || []).includes(targetTag);
      }
      return true;
    });

    const gridCard = makeEl('div', 'panel-card');
    gridCard.appendChild(makeCardTitle(`壁纸库 · 收藏已置顶 (${filtered.length})`));

    const searchField = document.createElement('label');
    searchField.className = 'field';
    searchField.innerHTML = `<input type="text" placeholder="搜索壁纸名称或标签..." />`;
    const searchInput = searchField.querySelector('input');
    searchInput.value = this.wpSearch;
    searchInput.addEventListener('input', () => {
      this.wpSearch = searchInput.value.trim();
      this.render();
      const nextInput = this.contentEl.querySelector('.panel-card input[placeholder*="搜索壁纸"]');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
      }
    });

    const chipRow = document.createElement('div');
    chipRow.className = 'chip-row';
    for (const f of filterDefs) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `filter-chip${this.wpFilter === f.id ? ' active' : ''}`;
      chip.textContent = f.label;
      chip.addEventListener('click', () => {
        this.wpFilter = f.id;
        this.render();
      });
      chipRow.appendChild(chip);
    }

    const grid = document.createElement('div');
    grid.className = 'wp-grid';

    const thumbObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const phEl = entry.target;
          obs.unobserve(phEl);
          const item = phEl._wpItem;
          if (!item) continue;
          this.wallpaperEngine.generateThumbnail(item).then((url) => {
            if (!url || !phEl.isConnected) return;
            const img = document.createElement('img');
            img.className = 'wp-thumb';
            img.src = url;
            phEl.replaceWith(img);
          });
        }
      },
      { root: this.contentEl, rootMargin: '120px' }
    );

    for (const item of filtered) {
      const card = document.createElement('div');
      card.className = `wp-card${snap.currentItem?.id === item.id ? ' active' : ''}`;

      const isFav = this.wallpaperEngine.isFavorite(item.id);
      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `wp-fav-btn${isFav ? ' is-fav' : ''}`;
      favBtn.textContent = isFav ? '★' : '☆';
      favBtn.title = isFav ? '取消收藏' : '收藏并置顶';
      favBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.wallpaperEngine.toggleFavorite(item.id);
      });
      card.appendChild(favBtn);

      if (item.previewUrl) {
        const img = document.createElement('img');
        img.className = 'wp-thumb';
        img.src = item.previewUrl;
        img.loading = 'lazy';
        card.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'wp-thumb-placeholder';
        ph.textContent = item.type === 'aurora' ? '✦ SSPRISM AURORA' : item.type.toUpperCase();
        card.appendChild(ph);
        if (item.source === 'folder' || item.source === 'local-db') {
          ph._wpItem = item;
          thumbObserver.observe(ph);
        }
      }

      const meta = document.createElement('div');
      meta.className = 'wp-meta';
      const title = document.createElement('span');
      title.className = 'wp-title';
      title.textContent = item.title;
      const badge = document.createElement('span');
      badge.className = `wp-badge ${item.type === 'scene' ? 'scene' : ''}`;
      badge.textContent = item.playable ? item.type : 'scene封面';
      meta.append(title, badge);
      card.appendChild(meta);

      card.addEventListener('click', () => {
        if (item.playable || item.previewUrl) {
          this.wallpaperEngine.playItem(item);
        }
      });

      if (item.source === 'local-db') {
        card.addEventListener('contextmenu', async (e) => {
          e.preventDefault();
          await this.wallpaperEngine.removeLocalItem(item.rawId);
        });
        card.title = '左键应用 · 右键删除本地导入';
      }

      grid.appendChild(card);
    }

    gridCard.append(searchField, chipRow, grid);
    this.contentEl.append(helperCard, localCard, playCard, gridCard);
  }

  renderAppearanceTab() {
    const app = this.getSettings().appearance;

    const presetsCard = document.createElement('div');
    presetsCard.className = 'panel-card';
    presetsCard.innerHTML = `<div class="panel-card-title"><span>质感预设</span></div>`;
    const presetRow = document.createElement('div');
    presetRow.className = 'btn-row';
    const presets = [
      { label: '通透玻璃', glassBlur: 18, glassAlpha: 0.42, frostedGrain: 0.22, scrimAlpha: 0.14, vignetteAlpha: 0.36 },
      { label: '深邃磨砂', glassBlur: 26, glassAlpha: 0.62, frostedGrain: 0.68, scrimAlpha: 0.28, vignetteAlpha: 0.54 },
      { label: '清透无雾', glassBlur: 8, glassAlpha: 0.28, frostedGrain: 0, scrimAlpha: 0.08, vignetteAlpha: 0.25 },
    ];
    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-ghost';
      b.textContent = p.label;
      b.addEventListener('click', async () => {
        await this.updateSettings((d) => {
          Object.assign(d.appearance, {
            glassBlur: p.glassBlur,
            glassAlpha: p.glassAlpha,
            frostedGrain: p.frostedGrain,
            scrimAlpha: p.scrimAlpha,
            vignetteAlpha: p.vignetteAlpha,
          });
        });
        this.onAppearanceChanged();
        this.render();
      });
      presetRow.appendChild(b);
    }
    presetsCard.appendChild(presetRow);

    const glassCard = document.createElement('div');
    glassCard.className = 'panel-card';
    glassCard.innerHTML = `<div class="panel-card-title"><span>毛玻璃与壁纸光影</span></div>`;

    const addSlider = (label, key, min, max, step, fmt) => {
      const { row, input, valEl } = makeSliderRowEl(label, min, max, step, app[key], fmt(app[key]));
      input.addEventListener('input', async () => {
        const val = Number(input.value);
        valEl.textContent = fmt(val);
        await this.updateSettings((d) => {
          d.appearance[key] = val;
        });
        this.onAppearanceChanged();
      });
      glassCard.appendChild(row);
    };

    addSlider('毛玻璃模糊', 'glassBlur', 0, 36, 1, (v) => `${v}px`);
    addSlider('玻璃底色浓度', 'glassAlpha', 0.15, 0.85, 0.02, (v) => `${Math.round(v * 100)}%`);
    addSlider('磨砂颗粒质感', 'frostedGrain', 0, 1, 0.04, (v) => `${Math.round(v * 100)}%`);
    addSlider('壁纸压暗遮罩', 'scrimAlpha', 0, 0.65, 0.02, (v) => `${Math.round(v * 100)}%`);
    addSlider('四周暗角', 'vignetteAlpha', 0, 0.8, 0.02, (v) => `${Math.round(v * 100)}%`);

    const iconCard = document.createElement('div');
    iconCard.className = 'panel-card';
    iconCard.innerHTML = `<div class="panel-card-title"><span>图标尺寸与网格</span></div>`;
    const addIconSlider = (label, key, min, max, step, fmt) => {
      const { row, input, valEl } = makeSliderRowEl(label, min, max, step, app[key], fmt(app[key]));
      input.addEventListener('input', async () => {
        const val = Number(input.value);
        valEl.textContent = fmt(val);
        await this.updateSettings((d) => {
          d.appearance[key] = val;
        });
        this.onAppearanceChanged();
      });
      iconCard.appendChild(row);
    };
    addIconSlider('快捷图标大小', 'iconSize', 38, 76, 2, (v) => `${v}px`);
    addIconSlider('图标圆角', 'iconRadius', 8, 28, 1, (v) => `${v}px`);
    addIconSlider('图标间距', 'iconGap', 10, 34, 2, (v) => `${v}px`);
    addIconSlider('每行图标列数', 'gridColumns', 4, 12, 1, (v) => `${v} 列`);
    addIconSlider('Dock 图标大小', 'dockIconSize', 38, 84, 2, (v) => `${v}px`);

    const toggleCard = document.createElement('div');
    toggleCard.className = 'panel-card';
    toggleCard.innerHTML = `<div class="panel-card-title"><span>桌面元素</span></div>`;
    const addToggle = (label, key) => {
      const { row, input } = makeToggleRowEl(label, app[key]);
      input.addEventListener('change', async (e) => {
        await this.updateSettings((d) => {
          d.appearance[key] = e.target.checked;
        });
        this.onAppearanceChanged();
        this.onStatusbarChanged();
      });
      toggleCard.appendChild(row);
    };
    const layout = this.getSettings().layout || {};
    const sb = this.getSettings().statusbar || {};
    const addComponentToggle = (label, checked, onChange) => {
      const { row, input } = makeToggleRowEl(label, checked);
      input.addEventListener('change', async (e) => {
        await onChange(e.target.checked);
      });
      toggleCard.appendChild(row);
    };

    addToggle('随壁纸自动提取主色调光晕', 'dynamicAccent');
    addComponentToggle('显示搜索框', layout.showSearch !== false, async (checked) => {
      await this.updateSettings((d) => {
        d.layout.showSearch = checked;
      });
      this.layoutCtrl.apply();
    });
    addComponentToggle('显示顶部状态栏', sb.enabled !== false, async (checked) => {
      await this.updateSettings((d) => {
        d.statusbar.enabled = checked;
      });
      this.onStatusbarChanged();
    });
    addComponentToggle('显示桌面快捷图标', layout.showShortcuts !== false, async (checked) => {
      await this.updateSettings((d) => {
        d.layout.showShortcuts = checked;
      });
      this.layoutCtrl.apply();
    });
    addComponentToggle('显示桌面自定义 Panel 栏', layout.showPanels !== false, async (checked) => {
      await this.updateSettings((d) => {
        d.layout.showPanels = checked;
      });
      this.layoutCtrl.apply();
    });
    addComponentToggle('显示底部 Dock 栏', layout.showDock !== false, async (checked) => {
      await this.updateSettings((d) => {
        d.layout.showDock = checked;
      });
      this.layoutCtrl.apply();
    });
    addToggle('在搜索框上方显示大号时钟', 'showHeroClock');
    addToggle('隐藏快捷图标下方文字', 'hideShortcutLabels');

    const introCard = document.createElement('div');
    introCard.className = 'panel-card';
    introCard.innerHTML = `<div class="panel-card-title"><span>进入开场动画</span></div>`;
    const introField = document.createElement('label');
    introField.className = 'field';
    introField.innerHTML = `
      <span>新标签页开场风格</span>
      <select>
        <option value="stagger">极客错峰浮现</option>
        <option value="prism">棱镜光幕扫过</option>
        <option value="none">关闭开场动画</option>
      </select>
    `;
    const introSel = introField.querySelector('select');
    introSel.value = app.introStyle || 'stagger';
    introSel.addEventListener('change', async () => {
      await this.updateSettings((d) => {
        d.appearance.introStyle = introSel.value;
      });
    });
    const previewIntroBtn = document.createElement('button');
    previewIntroBtn.type = 'button';
    previewIntroBtn.className = 'btn-primary';
    previewIntroBtn.textContent = '▶ 立即预览开场动画';
    previewIntroBtn.addEventListener('click', () => {
      const style = introSel.value === 'none' ? 'stagger' : introSel.value;
      this.close();
      this.onPreviewIntro?.(style);
    });
    introCard.append(introField, previewIntroBtn);

    this.contentEl.append(presetsCard, introCard, glassCard, iconCard, toggleCard);
  }

  renderAiTab() {
    const settings = this.getSettings();
    const ai = settings.ai;
    const profiles = settings.aiProfiles || [];
    const activeProfileId = settings.activeAiProfileId || '';

    // Card 1: Saved AI Profiles (1-click switch)
    const profilesCard = makeEl('div', 'panel-card');
    profilesCard.appendChild(makeCardTitle(`已保存的模型方案 (${profiles.length})`));
    profilesCard.appendChild(
      makeEl('p', 'panel-desc', '保存多套自定义接口、Key 与模型参数；点击方案一键切换，也可在搜索框下拉菜单秒切。')
    );

    if (!profiles.length) {
      const empty = document.createElement('p');
      empty.className = 'panel-desc';
      empty.textContent = '暂无已保存方案。在下方填好参数后点击「另存为方案」即可收藏。';
      profilesCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '6px';

      for (const prof of profiles) {
        const isActive = prof.id === activeProfileId;
        const row = document.createElement('div');
        row.className = 'bm-item';
        row.style.background = isActive ? 'rgba(var(--accent-r), var(--accent-g), var(--accent-b), 0.18)' : 'rgba(255,255,255,0.04)';
        row.style.border = isActive ? '1px solid rgba(var(--accent-r), var(--accent-g), var(--accent-b), 0.5)' : '1px solid rgba(255,255,255,0.08)';
        row.style.cursor = 'pointer';

        const info = document.createElement('div');
        info.style.flex = '1';
        info.style.minWidth = '0';
        const nameDiv = makeEl('div', '', `${isActive ? '✦ ' : ''}${prof.name}`);
        nameDiv.style.cssText = `font-size:12.5px;font-weight:600;color:${isActive ? '#fff' : 'var(--ctp-text)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
        const metaDiv = makeEl('div', '', `${prof.model} · ${prof.baseUrl}`);
        metaDiv.style.cssText = 'font-family:var(--font-mono);font-size:10.5px;color:var(--ctp-subtext0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        info.append(nameDiv, metaDiv);
        info.addEventListener('click', async () => {
          await this.updateSettings((d) => {
            d.activeAiProfileId = prof.id;
            d.ai = {
              ...d.ai,
              baseUrl: prof.baseUrl || '',
              apiKey: prof.apiKey || '',
              model: prof.model || '',
              searchEngine: prof.searchEngine || 'google',
              systemPrompt: prof.systemPrompt || '',
              pricePerMillion: Number(prof.pricePerMillion || 0),
              extraHeaders: prof.extraHeaders || '',
              extraBody: prof.extraBody || '',
            };
          });
          this.onAiChanged();
          this.render();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'bm-mini-btn danger';
        delBtn.textContent = '删除';
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await this.updateSettings((d) => {
            d.aiProfiles = (d.aiProfiles || []).filter((x) => x.id !== prof.id);
            if (d.activeAiProfileId === prof.id) d.activeAiProfileId = '';
          });
          this.onAiChanged();
          this.render();
        });

        row.append(info, delBtn);
        list.appendChild(row);
      }
      profilesCard.appendChild(list);
    }

    // Card 2: Quick Templates
    const presetCard = document.createElement('div');
    presetCard.className = 'panel-card';
    presetCard.innerHTML = `
      <div class="panel-card-title"><span>常用接口模板</span></div>
      <p class="panel-desc">点选模板可快速填入官方地址，也支持任意第三方中转站或本地 OpenAI 兼容接口。</p>
    `;
    const row = document.createElement('div');
    row.className = 'btn-row';
    for (const p of AI_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-ghost';
      btn.textContent = p.name;
      btn.addEventListener('click', async () => {
        await this.updateSettings((d) => {
          d.ai.baseUrl = p.baseUrl;
          d.ai.model = p.model;
          d.ai.pricePerMillion = p.price;
        });
        this.onAiChanged();
        this.render();
      });
      row.appendChild(btn);
    }
    presetCard.appendChild(row);

    // Card 3: Custom Endpoint Form + Save/Profile/Test Actions
    const formCard = document.createElement('div');
    formCard.className = 'panel-card';
    formCard.innerHTML = `<div class="panel-card-title"><span>自定义接口与参数</span></div>`;

    const activeProf = profiles.find((p) => p.id === activeProfileId);
    const inputs = {};
    const addInput = (label, key, type = 'text', placeholder = '', initialValue = ai[key] ?? '') => {
      const field = makeEl('label', 'field');
      field.appendChild(makeEl('span', '', label));
      const input = document.createElement('input');
      input.type = type;
      input.placeholder = placeholder;
      input.value = initialValue;
      field.appendChild(input);
      inputs[key] = input;
      formCard.appendChild(field);
    };

    addInput('方案名称', 'profileName', 'text', '例如：DeepSeek 联网 / 我的中转', activeProf?.name || '');
    addInput('接口地址 Base URL', 'baseUrl', 'url', 'https://api.openai.com/v1');
    addInput('API Key', 'apiKey', 'password', 'sk-...');
    addInput('模型名称', 'model', 'text', 'gpt-4o-mini');

    // AI Search Engine selector (auto-updates catgirl persona system prompt)
    const engineField = document.createElement('label');
    engineField.className = 'field';
    engineField.innerHTML = `<span>AI 配套搜索引擎</span><select></select>`;
    const engineSel = engineField.querySelector('select');
    for (const [engId, engInfo] of Object.entries(AI_SEARCH_ENGINES)) {
      const opt = document.createElement('option');
      opt.value = engId;
      opt.textContent = engInfo.name;
      engineSel.appendChild(opt);
    }
    engineSel.value = ai.searchEngine || 'google';
    inputs.searchEngine = engineSel;
    formCard.appendChild(engineField);

    // Multi-line System Prompt textarea
    const promptField = document.createElement('label');
    promptField.className = 'field';
    const promptHead = document.createElement('div');
    promptHead.style.cssText = 'display:flex;align-items:center;justify-content:space-between;';
    promptHead.innerHTML = `<span>系统提示词 / 人格设定</span>`;
    const resetPromptBtn = document.createElement('button');
    resetPromptBtn.type = 'button';
    resetPromptBtn.className = 'bm-mini-btn';
    resetPromptBtn.textContent = '重置猫娘提示词';
    promptHead.appendChild(resetPromptBtn);

    const promptArea = document.createElement('textarea');
    promptArea.rows = 4;
    promptArea.style.cssText = 'width:100%;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(17,17,27,0.56);color:var(--ctp-text);font-size:12px;line-height:1.5;resize:vertical;outline:none;font-family:var(--font-sans);';
    promptArea.value = ai.systemPrompt || buildAiSystemPrompt(engineSel.value);
    inputs.systemPrompt = promptArea;
    promptField.append(promptHead, promptArea);
    formCard.appendChild(promptField);

    engineSel.addEventListener('change', () => {
      promptArea.value = buildAiSystemPrompt(engineSel.value);
    });
    resetPromptBtn.addEventListener('click', () => {
      promptArea.value = buildAiSystemPrompt(engineSel.value);
    });

    addInput('自定义请求头 JSON', 'extraHeaders', 'text', '{"X-Title":"SsPrism"}');
    addInput('自定义扩展参数 JSON', 'extraBody', 'text', '{"enable_search":true}');
    addInput('估算单价 ($ / 1M Tokens)', 'pricePerMillion', 'number', '0.6');

    const readCurrentForm = () => ({
      baseUrl: inputs.baseUrl.value.trim(),
      apiKey: inputs.apiKey.value.trim(),
      model: inputs.model.value.trim(),
      searchEngine: inputs.searchEngine.value,
      systemPrompt: inputs.systemPrompt.value.trim(),
      extraHeaders: inputs.extraHeaders.value.trim(),
      extraBody: inputs.extraBody.value.trim(),
      pricePerMillion: Number(inputs.pricePerMillion.value || 0),
    });

    const statusLine = document.createElement('p');
    statusLine.className = 'panel-desc';
    statusLine.style.fontFamily = 'var(--font-mono)';

    const actionRow = document.createElement('div');
    actionRow.className = 'btn-row';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary';
    saveBtn.textContent = '💾 保存当前设置';
    saveBtn.addEventListener('click', async () => {
      const vals = readCurrentForm();
      const pname = inputs.profileName.value.trim();
      await this.updateSettings((d) => {
        d.ai = { ...d.ai, ...vals };
        if (d.activeAiProfileId) {
          const target = (d.aiProfiles || []).find((x) => x.id === d.activeAiProfileId);
          if (target) {
            Object.assign(target, vals, pname ? { name: pname } : {});
          }
        }
      });
      this.onAiChanged();
      statusLine.style.color = 'var(--ctp-green)';
      statusLine.textContent = '✓ 已保存当前 AI 接口配置';
    });

    const saveAsBtn = document.createElement('button');
    saveAsBtn.type = 'button';
    saveAsBtn.className = 'btn-ghost';
    saveAsBtn.textContent = '＋ 另存为新方案';
    saveAsBtn.addEventListener('click', async () => {
      const vals = readCurrentForm();
      const pname = inputs.profileName.value.trim() || `${vals.model || 'AI'} 方案`;
      const newProf = { id: `aip-${Date.now()}`, name: pname, ...vals };
      await this.updateSettings((d) => {
        if (!Array.isArray(d.aiProfiles)) d.aiProfiles = [];
        d.aiProfiles.push(newProf);
        d.activeAiProfileId = newProf.id;
        d.ai = { ...d.ai, ...vals };
      });
      this.onAiChanged();
      this.render();
    });

    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'btn-ghost';
    testBtn.textContent = '⚡ 测试连接';
    testBtn.addEventListener('click', async () => {
      const vals = readCurrentForm();
      statusLine.style.color = 'var(--ctp-sky)';
      statusLine.textContent = '正在测试接口连通性...';
      try {
        const res = await testAiConnection(vals);
        statusLine.style.color = 'var(--ctp-green)';
        statusLine.textContent = `✓ 接口连通正常 (${res.ms} ms)`;
      } catch (err) {
        statusLine.style.color = 'var(--ctp-red)';
        statusLine.textContent = `✕ 连接失败：${err.message}`;
      }
    });

    actionRow.append(saveBtn, saveAsBtn, testBtn);
    formCard.append(actionRow, statusLine);

    // Card 3.5: Web Search Provider (Built-in vs DeepSeek Search & Fetch API)
    const webProviderCard = document.createElement('div');
    webProviderCard.className = 'panel-card';
    webProviderCard.innerHTML = `
      <div class="panel-card-title">
        <span>🌐 联网搜索与网页抓取引擎 <span class="beta-tag">BETA</span></span>
      </div>
      <p class="panel-desc">支持内置抓取，或接入 DeepSeek Search & Fetch API。</p>
      <p class="panel-desc" style="color:var(--ctp-yellow);">⚠️ Beta 说明：该功能仍在持续完善中，抓取效果受目标网站访问策略影响。</p>
    `;

    const provField = document.createElement('label');
    provField.className = 'field';
    provField.innerHTML = `
      <span>搜索提供方</span>
      <select>
        <option value="builtin">内置抓取</option>
        <option value="deepseek">DeepSeek Search & Fetch API</option>
      </select>
    `;
    const provSel = provField.querySelector('select');
    provSel.value = ai.webSearchProvider || 'builtin';
    provSel.addEventListener('change', async () => {
      await this.updateSettings((d) => {
        d.ai.webSearchProvider = provSel.value;
      });
      this.render();
    });
    webProviderCard.appendChild(provField);

    if (provSel.value === 'deepseek') {
      const dsBaseField = document.createElement('label');
      dsBaseField.className = 'field';
      dsBaseField.innerHTML = `<span>DeepSeek Search Base URL</span><input type="url" placeholder="https://api.deepseek.com" />`;
      const dsBaseIn = dsBaseField.querySelector('input');
      dsBaseIn.value = ai.deepseekSearchBaseUrl || 'https://api.deepseek.com';
      dsBaseIn.addEventListener('change', async () => {
        await this.updateSettings((d) => {
          d.ai.deepseekSearchBaseUrl = dsBaseIn.value.trim() || 'https://api.deepseek.com';
        });
      });

      const dsKeyField = document.createElement('label');
      dsKeyField.className = 'field';
      dsKeyField.innerHTML = `<span>DeepSeek API Key</span><input type="password" placeholder="sk-..." />`;
      const dsKeyIn = dsKeyField.querySelector('input');
      dsKeyIn.value = ai.deepseekSearchApiKey || '';
      dsKeyIn.addEventListener('change', async () => {
        await this.updateSettings((d) => {
          d.ai.deepseekSearchApiKey = dsKeyIn.value.trim();
        });
      });

      const curCount = Number(ai.deepseekSearchCount || 5);
      const { row: dsCountRow, input: dsCountIn, valEl: dsCountVal } = makeSliderRowEl(
        '每次搜索返回条数',
        3,
        10,
        1,
        curCount,
        `${curCount} 条`
      );
      dsCountIn.addEventListener('input', async () => {
        const v = Number(dsCountIn.value);
        dsCountVal.textContent = `${v} 条`;
        await this.updateSettings((d) => {
          d.ai.deepseekSearchCount = v;
        });
      });

      const dsTestStatus = document.createElement('p');
      dsTestStatus.className = 'panel-desc';
      dsTestStatus.style.fontFamily = 'var(--font-mono)';

      const dsTestBtn = document.createElement('button');
      dsTestBtn.type = 'button';
      dsTestBtn.className = 'btn-ghost';
      dsTestBtn.textContent = '⚡ 测试 DeepSeek Search 接口';
      dsTestBtn.addEventListener('click', async () => {
        dsTestStatus.style.color = 'var(--ctp-sky)';
        dsTestStatus.textContent = '正在测试 /v1/tools/search ...';
        try {
          const res = await searchDeepSeek('DeepSeek', 'DeepSeek', {
            ...this.getSettings().ai,
            deepseekSearchBaseUrl: dsBaseIn.value.trim() || 'https://api.deepseek.com',
            deepseekSearchApiKey: dsKeyIn.value.trim(),
            deepseekSearchCount: Number(dsCountIn.value || 5),
          });
          dsTestStatus.style.color = 'var(--ctp-green)';
          dsTestStatus.textContent = `✓ 接口连通正常，返回 ${res.length} 条结果`;
        } catch (err) {
          dsTestStatus.style.color = 'var(--ctp-red)';
          dsTestStatus.textContent = `✕ 测试失败：${err.message}`;
        }
      });

      webProviderCard.append(dsBaseField, dsKeyField, dsCountRow, dsTestBtn, dsTestStatus);
    }

    // Card 4: AI Answer Card Visual Customization (High-Contrast Readability)
    const aiCardCfg = settings.aiCard || DEFAULT_SETTINGS.aiCard;
    const cardStylePanel = document.createElement('div');
    cardStylePanel.className = 'panel-card';
    cardStylePanel.innerHTML = `
      <div class="panel-card-title"><span>AI 回答框配色与高对比度外观</span></div>
      <p class="panel-desc">在高亮/高对比度壁纸下可提高底色浓度或自定义文字与推荐链接颜色。</p>
    `;

    const addColorRow = (label, key) => {
      const r = makeEl('div', 'slider-row');
      r.appendChild(makeEl('span', '', label));
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = aiCardCfg[key];
      inp.addEventListener('input', async (e) => {
        await this.updateSettings((d) => {
          d.aiCard[key] = e.target.value;
        });
        this.onAppearanceChanged();
      });
      r.appendChild(inp);
      cardStylePanel.appendChild(r);
    };
    addColorRow('AI 回答文字颜色', 'textColor');
    addColorRow('推荐链接颜色', 'linkColor');
    addColorRow('回答框底色', 'bgColor');

    const addCardSlider = (label, key, min, max, step, fmt) => {
      const { row: r, input: inp, valEl } = makeSliderRowEl(
        label,
        min,
        max,
        step,
        aiCardCfg[key],
        fmt(aiCardCfg[key])
      );
      inp.addEventListener('input', async () => {
        const val = Number(inp.value);
        valEl.textContent = fmt(val);
        await this.updateSettings((d) => {
          d.aiCard[key] = val;
        });
        this.onAppearanceChanged();
      });
      cardStylePanel.appendChild(r);
    };
    addCardSlider('回答框底色浓度', 'bgAlpha', 0.25, 0.96, 0.02, (v) => `${Math.round(v * 100)}%`);
    addCardSlider('回答框毛玻璃模糊', 'blur', 0, 40, 1, (v) => `${v}px`);
    addCardSlider('回答框圆角', 'radius', 8, 30, 1, (v) => `${v}px`);
    addCardSlider('回答框最大高度', 'maxHeightVh', 30, 80, 2, (v) => `${v}vh`);

    this.contentEl.append(profilesCard, presetCard, formCard, webProviderCard, cardStylePanel);
  }

  renderShortcutsAndBarTab() {
    const sb = this.getSettings().statusbar;

    const sbCard = document.createElement('div');
    sbCard.className = 'panel-card';
    sbCard.innerHTML = `<div class="panel-card-title"><span>Catppuccin 状态栏分段</span></div>`;

    const addToggle = (label, key) => {
      const { row, input } = makeToggleRowEl(label, sb[key]);
      input.addEventListener('change', async (e) => {
        await this.updateSettings((d) => {
          d.statusbar[key] = e.target.checked;
        });
        this.onStatusbarChanged();
      });
      sbCard.appendChild(row);
    };

    addToggle('显示顶部极客状态栏', 'enabled');
    addToggle('显示 AI 模型、tok/s 与费用分段', 'showAi');
    addToggle('显示本地壁纸服务连接状态', 'showService');
    addToggle('显示今日 / 本周时间进度条', 'showProgress');
    addToggle('显示实时天气温度', 'showWeather');

    const cityField = makeEl('label', 'field');
    cityField.appendChild(makeEl('span', '', '天气城市'));
    const cityIn = document.createElement('input');
    cityIn.type = 'text';
    cityIn.placeholder = 'auto / Beijing / Tokyo';
    cityIn.value = sb.weatherCity || 'auto';
    cityField.appendChild(cityIn);
    cityIn.addEventListener('change', async (e) => {
      await this.updateSettings((d) => {
        d.statusbar.weatherCity = e.target.value.trim() || 'auto';
      });
      localStorage.removeItem('prism_weather_cache_v1');
      this.onStatusbarChanged(true);
    });
    sbCard.appendChild(cityField);

    // Layout & Drag Mode Card
    const layout = this.getSettings().layout;
    const layoutCard = document.createElement('div');
    layoutCard.className = 'panel-card';
    layoutCard.innerHTML = `
      <div class="panel-card-title"><span>自定义布局与自由拖动</span></div>
      <p class="panel-desc">快捷图标与 Dock 支持直接拖拽排序和跨区移动；开启自由拖动后可任意调整各模块位置。</p>
    `;

    const presetBtns = document.createElement('div');
    presetBtns.className = 'btn-row';
    for (const [key, preset] of Object.entries(LAYOUT_PRESETS)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn-ghost${layout.preset === key ? ' active' : ''}`;
      b.textContent = preset.label;
      b.addEventListener('click', async () => {
        await this.layoutCtrl.applyPreset(key);
        this.render();
      });
      presetBtns.appendChild(b);
    }

    const dragRow = document.createElement('div');
    dragRow.className = 'btn-row';
    const enterDragBtn = document.createElement('button');
    enterDragBtn.type = 'button';
    enterDragBtn.className = 'btn-primary';
    enterDragBtn.textContent = '✥ 进入自由拖拽布局';
    enterDragBtn.addEventListener('click', () => {
      this.close();
      this.layoutCtrl.toggleEditMode(true);
    });
    const resetPosBtn = document.createElement('button');
    resetPosBtn.type = 'button';
    resetPosBtn.className = 'btn-ghost';
    resetPosBtn.textContent = '重置模块位置';
    resetPosBtn.addEventListener('click', () => this.layoutCtrl.applyPreset('centered'));
    dragRow.append(enterDragBtn, resetPosBtn);
    layoutCard.append(presetBtns, dragRow);

    const addLayoutToggle = (label, key) => {
      const { row, input } = makeToggleRowEl(label, layout[key] !== false);
      input.addEventListener('change', async (e) => {
        await this.updateSettings((d) => {
          d.layout[key] = e.target.checked;
        });
        this.layoutCtrl.apply();
      });
      layoutCard.appendChild(row);
    };
    addLayoutToggle('显示搜索框', 'showSearch');
    addLayoutToggle('显示快捷图标网格', 'showShortcuts');
    addLayoutToggle('显示桌面自定义 Panel 栏', 'showPanels');
    addLayoutToggle('显示底部 Dock 栏', 'showDock');

    // Custom Panels Card
    const panels = this.getSettings().panels || [];
    const panelsCard = makeEl('div', 'panel-card');
    panelsCard.appendChild(makeCardTitle(`自定义 Panel 栏 (${panels.length})`));
    panelsCard.appendChild(
      makeEl('p', 'panel-desc', '创建独立悬浮毛玻璃 Panel 栏，自由定制毛玻璃模糊、透明度与边框，拖动图标靠近即可吸附放入。')
    );
    const newPanelBtn = document.createElement('button');
    newPanelBtn.type = 'button';
    newPanelBtn.className = 'btn-primary';
    newPanelBtn.textContent = '▣ 新建自定义 Panel 栏';
    newPanelBtn.addEventListener('click', async () => {
      this.close();
      await this.panelsCtrl.createPanel();
    });
    panelsCard.appendChild(newPanelBtn);

    for (const p of panels) {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const label = document.createElement('span');
      label.textContent = `${p.name} (${(p.items || []).length} 图标)${p.hidden ? ' · 已隐藏' : ''}`;
      const visBtn = document.createElement('button');
      visBtn.type = 'button';
      visBtn.className = 'btn-ghost';
      visBtn.textContent = p.hidden ? '显示' : '隐藏';
      visBtn.title = p.hidden ? '在桌面重新显示此 Panel' : '隐藏桌面 Panel，仍可在应用启动台访问';
      visBtn.addEventListener('click', async () => {
        await this.panelsCtrl.setPanelHidden(p.id, !p.hidden);
        this.render();
      });
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-ghost';
      editBtn.textContent = '美化/设置';
      editBtn.addEventListener('click', () => {
        this.close();
        this.panelsCtrl.openModal(p.id);
      });
      const hasItems = (p.items || []).length > 0;
      const dissolveBtn = document.createElement('button');
      dissolveBtn.type = 'button';
      dissolveBtn.className = 'btn-ghost';
      dissolveBtn.textContent = '解散';
      dissolveBtn.title = '移除 Panel 框，图标留在原地';
      dissolveBtn.addEventListener('click', async () => {
        await this.panelsCtrl.deletePanel(p.id, { keepIcons: true });
        this.render();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger';
      delBtn.textContent = '删除';
      delBtn.title = hasItems ? '删除 Panel 及其中所有图标' : '删除此 Panel';
      delBtn.addEventListener('click', async () => {
        await this.panelsCtrl.deletePanel(p.id, { keepIcons: false });
        this.render();
      });
      if (hasItems) row.append(label, visBtn, editBtn, dissolveBtn, delBtn);
      else row.append(label, visBtn, editBtn, delBtn);
      panelsCard.appendChild(row);
    }

    // Snapshots + Backup / Import / Reset
    const snapshots = this.getSettings().snapshots || [];
    const snapCard = makeEl('div', 'panel-card');
    snapCard.appendChild(makeCardTitle(`配置快照 (${snapshots.length})`));
    snapCard.appendChild(
      makeEl('p', 'panel-desc', '将当前布局、图标、Panel、便签、毛玻璃外观保存为命名快照，随时一键切换。')
    );

    const snapForm = document.createElement('div');
    snapForm.className = 'bm-toolbar';
    const snapNameIn = document.createElement('input');
    snapNameIn.type = 'text';
    snapNameIn.placeholder = '输入快照名称...';
    const snapSaveBtn = document.createElement('button');
    snapSaveBtn.type = 'button';
    snapSaveBtn.className = 'btn-primary';
    snapSaveBtn.textContent = '📸 保存快照';
    snapSaveBtn.addEventListener('click', async () => {
      const cur = this.getSettings();
      const name = snapNameIn.value.trim() || `快照 ${snapshots.length + 1}`;
      const record = {
        id: `snap-${Date.now()}`,
        name,
        savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        data: structuredClone({
          activeWallpaperId: cur.activeWallpaperId,
          appearance: cur.appearance,
          layout: cur.layout,
          statusbar: cur.statusbar,
          shortcuts: cur.shortcuts,
          dock: cur.dock,
          panels: cur.panels,
          widgets: cur.widgets,
          aiCard: cur.aiCard,
        }),
      };
      await this.updateSettings((d) => {
        if (!Array.isArray(d.snapshots)) d.snapshots = [];
        d.snapshots.unshift(record);
      });
      this.render();
    });
    snapForm.append(snapNameIn, snapSaveBtn);
    snapCard.appendChild(snapForm);

    for (const sp of snapshots) {
      const row = document.createElement('div');
      row.className = 'bm-item';
      row.style.cssText = 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);';

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;min-width:0;';
      const spName = makeEl('div', '', sp.name);
      spName.style.cssText = 'font-size:12px;font-weight:600;color:var(--ctp-text);';
      const spTime = makeEl('div', '', sp.savedAt || '');
      spTime.style.cssText = 'font-family:var(--font-mono);font-size:10px;color:var(--ctp-subtext0);';
      info.append(spName, spTime);

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'bm-mini-btn';
      applyBtn.textContent = '应用';
      applyBtn.addEventListener('click', async () => {
        await this.updateSettings((d) => {
          const snapData = structuredClone(sp.data || {});
          Object.assign(d, snapData);
        });
        this.onAppearanceChanged();
        this.onStatusbarChanged(true);
        this.onShortcutsChanged();
        const wpMatch = this.wallpaperEngine
          .getAllPlayableItems()
          .find((x) => x.id === this.getSettings().activeWallpaperId);
        if (wpMatch) this.wallpaperEngine.playItem(wpMatch, false);
        this.render();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'bm-mini-btn danger';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', async () => {
        await this.updateSettings((d) => {
          d.snapshots = (d.snapshots || []).filter((x) => x.id !== sp.id);
        });
        this.render();
      });

      row.append(info, applyBtn, delBtn);
      snapCard.appendChild(row);
    }

    // Backup & Import & Reset
    const backupCard = document.createElement('div');
    backupCard.className = 'panel-card';
    backupCard.innerHTML = `
      <div class="panel-card-title"><span>JSON 配置导出与导入</span></div>
      <p class="panel-desc">导出或导入完整配置文件，可在任意电脑一键恢复。</p>
    `;
    const btnRow = document.createElement('div');
    btnRow.className = 'btn-row';

    const backupStatus = document.createElement('p');
    backupStatus.className = 'panel-desc';
    backupStatus.style.fontFamily = 'var(--font-mono)';

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'btn-primary';
    exportBtn.textContent = '📤 导出 JSON 备份';
    exportBtn.addEventListener('click', () => {
      const data = JSON.stringify(this.getSettings(), null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ssprism-backup-${dateTag}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      backupStatus.style.color = 'var(--ctp-green)';
      backupStatus.textContent = '✓ 已导出配置文件';
    });

    const importFileInput = document.createElement('input');
    importFileInput.type = 'file';
    importFileInput.accept = '.json,application/json';
    importFileInput.className = 'hidden';
    importFileInput.addEventListener('change', async () => {
      const file = importFileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('JSON 格式无效');
        }
        const merged = mergeWithDefaults(parsed);
        await this.updateSettings((d) => {
          Object.assign(d, merged);
        });
        this.onAppearanceChanged();
        this.onStatusbarChanged(true);
        this.onAiChanged();
        this.onShortcutsChanged();
        const wpMatch = this.wallpaperEngine
          .getAllPlayableItems()
          .find((x) => x.id === this.getSettings().activeWallpaperId);
        if (wpMatch) this.wallpaperEngine.playItem(wpMatch, false);
        backupStatus.style.color = 'var(--ctp-green)';
        backupStatus.textContent = `✓ 已成功导入配置：${file.name}`;
        this.render();
      } catch (err) {
        backupStatus.style.color = 'var(--ctp-red)';
        backupStatus.textContent = `✕ 导入失败：${err.message}`;
      }
      importFileInput.value = '';
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'btn-ghost';
    importBtn.textContent = '📥 导入 JSON 恢复';
    importBtn.addEventListener('click', () => importFileInput.click());

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-danger';
    resetBtn.textContent = '恢复默认配置';
    resetBtn.addEventListener('click', async () => {
      await this.updateSettings((d) => {
        Object.assign(d, structuredClone(DEFAULT_SETTINGS));
      });
      this.onAppearanceChanged();
      this.onStatusbarChanged(true);
      this.onAiChanged();
      this.onShortcutsChanged();
      this.render();
    });

    btnRow.append(exportBtn, importBtn, importFileInput, resetBtn);
    backupCard.append(btnRow, backupStatus);

    // Desktop Widgets Card
    const widgetsCard = makeEl('div', 'panel-card');
    widgetsCard.appendChild(makeCardTitle(`桌面毛玻璃小标签 (${(this.getSettings().widgets || []).length})`));
    widgetsCard.appendChild(
      makeEl('p', 'panel-desc', '可自由拖放在桌面的轻量毛玻璃小卡片，纯净模式下自动隐藏。')
    );
    const wgRow = document.createElement('div');
    wgRow.className = 'btn-row';
    const addTodoBtn = document.createElement('button');
    addTodoBtn.type = 'button';
    addTodoBtn.className = 'btn-ghost';
    addTodoBtn.textContent = '✓ 添加待办清单';
    addTodoBtn.addEventListener('click', () => {
      this.close();
      this.widgetsCtrl.addWidget('todo');
    });
    const addNoteBtn = document.createElement('button');
    addNoteBtn.type = 'button';
    addNoteBtn.className = 'btn-ghost';
    addNoteBtn.textContent = '✎ 添加备忘便签';
    addNoteBtn.addEventListener('click', () => {
      this.close();
      this.widgetsCtrl.addWidget('note');
    });
    const addCdBtn = document.createElement('button');
    addCdBtn.type = 'button';
    addCdBtn.className = 'btn-ghost';
    addCdBtn.textContent = '⏳ 添加倒数日';
    addCdBtn.addEventListener('click', () => {
      this.close();
      this.widgetsCtrl.addWidget('countdown');
    });
    wgRow.append(addTodoBtn, addNoteBtn, addCdBtn);
    widgetsCard.appendChild(wgRow);

    // Version & Auto-Update Checker Card
    const updateCard = makeEl('div', 'panel-card');
    const curVer = getCurrentVersion();
    const verSpan = makeEl('span', '', `v${curVer}`);
    verSpan.style.cssText = 'font-family:var(--font-mono);font-size:11px;color:var(--ctp-sky);';
    updateCard.appendChild(makeCardTitle('版本与更新检查', verSpan));
    updateCard.appendChild(makeEl('p', 'panel-desc', '自动检测 GitHub Releases 新版本。'));
    const updateStatus = document.createElement('p');
    updateStatus.className = 'panel-desc';
    updateStatus.style.fontFamily = 'var(--font-mono)';

    const updateBtns = document.createElement('div');
    updateBtns.className = 'btn-row';
    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'btn-primary';
    checkBtn.textContent = '↻ 检查更新';
    checkBtn.addEventListener('click', async () => {
      updateStatus.style.color = 'var(--ctp-sky)';
      updateStatus.textContent = '正在检查 GitHub 最新版本...';
      const info = await checkForUpdates(true);
      if (!info.ok) {
        updateStatus.style.color = 'var(--ctp-red)';
        updateStatus.textContent = `检查失败：${info.error}`;
      } else if (info.hasUpdate) {
        updateStatus.style.color = 'var(--ctp-green)';
        updateStatus.textContent = `🎉 发现新版本 v${info.latestVersion}！点击右侧前往下载更新`;
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn-primary';
        dlBtn.textContent = `下载 v${info.latestVersion}`;
        dlBtn.addEventListener('click', () => window.open(info.releaseUrl, '_blank', 'noopener,noreferrer'));
        if (!updateBtns.querySelector('.dl-new-ver')) {
          dlBtn.classList.add('dl-new-ver');
          updateBtns.appendChild(dlBtn);
        }
      } else {
        updateStatus.style.color = 'var(--ctp-green)';
        updateStatus.textContent = `✓ 当前已是最新版本 (v${info.currentVersion})`;
      }
    });

    const repoBtn = document.createElement('button');
    repoBtn.type = 'button';
    repoBtn.className = 'btn-ghost';
    repoBtn.textContent = '★ GitHub 发布页';
    repoBtn.addEventListener('click', () => {
      window.open('https://github.com/SsiTuT/ss-prism/releases', '_blank', 'noopener,noreferrer');
    });

    updateBtns.append(checkBtn, repoBtn);
    updateCard.append(updateBtns, updateStatus);

    this.contentEl.append(sbCard, layoutCard, panelsCard, widgetsCard, snapCard, backupCard, updateCard);
  }
}
