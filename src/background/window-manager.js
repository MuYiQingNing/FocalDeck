import {
  ALARM_NAMES,
  HASH_PREFIX,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  cloneDefaultSettings
} from '../shared/constants.js';
import { getSavedBounds, getSettings, upsertPageArea } from '../shared/storage.js';

export class WindowManager {
  constructor(sendToTab, onStateChange) {
    this.sendToTab = sendToTab;
    this.onStateChange = onStateChange;
    this.settings = cloneDefaultSettings();
    this.sessions = new Map(); // tabId -> { tabId, selector, originWinId, popupWinId, dupTabId }
    this.reloadFullTabs = new Set();
    this._readyPromise = null;
  }

  async ensureReady() {
    if (!this._readyPromise) {
      this._readyPromise = this._hydrate();
    }
    await this._readyPromise;
  }

  async _hydrate() {
    const [settings, saved] = await Promise.all([
      getSettings(),
      chrome.storage.session.get(STORAGE_KEYS.ACTIVE_SESSIONS)
    ]);
    this.settings = settings;
    const data = saved?.[STORAGE_KEYS.ACTIVE_SESSIONS];
    if (data && typeof data === 'object') {
      if (Array.isArray(data.sessions)) {
        for (const item of data.sessions) {
          if (item && typeof item.tabId === 'number') {
            this.sessions.set(item.tabId, {
              tabId: item.tabId,
              selector: typeof item.selector === 'string' ? item.selector : '',
              originWinId: Number(item.originWinId) || 0,
              popupWinId: Number(item.popupWinId) || 0,
              dupTabId: Number(item.dupTabId) || 0
            });
          }
        }
      }
      if (Array.isArray(data.reloadFullTabs)) {
        for (const id of data.reloadFullTabs) {
          if (typeof id === 'number') this.reloadFullTabs.add(id);
        }
      }
    }
    if (this.sessions.size > 0) {
      await this._ensureReconcileAlarm();
    }
  }

  async _persist() {
    const payload = {
      sessions: Array.from(this.sessions.values()),
      reloadFullTabs: Array.from(this.reloadFullTabs)
    };
    try {
      await chrome.storage.session.set({ [STORAGE_KEYS.ACTIVE_SESSIONS]: payload });
    } catch {
      // Ignore transient session write errors
    }
  }

  async _ensureReconcileAlarm() {
    const existing = await chrome.alarms.get(ALARM_NAMES.RECONCILE);
    if (!existing) {
      chrome.alarms.create(ALARM_NAMES.RECONCILE, { periodInMinutes: 1 });
    }
  }

  async _clearReconcileAlarmIfIdle() {
    if (this.sessions.size === 0) {
      await chrome.alarms.clear(ALARM_NAMES.RECONCILE);
    }
  }

  updateCachedSettings(nextSettings) {
    this.settings = nextSettings;
  }

  getSession(tabId) {
    return this.sessions.get(tabId) ?? null;
  }

  isPopupWindow(windowId) {
    for (const session of this.sessions.values()) {
      if (session.popupWinId === windowId) return true;
    }
    return false;
  }

  findSessionByDuplicate(dupTabId) {
    for (const session of this.sessions.values()) {
      if (session.dupTabId === dupTabId) return session;
    }
    return null;
  }

  async updateSessionSelector(tabId, newSelector) {
    const session = this.sessions.get(tabId);
    if (!session) return;
    session.selector = newSelector;
    await this._persist();
  }

  async markFullTabReload(tabId) {
    this.reloadFullTabs.add(tabId);
    await this._persist();
  }

  async consumeFullTabReload(tabId) {
    if (!this.reloadFullTabs.has(tabId)) return false;
    this.reloadFullTabs.delete(tabId);
    await this._persist();
    return true;
  }

