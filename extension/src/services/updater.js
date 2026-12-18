const REPO = 'SsiTuT/ss-prism';
const CACHE_KEY = 'ssprism_update_cache_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function getCurrentVersion() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
      return chrome.runtime.getManifest().version || '1.0.0';
    }
  } catch {
    // Fallback
  }
  return '1.0.0';
}

export function compareSemver(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export async function checkForUpdates(force = false) {
  const currentVersion = getCurrentVersion();

  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.checkedAt < CACHE_TTL_MS) {
        return {
          ...cached,
          currentVersion,
          hasUpdate: compareSemver(cached.latestVersion, currentVersion) > 0,
        };
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 404) {
      return { ok: true, currentVersion, latestVersion: currentVersion, hasUpdate: false, releaseUrl: `https://github.com/${REPO}/releases`, notes: '' };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const latestVersion = String(data.tag_name || currentVersion).replace(/^v/i, '');
    const result = {
      ok: true,
      checkedAt: Date.now(),
      currentVersion,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseUrl: data.html_url || `https://github.com/${REPO}/releases`,
      notes: String(data.body || '').slice(0, 400),
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(result));
    return result;
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: `https://github.com/${REPO}/releases`,
      error: err.message,
    };
  }
}
