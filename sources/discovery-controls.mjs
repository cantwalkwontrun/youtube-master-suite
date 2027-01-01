// Language: en-GB. Optional native-page presentation and discovery controls.
// All markers, styles and links are owned; native content and extension data stay intact.
import { badgeVisible, classifyCatalogueFilm } from './catalogue-film.mjs';
export function installDiscoveryControls({ document, window, watchStyle, preferences = {}, sidebarLinks, classifyFilm = classifyCatalogueFilm, isUnrelatedFeedDecorationMutation = () => false, MutationObserver = window.MutationObserver, reportError = () => {} }) {
  const p = preferences, root = document.documentElement;
  const compactGuide = p.hideSidebarSections && typeof sidebarLinks === 'function';
  const keys = ['hideSidebarSections','homeRedirect','logoToSubscriptions','homeList','subscriptionsList','hideSubscriptionsHeaders','fullFeedTitles','squareCorners','disableThemedHover','disableVideoPreviews','hideSearchPrompts','hidePaidSearchEpisodes','hideSearchAI','hideAIChapters','hideCommentGifs','hideAllComments','hideFeedPlaylists','hideFeedVods','hideFeedCollaborations','hideFeedLowViews','hideFeedDubbed','hideFeedAiContent','hideFeedFeatured','hideHomeFeaturedBanners','hideHomePosts','hideThumbnailBadges','hidePremiumUpsells','hideOpenApp','hideViewsIcon','viewsSeparateLine','listChannelHeaders','hideSidebarSubscriptions','hideExplore','hideSubscriptionsChannels','restoreSubscriptionsLink','channelDefaultVideos','pauseChannelTrailers','hideChannelBanner','fullWidthChannel','shortsHideMetadata','shortsHideActions','shortsHideRelated','shortsHideMusic','shortsHideRemix'];
  if (!root || (!['free','paid','none'].includes(p.filmVisibility) && !keys.some(key => p[key] === true) && !['dark','light'].includes(p.interfaceTheme) && !/^[2-6]$/.test(p.feedColumns || '') && !/^[3-6]$/.test(p.shortsColumns || '') && !['small','medium','large'].includes(p.searchThumbnailSize))) return () => {};
  const attr = 'data-ytms-discovery-hidden', uiAttr = 'data-ytms-discovery-ui-hidden', reasonAttr = 'data-ytms-discovery-reason';
  const owned = new Set(), filteredCards = new Set(), pendingCards = new Set(), badgeNodes = new Set(), viewNodes = new Set(), headings = new Set(), restoredNavigation = new Set(), cardHeadings = new WeakMap(), cardDecorations = new WeakMap(), decorationOwners = new WeakMap(), rootOwned = new Map(), logoRecords = new Map(), attemptedRoutes = new Set();
  const trailerStates = new WeakMap();
  let removalsPending = false;
  let filmResults = new WeakMap();
  const outerCardSelector = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-grid-video-renderer,ytd-playlist-renderer,ytd-movie-renderer';
  const cardSelector = outerCardSelector+',yt-lockup-view-model';
  // Modern rich items contain a lockup renderer for the same video. Treat the
  // native outer card as its one owner, including metadata-only recycling.
  const canonicalCard = element => element?.closest?.(outerCardSelector) || element?.closest?.('yt-lockup-view-model') || null;
  const excluded = 'ytd-miniplayer,ytd-miniplayer-ui,ytd-miniplayer-bar-renderer,.html5-video-player,ytd-playlist-panel-video-renderer,yt-playlist-panel-video-renderer,tp-yt-iron-dropdown,ytd-menu-popup-renderer,ytd-playlist-panel-renderer,yt-playlist-panel-renderer,ytd-playlist-video-list-renderer,ytd-popup-container,ytd-engagement-panel-section-list-renderer';
  const feedSurface = 'ytd-browse ytd-rich-grid-renderer,ytd-search ytd-section-list-renderer,ytd-two-column-search-results-renderer';
  let frame = 0, disposed = false, suspended = false, pageSuspended = false, observerActive = false, scanAllCards = true, observedRoute = null;
  const listeners = [];
  const listen = (target, type, handler) => { target.addEventListener(type, handler, true); listeners.push([target,type,handler]); };
  const text = el => el?.textContent?.replace(/\s+/g,' ').trim() || '';
  const route = () => window.location.pathname;
  const channelBase = () => /^\/(?:@[\w.%-]+|channel\/UC[\w-]{22}|c\/[^/]+|user\/[^/]+)\/?$/.test(route());
  const isChannel = () => /^\/(?:@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)(?:\/|$)/.test(route());
  const routeKind = () => ['/', '/feed/recommended'].includes(route()) ? 'home' : route() === '/feed/subscriptions' ? 'subscriptions' : route() === '/results' ? 'search' : route().startsWith('/shorts/') ? 'shorts' : isChannel() ? 'channel' : 'other';
  const decorateChannel = p.hideThumbnailBadges || p.hideViewsIcon || p.viewsSeparateLine;
  const eligibleFeed = () => {
    const kind = routeKind();
    return ['home','subscriptions','search'].includes(kind) || (kind === 'channel' && decorateChannel);
  };
  const setRoot = (name, value) => {
    if (!rootOwned.has(name)) rootOwned.set(name, { previous: root.getAttribute(name), value: null });
    const record = rootOwned.get(name); record.value = value;
    if (value === null) root.removeAttribute(name); else if (root.getAttribute(name) !== value) root.setAttribute(name,value);
  };
  const hide = (el, reason, found) => {
    if (!el || el.closest(excluded)) return;
    found.add(el); owned.add(el);
    if (el.getAttribute(uiAttr) !== '1') el.setAttribute(uiAttr,'1');
    if (el.getAttribute(reasonAttr) !== reason) el.setAttribute(reasonAttr,reason);
  };
  const style = document.createElement('style'); style.id = 'ytms-discovery-controls-style';
  const rules = [];
  const add = (enabled, selector, css = 'display:none!important') => { if (enabled) rules.push(`${selector}{${css}}`); };
  add(true, `:root[data-ytms-discovery-route="home"]:not([data-yt-master-show-filtered="1"]) :where(${feedSurface}) [${attr}="1"]:not(:where(${excluded}) *)`);
  // Temporary card reveal must not override independent sidebar/AI settings.
  add(true, `[${uiAttr}="1"]`);
  const paidSeriesReason = 'Paid TV episodes';
  // Collapse the secondary column only when all its results are paid TV panels.
  const paidPanel = `[${uiAttr}="1"][${reasonAttr}="${paidSeriesReason}"]`;
  add(p.hidePaidSearchEpisodes, `ytd-search ytd-secondary-search-container-renderer#secondary:has(> #contents > ${paidPanel}):not(:has(> #contents > :not(${paidPanel})))`);
  add(p.hideAllComments, ':is(ytd-watch-flexy,ytd-watch-grid) :is(ytd-comments,[data-iow-stale-notice="1"])');
  // Native comment GIFs can be proxied or served as WebP, without a GIF URL.
  // Hide the attachment host so its reserved space disappears as well. CSS
  // covers lazy-loaded replies without observing or scanning every comment.
  add(p.hideCommentGifs, ':is(ytd-comment-view-model,yt-comment-view-model,ytd-comment-renderer) :is(.ytwCommentImageAttachmentViewModelHost,.ytwCommentImageAttachmentViewModelImageContainer,yt-comment-image-view-model)');
  add(p.hideCommentGifs, 'ytd-comments img:is([src*="tenor.com" i],[src*="giphy.com" i],[src$=".gif" i],[src*=".gif?" i],[src*=".gif#" i]):not(:is(#author-thumbnail,yt-avatar-shape,.yt-spec-avatar-shape,#creator-heart,ytd-creator-heart-renderer) *):not(.emoji,.yt-core-attributed-string__image-element)');
  const outsideExcluded = `:not(${excluded.split(',').map(selector => selector+' *').join(',')})`;
  const homeRoute = '[data-ytms-discovery-route="home"] ';
  const homePost = homeRoute+'ytd-browse ';
  // Hide the native banner owner as well as its contents, so no empty hero
  // remains. Scope this to Home and preserve ambiguous sections with videos.
  const statementBanner = ':is(ytd-statement-banner-renderer,yt-statement-banner-view-model,.ytStatementBannerViewModelHost)';
  add(p.hideHomeFeaturedBanners, ['#big-yoodle','#masthead-ad'].map(selector => homeRoute+selector+outsideExcluded).join(','));
  add(p.hideHomeFeaturedBanners, homePost+`ytd-rich-section-renderer:has(> #content > ${statementBanner}):not(:has(ytd-rich-item-renderer,ytd-rich-grid-media,ytd-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model))`+outsideExcluded);
  add(p.hideHomePosts, ['ytd-post-renderer','ytd-backstage-post-thread-renderer'].map(selector => homePost+selector+outsideExcluded).join(','));
  // Removing only the inner post leaves its native rich-item grid slot empty.
  // Keep mixed/ambiguous cards and excluded queues intact; no feed scan is needed.
  add(p.hideHomePosts, homePost+'ytd-rich-grid-renderer ytd-rich-item-renderer:has(ytd-post-renderer,ytd-backstage-post-thread-renderer):not(:has(ytd-rich-grid-media,ytd-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model))'+outsideExcluded);
  add(p.hideSubscriptionsHeaders, '[data-ytms-discovery-route="subscriptions"] ytd-browse :is(ytd-rich-grid-renderer,ytd-rich-grid-renderer > #contents) > #header');
  add(p.hideChannelBanner, '[data-ytms-discovery-route="channel"] ytd-c4-tabbed-header-renderer #channel-header-container #banner,[data-ytms-discovery-route="channel"] yt-page-header-renderer yt-image-banner-view-model,[data-ytms-discovery-route="channel"] ytd-c4-tabbed-header-renderer #banner');
  add(p.fullWidthChannel, '[data-ytms-discovery-route="channel"] ytd-two-column-browse-results-renderer,[data-ytms-discovery-route="channel"] ytd-browse #primary', 'max-width:none!important;width:100%!important');
  add(p.fullFeedTitles, feedSurface.split(',').flatMap(surface => [surface+' #video-title',surface+' .yt-lockup-metadata-view-model__title']).join(','), '-webkit-line-clamp:unset!important;max-height:none!important;white-space:normal!important');
  add(p.squareCorners, 'ytd-browse ytd-thumbnail,ytd-search ytd-thumbnail,ytd-browse .ytThumbnailViewModelHost,ytd-search .ytThumbnailViewModelHost,ytd-browse .yt-thumbnail-view-model', 'border-radius:0!important');
  add(p.disableThemedHover, 'ytd-browse .ytThumbnailHoverOverlayToggleActionsViewModelHost,ytd-search .ytThumbnailHoverOverlayToggleActionsViewModelHost', 'background:transparent!important;backdrop-filter:none!important');
  add(p.disableVideoPreviews, 'ytd-browse ytd-video-preview,ytd-search ytd-video-preview');
  add(p.hideSearchPrompts, 'ytd-search ytd-search-refinement-card-renderer,ytd-search ytd-search-refinement-card-list-renderer,ytd-search ytd-inline-survey-renderer,ytd-search yt-search-refinement-card-view-model');
  add(true, '[data-ytms-discovery-badge-hidden="1"]');
  // Wrap native flex rows or break inline text without overriding display:none.
  add(p.viewsSeparateLine, ':has(> [data-ytms-discovery-view-line="1"])', 'flex-wrap:wrap!important');
  add(p.viewsSeparateLine, '[data-ytms-discovery-view-line="1"]', 'flex-basis:100%!important;width:100%!important');
  add(p.viewsSeparateLine, '[data-ytms-discovery-view-line="1"]::after', 'content:"\\A";white-space:pre');
  add(p.hidePremiumUpsells, 'ytd-mealbar-promo-renderer,yt-premium-spotlight-banner-renderer,ytd-statement-banner-renderer:has(a[href^="/premium"]),ytd-guide-entry-renderer:has(a[href^="/premium"])');
  add(p.hideOpenApp, 'ytm-bottom-sheet-renderer:has(a[href^="vnd.youtube:"]),ytm-open-app-button-renderer,ytd-app-install-promo-renderer');
  add(p.hideSubscriptionsChannels, '[data-ytms-discovery-route="subscriptions"] ytd-channel-list-sub-menu-renderer');
  add(p.hideExplore, 'ytd-guide-entry-renderer:has(a[href="/feed/explore"])');
  add(p.listChannelHeaders, '.ytms-discovery-channel-heading', 'display:block;margin:12px 0 8px;font:500 16px/24px Roboto,Arial,sans-serif');
  add(p.listChannelHeaders, '.ytms-discovery-channel-heading a', 'color:inherit;text-decoration:none');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] ytd-rich-grid-renderer > #contents', 'display:block!important');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] ytd-rich-grid-row', 'display:contents!important');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] ytd-rich-item-renderer', 'width:100%!important;max-width:none!important;margin:0 0 16px!important');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] ytd-rich-grid-media #dismissible', 'display:flex!important;gap:16px!important;align-items:flex-start!important');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] ytd-rich-grid-media #thumbnail', 'flex:0 0 min(36%,320px)!important;width:min(36%,320px)!important');
  add(p.homeList || p.subscriptionsList, '[data-ytms-discovery-list="1"] .ytLockupViewModelHost,[data-ytms-discovery-list="1"] .yt-lockup-view-model', 'flex-direction:row!important;gap:16px!important');
  if (/^[2-6]$/.test(p.feedColumns || '')) {
    add(true, '[data-ytms-discovery-route="home"] ytd-rich-grid-renderer,[data-ytms-discovery-route="subscriptions"] ytd-rich-grid-renderer', `--ytd-rich-grid-items-per-row:${p.feedColumns}!important;--ytd-rich-grid-posts-per-row:${p.feedColumns}!important`);
  }
  if (['small','medium','large'].includes(p.searchThumbnailSize)) {
    const width = {small:240,medium:320,large:400}[p.searchThumbnailSize];
    add(true, 'ytd-search ytd-video-renderer ytd-thumbnail', `width:min(${width}px,40vw)!important;max-width:${width}px!important;min-width:0!important`);
  }
  if (/^[3-6]$/.test(p.shortsColumns || '')) add(true, 'ytd-rich-grid-renderer:has(ytd-rich-grid-slim-media)', `--ytd-rich-grid-slim-items-per-row:${p.shortsColumns}!important`);
  const shorts = '[data-ytms-discovery-route="shorts"] ';
  add(p.shortsHideMetadata, shorts+'ytd-reel-video-renderer:not(:hover):not(:focus-within) ytd-reel-player-header-renderer,'+shorts+'ytd-reel-video-renderer:not(:hover):not(:focus-within) yt-reel-metapanel-view-model', 'opacity:0!important;pointer-events:none!important');
  add(p.shortsHideActions, shorts+'ytd-reel-player-overlay-renderer #actions,'+shorts+'.ytReelPlayerOverlayViewModelActionsContainer');
  add(p.shortsHideRelated, shorts+'yt-reel-multi-format-link-view-model');
  add(p.shortsHideMusic, shorts+'ytd-reel-player-overlay-renderer #sound-metadata,'+shorts+'.ytReelSoundMetadataViewModelHost');
  add(p.shortsHideRemix, shorts+'ytd-reel-player-overlay-renderer #remix-button,'+shorts+'yt-reel-player-overlay-view-model button[aria-label="Remix"]');
  add(p.restoreSubscriptionsLink, 'html ytd-guide-renderer #sections ytd-guide-entry-renderer[data-ytms-subscriptions-restore="1"],html ytd-guide-renderer #sections > ytd-guide-section-renderer[data-ytms-subscriptions-restore="1"],html ytd-mini-guide-renderer ytd-mini-guide-entry-renderer[data-ytms-subscriptions-restore="1"]', 'display:block!important');
  for (const [theme, bg, raised, fg, secondary] of [['dark','#0f0f0f','#272727','#f1f1f1','#aaa'],['light','#fff','#f2f2f2','#0f0f0f','#606060']]) {
    add(true, `[data-ytms-discovery-theme="${theme}"]`, `color-scheme:${theme};--yt-spec-base-background:${bg}!important;--yt-spec-raised-background:${raised}!important;--yt-spec-menu-background:${bg}!important;--yt-spec-text-primary:${fg}!important;--yt-spec-text-secondary:${secondary}!important;--yt-spec-wordmark-text:${fg}!important;--yt-spec-general-background-a:${bg}!important;--yt-spec-general-background-b:${raised}!important`);
    add(true, `[data-ytms-discovery-theme="${theme}"] ytd-app`, `background:${bg}!important;color:${fg}!important`);
  }
  // Only flatten ancestors of selected links. Leave the native anchors, handlers,
  // icons and collapsed state intact. No generated links or simulated clicks.
  const marker = 'data-ytms-guide';
  const guide = 'html ytd-guide-renderer #sections['+marker+'="root"]';
  const row = guide+' ['+marker+']:not(['+marker+'="path"])';
  const primary = ['sidebarHome','sidebarHistory','sidebarPlaylists','sidebarWatchLater','sidebarSubscriptions'];
  const selectedExtras = new Set(p.sidebarExtras?.match(/.{12}/g));
  const marked = new Set(), guideRoots = new Set();
  let guideDirty = true;
  if (compactGuide) {
    add(true,guide,'display:flex!important;flex-direction:column!important');
    add(true,guide+' ['+marker+'="path"]','display:contents!important');
    add(true,guide+' > :not(['+marker+']),'+guide+' ['+marker+'="path"] > :not(['+marker+'])');
    // YouTube paints a curved tree connector on the items container. Target
    // that decoration only. The rows' own pseudo-elements paint selection.
    add(true,guide+' #section-items['+marker+'="path"]::before','content:none!important');
    add(true,guide+' #section-items-wrapper['+marker+'="path"]','visibility:visible!important');
    add(true,row,'display:block!important;margin:0 12px!important;width:auto!important;padding:0!important;opacity:1!important');
    // Native paper items already provide 12px of padding. Add it only for
    // plain anchors, including direct links without a renderer.
    const link = ':is('+row+':is(a),'+row+' a[href])';
    add(true,link,'display:flex!important;align-items:center!important;box-sizing:border-box!important;min-height:var(--paper-item-min-height,40px)!important;padding-inline:12px!important');
    add(true,link+':has(tp-yt-paper-item)','padding-inline:0!important');
    add(true,link+' tp-yt-paper-item','padding-inline:12px!important');
    add(true,row+'[is-header] .guide-icon','display:inline-flex!important');
    add(true,row+'[is-header] tp-yt-paper-item:not(:has(.guide-icon,yt-img-shadow)) .title','margin-inline-start:48px!important');
    add(true,row+'[is-header] .title','font-size:1.4rem!important;line-height:2rem!important;font-weight:400!important');
    add(true,row+' :is(#connector,#line,#expand-button,#collapse-button,#expand-icon,#collapse-icon,#expander-collapser-button,.arrow-icon)');
    add(true,row+' :is(button,[role=button])[aria-expanded]:not(a):not(:has(a[href]))');
    primary.forEach((key,i) => add(true,guide+' ['+marker+'="'+key+'"]','order:'+(i-primary.length)+'!important'));
  }
  function syncGuide() {
    if (!compactGuide || !guideDirty) return;
    guideDirty = false;
    guideRoots.clear();
    const next = new Map();
    for (const sections of document.querySelectorAll('ytd-guide-renderer #sections')) {
      const links = sidebarLinks(sections);
      // Wait for a recognised desktop library, leaving signed-out layouts alone.
      if (!primary.slice(1,4).some(key => links.has(key))) {
        sections.removeAttribute(marker);
        for (const stale of sections.querySelectorAll('['+marker+']')) stale.removeAttribute(marker);
        continue;
      }
      for (const stale of sections.querySelectorAll('[data-ytms-subscriptions-restore]')) stale.removeAttribute('data-ytms-subscriptions-restore');
      guideRoots.add(sections);
      next.set(sections,'root');
      for (const [key,anchor] of links) {
        if (!(primary.includes(key) ? p[key] : selectedExtras.has(key))) continue;
        const entry = anchor.closest('ytd-guide-entry-renderer');
        const node = entry && !entry.querySelector('ytd-guide-entry-renderer') && entry.querySelectorAll('a[href]').length === 1 ? entry : anchor;
        next.set(node,primary.includes(key) ? key : 'extra');
        for (let parent=node.parentElement; parent && parent!==sections; parent=parent.parentElement) next.set(parent,'path');
      }
      for (const stale of sections.querySelectorAll('['+marker+']')) if (!next.has(stale)) stale.removeAttribute(marker);
    }
    for (const node of marked) if (!next.has(node)) node.removeAttribute(marker);
    marked.clear();
    for (const [node,value] of next) {
      if (node.getAttribute(marker)!==value) node.setAttribute(marker,value);
      marked.add(node);
    }
  }
  style.textContent = rules.join('\n'); (document.head || root).append(style);
  const unwatchStyle = watchStyle?.(style, style.textContent);

  let viewLocale = null, viewSeparators = null;
  function parseViews(value) {
    if (/^No views$/i.test(value)) return 0;
    const match = value.normalize('NFKC').match(/^([\d\s.,]+)\s*([KMB])?\s+(?:views?|vues?|Aufrufe|visualizaciones|visualizzazioni|visualizaç(?:ão|ões))$/i);
    if (!match) return null;
    let language = document.documentElement.lang || window.navigator.language || 'en';
    try {
      if (language !== viewLocale) {
        viewLocale = language; viewSeparators = null;
        const parts = new window.Intl.NumberFormat(language).formatToParts(12345.6);
        viewSeparators = { group: parts.find(x=>x.type === 'group')?.value.normalize('NFKC') || ',',
          decimal: parts.find(x=>x.type === 'decimal')?.value || '.' };
      }
      if (!viewSeparators) return null;
      const { group, decimal } = viewSeparators;
      const fields = match[1].trim().split(decimal);
      if (fields.length > 2 || (fields.length === 2 && !/^\d+$/.test(fields[1]))) return null;
      const groups = fields[0].split(group);
      if (!/^\d+$/.test(groups[0]) || (groups.length > 1 &&
          (groups[0].length > 3 || groups.slice(1).some(part => !/^\d{3}$/.test(part))))) return null;
      fields[0] = groups.join('');
      const number = fields.join('.');
      const result = Number(number) * ({K:1000,M:1000000,B:1000000000}[match[2]?.toUpperCase()] || 1);
      return Number.isFinite(result) && result >= 0 && (match[2] || Number.isInteger(result)) ? result : null;
    } catch { return null; }
  }
  function badgeText(node) {
    const card = canonicalCard(node);
    if (!node.firstElementChild) return badgeVisible(node, card) ? text(node) : '';
    const walker = document.createTreeWalker(node, 4);
    let value = '';
    for (let part = walker.nextNode(); part; part = walker.nextNode()) {
      if (badgeVisible(part.parentElement, card)) value += part.data;
    }
    return value.replace(/\s+/g, ' ').trim();
  }
  const metadataSelector = '#metadata-line span,.yt-content-metadata-view-model__metadata-text,.ytContentMetadataViewModelMetadataText';
  const badgeSelector = 'ytd-badge-supported-renderer,yt-badge-view-model,.ytBadgeShapeText,.ytBadgeShapeBadgeText,.yt-badge-shape__text';
  function nativeField(node, card) {
    return canonicalCard(node) === card && !node.closest('a[href],#channel-name,ytd-channel-name,.yt-lockup-metadata-view-model__title,.ytms-discovery-channel-heading') &&
      !node.querySelector('a[href],#channel-name,ytd-channel-name');
  }
  function filterReason(card) {
    if (card.closest(excluded) || !card.closest(feedSurface)) return '';
    const reasons = [];
    if (p.hideFeedAiContent || p.hideFeedFeatured) {
      let ai = false, featured = false;
      const badges = card.querySelectorAll(badgeSelector);
      for (const badge of badges) {
        if (!nativeField(badge, card)) continue;
        const label = badgeText(badge);
        if (p.hideFeedFeatured && /^YouTube featured$/i.test(label)) featured = true;
        if (p.hideFeedAiContent && /^(?:AI|Made with AI|AI-generated|Altered or synthetic content)$/i.test(label)) ai = true;
        if ((!p.hideFeedFeatured || featured) && (!p.hideFeedAiContent || ai)) break;
      }
      if (ai) reasons.push('AI-labelled video');
      if (featured) reasons.push('YouTube featured');
    }
    const badges = p.hideFeedDubbed ? [...card.querySelectorAll(badgeSelector + ',ytd-badge-supported-renderer .badge,ytd-badge-supported-renderer .badge-label,.ytThumbnailOverlayBadgeViewModelHost')].filter(node => nativeField(node, card)).map(badgeText) : [];
    // One value per native field. A nested span can repeat the outer text,
    // or carry a stale hidden label while the renderer is being reused.
    const metadata = p.hideFeedVods || p.hideFeedLowViews ? [...card.querySelectorAll(metadataSelector)]
      .filter(node => nativeField(node, card) && !node.parentElement.closest(metadataSelector)).map(badgeText) : [];
    const nativeLinks = p.hideFeedPlaylists ? [...card.querySelectorAll('a#thumbnail,a#video-title,a.yt-lockup-view-model__content-image,a.yt-lockup-metadata-view-model__title')] : [];
    if (p.hideFeedPlaylists && (card.matches('ytd-playlist-renderer') || nativeLinks.some(a => { try { const u = new window.URL(a.href); return u.origin === window.location.origin && u.pathname === '/playlist' && u.searchParams.has('list'); } catch { return false; } }))) reasons.push('Playlist');
    if (p.hideFeedVods && metadata.some(x => /^Streamed\s.+\sago$/i.test(x))) reasons.push('Stream archive');
    if (p.hideFeedDubbed && badges.some(x => /^auto[- ]dubbed$/i.test(x))) reasons.push('Auto-dubbed');
    if (['free','paid','none'].includes(p.filmVisibility)) {
      if (!filmResults.has(card)) filmResults.set(card,classifyFilm(card));
      const film = filmResults.get(card);
      if (film && (p.filmVisibility === 'none' || film !== 'unknown' && film !== p.filmVisibility)) reasons.push('Film or television');
    }
    if (p.hideFeedCollaborations && (card.hasAttribute('is-collaboration') || [...card.querySelectorAll('.ytContentMetadataViewModelAvatarStack yt-avatar-stack-view-model')].some(stack => stack.querySelectorAll('img').length >= 2))) reasons.push('Collaboration');
    if (p.hideFeedLowViews) {
      const values = metadata.map(parseViews).filter(x => x !== null);
      const minimum = Number(p.lowViewThreshold);
      if (values.length === 1 && [100,1000,10000].includes(minimum) && values[0] < minimum) reasons.push('Low view count');
    }
    return reasons.join(', ');
  }
  const badgeAttribute = 'data-ytms-discovery-badge-hidden', viewAttribute = 'data-ytms-discovery-view-line';
  function releaseDecoration(node, attribute, card) {
    const owners = decorationOwners.get(node);
    if (owners?.get(attribute) !== card) return;
    if (node.getAttribute(attribute) === '1') node.removeAttribute(attribute);
    owners.delete(attribute);
    if (!owners.size) decorationOwners.delete(node);
    (attribute === badgeAttribute ? badgeNodes : viewNodes).delete(node);
  }
  function clearDecorations(card) {
    for (const [node, attributes] of cardDecorations.get(card) || []) {
      for (const attribute of attributes) releaseDecoration(node, attribute, card);
    }
    cardDecorations.delete(card);
  }
  function syncDecorations(card, desired) {
    for (const [node, attributes] of cardDecorations.get(card) || []) {
      for (const attribute of attributes) if (!desired.get(node)?.has(attribute)) releaseDecoration(node, attribute, card);
    }
    for (const [node, attributes] of desired) {
      let owners = decorationOwners.get(node);
      if (!owners) { owners = new Map(); decorationOwners.set(node, owners); }
      for (const attribute of attributes) {
        owners.set(attribute, card);
        if (node.getAttribute(attribute) !== '1') node.setAttribute(attribute, '1');
        (attribute === badgeAttribute ? badgeNodes : viewNodes).add(node);
      }
    }
    if (desired.size) cardDecorations.set(card, desired); else cardDecorations.delete(card);
  }
  const listRoute = () => routeKind() === 'home' && p.homeList || routeKind() === 'subscriptions' && p.subscriptionsList;
  function decorateCard(card) {
    if (!p.listChannelHeaders && !p.hideThumbnailBadges && !p.hideViewsIcon && !p.viewsSeparateLine) return;
    const valid = eligibleFeed() && !card.closest(excluded) && card.closest(feedSurface);
    const list = listRoute();
    let heading = cardHeadings.get(card);
    if (p.listChannelHeaders) for (const copy of card.querySelectorAll('.ytms-discovery-channel-heading')) {
      if (copy !== heading && canonicalCard(copy) === card && !headings.has(copy)) copy.remove();
    }
    if (valid && list && p.listChannelHeaders) {
      const source = [...card.querySelectorAll('a[href]')].find(anchor => {
        if (anchor.closest('.ytms-discovery-channel-heading') || canonicalCard(anchor) !== card || !badgeVisible(anchor, card)) return false;
        try { const url = new window.URL(anchor.href); return url.origin === window.location.origin && /^\/(?:@[^/]+|channel\/UC[\w-]{22})\/?$/.test(url.pathname) && text(anchor); } catch { return false; }
      });
      if (source) {
        if (!heading) { heading = document.createElement('div'); heading.className = 'ytms-discovery-channel-heading'; const link = document.createElement('a'); heading.append(link); cardHeadings.set(card,heading); headings.add(heading); }
        const link = heading.firstElementChild;
        headings.add(heading);
        if (link.href !== source.href) link.href = source.href;
        if (link.textContent !== text(source)) link.textContent = text(source);
        if (heading.parentElement !== card) card.prepend(heading);
      } else if (heading) { heading.remove(); headings.delete(heading); cardHeadings.delete(card); }
    } else if (heading) { heading.remove(); headings.delete(heading); cardHeadings.delete(card); }
    if (!valid) { clearDecorations(card); return; }
    const nodes = new Map();
    const want = (node, attribute) => {
      if (!nodes.has(node)) nodes.set(node, new Set());
      nodes.get(node).add(attribute);
    };
    if (p.hideThumbnailBadges) for (const badge of card.querySelectorAll('.ytThumbnailOverlayBadgeViewModelHost,ytd-badge-supported-renderer .badge,.ytBadgeShapeBadgeText,.yt-badge-shape__text')) {
      if (/^(?:New|4K|8K|HD|HDR|CC|360°|VR180)$/i.test(text(badge))) { want(badge, badgeAttribute); }
    }
    if (p.hideViewsIcon || p.viewsSeparateLine) for (const meta of card.querySelectorAll('#metadata-line > span,.yt-content-metadata-view-model__metadata-text,.ytContentMetadataViewModelMetadataText')) {
      if (!nativeField(meta, card) || parseViews(text(meta)) === null) continue;
      if (p.viewsSeparateLine) { want(meta, viewAttribute); }
      if (p.hideViewsIcon) for (const icon of meta.querySelectorAll('svg,yt-icon,.ytIconHost')) { want(icon, badgeAttribute); }
    }
    syncDecorations(card, nodes);
  }
  function clearNestedCardOwnership(card) {
    for (const nested of card.querySelectorAll(cardSelector)) {
      if (canonicalCard(nested) !== card) continue;
      nested.removeAttribute(attr); nested.removeAttribute(reasonAttr); filteredCards.delete(nested);
      clearDecorations(nested);
      const heading = cardHeadings.get(nested);
      if (heading) { heading.remove(); headings.delete(heading); cardHeadings.delete(nested); }
    }
  }
  function restoreLogos() {
    for (const [anchor, previous] of logoRecords) {
      if (anchor.getAttribute('href') === '/feed/subscriptions') previous === null ? anchor.removeAttribute('href') : anchor.setAttribute('href',previous);
    }
    logoRecords.clear();
  }
  function syncLogos() {
    if (!p.logoToSubscriptions) return;
    for (const [anchor,previous] of logoRecords) if (!anchor.isConnected) {
      if (anchor.getAttribute('href') === '/feed/subscriptions') previous === null ? anchor.removeAttribute('href') : anchor.setAttribute('href',previous);
      logoRecords.delete(anchor);
    }
    for (const anchor of document.querySelectorAll('ytd-masthead a#logo,ytd-masthead #logo a[href]')) {
      if (!logoRecords.has(anchor)) logoRecords.set(anchor,anchor.getAttribute('href'));
      if (anchor.getAttribute('href') !== '/feed/subscriptions') anchor.setAttribute('href','/feed/subscriptions');
    }
  }
  function navigationAnchor(kind) {
    let anchor;
    if (kind === 'subscriptions') anchor = [...document.querySelectorAll('ytd-guide-renderer a[href],ytd-mini-guide-renderer a[href]')].find(a => !a.closest('[inert]') && a.getAttribute('href') === '/feed/subscriptions');
    else anchor = [...document.querySelectorAll('ytd-browse yt-tab-shape a[href],ytd-browse tp-yt-paper-tab a[href]')].find(a => { if (a.closest('[inert],[hidden],[aria-disabled="true"]')) return false; try { const u = new window.URL(a.href); return u.origin === window.location.origin && u.pathname.replace(/\/$/,'') === route().replace(/\/$/,'')+'/videos'; } catch { return false; } });
    return anchor && !anchor.closest('[inert]') ? anchor : null;
  }
  function nativeNavigate(kind) {
    const key = kind+':'+route();
    if (attemptedRoutes.has(key)) return;
    const anchor = navigationAnchor(kind);
    if (anchor) { attemptedRoutes.add(key); anchor.click(); }
  }
  function hasActivePlayback() {
    // Automatic page preferences must not navigate away from an ongoing main
    // video or queue. A hidden native player can still be playing audio.
    return [...document.querySelectorAll('#movie_player video')].some(video =>
      !video.closest('ytd-video-preview,ytd-reel-video-renderer,ytd-channel-video-player-renderer') &&
      !video.paused && !video.ended,
    );
  }
  function syncSubscriptionsLink() {
    const found = new Set();
    if (p.restoreSubscriptionsLink) for (const anchor of document.querySelectorAll('ytd-guide-renderer a[href="/feed/subscriptions"],ytd-mini-guide-renderer a[href="/feed/subscriptions"]')) {
      if (compactGuide && anchor.closest(guide)) continue;
      for (const node of [anchor.closest('ytd-guide-entry-renderer,ytd-mini-guide-entry-renderer'),anchor.closest('ytd-guide-section-renderer')]) if (node) { found.add(node); restoredNavigation.add(node); if (node.getAttribute('data-ytms-subscriptions-restore') !== '1') node.setAttribute('data-ytms-subscriptions-restore','1'); }
    }
    for (const node of restoredNavigation) if (!found.has(node)) { if (node.getAttribute('data-ytms-subscriptions-restore') === '1') node.removeAttribute('data-ytms-subscriptions-restore'); restoredNavigation.delete(node); }
  }
  function trailerState(video) {
    const source = video.currentSrc || video.src || '', path = route();
    let state = trailerStates.get(video);
    if (!state || state.source !== source || state.path !== path) {
      state = { source, path, manual: false, paused: false }; trailerStates.set(video,state);
    }
    return state;
  }
  function pauseTrailer(video) {
    if (disposed || suspended || !p.pauseChannelTrailers || !isChannel() || !video?.matches?.('video') || !video.closest('ytd-channel-video-player-renderer')) return;
    const state = trailerState(video);
    if (!state.manual && !state.paused && !video.paused && !video.ended) { state.paused = true; video.pause(); }
  }
  function reconcileCards(kind) {
    const candidates = !filters ? [] : !eligibleFeed() ? [...filteredCards,...badgeNodes,...viewNodes,...headings] : scanAllCards ? document.querySelectorAll(cardSelector) : pendingCards;
    const cards = new Set([...candidates].map(canonicalCard).filter(Boolean));
    for (const card of cards) {
      clearNestedCardOwnership(card);
      // Cloning a card copies attributes but not ownership. Restore the native
      // badge before measuring its visibility or classifying updated text.
      for (const node of card.querySelectorAll('[' + badgeAttribute + '="1"],[' + viewAttribute + '="1"]')) {
        for (const attribute of [badgeAttribute, viewAttribute]) {
          if (node.getAttribute(attribute) === '1' && !decorationOwners.get(node)?.has(attribute)) node.removeAttribute(attribute);
        }
      }
      decorateCard(card);
      const reason = kind === 'home' ? filterReason(card) : '';
      if (reason) { filteredCards.add(card); if (card.getAttribute(attr) !== '1') card.setAttribute(attr,'1'); if (card.getAttribute(reasonAttr) !== reason) card.setAttribute(reasonAttr,reason); }
      else { card.removeAttribute(attr); card.removeAttribute(reasonAttr); filteredCards.delete(card); }
    }
    if (scanAllCards || removalsPending) {
      removalsPending = false;
      for (const card of filteredCards) if (!card.isConnected || card.closest(excluded) || !card.closest(feedSurface)) { card.removeAttribute(attr); card.removeAttribute(reasonAttr); filteredCards.delete(card); }
      for (const node of badgeNodes) if (!node.isConnected) { node.removeAttribute('data-ytms-discovery-badge-hidden'); badgeNodes.delete(node); }
      for (const node of viewNodes) if (!node.isConnected) { node.removeAttribute('data-ytms-discovery-view-line'); viewNodes.delete(node); }
      for (const node of headings) if (!node.isConnected) { node.remove(); headings.delete(node); }
    }
    scanAllCards = false; pendingCards.clear();
  }
  const seriesPanels = 'ytd-search ytd-universal-watch-card-renderer,ytd-search ytd-show-renderer';
  function isPaidSeries(panel) {
    // Search also uses watch cards for films and music. Require both a TV
    // catalogue signal and an actual offer, never a match in a video title.
    const actions = panel.querySelectorAll('button,[role="button"],ytd-button-renderer a,yt-button-view-model a,yt-button-shape a');
    let episodic = false, paid = false;
    for (const action of actions) {
      const label = text(action) || action.getAttribute('aria-label')?.trim() || '';
      if (!/^(?:watch|free|season|buy|rent|purchase|pay)\b/i.test(label) || !badgeVisible(action, panel)) continue;
      if (/^(?:watch (?:for )?free|free with ads)$/i.test(label)) return false;
      if (/^season\s+\d+$/i.test(label)) episodic = true;
      if (/^(?:watch with membership|buy(?: or rent)?|rent|purchase|pay to watch)(?:\s+(?:season|episode|from|for|[£$€]).*)?$/i.test(label)) paid = true;
    }
    if (!paid) return false;
    if (episodic || panel.matches('ytd-show-renderer') ||
        panel.querySelector('ytd-watch-card-rich-header-renderer a[href^="/show/"]')) return true;
    const metadata = panel.querySelectorAll('#watch-card-subtitle,ytd-watch-card-compact-video-renderer,#subtitle,#metadata,.yt-content-metadata-view-model__metadata-row');
    return [...metadata].some(node => badgeVisible(node, panel) &&
      /(?:\d+\s+(?:seasons?|episodes?)\b|\b(?:season|episode)\s+\d+)/i.test(text(node)));
  }
  function reconcilePageControls(kind) {
    const found = new Set();
    if (p.hidePaidSearchEpisodes && kind === 'search') {
      for (const panel of document.querySelectorAll(seriesPanels)) {
        if (isPaidSeries(panel)) hide(panel, paidSeriesReason, found);
      }
    }
    if (p.hideSearchAI && kind === 'search') for (const el of document.querySelectorAll('ytd-search yt-ai-search-input-view-model,ytd-search yt-ai-search-result-section-renderer,ytd-search yt-ai-search-ghost-card-view-model')) hide(el,'AI search',found);
    if (p.hideSearchAI && kind === 'search') for (const shelf of document.querySelectorAll('ytd-search ytd-shelf-renderer')) if (/^(?:AI-powered overview|AI overview|AI-generated summary)$/i.test(text(shelf.querySelector('#title')))) hide(shelf,'AI search',found);
    if (p.hideAIChapters) for (const panel of document.querySelectorAll('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-macro-markers-description-chapters"]')) {
      if ([...panel.querySelectorAll('#header,.ytd-macro-markers-list-renderer')].some(el => /^(?:AI-generated chapters|Chapters generated with AI)$/i.test(text(el)))) { found.add(panel); owned.add(panel); if (panel.getAttribute(uiAttr) !== '1') panel.setAttribute(uiAttr,'1'); }
    }
    syncGuide();
    if (p.hideSidebarSubscriptions) for (const section of document.querySelectorAll('ytd-guide-section-renderer')) {
      if (compactGuide && section.closest(guide)) continue;
      if (!/^Subscriptions$/i.test(text(section.querySelector('#guide-section-title')))) continue;
      const link = 'a[href="/feed/subscriptions"]';
      if (!section.querySelector(link)) hide(section,'Subscribed channels',found);
      else {
        // A shared section must stay visible for its navigation row. Walk
        // only the sibling branches outside the link's native entry.
        const hideList = parent => {
          for (const child of parent.children) {
            if (child.matches(link)) continue;
            if (!child.querySelector(link)) hide(child,'Subscribed channels',found);
            else if (!child.matches('ytd-guide-entry-renderer')) hideList(child);
          }
        };
        hideList(section);
      }
    }
    for (const el of owned) if (!found.has(el)) { el.removeAttribute(uiAttr); el.removeAttribute(reasonAttr); owned.delete(el); }
  }
  function reconcile() {
    frame = 0; if (disposed || suspended) return;
    try {
      const kind = routeKind();
      if (observedRoute !== route()) { observedRoute = route(); attemptedRoutes.clear(); }
      setRoot('data-ytms-discovery-route',kind);
      setRoot('data-ytms-discovery-list', (kind === 'home' && p.homeList || kind === 'subscriptions' && p.subscriptionsList) ? '1' : null);
      const explicitTheme = ['dark','light'].includes(p.interfaceTheme);
      const darkReader = explicitTheme && (document.querySelector('style.darkreader,link.darkreader') || root.hasAttribute('data-darkreader-mode'));
      setRoot('data-ytms-discovery-theme', !darkReader && explicitTheme ? p.interfaceTheme : null);
      reconcileCards(kind);
      reconcilePageControls(kind);
      syncLogos(); syncSubscriptionsLink();
      if (p.homeRedirect && kind === 'home' && document.querySelector('ytd-masthead #avatar-btn') && !hasActivePlayback()) nativeNavigate('subscriptions');
      if (p.channelDefaultVideos && channelBase() && !hasActivePlayback()) nativeNavigate('videos');
      if (p.pauseChannelTrailers && isChannel()) document.querySelectorAll('ytd-channel-video-player-renderer video').forEach(pauseTrailer);
      syncObservation();
    } catch (error) { reportError('discoveryControls','reconcile',error); }
  }
  function schedule(full = true) { if (full !== false) { guideDirty = true; scanAllCards = true; filmResults = new WeakMap(); } if (!disposed && !suspended && !frame) frame = window.requestAnimationFrame(reconcile); }
  const watchFilm = ['free','paid','none'].includes(p.filmVisibility);
  const creatorLinks = 'a[href^="/@"],a[href^="/channel/"],a[href*="youtube.com/@"],a[href*="youtube.com/channel/"]';
  const watchListHeadings = p.listChannelHeaders && (p.homeList || p.subscriptionsList);
  const otherFilters = ['hideFeedPlaylists','hideFeedVods','hideFeedCollaborations','hideFeedLowViews','hideFeedDubbed','hideFeedAiContent','hideFeedFeatured','listChannelHeaders'].some(key=>p[key]) || decorateChannel;
  const filters = watchFilm || otherFilters;
  const filmOnly = watchFilm && !otherFilters;
  const filmBadges = badgeSelector + ',.badge-style-type-ypc,.badge-style-type-ypc-green,.badge-style-type-ypc-transparent,.badge,.badge-label,.ytBadgeShapeBadgeText,.yt-badge-shape__text,.ytThumbnailOverlayBadgeViewModelHost';
  const filmStructure = cardSelector + ',ytd-rich-grid-media,' + filmBadges;
  const searchAiSurfaces = ['yt-ai-search-input-view-model','yt-ai-search-result-section-renderer','yt-ai-search-ghost-card-view-model','ytd-shelf-renderer'].map(selector => 'ytd-search '+selector).join(',');
  const searchSurfaces = [p.hideSearchAI && searchAiSurfaces, p.hidePaidSearchEpisodes && seriesPanels].filter(Boolean).join(',');
  function affectsFilm(record, element, inBadge) {
    if (inBadge) return true;
    if (record.attributeName === 'hidden' || record.attributeName === 'style') return Boolean(element.querySelector(filmStructure));
    if (record.type === 'attributes') {
      // Class changes can turn a former native badge into a plain span.
      if (record.attributeName === 'class') return Boolean(element.firstElementChild && element.querySelector(filmBadges)) ||
        /(?:^|\s)(?:badge(?:-label|-style-type-ypc(?:-green|-transparent)?)?|ytBadgeShapeText|ytBadgeShapeBadgeText|yt-badge-shape__text|ytThumbnailOverlayBadgeViewModelHost)(?:\s|$)/.test(record.oldValue || '');
      return record.attributeName === 'href' && element.matches('a#thumbnail,a#video-title,a.yt-lockup-view-model__content-image,a.yt-lockup-metadata-view-model__title');
    }
    if (element.matches(cardSelector + ',ytd-rich-grid-media')) return true;
    return record.type === 'childList' && [...record.addedNodes,...record.removedNodes].some(node =>
      node.nodeType === 1 && (node.matches(filmStructure) || node.querySelector(filmStructure)));
  }
  // When only sidebar work is needed, skip the feed and player mutation paths.
  const guideAttributes = ['href','hidden','inert','aria-hidden','id'];
  const addsGuide = node => node.nodeType === 1 && (node.matches('ytd-guide-renderer') ||
    (node.firstElementChild && node.querySelector('ytd-guide-renderer')));
  function changesGuide(m) {
    if (m.type === 'attributes') {
      if (m.attributeName === 'id') return guideRoots.has(m.target) || (m.target.id === 'sections' && m.target.closest('ytd-guide-renderer'));
      return guideAttributes.includes(m.attributeName) && m.target.closest('ytd-guide-renderer #sections');
    }
    if (m.type !== 'childList') return false;
    if (!m.target.closest?.('ytd-guide-renderer')) return false;
    const element = node => node.nodeType === 1;
    if (m.target.closest('#sections')) {
      return Array.prototype.some.call(m.addedNodes,element) || Array.prototype.some.call(m.removedNodes,element);
    }
    return Array.prototype.some.call(m.addedNodes,node => element(node) &&
      (node.id === 'sections' || (node.firstElementChild && node.querySelector('#sections'))));
  }
  let guideOnly = false;
  const observer = new MutationObserver(mutations => {
    for (const sections of guideRoots) {
      if (!sections.isConnected) { guideDirty = true; schedule(false); break; }
    }
    if (guideOnly) {
      for (const m of mutations) {
        if (changesGuide(m) || Array.prototype.some.call(m.addedNodes,addsGuide)) {
          guideDirty = true;
          schedule(false);
          break;
        }
      }
      return;
    }
    const targets = new Map(), checkedSurfaces = new Set();
    const watchTheme = ['dark','light'].includes(p.interfaceTheme);
    const onSearch = searchSurfaces && routeKind() === 'search';
    const feedIsEligible = filters && eligibleFeed();
    const checkCreators = feedIsEligible && watchListHeadings && listRoute();
    let changed = false;
    for (const m of mutations) {
      if (isUnrelatedFeedDecorationMutation(m)) continue;
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!el) continue;
      if (m.attributeName === 'class' && el.matches('img.cbCustomThumbnail') &&
          !el.closest(filmBadges + ',' + metadataSelector) && !/badge/i.test(m.oldValue || '')) continue;
      if (m.attributeName === 'style' && el.matches('ytd-rich-grid-renderer')) {
        const withoutColumns = css => (css || '').split(';').map(rule => rule.trim())
          .filter(rule => rule && !/^--ytd-rich-grid-(?:items|posts)-per-row\s*:/.test(rule)).join(';');
        if (withoutColumns(m.oldValue) === withoutColumns(el.getAttribute('style'))) continue;
      }
      let surfaceStyle = false;
      if (feedIsEligible && (m.attributeName === 'class' || m.attributeName === 'style') && !checkedSurfaces.has(el)) {
        checkedSurfaces.add(el);
        surfaceStyle = el.matches(feedSurface + ',ytd-browse,ytd-search') ||
          (el.firstElementChild && !el.closest(cardSelector) && el.closest(feedSurface) && el.querySelector(cardSelector));
      }
      const metadataStyle = m.attributeName === 'style' && (p.hideFeedVods || p.hideFeedLowViews) &&
        (el.closest(metadataSelector) || (el.firstElementChild && el.closest(cardSelector) && el.querySelector(metadataSelector)));
      const creatorStyle = checkCreators && m.attributeName === 'style' &&
        (el.matches(creatorLinks) || (el.firstElementChild && el.closest(cardSelector) && el.querySelector(creatorLinks)));
      if (!surfaceStyle && !metadataStyle && !creatorStyle && m.attributeName === 'style' && !el.closest(filmBadges + ',yt-badge-view-model') &&
          !(el.firstElementChild && el.closest(cardSelector) && el.querySelector(filmBadges + ',yt-badge-view-model'))) continue;
      if (surfaceStyle || (feedIsEligible && m.attributeName === 'hidden' && !el.hidden && !el.closest(cardSelector) &&
          (el.closest(feedSurface) || el.matches('ytd-browse,ytd-search')))) {
        for (const child of el.querySelectorAll(cardSelector)) {
          const visibleCard = canonicalCard(child);
          if (visibleCard) { filmResults.delete(visibleCard); pendingCards.add(visibleCard); changed = true; }
        }
      }
      if (!targets.has(el)) {
        let scope = null;
        if (!el.closest('#ytms-settings-dialog,#ytms-age-dialog,.html5-video-player')) {
          const card = filters ? canonicalCard(el) : null;
          const ignoreCard = card && (!feedIsEligible || card.closest(excluded) || !card.closest(feedSurface)) &&
            !filteredCards.has(card) && !cardDecorations.has(card) && !cardHeadings.has(card);
          scope = {
            card,
            ignoreCard,
            inFilmBadge: card && !ignoreCard && watchFilm && Boolean(el.closest(filmBadges)),
            isSearchPanel: onSearch && Boolean(el.closest(searchSurfaces)),
            isNavigation: !ignoreCard && Boolean(el.closest('ytd-masthead,ytd-guide-renderer,ytd-mini-guide-renderer,yt-tab-group-shape,yt-tab-shape,tp-yt-paper-tab,ytd-engagement-panel-section-list-renderer')),
          };
        }
        targets.set(el, scope);
      }
      const scope = targets.get(el);
      if (!scope) continue;
      if (m.attributeName === 'data-darkreader-mode' && el === root) changed = true;
      if (watchTheme && m.attributeName === 'class' && el.matches('style,link')) changed = true;
      if (scope.isSearchPanel) changed = true;
      if (scope.ignoreCard) continue;
      const card = scope.card;
      if (card) {
        const filmChanged = watchFilm && affectsFilm(m,el,scope.inFilmBadge);
        if (filmChanged) filmResults.delete(card);
        if (filmOnly && !filmChanged) continue;
        pendingCards.add(card); changed = true;
      }
      if (scope.isNavigation) {
        if (compactGuide && !guideDirty && changesGuide(m)) guideDirty = true;
        changed = true;
      }
      for (const node of m.addedNodes) if (node.nodeType === 1) {
        if (feedIsEligible && node.matches(cardSelector)) { const card = canonicalCard(node); if (card) { filmResults.delete(card); pendingCards.add(card); } changed = true; }
        if (feedIsEligible) for (const child of node.querySelectorAll(cardSelector)) { const card = canonicalCard(child); if (card) { filmResults.delete(card); pendingCards.add(card); } changed = true; }
        if (compactGuide && !guideDirty && addsGuide(node)) guideDirty = true;
        if (node.matches('ytd-browse,ytd-guide-renderer,ytd-mini-guide-renderer,ytd-masthead,yt-tab-shape,tp-yt-paper-tab,ytd-engagement-panel-section-list-renderer,style.darkreader,link.darkreader') || (node.firstElementChild && node.querySelector('ytd-guide-renderer,ytd-mini-guide-renderer,ytd-masthead,yt-tab-shape,tp-yt-paper-tab'))) changed = true;
        if (p.hideAIChapters && node.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-macro-markers-description-chapters"]')) changed = true;
        if (onSearch && (node.matches(searchSurfaces) || node.querySelector(searchSurfaces))) changed = true;
      }
      // Native virtualisation can remove cards without adding a replacement.
      // Release detached owned markers in the next batch, without a feed scan.
      for (const node of m.removedNodes) if (feedIsEligible && node.nodeType === 1 &&
        (node.matches(cardSelector) || node.querySelector(cardSelector))) {
        removalsPending = true;
        changed = true;
      }
      if (!changed && m.removedNodes.length && [...owned].some(node => !node.isConnected)) changed = true;
      if (watchTheme && [...m.removedNodes].some(node => node.nodeType === 1 &&
        (node.matches('style.darkreader,link.darkreader') || node.querySelector('style.darkreader,link.darkreader')))) changed = true;
    }
    if (changed) schedule(false);
  });
  function syncObservation() {
    const full = filters && eligibleFeed() || p.logoToSubscriptions || p.restoreSubscriptionsLink || p.homeRedirect && routeKind() === 'home' || p.channelDefaultVideos && channelBase() || searchSurfaces && routeKind() === 'search' || p.hideAIChapters || p.hideSidebarSubscriptions || ['dark','light'].includes(p.interfaceTheme);
    const needed = !disposed && !suspended && (compactGuide || full);
    const nextGuideOnly = Boolean(compactGuide && !full);
    if (observerActive && guideOnly !== nextGuideOnly) { observer.disconnect(); observerActive = false; }
    guideOnly = nextGuideOnly;
    if (needed && !observerActive) { observer.observe(root,guideOnly ? {subtree:true,childList:true,attributes:true,attributeFilter:guideAttributes} : {subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['href',...(compactGuide ? ['aria-hidden','id'] : []),'aria-label','title','overlay-style','is-collaboration','class','hidden','inert','data-darkreader-mode',...(p.hideAIChapters ? ['target-id'] : []),...(watchListHeadings || p.hideFeedAiContent || p.hideFeedFeatured || p.hideFeedDubbed || p.hideFeedVods || p.hideFeedLowViews || ['free','paid','none'].includes(p.filmVisibility) ? ['style'] : [])]}); observerActive = true; }
    else if (!needed && observerActive) { observer.disconnect(); observerActive = false; }
  }
  const cancel = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; observer.disconnect(); observerActive = false; };
  function clearAllDecorations() { for (const node of badgeNodes) { node.removeAttribute('data-ytms-discovery-badge-hidden'); decorationOwners.delete(node); } for (const node of viewNodes) { node.removeAttribute('data-ytms-discovery-view-line'); decorationOwners.delete(node); } for (const node of headings) node.remove(); badgeNodes.clear(); viewNodes.clear(); headings.clear(); }
  const start = () => {
    suspended = true;
    cancel();
    restoreLogos();
    if (pageSuspended || root.getAttribute('data-ytms-discovery-route') !== 'home') {
      for (const el of owned) { el.removeAttribute(uiAttr); el.removeAttribute(reasonAttr); }
      owned.clear();
      clearAllDecorations();
    }
    // YouTube still paints Home while fetching the next page. Freeze existing
    // card decisions until the destination scan, but release them for bfcache.
    if (pageSuspended) {
      for (const card of filteredCards) { card.removeAttribute(attr); card.removeAttribute(reasonAttr); }
      filteredCards.clear();
    }
    pendingCards.clear();
    scanAllCards = true;
  };
  const navigateStart = start;
  const navigateFinish = () => { if (!pageSuspended) { suspended = false; schedule(); } };
  const pageHide = () => { pageSuspended = true; start(); };
  const pageShow = () => { if (!pageSuspended) return; pageSuspended = false; suspended = false; schedule(); };
  listen(window,'yt-navigate-start',navigateStart); listen(window,'yt-navigate-finish',navigateFinish);
  listen(window,'yt-page-data-updated',schedule); listen(window,'pageshow',pageShow); listen(window,'pagehide',pageHide);
  if (p.logoToSubscriptions) listen(document,'click',event => {
    if (disposed || suspended || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = event.target?.closest?.('ytd-masthead a#logo,ytd-masthead #logo a[href]');
    if (!anchor || !logoRecords.has(anchor)) return;
    const native = navigationAnchor('subscriptions');
    if (!native) return;
    event.preventDefault(); event.stopImmediatePropagation(); native.click();
  });
  if (p.pauseChannelTrailers) {
    const interaction = event => { if (disposed || suspended || !event.isTrusted || event.type === 'keydown' && ![' ','Enter','k','K'].includes(event.key)) return; event.target?.closest?.('ytd-channel-video-player-renderer')?.querySelectorAll('video').forEach(video => { trailerState(video).manual = true; }); };
    listen(document,'pointerdown',interaction); listen(document,'keydown',interaction); listen(document,'play',event => pauseTrailer(event.target));
    listen(document,'emptied',event => { if (event.target?.matches?.('ytd-channel-video-player-renderer video')) trailerStates.delete(event.target); });
  }
  reconcile();
  return () => {
    for (const node of marked) node.removeAttribute(marker);
    marked.clear(); guideRoots.clear();
    disposed = true; cancel(); restoreLogos(); unwatchStyle?.(); style.remove();
    for (const node of restoredNavigation) if (node.getAttribute('data-ytms-subscriptions-restore') === '1') node.removeAttribute('data-ytms-subscriptions-restore'); restoredNavigation.clear();
    for (const [target,type,handler] of listeners) target.removeEventListener(type,handler,true);
    for (const el of [...owned,...filteredCards]) { el.removeAttribute(attr); el.removeAttribute(uiAttr); el.removeAttribute(reasonAttr); } owned.clear(); filteredCards.clear(); pendingCards.clear();
    clearAllDecorations();
    for (const [name,record] of rootOwned) if (root.getAttribute(name) === record.value) { if (record.previous === null) root.removeAttribute(name); else root.setAttribute(name,record.previous); }
  };
}