  async detachTab(tab, selector, metrics, label = '') {
    if (!tab || typeof tab.id !== 'number') return false;
    if (this.sessions.has(tab.id)) return false;

    const tabId = tab.id;
    const cleanSelector = typeof selector === 'string' ? selector : '';
    const session = {
      tabId,
      selector: cleanSelector,
      originWinId: tab.windowId,
      popupWinId: 0,
      dupTabId: 0
    };
    this.sessions.set(tabId, session);
    const rollbackCtx = { dupTabId: 0, placeholderWinId: 0 };

    try {
      const [liveTab, initialWin, initialTabs, savedBounds] = await Promise.all([
        chrome.tabs.get(tabId),
        chrome.windows.get(tab.windowId).catch(() => null),
        chrome.tabs.query({ windowId: tab.windowId }).catch(() => []),
        cleanSelector ? getSavedBounds(tab.url, cleanSelector) : Promise.resolve(null)
      ]);
      const originWin = (initialWin && initialWin.id === liveTab.windowId)
        ? initialWin
        : await chrome.windows.get(liveTab.windowId);
      if (!originWin || originWin.type === 'popup') {
        await this._rollbackDetach(tabId, true, rollbackCtx);
        return false;
      }

      if (
        this.settings.keepOriginalTab &&
        originWin.type === 'normal' &&
        liveTab.url &&
        !liveTab.url.includes(HASH_PREFIX)
      ) {
        const dupTab = await chrome.tabs.duplicate(tabId);
        if (dupTab && typeof dupTab.id === 'number') {
          rollbackCtx.dupTabId = dupTab.id;
          session.dupTabId = dupTab.id;
        }
      }

      if (!rollbackCtx.dupTabId) {
        const tabsInOrigin = liveTab.windowId === tab.windowId && initialTabs.length > 0
          ? initialTabs
          : await chrome.tabs.query({ windowId: originWin.id });
        if (tabsInOrigin.length === 1) {
          const placeholderWin = await chrome.windows.create({
            left: originWin.left,
            top: originWin.top,
            width: originWin.width,
            height: originWin.height,
            focused: false,
            incognito: originWin.incognito
          });
          if (placeholderWin && typeof placeholderWin.id === 'number') {
            rollbackCtx.placeholderWinId = placeholderWin.id;
            session.originWinId = placeholderWin.id;
          }
        }
      }

      const createOpts = this._computeWindowBounds(originWin, metrics, savedBounds, tabId);
      const popupWin = await chrome.windows.create(createOpts);
      if (!popupWin || typeof popupWin.id !== 'number') {
        await this._rollbackDetach(tabId, true, rollbackCtx);
        return false;
      }

      session.popupWinId = popupWin.id;
      this.sendToTab(tabId, { type: MESSAGE_TYPES.SYNC_URL_HASH });

      await Promise.all([
        this._persist(),
        this._ensureReconcileAlarm(),
        cleanSelector && cleanSelector.toUpperCase() !== 'BODY'
          ? upsertPageArea(liveTab.url, cleanSelector, label)
          : Promise.resolve()
      ]);

      this.onStateChange?.();
      return true;
    } catch {
      await this._rollbackDetach(tabId, true, rollbackCtx);
      return false;
    }
  }

  _computeWindowBounds(originWin, metrics, savedBounds, tabId) {
    const rawW = Number(metrics?.width) || 0;
    const rawH = Number(metrics?.height) || 0;
    const aspect = rawW > 0 && rawH > 0 ? rawW / rawH : 1;
    let width = rawW > 150 ? Math.round(rawW) : 150;
    let height = rawH > 150 ? Math.round(rawH) : 150;
    const isFullTab = Boolean(metrics?.fullTab);

    if (this.settings.width !== 'auto') {
      const fixedW = Number(this.settings.width);
      if (Number.isFinite(fixedW) && fixedW >= 150) {
        width = Math.round(fixedW);
        if (this.settings.height === 'auto' && !isFullTab) {
          height = Math.max(150, Math.round(width / aspect));
        }
      }
    }
    if (this.settings.height !== 'auto') {
      const fixedH = Number(this.settings.height);
      if (Number.isFinite(fixedH) && fixedH >= 150) {
        height = Math.round(fixedH);
        if (this.settings.width === 'auto' && !isFullTab) {
          width = Math.max(150, Math.round(height * aspect));
        }
      }
    }

    let left;
    let top;
    if (this.settings.placement !== 'auto') {
      const avLeft = Number(metrics?.availLeft) || 0;
      const avTop = Number(metrics?.availTop) || 0;
      const avWidth = Number(metrics?.availWidth) || width;
      const avHeight = Number(metrics?.availHeight) || height;
      const isLeft = this.settings.placement.endsWith('left');
      const isTop = this.settings.placement.startsWith('top');
      left = Math.round(isLeft ? avLeft : avLeft + avWidth - width);
      top = Math.round(isTop ? avTop : avTop + avHeight - height);
    }

    if (savedBounds) {
      if (Number.isFinite(savedBounds.width)) width = savedBounds.width;
      if (Number.isFinite(savedBounds.height)) height = savedBounds.height;
      if (Number.isFinite(savedBounds.left)) left = savedBounds.left;
      if (Number.isFinite(savedBounds.top)) top = savedBounds.top;
    }

    const opts = {
      tabId,
      width,
      height,
      focused: Boolean(this.settings.focusPopup),
      type: 'popup',
      incognito: originWin.incognito
    };
    if (Number.isFinite(left)) opts.left = left;
    if (Number.isFinite(top)) opts.top = top;
    return opts;
  }

  async _rollbackDetach(tabId, notifyPage, ctx) {
    if (ctx.dupTabId) {
      await chrome.tabs.remove(ctx.dupTabId).catch(() => {});
    }
    if (ctx.placeholderWinId) {
      await chrome.windows.remove(ctx.placeholderWinId).catch(() => {});
    }
    this.sessions.delete(tabId);
    await this._persist();
    await this._clearReconcileAlarmIfIdle();
    if (notifyPage) {
      this.sendToTab(tabId, { type: MESSAGE_TYPES.CANCEL_DETACH });
    }
    this.onStateChange?.();
  }

