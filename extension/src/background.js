const NEWTAB_URL = chrome.runtime.getURL('newtab.html');

// Match browser-locked default new tab URLs (e.g. Quark PC Browser using chrome://new-tab-page/)
const LOCKED_NEWTAB_RE = /^(?:quark|chrome|edge|360chrome|qqbrowser):\/\/(?:newtab|new-tab-page(?:-third-party)?|startpage|home)\/?(?:\?.*)?$/i;

// Track tabs created in the last few seconds so we never hijack manual navigation later
const freshTabs = new Map();
const redirectedTabs = new Set();

function isLockedNewTabUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return LOCKED_NEWTAB_RE.test(url.trim());
}

function tryRedirectTab(tabId, url) {
  if (!tabId || redirectedTabs.has(tabId)) return;
  if (!url || url.startsWith(NEWTAB_URL)) return;
  if (!isLockedNewTabUrl(url)) return;

  redirectedTabs.add(tabId);
  freshTabs.delete(tabId);
  chrome.tabs.update(tabId, { url: NEWTAB_URL }).catch(() => {});
  setTimeout(() => redirectedTabs.delete(tabId), 5000);
}

// Toolbar icon click -> open SsPrism directly in a new tab
if (chrome.action?.onClicked) {
  chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: NEWTAB_URL }).catch(() => {});
  });
}

// Auto-redirect newly created tabs when the host browser blocks chrome_url_overrides.newtab
if (chrome.tabs?.onCreated) {
  chrome.tabs.onCreated.addListener((tab) => {
    if (!tab?.id || tab.openerTabId) return;
    const candidate = tab.pendingUrl || tab.url || '';
    if (isLockedNewTabUrl(candidate)) {
      tryRedirectTab(tab.id, candidate);
      return;
    }
    // Some Chromium forks populate the new-tab URL asynchronously right after onCreated
    if (!candidate || candidate === 'about:blank') {
      freshTabs.set(tab.id, Date.now());
      setTimeout(() => freshTabs.delete(tab.id), 2500);
    }
  });
}

if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const createdAt = freshTabs.get(tabId);
    if (!createdAt) return;
    if (Date.now() - createdAt > 2500) {
      freshTabs.delete(tabId);
      return;
    }
    const candidate = changeInfo.url || tab?.pendingUrl || tab?.url || '';
    if (candidate && candidate !== 'about:blank') {
      if (isLockedNewTabUrl(candidate)) {
        tryRedirectTab(tabId, candidate);
      } else {
        freshTabs.delete(tabId);
      }
    }
  });
}

if (chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    freshTabs.delete(tabId);
    redirectedTabs.delete(tabId);
  });
}
