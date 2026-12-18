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

  function getVisibleMediaCandidates(tag, minW, minH) {
    const list = [];
    const nodes = document.querySelectorAll(tag);
    for (const el of nodes) {
      if (!el.isConnected || el.hasAttribute('data-focal-ui')) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH) continue;
      const area = rect.width * rect.height;
      let score = area;
      if (tag === 'video') {
        const hasSource = Boolean(el.currentSrc || el.src || el.srcObject || el.readyState > 0);
        if (!hasSource) continue;
        if (!el.paused) score *= 2;
      }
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
      this._captureAndRemoveHostIcons(head);
      this._mountStageIcons(head);
      this._watchHead(head);

      clearTimeout(this._refreshTimer);
      if (delayRefresh) {
        // Re-trigger after popup HWND & history.replaceState settle so Windows taskbar repaints WM_SETICON.
        this._refreshTimer = setTimeout(() => {
          this._refreshTimer = null;
          if (!this.active) return;
          const liveHead = document.head || document.documentElement;
          if (!liveHead) return;
          this._captureAndRemoveHostIcons(liveHead);
          this._mountStageIcons(liveHead);
        }, 180);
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
          for (const orig of this._savedLinks) {
            try {
              const clone = orig.cloneNode(true);
              head.appendChild(clone);
            } catch {}
          }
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

      this.player = new ns.MediaPlayer({
        onMinimizeWindow: () => sendToBg(MSG.WINDOW_MINIMIZE),
        onRestoreWindow: () => sendToBg(MSG.WINDOW_RESTORE)
      });

      this.isolator = new ns.DomIsolator({
        onVideoFound: (video, isDirectVideo) => {
          if (isDirectVideo) {
            this.player.attach(video, { force: false });
          }
          if (!this.player.active) {
            this.overlay.setPlayerControl(true, false);
          }
        },
        onVideoLost: () => {
          this.player.detach();
          this.overlay.setPlayerControl(false, false);
        },
        onTargetVisualMutation: () => {
          if (this.player.active) this.player.refreshPreviewGeometry();
        }
      });

      this.picker = new ns.ElementPicker({
        onPick: (el) => this.detachElement(el),
        onStop: () => this.requestBadges()
      });

      this.overlay = new ns.OverlayUi({
        onRestore: () => this.restoreToMainWindow(),
        onToggleSaveBounds: () => this._toggleSaveBounds(),
        onExpand: () => this._changeHierarchy('expand'),
        onShrink: () => this._changeHierarchy('shrink'),
        onCapture: () => this._startCapture(),
        onToggleBookmark: () => this._toggleBookmark(),
        onToggleFrame: () => this._toggleFrameIsolation(),
        onTogglePlayer: () => this._toggleForcedPlayer(),
        getShareUrl: () => ns.Selector.buildShareUrl(this.originalHref || location.href, this.isolator.target)
      });

      this.badges = new ns.PageBadgeManager({
        onPick: (el) => this.detachElement(el),
        onHoverStart: (el) => this.picker.showPreview(el),
        onHoverEnd: () => this.picker.hidePreview()
      });

      this.favicon = new StageFaviconManager();

      this.frameChannel = new FrameChannel({
        onMediaFound: () => this.overlay.setFrameControl(true, false),
        onMediaCleared: () => {
          this.frameExpanded = false;
          this.overlay.setFrameControl(false, false);
        },
        onFrameIsolated: (expanded) => {
          this.frameExpanded = Boolean(expanded);
          this.overlay.setFrameControl(true, this.frameExpanded);
        }
      });

      this._onResize = () => {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => {
          this._resizeTimer = null;
          this.isolator.updateScrollableState();
        }, 140);
      };

      this._onPageHide = () => {
        if (!this.isolator.active) return;
        if (this.isolator.target === document.body) {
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

    _onDomReady() {
      if (this.pendingFullTabBookmark) {
        this.pendingFullTabBookmark = false;
        if (document.body) this.detachElement(document.body);
        return;
      }
      this.requestBadges();
      if (this.pendingBookmarkSelector) {
        this._tryResolveBookmarkTarget();
      }
      sendToBg(MSG.CHECK_DUPLICATE);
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
      if (this.isolator.active) return false;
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

    requestBadges() {
      if (this.isolator.active) return;
      sendToBg(MSG.GET_PAGE_BADGES);
    }

    detachElement(target, { skipBackgroundCreate = false } = {}) {
      if (!document.body || !target || target.nodeType !== 1) return false;
      if (this.isolator.active) return false;

      this.originalHref = window.location.href;
      const selector = ns.Selector.buildSelector(target);
      const isFullTab = target === document.body;
      const label = isFullTab ? '' : ns.Selector.describeElement(target);

      this.picker.stop(true);
      this.picker.hidePreview();
      this.badges.setDisabled(true);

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

      this.isolator.isolate(target, selector);
      this.overlay.mount({ isFullTab, hasSelector: Boolean(selector) });
      this.overlay.setHierarchyState({
        canExpand: this.isolator.canExpandToParent(),
        canShrink: this.isolator.canShrinkToChild()
      });

      if (this.isolator.detectedVideo && !this.player.active) {
        this.overlay.setPlayerControl(true, false);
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
      if (!this.isolator.active) {
        if (this.picker.active) this.picker.stop(false);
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
      this.player.detach();
      this.isolator.release();
      this.overlay.unmount();
      this.favicon.restore();
      this.picker.stop(true);
      this.picker.hidePreview();

      this.isBookmarked = false;
      this.isBoundsSaved = false;
      this.frameExpanded = false;
      this.badges.setDisabled(false);

      if (notifyBg) {
        sendToBg(MSG.RESTORE_TAB);
      } else {
        this.requestBadges();
      }
    }

    _syncAddressBarHash() {
      if (!this.isolator.active || !this.isolator.target || this.isolator.target === document.body) return;
      const sel = ns.Selector.buildSelector(this.isolator.target);
      if (!sel) return;
      const shareUrl = ns.Selector.buildShareUrl(this.originalHref || location.href, this.isolator.target);
      try { history.replaceState('', document.title, shareUrl); } catch {}
    }

    _checkCurrentBookmark() {
      if (!this.isolator.target || !ns.Selector.buildSelector(this.isolator.target)) {
        this.isBookmarked = false;
        this.overlay.setBookmarkState(false);
        return;
      }
      const url = ns.Selector.buildShareUrl(this.originalHref || location.href, this.isolator.target);
      sendToBg(MSG.BOOKMARK_CHECK, { url });
    }

    _toggleBookmark() {
      if (!this.isolator.target || !ns.Selector.buildSelector(this.isolator.target)) return;
      const url = ns.Selector.buildShareUrl(this.originalHref || location.href, this.isolator.target);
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
      this.overlay.setBoundsSavedState(nextSaved);
    }

    _changeHierarchy(direction) {
      const changed = direction === 'expand'
        ? this.isolator.expandToParent()
        : this.isolator.shrinkToChild();
      if (!changed) return;

      this.overlay.setHierarchyState({
        canExpand: this.isolator.canExpandToParent(),
        canShrink: this.isolator.canShrinkToChild()
      });
      if (this.isolator.selector) {
        sendToBg(MSG.UPDATE_SELECTOR, { selector: this.isolator.selector });
        sendToBg(MSG.CHECK_SAVED_BOUNDS, { selector: this.isolator.selector });
      }
      this._syncAddressBarHash();
      if (this.favicon.active) this.favicon.apply({ delayRefresh: false });
      this._checkCurrentBookmark();
    }

    _toggleFrameIsolation() {
      this.frameChannel.post(this.frameExpanded ? 'restoreFrame' : 'isolateFrame');
    }

    _toggleForcedPlayer() {
      if (this.player.active) {
        this.player.detach();
        this.overlay.setPlayerControl(Boolean(this.isolator.detectedVideo), false);
      } else if (this.isolator.detectedVideo) {
        const ok = this.player.attach(this.isolator.detectedVideo, { force: true });
        if (ok) this.overlay.setPlayerControl(true, true);
      }
    }

    _startCapture() {
      this.overlay.hideForCapture();
      this.player.hideForCapture();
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
      this.overlay.restoreAfterCapture();
      this.player.restoreAfterCapture();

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
            break;
          case MSG.GET_STATUS:
            sendResponse({
              picking: this.picker.active,
              detached: this.isolator.active,
              media: this.isolator.active ? { videoCount: 0, iframeCount: 0, primarySize: '' } : this._getMediaSummary()
            });
            break;
          case MSG.TOGGLE_PICKER:
            if (!this.isolator.active) {
              if (this.picker.active) this.picker.stop(false);
              else {
                this.badges.clear();
                this.picker.start();
              }
            }
            sendResponse({ ok: true });
            break;
          case MSG.DETACH_FULL_TAB:
            sendResponse({ ok: this.detachElement(document.body) });
            break;
          case MSG.DETACH_PRIMARY_VIDEO:
            sendResponse({ ok: this.detachPrimaryVideo() });
            break;
          case MSG.REATTACH_FULL_TAB:
            sendResponse({ ok: this.detachElement(document.body, { skipBackgroundCreate: true }) });
            break;
          case MSG.DETACH_SELECTOR: {
            const nodes = ns.Selector.querySafe(payload?.selector);
            sendResponse({ ok: nodes.length > 0 ? this.detachElement(nodes[0]) : false });
            break;
          }
          case MSG.CANCEL_DETACH:
            this.restoreToMainWindow({ notifyBg: true });
            sendResponse({ ok: true });
            break;
          case MSG.SET_BADGES:
            if (!this.isolator.active) {
              this.badges.setData(payload?.selectors || [], Boolean(payload?.hidden));
            }
            sendResponse({ ok: true });
            break;
          case MSG.REFRESH_BADGES:
            this.picker.hidePreview();
            this.requestBadges();
            sendResponse({ ok: true });
            break;
          case MSG.CLEAR_BADGES:
            this.badges.clear();
            sendResponse({ ok: true });
            break;
          case MSG.PREVIEW_SHOW: {
            const el = ns.Selector.findFirstVisible(payload?.selector);
            if (el) this.picker.showPreview(el);
            sendResponse({ ok: Boolean(el) });
            break;
          }
          case MSG.PREVIEW_HIDE:
            this.picker.hidePreview();
            sendResponse({ ok: true });
            break;
          case MSG.SYNC_URL_HASH:
            this._syncAddressBarHash();
            if (this.isolator.active) {
              this.favicon.apply({ delayRefresh: true });
            }
            sendResponse({ ok: true });
            break;
          case MSG.SYNC_BOOKMARK_STATE:
            this.isBookmarked = Boolean(payload?.bookmarked);
            this.overlay.setBookmarkState(this.isBookmarked);
            sendResponse({ ok: true });
            break;
          case MSG.SYNC_BOUNDS_STATE:
            this.isBoundsSaved = Boolean(payload?.saved);
            this.overlay.setBoundsSavedState(this.isBoundsSaved);
            sendResponse({ ok: true });
            break;
          case MSG.CAPTURE_RESULT:
            this._finishCapture(payload?.dataUrl || '');
            sendResponse({ ok: true });
            break;
          case MSG.PAUSE_DUPLICATE:
            this._pauseDuplicateVideo(payload?.selector);
            sendResponse({ ok: true });
            break;
          default:
            sendResponse({ ok: false });
        }
        return false;
      });
    }
  }

  ns._controller = new PageController();
})();
