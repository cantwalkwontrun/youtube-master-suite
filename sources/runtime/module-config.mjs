// Registration order also determines the cascade order of shared styles.
export const modules = [
  {
    id: "commentCleaner",
    path: "sources/modules/youtube-comment-cleaner.user.js",
    label: "Comment Cleaner",
    phase: "document-idle",
  },
  {
    id: "feedUiCleaner",
    path: "sources/modules/youtube-feed-ui-cleaner.user.js",
    label: "Feed UI Cleaner",
    phase: "document-idle",
  },
  {
    id: "miniplayerButtonRestorer",
    path: "sources/modules/youtube-miniplayer-button-restorer.user.js",
    label: "Miniplayer Button Restorer",
    phase: "document-idle",
  },
  {
    id: "pageCoherence",
    path: "sources/modules/youtube-page-coherence.user.js",
    label: "Page Coherence Guard",
    phase: "document-idle",
  },
  {
    id: "playerPreferencesLite",
    path: "sources/modules/youtube-player-preferences-lite.user.js",
    label: "Player Preferences Lite",
    phase: "document-idle",
  },
  {
    id: "scrollMiniplayer",
    path: "sources/modules/youtube-scroll-miniplayer.user.js",
    label: "Scroll Miniplayer",
    phase: "document-idle",
  },
  {
    id: "watchLayoutCleaner",
    path: "sources/modules/youtube-watch-layout-cleaner.user.js",
    label: "Watch Layout Cleaner",
    phase: "document-start",
  },
  {
    id: "suiteSettings",
    path: "sources/modules/youtube-suite-settings.user.js",
    label: "Suite Settings",
    phase: "document-start",
  },
];
