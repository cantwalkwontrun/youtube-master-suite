# Suite internals and regression baseline

Baseline 09274e4 (1.2.221) has a 1,731,876-byte installable script, eight locked standalone sources, 41 shared source files and a 2,699-line builder. The suite boots at document start, top frame only. Consent runs the optional-cookie handler and returns. YouTube opens scoped GM storage, prepares migrations, constructs services, registers the modules, publishes health, starts idle work and then starts the opted-in custom script. Keep module registration order, CSS order and ready phases stable.

## Runtime ownership

The builder reads the registry in `sources/runtime/module-config.mjs` and validates each ID, filename, version and hash against the canonical sources. It embeds the runtime and feature factories in one userscript. There is no runtime import step. Runtime `.js` fragments share the generated private scope. Runtime `.mjs` helpers expose explicit inputs and can be tested directly. The transform self-tests load only in self-test mode.

| Owner | Lifetime and boundaries |
| --- | --- |
| Builder | Compiles standalone sources, reuses matching helpers, embeds assets and produces the single script and manifest |
| Storage bootstrap and context | Scope the GM API, coordinate legacy migration and wait for an existing snapshot or explicit empty baseline. Release temporary listeners on success, failure or timeout |
| Settings schema and suite settings | Normalise and migrate data, validate writes, read settings and prepare each module's configuration. Live corner changes share the settings transaction. Sidebar discovery only reads native links |
| Lifecycle and feature startup | Register Watch Layout Cleaner and Suite Settings at document start. Initialise six remaining modules at idle. Guard nested feature startup against duplicate calls and isolate installation failures |
| Window events and batch | Share a dispatcher per event and capture mode. Remove one-shot callbacks before invocation, skip removed entries and release the empty group. Flush deferred work at the outermost batch boundary |
| Mutation coverage and broker | Normalise logical registrations, route batches, preserve undelivered records during a swap and invalidate disconnected generations synchronously. Coalesce native teardown in a microtask |
| Styles and diagnostics | Hold ordered module styles, publish health and keep bounded local errors. The optional diagnostics interval is disabled by default |
| Feature modules | Keep native DOM ownership and route-specific state close to each feature. Navigation, suspension, visibility and disposal have different recovery conditions. The miniplayer installer retains a bounded polling fallback for missing controls |

## Feature dependencies

| Owner | Responsibilities and dependencies | Regression surfaces |
| --- | --- | --- |
| Comment Cleaner | Comment ownership, controls, compact rows and author colours depend on active watch identity, rendered comments and settings colours | delayed comments, replacements, playlists, recycled threads |
| Feed UI Cleaner | Home and feed presentation, badges, mixes, members, podcasts, History actions and temporary reveal share card attributes, filter profiles and channel age | Home, History, Search, shelves, channel tabs, revealed cards |
| Miniplayer Button Restorer | Native button, keyboard and tooltip depend on eligible watch routes and player controls | controls replacement, fullscreen, page suspension |
| Page Coherence | Snapshot player, route, metadata, queue and comments before recovery or stale hiding | navigation, retained players, failed loads, queue changes |
| Player Preferences Lite | Player discovery, volume memory, quality, theatre, captions, mirror, keyboard, wheel, timeline, live chat, fullscreen comments, links and Shorts conversion share route state and visibility checks. Discovery filters read card evidence, channel age, films and watch progress | ads, live, fullscreen, playlists, Shorts, disabled features, soft navigation |
| Scroll Miniplayer | Player ownership, placeholder, floating geometry, close, drag, corner and queue info depend on watch visibility, navigation lock and corner writes | scroll, resize, Back/Forward, teardown, reparenting |
| Watch Layout Cleaner | Description, related rail, playlist and queue controls, drag, badges, previews and layout CSS use native watch surfaces and shared queue matching | queue transitions, miniplayer, fullscreen, delayed sidebar |
| Suite Settings | Header and player launchers, panel, shortcuts, tabs, backup, channels, updates, extensions, custom JS and support use settings-panel-dom, menu-editor, channel-age-dialog, settings-extra-controls, settings-support-panel and custom-javascript-panel | keyboard, reload, competing saves, import, reset and dialog dismissal |

