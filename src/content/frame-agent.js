(() => {
  if (window === top) return;
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const CLS = {
    ROOT: 'focal-stage-root',
    HIDDEN: 'focal-stage-hidden',
    ANCESTOR: 'focal-stage-ancestor',
    TARGET: 'focal-stage-target'
  };

  function getParentOrigin() {
    const origins = document.location.ancestorOrigins;
    if (origins?.length) {
      const origin = origins[0];
      return origin && origin !== 'null' ? origin : '*';
    }
    return '*';
  }

  function getToken() {
    return typeof window.__FocalDeckFrameToken === 'string' ? window.__FocalDeckFrameToken : '';
  }

  function isExtensionUi(node) {
    return node?.nodeType === 1 && node.hasAttribute('data-focal-ui');
  }

  class FrameIsolator {
    constructor(player) {
      this.player = player;
      this.active = false;
      this.target = null;
      this.savedScroll = null;
      this._mainLink = null;
      this._shadowLinks = [];
      this._hiddenTexts = new Map();
    }

    _mountCss(container, isShadow = false) {
      if (!container) return;
      if (isShadow) {
        if (container.querySelector('link[data-focal-iso="1"]')) return;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = chrome.runtime.getURL('src/content/isolation.css');
        link.setAttribute('data-focal-iso', '1');
        container.appendChild(link);
        this._shadowLinks.push(link);
        return;
      }
      if (this._mainLink) return;
      const mount = document.head || document.documentElement;
      if (!mount) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('src/content/isolation.css');
      link.setAttribute('data-focal-iso', '1');
      mount.appendChild(link);
      this._mainLink = link;
    }

    _unmountCss() {
      if (this._mainLink?.parentNode) this._mainLink.parentNode.removeChild(this._mainLink);
      this._mainLink = null;
      for (const link of this._shadowLinks) {
        if (link?.parentNode) link.parentNode.removeChild(link);
      }
      this._shadowLinks = [];
    }

    _toggleLevel(elem, hide) {
      const parent = elem?.parentNode;
      if (!parent) return;
      const inShadow = parent.nodeType === 11;
      if (inShadow && hide) this._mountCss(parent, true);

      let cursor = parent.firstChild;
      while (cursor) {
        if (cursor !== elem) {
          if (inShadow && cursor.nodeType === 1 && !isExtensionUi(cursor)) {
            const tag = cursor.tagName;
            if (tag !== 'SCRIPT' && tag !== 'LINK' && tag !== 'STYLE') {
              cursor.classList.toggle(CLS.HIDDEN, hide);
            }
          } else if (cursor.nodeType === 3) {
            if (hide) {
              if (!this._hiddenTexts.has(cursor) && cursor.nodeValue && /\S/.test(cursor.nodeValue)) {
                this._hiddenTexts.set(cursor, cursor.nodeValue);
                cursor.nodeValue = '';
              }
            } else if (this._hiddenTexts.has(cursor)) {
              cursor.nodeValue = this._hiddenTexts.get(cursor);
              this._hiddenTexts.delete(cursor);
            }
          }
        }
        cursor = cursor.nextSibling;
      }
      if (!inShadow && parent.nodeType === 1 && !isExtensionUi(parent)) {
        parent.classList.toggle(CLS.ANCESTOR, hide);
      }
    }

    _walkAncestors(elem, hide) {
      if (!elem || elem === document.body || elem.tagName === 'BODY' || elem.tagName === 'HTML') return;
      const parent = elem.parentNode;
      if (!parent) return;
      if (parent.nodeType === 11 && parent.host) {
        this._toggleLevel(elem, hide);
        this._walkAncestors(parent.host, hide);
        return;
      }
      if (parent.nodeType === 1) {
        this._toggleLevel(elem, hide);
        this._walkAncestors(parent, hide);
      }
    }

    isolate(target) {
      if (!target || this.active) return;
      this.active = true;
      this.target = target;
      this.savedScroll = { x: window.scrollX, y: window.scrollY };
      document.documentElement?.classList.add(CLS.ROOT);
      this._mountCss(document.head, false);

      const root = target.getRootNode?.();
      if (root && root.nodeType === 11) this._mountCss(root, true);

      target.classList.add(CLS.TARGET);
      this._walkAncestors(target, true);

      if (target.tagName === 'VIDEO' && ns.MediaPlayer) {
        this.player.attach(target);
      }
    }

    release() {
      if (!this.active) return;
      if (this.target) {
        try {
          this._walkAncestors(this.target, false);
          this.target.classList.remove(CLS.TARGET);
        } catch {}
      }
      this.player.detach();
      for (const [node, orig] of this._hiddenTexts.entries()) {
        try { node.nodeValue = orig; } catch {}
      }
      this._hiddenTexts.clear();
      document.documentElement?.classList.remove(CLS.ROOT);
      this._unmountCss();
      if (this.savedScroll) window.scrollTo(this.savedScroll.x, this.savedScroll.y);
      this.target = null;
      this.savedScroll = null;
      this.active = false;
    }
  }

  class FrameAgent {
    constructor() {
      this.mode = null; // 'media' | 'childFrame'
      this.target = null;
      this.childFrames = [];
      this.childOrigins = new WeakMap();
      this._domObserver = null;
      this._targetObserver = null;
      this._domTimer = null;
      this._targetTimer = null;

      this.player = null;
      this.isolator = null;

      this._onMessage = this._onMessage.bind(this);
      window.addEventListener('message', this._onMessage, false);
    }

    _ensurePlayerAndIsolator() {
      if (!this.player) {
        const bridge = {
          onMinimizeWindow: () => this._postToParent('windowMinimize'),
          onRestoreWindow: () => this._postToParent('windowRestore'),
          onRequestParentFullscreen: () => this._postToParent('requestFullscreen')
        };
        this.player = {
          _inst: null,
          attach: (video) => {
            if (!ns.MediaPlayer) return false;
            if (!this._inst) this._inst = new ns.MediaPlayer(bridge);
            return this._inst.attach(video);
          },
          detach: () => {
            this._inst?.detach();
          },
          setFullscreenIcon: (state) => {
            this._inst?.setFullscreenIcon(state);
          }
        };
      }
      if (!this.isolator) {
        this.isolator = new FrameIsolator(this.player);
      }
    }

    _postToParent(cmd, payload) {
      try {
        parent.postMessage({ focalFrameCmd: cmd, payload, token: getToken() }, getParentOrigin());
      } catch {}
    }

    _postToChild(frameEl, cmd, payload) {
      if (!frameEl?.contentWindow) return;
      const origin = this.childOrigins.get(frameEl.contentWindow) || '*';
      try {
        frameEl.contentWindow.postMessage({ focalFrameCmd: cmd, payload, token: getToken() }, origin);
      } catch {}
    }

    _isTrustedSource(source) {
      if (!source) return false;
      if (source === parent) return true;
      return this.childFrames.some((f) => f.contentWindow === source);
    }

    _isUsableMedia(el) {
      if (!el || !el.isConnected) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      if (el.getClientRects().length === 0) return false;
      if (el.tagName === 'VIDEO') {
        return Boolean(el.currentSrc || el.src || el.srcObject);
      }
      return true;
    }

    _startDomWatch() {
      if (this._domObserver || !document.body) return;
      this._domObserver = new MutationObserver(() => {
        if (this.target) {
          this._stopDomWatch();
          return;
        }
        clearTimeout(this._domTimer);
        this._domTimer = setTimeout(() => {
          this._domTimer = null;
          if (!this.target) {
            this.mode = null;
            this.search();
          }
        }, 250);
      });
      this._domObserver.observe(document.body, { childList: true, subtree: true });
    }

    _stopDomWatch() {
      clearTimeout(this._domTimer);
      this._domTimer = null;
      if (this._domObserver) {
        this._domObserver.disconnect();
        this._domObserver = null;
      }
    }

    _startTargetWatch() {
      if (this._targetObserver || !document.body) return;
      this._targetObserver = new MutationObserver(() => {
        clearTimeout(this._targetTimer);
        this._targetTimer = setTimeout(() => {
          this._targetTimer = null;
          if (!this.target || !this.target.isConnected) {
            this._stopTargetWatch();
            if (this.isolator?.active) {
              this.isolator.release();
              this._postToParent('frameRestored');
            }
            this._resetState();
            this.search();
          }
        }, 300);
      });
      this._targetObserver.observe(document.body, { childList: true, subtree: true });
    }

    _stopTargetWatch() {
      clearTimeout(this._targetTimer);
      this._targetTimer = null;
      if (this._targetObserver) {
        this._targetObserver.disconnect();
        this._targetObserver = null;
      }
    }

    _resetState() {
      this.mode = null;
      this.target = null;
      this.childFrames = [];
      this._stopDomWatch();
      this._stopTargetWatch();
      this._postToParent('mediaCleared');
    }

    search() {
      if (this.target) return;
      const mediaNodes = document.querySelectorAll('video, object');
      for (const el of mediaNodes) {
        if (this._isUsableMedia(el)) {
          this.mode = 'media';
          this.target = el;
          this._stopDomWatch();
          this._startTargetWatch();
          this._postToParent('mediaFound');

          chrome.runtime.sendMessage({ type: 'bg:injectPlayer', payload: { href: location.href } }, () => {
            void chrome.runtime.lastError;
            if (this.isolator?.active && this.isolator.target?.tagName === 'VIDEO') {
              this.player.attach(this.isolator.target);
            }
          });
          return;
        }
      }

      const frames = Array.from(document.querySelectorAll('iframe')).filter((f) => {
        const st = getComputedStyle(f);
        return st.display !== 'none' && Boolean(f.contentWindow);
      });
      if (frames.length > 0) {
        this.mode = 'childFrame';
        this.childFrames = frames;
        for (const f of frames) {
          this._postToChild(f, 'probeMedia');
        }
      }
      this._startDomWatch();
    }

    _onMessage(event) {
      const data = event?.data;
      if (!data || typeof data !== 'object' || !('focalFrameCmd' in data)) return;
      if (!this._isTrustedSource(event.source)) return;
      const token = getToken();
      if (!token || data.token !== token) return;
      event.stopImmediatePropagation();

      if (event.source !== parent && event.origin && event.origin !== 'null') {
        this.childOrigins.set(event.source, event.origin);
      }

      this._ensurePlayerAndIsolator();
      const { focalFrameCmd: cmd, payload } = data;

      switch (cmd) {
        case 'probeMedia':
          this._postToParent('frameReady');
          this.search();
          break;
        case 'frameReady':
          break;
        case 'mediaFound':
          if (!this.target) {
            const match = this.childFrames.find((f) => f.contentWindow === event.source);
            if (match) {
              this.target = match;
              this._stopDomWatch();
              this._postToParent('mediaFound');
            }
          }
          break;
        case 'mediaCleared':
          this._postToParent('mediaCleared');
          break;
        case 'isolateFrame':
          if (this.target) {
            if (this.mode === 'childFrame') this._postToChild(this.target, 'isolateFrame');
            if (!this.isolator.active) {
              this.isolator.isolate(this.target);
              this._postToParent('frameIsolated');
            }
          }
          break;
        case 'restoreFrame':
          if (this.target) {
            if (this.mode === 'childFrame') this._postToChild(this.target, 'restoreFrame');
            if (this.isolator.active) {
              this.isolator.release();
              this._postToParent('frameRestored');
            }
          }
          break;
        case 'frameRestored':
          if (this.isolator.active) this.isolator.release();
          this._postToParent('frameRestored');
          break;
        case 'requestFullscreen':
          this._postToParent('requestFullscreen');
          break;
        case 'syncFullscreenIcon':
          if (this.target && payload) {
            if (this.mode === 'childFrame') {
              this._postToChild(this.target, 'syncFullscreenIcon', { state: Boolean(payload.state) });
            }
            if (this.mode === 'media') {
              this.player.setFullscreenIcon(Boolean(payload.state));
            }
          }
          break;
        case 'windowMinimize':
          this._postToParent('windowMinimize');
          break;
        case 'windowRestore':
          this._postToParent('windowRestore');
          break;
        case 'teardown':
          if (this.mode === 'childFrame' && this.target) {
            this._postToChild(this.target, 'teardown');
          }
          this._stopDomWatch();
          this._stopTargetWatch();
          this.isolator.release();
          window.removeEventListener('message', this._onMessage, false);
          window.__FocalDeckFrameAgentLoaded = false;
          window.__FocalDeckPlayerLoaded = false;
          ns._frameAgent = null;
          break;
      }
    }
  }

  ns._frameAgent = new FrameAgent();
})();
