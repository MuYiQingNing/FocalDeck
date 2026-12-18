import {
  MESSAGE_TYPES,
  SIZE_PRESETS,
  cloneDefaultSettings,
  detectSizePreset,
  isSupportedPageUrl
} from '../shared/constants.js';
import { getPageAreas, getSettings } from '../shared/storage.js';

const msg = (key, fallback = '') => chrome.i18n.getMessage(key) || fallback;
const $ = (id) => document.getElementById(id);

const EYE_SVG = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10Z"/><circle cx="10" cy="10" r="2.3"/></svg>';
const TRASH_SVG = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.4L14 6M8.5 9.5v4M11.5 9.5v4"/></svg>';

const PLACEMENT_LABELS = {
  auto: ['placeAuto', 'Auto center'],
  'top-left': ['placeTopLeft', 'Top-left'],
  'top-right': ['placeTopRight', 'Top-right'],
  'bottom-left': ['placeBottomLeft', 'Bottom-left'],
  'bottom-right': ['placeBottomRight', 'Bottom-right']
};

const PRESET_LABELS = {
  auto: ['presetAuto', 'Auto'],
  compact: ['presetCompact', '360p'],
  sd480: ['presetSd480', '480p'],
  hd720: ['presetHd720', '720p'],
  square: ['presetSquare', 'Square'],
  custom: ['presetCustom', 'Custom']
};

const state = {
  tab: null,
  settings: cloneDefaultSettings(),
  picking: false,
  detached: false,
  media: { videoCount: 0, iframeCount: 0, primarySize: '' },
  activeTab: 'stage',
  customOpen: false,
  lastHideBadges: false,
  previewSeq: 0,
  areas: []
};

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

async function sendToActiveTab(type, payload = {}) {
  if (!state.tab?.id) return { ok: false, unreachable: true };
  try {
    return await chrome.tabs.sendMessage(state.tab.id, { type, payload });
  } catch {
    return { ok: false, unreachable: true };
  }
}

async function sendToBg(type, payload = {}) {
  try {
    return await chrome.runtime.sendMessage({ type, payload });
  } catch {
    return { ok: false };
  }
}

function applyLocalization() {
  const uiLang = chrome.i18n.getUILanguage?.() || 'en';
  document.documentElement.lang = uiLang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const text = msg(el.dataset.i18n);
    if (text) el.textContent = text;
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const title = msg(el.dataset.i18nTitle);
    if (title) el.title = title;
  });

  const manifest = chrome.runtime.getManifest?.();
  if (manifest?.version) {
    $('appVersion').textContent = `v${manifest.version}`;
  }
}

function setActiveTab(name) {
  state.activeTab = name;
  const tabs = ['stage', 'presets', 'saved'];
  for (const t of tabs) {
    const cap = t[0].toUpperCase() + t.slice(1);
    const btn = $(`tab${cap}`);
    const panel = $(`panel${cap}`);
    const active = t === name;
    btn?.setAttribute('aria-selected', String(active));
    if (panel) panel.hidden = !active;
  }
}

function formatSizeSummary(s) {
  const preset = detectSizePreset(s.width, s.height);
  if (preset === 'auto') return msg('presetAuto', 'Auto');
  if (preset !== 'custom') {
    const [k, fb] = PRESET_LABELS[preset];
    return msg(k, fb);
  }
  const w = s.width === 'auto' ? msg('presetAuto', 'Auto') : s.width;
  const h = s.height === 'auto' ? msg('presetAuto', 'Auto') : s.height;
  return `${w}×${h}`;
}

