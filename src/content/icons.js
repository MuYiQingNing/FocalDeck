(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const SVG_PATHS = {
    restore: '<path d="M8.5 14L3.5 9l5-5"/><path d="M3.5 9h9.5a3.5 3.5 0 0 1 0 7H10"/>',
    saveOff: '<rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
    saveOn: '<rect x="4" y="9" width="12" height="8" rx="2" fill="currentColor" fill-opacity="0.28"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/><circle cx="10" cy="13" r="1.2" fill="currentColor" stroke="none"/>',
    expandParent: '<path d="M10 16V4"/><path d="M5.5 8.5L10 4l4.5 4.5"/>',
    shrinkChild: '<path d="M10 4v12"/><path d="M5.5 11.5L10 16l4.5-4.5"/>',
    camera: '<path d="M3 7a2 2 0 0 1 2-2h2l1.2-1.8h3.6L13 5h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><circle cx="10" cy="11" r="3"/>',
    bookmarkOff: '<path d="M5.5 3.5h9a1 1 0 0 1 1 1V17l-5.5-3.4L4.5 17V4.5a1 1 0 0 1 1-1Z"/>',
    bookmarkOn: '<path d="M5.5 3.5h9a1 1 0 0 1 1 1V17l-5.5-3.4L4.5 17V4.5a1 1 0 0 1 1-1Z" fill="currentColor"/>',
    link: '<path d="M8.2 11.8l3.6-3.6"/><path d="M11 6.5l1.5-1.5a2.8 2.8 0 0 1 4 4L15 10.5"/><path d="M9 13.5L7.5 15a2.8 2.8 0 0 1-4-4L5 9.5"/>',
    copy: '<rect x="7" y="7" width="9" height="9" rx="1.8"/><path d="M5 13H4.5A1.5 1.5 0 0 1 3 11.5v-7A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5V5"/>',
    check: '<path d="M4.5 10.5l3.5 3.5L15.5 6.5"/>',
    frameExpand: '<path d="M3.5 7V4.5a1 1 0 0 1 1-1H7M13 3.5h2.5a1 1 0 0 1 1 1V7M16.5 13v2.5a1 1 0 0 1-1 1H13M7 16.5H4.5a1 1 0 0 1-1-1V13"/><path d="M8.5 7.5l4 2.5-4 2.5Z" fill="currentColor" stroke="none"/>',
    frameReset: '<path d="M3.5 7V4.5a1 1 0 0 1 1-1H7M13 3.5h2.5a1 1 0 0 1 1 1V7M16.5 13v2.5a1 1 0 0 1-1 1H13M7 16.5H4.5a1 1 0 0 1-1-1V13"/><rect x="7" y="7" width="6" height="6" rx="1.2" fill="currentColor" fill-opacity="0.32"/>',
    playerOff: '<rect x="2.5" y="4.5" width="15" height="11" rx="2.2"/><path d="M8.5 8l4 2-4 2Z" fill="currentColor" stroke="none"/>',
    playerOn: '<rect x="2.5" y="4.5" width="15" height="11" rx="2.2" fill="currentColor" fill-opacity="0.24"/><path d="M8.5 8l4 2-4 2Z" fill="currentColor" stroke="none"/>',
    play: '<path d="M6.5 4.5l9.5 5.5-9.5 5.5Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="5.5" y="4.5" width="3.2" height="11" rx="1" fill="currentColor" stroke="none"/><rect x="11.3" y="4.5" width="3.2" height="11" rx="1" fill="currentColor" stroke="none"/>',
    volumeOn: '<path d="M3.5 8h3l3.8-3.2v10.4L6.5 12h-3Z"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5"/><path d="M15.2 5.5a6.3 6.3 0 0 1 0 9"/>',
    volumeOff: '<path d="M3.5 8h3l3.8-3.2v10.4L6.5 12h-3Z"/><path d="M13 8l4 4M17 8l-4 4"/>',
    speed: '<path d="M4.2 14.5a7 7 0 1 1 11.6 0"/><path d="M10 11.5l3.6-3.6"/><circle cx="10" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5 10h10"/>',
    plus: '<path d="M5 10h10M10 5v10"/>',
    fullscreenOn: '<path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>',
    fullscreenOff: '<path d="M8 4v4H4M16 8h-4V4M12 16v-4h4M4 12h4v4"/>',
    filters: '<path d="M3.5 6h5.5M13 6h3.5M3.5 14h3.5M11 14h5.5"/><circle cx="11" cy="6" r="2"/><circle cx="9" cy="14" r="2"/>',
    pipOff: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><rect x="10.5" y="9.5" width="5" height="4" rx="0.8" fill="currentColor" stroke="none"/>',
    pipOn: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><rect x="10.5" y="9.5" width="5" height="4" rx="0.8" fill="currentColor"/><path d="M6.5 7.5L9 10"/>',
    saturate: '<path d="M10 3.2C7.4 6.7 5.5 9.2 5.5 12a4.5 4.5 0 0 0 9 0c0-2.8-1.9-5.3-4.5-8.8Z"/>',
    brightness: '<circle cx="10" cy="10" r="3"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/>',
    contrast: '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13Z" fill="currentColor" stroke="none"/>',
    blur: '<circle cx="10" cy="10" r="6" stroke-dasharray="2.5 2.5"/><circle cx="10" cy="10" r="2.2"/>',
    rotate: '<path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9"/><path d="M15.5 4.5v3.2h-3.2"/>',
    zoom: '<circle cx="9" cy="9" r="5"/><path d="M13 13l3.8 3.8"/><path d="M9 7v4M7 9h4"/>',
    reset: '<path d="M4.5 10a5.5 5.5 0 1 0 1.6-3.9L4.5 7.5"/><path d="M4.5 4v3.5H8"/>',
    focalBadge: '<path d="M3.5 7V4.5a1 1 0 0 1 1-1H7M13 3.5h2.5a1 1 0 0 1 1 1V7M16.5 13v2.5a1 1 0 0 1-1 1H13M7 16.5H4.5a1 1 0 0 1-1-1V13"/><polygon points="10,6.8 13.2,10 10,13.2 6.8,10" fill="currentColor" stroke="none"/>'
  };

  ns.renderIcon = function renderIcon(name, size = 16) {
    const body = SVG_PATHS[name] || '';
    return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  };
})();
