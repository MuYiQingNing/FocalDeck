(() => {
  const ns = (globalThis.__FocalDeck = globalThis.__FocalDeck || {});

  const IGNORED_CLASSES = new Set([
    'focal-stage-root',
    'focal-stage-hidden',
    'focal-stage-ancestor',
    'focal-stage-target',
    'focal-stage-scrollable',
    'focal-stage-video'
  ]);

  const CANDIDATE_ATTRS = ['name', 'role', 'type', 'id', 'width', 'height'];

  function isStableId(id) {
    if (!id || id.length > 24) return false;
    if (/^\d+$/.test(id)) return false;
    if (/[0-9a-f]{8,}/i.test(id) || /[:.]/.test(id) || /\d{5,}/.test(id)) return false;
    return true;
  }

  function querySafe(selector, root = document) {
    if (!selector) return [];
    try {
      return root.querySelectorAll(selector);
    } catch {
      return [];
    }
  }

  function isUnique(selector) {
    return querySafe(selector).length === 1;
  }

  function formatClasses(el) {
    if (el.tagName === 'BODY') return '';
    let out = '';
    let count = 0;
    for (let i = 0; i < el.classList.length && count < 4; i++) {
      const cls = el.classList[i];
      if (!IGNORED_CLASSES.has(cls)) {
        out += `.${CSS.escape(cls)}`;
        count++;
      }
    }
    return out;
  }

  function formatAttributes(el) {
    if (el.tagName === 'BODY') return '';
    let out = '';
    let count = 0;
    for (let i = 0; i < CANDIDATE_ATTRS.length && count < 2; i++) {
      const name = CANDIDATE_ATTRS[i];
      if (!el.hasAttribute(name)) continue;
      count++;
      if (name === 'id') {
        const val = el.getAttribute('id');
        out += isStableId(val) ? `#${CSS.escape(val)}` : '[id]';
      } else {
        const escaped = String(el.getAttribute(name)).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        out += `[${name}="${escaped}"]`;
      }
    }
    return out;
  }

  function nthOfTypeSuffix(el) {
    const parent = el.parentElement;
    if (!parent) return '';
    let sameCount = 0;
    let index = 1;
    let cursor = parent.firstElementChild;
    while (cursor) {
      if (cursor.tagName === el.tagName) {
        sameCount++;
        if (cursor === el) index = sameCount;
      }
      cursor = cursor.nextElementSibling;
    }
    return sameCount > 1 ? `:nth-of-type(${index})` : '';
  }

  function isInsideShadow(el) {
    return typeof ShadowRoot !== 'undefined' && el.getRootNode?.() instanceof ShadowRoot;
  }

  function buildSelector(el, depth = 0) {
    if (!el || el.nodeType !== 1 || depth > 32) return '';
    if (isInsideShadow(el)) return '';

    const tag = el.tagName;
    if (tag === 'BODY' || tag === 'HTML') return tag;

    const idVal = el.getAttribute('id');
    if (idVal && isStableId(idVal)) {
      const idSel = `#${CSS.escape(idVal)}`;
      if (isUnique(idSel)) return idSel;
    }

    const base = tag + formatClasses(el);
    if (tag === 'VIDEO' && isUnique(base)) return base;

    const part = base + formatAttributes(el);
    if (isUnique(part)) return part;

    const nth = nthOfTypeSuffix(el);
    const partWithNth = part + nth;
    if (nth && isUnique(partWithNth)) return partWithNth;

    const parent = el.parentElement;
    if (parent) {
      const parentSel = buildSelector(parent, depth + 1);
      if (parentSel) {
        const direct = `${parentSel}>${part}`;
        if (isUnique(direct)) return direct;
        return `${parentSel}>${partWithNth}`;
      }
    }
    return partWithNth;
  }

  function describeElement(el) {
    if (!el || el.nodeType !== 1) return '';
    const tag = el.tagName.toLowerCase();
    const rect = el.getBoundingClientRect?.();
    const sizeText = rect && rect.width > 0 && rect.height > 0
      ? `${Math.round(rect.width)}×${Math.round(rect.height)}`
      : '';

    if (tag === 'video') {
      return sizeText ? `video · ${sizeText}` : 'video';
    }
    if (tag === 'iframe') {
      const title = (el.getAttribute('title') || '').trim();
      if (title) return `iframe · ${title.slice(0, 24)}`;
      return sizeText ? `iframe · ${sizeText}` : 'iframe';
    }
    const idVal = el.getAttribute('id');
    if (idVal && isStableId(idVal)) {
      return `${tag}#${idVal}`;
    }
    const firstClass = Array.from(el.classList || []).find((c) => !IGNORED_CLASSES.has(c) && c.length <= 24);
    if (firstClass) {
      return `${tag}.${firstClass}`;
    }
    return sizeText ? `${tag} · ${sizeText}` : tag;
  }

  function findFirstVisible(selector) {
    const nodes = querySafe(selector);
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth) {
        return node;
      }
    }
    return null;
  }

  ns.Selector = {
    isStableId,
    isInsideShadow,
    querySafe,
    buildSelector,
    describeElement,
    findFirstVisible,
    buildShareUrl(baseUrl, element) {
      const cleanBase = String(baseUrl || location.href).split('#')[0];
      const sel = buildSelector(element);
      return sel ? `${cleanBase}#focal=${encodeURIComponent(sel)}` : cleanBase;
    }
  };
})();