function renderStatusAndStage() {
  const pill = $('statusPill');
  const statusText = $('statusText');
  const btnPrimary = $('btnPrimary');
  const primaryTitle = $('primaryTitle');
  const primarySub = $('primarySub');
  const btnFullTab = $('btnFullTab');

  if (state.detached) {
    pill.dataset.state = 'active';
    statusText.textContent = msg('statusActive', 'Active');
    btnPrimary.setAttribute('aria-pressed', 'true');
    primaryTitle.textContent = msg('actionRestore', 'Return to tab');
    primarySub.textContent = msg('actionRestoreHint', 'Restore back to window');
    btnFullTab.disabled = true;
  } else if (state.picking) {
    pill.dataset.state = 'picking';
    statusText.textContent = msg('statusPicking', 'Picking');
    btnPrimary.setAttribute('aria-pressed', 'true');
    primaryTitle.textContent = msg('actionCancel', 'Cancel picking');
    primarySub.textContent = msg('actionCancelHint', 'Press Esc or click to stop');
    btnFullTab.disabled = false;
  } else {
    pill.dataset.state = 'idle';
    statusText.textContent = msg('statusReady', 'Ready');
    btnPrimary.setAttribute('aria-pressed', 'false');
    primaryTitle.textContent = msg('actionSelect', 'Pick focus');
    primarySub.textContent = msg('actionSelectHint', 'Click any element');
    btnFullTab.disabled = false;
  }

  // Smart Media Quick-Pop Card
  const mediaBtn = $('btnQuickVideo');
  const tipCard = $('stageTip');
  const { videoCount = 0, iframeCount = 0, primarySize = '' } = state.media || {};
  const hasMedia = !state.detached && (videoCount > 0 || iframeCount > 0);
  mediaBtn.hidden = !hasMedia;
  tipCard.hidden = hasMedia;

  if (hasMedia) {
    if (videoCount > 0) {
      $('quickVideoTitle').textContent = msg('actionQuickVideo', 'Quick-pop video');
      const countText = videoCount === 1
        ? msg('mediaOneVideo', '1 video detected')
        : msg('mediaMultiVideo', `${videoCount} videos`).replace('$1', String(videoCount));
      $('quickVideoMeta').textContent = primarySize ? `${countText} · ${primarySize}` : countText;
    } else {
      $('quickVideoTitle').textContent = msg('actionQuickEmbed', 'Quick-pop embed');
      $('quickVideoMeta').textContent = iframeCount === 1
        ? msg('mediaOneEmbed', '1 frame player detected')
        : msg('mediaMultiEmbed', `${iframeCount} frames`).replace('$1', String(iframeCount));
    }
  }
}

function renderSummaryStrip() {
  const s = state.settings;
  const [pKey, pFb] = PLACEMENT_LABELS[s.placement] || PLACEMENT_LABELS.auto;
  const anchorLabel = msg(pKey, pFb);
  const sizeLabel = formatSizeSummary(s);
  $('presetSummaryText').textContent = `${anchorLabel} · ${sizeLabel}`;

  const badgesOn = !s.hidePageBadges;
  $('btnQuickBadges').setAttribute('aria-pressed', String(badgesOn));
}

function renderPresets() {
  const s = state.settings;
  const detectedPreset = detectSizePreset(s.width, s.height);
  const activePreset = state.customOpen ? 'custom' : detectedPreset;

  $('sizeReadout').textContent = formatSizeSummary(s);
  document.querySelectorAll('#sizePresets .preset-pill').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.preset === activePreset));
  });

  const showCustom = activePreset === 'custom';
  $('customDims').hidden = !showCustom;
  $('optWidth').value = s.width === 'auto' ? '' : s.width;
  $('optHeight').value = s.height === 'auto' ? '' : s.height;

  // Monitor Dock Preview
  const screen = $('monitorScreen');
  screen.dataset.anchor = s.placement;
  const [pKey, pFb] = PLACEMENT_LABELS[s.placement] || PLACEMENT_LABELS.auto;
  $('anchorReadout').textContent = msg(pKey, pFb);
  screen.querySelectorAll('.anchor-dot').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.anchor === s.placement));
  });

  // Behavior toggles
  $('optKeepTab').checked = s.keepOriginalTab;
  $('restoreSubGroup').hidden = !s.keepOriginalTab;
  $('btnRestoreReplace').setAttribute('aria-checked', String(!s.restoreAsNewTab));
  $('btnRestoreNew').setAttribute('aria-checked', String(s.restoreAsNewTab));
  $('optFocusPopup').checked = s.focusPopup;
  $('optShowBadges').checked = !s.hidePageBadges;
  state.lastHideBadges = s.hidePageBadges;

  renderSummaryStrip();
}

async function saveSettingsNow() {
  const s = state.settings;
  const badgesToggled = state.lastHideBadges !== s.hidePageBadges;
  const nextHidden = s.hidePageBadges;
  state.lastHideBadges = nextHidden;

  renderPresets();
  await sendToBg(MESSAGE_TYPES.STORAGE_SAVE_SETTINGS, { settings: s });
  if (badgesToggled) {
    await sendToActiveTab(nextHidden ? MESSAGE_TYPES.CLEAR_BADGES : MESSAGE_TYPES.REFRESH_BADGES);
  }
}

