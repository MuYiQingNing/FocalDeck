(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const CLS = {
    ROOT: 'focal-stage-root',
    HIDDEN: 'focal-stage-hidden',
    ANCESTOR: 'focal-stage-ancestor',
    TARGET: 'focal-stage-target',
    SCROLLABLE: 'focal-stage-scrollable'
  };

  function isExtensionUi(node) {
    return node?.nodeType === 1 && node.hasAttribute('data-focal-ui');
  }

  class DomIsolator {
    constructor(callbacks = {}) {
      this.callbacks = callbacks;
      this.active = false;
      this.target = null;
      this.parent = null;
      this.initialTarget = null;
      this.climbDepth = 0;
      this.selector = '';
      this.savedScroll = null;
      this.detectedVideo = null;

      this._mainCssLink = null;
      this._shadowCssLinks = [];
      this._hiddenTextNodes = new Map();

      // Single shared class observer directly observing tracked elements (no subtree:true)
      this._classObserver = null;
      this._trackedClasses = new WeakMap();
      this._observedNodes = new WeakSet();
      this._parentObserver = null;
      this._subtreeObserver = null;
      this._timers = { integrity: null, parent: null, subtree: null, scrollRaf: 0 };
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
        this._shadowCssLinks.push(link);
        return;
      }
      if (this._mainCssLink) return;
      const mount = document.head || document.documentElement;
      if (!mount) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('src/content/isolation.css');
      link.setAttribute('data-focal-iso', '1');
      mount.appendChild(link);
      this._mainCssLink = link;
    }

    _unmountAllCss() {
      if (this._mainCssLink?.parentNode) {
        this._mainCssLink.parentNode.removeChild(this._mainCssLink);
      }
      this._mainCssLink = null;
      for (const link of this._shadowCssLinks) {
        if (link?.parentNode) link.parentNode.removeChild(link);
      }
      this._shadowCssLinks = [];
    }

    _ensureClassObserver() {
      if (this._classObserver) return;
      this._classObserver = new MutationObserver((records) => this._onClassMutations(records));
    }

    _trackClass(el, className) {
      if (!el || el.nodeType !== 1 || isExtensionUi(el)) return;
      this._ensureClassObserver();
      el.classList.add(className);
      this._trackedClasses.set(el, className);
      if (!this._observedNodes.has(el)) {
        this._classObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
        this._observedNodes.add(el);
      }
    }

    _untrackClass(el, className) {
      if (!el || el.nodeType !== 1 || isExtensionUi(el)) return;
      this._trackedClasses.delete(el);
      el.classList.remove(className);
    }

    _attachTargetObservers(target) {
      this._detachTargetObservers();
      if (!target || target.nodeType !== 1 || target === document.body) return;

      this._subtreeObserver = new MutationObserver(() => this._scheduleSubtreeCheck());
      this._subtreeObserver.observe(target, { childList: true, subtree: true });

      const parent = target.parentNode;
      if (parent && (parent.nodeType === 1 || parent.nodeType === 11)) {
        this._parentObserver = new MutationObserver(() => this._scheduleParentCheck());
        this._parentObserver.observe(parent, { childList: true });
      }
    }

    _detachTargetObservers() {
      if (this._subtreeObserver) {
        this._subtreeObserver.disconnect();
        this._subtreeObserver = null;
      }
      if (this._parentObserver) {
        this._parentObserver.disconnect();
        this._parentObserver = null;
      }
      clearTimeout(this._timers.subtree);
      clearTimeout(this._timers.parent);
      this._timers.subtree = null;
      this._timers.parent = null;
    }

    _clearAllObservers() {
      if (this._classObserver) {
        this._classObserver.disconnect();
        this._classObserver = null;
      }
      this._trackedClasses = new WeakMap();
      this._observedNodes = new WeakSet();
      this._detachTargetObservers();
      clearTimeout(this._timers.integrity);
      this._timers.integrity = null;
      if (this._timers.scrollRaf) {
        cancelAnimationFrame(this._timers.scrollRaf);
        this._timers.scrollRaf = 0;
      }
    }

    // Two-phase non-starving class restoration:
    // 1) Synchronously restore stripped isolation classes before any integrity check runs.
    // 2) Throttled integrity check ensures parents remain intact (prevents whole-page flash).
    _onClassMutations(records) {
      if (!this.active) return;
      let targetTouched = false;
      const seen = new Set();
      for (const rec of records) {
        const el = rec.target;
        if (!el || seen.has(el)) continue;
        seen.add(el);
        const expected = this._trackedClasses.get(el);
        if (!expected) continue;
        if (!el.classList.contains(expected)) {
          el.classList.add(expected);
        }
        if (expected === CLS.TARGET) {
          targetTouched = true;
        }
      }
      if (targetTouched && !this._timers.integrity) {
        this._timers.integrity = setTimeout(() => {
          this._timers.integrity = null;
          if (!this.active) return;
          this.verifyIntegrity();
          this.callbacks.onTargetVisualMutation?.();
        }, 220);
      }
    }

    _scheduleParentCheck() {
      if (this._timers.parent) return;
      this._timers.parent = setTimeout(() => {
        this._timers.parent = null;
        if (this.active) this.verifyIntegrity();
      }, 80);
    }

    _scheduleSubtreeCheck() {
      clearTimeout(this._timers.subtree);
      this._timers.subtree = setTimeout(() => {
        this._timers.subtree = null;
        if (!this.active) return;
        if (!this.target || !this.target.isConnected) {
          this.verifyIntegrity();
          return;
        }
        if (this.detectedVideo && !this.detectedVideo.isConnected) {
          this.detectedVideo = null;
          this.callbacks.onVideoLost?.();
          this._probeVideo();
        } else if (!this.detectedVideo) {
          this._probeVideo();
        }
      }, 350);
    }

    _hideTextNode(node) {
      if (!this._hiddenTextNodes.has(node)) {
        this._hiddenTextNodes.set(node, node.nodeValue);
        node.nodeValue = '';
      }
    }

    _restoreTextNode(node) {
      if (this._hiddenTextNodes.has(node)) {
        node.nodeValue = this._hiddenTextNodes.get(node);
        this._hiddenTextNodes.delete(node);
      }
    }

    _setSiblingsAtLevel(elem, hide) {
      const parent = elem?.parentNode;
      if (!parent) return;
      const inShadow = parent.nodeType === 11;
      if (inShadow && hide) {
        this._mountCss(parent, true);
      }
      let cursor = parent.firstChild;
      while (cursor) {
        if (cursor !== elem) {
          if (inShadow && cursor.nodeType === 1 && !isExtensionUi(cursor)) {
            const tag = cursor.tagName;
            if (tag !== 'SCRIPT' && tag !== 'LINK' && tag !== 'STYLE') {
              if (hide) this._trackClass(cursor, CLS.HIDDEN);
              else this._untrackClass(cursor, CLS.HIDDEN);
            }
          } else if (cursor.nodeType === 3) {
            if (hide) {
              if (cursor.nodeValue && /\S/.test(cursor.nodeValue)) {
                this._hideTextNode(cursor);
              }
            } else {
              this._restoreTextNode(cursor);
            }
          }
        }
        cursor = cursor.nextSibling;
      }
      if (!inShadow && parent.nodeType === 1) {
        if (hide) this._trackClass(parent, CLS.ANCESTOR);
        else this._untrackClass(parent, CLS.ANCESTOR);
      }
    }

    _walkAncestors(elem, apply) {
      if (!elem || elem === document.body || elem.tagName === 'BODY' || elem.tagName === 'HTML') return;
      const parent = elem.parentNode;
      if (!parent) return;
      if (parent.nodeType === 11 && parent.host) {
        this._walkAncestors(parent.host, apply);
        this._setSiblingsAtLevel(elem, apply);
        return;
      }
      if (parent.nodeType === 1) {
        this._walkAncestors(parent, apply);
        this._setSiblingsAtLevel(elem, apply);
      }
    }

    _applyTarget(target, enable) {
      if (!target || target.nodeType !== 1) return;
      if (enable) {
        const root = target.getRootNode?.();
        if (root && root.nodeType === 11) this._mountCss(root, true);
        this._trackClass(target, CLS.TARGET);
        this._attachTargetObservers(target);
        if (this._timers.scrollRaf) cancelAnimationFrame(this._timers.scrollRaf);
        this._timers.scrollRaf = requestAnimationFrame(() => {
          this._timers.scrollRaf = 0;
          if (this.active && this.target === target) this.updateScrollableState();
        });
        this._probeVideo();
      } else {
        if (this._timers.scrollRaf) {
          cancelAnimationFrame(this._timers.scrollRaf);
          this._timers.scrollRaf = 0;
        }
        this._detachTargetObservers();
        this._untrackClass(target, CLS.TARGET);
        target.classList.remove(CLS.SCROLLABLE);
        this.detectedVideo = null;
        this.callbacks.onVideoLost?.();
      }
    }

    _probeVideo() {
      if (!this.target || this.target === document.body) return;
      const video = this.target.tagName === 'VIDEO'
        ? this.target
        : this.target.querySelector?.('video') ?? null;
      if (video) {
        this.detectedVideo = video;
        this.callbacks.onVideoFound?.(video, this.target === video);
      }
    }

    updateScrollableState() {
      if (!this.target || this.target === document.body) return;
      const needsScroll = (this.target.scrollHeight - this.target.clientHeight) > 55;
      this.target.classList.toggle(CLS.SCROLLABLE, needsScroll);
    }

    isolate(target, selector) {
      this.active = true;
      this.target = target;
      this.selector = selector || '';
      this.climbDepth = 0;
      this.initialTarget = null;
      this.detectedVideo = null;
      this.savedScroll = null;

      if (!target || target === document.body) {
        this.parent = null;
        return;
      }

      this.savedScroll = { x: window.scrollX, y: window.scrollY };
      this.parent = target.parentNode;
      document.documentElement?.classList.add(CLS.ROOT);
      this._mountCss(document.head, false);

      try {
        this._applyTarget(target, true);
        this._walkAncestors(target, true);
      } catch (err) {
        this._hardCleanupClasses();
        console.error('FocalDeck isolation error:', err);
      }
    }

    release() {
      const scrollToRestore = this.savedScroll;
      if (this.target && this.target !== document.body) {
        try {
          this._walkAncestors(this.target, false);
          this._applyTarget(this.target, false);
        } catch {
          this._hardCleanupClasses();
        }
      }
      for (const [node, orig] of this._hiddenTextNodes.entries()) {
        try { node.nodeValue = orig; } catch {}
      }
      this._hiddenTextNodes.clear();
      this._clearAllObservers();
      this._unmountAllCss();
      document.documentElement?.classList.remove(CLS.ROOT);

      this.active = false;
      this.target = null;
      this.parent = null;
      this.initialTarget = null;
      this.climbDepth = 0;
      this.selector = '';
      this.detectedVideo = null;
      this.savedScroll = null;

      if (scrollToRestore) {
        window.scrollTo(scrollToRestore.x, scrollToRestore.y);
      }
    }

    _hardCleanupClasses() {
      document.documentElement?.classList.remove(CLS.ROOT);
      document
        .querySelectorAll(`.${CLS.HIDDEN},.${CLS.ANCESTOR},.${CLS.TARGET},.${CLS.SCROLLABLE}`)
        .forEach((el) => el.classList.remove(CLS.HIDDEN, CLS.ANCESTOR, CLS.TARGET, CLS.SCROLLABLE));
    }

    verifyIntegrity() {
      if (!this.active || !this.target || this.target === document.body) return;

      if (!this.target.isConnected) {
        const candidates = this.selector ? ns.Selector.querySafe(this.selector) : [];
        let replacement = null;
        for (const el of candidates) {
          if (el.parentNode === this.parent) {
            replacement = el;
            break;
          }
        }
        if (!replacement && candidates.length > 0) replacement = candidates[0];
        if (!replacement || !replacement.isConnected) return;

        const nextSel = ns.Selector.buildSelector(replacement) || this.selector;
        const prevScroll = this.savedScroll;
        this.release();
        this.isolate(replacement, nextSel);
        this.savedScroll = prevScroll;
        return;
      }

      let cursor = this.parent;
      while (cursor && cursor.tagName !== 'HTML') {
        if (cursor.nodeType === 11 && cursor.host) {
          cursor = cursor.host;
          continue;
        }
        if (cursor.nodeType !== 1) break;
        if (!cursor.classList.contains(CLS.ANCESTOR)) {
          const currentTarget = this.target;
          const nextSel = ns.Selector.buildSelector(currentTarget) || this.selector;
          const prevScroll = this.savedScroll;
          this.release();
          this.isolate(currentTarget, nextSel);
          this.savedScroll = prevScroll;
          return;
        }
        cursor = cursor.parentNode;
      }
    }

    canExpandToParent() {
      if (!this.target || this.target === document.body) return false;
      const p = this.target.parentNode;
      return Boolean(p && p.nodeType === 1 && p !== document.body && p.tagName !== 'HTML');
    }

    canShrinkToChild() {
      return this.climbDepth > 0 && Boolean(this.initialTarget?.isConnected);
    }

    expandToParent() {
      if (!this.canExpandToParent()) return false;
      if (this.climbDepth === 0) this.initialTarget = this.target;
      this.climbDepth++;

      const nextParent = this.target.parentNode;
      this._applyTarget(this.target, false);
      this._setSiblingsAtLevel(this.target, false);

      this.target = nextParent;
      this.parent = nextParent.parentNode;
      this._applyTarget(this.target, true);

      const nextSel = ns.Selector.buildSelector(this.target);
      if (nextSel && nextSel !== 'BODY') this.selector = nextSel;
      return true;
    }

    shrinkToChild() {
      if (!this.canShrinkToChild()) return false;
      this.climbDepth--;
      let node = this.initialTarget;
      for (let i = 0; i < this.climbDepth; i++) {
        if (node.parentNode && node.parentNode !== document.body && node.parentNode.nodeType === 1) {
          node = node.parentNode;
        } else {
          break;
        }
      }
      this._applyTarget(this.target, false);
      this.target = node;
      this.parent = node.parentNode;
      this._applyTarget(this.target, true);
      this._setSiblingsAtLevel(this.target, true);

      const nextSel = ns.Selector.buildSelector(this.target);
      if (nextSel && nextSel !== 'BODY') this.selector = nextSel;
      return true;
    }
  }

  ns.DomIsolator = DomIsolator;
})();