The settings module starts the compact native queue, video menu, player presentation and feature installers. Player controls use native playback controls and playhead markers. Discovery controls own the guide, channel landing and supplemental feed rules. Layout and miniplayer controls own watch and floating surfaces. Membership offers, DeArrow guard and feedback confirmation monitor their respective native UI. Current queue menu, queue header actions, queue collapse, native menu visibility and Watch Later controls use the live menu, queue identity and menu layout. Queue menu bindings are conditional on unique queue videos. Support, runtime errors, diagnostics and the performance monitor are local. The feature catalogue supplies labels, defaults and choices.

## Persistence contract

The four grants read, write, subscribe and unsubscribe. storage-context scopes by container and private context. isolated-storage imports the allowlisted legacy snapshot via storage-bootstrap. Rollback, interrupted saves and coordination use settings-write-guard. Legacy records and lock keys have distinct roles. Preserve unknown settings handling, menu ordering, migration precedence, storage limits and the shared corner lock.

- `yt-master-suite.channel-age.v1`
- `yt-master-suite.channel-filters-write.v1`
- `yt-master-suite.context.v1`
- `yt-master-suite.corner-write.v1`
- `yt-master-suite.custom-javascript-write.v1`
- `yt-master-suite.custom-javascript.v1`
- `yt-master-suite.marker-write.v1`
- `yt-master-suite.player-volume.v1`
- `yt-master-suite.playhead-image.v1`
- `yt-master-suite.scroll-miniplayer.corner.v1`
- `yt-master-suite.settings-write.v1`
- `yt-master-suite.settings.v1`
- `yt-master-suite.storage-empty-baseline.v1`
- `yt-master-suite.storage-migration-started.v1`
- `yt-master-suite.storage-migration.v1`
- `yt-master-suite.update-source-write.v1`
- `yt-master-suite.update-source.v1`

Guard records can also use the interrupted and recovery suffixes. Volume and custom JavaScript are separate from settings backups. No profile contents are recorded here.

## Settings index

All 177 default keys (including 125 catalogue entries) pass through settings-schema and suite-settings. The table groups direct source references and configuration overrides by consumer. File stems omit the youtube- prefix and extensions. This is a dependency index. A reference alone does not demonstrate the visible effect of a setting.

