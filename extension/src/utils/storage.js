export const AI_SEARCH_ENGINES = {
  google: { name: 'Google', urlTemplate: 'https://www.google.com/search?q={query}' },
  bing: { name: 'Bing', urlTemplate: 'https://www.bing.com/search?q={query}' },
  baidu: { name: '百度', urlTemplate: 'https://www.baidu.com/s?wd={query}' },
  github: { name: 'GitHub', urlTemplate: 'https://github.com/search?q={query}' },
  bilibili: { name: 'Bilibili', urlTemplate: 'https://search.bilibili.com/all?keyword={query}' },
  zhihu: { name: '知乎', urlTemplate: 'https://www.zhihu.com/search?type=content&q={query}' },
};

export function buildAiSystemPrompt(engineId = 'google') {
  const eng = AI_SEARCH_ENGINES[engineId] || AI_SEARCH_ENGINES.google;
  return `你是一只聪明、温柔又专业的猫娘 AI 助手，回答时请保持自然可爱的猫娘语气（适当在句尾加上“喵~”），同时保证信息准确清晰。当主人提问时，请你：
1. 先自我判断主人的核心需求，用简洁分点的方式总结重点答案；
2. 结合当前指定的搜索引擎「${eng.name}」，为主人挑选 2~4 个最可能有帮助的参考/直达搜索界面，并使用标准 Markdown 链接格式贴在回答末尾的「🐾 推荐直达」栏目中（搜索链接模板：${eng.urlTemplate} ，请把 {query} 替换为 URL 编码后的精准关键词）。`;
}

const STORAGE_KEY = 'prism_edge_settings_v1';
const DB_NAME = 'prism_edge_db';
const DB_VERSION = 1;
const CURRENT_SCHEMA_VERSION = 3;

