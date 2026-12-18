(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const PICKER_STYLES = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483647;
      contain: layout style;
    }
    .highlight {
      position: fixed;
      top: 0;
      left: 0;
      box-sizing: border-box;
      border: 2px solid #e11d48;
      border-radius: 6px;
      background: rgba(225, 29, 72, 0.14);
      box-shadow: 0 0 0 1px rgba(9, 9, 13, 0.55), inset 0 0 0 1px rgba(251, 113, 133, 0.42);
      pointer-events: none;
      display: none;
      will-change: transform, width, height;
    }
    .highlight.preview {
      border-color: #fb7185;
      background: rgba(251, 113, 133, 0.22);
    }
    .tag {
      position: absolute;
      left: -2px;
      top: -26px;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(251, 113, 133, 0.42);
      background: rgba(9, 9, 13, 0.92);
      color: #ffe4e6;
      font: 600 11px/16px ui-monospace, "Cascadia Mono", Consolas, monospace;
      letter-spacing: 0.02em;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
    }
  `;

  let sharedSheet = null;
  function getSheet() {
    if (!sharedSheet) {
      sharedSheet = new CSSStyleSheet();
      sharedSheet.replaceSync(PICKER_STYLES);
    }
    return sharedSheet;
  }

  class ElementPicker {
    constructor({ onPick, onStop } = {}) {
      this.onPick = onPick;
      this.onStop = onStop;
      this.active = false;
      this.previewing = false;
      this.currentTarget = null;
      this.baseTarget = null;
      this.wheelDepth = 0;
      this._moveRaf = 0;
      this._pendingPoint = null;

      this._host = null;
      this._box = null;
      this._tag = null;

      this._onBlock = this._onBlock.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onWheel = this._onWheel.bind(this);
      this._onClick = this._onClick.bind(this);
      this._onKeyDown = this._onKeyDown.bind(this);
    }

    _ensureOverlay() {
      if (this._host && this._host.isConnected) return true;
      if (!document.body) return false;
      const host = document.createElement('div');
      host.setAttribute('data-focal-ui', '1');
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [getSheet()];

      const box = document.createElement('div');
      box.className = 'highlight';
      const tag = document.createElement('span');
      tag.className = 'tag';
      box.appendChild(tag);
      shadow.appendChild(box);
      document.body.appendChild(host);

      this._host = host;
      this._box = box;
      this._tag = tag;
      return true;
    }

    _removeOverlayIfIdle() {
      if (!this.active && !this.previewing && this._host) {
        this._host.remove();
        this._host = null;
        this._box = null;
        this._tag = null;
      }
    }

    _positionBox(el, isPreview) {
      if (!el || !this._ensureOverlay()) return;
      const rect = el.getBoundingClientRect();
      this._box.classList.toggle('preview', Boolean(isPreview));
      this._box.style.display = 'block';
      this._box.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`;
      this._box.style.width = `${Math.max(0, Math.round(rect.width))}px`;
      this._box.style.height = `${Math.max(0, Math.round(rect.height))}px`;

      if (isPreview) {
        this._tag.style.display = 'none';
      } else {
        this._tag.style.display = 'block';
        this._tag.textContent = `${el.tagName.toLowerCase()} · ${Math.round(rect.width)}×${Math.round(rect.height)}`;
        this._tag.style.top = rect.top < 28 ? '4px' : '-26px';
        this._tag.style.left = rect.top < 28 ? '4px' : '-2px';
      }
    }

    _pickElementAt(x, y) {
      const list = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
      let fallback = null;
      for (const el of list) {
        if (!el || el.nodeType !== 1) continue;
        if (el.hasAttribute('data-focal-ui')) continue;
        const tag = el.tagName.toUpperCase();
        if (tag === 'HTML') continue;
        if (!fallback) fallback = el;
        if (tag === 'VIDEO' || tag === 'IFRAME' || tag === 'EMBED' || tag === 'OBJECT') {
          return el;
        }
      }
      if (!fallback) {
        const single = document.elementFromPoint(x, y);
        if (single && single.nodeType === 1 && !single.hasAttribute('data-focal-ui')) {
          fallback = single;
        }
      }
      return fallback;
    }

    start() {
      if (this.active || !document.body) return;
      this.hidePreview();
      this.active = true;
      this.currentTarget = null;
      this.baseTarget = null;
      this.wheelDepth = 0;
      this._ensureOverlay();
      document.documentElement.style.cursor = 'crosshair';

      window.addEventListener('mousedown', this._onBlock, true);
      window.addEventListener('mouseup', this._onBlock, true);
      window.addEventListener('mousemove', this._onMouseMove, true);
      window.addEventListener('wheel', this._onWheel, { capture: true, passive: false });
      window.addEventListener('click', this._onClick, true);
      window.addEventListener('keydown', this._onKeyDown, true);
    }

    stop(silent = false) {
      if (!this.active) return;
      this.active = false;
      this.currentTarget = null;
      this.baseTarget = null;
      this.wheelDepth = 0;
      if (this._moveRaf) {
        cancelAnimationFrame(this._moveRaf);
        this._moveRaf = 0;
      }
      this._pendingPoint = null;
      document.documentElement.style.cursor = '';

      window.removeEventListener('mousedown', this._onBlock, true);
      window.removeEventListener('mouseup', this._onBlock, true);
      window.removeEventListener('mousemove', this._onMouseMove, true);
      window.removeEventListener('wheel', this._onWheel, { capture: true });
      window.removeEventListener('click', this._onClick, true);
      window.removeEventListener('keydown', this._onKeyDown, true);

      if (this._box) this._box.style.display = 'none';
      this._removeOverlayIfIdle();
      if (!silent) this.onStop?.();
    }

    showPreview(el) {
      if (this.active || !el) return;
      this.previewing = true;
      this._positionBox(el, true);
    }

    hidePreview() {
      if (!this.previewing) return;
      this.previewing = false;
      if (this._box) this._box.style.display = 'none';
      this._removeOverlayIfIdle();
    }

    _onBlock(e) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }

    _onMouseMove(e) {
      this._onBlock(e);
      this._pendingPoint = { x: e.clientX, y: e.clientY };
      if (this._moveRaf) return;
      this._moveRaf = requestAnimationFrame(() => {
        this._moveRaf = 0;
        if (!this.active || !this._pendingPoint) return;
        const { x, y } = this._pendingPoint;
        const el = this._pickElementAt(x, y);
        if (!el || el === this.baseTarget || el.tagName === 'BODY') return;
        this.baseTarget = el;
        this.currentTarget = el;
        this.wheelDepth = 0;
        this._positionBox(el, false);
      });
    }

    _onWheel(e) {
      this._onBlock(e);
      if (e.deltaY < 0) {
        this.wheelDepth++;
      } else if (e.deltaY > 0) {
        this.wheelDepth = Math.max(0, this.wheelDepth - 1);
      }

      if (!this.baseTarget || this.wheelDepth === 0) {
        const el = this._pickElementAt(e.clientX, e.clientY);
        this.baseTarget = el;
        this.currentTarget = el;
        this.wheelDepth = 0;
      } else {
        let cursor = this.baseTarget;
        let depth = 0;
        while (depth < this.wheelDepth) {
          const parent = cursor?.parentNode;
          if (parent && parent.nodeType === 1 && parent.tagName !== 'BODY' && parent.tagName !== 'HTML') {
            cursor = parent;
            depth++;
          } else {
            this.wheelDepth = depth;
            break;
          }
        }
        this.currentTarget = cursor;
      }
      if (this.currentTarget && this.currentTarget.tagName !== 'BODY') {
        this._positionBox(this.currentTarget, false);
      }
    }

    _onClick(e) {
      this._onBlock(e);
      const picked = this.currentTarget;
      this.stop(true);
      if (picked && picked.tagName !== 'BODY') {
        this.onPick?.(picked);
      } else {
        this.onStop?.();
      }
    }

    _onKeyDown(e) {
      if (e.key === 'Escape') {
        this._onBlock(e);
        this.stop(false);
      }
    }
  }

  ns.ElementPicker = ElementPicker;
})();
