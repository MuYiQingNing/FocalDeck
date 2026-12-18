import {
  ALARM_NAMES,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  isSupportedPageUrl,
  sanitizeSettings
} from '../shared/constants.js';
import {
  deletePageArea,
  getSavedBounds,
  getSettings,
  getVisibleBadgeSelectors,
  saveSettings,
  toggleAreaBadge,
  updateAreaBounds,
  updateAreaSelector
} from '../shared/storage.js';
import {
  addManagedBookmark,
  hasManagedBookmark,
  removeManagedBookmark
} from './bookmark-store.js';
import { WindowManager } from './window-manager.js';

const MENU_IDS = Object.freeze({
  ROOT: 'focaldeck-root',
  PICK: 'focaldeck-pick',
  VIDEO: 'focaldeck-video',
  FULL_TAB: 'focaldeck-full-tab',
  RESTORE: 'focaldeck-restore'
});

const MENU_CONTEXTS = ['page', 'frame', 'selection', 'link', 'editable', 'image', 'video', 'audio'];
const RUNTIME_FILES = [
  'src/content/icons.js',
  'src/content/selector.js',
  'src/content/isolator.js',
  'src/content/picker.js',
  'src/content/overlay-ui.js'
];
const pendingRuntimeInjections = new Map();
let lastMenuInPopup = null;

function sendToTab(tabId, payload) {
  chrome.tabs.sendMessage(tabId, payload).catch(() => {});
}

async function syncContextMenus() {
  try {
    await manager.ensureReady();
    let inPopup = false;
    if (manager.sessions.size > 0) {
      const win = await chrome.windows.getLastFocused().catch(() => null);
      if (!win) return;
      inPopup = manager.isPopupWindow(win.id);
    }
    if (lastMenuInPopup === inPopup) return;
    lastMenuInPopup = inPopup;
    await Promise.allSettled([
      chrome.contextMenus.update(MENU_IDS.PICK, { enabled: !inPopup }),
      chrome.contextMenus.update(MENU_IDS.VIDEO, { enabled: !inPopup }),
      chrome.contextMenus.update(MENU_IDS.FULL_TAB, { enabled: !inPopup }),
      chrome.contextMenus.update(MENU_IDS.RESTORE, { enabled: inPopup })
    ]);
  } catch {
    // Context menus may not be mounted yet during first install
  }
}

const manager = new WindowManager(sendToTab, () => {
  syncContextMenus();
});

async function rebuildContextMenus() {
  try {
    lastMenuInPopup = null;
    await chrome.contextMenus.removeAll();
    const msg = (key, fallback) => chrome.i18n.getMessage(key) || fallback;
    chrome.contextMenus.create({
      id: MENU_IDS.ROOT,
      title: msg('extName', 'FocalDeck'),
      contexts: MENU_CONTEXTS
    });
    chrome.contextMenus.create({
      id: MENU_IDS.PICK,
      parentId: MENU_IDS.ROOT,
      title: msg('actionSelect', 'Pick focus'),
      contexts: MENU_CONTEXTS
    });
    chrome.contextMenus.create({
      id: MENU_IDS.VIDEO,
      parentId: MENU_IDS.ROOT,
      title: msg('actionQuickVideo', 'Quick-pop video'),
      contexts: MENU_CONTEXTS
    });
    chrome.contextMenus.create({
      id: MENU_IDS.FULL_TAB,
      parentId: MENU_IDS.ROOT,
      title: msg('actionFullTab', 'Full page stage'),
      contexts: MENU_CONTEXTS
    });
    chrome.contextMenus.create({
      id: MENU_IDS.RESTORE,
      parentId: MENU_IDS.ROOT,
      title: msg('actionRestore', 'Return to tab'),
      contexts: MENU_CONTEXTS
    });
    await syncContextMenus();
  } catch {
    // Ignore duplicate menu errors
  }
}

function updateActionAvailability(tab) {
  if (!tab || typeof tab.id !== 'number' || tab.id < 0) return;
  if (isSupportedPageUrl(tab.url)) {
    chrome.action.enable(tab.id).catch(() => {});
  } else {
    chrome.action.disable(tab.id).catch(() => {});
  }
}

