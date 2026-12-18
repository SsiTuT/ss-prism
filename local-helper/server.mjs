import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '127.0.0.1';
const PORT = Number(process.env.PRISM_HELPER_PORT || 43196);
const CONFIG_PATH = path.join(__dirname, 'helper-config.json');
const VERSION = '1.0.0';

const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogv']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      return {
        extraDirs: Array.isArray(parsed.extraDirs) ? parsed.extraDirs : [],
      };
    }
  } catch {
    // Fallback to empty config on parse error
  }
  return { extraDirs: [] };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function detectSteamPaths() {
  const candidates = new Set();

  if (process.platform === 'win32') {
    const regQueries = [
      'reg query "HKCU\\Software\\Valve\\Steam" /v SteamPath',
      'reg query "HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam" /v InstallPath',
      'reg query "HKLM\\SOFTWARE\\Valve\\Steam" /v InstallPath',
    ];
    for (const cmd of regQueries) {
      try {
        const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        const match = out.match(/REG_SZ\s+(.+)/i);
        if (match && match[1]) {
          candidates.add(path.normalize(match[1].trim()));
        }
      } catch {
        // Ignore missing registry keys
      }
    }

    for (const drive of ['C:', 'D:', 'E:', 'F:', 'G:']) {
      candidates.add(path.join(drive, 'Program Files (x86)', 'Steam'));
      candidates.add(path.join(drive, 'Program Files', 'Steam'));
      candidates.add(path.join(drive, 'Steam'));
      candidates.add(path.join(drive, 'SteamLibrary'));
    }
  } else if (process.platform === 'darwin') {
    candidates.add(path.join(os.homedir(), 'Library', 'Application Support', 'Steam'));
  } else {
    candidates.add(path.join(os.homedir(), '.local', 'share', 'Steam'));
    candidates.add(path.join(os.homedir(), '.steam', 'steam'));
    candidates.add(path.join(os.homedir(), '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'));
    candidates.add(path.join(os.homedir(), 'snap', 'steam', 'common', '.local', 'share', 'Steam'));
  }

  const libraryRoots = new Map();
  const addLibraryRoot = (dir) => {
    const normalized = path.normalize(dir);
    const key = process.platform === 'win32' ? normalized.toLowerCase() : normalized;
    if (!libraryRoots.has(key)) {
      libraryRoots.set(key, normalized);
    }
  };

  for (const base of candidates) {
    if (!fs.existsSync(base)) continue;
    addLibraryRoot(base);

    const vdfPath = path.join(base, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(vdfPath)) {
      try {
        const vdf = fs.readFileSync(vdfPath, 'utf8');
        const regex = /"path"\s+"([^"]+)"/g;
        let m;
        while ((m = regex.exec(vdf)) !== null) {
          const libPath = path.normalize(m[1].replace(/\\\\/g, '\\'));
          if (fs.existsSync(libPath)) {
            addLibraryRoot(libPath);
          }
        }
      } catch {
        // Ignore unreadable vdf
      }
    }
  }

  const wallpaperDirs = [];
  for (const root of libraryRoots.values()) {
    const workshopDir = path.join(root, 'steamapps', 'workshop', 'content', '431960');
    if (fs.existsSync(workshopDir)) {
      wallpaperDirs.push({ path: workshopDir, source: 'workshop' });
    }
    const defaultProjDir = path.join(
      root,
      'steamapps',
      'common',
      'wallpaper_engine',
      'projects',
      'defaultprojects'
    );
    if (fs.existsSync(defaultProjDir)) {
      wallpaperDirs.push({ path: defaultProjDir, source: 'default' });
    }
    const myProjDir = path.join(
      root,
      'steamapps',
      'common',
      'wallpaper_engine',
      'projects',
      'myprojects'
    );
    if (fs.existsSync(myProjDir)) {
      wallpaperDirs.push({ path: myProjDir, source: 'myprojects' });
    }
  }

  return wallpaperDirs;
}

function findFirstVideoInDir(dirPath) {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && VIDEO_EXTS.has(path.extname(entry.name).toLowerCase())) {
        return entry.name;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

function findPreviewInDir(dirPath, declaredPreview) {
  if (declaredPreview) {
    const full = path.join(dirPath, declaredPreview);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return declaredPreview;
    }
  }
  for (const name of ['preview.jpg', 'preview.gif', 'preview.png', 'preview.webp']) {
    const full = path.join(dirPath, name);
    if (fs.existsSync(full)) return name;
  }
  return null;
}

