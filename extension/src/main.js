import { loadSettings, saveSettings } from './utils/storage.js';
import { playIntroAnimation } from './utils/intro.js';
import { checkForUpdates } from './services/updater.js';
import { WallpaperEngine } from './services/wallpaper.js';
import { StatusBar } from './components/statusbar.js';
import { SearchController } from './components/search.js';
import { ShortcutsController } from './components/shortcuts.js';
import { SettingsDrawer } from './components/settings.js';
import { LayoutController } from './components/layout.js';
import { ContextMenuController } from './components/contextmenu.js';
import { PanelsController } from './components/panels.js';
import { WidgetsController } from './components/widgets.js';
import { BookmarksController } from './components/bookmarks.js';
import { LaunchpadController } from './components/launchpad.js';

let settings = null;

function getSettings() {
  return settings;
}

async function updateSettings(mutator) {
  mutator(settings);
  await saveSettings(settings);
}

function hexToRgbTuple(hex) {
  const clean = (hex || '#121422').replace('#', '');
  if (clean.length !== 6) return [18, 20, 34];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [18, 20, 34];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function applyAppearance() {
  const app = settings.appearance;
  const card = settings.aiCard || {};
  const root = document.documentElement;
  root.style.setProperty('--glass-blur', `${app.glassBlur}px`);
  root.style.setProperty('--glass-alpha', String(app.glassAlpha));
  root.style.setProperty('--frosted-grain', String(app.frostedGrain ?? 0.32));
  root.style.setProperty('--scrim-alpha', String(app.scrimAlpha));
  root.style.setProperty('--vignette-alpha', String(app.vignetteAlpha));
  root.style.setProperty('--icon-size', `${app.iconSize || 52}px`);
  root.style.setProperty('--icon-radius', `${app.iconRadius ?? 15}px`);
  root.style.setProperty('--icon-gap', `${app.iconGap ?? 18}px`);
  root.style.setProperty('--grid-cols', String(app.gridColumns || 8));
  root.style.setProperty('--dock-icon-size', `${app.dockIconSize || 58}px`);

  const wpFit = app.wallpaperFit || 'cover';
  root.style.setProperty('--wp-fit', wpFit === 'tile' ? 'cover' : wpFit);
  root.style.setProperty('--wp-pos-x', `${app.wallpaperPosX ?? 50}%`);
  root.style.setProperty('--wp-pos-y', `${app.wallpaperPosY ?? 50}%`);
  document.body.classList.toggle('wp-fit-tile', wpFit === 'tile');

  const [cr, cg, cb] = hexToRgbTuple(card.bgColor || '#121422');
  root.style.setProperty('--ai-card-bg', `rgba(${cr}, ${cg}, ${cb}, ${card.bgAlpha ?? 0.84})`);
  root.style.setProperty('--ai-card-text', card.textColor || '#f3f6ff');
  root.style.setProperty('--ai-card-link', card.linkColor || '#89dceb');
  root.style.setProperty('--ai-card-blur', `${card.blur ?? 22}px`);
  root.style.setProperty('--ai-card-radius', `${card.radius ?? 18}px`);
  root.style.setProperty('--ai-card-max-h', `${card.maxHeightVh ?? 56}vh`);

  document.body.classList.toggle('hide-shortcut-labels', Boolean(app.hideShortcutLabels));
  document.body.classList.toggle('web-interactive', Boolean(settings.webInteractive));
  const webInterBtn = document.getElementById('ctrl-web-inter');
  if (webInterBtn) {
    webInterBtn.classList.toggle('ctrl-active', Boolean(settings.webInteractive));
    webInterBtn.title = settings.webInteractive
      ? 'Web 壁纸互动：已开启（点击切换锁定）'
      : 'Web 壁纸互动：已锁定（点击开启鼠标互动）';
  }
}

function togglePureMode(force) {
  const next = typeof force === 'boolean' ? force : !document.body.classList.contains('pure-mode');
  document.body.classList.toggle('pure-mode', next);
  const toast = document.getElementById('pure-toast');
  if (next) {
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 2400);
  } else {
    toast.classList.add('hidden');
  }
}

