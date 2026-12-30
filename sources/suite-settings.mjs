import { createSettingsSchema } from './settings-schema.mjs';
import { sidebarLinks } from './sidebar-links.mjs';
import { createFeatureCatalogue } from './feature-catalogue.mjs';
import { createMenuLayout } from './menu-layout.mjs';

// The builder embeds this factory alongside the schema and sidebar discovery helpers.
// No values from storage are used as HTML, selectors, URLs or arbitrary CSS.
export function createSuiteSettings(getStorage, isDarkTheme, catalogue = createFeatureCatalogue(), menuLayouts = createMenuLayout()) {
  const key = "yt-master-suite.settings.v1";
  // Reserve space for the optional 2 KiB sidebar selection alongside existing settings.
  const maxRecordLength = 8192 + 2048;
  const cornerKey = "yt-master-suite.scroll-miniplayer.corner.v1";
  const { defaults, choices, palettes, normaliseHex, isPreviousDefaultMenuOrder, migrateLegacySettings, validate, savedSettingsAreWritable } =
    createSettingsSchema(catalogue, menuLayouts, maxRecordLength);

  function read() {
    try {
      const storage = getStorage();
      const raw = storage.getItem(key);
      let record = null;
      if (raw && raw.length <= maxRecordLength) {
        try { record = JSON.parse(raw); } catch { /* Keep defaults, but still read the existing corner. */ }
      }
      const values = validate(record?.version === 1 ? record.values : null);
      // Keep the miniplayer's existing synchronised corner as its one source of truth.
      const corner = storage.getItem(cornerKey);
      if (choices.corner.includes(corner)) values.corner = corner;
      return values;
    } catch { return { ...defaults, menuItemOrder: [...defaults.menuItemOrder] }; }
  }
  const initialValues = read();
  Object.freeze(initialValues.menuItemOrder);
  if (initialValues.menuLayout) {
    initialValues.menuLayout.nodes.forEach(Object.freeze);
    Object.freeze(initialValues.menuLayout.nodes);
    Object.freeze(initialValues.menuLayout);
  }
  const initial = Object.freeze(initialValues);
  // Reads deliberately fail open, but an editor must never turn an unknown or
  // damaged saved record into a valid-looking new one by silently discarding it.
  function save(input) {
    if (input && Object.hasOwn(input, 'menuLayout') && input.menuLayout !== null && !menuLayouts.validate(input.menuLayout)) {
      return { ok: false, error: "The video menu layout is invalid. Check submenu names, placement and nesting before saving." };
    }
    if (input?.headerSettingsIcon === "off" && input?.playerSettingsIcon === "off") {
      return { ok: false, error: "Keep at least one settings button enabled." };
    }
    const values = validate(input);
    const desired = JSON.stringify({ version: 1, values });
    if (desired.length > maxRecordLength) return { ok: false, error: "Saved settings would exceed the supported size. Shorten submenu names or remove unused submenus." };
    let storage, previous, previousCorner;
    let cornerAttempted = false;
    try {
      storage = getStorage(); previous = storage.getItem(key);
      previousCorner = storage.getItem(cornerKey);
      if (!savedSettingsAreWritable(previous) ||
          (previousCorner !== null && !choices.corner.includes(previousCorner))) {
        return { ok: false, error: "Saved settings are incompatible or damaged. Nothing was overwritten; recover the existing data before saving." };
      }
      storage.setItem(key, desired);
      if (storage.getItem(key) !== desired || storage.getItem(cornerKey) !== previousCorner) throw Error('Settings changed during save');
      if (previousCorner !== values.corner) {
        cornerAttempted = true;
        storage.setItem(cornerKey, values.corner);
      }
      if (storage.getItem(key) !== desired || storage.getItem(cornerKey) !== values.corner) throw Error('Settings were not retained');
      return { ok: true, values };
    } catch {
      // A storage write may take effect before it throws. Restore both owned
      // partial values, preserving a newer save or clear from another window.
      try {
        if (cornerAttempted && storage?.getItem(key) === desired && storage.getItem(cornerKey) === values.corner) {
          if (previousCorner === null) storage.removeItem(cornerKey);
          else storage.setItem(cornerKey, previousCorner);
        }
      } catch { /* Attempt main-record recovery even if corner recovery fails. */ }
      try {
        if (previous !== undefined && storage?.getItem(key) === desired) {
          if (previous === null) storage.removeItem(key);
          else storage.setItem(key, previous);
        }
      } catch { /* Storage may remain unavailable; report the failure below. */ }
      return { ok: false, error: "Settings could not be saved. Browser storage is unavailable or full." };
    }
  }
  function colours(values = initial, dark = isDarkTheme()) {
    const checked = validate(values);
    if (checked.colourMode === "off") return null;
    if (checked.colourMode === "preset") return palettes[dark ? "dark" : "light"][checked.palette];
    if (checked.colourMode === "custom") return [checked.viewerColour, checked.ownerColour];
    return [defaults.viewerColour, defaults.ownerColour];
  }
  function overrides(id, config) {
    const values = initial;
    if (id === "commentCleaner") {
      const pair = colours();
      return {
        compactComments: values.compactComments, hideCommentControls: values.hideCommentControls,
        colourCommenters: values.colourMode !== "off",
        commenterColour: values.colourMode === "preset" ? "var(--ytms-viewer-colour, #82a3e6)" : (pair?.[0] || defaults.viewerColour),
        uploaderColour: values.colourMode === "preset" ? "var(--ytms-owner-colour, #ff9f1c)" : (pair?.[1] || defaults.ownerColour),
      };
    }
    if (id === "feedUiCleaner") return {
      ...Object.fromEntries(["hideHomeCategories", "hideNotifications", "hideVoiceSearch", "hideCreateButton", "hideSidebarSections", "hideGuideFooter", "hideFeedShelves", "hideFeedNudges", "hideHistoryAuxActions"].map(name => [name, values[name]])),
      tightenFeedGrid: values.compactFeedSpacing,
      showTemporaryRevealControl: values.showTemporaryRevealControl,
      filterProfiles: Object.fromEntries(Object.entries(config.filterProfiles).map(([route, profile]) => [route, {
        ...profile, mixes: values.hideMixes, membersOnly: values.hideMembersOnly, podcasts: values.hidePodcasts,
      }])),
    };
    if (id === "playerPreferencesLite") return {
      convertShortsToWatch: values.redirectShorts, hideMerchShelf: values.hideMerchandise,
      hideDonationShelf: values.hideDonationShelf,
      disableVideoPreviews: values.disableVideoPreviews,
      useStandardMastheadLogo: values.useStandardMastheadLogo, hidePayToWatchCards: values.hidePayToWatchCards,
      showAutoplayUpNextCard: values.showAutoplayUpNextCard, enableCleanVideoUrlCopy: values.enableCleanVideoUrlCopy,
      requireRightMouseButtonForWheelVolume: values.requireRightMouseButtonForWheelVolume,
      hideMetadataTeaserCarousel: values.hideVideoMetadata, hideInfoPanel: values.hideInfoPanels, hideAskButton: values.hideAskPanels,
      ...Object.fromEntries(["hideShareButton", "hideThanksButton", "hideJoinButton", "hideInlineSaveButton", "hideStatementBanners", "hideBrandVideoShelf", "hideHashtags", "collapseDescriptionBlankRows", "hideStructuredDescription"].map(name => [name, values[name]])),
      hideShorts: values.hideShorts, hideWatchedVideos: values.hideWatchedVideos,
      hideLiveVideos: values.hideLiveVideos, hideUpcomingStreams: values.hideUpcomingStreams,
      stopWatchedAutoplay: values.stopWatchedAutoplay,
      watchedVideoThresholdPercent: Number(values.watchedThreshold),
      useReadableYellowCaptions: values.yellowCaptions, enableVideoMirrorButton: values.mirrorButton,
      enableLiveChatButton: values.liveChatButton,
      enableTheaterMode: values.theatreMode, enablePlayerWheelVolume: values.wheelVolume, enableTimelineWheelSeek: values.wheelSeek, timelineWheelSeekStep: Number(values.wheelSeekStep),
      preferredVideoQuality: values.preferredVideoQuality, hideFullscreenQuickActions: values.hideFullscreenQuickActions,
      timelinePreviewSize: values.timelinePreviewSize,
      keepHoverPreviews: values.keepHoverPreviews, timeDisplayMode: values.timeDisplayMode,
      wheelVolumeStep: Number(values.wheelStep), hideRelatedVideos: values.hideRelated,
      hideChat: values.hideChat, hideInfoCards: values.hideInfoCards,
      hideEndScreenRecommendationGrid: values.hideEndScreens, enableFullscreenComments: values.fullscreenComments,
      disableTitleHashtagLinks: values.disableTitleHashtagLinks,
      showRydTooltipBar: values.showRydTooltipBar,
      showDeArrowTitleButton: values.showDeArrowTitleButton,
      feedFilterProfiles: Object.fromEntries(Object.entries(config.feedFilterProfiles).map(([route, profile]) => [route, {
        ...profile, ...(Object.hasOwn(profile, 'payToWatchCards') ? { payToWatchCards: values.hidePayToWatchCards } : {}),
        watchedVideos: route === "history" ? false : values.hideWatchedVideos,
      }])),
    };
    if (id === "scrollMiniplayer") return {
      enabled: values.miniplayerEnabled, showCompactQueueInfo: values.queueInfo,
      sizeMode: values.miniplayerSizeMode === "custom" ? "fixed" : "dynamic", customWidth: values.miniplayerWidth,
    };
    if (id === "watchLayoutCleaner") return {
      collapseEmptySidebar: values.collapseEmptySidebar,
      relatedVideosHideBreakpointPx: values.hideRelated ? config.relatedVideosHideBreakpointPx : 0,
      showDeArrowQueueButton: values.showDeArrowQueueButton,
    };
    if (id === "miniplayerButtonRestorer") return { enabled: values.restoreMiniplayerButton };
    return {};
  }
  const isValidMenuLayout = value => value === null || menuLayouts.validate(value) !== null;
  return Object.freeze({ key, cornerKey, maxRecordLength, defaults, initial, read, save, validate, migrateLegacySettings, colours, normaliseHex, overrides, isPreviousDefaultMenuOrder,
    isValidMenuLayout, sidebarLinks, features: catalogue.definitions });
}