export const DEFAULT_SETTINGS = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  helperUrl: 'http://127.0.0.1:43196',
  activeWallpaperId: 'builtin:aurora',
  favoriteWallpapers: [],
  rotateFavoritesOnly: false,
  randomMode: 'off',
  randomOnNewTab: false,
  webInteractive: false,
  muted: true,
  volume: 0.35,
  autoRotateMinutes: 0,
  appearance: {
    glassBlur: 18,
    glassAlpha: 0.48,
    frostedGrain: 0.32,
    scrimAlpha: 0.18,
    vignetteAlpha: 0.42,
    showHeroClock: false,
    hideShortcutLabels: true,
    dynamicAccent: true,
    introStyle: 'stagger',
    wallpaperFit: 'cover',
    wallpaperPosX: 50,
    wallpaperPosY: 50,
    iconSize: 52,
    iconRadius: 15,
    iconGap: 18,
    gridColumns: 8,
    dockIconSize: 58,
  },
  layout: {
    preset: 'centered',
    freeIcons: true,
    showSearch: true,
    showShortcuts: true,
    showDock: true,
    offsets: {
      statusbar: { x: 0, y: 0 },
      clock: { x: 0, y: 0 },
      search: { x: 0, y: 0 },
      shortcuts: { x: 0, y: 0 },
      dock: { x: 0, y: 0 },
    },
  },
  panels: [],
  widgets: [],
  snapshots: [],
  statusbar: {
    enabled: true,
    showAi: true,
    showService: true,
    showProgress: true,
    showWeather: true,
    weatherCity: 'auto',
  },
  search: {
    engine: 'google',
    defaultAiMode: false,
  },
  ai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
    searchEngine: 'google',
    webSearchEnabled: true,
    webSearchProvider: 'builtin',
    deepseekSearchBaseUrl: 'https://api.deepseek.com',
    deepseekSearchApiKey: '',
    deepseekSearchCount: 5,
    systemPrompt: buildAiSystemPrompt('google'),
    pricePerMillion: 0.6,
    extraHeaders: '',
    extraBody: '',
  },
  aiCard: {
    bgColor: '#121422',
    bgAlpha: 0.84,
    textColor: '#f3f6ff',
    linkColor: '#89dceb',
    blur: 22,
    radius: 18,
    maxHeightVh: 56,
  },
  aiProfiles: [],
  activeAiProfileId: '',
  aiMetrics: {
    lastModel: 'AI Ready',
    lastLatencySec: 0,
    lastTokPerSec: 0,
    lastCost: 0,
    todayCost: 0,
    todayDate: '',
    lastTokens: 0,
  },
  shortcuts: [
    { id: 'sc-1', name: 'Bilibili', url: 'https://www.bilibili.com', icon: '' },
    { id: 'sc-2', name: 'GitHub', url: 'https://github.com', icon: '' },
    { id: 'sc-3', name: 'YouTube', url: 'https://www.youtube.com', icon: '' },
    { id: 'sc-4', name: 'DeepSeek', url: 'https://chat.deepseek.com', icon: '' },
    { id: 'sc-5', name: 'Google', url: 'https://www.google.com', icon: '' },
    { id: 'sc-6', name: 'X / Twitter', url: 'https://x.com', icon: '' },
  ],
  dock: [
    { id: 'dk-1', name: 'Bilibili', url: 'https://www.bilibili.com', icon: '' },
    { id: 'dk-2', name: 'GitHub', url: 'https://github.com', icon: '' },
    { id: 'dk-3', name: 'Google', url: 'https://www.google.com', icon: '' },
  ],
};

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return structuredClone(base);
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      base[k] &&
      typeof base[k] === 'object' &&
      !Array.isArray(base[k])
    ) {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage?.local;

function migrateSettings(merged, rawSaved) {
  if (!rawSaved) return merged;
  const ver = Number(rawSaved.schemaVersion || 1);
  if (ver < 2) {
    // Upgrade v1 dock size (44 -> 58) if user hadn't customized it
    if (!rawSaved.appearance || rawSaved.appearance.dockIconSize === 44 || rawSaved.appearance.dockIconSize == null) {
      merged.appearance.dockIconSize = 58;
    }
    if (!rawSaved.layout || rawSaved.layout.freeIcons === false) {
      merged.layout.freeIcons = true;
    }
  }
  if (ver < 3) {
    const oldDefaultPrompt = '你是一个高效、准确、简洁的联网 AI 助手，请使用中文并分点清晰回答用户问题。';
    if (!rawSaved.ai?.systemPrompt || rawSaved.ai.systemPrompt === oldDefaultPrompt) {
      merged.ai.systemPrompt = buildAiSystemPrompt(merged.ai.searchEngine || 'google');
    }
    merged.schemaVersion = CURRENT_SCHEMA_VERSION;
  }
  return merged;
}

export function mergeWithDefaults(raw) {
  return deepMerge(DEFAULT_SETTINGS, raw);
}

export async function loadSettings() {
  try {
    let rawSaved = null;
    if (hasChromeStorage) {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      rawSaved = res[STORAGE_KEY];
    } else {
      const raw = localStorage.getItem(STORAGE_KEY);
      rawSaved = raw ? JSON.parse(raw) : null;
    }
    const merged = migrateSettings(deepMerge(DEFAULT_SETTINGS, rawSaved), rawSaved);
    return merged;
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(settings) {
  try {
    if (hasChromeStorage) {
      await chrome.storage.local.set({ [STORAGE_KEY]: settings });
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('media')) {
        db.createObjectStore('media', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('handles')) {
        db.createObjectStore('handles', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalMediaItem(item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    tx.objectStore('media').put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listLocalMediaItems() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readonly');
    const req = tx.objectStore('media').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLocalMediaItem(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    tx.objectStore('media').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveFolderHandle(id, handle) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').put({ id, handle });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getFolderHandle(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readonly');
    const req = tx.objectStore('handles').get(id);
    req.onsuccess = () => resolve(req.result?.handle || null);
    req.onerror = () => reject(req.error);
  });
}

export async function clearFolderHandle(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
