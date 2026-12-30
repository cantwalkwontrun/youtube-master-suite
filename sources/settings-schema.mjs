// Pure settings policy shared by import, read and guarded save. No DOM or storage access.
export function createSettingsSchema(catalogue, menuLayouts, maxRecordLength) {
  const defaults = Object.freeze({
    ...catalogue.defaults, sidebarExtras: "",
    colourMode: "default", palette: "teal-coral", viewerColour: "#82A3E6", ownerColour: "#FF9F1C",
    compactComments: true, hideCommentControls: true,
    hideShorts: true, hideWatchedVideos: true, hideLiveVideos: false, hideUpcomingStreams: true,
    hideMixes: true, hidePodcasts: true, hideMembersOnly: true,
    watchedThreshold: "90", yellowCaptions: true, mirrorButton: true, liveChatButton: true, theatreMode: true,
    preferredVideoQuality: "off", timelinePreviewSize: "auto", hideFullscreenQuickActions: false,
    keepHoverPreviews: false, timeDisplayMode: "native",
    wheelVolume: true, wheelStep: "5", wheelSeek: false, wheelSeekStep: "5", hideRelated: true, hideChat: true, hideInfoCards: true,
    hideEndScreens: true, fullscreenComments: true, disableTitleHashtagLinks: false, miniplayerEnabled: true,
    corner: "top-right", queueInfo: true, miniplayerSizeMode: "auto", miniplayerWidth: 720,
    headerSettingsIcon: "colour", playerSettingsIcon: "monochrome",
    showRydTooltipBar: false,
    showDeArrowTitleButton: false,
    showDeArrowQueueButton: true,
    ...menuLayouts.visibilityDefaults, menuGroupChannelTools: true,
    menuLayout: null,
    menuItemOrder: Object.freeze(["playNext", "addToQueue", "watchLater", "savePlaylist", "download", "hype", "share",
      "notInterested", "channelAge", "dontRecommend", "report", "channelTools"]),
  });
  const choices = Object.freeze({
    ...catalogue.choices,
    colourMode: ["default", "preset", "custom", "off"],
    palette: ["teal-coral", "lavender-gold", "cyan-rose"],
    watchedThreshold: ["5", "10", "25", "50", "75", "80", "90", "95", "100"], wheelStep: ["1", "2", "5", "10"], wheelSeekStep: ["2", "5", "10", "20"],
    preferredVideoQuality: ["off", "highest", "tiny", "small", "medium", "large", "hd720", "hd1080", "hd1440", "hd2160"],
    timelinePreviewSize: ["auto", "small", "medium", "large", "native"],
    timeDisplayMode: ["native", "elapsed", "remaining"],
    corner: ["top-right", "bottom-right", "bottom-left", "top-left"],
    miniplayerSizeMode: ["auto", "custom"],
    headerSettingsIcon: ["off", "colour", "monochrome"], playerSettingsIcon: ["off", "colour", "monochrome"],
  });
  const palettes = Object.freeze({
    dark: {
      "teal-coral": ["#80CBC4", "#FFAB91"], "lavender-gold": ["#B39DDB", "#FFD54F"], "cyan-rose": ["#81D4FA", "#F48FB1"],
    },
    light: {
      "teal-coral": ["#00695C", "#A83222"], "lavender-gold": ["#65409B", "#806000"], "cyan-rose": ["#006A8E", "#A82659"],
    },
  });
  const previousDefaultMenuOrder = ["playNext", "addToQueue", "watchLater", "savePlaylist", "download", "share",
    "notInterested", "dontRecommend", "report", "channelAge", "channelTools"];
  function isPreviousDefaultMenuOrder(value) {
    return Array.isArray(value) && value.length === previousDefaultMenuOrder.length &&
      value.every((item, index) => item === previousDefaultMenuOrder[index]);
  }
  function normaliseHex(value) {
    return typeof value === "string" && /^#?[0-9a-f]{6}$/i.test(value.trim())
      ? "#" + value.trim().replace(/^#/, "").toUpperCase() : null;
  }
  function migrateLegacySettings(input, strict = false) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    if (strict && Object.getPrototypeOf(input) !== Object.prototype) return null;
    const result = { ...input };
    const retired = {
      autoLoadFilteredHome: value => typeof value === 'boolean',
      showHomeLoadMore: value => typeof value === 'boolean',
      homeLoadBatchLimit: value => ['1', '3', '5', '10'].includes(value),
      homeLoadDelay: value => ['3', '5', '10'].includes(value),
    };
    for (const [name, valid] of Object.entries(retired)) if (Object.hasOwn(result, name)) {
      if (strict && !valid(result[name])) return null;
      delete result[name];
    }
    if (Object.hasOwn(result, 'hideFeedMovies')) {
      if (strict && (typeof result.hideFeedMovies !== 'boolean' ||
        Object.hasOwn(result, 'showFilms') && result.showFilms !== !result.hideFeedMovies)) return null;
      if (!Object.hasOwn(result, 'showFilms') && typeof result.hideFeedMovies === 'boolean') result.showFilms = !result.hideFeedMovies;
      delete result.hideFeedMovies;
    }
    if (Object.hasOwn(result, 'showFilms')) {
      if (strict && typeof result.showFilms !== 'boolean') return null;
      if (typeof result.showFilms === 'boolean') {
        const visibility = result.showFilms ? (result.hidePayToWatchCards === false ? 'all' : 'free') : 'none';
        if (strict && Object.hasOwn(result, 'filmVisibility') && result.filmVisibility !== visibility) return null;
        if (!Object.hasOwn(result, 'filmVisibility')) result.filmVisibility = visibility;
      }
      delete result.showFilms;
    }
    // Older partial records can predate either film switch.
    if (!Object.hasOwn(result, 'filmVisibility') && result.hidePayToWatchCards === false) result.filmVisibility = 'all';
    return result;
  }
  // Store only short, stable destination identifiers, never channel names or raw URLs.
  const validExtras = value => typeof value === 'string' && value.length <= 2048 && /^(?:[0-9a-f]{12})*$/.test(value);
  function validate(input) {
    const result = { ...defaults, menuItemOrder: [...defaults.menuItemOrder] };
    if (!input || typeof input !== "object" || Array.isArray(input)) return result;
    input = migrateLegacySettings(input);
    for (const [name, fallback] of Object.entries(defaults)) {
      if (!Object.hasOwn(input, name)) continue;
      const value = input[name];
      if (typeof fallback === "boolean") {
        if (typeof value === "boolean") result[name] = value;
      } else if (name === "sidebarExtras") {
        if (validExtras(value)) result[name] = value;
      } else if (name === "miniplayerWidth") {
        if (Number.isInteger(value) && value >= 320 && value <= 1200) result[name] = value;
      } else if (name === "menuItemOrder") {
        if (Array.isArray(value) && value.length <= defaults.menuItemOrder.length) {
          // Adopt the revised default without overwriting explicitly rearranged menus.
          if (isPreviousDefaultMenuOrder(value)) continue;
          const order = [...new Set(value.filter(item => typeof item === "string" && defaults.menuItemOrder.includes(item)))];
          result[name] = [...order, ...defaults.menuItemOrder.filter(item => !order.includes(item))];
        }
      } else if (name === "menuLayout") {
        result[name] = value === null ? null : menuLayouts.validate(value);
      } else if (name === "viewerColour" || name === "ownerColour") {
        result[name] = normaliseHex(value) || fallback;
      } else if (choices[name]?.includes(value)) result[name] = value;
    }
    // Preserve the formerly effective editor visibility once. The returned
    // layout no longer contains Hype, so later Player edits take precedence.
    // Reads do not write or replace the existing settings record.
    if (result.menuLayout) {
      const legacyHype = input.menuLayout.nodes.find(node => node.id === 'hype');
      if (legacyHype) result.menuShowHype = legacyHype.visible;
    }
    // Resolve opposing presentation choices deterministically, including imports.
    if (result.relatedBelowPlayer) result.hideRelated = false;
    if (result.disableVideoPreviews) result.keepHoverPreviews = false;
    if (result.hideAllComments) result.fullscreenComments = false;
    // Recover a corrupted or manually edited record without hiding all access.
    if (result.headerSettingsIcon === "off" && result.playerSettingsIcon === "off") result.headerSettingsIcon = defaults.headerSettingsIcon;
    return result;
  }
  function savedSettingsAreWritable(raw) {
    if (raw === null) return true;
    if (typeof raw !== "string" || raw.length > maxRecordLength) return false;
    try {
      const record = JSON.parse(raw);
      if (!record || typeof record !== "object" || Array.isArray(record) ||
          Object.keys(record).some(name => name !== "version" && name !== "values") ||
          record.version !== 1 || !record.values || typeof record.values !== "object" || Array.isArray(record.values)) return false;
      const migrated = migrateLegacySettings(record.values, true);
      if (!migrated) return false;
      for (const [name, value] of Object.entries(migrated)) {
        if (!Object.hasOwn(defaults, name)) return false;
        const fallback = defaults[name];
        if (typeof fallback === "boolean") {
          if (typeof value !== "boolean") return false;
        } else if (name === "sidebarExtras") {
          if (!validExtras(value)) return false;
        } else if (name === "miniplayerWidth") {
          if (!Number.isInteger(value) || value < 320 || value > 1200) return false;
        } else if (name === "menuItemOrder") {
          if (!Array.isArray(value) || value.length > defaults.menuItemOrder.length ||
              new Set(value).size !== value.length || value.some(item => !defaults.menuItemOrder.includes(item))) return false;
        } else if (name === "menuLayout") {
          if (value !== null && !menuLayouts.validate(value)) return false;
        } else if (name === "viewerColour" || name === "ownerColour") {
          if (!normaliseHex(value)) return false;
        } else if (!choices[name]?.includes(value)) return false;
      }
      return !(record.values.headerSettingsIcon === "off" && record.values.playerSettingsIcon === "off");
    } catch { return false; }
  }
  return { defaults, choices, palettes, normaliseHex, isPreviousDefaultMenuOrder, migrateLegacySettings, validate, savedSettingsAreWritable };
}
