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
    this.startAurora();
    await Promise.all([
      this.refreshLocalItems(),
      this.refreshFolderItems(false),
      this.refreshHelper(),
    ]);

    const settings = this.getSettings();
    let initialItem = null;
    let isRandomBoot = false;
    if (settings.randomOnNewTab && settings.randomMode && settings.randomMode !== 'off') {
      initialItem = this.pickRandomItem(settings.randomMode);
      isRandomBoot = Boolean(initialItem);
    }
    if (!initialItem) {
      const targetId = settings.activeWallpaperId || 'builtin:aurora';
      initialItem = this.getAllPlayableItems().find((x) => x.id === targetId && x.playable);
    }
    const chosen = initialItem || this.getAllPlayableItems()[0];
    await this.playItem(chosen, false);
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
        if (this.activeVideo && !this.activeVideo.paused) {
          this.activeVideo.pause();
        }
      } else {
        if (this.state.currentItem?.type === 'aurora') {
          this.startAurora();
        } else if (this.activeVideo && !this.isPaused) {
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
      const timer = setTimeout(() => controller.abort(), 1600);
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

    const mediaUrl = await this.resolveMediaUrl(item);
    if (!mediaUrl) return;

    const settings = this.getSettings();
    const useDynamicAccent = settings.appearance.dynamicAccent;

    if (item.type === 'video') {
      const video = document.createElement('video');
      video.src = mediaUrl;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.muted = Boolean(settings.muted);
      video.volume = Number(settings.volume ?? 0.35);
      video.crossOrigin = 'anonymous';
      video.addEventListener(
        'loadeddata',
        () => {
          this.auroraCanvas.style.display = 'none';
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
    } else {
      const img = document.createElement('img');
      img.src = mediaUrl;
      img.crossOrigin = 'anonymous';
      img.addEventListener(
        'load',
        () => {
          this.auroraCanvas.style.display = 'none';
          if (useDynamicAccent) extractAccentFromElement(img);
        },
        { once: true }
      );
      nextSlot.classList.add('is-image');
      nextSlot.style.backgroundImage = `url("${mediaUrl}")`;
      nextSlot.appendChild(img);
    }

    const prevUrl = this.activeMediaBlobUrl || null;
    this.activeMediaBlobUrl = mediaUrl.startsWith('blob:') ? mediaUrl : null;

    // On initial page boot (persist === false), show wallpaper immediately so backdrop-filter glass blurs on frame 1
    if (!persist) {
      nextSlot.classList.add('instant');
    } else {
      nextSlot.classList.remove('instant');
    }

    nextSlot.classList.add('active');
    prevSlot.classList.remove('active');
    setTimeout(() => {
      nextSlot.classList.remove('instant');
      if (this.activeSlot === nextSlotName) {
        prevSlot.innerHTML = '';
        if (prevUrl && prevUrl !== this.activeMediaBlobUrl) {
          URL.revokeObjectURL(prevUrl);
        }
      }
    }, persist ? 950 : 60);
    this.activeSlot = nextSlotName;
    this.emit();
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