| Consumer dependencies | Keys |
| --- | --- |
| discovery-controls | `channelDefaultVideos`, `disableThemedHover`, `feedColumns`, `fullFeedTitles`, `fullWidthChannel`, `hideAIChapters`, `hideChannelBanner`, `hideCommentGifs`, `hideExplore`, `hideHomeFeaturedBanners`, `hideHomePosts`, `hideOpenApp`, `hidePaidSearchEpisodes`, `hidePremiumUpsells`, `hideSearchAI`, `hideSearchPrompts`, `hideSidebarSubscriptions`, `hideSubscriptionsChannels`, `hideSubscriptionsHeaders`, `hideThumbnailBadges`, `hideViewsIcon`, `homeList`, `homeRedirect`, `interfaceTheme`, `listChannelHeaders`, `logoToSubscriptions`, `pauseChannelTrailers`, `restoreSubscriptionsLink`, `searchThumbnailSize`, `shortsColumns`, `squareCorners`, `subscriptionsList`, `viewsSeparateLine` |
| player-controls | `classicProgressColour`, `disableAmbientMode`, `disableAutoplay`, `disableNumberKeySeeking`, `disablePlayerBlur`, `disableStableVolume`, `embedHidePauseOverlay`, `embedHideShare`, `hideClipButton`, `hideJumpAhead`, `hideNextButton`, `hidePlayerAnnotations`, `hidePlayerWatermark`, `originalAudio`, `playerBackground`, `playerControlsBackground`, `transcriptDownload` |
| player-preferences-lite | `collapseDescriptionBlankRows`, `enableCleanVideoUrlCopy`, `hideAskPanels`, `hideBrandVideoShelf`, `hideDonationShelf`, `hideHashtags`, `hideInfoPanels`, `hideInlineSaveButton`, `hideJoinButton`, `hideMerchandise`, `hideShareButton`, `hideStatementBanners`, `hideStructuredDescription`, `hideThanksButton`, `hideVideoMetadata`, `requireRightMouseButtonForWheelVolume`, `showAutoplayUpNextCard`, `stopWatchedAutoplay`, `useStandardMastheadLogo` |
| watch-layout-cleaner | `collapseEmptySidebar` |
| comment-cleaner, suite-settings | `colourMode`, `ownerColour`, `viewerColour` |
| comment-cleaner, settings-panel-dom, suite-settings | `compactComments`, `hideCommentControls` |
| feed-ui-cleaner | `compactFeedSpacing`, `hideCreateButton`, `hideFeedNudges`, `hideFeedShelves`, `hideGuideFooter`, `hideHistoryAuxActions`, `hideHomeCategories`, `hideNotifications`, `hideVoiceSearch`, `showTemporaryRevealControl` |
| runtime/feature-startup, compact-native-queue | `compactNativeQueue` |
| build-master, watch-layout-cleaner | `uniqueQueueVideos` |
| runtime/storage, isolated-storage, scroll-miniplayer, suite-backup, suite-settings | `corner` |
| current-queue-menu | `currentQueueMenu` |
| player-preferences-lite, suite-settings | `disableTitleHashtagLinks`, `fullscreenComments`, `hideChat`, `hideEndScreens`, `hideInfoCards`, `hideShorts`, `mirrorButton`, `preferredVideoQuality`, `redirectShorts`, `showDeArrowTitleButton`, `showRydTooltipBar`, `theatreMode`, `watchedThreshold`, `wheelSeek`, `wheelSeekStep`, `wheelStep`, `wheelVolume`, `yellowCaptions` |
| discovery-controls, player-preferences-lite, player-presentation, suite-settings | `disableVideoPreviews` |
| membership-offers | `dismissMembershipOffers` |
| discovery-controls, feed-ui-cleaner | `filmVisibility`, `hideFeedAiContent`, `hideFeedCollaborations`, `hideFeedDubbed`, `hideFeedFeatured`, `hideFeedPlaylists`, `hideFeedVods` |
| layout-controls, suite-settings | `fullWindowTheatre`, `relatedBelowPlayer`, `theatreHideHeader` |
| suite-settings | `headerSettingsIcon`, `playerSettingsIcon` |
| comment-cleaner, discovery-controls, suite-settings | `hideAllComments` |
| layout-controls | `hideChatFullscreen`, `hideFullscreenControls`, `hideFullscreenEndscreen`, `hideFullscreenMoreActions`, `hideFullscreenRelated`, `hideFullscreenTitle`, `hideFullscreenVoting` |
| discovery-controls, feed-ui-cleaner, suite-settings | `hideFeedLowViews`, `hideSidebarSections` |
| player-preferences-lite, suite-backup, suite-settings | `hideFullscreenQuickActions`, `liveChatButton`, `timelinePreviewSize` |
| feed-ui-cleaner, player-preferences-lite, suite-backup, suite-settings | `hideLiveVideos`, `hideUpcomingStreams` |
| feed-ui-cleaner, suite-settings | `hideMembersOnly`, `hideMixes`, `hidePodcasts` |
| miniplayer-controls | `hideMiniplayerQueueMenu`, `miniplayerNavigation` |
| feed-ui-cleaner, player-preferences-lite | `hidePayToWatchCards` |
| layout-controls, player-preferences-lite, suite-settings, watch-layout-cleaner | `hideRelated` |
| feed-ui-cleaner, player-preferences-lite, suite-settings | `hideWatchedVideos` |
| player-preferences-lite, player-presentation, suite-backup, suite-settings | `keepHoverPreviews`, `timeDisplayMode` |
| discovery-controls, suite-settings | `lowViewThreshold`, `shortsHideActions`, `shortsHideMetadata`, `shortsHideMusic`, `shortsHideRelated`, `shortsHideRemix` |
| menu-layout, video-menu | `menuGroupChannelTools` |
| menu-layout, suite-settings, suite-backup, video-menu | `menuItemOrder` |
| menu-layout, native-menu-visibility, settings-support-panel, suite-backup, suite-settings, video-menu | `menuLayout` |
| menu-layout, suite-settings, video-menu | `menuShowAgeLimit`, `menuShowDontRecommend`, `menuShowNotInterested`, `menuShowReport` |
| menu-layout, native-menu-visibility, suite-settings, video-menu | `menuShowDownload` |
| native-menu-visibility, suite-backup, suite-settings, video-menu | `menuShowHype` |
| scroll-miniplayer, suite-settings | `miniplayerEnabled`, `queueInfo` |
| scroll-miniplayer, suite-backup, suite-settings | `miniplayerSizeMode`, `miniplayerWidth` |
| settings-panel-dom, suite-settings | `palette` |
| queue-header-actions | `queueHeaderActions` |
| miniplayer-button-restorer | `restoreMiniplayerButton` |
| suite-settings, watch-layout-cleaner | `showDeArrowQueueButton` |
| discovery-controls, sidebar-links | `sidebarHistory`, `sidebarHome`, `sidebarPlaylists`, `sidebarSubscriptions`, `sidebarWatchLater` |
| discovery-controls, suite-backup, suite-settings | `sidebarExtras` |
| player-controls, suite-settings | `snapshotButton`, `snapshotFormat`, `snapshotQuality` |