async function bootstrap() {
  settings = await loadSettings();
  applyAppearance();

  const wallpaperEngine = new WallpaperEngine(getSettings, updateSettings);
  let shortcutsCtrl = null;
  let panelsCtrl = null;
  let launchpadCtrl = null;

  const layoutCtrl = new LayoutController({
    getSettings,
    updateSettings,
    onTidyIcons: () => shortcutsCtrl?.tidyIconsIntoGrid(),
    onAddIcon: () => shortcutsCtrl?.openModal('grid', null),
    onAddPanel: () => panelsCtrl?.createPanel(),
    onExitEditMode: () => shortcutsCtrl?.forceCancelActiveDrag(),
  });

  let drawer = null;
  let statusBar = null;

  const searchCtrl = new SearchController({
    getSettings,
    updateSettings,
    onOpenAiSettings: () => drawer?.open('ai'),
    onMetricsUpdated: () => statusBar?.render(),
  });

  shortcutsCtrl = new ShortcutsController({
    getSettings,
    updateSettings,
    onEnterEditMode: () => layoutCtrl.toggleEditMode(true),
    onAfterMutate: () => {
      panelsCtrl?.render();
      layoutCtrl.apply();
    },
    onOpenLaunchpad: () => launchpadCtrl?.toggle(),
  });

  launchpadCtrl = new LaunchpadController({
    getSettings,
    shortcutsCtrl,
  });

  panelsCtrl = new PanelsController({
    getSettings,
    updateSettings,
    shortcutsCtrl,
  });

  const widgetsCtrl = new WidgetsController({
    getSettings,
    updateSettings,
  });

  const bookmarksCtrl = new BookmarksController({
    updateSettings,
    shortcutsCtrl,
    panelsCtrl,
  });

  const origRender = shortcutsCtrl.render.bind(shortcutsCtrl);
  shortcutsCtrl.render = () => {
    origRender();
    layoutCtrl.apply();
  };

  statusBar = new StatusBar({
    getSettings,
    wallpaperEngine,
    onOpenTab: (tab) => drawer?.open(tab),
    onTogglePure: () => togglePureMode(),
  });

  drawer = new SettingsDrawer({
    getSettings,
    updateSettings,
    wallpaperEngine,
    layoutCtrl,
    panelsCtrl,
    bookmarksCtrl,
    widgetsCtrl,
    onPreviewIntro: (style) => playIntroAnimation(style),
    onAppearanceChanged: () => applyAppearance(),
    onStatusbarChanged: (refetchWeather) => {
      statusBar.render();
      if (refetchWeather) statusBar.fetchWeatherIfNeeded();
    },
    onAiChanged: () => {
      searchCtrl.syncVisualState();
      searchCtrl.renderEngineMenu();
      statusBar.render();
    },
    onShortcutsChanged: () => {
      shortcutsCtrl.render();
      panelsCtrl.render();
      widgetsCtrl.render();
      layoutCtrl.apply();
    },
  });

  const ctxMenu = new ContextMenuController({
    getSettings,
    updateSettings,
    statusBar,
    wallpaperEngine,
    shortcutsCtrl,
    layoutCtrl,
    panelsCtrl,
    widgetsCtrl,
    launchpadCtrl,
    onOpenDrawer: (tab) => drawer.open(tab),
    onTogglePure: () => togglePureMode(),
  });

  statusBar.init();
  searchCtrl.init();
  shortcutsCtrl.init();
  launchpadCtrl.init();
  panelsCtrl.init();
  widgetsCtrl.init();
  layoutCtrl.init();
  drawer.init();
  ctxMenu.init();
  // Reveal foreground UI only after all bars, offsets, and visibility states are fully laid out
  document.body.classList.remove('app-booting');
  playIntroAnimation(settings.appearance.introStyle || 'stagger');
  await wallpaperEngine.init();

  // Silent daily GitHub Release update check
  checkForUpdates(false).then((info) => {
    if (info?.hasUpdate) {
      statusBar.updateInfo = info;
      statusBar.render();
    }
  });

  // Corner controls
  document.getElementById('ctrl-prev').addEventListener('click', () => wallpaperEngine.stepWallpaper(-1));
  document.getElementById('ctrl-next').addEventListener('click', () => wallpaperEngine.stepWallpaper(1));
  document.getElementById('ctrl-play').addEventListener('click', () => wallpaperEngine.togglePlayPause());
  const muteBtn = document.getElementById('ctrl-mute');
  const syncMuteIcon = () => {
    muteBtn.textContent = settings.muted ? '🔇' : '🔊';
  };
  syncMuteIcon();
  muteBtn.addEventListener('click', async () => {
    await wallpaperEngine.toggleMute();
    syncMuteIcon();
  });
  document.getElementById('ctrl-web-inter').addEventListener('click', async () => {
    await updateSettings((d) => {
      d.webInteractive = !d.webInteractive;
    });
    applyAppearance();
  });
  document.getElementById('ctrl-pure').addEventListener('click', () => togglePureMode());
  document.getElementById('ctrl-settings').addEventListener('click', () => drawer.open('wallpapers'));

  // Double-click blank area to toggle Pure Mode
  document.addEventListener('dblclick', (e) => {
    if (layoutCtrl.editMode) return;
    if (
      e.target === document.body ||
      e.target.id === 'app-shell' ||
      e.target.id === 'center-workspace' ||
      e.target.id === 'wallpaper-stage'
    ) {
      togglePureMode();
    }
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      shortcutsCtrl.forceCancelActiveDrag();
      document.getElementById('intro-prism-overlay')?.classList.add('hidden');
      if (launchpadCtrl.isOpen()) {
        launchpadCtrl.close();
      } else if (ctxMenu.isOpen()) {
        ctxMenu.close();
      } else if (!document.getElementById('panel-modal-backdrop').classList.contains('hidden')) {
        panelsCtrl.cancelModal();
      } else if (layoutCtrl.editMode) {
        layoutCtrl.toggleEditMode(false);
      } else if (document.body.classList.contains('pure-mode')) {
        togglePureMode(false);
      } else if (drawer.isOpen()) {
        drawer.close();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      if (drawer.isOpen()) drawer.close();
      else drawer.open('wallpapers');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      if (drawer.isOpen() && drawer.activeTab === 'bookmarks') drawer.close();
      else drawer.open('bookmarks');
    } else if (e.altKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      launchpadCtrl.toggle();
    }
  });
}

bootstrap();
