import {
  saveLocalMediaItem,
  listLocalMediaItems,
  deleteLocalMediaItem,
  saveFolderHandle,
  getFolderHandle,
  clearFolderHandle,
} from '../utils/storage.js';
import { extractAccentFromElement, resetAccentColor } from '../utils/color.js';

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const FOLDER_KEY = 'we-dir';
const POSTER_CACHE_KEY = 'prism_last_wp_poster_v1';
const META_CACHE_KEY = 'prism_last_wp_meta_v1';

function readCachedMeta() {
  try {
    const raw = localStorage.getItem(META_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedMeta(item) {
  if (!item || item.type === 'aurora') return;
  try {
    localStorage.setItem(
      META_CACHE_KEY,
      JSON.stringify({
        id: item.id,
        title: item.title || '',
        type: item.type,
        playable: Boolean(item.playable),
        source: item.source,
        mediaUrl: item.mediaUrl || null,
        previewUrl: item.previewUrl || null,
      })
    );
  } catch {
    // Ignore
  }
}

function clearCachedMeta() {
  try {
    localStorage.removeItem(META_CACHE_KEY);
  } catch {
    // Ignore
  }
}

function readCachedPoster() {
  try {
    const raw = localStorage.getItem(POSTER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.src ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedPoster(id, src, settings = null) {
  if (!id || !src) return;
  try {
    const app = settings?.appearance || {};
    localStorage.setItem(
      POSTER_CACHE_KEY,
      JSON.stringify({
        id,
        src,
        fit: app.wallpaperFit || 'cover',
        posX: app.wallpaperPosX ?? 50,
        posY: app.wallpaperPosY ?? 50,
        randomOnNewTab: Boolean(settings?.randomOnNewTab && settings?.randomMode && settings.randomMode !== 'off'),
      })
    );
  } catch {
    // Ignore localStorage quota errors
  }
}

function clearCachedPoster() {
  try {
    localStorage.removeItem(POSTER_CACHE_KEY);
  } catch {
    // Ignore
  }
}

function captureElementPoster(el, maxWidth = 960, quality = 0.72) {
  try {
    const natW = el.videoWidth || el.naturalWidth || 0;
    const natH = el.videoHeight || el.naturalHeight || 0;
    if (!natW || !natH) return null;
    const scale = Math.min(1, maxWidth / natW);
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(el, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  }
}

function clearRootPrepaint() {
  const root = document.documentElement;
  root.classList.remove('has-prepaint');
  root.style.backgroundImage = '';
  root.style.backgroundPosition = '';
  root.style.backgroundSize = '';
  root.style.backgroundRepeat = '';
}

function getExt(name) {
  const idx = name.lastIndexOf('.');
  return idx === -1 ? '' : name.slice(idx + 1).toLowerCase();
}

export class WallpaperEngine {
  constructor(getSettings, updateSettings) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.slotA = document.getElementById('stage-slot-a');
    this.slotB = document.getElementById('stage-slot-b');
    this.auroraCanvas = document.getElementById('aurora-fallback');
    this.activeSlot = 'a';
    this.activeVideo = null;
    this.suspendedVideoSrc = null;
    this.suspendedVideoTime = 0;
    this.isPaused = false;
    this.auroraRaf = null;
    this.rotateTimer = null;
    this.objectUrls = [];
    this.thumbCache = new Map();

    this.state = {
      helperOnline: false,
      helperDirs: [],
      helperItems: [],
      folderLinked: false,
      folderNeedsPermission: false,
      folderItems: [],
      localItems: [],
      currentItem: null,
    };
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      fn(this.getSnapshot());
    }
  }

  getSnapshot() {
    return {
      ...this.state,
      allPlayable: this.getAllPlayableItems(),
      isPaused: this.isPaused,
    };
  }

  isFavorite(id) {
    const favs = this.getSettings().favoriteWallpapers || [];
    return favs.includes(id);
  }

  async toggleFavorite(id) {
    await this.updateSettings((draft) => {
      if (!Array.isArray(draft.favoriteWallpapers)) draft.favoriteWallpapers = [];
      const idx = draft.favoriteWallpapers.indexOf(id);
      if (idx === -1) draft.favoriteWallpapers.unshift(id);
      else draft.favoriteWallpapers.splice(idx, 1);
    });
    this.emit();
  }

  getAllPlayableItems() {
    const favSet = new Set(this.getSettings().favoriteWallpapers || []);
    const builtin = [
      {
        id: 'builtin:aurora',
        title: 'SsPrism Aurora (内置极光)',
        type: 'aurora',
        playable: true,
        source: 'builtin',
        tags: ['Builtin'],
      },
    ];
    const combined = [
      ...this.state.localItems,
      ...this.state.folderItems,
      ...this.state.helperItems,
      ...builtin,
    ];
    return combined.sort((a, b) => {
      const fa = favSet.has(a.id) ? 1 : 0;
      const fb = favSet.has(b.id) ? 1 : 0;
      if (fa !== fb) return fb - fa;
      if (a.playable !== b.playable) return a.playable ? -1 : 1;
      return 0;
    });
  }

  async init() {
    const settings = this.getSettings();
    const targetId = settings.activeWallpaperId || 'builtin:aurora';
    const wantRandom = Boolean(settings.randomOnNewTab && settings.randomMode && settings.randomMode !== 'off');

    // Only show Aurora during boot if the user actually chose built-in Aurora (never flash it over custom wallpapers)
    if (!wantRandom && targetId === 'builtin:aurora') {
      this.auroraCanvas.style.display = 'block';
      this.startAurora();
    } else {
      this.auroraCanvas.style.display = 'none';
    }

    let initialItem = null;
    let isRandomBoot = false;

    if (wantRandom) {
      await Promise.all([
        this.refreshLocalItems(),
        this.refreshFolderItems(false),
        this.refreshHelper(),
      ]);
      initialItem = this.pickRandomItem(settings.randomMode);
      isRandomBoot = Boolean(initialItem);
    } else if (targetId === 'builtin:aurora') {
      initialItem = this.getAllPlayableItems().find((x) => x.id === 'builtin:aurora');
      // Populate libraries in the background without blocking startup
      Promise.all([
        this.refreshLocalItems(),
        this.refreshFolderItems(false),
        this.refreshHelper(),
      ]).then(() => this.emit());
    } else if (targetId.startsWith('local:')) {
      // Fast-path: load local IndexedDB media immediately without waiting for local-helper's 1.6s timeout
      await this.refreshLocalItems();
      initialItem = this.state.localItems.find((x) => x.id === targetId && (x.playable || x.previewUrl)) || null;
      Promise.all([
        this.refreshFolderItems(false),
        this.refreshHelper(),
      ]).then(() => this.emit());
    } else if (targetId.startsWith('folder:')) {
      await this.refreshFolderItems(false);
      initialItem = this.state.folderItems.find((x) => x.id === targetId && (x.playable || x.previewUrl)) || null;
      Promise.all([
        this.refreshLocalItems(),
        this.refreshHelper(),
      ]).then(() => this.emit());
    } else if (targetId.startsWith('helper:')) {
      // Fast-path: if we have cached metadata for this Helper wallpaper, start playing immediately
      // while refreshing the full Helper library in the background (avoids waiting on /api/wallpapers)
      const cachedMeta = readCachedMeta();
      if (cachedMeta && cachedMeta.id === targetId && (cachedMeta.mediaUrl || cachedMeta.previewUrl)) {
        initialItem = cachedMeta;
        this.state.currentItem = cachedMeta;
        Promise.all([
          this.refreshHelper(),
          this.refreshLocalItems(),
          this.refreshFolderItems(false),
        ]).then(() => this.emit());
      } else {
        await this.refreshHelper();
        initialItem = this.state.helperItems.find((x) => x.id === targetId && (x.playable || x.previewUrl)) || null;
        Promise.all([
          this.refreshLocalItems(),
          this.refreshFolderItems(false),
        ]).then(() => this.emit());
      }
    } else {
      await Promise.all([
        this.refreshLocalItems(),
        this.refreshFolderItems(false),
        this.refreshHelper(),
      ]);
      initialItem = this.getAllPlayableItems().find((x) => x.id === targetId && (x.playable || x.previewUrl)) || null;
    }

    // Never unexpectedly wipe a custom wallpaper back to Aurora if helper temporarily timed out while poster is showing
    const chosen = initialItem || (targetId === 'builtin:aurora' || wantRandom ? this.getAllPlayableItems()[0] : null);
    if (chosen) {
      await this.playItem(chosen, false);
    } else if (!readCachedPoster()) {
      await this.playItem(this.getAllPlayableItems()[0], false);
    }
    if (isRandomBoot && chosen) {
      this.updateSettings((d) => {
        d.activeWallpaperId = chosen.id;
      });
    }
    this.configureAutoRotate();
    this.bindVisibilityOptimization();
    this.emit();
  }

  bindVisibilityOptimization() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.stopAurora();
        if (this.activeVideo) {
          this.activeVideo.pause();
          // Release HTTP/1.1 connection for Helper video streams when tab is in background
          // so opening 6+ SsPrism tabs never exhausts the browser's 6-socket-per-origin pool!
          const curSrc = this.activeVideo.currentSrc || this.activeVideo.src || '';
          if (curSrc.startsWith('http://127.0.0.1') || curSrc.startsWith('http://localhost')) {
            this.suspendedVideoSrc = curSrc;
            this.suspendedVideoTime = this.activeVideo.currentTime || 0;
            this.activeVideo.removeAttribute('src');
            this.activeVideo.load();
          }
        }
      } else {
        if (this.state.currentItem?.type === 'aurora') {
          this.startAurora();
        } else if (this.activeVideo && !this.isPaused) {
          if (this.suspendedVideoSrc) {
            const resumeSrc = this.suspendedVideoSrc;
            const resumeTime = this.suspendedVideoTime || 0;
            this.suspendedVideoSrc = null;
            this.activeVideo.src = resumeSrc;
            this.activeVideo.addEventListener(
              'loadedmetadata',
              () => {
                if (resumeTime > 0 && Number.isFinite(this.activeVideo?.duration)) {
                  this.activeVideo.currentTime = Math.min(resumeTime, Math.max(0, this.activeVideo.duration - 0.2));
                }
              },
              { once: true }
            );
          }
          this.activeVideo.play().catch(() => {});
        }
      }
    });
  }

  async refreshLocalItems() {
    const records = await listLocalMediaItems();
    this.state.localItems = records.map((rec) => ({
      id: `local:${rec.id}`,
      rawId: rec.id,
      title: rec.name,
      type: rec.kind,
      playable: true,
      source: 'local-db',
      blob: rec.blob,
    }));
  }

  async refreshHelper() {
    const { helperUrl } = this.getSettings();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${helperUrl}/api/wallpapers`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('Helper HTTP error');
      const data = await res.json();
      this.state.helperOnline = true;
      this.state.helperDirs = data.dirs || [];
      this.state.helperItems = (data.items || []).map((item) => ({
        ...item,
        id: `helper:${item.id}`,
        source: 'helper',
      }));
    } catch {
      this.state.helperOnline = false;
      this.state.helperDirs = [];
      this.state.helperItems = [];
    }
    this.emit();
    return this.state.helperOnline;
  }

  async refreshFolderItems(promptPermission = false) {
    if (!('showDirectoryPicker' in window)) return;
    const handle = await getFolderHandle(FOLDER_KEY);
    if (!handle) {
      this.state.folderLinked = false;
      this.state.folderNeedsPermission = false;
      this.state.folderItems = [];
      return;
    }
    this.state.folderLinked = true;
    try {
      let perm = await handle.queryPermission({ mode: 'read' });
      if (perm !== 'granted' && promptPermission) {
        perm = await handle.requestPermission({ mode: 'read' });
      }
      if (perm !== 'granted') {
        this.state.folderNeedsPermission = true;
        this.state.folderItems = [];
        this.emit();
        return;
      }
      this.state.folderNeedsPermission = false;
      this.state.folderItems = await this.scanBrowserDirectory(handle);
    } catch {
      this.state.folderNeedsPermission = true;
      this.state.folderItems = [];
    }
    this.emit();
  }

  async pickLocalDirectory() {
    if (!('showDirectoryPicker' in window)) {
      throw new Error('当前浏览器不支持文件夹授权 API');
    }
    const handle = await window.showDirectoryPicker({ mode: 'read' });
    await saveFolderHandle(FOLDER_KEY, handle);
    await this.refreshFolderItems(true);
    const first = this.state.folderItems.find((x) => x.playable);
    if (first) await this.playItem(first);
  }

  async unlinkFolder() {
    await clearFolderHandle(FOLDER_KEY);
    this.state.folderLinked = false;
    this.state.folderNeedsPermission = false;
    this.state.folderItems = [];
    this.emit();
  }

  async scanBrowserDirectory(dirHandle) {
    const items = [];
    const readPreviewUrl = async (subHandle, fileName) => {
      try {
        const fh = await subHandle.getFileHandle(fileName);
        const f = await fh.getFile();
        const url = URL.createObjectURL(f);
        this.objectUrls.push(url);
        return url;
      } catch {
        return null;
      }
    };

    for await (const [name, entry] of dirHandle.entries()) {
      if (entry.kind === 'file') {
        const ext = getExt(name);
        if (VIDEO_EXTS.has(ext) || IMAGE_EXTS.has(ext)) {
          items.push({
            id: `folder:${name}`,
            title: name.replace(/\.[^.]+$/, ''),
            type: VIDEO_EXTS.has(ext) ? 'video' : 'image',
            playable: true,
            source: 'folder',
            fileHandle: entry,
          });
        }
        continue;
      }

      if (entry.kind === 'directory') {
        try {
          const pjHandle = await entry.getFileHandle('project.json');
          const pjFile = await pjHandle.getFile();
          const meta = JSON.parse((await pjFile.text()).replace(/^\uFEFF/, ''));
          const ext = meta.file ? getExt(meta.file) : '';
          let kind = String(meta.type || '').toLowerCase();
          if (VIDEO_EXTS.has(ext)) kind = 'video';
          else if (IMAGE_EXTS.has(ext)) kind = 'image';
          else if (ext === 'html' || ext === 'htm') kind = 'web';

          let entryHandle = null;
          if (meta.file && (kind === 'video' || kind === 'image')) {
            try {
              entryHandle = await entry.getFileHandle(meta.file);
            } catch {
              entryHandle = null;
            }
          }

          let previewUrl = null;
          for (const pName of [meta.preview, 'preview.jpg', 'preview.gif', 'preview.png'].filter(Boolean)) {
            previewUrl = await readPreviewUrl(entry, pName);
            if (previewUrl) break;
          }

          items.push({
            id: `folder:${name}`,
            title: meta.title || name,
            type: kind || 'unknown',
            playable: Boolean(entryHandle),
            source: 'folder',
            fileHandle: entryHandle,
            previewUrl,
          });
        } catch {
          // Folder without project.json: scan top-level video files inside it
          for await (const [subName, subEntry] of entry.entries()) {
            if (subEntry.kind === 'file') {
              const ext = getExt(subName);
              if (VIDEO_EXTS.has(ext) || IMAGE_EXTS.has(ext)) {
                items.push({
                  id: `folder:${name}/${subName}`,
                  title: name,
                  type: VIDEO_EXTS.has(ext) ? 'video' : 'image',
                  playable: true,
                  source: 'folder',
                  fileHandle: subEntry,
                });
                break;
              }
            }
          }
        }
      }
    }
    return items.sort((a, b) => (a.playable === b.playable ? a.title.localeCompare(b.title, 'zh-CN') : a.playable ? -1 : 1));
  }

  async importLocalFiles(fileList) {
    const added = [];
    for (const file of fileList) {
      const ext = getExt(file.name);
      const isVideo = file.type.startsWith('video/') || VIDEO_EXTS.has(ext);
      const isImage = file.type.startsWith('image/') || IMAGE_EXTS.has(ext);
      if (!isVideo && !isImage) continue;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await saveLocalMediaItem({
        id,
        name: file.name.replace(/\.[^.]+$/, ''),
        kind: isVideo ? 'video' : 'image',
        blob: file,
        createdAt: Date.now(),
      });
      added.push(`local:${id}`);
    }
    await this.refreshLocalItems();
    if (added.length > 0) {
      const target = this.state.localItems.find((x) => x.id === added[0]);
      if (target) await this.playItem(target);
    }
    this.emit();
    return added.length;
  }

  async removeLocalItem(rawId) {
    await deleteLocalMediaItem(rawId);
    await this.refreshLocalItems();
    if (this.state.currentItem?.id === `local:${rawId}`) {
      await this.playItem(this.getAllPlayableItems()[0]);
    }
    this.emit();
  }

  async generateThumbnail(item) {
    if (item.previewUrl) return item.previewUrl;
    if (this.thumbCache.has(item.id)) return this.thumbCache.get(item.id);
    if (item.type === 'aurora' || item.type === 'web') return null;

    let file = null;
    try {
      if (item.source === 'local-db' && item.blob) {
        file = item.blob;
      } else if (item.source === 'folder' && item.fileHandle) {
        file = await item.fileHandle.getFile();
      }
    } catch {
      return null;
    }
    if (!file) return null;

    let thumbUrl = null;
    if (item.type === 'image') {
      try {
        const bmp = await createImageBitmap(file);
        const scale = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bmp.width * scale));
        canvas.height = Math.max(1, Math.round(bmp.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        bmp.close();
        thumbUrl = canvas.toDataURL('image/jpeg', 0.8);
      } catch {
        thumbUrl = URL.createObjectURL(file);
        this.objectUrls.push(thumbUrl);
      }
    } else if (item.type === 'video') {
      thumbUrl = await new Promise((resolve) => {
        const tempUrl = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        let settled = false;
        const done = (val) => {
          if (settled) return;
          settled = true;
          URL.revokeObjectURL(tempUrl);
          video.src = '';
          resolve(val);
        };
        const timer = setTimeout(() => done(null), 4000);
        video.addEventListener('loadeddata', () => {
          video.currentTime = Math.min(0.8, (video.duration || 1) * 0.1);
        }, { once: true });
        video.addEventListener('seeked', () => {
          clearTimeout(timer);
          try {
            const canvas = document.createElement('canvas');
            const w = 320;
            const h = Math.max(1, Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * w));
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(video, 0, 0, w, h);
            done(canvas.toDataURL('image/jpeg', 0.78));
          } catch {
            done(null);
          }
        }, { once: true });
        video.addEventListener('error', () => {
          clearTimeout(timer);
          done(null);
        }, { once: true });
        video.src = tempUrl;
      });
    }

    if (thumbUrl) {
      this.thumbCache.set(item.id, thumbUrl);
      item.previewUrl = thumbUrl;
    }
    return thumbUrl;
  }

  async resolveMediaUrl(item) {
    if (item.source === 'local-db' && item.blob) {
      const url = URL.createObjectURL(item.blob);
      this.objectUrls.push(url);
      return url;
    }
    if (item.source === 'folder' && item.fileHandle) {
      const file = await item.fileHandle.getFile();
      const url = URL.createObjectURL(file);
      this.objectUrls.push(url);
      return url;
    }
    return item.mediaUrl || item.previewUrl || null;
  }

  async playItem(item, persist = true) {
    if (!item) return;
    this.state.currentItem = item;
    this.isPaused = false;

    if (persist) {
      await this.updateSettings((draft) => {
        draft.activeWallpaperId = item.id;
      });
    }

    const nextSlotName = this.activeSlot === 'a' ? 'b' : 'a';
    const nextSlot = nextSlotName === 'a' ? this.slotA : this.slotB;
    const prevSlot = this.activeSlot === 'a' ? this.slotA : this.slotB;

    nextSlot.innerHTML = '';
    nextSlot.classList.remove('is-web', 'is-image');
    nextSlot.style.backgroundImage = '';
    this.activeVideo = null;

    if (item.type === 'aurora') {
      if (persist) {
        clearCachedPoster();
        clearCachedMeta();
      }
      clearRootPrepaint();
      this.auroraCanvas.style.display = 'block';
      if (document.visibilityState === 'visible') this.startAurora();
      resetAccentColor();
      nextSlot.classList.add('active');
      prevSlot.classList.remove('active');
      prevSlot.innerHTML = '';
      this.activeSlot = nextSlotName;
      this.emit();
      return;
    }

    // Stop Aurora RAF loop as soon as a real media wallpaper is playing
    this.stopAurora();
    this.suspendedVideoSrc = null;
    writeCachedMeta(item);

    const mediaUrl = await this.resolveMediaUrl(item);
    if (!mediaUrl) return;

    const settings = this.getSettings();
    const useDynamicAccent = settings.appearance.dynamicAccent;

    const prevUrl = this.activeMediaBlobUrl || null;
    this.activeMediaBlobUrl = mediaUrl.startsWith('blob:') ? mediaUrl : null;

    let swapped = false;
    const commitSlotSwap = () => {
      if (swapped) return;
      swapped = true;
      if (!persist) {
        nextSlot.classList.add('instant');
      } else {
        nextSlot.classList.remove('instant');
      }
      nextSlot.classList.add('active');
      prevSlot.classList.remove('active');
      setTimeout(() => {
        nextSlot.classList.remove('instant');
        clearRootPrepaint();
        if (this.activeSlot === nextSlotName) {
          prevSlot.innerHTML = '';
          prevSlot.style.backgroundImage = '';
          if (prevUrl && prevUrl !== this.activeMediaBlobUrl) {
            URL.revokeObjectURL(prevUrl);
          }
        }
      }, persist ? 950 : 80);
      this.activeSlot = nextSlotName;
      this.emit();
    };

    if (item.type === 'video') {
      const video = document.createElement('video');
      const cached = readCachedPoster();
      if (cached && cached.id === item.id && cached.src) {
        video.poster = cached.src;
      }
      video.src = mediaUrl;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.muted = Boolean(settings.muted);
      video.volume = Number(settings.volume ?? 0.35);
      video.crossOrigin = 'anonymous';
      // Keep cached poster visible on prevSlot until the first real video frame is decoded (zero black/aurora flash)
      const fallbackSwapTimer = setTimeout(commitSlotSwap, 1200);
      video.addEventListener(
        'loadeddata',
        () => {
          clearTimeout(fallbackSwapTimer);
          this.auroraCanvas.style.display = 'none';
          // Capture frame 0 immediately at t=0.00s so cached poster matches video start frame pixel-for-pixel
          const poster = captureElementPoster(video);
          if (poster) writeCachedPoster(item.id, poster, this.getSettings());
          else if (item.previewUrl) writeCachedPoster(item.id, item.previewUrl, this.getSettings());
          requestAnimationFrame(() => commitSlotSwap());
          if (useDynamicAccent) {
            setTimeout(() => extractAccentFromElement(video), 150);
          }
        },
        { once: true }
      );
      nextSlot.appendChild(video);
      this.activeVideo = video;
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    } else if (item.type === 'web') {
      const iframe = document.createElement('iframe');
      iframe.src = mediaUrl;
      iframe.sandbox = 'allow-scripts allow-same-origin allow-pointer-lock';
      nextSlot.classList.add('is-web');
      nextSlot.appendChild(iframe);
      this.auroraCanvas.style.display = 'none';
      if (item.previewUrl) writeCachedPoster(item.id, item.previewUrl, this.getSettings());
      commitSlotSwap();
    } else {
      const img = document.createElement('img');
      img.src = mediaUrl;
      img.crossOrigin = 'anonymous';
      const fallbackSwapTimer = setTimeout(commitSlotSwap, 800);
      img.addEventListener(
        'load',
        () => {
          clearTimeout(fallbackSwapTimer);
          this.auroraCanvas.style.display = 'none';
          requestAnimationFrame(() => commitSlotSwap());
          if (useDynamicAccent) extractAccentFromElement(img);
          const poster = captureElementPoster(img);
          if (poster) writeCachedPoster(item.id, poster, this.getSettings());
          else if (/^https?:\/\//i.test(mediaUrl)) writeCachedPoster(item.id, mediaUrl, this.getSettings());
        },
        { once: true }
      );
      nextSlot.classList.add('is-image');
      nextSlot.style.backgroundImage = `url("${mediaUrl}")`;
      nextSlot.appendChild(img);
    }
  }

  pickRandomItem(mode = 'all') {
    const allPlayable = this.getAllPlayableItems().filter((x) => x.playable);
    const nonBuiltin = allPlayable.filter((x) => x.source !== 'builtin');
    let pool = nonBuiltin.length > 0 ? nonBuiltin : allPlayable;

    if (mode === 'favorites') {
      const favPool = pool.filter((x) => this.isFavorite(x.id));
      if (favPool.length > 0) pool = favPool;
    }
    if (!pool.length) return null;
    if (pool.length === 1) return pool[0];

    const curId = this.state.currentItem?.id || this.getSettings().activeWallpaperId;
    const candidates = pool.filter((x) => x.id !== curId);
    const list = candidates.length > 0 ? candidates : pool;
    return list[Math.floor(Math.random() * list.length)];
  }

  playRandom(overrideMode = null) {
    const s = this.getSettings();
    const mode = overrideMode || (s.randomMode && s.randomMode !== 'off' ? s.randomMode : 'all');
    const chosen = this.pickRandomItem(mode);
    if (chosen) this.playItem(chosen);
  }

  stepWallpaper(delta) {
    const s = this.getSettings();
    if (s.randomMode === 'all' || s.randomMode === 'favorites') {
      this.playRandom(s.randomMode);
      return;
    }
    let playable = this.getAllPlayableItems().filter((x) => x.playable);
    if (s.rotateFavoritesOnly) {
      const favPlayable = playable.filter((x) => this.isFavorite(x.id));
      if (favPlayable.length > 0) playable = favPlayable;
    }
    if (playable.length <= 1) return;
    const idx = playable.findIndex((x) => x.id === this.state.currentItem?.id);
    const nextIdx = (idx + delta + playable.length) % playable.length;
    this.playItem(playable[nextIdx]);
  }

  togglePlayPause() {
    if (!this.activeVideo) return;
    if (this.activeVideo.paused) {
      this.activeVideo.play().catch(() => {});
      this.isPaused = false;
    } else {
      this.activeVideo.pause();
      this.isPaused = true;
    }
    this.emit();
  }

  async toggleMute() {
    await this.updateSettings((draft) => {
      draft.muted = !draft.muted;
    });
    const { muted, volume } = this.getSettings();
    if (this.activeVideo) {
      this.activeVideo.muted = muted;
      this.activeVideo.volume = volume;
    }
    this.emit();
  }

  setVolume(val) {
    if (this.activeVideo) {
      this.activeVideo.volume = val;
      if (val > 0 && this.activeVideo.muted && !this.getSettings().muted) {
        this.activeVideo.muted = false;
      }
    }
  }

  configureAutoRotate() {
    if (this.rotateTimer) {
      clearInterval(this.rotateTimer);
      this.rotateTimer = null;
    }
    const mins = Number(this.getSettings().autoRotateMinutes || 0);
    if (mins > 0) {
      this.rotateTimer = setInterval(() => this.stepWallpaper(1), mins * 60 * 1000);
    }
  }

  stopAurora() {
    if (this.auroraRaf) {
      cancelAnimationFrame(this.auroraRaf);
      this.auroraRaf = null;
    }
  }

  startAurora() {
    if (this.auroraRaf) return;
    const canvas = this.auroraCanvas;
    const ctx = canvas.getContext('2d');
    let t = 0;

    const resize = () => {
      canvas.width = Math.max(320, Math.floor(window.innerWidth / 2));
      canvas.height = Math.max(180, Math.floor(window.innerHeight / 2));
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      t += 0.006;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0d0e1a';
      ctx.fillRect(0, 0, w, h);

      const blobs = [
        { x: 0.25 + Math.sin(t * 0.9) * 0.14, y: 0.35 + Math.cos(t * 0.7) * 0.12, r: 0.55, c: 'rgba(137, 180, 250, 0.28)' },
        { x: 0.72 + Math.cos(t * 0.8) * 0.16, y: 0.45 + Math.sin(t * 1.1) * 0.15, r: 0.6, c: 'rgba(203, 166, 247, 0.24)' },
        { x: 0.5 + Math.sin(t * 0.6) * 0.18, y: 0.75 + Math.cos(t * 0.9) * 0.1, r: 0.52, c: 'rgba(137, 220, 235, 0.2)' },
      ];

      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x * w, b.y * h, 0, b.x * w, b.y * h, b.r * Math.max(w, h));
        g.addColorStop(0, b.c);
        g.addColorStop(1, 'rgba(13, 14, 26, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      this.auroraRaf = requestAnimationFrame(draw);
    };
    this.auroraRaf = requestAnimationFrame(draw);
  }
}