## Refactor results against 09274e4

Measurements compare the unversioned refactor with 1.2.221. Release 1.2.222 increments the master version and the seven changed component versions. Page Coherence retains its version.

| Measure | Baseline | Refactor |
| --- | ---: | ---: |
| Builder lines | 2,699 | 813 |
| Settings factory file lines | 354 | 157 |
| Lock refresher lines | 194 | 161 |
| JavaScript files under sources | 49 | 65 |
| Installable scripts | 1 | 1 |
| Generated lines | 32,364 | 32,454 |
| Generated bytes | 1,731,876 | 1,736,320 |
| Unit tests | 999 | 1,012 |

The extra files include runtime sections and build-only self-tests. The script still ships all feature code. The source split reduces the size of the builder and settings factory. The distributed file grew by 4,444 bytes. The eight standalone headers and master header match the baseline. A comparison of the settings factories also found identical defaults, initial values, record size limit and primary settings and corner keys.

### Browser measurements

Run `node tests/browser/profile-suite.mjs` in the browser fixture environment with Firefox and no concurrent shards. Set `YT_PROFILE_SOURCE` to `HEAD` for the committed script, `worktree` for generated output or `control` for the empty fixture. Use `YT_PROFILE_IDLE=1` to sample two seconds after a 22-second settle period in the first trial. Use `YT_PROFILE_STACKS=1` for a separate diagnostic run. Timing comparisons omit stack collection.

Medians of five fresh contexts for each build on the same local watch fixture follow. Startup includes loading the fixture, reaching module readiness and settling for two frames. Scroll dispatches 60 synthetic events paced by frames. Navigation sends 12 sequences of start, history change, finish and page data events. The fixture's own frame pacing uses the unwrapped browser API.

| Measure | Baseline | Refactor |
| --- | ---: | ---: |
| Startup, ms (range) | 76 (67–97) | 84 (78–97) |
| Scroll, ms (range) | 508 (439–565) | 508 (460–532) |
| Navigation, ms (range) | 234 (217–264) | 229 (216–241) |
| Native observer registrations during navigation | 1,560 | 780 |
| Timeouts scheduled during navigation | 470 | 410 |
| Animation frame requests during navigation | 250 | 240 |
| Element querySelectorAll calls during navigation | 662 | 638 |
| Document querySelectorAll calls during navigation | 1,000 | 1,002 |
| Additional window listener registrations during navigation | 0 | 0 |
| Scroll document querySelector calls | 61 | 1 |
| Scroll document getElementById calls | 0 | 60 |

The 60 scroll lookups moved to direct ID resolution. The total number of those lookups stayed constant. Startup and navigation ranges overlap. Neither build scheduled timers, registered observers, requested animation frames or made instrumented DOM queries in the idle sample. These counts do not measure total CPU or guarantee heap stability.

Focused regressions check that a six-frame chat insertion burst schedules five retries instead of 30, an 80-row queue skips per-row fit measurements, and nested Search results require one advertisement scan. Other cases cover hidden comment permalinks arriving on either side of the guard timeout, cloned placement markers, same-task settings reopening, delayed toolbar visibility, aborted listeners, playback resumption, feedback cancellation and interrupted navigation restored from the page cache.

### Scope of verification

The 112 isolated browser files covered 3,571 cases across the final runs, including one Chromium-only touch case. Three Firefox cases timed out under concurrent load and passed individually with unchanged limits. Those exercised queue preparation, an explicit retry after rejection and volume persistence. The tests intercept synthetic pages and use disposable contexts. They verify the supported fixture shapes and setting interactions. Signed-in experiments, real ads and live streams, browser extension interactions, hardware touch, prolonged background use and heap growth remain live verification items.

## Navigation and ownership changes since df4c2a7

