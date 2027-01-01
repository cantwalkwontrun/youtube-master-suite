// ==UserScript==
// @name         YouTube Player Preferences Lite
// @namespace    cantwalkwontrun.youtube.player-preferences-lite
// @version      1.178
// @description  Applies small YouTube player preferences without touching Enhancer-style miniplayer, queue, or background playback controls.
// @author       cantwalkwontrun
// @license      MIT
// @updateURL    none
// @downloadURL  none
// @match        https://www.youtube.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  const CONFIG = {
    convertShortsToWatch: true,
    hideShorts: true,
    useStandardMastheadLogo: true,
    hideUpcomingStreams: true,
    hideLiveVideos: false,
    hidePayToWatchCards: true,
    hideWatchedVideos: true,
    stopWatchedAutoplay: true,
    watchedVideoThresholdPercent: 90,
    hideRelatedVideos: true,
    hideAskButton: true,
    showRydTooltipBar: false,
    showDeArrowTitleButton: false,
    hideThanksButton: true,
    hideShareButton: true,
    hideInlineSaveButton: false,
    hideJoinButton: true,
    hideMerchShelf: true,
    hideDonationShelf: true,
    hideBrandVideoShelf: true,
    hideStatementBanners: true,
    hideMetadataTeaserCarousel: true,
    hideInfoPanel: true,
    hideHashtags: true,
    disableTitleHashtagLinks: false,
    collapseDescriptionBlankRows: true,
    hideStructuredDescription: true,
    hideChat: true,
    hideInfoCards: true,
    hideEndScreenRecommendationGrid: true,
    showAutoplayUpNextCard: true,
    useReadableYellowCaptions: true,
    enableTheaterMode: true,
    preferredVideoQuality: "off",
    timelinePreviewSize: "auto",
    keepHoverPreviews: false,
    disableVideoPreviews: false,
    timeDisplayMode: "native",
    enablePlayerWheelVolume: true,
    enableTimelineWheelSeek: false,
    timelineWheelSeekStep: 5,
    enableVideoMirrorButton: true,
    enableLiveChatButton: true,
    enableFullscreenComments: true,
    hideFullscreenQuickActions: false,
    enableCleanVideoUrlCopy: true,
    requireRightMouseButtonForWheelVolume: true,
    wheelVolumeStep: 5,
    contextMenuSuppressionWindowMs: 750,
    feedFilterProfiles: {
      default: {
        upcomingStreams: true,
        payToWatchCards: true,
        watchedVideos: true,
      },
      home: {
        upcomingStreams: true,
        payToWatchCards: true,
        watchedVideos: true,
      },
      subscriptions: {
        upcomingStreams: true,
        payToWatchCards: true,
        watchedVideos: true,
      },
      search: {
        upcomingStreams: true,
        payToWatchCards: true,
        watchedVideos: true,
      },
      history: {
        upcomingStreams: true,
        payToWatchCards: true,
        watchedVideos: false,
      },
    },
  };

  const STYLE_ID = "ytppl-style";
  const VIDEO_MIRROR_BUTTON_ID = "ytppl-video-mirror-button";
  const VIDEO_MIRROR_TOOLTIP_ID = "ytppl-video-mirror-tooltip";
  const VIDEO_MIRROR_ATTRIBUTE = "data-ytppl-video-mirrored";
  const VIDEO_MIRROR_ANCHOR_SELECTOR =
    ".ytp-settings-button, .ytp-size-button, .ytp-fullscreen-button, .ytp-miniplayer-button, #tmk-miniplayer-button";
  const VIDEO_MIRROR_SURFACE_SELECTOR = [
    "#movie_player", "video.html5-main-video", ".ytp-right-controls",
    "#ytsmp-player-placeholder", `#${VIDEO_MIRROR_BUTTON_ID}`,
    VIDEO_MIRROR_ANCHOR_SELECTOR,
  ].join(",");
  const FULLSCREEN_COMMENTS_ATTRIBUTE = "data-ytppl-fullscreen-comments";
  const LIVE_CHAT_BUTTON_ID = "ytppl-live-chat-button";
  const LIVE_CHAT_CLOSE_ID = "ytppl-live-chat-close";
  const LIVE_CHAT_VISIBILITY_ATTRIBUTE = "data-ytppl-live-chat-visibility";
  const LIVE_CHAT_PANEL_ATTRIBUTE = "data-ytppl-live-chat-panel";
  const LIVE_CHAT_ANCESTOR_ATTRIBUTE = "data-ytppl-live-chat-ancestor";
  const LIVE_CHAT_SIBLING_ATTRIBUTE = "data-ytppl-live-chat-sibling-hidden";
  const FULLSCREEN_WHEEL_EXCLUDED_SELECTOR = [
    ".ytp-settings-menu",
    ".ytp-popup",
    ".ytp-contextmenu",
    ".ytp-playlist-menu",
    ".ytp-queue-menu",
    '[role="menu"]',
    '[role="listbox"]',
    "dialog",
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[aria-modal="true"]',
    "input",
    "textarea",
    "select",
    "[contenteditable]",
  ].join(",");
  const VOLUME_OVERLAY_CLASS = "ytppl-volume-overlay";
  const RESTORED_LIKE_ICON_CLASS = "ytppl-ryd-like-icon";
  const RESTORED_DISLIKE_ICON_CLASS = "ytppl-ryd-dislike-icon";
  const EMPTY_RYD_ICON_ATTRIBUTE = "data-ytppl-empty-ryd-icon";
  const SHORTS_LINK_SELECTOR =
    'a[href^="/shorts/"], a[href*="youtube.com/shorts/"]';
  const SHORTS_CONVERTED_ATTRIBUTE = "data-ytppl-shorts-converted";
  const SHORTS_CONVERTED_LINK_SELECTOR =
    `a[${SHORTS_CONVERTED_ATTRIBUTE}]`;
  const SHORTS_NAVIGATION_KEY = "ytppl-shorts-navigation";
  const SHORTS_NAVIGATION_WINDOW_MS = 60_000;
  const TOPBAR_LOGO_RENDERER_SELECTOR =
    "ytd-masthead ytd-topbar-logo-renderer";
  const FEED_CARD_CONTAINER_SELECTOR = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-compact-video-renderer",
  ].join(",");
  const UPCOMING_STREAM_SCAN_SELECTOR = [
    FEED_CARD_CONTAINER_SELECTOR,
    "yt-lockup-view-model",
    "yt-lockup-view-model-wiz",
  ].join(",");
  const UPCOMING_STREAM_BADGE_SELECTOR = [
    ".yt-badge-shape__text",
    ".ytBadgeShapeBadgeText",
    ".ytBadgeShapeText",
    "badge-shape",
    "yt-badge-shape",
    "ytd-thumbnail-overlay-time-status-renderer",
    "yt-thumbnail-overlay-badge-view-model",
    "yt-thumbnail-bottom-overlay-view-model",
    "ytd-badge-supported-renderer",
    "[overlay-style]",
  ].join(",");
  const STREAM_METADATA_SELECTOR = [
    "#metadata-line > span", "#metadata-line > yt-formatted-string", "#metadata > span", ".yt-content-metadata-view-model__metadata-text",
    ".ytContentMetadataViewModelMetadataText",
  ].join(",");
  const PAY_TO_WATCH_SCAN_SELECTOR = [
    UPCOMING_STREAM_SCAN_SELECTOR,
    "yt-lockup-metadata-view-model",
    "yt-lockup-metadata-view-model-wiz",
  ].join(",");
  const PAY_TO_WATCH_TEXT_SELECTOR = [
    STREAM_METADATA_SELECTOR, "#metadata-line", "ytd-video-meta-block",
    ".ytBadgeShapeBadgeText",
    ".ytBadgeShapeText",
    ".yt-badge-shape__text",
    "badge-shape",
    "yt-badge-shape",
    "ytd-badge-supported-renderer",
  ].join(",");
  const WATCHED_VIDEO_SCAN_SELECTOR = [
    FEED_CARD_CONTAINER_SELECTOR,
    "ytd-rich-grid-media",
    "ytd-rich-grid-slim-media",
    "yt-lockup-view-model",
    "yt-lockup-view-model-wiz",
  ].join(",");
  const WATCHED_PROGRESS_VALUE_SELECTOR = [
    "ytd-thumbnail-overlay-resume-playback-renderer #progress",
    "#progress",
    "tp-yt-paper-progress#progress",
    "tp-yt-paper-progress #primaryProgress",
    "yt-progress-bar-line",
    // Only the segment carries the watched percentage. The outer track spans the thumbnail.
    ".ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment",
    ".ytThumbnailOverlayProgressBarProgress",
    ".ytThumbnailOverlayProgressBarViewModelProgress",
  ].join(",");
  const WATCHED_PROGRESS_SELECTOR = [
    "ytd-thumbnail-overlay-resume-playback-renderer",
    "yt-thumbnail-overlay-progress-bar-view-model",
    ".ytThumbnailOverlayProgressBarHost",
    ".ytThumbnailOverlayProgressBarViewModelHost",
    WATCHED_PROGRESS_VALUE_SELECTOR,
  ].join(",");
  const WATCH_PATHS = ["/watch", "/live/"];
  const LIVE_CHAT_FRAME_SELECTOR =
    "ytd-watch-flexy ytd-live-chat-frame#chat";
  const LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR = [
    "#show-hide-button #button",
    "#show-hide-button button",
    '#show-hide-button [role="button"]',
  ].join(",");
  const LIVE_CHAT_COLLAPSE_DELAYS_MS = [0, 300, 1200, 3000, 6000];
  const LIVE_CHAT_COLLAPSE_PENDING_TIMEOUT_MS = 750;
  const EXCLUDED_SURFACE_SELECTOR = [
    "ytd-miniplayer",
    "ytd-miniplayer-ui",
    "ytd-miniplayer-bar-renderer",
    "yt-playlist-panel-renderer",
    "yt-playlist-panel-video-renderer",
    "ytd-playlist-panel-renderer",
    "ytd-playlist-panel-video-renderer",
    "ytd-playlist-panel-renderer #items",
    "ytd-engagement-panel-section-list-renderer",
  ].join(",");
  const EXCLUDED_FEED_SURFACE_SELECTOR = [
    EXCLUDED_SURFACE_SELECTOR, ".html5-video-player", "ytd-popup-container", "tp-yt-iron-dropdown",
    "ytd-menu-popup-renderer", "yt-sheet-view-model", "ytd-playlist-video-list-renderer",
  ].join(",");
  const CARD_HIDE_ATTRIBUTES = Object.freeze({
    ytpplUpcomingHidden: "data-ytppl-upcoming-hidden",
    ytpplLiveHidden: "data-ytppl-live-hidden",
    ytpplPayToWatchHidden: "data-ytppl-pay-to-watch-hidden",
    ytpplWatchedHidden: "data-ytppl-watched-hidden",
  });
  const FILTER_REVEAL_ATTRIBUTE = "data-yt-master-show-filtered";
  const CARD_HIDE_ATTRIBUTE_SELECTORS = Object.values(
    CARD_HIDE_ATTRIBUTES,
  ).map((attribute) => `[${attribute}="1"]`);
  // Keep the DOM marker and CSS selector in lockstep; YouTube custom elements
  // can expose non-standard style objects, so hiding is CSS-driven.
  const WATCH_ACTION_HIDDEN_DATASET_KEY = "ytpplActionHidden";
  const WATCH_ACTION_HIDDEN_ATTRIBUTE = "data-ytppl-action-hidden";
  const WATCH_ACTION_HIDDEN_VALUE = "1";
  const WATCH_ACTION_HIDDEN_SELECTOR = `[${WATCH_ACTION_HIDDEN_ATTRIBUTE}="${WATCH_ACTION_HIDDEN_VALUE}"]`;
  const WATCH_ACTION_BUTTON_SELECTOR = [
    "ytd-watch-flexy ytd-menu-renderer yt-button-view-model",
    "ytd-watch-flexy ytd-menu-renderer button-view-model",
    `ytd-watch-flexy ytd-menu-renderer ${WATCH_ACTION_HIDDEN_SELECTOR}`,
  ].join(",");
  const WATCH_ACTION_MENU_ITEM_SELECTOR = [
    "ytd-popup-container ytd-menu-service-item-renderer",
    "ytd-popup-container yt-list-item-view-model",
    "ytd-popup-container ytd-compact-link-renderer",
    "ytd-popup-container tp-yt-paper-item",
    "tp-yt-iron-dropdown ytd-menu-service-item-renderer",
    "tp-yt-iron-dropdown yt-list-item-view-model",
    "tp-yt-iron-dropdown ytd-compact-link-renderer",
    "tp-yt-iron-dropdown tp-yt-paper-item",
    `ytd-popup-container ${WATCH_ACTION_HIDDEN_SELECTOR}`,
    `tp-yt-iron-dropdown ${WATCH_ACTION_HIDDEN_SELECTOR}`,
  ].join(",");
  const WATCH_ACTION_MENU_ITEM_RENDERER_SELECTOR = [
    "ytd-menu-service-item-renderer",
    "yt-list-item-view-model",
    "ytd-compact-link-renderer",
  ].join(",");
  const WATCH_ACTION_MENU_ITEM_FALLBACK_SELECTOR = "tp-yt-paper-item";
  const WATCH_ACTION_PRESERVE_SELECTOR = [
    "segmented-like-dislike-button-view-model",
    "ytd-segmented-like-dislike-button-renderer",
    "#segmented-like-button",
    "#segmented-dislike-button",
    "#like-button",
    "#dislike-button",
    "like-button-view-model",
    "dislike-button-view-model",
  ].join(",");
  const WATCH_ACTION_BUTTON_RULES = [
    { configKey: "hideAskButton", label: "Ask" },
    { configKey: "hideThanksButton", label: "Thanks" },
    { configKey: "hideShareButton", label: "Share" },
  ];
  const WATCH_ACTION_INLINE_BUTTON_RULES = [
    { configKey: "hideInlineSaveButton", label: "Save" },
  ];
  const WATCH_DYNAMIC_MUTATION_ROOT_SELECTOR = [
    "ytd-masthead",
    "ytd-watch-flexy ytd-watch-metadata",
    "ytd-watch-flexy ytd-video-primary-info-renderer",
    "ytd-popup-container",
    "tp-yt-iron-dropdown",
  ].join(",");
  const WATCH_RELATED_MUTATION_ROOT_SELECTOR =
    "ytd-watch-flexy #secondary #related";
  const DYNAMIC_MUTATION_OPTIONS = Object.freeze({
    attributeFilter: Object.freeze([
      "aria-label",
      "aria-hidden",
      "aria-valuenow", "aria-valuemax", "value", "max",
      "class",
      "hidden",
      "href",
      "overlay-style",
      "show-yoodle",
      "style",
      "title",
    ]),
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  const DYNAMIC_MUTATION_DISCOVERY_OPTIONS = Object.freeze({
    childList: true,
    subtree: true,
  });
  const RYD_LIKE_BUTTON_SELECTOR = [
    "ytd-watch-flexy #segmented-like-button button",
    "ytd-watch-flexy like-button-view-model button",
    "ytd-watch-flexy #like-button button",
    'ytd-watch-flexy ytd-menu-renderer button[aria-label^="Like" i]',
    'ytd-watch-flexy ytd-menu-renderer button[aria-label^="Unlike" i]',
    'ytd-watch-flexy ytd-menu-renderer button[title^="Like" i]',
    'ytd-watch-flexy ytd-menu-renderer button[title^="Unlike" i]',
  ].join(",");
  const RYD_WATCH_ACTION_BUTTON_SELECTOR =
    "ytd-watch-flexy ytd-menu-renderer button";
  const RYD_DISLIKE_BUTTON_SELECTOR = [
    "ytd-watch-flexy #segmented-dislike-button button",
    "ytd-watch-flexy dislike-button-view-model button",
    "ytd-watch-flexy #dislike-button button",
  ].join(",");
  const RYD_LIKE_TEXT_SELECTOR = [
    "ytd-watch-flexy #segmented-like-button .ytSpecButtonShapeNextButtonTextContent",
    "ytd-watch-flexy #segmented-like-button .yt-spec-button-shape-next__button-text-content",
    "ytd-watch-flexy like-button-view-model .ytSpecButtonShapeNextButtonTextContent",
    "ytd-watch-flexy like-button-view-model .yt-spec-button-shape-next__button-text-content",
  ].join(",");
  const RYD_TEXT_CONTAINER_SELECTOR = [
    ".ytSpecButtonShapeNextButtonTextContent",
    ".yt-spec-button-shape-next__button-text-content",
    "yt-formatted-string#text",
    "span[role='text']",
  ].join(",");
  const RYD_ICON_SELECTOR = [
    ".ytSpecButtonShapeNextIcon",
    ".yt-spec-button-shape-next__icon",
    ".yt-icon-shape",
    "yt-icon",
    "yt-icon-shape",
    `.${RESTORED_LIKE_ICON_CLASS}`,
    `.${RESTORED_DISLIKE_ICON_CLASS}`,
  ].join(",");
  const HASHTAG_LINK_SELECTOR =
    'a[href^="/hashtag/"], a[href*="youtube.com/hashtag/"]';
  const TITLE_HASHTAG_LINK_SELECTOR =
    'ytd-watch-flexy :is(ytd-watch-metadata, ytd-video-primary-info-renderer) h1 ' +
    ':is(a[href^="/hashtag/"], a[href^="https://www.youtube.com/hashtag/"], a[href^="https://youtube.com/hashtag/"])';
  const HASHTAG_TEXT_PATTERN = /(^|\s)#[^\s#]+/g;
  const HASHTAG_TEXT_TEST_PATTERN = /#[^\s#]+/;
  const HASHTAG_ONLY_LINE_PATTERN = /^\s*(?:#[^\s#]+\s*)+$/;
  const DESCRIPTION_REPEATED_BLANK_LINE_PATTERN =
    /(?:[ \t\u00a0]*\r?\n){2,}/g;
  const DESCRIPTION_SEPARATOR_TEXT_ONLY_PATTERN = /^[ \t\r\n\u00a0]+$/;
  const DESCRIPTION_SEPARATOR_TEXT_PATTERN = /[\r\n]|\u00a0{2,}/;
  const DESCRIPTION_TEXT_ROOT_SELECTOR = [
    "ytd-watch-flexy ytd-watch-metadata #description",
    "ytd-watch-flexy ytd-watch-metadata #description-inner",
    "ytd-watch-flexy ytd-watch-metadata #description-inline-expander",
    "ytd-watch-flexy ytd-watch-metadata ytd-text-inline-expander",
  ].join(",");
  const HASHTAG_EMPTY_ANCESTOR_STOP_SELECTOR = [
    "ytd-watch-metadata",
    "ytd-video-primary-info-renderer",
    "#description",
    "#description-inner",
    "#description-inline-expander",
    "ytd-text-inline-expander",
    "#info-container",
  ].join(",");
  const DESCRIPTION_EXPANDED_SELECTOR = [
    "ytd-watch-flexy ytd-watch-metadata ytd-text-inline-expander #expanded",
    "ytd-watch-flexy ytd-watch-metadata #description-inline-expander #expanded",
  ].join(",");
  const DESCRIPTION_EXPANDED_COLLAPSED_DATASET_KEY =
    "ytpplExpandedDescriptionCollapsed";
  const DESCRIPTION_EXPANDED_COLLAPSED_ATTRIBUTE =
    "data-ytppl-expanded-description-collapsed";
  const DESCRIPTION_CONTROL_SELECTOR = [
    "button",
    "tp-yt-paper-button",
    "ytd-button-renderer",
    "[role='button']",
  ].join(",");
  const WATCH_INFO_TEXT_SELECTOR =
    "ytd-watch-flexy ytd-watch-metadata ytd-watch-info-text";
  const WATCH_INFO_NATIVE_CONTAINER_SELECTOR = "#info-container";
  const WATCH_INFO_TOOLTIP_SELECTOR = "tp-yt-paper-tooltip #tooltip";
  const WATCH_INFO_STATIC_TEXT_CLASS = "ytppl-watch-info-static-text";
  const WATCH_INFO_NATIVE_HIDDEN_ATTRIBUTE =
    "data-ytppl-watch-info-native-hidden";
  const TOPBAR_DYNAMIC_MUTATION_SURFACE_SELECTOR = "ytd-masthead";
  const FEED_DYNAMIC_MUTATION_SURFACE_SELECTOR = [
    FEED_CARD_CONTAINER_SELECTOR,
    "ytd-rich-grid-media",
    "ytd-rich-grid-slim-media",
    "yt-lockup-view-model",
    "yt-lockup-view-model-wiz",
  ].join(",");
  const SHORTS_DYNAMIC_MUTATION_SURFACE_SELECTOR = [
    SHORTS_LINK_SELECTOR,
    SHORTS_CONVERTED_LINK_SELECTOR,
  ].join(",");
  const WATCH_PRIMARY_ACTION_CONTAINER_SELECTOR =
    "ytd-watch-flexy ytd-menu-renderer";
  const WATCH_PRIMARY_ACTION_MUTATION_SURFACE_SELECTOR = [
    WATCH_PRIMARY_ACTION_CONTAINER_SELECTOR,
    RYD_LIKE_BUTTON_SELECTOR,
    RYD_DISLIKE_BUTTON_SELECTOR,
  ].join(",");
  const WATCH_ACTION_MENU_MUTATION_SURFACE_SELECTOR =
    WATCH_ACTION_MENU_ITEM_SELECTOR;
  const WATCH_DESCRIPTION_MUTATION_SURFACE_SELECTOR = [
    DESCRIPTION_TEXT_ROOT_SELECTOR,
    "ytd-watch-flexy ytd-video-primary-info-renderer",
  ].join(",");
  const DYNAMIC_MUTATION_SURFACE_SELECTOR = [
    TOPBAR_DYNAMIC_MUTATION_SURFACE_SELECTOR,
    FEED_DYNAMIC_MUTATION_SURFACE_SELECTOR,
    SHORTS_DYNAMIC_MUTATION_SURFACE_SELECTOR,
    WATCH_PRIMARY_ACTION_MUTATION_SURFACE_SELECTOR,
    WATCH_ACTION_MENU_MUTATION_SURFACE_SELECTOR,
    WATCH_INFO_TEXT_SELECTOR,
    WATCH_DESCRIPTION_MUTATION_SURFACE_SELECTOR,
  ].join(",");
  const QUALITY_LEVELS_HIGH_TO_LOW = [
    "highres",
    "hd4320",
    "hd2880",
    "hd2160",
    "hd1440",
    "hd1080",
    "hd720",
    "large",
    "medium",
    "small",
    "tiny",
  ];
  const PREFERRED_QUALITY_RETRY_DELAYS_MS = [0, 300, 1000, 2500, 5000, 8000];
  const PLAYER_LAYOUT_REFRESH_DELAYS_MS = [0, 100, 500, 1200];

  let applyFrame = 0;
  let dynamicNavigationPending = false;
  const pendingApplyRoots = new Set();
  let legacyActionHiddenCleared = false;
  let theaterModeUserDisabled = false;
  let preferredQualityVideoId = "";
  let preferredQualityAwaitingMetadata = false;
  let preferredQualityPausedAttempts = 0;
  let preferredQualityNavigationPending = false;
  const preferredQualityRetryTimers = new Set();
  let theaterModeAttemptKey = "";
  const theaterModeAttemptTimers = new Set();
  let playerLayoutRefreshFrame = 0;
  const playerLayoutRefreshAttemptTimers = new Map();
  let liveChatCollapseAttemptTimers = [];
  let liveChatScheduledThisTurn = false;
  let liveChatCollapsePendingTimer = 0;
  let pendingLiveChatFrame = null;
  let rightButtonHeldOnPlayer = false;
  let contextMenuSuppressionExpiresAt = 0;
  let cleanVideoUrlCopyMenu = null;
  let cleanVideoUrlCopyTimer = 0;
  let volumeOverlayHideTimer = 0;
  const needsTileFocusGuard = CONFIG.hideEndScreenRecommendationGrid &&
    !window.CSS?.supports?.("interactivity: inert");
  let videoMirrorFrame = 0;
  let videoMirrorVideoId = "";
  let videoMirrorEnabled = false;
  let videoMirrorVideo = null;
  let videoMirrorButton = null;
  let videoMirrorTooltip = null;
  let videoMirrorTooltipObserver = null;
  let videoMirrorPlayer = null;
  let videoMirrorControls = null;
  let videoMirrorPageSuspended = false;
  let videoControlsRecoveryObserver = null;
  let videoControlsRecoveryTargets = [];
  let liveChatSyncFrame = 0;
  let liveChatVideoId = "";
  let liveChatOverride = null;
  let liveChatFrame = null;
  let liveChatValid = false;
  let liveChatOwner = null;
  let liveChatPlayer = null;
  let liveChatControls = null;
  let liveChatButton = null;
  let liveChatHeader = null;
  let liveChatOpenTimer = 0;
  let liveChatOpeningFrame = null;
  let liveChatFocusRequest = null;
  let chatSourceObserver = null;
  let liveChatNeedsExpand = false;
  let liveChatOpenFailed = false;
  let playerControlsNavigationPending = false;
  let confirmedControlsRoute = getVideoMirrorRouteId();
  let liveChatStateObserver = null;
  let liveChatObservedBranch = [];
  let liveChatObservedIframe = null;
  let liveChatGeometryFrame = 0;
  let liveChatGeometryObserver = null;
  let liveChatGeometryPlayer = null;
  let liveChatGeometryListening = false;
  let liveChatGeometryViewport = null;
  const liveChatRevealedAncestors = new Map();
  const liveChatHiddenSiblings = new Set();

  function isWatchPath() {
    return (
      location.pathname === WATCH_PATHS[0] ||
      /^\/watch\/[\w-]{11}\/?$/.test(location.pathname) ||
      location.pathname.startsWith(WATCH_PATHS[1])
    );
  }

  function isShortsPath() {
    return location.pathname.startsWith("/shorts/");
  }

  function isHistoryPath() {
    return location.pathname === "/feed/history";
  }

  function isFeedFilterEnabled(setting) {
    const profiles = CONFIG.feedFilterProfiles || {};
    const profile = profiles.home || profiles.default;
    return isStreamFilterRoute() && profile?.[setting] !== false;
  }

  function isExcludedSurface(target, feed = false) {
    return Boolean(closestElement(target, feed ? EXCLUDED_FEED_SURFACE_SELECTOR : EXCLUDED_SURFACE_SELECTOR));
  }

  function closestElement(target, selector) {
    if (!target) {
      return null;
    }

    const el =
      target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    return el ? el.closest(selector) : null;
  }

  function getShortsIdFromUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl, location.origin);
    } catch {
      return "";
    }

    if (url.origin !== location.origin) return "";
    const match = url.pathname.match(/^\/shorts\/([^/]+)\/?$/);
    if (!match) {
      return "";
    }

    try {
      const id = decodeURIComponent(match[1]);
      return /^[\w-]{11}$/.test(id) ? id : "";
    } catch {
      return "";
    }
  }

  function getWatchUrlForShort(shortId, source, alternate = false) {
    const url = new URL(alternate ? `/watch/${shortId}` : "/watch", location.origin);
    if (!alternate) url.searchParams.set("v", shortId);
    const params = new URL(source, location.origin).searchParams;
    const comment = params.get("lc");
    const time = params.get("t");
    if (comment && /^[\w-]{1,128}(?:\.[\w-]{1,128})?$/.test(comment)) url.searchParams.set("lc", comment);
    if (time && /^(?:\d{1,9}|(?:\d{1,6}h)?(?:\d{1,6}m)?(?:\d{1,9}s)?)$/.test(time)) url.searchParams.set("t", time);
    return url.toString();
  }

  function getWatchIdFromUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl, location.origin);
    } catch {
      return "";
    }

    return url.pathname === "/watch" ? url.searchParams.get("v") || "" : "";
  }

  function getElementText(el) {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function collectMatchingElements(root, selector) {
    const elements = new Set();
    if (!root || !root.querySelectorAll) {
      return elements;
    }

    if (root.nodeType === Node.ELEMENT_NODE && root.matches(selector)) {
      elements.add(root);
    }
    root.querySelectorAll(selector).forEach((el) => elements.add(el));
    return elements;
  }

  function useStandardMastheadLogo(root = document) {
    if (!CONFIG.useStandardMastheadLogo) {
      return;
    }

    collectMatchingElements(root, TOPBAR_LOGO_RENDERER_SELECTOR).forEach(
      (renderer) => {
        if (!renderer.logoEntity) {
          return;
        }

        try {
          // Let YouTube reveal its own logo and restore the normal Home command.
          if (typeof renderer.set === "function") {
            renderer.set("logoEntity", null);
          } else {
            renderer.logoEntity = null;
          }
        } catch {
          // YouTube may replace the component while a mutation is being handled.
        }
      },
    );
  }

  function collectOutermostMatchingElements(root, selector) {
    const elements = collectMatchingElements(root, selector);
    return Array.from(elements).filter((el) => {
      for (
        let parent = el.parentElement;
        parent;
        parent = parent.parentElement
      ) {
        if (elements.has(parent)) {
          return false;
        }
      }

      return true;
    });
  }

  function collectDescriptionTextRoots(root = document) {
    return collectOutermostMatchingElements(
      root,
      DESCRIPTION_TEXT_ROOT_SELECTOR,
    );
  }

  let handledShortsId = "";
  let shortsWatchConfirmation = 0;

  function getRecentShortsNavigation(storage, now) {
    const previous = JSON.parse(storage.getItem(SHORTS_NAVIGATION_KEY));
    return Number.isFinite(previous?.at) &&
      now >= previous.at && now - previous.at < SHORTS_NAVIGATION_WINDOW_MS
      ? previous : null;
  }

  function getShortsWatchId() {
    return getWatchIdFromUrl(location.href) ||
      location.pathname.match(/^\/watch\/([\w-]{11})\/?$/)?.[1] || "";
  }

  function trackScriptedReturnToShorts(event) {
    if (event.userInitiated || event.navigationType === "traverse") {
      try { window.sessionStorage.removeItem(SHORTS_NAVIGATION_KEY); } catch { /* Storage disabled. */ }
      return;
    }
    const shortId = getShortsIdFromUrl(event.destination.url);
    if (!shortId) return;
    clearTimeout(shortsWatchConfirmation);
    try {
      const storage = window.sessionStorage;
      const previous = getRecentShortsNavigation(storage, Date.now());
      if (!previous) return;
      previous.scripted = true;
      if (previous.id === shortId) delete previous.watchEntry;
      storage.setItem(SHORTS_NAVIGATION_KEY, JSON.stringify(previous));
    } catch {
      // The stored attempt still limits same-entry redirects.
    }
  }

  function confirmShortsWatchResult() {
    clearTimeout(shortsWatchConfirmation);
    shortsWatchConfirmation = 0;
    const watchEntry = window.navigation?.currentEntry?.key;
    const watchId = getShortsWatchId();
    if (!watchEntry || !watchId) return;
    try {
      const storage = window.sessionStorage;
      const previous = getRecentShortsNavigation(storage, Date.now());
      if (previous?.id !== watchId || previous.watchEntry === watchEntry) return;
      // Some browsers omit pagehide when a pasted link reaches YouTube through
      // its bare domain. Confirm the watch result while the player is here.
      const check = remaining => {
        try {
          if (watchId !== getShortsWatchId() || watchEntry !== window.navigation.currentEntry?.key) return;
          const current = getRecentShortsNavigation(storage, Date.now());
          if (current?.id !== watchId || current.at !== previous.at ||
              current.watchEntry === watchEntry) return;
          const player = document.getElementById("movie_player");
          if (player?.closest("ytd-watch-flexy:not([hidden])") &&
              !player.closest("ytd-miniplayer, ytd-reel-video-renderer") &&
              player.getVideoData?.()?.video_id === watchId) {
            storage.setItem(SHORTS_NAVIGATION_KEY, JSON.stringify({ ...current, watchEntry }));
          } else if (remaining > 0) {
            shortsWatchConfirmation = window.setTimeout(() => check(remaining - 1), 250);
          }
        } catch {
          // Keep the existing redirect bound when the player or storage is unavailable.
        }
      };
      check(12);
    } catch {
      // Keep the existing redirect bound when the player or storage is unavailable.
    }
  }

  function convertCurrentShortsPage() {
    clearTimeout(shortsWatchConfirmation);
    if (!CONFIG.convertShortsToWatch || !isShortsPath()) {
      handledShortsId = "";
      if (CONFIG.convertShortsToWatch) confirmShortsWatchResult();
      return;
    }

    const shortId = getShortsIdFromUrl(location.href);
    if (!shortId || shortId === handledShortsId) return;
    handledShortsId = shortId;

    try {
      // A watch request can be sent back to Shorts. Remember the attempts
      // across document loads in this tab so neither watch route can loop.
      const storage = window.sessionStorage;
      const now = Date.now();
      const previous = getRecentShortsNavigation(storage, now);
      const entry = window.navigation?.currentEntry?.key;
      // Scripted redirects can alternate IDs and create a new history entry
      // each time. Bound the chain even when Navigation API is unavailable.
      const freshVisit = entry && previous?.watchEntry && entry !== previous.watchEntry && !previous.scripted;
      const recent = !freshVisit && previous && now - previous.at < 5000 && Array.isArray(previous.recent)
        ? previous.recent : [];
      if (recent.length >= 4 || recent.includes(shortId) &&
          (previous.id !== shortId || previous.alternate)) return;
      // A redirect to a different Short in the same history entry has not
      // started another visit. Stop before opening a new pair of watch routes.
      if (previous && previous.id !== shortId && entry &&
          (previous.entry === entry || previous.watchEntry === entry)) return;
      const returning = Boolean(previous?.id === shortId && !freshVisit);
      if (returning && previous.alternate) return;

      const target = getWatchUrlForShort(shortId, location.href, returning);
      const attempt = JSON.stringify({ id: shortId, at: now, alternate: returning, entry, recent: [...recent, shortId] });
      storage.setItem(SHORTS_NAVIGATION_KEY, attempt);
      if (storage.getItem(SHORTS_NAVIGATION_KEY) === attempt) location.replace(target);
    } catch {
      // Without a recorded attempt, automatic navigation could restart the loop.
    }
  }

  function rewriteShortsLinks(root = document) {
    if (!CONFIG.convertShortsToWatch) {
      return;
    }

    // YouTube recycles feed anchors. Keep a converted marker only while its
    // current /watch target still represents the same Short.
    collectMatchingElements(root, SHORTS_CONVERTED_LINK_SELECTOR).forEach(
      (link) => {
        const convertedId = link.getAttribute(SHORTS_CONVERTED_ATTRIBUTE) || "";
        const watchId = getWatchIdFromUrl(
          link.href || link.getAttribute("href"),
        );
        if (!convertedId || watchId !== convertedId) {
          link.removeAttribute(SHORTS_CONVERTED_ATTRIBUTE);
        }
      },
    );

    collectMatchingElements(root, SHORTS_LINK_SELECTOR).forEach((link) => {
      if (isExcludedSurface(link)) {
        return;
      }

      const shortId = getShortsIdFromUrl(
        link.href || link.getAttribute("href"),
      );
      if (!shortId) {
        return;
      }

      link.setAttribute(SHORTS_CONVERTED_ATTRIBUTE, shortId);
      link.href = getWatchUrlForShort(shortId, link.href || link.getAttribute("href"));
    });
  }

  function handleShortsClick(event) {
    if (!CONFIG.convertShortsToWatch) return;
    if (event.isTrusted && closestElement(event.target, "a[href]")) {
      try { window.sessionStorage.removeItem(SHORTS_NAVIGATION_KEY); } catch { /* Storage disabled. */ }
    }
    const link = closestElement(event.target, SHORTS_LINK_SELECTOR);
    if (!link || isExcludedSurface(link)) {
      return;
    }

    const shortId = getShortsIdFromUrl(link.href || link.getAttribute("href"));
    if (!shortId) {
      return;
    }

    const watchUrl = getWatchUrlForShort(shortId, link.href || link.getAttribute("href"));
    link.setAttribute(SHORTS_CONVERTED_ATTRIBUTE, shortId);
    link.href = watchUrl;

    const opensOutsideCurrentTab =
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.hasAttribute("download") ||
      (link.target && link.target.toLowerCase() !== "_self");
    if (opensOutsideCurrentTab) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    location.assign(watchUrl);
  }

  function isStreamFilterRoute() {
    return location.pathname === "/" || location.pathname === "/feed/recommended";
  }

  function visibleCardField(field, card, visualOnly = false) {
    // The card itself may already be hidden by a filter. Only inspect its contents.
    for (let node = field; node && node !== card; node = node.parentElement) {
      if (node.hidden || node.inert || (!visualOnly && node.getAttribute("aria-hidden") === "true")) return false;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" ||
          style.contentVisibility === "hidden" || style.opacity === "0") return false;
    }
    return true;
  }

  function isCardEvidence(field, card) {
    const excluded = 'a[href*="/@"], a[href*="/channel/"], a[href*="/user/"], a[href*="/c/"], #channel-name, ytd-channel-name, #video-title, h3, [class*="__title"], [class*="MetadataViewModelTitle"]';
    if (field.closest(excluded) || field.querySelector(excluded) || !visibleCardField(field, card)) return false;
    // A visible badge wrapper can contain a stale hidden label. Ignore
    // decorative SVG descendants with no text.
    for (const child of field.querySelectorAll("*")) {
      if (child.textContent.trim() && !visibleCardField(child, field)) return false;
    }
    return true;
  }

  function getStreamCardState(card, fields) {
    if (!card || !isStreamFilterRoute() || isExcludedSurface(card, true)) return "";
    const badgeState = value => {
      const text = String(value || "").replace(/\s+/g, " ").trim();
      if (/^(?:LIVE|LIVE NOW|BADGE_STYLE_TYPE_LIVE_NOW|THUMBNAIL_BADGE_STYLE_LIVE)$/i.test(text)) return "live";
      if (/^(?:UPCOMING|PREMIERE|BADGE_STYLE_TYPE_UPCOMING|THUMBNAIL_BADGE_STYLE_UPCOMING)$/i.test(text)) return "upcoming";
      return "";
    };
    const domStates = new Set();
    for (const badge of Array.from(card.querySelectorAll(UPCOMING_STREAM_BADGE_SELECTOR)).slice(0, 24)) {
      let visible;
      for (const value of [badge.getAttribute("overlay-style"), getElementText(badge), badge.getAttribute("aria-label")]) {
        const state = badgeState(value);
        if (state && (visible ??= isCardEvidence(badge, card))) domStates.add(state);
      }
    }
    const archived = text => /^(?:Streamed|Premiered)\s+(?:\d|yesterday\b|on\b)/i.test(text);
    const scheduled = text => /^Scheduled for\b/i.test(text) || /^Premieres?\s+(?:in\b|on\b|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b|\d)/i.test(text) ||
      (/\bNotify me\b/i.test(text) && /\b(?:waiting|scheduled)\b/i.test(text));
    // Ordinary dates and view counts need no visibility or layout reads.
    // A visible archive label still overrides every live or upcoming badge.
    const candidates = (fields ? fields.filter(field => field.matches(STREAM_METADATA_SELECTOR)) :
      Array.from(card.querySelectorAll(STREAM_METADATA_SELECTOR))).slice(0, 16);
    let upcoming = false, waiting = false;
    for (const field of candidates) {
      const text = getElementText(field);
      if (archived(text)) {
        if (isCardEvidence(field, card)) return "";
      } else if (!domStates.size && !upcoming) {
        if (scheduled(text)) upcoming = isCardEvidence(field, card);
        else if (!waiting && /^\d[\d.,]*\s*[KM]?\s+waiting$/i.test(text)) waiting = isCardEvidence(field, card);
      }
    }
    if (domStates.size) return domStates.size === 1 ? [...domStates][0] : "";
    if (upcoming) return "upcoming";
    if (waiting &&
        Array.from(card.querySelectorAll('button, [role="button"]')).slice(0, 12).some(button =>
          visibleCardField(button, card) && (/^Notify me$/i.test(getElementText(button)) || /^Notify me$/i.test(button.getAttribute('aria-label') || '')))) return "upcoming";
    const textOf = value => typeof value === "string" ? value : value?.simpleText || value?.content ||
      (Array.isArray(value?.runs) ? value.runs.slice(0, 8).map(run => run?.text || "").join("") : "");
    const models = new Set();
    const nodes = [card, ...Array.from(card.querySelectorAll("ytd-rich-grid-media, yt-lockup-view-model, yt-lockup-view-model-wiz")).slice(0, 4)];
    for (const node of nodes) {
      try {
        const controller = node.polymerController || node.getPolymerController?.();
        const component = typeof node.componentProps?.data === "function" ? node.componentProps.data() : null;
        for (const model of [node.data, node.__data?.data, controller?.data, controller?.__data?.data, component]) {
          if (!model || typeof model !== "object") continue;
          models.add(model);
          for (const nested of [model.videoRenderer, model.compactVideoRenderer, model.gridVideoRenderer, model.lockupViewModel,
            model.content?.videoRenderer, model.content?.richItemRenderer?.content?.videoRenderer]) {
            if (nested && typeof nested === "object") models.add(nested);
          }
        }
      } catch { /* Missing/private renderer state must leave native DOM detection available. */ }
    }
    const modelStates = new Set();
    let archivedModel = false;
    for (const model of [...models].slice(0, 30)) {
      archivedModel ||= archived(textOf(model.publishedTimeText));
      if (model.isLiveNow === true) modelStates.add("live");
      if (model.upcomingEventData && typeof model.upcomingEventData === "object") modelStates.add("upcoming");
      if (scheduled(textOf(model.publishedTimeText))) modelStates.add("upcoming");
      const rows = model.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows ||
        model.metadata?.contentMetadataViewModel?.metadataRows;
      for (const row of Array.isArray(rows) ? rows.slice(0, 4) : []) {
        for (const part of Array.isArray(row?.metadataParts) ? row.metadataParts.slice(0, 5) : []) {
          if (part?.text?.commandRuns?.length || part?.navigationEndpoint) continue;
          archivedModel ||= archived(textOf(part?.text));
          if (scheduled(textOf(part?.text))) modelStates.add("upcoming");
        }
      }
      for (const badge of Array.isArray(model.badges) ? model.badges.slice(0, 8) : []) {
        const state = badgeState(badge?.metadataBadgeRenderer?.style);
        if (state) modelStates.add(state);
      }
      const overlays = model.thumbnailOverlays || model.contentImage?.thumbnailViewModel?.overlays;
      for (const overlay of Array.isArray(overlays) ? overlays.slice(0, 8) : []) {
        const state = badgeState(overlay?.thumbnailOverlayTimeStatusRenderer?.style);
        if (state) modelStates.add(state);
        const badges = overlay?.thumbnailOverlayBadgeViewModel?.thumbnailBadges;
        for (const badge of Array.isArray(badges) ? badges.slice(0, 8) : []) {
          const value = badge?.thumbnailBadgeViewModel;
          for (const candidate of [value?.badgeStyle, textOf(value?.text)]) {
            const current = badgeState(candidate);
            if (current) modelStates.add(current);
          }
        }
      }
    }
    return !archivedModel && modelStates.size === 1 ? [...modelStates][0] : "";
  }

  function setCardHidden(container, datasetKey, hidden) {
    if (hidden) {
      if (container.dataset[datasetKey] !== "1") {
        container.dataset[datasetKey] = "1";
      }
    } else if (container.dataset[datasetKey] === "1") {
      delete container.dataset[datasetKey];
    } else {
      return;
    }

  }

  function hideMatchingCards(root, enabled, selector, datasetKey, predicate) {
    const attribute = CARD_HIDE_ATTRIBUTES[datasetKey];
    const markerSelector = attribute ? `[${attribute}="1"]` : "";
    // Disabled filters only need to release cards they previously marked.
    // Scanning ordinary cards here repeats work on every feed mutation even
    // when the corresponding preference (or route profile) is switched off.
    const candidates = enabled
      ? collectMatchingElements(root, selector)
      : new Set();

    if (markerSelector) {
      collectMatchingElements(root, markerSelector).forEach((card) =>
        candidates.add(card),
      );
      const rootElement =
        root?.nodeType === Node.ELEMENT_NODE ? root : null;
      const closestMarkedCard = rootElement?.closest?.(markerSelector);
      if (closestMarkedCard) {
        candidates.add(closestMarkedCard);
      }
    }

    if (!enabled) {
      candidates.forEach((card) => setCardHidden(card, datasetKey, false));
      return;
    }

    // A recycled lockup may also carry a marker from when it stood alone.
    // Inspect the whole renderer once, including its nested model and siblings.
    const containers = new Set();
    for (const card of candidates) {
      const container = closestElement(card, FEED_CARD_CONTAINER_SELECTOR) ||
        closestElement(card, UPCOMING_STREAM_SCAN_SELECTOR) || card;
      if (container !== card) setCardHidden(card, datasetKey, false);
      containers.add(container);
    }
    for (const container of containers) {
      setCardHidden(container, datasetKey, predicate(container));
    }
  }

  // Keep evidence local to one synchronous feed pass. YouTube reuses cards.
  function streamState(card, pass) {
    if (!pass.states.has(card)) {
      if (pass.paid) pass.fields.set(card, Array.from(card.querySelectorAll(PAY_TO_WATCH_TEXT_SELECTOR)));
      pass.states.set(card, getStreamCardState(card, pass.fields.get(card)));
    }
    return pass.states.get(card);
  }

  function hideUpcomingStreams(root, pass) {
    hideMatchingCards(root, CONFIG.hideUpcomingStreams && isFeedFilterEnabled("upcomingStreams"),
      UPCOMING_STREAM_SCAN_SELECTOR, "ytpplUpcomingHidden", card => streamState(card, pass) === "upcoming");
  }

  function hideLiveVideos(root, pass) {
    hideMatchingCards(root, CONFIG.hideLiveVideos && isFeedFilterEnabled("liveVideos"),
      UPCOMING_STREAM_SCAN_SELECTOR, "ytpplLiveHidden", card => streamState(card, pass) === "live");
  }

  function hasPayToWatchText(card, fields) {
    const candidates = new Set();
    if (card.matches(PAY_TO_WATCH_TEXT_SELECTOR)) {
      candidates.add(card);
    }
    (fields || card.querySelectorAll(PAY_TO_WATCH_TEXT_SELECTOR))
      .forEach((el) => candidates.add(el));

    return Array.from(candidates).some((el) => {
      const text = el.id === "metadata-line" || el.localName === "ytd-video-meta-block"
        ? Array.from(el.childNodes).filter(node => node.nodeType === Node.TEXT_NODE)
            .map(node => node.textContent).join(" ").trim()
        : getElementText(el);
      const label = el.getAttribute("aria-label") || "";
      return (/^Pay to watch$/i.test(text) || /^Pay to watch$/i.test(label.trim())) && isCardEvidence(el, card);
    });
  }

  function isPayToWatchCard(card, fields) {
    if (!card || isExcludedSurface(card, true)) {
      return false;
    }
    return hasPayToWatchText(card, fields);
  }

  function hidePayToWatchCards(root, pass) {
    hideMatchingCards(
      root,
      pass.paid,
      PAY_TO_WATCH_SCAN_SELECTOR,
      "ytpplPayToWatchHidden",
      card => isPayToWatchCard(card, pass.fields.get(card)),
    );
  }

  // YouTube uses several thumbnail progress renderers; keep this layered from
  // explicit values to measured width.
  function parsePercentFromText(text) {
    const match = String(text || "").match(/\b(\d+(?:\.\d+)?)\s*%/);
    return match ? Number(match[1]) : null;
  }

  function parseScaleXPercent(text) {
    const match = String(text || "").match(/scaleX\((\d*\.?\d+)\)/i);
    if (!match) {
      return null;
    }

    const value = Number(match[1]);
    if (!Number.isFinite(value)) {
      return null;
    }

    return value <= 1 ? value * 100 : value;
  }

  function parseProgressValue(value, max = 100) {
    if (value === null || value === "") {
      return null;
    }

    const number = Number(value);
    const maximum = Number(max) || 100;
    if (!Number.isFinite(number) || number < 0 || maximum <= 0) {
      return null;
    }

    return clamp((number / maximum) * 100, 0, 100);
  }

  function getAttributeProgressPercent(el) {
    const value = parseProgressValue(
      el.getAttribute("aria-valuenow"),
      el.getAttribute("aria-valuemax"),
    );
    if (value !== null) {
      return value;
    }

    return parseProgressValue(el.getAttribute("value"), el.getAttribute("max"));
  }

  const measuredFills = new WeakMap();
  function getWatchedProgressPercent(progressEl, card, visualOnly) {
    const candidates = [progressEl, ...progressEl.querySelectorAll(WATCHED_PROGRESS_VALUE_SELECTOR)]
      .filter(node => visibleCardField(node, card, visualOnly));
    for (const node of candidates) {
      const value = getAttributeProgressPercent(node);
      if (value !== null) return value;
    }
    for (const node of candidates) {
      const label = parsePercentFromText([node.getAttribute("aria-label"), node.getAttribute("title")].join(" "));
      if (label !== null) return label;
    }
    const fill = candidates.find(node => node.matches(WATCHED_PROGRESS_VALUE_SELECTOR) &&
      !node.querySelector(WATCHED_PROGRESS_VALUE_SELECTOR));
    if (!fill) return null;
    const scale = parseScaleXPercent(fill.style.transform);
    const width = parsePercentFromText(fill.style.width);
    if (width !== null) return width * (scale ?? 100) / 100;
    const parentWidth = fill.parentElement?.getBoundingClientRect().width;
    const key = [card.querySelector('a[href*="/watch"], a[href*="/shorts/"]')?.getAttribute("href"),
      card.getAttribute("video-id"), fill.className, fill.getAttribute("style")].join("|");
    if (parentWidth) {
      // Bounding boxes include CSS transforms. Never multiply the scale twice.
      const value = clamp(fill.getBoundingClientRect().width / parentWidth * 100, 0, 100);
      measuredFills.set(fill, { key, value });
      return value;
    }
    const cached = measuredFills.get(fill);
    return card.dataset.ytpplWatchedHidden && cached?.key === key ? cached.value : scale;
  }

  function isWatchedVideoCard(card) {
    return !!card && !isExcludedSurface(card, true) && meetsWatchedThreshold(card, true);
  }

  // Home thumbnails can be excluded from the accessibility tree while their progress is painted.
  // Keep the stricter metadata checks for the separate autoplay guard.
  function meetsWatchedThreshold(card, visualOnly = false) {
    const threshold = clamp(CONFIG.watchedVideoThresholdPercent, 1, 100);
    return Array.from(card.querySelectorAll(WATCHED_PROGRESS_SELECTOR)).some(progressEl => {
      if (progressEl.parentElement?.closest(WATCHED_PROGRESS_SELECTOR)) return false;
      if (progressEl.closest("ytd-video-preview, #inline-preview-player, .html5-video-player")) return false;
      const progress = getWatchedProgressPercent(progressEl, card, visualOnly);
      return progress !== null && progress >= threshold;
    });
  }

  function installWatchedAutoplayGuard() {
    // Only remember completions in this document. Never fetch or persist history.
    const completed = new Set();
    let timer;
    const stop = () => clearTimeout(timer);
    const watchId = link => {
      try {
        const url = new URL(link.href, location.href);
        const id = url.searchParams.get("v");
        return url.origin === location.origin && url.pathname === "/watch" &&
          !url.searchParams.has("list") && /^[\w-]{11}$/.test(id || "") ? id : "";
      } catch { return ""; }
    };
    function watched(owner, id) {
      if (completed.has(id)) return true;
      for (const link of owner.querySelectorAll('#related a[href*="/watch"]')) {
        if (watchId(link) !== id) continue;
        const card = link.closest(WATCHED_VIDEO_SCAN_SELECTOR);
        if (card && !card.closest("[hidden], [inert]") && meetsWatchedThreshold(card)) return true;
      }
      return false;
    }

    document.addEventListener("ended", event => {
      const video = event.target;
      if (!video.matches?.("video.html5-main-video") || location.pathname !== "/watch") return;
      const current = getVideoMirrorRouteId();
      const player = video.closest("#movie_player");
      if (!player || player.closest("ytd-miniplayer") || player.matches(".ad-showing, .ad-interrupting")) return;
      stop();
      let attempt = 0;
      function check() {
        if (dynamicNavigationPending || videoMirrorPageSuspended || !video.ended ||
            location.pathname !== "/watch" || getVideoMirrorRouteId() !== current ||
            new URLSearchParams(location.search).has("list") || player.matches(".ad-showing, .ad-interrupting")) return;
        const target = getVideoMirrorTarget(current);
        if (target?.video !== video) return;
        try {
          if (player.getPlaylist?.()?.length || player.getVideoData?.()?.list ||
              target.owner.querySelector("ytd-playlist-panel-renderer:not([hidden]) ytd-playlist-panel-video-renderer")) return;
        } catch { return; }
        if (!attempt) {
          completed.add(current);
          if (completed.size > 100) completed.delete(completed.values().next().value);
        }
        const cancel = player.querySelector(".ytp-autonav-endscreen-upnext-cancel-button, .ytp-upnext-cancel-button");
        if (cancel && !cancel.disabled && !cancel.closest('[hidden], [aria-hidden="true"]') &&
            cancel.getClientRects().length && getComputedStyle(cancel).visibility === "visible") {
          const links = player.querySelectorAll("a.ytp-next-button[href], a.ytp-autonav-endscreen-upnext-button[href], a.ytp-upnext-autoplay-icon[href]");
          const ids = new Set(Array.from(links, watchId));
          if (ids.size === 1) {
            const id = [...ids][0];
            if (id && watched(target.owner, id)) {
              cancel.click();
              return;
            }
          }
        }
        // YouTube may mount the countdown after ended. No steady playback polling.
        const delay = [50, 150, 350, 750, 1200][attempt++];
        if (delay) timer = setTimeout(check, delay);
      }
      check();
    }, true);
    window.addEventListener("yt-navigate-start", stop, true);
    window.addEventListener("pagehide", stop, true);
  }

  function hideWatchedVideos(root = document) {
    if (isHistoryPath()) {
      hideMatchingCards(
        root,
        false,
        WATCHED_VIDEO_SCAN_SELECTOR,
        "ytpplWatchedHidden",
        isWatchedVideoCard,
      );
      return;
    }

    hideMatchingCards(
      root,
      CONFIG.hideWatchedVideos && isFeedFilterEnabled("watchedVideos"),
      WATCHED_VIDEO_SCAN_SELECTOR,
      "ytpplWatchedHidden",
      isWatchedVideoCard,
    );
  }

  function clearLegacyHiddenWatchActionButtons(root = document) {
    if (legacyActionHiddenCleared) {
      return;
    }

    legacyActionHiddenCleared = true;
    clearHiddenWatchActionItems(root);
  }

  function clearHiddenWatchActionItems(root = document) {
    collectMatchingElements(root, WATCH_ACTION_HIDDEN_SELECTOR).forEach(
      (actionElement) => setWatchActionHidden(actionElement, false),
    );
  }

  function createRestoredActionIcon(restoredClassName, pathData) {
    const icon = document.createElement("div");
    icon.className = [
      "ytSpecButtonShapeNextIcon",
      "ytSpecButtonShapeNextElevatedContent",
      restoredClassName,
    ].join(" ");
    icon.setAttribute("aria-hidden", "true");

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("focusable", "false");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathData);
    svg.appendChild(path);
    icon.appendChild(svg);

    return icon;
  }

  function createRestoredLikeIcon() {
    return createRestoredActionIcon(
      RESTORED_LIKE_ICON_CLASS,
      "M14 9V5a2 2 0 0 0-2-2l-4 7v11h9.5a2 2 0 0 0 1.92-1.44l2.33-8A2 2 0 0 0 19.83 9H14ZM8 21H5.3A2.3 2.3 0 0 1 3 18.7v-6.4A2.3 2.3 0 0 1 5.3 10H8",
    );
  }

  function createRestoredDislikeIcon() {
    return createRestoredActionIcon(
      RESTORED_DISLIKE_ICON_CLASS,
      "M10 15v4a2 2 0 0 0 2 2l4-7V3H6.5a2 2 0 0 0-1.92 1.44l-2.33 8A2 2 0 0 0 4.17 15H10ZM16 3h2.7A2.3 2.3 0 0 1 21 5.3v6.4a2.3 2.3 0 0 1-2.3 2.3H16",
    );
  }

  function createRydTextContainer(text) {
    const source = document.querySelector(RYD_LIKE_TEXT_SELECTOR);
    const textContainer = source
      ? source.cloneNode(true)
      : document.createElement("div");

    if (!source) {
      textContainer.className = [
        "ytSpecButtonShapeNextButtonTextContent",
        "ytSpecButtonShapeNextElevatedContent",
      ].join(" ");
    }

    textContainer.textContent = text || "";
    return textContainer;
  }

  function removeDirectTextNodes(el) {
    Array.from(el.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        node.remove();
      }
    });
  }

  function applyRydIconLeadingClasses(button) {
    const iconButtonClasses = [
      "ytSpecButtonShapeNextIconButton",
      "yt-spec-button-shape-next--icon-button",
    ];
    const iconLeadingClasses = [
      "ytSpecButtonShapeNextIconLeading",
      "yt-spec-button-shape-next--icon-leading",
    ];

    if (
      iconButtonClasses.some((className) =>
        button.classList.contains(className),
      )
    ) {
      button.classList.remove(...iconButtonClasses);
    }
    if (
      iconLeadingClasses.some(
        (className) => !button.classList.contains(className),
      )
    ) {
      button.classList.add(...iconLeadingClasses);
    }
  }

  function hasRydIconGraphic(icon) {
    return (
      Array.from(icon.querySelectorAll("path")).some((path) =>
        getNormalisedLabel(path.getAttribute("d")),
      ) ||
      Array.from(icon.querySelectorAll("use")).some((use) =>
        getNormalisedLabel(
          use.getAttribute("href") || use.getAttribute("xlink:href"),
        ),
      ) ||
      Boolean(
        icon.querySelector("polygon[points], polyline[points], circle, rect"),
      )
    );
  }

  function hasRenderedRydIcon(icon) {
    const style = getComputedStyle(icon);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity) === 0
    ) {
      return false;
    }

    const rect = icon.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isUsableRydIcon(icon) {
    return hasRydIconGraphic(icon) && hasRenderedRydIcon(icon);
  }

  function setEmptyRydIconState(icon, empty) {
    if (empty) {
      if (icon.getAttribute(EMPTY_RYD_ICON_ATTRIBUTE) !== "1") {
        icon.setAttribute(EMPTY_RYD_ICON_ATTRIBUTE, "1");
      }
      return;
    }

    if (icon.getAttribute(EMPTY_RYD_ICON_ATTRIBUTE) === "1") {
      icon.removeAttribute(EMPTY_RYD_ICON_ATTRIBUTE);
    }
  }

  function ensureRydButtonIcon(button, createIcon, restoredClassName) {
    const restoredIcon = button.querySelector(`.${restoredClassName}`);
    if (restoredIcon) {
      setEmptyRydIconState(restoredIcon, false);
      return;
    }

    const nativeIcons = Array.from(button.querySelectorAll(RYD_ICON_SELECTOR));
    const hasUsableNativeIcon = nativeIcons.some((icon) => {
      const isRestoredIcon = icon.matches(
        `.${RESTORED_LIKE_ICON_CLASS}, .${RESTORED_DISLIKE_ICON_CLASS}`,
      );
      const isUsable = !isRestoredIcon && isUsableRydIcon(icon);
      setEmptyRydIconState(icon, !isUsable);
      return isUsable;
    });

    if (!hasUsableNativeIcon) {
      button.insertBefore(createIcon(), button.firstChild);
    }
  }

  function skipRydButton(button) {
    // Comments reuse the watch button IDs and may paint their own icons later.
    return !button || closestElement(button, EXCLUDED_SURFACE_SELECTOR) ||
      closestElement(button, ".ytp-fullscreen-quick-actions, yt-player-quick-action-buttons, ytd-comments, ytd-comment-thread-renderer, ytd-comment-engagement-bar, ytd-comment-view-model, yt-comment-view-model, ytd-comment-renderer");
  }

  function normaliseRydLikeButton(button) {
    if (skipRydButton(button)) return;

    const hasText =
      button.querySelector(RYD_TEXT_CONTAINER_SELECTOR) ||
      getNormalisedLabel(button.innerText);

    ensureRydButtonIcon(
      button,
      createRestoredLikeIcon,
      RESTORED_LIKE_ICON_CLASS,
    );
    if (hasText) {
      applyRydIconLeadingClasses(button);
    }
  }

  function normaliseRydDislikeButton(button) {
    if (skipRydButton(button)) return;

    const existingText = getNormalisedLabel(Array.from(button.childNodes)
      .filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join(" "));
    let textContainer = button.querySelector(RYD_TEXT_CONTAINER_SELECTOR);
    if (textContainer && textContainer.matches("button")) {
      textContainer = null;
    }

    ensureRydButtonIcon(
      button,
      createRestoredDislikeIcon,
      RESTORED_DISLIKE_ICON_CLASS,
    );

    if (!textContainer && existingText) {
      button.appendChild(createRydTextContainer(existingText));
      removeDirectTextNodes(button);
    }

    applyRydIconLeadingClasses(button);
  }

  function hasRydLikeButtonLabel(button) {
    return getWatchActionLabels(button).some((label) => {
      return (
        /^(?:Like|Unlike)\b/i.test(label) ||
        /\bI like\b/i.test(label) ||
        /\bLike this\b/i.test(label)
      );
    });
  }

  function normaliseReturnYoutubeLikeButtons(root = document) {
    const buttons = collectMatchingElements(root, RYD_LIKE_BUTTON_SELECTOR);
    collectMatchingElements(root, RYD_WATCH_ACTION_BUTTON_SELECTOR).forEach(
      (button) => {
        if (hasRydLikeButtonLabel(button)) {
          buttons.add(button);
        }
      },
    );

    buttons.forEach(normaliseRydLikeButton);
  }

  function normaliseReturnYoutubeDislikeButtons(root = document) {
    collectMatchingElements(root, RYD_DISLIKE_BUTTON_SELECTOR).forEach(
      normaliseRydDislikeButton,
    );
  }

  function getNormalisedLabel(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getWatchActionLabels(actionElement) {
    const labelledElements = new Set([actionElement]);
    actionElement
      .querySelectorAll("button, [aria-label], [title]")
      .forEach((el) => labelledElements.add(el));

    const labels = [];
    labelledElements.forEach((el) => {
      labels.push(el.getAttribute("aria-label"));
      labels.push(el.getAttribute("title"));
    });
    labels.push(actionElement.innerText);
    labels.push(getElementText(actionElement));

    return labels.map(getNormalisedLabel).filter(Boolean);
  }

  function isPreservedWatchActionButton(buttonModel) {
    return Boolean(
      buttonModel.matches(WATCH_ACTION_PRESERVE_SELECTOR) ||
      closestElement(buttonModel, WATCH_ACTION_PRESERVE_SELECTOR),
    );
  }

  function isWatchActionMatch(actionElement, label, labels = getWatchActionLabels(actionElement)) {
    const normalisedLabel = label.toLowerCase();

    return labels.some((candidate) => {
      const normalisedCandidate = candidate.toLowerCase();
      return (
        normalisedCandidate === normalisedLabel ||
        normalisedCandidate.startsWith(`${normalisedLabel} `)
      );
    });
  }

  function setWatchActionHidden(actionElement, hidden) {
    if (hidden) {
      if (
        actionElement.dataset[WATCH_ACTION_HIDDEN_DATASET_KEY] !==
        WATCH_ACTION_HIDDEN_VALUE
      ) {
        actionElement.dataset[WATCH_ACTION_HIDDEN_DATASET_KEY] =
          WATCH_ACTION_HIDDEN_VALUE;
      }
      if (!actionElement.hidden) {
        actionElement.hidden = true;
      }
      return;
    }

    if (
      actionElement.dataset[WATCH_ACTION_HIDDEN_DATASET_KEY] !==
      WATCH_ACTION_HIDDEN_VALUE
    ) {
      return;
    }

    delete actionElement.dataset[WATCH_ACTION_HIDDEN_DATASET_KEY];
    if (actionElement.hidden) {
      actionElement.hidden = false;
    }
  }

  function getWatchActionMenuItemContainer(menuItem) {
    return (
      closestElement(menuItem, WATCH_ACTION_MENU_ITEM_RENDERER_SELECTOR) ||
      closestElement(menuItem, WATCH_ACTION_MENU_ITEM_FALLBACK_SELECTOR) ||
      menuItem
    );
  }

  function isConfiguredWatchActionMatch(actionElement, readLabels, rules = WATCH_ACTION_BUTTON_RULES) {
    let labels;
    return rules.some(({ configKey, label }) => {
      if (!CONFIG[configKey]) return false;
      labels ||= readLabels ? readLabels() : getWatchActionLabels(actionElement);
      return isWatchActionMatch(actionElement, label, labels);
    });
  }

  function isConfiguredInlineWatchActionMatch(actionElement, readLabels) {
    return isConfiguredWatchActionMatch(actionElement, readLabels, WATCH_ACTION_INLINE_BUTTON_RULES);
  }

  function hideWatchActionButtons(root = document) {
    collectMatchingElements(root, WATCH_ACTION_BUTTON_SELECTOR).forEach(
      (buttonModel) => {
        if (isPreservedWatchActionButton(buttonModel)) {
          setWatchActionHidden(buttonModel, false);
          return;
        }

        // Labels are stable only within this synchronous row reconciliation.
        // Share its lazy read across menu rules and the inline Save rule.
        let labels;
        const readLabels = () => (labels ||= getWatchActionLabels(buttonModel));
        setWatchActionHidden(
          buttonModel,
          isConfiguredWatchActionMatch(buttonModel, readLabels) ||
            isConfiguredInlineWatchActionMatch(buttonModel, readLabels),
        );
      },
    );
  }

  function hideWatchActionMenuItems(root = document) {
    if (!isWatchPath()) {
      // YouTube reuses popup menu elements between SPA routes. Remove this
      // script's watch-page marker before a recycled item becomes a feed action.
      clearHiddenWatchActionItems(root);
      return;
    }

    const menuItems = new Set();
    collectMatchingElements(root, WATCH_ACTION_MENU_ITEM_SELECTOR).forEach(
      (menuItem) => {
        menuItems.add(getWatchActionMenuItemContainer(menuItem));
      },
    );

    menuItems.forEach((menuItem) => {
      setWatchActionHidden(menuItem, isConfiguredWatchActionMatch(menuItem));
    });
  }

  function getPreviousNonWhitespaceSibling(node) {
    let previous = node && node.previousSibling;
    while (
      previous &&
      previous.nodeType === Node.TEXT_NODE &&
      !previous.textContent.trim()
    ) {
      previous = previous.previousSibling;
    }

    return previous;
  }

  function removeTrailingBreakAfter(node) {
    let next = node && node.nextSibling;
    const blankTextNodes = [];
    while (
      next &&
      next.nodeType === Node.TEXT_NODE &&
      !next.textContent.trim()
    ) {
      blankTextNodes.push(next);
      next = next.nextSibling;
    }

    if (
      next &&
      next.nodeType === Node.ELEMENT_NODE &&
      ["BR", "WBR"].includes(next.tagName)
    ) {
      blankTextNodes.forEach((textNode) => textNode.remove());
      next.remove();
    }
  }

  function collapseDuplicateBreakBefore(node) {
    const previous = getPreviousNonWhitespaceSibling(node);
    const previousPrevious = getPreviousNonWhitespaceSibling(previous);

    if (
      previous &&
      previousPrevious &&
      previous.nodeType === Node.ELEMENT_NODE &&
      previousPrevious.nodeType === Node.ELEMENT_NODE &&
      ["BR", "WBR"].includes(previous.tagName) &&
      ["BR", "WBR"].includes(previousPrevious.tagName)
    ) {
      previous.remove();
    }
  }

  function removeHashtagOnlyRowBreaks(node) {
    removeTrailingBreakAfter(node);
    collapseDuplicateBreakBefore(node);
  }

  function isEmptyHashtagWrapper(el) {
    return (
      el &&
      el.nodeType === Node.ELEMENT_NODE &&
      !el.matches(HASHTAG_EMPTY_ANCESTOR_STOP_SELECTOR) &&
      !getElementText(el) &&
      !el.querySelector(
        [
          "a:not([data-ytppl-hashtag-removed])",
          "button",
          "img",
          "svg",
          "video",
        ].join(","),
      )
    );
  }

  function removeEmptyHashtagWrappers(startEl) {
    let el = startEl;
    while (isEmptyHashtagWrapper(el)) {
      const parent = el.parentElement;
      removeHashtagOnlyRowBreaks(el);
      el.remove();
      el = parent;
    }
  }

  function removeHashtagLink(link) {
    // YouTube reuses the title's formatted-string nodes between videos. Removing
    // a title run breaks its retained bindings and can also feed DeArrow a suffix.
    if (
      !link ||
      link.closest("h1") ||
      link.dataset.ytpplHashtagRemoved === "1"
    ) {
      return;
    }

    const parent = link.parentElement;
    link.dataset.ytpplHashtagRemoved = "1";
    removeHashtagOnlyRowBreaks(link);
    link.remove();
    removeEmptyHashtagWrappers(parent);
  }

  function cleanHashtagText(text) {
    const outputLines = [];
    let removedHashtagOnlyLine = false;

    String(text || "")
      .split(/\r?\n/)
      .forEach((line) => {
        if (HASHTAG_ONLY_LINE_PATTERN.test(line)) {
          removedHashtagOnlyLine = true;
          return;
        }

        const cleanedLine = line
          .replace(HASHTAG_TEXT_PATTERN, "$1")
          .replace(/[ \t]{2,}/g, " ")
          .trimEnd();

        if (!cleanedLine.trim()) {
          if (!removedHashtagOnlyLine) {
            outputLines.push(cleanedLine);
          }
          return;
        }

        if (
          removedHashtagOnlyLine &&
          outputLines.length &&
          !outputLines[outputLines.length - 1].trim()
        ) {
          outputLines.pop();
        }

        outputLines.push(cleanedLine);
        removedHashtagOnlyLine = false;
      });

    if (
      removedHashtagOnlyLine &&
      outputLines.length &&
      !outputLines[outputLines.length - 1].trim()
    ) {
      outputLines.pop();
    }

    return outputLines.join("\n").trimEnd();
  }

  function removeHashtagTextNode(node) {
    if (!node || !HASHTAG_TEXT_TEST_PATTERN.test(node.textContent || "")) {
      return;
    }

    const cleanedText = cleanHashtagText(node.textContent);
    if (cleanedText) {
      node.textContent = cleanedText;
      return;
    }

    const parent = node.parentElement;
    removeHashtagOnlyRowBreaks(node);
    node.remove();
    removeEmptyHashtagWrappers(parent);
  }

  function removeHashtagText(root = document) {
    collectDescriptionTextRoots(root).forEach((container) => {
      const textNodes = [];
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            return HASHTAG_TEXT_TEST_PATTERN.test(node.textContent || "")
              ? NodeFilter.FILTER_ACCEPT
              : NodeFilter.FILTER_REJECT;
          },
        },
      );

      while (walker.nextNode()) {
        textNodes.push(walker.currentNode);
      }

      textNodes.forEach(removeHashtagTextNode);
    });
  }

  function isDescriptionBreakElement(node) {
    return (
      node &&
      node.nodeType === Node.ELEMENT_NODE &&
      ["BR", "WBR"].includes(node.tagName)
    );
  }

  function isDescriptionSeparatorTextNode(node) {
    const text = node && node.textContent;
    return (
      node &&
      node.nodeType === Node.TEXT_NODE &&
      DESCRIPTION_SEPARATOR_TEXT_ONLY_PATTERN.test(text || "") &&
      (DESCRIPTION_SEPARATOR_TEXT_PATTERN.test(text || "") ||
        text.includes("\u00a0"))
    );
  }

  function isDescriptionWhitespaceOnlyElement(node) {
    return (
      node &&
      node.nodeType === Node.ELEMENT_NODE &&
      !isDescriptionBreakElement(node) &&
      !closestElement(node, DESCRIPTION_CONTROL_SELECTOR) &&
      DESCRIPTION_SEPARATOR_TEXT_ONLY_PATTERN.test(node.textContent || "") &&
      !node.querySelector("a[href], button, img, svg, video, yt-img-shadow")
    );
  }

  function isDescriptionLineSeparatorNode(node) {
    return (
      (node &&
        node.nodeType === Node.ELEMENT_NODE &&
        node.tagName === "BR") ||
      (node &&
        DESCRIPTION_SEPARATOR_TEXT_PATTERN.test(node.textContent || ""))
    );
  }

  function isDescriptionWhitespaceTextNode(node) {
    return (
      node &&
      node.nodeType === Node.TEXT_NODE &&
      DESCRIPTION_SEPARATOR_TEXT_ONLY_PATTERN.test(node.textContent || "")
    );
  }

  function isDescriptionSeparatorNode(node) {
    return (
      isDescriptionBreakElement(node) ||
      isDescriptionSeparatorTextNode(node) ||
      (isDescriptionWhitespaceOnlyElement(node) &&
        (isDescriptionLineSeparatorNode(node) ||
          node.textContent.includes("\u00a0")))
    );
  }

  function getDescriptionSeparatorBreakCount(node) {
    const text = node && node.textContent;
    if (!node) {
      return 0;
    }

    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "BR") {
      return 1;
    }

    const lineBreaks = String(text || "").match(/\r\n|\r|\n/g);
    if (lineBreaks) {
      return lineBreaks.length;
    }

    const nbspMatches = String(text || "").match(/\u00a0/g);
    return nbspMatches ? nbspMatches.length : 0;
  }

  function getDescriptionSeparatorReplacement(separatorRun) {
    const breakCount = separatorRun.reduce(
      (count, node) => count + getDescriptionSeparatorBreakCount(node),
      0,
    );
    const hasLineBreak = separatorRun.some(isDescriptionLineSeparatorNode);

    if (!hasLineBreak && breakCount < 2) {
      return null;
    }

    return breakCount > 1 ? "\n\n" : "\n";
  }

  function hasMeaningfulDescriptionNode(node) {
    if (!node || closestElement(node, DESCRIPTION_CONTROL_SELECTOR)) {
      return false;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.textContent.replace(/\u00a0/g, " ").trim());
    }

    if (node.nodeType !== Node.ELEMENT_NODE || isDescriptionBreakElement(node)) {
      return false;
    }

    return Boolean(
      getElementText(node) ||
        node.querySelector("a[href], img, video, yt-img-shadow"),
    );
  }

  function cleanDescriptionBlankLineText(text) {
    return String(text || "").replace(
      DESCRIPTION_REPEATED_BLANK_LINE_PATTERN,
      "\n\n",
    );
  }

  function normaliseDescriptionBlankLineTextNode(node) {
    if (!node || isDescriptionSeparatorTextNode(node)) {
      return;
    }

    const text = node.textContent || "";
    const cleanedText = cleanDescriptionBlankLineText(text);
    if (cleanedText !== text) {
      node.textContent = cleanedText;
    }
  }

  function normaliseDescriptionKeptSeparator(node, replacementText) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent !== replacementText) {
        node.textContent = replacementText;
      }
      return node;
    }

    if (isDescriptionWhitespaceOnlyElement(node)) {
      const onlyChild = node.firstChild;
      const alreadyNormalised =
        node.childNodes.length === 1 &&
        onlyChild.nodeType === Node.TEXT_NODE &&
        onlyChild.textContent === replacementText;

      if (!alreadyNormalised) {
        node.textContent = replacementText;
      }
      return node;
    }

    if (!node.parentNode) {
      return node;
    }

    const textNode = document.createTextNode(replacementText);
    node.parentNode.insertBefore(textNode, node);
    node.remove();
    return textNode;
  }

  function normaliseDescriptionSeparatorRun(separatorRun, keepOne) {
    if (!separatorRun.length) {
      return;
    }

    const keeper =
      separatorRun.find(isDescriptionLineSeparatorNode) || separatorRun[0];

    if (keepOne) {
      const replacementText =
        getDescriptionSeparatorReplacement(separatorRun);
      if (replacementText) {
        normaliseDescriptionKeptSeparator(keeper, replacementText);
      }
    } else {
      keeper.remove();
    }

    separatorRun.forEach((node) => {
      if (node !== keeper) {
        node.remove();
      }
    });
  }

  function normaliseDescriptionChildSeparators(parent) {
    let separatorRun = [];
    let seenContent = false;

    Array.from(parent.childNodes).forEach((node) => {
      if (
        isDescriptionSeparatorNode(node) ||
        (separatorRun.length &&
          (isDescriptionWhitespaceTextNode(node) ||
            isDescriptionWhitespaceOnlyElement(node)))
      ) {
        separatorRun.push(node);
        return;
      }

      normaliseDescriptionSeparatorRun(
        separatorRun,
        seenContent && hasMeaningfulDescriptionNode(node),
      );
      separatorRun = [];

      if (
        node.nodeType === Node.ELEMENT_NODE &&
        !closestElement(node, DESCRIPTION_CONTROL_SELECTOR)
      ) {
        normaliseDescriptionChildSeparators(node);
      }

      if (hasMeaningfulDescriptionNode(node)) {
        seenContent = true;
      }
    });

    normaliseDescriptionSeparatorRun(separatorRun, false);
  }

  function normaliseDescriptionBlankRows(root = document) {
    if (!CONFIG.collapseDescriptionBlankRows || !isWatchPath()) {
      return;
    }

    collectDescriptionTextRoots(root).forEach((container) => {
      const textNodes = [];
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            DESCRIPTION_REPEATED_BLANK_LINE_PATTERN.lastIndex = 0;
            return DESCRIPTION_REPEATED_BLANK_LINE_PATTERN.test(
              node.textContent || "",
            )
              ? NodeFilter.FILTER_ACCEPT
              : NodeFilter.FILTER_REJECT;
          },
        },
      );

      while (walker.nextNode()) {
        textNodes.push(walker.currentNode);
      }

      textNodes.forEach(normaliseDescriptionBlankLineTextNode);
      normaliseDescriptionChildSeparators(container);
    });
  }

  function getMeaningfulDescriptionText(container) {
    const parts = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return closestElement(node, DESCRIPTION_CONTROL_SELECTOR)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      },
    });

    while (walker.nextNode()) {
      const originalText = walker.currentNode.textContent;
      const text = (CONFIG.hideHashtags ? originalText.replace(HASHTAG_TEXT_PATTERN, "$1") : originalText)
        .replace(/\bShow\s+(?:less|more)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim();

      if (text) {
        parts.push(text);
      }
    }

    return parts.join(" ").trim();
  }

  function hasMeaningfulExpandedDescriptionContent(expanded) {
    const textWithoutHashtags = getMeaningfulDescriptionText(expanded);

    if (textWithoutHashtags) {
      return true;
    }

    return Array.from(
      expanded.querySelectorAll(
        [
          'a:not([href^="/hashtag/"]):not([href*="youtube.com/hashtag/"])',
          "img",
          "video",
          "yt-img-shadow",
        ].join(","),
      ),
    ).some((el) => !closestElement(el, DESCRIPTION_CONTROL_SELECTOR));
  }

  const collapsedDescriptionStyles = new WeakMap();
  const collapsedDescriptionValues = { display: 'none', height: '0px', 'line-height': '0px',
    'max-height': '0px', 'min-height': '0px', margin: '0px', overflow: 'hidden', padding: '0px' };
  function setExpandedDescriptionCollapsed(expanded, collapsed) {
    const previous = collapsedDescriptionStyles.get(expanded);
    if (collapsed) {
      if (previous) return;
      expanded.dataset[DESCRIPTION_EXPANDED_COLLAPSED_DATASET_KEY] = '1';
      const owned = [];
      for (const [property, value] of Object.entries(collapsedDescriptionValues)) {
        const original = expanded.style.getPropertyValue(property);
        const priority = expanded.style.getPropertyPriority(property);
        if (original === value && priority === 'important') continue;
        setImportantStyleProperty(expanded, property, value);
        owned.push([property, original, priority, expanded.style.getPropertyValue(property)]);
      }
      collapsedDescriptionStyles.set(expanded, owned);
      return;
    }
    if (!previous) return;
    collapsedDescriptionStyles.delete(expanded);
    delete expanded.dataset[DESCRIPTION_EXPANDED_COLLAPSED_DATASET_KEY];
    for (const [property, original, priority, applied] of previous) {
      if (expanded.style.getPropertyValue(property) !== applied || expanded.style.getPropertyPriority(property) !== 'important') continue;
      if (original) expanded.style.setProperty(property, original, priority);
      else expanded.style.removeProperty(property);
    }
  }

  function setImportantStyleProperty(el, property, value) {
    if (
      el.style.getPropertyValue(property) === value &&
      el.style.getPropertyPriority(property) === "important"
    ) {
      return;
    }

    el.style.setProperty(property, value, "important");
  }

  function collapseEmptyExpandedDescriptions(root = document) {
    collectMatchingElements(root, DESCRIPTION_EXPANDED_SELECTOR).forEach(
      (expanded) => {
        const hasContent = hasMeaningfulExpandedDescriptionContent(expanded);
        setExpandedDescriptionCollapsed(expanded, !hasContent);
      },
    );
  }

  function normaliseDescriptionToggle(root) {
    const selector = "ytd-watch-flexy ytd-watch-metadata :is(ytd-text-inline-expander, #description-inline-expander)";
    const expanders = collectMatchingElements(root, selector);
    const owner = closestElement(root, selector);
    if (owner) expanders.add(owner);
    for (const expander of expanders) {
      const button = expander.querySelector("#expand");
      const snippet = expander.querySelector("#snippet-text");
      const dots = /^[\s.\u2026\u00b7\u2022]*[.\u2026\u00b7\u2022]\s*$/;
      // A punctuation-only preview can remain after hashtag cleanup. Preserve its
      // text so a recycled snippet or the full description never loses content.
      const placeholder = snippet && dots.test(snippet.textContent) && !snippet.querySelector("a, button, img");
      snippet?.toggleAttribute("data-ytppl-empty-snippet", Boolean(placeholder));
      if (!button || button.closest("#expanded")) continue;
      // Keep the native control, its descendants and keyboard handlers intact.
      const more = /^[\s.\u2026\u00b7\u2022]*(?:show\s+)?more\s*$/i;
      if (!more.test(button.textContent) && button.textContent !== "Description") continue;
      const label = !placeholder && snippet?.textContent.trim() ? "Show more" : "Description";
      const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (dots.test(node.data)) node.data = "";
        else if (more.test(node.data) || node.data === "Description") {
          if (node.data !== label) node.data = label;
        }
      }
      const aria = button.getAttribute("aria-label");
      if (aria && aria !== label && (more.test(aria) || aria === "Description")) {
        button.setAttribute("aria-label", label);
      }
      const before = button.previousSibling;
      if (before?.nodeType === Node.TEXT_NODE && dots.test(before.data)) before.data = "";
      const ellipsis = expander.querySelector("#ellipsis");
      if (ellipsis && !ellipsis.childElementCount && dots.test(ellipsis.textContent)) ellipsis.textContent = "";
    }
  }

  function collapseDescriptionBlankRows(root = document) {
    if (!CONFIG.collapseDescriptionBlankRows || !isWatchPath()) {
      return;
    }

    normaliseDescriptionToggle(root);
    collapseEmptyExpandedDescriptions(root);
  }

  function hideHashtags(root = document) {
    if (!CONFIG.hideHashtags || !isWatchPath()) {
      return;
    }

    collectMatchingElements(root, HASHTAG_LINK_SELECTOR).forEach(
      removeHashtagLink,
    );
    removeHashtagText(root);
  }

  function runDescriptionCleanup(root = document) {
    hideHashtags(root);
    normaliseDescriptionBlankRows(root);
    collapseDescriptionBlankRows(root);
  }

  function cleanWatchInfoText(text) {
    return String(text || "")
      .replace(/\s*\u2022\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getWatchInfoFieldText(row, selector) {
    const field = row.querySelector(selector);
    if (!field) {
      return "";
    }

    return cleanWatchInfoText(
      field.getAttribute("aria-label") || field.textContent,
    );
  }

  function getWatchInfoStaticText(row) {
    const tooltipText = cleanWatchInfoText(
      row.querySelector(WATCH_INFO_TOOLTIP_SELECTOR)?.textContent,
    );
    if (tooltipText) {
      return tooltipText;
    }

    return [
      getWatchInfoFieldText(row, "#view-count"),
      getWatchInfoFieldText(row, "#date-text"),
      getWatchInfoFieldText(row, "#info"),
    ]
      .filter(Boolean)
      .join(" ");
  }

  function normaliseWatchInfoRow(row) {
    if (!row || isExcludedSurface(row)) {
      return;
    }

    let staticText = row.querySelector(`.${WATCH_INFO_STATIC_TEXT_CLASS}`);
    const nativeContainer = row.querySelector(
      WATCH_INFO_NATIVE_CONTAINER_SELECTOR,
    );
    const staticTextValue = getWatchInfoStaticText(row);
    if (!staticTextValue) {
      staticText?.remove();
      nativeContainer?.removeAttribute(WATCH_INFO_NATIVE_HIDDEN_ATTRIBUTE);
      return;
    }

    if (!staticText) {
      staticText = document.createElement("span");
      staticText.className = WATCH_INFO_STATIC_TEXT_CLASS;
      row.insertBefore(staticText, nativeContainer || row.firstChild);
    }

    if (staticText.textContent !== staticTextValue) {
      staticText.textContent = staticTextValue;
    }

    if (nativeContainer) {
      if (
        nativeContainer.getAttribute(WATCH_INFO_NATIVE_HIDDEN_ATTRIBUTE) !==
        "1"
      ) {
        nativeContainer.setAttribute(WATCH_INFO_NATIVE_HIDDEN_ATTRIBUTE, "1");
      }
    }
  }

  function normaliseWatchInfoText(root = document) {
    if (!isWatchPath()) {
      return;
    }

    collectMatchingElements(root, WATCH_INFO_TEXT_SELECTOR).forEach(
      normaliseWatchInfoRow,
    );
  }

  function buildVolumeOverlayCss() {
    return `
      .${VOLUME_OVERLAY_CLASS} {
        position: fixed !important;
        z-index: 2147483647 !important;
        min-width: 0 !important;
        padding: 0 6px !important;
        border: 0 !important;
        border-radius: 4px !important;
        box-sizing: border-box !important;
        background: transparent !important;
        box-shadow: none !important;
        color: #ffff00 !important;
        font: 700 42px/1.1 Roboto, Arial, sans-serif !important;
        letter-spacing: 0 !important;
        text-align: center !important;
        text-shadow:
          -2px -2px 0 rgba(0, 0, 0, 0.92),
          0 -2px 0 rgba(0, 0, 0, 0.95),
          2px -2px 0 rgba(0, 0, 0, 0.92),
          -2px 0 0 rgba(0, 0, 0, 0.95),
          2px 0 0 rgba(0, 0, 0, 0.95),
          -2px 2px 0 rgba(0, 0, 0, 0.92),
          0 2px 0 rgba(0, 0, 0, 0.95),
          2px 2px 0 rgba(0, 0, 0, 0.92),
          0 0 7px rgba(0, 0, 0, 1),
          0 5px 12px rgba(0, 0, 0, 0.88),
          0 14px 32px rgba(0, 0, 0, 0.76) !important;
        white-space: nowrap !important;
        opacity: 0 !important;
        pointer-events: none !important;
        transition: opacity 120ms ease-out, transform 120ms ease-out !important;
      }

      .${VOLUME_OVERLAY_CLASS}[data-visible="1"] {
        opacity: 1 !important;
      }
    `;
  }

  function buildCaptionCss() {
    if (!CONFIG.useReadableYellowCaptions) {
      return "";
    }

    // YouTube uses the same caption-segment class for the watch player and
    // inline hover previews. Change only glyph colour and shadow so native
    // sizing, positioning, typeface, background and opacity remain intact.
    return `
        .html5-video-player .ytp-caption-segment,
        ytd-video-preview .ytp-caption-segment {
          color: #ffe36e !important;
          text-shadow:
            -1px -1px 2px #000,
            1px -1px 2px #000,
            -1px 1px 2px #000,
            1px 1px 2px #000,
            0 2px 4px #000 !important;
        }
      `;
  }

  function buildShortsCss() {
    if (!CONFIG.hideShorts) {
      return "";
    }

    return `
        :root :is(
        :is(grid-shelf-view-model:has(ytm-shorts-lockup-view-model-v2),
            grid-shelf-view-model:has(ytm-shorts-lockup-view-model),
            ytd-rich-section-renderer:has(${SHORTS_LINK_SELECTOR}, ${SHORTS_CONVERTED_LINK_SELECTOR}),
            ytd-rich-section-renderer:has(grid-shelf-view-model :is(ytm-shorts-lockup-view-model-v2, ytm-shorts-lockup-view-model)):not(:has(a[href]))
        ):not(:has(a[href*="/watch?"]:not([${SHORTS_CONVERTED_ATTRIBUTE}]))),
        ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer),
        ytd-rich-shelf-renderer[is-shorts],
        ytd-reel-shelf-renderer,
        ytd-reel-item-renderer:not(ytd-shorts *),
        ytm-shorts-lockup-view-model,
        ytm-shorts-lockup-view-model-v2,
        :is(ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer,
            ytd-compact-video-renderer, ytd-playlist-video-renderer,
            yt-lockup-view-model, yt-lockup-view-model-wiz):has(
          :is(${SHORTS_LINK_SELECTOR}, ${SHORTS_CONVERTED_LINK_SELECTOR}):not(
            :is(#description-text, .metadata-snippet-container, yt-formatted-string#description) *)
        )),
        :root :is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):is(
          [aria-label="Shorts"], [title="Shorts"],
          :has(a[title="Shorts"], a[aria-label="Shorts"], a[href="/shorts"],
               a[href^="/shorts?"], a[href="https://www.youtube.com/shorts"],
               ${SHORTS_LINK_SELECTOR}, ${SHORTS_CONVERTED_LINK_SELECTOR})
        ) {
          display: none !important;
        }
      `;
  }

  // YouTube can leave Home visible behind the expanding native miniplayer.
  // Scope preserved decisions to that grid, including during fullscreen exit.
  const RETAINED_HOME_GRID = 'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer';
  const HOME_FILTER_SCOPE = `:is(:root:not([data-ytms-outside-home]), :root[data-ytms-outside-home="watch"] ${RETAINED_HOME_GRID})`;

  function buildFeedCleanupCss() {
    const rules = [
      `
        ${CARD_HIDE_ATTRIBUTE_SELECTORS.map(
          (selector) =>
            `${HOME_FILTER_SCOPE}:not([${FILTER_REVEAL_ATTRIBUTE}="1"]) ${selector}:not(:is(${EXCLUDED_FEED_SURFACE_SELECTOR}) *)`,
        ).join(",\n        ")} {
          display: none !important;
        }
      `,
    ];

    if (CONFIG.hideBrandVideoShelf) {
      rules.push(`
        ${HOME_FILTER_SCOPE} :is(ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer),
        ytd-brand-video-shelf-renderer) {
          display: none !important;
        }
      `);
    }

    return rules.join("\n");
  }

  function buildWatchCleanupCss() {
    const rules = [];
    if (!CONFIG.showRydTooltipBar) {
      // RYD can attach its tooltip outside the watch-page container.
      rules.push(`
        .ryd-tooltip-bar-container {
          display: none !important;
        }
      `);
    }
    if (CONFIG.hideAskButton) {
      rules.push(`
        ytd-menu-renderer .you-chat-entrypoint-button,
        .you-chat-entrypoint-button.ytd-menu-renderer {
          display: none !important;
        }
      `);
    }
    if (!CONFIG.showDeArrowTitleButton) {
      // Hide only DeArrow's watch-title button container, never title content.
      rules.push(`
        ytd-watch-flexy .cbTitleButtonContainer {
          display: none !important;
        }
      `);
    }
    if (CONFIG.hideRelatedVideos) {
      rules.push(`
        ytd-watch-flexy #secondary #related {
          display: none !important;
        }
      `);
    }

    rules.push(`
        ytd-watch-flexy ytd-menu-renderer ${WATCH_ACTION_HIDDEN_SELECTOR},
        ytd-popup-container ${WATCH_ACTION_HIDDEN_SELECTOR},
        tp-yt-iron-dropdown ${WATCH_ACTION_HIDDEN_SELECTOR} {
          display: none !important;
        }

        ytd-watch-flexy ytd-menu-renderer [${EMPTY_RYD_ICON_ATTRIBUTE}="1"] {
          display: none !important;
          flex: 0 0 0 !important;
          height: 0 !important;
          margin: 0 !important;
          min-width: 0 !important;
          opacity: 0 !important;
          overflow: hidden !important;
          padding: 0 !important;
          visibility: hidden !important;
          width: 0 !important;
        }

        ytd-watch-flexy ytd-menu-renderer .${RESTORED_LIKE_ICON_CLASS},
        ytd-watch-flexy ytd-menu-renderer .${RESTORED_DISLIKE_ICON_CLASS} {
          align-items: center !important;
          display: flex !important;
          flex: 0 0 24px !important;
          height: 24px !important;
          justify-content: center !important;
          opacity: 1 !important;
          visibility: visible !important;
          width: 24px !important;
        }

        ytd-watch-flexy ytd-menu-renderer .${RESTORED_LIKE_ICON_CLASS} svg,
        ytd-watch-flexy ytd-menu-renderer .${RESTORED_DISLIKE_ICON_CLASS} svg {
          display: block !important;
          fill: none !important;
          height: 24px !important;
          stroke: currentColor !important;
          stroke-linecap: round !important;
          stroke-linejoin: round !important;
          stroke-width: 1.8 !important;
          width: 24px !important;
        }

        ytd-watch-flexy ytd-menu-renderer
        :is(
          #segmented-like-button,
          like-button-view-model,
          #like-button
        )
        :is(
          button[aria-pressed="true"],
          button[aria-label^="Unlike" i],
          button[title^="Unlike" i]
        ) {
          background-color: rgba(62, 166, 255, 0.18) !important;
          box-shadow: inset 0 0 0 1px rgba(62, 166, 255, 0.65) !important;
          color: #3ea6ff !important;
        }

        ytd-watch-flexy ytd-menu-renderer
        :is(
          #segmented-like-button,
          #segmented-dislike-button,
          #like-button,
          #dislike-button,
          like-button-view-model,
          dislike-button-view-model
        )
        button
        :is(
          .ytSpecButtonShapeNextButtonTextContent,
          .yt-spec-button-shape-next__button-text-content
        ) {
          align-items: center !important;
          align-self: center !important;
          display: inline-flex !important;
          height: 24px !important;
          line-height: 24px !important;
          transform: none !important;
          vertical-align: middle !important;
        }
      `);

    if (CONFIG.hideDonationShelf) {
      rules.push(`
        ytd-watch-flexy #donation-shelf,
        ytd-watch-flexy ytd-donation-shelf-renderer {
          display: none !important;
        }
      `);
    }

    if (CONFIG.hideMerchShelf) {
      rules.push(`
        ytd-watch-flexy ytd-merch-shelf-renderer {
          display: none !important;
        }
      `);
    }

    if (CONFIG.hideJoinButton) {
      rules.push(`
        ytd-watch-flexy ytd-video-owner-renderer #sponsor-button,
        ytd-watch-flexy ytd-video-owner-renderer yt-button-view-model:has(a[href*="/channel/"][href*="/join"]),
        ytd-watch-flexy ytd-video-owner-renderer button-view-model:has(a[href*="/channel/"][href*="/join"]) {
          display: none !important;
        }
      `);
    }

    if (CONFIG.hideStatementBanners) {
      rules.push(`
        ytd-watch-flexy ytd-statement-banner-renderer,
        ytd-watch-flexy yt-statement-banner-view-model,
        ytd-watch-flexy .ytStatementBannerViewModelHost {
          display: none !important;
        }
      `);
    }

    if (CONFIG.hideMetadataTeaserCarousel) {
      rules.push(`
        ytd-watch-flexy ytd-watch-metadata #teaser-carousel {
          display: none !important;
        }
      `);
    }

    if (CONFIG.hideInfoPanel) {
      rules.push(`
        ytd-watch-flexy ytd-info-panel-container-renderer,
        ytd-watch-flexy .ytd-info-panel-container-renderer {
          display: none !important;
        }
      `);
    }

    rules.push(`
        ytd-watch-flexy ytd-watch-metadata ytd-watch-info-text .${WATCH_INFO_STATIC_TEXT_CLASS} {
          display: inline !important;
          white-space: normal !important;
        }

        ytd-watch-flexy ytd-watch-metadata ytd-watch-info-text ${WATCH_INFO_NATIVE_CONTAINER_SELECTOR}[${WATCH_INFO_NATIVE_HIDDEN_ATTRIBUTE}="1"] {
          display: none !important;
        }

        ytd-watch-flexy ytd-watch-metadata ytd-watch-info-text tp-yt-paper-tooltip {
          display: none !important;
          pointer-events: none !important;
        }
      `);

    if (CONFIG.collapseDescriptionBlankRows) {
      // Keep YouTube's inline heights intact so collapsing restores the original box.
      const expander = ':is(ytd-text-inline-expander, #description-inline-expander):not([is-collapsed], [aria-expanded="false"])';
      const body = `#expanded:not([hidden], [aria-hidden="true"], [${DESCRIPTION_EXPANDED_COLLAPSED_ATTRIBUTE}="1"])`;
      rules.push(`
        ytd-watch-flexy ytd-watch-metadata #snippet-text[data-ytppl-empty-snippet] { display: none !important; }

        ytd-watch-flexy ytd-watch-metadata :is(#description, #description-inner):has(${expander} ${body}),
        ytd-watch-flexy ytd-watch-metadata ${expander}:has(${body}) {
          height: auto !important;
        }

        ytd-watch-flexy ytd-watch-metadata ${expander} ${body} {
          height: auto !important;
          max-height: none !important;
          min-height: 0 !important;
        }
      `);
    }

    if (CONFIG.hideHashtags) {
      rules.push(`
        ytd-watch-flexy ytd-watch-metadata a[href^="/hashtag/"]:not(h1 *),
        ytd-watch-flexy ytd-watch-metadata a[href*="youtube.com/hashtag/"]:not(h1 *),
        ytd-watch-flexy ytd-video-primary-info-renderer a[href^="/hashtag/"]:not(h1 *),
        ytd-watch-flexy ytd-video-primary-info-renderer a[href*="youtube.com/hashtag/"]:not(h1 *),
        ytd-watch-flexy yt-chip-cloud-chip-renderer a[href^="/hashtag/"]:not(h1 *),
        ytd-watch-flexy yt-chip-cloud-chip-renderer a[href*="youtube.com/hashtag/"]:not(h1 *),
        ytd-watch-flexy span:has(> a[href^="/hashtag/"]:only-child):not(h1 *),
        ytd-watch-flexy span:has(> a[href*="youtube.com/hashtag/"]:only-child):not(h1 *) {
          display: none !important;
        }

        ytd-watch-flexy ytd-watch-metadata ytd-text-inline-expander #expanded[${DESCRIPTION_EXPANDED_COLLAPSED_ATTRIBUTE}="1"],
        ytd-watch-flexy ytd-watch-metadata #description-inline-expander #expanded[${DESCRIPTION_EXPANDED_COLLAPSED_ATTRIBUTE}="1"] {
          display: none !important;
          height: 0 !important;
          line-height: 0 !important;
          margin: 0 !important;
          max-height: 0 !important;
          min-height: 0 !important;
          overflow: hidden !important;
          padding: 0 !important;
        }
      `);
    }

    if (CONFIG.hideStructuredDescription) {
      rules.push(`
        ytd-watch-flexy ytd-structured-description-content-renderer#structured-description,
        ytd-watch-flexy ytd-structured-description-content-renderer how-this-was-made-section-view-model,
        ytd-watch-flexy ytd-structured-description-content-renderer .ytHowThisWasMadeSectionViewModelHost,
        ytd-watch-flexy ytd-structured-description-content-renderer yt-video-description-youchat-section-view-model,
        ytd-watch-flexy ytd-structured-description-content-renderer .ytVideoDescriptionYouchatSectionViewModelHost,
        ytd-watch-flexy ytd-structured-description-content-renderer yt-video-attributes-section-view-model .videoAttributesSectionViewModelFooterButton,
        ytd-watch-flexy ytd-structured-description-content-renderer .ytVideoAttributesSectionViewModelHost .videoAttributesSectionViewModelFooterButton,
        ytd-watch-flexy ytd-structured-description-content-renderer ytd-video-description-transcript-section-renderer,
        ytd-watch-flexy ytd-structured-description-content-renderer ytd-video-description-infocards-section-renderer,
        ytd-watch-flexy ytd-structured-description-content-renderer yt-video-description-infocards-section-renderer,
        ytd-watch-flexy ytd-structured-description-content-renderer .yt-video-description-infocards-section-renderer {
          display: none !important;
        }
      `);
    }

    return rules.join("\n");
  }

  function buildWatchLayoutCss() {
    if (!CONFIG.hideChat && !CONFIG.enableLiveChatButton) {
      return "";
    }

    const hidden = CONFIG.hideChat
      ? `:root:not([${LIVE_CHAT_VISIBILITY_ATTRIBUTE}="shown"])`
      : `:root[${LIVE_CHAT_VISIBILITY_ATTRIBUTE}="hidden"]`;
    const surfaces = [
      'ytd-watch-flexy ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-live-chat"]',
      "ytd-watch-flexy ytd-engagement-panel-section-list-renderer:has(ytd-live-chat-frame)",
      "ytd-watch-flexy ytd-engagement-panel-section-list-renderer:has(yt-live-chat-app)",
      "ytd-watch-flexy ytd-engagement-panel-section-list-renderer:has(ytd-watch-live-chat-renderer)",
      "ytd-watch-flexy ytd-engagement-panel-section-list-renderer:has(ytd-watch-live-chat-replay-renderer)",
      "ytd-watch-flexy #chat-container", "ytd-watch-flexy #chat", "ytd-watch-flexy ytd-live-chat-frame",
      "ytd-watch-live-chat-renderer", "ytd-watch-live-chat-replay-renderer",
      "ytd-live-chat-viewer-engagement-message-renderer",
      'ytd-watch-flexy yt-carousel-item-view-model[aria-label="Live chat replay"]',
      'ytd-watch-flexy yt-carousel-item-view-model[aria-label*="Live chat" i]',
    ];
    return `
        ${surfaces.map(selector => `${hidden} ${selector}`).join(",\n        ")} {
          display: none !important;
        }
      `;
  }

  function buildLiveChatCss() {
    if (!CONFIG.enableLiveChatButton) return "";
    return `
      #${LIVE_CHAT_BUTTON_ID}.ytp-button {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 0 !important;
        line-height: 0 !important;
      }
      #${LIVE_CHAT_BUTTON_ID} svg {
        width: 36px !important;
        height: 36px !important;
        min-width: 36px !important;
        min-height: 36px !important;
        max-width: 36px !important;
        max-height: 36px !important;
        flex: 0 0 36px !important;
        display: block !important;
        pointer-events: none !important;
      }
      #${LIVE_CHAT_BUTTON_ID}[aria-pressed="true"] .ytp-svg-fill { fill: #ff0033 !important; }
      #${LIVE_CHAT_BUTTON_ID}:disabled { opacity: .45 !important; }
      [${LIVE_CHAT_ANCESTOR_ATTRIBUTE}="1"] {
        display: contents !important;
        visibility: visible !important;
        content-visibility: visible !important;
      }
      [${LIVE_CHAT_SIBLING_ATTRIBUTE}="1"] { display: none !important; }
      ytd-live-chat-frame[${LIVE_CHAT_PANEL_ATTRIBUTE}="1"]:popover-open {
        position: fixed !important;
        inset: var(--ytppl-live-chat-top, 12px) 12px auto auto !important;
        display: block !important;
        box-sizing: border-box !important;
        width: min(360px, calc(100vw - 24px)) !important;
        height: var(--ytppl-live-chat-height, calc(100dvh - 96px)) !important;
        min-width: 0 !important;
        min-height: 0 !important;
        max-height: 100dvh !important;
        margin: 0 !important;
        padding: 40px 0 0 !important;
        border: 1px solid var(--yt-spec-10-percent-layer, #555) !important;
        border-radius: 12px !important;
        overflow: hidden !important;
        background: var(--yt-spec-base-background, #0f0f0f) !important;
        color: var(--yt-spec-text-primary, #f1f1f1) !important;
        box-shadow: 0 8px 32px #0006 !important;
        visibility: visible !important;
      }
      [${LIVE_CHAT_PANEL_ATTRIBUTE}="1"]:popover-open::backdrop { pointer-events: none !important; }
      [${LIVE_CHAT_PANEL_ATTRIBUTE}="1"]:popover-open #show-hide-button { display: none !important; }
      [${LIVE_CHAT_PANEL_ATTRIBUTE}="1"]:popover-open iframe#chatframe {
        display: block !important;
        width: 100% !important;
        height: 100% !important;
        border: 0 !important;
      }
      .ytppl-live-chat-header {
        position: absolute !important;
        inset: 0 0 auto !important;
        height: 40px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        padding: 0 8px 0 16px !important;
        font: 500 14px/1.3 Roboto, Arial, sans-serif !important;
      }
      #${LIVE_CHAT_CLOSE_ID} {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 32px !important;
        height: 32px !important;
        border: 0 !important;
        border-radius: 50% !important;
        background: transparent !important;
        color: inherit !important;
        cursor: pointer !important;
        font: 400 24px/1 Arial, sans-serif !important;
      }
      #${LIVE_CHAT_CLOSE_ID}:hover { background: var(--yt-spec-10-percent-layer, #ffffff1a) !important; }
      #${LIVE_CHAT_CLOSE_ID}:focus-visible { outline: 2px solid currentColor !important; outline-offset: -2px !important; }
    `;
  }

  function buildFullscreenQuickActionsCss() {
    if (!CONFIG.hideFullscreenQuickActions) return "";

    // Hide only the separate quick-action strip, not the main playback controls.
    return `
        .html5-video-player .ytp-fullscreen-quick-actions,
        .html5-video-player:is(.ytp-fullscreen, :fullscreen) yt-player-quick-action-buttons,
        :root:fullscreen .html5-video-player yt-player-quick-action-buttons {
          display: none !important;
        }
      `;
  }

  function buildFullscreenCommentsCss() {
    if (!CONFIG.enableFullscreenComments) return "";

    // YouTube fullscreens the HTML root: keep its native player geometry and
    // let the app scroll to the existing watch-page content below the player.
    return `
        :root[${FULLSCREEN_COMMENTS_ATTRIBUTE}]:fullscreen ytd-app[fullscreen] {
          overflow-y: auto !important;
          overflow-x: hidden !important;
          height: 100vh !important;
        }

        :root[${FULLSCREEN_COMMENTS_ATTRIBUTE}]:fullscreen ytd-watch-flexy[fullscreen] #columns {
          display: flex !important;
        }
      `;
  }

  function buildInfoCardCss() {
    if (!CONFIG.hideInfoCards) {
      return "";
    }

    return `
        .html5-video-player .ytp-cards-button,
        .html5-video-player .ytp-paid-content-overlay {
          display: none !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }

        .html5-video-player .ytp-cards-teaser {
          opacity: 0 !important;
          pointer-events: none !important;
        }
      `;
  }

  function buildEndScreenRecommendationCss() {
    if (!CONFIG.hideEndScreenRecommendationGrid) {
      return "";
    }

    // Keep end-screen geometry native because YouTube uses it while preparing
    // the autoplay handoff. Hide only the individual recommendation tiles;
    // never hide their fullscreen grid container or remove tiles from layout.
    // Opacity and pointer-events alone leave invisible links in the tab order.
    return `
        ${recommendationTiles()} {
          interactivity: inert;
          opacity: 0 !important;
          pointer-events: none !important;
        }
      `;
  }

  function recommendationTiles() {
    return ".html5-video-player :is(.ytp-videowall-still, .ytp-modern-videowall-still, " +
      ".ytp-ce-element, .ytp-ce-covering-overlay, .ytp-ce-expanding-overlay, " +
      ".ytp-ce-hide-button-container):not(.ytp-playlist-menu *)";
  }

  // Firefox lacks CSS interactivity. Reconcile on page updates and just
  // before keyboard traversal, including after late tile or class changes.
  // Avoid a document observer for high-frequency player updates.
  function syncRecommendationFocus() {
    const selector = recommendationTiles();
    const marker = "data-ytppl-inert-tile";
    for (const tile of document.querySelectorAll(selector + ", [" + marker + "]")) {
      if (tile.matches(selector)) {
        if (!tile.inert) {
          tile.setAttribute(marker, "");
          tile.inert = true;
        }
      } else {
        tile.inert = false;
        tile.removeAttribute(marker);
      }
    }
  }

  function buildAutoplayUpNextCss() {
    // Keep this separate from recommendation grids: hiding the container while
    // YouTube leaves Cancel/Play Now visible produces a blank autoplay card.
    if (CONFIG.showAutoplayUpNextCard) {
      return "";
    }

    return `
        .html5-video-player .ytp-autonav-endscreen-upnext-container {
          display: none !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
      `;
  }

  function buildVideoMirrorCss() {
    if (!CONFIG.enableVideoMirrorButton) return "";
    return `
        video.html5-main-video[${VIDEO_MIRROR_ATTRIBUTE}="1"] {
          scale: -1 1 !important;
        }
        #${VIDEO_MIRROR_BUTTON_ID}.ytp-button {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          padding: 0 !important;
          margin: 0 !important;
          line-height: 0 !important;
        }
        #${VIDEO_MIRROR_BUTTON_ID}.ytp-button svg {
          width: 36px !important;
          height: 36px !important;
          min-width: 36px !important;
          min-height: 36px !important;
          max-width: 36px !important;
          max-height: 36px !important;
          display: block !important;
          pointer-events: none !important;
        }
        #${VIDEO_MIRROR_BUTTON_ID}[aria-pressed="true"] .ytp-svg-fill {
          fill: #3ea6ff !important;
        }
        #${VIDEO_MIRROR_TOOLTIP_ID} {
          position: absolute !important;
          z-index: 1000 !important;
          display: flex !important;
          align-items: center !important;
          gap: 4px !important;
          box-sizing: border-box !important;
          max-width: calc(100% - 16px) !important;
          padding: 5px 9px !important;
          border-radius: 2px !important;
          background: rgba(28, 28, 28, 0.9) !important;
          color: inherit !important;
          font-family: inherit !important;
          font-size: 118% !important;
          font-weight: 500 !important;
          line-height: 15px !important;
          text-shadow: none !important;
          pointer-events: none !important;
        }
        #${VIDEO_MIRROR_TOOLTIP_ID} kbd {
          flex: 0 0 auto !important;
          box-sizing: border-box !important;
          min-width: 14px !important;
          height: 16px !important;
          padding: 0 2px !important;
          border: 1px solid #555 !important;
          border-radius: 3px !important;
          background: transparent !important;
          color: inherit !important;
          font: 400 12px/14px Roboto, Arial, sans-serif !important;
          text-align: center !important;
        }
        .ytp-big-mode #${VIDEO_MIRROR_TOOLTIP_ID} { line-height: 22px !important; }
        .ytp-delhi-modern #${VIDEO_MIRROR_TOOLTIP_ID} {
          border-radius: 8px !important;
          background: var(--yt-sys-color-baseline--overlay-background-medium-light, rgba(0, 0, 0, 0.3)) !important;
          -webkit-backdrop-filter: var(--yt-frosted-glass-backdrop-filter-override, blur(16px)) !important;
          backdrop-filter: var(--yt-frosted-glass-backdrop-filter-override, blur(16px)) !important;
          text-shadow: 0 0 2px #000 !important;
        }
        .ytp-delhi-modern #${VIDEO_MIRROR_TOOLTIP_ID} kbd {
          border-color: rgba(255, 255, 255, 0.3) !important;
          border-radius: 4px !important;
          min-width: 11px !important;
          height: auto !important;
          color: #fff !important;
          font: inherit !important;
        }
      `;
  }

  function buildTitleHashtagCss() {
    if (!CONFIG.disableTitleHashtagLinks) return "";
    // Styling only: YouTube and DeArrow retain ownership of title runs and hrefs.
    return `
      ${TITLE_HASHTAG_LINK_SELECTOR} {
        color: inherit !important;
        text-decoration: none !important;
        cursor: text !important;
        pointer-events: none !important;
      }
    `;
  }

  function buildPlayerControlsContrastCss() {
    // Keep the native gradient, SVG filters, hit targets and colours intact.
    // A translucent toolbar backing improves contrast against bright footage;
    // forced-colours mode remains under the browser's accessibility control.
    return `
      @media (forced-colors: none) {
        /* Modern controls already have individual backplates on an inset row. */
        .html5-video-player:not(.ytp-delhi-modern) .ytp-chrome-controls {
          background-color: rgba(0, 0, 0, 0.45);
        }
        .html5-video-player .ytp-chrome-controls .ytp-time-display,
        .html5-video-player .ytp-chrome-controls .ytp-chapter-title {
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 3px rgba(0, 0, 0, 0.8);
        }
      }
    `;
  }

  function buildCss() {
    return [
      buildVolumeOverlayCss(),
      buildPlayerControlsContrastCss(),
      buildVideoMirrorCss(),
      buildCaptionCss(),
      buildShortsCss(),
      buildFeedCleanupCss(),
      buildWatchCleanupCss(),
      buildTitleHashtagCss(),
      buildWatchLayoutCss(),
      buildLiveChatCss(),
      buildFullscreenQuickActionsCss(),
      buildFullscreenCommentsCss(),
      buildInfoCardCss(),
      buildEndScreenRecommendationCss(),
      buildAutoplayUpNextCss(),
    ]
      .filter((css) => css.trim())
      .join("\n");
  }

  function ensureStyles() {
    const css = buildCss();
    if (!css.trim()) {
      return;
    }

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }

    if (style.textContent !== css) {
      style.textContent = css;
      schedulePlayerLayoutRefreshAttempts();
    }
  }

  function isRenderedWatchFlexy(flexy) {
    if (!flexy?.isConnected) return false;
    try {
      for (let node = flexy; node; node = node.parentElement) {
        if (node.hidden || node.hasAttribute("inert") ||
            node.getAttribute("aria-hidden") === "true") return false;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden" || style.contentVisibility === "hidden" ||
            style.visibility === "collapse" || Number(style.opacity) === 0) return false;
      }
    } catch {
      return false;
    }

    return (
      typeof flexy.getClientRects !== "function" ||
      flexy.getClientRects().length > 0
    );
  }

  function getWatchFlexy() {
    const playerFlexy = document
      .querySelector("#movie_player")
      ?.closest?.("ytd-watch-flexy");
    if (isRenderedWatchFlexy(playerFlexy)) return playerFlexy;

    const placeholderFlexy = document
      .querySelector("#ytsmp-player-placeholder")
      ?.closest?.("ytd-watch-flexy");
    if (isRenderedWatchFlexy(placeholderFlexy)) return placeholderFlexy;

    const flexies = Array.from(document.querySelectorAll("ytd-watch-flexy"));
    return (
      flexies.find(isRenderedWatchFlexy) ||
      flexies.find((flexy) => flexy.isConnected) ||
      null
    );
  }

  function getVideoMirrorRouteId() {
    if (!isWatchPath()) return "";
    return location.pathname === "/watch"
      ? new URLSearchParams(location.search).get("v") || ""
      : location.pathname.split("/")[2] || "";
  }

  function isAvailableVideoMirrorOwner(element) {
    if (!isRenderedWatchFlexy(element)) return false;
    // Floating can leave a zero-height owner; a zero-width transformed retained
    // owner is still ineligible even though it has a client rect.
    if (!(element.getBoundingClientRect().width > 0)) return false;
    return true;
  }

  function isVisibleVideoMirrorSurface(element) {
    if (!isAvailableVideoMirrorOwner(element)) return false;
    const bounds = element.getBoundingClientRect();
    return bounds.width > 0 && bounds.height > 0;
  }

  function getVideoMirrorTarget(videoId = getVideoMirrorRouteId(), allowPending = false) {
    if (!videoId) return null;
    let target = null;
    const placeholderOwner = document
      .querySelector("#ytsmp-player-placeholder")
      ?.closest("ytd-watch-flexy");
    const floatingOwner = () => isAvailableVideoMirrorOwner(placeholderOwner)
      ? placeholderOwner
      : [...document.querySelectorAll("ytd-watch-flexy")].find(isAvailableVideoMirrorOwner);
    for (const player of document.querySelectorAll("#movie_player")) {
      if (
        !isVisibleVideoMirrorSurface(player) ||
        player.closest("ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer")
      ) continue;

      const owner = player.closest("ytd-watch-flexy") || (
        player.parentElement === document.body ? floatingOwner() : null
      );
      if (!isRenderedWatchFlexy(owner)) continue;
      let playerVideoId = "";
      try {
        playerVideoId = player.getVideoData?.()?.video_id || "";
      } catch {
        continue;
      }
      // Never carry the previous video's mirror into a pending SPA handoff.
      if (playerVideoId !== videoId && (!allowPending || playerVideoId)) continue;
      const video = Array.from(player.querySelectorAll("video.html5-main-video"))
        .find(isVisibleVideoMirrorSurface);
      if (!video) continue;
      // Retained and incoming players can expose the same video ID.
      if (target) return null;
      target = { player, video, owner };
    }
    return target;
  }

  function clearVideoMirrorElements() {
    hideVideoMirrorTooltip();
    videoMirrorVideo?.removeAttribute(VIDEO_MIRROR_ATTRIBUTE);
    videoMirrorVideo = null;
    videoMirrorButton?.remove();
    videoMirrorButton = null;
    videoMirrorPlayer = null;
    videoMirrorControls = null;
  }

  function resetVideoMirror() {
    if (videoMirrorFrame) cancelAnimationFrame(videoMirrorFrame);
    videoMirrorFrame = 0;
    clearVideoMirrorElements();
    videoMirrorVideoId = "";
    videoMirrorEnabled = false;
  }

  function handleVideoMirrorClick(event) {
    event.preventDefault();
    event.stopPropagation();
    const videoId = getVideoMirrorRouteId();
    const target = getVideoMirrorTarget(videoId);
    if (
      !CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended ||
      event.currentTarget !== videoMirrorButton || !target ||
      videoId !== videoMirrorVideoId || target.video !== videoMirrorVideo
    ) {
      scheduleVideoMirrorSync();
      return;
    }
    videoMirrorEnabled = !videoMirrorEnabled;
    syncVideoMirror();
  }

  function getVideoMirrorLabel() {
    return videoMirrorEnabled ? "Restore original video" : "Mirror video";
  }

  function hideVideoMirrorTooltip() {
    videoMirrorTooltipObserver?.disconnect();
    videoMirrorTooltipObserver = null;
    document.removeEventListener("pointermove", handleVideoMirrorTooltipPointerMove, true);
    document.removeEventListener("pointerdown", hideVideoMirrorTooltip, true);
    document.removeEventListener("pointercancel", hideVideoMirrorTooltip, true);
    document.removeEventListener("mouseleave", handleVideoMirrorTooltipDocumentLeave, true);
    document.removeEventListener("scroll", hideVideoMirrorTooltip, true);
    document.removeEventListener("visibilitychange", handleVideoMirrorTooltipVisibility, true);
    videoMirrorTooltip?.remove();
    videoMirrorTooltip = null;
    videoMirrorButton?.removeAttribute("aria-describedby");
  }

  function isVideoMirrorTooltipOwnerVisible() {
    if (
      document.hidden || !videoMirrorButton?.isConnected || !videoMirrorPlayer?.isConnected ||
      !videoMirrorPlayer.contains(videoMirrorButton) || videoMirrorPlayer.matches(".ytp-autohide")
    ) return false;
    for (let element = videoMirrorButton; element; element = element.parentElement) {
      if (element.hidden || element.getAttribute("aria-hidden") === "true") return false;
      const style = getComputedStyle(element);
      if (
        style.display === "none" || style.visibility === "hidden" ||
        style.visibility === "collapse" || style.opacity === "0"
      ) return false;
    }
    return true;
  }

  function handleVideoMirrorTooltipPointerMove(event) {
    if (!videoMirrorTooltip) return;
    if (hasVideoMirrorTooltipKeyboardFocus()) return;
    const rect = videoMirrorButton?.getBoundingClientRect();
    if (
      !videoMirrorButton?.contains(event.target) || !rect?.width || !rect.height ||
      (Number.isFinite(event.clientX) && Number.isFinite(event.clientY) &&
        (event.clientX < rect.left || event.clientX >= rect.right ||
          event.clientY < rect.top || event.clientY >= rect.bottom))
    ) hideVideoMirrorTooltip();
  }

  function hasVideoMirrorTooltipKeyboardFocus() {
    return document.activeElement === videoMirrorButton && videoMirrorButton?.matches(":focus-visible");
  }

  function hideVideoMirrorTooltipOnMouseLeave() {
    if (!hasVideoMirrorTooltipKeyboardFocus()) hideVideoMirrorTooltip();
  }

  function handleVideoMirrorTooltipVisibility() {
    if (document.hidden) hideVideoMirrorTooltip();
  }

  function handleVideoMirrorTooltipDocumentLeave(event) {
    if ((event.target === document || event.target === document.documentElement) &&
      !hasVideoMirrorTooltipKeyboardFocus()) hideVideoMirrorTooltip();
  }

  function positionVideoMirrorTooltip() {
    if (!videoMirrorTooltip) return;
    if (
      !isVideoMirrorTooltipOwnerVisible() ||
      videoMirrorTooltip.parentElement !== videoMirrorPlayer
    ) {
      hideVideoMirrorTooltip();
      return;
    }
    const label = videoMirrorTooltip.firstElementChild;
    const text = getVideoMirrorLabel();
    if (label.textContent !== text) label.textContent = text;
    const playerRect = videoMirrorPlayer.getBoundingClientRect();
    const buttonRect = videoMirrorButton.getBoundingClientRect();
    if (!playerRect.width || !playerRect.height || !buttonRect.width || !buttonRect.height) {
      hideVideoMirrorTooltip();
      return;
    }
    // Keep the tooltip inside this player, including scaled floating players.
    // Measurements happen only on interaction/reconciliation, never on a timer.
    const width = videoMirrorPlayer.offsetWidth || playerRect.width;
    const height = videoMirrorPlayer.offsetHeight || playerRect.height;
    const scaleX = playerRect.width / width;
    const scaleY = playerRect.height / height;
    const left = (buttonRect.left + buttonRect.width / 2 - playerRect.left) / scaleX -
      videoMirrorTooltip.offsetWidth / 2;
    const progress = videoMirrorPlayer.querySelector(".ytp-progress-bar-container");
    const progressRect = isRenderedWatchFlexy(progress) ? progress.getBoundingClientRect() : null;
    const progressAboveControls = progressRect?.width > 0 && progressRect.height > 0 &&
      progressRect.top >= playerRect.top && progressRect.bottom <= buttonRect.top + 1 &&
      progressRect.left >= playerRect.left - 1 && progressRect.right <= playerRect.right + 1;
    // Native tooltips clear the seek bar, not just the button hit area. Retain a
    // larger button-relative gap when YouTube hides or rebuilds the seek bar.
    const tooltipBottom = progressAboveControls
      ? (progressRect.top - playerRect.top) / scaleY - 8
      : (buttonRect.top - playerRect.top) / scaleY - 20;
    const top = tooltipBottom - videoMirrorTooltip.offsetHeight;
    const nextLeft = `${Math.round(Math.max(8, Math.min(left, width - videoMirrorTooltip.offsetWidth - 8)))}px`;
    const nextTop = `${Math.round(Math.max(8, top))}px`;
    if (videoMirrorTooltip.style.left !== nextLeft) videoMirrorTooltip.style.left = nextLeft;
    if (videoMirrorTooltip.style.top !== nextTop) videoMirrorTooltip.style.top = nextTop;
  }

  function refreshVideoMirrorTooltip() {
    if (!videoMirrorTooltip) return;
    if (
      videoMirrorButton?.matches(":hover") ||
      (document.activeElement === videoMirrorButton && videoMirrorButton.matches(":focus-visible"))
    ) positionVideoMirrorTooltip();
    else hideVideoMirrorTooltip();
  }

  function showVideoMirrorTooltip(event) {
    if (
      !CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended ||
      event.currentTarget !== videoMirrorButton || !isVideoMirrorTooltipOwnerVisible() ||
      (event.type === "focus" && !videoMirrorButton.matches(":focus-visible"))
    ) return;
    const target = getVideoMirrorTarget();
    if (!target || target.player !== videoMirrorPlayer || target.video !== videoMirrorVideo) return;
    if (!videoMirrorTooltip) {
      const tooltip = document.createElement("div");
      tooltip.id = VIDEO_MIRROR_TOOLTIP_ID;
      tooltip.setAttribute("role", "tooltip");
      const label = document.createElement("span");
      label.textContent = getVideoMirrorLabel();
      const key = document.createElement("kbd");
      key.textContent = "H";
      tooltip.appendChild(label);
      tooltip.appendChild(key);
      videoMirrorTooltip = videoMirrorPlayer.appendChild(tooltip);
      videoMirrorButton.setAttribute("aria-describedby", VIDEO_MIRROR_TOOLTIP_ID);
      // Only a visible tooltip needs missed-exit/lifecycle protection. Observe
      // the owner's own ancestors, not the changing player/page subtree.
      document.addEventListener("pointermove", handleVideoMirrorTooltipPointerMove, true);
      document.addEventListener("pointerdown", hideVideoMirrorTooltip, true);
      document.addEventListener("pointercancel", hideVideoMirrorTooltip, true);
      document.addEventListener("mouseleave", handleVideoMirrorTooltipDocumentLeave, true);
      document.addEventListener("scroll", hideVideoMirrorTooltip, true);
      document.addEventListener("visibilitychange", handleVideoMirrorTooltipVisibility, true);
      videoMirrorTooltipObserver = new MutationObserver(() => {
        if (!isVideoMirrorTooltipOwnerVisible()) hideVideoMirrorTooltip();
      });
      const registrations = [];
      for (let element = videoMirrorButton; element; element = element.parentElement) {
        registrations.push([element, {
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "aria-hidden"],
        }]);
      }
      // Register this complete owner chain once. Sequential observe calls
      // otherwise rebuild the master's shared native observer for each ancestor.
      replaceObserverRegistrations(videoMirrorTooltipObserver, registrations);
    }
    positionVideoMirrorTooltip();
  }

  function handleVideoMirrorKeyDown(event) {
    if (event.key === "Escape") {
      hideVideoMirrorTooltip();
      return; // Leave YouTube/browser fullscreen and menu handling untouched.
    }
    if (
      !CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended ||
      event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      event.key?.toLowerCase() !== "h" || !videoMirrorButton?.isConnected
    ) return;
    const node = event.target;
    const focus = document.activeElement;
    const excluded = 'input, textarea, select, dialog, [contenteditable], [role="textbox"], [role="searchbox"], ' +
      '[role="combobox"], [role="slider"], [role="menu"], [role="listbox"], [role="dialog"], ' +
      '[role="alertdialog"], [aria-modal="true"], .ytp-settings-menu, .ytp-popup, .ytp-panel, .ytp-contextmenu';
    if (
      !videoMirrorPlayer?.contains(node) || !videoMirrorPlayer.contains(focus) ||
      node.isContentEditable || focus.isContentEditable ||
      node.closest?.(excluded) || focus.closest?.(excluded)
    ) return;
    const videoId = getVideoMirrorRouteId();
    const target = getVideoMirrorTarget(videoId);
    if (
      !target || target.player !== videoMirrorPlayer || target.video !== videoMirrorVideo ||
      videoId !== videoMirrorVideoId || !videoMirrorPlayer.contains(videoMirrorButton)
    ) return;
    event.preventDefault();
    event.stopPropagation();
    videoMirrorButton.click();
  }

  function createVideoMirrorButton() {
    const button = document.createElement("button");
    button.id = VIDEO_MIRROR_BUTTON_ID;
    button.type = "button";
    button.className = "ytp-button";
    button.setAttribute("aria-label", "Mirror video horizontally");
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-keyshortcuts", "H");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 36 36");
    svg.setAttribute("width", "36");
    svg.setAttribute("height", "36");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", "ytp-svg-fill");
    path.setAttribute("d", "M17 7h2v4h-2zm0 6h2v4h-2zm0 6h2v4h-2zm0 6h2v4h-2zM5 11l9 7-9 7zm26 0v14l-9-7z");
    svg.appendChild(path);
    button.appendChild(svg);
    button.addEventListener("click", handleVideoMirrorClick);
    button.addEventListener("mouseenter", showVideoMirrorTooltip);
    button.addEventListener("focus", showVideoMirrorTooltip);
    button.addEventListener("mouseleave", hideVideoMirrorTooltipOnMouseLeave);
    button.addEventListener("blur", hideVideoMirrorTooltip);
    return button;
  }

  function clearVideoControlsRecovery() {
    videoControlsRecoveryObserver?.disconnect();
    videoControlsRecoveryObserver = null;
    videoControlsRecoveryTargets = [];
  }

  function watchUnavailableVideoControls(player, controls) {
    const targets = new Set();
    for (const row of controls) {
      for (let node = row; node; node = node.parentElement) {
        targets.add(node);
        if (node === player) break;
      }
    }
    const next = [...targets];
    if (next.length === videoControlsRecoveryTargets.length &&
        next.every((target, index) => target === videoControlsRecoveryTargets[index])) return;
    clearVideoControlsRecovery();
    if (!next.length) return; // Child-list discovery handles controls not yet stamped.
    videoControlsRecoveryTargets = next;
    videoControlsRecoveryObserver = new MutationObserver(() => {
      if (playerControlsNavigationPending || videoMirrorPageSuspended) return;
      scheduleVideoMirrorSync();
      scheduleLiveChatSync();
    });
    for (const target of next) videoControlsRecoveryObserver.observe(target, {
      attributes: true, attributeFilter: ["hidden", "inert", "aria-hidden", "style", "class"],
    });
  }

  function getVideoPlayerControls(player) {
    const rows = [...player.querySelectorAll(".ytp-right-controls")];
    const candidates = rows.filter(controls =>
      controls.getClientRects().length > 0 && !controls.closest('[hidden], [inert], [aria-hidden="true"]'),
    );
    const visible = candidates.find(isVisibleVideoMirrorSurface);
    // Ordinary native autohide fades the sole toolbar without removing it.
    const selected = visible || (candidates.length === 1 ? candidates[0] : null);
    // Native transitions can reveal an existing row with attributes alone.
    // Competing rows can exchange visibility without a child-list change.
    if (selected && rows.length === 1) clearVideoControlsRecovery();
    else watchUnavailableVideoControls(player, rows);
    return selected;
  }

  function placeVideoMirrorButton(controls) {
    const settingsButton = controls.querySelector(".ytp-settings-button");
    const defaultViewButton = controls.querySelector(".ytp-size-button");
    const [beforeButton, afterButton] = settingsButton || defaultViewButton
      ? [settingsButton, defaultViewButton]
      : [controls.querySelector(".ytp-fullscreen-button"),
          controls.querySelector("#tmk-miniplayer-button") ||
          controls.querySelector(".ytp-miniplayer-button")];
    const parent = beforeButton?.parentElement || afterButton?.parentElement || controls;
    let next = beforeButton || afterButton || null;
    // Keep the native controls in their existing order, including nested or
    // right-floated toolbars. Prefer Settings / Default view; retain the old
    // fallback while YouTube has not yet created either preferred anchor.
    if (
      beforeButton && (
        (afterButton && (beforeButton.compareDocumentPosition(afterButton) &
          Node.DOCUMENT_POSITION_FOLLOWING)) ||
        (settingsButton && !afterButton)
      )
    ) next = beforeButton.nextElementSibling;

    // The suite's panel shortcut belongs immediately before Mirror video.
    // Respect it when this module reconciles or recreates native controls.
    if (next?.id === "ytms-player-settings-button") next = next.nextElementSibling;

    if (
      next !== videoMirrorButton &&
      (videoMirrorButton.parentElement !== parent || videoMirrorButton.nextElementSibling !== next)
    ) {
      hideVideoMirrorTooltip();
      parent.insertBefore(videoMirrorButton, next);
    }
  }

  function syncVideoMirror() {
    if (videoMirrorFrame) cancelAnimationFrame(videoMirrorFrame);
    videoMirrorFrame = 0;
    const videoId = getVideoMirrorRouteId();
    if (!CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended || playerControlsNavigationPending || !videoId) {
      resetVideoMirror();
      return;
    }
    if (videoMirrorVideoId !== videoId) {
      clearVideoMirrorElements();
      videoMirrorVideoId = videoId;
      videoMirrorEnabled = false;
    }
    const target = getVideoMirrorTarget(videoId);
    if (!target) {
      clearVideoControlsRecovery();
      clearVideoMirrorElements();
      return;
    }
    if (videoMirrorVideo !== target.video) {
      hideVideoMirrorTooltip();
      videoMirrorVideo?.removeAttribute(VIDEO_MIRROR_ATTRIBUTE);
      videoMirrorVideo = target.video;
    }
    if (videoMirrorPlayer !== target.player) hideVideoMirrorTooltip();
    videoMirrorPlayer = target.player;
    if (videoMirrorEnabled) {
      if (videoMirrorVideo.getAttribute(VIDEO_MIRROR_ATTRIBUTE) !== "1") {
        videoMirrorVideo.setAttribute(VIDEO_MIRROR_ATTRIBUTE, "1");
      }
    } else if (videoMirrorVideo.hasAttribute(VIDEO_MIRROR_ATTRIBUTE)) {
      videoMirrorVideo.removeAttribute(VIDEO_MIRROR_ATTRIBUTE);
    }

    const controls = getVideoPlayerControls(target.player);
    if (videoMirrorControls !== controls) hideVideoMirrorTooltip();
    videoMirrorControls = controls;
    if (!controls) {
      videoMirrorButton?.remove();
      videoMirrorButton = null;
      return;
    }
    // Native toolbar clones copy IDs and markup but not click handlers.
    if (!videoMirrorButton || !controls.contains(videoMirrorButton)) {
      for (const copy of controls.querySelectorAll('#' + VIDEO_MIRROR_BUTTON_ID)) copy.remove();
    }
    videoMirrorButton ||= createVideoMirrorButton();
    placeVideoMirrorButton(controls);
    const pressed = String(videoMirrorEnabled);
    if (videoMirrorButton.getAttribute("aria-pressed") !== pressed) {
      videoMirrorButton.setAttribute("aria-pressed", pressed);
    }
    positionVideoMirrorTooltip();
  }

  function scheduleVideoMirrorSync() {
    if (!CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended || playerControlsNavigationPending || videoMirrorFrame) return;
    videoMirrorFrame = requestAnimationFrame(syncVideoMirror);
  }

  function mutationAffectsVideoMirror(mutation) {
    if (
      !CONFIG.enableVideoMirrorButton || videoMirrorPageSuspended ||
      !isWatchPath() || mutation.type !== "childList"
    ) return false;
    const ignoredSurface = "ytd-comments, .ytp-caption-window-container, .ytp-progress-bar-container";
    if (mutation.target?.closest?.(ignoredSurface)) return false;
    if (
      videoMirrorVideo?.isConnected && videoMirrorButton?.isConnected &&
      videoMirrorControls?.isConnected && videoMirrorPlayer?.isConnected &&
      videoMirrorControls.contains(videoMirrorButton) &&
      videoMirrorPlayer.contains(videoMirrorControls) &&
      videoMirrorPlayer.contains(videoMirrorVideo)
    ) {
      // Reconcile late/replaced placement anchors, not unrelated page traffic.
      if (!videoMirrorControls.contains(mutation.target)) {
        return videoMirrorPlayer.contains(mutation.target) &&
          [...mutation.addedNodes, ...mutation.removedNodes].some(node =>
            node.nodeType === Node.ELEMENT_NODE && (node.matches(".ytp-right-controls") ||
              (node.children.length > 0 && Boolean(node.querySelector(".ytp-right-controls")))));
      }
      return [...mutation.addedNodes, ...mutation.removedNodes].some((node) =>
        node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(VIDEO_MIRROR_ANCHOR_SELECTOR) ||
          Boolean(node.querySelector(VIDEO_MIRROR_ANCHOR_SELECTOR))),
      );
    }
    return [...mutation.addedNodes, ...mutation.removedNodes].some((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return false;
      if (node.matches(ignoredSurface)) return false;
      if (node.id === VIDEO_MIRROR_BUTTON_ID) {
        // Ignore our own insertion/cleanup, but repair a button removed by YouTube.
        return node === videoMirrorButton && !node.isConnected;
      }
      return node.matches(VIDEO_MIRROR_SURFACE_SELECTOR) ||
        Boolean(node.querySelector(VIDEO_MIRROR_SURFACE_SELECTOR));
    });
  }

  function watchPendingPlayerVisibility(pending, id) {
    const targets = new Set();
    for (const video of document.querySelectorAll("#movie_player video.html5-main-video")) {
      const player = video.closest("#movie_player");
      if (player.closest("ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer")) continue;
      try { if (player.getVideoData?.()?.video_id !== id) continue; }
      catch { continue; }
      for (let node = video; node; node = node.parentElement) targets.add(node);
    }
    if (pending !== playerControlsNavigationPending || videoMirrorPageSuspended ||
        pending.destination !== id || getVideoMirrorRouteId() !== id) return;
    if (pending.targets?.size === targets.size && [...targets].every(node => pending.targets.has(node))) return;
    pending.stop?.();
    if (!targets.size) return;
    pending.targets = targets;
    let frame = 0;
    const retry = () => {
      if (frame || pending !== playerControlsNavigationPending || videoMirrorPageSuspended) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (pending !== playerControlsNavigationPending || pending.destination !== id) return;
        recoverPlayerControls(null, false);
        scheduleVideoMirrorSync();
        scheduleLiveChatSync();
      });
    };
    const visibility = new MutationObserver(records => {
      // Ignore unrelated siblings added or removed along the watch ancestry.
      if (records.some(record => record.type === "attributes" ||
          Array.from(record.removedNodes).some(node => targets.has(node)))) retry();
    });
    const onTransition = event => {
      if (targets.has(event.target)) retry();
    };
    window.addEventListener("transitionend", onTransition, true);
    for (const node of targets) visibility.observe(node, {
      attributes: true, attributeFilter: ["hidden", "inert", "aria-hidden", "style", "class"],
      childList: true,
    });
    window.addEventListener("resize", retry);
    pending.stop = () => {
      visibility.disconnect();
      window.removeEventListener("resize", retry);
      window.removeEventListener("transitionend", onTransition, true);
      pending.targets = null;
      if (frame) cancelAnimationFrame(frame);
      pending.stop = null;
    };
  }

  // A watch transition may deliver page data without a finish event. Only
  // restore controls. Playback preferences still require normal completion.
  function recoverPlayerControls(video, pageData = false) {
    const pending = playerControlsNavigationPending;
    if (!pending || videoMirrorPageSuspended ||
        (!CONFIG.enableVideoMirrorButton && !CONFIG.enableLiveChatButton)) return;
    const id = getVideoMirrorRouteId();
    if (pageData) {
      if (pending.destination !== id) pending.stop?.();
      pending.destination = id;
    }
    if (!id || id === pending.from || pending.destination !== id) return;
    const target = getVideoMirrorTarget(id);
    if (playerControlsNavigationPending !== pending || videoMirrorPageSuspended ||
        getVideoMirrorRouteId() !== id) return;
    if (!target) {
      watchPendingPlayerVisibility(pending, id);
      return;
    }
    if (video && video !== target.video) return;
    pending.stop?.();
    confirmedControlsRoute = id;
    playerControlsNavigationPending = false;
    configureDynamicMutationObserver();
  }

  function handleVideoMirrorMetadata(event) {
    if (
      !event.target?.matches?.("video.html5-main-video") ||
      !event.target.closest("#movie_player") ||
      event.target.closest("ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer")
    ) return;
    if (playerControlsNavigationPending) recoverPlayerControls(event.target);
    scheduleVideoMirrorSync();
    scheduleLiveChatSync();
  }

  function setLiveChatVisibility() {
    const root = document.documentElement;
    const choice = liveChatValid ? liveChatOverride : null;
    if (choice === null) {
      if (root?.hasAttribute(LIVE_CHAT_VISIBILITY_ATTRIBUTE)) root.removeAttribute(LIVE_CHAT_VISIBILITY_ATTRIBUTE);
    } else {
      const value = choice ? "shown" : "hidden";
      if (root?.getAttribute(LIVE_CHAT_VISIBILITY_ATTRIBUTE) !== value) root?.setAttribute(LIVE_CHAT_VISIBILITY_ATTRIBUTE, value);
    }
    // Watch Layout already observes native chat classes. Notify its empty-rail
    // reconciliation without a broad page event or another resize polling loop.
    if (liveChatFrame && liveChatFrame.classList.contains("ytppl-live-chat-hidden") !== (choice === false)) {
      liveChatFrame.classList.toggle("ytppl-live-chat-hidden", choice === false);
    }
  }

  function clearLiveChatOpening() {
    if (liveChatOpenTimer) clearTimeout(liveChatOpenTimer);
    liveChatOpenTimer = 0;
    liveChatOpeningFrame = null;
  }

  function clearLiveChatPresentation() {
    liveChatFocusRequest = null;
    clearLiveChatGeometry();
    // Never detach, replace or change the source of the native iframe. Even
    // moving its existing parent can discard its browsing context and draft.
    if (liveChatFrame?.getAttribute(LIVE_CHAT_PANEL_ATTRIBUTE) === "1") {
      try { if (liveChatFrame.matches(":popover-open")) liveChatFrame.hidePopover(); } catch { /* Detached native surface. */ }
      if (liveChatFrame.getAttribute("popover") === "manual") liveChatFrame.removeAttribute("popover");
      liveChatFrame.removeAttribute(LIVE_CHAT_PANEL_ATTRIBUTE);
    }
    liveChatHeader?.remove();
    liveChatHeader = null;
    clearLiveChatAncestorReveal();
  }

  function clearLiveChatAncestorReveal() {
    for (const [ancestor, previousAriaHidden] of liveChatRevealedAncestors) {
      if (ancestor.getAttribute(LIVE_CHAT_ANCESTOR_ATTRIBUTE) === "1") ancestor.removeAttribute(LIVE_CHAT_ANCESTOR_ATTRIBUTE);
      if (previousAriaHidden === "true" && ancestor.getAttribute("aria-hidden") === "false") {
        ancestor.setAttribute("aria-hidden", previousAriaHidden);
      }
    }
    liveChatRevealedAncestors.clear();
    for (const sibling of liveChatHiddenSiblings) {
      if (sibling.getAttribute(LIVE_CHAT_SIBLING_ATTRIBUTE) === "1") sibling.removeAttribute(LIVE_CHAT_SIBLING_ATTRIBUTE);
    }
    liveChatHiddenSiblings.clear();
  }

  function clearLiveChatElements() {
    clearLiveChatOpening();
    liveChatStateObserver?.disconnect();
    liveChatStateObserver = null;
    liveChatObservedBranch = [];
    liveChatObservedIframe = null;
    clearLiveChatPresentation();
    liveChatFrame?.classList.remove("ytppl-live-chat-hidden");
    liveChatButton?.remove();
    liveChatButton = null;
    liveChatValid = false;
    liveChatFrame = liveChatOwner = liveChatPlayer = liveChatControls = null;
  }

  function resetLiveChat() {
    chatSourceObserver?.disconnect();
    chatSourceObserver = null;
    if (liveChatSyncFrame) cancelAnimationFrame(liveChatSyncFrame);
    liveChatSyncFrame = 0;
    clearLiveChatElements();
    liveChatVideoId = "";
    liveChatOverride = null;
    liveChatNeedsExpand = liveChatOpenFailed = false;
    setLiveChatVisibility();
  }

  function getLiveChatTarget(videoId) {
    const target = getVideoMirrorTarget(videoId);
    if (!target) { clearVideoControlsRecovery(); return null; }
    const owner = target.owner;
    if (!isRenderedWatchFlexy(owner) || owner.closest('[inert], [aria-hidden="true"]')) return null;
    return getChatFrameTarget(owner, videoId, target);
  }

  function getChatFrameTarget(owner, videoId, target = null) {
    const frames = [...owner.querySelectorAll("ytd-live-chat-frame#chat")].filter(frame =>
      frame.closest("ytd-watch-flexy") === owner &&
      (frame.querySelector("iframe#chatframe") || frame.querySelector(LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR)),
    );
    const candidates = frames.map(frame => {
      const iframe = frame.querySelector("iframe#chatframe");
      const source = iframe?.getAttribute("src");
      let valid = true;
      if (source && source !== "about:blank") {
        try {
          const url = new URL(source, location.href);
          if (url.origin !== location.origin || !/^\/live_chat(?:_replay)?$/.test(url.pathname) ||
              (url.searchParams.has("v") && url.searchParams.get("v") !== videoId)) valid = false;
        } catch { valid = false; }
      }
      return { frame, iframe, valid };
    });
    // Ambiguous sources can become unique without a structural mutation.
    chatSourceObserver ||= new MutationObserver(() => {
      scheduleLiveChatSync();
      if (CONFIG.hideChat && liveChatOverride === null) scheduleLiveChatCollapseAttempts();
    });
    chatSourceObserver.disconnect();
    for (const { iframe } of candidates) {
      if (iframe) chatSourceObserver.observe(iframe, { attributes: true, attributeFilter: ["src"] });
    }
    const matching = candidates.filter(candidate => candidate.valid);
    // Retained frames for previous videos must not hide the current control.
    const selected = matching.length === 1 ? matching[0] :
      candidates.length === 1 ? candidates[0] : null;
    if (!selected) return null;
    const { frame, iframe, valid } = selected;
    if (frame.hasAttribute("popover") && frame.getAttribute(LIVE_CHAT_PANEL_ATTRIBUTE) !== "1") return null;
    if (!target) return valid ? selected : null;
    const controls = getVideoPlayerControls(target.player);
    const branch = [];
    for (let ancestor = frame.parentElement; ancestor; ancestor = ancestor.parentElement) {
      branch.push(ancestor);
      if (ancestor === owner) break;
    }
    return controls ? { frame, owner, player: target.player, controls, branch, iframe, valid } : null;
  }

  function canPresentLiveChat() {
    const fullscreen = document.fullscreenElement;
    return liveChatValid && typeof liveChatFrame?.showPopover === "function" &&
      typeof liveChatFrame?.hidePopover === "function" &&
      (!fullscreen || fullscreen.contains(liveChatFrame));
  }

  function isLiveChatShown() {
    if (!liveChatFrame || isLiveChatCollapsed(liveChatFrame) || !canPresentLiveChat()) return false;
    return liveChatFrame.matches(":popover-open") ||
      (liveChatOverride !== false && !CONFIG.hideChat && isRenderedWatchFlexy(liveChatFrame));
  }

  function closeLiveChat(restoreFocus = false) {
    liveChatOverride = false;
    liveChatNeedsExpand = false;
    clearLiveChatOpening();
    clearLiveChatCollapseAttempts();
    clearLiveChatPresentation();
    setLiveChatVisibility();
    updateLiveChatButton();
    requestPlayerLayoutRefresh();
    if (restoreFocus && liveChatButton?.isConnected) liveChatButton.focus({ preventScroll: true });
  }

  function revealLiveChatAncestors() {
    // A top-layer popover still cannot render inside a display:none ancestor.
    // Restore only this branch, hiding its siblings so queues and other panels
    // are not accidentally exposed by native fullscreen/empty-rail CSS.
    const masked = new Set();
    let branch = liveChatFrame;
    for (let ancestor = branch.parentElement; ancestor && ancestor !== liveChatOwner;
      branch = ancestor, ancestor = ancestor.parentElement) {
      if (ancestor.inert) return false;
      // Remove only our CSS override to inspect native visibility. This
      // attribute is deliberately outside the observer's filter.
      if (liveChatRevealedAncestors.has(ancestor) &&
          !(liveChatRevealedAncestors.get(ancestor) === "true" && ancestor.getAttribute("aria-hidden") === "false")) {
        ancestor.removeAttribute(LIVE_CHAT_ANCESTOR_ATTRIBUTE);
        liveChatRevealedAncestors.delete(ancestor);
      }
      const style = getComputedStyle(ancestor);
      if (!liveChatRevealedAncestors.has(ancestor) &&
          (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" ||
           style.contentVisibility === "hidden" || ancestor.getAttribute("aria-hidden") === "true")) {
        const previousAriaHidden = ancestor.getAttribute("aria-hidden");
        liveChatRevealedAncestors.set(ancestor, previousAriaHidden);
        ancestor.setAttribute(LIVE_CHAT_ANCESTOR_ATTRIBUTE, "1");
        if (previousAriaHidden === "true") ancestor.setAttribute("aria-hidden", "false");
      }
      if (liveChatRevealedAncestors.has(ancestor)) {
        for (const sibling of ancestor.children) {
          if (sibling === branch) continue;
          masked.add(sibling);
          if (liveChatHiddenSiblings.has(sibling)) continue;
          liveChatHiddenSiblings.add(sibling);
          sibling.setAttribute(LIVE_CHAT_SIBLING_ATTRIBUTE, "1");
        }
      }
    }
    for (const sibling of liveChatHiddenSiblings) {
      if (masked.has(sibling)) continue;
      if (sibling.getAttribute(LIVE_CHAT_SIBLING_ATTRIBUTE) === "1") sibling.removeAttribute(LIVE_CHAT_SIBLING_ATTRIBUTE);
      liveChatHiddenSiblings.delete(sibling);
    }
    return branch === liveChatOwner || branch.parentElement === liveChatOwner;
  }

  function createLiveChatHeader() {
    const header = document.createElement("div");
    header.className = "ytppl-live-chat-header";
    const label = document.createElement("span");
    label.textContent = "Live chat";
    const close = document.createElement("button");
    close.id = LIVE_CHAT_CLOSE_ID;
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close live chat");
    close.title = "Close live chat";
    close.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      closeLiveChat(true);
    });
    header.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      closeLiveChat(true);
    });
    header.append(label, close);
    return header;
  }

  function clearLiveChatGeometry() {
    if (liveChatGeometryFrame) cancelAnimationFrame(liveChatGeometryFrame);
    liveChatGeometryFrame = 0;
    liveChatGeometryObserver?.disconnect();
    liveChatGeometryObserver = null;
    liveChatGeometryPlayer = null;
    liveChatGeometryViewport = null;
    if (liveChatGeometryListening) {
      document.removeEventListener("scroll", scheduleLiveChatGeometry, true);
      window.removeEventListener("resize", scheduleLiveChatGeometry, true);
      liveChatGeometryListening = false;
    }
    for (const property of ["--ytppl-live-chat-top", "--ytppl-live-chat-height"]) {
      if (liveChatFrame?.style.getPropertyValue(property)) liveChatFrame.style.removeProperty(property);
    }
  }

  function updateLiveChatGeometry() {
    if (liveChatGeometryFrame) cancelAnimationFrame(liveChatGeometryFrame);
    liveChatGeometryFrame = 0;
    if (!liveChatPlayer?.isConnected || !liveChatFrame?.matches(":popover-open")) return;
    const player = liveChatPlayer.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    if (!player.height || !viewportHeight) return;
    const height = Math.min(player.height, viewportHeight);
    const top = Math.max(0, Math.min(player.top, viewportHeight - height));
    let bottom = top + height;
    const panel = liveChatFrame.getBoundingClientRect();
    const controls = liveChatPlayer.querySelector(".ytp-chrome-bottom") ||
      liveChatPlayer.querySelector(".ytp-chrome-controls") || liveChatControls;
    const bar = controls?.getBoundingClientRect();
    if (bar?.width > 0 && bar.height > 0 && panel.left < bar.right && panel.right > bar.left &&
        bar.top > top && bar.top < bottom) {
      // In fullscreen the panel overlays the picture. Keep native seek/playback
      // controls reachable rather than covering them with the chat composer.
      bottom = Math.min(bottom, bar.top - 8);
    }
    for (const [property, value] of [
      ["--ytppl-live-chat-top", top], ["--ytppl-live-chat-height", Math.max(0, bottom - top)],
    ]) {
      const pixels = `${Math.round(value * 100) / 100}px`;
      if (liveChatFrame.style.getPropertyValue(property) !== pixels) liveChatFrame.style.setProperty(property, pixels);
    }
  }

  function scheduleLiveChatGeometry(event) {
    if (videoMirrorPageSuspended || !liveChatFrame?.matches(":popover-open")) return;
    if (event?.type === "resize" && (event.isTrusted ||
        liveChatGeometryViewport?.width !== window.innerWidth ||
        liveChatGeometryViewport?.height !== window.innerHeight)) {
      // Native media queries can hide or restore ancestors without a DOM
      // mutation. Reassess only our masks atomically, keeping the iframe and
      // header in place. Synthetic same-size layout hints need geometry only.
      liveChatGeometryViewport = { width: window.innerWidth, height: window.innerHeight };
      clearLiveChatAncestorReveal();
      revealLiveChatAncestors();
      scheduleLiveChatSync();
      return;
    }
    if (liveChatGeometryFrame) return;
    liveChatGeometryFrame = requestAnimationFrame(updateLiveChatGeometry);
  }

  function watchLiveChatGeometry() {
    if (liveChatGeometryPlayer !== liveChatPlayer) {
      liveChatGeometryObserver?.disconnect();
      liveChatGeometryPlayer = liveChatPlayer;
      if (typeof ResizeObserver === "function") {
        liveChatGeometryObserver = new ResizeObserver(scheduleLiveChatGeometry);
        liveChatGeometryObserver.observe(liveChatPlayer);
      }
    }
    if (!liveChatGeometryListening) {
      liveChatGeometryViewport = { width: window.innerWidth, height: window.innerHeight };
      document.addEventListener("scroll", scheduleLiveChatGeometry, { capture: true, passive: true });
      window.addEventListener("resize", scheduleLiveChatGeometry, { capture: true, passive: true });
      liveChatGeometryListening = true;
    }
    updateLiveChatGeometry();
  }

  function showLiveChatPopover() {
    if (!canPresentLiveChat()) return false;
    if (!revealLiveChatAncestors()) return false;
    if (liveChatFrame.getAttribute(LIVE_CHAT_PANEL_ATTRIBUTE) !== "1") liveChatFrame.setAttribute(LIVE_CHAT_PANEL_ATTRIBUTE, "1");
    if (!liveChatFrame.hasAttribute("popover")) liveChatFrame.setAttribute("popover", "manual");
    if (!liveChatHeader?.isConnected) {
      liveChatHeader = createLiveChatHeader();
      liveChatFrame.appendChild(liveChatHeader);
    }
    try {
      if (!liveChatFrame.matches(":popover-open")) {
        liveChatFrame.showPopover();
        requestPlayerLayoutRefresh();
      }
      watchLiveChatGeometry();
      return liveChatFrame.matches(":popover-open");
    } catch { return false; }
  }

  function expandLiveChat() {
    liveChatNeedsExpand = false;
    const button = liveChatFrame.querySelector(LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR);
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true" || typeof button.click !== "function") return false;
    liveChatOpeningFrame = liveChatFrame;
    liveChatOpenTimer = setTimeout(() => {
      liveChatOpenTimer = 0;
      const pending = liveChatOpeningFrame;
      liveChatOpeningFrame = null;
      if (pending !== liveChatFrame) return;
      if (isLiveChatCollapsed(pending)) {
        liveChatOpenFailed = true;
        closeLiveChat();
      } else scheduleLiveChatSync();
    }, LIVE_CHAT_COLLAPSE_PENDING_TIMEOUT_MS);
    try { button.click(); } catch {
      clearLiveChatOpening();
      return false;
    }
    return true;
  }

  function handleLiveChatClick(event) {
    event.preventDefault();
    event.stopPropagation();
    const target = getLiveChatTarget(getVideoMirrorRouteId());
    if (event.currentTarget !== liveChatButton || !target?.valid || target.frame !== liveChatFrame ||
        videoMirrorPageSuspended || playerControlsNavigationPending || !canPresentLiveChat()) return;
    liveChatOpenFailed = false;
    if (isLiveChatShown() || liveChatOpeningFrame) {
      closeLiveChat();
      return;
    }
    liveChatOverride = true;
    liveChatNeedsExpand = true;
    clearLiveChatCollapseAttempts();
    setLiveChatVisibility();
    liveChatFocusRequest = event.detail === 0 ? document.activeElement : null;
    syncLiveChat();
  }

  function createLiveChatButton() {
    const button = document.createElement("button");
    button.id = LIVE_CHAT_BUTTON_ID;
    button.type = "button";
    button.className = "ytp-button";
    button.setAttribute("aria-controls", "chat");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 36 36");
    svg.setAttribute("width", "36");
    svg.setAttribute("height", "36");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", "ytp-svg-fill");
    path.setAttribute("d", "M8 7h20a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H15l-7 5v-5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v14h2v3l4-3h14V9H8zm4 4h12v2H12zm0 5h9v2h-9z");
    svg.appendChild(path);
    button.appendChild(svg);
    button.addEventListener("click", handleLiveChatClick);
    return button;
  }

  function updateLiveChatButton() {
    if (!liveChatButton) return;
    const shown = isLiveChatShown();
    const available = canPresentLiveChat();
    const label = !available ? "Live chat is unavailable in this fullscreen mode or browser"
      : liveChatOpenFailed ? "Live chat is still loading. Try again."
      : liveChatOpeningFrame ? "Opening live chat…" : shown ? "Hide live chat" : "Show live chat";
    for (const [name, value] of Object.entries({
      "aria-label": label, "aria-pressed": String(shown), "aria-expanded": String(shown),
      "aria-busy": String(Boolean(liveChatOpeningFrame)), title: label,
    })) if (liveChatButton.getAttribute(name) !== value) liveChatButton.setAttribute(name, value);
    liveChatButton.disabled = !available;
  }

  function observeLiveChatState() {
    liveChatStateObserver?.disconnect();
    liveChatStateObserver = new MutationObserver(scheduleLiveChatSync);
    const registrations = [[liveChatFrame, {
      attributes: true, attributeFilter: ["collapsed", "hidden", "class", "style", "aria-hidden"],
      childList: true,
    }]];
    for (let ancestor = liveChatFrame.parentElement; ancestor; ancestor = ancestor.parentElement) {
      registrations.push([ancestor, {
        attributes: true, attributeFilter: ["class", "style", "hidden", "aria-hidden", "inert", "data-ywlc-empty-secondary-rail"],
        childList: true,
      }]);
      if (ancestor === liveChatOwner) break;
    }
    replaceObserverRegistrations(liveChatStateObserver, registrations);
  }

  function syncLiveChat() {
    if (liveChatSyncFrame) cancelAnimationFrame(liveChatSyncFrame);
    liveChatSyncFrame = 0;
    const videoId = getVideoMirrorRouteId();
    if (!CONFIG.enableLiveChatButton || videoMirrorPageSuspended || playerControlsNavigationPending || !videoId) {
      resetLiveChat();
      return;
    }
    if (liveChatVideoId !== videoId) {
      resetLiveChat();
      liveChatVideoId = videoId;
    }
    const target = getLiveChatTarget(videoId);
    if (!target) {
      clearLiveChatElements();
      setLiveChatVisibility();
      return;
    }
    const branchChanged = target.branch.length !== liveChatObservedBranch.length ||
      target.branch.some((ancestor, index) => ancestor !== liveChatObservedBranch[index]);
    if (target.frame !== liveChatFrame || target.owner !== liveChatOwner || branchChanged) {
      clearLiveChatElements();
      liveChatFrame = target.frame;
      liveChatOwner = target.owner;
      liveChatObservedBranch = target.branch;
      liveChatObservedIframe = target.iframe;
      liveChatNeedsExpand = liveChatOverride === true;
      observeLiveChatState();
    } else if (target.iframe !== liveChatObservedIframe) {
      liveChatObservedIframe = target.iframe;
      observeLiveChatState();
    }
    liveChatPlayer = target.player;
    liveChatControls = target.controls;
    liveChatValid = target.valid;
    if (!liveChatValid) {
      // Keep passive src/structure observation so a same-node native handoff
      // can recover, but never leave stale chat revealed by our override.
      clearLiveChatOpening();
      clearLiveChatPresentation();
      liveChatButton?.remove();
      liveChatButton = null;
      setLiveChatVisibility();
      return;
    }
    // A native toolbar clone copies IDs but not our event listeners.
    for (const copy of target.controls.querySelectorAll(`#${LIVE_CHAT_BUTTON_ID}`)) {
      if (copy !== liveChatButton) copy.remove();
    }
    liveChatButton ||= createLiveChatButton();
    const mirror = target.controls.querySelector(`#${VIDEO_MIRROR_BUTTON_ID}`);
    const anchor = target.controls.querySelector(".ytp-size-button, .ytp-fullscreen-button");
    const parent = mirror?.parentElement || anchor?.parentElement || target.controls;
    const next = mirror ? mirror.nextSibling : anchor || null;
    if (next !== liveChatButton && (liveChatButton.parentElement !== parent || liveChatButton.nextSibling !== next)) {
      parent.insertBefore(liveChatButton, next);
    }
    setLiveChatVisibility();
    if (liveChatOverride === true && canPresentLiveChat()) {
      if (isLiveChatCollapsed(liveChatFrame)) {
        if (!liveChatOpeningFrame) {
          const requested = liveChatNeedsExpand;
          if (!requested || !expandLiveChat()) {
            liveChatOpenFailed = requested;
            closeLiveChat();
          }
        }
      } else {
        clearLiveChatOpening();
        liveChatNeedsExpand = false;
        const focus = liveChatFocusRequest;
        liveChatFocusRequest = null;
        if (!showLiveChatPopover()) {
          liveChatOpenFailed = true;
          closeLiveChat();
        } else if (focus && document.activeElement === focus) {
          liveChatHeader?.querySelector("#" + LIVE_CHAT_CLOSE_ID)?.focus({ preventScroll: true });
        }
      }
    } else clearLiveChatPresentation();
    updateLiveChatButton();
  }

  function scheduleLiveChatSync() {
    if (!CONFIG.enableLiveChatButton || videoMirrorPageSuspended || playerControlsNavigationPending || liveChatSyncFrame) return;
    liveChatSyncFrame = requestAnimationFrame(syncLiveChat);
  }

  function mutationAffectsLiveChat(mutation) {
    if (!CONFIG.enableLiveChatButton || videoMirrorPageSuspended || playerControlsNavigationPending ||
        !isWatchPath() || mutation.type !== "childList") return false;
    if (mutation.target?.closest?.("ytd-comments, .ytp-caption-window-container, .ytp-progress-bar-container")) return false;
    const selector = `ytd-live-chat-frame#chat, iframe#chatframe, #movie_player, .ytp-right-controls, #ytsmp-player-placeholder, #${VIDEO_MIRROR_BUTTON_ID}, #ytms-player-settings-button, ${VIDEO_MIRROR_ANCHOR_SELECTOR}`;
    const insideChat = Boolean(mutation.target?.closest?.("ytd-live-chat-frame#chat"));
    return [...mutation.addedNodes, ...mutation.removedNodes].some(node => {
      if (node.nodeType !== Node.ELEMENT_NODE) return false;
      if (node.id === LIVE_CHAT_BUTTON_ID) return node === liveChatButton && !node.isConnected;
      return node.matches(selector) || Boolean(node.querySelector(selector)) ||
        (insideChat && (node.matches(LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR) ||
          Boolean(node.querySelector(LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR))));
    });
  }

  function handleLiveChatFullscreenChange() {
    // Re-enter the top layer after the fullscreen element so chat remains above
    // document-root fullscreen. Never move it into player-only fullscreen.
    try { if (liveChatFrame?.matches(":popover-open")) liveChatFrame.hidePopover(); } catch { /* Native frame replaced. */ }
    clearLiveChatAncestorReveal();
    scheduleLiveChatSync();
  }

  function syncFullscreenComments() {
    const root = document.documentElement;
    if (!root) return;

    root.toggleAttribute(
      FULLSCREEN_COMMENTS_ATTRIBUTE,
      Boolean(
        CONFIG.enableFullscreenComments &&
          isWatchPath() &&
          document.fullscreenElement === root,
      ),
    );
  }

  function hasNestedFullscreenWheelSurface(target, player) {
    if (closestElement(target, FULLSCREEN_WHEEL_EXCLUDED_SELECTOR)) return true;

    let element = target?.nodeType === Node.ELEMENT_NODE
      ? target
      : target?.parentElement;
    while (element && element !== player) {
      const overflowY = getComputedStyle(element).overflowY;
      if (
        /^(auto|scroll|overlay)$/.test(overflowY) &&
        element.scrollHeight > element.clientHeight
      ) return true;
      element = element.parentElement;
    }
    return false;
  }

  function handleFullscreenCommentsWheel(event) {
    const root = document.documentElement;
    if (
      !CONFIG.enableFullscreenComments ||
      !root?.hasAttribute(FULLSCREEN_COMMENTS_ATTRIBUTE) ||
      document.fullscreenElement !== root ||
      !isWatchPath() ||
      event.defaultPrevented ||
      !event.cancelable ||
      event.buttons ||
      rightButtonHeldOnPlayer ||
      event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      !Number.isFinite(event.deltaY) ||
      !event.deltaY ||
      Math.abs(event.deltaX || 0) >= Math.abs(event.deltaY)
    ) return;

    const player = getPlayerFromTarget(event.target);
    if (!player || hasNestedFullscreenWheelSurface(event.target, player)) return;

    const flexy = player.closest("ytd-watch-flexy");
    const app = flexy?.closest("ytd-app[fullscreen]");
    if (!flexy?.contains(player) || !app) return;

    const maxScrollTop = app.scrollHeight - app.clientHeight;
    if (maxScrollTop <= 0) return;
    const unit = event.deltaMode === 1 ? 40
      : event.deltaMode === 2 ? app.clientHeight : 1;
    app.scrollTop = clamp(app.scrollTop + event.deltaY * unit, 0, maxScrollTop);
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function requestPlayerLayoutRefresh() {
    if (!isWatchPath() || playerLayoutRefreshFrame) {
      return;
    }

    playerLayoutRefreshFrame = requestAnimationFrame(() => {
      playerLayoutRefreshFrame = 0;
      if (isWatchPath()) {
        window.dispatchEvent(new Event("resize"));
      }
    });
  }

  function schedulePlayerLayoutRefreshAttempts() {
    if (!isWatchPath()) {
      return;
    }

    PLAYER_LAYOUT_REFRESH_DELAYS_MS.forEach((delay) => {
      if (playerLayoutRefreshAttemptTimers.has(delay)) {
        return;
      }

      const timerId = setTimeout(() => {
        playerLayoutRefreshAttemptTimers.delete(delay);
        requestPlayerLayoutRefresh();
      }, delay);
      playerLayoutRefreshAttemptTimers.set(delay, timerId);
    });
  }

  function clearPlayerLayoutRefreshAttempts() {
    playerLayoutRefreshAttemptTimers.forEach((timerId) =>
      clearTimeout(timerId),
    );
    playerLayoutRefreshAttemptTimers.clear();
  }

  function isLiveChatCollapsed(chatFrame) {
    return Boolean(
      chatFrame &&
        (chatFrame.hasAttribute("collapsed") || chatFrame.collapsed === true),
    );
  }

  function clearPendingLiveChatCollapse(chatFrame = null) {
    if (chatFrame && pendingLiveChatFrame !== chatFrame) {
      return;
    }

    if (liveChatCollapsePendingTimer) {
      clearTimeout(liveChatCollapsePendingTimer);
      liveChatCollapsePendingTimer = 0;
    }

    pendingLiveChatFrame = null;
  }

  function cancelLiveChatRetries() {
    liveChatCollapseAttemptTimers.forEach((timerId) => clearTimeout(timerId));
    liveChatCollapseAttemptTimers = [];
    liveChatScheduledThisTurn = false;
  }

  function clearLiveChatCollapseAttempts() {
    cancelLiveChatRetries();
    clearPendingLiveChatCollapse();
  }

  function verifyLiveChatCollapse(chatFrame) {
    if (pendingLiveChatFrame !== chatFrame) {
      return;
    }

    clearPendingLiveChatCollapse(chatFrame);
    if (isLiveChatCollapsed(chatFrame)) {
      schedulePlayerLayoutRefreshAttempts();
    }
  }

  function collapseLiveChatIfExpanded() {
    if (!CONFIG.hideChat || !isWatchPath() || liveChatOverride !== null) {
      return;
    }

    const owner = getWatchFlexy();
    const videoId = getVideoMirrorRouteId();
    const chatFrame = videoId && isRenderedWatchFlexy(owner) &&
      getChatFrameTarget(owner, videoId)?.frame;
    if (!chatFrame) {
      return;
    }

    if (isLiveChatCollapsed(chatFrame)) {
      clearPendingLiveChatCollapse(chatFrame);
      return;
    }

    if (pendingLiveChatFrame === chatFrame) {
      return;
    }

    const collapseButton = chatFrame.querySelector(
      LIVE_CHAT_COLLAPSE_BUTTON_SELECTOR,
    );
    if (
      !collapseButton ||
      typeof collapseButton.click !== "function" ||
      collapseButton.disabled ||
      collapseButton.getAttribute("aria-disabled") === "true"
    ) {
      return;
    }

    pendingLiveChatFrame = chatFrame;
    try {
      collapseButton.click();
    } catch {
      clearPendingLiveChatCollapse(chatFrame);
      return;
    }

    liveChatCollapsePendingTimer = setTimeout(
      () => verifyLiveChatCollapse(chatFrame),
      LIVE_CHAT_COLLAPSE_PENDING_TIMEOUT_MS,
    );
  }

  function scheduleLiveChatCollapseAttempts() {
    if (!CONFIG.hideChat || !isWatchPath() || liveChatOverride !== null) {
      cancelLiveChatRetries();
      return;
    }
    // Navigation and page-data events can arrive in the same turn.
    if (liveChatScheduledThisTurn) return;
    cancelLiveChatRetries();
    liveChatCollapseAttemptTimers = LIVE_CHAT_COLLAPSE_DELAYS_MS.map((delay) =>
      setTimeout(collapseLiveChatIfExpanded, delay),
    );
    liveChatScheduledThisTurn = true;
    queueMicrotask(() => { liveChatScheduledThisTurn = false; });
  }

  function nodeContainsLiveChatFrame(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) {
      return false;
    }

    return (
      node.matches(LIVE_CHAT_FRAME_SELECTOR) ||
      Boolean(node.querySelector(LIVE_CHAT_FRAME_SELECTOR))
    );
  }

  function isTheaterModeEnabled(player = null) {
    const flexy = player?.closest("ytd-watch-flexy") || getWatchFlexy();
    if (!flexy) {
      return false;
    }

    return (
      flexy.hasAttribute("theater") ||
      flexy.hasAttribute("theatre") ||
      flexy.hasAttribute("is-watch-wide")
    );
  }

  function getTheaterModePlayer() {
    const videoId = getVideoMirrorRouteId();
    if (!videoId) return null;
    const visible = element => {
      if (!element?.isConnected || !element.getClientRects().length ||
          element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || ["hidden", "collapse"].includes(style.visibility) || Number(style.opacity) === 0) return false;
      }
      return true;
    };
    const players = [...document.querySelectorAll("#movie_player")].filter(player => {
      if (!visible(player) || player.closest("ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer")) return false;
      const owner = player.closest("ytd-watch-flexy") || (player.parentElement === document.body ? getWatchFlexy() : null);
      if (!visible(owner) || !player.querySelector("video.html5-main-video")) return false;
      try { return player.getVideoData?.()?.video_id === videoId; }
      catch { return false; }
    });
    return players.length === 1 ? players[0] : null;
  }

  function enableTheaterMode() {
    if (
      !CONFIG.enableTheaterMode ||
      theaterModeUserDisabled ||
      dynamicNavigationPending || videoMirrorPageSuspended || document.hidden ||
      !isWatchPath()
    ) {
      return;
    }
    if (document.fullscreenElement) {
      return;
    }

    const player = getTheaterModePlayer();
    if (!player || isTheaterModeEnabled(player)) return;
    const sizeButton = player && player.querySelector(".ytp-size-button");
    if (
      !sizeButton ||
      sizeButton.disabled ||
      sizeButton.getAttribute("aria-disabled") === "true"
    ) {
      return;
    }

    sizeButton.click();
    schedulePlayerLayoutRefreshAttempts();
  }

  function clearTheaterModeAttempts() {
    theaterModeAttemptTimers.forEach(timer => clearTimeout(timer));
    theaterModeAttemptTimers.clear();
    theaterModeAttemptKey = "";
  }

  function scheduleTheaterModeAttempts() {
    if (
      !CONFIG.enableTheaterMode ||
      theaterModeUserDisabled ||
      dynamicNavigationPending || videoMirrorPageSuspended || document.hidden ||
      !isWatchPath()
    ) {
      return;
    }

    const videoKey = getVideoKey();
    if (!videoKey || videoKey === theaterModeAttemptKey) {
      return;
    }

    theaterModeAttemptKey = videoKey;
    [300, 1200, 2500].forEach((delay) => {
      const timer = setTimeout(() => {
        theaterModeAttemptTimers.delete(timer);
        if (theaterModeAttemptKey === videoKey) {
          enableTheaterMode();
        }
      }, delay);
      theaterModeAttemptTimers.add(timer);
    });
  }

  function handleTheaterModeToggle(event) {
    if (!CONFIG.enableTheaterMode || !event.isTrusted || !isWatchPath()) {
      return;
    }
    const button = closestElement(event.target, ".ytp-size-button");
    if (!button) return;
    const player = getTheaterModePlayer();
    if (!player || button.closest("#movie_player") !== player) {
      return;
    }

    theaterModeUserDisabled = isTheaterModeEnabled(player);
    if (theaterModeUserDisabled) clearTheaterModeAttempts();
  }

  function handleTheaterModeKeyDown(event) {
    if (!CONFIG.enableTheaterMode || !event.isTrusted || event.defaultPrevented ||
        event.repeat || event.isComposing || event.keyCode === 229 ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        event.key?.toLowerCase() !== "t" || dynamicNavigationPending ||
        videoMirrorPageSuspended || !isWatchPath()) return;
    const excluded = 'input, textarea, select, dialog, [contenteditable], [role="textbox"], [role="searchbox"], ' +
      '[role="combobox"], [role="slider"], [role="menu"], [role="listbox"], [role="dialog"], ' +
      '[role="alertdialog"], [aria-modal="true"], .ytp-settings-menu, .ytp-popup, .ytp-panel, .ytp-contextmenu';
    if (event.target?.isContentEditable || document.activeElement?.isContentEditable ||
        closestElement(event.target, excluded) || closestElement(document.activeElement, excluded)) return;
    const player = getTheaterModePlayer(), videoKey = getVideoKey();
    if (!player) return;
    const before = isTheaterModeEnabled(player);
    // A microtask can run between native event listeners in Chromium. Defer to
    // the next task so native propagation finishes, without replaying the key.
    const timer = setTimeout(() => {
      theaterModeAttemptTimers.delete(timer);
      if (dynamicNavigationPending || videoMirrorPageSuspended ||
          videoKey !== getVideoKey() || getTheaterModePlayer() !== player) return;
      const after = isTheaterModeEnabled(player);
      if (after === before) return;
      theaterModeUserDisabled = !after;
      if (theaterModeUserDisabled) clearTheaterModeAttempts();
    }, 0);
    theaterModeAttemptTimers.add(timer);
  }

  function getVideoKey() {
    if (!isWatchPath()) {
      return "";
    }

    const videoId = new URLSearchParams(location.search).get("v") || "";
    return `${location.pathname}:${videoId}`;
  }

  function getPreferredQualityLevel(levels, preference = CONFIG.preferredVideoQuality) {
    if (!Array.isArray(levels) || !preference || preference === "off") return "";
    const limit = preference === "highest" ? 0 : QUALITY_LEVELS_HIGH_TO_LOW.indexOf(preference);
    if (limit < 0) return "";
    // Unknown quality IDs are not guessed, and a fixed preference never picks
    // a higher resolution when no equal/lower stream is available.
    return QUALITY_LEVELS_HIGH_TO_LOW.slice(limit).find((quality) => levels.includes(quality)) || "";
  }

  function clearPreferredQualityAttempts(suspend = false) {
    // Never resume a same-video override after the setter was tried.
    if (suspend && preferredQualityAwaitingMetadata) {
      preferredQualityPausedAttempts ||= preferredQualityRetryTimers.size;
    } else {
      preferredQualityPausedAttempts = 0;
      preferredQualityAwaitingMetadata = false;
    }
    preferredQualityRetryTimers.forEach((timerId) => clearTimeout(timerId));
    preferredQualityRetryTimers.clear();
  }

  let pendingManualQuality = null;
  function applyPreferredPlaybackQuality(videoId) {
    if (
      !CONFIG.preferredVideoQuality || CONFIG.preferredVideoQuality === "off" ||
      preferredQualityNavigationPending || videoMirrorPageSuspended ||
      videoId !== preferredQualityVideoId || videoId !== getVideoMirrorRouteId()
    ) return false;
    // Reuse the identity-checked watch target, including a floating player.
    // Never change an old queue player, inline preview, duplicate or ad.
    const target = getVideoMirrorTarget(videoId);
    const player = target?.player;
    if (!player) return false;
    if (player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting")) {
      // A preroll can outlast startup retries. Defer to the content's next
      // metadata/page event rather than consuming attempts on the advert.
      if (preferredQualityAwaitingMetadata) preferredQualityVideoId = "";
      clearPreferredQualityAttempts();
      return false;
    }
    const pending = pendingManualQuality;
    pendingManualQuality = null;
    if ((pending && pending.id === videoId && pending.player === player &&
         pending.video === target.video && pending.source === (target.video.currentSrc || target.video.src || "")) ||
        isRenderedWatchFlexy(player.querySelector(".ytp-settings-menu"))) {
      clearPreferredQualityAttempts();
      return false;
    }
    if (
      typeof player.getAvailableQualityLevels !== "function" ||
      typeof player.getPlaybackQuality !== "function" ||
      typeof player.setPlaybackQualityRange !== "function"
    ) return false;
    try {
      let levels = player.getAvailableQualityLevels();
      if (typeof player.getAvailableQualityData === "function") {
        const data = player.getAvailableQualityData();
        if (Array.isArray(levels) && Array.isArray(data)) {
          levels = levels.filter((quality) => {
            const variants = data.filter((entry) => entry?.quality === quality);
            return !variants.length || variants.some((entry) => entry.isPlayable !== false);
          });
        }
      }
      const quality = getPreferredQualityLevel(levels);
      if (!quality) return false;
      preferredQualityAwaitingMetadata = false;
      if (player.getPlaybackQuality() !== quality) player.setPlaybackQualityRange(quality, quality);
      // A setter returning normally does not establish that it took effect.
      // Cancel the remaining bounded attempts only after the player confirms.
      if (player.getPlaybackQuality() === quality) {
        clearPreferredQualityAttempts();
        return true;
      }
    } catch { /* Missing or changing native contracts leave YouTube in control. */ }
    return false;
  }

  function schedulePreferredQualityAttempts(fromMetadata = false) {
    if (!CONFIG.preferredVideoQuality || CONFIG.preferredVideoQuality === "off" || !isWatchPath()) {
      preferredQualityVideoId = "";
      clearPreferredQualityAttempts();
      return;
    }
    if (preferredQualityNavigationPending || videoMirrorPageSuspended) return;
    const videoId = getVideoMirrorRouteId();
    if (!videoId) return;
    // If startup never reached a usable stream, allow one more bounded
    // batch on matching content metadata. Never repeat a setter budget.
    const sameVideo = videoId === preferredQualityVideoId;
    const remaining = sameVideo && preferredQualityPausedAttempts;
    if (sameVideo && !remaining && (!fromMetadata || !preferredQualityAwaitingMetadata || preferredQualityRetryTimers.size)) return;
    const player = getVideoMirrorTarget(videoId)?.player;
    if (player?.classList.contains("ad-showing") || player?.classList.contains("ad-interrupting")) return;
    const awaitingMetadata = !sameVideo || (remaining > 0 && preferredQualityAwaitingMetadata);
    preferredQualityVideoId = videoId;
    clearPreferredQualityAttempts();
    preferredQualityAwaitingMetadata = awaitingMetadata;
    // Resume immediately, without replenishing attempts already spent before pagehide.
    const delays = PREFERRED_QUALITY_RETRY_DELAYS_MS;
    for (const delay of remaining ? delays.slice(0, remaining) : delays) {
      const timerId = setTimeout(() => {
        preferredQualityRetryTimers.delete(timerId);
        applyPreferredPlaybackQuality(videoId);
      }, delay);
      preferredQualityRetryTimers.add(timerId);
    }
  }

  function handleManualQualitySelection(event) {
    if ((!preferredQualityRetryTimers.size && !preferredQualityPausedAttempts && !preferredQualityAwaitingMetadata) || !event.isTrusted ||
      (event.type === "keydown" && !["Enter", " "].includes(event.key))) return;
    const control = closestElement(event.target, ".ytp-settings-button, .ytp-settings-menu");
    if (!control || preferredQualityNavigationPending) return;
    const id = getVideoMirrorRouteId();
    const confirmed = getVideoMirrorTarget(id);
    const target = confirmed || getVideoMirrorTarget(id, true);
    if (!target || control.closest("#movie_player") !== target.player) return;
    if (!confirmed) {
      const { player, video } = target;
      pendingManualQuality = { id, player, video, source: video.currentSrc || video.src || "" };
      return;
    }
    // Observe native settings interaction without cancelling or replaying it.
    // Keep this video's ID armed so later metadata cannot undo a manual choice.
    clearPreferredQualityAttempts();
  }

  function handlePreferredQualityMetadata(event) {
    if (event.target === getVideoMirrorTarget()?.video) schedulePreferredQualityAttempts(true);
  }

  function getPlayerFromTarget(target) {
    if (!target || isExcludedSurface(target)) {
      return null;
    }
    return closestElement(target, "#movie_player, .html5-video-player");
  }

  function getPlayerVideo(player) {
    const candidates = [...player.querySelectorAll("video")].filter(isVisibleVideoMirrorSurface);
    return candidates.length === 1 ? candidates[0] : null;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function getVolumeOverlay() {
    const parent =
      document.fullscreenElement || document.body || document.documentElement;
    let overlay = document.querySelector(`.${VOLUME_OVERLAY_CLASS}`);

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = VOLUME_OVERLAY_CLASS;
      overlay.setAttribute("aria-hidden", "true");
    }

    if (overlay.parentElement !== parent) {
      parent.appendChild(overlay);
    }

    return overlay;
  }

  function showVolumeOverlay(player, percent) {
    const overlay = getVolumeOverlay();
    const rect = player.getBoundingClientRect();
    const left = clamp(rect.left + rect.width / 2, 96, innerWidth - 96);
    const top = clamp(rect.top + rect.height / 3, 40, innerHeight - 40);

    overlay.style.left = `${Math.round(left)}px`;
    overlay.style.top = `${Math.round(top)}px`;
    overlay.style.transform = "translate(-50%, -50%)";
    overlay.textContent = String(percent);
    overlay.dataset.visible = "1";

    clearTimeout(volumeOverlayHideTimer);
    volumeOverlayHideTimer = setTimeout(() => {
      overlay.dataset.visible = "0";
    }, 850);
  }

  function getPlayerVolume(player, video) {
    // Read the same volume model that setVolume writes.
    if (typeof player.getVolume === "function") {
      try {
        const percent = player.getVolume();
        if (typeof percent === "number" && Number.isFinite(percent)) {
          return clamp(percent / 100, 0, 1);
        }
      } catch {
        // Prefer the native slider while the player API is unavailable.
      }
    }
    // A missing API does not imply that normalized media gain is the user's level.
    const slider = player.querySelector?.(".ytp-volume-panel[aria-valuenow], .ytp-volume-slider[aria-valuenow], .ytp-volume-area[aria-valuenow]");
    const value = slider?.getAttribute("aria-valuenow")?.trim();
    if (value && Number(slider.getAttribute("aria-valuemin") ?? 0) === 0 &&
        Number(slider.getAttribute("aria-valuemax") ?? 100) === 100 &&
        Number(value) >= 0 && Number(value) <= 100) return Number(value) / 100;
    return video.volume;
  }

  // Persist only explicit volume gestures. Native startup, ads and loudness
  // normalisation can all emit volumechange without a new user preference.
  const volumeMemory = typeof suite !== "undefined" && suite.playerVolume;
  const volumeApplied = new WeakMap();
  const wheelFallback = new WeakMap();
  let volumeTimer = 0, volumeDrag = null, volumeSample = null;
  let volumeSaveTimer = 0, unsavedVolume = null;

  function volumeTarget(manual = false) {
    if (!volumeMemory || videoMirrorPageSuspended || (dynamicNavigationPending && !manual)) return null;
    const id = getVideoMirrorRouteId();
    // During a handoff only accept an explicit gesture on a positively identified player.
    const target = getVideoMirrorTarget(id, !dynamicNavigationPending);
    if (!target || target.player.matches(".ad-showing, .ad-interrupting")) return null;
    return { ...target, id };
  }

  function saveVolume(entry, attempt = 0) {
    if (entry !== unsavedVolume) return;
    try {
      const current = volumeMemory.read();
      if ("previous" in entry && current !== entry.previous) {
        // Another window made a newer choice while this write was pending.
        unsavedVolume = null;
        return;
      }
      entry.previous = current;
      if (current !== entry.value) {
        volumeMemory.write(entry.value);
        if (volumeMemory.read() !== entry.value) throw new Error("Volume write was not retained");
      }
      unsavedVolume = null;
    } catch {
      // Keep the manual choice usable in this document if storage is unavailable.
      if (attempt < 3) volumeSaveTimer = setTimeout(() => saveVolume(entry, attempt + 1), 250 * (attempt + 1));
    }
  }

  function rememberVolume(target, percent) {
    if (!target || !Number.isInteger(percent) || percent < 0 || percent > 100) return;
    volumeApplied.set(target.video, target.id);
    volumeSample = null;
    clearTimeout(volumeSaveTimer);
    unsavedVolume = { value: String(percent) };
    saveVolume(unsavedVolume);
  }

  function restoreVolume(attempt = 0, verification = null) {
    volumeTimer = 0;
    const retry = (check = verification) => {
      if (attempt < 4) volumeTimer = setTimeout(() => restoreVolume(attempt + 1, check), 250);
    };
    const target = volumeTarget();
    if (!target || volumeDrag || volumeSample) return retry();
    const { player, video, id } = target;
    if (volumeApplied.get(video) === id) return;
    if (verification && (verification.video !== video || verification.id !== id)) verification = null;
    let saved;
    try {
      saved = volumeMemory.read();
      if (unsavedVolume && saved === unsavedVolume.previous) saved = unsavedVolume.value;
    } catch { return retry(); }
    const before = Math.round(getPlayerVolume(player, video) * 100);
    // A different level during verification can be another controller or a
    // newer preference. Never fight either, or keep enforcing volume on resume.
    if (typeof saved !== "string" || !/^(?:100|[1-9]?\d)$/.test(saved) ||
        before === Number(saved) || (verification && (saved !== verification.saved || before !== verification.before))) {
      volumeApplied.set(video, id);
      return;
    }
    const level = Number(saved);
    const muted = video.muted;
    let playerMuted = false;
    try {
      playerMuted = player.isMuted?.() === true;
      if (typeof player.setVolume === "function") player.setVolume(level);
      else video.volume = level / 100;
    } catch {
      return retry({ video, id, before, saved });
    } finally {
      try {
        if (playerMuted && !player.isMuted()) player.mute?.();
      } catch { /* The player may already have been replaced. */ }
      if (muted && !video.muted) video.muted = true;
    }
    if (Math.round(getPlayerVolume(player, video) * 100) === level) volumeApplied.set(video, id);
    else retry({ video, id, before, saved });
  }

  function scheduleVolumeRestore(event) {
    if (!volumeMemory || !isWatchPath() || videoMirrorPageSuspended) return;
    if (event && !event.target?.matches?.("#movie_player video.html5-main-video")) return;
    // Playing can arrive before the player ID and native volume are ready.
    // It must not replace the pending startup check with a zero-delay attempt.
    if (event?.type === "playing") {
      if (volumeTimer) return;
      const id = getVideoMirrorRouteId();
      if (id && volumeApplied.get(event.target) === id) return;
    }
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(restoreVolume, 350);
  }

  function observeVolumeInput(event) {
    if (!event.isTrusted) return;
    const slider = closestElement(event.target, ".ytp-volume-slider, .ytp-volume-panel, [role=slider].ytp-volume-area");
    if (event.type === "keydown") {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (!["ArrowUp", "ArrowDown"].includes(event.key) &&
            !(slider && ["ArrowLeft","ArrowRight","Home","End"].includes(event.key))) ||
          closestElement(event.target, "input, textarea, [contenteditable=true], .ytp-settings-menu")) return;
    } else if (!slider || event.button !== 0) return;
    const target = volumeTarget(true);
    if (!target || !target.player.contains(event.target)) return;
    volumeSample?.(true);
    const before = Math.round(getPlayerVolume(target.player, target.video) * 100);
    const sample = final => {
      if (volumeSample !== sample) return;
      if (target.id !== getVideoMirrorRouteId() || volumeTarget(true)?.video !== target.video) {
        volumeSample = null;
        return;
      }
      const level = Math.round(getPlayerVolume(target.player, target.video) * 100);
      if (level === before && !final) return;
      volumeSample = null;
      if (level !== before || (slider && (level === 100 || level === 0))) rememberVolume(target, level);
    };
    if (event.type === "pointerdown") volumeDrag = sample;
    else queueVolumeSample(sample);
  }

  function queueVolumeSample(sample) {
    volumeSample = sample;
    requestAnimationFrame(() => sample(false));
    // Background Firefox windows can suspend animation frames.
    setTimeout(() => sample(true), 120);
  }

  function cancelVolumeInput() {
    clearTimeout(volumeTimer);
    volumeTimer = 0;
    volumeDrag = volumeSample = null;
  }

  if (volumeMemory) {
    window.addEventListener("yt-navigate-start", cancelVolumeInput, true);
    window.addEventListener("yt-navigate-finish", () => scheduleVolumeRestore(), true);
    scheduleVolumeRestore();
    document.addEventListener("pointerdown", observeVolumeInput, true);
    document.addEventListener("pointerup", () => {
      if (volumeDrag) queueVolumeSample(volumeDrag);
      volumeDrag = null;
    }, true);
    document.addEventListener("pointercancel", () => { volumeDrag = null; }, true);
    document.addEventListener("keydown", observeVolumeInput, true);
    document.addEventListener("loadedmetadata", scheduleVolumeRestore, true);
    document.addEventListener("playing", scheduleVolumeRestore, true);
    window.addEventListener("pagehide", cancelVolumeInput, true);
    window.addEventListener("blur", () => { volumeDrag = null; }, false);
  }

  function setPlayerVolume(player, video, nextVolume, reported) {
    const nextPercent = Math.round(clamp(nextVolume, 0, 1) * 100);
    let written = false;

    if (typeof player.setVolume === "function") {
      try {
        player.setVolume(nextPercent);
        written = true;
      } catch {
        // Keep the media-element fallback usable during player transitions.
      }
    }

    // Respect the player's own gain calculation. When only the media element
    // works, continue the next wheel step there instead of using a frozen getter.
    if (!written || !nextPercent) video.volume = nextPercent / 100;
    if (!written) wheelFallback.set(video, { volume: video.volume, reported });
    else wheelFallback.delete(video);

    if (nextPercent > 0) {
      if (typeof player.unMute === "function") {
        try {
          player.unMute();
        } catch {
          // A stale player API must not prevent the media element unmuting.
        }
      }
      video.muted = false;
    }

    return nextPercent;
  }

  function handleTimelineWheelSeek(event) {
    if (!CONFIG.enableTimelineWheelSeek || event.defaultPrevented || !event.cancelable ||
        event.buttons || rightButtonHeldOnPlayer || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        !Number.isFinite(event.deltaY) || !event.deltaY || Math.abs(event.deltaY) <= Math.abs(event.deltaX || 0)) return;
    const timeline = closestElement(event.target, ".ytp-progress-bar-container");
    const player = timeline && getPlayerFromTarget(timeline);
    if (!player || player.classList.contains("ad-showing") || player.classList.contains("ytp-live")) return;
    const video = getPlayerVideo(player);
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0 || !Number.isFinite(video.currentTime)) return;
    const step = [2, 5, 10, 20].includes(CONFIG.timelineWheelSeekStep) ? CONFIG.timelineWheelSeekStep : 5;
    const nextTime = clamp(video.currentTime + (event.deltaY < 0 ? step : -step), 0, video.duration);
    try { video.currentTime = nextTime; } catch { return; }
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function handleWheelVolume(event) {
    if (!CONFIG.enablePlayerWheelVolume || event.defaultPrevented || !event.cancelable ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        !Number.isFinite(event.deltaY) || Math.abs(event.deltaY) <= Math.abs(event.deltaX || 0)) {
      return;
    }

    if (
      CONFIG.requireRightMouseButtonForWheelVolume &&
      (event.buttons & 2) !== 2 &&
      !rightButtonHeldOnPlayer
    ) {
      return;
    }

    const player = getPlayerFromTarget(event.target);
    if (!player || hasNestedFullscreenWheelSurface(event.target, player)) {
      return;
    }

    const video = getPlayerVideo(player);
    if (!video) {
      return;
    }

    const direction = event.deltaY < 0 ? 1 : -1;
    const step = clamp(CONFIG.wheelVolumeStep, 1, 100) / 100;
    const fallback = wheelFallback.get(video);
    const reported = getPlayerVolume(player, video);
    const current = fallback && fallback.volume === video.volume && fallback.reported === reported
      ? video.volume : reported;
    const nextPercent = setPlayerVolume(player, video, current + direction * step, reported);

    if (event.isTrusted && volumeMemory) {
      const target = volumeTarget(true);
      if (target?.video === video) rememberVolume(target, nextPercent);
    }
    showVolumeOverlay(player, nextPercent);

    event.preventDefault();
    event.stopImmediatePropagation();

    if (CONFIG.requireRightMouseButtonForWheelVolume) {
      contextMenuSuppressionExpiresAt =
        Date.now() + CONFIG.contextMenuSuppressionWindowMs;
    }
  }

  function clearContextMenuSuppression() {
    contextMenuSuppressionExpiresAt = 0;
  }

  function handleMouseDown(event) {
    if (event.button !== 2) {
      return;
    }
    clearContextMenuSuppression();
    rightButtonHeldOnPlayer = Boolean(getPlayerFromTarget(event.target));
  }

  function handleMouseUp(event) {
    if (event.button !== 2) {
      return;
    }
    rightButtonHeldOnPlayer = false;
  }

  function handleContextMenu(event) {
    if (!contextMenuSuppressionExpiresAt) {
      return;
    }

    const shouldSuppress =
      Date.now() <= contextMenuSuppressionExpiresAt &&
      Boolean(getPlayerFromTarget(event.target));
    clearContextMenuSuppression();

    if (!shouldSuppress) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function handleWindowBlur() {
    rightButtonHeldOnPlayer = false;
    clearContextMenuSuppression();
  }

  function getCleanVideoUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return "";
    }
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username || url.password || url.port
    ) {
      return "";
    }

    let videoId = "";
    if (url.hostname === "youtu.be") {
      videoId = url.pathname.match(/^\/([A-Za-z0-9_-]{11})$/)?.[1] || "";
    } else if (
      ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname) &&
      url.pathname === "/watch" && url.searchParams.getAll("v").length === 1
    ) {
      videoId = url.searchParams.get("v") || "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? `https://youtu.be/${videoId}` : "";
  }

  function clearCleanVideoUrlCopy() {
    if (cleanVideoUrlCopyTimer) {
      clearTimeout(cleanVideoUrlCopyTimer);
      cleanVideoUrlCopyTimer = 0;
    }
    cleanVideoUrlCopyMenu = null;
  }

  function handleCleanVideoUrlSelection(event) {
    if (!CONFIG.enableCleanVideoUrlCopy || !event.isTrusted || event.defaultPrevented) {
      return;
    }
    if (event.type === "keydown") {
      if (
        !["Enter", " ", "ArrowRight"].includes(event.key) ||
        event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing
      ) {
        return;
      }
    } else if (event.type !== "click" || event.button !== 0) {
      return;
    }

    const item = closestElement(event.target, ".ytp-menuitem");
    const menu = item?.closest(".ytp-contextmenu");
    if (!menu || !menu.isConnected) {
      return;
    }
    clearCleanVideoUrlCopy();
    if (item.querySelector(".ytp-menuitem-label")?.textContent.trim() !== "Copy video URL") {
      return;
    }

    cleanVideoUrlCopyMenu = menu;
    // A microtask can run between native capture and target listeners. Expire
    // after this task so YouTube can populate and synchronously copy its URL.
    cleanVideoUrlCopyTimer = setTimeout(clearCleanVideoUrlCopy, 0);
  }

  function handleCleanVideoUrlCopy(event) {
    if (!cleanVideoUrlCopyMenu || !event.isTrusted) {
      return;
    }
    try {
      if (
        !CONFIG.enableCleanVideoUrlCopy || !cleanVideoUrlCopyMenu.isConnected ||
        !event.cancelable || event.defaultPrevented || !event.clipboardData
      ) {
        return;
      }
      const clipboard = cleanVideoUrlCopyMenu.querySelector("textarea.ytp-html5-clipboard");
      if (
        !clipboard || !clipboard.isConnected ||
        (event.target !== clipboard && document.activeElement !== clipboard) ||
        clipboard.selectionStart !== 0 || clipboard.selectionEnd !== clipboard.value.length
      ) {
        return;
      }

      // Use YouTube's freshly generated payload, not potentially stale watch
      // metadata or the page URL during a queue/autoplay hand-off.
      const cleanUrl = getCleanVideoUrl(clipboard.value);
      if (!cleanUrl) {
        return;
      }
      event.clipboardData.setData("text/plain", cleanUrl);
      event.preventDefault();
    } catch {
      // Preserve native copying, including its failure UI, if customising fails.
    } finally {
      clearCleanVideoUrlCopy();
    }
  }

  function rootIntersectsSurface(root, selector) {
    if (!root || !selector) {
      return false;
    }
    if (root === document || root.nodeType === Node.DOCUMENT_NODE) {
      return true;
    }

    const applyRoot = getApplyRoot(root);
    if (!applyRoot) {
      return false;
    }

    return Boolean(
      applyRoot.matches?.(selector) ||
        applyRoot.closest?.(selector) ||
        applyRoot.querySelector?.(selector),
    );
  }

  function getFeedApplyRoot(root) {
    const applyRoot = getApplyRoot(root);
    return (
      closestElement(applyRoot, UPCOMING_STREAM_SCAN_SELECTOR) || applyRoot
    );
  }

  function getWatchPrimaryActionApplyRoot(root) {
    const applyRoot = getApplyRoot(root);
    return (
      closestElement(applyRoot, WATCH_PRIMARY_ACTION_CONTAINER_SELECTOR) ||
      applyRoot
    );
  }

  function applyDynamicPreferences(root = document) {
    const fullPageApply =
      root === document || root?.nodeType === Node.DOCUMENT_NODE;

    if (rootIntersectsSurface(root, TOPBAR_DYNAMIC_MUTATION_SURFACE_SELECTOR)) {
      useStandardMastheadLogo(root);
    }
    if (fullPageApply) {
      clearLegacyHiddenWatchActionButtons(root);
      if (needsTileFocusGuard) syncRecommendationFocus();
    }
    if (rootIntersectsSurface(root, SHORTS_DYNAMIC_MUTATION_SURFACE_SELECTOR)) {
      rewriteShortsLinks(root);
    }
    if (fullPageApply) document.documentElement?.toggleAttribute?.("data-ytms-outside-home", !isStreamFilterRoute());
    if (document.documentElement?.hasAttribute?.("data-ytms-outside-home")) {
      // Release stale marks once on entry. Cards outside Home need no scans.
      if (fullPageApply) {
        for (const card of document.querySelectorAll(CARD_HIDE_ATTRIBUTE_SELECTORS.join(","))) {
          if (location.pathname === "/watch" && card.closest(RETAINED_HOME_GRID)) continue;
          for (const key of Object.keys(CARD_HIDE_ATTRIBUTES)) setCardHidden(card, key, false);
        }
      }
    } else if (rootIntersectsSurface(root, FEED_DYNAMIC_MUTATION_SURFACE_SELECTOR)) {
      const feedApplyRoot = getFeedApplyRoot(root);
      const pass = {
        paid: CONFIG.hidePayToWatchCards && isFeedFilterEnabled("payToWatchCards"),
        states: new Map(), fields: new Map(),
      };
      hideUpcomingStreams(feedApplyRoot, pass);
      hideLiveVideos(feedApplyRoot, pass);
      hidePayToWatchCards(feedApplyRoot, pass);
      hideWatchedVideos(feedApplyRoot);
    }
    if (
      rootIntersectsSurface(
        root,
        WATCH_PRIMARY_ACTION_MUTATION_SURFACE_SELECTOR,
      )
    ) {
      const primaryActionApplyRoot = getWatchPrimaryActionApplyRoot(root);
      normaliseReturnYoutubeLikeButtons(primaryActionApplyRoot);
      normaliseReturnYoutubeDislikeButtons(primaryActionApplyRoot);
      hideWatchActionButtons(primaryActionApplyRoot);
    }
    if (rootIntersectsSurface(root, WATCH_INFO_TEXT_SELECTOR)) {
      normaliseWatchInfoText(root);
    }
    if (
      rootIntersectsSurface(root, WATCH_DESCRIPTION_MUTATION_SURFACE_SELECTOR)
    ) {
      runDescriptionCleanup(root);
    }
    if (
      rootIntersectsSurface(
        root,
        WATCH_ACTION_MENU_MUTATION_SURFACE_SELECTOR,
      )
    ) {
      hideWatchActionMenuItems(root);
    }
  }

  function applyRoutePreferences(deferDynamic = false) {
    scheduleVideoMirrorSync();
    scheduleLiveChatSync();
    ensureStyles();
    syncFullscreenComments();
    convertCurrentShortsPage();
    if (deferDynamic) scheduleApply(document);
    else applyDynamicPreferences(document);
    schedulePreferredQualityAttempts();
    scheduleLiveChatCollapseAttempts();

    if (isWatchPath()) {
      scheduleTheaterModeAttempts();
    }
  }

  function handleNavigateFinish() {
    if (videoMirrorPageSuspended) return;
    dynamicNavigationPending = false;
    playerControlsNavigationPending?.stop?.();
    confirmedControlsRoute = getVideoMirrorRouteId();
    playerControlsNavigationPending = false;
    preferredQualityNavigationPending = false;
    theaterModeUserDisabled = false;
    theaterModeAttemptKey = "";
    applyRoutePreferences(true);
    configureDynamicMutationObserver();
    schedulePlayerLayoutRefreshAttempts();
  }

  function handleNavigateStart() {
    dynamicNavigationPending = true;
    playerControlsNavigationPending?.stop?.();
    playerControlsNavigationPending = { from: confirmedControlsRoute };
    resetLiveChat();
    preferredQualityNavigationPending = true;
    pendingManualQuality = null;
    clearTheaterModeAttempts();
    clearPreferredQualityAttempts(true);
    resetVideoMirror();
    document.documentElement?.removeAttribute(FULLSCREEN_COMMENTS_ATTRIBUTE);
    clearLiveChatCollapseAttempts();
    clearPlayerLayoutRefreshAttempts();
    cancelScheduledAnimationWork();
    clearCleanVideoUrlCopy();
    rightButtonHeldOnPlayer = false;
    clearContextMenuSuppression();
  }

  function handleTitleHashtagActivation(event) {
    if (!CONFIG.disableTitleHashtagLinks || !isWatchPath()) return;
    if (event.type === "keydown") {
      if (event.key !== "Enter" || event.isComposing) return;
    } else if (
      (event.type !== "click" || event.button !== 0) &&
      (event.type !== "auxclick" || event.button !== 1)
    ) {
      return;
    }
    if (!closestElement(event.target, TITLE_HASHTAG_LINK_SELECTOR)) return;
    // CSS handles pointer hit-testing; capture also blocks keyboard activation
    // and native/synthetic clicks without changing retained title bindings.
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  const descriptionRetries = new Map();
  function cancelDescriptionRetries(root) {
    descriptionRetries.get(root)?.forEach(timer => clearTimeout(timer));
    descriptionRetries.delete(root);
  }

  function handleDescriptionClick(event) {
    if (dynamicNavigationPending || videoMirrorPageSuspended) return;
    if (!CONFIG.collapseDescriptionBlankRows || !isWatchPath()) {
      return;
    }
    const descriptionRoot = closestElement(
      event.target,
      DESCRIPTION_TEXT_ROOT_SELECTOR,
    );
    if (!descriptionRoot) {
      return;
    }

    cancelDescriptionRetries(descriptionRoot);
    const retries = new Set();
    descriptionRetries.set(descriptionRoot, retries);
    for (const delay of [0, 100, 300, 800, 1500]) {
      const timer = setTimeout(() => {
        retries.delete(timer);
        if (!retries.size) descriptionRetries.delete(descriptionRoot);
        if (descriptionRoot.isConnected !== false) {
          runDescriptionCleanup(descriptionRoot);
        }
      }, delay);
      retries.add(timer);
    }
  }

  function getApplyRoot(root) {
    if (!root) {
      return null;
    }

    if (root.nodeType === Node.DOCUMENT_NODE) {
      return document;
    }

    if (
      root.nodeType === Node.TEXT_NODE ||
      root.nodeType === Node.COMMENT_NODE
    ) {
      return root.parentElement || null;
    }

    return root.querySelectorAll ? root : null;
  }

  function addPendingApplyRoot(root) {
    const applyRoot = getApplyRoot(root);
    if (!applyRoot) {
      return;
    }

    if (applyRoot === document) {
      pendingApplyRoots.clear();
      pendingApplyRoots.add(document);
      return;
    }

    if (pendingApplyRoots.has(document)) {
      return;
    }

    pendingApplyRoots.add(applyRoot);
  }

  function scheduleApply(root = document) {
    if (dynamicNavigationPending || videoMirrorPageSuspended) return;
    addPendingApplyRoot(root);
    if (applyFrame) {
      return;
    }

    applyFrame = requestAnimationFrame(() => {
      applyFrame = 0;
      const roots = new Set(pendingApplyRoots);
      pendingApplyRoots.clear();

      if (!roots.size) {
        return;
      }

      if (roots.has(document)) {
        applyDynamicPreferences(document);
        return;
      }

      roots.forEach((applyRoot) => {
        if (applyRoot.isConnected === false) return;
        for (let parent = applyRoot.parentNode; parent; parent = parent.parentNode) {
          if (roots.has(parent)) return;
        }
        applyDynamicPreferences(applyRoot);
      });
    });
  }

  function cancelScheduledAnimationWork() {
    for (const root of descriptionRetries.keys()) cancelDescriptionRetries(root);
    clearVideoControlsRecovery();
    if (applyFrame) cancelAnimationFrame(applyFrame);
    if (playerLayoutRefreshFrame) cancelAnimationFrame(playerLayoutRefreshFrame);
    if (videoMirrorFrame) cancelAnimationFrame(videoMirrorFrame);
    if (liveChatSyncFrame) cancelAnimationFrame(liveChatSyncFrame);
    applyFrame = 0;
    playerLayoutRefreshFrame = 0;
    videoMirrorFrame = 0;
    liveChatSyncFrame = 0;
    pendingApplyRoots.clear();
  }

  function addMutationRoot(roots, root) {
    const applyRoot = getApplyRoot(root);
    if (applyRoot) {
      roots.add(applyRoot);
    }
  }

  function getScopedMutationRoot(target) {
    return closestElement(target, DYNAMIC_MUTATION_SURFACE_SELECTOR);
  }

  function addScopedMutationRoot(roots, target) {
    const scopedRoot = getScopedMutationRoot(target);
    if (!scopedRoot) {
      return false;
    }

    roots.add(scopedRoot);
    return true;
  }

  function addContainedMutationRoots(roots, root) {
    const applyRoot = getApplyRoot(root);
    if (!applyRoot?.querySelectorAll) {
      return false;
    }

    const candidates = Array.from(
      applyRoot.querySelectorAll(DYNAMIC_MUTATION_SURFACE_SELECTOR),
    );
    const candidateSet = new Set(candidates);
    candidates.forEach((candidate) => {
      const possibleAncestor = candidate.parentElement?.closest?.(
        DYNAMIC_MUTATION_SURFACE_SELECTOR,
      );
      if (!candidateSet.has(possibleAncestor)) {
        addMutationRoot(roots, candidate);
      }
    });
    return candidates.length > 0;
  }

  function addAddedNodeMutationRoot(roots, node) {
    if (addScopedMutationRoot(roots, node)) {
      return true;
    }

    return addContainedMutationRoots(roots, node);
  }

  function isPreviewPlaybackMutation(mutation) {
    const surface = closestElement(
      mutation.target,
      ".ytp-progress-bar-container, .ytp-caption-window-container, .ytp-chrome-controls, .html5-video-container, .ytp-spinner",
    );
    const player = surface?.closest(".html5-video-player");
    return Boolean(player?.closest("ytd-video-preview"));
  }

  function addMutationApplyRoots(roots, mutation, routedTargets) {
    // Ignore only known preview playback internals for preference routing.
    // Mirror/control discovery still receives the original mutation records.
    if (mutation.type !== "childList" && routedTargets.has(mutation.target)) return;
    if (isPreviewPlaybackMutation(mutation)) return;
    // A structural record may introduce a new surface even when its parent
    // was already routed. Only deduplicate the parent fallback.
    const routeTarget = () => {
      if (routedTargets.has(mutation.target)) return;
      routedTargets.add(mutation.target);
      addScopedMutationRoot(roots, mutation.target);
    };
    if (mutation.addedNodes && mutation.addedNodes.length) {
      let rootAdded = false;

      mutation.addedNodes.forEach((node) => {
        if (addAddedNodeMutationRoot(roots, node)) {
          rootAdded = true;
        }
      });

      if (!rootAdded) routeTarget();
      return;
    }

    if ((mutation.type === "childList" && mutation.removedNodes && mutation.removedNodes.length) ||
        mutation.type === "attributes" ||
        mutation.type === "characterData") routeTarget();
  }

  function nodeContainsWatchDynamicMutationRoot(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) {
      return false;
    }

    return (
      node.matches(WATCH_DYNAMIC_MUTATION_ROOT_SELECTOR) ||
      Boolean(node.querySelector(WATCH_DYNAMIC_MUTATION_ROOT_SELECTOR)) ||
      (!CONFIG.hideRelatedVideos &&
        (node.matches(WATCH_RELATED_MUTATION_ROOT_SELECTOR) ||
          Boolean(node.querySelector(WATCH_RELATED_MUTATION_ROOT_SELECTOR))))
    );
  }

  function collectWatchDynamicMutationRoots() {
    const candidates = [
      ...document.querySelectorAll(WATCH_DYNAMIC_MUTATION_ROOT_SELECTOR),
      ...(CONFIG.hideRelatedVideos
        ? []
        : document.querySelectorAll(WATCH_RELATED_MUTATION_ROOT_SELECTOR)),
    ];

    return new Set(
      candidates.filter(
        (candidate) =>
          !candidates.some(
            (possibleAncestor) =>
              possibleAncestor !== candidate &&
              possibleAncestor.contains(candidate),
          ),
      ),
    );
  }

  function mutationChangesWatchDynamicRoots(mutation) {
    if (!isWatchPath() || mutation.type !== "childList") {
      return false;
    }

    return [...mutation.addedNodes, ...mutation.removedNodes].some(
      nodeContainsWatchDynamicMutationRoot,
    );
  }

  let dynamicMutationObserverMode = "";
  let watchDynamicMutationRoots = new Set();

  function replaceObserverRegistrations(targetObserver, registrations) {
    if (typeof targetObserver.replaceRegistrations === "function") {
      targetObserver.replaceRegistrations(registrations);
      return;
    }

    targetObserver.disconnect();
    registrations.forEach(([target, options]) =>
      targetObserver.observe(target, options),
    );
  }

  function configureDynamicMutationObserver() {
    const watchMode = isWatchPath();
    const nextMode = watchMode ? "watch" : "document";
    const nextWatchRoots = watchMode
      ? collectWatchDynamicMutationRoots()
      : new Set();
    const rootsUnchanged =
      dynamicMutationObserverMode === nextMode &&
      watchDynamicMutationRoots.size === nextWatchRoots.size &&
      [...watchDynamicMutationRoots].every(
        (root) => root.isConnected && nextWatchRoots.has(root),
      );
    if (rootsUnchanged) {
      return;
    }

    const nextRegistrations = watchMode
      ? [
          [document.documentElement, DYNAMIC_MUTATION_DISCOVERY_OPTIONS],
          ...[...nextWatchRoots].map((root) => [
            root,
            DYNAMIC_MUTATION_OPTIONS,
          ]),
        ]
      : [[document.documentElement, DYNAMIC_MUTATION_OPTIONS]];
    replaceObserverRegistrations(observer, nextRegistrations);

    dynamicMutationObserverMode = nextMode;
    watchDynamicMutationRoots = nextWatchRoots;
  }

  // Scale the native preview as one unit: storyboard background offsets, rounded
  // corners, timestamp and chapter labels keep their original geometry. Never
  // resize the sprite sheet, replace media, or interfere with seeking events.
  function installTimelinePreviewSizing() {
    // Sizing disconnects during its own writes on every preview frame. Keep
    // that short-lived observation independent of the page-wide registry.
    const MutationObserver = window.MutationObserver;
    const mode = CONFIG.timelinePreviewSize;
    if (!['auto', 'small', 'medium', 'large'].includes(mode)) return;
    const trackSelector = '.ytp-progress-bar-container, .ytp-progress-bar';
    const previewSelector = '.ytp-tooltip.ytp-preview';
    const previewMotionEndEvents = ['animationend', 'animationcancel', 'transitionend', 'transitioncancel'];
    let player = null, track = null, frame = 0, owned = null, resizeObserver = null, textRoot = null;
    let resumeCandidate = null, sponsorMotion = null;
    let suspended = false, pageSuspended = false;
    // YouTube may update an existing text node without a child-list mutation.
    // Observe only the active preview, never the whole player's text churn.
    const textObserver = new MutationObserver(() => schedule());
    const observer = new MutationObserver(records => {
      if (records.some(record => (record.target === player && record.attributeName === 'class') ||
          record.target.closest?.(previewSelector) ||
          (textRoot && (record.target === textRoot || textRoot.contains(record.target))) ||
          [...record.addedNodes, ...record.removedNodes].some(node =>
            node.matches?.(previewSelector) || node.querySelector?.(previewSelector) ||
            (textRoot && (node === textRoot || node.contains?.(textRoot)))))) schedule();
    });
    function restore() {
      if (!owned) return;
      for (const [element, values] of owned.values) {
        for (const [name, entry] of values) {
          const style = element.style;
          if (style.getPropertyValue(name) !== entry.written || style.getPropertyPriority(name) !== 'important') continue;
          if (entry.before) style.setProperty(name, entry.before, entry.priority);
          else style.removeProperty(name);
        }
      }
      owned = null;
    }
    function stop() {
      observer.disconnect(); resizeObserver?.disconnect(); resizeObserver = null;
      textObserver.disconnect(); textRoot = null;
      if (frame) cancelAnimationFrame(frame);
      if (player) for (const name of previewMotionEndEvents) player.removeEventListener(name, onPreviewMotionEnd, true);
      frame = 0; restore(); player = null; track = null; sponsorMotion = null;
      window.removeEventListener('resize', schedule);
    }
    function onPreviewMotionEnd(event) {
      const preview = event.target?.closest?.(previewSelector);
      if (preview && player?.contains(preview)) schedule();
    }
    function observe() {
      if (!player) return;
      observer.observe(player, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['style', 'class', 'hidden'] });
      if (player.parentElement) observer.observe(player.parentElement, { childList: true });
    }
    function write(node, name, value) {
      if (!owned) owned = { node, values: new Map() };
      if (!owned.values.has(node)) owned.values.set(node, new Map());
      const entry = { before: node.style.getPropertyValue(name),
        priority: node.style.getPropertyPriority(name), written: '' };
      node.style.setProperty(name, value, 'important');
      // CSSOM canonicalises zero translations and transform origins. Compare
      // read-back values when restoring, not the unnormalised input string.
      entry.written = node.style.getPropertyValue(name);
      owned.values.get(node).set(name, entry);
    }
    function hasVisibleGlyphs(textNode) {
      const parent = textNode.parentElement;
      if (!parent) return false;
      const visibility = getComputedStyle(parent).visibility;
      if (visibility === 'hidden' || visibility === 'collapse') return false;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      return [...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0);
    }
    function previewStylePaintsBox(style) {
      const transparent = colour => colour === 'transparent' || /rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(colour);
      if (!transparent(style.backgroundColor) || style.backgroundImage !== 'none' ||
          style.boxShadow !== 'none' || (style.backdropFilter && style.backdropFilter !== 'none') ||
          (style.borderImageSource && style.borderImageSource !== 'none')) return true;
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' &&
            !transparent(style[`border${side}Color`])) return true;
      }
      if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 &&
          !transparent(style.outlineColor)) return true;
      return false;
    }
    function paintsPreviewBox(element) {
      return previewStylePaintsBox(getComputedStyle(element));
    }
    function hasPaintedPreviewPseudo(element) {
      return ['::before', '::after'].some(pseudo => {
        const decoration = getComputedStyle(element, pseudo);
        if (decoration.display === 'none' || decoration.visibility === 'hidden' ||
            decoration.visibility === 'collapse' || decoration.content === 'none' ||
            decoration.content === 'normal') return false;
        // Generated boxes have no DOM rectangle; their paint can extend beyond
        // their parent's bounds. Empty, nonpainting native helpers are harmless.
        return previewStylePaintsBox(decoration) || (decoration.content !== '""' && decoration.content !== "''");
      });
    }
    function hasUnsupportedPreviewTransform(style) {
      if ((style.clipPath && style.clipPath !== 'none') || (style.rotate && style.rotate !== 'none')) return true;
      if (style.scale && style.scale !== 'none') {
        const scales = style.scale.trim().split(/\s+/);
        if (scales.length > 2 || scales.some(value => !Number.isFinite(parseFloat(value)) || parseFloat(value) <= 0)) return true;
      }
      if (style.transform && style.transform !== 'none') {
        try {
          const matrix = new DOMMatrixReadOnly(style.transform);
          if (!matrix.is2D || matrix.a <= 0 || matrix.d <= 0 || Math.abs(matrix.b) > 0.0001 || Math.abs(matrix.c) > 0.0001) return true;
        } catch { return true; }
      }
      return false;
    }
    // Check hint glyphs against clips inside the tooltip itself. A translated
    // or rescaled tooltip cannot escape an internal clip; if the script would
    // newly hide a previously visible hint, restore YouTube's presentation.
    function hintFitsInternalClips(textNode, root) {
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const rects = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0);
      if (!rects.length) return false;
      for (let ancestor = textNode.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (hasUnsupportedPreviewTransform(style)) return null;
        const clipX = /^(hidden|clip|auto|scroll)$/.test(style.overflowX);
        const clipY = /^(hidden|clip|auto|scroll)$/.test(style.overflowY);
        if (clipX || clipY) {
          const rect = ancestor.getBoundingClientRect();
          const scaleX = rect.width / ancestor.offsetWidth, scaleY = rect.height / ancestor.offsetHeight;
          if (!(scaleX > 0 && scaleY > 0)) return null;
          const left = rect.left + ancestor.clientLeft * scaleX, top = rect.top + ancestor.clientTop * scaleY;
          const right = left + ancestor.clientWidth * scaleX, bottom = top + ancestor.clientHeight * scaleY;
          if (rects.some(glyph => (clipX && (glyph.left < left - 1 || glyph.right > right + 1)) ||
              (clipY && (glyph.top < top - 1 || glyph.bottom > bottom + 1)))) return false;
        }
        if (ancestor === root) return true;
      }
      return null;
    }
    function update() {
      frame = 0;
      observer.disconnect(); restore();
      if (!player?.isConnected || !track?.isConnected || !player.contains(track) ||
          document.hidden || !track.matches(':hover')) { stop(); return; }
      let sponsorTransitionActive = false;
      try {
        const previews = [...player.querySelectorAll(previewSelector)].filter(node =>
          node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
        if (previews.length !== 1) {
          textObserver.disconnect(); textRoot = null; sponsorMotion = null; return;
        }
        const node = previews[0], image = node.querySelector('.ytp-tooltip-bg');
        if (textRoot !== node) {
          textObserver.disconnect(); textRoot = node; sponsorMotion = null;
          textObserver.observe(node, { subtree: true, characterData: true });
        }
        if (!image || !image.offsetWidth || !node.offsetWidth || !node.offsetHeight) return;
        // Native and extension chapter descriptions can add passive text to the
        // native wrapper. Keep that text bounded and measured rather than
        // requiring every description to use a particular class name.
        const labelSelector = '.ytp-tooltip-text, .ytp-tooltip-title, .ytp-tooltip-edu, .ytp-tooltip-progress-bar-pill-time-stamp, .ytp-tooltip-progress-bar-pill-title';
        const wrapperSelector = '.ytp-tooltip-text-wrapper';
        const unsafeSelector = 'a, button, input, textarea, select, form, label, details, summary, img, picture, object, embed, video, audio, iframe, canvas, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="slider"], [role="combobox"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="textbox"], [role="spinbutton"], [role="radio"], [role="tab"], [role="treeitem"], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])';
        const labels = [], wrappers = [], unknownText = [], textElements = new Set(), textNodes = new Set(), wrapperTextBoxes = new Set(), decorations = new Set();
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_ALL);
        let visited = 0, textLength = 0;
        while (walker.nextNode()) {
          if (++visited > 128) return;
          const child = walker.currentNode;
          if (child.nodeType === Node.ELEMENT_NODE && child.matches(unsafeSelector)) return;
          if (child.nodeType === Node.ELEMENT_NODE && child.localName === 'svg') {
            if (!child.closest('.ytp-tooltip-edu')) return;
            if (getComputedStyle(child).visibility !== 'hidden') decorations.add(child);
          }
          if (child.nodeType === Node.ELEMENT_NODE && child.matches(wrapperSelector)) wrappers.push(child);
          if (child.nodeType === Node.ELEMENT_NODE && child.matches(labelSelector)) {
            const visibility = getComputedStyle(child).visibility;
            if (visibility !== 'hidden' && visibility !== 'collapse') labels.push(child);
            if (labels.length > 16) return;
          } else if (child.nodeType === Node.TEXT_NODE) {
            textLength += child.length;
            if (textLength > 2048) return;
            if (!child.textContent.trim()) continue;
            const textLabel = child.parentElement?.closest(labelSelector);
            if (!hasVisibleGlyphs(child)) continue;
            if (!textLabel || !node.contains(textLabel)) unknownText.push(child);
            textNodes.add(child); textElements.add(child.parentElement);
            if (textNodes.size > 64 || textElements.size > 64) return;
          }
        }
        if (!labels.length) return;
        const nativeWrapper = wrappers.length === 1 ? wrappers[0] : null;
        for (const textNode of unknownText) {
          if (!nativeWrapper || !nativeWrapper.contains(textNode)) return;
        }
        for (const textNode of textNodes) {
          for (let element = textNode.parentElement; element && element !== node; element = element.parentElement) {
            wrapperTextBoxes.add(element);
            if (element === nativeWrapper) break;
          }
        }
        const hintNodes = [...textNodes].filter(text => text.parentElement?.closest('.ytp-tooltip-edu'));
        const hintWasUnclipped = hintNodes.map(text => hintFitsInternalClips(text, node));
        if (hintWasUnclipped.includes(null)) return;
        const nativeStyle = getComputedStyle(node);
        // SponsorBlock shifts its category tooltip upwards with a CSS transform.
        // Accept only its known marker and a pure vertical translation: leave
        // every other transform, including inline ownership, under native control.
        let sponsorOffsetY = 0;
        if (nativeStyle.scale !== 'none' || nativeStyle.translate !== 'none' ||
            (nativeStyle.rotate && nativeStyle.rotate !== 'none')) return;
        const sponsorVisible = node.classList.contains('sponsorCategoryTooltipVisible');
        if (nativeStyle.transform !== 'none' || sponsorVisible) {
          if (node.style.getPropertyValue('transform')) return;
          try {
            const matrix = new DOMMatrixReadOnly(nativeStyle.transform === 'none' ? undefined : nativeStyle.transform);
            const near = (value, target) => Number.isFinite(value) && Math.abs(value - target) < 0.0001;
            if (!matrix.is2D || !near(matrix.a, 1) || !near(matrix.b, 0) ||
                !near(matrix.c, 0) || !near(matrix.d, 1) || !near(matrix.e, 0) ||
                !Number.isFinite(matrix.f) || matrix.f > 0) return;
            const em = parseFloat(nativeStyle.fontSize);
            const two = node.classList.contains('sponsorTwoTooltips');
            const original = node.classList.contains('sponsorHasOriginalTooltip');
            const big = Boolean(node.closest('.ytp-big-mode'));
            const units = big ? (two ? 4 : 2) : 1 + Number(two) + Number(original);
            if (!(em > 0)) return;
            const target = sponsorVisible ? -units * em : 0;
            // CSS transitions expose their resolved start and end keyframes.
            // Accept an intermediate position only when the target matches
            // SponsorBlock and its start is a documented offset or lies within
            // a previously witnessed transition on this same tooltip. This
            // also handles reversal before the transition reaches its endpoint.
            const transitions = node.getAnimations?.().filter(animation =>
              animation.transitionProperty === 'transform' && animation.playState === 'running' &&
              animation.effect?.target === node) || [];
            // A foreign transition can briefly cross a documented offset.
            // Validate its endpoints even when this frame happens to match.
            if (transitions.length || Math.abs(matrix.f - target) > 0.05 || (!sponsorVisible && matrix.f !== 0)) {
              // The class mutation can be observed one frame before the
              // browser creates its transition. At the untouched zero offset,
              // retain the measured layout for at most one frame and retry.
              if (!transitions.length && sponsorVisible && Math.abs(matrix.f) <= 0.05 &&
                  !(sponsorMotion?.node === node && sponsorMotion.pending)) {
                sponsorMotion = { node, low: 0, high: 0, pending: true };
                sponsorTransitionActive = true;
              } else {
                if (transitions.length !== 1) return;
                const animation = transitions[0], timing = animation.effect.getComputedTiming();
                // Do not run a frame loop indefinitely for an unrecognised or
                // unusually long animation. Ordinary player transitions are short.
                if (!Number.isFinite(timing.endTime) || timing.endTime > 2000) return;
                const keyframes = transitions[0].effect.getKeyframes();
                if (keyframes.length !== 2) return;
                const readOffset = value => {
                  const part = new DOMMatrixReadOnly(!value || value === 'none' ? undefined : value);
                  if (!part.is2D || !near(part.a, 1) || !near(part.b, 0) || !near(part.c, 0) ||
                      !near(part.d, 1) || !near(part.e, 0) || !Number.isFinite(part.f)) throw new Error('Unsupported tooltip transition');
                  return part.f;
                };
                const start = readOffset(keyframes[0].transform), end = readOffset(keyframes[1].transform);
                const witnessed = sponsorMotion?.node === node && start >= sponsorMotion.low - 0.05 &&
                  start <= sponsorMotion.high + 0.05;
                // When observation starts during an existing SponsorBlock
                // transition, its source can be another documented offset.
                // Without a prior witness, require the current SponsorBlock
                // marker and an exact documented source; never infer an exit.
                const documentedStart = sponsorVisible && (Math.abs(start) <= 0.05 ||
                  (big ? [2, 4] : [1, 2, 3]).some(units => Math.abs(start + units * em) <= 0.05));
                if (Math.abs(end - target) > 0.05 || (!witnessed && !documentedStart) ||
                    matrix.f < Math.min(start, end) - 0.05 || matrix.f > Math.max(start, end) + 0.05) return;
                // A continuous series of valid reversals is not one long
                // transition. Re-arm only for a verified new destination;
                // recreated animations with the same target stay bounded.
                const previous = sponsorMotion?.node === node ? sponsorMotion : null;
                const deadline = previous?.deadline && Math.abs(previous.end - end) <= 0.05
                  ? previous.deadline : performance.now() + 2000;
                if (performance.now() > deadline) return;
                // A reversed CSS transition can be re-created with a slightly
                // different intermediate start as the browser advances a frame.
                // Retain the previously validated envelope instead of narrowing
                // it on each recalculation; never accept a start outside it.
                sponsorMotion = { node,
                  low: Math.min(start, end, witnessed ? sponsorMotion.low : start),
                  high: Math.max(start, end, witnessed ? sponsorMotion.high : start), animation, end, deadline };
                sponsorTransitionActive = true;
              }
            } else if (sponsorVisible) {
              // SponsorBlock's published stylesheet uses this exact offset.
              sponsorMotion = { node, low: target, high: target };
            } else {
              sponsorMotion = null;
            }
            sponsorOffsetY = matrix.f;
          } catch { return; }
        } else sponsorMotion = null;
        const box = player.getBoundingClientRect(), native = node.getBoundingClientRect();
        const trackBox = track.getBoundingClientRect();
        const nativeImage = image.getBoundingClientRect();
        if (nativeImage.left < native.left - 1 || nativeImage.right > native.right + 1 ||
            nativeImage.top < native.top - 1 || nativeImage.bottom > native.bottom + 1) return;
        // Transparent native title containers may span the image even when the
        // glyphs are safely below it. Measure real text, plus boxes that paint a
        // backing/border/decoration, not empty transparent container geometry.
        const boxCandidates = [...new Set([...labels, ...wrapperTextBoxes])];
        if (boxCandidates.some(hasPaintedPreviewPseudo)) return;
        const paintedBoxes = boxCandidates.filter(paintsPreviewBox);
        const visualRects = () => {
          const rectangles = [...paintedBoxes, ...decorations].map(element => element.getBoundingClientRect());
          for (const textNode of textNodes) {
            const range = document.createRange(); range.selectNodeContents(textNode);
            rectangles.push(...range.getClientRects());
          }
          return rectangles.filter(rect => rect.width && rect.height);
        };
        const labelBoxes = visualRects();
        const sponsorLayout = sponsorVisible || Boolean(sponsorOffsetY);
        const sponsorTexts = sponsorLayout ? [...textNodes].filter(text =>
          text.parentElement?.closest('.sponsorCategoryTooltip')) : [];
        const textRect = text => {
          const range = document.createRange(); range.selectNodeContents(text);
          return range.getBoundingClientRect();
        };
        const textOverlaps = (a, b) => a.width && a.height && b.width && b.height &&
          a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const nativeTextRects = sponsorTexts.length ? new Map([...textNodes].map(text => [text, textRect(text)])) : null;
        const extraLeft = Math.max(0, ...labelBoxes.map(rect => native.left - rect.left));
        const extraRight = Math.max(0, ...labelBoxes.map(rect => rect.right - native.right));
        const extraTop = Math.max(0, ...labelBoxes.map(rect => native.top - rect.top));
        const extraBottom = Math.max(0, ...labelBoxes.map(rect => rect.bottom - native.bottom));
        const sx = box.width / player.offsetWidth, sy = box.height / player.offsetHeight;
        if (!(sx > 0 && sy > 0) || !native.width || !native.height) return;
        // A tooltip can be clipped by a player-internal scrolling/overflow
        // ancestor even when its rectangles are within the player. Intersect
        // the visible client area on each clipping axis before positioning.
        let safeLeft = Math.max(box.left, 0), safeRight = Math.min(box.right, innerWidth);
        let safeTop = Math.max(box.top, 0), safeBottom = Math.min(trackBox.top, box.bottom, innerHeight);
        for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor);
          // A non-rectangular clip or independent rotation cannot be bounded
          // by the axis-aligned client rectangle used below.
          if (hasUnsupportedPreviewTransform(style)) return;
          if (ancestor === player) break;
          if (sponsorLayout) {
            // Compensation uses the player's rendered scale. A separately
            // scaled tooltip ancestor changes that coordinate space.
            const scales = style.scale === 'none' ? [1] : style.scale.trim().split(/\s+/).map(Number);
            const zoom = style.zoom;
            if (scales.some(value => !Number.isFinite(value) || Math.abs(value - 1) > 0.0001) ||
                (zoom && zoom !== 'normal' && zoom !== '1' && zoom !== '100%')) return;
            if (style.transform !== 'none') {
              const matrix = new DOMMatrixReadOnly(style.transform);
              if (Math.abs(matrix.a - 1) > 0.0001 || Math.abs(matrix.d - 1) > 0.0001) return;
            }
          }
          const clipX = /^(hidden|clip|auto|scroll)$/.test(style.overflowX);
          const clipY = /^(hidden|clip|auto|scroll)$/.test(style.overflowY);
          if (!clipX && !clipY) continue;
          // Axis-aligned client boxes cannot safely describe rotated or 3-D
          // clips, so leave those unfamiliar layouts under native control.
          const rect = ancestor.getBoundingClientRect();
          const scaleX = rect.width / ancestor.offsetWidth, scaleY = rect.height / ancestor.offsetHeight;
          if (!(scaleX > 0 && scaleY > 0)) return;
          const left = rect.left + ancestor.clientLeft * scaleX;
          const top = rect.top + ancestor.clientTop * scaleY;
          if (clipX) { safeLeft = Math.max(safeLeft, left); safeRight = Math.min(safeRight, left + ancestor.clientWidth * scaleX); }
          if (clipY) { safeTop = Math.max(safeTop, top); safeBottom = Math.min(safeBottom, top + ancestor.clientHeight * scaleY); }
        }
        // Work in rendered CSS pixels, not screen.width or devicePixelRatio.
        // This also accommodates the transformed scroll miniplayer.
        const availableWidth = safeRight - safeLeft - 16;
        // Leave breathing room between a large preview and the seek bar.
        const availableHeight = safeBottom - safeTop - 32;
        if (availableWidth < 120 || availableHeight < 80) return;
        const floating = player.parentElement === document.body &&
          document.body.classList.contains('ytsmp-scroll-miniplayer-active') &&
          !document.fullscreenElement && !player.classList.contains('ytp-fullscreen');
        const manualWidth = ({ small: 240, medium: 320, large: 480 })[mode];
        // The Suite floats by resizing/reparenting the player, not by scaling
        // its whole layout. Fixed desktop targets would dominate that picture.
        // Keep the chosen relative size while floating; main/fullscreen targets
        // and YouTube's native sizing option remain unchanged.
        const desired = floating ? box.width * (mode === 'auto' ? .2 : manualWidth / 1200) :
          mode === 'auto' ? Math.max(192, Math.min(480, box.width * .2)) : manualWidth;
        const previewHeight = floating ? Math.min(availableHeight, box.height * .45) : availableHeight;
        const scale = Math.min(desired / (image.offsetWidth * sx),
          availableWidth / (native.width + extraLeft + extraRight),
          previewHeight / (native.height + extraTop + extraBottom));
        if (!Number.isFinite(scale) || scale <= 0) return;
        // Only style an independently identifiable timestamp: some native
        // layouts combine the time and chapter in one text node. In that case
        // leave the combined label alone rather than restyling the chapter.
        const timestampSelector = '.ytp-tooltip-text, .ytp-tooltip-progress-bar-pill-time-stamp';
        const timestamps = new Set();
        for (const element of textElements) {
          const timestamp = element.closest(timestampSelector);
          if (timestamp && node.contains(timestamp) &&
              /^\s*(?:\d{1,3}:)?\d{1,2}:\d{2}\s*$/.test(timestamp.textContent)) timestamps.add(timestamp);
        }
        const textMetrics = [], sponsorTextOffsets = [];
        // Keep the time and chapter readable as the visible player grows,
        // without letting text grow without bound on larger displays. The
        // native education hint and unrelated labels retain their own size.
        const contentSelector = `${timestampSelector}, .ytp-tooltip-title, .ytp-tooltip-progress-bar-pill-title`;
        const contentBoost = 1.15 + .15 * Math.max(0, Math.min(1, (box.width - 400) / 1200));
        for (const element of textElements) {
          const contentLabel = element.closest(contentSelector);
          const isContent = Boolean(contentLabel && node.contains(contentLabel));
          if (scale <= 1 && !isContent) continue;
          const style = getComputedStyle(element);
          const fontSize = parseFloat(style.fontSize), lineHeight = parseFloat(style.lineHeight);
          const factor = (isContent ? contentBoost : 1) / Math.max(1, scale);
          if (sponsorLayout && style.transform !== 'none') {
            // SponsorBlock uses em-based translations on the hint and, in big
            // mode, the timestamp. A font-size adjustment would change those
            // offsets; preserve the original offset using our own translate.
            const hint = element.matches('.ytp-tooltip-edu');
            const bigTime = element.matches('.ytp-tooltip-text') && node.closest('.ytp-big-mode');
            const units = hint ? -(node.classList.contains('sponsorTwoTooltips') ? 2 : 1) : bigTime ? 0.75 : null;
            if (units === null || style.translate !== 'none' || !(fontSize > 0) ||
                element.style.getPropertyValue('transform')) return;
            try {
              const matrix = new DOMMatrixReadOnly(style.transform);
              if (!matrix.is2D || Math.abs(matrix.a - 1) > 0.0001 || Math.abs(matrix.d - 1) > 0.0001 ||
                  Math.abs(matrix.b) > 0.0001 || Math.abs(matrix.c) > 0.0001 || Math.abs(matrix.e) > 0.0001 ||
                  Math.abs(matrix.f - units * fontSize) > 0.05) return;
              sponsorTextOffsets.push([element, 'translate', `0px ${matrix.f * (1 - factor)}px`]);
            } catch { return; }
          }
          if (Number.isFinite(fontSize) && fontSize > 0) textMetrics.push([element, 'font-size', `${fontSize * factor}px`]);
          if (Number.isFinite(lineHeight) && lineHeight > 0) textMetrics.push([element, 'line-height', `${lineHeight * factor}px`]);
        }
        const left = native.left + native.width * (1 - scale) / 2;
        const top = native.bottom - native.height * scale;
        const minLeft = safeLeft + 8 + extraLeft * scale;
        const maxLeft = safeRight - (native.width + extraRight) * scale - 8;
        const minTop = safeTop + 8 + extraTop * scale;
        const maxTop = safeBottom - (native.height + extraBottom) * scale - 24;
        const dx = (Math.max(minLeft, Math.min(left, maxLeft)) - left) / sx;
        // Individual scale is applied before the existing transform. Without
        // compensation it would also scale SponsorBlock's vertical offset.
        const dy = (Math.max(minTop, Math.min(top, maxTop)) - top) / sy -
          (scale - 1) * sponsorOffsetY;
        write(node, 'transform-origin', '50% 100%');
        write(node, 'scale', String(scale));
        write(node, 'translate', `${dx}px ${dy}px`);
        for (const [element, property, value] of textMetrics) write(element, property, value);
        for (const [element, property, value] of sponsorTextOffsets) write(element, property, value);
        if (!window.matchMedia?.('(forced-colors: active)')?.matches) {
          // YouTube owns the rounded backing, not the text span. Only adjust a
          // recognised pill with an existing translucent solid background;
          // unfamiliar, opaque or image-backed layouts remain native.
          const styledPills = new Set();
          for (const timestamp of timestamps) {
            const pill = timestamp.closest('.ytp-tooltip-bottom-text, .ytp-tooltip-progress-bar-pill');
            if (!pill || !node.contains(pill) || styledPills.has(pill)) continue;
            const style = getComputedStyle(pill);
            const colour = style.backgroundColor.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/);
            const alpha = colour && Number(colour[4]);
            if (!colour || !(alpha > 0 && alpha < 1) || style.backgroundImage !== 'none' ||
                !(parseFloat(style.borderTopLeftRadius) > 0)) continue;
            write(pill, 'background-color', `rgba(${colour[1]}, ${colour[2]}, ${colour[3]}, ${Math.min(1, alpha + 0.15)})`);
            styledPills.add(pill);
          }
          // Apply to text-bearing children as well as the native labels: a
          // descendant's own shadow otherwise overrides inherited readability.
          // This is text only; do not introduce a rectangular background.
          const shadowTargets = new Set([
            ...timestamps,
            ...labels.filter(label => label.matches('.ytp-tooltip-edu')),
          ]);
          for (const element of textElements) {
            const timeLabel = element.closest(timestampSelector);
            // Some layouts put a timestamp and chapter in one text node. A
            // text-only shadow is safe for the entire combined run; styling
            // a separate chapter element is unnecessary and is avoided.
            const combinedTime = timeLabel && [...element.childNodes].some(child =>
              child.nodeType === Node.TEXT_NODE && /^\s*(?:\d{1,3}:)?\d{1,2}:\d{2}(?:\s|$)/.test(child.textContent));
            if (timestamps.has(timeLabel) || combinedTime ||
                element.closest('.ytp-tooltip-edu')) shadowTargets.add(element);
          }
          // CSS shadow lengths are transformed along with the preview. Keep
          // the rendered shadow broadly consistent across player/preview sizes.
          const shadowScale = Math.max(0.5, Math.min(4, scale * Math.min(sx, sy)));
          const shadowLength = value => `${Number((value / shadowScale).toFixed(3))}px`;
          const shadow = `0 ${shadowLength(1)} ${shadowLength(2)} rgba(0, 0, 0, 1), ` +
            `0 0 ${shadowLength(3)} rgba(0, 0, 0, 1), 0 0 ${shadowLength(5)} rgba(0, 0, 0, 0.9)`;
          for (const element of shadowTargets) {
            write(element, 'text-shadow', shadow);
          }
        }
        if (hintNodes.some((text, index) => hintWasUnclipped[index] && hintFitsInternalClips(text, node) !== true)) {
          restore(); return;
        }
        // Font metrics may change wrapping and out-of-flow labels can extend
        // beyond the tooltip box. Refuse this override if the final geometry
        // clips a known label or puts it over the storyboard or seek bar.
        const imageBox = image.getBoundingClientRect();
        if (imageBox.left < safeLeft || imageBox.right > safeRight || imageBox.top < safeTop || imageBox.bottom > safeBottom) {
          restore(); return;
        }
        const labelRects = visualRects();
        if (nativeTextRects) {
          const finalTextRects = new Map([...textNodes].map(text => [text, textRect(text)]));
          for (const sponsor of sponsorTexts) {
            for (const other of textNodes) {
              if (sponsor === other || sponsor.parentElement === other.parentElement) continue;
              if (!textOverlaps(nativeTextRects.get(sponsor), nativeTextRects.get(other)) &&
                  textOverlaps(finalTextRects.get(sponsor), finalTextRects.get(other))) { restore(); return; }
            }
          }
        }
        if (labelRects.some(rect => {
          if (!rect.width || !rect.height) return false;
          const outside = rect.left < safeLeft || rect.right > safeRight || rect.top < safeTop || rect.bottom > safeBottom;
          const overlapsImage = rect.left < imageBox.right - 1 && rect.right > imageBox.left + 1 &&
            rect.top < imageBox.bottom - 1 && rect.bottom > imageBox.top + 1;
          return outside || overlapsImage;
        })) restore();
      } finally { observe(); if (sponsorTransitionActive) schedule(); }
    }
    function schedule() {
      if (player && !frame) frame = requestAnimationFrame(update);
    }
    function activateTrack(nextPlayer, nextTrack) {
      if (player === nextPlayer && track === nextTrack) return;
      stop(); resumeCandidate = null; player = nextPlayer; track = nextTrack; observe();
      for (const name of previewMotionEndEvents) player.addEventListener(name, onPreviewMotionEnd, true);
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(schedule); resizeObserver.observe(player);
      }
      window.addEventListener('resize', schedule, { passive: true }); schedule();
    }
    function suspendHover() {
      if (player && track) resumeCandidate = { player, track };
      stop();
    }
    function resumeHover() {
      if (document.hidden || suspended || !isWatchPath() || !document.hasFocus()) return;
      const candidate = resumeCandidate;
      resumeCandidate = null;
      if (!candidate?.player.isConnected || !candidate.track.isConnected ||
          !candidate.player.contains(candidate.track) ||
          candidate.player.closest('ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer') ||
          !candidate.track.getClientRects().length || !candidate.track.matches(':hover')) return;
      activateTrack(candidate.player, candidate.track);
    }
    document.addEventListener('pointerover', event => {
      if (suspended || !isWatchPath()) return;
      const hit = event.target.closest?.(trackSelector);
      const nextPlayer = hit?.closest('#movie_player');
      if (!nextPlayer || nextPlayer.closest('ytd-miniplayer, ytd-video-preview, ytd-reel-video-renderer')) return;
      const nextTrack = hit.closest('.ytp-progress-bar-container') || hit;
      activateTrack(nextPlayer, nextTrack);
    }, true);
    document.addEventListener('pointerout', event => {
      if (track && track.contains(event.target) && !track.contains(event.relatedTarget)) stop();
      if (resumeCandidate?.track.contains(event.target) && !resumeCandidate.track.contains(event.relatedTarget)) resumeCandidate = null;
    }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) suspendHover(); else resumeHover(); });
    document.addEventListener('fullscreenchange', schedule, true);
    window.addEventListener('blur', suspendHover);
    window.addEventListener('focus', resumeHover);
    window.addEventListener('yt-navigate-start', () => { suspended = true; resumeCandidate = null; stop(); }, true);
    window.addEventListener('yt-navigate-finish', () => { if (!pageSuspended) suspended = false; }, true);
    window.addEventListener('pagehide', () => { pageSuspended = suspended = true; resumeCandidate = null; stop(); }, true);
    window.addEventListener('pageshow', () => { if (pageSuspended) pageSuspended = suspended = false; }, true);
  }

  installTimelinePreviewSizing();
  if (typeof suite !== 'undefined') suite.installPlayerPresentation?.({
    document, window, keepHoverPreviews: CONFIG.keepHoverPreviews, disableVideoPreviews: CONFIG.disableVideoPreviews, timeDisplayMode: CONFIG.timeDisplayMode,
  });
  applyRoutePreferences();

  const observer = new MutationObserver((mutations) => {
    if (playerControlsNavigationPending || videoMirrorPageSuspended) return;
    if (dynamicNavigationPending) {
      if (mutations.some(mutationAffectsVideoMirror)) scheduleVideoMirrorSync();
      if (mutations.some(mutationAffectsLiveChat)) scheduleLiveChatSync();
      return;
    }
    const roots = new Set();
    let watchDynamicRootsChanged = false;
    let videoMirrorChanged = false;
    let liveChatChanged = false;
    let discoverCollapsibleChat = CONFIG.hideChat && liveChatOverride === null && isWatchPath();
    const routedTargets = new Set();

    for (const mutation of mutations) {
      if (typeof suite !== 'undefined' && suite.isUnrelatedFeedDecorationMutation?.(mutation)) continue;
      videoMirrorChanged ||= mutationAffectsVideoMirror(mutation);
      liveChatChanged ||= mutationAffectsLiveChat(mutation);
      if (
        discoverCollapsibleChat && mutation.addedNodes &&
        mutation.addedNodes.length &&
        Array.from(mutation.addedNodes).some(nodeContainsLiveChatFrame)
      ) {
        discoverCollapsibleChat = false;
        scheduleLiveChatCollapseAttempts();
      }

      addMutationApplyRoots(roots, mutation, routedTargets);
      watchDynamicRootsChanged ||=
        mutationChangesWatchDynamicRoots(mutation);
    }

    roots.forEach((root) => scheduleApply(root));
    if (videoMirrorChanged) scheduleVideoMirrorSync();
    if (liveChatChanged) scheduleLiveChatSync();
    if (watchDynamicRootsChanged) {
      configureDynamicMutationObserver();
    }
  });

  configureDynamicMutationObserver();

  if (needsTileFocusGuard) {
    document.addEventListener("keydown", event => {
      if (event.key === "Tab") syncRecommendationFocus();
    }, true);
  }
  if (CONFIG.disableTitleHashtagLinks) {
    document.addEventListener("click", handleTitleHashtagActivation, true);
    document.addEventListener("auxclick", handleTitleHashtagActivation, true);
    document.addEventListener("keydown", handleTitleHashtagActivation, true);
  }
  document.addEventListener("click", handleShortsClick, true);
  if (CONFIG.preferredVideoQuality !== "off") {
    document.addEventListener("click", handleManualQualitySelection, true);
    document.addEventListener("keydown", handleManualQualitySelection, true);
    document.addEventListener("loadedmetadata", handlePreferredQualityMetadata, true);
  }
  document.addEventListener("click", handleTheaterModeToggle, true);
  if (CONFIG.enableTheaterMode) document.addEventListener("keydown", handleTheaterModeKeyDown, true);
  if (CONFIG.enableTheaterMode) document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTheaterModeAttempts();
    else scheduleTheaterModeAttempts();
  }, true);
  document.addEventListener("click", handleDescriptionClick, true);
  document.addEventListener("click", handleCleanVideoUrlSelection, true);
  document.addEventListener("keydown", handleCleanVideoUrlSelection, true);
  document.addEventListener("copy", handleCleanVideoUrlCopy, true);
  if (CONFIG.enableTimelineWheelSeek) document.addEventListener("wheel", handleTimelineWheelSeek, {
    capture: true,
    passive: false,
  });
  if (CONFIG.enableFullscreenComments) document.addEventListener("wheel", handleFullscreenCommentsWheel, {
    capture: true,
    passive: false,
  });
  if (CONFIG.enablePlayerWheelVolume) document.addEventListener("wheel", handleWheelVolume, {
    capture: true,
    passive: false,
  });
  document.addEventListener("fullscreenchange", syncFullscreenComments, true);
  document.addEventListener("fullscreenchange", hideVideoMirrorTooltip, true);
  document.addEventListener("fullscreenchange", scheduleVideoMirrorSync, true);
  if (CONFIG.enableLiveChatButton) document.addEventListener("fullscreenchange", handleLiveChatFullscreenChange, true);
  if (CONFIG.stopWatchedAutoplay) installWatchedAutoplayGuard();
  document.addEventListener("loadedmetadata", handleVideoMirrorMetadata, true);
  document.addEventListener("keydown", handleVideoMirrorKeyDown);
  document.addEventListener("mousedown", handleMouseDown, true);
  document.addEventListener("mouseup", handleMouseUp, true);
  document.addEventListener("contextmenu", handleContextMenu, true);

  // Focus moving between player controls must not cancel a held right button.
  window.addEventListener("blur", handleWindowBlur, false);
  window.addEventListener("blur", hideVideoMirrorTooltip, true);
  window.addEventListener("resize", refreshVideoMirrorTooltip, true);
  window.addEventListener("yt-navigate-start", handleNavigateStart, true);
  window.addEventListener("yt-navigate-finish", handleNavigateFinish, true);
  if (CONFIG.convertShortsToWatch && window.navigation) {
    window.navigation.addEventListener("navigate", trackScriptedReturnToShorts);
    window.addEventListener("pagehide", () => clearTimeout(shortsWatchConfirmation), true);
    document.addEventListener("loadedmetadata", event => {
      if (event.target?.localName === "video" && event.target.closest("#movie_player")) confirmShortsWatchResult();
    }, true);
  }
  window.addEventListener(
    "yt-page-data-updated",
    () => {
      if (videoMirrorPageSuspended) return;
      if (dynamicNavigationPending) {
        recoverPlayerControls(null, true);
        scheduleVideoMirrorSync();
        scheduleLiveChatSync();
        return;
      }
      if (CONFIG.convertShortsToWatch && window.navigation) confirmShortsWatchResult();
      scheduleVideoMirrorSync();
      scheduleLiveChatSync();
      schedulePreferredQualityAttempts();
      syncFullscreenComments();
      configureDynamicMutationObserver();
      scheduleApply(document);
      scheduleLiveChatCollapseAttempts();
    },
    true,
  );

  window.addEventListener(
    "pagehide",
    () => {
      dynamicNavigationPending = true;
      videoMirrorPageSuspended = true;
      playerControlsNavigationPending?.stop?.();
      clearTheaterModeAttempts();
      resetLiveChat();
      clearPreferredQualityAttempts(true);
      resetVideoMirror();
      document.documentElement?.removeAttribute(FULLSCREEN_COMMENTS_ATTRIBUTE);
      cancelScheduledAnimationWork();
      clearLiveChatCollapseAttempts();
      clearPlayerLayoutRefreshAttempts();
      clearCleanVideoUrlCopy();
    },
    true,
  );

  window.addEventListener(
    "pageshow",
    () => {
      if (videoMirrorPageSuspended) {
        dynamicNavigationPending = false;
        preferredQualityNavigationPending = false;
        confirmedControlsRoute = getVideoMirrorRouteId();
        playerControlsNavigationPending = false;
      }
      videoMirrorPageSuspended = false;
      // An initial pageshow can arrive after SPA navigation has begun. Only
      // an actual pagehide restoration can clear that unfinished handoff.
      if (dynamicNavigationPending) return;
      schedulePreferredQualityAttempts();
      scheduleTheaterModeAttempts();
      scheduleVideoMirrorSync();
      scheduleLiveChatSync();
      ensureStyles();
      syncFullscreenComments();
      configureDynamicMutationObserver();
      scheduleApply(document);
      scheduleLiveChatCollapseAttempts();
      schedulePlayerLayoutRefreshAttempts();
    },
    true,
  );
})();
