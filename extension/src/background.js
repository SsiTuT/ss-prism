const NEWTAB_URL = chrome.runtime.getURL('newtab.html');

// Match browser-locked default new tab URLs (e.g. Quark PC Browser using chrome://new-tab-page/)
const LOCKED_NEWTAB_RE = /^(?:quark|chrome|edge|360chrome|qqbrowser):\/\/(?:newtab|new-tab-page(?:-third-party)?|startpage|home)\/?(?:\?.*)?$/i;

const redirectedTabs = new Set();

function isLockedNewTabUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return LOCKED_NEWTAB_RE.test(url.trim());
}

async function tryRedirectTab(tab, url) {
  const tabId = tab?.id;
  if (!tabId || redirectedTabs.has(tabId)) return;
  if (!url || url.startsWith(NEWTAB_URL)) return;
  if (!isLockedNewTabUrl(url)) return;

  redirectedTabs.add(tabId);
  try {
    await chrome.tabs.update(tabId, { url: NEWTAB_URL });
  } catch {
    // Fallback if host browser blocks updating privileged new-tab URL in-place
    try {
      await chrome.tabs.create({
        url: NEWTAB_URL,
        windowId: tab.windowId,
        index: typeof tab.index === 'number' ? tab.index : undefined,
        active: tab.active !== false,
      });
      await chrome.tabs.remove(tabId);
    } catch {
      // Ignore if tab already closed
    }
  } finally {
    setTimeout(() => redirectedTabs.delete(tabId), 3000);
  }
}

// Toolbar icon click -> open SsPrism directly in a new tab
if (chrome.action?.onClicked) {
  chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: NEWTAB_URL }).catch(() => {});
  });
}

// Auto-redirect newly created locked new-tab pages (e.g. Quark's chrome://new-tab-page/)
if (chrome.tabs?.onCreated) {
  chrome.tabs.onCreated.addListener((tab) => {
    if (!tab?.id) return;
    const candidate = tab.pendingUrl || tab.url || '';
    if (isLockedNewTabUrl(candidate)) {
      tryRedirectTab(tab, candidate);
    }
  });
}

if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const candidate = changeInfo.url || tab?.pendingUrl || tab?.url || '';
    if (isLockedNewTabUrl(candidate)) {
      tryRedirectTab(tab || { id: tabId }, candidate);
    }
  });
}

if (chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    redirectedTabs.delete(tabId);
  });
}