async function injectFramesForTab(tabId, token, frameSrc) {
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null);
  if (!Array.isArray(frames)) return false;

  const subFrames = frames.filter(
    (f) => f.parentFrameId > -1 && !f.errorOccurred && !String(f.url || '').startsWith('chrome-error://')
  );
  if (subFrames.length === 0) return true;

  let targets = [];
  if (frameSrc && !frameSrc.startsWith('about:')) {
    const matched = new Set();
    for (const f of subFrames) {
      if (f.url === frameSrc) matched.add(f.frameId);
    }
    if (matched.size > 0) {
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const f of subFrames) {
          if (!matched.has(f.frameId) && matched.has(f.parentFrameId)) {
            matched.add(f.frameId);
            expanded = true;
          }
        }
      }
      targets = subFrames.filter((f) => matched.has(f.frameId));
    }
  }
  if (targets.length === 0) {
    targets = subFrames;
  }

  await Promise.allSettled(
    targets.map(async (frame) => {
      const check = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frame.frameId] },
        func: (t) => {
          window.__FocalDeckFrameToken = t;
          if (window.__FocalDeckFrameAgentLoaded) return true;
          window.__FocalDeckFrameAgentLoaded = true;
          return false;
        },
        args: [token]
      });
      if (check?.[0]?.result) return;
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frame.frameId] },
        files: ['src/content/frame-agent.js']
      });
    })
  );
  return true;
}

async function ensureTabRuntime(tabId, { includePlayer = false } = {}) {
  if (typeof tabId !== 'number' || tabId < 0) return false;
  const cacheKey = `${tabId}:${includePlayer ? 1 : 0}`;
  const inflight = pendingRuntimeInjections.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const check = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [0] },
        func: () => ({
          runtime: Boolean(window.__FocalDeckRuntimeLoaded),
          player: Boolean(window.__FocalDeckPlayerLoaded)
        })
      });
      const state = check?.[0]?.result || { runtime: false, player: false };
      const files = [];
      if (!state.runtime) files.push(...RUNTIME_FILES);
      if (includePlayer && !state.player) files.push('src/content/media-player.js');
      if (files.length === 0) return true;

      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [0] },
        files
      });
      return true;
    } catch {
      return false;
    } finally {
      pendingRuntimeInjections.delete(cacheKey);
    }
  })();

  pendingRuntimeInjections.set(cacheKey, task);
  return task;
}

async function injectPlayerIntoFrame(tabId, sender, frameUrl) {
  let frameId = typeof sender?.frameId === 'number' ? sender.frameId : -1;
  if (frameId < 0 && frameUrl) {
    const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => []);
    const found = frames.find((f) => f.url === frameUrl);
    if (found) frameId = found.frameId;
  }
  if (frameId < 0) return false;

  try {
    const check = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: () => ({
        player: Boolean(window.__FocalDeckPlayerLoaded),
        icons: Boolean(window.__FocalDeckIconsLoaded)
      })
    });
    const state = check?.[0]?.result || { player: false, icons: false };
    if (state.player) return true;
    const files = state.icons
      ? ['src/content/media-player.js']
      : ['src/content/icons.js', 'src/content/media-player.js'];
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      files
    });
    return true;
  } catch {
    return false;
  }
}

async function pushBadgesToTab(tab) {
  const [settings, selectors] = await Promise.all([
    getSettings(),
    getVisibleBadgeSelectors(tab.url)
  ]);
  sendToTab(tab.id, {
    type: MESSAGE_TYPES.SET_BADGES,
    payload: {
      selectors,
      hidden: settings.hidePageBadges
    }
  });
}

async function handlePopupMessage(message) {
  const { type, payload } = message;
  switch (type) {
    case MESSAGE_TYPES.STORAGE_SAVE_SETTINGS: {
      const saved = await saveSettings(payload?.settings);
      manager.updateCachedSettings(saved);
      return { ok: true, settings: saved };
    }
    case MESSAGE_TYPES.STORAGE_TOGGLE_BADGE: {
      const ok = await toggleAreaBadge(payload?.url, payload?.index, payload?.showBadge);
      return { ok };
    }
    case MESSAGE_TYPES.STORAGE_DELETE_AREA: {
      const ok = await deletePageArea(payload?.url, payload?.index);
      return { ok };
    }
    default:
      return { ok: false };
  }
}