async function renderSaved(reuseLoadedAreas = false) {
  const listEl = $('savedList');
  const emptyEl = $('savedEmpty');
  const countEl = $('savedCount');

  if (!state.tab?.url || !isSupportedPageUrl(state.tab.url)) {
    state.areas = [];
    countEl.textContent = '0';
    listEl.replaceChildren();
    emptyEl.hidden = false;
    return;
  }

  if (!reuseLoadedAreas) {
    state.areas = await getPageAreas(state.tab.url);
  }
  countEl.textContent = String(state.areas.length);

  if (state.areas.length === 0) {
    listEl.replaceChildren();
    emptyEl.hidden = false;
    $('btnEmptyPick').disabled = state.detached;
    return;
  }

  emptyEl.hidden = true;
  const frag = document.createDocumentFragment();

  state.areas.forEach((area, index) => {
    const row = document.createElement('div');
    row.className = 'saved-item';

    const idxEl = document.createElement('span');
    idxEl.className = 'saved-idx';
    idxEl.setAttribute('aria-hidden', 'true');
    idxEl.textContent = String(index + 1).padStart(2, '0');

    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'saved-launch';
    launchBtn.disabled = state.detached;

    const nameEl = document.createElement('span');
    nameEl.className = 'saved-name';
    nameEl.textContent = area.label || `${msg('labelArea', 'Stage')} #${index + 1}`;

    const selEl = document.createElement('span');
    selEl.className = 'saved-sel';
    selEl.textContent = area.selector;

    launchBtn.append(nameEl, selEl);
    launchBtn.addEventListener('click', async () => {
      if (state.detached) return;
      const res = await sendToActiveTab(MESSAGE_TYPES.DETACH_SELECTOR, { selector: area.selector });
      if (res?.ok) window.close();
    });

    const tools = document.createElement('div');
    tools.className = 'saved-tools';

    const badgeBtn = document.createElement('button');
    badgeBtn.type = 'button';
    badgeBtn.className = 'icon-btn';
    badgeBtn.setAttribute('aria-pressed', String(area.showBadge));
    const badgeLabel = msg('tipToggleBadge', 'Toggle page quick badge');
    badgeBtn.title = badgeLabel;
    badgeBtn.setAttribute('aria-label', badgeLabel);
    badgeBtn.innerHTML = EYE_SVG;
    badgeBtn.addEventListener('click', async () => {
      const next = badgeBtn.getAttribute('aria-pressed') !== 'true';
      badgeBtn.setAttribute('aria-pressed', String(next));
      await sendToBg(MESSAGE_TYPES.STORAGE_TOGGLE_BADGE, {
        url: state.tab.url,
        index,
        showBadge: next
      });
      await sendToActiveTab(MESSAGE_TYPES.REFRESH_BADGES);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn danger';
    const delLabel = msg('tipDeleteArea', 'Delete saved stage');
    delBtn.title = delLabel;
    delBtn.setAttribute('aria-label', delLabel);
    delBtn.innerHTML = TRASH_SVG;
    delBtn.addEventListener('click', async () => {
      ++state.previewSeq;
      await sendToActiveTab(MESSAGE_TYPES.PREVIEW_HIDE);
      await sendToBg(MESSAGE_TYPES.STORAGE_DELETE_AREA, {
        url: state.tab.url,
        index
      });
      await renderSaved();
      await sendToActiveTab(MESSAGE_TYPES.REFRESH_BADGES);
    });

    const startPreview = () => {
      if (state.detached) return;
      const seq = ++state.previewSeq;
      sendToActiveTab(MESSAGE_TYPES.PREVIEW_SHOW, { selector: area.selector }).then(() => {
        if (seq !== state.previewSeq) {
          sendToActiveTab(MESSAGE_TYPES.PREVIEW_HIDE);
        }
      });
    };
    const endPreview = () => {
      ++state.previewSeq;
      sendToActiveTab(MESSAGE_TYPES.PREVIEW_HIDE);
    };

    row.addEventListener('mouseenter', startPreview);
    row.addEventListener('mouseleave', endPreview);
    row.addEventListener('focusin', startPreview);
    row.addEventListener('focusout', endPreview);

    tools.append(badgeBtn, delBtn);
    row.append(idxEl, launchBtn, tools);
    frag.appendChild(row);
  });

  listEl.replaceChildren(frag);
}

function parseDimInput(val) {
  const trimmed = String(val ?? '').trim();
  if (!trimmed) return 'auto';
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 150) return 'auto';
  return String(Math.round(num));
}

function bindEvents() {
  // Tab bar clicks + keyboard navigation
  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : tabBtns.length - 1)) % tabBtns.length;
        tabBtns[nextIdx].focus();
        setActiveTab(tabBtns[nextIdx].dataset.tab);
      }
    });
  });

  // Stage actions
  $('btnPrimary').addEventListener('click', async () => {
    const cmd = state.detached ? MESSAGE_TYPES.CANCEL_DETACH : MESSAGE_TYPES.TOGGLE_PICKER;
    const res = await sendToActiveTab(cmd);
    if (!res?.unreachable) window.close();
  });

  $('btnFullTab').addEventListener('click', async () => {
    if (state.detached) return;
    const res = await sendToActiveTab(MESSAGE_TYPES.DETACH_FULL_TAB);
    if (!res?.unreachable) window.close();
  });

  $('btnQuickVideo').addEventListener('click', async () => {
    if (state.detached) return;
    const res = await sendToActiveTab(MESSAGE_TYPES.DETACH_PRIMARY_VIDEO);
    if (res?.ok) window.close();
  });

  $('btnJumpPresets').addEventListener('click', () => setActiveTab('presets'));

  $('btnQuickBadges').addEventListener('click', () => {
    state.settings.hidePageBadges = !state.settings.hidePageBadges;
    saveSettingsNow();
  });

  $('btnEmptyPick').addEventListener('click', async () => {
    if (state.detached) return;
    const res = await sendToActiveTab(MESSAGE_TYPES.TOGGLE_PICKER);
    if (!res?.unreachable) window.close();
  });

  // Size Preset Pills
  $('sizePresets').addEventListener('click', (e) => {
    const pill = e.target.closest?.('.preset-pill');
    if (!pill) return;
    const id = pill.dataset.preset;
    if (id === 'custom') {
      state.customOpen = true;
      renderPresets();
      $('optWidth').focus();
      return;
    }
    state.customOpen = false;
    const found = SIZE_PRESETS.find((p) => p.id === id);
    if (found) {
      state.settings.width = found.width;
      state.settings.height = found.height;
      saveSettingsNow();
    }
  });

  for (const dimId of ['optWidth', 'optHeight']) {
    $(dimId).addEventListener('change', () => {
      state.settings.width = parseDimInput($('optWidth').value);
      state.settings.height = parseDimInput($('optHeight').value);
      state.customOpen = detectSizePreset(state.settings.width, state.settings.height) === 'custom';
      saveSettingsNow();
    });
  }

  // Monitor Anchor Dots
  $('monitorScreen').addEventListener('click', (e) => {
    const dot = e.target.closest?.('.anchor-dot');
    if (!dot) return;
    state.settings.placement = dot.dataset.anchor || 'auto';
    saveSettingsNow();
  });

  // Behavior switches
  $('optKeepTab').addEventListener('change', () => {
    state.settings.keepOriginalTab = $('optKeepTab').checked;
    saveSettingsNow();
  });
  $('btnRestoreReplace').addEventListener('click', () => {
    state.settings.restoreAsNewTab = false;
    saveSettingsNow();
  });
  $('btnRestoreNew').addEventListener('click', () => {
    state.settings.restoreAsNewTab = true;
    saveSettingsNow();
  });
  $('optFocusPopup').addEventListener('change', () => {
    state.settings.focusPopup = $('optFocusPopup').checked;
    saveSettingsNow();
  });
  $('optShowBadges').addEventListener('change', () => {
    state.settings.hidePageBadges = !$('optShowBadges').checked;
    saveSettingsNow();
  });
}

async function bootstrap() {
  applyLocalization();
  const [tab, settings] = await Promise.all([getActiveTab(), getSettings()]);
  state.tab = tab;
  state.settings = settings;
  state.customOpen = detectSizePreset(settings.width, settings.height) === 'custom';

  if (!tab || !isSupportedPageUrl(tab.url)) {
    $('noticeText').textContent = msg('noticeUnsupported', 'FocalDeck only works on standard HTTP/HTTPS webpages.');
    $('notice').hidden = false;
    $('app').hidden = true;
    return;
  }

  renderPresets();
  const [status, areas] = await Promise.all([
    sendToActiveTab(MESSAGE_TYPES.GET_STATUS),
    getPageAreas(tab.url)
  ]);
  if (status?.unreachable) {
    $('notice').hidden = false;
    $('app').hidden = true;
    return;
  }

  state.picking = Boolean(status?.picking);
  state.detached = Boolean(status?.detached);
  state.media = status?.media || { videoCount: 0, iframeCount: 0, primarySize: '' };
  state.areas = areas;

  renderStatusAndStage();
  bindEvents();
  await renderSaved(true);
}

bootstrap();
