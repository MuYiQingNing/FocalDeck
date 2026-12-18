(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const PLAYER_STYLES = `
    :host {
      all: initial;
      contain: layout style;
      --ink: #f8fafc;
      --muted: rgba(248, 250, 252, 0.62);
      --panel: rgba(12, 12, 16, 0.94);
      --panel-elev: rgba(20, 20, 27, 0.95);
      --line: rgba(255, 255, 255, 0.12);
      --accent: #f43f5e;
      --accent-strong: #e11d48;
      --accent-bright: #fb7185;
      --accent-soft: rgba(244, 63, 94, 0.22);
      font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif;
      color-scheme: dark;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      user-select: none;
    }

    .hud {
      position: fixed;
      left: 12px;
      right: 12px;
      bottom: 12px;
      padding: 8px 12px 6px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      border-radius: 14px;
      border: 1px solid var(--line);
      background: var(--panel);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
      z-index: 2147483645;
      transform: translateY(calc(100% + 20px));
      opacity: 0;
      transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
    }

    .hud.visible,
    .hud:hover,
    .hud:focus-within {
      transform: translateY(0);
      opacity: 1;
    }

    .hud[hidden],
    .filters[hidden] {
      display: none !important;
    }

    .progress-area {
      position: relative;
      width: 100%;
      height: 12px;
      display: flex;
      align-items: center;
      cursor: pointer;
    }

    .progress-track {
      position: relative;
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.16);
      overflow: hidden;
      transition: height 0.12s ease;
    }

    .progress-area:hover .progress-track,
    .progress-area:focus-visible .progress-track {
      height: 7px;
    }

    .progress-area:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: 2px;
      border-radius: 4px;
    }

    .buf-seg {
      position: absolute;
      top: 0;
      bottom: 0;
      background: rgba(255, 255, 255, 0.28);
      pointer-events: none;
    }

    .progress-fill {
      position: absolute;
      top: 0;
      left: 0;
      bottom: 0;
      width: 100%;
      transform: scaleX(0);
      transform-origin: left center;
      will-change: transform;
      background: linear-gradient(90deg, var(--accent-strong) 0%, var(--accent-bright) 100%);
      pointer-events: none;
    }

    .progress-tip {
      position: absolute;
      bottom: 18px;
      transform: translateX(-50%);
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--accent-strong);
      color: #ffffff;
      font: 600 11px/16px ui-monospace, "Cascadia Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
      box-shadow: 0 4px 12px rgba(225, 29, 72, 0.45);
      pointer-events: none;
      display: none;
    }

    .progress-area:hover .progress-tip {
      display: block;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 4px;
      min-height: 30px;
    }

    .spacer {
      flex: 1;
    }

    .btn {
      appearance: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .btn:hover {
      background: rgba(255, 255, 255, 0.10);
      color: var(--accent-bright);
    }

    .btn:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: -2px;
    }

    .btn.active {
      color: var(--accent-bright);
      background: var(--accent-soft);
    }

    .btn.small {
      width: 20px;
      height: 24px;
      color: var(--muted);
    }

    .btn[hidden] {
      display: none !important;
    }

    .spinner {
      width: 16px;
      height: 16px;
      margin: 0 6px;
      border: 2px solid rgba(255, 255, 255, 0.22);
      border-top-color: var(--accent-bright);
      border-radius: 50%;
      animation: focal-spin 0.7s linear infinite;
      display: none;
    }

    .time-readout {
      padding: 0 6px 0 4px;
      font: 500 11.5px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
      white-space: nowrap;
    }

    .time-readout .dur {
      color: var(--muted);
    }

    .vol-group {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .vol-slider {
      width: 0;
      opacity: 0;
      margin: 0;
      accent-color: var(--accent);
      cursor: pointer;
      transition: width 0.18s ease, opacity 0.18s ease;
    }

    .vol-group:hover .vol-slider,
    .vol-group:focus-within .vol-slider {
      width: 66px;
      opacity: 1;
    }

    .speed-group {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      padding: 0 3px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.05);
    }

    .speed-val {
      min-width: 30px;
      text-align: center;
      font: 600 11px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .filters {
      position: fixed;
      right: 12px;
      bottom: 76px;
      width: 236px;
      padding: 10px;
      border-radius: 14px;
      border: 1px solid rgba(244, 63, 94, 0.36);
      background: var(--panel-elev);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: var(--ink);
      box-shadow: 0 16px 38px rgba(0, 0, 0, 0.58);
      z-index: 2147483646;
    }

    .fx-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 3px;
      margin-bottom: 10px;
      border-radius: 9px;
      background: rgba(255, 255, 255, 0.06);
    }

    .fx-tab {
      appearance: none;
      height: 26px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      font: 600 11.5px/1 inherit;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease;
    }

    .fx-tab:hover {
      color: var(--ink);
    }

    .fx-tab[aria-selected="true"] {
      background: var(--accent-strong);
      color: #ffffff;
    }

    .fx-tab:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: -2px;
    }

    .filter-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 2px;
      color: var(--muted);
    }

    .filter-row input[type="range"] {
      flex: 1;
      min-width: 0;
      margin: 0;
      accent-color: var(--accent);
      cursor: pointer;
    }

    .fx-val {
      min-width: 36px;
      text-align: right;
      font: 500 10.5px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .preview-box {
      position: relative;
      margin: 8px auto 2px;
      width: 196px;
      height: 110px;
      background: #09090d;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid var(--line);
    }

    .preview-canvas {
      position: absolute;
      display: block;
    }

    .preview-viewport {
      position: absolute;
      left: 0;
      top: 0;
      border: 1px solid var(--accent-bright);
      background: var(--accent-soft);
      cursor: grab;
    }

    .preview-viewport:active {
      cursor: grabbing;
    }

    .filter-footer {
      display: flex;
      justify-content: flex-end;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--line);
    }

    .reset-btn {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 26px;
      padding: 0 10px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.05);
      color: var(--muted);
      font: 600 11px/1 inherit;
      cursor: pointer;
      transition: color 0.14s ease, background-color 0.14s ease;
    }

    .reset-btn:hover {
      color: var(--ink);
      background: rgba(255, 255, 255, 0.11);
    }

    .reset-btn:focus-visible {
      outline: 2px solid var(--accent-bright);
      outline-offset: 1px;
    }

    @keyframes focal-spin {
      to { transform: rotate(360deg); }
    }

    @media (prefers-reduced-motion: reduce) {
      .hud, .progress-track, .btn, .vol-slider, .fx-tab, .reset-btn {
        transition: none;
      }
      .spinner {
        animation: none;
      }
    }
  `;

  let sharedSheet = null;
  function getSheet() {
    if (!sharedSheet) {
      sharedSheet = new CSSStyleSheet();
      sharedSheet.replaceSync(PLAYER_STYLES);
    }
    return sharedSheet;
  }

  function msg(key, fallback = '') {
    return chrome.i18n.getMessage(key) || fallback;
  }

  function formatDuration(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function formatFxReadout(key, val) {
    if (key === 'rotate') return `${Math.round(val)}°`;
    if (key === 'zoom') return `${Number(val).toFixed(1)}×`;
    if (key === 'blur') return `${Number(val).toFixed(1)}px`;
    return `${Math.round(Number(val) * 100)}%`;
  }

  class MediaPlayer {
    constructor(hostBridge = {}) {
      this.hostBridge = hostBridge;
      this.active = false;
      this.video = null;
      this._hadNativeControls = false;
      this._origState = null;

      this._host = null;
      this._shadow = null;
      this._bar = null;
      this._filtersWin = null;
      this._els = {};

      this._filtersOpen = false;
      this._activeFxTab = 'color'; // 'color' | 'frame'
      this._wasFiltersVisibleBeforeCapture = false;
      this._isRemoteFullscreen = false;
      this._draggingViewport = false;
      this._hideBarTimer = null;
      this._previewTimer = null;
      this._lastMoveTs = 0;
      this._lastTimeTs = 0;
      this._lastProgressTs = 0;
      this._lastCurText = '';
      this._lastDurText = '';
      this._lastBufferedSig = '';
      this._lastPaused = null;
      this._lastMuted = null;

      this._fx = this._defaultFx();
      this._bindHandlers();
    }

    _defaultFx() {
      return {
        saturate: 1,
        brightness: 1,
        contrast: 1,
        blur: 0,
        rotate: 0,
        zoom: 1,
        panX: 0,
        panY: 0,
        canvas: { left: 0, top: 0, width: 196, height: 110, scale: 1, boxW: 196, boxH: 110 },
        viewport: { left: 0, top: 0, width: 196, height: 110 }
      };
    }

    _bindHandlers() {
      this._onVideoPlay = () => this._syncPlayState();
      this._onVideoPause = () => {
        this._syncPlayState();
        this._stopPreviewLoop();
      };
      this._onVideoSeeked = () => {
        if (this._filtersOpen && this._activeFxTab === 'frame') this._drawPreviewFrame();
      };
      this._onTimeUpdate = (e) => this._updateTime(e);
      this._onProgress = (e) => this._updateBuffered(e);
      this._onVolumeChange = () => this._syncVolumeFromVideo();
      this._onWaiting = () => this._setLoading(true);
      this._onCanPlay = () => this._setLoading(false);
      this._onMetaLoaded = () => this.refreshPreviewGeometry();
      this._onVideoDblClick = (e) => this._toggleFullscreen(e);
      this._onVideoClick = (e) => {
        if (e.target === this.video) {
          e.stopPropagation();
          this._togglePlay();
        }
      };
      this._onEnterPip = () => {
        this._els.pipBtn?.classList.add('active');
        this._els.pipBtn?.setAttribute('aria-pressed', 'true');
        this.hostBridge.onMinimizeWindow?.();
      };
      this._onLeavePip = () => {
        this._els.pipBtn?.classList.remove('active');
        this._els.pipBtn?.setAttribute('aria-pressed', 'false');
        this.hostBridge.onRestoreWindow?.();
      };
      this._onFullscreenChange = () => this.setFullscreenIcon(Boolean(document.fullscreenElement));
      this._onWindowResize = () => this.refreshPreviewGeometry();
      this._onWindowMouseMove = (e) => this._onGlobalMouseMove(e);
      this._onWindowMouseUp = () => { this._draggingViewport = false; };
      this._onWindowWheel = (e) => this._onGlobalWheel(e);
      this._onWindowKeyDown = (e) => this._onGlobalKeyDown(e);
    }

    attach(videoEl, { force = false } = {}) {
      if (!videoEl || videoEl.tagName !== 'VIDEO' || this.active) return false;
      const hadControls = videoEl.hasAttribute('controls');
      if (hadControls && !force) return false;

      this._origState = {
        playbackRate: Number(videoEl.playbackRate) || 1,
        volume: Number.isFinite(videoEl.volume) ? videoEl.volume : 1,
        muted: Boolean(videoEl.muted),
        transform: videoEl.style.getPropertyValue('transform'),
        transformPriority: videoEl.style.getPropertyPriority('transform'),
        filter: videoEl.style.getPropertyValue('filter'),
        filterPriority: videoEl.style.getPropertyPriority('filter')
      };

      this._hadNativeControls = hadControls && force;
      if (this._hadNativeControls) {
        videoEl.removeAttribute('controls');
      }

      this.video = videoEl;
      this.video.classList.add('focal-stage-video');
      this._fx = this._defaultFx();
      this._buildUi();
      this._subscribeEvents();
      this.active = true;
      this._syncPlayState();
      this._syncVolumeFromVideo();
      this._syncSpeedReadout();
      this._updateTime();
      this._updateBuffered();
      this.setFullscreenIcon(Boolean(document.fullscreenElement));
      return true;
    }

    detach() {
      if (!this.active) return;
      clearTimeout(this._hideBarTimer);
      this._hideBarTimer = null;
      this._stopPreviewLoop();

      if (document.pictureInPictureElement === this.video) {
        document.exitPictureInPicture().catch(() => {});
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      this._unsubscribeEvents();
      this._restoreVideoInlineFilters();

      if (this.video) {
        this.video.classList.remove('focal-stage-video');
        if (this._hadNativeControls) {
          this.video.setAttribute('controls', '');
        }
        if (this._origState) {
          try {
            this.video.playbackRate = this._origState.playbackRate;
            this.video.volume = this._origState.volume;
            this.video.muted = this._origState.muted;
          } catch {}
        }
      }

      if (this._host) {
        this._host.remove();
        this._host = null;
      }
      this._shadow = null;
      this._bar = null;
      this._filtersWin = null;
      this._els = {};
      this.video = null;
      this._origState = null;
      this._hadNativeControls = false;
      this._filtersOpen = false;
      this._activeFxTab = 'color';
      this._isRemoteFullscreen = false;
      this._draggingViewport = false;
      this._lastCurText = '';
      this._lastDurText = '';
      this._lastBufferedSig = '';
      this._lastPaused = null;
      this._lastMuted = null;
      this.active = false;
    }

    _buildUi() {
      const host = document.createElement('div');
      host.setAttribute('data-focal-ui', '1');
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [getSheet()];

      // Stop all pointer/keyboard leaks from Shadow DOM UI back to host page
      host.addEventListener('click', (e) => e.stopPropagation());
      host.addEventListener('mousedown', (e) => e.stopPropagation());
      host.addEventListener('keydown', (e) => e.stopPropagation());

      const bar = document.createElement('div');
      bar.className = 'hud visible';
      bar.innerHTML = `
        <div class="progress-area" role="slider" tabindex="0" aria-label="${msg('playerSeek', 'Seek')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="progress-track">
            <div class="buf-layer"></div>
            <div class="progress-fill"></div>
          </div>
          <span class="progress-tip">00:00</span>
        </div>
        <div class="row">
          <button type="button" class="btn" data-act="play" aria-label="${msg('playerPlay', 'Play')}"></button>
          <div class="spinner" aria-hidden="true"></div>
          <div class="time-readout"><span class="cur">00:00</span><span class="dur"> / --:--</span></div>
          <div class="vol-group">
            <button type="button" class="btn" data-act="mute" aria-label="${msg('playerMute', 'Mute')}" aria-pressed="false"></button>
            <input type="range" class="vol-slider" min="0" max="1" step="0.05" aria-label="${msg('playerVolume', 'Volume')}">
          </div>
          <div class="speed-group">
            <button type="button" class="btn small" data-act="speedDown" aria-label="${msg('playerSpeedDown', 'Slower')}">${ns.renderIcon('minus', 13)}</button>
            <button type="button" class="btn" style="width:auto;padding:0 4px;" data-act="speedReset" aria-label="${msg('playerSpeedReset', 'Reset speed')}"><span class="speed-val">1.0×</span></button>
            <button type="button" class="btn small" data-act="speedUp" aria-label="${msg('playerSpeedUp', 'Faster')}">${ns.renderIcon('plus', 13)}</button>
          </div>
          <span class="spacer"></span>
          <button type="button" class="btn" data-act="filters" aria-label="${msg('playerFilters', 'Cinema grading & frame')}" aria-expanded="false">${ns.renderIcon('filters', 16)}</button>
          <button type="button" class="btn" data-act="pip" aria-label="${msg('playerPip', 'Picture in picture')}" aria-pressed="false">${ns.renderIcon('pipOff', 16)}</button>
          <button type="button" class="btn" data-act="fullscreen" aria-label="${msg('playerFullscreen', 'Fullscreen')}" aria-pressed="false">${ns.renderIcon('fullscreenOn', 16)}</button>
        </div>
      `;

      shadow.appendChild(bar);
      document.body.appendChild(host);

      this._host = host;
      this._shadow = shadow;
      this._bar = bar;
      this._filtersWin = null;

      const q = (sel) => bar.querySelector(sel);
      this._els = {
        progressArea: q('.progress-area'),
        bufLayer: q('.buf-layer'),
        progressFill: q('.progress-fill'),
        progressTip: q('.progress-tip'),
        playBtn: q('[data-act="play"]'),
        spinner: q('.spinner'),
        timeReadout: q('.time-readout'),
        curTime: q('.cur'),
        durTime: q('.dur'),
        muteBtn: q('[data-act="mute"]'),
        volSlider: q('.vol-slider'),
        speedVal: q('.speed-val'),
        filtersBtn: q('[data-act="filters"]'),
        pipBtn: q('[data-act="pip"]'),
        fullBtn: q('[data-act="fullscreen"]'),
        fxInputs: {},
        fxVals: {}
      };

      if (!document.pictureInPictureEnabled) {
        this._els.pipBtn.hidden = true;
      }

      this._wireUiEvents();
      this._scheduleAutoHide();
    }

    _ensureFiltersUi() {
      if (this._filtersWin || !this._shadow) return;
      const filters = document.createElement('div');
      filters.className = 'filters';
      filters.hidden = true;
      filters.innerHTML = `
        <div class="fx-tabs" role="tablist">
          <button type="button" class="fx-tab" role="tab" data-fxtab="color" aria-selected="true">${msg('playerTabColor', 'Color')}</button>
          <button type="button" class="fx-tab" role="tab" data-fxtab="frame" aria-selected="false">${msg('playerTabFrame', 'Frame')}</button>
        </div>
        <div class="page-color" role="tabpanel">
          <label class="filter-row">${ns.renderIcon('saturate', 15)}<input type="range" data-fx="saturate" min="0" max="2" step="0.1" value="1" aria-label="${msg('filterSaturate', 'Saturation')}"><span class="fx-val" data-fxval="saturate">100%</span></label>
          <label class="filter-row">${ns.renderIcon('brightness', 15)}<input type="range" data-fx="brightness" min="0.3" max="2.5" step="0.1" value="1" aria-label="${msg('filterBrightness', 'Brightness')}"><span class="fx-val" data-fxval="brightness">100%</span></label>
          <label class="filter-row">${ns.renderIcon('contrast', 15)}<input type="range" data-fx="contrast" min="0.3" max="2" step="0.05" value="1" aria-label="${msg('filterContrast', 'Contrast')}"><span class="fx-val" data-fxval="contrast">100%</span></label>
          <label class="filter-row">${ns.renderIcon('blur', 15)}<input type="range" data-fx="blur" min="0" max="2" step="0.05" value="0" aria-label="${msg('filterBlur', 'Blur')}"><span class="fx-val" data-fxval="blur">0.0px</span></label>
        </div>
        <div class="page-frame" role="tabpanel" hidden>
          <label class="filter-row">${ns.renderIcon('rotate', 15)}<input type="range" data-fx="rotate" min="0" max="360" step="1" value="0" aria-label="${msg('filterRotate', 'Rotate')}"><span class="fx-val" data-fxval="rotate">0°</span></label>
          <label class="filter-row">${ns.renderIcon('zoom', 15)}<input type="range" data-fx="zoom" min="1" max="10" step="0.1" value="1" aria-label="${msg('filterZoom', 'Zoom')}"><span class="fx-val" data-fxval="zoom">1.0×</span></label>
          <div class="preview-box">
            <canvas class="preview-canvas" width="196" height="110"></canvas>
            <div class="preview-viewport"></div>
          </div>
        </div>
        <div class="filter-footer">
          <button type="button" class="reset-btn" data-act="resetFx">${ns.renderIcon('reset', 13)}<span>${msg('playerFiltersReset', 'Reset')}</span></button>
        </div>
      `;

      this._shadow.appendChild(filters);
      this._filtersWin = filters;

      const q = (sel) => filters.querySelector(sel);
      this._els.tabColor = q('[data-fxtab="color"]');
      this._els.tabFrame = q('[data-fxtab="frame"]');
      this._els.pageColor = q('.page-color');
      this._els.pageFrame = q('.page-frame');
      this._els.previewBox = q('.preview-box');
      this._els.previewCanvas = q('.preview-canvas');
      this._els.previewViewport = q('.preview-viewport');
      this._els.fxInputs = {
        saturate: q('[data-fx="saturate"]'),
        brightness: q('[data-fx="brightness"]'),
        contrast: q('[data-fx="contrast"]'),
        blur: q('[data-fx="blur"]'),
        rotate: q('[data-fx="rotate"]'),
        zoom: q('[data-fx="zoom"]')
      };
      this._els.fxVals = {
        saturate: q('[data-fxval="saturate"]'),
        brightness: q('[data-fxval="brightness"]'),
        contrast: q('[data-fxval="contrast"]'),
        blur: q('[data-fxval="blur"]'),
        rotate: q('[data-fxval="rotate"]'),
        zoom: q('[data-fxval="zoom"]')
      };

      for (const [key, input] of Object.entries(this._els.fxInputs)) {
        const applyVal = (next) => {
          this._fx[key] = next;
          if (this._els.fxVals[key]) {
            this._els.fxVals[key].textContent = formatFxReadout(key, next);
          }
          if (key === 'zoom') this._updateViewportGeometry();
          this._applyFiltersToVideo();
        };
        input.addEventListener('input', () => applyVal(parseFloat(input.value)));
        input.addEventListener('wheel', (e) => {
          e.preventDefault();
          const step = parseFloat(input.step) || 0.1;
          const min = parseFloat(input.min);
          const max = parseFloat(input.max);
          const next = Math.min(max, Math.max(min, Math.round((parseFloat(input.value) + (e.deltaY < 0 ? step : -step)) * 1000) / 1000));
          input.value = String(next);
          applyVal(next);
        }, { passive: false });
      }

      this._els.previewViewport.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this._draggingViewport = true;
      });
      this._els.previewBox.addEventListener('mousemove', (e) => {
        if (!this._draggingViewport || this._fx.zoom <= 1) return;
        this._panBy(e.movementX, e.movementY);
      });
    }

    _wireUiEvents() {
      const actionMap = {
        play: () => this._togglePlay(),
        mute: () => this._toggleMute(),
        speedReset: () => this._adjustSpeed('reset'),
        speedDown: () => this._adjustSpeed('down'),
        speedUp: () => this._adjustSpeed('up'),
        filters: () => this._toggleFilters(),
        pip: () => this._togglePip(),
        fullscreen: (e) => this._toggleFullscreen(e),
        resetFx: () => this._resetFilters()
      };

      this._shadow.addEventListener('click', (e) => {
        const tabBtn = e.target.closest?.('[data-fxtab]');
        if (tabBtn) {
          e.preventDefault();
          this._setFilterTab(tabBtn.dataset.fxtab);
          return;
        }
        const btn = e.target.closest?.('[data-act]');
        if (!btn) return;
        e.preventDefault();
        actionMap[btn.dataset.act]?.(e);
      });

      const progress = this._els.progressArea;
      progress.addEventListener('click', (e) => {
        const rect = progress.getBoundingClientRect();
        if (rect.width <= 0 || !Number.isFinite(this.video?.duration) || this.video.duration <= 0) return;
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        this.video.currentTime = ratio * this.video.duration;
        this._updateTime();
      });
      progress.addEventListener('mousemove', (e) => {
        const rect = progress.getBoundingClientRect();
        if (rect.width <= 0) return;
        const offset = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
        this._els.progressTip.style.left = `${offset}px`;
        const dur = this.video?.duration;
        this._els.progressTip.textContent =
          Number.isFinite(dur) && dur > 0 ? formatDuration((offset / rect.width) * dur) : '--:--';
      });
      progress.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this._seekBy(5);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this._seekBy(-5);
        }
      });

      this._els.volSlider.addEventListener('input', () => {
        const v = Math.min(1, Math.max(0, parseFloat(this._els.volSlider.value) || 0));
        this.video.volume = v;
        if (v > 0 && this.video.muted) this.video.muted = false;
      });
    }

    _subscribeEvents() {
      window.addEventListener('mousemove', this._onWindowMouseMove, true);
      window.addEventListener('mouseup', this._onWindowMouseUp, true);
      window.addEventListener('wheel', this._onWindowWheel, { capture: true, passive: false });
      window.addEventListener('keydown', this._onWindowKeyDown, true);
      window.addEventListener('resize', this._onWindowResize, { passive: true });
      document.addEventListener('fullscreenchange', this._onFullscreenChange);

      this.video.addEventListener('click', this._onVideoClick, true);
      this.video.addEventListener('dblclick', this._onVideoDblClick, true);
      this.video.addEventListener('play', this._onVideoPlay);
      this.video.addEventListener('pause', this._onVideoPause);
      this.video.addEventListener('seeked', this._onVideoSeeked);
      this.video.addEventListener('timeupdate', this._onTimeUpdate);
      this.video.addEventListener('progress', this._onProgress);
      this.video.addEventListener('volumechange', this._onVolumeChange);
      this.video.addEventListener('waiting', this._onWaiting);
      this.video.addEventListener('seeking', this._onWaiting);
      this.video.addEventListener('loadstart', this._onWaiting);
      this.video.addEventListener('abort', this._onWaiting);
      this.video.addEventListener('canplay', this._onCanPlay);
      this.video.addEventListener('loadedmetadata', this._onMetaLoaded);
      this.video.addEventListener('enterpictureinpicture', this._onEnterPip, true);
      this.video.addEventListener('leavepictureinpicture', this._onLeavePip, true);
    }

    _unsubscribeEvents() {
      window.removeEventListener('mousemove', this._onWindowMouseMove, true);
      window.removeEventListener('mouseup', this._onWindowMouseUp, true);
      window.removeEventListener('wheel', this._onWindowWheel, { capture: true });
      window.removeEventListener('keydown', this._onWindowKeyDown, true);
      window.removeEventListener('resize', this._onWindowResize);
      document.removeEventListener('fullscreenchange', this._onFullscreenChange);

      if (!this.video) return;
      this.video.removeEventListener('click', this._onVideoClick, true);
      this.video.removeEventListener('dblclick', this._onVideoDblClick, true);
      this.video.removeEventListener('play', this._onVideoPlay);
      this.video.removeEventListener('pause', this._onVideoPause);
      this.video.removeEventListener('seeked', this._onVideoSeeked);
      this.video.removeEventListener('timeupdate', this._onTimeUpdate);
      this.video.removeEventListener('progress', this._onProgress);
      this.video.removeEventListener('volumechange', this._onVolumeChange);
      this.video.removeEventListener('waiting', this._onWaiting);
      this.video.removeEventListener('seeking', this._onWaiting);
      this.video.removeEventListener('loadstart', this._onWaiting);
      this.video.removeEventListener('abort', this._onWaiting);
      this.video.removeEventListener('canplay', this._onCanPlay);
      this.video.removeEventListener('loadedmetadata', this._onMetaLoaded);
      this.video.removeEventListener('enterpictureinpicture', this._onEnterPip, true);
      this.video.removeEventListener('leavepictureinpicture', this._onLeavePip, true);
    }

    _scheduleAutoHide() {
      clearTimeout(this._hideBarTimer);
      this._hideBarTimer = setTimeout(() => {
        if (this._bar) this._bar.classList.remove('visible');
      }, 4000);
    }

    _onGlobalMouseMove(e) {
      if (e.timeStamp - this._lastMoveTs < 180) return;
      this._lastMoveTs = e.timeStamp;
      if (this._bar) {
        this._bar.classList.add('visible');
        this._scheduleAutoHide();
      }
    }

    _onGlobalWheel(e) {
      if (e.target === this.video) {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 0.05 : -0.05;
        this.video.volume = Math.min(1, Math.max(0, Math.round((this.video.volume + delta) * 100) / 100));
      }
    }

    _onGlobalKeyDown(e) {
      if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t === this._host || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        return;
      }
      switch (e.key) {
        case 'Escape':
          if (document.fullscreenElement || (!document.fullscreenEnabled && this._isRemoteFullscreen)) {
            e.preventDefault();
            e.stopPropagation();
            this._toggleFullscreen(e);
          }
          break;
        case ' ':
          e.preventDefault();
          e.stopPropagation();
          this._togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          e.stopPropagation();
          this._seekBy(-5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          e.stopPropagation();
          this._seekBy(5);
          break;
        case 'ArrowUp':
          e.preventDefault();
          e.stopPropagation();
          this.video.volume = Math.min(1, Math.round((this.video.volume + 0.05) * 100) / 100);
          break;
        case 'ArrowDown':
          e.preventDefault();
          e.stopPropagation();
          this.video.volume = Math.max(0, Math.round((this.video.volume - 0.05) * 100) / 100);
          break;
        case '+':
        case '=':
          e.preventDefault();
          e.stopPropagation();
          this._adjustSpeed('up');
          break;
        case '-':
        case '_':
          e.preventDefault();
          e.stopPropagation();
          this._adjustSpeed('down');
          break;
      }
    }

    _togglePlay() {
      if (!this.video) return;
      if (this.video.paused) {
        const p = this.video.play();
        if (p?.catch) p.catch(() => {});
      } else {
        this.video.pause();
      }
    }

    _toggleMute() {
      if (!this.video) return;
      this.video.muted = !this.video.muted;
    }

    _seekBy(delta) {
      const dur = this.video?.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      this.video.currentTime = Math.min(dur, Math.max(0, this.video.currentTime + delta));
      this._updateTime();
    }

    _adjustSpeed(mode) {
      if (!this.video) return;
      let rate = Number(this.video.playbackRate) || 1;
      if (mode === 'reset') rate = 1;
      else if (mode === 'down') rate = Math.max(0.1, Math.round((rate - 0.1) * 10) / 10);
      else if (mode === 'up') rate = Math.min(9.9, Math.round((rate + 0.1) * 10) / 10);
      this.video.playbackRate = rate;
      this._syncSpeedReadout();
    }

    _syncSpeedReadout() {
      if (this._els.speedVal && this.video) {
        this._els.speedVal.textContent = `${(Number(this.video.playbackRate) || 1).toFixed(1)}×`;
      }
    }

    _syncPlayState() {
      if (!this._els.playBtn || !this.video) return;
      const paused = Boolean(this.video.paused);
      if (this._lastPaused !== paused) {
        this._lastPaused = paused;
        this._els.playBtn.innerHTML = ns.renderIcon(paused ? 'play' : 'pause', 16);
        this._els.playBtn.setAttribute('aria-label', paused ? msg('playerPlay', 'Play') : msg('playerPause', 'Pause'));
      }
      if (!paused && this._filtersOpen && this._activeFxTab === 'frame') {
        this._startPreviewLoop();
      }
    }

    _syncVolumeFromVideo() {
      if (!this.video || !this._els.muteBtn) return;
      const muted = Boolean(this.video.muted) || this.video.volume === 0;
      if (this._lastMuted !== muted) {
        this._lastMuted = muted;
        this._els.muteBtn.innerHTML = ns.renderIcon(muted ? 'volumeOff' : 'volumeOn', 16);
      }
      this._els.muteBtn.setAttribute('aria-pressed', String(Boolean(this.video.muted)));
      if (this._els.volSlider && Number.isFinite(this.video.volume)) {
        this._els.volSlider.value = String(this.video.volume);
      }
    }

    _setLoading(loading) {
      if (!this._els.spinner || !this._els.timeReadout) return;
      this._els.spinner.style.display = loading ? 'block' : 'none';
      this._els.timeReadout.style.display = loading ? 'none' : 'block';
    }

    _updateTime(e) {
      if (e && e.timeStamp - this._lastTimeTs < 400) return;
      if (e) this._lastTimeTs = e.timeStamp;
      if (!this.video || !this._els.progressFill) return;
      const dur = this.video.duration;
      const cur = this.video.currentTime;
      const ratio = Number.isFinite(dur) && dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;
      this._els.progressFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      this._els.progressArea.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      const curText = formatDuration(cur);
      if (this._lastCurText !== curText) {
        this._lastCurText = curText;
        this._els.curTime.textContent = curText;
      }
      const durText = ` / ${Number.isFinite(dur) ? formatDuration(dur) : '--:--'}`;
      if (this._lastDurText !== durText) {
        this._lastDurText = durText;
        this._els.durTime.textContent = durText;
      }
    }

    _updateBuffered(e) {
      if (e && e.timeStamp - this._lastProgressTs < 1500) return;
      if (e) this._lastProgressTs = e.timeStamp;
      if (!this.video || !this._els.bufLayer) return;
      const dur = this.video.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      const len = this.video.buffered.length;
      let sig = `${dur.toFixed(1)}|${len}`;
      for (let i = 0; i < len; i++) {
        sig += `|${this.video.buffered.start(i).toFixed(1)}:${this.video.buffered.end(i).toFixed(1)}`;
      }
      if (sig === this._lastBufferedSig) return;
      this._lastBufferedSig = sig;
      const frag = document.createDocumentFragment();
      for (let i = 0; i < len; i++) {
        const s = this.video.buffered.start(i);
        const end = this.video.buffered.end(i);
        const seg = document.createElement('div');
        seg.className = 'buf-seg';
        seg.style.left = `${((s / dur) * 100).toFixed(2)}%`;
        seg.style.width = `${(((end - s) / dur) * 100).toFixed(2)}%`;
        frag.appendChild(seg);
      }
      this._els.bufLayer.replaceChildren(frag);
    }

    _togglePip() {
      if (!this.video) return;
      if (!document.pictureInPictureElement) {
        this.video.requestPictureInPicture().catch(() => {});
      } else {
        document.exitPictureInPicture().catch(() => {});
      }
    }

    _toggleFullscreen(e) {
      if (e) e.stopPropagation();
      if (document.fullscreenEnabled) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          (document.documentElement || document.body)?.requestFullscreen?.().catch(() => {});
        }
      } else {
        this.hostBridge.onRequestParentFullscreen?.();
      }
    }

    setFullscreenIcon(isFull) {
      this._isRemoteFullscreen = Boolean(isFull);
      if (!this._els.fullBtn) return;
      this._els.fullBtn.innerHTML = ns.renderIcon(this._isRemoteFullscreen ? 'fullscreenOff' : 'fullscreenOn', 16);
      this._els.fullBtn.setAttribute('aria-pressed', String(this._isRemoteFullscreen));
    }

    _toggleFilters() {
      this._ensureFiltersUi();
      this._filtersOpen = !this._filtersOpen;
      this._filtersWin.hidden = !this._filtersOpen;
      this._els.filtersBtn.classList.toggle('active', this._filtersOpen);
      this._els.filtersBtn.setAttribute('aria-expanded', String(this._filtersOpen));
      if (this._filtersOpen && this._activeFxTab === 'frame') {
        this.refreshPreviewGeometry();
        this._startPreviewLoop();
      } else {
        this._stopPreviewLoop();
      }
    }

    _setFilterTab(tabName) {
      const next = tabName === 'frame' ? 'frame' : 'color';
      this._activeFxTab = next;
      const isFrame = next === 'frame';
      this._els.tabColor.setAttribute('aria-selected', String(!isFrame));
      this._els.tabFrame.setAttribute('aria-selected', String(isFrame));
      this._els.pageColor.hidden = isFrame;
      this._els.pageFrame.hidden = !isFrame;
      if (this._filtersOpen && isFrame) {
        this.refreshPreviewGeometry();
        this._startPreviewLoop();
      } else {
        this._stopPreviewLoop();
      }
    }

    _resetFilters() {
      this._fx = this._defaultFx();
      const defaults = { saturate: 1, brightness: 1, contrast: 1, blur: 0, rotate: 0, zoom: 1 };
      for (const [k, v] of Object.entries(defaults)) {
        if (this._els.fxInputs[k]) this._els.fxInputs[k].value = String(v);
        if (this._els.fxVals[k]) this._els.fxVals[k].textContent = formatFxReadout(k, v);
      }
      this._restoreVideoInlineFilters();
      this.refreshPreviewGeometry();
    }

    _applyFiltersToVideo() {
      if (!this.video) return;
      const fx = this._fx;
      const isDefault =
        fx.rotate === 0 && fx.zoom === 1 &&
        fx.saturate === 1 && fx.brightness === 1 &&
        fx.contrast === 1 && fx.blur === 0 &&
        fx.panX === 0 && fx.panY === 0;
      if (isDefault) {
        this._restoreVideoInlineFilters();
        return;
      }
      this.video.style.setProperty(
        'transform',
        `rotate(${fx.rotate}deg) scale(${fx.zoom}) translate(${-fx.panX}px, ${-fx.panY}px)`,
        'important'
      );
      this.video.style.setProperty(
        'filter',
        `saturate(${fx.saturate}) brightness(${fx.brightness}) contrast(${fx.contrast}) blur(${fx.blur}px)`,
        'important'
      );
    }

    _restoreVideoInlineFilters() {
      if (!this.video?.style) return;
      const orig = this._origState;
      if (orig?.transform) {
        this.video.style.setProperty('transform', orig.transform, orig.transformPriority || '');
      } else {
        this.video.style.removeProperty('transform');
      }
      if (orig?.filter) {
        this.video.style.setProperty('filter', orig.filter, orig.filterPriority || '');
      } else {
        this.video.style.removeProperty('filter');
      }
    }

    refreshPreviewGeometry() {
      if (!this.active || !this.video || !this._filtersWin || !this._filtersOpen || this._activeFxTab !== 'frame' || !this._els.previewCanvas) return;
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      if (!vw || !vh || !winW || !winH) return;

      const boxW = 196;
      const scale = boxW / winW;
      const boxH = Math.max(56, Math.round(winH * scale));
      this._els.previewBox.style.width = `${boxW}px`;
      this._els.previewBox.style.height = `${boxH}px`;

      const videoAspect = vw / vh;
      const winAspect = winW / winH;
      let cW = boxW;
      let cH = boxH;
      let cLeft = 0;
      let cTop = 0;
      if (videoAspect > winAspect) {
        cH = Math.round(boxW / videoAspect);
        cTop = Math.round((boxH - cH) / 2);
      } else {
        cW = Math.round(boxH * videoAspect);
        cLeft = Math.round((boxW - cW) / 2);
      }

      this._fx.canvas = { left: cLeft, top: cTop, width: cW, height: cH, scale, boxW, boxH };
      const canvas = this._els.previewCanvas;
      canvas.width = cW;
      canvas.height = cH;
      canvas.style.left = `${cLeft}px`;
      canvas.style.top = `${cTop}px`;
      canvas.style.width = `${cW}px`;
      canvas.style.height = `${cH}px`;
      this._updateViewportGeometry();
    }

    _updateViewportGeometry() {
      if (!this._els.previewViewport) return;
      const { boxW = 196, boxH = 110, scale = 1 } = this._fx.canvas;
      const z = Math.max(1, Number(this._fx.zoom) || 1);
      const vpW = boxW / z;
      const vpH = boxH / z;

      let left = 0;
      let top = 0;
      if (z > 1) {
        left = this._fx.panX * scale + (boxW - vpW) / 2;
        top = this._fx.panY * scale + (boxH - vpH) / 2;
        left = Math.min(boxW - vpW, Math.max(0, left));
        top = Math.min(boxH - vpH, Math.max(0, top));
        this._fx.panX = (left - (boxW - vpW) / 2) / scale;
        this._fx.panY = (top - (boxH - vpH) / 2) / scale;
      } else {
        this._fx.panX = 0;
        this._fx.panY = 0;
      }

      this._fx.viewport = { left, top, width: vpW, height: vpH };
      const vp = this._els.previewViewport;
      vp.style.left = `${left}px`;
      vp.style.top = `${top}px`;
      vp.style.width = `${vpW}px`;
      vp.style.height = `${vpH}px`;
    }

    _panBy(dx, dy) {
      const { boxW = 196, boxH = 110, scale = 1 } = this._fx.canvas;
      const vp = this._fx.viewport;
      const nextLeft = Math.min(boxW - vp.width, Math.max(0, vp.left + dx));
      const nextTop = Math.min(boxH - vp.height, Math.max(0, vp.top + dy));
      vp.left = nextLeft;
      vp.top = nextTop;
      this._fx.panX = (nextLeft - (boxW - vp.width) / 2) / scale;
      this._fx.panY = (nextTop - (boxH - vp.height) / 2) / scale;
      this._els.previewViewport.style.left = `${nextLeft}px`;
      this._els.previewViewport.style.top = `${nextTop}px`;
      this._applyFiltersToVideo();
    }

    _drawPreviewFrame() {
      if (!this.active || !this.video || !this._els.previewCanvas) return;
      const ctx = this._els.previewCanvas.getContext('2d');
      if (!ctx) return;
      const { width, height } = this._fx.canvas;
      if (!width || !height) return;
      ctx.imageSmoothingEnabled = true;
      try {
        ctx.drawImage(this.video, 0, 0, width, height);
      } catch {}
    }

    _startPreviewLoop() {
      this._stopPreviewLoop();
      const tick = () => {
        if (!this.active || !this._filtersOpen || this._activeFxTab !== 'frame') return;
        if (document.hidden) {
          this._previewTimer = setTimeout(tick, 1000);
          return;
        }
        this._drawPreviewFrame();
        if (this.video && !this.video.paused && !this.video.ended) {
          this._previewTimer = setTimeout(tick, 40);
        }
      };
      tick();
    }

    _stopPreviewLoop() {
      clearTimeout(this._previewTimer);
      this._previewTimer = null;
    }

    hideForCapture() {
      if (!this.active) return;
      if (this._bar) this._bar.hidden = true;
      this._wasFiltersVisibleBeforeCapture = Boolean(this._filtersWin && !this._filtersWin.hidden);
      if (this._filtersWin) this._filtersWin.hidden = true;
    }

    restoreAfterCapture() {
      if (!this.active) return;
      if (this._bar) this._bar.hidden = false;
      if (this._wasFiltersVisibleBeforeCapture && this._filtersWin) {
        this._filtersWin.hidden = false;
      }
      this._wasFiltersVisibleBeforeCapture = false;
    }
  }

  ns.MediaPlayer = MediaPlayer;
  window.__FocalDeckPlayerLoaded = true;
})();