function scanDirectory(dirPath, source, itemsMap) {
  if (!fs.existsSync(dirPath)) return;
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    // Case 1: Plain video/image files inside a user custom folder
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (VIDEO_EXTS.has(ext) || IMAGE_EXTS.has(ext)) {
        const id = Buffer.from(fullPath).toString('base64url');
        const isVideo = VIDEO_EXTS.has(ext);
        itemsMap.set(id, {
          id,
          title: path.basename(entry.name, ext),
          type: isVideo ? 'video' : 'image',
          playable: true,
          source,
          folderPath: dirPath,
          entryFile: entry.name,
          previewFile: isVideo ? null : entry.name,
          tags: [],
          sizeBytes: fs.statSync(fullPath).size,
        });
      }
      continue;
    }

    if (!entry.isDirectory()) continue;

    // Case 2: Wallpaper Engine project directory with project.json
    const projectJsonPath = path.join(fullPath, 'project.json');
    if (fs.existsSync(projectJsonPath)) {
      try {
        const raw = fs.readFileSync(projectJsonPath, 'utf8').replace(/^\uFEFF/, '');
        const meta = JSON.parse(raw);
        const rawType = String(meta.type || '').toLowerCase();
        let entryFile = meta.file || null;
        let normalizedType = rawType || 'unknown';

        if (!entryFile && rawType === 'video') {
          entryFile = findFirstVideoInDir(fullPath);
        }

        if (entryFile) {
          const ext = path.extname(entryFile).toLowerCase();
          if (VIDEO_EXTS.has(ext)) normalizedType = 'video';
          else if (ext === '.html' || ext === '.htm') normalizedType = 'web';
          else if (IMAGE_EXTS.has(ext)) normalizedType = 'image';
        }

        const fullEntry = entryFile ? path.join(fullPath, entryFile) : null;
        const entryExists = fullEntry && fs.existsSync(fullEntry);
        const playable =
          Boolean(entryExists) &&
          (normalizedType === 'video' || normalizedType === 'web' || normalizedType === 'image');

        const previewFile = findPreviewInDir(fullPath, meta.preview);
        const id = Buffer.from(fullPath).toString('base64url');

        itemsMap.set(id, {
          id,
          workshopId: entry.name,
          title: meta.title || entry.name,
          type: normalizedType,
          playable,
          source,
          folderPath: fullPath,
          entryFile: entryExists ? entryFile : null,
          previewFile,
          tags: Array.isArray(meta.tags) ? meta.tags : [],
          sizeBytes: entryExists ? fs.statSync(fullEntry).size : 0,
        });
      } catch {
        // Ignore malformed project.json
      }
      continue;
    }

    // Case 3: Subfolder with raw video file
    const rawVideo = findFirstVideoInDir(fullPath);
    if (rawVideo) {
      const fullVideo = path.join(fullPath, rawVideo);
      const id = Buffer.from(fullPath).toString('base64url');
      itemsMap.set(id, {
        id,
        title: entry.name,
        type: 'video',
        playable: true,
        source,
        folderPath: fullPath,
        entryFile: rawVideo,
        previewFile: findPreviewInDir(fullPath, null),
        tags: [],
        sizeBytes: fs.statSync(fullVideo).size,
      });
    }
  }
}

let cachedScan = {
  scannedAt: 0,
  dirs: [],
  items: [],
  byId: new Map(),
};

function runScan() {
  const cfg = loadConfig();
  const detected = detectSteamPaths();
  const allDirs = [...detected];

  for (const dir of cfg.extraDirs) {
    if (dir && fs.existsSync(dir)) {
      allDirs.push({ path: path.normalize(dir), source: 'custom' });
    }
  }

  const itemsMap = new Map();
  for (const d of allDirs) {
    scanDirectory(d.path, d.source, itemsMap);
  }

  const items = Array.from(itemsMap.values()).sort((a, b) => {
    if (a.playable !== b.playable) return a.playable ? -1 : 1;
    return a.title.localeCompare(b.title, 'zh-CN');
  });

  cachedScan = {
    scannedAt: Date.now(),
    dirs: allDirs,
    items,
    byId: itemsMap,
  };
  return cachedScan;
}