async function handleTabMessage(message, sender) {
  const { type, payload } = message;
  const tab = sender.tab;

  switch (type) {
    case MESSAGE_TYPES.APPLY_DETACH: {
      const ok = await manager.detachTab(tab, payload?.selector, payload?.metrics, payload?.label || '');
      return { ok };
    }
    case MESSAGE_TYPES.RESTORE_TAB:
    case MESSAGE_TYPES.UNLOAD_TAB: {
      await manager.restoreTab(tab);
      await pushBadgesToTab(tab);
      return { ok: true };
    }
    case MESSAGE_TYPES.MARK_FULLTAB_RELOAD: {
      await manager.markFullTabReload(tab.id);
      return { ok: true };
    }
    case MESSAGE_TYPES.CHECK_POPUP_RESTORE: {
      const win = await chrome.windows.get(tab.windowId).catch(() => null);
      if (win?.type === 'popup') {
        await manager.restoreTab(tab);
      }
      return { ok: true };
    }
    case MESSAGE_TYPES.GET_PAGE_BADGES: {
      await pushBadgesToTab(tab);
      return { ok: true };
    }
    case MESSAGE_TYPES.UPDATE_SELECTOR: {
      const session = manager.getSession(tab.id);
      const nextSel = payload?.selector;
      if (session && nextSel && nextSel.toUpperCase() !== 'BODY') {
        await updateAreaSelector(tab.url, session.selector, nextSel);
        await manager.updateSessionSelector(tab.id, nextSel);
      }
      return { ok: true };
    }
    case MESSAGE_TYPES.SAVE_BOUNDS: {
      const session = manager.getSession(tab.id);
      if (session?.selector) {
        await updateAreaBounds(tab.url, session.selector, payload?.bounds ?? null);
      }
      return { ok: true };
    }
    case MESSAGE_TYPES.CHECK_SAVED_BOUNDS: {
      const bounds = await getSavedBounds(tab.url, payload?.selector);
      sendToTab(tab.id, { type: MESSAGE_TYPES.SYNC_BOUNDS_STATE, payload: { saved: Boolean(bounds) } });
      return { ok: true };
    }
    case MESSAGE_TYPES.CAPTURE_VIEWPORT: {
      let dataUrl = '';
      try {
        dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      } catch {
        dataUrl = '';
      }
      sendToTab(tab.id, { type: MESSAGE_TYPES.CAPTURE_RESULT, payload: { dataUrl } });
      return { ok: Boolean(dataUrl) };
    }
    case MESSAGE_TYPES.BOOKMARK_CHECK: {
      const bookmarked = await hasManagedBookmark(payload?.url);
      sendToTab(tab.id, { type: MESSAGE_TYPES.SYNC_BOOKMARK_STATE, payload: { bookmarked } });
      return { ok: true };
    }
    case MESSAGE_TYPES.BOOKMARK_ADD: {
      const added = await addManagedBookmark(tab.title, payload?.url);
      if (added) {
        sendToTab(tab.id, { type: MESSAGE_TYPES.SYNC_BOOKMARK_STATE, payload: { bookmarked: true } });
      }
      return { ok: added };
    }
    case MESSAGE_TYPES.BOOKMARK_REMOVE: {
      const removed = await removeManagedBookmark(payload?.url);
      if (removed) {
        sendToTab(tab.id, { type: MESSAGE_TYPES.SYNC_BOOKMARK_STATE, payload: { bookmarked: false } });
      }
      return { ok: removed };
    }
    case MESSAGE_TYPES.CHECK_DUPLICATE: {
      const session = manager.findSessionByDuplicate(tab.id);
      if (session?.selector) {
        sendToTab(tab.id, { type: MESSAGE_TYPES.PAUSE_DUPLICATE, payload: { selector: session.selector } });
      }
      return { ok: true };
    }
    case MESSAGE_TYPES.INJECT_FRAMES: {
      const ok = await injectFramesForTab(tab.id, String(payload?.token || ''), String(payload?.frameSrc || ''));
      return { ok };
    }
    case MESSAGE_TYPES.INJECT_PLAYER: {
      const ok = await injectPlayerIntoFrame(tab.id, sender, payload?.href);
      return { ok };
    }
    case MESSAGE_TYPES.ENSURE_RUNTIME: {
      const ok = await ensureTabRuntime(tab.id, { includePlayer: Boolean(payload?.includePlayer) });
      return { ok };
    }
    case MESSAGE_TYPES.WINDOW_MINIMIZE: {
      await chrome.windows.update(tab.windowId, { focused: false }).catch(() => {});
      return { ok: true };
    }
    case MESSAGE_TYPES.WINDOW_RESTORE: {
      await chrome.windows.update(tab.windowId, { focused: true, state: 'normal' }).catch(() => {});
      return { ok: true };
    }
    default:
      return { ok: false };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;
  (async () => {
    try {
      await manager.ensureReady();
      const result = sender?.tab
        ? await handleTabMessage(message, sender)
        : await handlePopupMessage(message);
      sendResponse(result);
    } catch (err) {
      console.error('FocalDeck background error:', err);
      sendResponse({ ok: false });
    }
  })();
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  rebuildContextMenus();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[STORAGE_KEYS.SETTINGS]?.newValue) return;
  manager.updateCachedSettings(sanitizeSettings(changes[STORAGE_KEYS.SETTINGS].newValue));
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  updateActionAvailability(tab);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  try {
    if ('url' in changeInfo) {
      updateActionAvailability(tab);
    }
    if (tab?.url?.startsWith('chrome://crash')) {
      await manager.ensureReady();
      if (manager.getSession(tabId)) {
        await manager.restoreTab(tab);
      }
      return;
    }
    if (changeInfo.status === 'complete' && tab) {
      await manager.ensureReady();
      if (await manager.consumeFullTabReload(tabId)) {
        await ensureTabRuntime(tabId);
        sendToTab(tabId, { type: MESSAGE_TYPES.REATTACH_FULL_TAB });
      } else if (manager.sessions.size > 0) {
        const dupSession = manager.findSessionByDuplicate(tabId);
        if (dupSession?.selector) {
          await ensureTabRuntime(tabId);
          sendToTab(tabId, {
            type: MESSAGE_TYPES.PAUSE_DUPLICATE,
            payload: { selector: dupSession.selector }
          });
        }
      }
    }
  } catch {
    // Ignore transient tab-gone errors during navigation/close
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    await manager.ensureReady();
    await manager.handleTabRemoved(tabId);
  } catch {}
});