  async restoreTab(tab) {
    if (!tab || typeof tab.id !== 'number') return;
    const session = this.sessions.get(tab.id);
    if (!session) return;

    this.sessions.delete(tab.id);
    await this._persist();
    await this._clearReconcileAlarmIfIdle();
    this.onStateChange?.();

    const shouldRemoveDup = Boolean(
      this.settings.keepOriginalTab &&
      !this.settings.restoreAsNewTab &&
      session.dupTabId > 0
    );

    const originWin = await chrome.windows.get(session.originWinId).catch(() => null);
    if (originWin) {
      let targetIndex = -1;
      if (shouldRemoveDup) {
        const dupTab = await chrome.tabs.get(session.dupTabId).catch(() => null);
        if (dupTab) {
          targetIndex = dupTab.index;
          await chrome.tabs.remove(session.dupTabId).catch(() => {});
        }
      }
      await this._moveAndActivate(session.tabId, originWin.id, targetIndex);
      return;
    }

    if (shouldRemoveDup) {
      await chrome.tabs.remove(session.dupTabId).catch(() => {});
    }

    const lastNormal = await chrome.windows
      .getLastFocused({ windowTypes: ['normal'] })
      .catch(() => null);
    if (lastNormal && lastNormal.incognito === tab.incognito) {
      await this._moveAndActivate(session.tabId, lastNormal.id, -1);
      return;
    }

    const allNormal = await chrome.windows
      .getAll({ windowTypes: ['normal'] })
      .catch(() => []);
    const sameMode = allNormal.find((w) => w.incognito === tab.incognito);
    if (sameMode) {
      await this._moveAndActivate(session.tabId, sameMode.id, -1);
      return;
    }

    await chrome.windows.create({
      tabId: session.tabId,
      focused: true,
      type: 'normal',
      state: 'maximized',
      incognito: tab.incognito
    }).catch(() => {});
  }

  async _moveAndActivate(tabId, windowId, index) {
    try {
      const moved = await chrome.tabs.move(tabId, { windowId, index });
      const movedTab = Array.isArray(moved) ? moved[0] : moved;
      if (movedTab && typeof movedTab.id === 'number') {
        await chrome.tabs.update(movedTab.id, { active: true });
      }
    } catch {
      // Tab may already have been closed by user
    }
  }

  async handleTabRemoved(tabId) {
    let changed = false;
    if (this.sessions.delete(tabId)) changed = true;
    if (this.reloadFullTabs.delete(tabId)) changed = true;
    for (const session of this.sessions.values()) {
      if (session.dupTabId === tabId) {
        session.dupTabId = 0;
        changed = true;
      }
    }
    if (changed) {
      await this._persist();
      await this._clearReconcileAlarmIfIdle();
      this.onStateChange?.();
    }
  }

  async handleTabReplaced(addedTabId, removedTabId) {
    let changed = false;
    const session = this.sessions.get(removedTabId);
    if (session) {
      this.sessions.delete(removedTabId);
      session.tabId = addedTabId;
      this.sessions.set(addedTabId, session);
      changed = true;
    }
    for (const s of this.sessions.values()) {
      if (s.dupTabId === removedTabId) {
        s.dupTabId = addedTabId;
        changed = true;
      }
    }
    if (this.reloadFullTabs.delete(removedTabId)) {
      this.reloadFullTabs.add(addedTabId);
      changed = true;
    }
    if (changed) await this._persist();
  }

  async reconcile() {
    if (this.sessions.size === 0 && this.reloadFullTabs.size === 0) {
      await this._clearReconcileAlarmIfIdle();
      return;
    }
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    const byId = new Map(allTabs.map((t) => [t.id, t]));
    let changed = false;

    for (const id of Array.from(this.reloadFullTabs)) {
      if (!byId.has(id)) {
        this.reloadFullTabs.delete(id);
        changed = true;
      }
    }

    const toProbe = [];
    for (const [tabId] of Array.from(this.sessions.entries())) {
      const tab = byId.get(tabId);
      if (!tab) {
        this.sessions.delete(tabId);
        changed = true;
      } else if (tab.status !== 'loading' && !tab.discarded) {
        toProbe.push(tabId);
      }
    }

    if (changed) {
      await this._persist();
      await this._clearReconcileAlarmIfIdle();
    }

    await Promise.allSettled(toProbe.map((tabId) => this._probeTab(tabId)));
  }

  async _probeTab(tabId) {
    const alive = await Promise.race([
      chrome.tabs.sendMessage(tabId, { type: MESSAGE_TYPES.PING }).then(() => true).catch(() => false),
      new Promise((resolve) => setTimeout(() => resolve(false), 3000))
    ]);
    if (!alive && this.sessions.delete(tabId)) {
      await this._persist();
      await this._clearReconcileAlarmIfIdle();
      this.onStateChange?.();
    }
  }
}
