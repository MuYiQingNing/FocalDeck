export const STORAGE_KEYS = {
  SETTINGS: 'focaldeck:settings',
  BOOKMARK_FOLDER_ID: 'focaldeck:bookmarkFolderId',
  ACTIVE_SESSIONS: 'focaldeck:activeSessions',
  PAGE_PREFIX: 'focaldeck:page:'
};

export const ALARM_NAMES = {
  RECONCILE: 'focaldeck:reconcile'
};

export const HASH_PREFIX = '#focal=';

export const MAX_SAVED_AREAS = 3;

export const PLACEMENTS = Object.freeze([
  'auto',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right'
]);

export const SIZE_PRESETS = Object.freeze([
  Object.freeze({ id: 'auto', width: 'auto', height: 'auto' }),
  Object.freeze({ id: 'compact', width: '640', height: '360' }),
  Object.freeze({ id: 'sd480', width: '854', height: '480' }),
  Object.freeze({ id: 'hd720', width: '1280', height: '720' }),
  Object.freeze({ id: 'square', width: '540', height: '540' })
]);

export function detectSizePreset(width, height) {
  const w = String(width || 'auto').toLowerCase();
  const h = String(height || 'auto').toLowerCase();
  for (const preset of SIZE_PRESETS) {
    if (preset.width === w && preset.height === h) return preset.id;
  }
  return 'custom';
}

export const DEFAULT_SETTINGS = Object.freeze({
  keepOriginalTab: false,
  restoreAsNewTab: false,
  focusPopup: true,
  hidePageBadges: false,
  placement: 'auto',
  width: 'auto',
  height: 'auto'
});

export const MESSAGE_TYPES = Object.freeze({
  // Content -> Background
  APPLY_DETACH: 'bg:applyDetach',
  RESTORE_TAB: 'bg:restoreTab',
  UNLOAD_TAB: 'bg:unloadTab',
  MARK_FULLTAB_RELOAD: 'bg:markFullTabReload',
  CHECK_POPUP_RESTORE: 'bg:checkPopupRestore',
  GET_PAGE_BADGES: 'bg:getPageBadges',
  UPDATE_SELECTOR: 'bg:updateSelector',
  SAVE_BOUNDS: 'bg:saveBounds',
  CHECK_SAVED_BOUNDS: 'bg:checkSavedBounds',
  CAPTURE_VIEWPORT: 'bg:captureViewport',
  BOOKMARK_CHECK: 'bg:bookmarkCheck',
  BOOKMARK_ADD: 'bg:bookmarkAdd',
  BOOKMARK_REMOVE: 'bg:bookmarkRemove',
  CHECK_DUPLICATE: 'bg:checkDuplicate',
  INJECT_FRAMES: 'bg:injectFrames',
  INJECT_PLAYER: 'bg:injectPlayer',
  ENSURE_RUNTIME: 'bg:ensureRuntime',
  WINDOW_MINIMIZE: 'bg:windowMinimize',
  WINDOW_RESTORE: 'bg:windowRestore',

  // Popup -> Background (serialized storage writes)
  STORAGE_SAVE_SETTINGS: 'bg:storageSaveSettings',
  STORAGE_TOGGLE_BADGE: 'bg:storageToggleBadge',
  STORAGE_DELETE_AREA: 'bg:storageDeleteArea',

  // Background / Popup -> Content
  PING: 'page:ping',
  GET_STATUS: 'page:getStatus',
  TOGGLE_PICKER: 'page:togglePicker',
  DETACH_FULL_TAB: 'page:detachFullTab',
  DETACH_PRIMARY_VIDEO: 'page:detachPrimaryVideo',
  DETACH_SELECTOR: 'page:detachSelector',
  REATTACH_FULL_TAB: 'page:reattachFullTab',
  CANCEL_DETACH: 'page:cancelDetach',
  SET_BADGES: 'page:setBadges',
  REFRESH_BADGES: 'page:refreshBadges',
  CLEAR_BADGES: 'page:clearBadges',
  PREVIEW_SHOW: 'page:previewShow',
  PREVIEW_HIDE: 'page:previewHide',
  SYNC_URL_HASH: 'page:syncUrlHash',
  SYNC_BOOKMARK_STATE: 'page:syncBookmarkState',
  SYNC_BOUNDS_STATE: 'page:syncBoundsState',
  CAPTURE_RESULT: 'page:captureResult',
  PAUSE_DUPLICATE: 'page:pauseDuplicate'
});

const WEBSTORE_BLOCK_RE = /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)(\/|$)/i;

export function isSupportedPageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  if (WEBSTORE_BLOCK_RE.test(url)) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

export function normalizePageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    }
    parsed.hash = '';
    return parsed.href;
  } catch {
    const idx = url.indexOf('#');
    return idx === -1 ? url : url.slice(0, idx);
  }
}

export function cloneDefaultSettings() {
  return { ...DEFAULT_SETTINGS };
}

export function sanitizeSettings(raw) {
  const result = cloneDefaultSettings();
  if (!raw || typeof raw !== 'object') return result;

  if (typeof raw.keepOriginalTab === 'boolean') result.keepOriginalTab = raw.keepOriginalTab;
  if (typeof raw.restoreAsNewTab === 'boolean') result.restoreAsNewTab = raw.restoreAsNewTab;
  if (typeof raw.focusPopup === 'boolean') result.focusPopup = raw.focusPopup;
  if (typeof raw.hidePageBadges === 'boolean') result.hidePageBadges = raw.hidePageBadges;
  if (PLACEMENTS.includes(raw.placement)) result.placement = raw.placement;

  for (const dim of ['width', 'height']) {
    const val = raw[dim];
    if (val === 'auto' || val === 'Auto') {
      result[dim] = 'auto';
    } else if (val !== undefined && val !== null && val !== '') {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 150) {
        result[dim] = String(Math.round(n));
      }
    }
  }
  return result;
}
