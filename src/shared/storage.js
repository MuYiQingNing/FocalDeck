import {
  MAX_SAVED_AREAS,
  STORAGE_KEYS,
  normalizePageUrl,
  sanitizeSettings
} from './constants.js';

const areaQueues = new Map();

function enqueue(queueKey, task) {
  const prev = areaQueues.get(queueKey) ?? Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(() => task());
  const tail = next.finally(() => {
    if (areaQueues.get(queueKey) === tail) {
      areaQueues.delete(queueKey);
    }
  });
  areaQueues.set(queueKey, tail);
  return next;
}

function pageStorageKey(url) {
  const normalized = normalizePageUrl(url);
  return normalized ? `${STORAGE_KEYS.PAGE_PREFIX}${normalized}` : '';
}

function sanitizeBounds(bounds) {
  if (!bounds || typeof bounds !== 'object') return null;
  const left = Number(bounds.left);
  const top = Number(bounds.top);
  const width = Number(bounds.width);
  const height = Number(bounds.height);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    return null;
  }
  const clean = {
    width: Math.round(width),
    height: Math.round(height)
  };
  if (Number.isFinite(left)) clean.left = Math.round(left);
  if (Number.isFinite(top)) clean.top = Math.round(top);
  return clean;
}

function sanitizeAreaList(raw) {
  if (!Array.isArray(raw)) return [];
  const list = [];
  for (const item of raw) {
    if (!item || typeof item.selector !== 'string' || !item.selector.trim()) continue;
    if (item.selector.trim().toUpperCase() === 'BODY') continue;
    list.push({
      selector: item.selector,
      label: typeof item.label === 'string' ? item.label : '',
      showBadge: item.showBadge !== false,
      bounds: sanitizeBounds(item.bounds)
    });
  }
  return list.slice(-MAX_SAVED_AREAS);
}

export async function getSettings() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return sanitizeSettings(res?.[STORAGE_KEYS.SETTINGS]);
}

export function saveSettings(nextSettings) {
  const clean = sanitizeSettings(nextSettings);
  return enqueue(STORAGE_KEYS.SETTINGS, async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: clean });
    return clean;
  });
}

export async function getPageAreas(url) {
  const key = pageStorageKey(url);
  if (!key) return [];
  const res = await chrome.storage.local.get(key);
  return sanitizeAreaList(res?.[key]);
}

export async function getVisibleBadgeSelectors(url) {
  const areas = await getPageAreas(url);
  return areas.filter((item) => item.showBadge).map((item) => item.selector);
}

export async function getSavedBounds(url, selector) {
  if (!selector) return null;
  const areas = await getPageAreas(url);
  const match = areas.find((item) => item.selector === selector);
  return match?.bounds ?? null;
}

export function upsertPageArea(url, selector, label = '') {
  if (!selector || selector.trim().toUpperCase() === 'BODY') {
    return Promise.resolve([]);
  }
  const key = pageStorageKey(url);
  if (!key) return Promise.resolve([]);

  return enqueue(key, async () => {
    const res = await chrome.storage.local.get(key);
    const list = sanitizeAreaList(res?.[key]);
    const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 48) : '';
    const existing = list.find((item) => item.selector === selector);
    if (existing) {
      if (cleanLabel && !existing.label) {
        existing.label = cleanLabel;
        await chrome.storage.local.set({ [key]: list });
      }
      return list;
    }
    while (list.length >= MAX_SAVED_AREAS) {
      list.shift();
    }
    list.push({
      selector,
      label: cleanLabel,
      showBadge: true,
      bounds: null
    });
    await chrome.storage.local.set({ [key]: list });
    return list;
  });
}

export function updateAreaSelector(url, oldSelector, newSelector) {
  if (!oldSelector || !newSelector || newSelector.trim().toUpperCase() === 'BODY') {
    return Promise.resolve(false);
  }
  const key = pageStorageKey(url);
  if (!key) return Promise.resolve(false);

  return enqueue(key, async () => {
    const res = await chrome.storage.local.get(key);
    const list = sanitizeAreaList(res?.[key]);
    const idx = list.findIndex((item) => item.selector === oldSelector);
    if (idx === -1) return false;
    list[idx].selector = newSelector;
    await chrome.storage.local.set({ [key]: list });
    return true;
  });
}

export function updateAreaBounds(url, selector, bounds) {
  if (!selector) return Promise.resolve(false);
  const key = pageStorageKey(url);
  if (!key) return Promise.resolve(false);

  return enqueue(key, async () => {
    const res = await chrome.storage.local.get(key);
    const list = sanitizeAreaList(res?.[key]);
    const idx = list.findIndex((item) => item.selector === selector);
    if (idx === -1) return false;
    list[idx].bounds = sanitizeBounds(bounds);
    await chrome.storage.local.set({ [key]: list });
    return true;
  });
}

export function toggleAreaBadge(url, index, showBadge) {
  const idx = Number(index);
  const key = pageStorageKey(url);
  if (!key || !Number.isInteger(idx) || idx < 0) return Promise.resolve(false);

  return enqueue(key, async () => {
    const res = await chrome.storage.local.get(key);
    const list = sanitizeAreaList(res?.[key]);
    if (idx >= list.length) return false;
    list[idx].showBadge = Boolean(showBadge);
    await chrome.storage.local.set({ [key]: list });
    return true;
  });
}

export function deletePageArea(url, index) {
  const idx = Number(index);
  const key = pageStorageKey(url);
  if (!key || !Number.isInteger(idx) || idx < 0) return Promise.resolve(false);

  return enqueue(key, async () => {
    const res = await chrome.storage.local.get(key);
    const list = sanitizeAreaList(res?.[key]);
    if (idx >= list.length) return false;
    list.splice(idx, 1);
    if (list.length === 0) {
      await chrome.storage.local.remove(key);
    } else {
      await chrome.storage.local.set({ [key]: list });
    }
    return true;
  });
}
