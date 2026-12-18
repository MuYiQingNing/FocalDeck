(() => {
  if (window !== top) return;
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const HASH_PREFIX = '#focal=';
  const MSG = {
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
  };

  function generateToken() {
    if (typeof crypto !== 'undefined') {
      if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      if (typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      }
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function sendToBg(type, payload = {}) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type, payload }, (res) => {
        void chrome.runtime.lastError;
        resolve(res);
      });
    });
  }

  function normalizePageUrl(url) {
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

  async function readLocalPageBadgeState() {
    const norm = normalizePageUrl(window.location.href);
    if (!norm || !chrome.storage?.local) return { hidden: false, selectors: [] };
    const pageKey = `focaldeck:page:${norm}`;
    const settingsKey = 'focaldeck:settings';
    try {
      const data = await chrome.storage.local.get([settingsKey, pageKey]);
      const hidden = Boolean(data?.[settingsKey]?.hidePageBadges);
      if (hidden) return { hidden: true, selectors: [] };
      const raw = data?.[pageKey];
      if (!Array.isArray(raw) || raw.length === 0) return { hidden: false, selectors: [] };
      const selectors = [];
      for (const item of raw) {
        if (
          item &&
          typeof item.selector === 'string' &&
          item.selector.trim() &&
          item.selector.trim().toUpperCase() !== 'BODY' &&
          item.showBadge !== false
        ) {
          selectors.push(item.selector);
        }
      }
      return { hidden: false, selectors: selectors.slice(-3) };
    } catch {
      return { hidden: false, selectors: [] };
    }
  }

  function getVisibleMediaCandidates(tag, minW, minH) {
    const list = [];
    const nodes = document.getElementsByTagName(tag);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el.isConnected || el.hasAttribute('data-focal-ui')) continue;
      if (tag === 'video' && !(el.currentSrc || el.src || el.srcObject || el.readyState > 0)) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const area = rect.width * rect.height;
      let score = area;
      if (tag === 'video' && !el.paused) score *= 2;
      list.push({ el, score, width: Math.round(rect.width), height: Math.round(rect.height) });
    }
    list.sort((a, b) => b.score - a.score);
    return list;
  }

  class FrameChannel {
    constructor(handlers = {}) {
      this.handlers = handlers;
      this.targetWin = null;
      this.targetOrigin = '*';
      this.token = '';
      window.addEventListener('message', (e) => this._onMessage(e));
      document.addEventListener('fullscreenchange', () => {
        if (this.targetWin) {
          this.post('syncFullscreenIcon', { state: Boolean(document.fullscreenElement) });
        }
      });
    }

    async attach(iframeEl) {
      if (!iframeEl?.contentWindow) return;
      const token = generateToken();
      this.targetWin = iframeEl.contentWindow;
      this.targetOrigin = '*';
      this.token = token;
      await sendToBg(MSG.INJECT_FRAMES, { token, frameSrc: iframeEl.src || '' });
      if (this.token === token && this.targetWin) {
        this.post('probeMedia');
      }
    }

    post(cmd, payload) {
      if (!this.targetWin || !this.token) return;
      try {
        this.targetWin.postMessage({ focalFrameCmd: cmd, payload, token: this.token }, this.targetOrigin);
      } catch {}
    }

    teardown() {
      if (this.targetWin) this.post('teardown');
      this.targetWin = null;
      this.targetOrigin = '*';
      this.token = '';
    }

    _onMessage(event) {
      const data = event?.data;
      if (!data || typeof data !== 'object' || !('focalFrameCmd' in data)) return;
      if (!this.targetWin || event.source !== this.targetWin) return;
      if (!this.token || data.token !== this.token) return;
      event.stopImmediatePropagation();

      if (event.origin && event.origin !== 'null') {
        this.targetOrigin = event.origin;
      }

      switch (data.focalFrameCmd) {
        case 'frameReady':
          break;
        case 'mediaFound':
          this.handlers.onMediaFound?.();
          break;
        case 'mediaCleared':
          this.handlers.onMediaCleared?.();
          break;
        case 'frameIsolated':
          this.handlers.onFrameIsolated?.(true);
          break;
        case 'frameRestored':
          this.handlers.onFrameIsolated?.(false);
          break;
        case 'requestFullscreen':
          this._toggleTopFullscreen();
          break;
        case 'windowMinimize':
          sendToBg(MSG.WINDOW_MINIMIZE);
          break;
        case 'windowRestore':
          sendToBg(MSG.WINDOW_RESTORE);
          break;
      }
    }

    _toggleTopFullscreen() {
      const sync = () => this.post('syncFullscreenIcon', { state: Boolean(document.fullscreenElement) });
      if (document.fullscreenElement) {
        document.exitFullscreen().then(sync, sync);
      } else {
        (document.documentElement || document.body)?.requestFullscreen?.().then(sync, sync);
      }
    }
  }

  function isFaviconLink(node) {
    if (!node || node.nodeType !== 1 || node.tagName !== 'LINK') return false;
    const rel = String(node.getAttribute('rel') || '').toLowerCase();
    return rel.split(/\s+/).includes('icon');
  }

  class StageFaviconManager {
    constructor() {
      this.active = false;
      this._savedLinks = [];
      this._injectedLinks = [];
      this._headObserver = null;
      this._refreshTimer = null;
      this._headDebounce = null;
      this._nonce = 0;
    }

    apply({ delayRefresh = true } = {}) {
      const head = document.head || document.documentElement;
      if (!head) return;
      this.active = true;
      clearTimeout(this._refreshTimer);

      const commit = () => {
        this._refreshTimer = null;
        if (!this.active) return;
        const liveHead = document.head || document.documentElement;
        if (!liveHead) return;
        this._captureAndRemoveHostIcons(liveHead);
        this._mountStageIcons(liveHead);
        this._watchHead(liveHead);
      };

      if (delayRefresh) {
        // Defer once until popup HWND & history.replaceState settle so Windows taskbar repaints WM_SETICON a single time.
        this._refreshTimer = setTimeout(commit, 120);
      } else {
        commit();
      }
    }

    restore() {
      clearTimeout(this._refreshTimer);
      clearTimeout(this._headDebounce);
      this._refreshTimer = null;
      this._headDebounce = null;
      if (this._headObserver) {
        this._headObserver.disconnect();
        this._headObserver = null;
      }
      if (!this.active) return;
      this.active = false;

      for (const link of this._injectedLinks) {
        if (link.parentNode) link.parentNode.removeChild(link);
      }
      this._injectedLinks = [];

      const head = document.head || document.documentElement;
      if (head) {
        if (this._savedLinks.length > 0) {
          const frag = document.createDocumentFragment();
          for (const orig of this._savedLinks) {
            try {
              frag.appendChild(orig.cloneNode(true));
            } catch {}
          }
          head.appendChild(frag);
        } else {
          // Site relied on default /favicon.ico without explicit <link>; nudge Chromium to reload it.
          const fallback = document.createElement('link');
          fallback.rel = 'icon';
          fallback.href = `${location.origin}/favicon.ico`;
          head.appendChild(fallback);
          setTimeout(() => {
            if (fallback.parentNode) fallback.parentNode.removeChild(fallback);
          }, 500);
        }
      }
      this._savedLinks = [];
    }

    _rememberOriginalLink(link) {
      if (this._savedLinks.length >= 10) return;
      const href = link.getAttribute('href') || '';
      if (this._savedLinks.some((item) => (item.getAttribute('href') || '') === href)) return;
      this._savedLinks.push(link.cloneNode(true));
    }

    _captureAndRemoveHostIcons(head) {
      const links = Array.from(head.querySelectorAll('link'));
      for (const link of links) {
        if (link.hasAttribute('data-focal-favicon')) continue;
        if (!isFaviconLink(link)) continue;
        this._rememberOriginalLink(link);
        if (link.parentNode) link.parentNode.removeChild(link);
      }
    }

    _mountStageIcons(head) {
      for (const old of this._injectedLinks) {
        if (old.parentNode) old.parentNode.removeChild(old);
      }
      this._injectedLinks = [];

      const stamp = `${Date.now()}-${++this._nonce}`;
      const defs = [
        ['128x128', 'assets/icon-128.png'],
        ['48x48', 'assets/icon-48.png'],
        ['32x32', 'assets/icon-32.png'],
        ['16x16', 'assets/icon-16.png']
      ];
      for (const [sizes, asset] of defs) {
        const link = document.createElement('link');
        link.rel = 'icon';
        link.type = 'image/png';
        link.sizes = sizes;
        link.href = `${chrome.runtime.getURL(asset)}?v=${stamp}`;
        link.setAttribute('data-focal-ui', '1');
        link.setAttribute('data-focal-favicon', '1');
        head.appendChild(link);
        this._injectedLinks.push(link);
      }
    }

    _watchHead(head) {
      if (this._headObserver) return;
      this._headObserver = new MutationObserver((records) => {
        if (!this.active) return;
        let hostTouched = false;
        for (const rec of records) {
          for (const node of rec.addedNodes) {
            if (node.nodeType === 1 && !node.hasAttribute('data-focal-favicon') && isFaviconLink(node)) {
              this._rememberOriginalLink(node);
              if (node.parentNode) node.parentNode.removeChild(node);
              hostTouched = true;
            }
          }
        }
        if (hostTouched && !this._headDebounce) {
          this._headDebounce = setTimeout(() => {
            this._headDebounce = null;
            if (!this.active) return;
            const liveHead = document.head || document.documentElement;
            if (liveHead) this._mountStageIcons(liveHead);
          }, 80);
        }
      });
      this._headObserver.observe(head, { childList: true });
    }
  }

  class PageController {
    constructor() {
      this.originalHref = '';
      this.isBookmarked = false;
      this.isBoundsSaved = false;
      this.frameExpanded = false;
      this.pendingBookmarkSelector = '';
      this.pendingFullTabBookmark = false;
      this._bookmarkObserver = null;
      this._bookmarkTimer = null;
      this._resizeTimer = null;
      this._captureTimer = null;
      this._dupToken = 0;
      this._runtimePromise = null;
      this._playerPromise = null;

      this._player = null;
      this._isolator = null;
      this._picker = null;
      this._overlay = null;
      this._badges = null;

      this.favicon = new StageFaviconManager();

      this.frameChannel = new FrameChannel({
        onMediaFound: () => this._getOverlay().setFrameControl(true, false),
        onMediaCleared: () => {
          this.frameExpanded = false;
          this._getOverlay().setFrameControl(false, false);
        },
        onFrameIsolated: (expanded) => {
          this.frameExpanded = Boolean(expanded);
          this._getOverlay().setFrameControl(true, this.frameExpanded);
        }
      });

      this._onResize = () => {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => {
          this._resizeTimer = null;
          this._isolator?.updateScrollableState();
        }, 140);
      };

      this._onPageHide = () => {
        if (!this._isolator?.active) return;
        if (this._isolator.target === document.body) {
          sendToBg(MSG.MARK_FULLTAB_RELOAD);
        } else {
          sendToBg(MSG.UNLOAD_TAB);
        }
      };

      this._parseInitialHash();
      this._listenRuntimeMessages();

      if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', () => this._onDomReady(), { once: true });
      } else {
        this._onDomReady();
      }
    }

    _hasRuntimeModules() {
      return Boolean(ns.Selector && ns.DomIsolator && ns.ElementPicker && ns.OverlayUi && ns.PageBadgeManager);
    }

    async _ensureRuntime(includePlayer = false) {
      if (this._hasRuntimeModules()) {
        if (includePlayer && !ns.MediaPlayer) {
          return this._ensurePlayer();
        }
        return true;
      }
      if (!this._runtimePromise) {
        this._runtimePromise = sendToBg(MSG.ENSURE_RUNTIME, { includePlayer }).then((res) => {
          this._runtimePromise = null;
          return Boolean(res?.ok || this._hasRuntimeModules());
        });
      }
      const ok = await this._runtimePromise;
      if (ok && includePlayer && !ns.MediaPlayer) {
        await this._ensurePlayer();
      }
      return this._hasRuntimeModules();
    }

    async _ensurePlayer() {
      if (ns.MediaPlayer) return true;
      if (!this._playerPromise) {
        this._playerPromise = sendToBg(MSG.INJECT_PLAYER, { href: location.href }).then((res) => {
          this._playerPromise = null;
          return Boolean(res?.ok || ns.MediaPlayer);
        });
      }
      return this._playerPromise;
    }

    _getPlayer() {
      if (!this._player) {
        this._player = new ns.MediaPlayer({
          onMinimizeWindow: () => sendToBg(MSG.WINDOW_MINIMIZE),
          onRestoreWindow: () => sendToBg(MSG.WINDOW_RESTORE)
        });
      }
      return this._player;
    }

    _getIsolator() {
      if (!this._isolator) {
        this._isolator = new ns.DomIsolator({
          onVideoFound: (video, isDirectVideo) => {
            if (isDirectVideo) {
              if (ns.MediaPlayer) {
                this._getPlayer().attach(video, { force: false });
              } else {
                void this._attachPlayerForVideo(video, false);
              }
            }
            if (!this._player?.active) {
              this._getOverlay().setPlayerControl(true, false);
            }
          },
          onVideoLost: () => {
            this._player?.detach();
            this._overlay?.setPlayerControl(false, false);
          },
          onTargetVisualMutation: () => {
            if (this._player?.active) this._player.refreshPreviewGeometry();
          }
        });
      }
      return this._isolator;
    }

    _getPicker() {
      if (!this._picker) {
        this._picker = new ns.ElementPicker({
          onPick: (el) => this.detachElement(el),
          onStop: () => this.requestBadges()
        });
      }
      return this._picker;
    }

    _getOverlay() {
      if (!this._overlay) {
        this._overlay = new ns.OverlayUi({
          onRestore: () => this.restoreToMainWindow(),
          onToggleSaveBounds: () => this._toggleSaveBounds(),
          onExpand: () => this._changeHierarchy('expand'),
          onShrink: () => this._changeHierarchy('shrink'),
          onCapture: () => this._startCapture(),
          onToggleBookmark: () => this._toggleBookmark(),
          onToggleFrame: () => this._toggleFrameIsolation(),
          onTogglePlayer: () => this._toggleForcedPlayer(),
          getShareUrl: () => ns.Selector.buildShareUrl(this.originalHref || location.href, this._isolator?.target)
        });
      }
      return this._overlay;
    }

    _getBadges() {
      if (!this._badges) {
        this._badges = new ns.PageBadgeManager({
          onPick: (el) => this.detachElement(el),
          onHoverStart: (el) => this._getPicker().showPreview(el),
          onHoverEnd: () => this._picker?.hidePreview()
        });
      }
      return this._badges;
    }

    async _attachPlayerForVideo(video, force) {
      const ok = await this._ensurePlayer();
      if (!ok || !ns.MediaPlayer) return false;
      if (!this._isolator?.active || this._isolator.detectedVideo !== video) return false;
      const attached = this._getPlayer().attach(video, { force });
      if (this._overlay) {
        this._overlay.setPlayerControl(true, Boolean(this._player?.active));
      }
      return attached;
    }

    _parseInitialHash() {
      const hash = window.location.hash || '';
      if (!hash.startsWith(HASH_PREFIX)) return;
      const raw = hash.slice(HASH_PREFIX.length);
      let decoded = raw;
      try {
        decoded = decodeURIComponent(raw);
      } catch {
        try { decoded = decodeURI(raw); } catch {}
      }
      const cleanUrl = window.location.href.split('#')[0];
      try { history.replaceState('', document.title, cleanUrl); } catch {}

      if (decoded.toUpperCase() === 'BODY') {
        this.pendingFullTabBookmark = true;
      } else if (decoded) {
        this.pendingBookmarkSelector = decoded;
      }
    }

    async _onDomReady() {
      if (this.pendingFullTabBookmark) {
        this.pendingFullTabBookmark = false;
        const ok = await this._ensureRuntime(false);
        if (ok && document.body) this.detachElement(document.body);
        return;
      }

      const hasPendingSelector = Boolean(this.pendingBookmarkSelector);
      const badgeState = await readLocalPageBadgeState();
      const needsBadges = !badgeState.hidden && badgeState.selectors.length > 0;
      if (!hasPendingSelector && !needsBadges) {
        return;
      }

      const ok = await this._ensureRuntime(false);
      if (!ok) return;

      if (needsBadges && !this._isolator?.active && !this._picker?.active) {
        this._getBadges().setData(badgeState.selectors, false);
      }
      if (hasPendingSelector) {
        this._tryResolveBookmarkTarget();
      }
    }

    _tryResolveBookmarkTarget() {
      const sel = this.pendingBookmarkSelector;
      if (!sel) return;

      const attempt = () => {
        const nodes = ns.Selector.querySafe(sel);
        if (nodes.length > 0) {
          this._clearBookmarkWatch();
          this.pendingBookmarkSelector = '';
          this.detachElement(nodes[0]);
          return true;
        }
        return false;
      };

      if (attempt()) return;
      if (!document.body) return;

      this._bookmarkObserver = new MutationObserver(() => attempt());
      this._bookmarkObserver.observe(document.body, { childList: true, subtree: true });
      this._bookmarkTimer = setTimeout(() => {
        this._clearBookmarkWatch();
        if (this.pendingBookmarkSelector) {
          this.pendingBookmarkSelector = '';
          sendToBg(MSG.CHECK_POPUP_RESTORE);
        }
      }, 5000);
    }

    _clearBookmarkWatch() {
      clearTimeout(this._bookmarkTimer);
      this._bookmarkTimer = null;
      if (this._bookmarkObserver) {
        this._bookmarkObserver.disconnect();
        this._bookmarkObserver = null;
      }
    }

    _getMediaSummary() {
      const videos = getVisibleMediaCandidates('video', 80, 60);
      const iframes = getVisibleMediaCandidates('iframe', 160, 110);
      const best = videos[0] || null;
      return {
        videoCount: videos.length,
        iframeCount: iframes.length,
        primarySize: best ? `${best.width}×${best.height}` : ''
      };
    }

    detachPrimaryVideo() {
      if (this._isolator?.active) return false;
      const videos = getVisibleMediaCandidates('video', 80, 60);
      if (videos.length > 0) {
        return this.detachElement(videos[0].el);
      }
      const iframes = getVisibleMediaCandidates('iframe', 160, 110);
      if (iframes.length > 0) {
        return this.detachElement(iframes[0].el);
      }
      return false;
    }

    async requestBadges() {
      if (this._isolator?.active) return;
      const badgeState = await readLocalPageBadgeState();
      if (this._isolator?.active || this._picker?.active) return;
      if (!badgeState.hidden && badgeState.selectors.length > 0) {
        const ok = await this._ensureRuntime(false);
        if (ok && !this._isolator?.active && !this._picker?.active) {
          this._getBadges().setData(badgeState.selectors, false);
        }
      } else {
        this._badges?.clear();
      }
    }

    detachElement(target, { skipBackgroundCreate = false } = {}) {
      if (!document.body || !target || target.nodeType !== 1 || !this._hasRuntimeModules()) return false;
      const isolator = this._getIsolator();
      if (isolator.active) return false;

      this.originalHref = window.location.href;
      const selector = ns.Selector.buildSelector(target);
      const isFullTab = target === document.body;
      const label = isFullTab ? '' : ns.Selector.describeElement(target);

      this._picker?.stop(true);
      this._picker?.hidePreview();
      this._badges?.setDisabled(true);

      let width = 150;
      let height = 150;
      if (isFullTab) {
        width = window.innerWidth;
        height = window.innerHeight;
      } else {
        const rect = target.getBoundingClientRect();
        width = Math.round(rect.width) || 150;
        height = Math.round(rect.height) || 150;
      }

      window.addEventListener('resize', this._onResize, { passive: true });
      window.addEventListener('pagehide', this._onPageHide, true);

      const overlay = this._getOverlay();
      isolator.isolate(target, selector);
      overlay.mount({ isFullTab, hasSelector: Boolean(selector) });
      overlay.setHierarchyState({
        canExpand: isolator.canExpandToParent(),
        canShrink: isolator.canShrinkToChild()
      });

      if (isolator.detectedVideo && !this._player?.active) {
        overlay.setPlayerControl(true, false);
      }

      if (target.tagName === 'IFRAME') {
        this.frameChannel.attach(target);
      }

      if (!skipBackgroundCreate) {
        sendToBg(MSG.APPLY_DETACH, {
          selector,
          label,
          metrics: {
            width,
            height,
            availLeft: window.screen.availLeft,
            availTop: window.screen.availTop,
            availWidth: window.screen.availWidth,
            availHeight: window.screen.availHeight,
            fullTab: isFullTab
          }
        });
      } else {
        // Tab reloaded inside an existing popup window: refresh stage icon immediately.
        this.favicon.apply({ delayRefresh: true });
      }

      if (selector) {
        sendToBg(MSG.CHECK_SAVED_BOUNDS, { selector });
        this._checkCurrentBookmark();
      }
      return true;
    }

    restoreToMainWindow({ notifyBg = true } = {}) {
      if (!this._isolator?.active) {
        if (this._picker?.active) this._picker.stop(false);
        return;
      }

      if (this.originalHref) {
        try { history.replaceState('', document.title, this.originalHref); } catch {}
      }

      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('pagehide', this._onPageHide, true);
      clearTimeout(this._resizeTimer);
      clearTimeout(this._captureTimer);
      this._resizeTimer = null;
      this._captureTimer = null;

      this.frameChannel.teardown();
      this._player?.detach();
      this._isolator.release();
      this._overlay?.unmount();
      this.favicon.restore();
      this._picker?.stop(true);
      this._picker?.hidePreview();

      this.isBookmarked = false;
      this.isBoundsSaved = false;
      this.frameExpanded = false;
      this._badges?.setDisabled(false);

      if (notifyBg) {
        sendToBg(MSG.RESTORE_TAB);
      } else {
        this.requestBadges();
      }
    }

    _syncAddressBarHash() {
      if (!this._isolator?.active || !this._isolator.target || this._isolator.target === document.body) return;
      const sel = ns.Selector.buildSelector(this._isolator.target);
      if (!sel) return;
      const shareUrl = ns.Selector.buildShareUrl(this.originalHref || location.href, this._isolator.target);
      try { history.replaceState('', document.title, shareUrl); } catch {}
    }

    _checkCurrentBookmark() {
      if (!this._isolator?.target || !ns.Selector.buildSelector(this._isolator.target)) {
        this.isBookmarked = false;
        this._overlay?.setBookmarkState(false);
        return;
      }
      const url = ns.Selector.buildShareUrl(this.originalHref || location.href, this._isolator.target);
      sendToBg(MSG.BOOKMARK_CHECK, { url });
    }

    _toggleBookmark() {
      if (!this._isolator?.target || !ns.Selector.buildSelector(this._isolator.target)) return;
      const url = ns.Selector.buildShareUrl(this.originalHref || location.href, this._isolator.target);
      sendToBg(this.isBookmarked ? MSG.BOOKMARK_REMOVE : MSG.BOOKMARK_ADD, { url });
    }

    _toggleSaveBounds() {
      const nextSaved = !this.isBoundsSaved;
      this.isBoundsSaved = nextSaved;
      const bounds = nextSaved
        ? {
            left: window.screenLeft,
            top: window.screenTop,
            width: window.outerWidth,
            height: window.outerHeight
          }
        : null;
      sendToBg(MSG.SAVE_BOUNDS, { bounds });
      this._overlay?.setBoundsSavedState(nextSaved);
    }

    _changeHierarchy(direction) {
      if (!this._isolator) return;
      const changed = direction === 'expand'
        ? this._isolator.expandToParent()
        : this._isolator.shrinkToChild();
      if (!changed) return;

      this._overlay?.setHierarchyState({
        canExpand: this._isolator.canExpandToParent(),
        canShrink: this._isolator.canShrinkToChild()
      });
      if (this._isolator.selector) {
        sendToBg(MSG.UPDATE_SELECTOR, { selector: this._isolator.selector });
        sendToBg(MSG.CHECK_SAVED_BOUNDS, { selector: this._isolator.selector });
      }
      this._syncAddressBarHash();
      if (this.favicon.active) this.favicon.apply({ delayRefresh: false });
      this._checkCurrentBookmark();
    }

    _toggleFrameIsolation() {
      this.frameChannel.post(this.frameExpanded ? 'restoreFrame' : 'isolateFrame');
    }

    _toggleForcedPlayer() {
      if (this._player?.active) {
        this._player.detach();
        this._overlay?.setPlayerControl(Boolean(this._isolator?.detectedVideo), false);
      } else if (this._isolator?.detectedVideo) {
        if (ns.MediaPlayer) {
          const ok = this._getPlayer().attach(this._isolator.detectedVideo, { force: true });
          if (ok) this._overlay?.setPlayerControl(true, true);
        } else {
          void this._attachPlayerForVideo(this._isolator.detectedVideo, true);
        }
      }
    }

    _startCapture() {
      this._overlay?.hideForCapture();
      this._player?.hideForCapture();
      clearTimeout(this._captureTimer);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          sendToBg(MSG.CAPTURE_VIEWPORT);
        });
      });
      this._captureTimer = setTimeout(() => this._finishCapture(), 1000);
    }

    _finishCapture(dataUrl) {
      clearTimeout(this._captureTimer);
      this._captureTimer = null;
      this._overlay?.restoreAfterCapture();
      this._player?.restoreAfterCapture();

      if (dataUrl && document.body) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `focaldeck-${(location.host || 'stage').replace(/\./g, '-')}.png`;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    }

    _pauseDuplicateVideo(selector) {
      if (!selector) return;
      const token = ++this._dupToken;
      let attempts = 0;

      const stopVideo = (video) => {
        if (video.readyState > 0) {
          video.pause();
        } else {
          const onPlay = (e) => {
            e.stopImmediatePropagation();
            video.pause();
            video.removeEventListener('play', onPlay, false);
          };
          video.addEventListener('play', onPlay, false);
        }
      };

      const scan = () => {
        if (token !== this._dupToken) return;
        const nodes = ns.Selector.querySafe(selector);
        const root = nodes[0];
        if (root) {
          const video = root.tagName === 'VIDEO' ? root : root.querySelector?.('video');
          if (video) {
            stopVideo(video);
            return;
          }
        }
        if (attempts < 20) {
          attempts++;
          setTimeout(scan, 500);
        }
      };
      scan();
    }

    _listenRuntimeMessages() {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || typeof message.type !== 'string') return false;
        const { type, payload } = message;

        switch (type) {
          case MSG.PING:
            sendResponse({ alive: true });
            return false;
          case MSG.GET_STATUS: {
            const detached = Boolean(this._isolator?.active);
            const media = detached ? { videoCount: 0, iframeCount: 0, primarySize: '' } : this._getMediaSummary();
            if (!detached) {
              void this._ensureRuntime(media.videoCount > 0);
            }
            sendResponse({
              picking: Boolean(this._picker?.active),
              detached,
              media
            });
            return false;
          }
          case MSG.PREVIEW_HIDE:
            this._picker?.hidePreview();
            sendResponse({ ok: true });
            return false;
          case MSG.CLEAR_BADGES:
            this._badges?.clear();
            sendResponse({ ok: true });
            return false;
          case MSG.SYNC_URL_HASH:
            this._syncAddressBarHash();
            if (this._isolator?.active) {
              this.favicon.apply({ delayRefresh: true });
            }
            sendResponse({ ok: true });
            return false;
          case MSG.SYNC_BOOKMARK_STATE:
            this.isBookmarked = Boolean(payload?.bookmarked);
            this._overlay?.setBookmarkState(this.isBookmarked);
            sendResponse({ ok: true });
            return false;
          case MSG.SYNC_BOUNDS_STATE:
            this.isBoundsSaved = Boolean(payload?.saved);
            this._overlay?.setBoundsSavedState(this.isBoundsSaved);
            sendResponse({ ok: true });
            return false;
          case MSG.CAPTURE_RESULT:
            this._finishCapture(payload?.dataUrl || '');
            sendResponse({ ok: true });
            return false;
          case MSG.CANCEL_DETACH:
            this.restoreToMainWindow({ notifyBg: true });
            sendResponse({ ok: true });
            return false;
          case MSG.TOGGLE_PICKER:
            (async () => {
              if (!this._isolator?.active) {
                const ok = await this._ensureRuntime(false);
                if (ok) {
                  const picker = this._getPicker();
                  if (picker.active) picker.stop(false);
                  else {
                    this._badges?.clear();
                    picker.start();
                  }
                }
              }
              sendResponse({ ok: true });
            })();
            return true;
          case MSG.DETACH_FULL_TAB:
            (async () => {
              const ok = await this._ensureRuntime(false);
              sendResponse({ ok: ok ? this.detachElement(document.body) : false });
            })();
            return true;
          case MSG.DETACH_PRIMARY_VIDEO:
            (async () => {
              const ok = await this._ensureRuntime(true);
              sendResponse({ ok: ok ? this.detachPrimaryVideo() : false });
            })();
            return true;
          case MSG.REATTACH_FULL_TAB:
            (async () => {
              const ok = await this._ensureRuntime(false);
              sendResponse({ ok: ok ? this.detachElement(document.body, { skipBackgroundCreate: true }) : false });
            })();
            return true;
          case MSG.DETACH_SELECTOR:
            (async () => {
              const ok = await this._ensureRuntime(false);
              if (!ok) {
                sendResponse({ ok: false });
                return;
              }
              const nodes = ns.Selector.querySafe(payload?.selector);
              sendResponse({ ok: nodes.length > 0 ? this.detachElement(nodes[0]) : false });
            })();
            return true;
          case MSG.SET_BADGES:
            (async () => {
              if (!this._isolator?.active) {
                const selectors = Array.isArray(payload?.selectors) ? payload.selectors : [];
                const hidden = Boolean(payload?.hidden);
                if (!hidden && selectors.length > 0) {
                  const ok = await this._ensureRuntime(false);
                  if (ok && !this._isolator?.active) {
                    this._getBadges().setData(selectors, false);
                  }
                } else {
                  this._badges?.clear();
                }
              }
              sendResponse({ ok: true });
            })();
            return true;
          case MSG.REFRESH_BADGES:
            this._picker?.hidePreview();
            this.requestBadges();
            sendResponse({ ok: true });
            return false;
          case MSG.PREVIEW_SHOW:
            (async () => {
              const ok = await this._ensureRuntime(false);
              if (!ok) {
                sendResponse({ ok: false });
                return;
              }
              const el = ns.Selector.findFirstVisible(payload?.selector);
              if (el) this._getPicker().showPreview(el);
              sendResponse({ ok: Boolean(el) });
            })();
            return true;
          case MSG.PAUSE_DUPLICATE:
            (async () => {
              const ok = await this._ensureRuntime(false);
              if (ok) this._pauseDuplicateVideo(payload?.selector);
              sendResponse({ ok });
            })();
            return true;
          default:
            sendResponse({ ok: false });
            return false;
        }
      });
    }
  }

  ns._controller = new PageController();
})();