function getScan() {
  if (Date.now() - cachedScan.scannedAt > 60_000 || cachedScan.scannedAt === 0) {
    return runScan();
  }
  return cachedScan;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function streamFile(req, res, filePath) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
    res.end('Not found');
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, {
        'Content-Range': `bytes */${stat.size}`,
        'Access-Control-Allow-Origin': '*',
      });
      res.end();
      return;
    }

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
  });
  fs.createReadStream(filePath).pipe(res);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function safeJoin(rootDir, relPath) {
  const normalizedRoot = path.resolve(rootDir);
  const target = path.resolve(normalizedRoot, relPath);
  if (target !== normalizedRoot && !target.startsWith(normalizedRoot + path.sep)) {
    return null;
  }
  return target;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    const scan = getScan();
    const cfg = loadConfig();
    sendJson(res, 200, {
      ok: true,
      version: VERSION,
      platform: process.platform,
      port: PORT,
      dirs: scan.dirs,
      extraDirs: cfg.extraDirs,
      totalCount: scan.items.length,
      playableCount: scan.items.filter((x) => x.playable).length,
    });
    return;
  }

  if (pathname === '/api/wallpapers') {
    const scan = getScan();
    const list = scan.items.map((item) => ({
      id: item.id,
      workshopId: item.workshopId || null,
      title: item.title,
      type: item.type,
      playable: item.playable,
      source: item.source,
      tags: item.tags,
      sizeBytes: item.sizeBytes,
      previewUrl: item.previewFile ? `http://${HOST}:${PORT}/api/preview/${item.id}` : null,
      mediaUrl:
        item.playable && item.entryFile
          ? item.type === 'web'
            ? `http://${HOST}:${PORT}/api/web/${item.id}/${item.entryFile}`
            : `http://${HOST}:${PORT}/api/media/${item.id}`
          : null,
    }));
    sendJson(res, 200, { ok: true, dirs: scan.dirs, items: list });
    return;
  }

  if (pathname === '/api/rescan' && req.method === 'POST') {
    const scan = runScan();
    sendJson(res, 200, {
      ok: true,
      totalCount: scan.items.length,
      playableCount: scan.items.filter((x) => x.playable).length,
    });
    return;
  }

  if (pathname === '/api/config' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const extraDirs = Array.isArray(body.extraDirs)
        ? body.extraDirs.map((d) => String(d).trim()).filter(Boolean)
        : [];
      saveConfig({ extraDirs });
      const scan = runScan();
      sendJson(res, 200, {
        ok: true,
        extraDirs,
        totalCount: scan.items.length,
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  if (pathname.startsWith('/api/preview/')) {
    const id = pathname.slice('/api/preview/'.length);
    const item = getScan().byId.get(id);
    if (!item || !item.previewFile) {
      res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
      res.end('No preview');
      return;
    }
    const target = safeJoin(item.folderPath, item.previewFile);
    if (!target) {
      res.writeHead(403, { 'Access-Control-Allow-Origin': '*' });
      res.end('Forbidden');
      return;
    }
    streamFile(req, res, target);
    return;
  }

  if (pathname.startsWith('/api/media/')) {
    const id = pathname.slice('/api/media/'.length);
    const item = getScan().byId.get(id);
    if (!item || !item.entryFile) {
      res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
      res.end('No media');
      return;
    }
    const target = safeJoin(item.folderPath, item.entryFile);
    if (!target) {
      res.writeHead(403, { 'Access-Control-Allow-Origin': '*' });
      res.end('Forbidden');
      return;
    }
    streamFile(req, res, target);
    return;
  }

  if (pathname.startsWith('/api/web/')) {
    const rest = pathname.slice('/api/web/'.length);
    const slashIdx = rest.indexOf('/');
    const id = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
    const rel = slashIdx === -1 ? 'index.html' : decodeURIComponent(rest.slice(slashIdx + 1));
    const item = getScan().byId.get(id);
    if (!item) {
      res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
      res.end('Not found');
      return;
    }
    const target = safeJoin(item.folderPath, rel || item.entryFile || 'index.html');
    if (!target) {
      res.writeHead(403, { 'Access-Control-Allow-Origin': '*' });
      res.end('Forbidden');
      return;
    }
    streamFile(req, res, target);
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Route not found' });
});

runScan();
server.listen(PORT, HOST, () => {
  console.log(`[SsPrism Helper v${VERSION}] listening on http://${HOST}:${PORT}`);
  console.log(`[SsPrism Helper] detected ${cachedScan.dirs.length} directory(s), ${cachedScan.items.length} item(s)`);
});