The prior measurements above describe the earlier refactor. The following contracts apply to the working tree based on v1.2.222.

| Boundary | Responsibility and regression case |
| --- | --- |
| Build | The builder validates the source inventory and assembles one script. `module-transform.mjs` owns extraction, exact replacements and residual checks. Its extraction alone reproduced the original SHA-256. |
| Home to Watch | Feed UI Cleaner marks the Watch route. Home CSS can still match an explicitly identified Home browse behind the player. Player Preferences preserves filter markers in that grid and hides linkless Shorts headings. The rules stop matching when the browse is recycled. Discovery Controls reconciles cards separately from other page controls and keeps Home decorations during navigation. |
| Watch ownership | A comment owner with a conflicting video identity cannot supply uploader paths. Page Coherence reuses the player and watch owner for a single comments-ready event. Scroll Miniplayer distinguishes rendered roots from restoration candidates and rejects a fallback player owned by another watch tree. |
| Deferred work | A description owns one retry sequence per root. Navigation and page suspension cancel it. Player Presentation resumes after visibility and navigation settle. An interrupted queue drag releases its pointer state. Successful toolbar polling cancels installation retries. |
| Queue rail | Paired data and finish events share a microtask. The rail returns the playlist panels found while rebuilding its observer targets. Page suspension cancels pending work and releases the targets. Page restoration requests fresh discovery. |
| Mutation delivery | Reverse traversal can reuse a parent's ancestry across changes to its children. A change involving another target invalidates that shortcut. The sibling insertion fixture exercises both sides of a move. |
| Popup lifetime | Visibility observes direct children on external portal paths, including the gap between dropdowns. Detach and navigation release those paths. A new feedback opener supersedes the previous one. Duplicate open events preserve the pending request. |
| Persistence | Backup export accepts locally valid colour spellings and serialises their canonical values. File imports retain strict validation. A failed read or validation resets the file chooser for a same-file retry. |

The fullscreen fixture simulates the native adoption and navigation events, uses the browser fullscreen API, and samples a watched card and a Shorts heading on animation frames through Back. It cannot establish native event order or compositor behaviour on live YouTube.

### Refactor measurements against df4c2a7 (before the paid TV search filter)

The builder went from 813 to 538 lines, with 276 lines in the extracted transform module. JavaScript sources under `sources/` went from 65 files and 33,236 lines to 66 files and 33,601 lines. The generated script grew from 32,454 lines and 1,736,320 bytes to 32,543 lines and 1,741,450 bytes. Its metadata header, version, 17 versioned Suite storage keys and eight registered modules are unchanged.

The Firefox profile above ran twice per build in reverse order for the second pair. Each build had ten fresh contexts. The table gives medians and elapsed ranges. DOM lookups count instrumented document and element selector calls plus document ID lookups.

| Measure | Original | Staged |
| --- | ---: | ---: |
| Startup, ms | 89 (61–168) | 65 (54–141) |
| 60 scroll events, ms | 511 (501–562) | 508.5 (463–595) |
| 12 navigation cycles, ms | 258 (229–466) | 227.5 (202–255) |
| DOM lookups during navigation | 2,228 | 2,143 |
| Timers scheduled during navigation | 410 | 386 |
| Window listener registrations at startup | 169 | 170 |
| Additional window listener registrations during navigation | 0 | 0 |
| MutationObserver.observe calls during navigation | 780 | 780 |

The time ranges overlap and the first five-run comparison alone had higher median startup and scroll times. The reduction in navigation lookups and timers was consistent across both runs. The extra lifecycle listener handles queue rail suspension. Both two-second idle samples recorded zero instrumented calls after settling. This sample cannot establish long-session memory stability.

The final full Firefox pass had 3,583 passes, zero failures and one Chromium-only skip. Chrome passed that touch test separately. The four focused Home handoff cases also passed in Chrome and Zen. Physical touch behaviour, signed-in YouTube experiments, actual stream and ad delivery, and browser extension interactions remain outside the fixture coverage.

## Paid TV in Search

Feed → Search → Hide paid TV episodes defaults to on, including for existing settings records without the key. Save and reload to apply changes. The Search filter uses native TV panel metadata and a visible purchase, rental or membership action. It preserves free alternatives and collapses the secondary column only when all its results are hidden paid panels. Home film and paid-video filters remain independent.
