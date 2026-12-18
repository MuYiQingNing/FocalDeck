(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const OVERLAY_STYLES = `
    :host {
      all: initial;
      contain: layout style;
      --ink: #f8fafc;
      --muted: rgba(248, 250, 252, 0.66);
      --panel: rgba(12, 12, 16, 0.94);
      --panel-solid: #121218;
      --line: rgba(255, 255, 255, 0.12);
      --accent: #e11d48;
      --accent-bright: #fb7185;
      --accent-hover: #f43f5e;
      --accent-soft: rgba(244, 63, 94, 0.18);
      font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif;
      color-scheme: dark;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .command-shell {
      position: fixed;
      top: 0;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 6px 16px 12px;
      min-width: 148px;
      pointer-events: auto;
    }

    .command-shell[hidden] {
      display: none !important;
    }

    .top-cue {
      width: 48px;
      height: 4px;
      border-radius: 999px;
      background: linear-gradient(90deg, #e11d48 0%, #fb7185 100%);
      box-shadow: 0 2px 10px rgba(225, 29, 72, 0.55);
      opacity: 0.62;
      transition: opacity 0.18s ease, transform 0.18s ease;
    }

    .command-pill {
      margin-top: 2px;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 6px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--panel);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.52);
      transform: translateY(-48px) scale(0.96);
      opacity: 0;
      pointer-events: none;
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
    }

    .command-shell:hover .top-cue,
    .command-shell:focus-within .top-cue {
      opacity: 0;
      transform: scaleX(0.6);
    }

    .command-shell:hover .command-pill,
    .command-shell:focus-within .command-pill {
      transform: translateY(0) scale(1);
      opacity: 1;
      pointer-events: auto;
    }

    .command-shell.intro .command-pill {
      animation: pill-intro 2.2s cubic-bezier(0.22, 1, 0.36, 1) 0.38s 1;
    }

    .cluster {
      display: flex;
      align-items: center;
      gap: 2px;
    }

    .cluster[hidden] {
      display: none !important;
    }

    .sep {
      width: 1px;
      height: 16px;
      margin: 0 3px;
      background: var(--line);
      flex-shrink: 0;
    }

    .sep[hidden] {
      display: none !important;
    }

    .return-btn {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 28px;
      padding: 0 11px 0 9px;
      border: 0;
      border-radius: 999px;
      background: var(--accent);
      color: #ffffff;
      font: 600 12px/1 inherit;
      letter-spacing: 0.01em;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 0.14s ease, transform 0.14s ease;
    }

    .return-btn:hover {
      background: var(--accent-hover);
    }

    .return-btn:focus-visible {
      outline: 2px solid #ffffff;
      outline-offset: 2px;
    }

    .tool-btn {
      appearance: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      transition: color 0.14s ease, background-color 0.14s ease;
    }

    .tool-btn:hover {
      color: var(--ink);
      background: rgba(255, 255, 255, 0.10);
    }

    .tool-btn:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: -2px;
      color: var(--ink);
    }

    .tool-btn.active {
      color: var(--accent-bright);
      background: var(--accent-soft);
    }

    .tool-btn:disabled {
      opacity: 0.30;
      cursor: default;
      pointer-events: none;
    }

    .tool-btn[hidden] {
      display: none !important;
    }

    dialog.link-dialog:not([open]) {
      display: none;
    }

    dialog.link-dialog[open] {
      position: fixed;
      inset: 0;
      margin: auto;
      width: 380px;
      max-width: calc(100vw - 32px);
      max-height: calc(100vh - 32px);
      padding: 18px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel-solid);
      color: var(--ink);
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.65);
      overscroll-behavior: contain;
    }

    dialog.link-dialog::backdrop {
      background: rgba(5, 5, 9, 0.66);
      backdrop-filter: blur(4px);
    }

    dialog.link-dialog h2 {
      margin: 0 0 10px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--ink);
    }

    dialog.link-dialog textarea {
      display: block;
      width: 100%;
      height: 84px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: #09090d;
      color: var(--ink);
      font: 12px/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace;
      word-break: break-all;
      resize: vertical;
    }

    dialog.link-dialog textarea:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: 0;
    }

    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 14px;
    }

    .dialog-btn {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 14px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.06);
      color: var(--ink);
      font: 600 12px/1 inherit;
      cursor: pointer;
      transition: background-color 0.14s ease, border-color 0.14s ease;
    }

    .dialog-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .dialog-btn.primary {
      border-color: transparent;
      background: var(--accent);
      color: #ffffff;
    }

    .dialog-btn.primary:hover {
      background: var(--accent-hover);
    }

    .dialog-btn:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: 2px;
    }

    @keyframes pill-intro {
      0% { transform: translateY(-48px) scale(0.96); opacity: 0; }
      14%, 78% { transform: translateY(0) scale(1); opacity: 1; }
      100% { transform: translateY(-48px) scale(0.96); opacity: 0; }
    }

    @media (prefers-reduced-motion: reduce) {
      .top-cue, .command-pill, .return-btn, .tool-btn, .dialog-btn {
        transition: none;
      }
      .command-shell.intro .command-pill {
        animation: none;
      }
    }
  `;

  const BADGE_STYLES = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483640;
      contain: layout style;
    }
    .badge-btn {
      appearance: none;
      position: fixed;
      display: grid;
      place-items: center;
      width: 26px;
      height: 24px;
      padding: 0;
      border: 1px solid rgba(244, 63, 94, 0.48);
      border-radius: 8px;
      background: rgba(12, 12, 16, 0.88);
      color: #fb7185;
      cursor: pointer;
      opacity: 0.72;
      pointer-events: auto;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.36);
      transition: opacity 0.14s ease, transform 0.14s ease, background-color 0.14s ease, color 0.14s ease;
    }
    .badge-btn:hover,
    .badge-btn:focus-visible {
      opacity: 1;
      background: #e11d48;
      border-color: #fb7185;
      color: #ffffff;
      transform: scale(1.06);
      outline: 2px solid #fda4af;
      outline-offset: 1px;
    }
    @media (prefers-reduced-motion: reduce) {
      .badge-btn {
        transition: none;
        transform: none;
      }
    }
  `;

  let overlaySheet = null;
  let badgeSheet = null;

  function msg(key, fallback = '') {
    return chrome.i18n.getMessage(key) || fallback;
  }

  class OverlayUi {
    constructor(actions = {}) {
      this.actions = actions;
      this._host = null;
      this._shadow = null;
      this._shell = null;
      this._mediaCluster = null;
      this._mediaSep = null;
      this._buttons = {};
      this._dialog = null;
      this._isBookmarked = false;
      this._isBoundsSaved = false;
      this._frameExpanded = false;
      this._playerForced = false;
    }

    mount({ isFullTab = false, hasSelector = true } = {}) {
      this.unmount();
      if (!document.body) return;

      if (!overlaySheet) {
        overlaySheet = new CSSStyleSheet();
        overlaySheet.replaceSync(OVERLAY_STYLES);
      }

      const host = document.createElement('div');
      host.setAttribute('data-focal-ui', '1');
      host.addEventListener('click', (e) => e.stopPropagation());
      host.addEventListener('mousedown', (e) => e.stopPropagation());
      host.addEventListener('keydown', (e) => e.stopPropagation());

      const shadow = host.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [overlaySheet];

      const shell = document.createElement('div');
      shell.className = 'command-shell intro';
      shell.setAttribute('role', 'toolbar');
      shell.setAttribute('aria-label', msg('extName', 'FocalDeck'));

      const cue = document.createElement('div');
      cue.className = 'top-cue';
      cue.setAttribute('aria-hidden', 'true');

      const pill = document.createElement('div');
      pill.className = 'command-pill';

      this._buttons = {};

      // Cluster 1: Return + Hierarchy
      const navCluster = document.createElement('div');
      navCluster.className = 'cluster';

      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'return-btn';
      const returnLabel = msg('panelRestore', 'Return to tab');
      returnBtn.title = returnLabel;
      returnBtn.setAttribute('aria-label', returnLabel);
      returnBtn.innerHTML = `${ns.renderIcon('restore', 14)}<span>${msg('panelReturnShort', 'Return')}</span>`;
      returnBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.actions.onRestore?.();
      });
      this._buttons.restore = returnBtn;

      const btnShrink = this._makeToolButton('shrinkChild', msg('panelShrink', 'Shrink to child element'), () => this.actions.onShrink?.());
      const btnExpand = this._makeToolButton('expandParent', msg('panelExpand', 'Expand to parent element'), () => this.actions.onExpand?.());
      this._buttons.shrink = btnShrink;
      this._buttons.expand = btnExpand;

      if (isFullTab) {
        btnShrink.hidden = true;
        btnExpand.hidden = true;
      }

      navCluster.append(returnBtn, btnShrink, btnExpand);

      // Cluster 2: Contextual Media controls (iframe video + Cinema HUD toggle)
      const mediaSep = document.createElement('span');
      mediaSep.className = 'sep';
      mediaSep.hidden = true;

      const mediaCluster = document.createElement('div');
      mediaCluster.className = 'cluster';
      mediaCluster.hidden = true;

      const btnFrame = this._makeToolButton(
        'frameExpand',
        msg('panelFrameToggle', 'Isolate video inside iframe'),
        () => this.actions.onToggleFrame?.()
      );
      btnFrame.hidden = true;

      const btnPlayer = this._makeToolButton(
        'playerOff',
        msg('panelPlayerOn', 'Enable Cinema HUD player'),
        () => this.actions.onTogglePlayer?.()
      );
      btnPlayer.hidden = true;

      this._buttons.frame = btnFrame;
      this._buttons.player = btnPlayer;
      mediaCluster.append(btnFrame, btnPlayer);

      // Cluster 3: Stage utilities
      const utilSep = document.createElement('span');
      utilSep.className = 'sep';

      const utilCluster = document.createElement('div');
      utilCluster.className = 'cluster';

      const btnSaveBounds = this._makeToolButton('saveOff', msg('panelSaveBoundsOff', 'Lock window size & position'), () => this.actions.onToggleSaveBounds?.());
      const btnCapture = this._makeToolButton('camera', msg('panelScreenshot', 'Take snapshot'), () => this.actions.onCapture?.());
      const btnBookmark = this._makeToolButton('bookmarkOff', msg('panelBookmark', 'Toggle bookmark'), () => this.actions.onToggleBookmark?.());
      const btnShareLink = this._makeToolButton('link', msg('panelLink', 'Get direct link'), () => this.toggleLinkDialog());

      this._buttons.saveBounds = btnSaveBounds;
      this._buttons.capture = btnCapture;
      this._buttons.bookmark = btnBookmark;
      this._buttons.shareLink = btnShareLink;

      if (isFullTab) {
        btnSaveBounds.hidden = true;
      }
      if (!hasSelector) {
        btnSaveBounds.hidden = true;
        btnBookmark.hidden = true;
        btnShareLink.hidden = true;
      }

      utilCluster.append(btnSaveBounds, btnCapture, btnBookmark, btnShareLink);
      pill.append(navCluster, mediaSep, mediaCluster, utilSep, utilCluster);
      shell.append(cue, pill);
      shadow.appendChild(shell);
      document.body.appendChild(host);

      this._host = host;
      this._shadow = shadow;
      this._shell = shell;
      this._mediaCluster = mediaCluster;
      this._mediaSep = mediaSep;
      this._frameExpanded = false;
      this._playerForced = false;
    }

    _makeToolButton(iconName, label, onClick) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = ns.renderIcon(iconName, 16);
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      });
      return btn;
    }

    _syncMediaCluster() {
      if (!this._mediaCluster || !this._mediaSep) return;
      const show = !this._buttons.frame.hidden || !this._buttons.player.hidden;
      this._mediaCluster.hidden = !show;
      this._mediaSep.hidden = !show;
    }

    setHierarchyState({ canExpand, canShrink }) {
      if (this._buttons.expand) this._buttons.expand.disabled = !canExpand;
      if (this._buttons.shrink) this._buttons.shrink.disabled = !canShrink;
    }

    // Kept for backwards compatibility with resize hooks; top-center pill avoids scrollbar collision.
    setRightOffset() {}

    setBookmarkState(bookmarked) {
      this._isBookmarked = Boolean(bookmarked);
      const btn = this._buttons.bookmark;
      if (!btn) return;
      btn.classList.toggle('active', this._isBookmarked);
      btn.innerHTML = ns.renderIcon(this._isBookmarked ? 'bookmarkOn' : 'bookmarkOff', 16);
    }

    setBoundsSavedState(saved) {
      this._isBoundsSaved = Boolean(saved);
      const btn = this._buttons.saveBounds;
      if (!btn) return;
      const label = this._isBoundsSaved
        ? msg('panelSaveBoundsOn', 'Unlock saved window size & position')
        : msg('panelSaveBoundsOff', 'Lock window size & position');
      btn.classList.toggle('active', this._isBoundsSaved);
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = ns.renderIcon(this._isBoundsSaved ? 'saveOn' : 'saveOff', 16);
    }

    setFrameControl(visible, expanded = false) {
      const btn = this._buttons.frame;
      if (!btn) return;
      this._frameExpanded = Boolean(expanded);
      btn.hidden = !visible;
      btn.classList.toggle('active', this._frameExpanded);
      btn.innerHTML = ns.renderIcon(this._frameExpanded ? 'frameReset' : 'frameExpand', 16);
      this._syncMediaCluster();
    }

    setPlayerControl(visible, active = false) {
      const btn = this._buttons.player;
      if (!btn) return;
      this._playerForced = Boolean(active);
      btn.hidden = !visible;
      btn.classList.toggle('active', this._playerForced);
      const label = this._playerForced
        ? msg('panelPlayerOff', 'Disable Cinema HUD player')
        : msg('panelPlayerOn', 'Enable Cinema HUD player');
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = ns.renderIcon(this._playerForced ? 'playerOn' : 'playerOff', 16);
      this._syncMediaCluster();
    }

    hideForCapture() {
      if (this._shell) this._shell.hidden = true;
    }

    restoreAfterCapture() {
      if (this._shell) this._shell.hidden = false;
    }

    toggleLinkDialog() {
      if (this._dialog) {
        this.closeLinkDialog();
        return;
      }
      if (!this._shadow) return;
      const url = this.actions.getShareUrl?.() || location.href;
      const dialog = document.createElement('dialog');
      dialog.className = 'link-dialog';
      dialog.setAttribute('closedby', 'any');
      dialog.setAttribute('aria-labelledby', 'focal-link-title');

      const heading = document.createElement('h2');
      heading.id = 'focal-link-title';
      heading.textContent = msg('dialogLinkTitle', 'Direct FocalDeck stage link');

      const form = document.createElement('form');
      form.method = 'dialog';

      const textarea = document.createElement('textarea');
      textarea.readOnly = true;
      textarea.rows = 3;
      textarea.value = url;

      const actions = document.createElement('div');
      actions.className = 'dialog-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'dialog-btn';
      copyBtn.innerHTML = `${ns.renderIcon('copy', 14)}<span>${msg('dialogCopy', 'Copy')}</span>`;
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          textarea.select();
          document.execCommand?.('copy');
        }
        copyBtn.innerHTML = `${ns.renderIcon('check', 14)}<span>${msg('dialogCopied', 'Copied')}</span>`;
      });

      const okBtn = document.createElement('button');
      okBtn.type = 'submit';
      okBtn.className = 'dialog-btn primary';
      okBtn.textContent = msg('dialogOk', 'Done');

      actions.append(copyBtn, okBtn);
      form.append(textarea, actions);
      dialog.append(heading, form);

      if (!('closedBy' in HTMLDialogElement.prototype)) {
        dialog.addEventListener('click', (event) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const inside =
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width;
          if (!inside) dialog.close();
        });
      }

      dialog.addEventListener('close', () => {
        if (this._dialog === dialog) this.closeLinkDialog();
      });

      this._shadow.appendChild(dialog);
      dialog.showModal();
      textarea.focus();
      textarea.select();
      this._dialog = dialog;
    }

    closeLinkDialog() {
      if (!this._dialog) return;
      const d = this._dialog;
      this._dialog = null;
      if (d.open) d.close();
      d.remove();
    }

    unmount() {
      this.closeLinkDialog();
      if (this._host) {
        this._host.remove();
        this._host = null;
      }
      this._shadow = null;
      this._shell = null;
      this._mediaCluster = null;
      this._mediaSep = null;
      this._buttons = {};
    }
  }

  class PageBadgeManager {
    constructor({ onPick, onHoverStart, onHoverEnd } = {}) {
      this.onPick = onPick;
      this.onHoverStart = onHoverStart;
      this.onHoverEnd = onHoverEnd;
      this.selectors = [];
      this.hidden = false;
      this.disabled = false;

      this._host = null;
      this._shadow = null;
      this._entries = new Map();
      this._domObserver = null;
      this._timers = { dom: null, scrollRaf: 0, resize: null };

      this._onScroll = this._onScroll.bind(this);
      this._onResize = this._onResize.bind(this);
    }

    setData(selectors, hidden) {
      this.clear();
      this.selectors = Array.isArray(selectors) ? selectors : [];
      this.hidden = Boolean(hidden);
      if (this.hidden || this.disabled || this.selectors.length === 0) return;
      this._startListening();
      this.refresh();
    }

    setDisabled(disabled) {
      this.disabled = Boolean(disabled);
      if (this.disabled) {
        this.clear();
      }
    }

    clear() {
      clearTimeout(this._timers.dom);
      if (this._timers.scrollRaf) cancelAnimationFrame(this._timers.scrollRaf);
      clearTimeout(this._timers.resize);
      this._timers = { dom: null, scrollRaf: 0, resize: null };
      if (this._domObserver) {
        this._domObserver.disconnect();
        this._domObserver = null;
      }
      window.removeEventListener('scroll', this._onScroll, true);
      window.removeEventListener('resize', this._onResize);
      this._entries.clear();
      if (this._host) {
        this._host.remove();
        this._host = null;
        this._shadow = null;
      }
    }

    _ensureHost() {
      if (this._host && this._host.isConnected) return true;
      if (!document.body) return false;
      if (!badgeSheet) {
        badgeSheet = new CSSStyleSheet();
        badgeSheet.replaceSync(BADGE_STYLES);
      }
      const host = document.createElement('div');
      host.setAttribute('data-focal-ui', '1');
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [badgeSheet];
      document.body.appendChild(host);
      this._host = host;
      this._shadow = shadow;
      return true;
    }

    _startListening() {
      if (!document.body) return;
      window.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
      window.addEventListener('resize', this._onResize, { passive: true });
      this._domObserver = new MutationObserver(() => {
        if (document.hidden) return;
        if (this._timers.dom) clearTimeout(this._timers.dom);
        this._timers.dom = setTimeout(() => {
          this._timers.dom = null;
          if (!document.hidden) this.refresh();
        }, 320);
      });
      this._domObserver.observe(document.body, { childList: true, subtree: true });
    }

    _onScroll() {
      if (this._timers.scrollRaf) return;
      this._timers.scrollRaf = requestAnimationFrame(() => {
        this._timers.scrollRaf = 0;
        this._repositionAll();
      });
    }

    _onResize() {
      if (this._timers.resize) clearTimeout(this._timers.resize);
      this._timers.resize = setTimeout(() => {
        this._timers.resize = null;
        this._repositionAll();
      }, 100);
    }

    _isInViewport(rect) {
      return rect.width > 0 && rect.height > 0 &&
        rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight && rect.left < window.innerWidth;
    }

    refresh() {
      if (this.hidden || this.disabled || this.selectors.length === 0) return;
      const pending = [];
      for (const selector of this.selectors) {
        const nodes = ns.Selector.querySafe(selector);
        for (const el of nodes) {
          if (this._entries.has(el)) continue;
          const rect = el.getBoundingClientRect();
          if (!this._isInViewport(rect)) continue;
          pending.push(el);
        }
      }
      if (pending.length > 0 && this._ensureHost()) {
        const frag = document.createDocumentFragment();
        const title = msg('badgeLaunchStage', 'Open in FocalDeck stage');
        const iconHtml = ns.renderIcon('focalBadge', 15);
        for (const el of pending) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'badge-btn';
          btn.title = title;
          btn.setAttribute('aria-label', title);
          btn.innerHTML = iconHtml;

          btn.addEventListener('mouseenter', () => this.onHoverStart?.(el));
          btn.addEventListener('mouseleave', () => this.onHoverEnd?.());
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.onHoverEnd?.();
            this.onPick?.(el);
          });

          frag.appendChild(btn);
          this._entries.set(el, { btn, pos: { left: -999, top: -999, visible: false } });
        }
        this._shadow.appendChild(frag);
      }
      this._repositionAll();
    }

    _repositionAll() {
      if (this._entries.size === 0) return;

      // Phase 1: Batch all layout reads before any DOM writes (zero layout thrashing)
      const snapshot = [];
      for (const [el, entry] of this._entries.entries()) {
        if (!el.isConnected) {
          snapshot.push({ el, entry, remove: true, rect: null });
          continue;
        }
        const rect = el.getBoundingClientRect();
        snapshot.push({
          el,
          entry,
          remove: rect.width === 0 && rect.height === 0 && el.getClientRects().length === 0,
          rect
        });
      }

      // Phase 2: Compute positions and batch DOM writes
      const placed = [];
      for (const item of snapshot) {
        const { el, entry, remove, rect } = item;
        if (remove) {
          entry.btn.remove();
          this._entries.delete(el);
          continue;
        }
        if (!this._isInViewport(rect)) {
          if (entry.pos.visible) {
            entry.pos.visible = false;
            entry.btn.style.display = 'none';
          }
          continue;
        }
        let left = rect.left;
        let top = rect.top;
        let vertical = true;
        if (left < 30) {
          top = Math.max(4, top - 26);
          vertical = false;
        } else {
          left = Math.max(4, left - 28);
          vertical = true;
        }
        for (const p of placed) {
          if (Math.abs(p.left - left) < 28 && Math.abs(p.top - top) < 26) {
            if (vertical) top = p.top + 26;
            else left = p.left + 28;
          }
        }
        const rx = Math.round(left);
        const ry = Math.round(top);
        placed.push({ left: rx, top: ry });
        if (!entry.pos.visible) {
          entry.pos.visible = true;
          entry.btn.style.display = 'grid';
        }
        if (entry.pos.left !== rx || entry.pos.top !== ry) {
          entry.pos.left = rx;
          entry.pos.top = ry;
          entry.btn.style.left = `${rx}px`;
          entry.btn.style.top = `${ry}px`;
        }
      }
    }
  }

  ns.OverlayUi = OverlayUi;
  ns.PageBadgeManager = PageBadgeManager;
  window.__FocalDeckRuntimeLoaded = true;
})();