chrome.tabs.onReplaced.addListener(async (addedTabId, removedTabId) => {
  try {
    await manager.ensureReady();
    await manager.handleTabReplaced(addedTabId, removedTabId);
  } catch {}
});

chrome.windows.onFocusChanged.addListener((winId) => {
  if (winId === chrome.windows.WINDOW_ID_NONE) return;
  syncContextMenus();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAMES.RECONCILE) {
    try {
      await manager.ensureReady();
      await manager.reconcile();
    } catch {}
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || typeof tab.id !== 'number') return;
  if (info.menuItemId === MENU_IDS.PICK) {
    await ensureTabRuntime(tab.id);
    sendToTab(tab.id, { type: MESSAGE_TYPES.TOGGLE_PICKER });
  } else if (info.menuItemId === MENU_IDS.VIDEO) {
    await ensureTabRuntime(tab.id, { includePlayer: true });
    sendToTab(tab.id, { type: MESSAGE_TYPES.DETACH_PRIMARY_VIDEO });
  } else if (info.menuItemId === MENU_IDS.FULL_TAB) {
    await ensureTabRuntime(tab.id);
    sendToTab(tab.id, { type: MESSAGE_TYPES.DETACH_FULL_TAB });
  } else if (info.menuItemId === MENU_IDS.RESTORE) {
    sendToTab(tab.id, { type: MESSAGE_TYPES.CANCEL_DETACH });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  if (!tab || typeof tab.id !== 'number' || !isSupportedPageUrl(tab.url)) return;
  if (command === 'start-pick') {
    await ensureTabRuntime(tab.id);
    sendToTab(tab.id, { type: MESSAGE_TYPES.TOGGLE_PICKER });
  } else if (command === 'separate-tab') {
    await ensureTabRuntime(tab.id);
    sendToTab(tab.id, { type: MESSAGE_TYPES.DETACH_FULL_TAB });
  } else if (command === 'restore-tab') {
    sendToTab(tab.id, { type: MESSAGE_TYPES.CANCEL_DETACH });
  }
});

// Hydrate session registry and reconcile on SW wake-up
manager.ensureReady()
  .then(() => {
    if (manager.sessions.size > 0) {
      manager.reconcile();
      syncContextMenus();
    }
  })
  .catch(() => {});
