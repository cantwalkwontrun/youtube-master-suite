// ==UserScript==
// @name         YouTube Feed UI Cleaner
// @namespace    cantwalkwontrun.youtube.feed-ui-cleaner
// @version      2.57
// @description  Removes unwanted YouTube UI and filtered feed cards, reconciles recycled renderers, and offers a temporary non-ad reveal control.
// @author       cantwalkwontrun
// @license      MIT
// @updateURL    none
// @downloadURL  none
// @match        https://www.youtube.com/*
// @run-at       document-idle
// @grant        GM_addStyle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const CONFIG = {
    hideStaticUi: true,
    hideHomeCategories: true,
    hideNotifications: true,
    hideVoiceSearch: true,
    hideCreateButton: true,
    hideSidebarSections: false,
    hideGuideFooter: true,
    hideFeedShelves: true,
    hideFeedNudges: true,
    hideHistoryAuxActions: true,
    tightenFeedGrid: true,
    filterProfiles: {
      default: { mixes: true, membersOnly: true, podcasts: true },
      home: { mixes: true, membersOnly: true, podcasts: true },
      subscriptions: { mixes: true, membersOnly: true, podcasts: true },
      search: { mixes: true, membersOnly: true, podcasts: true },
      history: { mixes: true, membersOnly: true, podcasts: true },
    },
    showTemporaryRevealControl: true,
  };

  // Standalone module installs have no shared age service and fail open.
  const channelAge = typeof suite !== 'undefined' ? suite.channelAge : null;

  const STATIC_HIDE_SELECTORS = [
    // Only opt-in service rows with a single link. Never hide a group or
    // assume a fixed position for native navigation and expansion controls.
    'ytd-guide-renderer #sections ytd-guide-entry-renderer' +
      ':has(> a:only-child:is([href^="https://music.youtube.com/"],[href^="https://www.youtubekids.com/"],[href^="https://studio.youtube.com/"]))' +
      ':not(:has(button,[role="button"],[aria-expanded],ytd-guide-entry-renderer))',
    '#guide-links-primary',
    '#guide-links-secondary',
    'ytd-guide-renderer #footer',
    'ytd-guide-renderer #guide-links-primary',
    'ytd-guide-renderer #guide-links-secondary',
    'ytd-guide-renderer #copyright',
    'ytd-mini-guide-renderer #copyright',
    'tp-yt-app-drawer #copyright',
    'ytd-browse ytd-feed-filter-chip-bar-renderer #chips-content.ytd-feed-filter-chip-bar-renderer',
    'ytd-browse ytd-feed-filter-chip-bar-renderer #chips-wrapper.ytd-feed-filter-chip-bar-renderer',
    'ytd-browse ytd-rich-grid-renderer ytd-rich-section-renderer',
    'ytd-browse ytd-rich-grid-renderer ytd-rich-item-renderer:has(ytd-feed-nudge-renderer)',
    'ytd-masthead #voice-search-button',
    'ytd-masthead ytd-notification-topbar-button-renderer',
    'ytd-masthead #notification-button',
    'ytd-masthead #create-button',
    'ytd-masthead ytd-button-renderer:has(button[aria-label="Create"])',
    'ytd-masthead button[aria-label="Create"]',
  ];

  const MIX_BADGE_SELECTOR = [
    '.ytThumbnailOverlayBadgeViewModelHost',
    'ytd-thumbnail-overlay-bottom-panel-renderer',
    'ytd-thumbnail-overlay-time-status-renderer',
    'badge-shape',
    '.badge-shape-wiz',
  ].join(',');

  const MEMBERS_ONLY_CREATOR_LINK_SELECTOR = ['/@', '/channel/', '/user/', '/c/']
    .flatMap(path => [`a[href^="${path}"]`, `a[href*="youtube.com${path}"]`]).join(',');
  const MEMBERS_ONLY_SELECTOR = [
    '.badge-style-type-members-only',
    'ytd-badge-supported-renderer',
    'yt-badge-view-model',
    'badge-shape',
    '.ytBadgeShapeText',
    '.ytBadgeShapeBadgeText',
    '.yt-badge-shape__text',
    'div.ytContentMetadataViewModelMetadataRow.ytContentMetadataViewModelMetadataRowMetadataRowWrap',
    '.yt-content-metadata-view-model__metadata-row',
  ].join(',');

  const PODCAST_LINK_SELECTOR = [
    'a[href^="/playlist?list="]',
    'a[href*="youtube.com/playlist?list="]',
  ].join(',');

  const AD_SLOT_SELECTOR = [
    'ytd-ad-slot-renderer',
    'ytd-display-ad-renderer',
    'ytd-promoted-sparkles-web-renderer',
  ].join(',');

  const OUTER_CONTAINER_SELECTORS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-playlist-renderer',
    'ytd-movie-renderer',
    'ytm-rich-item-renderer',
    'ytm-video-with-context-renderer',
    'ytd-ad-slot-renderer',
    'ytd-display-ad-renderer',
    'ytd-promoted-sparkles-web-renderer',
  ].join(',');

  const INNER_CONTAINER_SELECTORS = [
    'ytd-rich-grid-media',
    'yt-lockup-view-model',
    'ytm-lockup-view-model',
  ].join(',');

  const EXCLUDED_ANCESTOR_SELECTORS = [
    'ytd-popup-container',
    'tp-yt-iron-dropdown',
    'ytd-menu-popup-renderer',
    'ytd-miniplayer',
    'ytd-miniplayer-ui',
    'ytd-miniplayer-bar-renderer',
    'ytd-playlist-panel-renderer',
    'yt-playlist-panel-renderer',
    'ytd-playlist-panel-video-renderer',
    'yt-playlist-panel-video-renderer',
    'ytd-watch-flexy[playlist]',
    'ytd-engagement-panel-section-list-renderer',
  ].join(',');

  const FEED_SURFACE_SELECTOR = [
    'ytd-browse ytd-rich-grid-renderer',
    'ytd-two-column-browse-results-renderer ytd-rich-grid-renderer',
    'ytd-search ytd-section-list-renderer',
    'ytd-two-column-search-results-renderer',
  ].join(',');

  const FEED_CONTENTS_SELECTOR = 'ytd-browse ytd-rich-grid-renderer #contents.ytd-rich-grid-renderer';

  const HIDDEN_FLAG = 'data-clean-up-youtube-hidden';
  const HIDDEN_REASON_ATTRIBUTE = 'data-clean-up-youtube-reason';
  const PERMANENT_HIDDEN_FLAG = 'data-clean-up-youtube-permanent-hidden';
  const FILTER_REVEAL_ATTRIBUTE = 'data-yt-master-show-filtered';
  const FILTER_TOGGLE_ID = 'yt-master-filter-toggle';
  const CONFIRMATION_ATTRIBUTE = 'data-ytms-channel-filter-confirmation';
  const HISTORY_AUX_ATTRIBUTE = 'data-ytms-history-aux-hidden';
  const HISTORY_ACTIONS_SELECTOR = 'ytd-two-column-browse-results-renderer #secondary ytd-browse-feed-actions-renderer > #contents';
  const HISTORY_ACTION_ROW_SELECTOR = 'ytd-button-renderer, ytd-compact-link-renderer, yt-button-view-model, button-view-model, button, a';
  const hiddenHistoryActions = new Set();
  let historyActionsFrame = 0;
  const confirmations = new Map();
  const FILTERED_CARD_SELECTOR = [
    `[${HIDDEN_FLAG}="1"]`,
    '[data-ytppl-live-hidden="1"]',
    '[data-ytppl-upcoming-hidden="1"]',
    '[data-ytppl-pay-to-watch-hidden="1"]',
    '[data-ytppl-watched-hidden="1"]',
    '[data-ytms-discovery-hidden="1"]',
  ].join(',');

  function getText(el) {
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function isInsideExcludedSurface(el) {
    return Boolean(el.closest(EXCLUDED_ANCESTOR_SELECTORS));
  }

  function visibleFilterLabel(el, card) {
    // The card itself can already be hidden by a filter. Only inspect
    // the label branch below it, including nested accessibility text.
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let value = '';
    nextText: while (walker.nextNode()) {
      for (let node = walker.currentNode.parentElement; node && node !== card; node = node.parentElement) {
        if (node.hidden) continue nextText;
        if (node.parentElement === card && confirmations.has(card)) continue;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') continue nextText;
      }
      value += walker.currentNode.nodeValue;
    }
    return value.replace(/\s+/g, ' ').trim();
  }

  function isMixBadge(el, card) {
    return /mix/i.test(el.textContent) && /^mix$/i.test(visibleFilterLabel(el, card));
  }

  function isFullPodcastLink(el, card) {
    return /podcast/i.test(el.textContent) && /^view full podcast$/i.test(visibleFilterLabel(el, card));
  }

  function isMembersOnlyMatch(el, card) {
    // Match a native label, not a channel name or prose mentioning membership.
    const memberLabel = value => /^members(?:\s+|-)(?:only|first)$/i.test(String(value || '').replace(/\s+/g, ' ').trim());
    const creatorLink = MEMBERS_ONLY_CREATOR_LINK_SELECTOR;
    // A hidden badge can be stale. A hidden card still needs its filter state.
    const isHiddenBadgePart = node => {
      for (let part = node; part && part !== card; part = part.parentElement) {
        const css = getComputedStyle(part);
        if (part.hidden || css.display === 'none' || ['hidden','collapse'].includes(css.visibility)) return true;
      }
      return false;
    };
    if (el.closest(creatorLink) || isHiddenBadgePart(el)) return false;
    // Native semantic badges remain authoritative before their translated
    // label arrives. Generic badge hosts still require a precise label below.
    if (el.classList.contains('badge-style-type-members-only')) return true;
    const label = node => {
      if (memberLabel(node.getAttribute('aria-label')) || memberLabel(node.getAttribute('title'))) return true;
      if (!node.firstElementChild) return memberLabel(getText(node));
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      let visibleText = '';
      while (walker.nextNode()) {
        if (!isHiddenBadgePart(walker.currentNode.parentElement)) visibleText += walker.currentNode.nodeValue;
      }
      return memberLabel(visibleText);
    };
    return (!el.querySelector(creatorLink) && label(el)) ||
      [...el.querySelectorAll('.ytContentMetadataViewModelMetadataText,.yt-content-metadata-view-model__metadata-text')]
        .some(node => !node.closest(creatorLink) && !node.querySelector(creatorLink) && !isHiddenBadgePart(node) && label(node));
  }

  // The feed and player styles share this route marker. YouTube can reuse
  // already filtered cards, including their attributes, during navigation.
  const OUTSIDE_HOME = 'data-ytms-outside-home';
  function isHomeFeed() {
    return location.pathname === '/' || location.pathname === '/feed/recommended';
  }
  function syncFeedScope() {
    document.documentElement.toggleAttribute(OUTSIDE_HOME, !isHomeFeed());
  }
  syncFeedScope();

  function getFilterProfile() {
    return CONFIG.filterProfiles?.home || CONFIG.filterProfiles?.default || {};
  }

  function isRuntimeFeedRoute() {
    return !(
      location.pathname === '/watch' ||
      location.pathname.startsWith('/live/') ||
      location.pathname.startsWith('/shorts/')
    );
  }

  const CARD_FILTERS = [
    {
      key: 'channelAge',
      reason: 'Channel age',
      selector: `${OUTER_CONTAINER_SELECTORS},${INNER_CONTAINER_SELECTORS}`,
      matches: (_el, card) => channelAge.cardFilterReason(card),
    },
    {
      key: 'mixes',
      reason: 'Mix',
      selector: MIX_BADGE_SELECTOR,
      matches: isMixBadge,
    },
    {
      key: 'membersOnly',
      reason: 'Members only',
      selector: MEMBERS_ONLY_SELECTOR,
      matches: isMembersOnlyMatch,
    },
    {
      key: 'podcasts',
      reason: 'Podcast',
      selector: PODCAST_LINK_SELECTOR,
      matches: isFullPodcastLink,
    },
    {
      key: 'advertisement',
      reason: 'Advertisement',
      selector: AD_SLOT_SELECTOR,
      matches: () => true,
      permanent: true,
    },
  ];
  const FILTER_MUTATION_TRIGGER_SELECTOR = [
    MIX_BADGE_SELECTOR,
    MEMBERS_ONLY_SELECTOR,
    PODCAST_LINK_SELECTOR,
    `[${HIDDEN_FLAG}]`,
    `[${PERMANENT_HIDDEN_FLAG}]`,
  ].join(',');
  const AGE_MUTATION_TRIGGER_SELECTOR = [
    '[overlay-style]', '[data-ytppl-upcoming-hidden="1"]',
    'ytd-badge-supported-renderer', 'ytd-thumbnail-overlay-time-status-renderer',
    '.yt-badge-shape__text', '.ytBadgeShapeBadgeText',
    '#metadata-line',
    '#metadata',
    '.yt-content-metadata-view-model__metadata-text',
    '.ytContentMetadataViewModelMetadataText',
    'time[datetime]',
  ].join(',');

  function buildHideCss(selectors) {
    return `
    ${selectors.join(',\n    ')} {
      display: none !important;
    }
  `;
  }

  function buildStaticCss() {
    if (!CONFIG.hideStaticUi) return '';
    // Keep the existing defaults, but let each cleanup be restored independently.
    const enabled = STATIC_HIDE_SELECTORS.filter(selector => {
      if (selector.includes('feed-filter-chip-bar')) return CONFIG.hideHomeCategories !== false;
      if (selector.includes('notification')) return CONFIG.hideNotifications !== false;
      if (selector.includes('voice-search')) return CONFIG.hideVoiceSearch !== false;
      if (selector.includes('create-button') || selector.includes('[aria-label="Create"]')) return CONFIG.hideCreateButton !== false;
      if (selector.includes('feed-nudge')) return CONFIG.hideFeedNudges !== false;
      if (selector.includes('ytd-rich-section-renderer')) return CONFIG.hideFeedShelves !== false;
      if (selector.includes('ytd-guide-entry-renderer')) return CONFIG.hideSidebarSections === true;
      return CONFIG.hideGuideFooter !== false;
    });
    return enabled.length ? buildHideCss(enabled.map(selector =>
      selector.startsWith('ytd-browse ') ? `:root:not([${OUTSIDE_HOME}]) ${selector}` : selector)) : '';
  }

  function buildFlatGuideCss() {
    if (!CONFIG.hideStaticUi) return '';
    // Keep YouTube's own links and handlers. Flatten only the full desktop
    // guide, and only once its library rows exist. Never click a disclosure.
    const guide = 'ytd-guide-renderer #sections:has(ytd-guide-entry-renderer a[href="/feed/history"])';
    const entry = 'ytd-guide-entry-renderer';
    const group = 'ytd-guide-collapsible-section-entry-renderer';
    const priority = [
      'a[href="/"]',
      'a[href="/feed/history"]',
      'a[href="/feed/playlists"]',
      'a[href="/playlist?list=WL"],a[href^="/playlist?list=WL&"]',
    ];
    return `
      ${guide} { display: flex !important; flex-direction: column !important; }
      ${guide} :where(ytd-guide-section-renderer, ${group}, ytd-guide-collapsible-entry-renderer,
          div, section, iron-collapse, tp-yt-iron-collapse):has(${entry}) {
        display: contents !important;
      }
      ${guide} ${entry} { flex: none; margin-inline-start: 0 !important; }
      ${guide} ${entry} > a { padding-inline-start: 12px !important; }
      ${guide} ${group} ${entry}:has(> a[href="/feed/you"], > a[href="/feed/library"]),
      ${guide} ${group} :is(button, [role="button"], yt-icon-button, #expand-button, #collapse-button, #expander, #collapser):not(:has(a[href])):not(a),
      ${guide} ytd-guide-collapsible-entry-renderer:not(:has(a[href])),
      ${guide} ${group} :is(#connector, #line, #expand-icon, #collapse-icon),
      ${guide} #guide-section-title:not(:has(a[href])) {
        display: none !important;
      }
      ${priority.map((selector, index) =>
        `${guide} ${entry}:has(${selector}) { order: ${index - priority.length} !important; }`
      ).join(' ')}
    `;
  }

  function buildFeedGridCss() {
    if (!CONFIG.tightenFeedGrid) return '';

    return `
    ${FEED_CONTENTS_SELECTOR} {
      padding-top: 16px !important;
      padding-left: 24px !important;
      padding-right: 24px !important;
    }
  `;
  }

  function buildFilteredCardCss() {
    // A renderer can be moved during navigation while observation is suspended.
    const eligibleCard = `:where(${FEED_SURFACE_SELECTOR}) :not(:where(${EXCLUDED_ANCESTOR_SELECTORS}) *)`;
    return `
    [${CONFIRMATION_ATTRIBUTE}="1"] > :not(.ytms-channel-filter-confirmation) {
      display: none !important;
    }

    .ytms-channel-filter-confirmation {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 12px;
      grid-column: 1 / -1;
      width: 100%;
      min-height: var(--ytms-channel-filter-height, 220px);
      box-sizing: border-box;
      padding: 20px 16px;
      border: 1px solid var(--yt-spec-10-percent-layer, #777);
      border-radius: 12px;
      background: var(--yt-spec-base-background, #0f0f0f);
      color: var(--yt-spec-text-primary, #fff);
      text-align: center;
      font: 400 14px/20px Roboto, Arial, sans-serif;
    }
    .ytms-channel-filter-confirmation p { margin: 0; }
    .ytms-channel-filter-confirmation strong { font-weight: 500; }
    .ytms-channel-filter-confirmation button {
      width: 100%;
      min-height: 36px;
      padding: 8px 16px;
      border: 1px solid var(--yt-spec-10-percent-layer, #777);
      border-radius: 20px;
      background: var(--yt-spec-badge-chip-background, #333);
      color: var(--yt-spec-text-primary, #fff);
      font: 500 14px/20px Roboto, Arial, sans-serif;
      cursor: pointer;
    }
    .ytms-channel-filter-confirmation button:focus-visible {
      outline: 2px solid #ff0033;
      outline-offset: 2px;
    }

    ${eligibleCard}[${PERMANENT_HIDDEN_FLAG}="1"] {
      display: none !important;
    }

    :root:not([${OUTSIDE_HOME}]):not([${FILTER_REVEAL_ATTRIBUTE}="1"]) ${eligibleCard}[${HIDDEN_FLAG}="1"] {
      display: none !important;
    }

    :root[${FILTER_REVEAL_ATTRIBUTE}="1"] ${eligibleCard}:has(> .ytms-filter-reasons) {
      flex-wrap: wrap !important;
    }

    #${FILTER_TOGGLE_ID} {
      position: fixed !important;
      bottom: 16px !important;
      left: 16px !important;
      z-index: 2200 !important;
      border: 1px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,.2)) !important;
      border-radius: 18px !important;
      padding: 7px 12px !important;
      background: var(--yt-spec-raised-background, #272727) !important;
      color: var(--yt-spec-text-primary, #fff) !important;
      cursor: pointer !important;
      font: 500 12px/16px Roboto, Arial, sans-serif !important;
      box-shadow: 0 2px 8px rgba(0,0,0,.3) !important;
    }

    #${FILTER_TOGGLE_ID}:focus-visible {
      outline: 2px solid var(--yt-spec-call-to-action, #3ea6ff) !important;
      outline-offset: 2px !important;
    }
  `;
  }

  function buildCss() {
    return [
      buildStaticCss(),
      buildFlatGuideCss(),
      buildFeedGridCss(),
      buildFilteredCardCss(),
      CONFIG.hideStaticUi && CONFIG.hideHistoryAuxActions !== false ? `[${HISTORY_AUX_ATTRIBUTE}="1"] { display: none !important; }` : '',
    ].filter(css => css.trim()).join('\n');
  }

  // Restrict text-based matching to individual rows in the History action
  // sidebar. Unknown layouts and non-English labels are left unchanged.
  function reconcileHistoryActions() {
    historyActionsFrame = 0;
    const found = new Set();
    if (CONFIG.hideStaticUi && CONFIG.hideHistoryAuxActions !== false && location.pathname === '/feed/history') {
      document.querySelectorAll(HISTORY_ACTIONS_SELECTOR).forEach(contents => {
        for (const row of contents.children) {
          if (!row.matches(HISTORY_ACTION_ROW_SELECTOR)) continue;
          const controls = row.matches('button, a') ? [row] : [...row.querySelectorAll('button, a, [role="button"]')];
          if (controls.length !== 1) continue;
          const label = getText(controls[0]);
          if (!/^(?:send feedback|why am i seeing this\?)$/i.test(label)) continue;
          found.add(row);
          if (row.getAttribute(HISTORY_AUX_ATTRIBUTE) !== '1') row.setAttribute(HISTORY_AUX_ATTRIBUTE, '1');
        }
      });
    }
    // A recycled clone retains attributes but is absent from the ownership set.
    for (const copy of document.querySelectorAll('[' + HISTORY_AUX_ATTRIBUTE + '="1"]')) {
      if (!found.has(copy)) copy.removeAttribute(HISTORY_AUX_ATTRIBUTE);
    }
    for (const row of hiddenHistoryActions) {
      if (found.has(row)) continue;
      if (row.getAttribute(HISTORY_AUX_ATTRIBUTE) === '1') row.removeAttribute(HISTORY_AUX_ATTRIBUTE);
      hiddenHistoryActions.delete(row);
    }
    for (const row of found) hiddenHistoryActions.add(row);
  }

  function scheduleHistoryActions() {
    if (!historyActionsFrame) historyActionsFrame = requestAnimationFrame(reconcileHistoryActions);
  }

  function getCardContainer(el) {
    return (
      el?.closest?.(OUTER_CONTAINER_SELECTORS) ||
      el?.closest?.(INNER_CONTAINER_SELECTORS) ||
      null
    );
  }

  function removeConfirmation(card) {
    const record = confirmations.get(card);
    if (!record) return;
    record.panel.remove();
    card.removeAttribute(CONFIRMATION_ATTRIBUTE);
    confirmations.delete(card);
  }

  function clearConfirmations() {
    for (const card of confirmations.keys()) removeConfirmation(card);
  }

  function confirmationMatches(record) {
    const { card, channelId, videoId } = record;
    return card.isConnected && isHomeFeed() && card.closest(FEED_SURFACE_SELECTOR) &&
      !isInsideExcludedSurface(card) && channelAge.videoIdFromCard(card) === videoId &&
      (typeof channelAge.channelCandidatesFromCard === 'function'
        ? channelAge.channelCandidatesFromCard(card).some(channel => channel.channelId === channelId)
        : channelAge.channelFromCard(card)?.channelId === channelId);
  }

  function reconcileConfirmations(root = document) {
    if (!confirmations.size) return;
    const rules = new Map(channelAge.getRules().map(rule => [rule.channelId, rule]));
    for (const [card, record] of confirmations) {
      if (!card.isConnected || record.panel.parentElement !== card || card.getAttribute(CONFIRMATION_ATTRIBUTE) !== '1' || !isHomeFeed()) {
        removeConfirmation(card);
        continue;
      }
      if (root !== document && root !== card && !root.contains?.(card) && !card.contains(root)) continue;
      if (JSON.stringify(rules.get(record.channelId)) !== record.savedRule || !confirmationMatches(record)) removeConfirmation(card);
    }
  }

  function showChannelFilterConfirmation({ origin, previousRules, rules } = {}) {
    if (!origin?.card || !origin.channelId || !origin.videoId || !channelAge) return;
    const card = getCardContainer(origin.card);
    if (!card) return;
    const rule = rules?.find(value => value.channelId === origin.channelId);
    const record = { card, videoId: origin.videoId, channelId: origin.channelId };
    if (!rule?.enabled || !confirmationMatches(record)) {
      removeConfirmation(card);
      return;
    }
    const previousRule = previousRules?.find(value => value.channelId === origin.channelId);
    if (JSON.stringify(previousRule) === JSON.stringify(rule)) return;
    const height = Math.max(180, Math.min(600, Math.round(card.getBoundingClientRect().height)));
    removeConfirmation(card);
    if (confirmations.size >= 100) removeConfirmation(confirmations.keys().next().value);
    const panel = document.createElement('div');
    panel.className = 'ytms-channel-filter-confirmation';
    panel.lang = 'en-GB';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Channel upload filter saved');
    panel.style.setProperty('--ytms-channel-filter-height', `${height}px`);
    panel.addEventListener('click', event => event.stopPropagation());
    panel.addEventListener('keydown', event => event.stopPropagation());
    const heading = document.createElement('strong');
    heading.textContent = 'Channel upload filter saved';
    const description = document.createElement('p');
    description.textContent = rule.blocked ? 'Hide all uploads from this channel.' :
      `Hide uploads older than ${rule.maxAge} ${rule.maxAge === 1 ? rule.unit.slice(0, -1) : rule.unit}.`;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.hidden = true;
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.textContent = 'Undo';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit filter';
    Object.assign(record, { panel, savedRule: JSON.stringify(rule) });
    undo.addEventListener('click', async event => {
      if (!event.isTrusted || undo.disabled) return;
      event.preventDefault(); event.stopPropagation();
      if (!confirmationMatches(record)) { removeConfirmation(card); scheduleCleanUp(card); return; }
      undo.disabled = true;
      let result;
      try {
        const write = typeof suite.writeChannelFilters === 'function' ? suite.writeChannelFilters : callback => callback();
        result = await write(() => {
          if (confirmations.get(card) !== record || !panel.isConnected || !confirmationMatches(record)) {
            return { ok: false, error: 'This channel card changed. Open its filter again to review it.' };
          }
          const latest = channelAge.read(), currentRule = latest.find(value => value.channelId === record.channelId);
          if (JSON.stringify(currentRule) !== record.savedRule) {
            return { ok: false, error: 'This channel’s filter has changed. Use Edit filter to review it.' };
          }
          const next = previousRule ? latest.map(value => value.channelId === record.channelId ? previousRule : value) :
            latest.filter(value => value.channelId !== record.channelId);
          return channelAge.save(next, latest);
        });
      } catch { result = { ok: false, error: 'Could not undo this filter. Review your saved filters before trying again.' }; }
      finally { undo.disabled = false; }
      if (confirmations.get(card) !== record || !panel.isConnected) return;
      if (!result?.ok) {
        status.textContent = result?.error || 'Could not undo this filter. Your saved filters are unchanged.';
        status.hidden = false;
        return;
      }
      removeConfirmation(card);
      window.dispatchEvent(new CustomEvent('yt-master-channel-age-changed'));
    });
    edit.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      if (!event.isTrusted) return;
      if (!confirmationMatches(record)) { removeConfirmation(card); scheduleCleanUp(card); return; }
      suite.openChannelAgeSettings?.({ channelId: record.channelId, name: rule.name }, { card, videoId: record.videoId });
    });
    panel.append(heading, description, undo, edit, status);
    confirmations.set(card, record);
    card.setAttribute(CONFIRMATION_ATTRIBUTE, '1');
    card.append(panel);
    queueMicrotask(() => {
      if (confirmations.get(card) === record && panel.isConnected && !document.querySelector('dialog[open]')) {
        undo.focus({ preventScroll: true });
      }
    });
    scheduleCleanUp(card);
  }

  if (typeof suite !== 'undefined') suite.showChannelFilterConfirmation = showChannelFilterConfirmation;

  function collectMatchingElements(root, selector) {
    const elements = new Set();
    if (!root || !root.querySelectorAll) return elements;

    if (root.nodeType === Node.ELEMENT_NODE && root.matches(selector)) {
      elements.add(root);
    }
    root.querySelectorAll(selector).forEach((el) => elements.add(el));
    return elements;
  }

  function addContainerMatch(matchesByContainer, el, filter) {
    if (isInsideExcludedSurface(el)) return;
    const container = getCardContainer(el);
    if (!container || isInsideExcludedSurface(container)) return;
    // Only the originating card's channel-age reason is replaced by feedback.
    // Ad, membership, watched and other independent restrictions still win.
    if (filter.key === 'channelAge' && confirmations.has(container)) return;
    const match = filter.matches(el, container);
    if (!match) return;

    const current = matchesByContainer.get(container) || {
      permanent: false,
      reasons: new Set(),
    };
    current.permanent ||= Boolean(filter.permanent);
    current.reasons.add(typeof match === 'string' ? match : filter.reason);
    matchesByContainer.set(container, current);
  }

  function addPreviouslyFilteredContainers(containers, root) {
    collectMatchingElements(
      root,
      `[${HIDDEN_FLAG}], [${PERMANENT_HIDDEN_FLAG}]`,
    ).forEach((container) => containers.add(container));

    const rootElement = root?.nodeType === Node.ELEMENT_NODE ? root : null;
    const closest = rootElement?.closest?.(
      `[${HIDDEN_FLAG}], [${PERMANENT_HIDDEN_FLAG}]`,
    );
    if (closest) containers.add(closest);
  }

  function reconcileFilteredCards(root = document) {
    reconcileConfirmations(root);
    const matchesByContainer = new Map();
    const containers = new Set();
    let changed = false;
    const profile = getFilterProfile();

    CARD_FILTERS.forEach((filter) => {
      if (!filter.permanent && (!isHomeFeed() || profile[filter.key] === false)) return;
      if (filter.key === 'channelAge' && !channelAge?.hasEnabledRules()) return;
      const ageCheckedContainers = filter.key === 'channelAge' ? new Set() : null;

      collectMatchingElements(root, filter.selector).forEach((el) => {
        if (ageCheckedContainers) {
          if (isInsideExcludedSurface(el)) return;
          const container = getCardContainer(el);
          if (!container || ageCheckedContainers.has(container)) return;
          ageCheckedContainers.add(container);
        }
        addContainerMatch(matchesByContainer, el, filter);
      });
    });

    matchesByContainer.forEach((_match, container) => containers.add(container));
    addPreviouslyFilteredContainers(containers, root);

    containers.forEach((container) => {
      const match = matchesByContainer.get(container);
      if (match) removeConfirmation(container);
      const values = [
        [HIDDEN_FLAG, match && !match.permanent ? '1' : null],
        [HIDDEN_REASON_ATTRIBUTE, match ? [...match.reasons].sort().join(', ') : null],
        [PERMANENT_HIDDEN_FLAG, match?.permanent ? '1' : null],
      ];
      for (const [attribute, value] of values) {
        if (container.getAttribute(attribute) === value) continue;
        if (value === null) container.removeAttribute(attribute);
        else container.setAttribute(attribute, value);
        changed = true;
      }
    });
    return changed;
  }

  function cleanUp(root = document) {
    const rootElement =
      root && root.nodeType === Node.ELEMENT_NODE ? root : null;
    if (rootElement && rootElement.closest(FEED_SURFACE_SELECTOR)) {
      if (reconcileFilteredCards(rootElement)) scheduleFilterToggleUpdate();
      return;
    }

    let changed = false;
    collectMatchingElements(root, FEED_SURFACE_SELECTOR).forEach((surface) => {
      changed = reconcileFilteredCards(surface) || changed;
    });
    if (changed || root === document) scheduleFilterToggleUpdate();
  }

  let filterToggleUpdateFrame = 0;

  function getFilteredContainers() {
    const containers = new Set();
    document.querySelectorAll(FEED_SURFACE_SELECTOR).forEach((surface) => {
      if (surface.closest('[hidden]')) return;
      surface.querySelectorAll(FILTERED_CARD_SELECTOR).forEach((container) => {
        if (
          !container.closest('[hidden]') &&
          !container.closest(`[${PERMANENT_HIDDEN_FLAG}="1"]`) &&
          !isInsideExcludedSurface(container) &&
          !(CONFIG.hideStaticUi && CONFIG.hideFeedShelves !== false &&
            container.closest('ytd-browse ytd-rich-grid-renderer ytd-rich-section-renderer'))
        ) {
          containers.add(getCardContainer(container) || container);
        }
      });
    });
    return containers;
  }

  // Only fixed labels can reach the summary or settings navigation. Never
  // echo page-provided metadata, channel names or arbitrary marker values.
  const reasonSettings = new Map([
    ['Channel age','channelAge'], ['Channel hidden','channelAge'], ['Mix','hideMixes'],
    ['Members only','hideMembersOnly'], ['Podcast','hidePodcasts'], ['Live','hideLiveVideos'],
    ['Upcoming','hideUpcomingStreams'], ['Pay to watch','hidePayToWatchCards'], ['Watched','hideWatchedVideos'],
    ['YouTube featured','hideFeedFeatured'],
    ['AI-labelled video','hideFeedAiContent'], ['Playlist','hideFeedPlaylists'], ['Stream archive','hideFeedVods'],
    ['Auto-dubbed','hideFeedDubbed'], ['Film or television','filmVisibility'],
    ['Collaboration','hideFeedCollaborations'], ['Low view count','hideFeedLowViews'],
  ]);
  const markerReasons = [
    ['data-ytppl-live-hidden', 'Live'], ['data-ytppl-upcoming-hidden', 'Upcoming'],
    ['data-ytppl-pay-to-watch-hidden', 'Pay to watch'], ['data-ytppl-watched-hidden', 'Watched'],
  ];
  const explanationCss = `
    :host { display:block; width:100%; flex:none; order:999; min-width:0; grid-column:1 / -1; align-self:stretch; }
    div { display:flex; align-items:center; flex-wrap:wrap; gap:4px 6px; padding:8px 0 4px;
      font:500 12px/18px Roboto,Arial,sans-serif; color:var(--yt-spec-text-secondary,#aaa); }
    button,span { max-width:100%; overflow-wrap:anywhere; font:inherit; color:var(--yt-spec-text-primary,#fff);
      background:var(--yt-spec-badge-chip-background,#333); border:0; border-radius:14px;
      padding:4px 10px; min-height:26px; box-sizing:border-box; }
    button { cursor:pointer; }
    button:hover { text-decoration:underline; }
    button:focus-visible { outline:2px solid var(--yt-spec-call-to-action,#3ea6ff); outline-offset:2px; }
  `;

  let explanationSheet;
  const explanationBars = new Map();

  function cardReasons(card) {
    const reasons = new Set();
    function include(node, attribute) {
      for (const token of (node.getAttribute(attribute) || '').split(',')) {
        const reason = token.trim();
        if (reasonSettings.has(reason)) reasons.add(reason);
      }
    }
    for (const node of [card, ...card.querySelectorAll(FILTERED_CARD_SELECTOR)]) {
      if (node !== card && getCardContainer(node) !== card) continue;
      if (node.getAttribute(HIDDEN_FLAG) === '1') include(node, HIDDEN_REASON_ATTRIBUTE);
      for (const [attribute, reason] of markerReasons) {
        if (node.getAttribute(attribute) === '1') reasons.add(reason);
      }
      if (node.getAttribute('data-ytms-discovery-hidden') === '1') include(node, 'data-ytms-discovery-reason');
    }
    if (!reasons.size) reasons.add('Additional filter');
    return reasons;
  }

  function clearExplanations(keep) {
    for (const [card, record] of explanationBars) {
      if (keep?.has(card)) continue;
      explanationBars.delete(card);
      record.host.remove();
    }
  }

  function explainCard(card, reasons) {
    const signature = [...reasons].join(',');
    const previous = explanationBars.get(card);
    if (previous?.signature === signature && previous.host.parentElement === card) return;
    // Keep labels out of native card text, search indexes and filter evidence.
    const host = document.createElement('div');
    host.className = 'ytms-filter-reasons';
    const shadow = host.attachShadow({ mode: 'open' });
    if (!explanationSheet && 'adoptedStyleSheets' in shadow && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
      explanationSheet = new CSSStyleSheet();
      explanationSheet.replaceSync(explanationCss);
    }
    if (explanationSheet) shadow.adoptedStyleSheets = [explanationSheet];
    const group = document.createElement('div');
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Why this card was filtered');
    group.textContent = 'Filtered by';
    const canOpen = typeof suite !== 'undefined' && typeof suite.openFilterSetting === 'function';
    for (const reason of reasons) {
      const key = reasonSettings.get(reason);
      const item = document.createElement(canOpen && key ? 'button' : 'span');
      item.textContent = reason;
      if (canOpen && key) {
        item.type = 'button';
        item.title = 'Open filter settings for ' + reason;
        item.setAttribute('aria-label', reason + ', open filter settings');
        item.addEventListener('click', event => {
          event.stopPropagation();
          if (!event.isTrusted || !host.isConnected || host.parentElement !== card ||
              explanationBars.get(card)?.host !== host || !cardReasons(card).has(reason) ||
              card.closest(AD_SLOT_SELECTOR) || card.closest('[' + PERMANENT_HIDDEN_FLAG + ']') ||
              document.documentElement.getAttribute(FILTER_REVEAL_ATTRIBUTE) !== '1') return;
          suite.openFilterSetting(key);
        });
      }
      group.append(item);
    }
    shadow.append(group);
    explanationBars.set(card,{host, signature});
    previous?.host.remove();
    // Cloned renderers copy the empty host without its shadow or handlers.
    for (const copy of card.querySelectorAll(':scope > .ytms-filter-reasons')) copy.remove();
    card.append(host);
  }

  function getFilteredReasonSummary(containers, revealed) {
    const counts = new Map();
    clearExplanations(revealed ? containers : null);
    containers.forEach(container => {
      const reasons = cardReasons(container);
      if (revealed) explainCard(container, reasons);
      reasons.forEach(reason => counts.set(reason, (counts.get(reason) || 0) + 1));
    });

    return [...counts.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([reason, count]) => `${reason}: ${count}`)
      .join(', ');
  }

  function setFilteredItemsRevealed(revealed) {
    const root = document.documentElement;
    if (
      !root ||
      (root.getAttribute(FILTER_REVEAL_ATTRIBUTE) === '1') === revealed
    ) return;

    if (revealed) {
      root.setAttribute(FILTER_REVEAL_ATTRIBUTE, '1');
    } else {
      root.removeAttribute(FILTER_REVEAL_ATTRIBUTE);
    }
    scheduleFilterToggleUpdate();
  }

  function updateFilterToggle() {
    filterToggleUpdateFrame = 0;
    const existing = document.getElementById(FILTER_TOGGLE_ID);
    if (!isHomeFeed() || !CONFIG.showTemporaryRevealControl || !isRuntimeFeedRoute()) {
      clearExplanations();
      existing?.remove();
      setFilteredItemsRevealed(false);
      return;
    }

    const containers = getFilteredContainers();
    if (!containers.size) {
      clearExplanations();
      existing?.remove();
      setFilteredItemsRevealed(false);
      return;
    }

    const revealed =
      document.documentElement?.getAttribute(FILTER_REVEAL_ATTRIBUTE) === '1';
    const button = existing || document.createElement('button');
    if (!existing) { button.id = FILTER_TOGGLE_ID; button.type = 'button'; }
    const pressed = String(Boolean(revealed));
    const label = `Filtered: ${containers.size} · ${revealed ? 'Hide' : 'Show'}`;
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    if (button.textContent !== label) button.textContent = label;
    const reasons = getFilteredReasonSummary(containers, revealed);
    const title = reasons || `${containers.size} filtered items`;
    if (button.title !== title) button.title = title;
    if (!existing) {
      button.addEventListener('click', () => {
        const root = document.documentElement;
        setFilteredItemsRevealed(
          root?.getAttribute(FILTER_REVEAL_ATTRIBUTE) !== '1',
        );
      });
      (document.body || document.documentElement).appendChild(button);
    }
  }

  function scheduleFilterToggleUpdate() {
    if (filterToggleUpdateFrame) return;
    filterToggleUpdateFrame = requestAnimationFrame(updateFilterToggle);
  }

  function resetTemporaryReveal() {
    clearExplanations();
    document.documentElement?.removeAttribute(FILTER_REVEAL_ATTRIBUTE);
    document.getElementById(FILTER_TOGGLE_ID)?.remove();
  }

  let cleanUpFrame = 0;
  const pendingCleanUpRoots = new Set();

  function addPendingCleanUpRoot(root) {
    if (!root || !root.querySelectorAll) return;
    pendingCleanUpRoots.add(root);
  }

  function scheduleCleanUp(root) {
    addPendingCleanUpRoot(root);
    if (!pendingCleanUpRoots.size) return;
    if (cleanUpFrame) return;

    cleanUpFrame = requestAnimationFrame(() => {
      cleanUpFrame = 0;
      const roots = new Set(pendingCleanUpRoots);
      pendingCleanUpRoots.clear();
      roots.forEach((root) => {
        if (root.isConnected === false) return;
        // Classify against the current tree, not a potentially stale tree at
        // enqueue time. Sibling bursts are O(roots * depth), not pairwise.
        for (let parent = root.parentNode; parent; parent = parent.parentNode) {
          if (roots.has(parent)) return;
        }
        cleanUp(root);
      });
    });
  }

  function getAddedNodeCleanUpRoot(node) {
    const element =
      node && node.nodeType === Node.ELEMENT_NODE
        ? node
        : node && node.parentElement;
    if (!element) return null;
    if (isInsideExcludedSurface(element)) return null;

    if (element.closest(FEED_SURFACE_SELECTOR)) {
      return getCardContainer(element) || element;
    }
    if (element.querySelector(FEED_SURFACE_SELECTOR)) return element;
    return null;
  }

  function getMutationCleanUpRoot(mutation) {
    const element =
      mutation.target?.nodeType === Node.ELEMENT_NODE
        ? mutation.target
        : mutation.target?.parentElement;
    if (!element) return null;

    const card = getCardContainer(element);
    if (card?.closest(FEED_SURFACE_SELECTOR)) return card;
    if (element.closest(FEED_SURFACE_SELECTOR)) return element;
    return null;
  }

  function releaseRemovedFeedOwnership(node) {
    if (node?.nodeType !== Node.ELEMENT_NODE) return;
    const selector = `[${HIDDEN_FLAG}="1"], [${PERMANENT_HIDDEN_FLAG}="1"]`;
    const containers = node.matches(selector) ? [node] : [];
    containers.push(...node.querySelectorAll(selector));
    for (const container of containers) {
      // Native renderers can be adopted outside a feed before this batch is
      // delivered. Keep current feed ownership, but never carry it into a
      // queue, engagement panel or detached renderer awaiting reuse.
      if (container.isConnected && container.closest(FEED_SURFACE_SELECTOR) &&
          !isInsideExcludedSurface(container)) continue;
      container.removeAttribute(HIDDEN_FLAG);
      container.removeAttribute(PERMANENT_HIDDEN_FLAG);
      container.removeAttribute(HIDDEN_REASON_ATTRIBUTE);
    }
  }

  function isPreviewPlaybackMutation(element) {
    const surface = element?.closest?.(
      '.ytp-progress-bar-container, .ytp-caption-window-container, .ytp-chrome-controls, .html5-video-container, .ytp-spinner',
    );
    const player = surface?.closest('.html5-video-player');
    return Boolean(player?.closest('ytd-video-preview'));
  }

  function mutationCanAffectFiltering(mutation, targetScopes, profile, visibilitySelector, badgeSelector) {
    const element = mutation.target?.nodeType === Node.ELEMENT_NODE ? mutation.target : mutation.target?.parentElement;
    if (!element) return mutation.type === 'childList';
    // Playback animation/caption changes are not feed metadata. Keep outer
    // renderer changes and genuine thumbnail resume-progress updates visible.
    if (!targetScopes.has(element)) {
      const excluded = element.closest('.ytms-channel-filter-confirmation') || isPreviewPlaybackMutation(element);
      targetScopes.set(element, excluded ? null : {});
    }
    const scope = targetScopes.get(element);
    if (!scope) return false;
    if (mutation.type === 'childList') return true;

    const { membersOnly, mixes } = profile;
    if (visibilitySelector && ['hidden','class','style'].includes(mutation.attributeName)) {
      // All records in this batch see the same final DOM. Keep checking each
      // old class below, since an earlier record may have removed a badge.
      if (scope.affectsVisibility === undefined) {
        scope.affectsVisibility = Boolean((element.closest(visibilitySelector) ||
          (element.firstElementChild && element.querySelector(visibilitySelector))) &&
          element.closest(OUTER_CONTAINER_SELECTORS + ',' + INNER_CONTAINER_SELECTORS));
      }
      if (scope.affectsVisibility) return true;
      // Publication labels share metadata rows with view counters. Ignore
      // cosmetic changes to a counter while still following date wrappers.
      if (channelAge?.hasEnabledRules() && (element.closest(AGE_MUTATION_TRIGGER_SELECTOR) ||
          (element.firstElementChild && element.querySelector(AGE_MUTATION_TRIGGER_SELECTOR))) &&
          element.closest(OUTER_CONTAINER_SELECTORS + ',' + INNER_CONTAINER_SELECTORS) &&
          (element.firstElementChild || !/\bviews?$/i.test(element.textContent.trim()))) return true;
    }
    if (mutation.attributeName === 'style') return false;
    if (mutation.attributeName === 'hidden') {
      return Boolean(membersOnly && element.closest(FEED_SURFACE_SELECTOR) &&
        (element.closest(MEMBERS_ONLY_SELECTOR) || element.querySelector(MEMBERS_ONLY_SELECTOR)));
    }
    if (['class', 'title', 'aria-label'].includes(mutation.attributeName)) {
      scope.inBadge ??= Boolean(badgeSelector && element.closest(badgeSelector));
      if (scope.inBadge) return true;
      // A recycled renderer may lose its badge class before delivery.
      return mutation.attributeName === 'class' && (
        channelAge?.hasEnabledRules() && /(?:^|\s)(?:ytBadgeShapeBadgeText|yt-badge-shape__text|yt-content-metadata-view-model__metadata-text|ytContentMetadataViewModelMetadataText)(?:\s|$)/.test(mutation.oldValue || '') ||
        membersOnly && /(?:^|\s)(?:badge-style-type-members-only|ytBadgeShapeText|ytBadgeShapeBadgeText|yt-badge-shape__text|ytContentMetadataViewModelMetadataRow|ytContentMetadataViewModelMetadataRowMetadataRowWrap|yt-content-metadata-view-model__metadata-row)(?:\s|$)/.test(mutation.oldValue || '') ||
        mixes && /(?:^|\s)(?:ytThumbnailOverlayBadgeViewModelHost|badge-shape-wiz)(?:\s|$)/.test(mutation.oldValue || '')
      );
    }

    if (
      mutation.type === 'attributes' &&
      (mutation.attributeName?.startsWith('data-ytppl-') ||
        (channelAge?.hasEnabledRules() && ['href', 'datetime', 'overlay-style'].includes(mutation.attributeName)))
    ) {
      return true;
    }

    return Boolean(element.closest(FILTER_MUTATION_TRIGGER_SELECTOR) ||
      (channelAge?.hasEnabledRules() && element.closest(AGE_MUTATION_TRIGGER_SELECTOR)));
  }

  GM_addStyle(buildCss());
  cleanUp(document);

  const observer = new MutationObserver((mutations) => {
    const targetScopes = new Map();
    const profile = getFilterProfile();
    const visibilitySelector = [profile.membersOnly && MEMBERS_ONLY_SELECTOR, profile.mixes && MIX_BADGE_SELECTOR, profile.podcasts && PODCAST_LINK_SELECTOR,
      channelAge?.hasEnabledRules() && MEMBERS_ONLY_CREATOR_LINK_SELECTOR].filter(Boolean).join(',');
    const badgeSelector = [profile.membersOnly && MEMBERS_ONLY_SELECTOR, profile.mixes && MIX_BADGE_SELECTOR].filter(Boolean).join(',');
    let toggleDirty = false;
    for (const mutation of mutations) {
      if (mutation.attributeName === 'hidden' && mutation.target.matches?.('ytd-browse, ytd-search, ytd-rich-grid-renderer, ytd-section-list-renderer, ytd-two-column-search-results-renderer,' + OUTER_CONTAINER_SELECTORS + ',' + INNER_CONTAINER_SELECTORS)) toggleDirty = true;
      if (explanationBars.size && mutation.removedNodes.length) {
        const bar = explanationBars.get(mutation.target);
        if (bar && bar.host.parentElement !== mutation.target) toggleDirty = true;
      }
      if (typeof suite !== 'undefined' && suite.isUnrelatedFeedDecorationMutation?.(mutation)) continue;
      if (mutation.type === 'attributes' && mutation.attributeName?.startsWith('data-ytms-discovery-')) {
        toggleDirty = true;
        continue; // Summary only: do not feed an owned filter result back into card filtering.
      }
      if (CONFIG.hideStaticUi && CONFIG.hideHistoryAuxActions !== false && location.pathname === '/feed/history') {
        const target = mutation.target.nodeType === Node.ELEMENT_NODE ? mutation.target : mutation.target.parentElement;
        const inHistorySecondary = Boolean(target?.closest?.('ytd-two-column-browse-results-renderer #secondary'));
        if (target?.closest?.('ytd-browse-feed-actions-renderer') ||
            [...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
              (node.matches('ytd-browse-feed-actions-renderer') ||
               ((inHistorySecondary || node.matches('ytd-browse, ytd-two-column-browse-results-renderer, #secondary')) &&
                node.querySelector('ytd-browse-feed-actions-renderer'))))) {
          scheduleHistoryActions();
        }
      }
      if (!mutationCanAffectFiltering(mutation, targetScopes, profile, visibilitySelector, badgeSelector)) continue;

      if (mutation.type !== 'childList') {
        const cleanUpRoot = getMutationCleanUpRoot(mutation);
        if (cleanUpRoot) scheduleCleanUp(cleanUpRoot);
        if (mutation.type === 'attributes' && mutation.attributeName?.startsWith('data-ytppl-')) toggleDirty = true;
        continue;
      }

      const mutationRoot = getMutationCleanUpRoot(mutation);
      // A badge change affects its enclosing card. A structural insertion
      // into a grid affects the added subtree, not its existing siblings.
      const inCard = mutationRoot && getCardContainer(mutationRoot);
      if (inCard) scheduleCleanUp(mutationRoot);
      // Card-local metadata is reclassified above. A child carrying its own
      // filter marker can change the summary independently of the parent.
      if (mutationRoot && !toggleDirty) toggleDirty = [...mutation.addedNodes, ...mutation.removedNodes].some(node =>
        node.nodeType === Node.ELEMENT_NODE && (!inCard || node.matches(FILTERED_CARD_SELECTOR) ||
          (node.firstElementChild && node.querySelector(FILTERED_CARD_SELECTOR))));
      for (const node of mutation.removedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        // Detached feed roots lose their contextual ancestor selectors. Match
        // their native root identity, reusing this check for summary refresh.
        const feedRoots = 'ytd-rich-grid-renderer,ytd-two-column-search-results-renderer,ytd-search,ytd-section-list-renderer';
        const removedFeed = node.matches(feedRoots) || node.querySelector(feedRoots) ||
          (mutation.target.closest?.('ytd-two-column-search-results-renderer') &&
            (node.id === 'contents' || node.querySelector('[id="contents"]')));
        if (mutationRoot || removedFeed) releaseRemovedFeedOwnership(node);
        if (removedFeed) toggleDirty = true;
      }
      if (!mutation.addedNodes || !mutation.addedNodes.length) continue;

      mutation.addedNodes.forEach((node) => {
        const cleanUpRoot = getAddedNodeCleanUpRoot(node);
        if (cleanUpRoot) {
          scheduleCleanUp(cleanUpRoot);
          if (!mutationRoot && node.nodeType === Node.ELEMENT_NODE) toggleDirty = true;
        }
      });
    }
    // Text-only churn cannot change card membership. Owned hide/reason changes
    // invalidate in cleanUp; structural and external-marker changes do so here.
    if (toggleDirty) scheduleFilterToggleUpdate();
  });

  const OBSERVER_OPTIONS = {
    attributeFilter: [
      'href',
      'style',
      'class',
      'aria-label',
      'hidden',
      'title',
      'datetime',
      'overlay-style',
      'data-ytppl-live-hidden',
      'data-ytppl-upcoming-hidden',
      'data-ytppl-pay-to-watch-hidden',
      'data-ytppl-watched-hidden',
      'data-ytms-discovery-hidden',
      'data-ytms-discovery-reason',
    ],
    attributes: true,
    attributeOldValue: true,
    characterData: true,
    childList: true,
    subtree: true,
  };
  let observerActive = false;

  function stopMutationObservation() {
    if (!observerActive) return;
    observer.disconnect();
    observerActive = false;
  }

  function syncMutationObservation() {
    if (!isRuntimeFeedRoute()) {
      stopMutationObservation();
      return false;
    }
    if (!observerActive) {
      observer.observe(document.documentElement, OBSERVER_OPTIONS);
      observerActive = true;
    }
    return true;
  }

  function resetScheduledWork() {
    if (filterToggleUpdateFrame) cancelAnimationFrame(filterToggleUpdateFrame);
    if (cleanUpFrame) cancelAnimationFrame(cleanUpFrame);
    if (historyActionsFrame) cancelAnimationFrame(historyActionsFrame);
    filterToggleUpdateFrame = 0;
    cleanUpFrame = 0;
    historyActionsFrame = 0;
    pendingCleanUpRoots.clear();
  }

  const routeKey = () => location.pathname + (location.search || '');
  let currentRoute = routeKey();
  function reconcileRoute(event) {
    syncFeedScope();
    reconcileConfirmations(document);
    const nextRoute = routeKey();
    if (currentRoute !== nextRoute || event?.type === 'pageshow') {
      releaseRemovedFeedOwnership(document.documentElement);
    }
    const fullRefresh = event?.type !== 'yt-page-data-updated' || !observerActive || currentRoute !== nextRoute;
    if (event?.type === 'yt-navigate-finish' || currentRoute !== nextRoute) resetTemporaryReveal();
    currentRoute = nextRoute;
    if (syncMutationObservation() && fullRefresh) scheduleCleanUp(document);
    reconcileHistoryActions();
  }

  syncMutationObservation();
  reconcileHistoryActions();

  window.addEventListener('yt-navigate-start', () => {
    clearConfirmations();
    resetTemporaryReveal();
    stopMutationObservation();
    resetScheduledWork();
    for (const row of hiddenHistoryActions) {
      if (row.getAttribute(HISTORY_AUX_ATTRIBUTE) === '1') row.removeAttribute(HISTORY_AUX_ATTRIBUTE);
    }
    hiddenHistoryActions.clear();
  }, true);
  window.addEventListener('yt-navigate-finish', reconcileRoute, true);
  window.addEventListener('yt-page-data-updated', reconcileRoute, true);
  window.addEventListener('yt-master-channel-age-changed', () => {
    channelAge?.read();
    if (isRuntimeFeedRoute()) scheduleCleanUp(document);
  });
  window.addEventListener('pagehide', () => {
    clearExplanations();
    clearConfirmations();
    stopMutationObservation();
    resetScheduledWork();
    for (const row of hiddenHistoryActions) {
      if (row.getAttribute(HISTORY_AUX_ATTRIBUTE) === '1') row.removeAttribute(HISTORY_AUX_ATTRIBUTE);
    }
    hiddenHistoryActions.clear();
  }, true);
  window.addEventListener('pageshow', reconcileRoute, true);
})();
