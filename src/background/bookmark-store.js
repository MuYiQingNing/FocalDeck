import { STORAGE_KEYS } from '../shared/constants.js';

const BOOKMARKS_BAR_ID = '1';

async function resolveFolderId(createIfMissing) {
  const folderTitle = chrome.i18n.getMessage('bookmarkFolderName') || 'FocalDeck Stages';
  const stored = await chrome.storage.local.get(STORAGE_KEYS.BOOKMARK_FOLDER_ID);
  const cachedId = stored?.[STORAGE_KEYS.BOOKMARK_FOLDER_ID];

  if (cachedId) {
    try {
      const nodes = await chrome.bookmarks.get(String(cachedId));
      if (Array.isArray(nodes) && nodes[0] && !nodes[0].url) {
        return String(nodes[0].id);
      }
    } catch {
      // Cached folder was deleted; recreate or re-locate below.
    }
  }

  try {
    const barChildren = await chrome.bookmarks.getChildren(BOOKMARKS_BAR_ID);
    const existing = barChildren.find((node) => !node.url && node.title === folderTitle);
    if (existing) {
      const id = String(existing.id);
      await chrome.storage.local.set({ [STORAGE_KEYS.BOOKMARK_FOLDER_ID]: id });
      return id;
    }
  } catch {
    return null;
  }

  if (!createIfMissing) return null;

  try {
    const created = await chrome.bookmarks.create({
      parentId: BOOKMARKS_BAR_ID,
      title: folderTitle
    });
    if (!created) return null;
    const id = String(created.id);
    await chrome.storage.local.set({ [STORAGE_KEYS.BOOKMARK_FOLDER_ID]: id });
    return id;
  } catch {
    return null;
  }
}

export async function hasManagedBookmark(url) {
  if (!url) return false;
  const folderId = await resolveFolderId(false);
  if (!folderId) return false;
  try {
    const children = await chrome.bookmarks.getChildren(folderId);
    return children.some((node) => node.url === url);
  } catch {
    return false;
  }
}

export async function addManagedBookmark(title, url) {
  if (!url) return false;
  const folderId = await resolveFolderId(true);
  if (!folderId) return false;
  try {
    const children = await chrome.bookmarks.getChildren(folderId);
    if (children.some((node) => node.url === url)) return true;
    await chrome.bookmarks.create({
      parentId: folderId,
      title: title || url,
      url
    });
    return true;
  } catch {
    return false;
  }
}

export async function removeManagedBookmark(url) {
  if (!url) return false;
  const folderId = await resolveFolderId(false);
  if (!folderId) return false;
  try {
    const children = await chrome.bookmarks.getChildren(folderId);
    const matches = children.filter((node) => node.url === url);
    if (matches.length === 0) return false;
    await Promise.allSettled(matches.map((node) => chrome.bookmarks.remove(node.id)));
    return true;
  } catch {
    return false;
  }
}
