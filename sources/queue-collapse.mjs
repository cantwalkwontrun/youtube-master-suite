// Language: en-GB. Collapse only the visible Watch queue's list, never its model.
export function installQueueCollapse({ document, window, MutationObserver = window.MutationObserver }) {
  if (!document?.documentElement || typeof MutationObserver !== 'function') return () => {};
  const panelSelector = 'ytd-playlist-panel-renderer';
  const nativeMarker = 'data-ytms-queue-collapse-native';
  const listMarker = 'data-ytms-queue-collapse-list';
  const panelMarker = 'data-ytms-queue-collapsed';
  const buttonMarker = 'data-ytms-queue-collapse-button';
  const nativeIconMarker = 'data-ytms-native-queue-chevron';
  const nativeSvgMarker = 'data-ytms-native-queue-chevron-svg';
  const records = new Map(), remembered = new Map();
  let frame = 0, disposed = false, navigating = false, pageHidden = false;

  function painted(node) {
    if (!node?.isConnected) return false;
    const box = node.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return false;
    for (let current = node; current; current = current.parentElement) {
      if (current.hidden || current.hasAttribute('inert') || current.getAttribute('aria-hidden') === 'true') return false;
      const css = window.getComputedStyle(current);
      if (css.display === 'none' || css.visibility !== 'visible' || Number(css.opacity) === 0) return false;
    }
    return true;
  }
  function queueId(panel) {
    try {
      const modern = typeof panel.componentProps?.data === 'function' ? panel.componentProps.data() : null;
      const legacy = (panel.polymerController || panel.getPolymerController?.() || panel).data;
      if (modern && legacy && modern.playlistId !== legacy.playlistId) return null;
      const data = modern || legacy;
      return typeof data?.playlistId === 'string' && /^TLPQ[\w-]{1,1020}$/.test(data.playlistId) &&
        Array.isArray(data.contents) && data.contents.length ? data.playlistId : null;
    } catch { return null; }
  }
  function toggleAction(button) {
    return /^(collapse|expand)(?: (?:queue|playlist))?$/i.exec((button.getAttribute('aria-label') || '').trim())?.[1].toLowerCase();
  }
  function inspect(panel) {
    if (window.location.pathname !== '/watch' || !panel.closest('ytd-watch-flexy,ytd-watch-grid') ||
        panel.closest('ytd-miniplayer') || !painted(panel)) return null;
    const id = queueId(panel);
    if (!id) return null;
    const containers = [...panel.querySelectorAll(':scope > #container')];
    if (containers.length !== 1) return null;
    const container = containers[0];
    const headers = [...container.querySelectorAll(':scope > .header.ytd-playlist-panel-renderer')];
    if (headers.length !== 1) return null;
    const header = headers[0];
    const lists = [...container.querySelectorAll('.playlist-items')].filter(node => node.closest(panelSelector) === panel && !header.contains(node));
    if (lists.length !== 1 || [...panel.querySelectorAll('ytd-playlist-panel-video-renderer,yt-playlist-panel-video-renderer')]
      .some(row => row.closest(panelSelector) === panel && !lists[0].contains(row))) return null;
    const old = records.get(panel);
    // Current YouTube already provides a reversible native Collapse/Expand
    // button. Keep its handler, focus and ripple; change only its icon.
    const toggles = [...header.querySelectorAll('#trailing-icon')].map(icon => ({ icon, button: icon.closest('button,[role="button"]') }))
      .filter(({ icon, button }) => {
        if (!button || icon.closest(panelSelector) !== panel || button.hasAttribute('aria-haspopup') ||
            !toggleAction(button)) return false;
        // A reused close button may be hidden by our own custom control.
        // Only release() should permanently unhide it during a handoff.
        if (old?.mode !== 'custom' || !old.native.contains(button) || !old.native.hasAttribute(nativeMarker)) return painted(button);
        old.native.removeAttribute(nativeMarker);
        try { return painted(button); }
        finally { old.native.setAttribute(nativeMarker, ''); }
      });
    if (toggles.length > 1) return null;
    if (toggles.length === 1) return { panel, id, container, header, list:lists[0], mode:'native',
      native:toggles[0].button, button:toggles[0].button, icon:toggles[0].icon };
    let closes = [...header.querySelectorAll('#close-button')].filter(node => node.closest(panelSelector) === panel &&
      (node.matches('button,[role="button"]') || node.querySelector('button,[role="button"]')) &&
      (node === old?.native || painted(node)));
    // Some native button models expose the icon slot instead of #close-button.
    // Require the actual close label so another trailing icon is never claimed.
    if (!closes.length) closes = [...new Set([...header.querySelectorAll('#trailing-icon')].map(icon => icon.closest('button,[role="button"]')).filter(Boolean))]
      .filter(node => node.closest(panelSelector) === panel && !node.hasAttribute('aria-haspopup') &&
        /^(?:close|close queue|close playlist)$/i.test((node.getAttribute('aria-label') || node.getAttribute('title') || '').trim()) &&
        (node === old?.native || painted(node)));
    if (closes.length !== 1) return null;
    return { panel, id, container, header, list: lists[0], mode:'custom', native: closes[0] };
  }
  const compact = 'data-ytms-compact-queue', aligned = 'data-ytms-aligned-queue', offset = '--ytms-queue-top';
  function resetAlignment(panel) {
    panel.removeAttribute(compact);
    panel.removeAttribute(aligned);
    panel.style.removeProperty(offset);
  }
  const titleSelector = '#primary ytd-watch-metadata #title, #primary #above-the-fold > #title';
  const resize = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(schedule) : null;
  let layoutNodes = new Set();
  function observeLayout(panel, targets, visibilityTargets) {
    const watch = panel?.closest('ytd-watch-flexy,ytd-watch-grid');
    const nodes = new Set();
    if (watch && panel.closest('#secondary')) {
      const primary = watch.querySelector('#primary'), title = watch.querySelector(titleSelector);
      for (const start of [title || primary, panel]) {
        for (let node = start; node && node !== watch; node = node.parentElement) {
          nodes.add(node);
          // Keep style tracking local even where child discovery needs the subtree.
          visibilityTargets.set(node, { attributes:true, attributeFilter:['class','style','hidden','inert','aria-hidden'] });
          if (!targets.has(node)) targets.set(node, { childList:true, subtree:!title && node === primary });
        }
      }
    }
    for (const node of layoutNodes) if (!nodes.has(node)) resize?.unobserve(node);
    for (const node of nodes) if (!layoutNodes.has(node)) resize?.observe(node, { box:'border-box' });
    layoutNodes = nodes;
  }
  // Relative positioning leaves other cards in their original flow positions.
  function limitShift(panel, box, previous, delta) {
    for (let node = panel; node && node.id !== 'secondary'; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node) continue;
        const other = sibling.getBoundingClientRect();
        if (!other.height || other.right <= box.left || other.left >= box.right) continue;
        if (delta > 0 && other.top >= box.bottom - previous) delta = Math.min(delta, other.top - box.bottom + previous);
        if (delta < 0 && other.bottom <= box.top - previous) delta = Math.max(delta, other.bottom - box.top + previous);
      }
    }
    return delta;
  }
  // Only bridge small gutter differences between adjacent watch columns.
  // Leave stacked layouts and queues below chat in their original position.
  function align(panel, collapsed) {
    panel.toggleAttribute(compact, collapsed);
    const watch = panel.closest('#secondary') && panel.closest('ytd-watch-flexy,ytd-watch-grid');
    const title = watch && watch.querySelector(titleSelector);
    let shift = 0;
    if (title) {
      const row = title.getBoundingClientRect(), box = panel.getBoundingClientRect();
      const previous = parseFloat(panel.style.getPropertyValue(offset)) || 0;
      // The first line of title text starts about 6px below the container edge.
      const gutter = row.top - box.top + previous;
      const delta = Math.min(24, gutter + 6);
      if (row.width && row.height && box.width && (row.right <= box.left || box.right <= row.left) &&
          delta && Math.abs(gutter) <= 24) shift = limitShift(panel, box, previous, delta);
    }
    panel.toggleAttribute(aligned, !!shift);
    if (!shift && panel.style.getPropertyValue(offset)) panel.style.removeProperty(offset);
    else if (shift && panel.style.getPropertyValue(offset) !== shift + 'px') panel.style.setProperty(offset, shift + 'px');
  }
  function release(panel) {
    const record = records.get(panel);
    if (!record) return;
    records.delete(panel);
    resetAlignment(panel);
    if (record.mode === 'native') {
      record.svg.remove();
      record.icon.removeAttribute(nativeIconMarker);
      if (record.button.getAttribute('title') === record.appliedTitle) {
        if (record.originalTitle === null) record.button.removeAttribute('title');
        else record.button.setAttribute('title', record.originalTitle);
      }
      return;
    }
    record.button.remove();
    record.native.removeAttribute(nativeMarker);
    record.list.removeAttribute(listMarker);
    panel.removeAttribute(panelMarker);
  }
  function update(record, collapsed) {
    record.collapsed = collapsed;
    if (!remembered.has(record.id) && remembered.size >= 16) remembered.delete(remembered.keys().next().value);
    remembered.set(record.id, collapsed);
    record.list.toggleAttribute(listMarker, collapsed);
    record.panel.toggleAttribute(panelMarker, collapsed);
    align(record.panel, collapsed);
    const label = collapsed ? 'Expand queue' : 'Collapse queue';
    record.button.setAttribute('aria-label', label);
    record.button.setAttribute('aria-expanded', String(!collapsed));
    record.button.title = label;
    record.path.setAttribute('d', collapsed ? 'M12 8.59 5.8 14.8l.7.7 5.5-5.5 5.5 5.5.7-.7z' : 'M12 15.41 5.8 9.2l.7-.7 5.5 5.5 5.5-5.5.7.7z');
  }
  function same(record, current) {
    return record && current && record.panel === current.panel && record.id === current.id &&
      record.container === current.container && record.header === current.header && record.list === current.list &&
      record.mode === current.mode && record.native === current.native && (record.mode === 'native'
        ? record.button === current.button && record.icon === current.icon && record.svg.parentElement === record.icon
        : record.button.parentElement === record.native.parentElement);
  }
  function syncNative(record) {
    const collapsed = toggleAction(record.button) === 'expand';
    align(record.panel, collapsed);
    const title = collapsed ? 'Expand queue' : 'Collapse queue';
    if (record.button.getAttribute('title') !== title) record.button.setAttribute('title', title);
    record.appliedTitle = title;
    const path = collapsed ? 'M12 8.59 5.8 14.8l.7.7 5.5-5.5 5.5 5.5.7-.7z' : 'M12 15.41 5.8 9.2l.7-.7 5.5 5.5 5.5-5.5.7.7z';
    if (record.path.getAttribute('d') !== path) record.path.setAttribute('d', path);
    const original = [...record.icon.children].find(node => node !== record.svg);
    // A comma-separated selector can return the SVG before its path. The
    // visible path may specify its own stroke or fill, including in dark mode.
    const nativePath = original?.matches?.('path') ? original : original?.querySelector?.('path') ||
      (original?.matches?.('svg') ? original : original?.querySelector?.('svg'));
    const css = nativePath && window.getComputedStyle(nativePath);
    const usable = value => value && value !== 'none' && value !== 'transparent' && value !== 'rgba(0, 0, 0, 0)';
    const colour = usable(css?.stroke) ? css.stroke : usable(css?.fill) ? css.fill : window.getComputedStyle(record.button).color;
    if (colour && record.svg.style.color !== colour) record.svg.style.setProperty('color', colour, 'important');
  }
  function syncColour(record) {
    const icon = record.native.querySelector('svg path') || record.native.querySelector('svg');
    const control = record.native.matches('button,[role="button"]') ? record.native : record.native.querySelector('button,[role="button"]');
    const iconStyle = icon && window.getComputedStyle(icon);
    const usable = colour => colour && colour !== 'none' && colour !== 'transparent' && colour !== 'rgba(0, 0, 0, 0)';
    const colour = usable(iconStyle?.stroke) ? iconStyle.stroke : usable(iconStyle?.fill) ? iconStyle.fill : window.getComputedStyle(control || record.native).color;
    if (colour && record.button.style.color !== colour) record.button.style.setProperty('color', colour, 'important');
  }
  function install(current) {
    let record = records.get(current.panel);
    if (same(record, current)) { if (record.mode === 'native') syncNative(record); else { syncColour(record); align(record.panel, record.collapsed); } return; }
    release(current.panel);
    if (current.mode === 'native') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute(nativeSvgMarker, ''); svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.append(path);
      record = { ...current, svg, path, originalTitle:current.button.getAttribute('title'), appliedTitle:null };
      records.set(current.panel, record); current.icon.setAttribute(nativeIconMarker, ''); current.icon.append(svg);
      syncNative(record); return;
    }
    const button = document.createElement('button');
    button.type = 'button'; button.setAttribute(buttonMarker, '');
    if (current.list.id && window.CSS?.escape && document.querySelectorAll(`#${window.CSS.escape(current.list.id)}`).length === 1) {
      button.setAttribute('aria-controls', current.list.id);
    }
    const bounds = current.native.getBoundingClientRect(), nativeCss = window.getComputedStyle(current.native);
    button.style.width = `${bounds.width}px`; button.style.height = `${bounds.height}px`;
    if (nativeCss.translate && nativeCss.translate !== 'none') button.style.translate = nativeCss.translate;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.append(path); button.append(svg);
    record = { ...current, button, path, collapsed: false };
    records.set(current.panel, record);
    button.addEventListener('click', event => {
      event.stopPropagation();
      const next = inspect(current.panel);
      if (disposed || navigating || pageHidden || document.hidden || !same(record, next)) { release(current.panel); schedule(); return; }
      update(record, !record.collapsed);
    });
    syncColour(record);
    current.native.before(button);
    current.native.setAttribute(nativeMarker, '');
    update(record, remembered.get(current.id) === true);
  }
  function refresh() {
    frame = 0;
    if (disposed || navigating || pageHidden || document.hidden) return;
    const targets = new Map();
    const observedPanels = [...document.querySelectorAll(panelSelector)];
    const panels = observedPanels.filter(panel => !panel.closest('ytd-miniplayer'));
    for (const panel of observedPanels) {
      const owned = records.get(panel);
      // Native restamps can clone Suite attributes without their event handlers.
      for (const node of panel.querySelectorAll(`[${buttonMarker}]`)) if (node !== owned?.button) node.remove();
      for (const node of panel.querySelectorAll(`[${nativeMarker}]`)) if (node !== owned?.native) node.removeAttribute(nativeMarker);
      for (const node of panel.querySelectorAll(`[${listMarker}]`)) if (node !== owned?.list) node.removeAttribute(listMarker);
      for (const node of panel.querySelectorAll(`[${nativeIconMarker}]`)) if (node !== owned?.icon) node.removeAttribute(nativeIconMarker);
      for (const node of panel.querySelectorAll(`[${nativeSvgMarker}]`)) if (node !== owned?.svg) node.remove();
      if (!owned) { panel.removeAttribute(panelMarker); if (panel.hasAttribute(compact) || panel.hasAttribute(aligned)) resetAlignment(panel); }
    }
    const candidates = panels.map(inspect).filter(Boolean);
    const selected = candidates.length === 1 ? candidates[0] : null;
    const roots = new Set([document.documentElement, document.body, ...document.querySelectorAll('ytd-app,ytd-page-manager,#page-manager,ytd-watch-flexy,ytd-watch-grid,#secondary,#secondary-inner,#panels')].filter(Boolean));
    const hiddenAncestors = new Set();
    if (!selected && window.location.pathname === '/watch') for (const panel of panels) {
      // A retained panel may have disposed its data while hidden. Its DOM
      // ancestry is enough to retry the normal ownership check on reveal.
      if (!panel.closest('ytd-watch-flexy,ytd-watch-grid')) continue;
      for (let node = panel.parentElement; node; node = node.parentElement) hiddenAncestors.add(node);
    }
    const attributeFilter = ['class','style','hidden','inert','aria-hidden'];
    for (const root of roots) targets.set(root, hiddenAncestors.has(root)
      ? { childList:true, attributes:true, attributeFilter: root === document.documentElement ? [...attributeFilter,'dark'] : attributeFilter }
      : root === document.documentElement ? { childList:true, attributes:true, attributeFilter:['dark'] } : { childList:true });
    for (const ancestor of hiddenAncestors) if (!roots.has(ancestor)) targets.set(ancestor, { childList:true, attributes:true, attributeFilter });
    // Only currently owned paths need direct listeners. Detect a later
    // insertion into an unknown sibling within the queue region itself.
    for (const panel of [...observedPanels, ...document.querySelectorAll('ytd-miniplayer')]) {
      for (let parent = panel.parentElement; parent; parent = parent.parentElement) {
        if (targets.has(parent)) continue;
        targets.set(parent, { childList: true });
      }
    }
    const visibilityTargets = new Map();
    for (const region of document.querySelectorAll('#secondary, #secondary-inner, #panels, ytd-miniplayer')) {
      if (hiddenAncestors.has(region)) visibilityTargets.set(region, { attributes:true, attributeFilter });
      targets.set(region, { childList:true, subtree:true });
    }
    for (const panel of panels) {
      targets.set(panel, { childList:true, attributes:true, attributeFilter });
      for (const list of panel.querySelectorAll('.playlist-items')) {
        for (let node = list.parentElement; node && node !== panel; node = node.parentElement)
          targets.set(node, { childList:true });
      }
      for (const container of panel.querySelectorAll(':scope > #container')) targets.set(container, { childList: true });
      for (const header of panel.querySelectorAll(':scope > #container > .header.ytd-playlist-panel-renderer')) {
        targets.set(header, { childList:true, subtree:true });
        for (const icon of header.querySelectorAll('#trailing-icon')) {
          const button = icon.closest('button,[role="button"]');
          if (button) targets.set(button, { attributes:true, attributeFilter:['aria-label'] });
        }
      }
    }
    if (disposed || navigating || pageHidden || document.hidden) return;
    observeLayout(selected?.panel, targets, visibilityTargets);
    if (ancestorVisibility.replaceRegistrations) ancestorVisibility.replaceRegistrations(visibilityTargets);
    else {
      ancestorVisibility.disconnect();
      for (const [target, options] of visibilityTargets) ancestorVisibility.observe(target, options);
    }
    if (observer.replaceRegistrations) observer.replaceRegistrations(targets);
    else {
      observer.disconnect();
      for (const [target, options] of targets) observer.observe(target, options);
    }
    for (const panel of [...records.keys()]) if (panel !== selected?.panel) release(panel);
    if (selected) install(selected);
  }
  function schedule() {
    if (!disposed && !navigating && !pageHidden && !document.hidden && !frame) frame = window.requestAnimationFrame(refresh);
  }
  function suspend() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0; observer.disconnect(); ancestorVisibility.disconnect();
    resize?.disconnect(); layoutNodes.clear();
    for (const panel of [...records.keys()]) release(panel);
  }
  function key(event) {
    if (!['Enter',' '].includes(event.key) || ![...records.values()].some(record => record.mode === 'custom' && record.button === event.target)) return;
    event.stopImmediatePropagation(); event.preventDefault();
    if (event.type === 'keydown' && !event.repeat) event.target.click();
  }
  const ancestorVisibility = new MutationObserver(schedule);
  const observer = new MutationObserver(changes => {
    const surfaces = panelSelector + ',#primary,#title,ytd-watch-metadata,#above-the-fold,ytd-app,ytd-page-manager,#page-manager,ytd-watch-flexy,ytd-watch-grid,#secondary,#secondary-inner,#panels,ytd-miniplayer';
    if (!changes.some(change => change.type !== 'childList' ||
        [...change.addedNodes, ...change.removedNodes].some(node => node.nodeType === 1 && (
          (layoutNodes.has(change.target) && change.target.closest('#secondary') && !change.target.closest(panelSelector)) ||
          node.matches('.playlist-items') || node.querySelector('.playlist-items') ||
          change.target.matches('ytd-playlist-panel-renderer, ytd-playlist-panel-renderer > #container') ||
          change.target.closest('.header.ytd-playlist-panel-renderer') ||
          node.matches(surfaces) || node.querySelector(surfaces))))) return;
    schedule();
  });
  const style = document.createElement('style');
  style.textContent = `
    :is(ytd-watch-flexy,ytd-watch-grid) :is([${nativeMarker}],[${listMarker}]):not(ytd-miniplayer *) { display:none !important; }
    ytd-miniplayer [${buttonMarker}] { display:none !important; }
    ytd-playlist-panel-renderer[data-ytms-aligned-queue]:not(ytd-miniplayer *) {
      position:relative !important; top:var(--ytms-queue-top,0px) !important;
    }
    ytd-playlist-panel-renderer[data-ytms-compact-queue] > #container > .header.ytd-playlist-panel-renderer {
      display:flex !important; flex-direction:column !important; justify-content:center !important;
      padding-block:0 !important; min-height:56px !important; box-sizing:border-box !important;
    }
    ytd-playlist-panel-renderer[data-ytms-compact-queue] > #container > .header :is(#header-contents,#header-top-row) {
      margin-block:0 !important; padding-block:0 !important;
    }
    ytd-playlist-panel-renderer[data-ytms-compact-queue] > #container > .header #header-top-row {
      align-items:center !important;
    }
    ytd-playlist-panel-renderer[data-ytms-compact-queue] [data-ytms-queue-collapse-button] { translate:none !important; }
    /* Let the last row reach the native rounded clip, including at scroll end. */
    :is(ytd-watch-flexy,ytd-watch-grid) ytd-playlist-panel-renderer:not(ytd-miniplayer *) > #container:has(> .header :is([${buttonMarker}],[${nativeIconMarker}])) .playlist-items {
      padding-bottom:0 !important;
      margin-bottom:0 !important;
    }
    ytd-playlist-panel-renderer[${panelMarker}], ytd-playlist-panel-renderer[${panelMarker}] > #container { height:auto !important;min-height:0 !important; }
    [${buttonMarker}] { display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;padding:4px;border:0;border-radius:50%;background:transparent;color:var(--yt-spec-text-primary,#0f0f0f);cursor:pointer; }
    html[dark] [${buttonMarker}] { color:var(--yt-spec-text-primary,#f1f1f1); }
    [${buttonMarker}]:hover { background:var(--yt-spec-badge-chip-background,rgba(127,127,127,.2)); }
    [${buttonMarker}]:focus-visible { outline:2px solid currentColor;outline-offset:2px; }
    [${buttonMarker}] svg { width:24px;height:24px;fill:currentColor;pointer-events:none; }
    [${nativeIconMarker}] { position:relative !important; }
    [${nativeIconMarker}] > :not([${nativeSvgMarker}]) { visibility:hidden !important; }
    [${nativeIconMarker}] > [${nativeSvgMarker}] { display:block !important;position:absolute;inset:0;width:100%;height:100%;fill:currentColor;pointer-events:none; }
  `;
  (document.head || document.documentElement).append(style);
  const events = [
    ['yt-navigate-start', () => { navigating = true; suspend(); }],
    ['yt-navigate-finish', () => { navigating = false; schedule(); }],
    ['yt-playlist-data-updated', schedule], ['yt-page-data-updated', schedule], ['resize', schedule],
    ['pagehide', () => { pageHidden = true; suspend(); }],
    ['pageshow', () => { if (pageHidden) navigating = false; pageHidden = false; schedule(); }],
    ['keydown', key], ['keyup', key],
  ];
  events.forEach(([name, handler]) => window.addEventListener(name, handler, true));
  const visibility = () => { if (!document.hidden) schedule(); };
  document.addEventListener('visibilitychange', visibility);
  schedule();
  return () => {
    disposed = true; suspend(); style.remove();
    events.forEach(([name, handler]) => window.removeEventListener(name, handler, true));
    document.removeEventListener('visibilitychange', visibility);
  };
}
