// ==UserScript==
// @name         YouTube Page Coherence Guard
// @namespace    cantwalkwontrun.youtube.page-coherence
// @version      1.24
// @description  Detects incomplete YouTube queue navigation, publishes identity diagnostics, and rechecks restored foreground pages without hiding native page content.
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

  const CONFIG = Object.freeze({
    checkDelaysMs: [600, 1600, 3200],
    staleRecoveryDelaysMs: [2000, 5000, 10000],
    mismatchesBeforeWarning: 2,
    eventHistoryLimit: 20,
    loadingRecoveryGraceMs: 3200,
  });
  const STALE_ATTRIBUTE = "data-yt-master-page-stale";
  const STATE_ATTRIBUTE = "data-yt-master-state";
  const EVENTS_ATTRIBUTE = "data-yt-master-events";
  const INCLUDE_DETAILED_DIAGNOSTICS = false;
  const LEGACY_NOTICE_ID = "yt-master-page-coherence-notice";
  const COMMENTS_STALE_ATTRIBUTE = "data-iow-stale-video";
  const COMMENT_PERMALINK_LINK_SELECTOR =
    'a[href*="/watch?"][href*="lc="], a[href*="youtube.com/watch?"][href*="lc="]';
  const COMMENT_RENDERER_SELECTOR = [
    "ytd-comment-thread-renderer",
    "ytd-comment-renderer",
    "ytd-comment-view-model",
    "yt-comment-view-model",
  ].join(",");
  const QUEUE_ITEM_SELECTOR = [
    "ytd-playlist-panel-video-renderer[selected]",
    'ytd-playlist-panel-video-renderer[aria-selected="true"]',
    'ytd-playlist-panel-video-renderer[aria-current="true"]',
    "yt-playlist-panel-video-renderer[selected]",
    'yt-playlist-panel-video-renderer[aria-selected="true"]',
    'yt-playlist-panel-video-renderer[aria-current="true"]',
  ].join(",");
  const METADATA_TITLE_SELECTOR = [
    "ytd-watch-metadata h1 yt-formatted-string",
    "ytd-watch-metadata h1 .yt-core-attributed-string",
    "ytd-video-primary-info-renderer h1 yt-formatted-string",
  ].join(",");

  const navigationEvents = [];
  const checkTimers = new Map();
  const staleRecoveryTimers = new Set();
  let consecutiveMismatchChecks = 0;
  let stalePageData = false;
  let navigationGeneration = 0;
  let navigationVideoId = "";
  let staleRecoveryKey = "";
  let staleRecoveryStartedAt = 0;
  let navigationStartedAt = Date.now();
  let navigationInProgress = false;
  let navigationSourceVideoId = "";
  let navigationRecoveryEvidenceVideoId = "";
  let pageSuspended = false;
  let loadingRecoveryStatus = "not-attempted";

  const isWatchPath = () =>
    location.pathname === "/watch" || location.pathname.startsWith("/live/");

  const getVideoIdFromUrl = (value) => {
    if (!value) return "";

    try {
      const url = new URL(value, location.origin);
      if (url.pathname.startsWith("/live/")) {
        return url.pathname.split("/")[2] || "";
      }
      return url.searchParams.get("v") || "";
    } catch {
      return "";
    }
  };

  const isRenderedElement = (element) => {
    if (
      !element?.isConnected ||
      element.hidden ||
      element.getAttribute("aria-hidden") === "true"
    ) {
      return false;
    }

    try {
      const style = getComputedStyle(element);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.visibility === "collapse"
      ) {
        return false;
      }
    } catch {
      return false;
    }

    return (
      typeof element.getClientRects !== "function" ||
      element.getClientRects().length > 0
    );
  };

  const readPlayerData = (player) => {
    try {
      return player?.getVideoData?.() || {};
    } catch {
      return {};
    }
  };

  const getActivePlayer = () => {
    const players = Array.from(
      document.querySelectorAll('[id="movie_player"]'),
    );
    const renderedPlayers = players.filter(isRenderedElement);
    const urlVideoId = getVideoIdFromUrl(location.href);

    return (
      renderedPlayers.find(
        (player) => readPlayerData(player).video_id === urlVideoId,
      ) ||
      renderedPlayers[0] ||
      players.find(
        (player) =>
          player.isConnected &&
          readPlayerData(player).video_id === urlVideoId,
      ) ||
      players.find((player) => player.isConnected) ||
      null
    );
  };

  const isRenderedWatchFlexy = (flexy) => isRenderedElement(flexy);

  const getActiveWatchFlexy = (player = getActivePlayer()) => {
    const playerFlexy = player?.closest?.("ytd-watch-flexy");
    if (isRenderedWatchFlexy(playerFlexy)) return playerFlexy;

    const placeholderFlexy = document
      .querySelector("#ytsmp-player-placeholder")
      ?.closest?.("ytd-watch-flexy");
    if (isRenderedWatchFlexy(placeholderFlexy)) return placeholderFlexy;

    const flexies = Array.from(document.querySelectorAll("ytd-watch-flexy"));
    return (
      flexies.find(isRenderedWatchFlexy) ||
      (playerFlexy?.isConnected ? playerFlexy : null) ||
      (placeholderFlexy?.isConnected ? placeholderFlexy : null) ||
      flexies.find((flexy) => flexy.isConnected) ||
      null
    );
  };

  const getFlexyVideoIdentity = (flexy, urlVideoId, playerVideoId) => {
    const dataVideoId =
      flexy?.data?.playerResponse?.videoDetails?.videoId || "";
    const attributeVideoId = flexy?.getAttribute("video-id") || "";
    const watchResponseVideoId =
      flexy?.data?.currentVideoEndpoint?.watchEndpoint?.videoId || "";
    if (
      flexy?.loading === false &&
      watchResponseVideoId &&
      flexy.videoId === watchResponseVideoId &&
      urlVideoId === watchResponseVideoId &&
      playerVideoId === watchResponseVideoId
    ) {
      return {
        videoId: watchResponseVideoId,
        dataVideoId: watchResponseVideoId,
        attributeVideoId,
        source: "watch-response-confirmed-by-url-player",
      };
    }
    let videoId = dataVideoId || attributeVideoId;
    let source = dataVideoId ? "player-response" : "video-id-attribute";

    if (
      dataVideoId &&
      attributeVideoId &&
      dataVideoId !== attributeVideoId &&
      urlVideoId &&
      urlVideoId === playerVideoId
    ) {
      if (attributeVideoId === urlVideoId) {
        videoId = attributeVideoId;
        source = "video-id-attribute-confirmed-by-url-player";
      } else if (dataVideoId === urlVideoId) {
        videoId = dataVideoId;
        source = "player-response-confirmed-by-url-player";
      }
    }

    return { videoId, dataVideoId, attributeVideoId, source };
  };

  const getQueueState = () => {
    const item = document.querySelector(QUEUE_ITEM_SELECTOR);
    const link = item?.querySelector('a[href*="/watch?"], a[href^="/live/"]');
    return {
      videoId: getVideoIdFromUrl(link?.href || link?.getAttribute("href")),
      title: INCLUDE_DETAILED_DIAGNOSTICS ? item?.querySelector("#video-title")?.textContent?.trim() || "" : "",
    };
  };

  const getWatchControllerVideoId = (flexy) =>
    flexy?.watchController?.watchNextResponse?.currentVideoEndpoint
      ?.watchEndpoint?.videoId || "";

  const getIdentityState = ({
    watchPath,
    urlVideoId,
    playerVideoId,
    flexyVideoId,
    watchControllerVideoId,
    queueVideoId,
  }) => {
    if (!watchPath) {
      return {
        status: "not-watch-page",
        reasons: ["not-watch-page"],
        comparisons: {},
      };
    }

    const pendingReasons = [];
    if (!urlVideoId) pendingReasons.push("url-video-id-pending");
    if (!playerVideoId) pendingReasons.push("player-video-id-pending");
    if (!flexyVideoId) pendingReasons.push("flexy-video-id-pending");

    const comparisons = {};
    const disagreementReasons = [];
    const compare = (name, leftId, rightId, disagreementReason) => {
      if (!leftId || !rightId) {
        comparisons[name] = null;
        return;
      }

      const agrees = leftId === rightId;
      comparisons[name] = agrees;
      if (!agrees) disagreementReasons.push(disagreementReason);
    };

    compare(
      "urlPlayer",
      urlVideoId,
      playerVideoId,
      "url-player-disagreement",
    );
    compare(
      "urlFlexy",
      urlVideoId,
      flexyVideoId,
      "url-flexy-disagreement",
    );
    compare(
      "playerFlexy",
      playerVideoId,
      flexyVideoId,
      "player-flexy-disagreement",
    );
    compare(
      "urlController",
      urlVideoId,
      watchControllerVideoId,
      "url-watch-controller-disagreement",
    );
    compare(
      "playerController",
      playerVideoId,
      watchControllerVideoId,
      "player-watch-controller-disagreement",
    );
    compare(
      "queueUrl",
      queueVideoId,
      urlVideoId,
      "selected-queue-url-disagreement",
    );
    compare(
      "queuePlayer",
      queueVideoId,
      playerVideoId,
      "selected-queue-player-disagreement",
    );
    compare(
      "queueFlexy",
      queueVideoId,
      flexyVideoId,
      "selected-queue-flexy-disagreement",
    );

    const reasons = [...disagreementReasons, ...pendingReasons];
    return {
      status: disagreementReasons.length
        ? "disagreement"
        : pendingReasons.length
          ? "pending"
          : "coherent",
      reasons: reasons.length ? reasons : ["all-available-identities-agree"],
      comparisons,
    };
  };

  // The guard sets visibility and opacity on the comments host itself.
  // Native ancestor hiding still applies, even while that guard is active.
  const activeCommentsSurface = (comments, watch) => {
    if (!comments.isConnected || comments.closest("ytd-watch-flexy") !== watch ||
        comments.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    for (let node = comments; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.contentVisibility === "hidden") return false;
      if (node === comments && node.hasAttribute("data-iow-stale-video")) continue;
      if (style.visibility === "hidden" || style.visibility === "collapse" || style.opacity === "0") return false;
    }
    return true;
  };

  const activeComments = watch => watch && Array.from(watch.querySelectorAll("ytd-comments"))
    .find(comments => activeCommentsSurface(comments, watch));

  const getCommentVideoIds = (comments, stopAt = "") => {
    if (!comments) return [];
    const ids = new Set();
    for (const link of comments.querySelectorAll(COMMENT_PERMALINK_LINK_SELECTOR)) {
      const publishedTime = link.matches?.("#published-time-text") ? link : link.closest?.("#published-time-text");
      if (!publishedTime || !link.closest?.(COMMENT_RENDERER_SELECTOR)) continue;
      const id = getVideoIdFromUrl(link.href || link.getAttribute("href"));
      if (!id) continue;
      ids.add(id);
      if (id === stopAt) break;
    }
    return [...ids];
  };

  const commentIdsExcludeCurrentVideo = (videoIds, currentVideoId) =>
    Boolean(
      currentVideoId &&
        videoIds.length &&
        videoIds.every((videoId) => videoId !== currentVideoId),
    );

  const buildSnapshot = (allCommentIds = INCLUDE_DETAILED_DIAGNOSTICS, owner) => {
    const watchPath = isWatchPath();
    const urlVideoId = getVideoIdFromUrl(location.href);
    // A retained watch page still contributes public loading and comments
    // flags. With at most one owner there is no need to measure players.
    const retained = !watchPath && !INCLUDE_DETAILED_DIAGNOSTICS && !urlVideoId
      ? document.querySelectorAll("ytd-watch-flexy") : null;
    const singleOwner = retained && retained.length <= 1;
    const player = singleOwner ? null : owner ? owner.player : getActivePlayer();
    const playerData = readPlayerData(player);
    const queue = retained ? { videoId: "" } : getQueueState();
    const playerVideoId = playerData.video_id || "";
    const activeFlexy = singleOwner ? retained[0] : owner ? owner.flexy : getActiveWatchFlexy(player);
    // Off-watch snapshots still report retained provenance for diagnostics.
    // Only a visible comments owner may drive recovery on a watch route.
    const comments = isWatchPath() ? activeComments(activeFlexy) : activeFlexy?.querySelector("ytd-comments");
    // One matching permalink disproves stale provenance. Detailed diagnostics
    // and native recovery confirmation require the complete set.
    const commentVideoIds = retained ? [] : getCommentVideoIds(comments, allCommentIds ? "" : urlVideoId);
    const flexyIdentity = getFlexyVideoIdentity(
      activeFlexy,
      urlVideoId,
      playerVideoId,
    );
    const flexyVideoId = flexyIdentity.videoId;
    const watchControllerVideoId = getWatchControllerVideoId(activeFlexy);
    const identity = getIdentityState({
      watchPath,
      urlVideoId,
      playerVideoId,
      flexyVideoId,
      watchControllerVideoId,
      queueVideoId: queue.videoId,
    });
    const confirmedMismatch = Boolean(
      watchPath &&
        urlVideoId &&
        playerVideoId &&
        flexyVideoId &&
        (urlVideoId !== playerVideoId ||
          urlVideoId !== flexyVideoId ||
          playerVideoId !== flexyVideoId ||
          (watchControllerVideoId && watchControllerVideoId !== urlVideoId)),
    );
    const confirmedCoherent = Boolean(
      !watchPath ||
        (urlVideoId &&
          playerVideoId &&
          flexyVideoId &&
          urlVideoId === playerVideoId &&
          playerVideoId === flexyVideoId &&
          (!watchControllerVideoId || watchControllerVideoId === urlVideoId)),
    );

    return {
      ...(INCLUDE_DETAILED_DIAGNOSTICS && {
        url: location.href,
        playerTitle: playerData.title || "",
        documentTitle: document.title,
        metadataTitle: document.querySelector(METADATA_TITLE_SELECTOR)?.textContent?.trim() || "",
        queueTitle: queue.title,
      }),
      urlVideoId,
      playerVideoId,
      flexyVideoId,
      flexyDataVideoId: flexyIdentity.dataVideoId,
      flexyAttributeVideoId: flexyIdentity.attributeVideoId,
      flexyIdentitySource: flexyIdentity.source,
      nativeLoading: activeFlexy?.loading === true,
      watchControllerVideoId,
      queueVideoId: queue.videoId,
      identityStatus: identity.status,
      identityReasons: identity.reasons,
      identityComparisons: identity.comparisons,
      commentsPresent: Boolean(comments),
      commentsHiddenAsStale:
        comments?.getAttribute(COMMENTS_STALE_ATTRIBUTE) === "1",
      commentVideoIds,
      confirmedStaleComments: commentIdsExcludeCurrentVideo(
        commentVideoIds,
        urlVideoId,
      ),
      confirmedMismatch,
      confirmedCoherent,
      stalePageData,
      mismatchChecks: consecutiveMismatchChecks,
      loadingRecoveryStatus,
    };
  };

  const diagnosticSnapshot = snapshot => {
    if (INCLUDE_DETAILED_DIAGNOSTICS) return snapshot;
    const { identityStatus, nativeLoading, confirmedMismatch, confirmedCoherent,
      commentsPresent, commentsHiddenAsStale, confirmedStaleComments, mismatchChecks, loadingRecoveryStatus } = snapshot;
    return { identityStatus, nativeLoading, confirmedMismatch, confirmedCoherent,
      commentsPresent, commentsHiddenAsStale, confirmedStaleComments, mismatchChecks, loadingRecoveryStatus };
  };
  const diagnosticEvents = () => navigationEvents.map(entry => ({ ...entry }));
  const publishState = (snapshot = buildSnapshot()) => {
    const root = document.documentElement;
    if (!root) return snapshot;

    const state = JSON.stringify(diagnosticSnapshot(snapshot));
    if (root.getAttribute(STATE_ATTRIBUTE) !== state) root.setAttribute(STATE_ATTRIBUTE, state);
    const events = JSON.stringify(diagnosticEvents());
    if (root.getAttribute(EVENTS_ATTRIBUTE) !== events) root.setAttribute(EVENTS_ATTRIBUTE, events);
    return snapshot;
  };

  const removeLegacyNotice = () => {
    document.getElementById(LEGACY_NOTICE_ID)?.remove();
  };

  const setStalePageData = (stale) => {
    stalePageData = stale;
    const root = document.documentElement;
    if (root) {
      root.toggleAttribute(STALE_ATTRIBUTE, stale);
    }

    removeLegacyNotice();
  };

  const clearStaleRecoveryChecks = () => {
    staleRecoveryTimers.forEach((timerId) => clearTimeout(timerId));
    staleRecoveryTimers.clear();
  };

  const scheduleStaleRecoveryChecks = (snapshot, responseRecoveryPending) => {
    if (!isWatchPath() || !snapshot.urlVideoId) return;

    const generation = navigationGeneration;
    const videoId = snapshot.urlVideoId;
    const recoveryKey = `${generation}:${videoId}`;
    if (staleRecoveryKey !== recoveryKey) {
      clearStaleRecoveryChecks();
      staleRecoveryKey = recoveryKey;
      staleRecoveryStartedAt = Date.now();
    } else if (!responseRecoveryPending || staleRecoveryTimers.size) {
      return;
    }

    // A detached comment thread can temporarily remove the stale evidence.
    // Reuse only future deadlines from this navigation's original budget.
    CONFIG.staleRecoveryDelaysMs.forEach((delay) => {
      const remaining = staleRecoveryStartedAt + delay - Date.now();
      if (remaining <= 0) return;
      const timerId = setTimeout(() => {
        staleRecoveryTimers.delete(timerId);
        if (
          generation !== navigationGeneration ||
          !isWatchPath() ||
          getVideoIdFromUrl(location.href) !== videoId
        ) {
          return;
        }

        runCoherenceCheck();
      }, remaining);
      staleRecoveryTimers.add(timerId);
    });
  };

  const recoverCompletedWatchResponse = (snapshot) => {
    if (
      !isWatchPath() ||
      pageSuspended ||
      (navigationInProgress &&
        (snapshot.urlVideoId === navigationSourceVideoId ||
          navigationRecoveryEvidenceVideoId !== snapshot.urlVideoId)) ||
      document.visibilityState !== "visible" ||
      loadingRecoveryStatus !== "not-attempted" ||
      Date.now() - navigationStartedAt < CONFIG.loadingRecoveryGraceMs ||
      !snapshot.urlVideoId ||
      snapshot.urlVideoId !== snapshot.playerVideoId
    ) return false;

    const flexy = getActiveWatchFlexy();
    // loading can already be false while the controller still owns the
    // previous video's response, leaving metadata and comments unchanged.
    const controllerVideoId = getWatchControllerVideoId(flexy);
    const staleCompletedController = Boolean(
      flexy?.loading === false &&
        controllerVideoId &&
        controllerVideoId !== snapshot.urlVideoId,
    );
    // Comments can retain the previous video even after metadata and the
    // controller finish. Only timestamp permalinks wholly excluding the
    // current video certify this case; partial or unidentified data does not.
    const staleCompletedComments = Boolean(
      flexy?.loading === false &&
        snapshot.confirmedCoherent &&
        controllerVideoId === snapshot.urlVideoId &&
        snapshot.confirmedStaleComments,
    );
    if (
      !isRenderedWatchFlexy(flexy) ||
      (flexy.loading !== true &&
        !staleCompletedController &&
        !staleCompletedComments) ||
      typeof flexy.updatePageData_ !== "function"
    ) return false;

    const page = document.querySelector("ytd-app")?.data;
    const response = page?.response;
    if (
      page?.page !== "watch" ||
      getVideoIdFromUrl(page.url) !== snapshot.urlVideoId ||
      response?.currentVideoEndpoint?.watchEndpoint?.videoId !== snapshot.urlVideoId ||
      !response?.contents?.twoColumnWatchNextResults ||
      flexy.data !== response
    ) return false;

    // Finish only the response already accepted by this watch component.
    // Do not fetch, navigate, copy data, or force loading CSS off. Mark before
    // calling native code so synchronous events cannot trigger another attempt.
    loadingRecoveryStatus = "attempted";
    try {
      flexy.updatePageData_(response);
      const completedControllerVideoId = getWatchControllerVideoId(flexy);
      loadingRecoveryStatus =
        flexy.loading === false &&
        ((!staleCompletedController && !completedControllerVideoId) ||
          completedControllerVideoId === snapshot.urlVideoId) &&
        (!staleCompletedComments ||
          !commentIdsExcludeCurrentVideo(
            getCommentVideoIds(activeComments(flexy)),
            snapshot.urlVideoId,
          ))
          ? "completed"
          : "pending";
    } catch {
      loadingRecoveryStatus = "failed";
    }
    return true;
  };

  const checkSnapshot = (snapshot) => {
    if (recoverCompletedWatchResponse(snapshot)) snapshot = buildSnapshot();
    const responseRecoveryPending = Boolean(
      (snapshot.nativeLoading ||
        (snapshot.confirmedCoherent &&
          snapshot.confirmedStaleComments &&
          snapshot.watchControllerVideoId === snapshot.urlVideoId)) &&
        loadingRecoveryStatus === "not-attempted" &&
        snapshot.urlVideoId &&
        snapshot.urlVideoId === snapshot.playerVideoId,
    );

    if (snapshot.confirmedMismatch) {
      consecutiveMismatchChecks += 1;
      if (consecutiveMismatchChecks >= CONFIG.mismatchesBeforeWarning) {
        setStalePageData(true);
      }
    } else if (snapshot.confirmedCoherent || !isWatchPath()) {
      consecutiveMismatchChecks = 0;
      setStalePageData(false);
      if (!responseRecoveryPending) clearStaleRecoveryChecks();
    }

    if (stalePageData || responseRecoveryPending) {
      scheduleStaleRecoveryChecks(snapshot, responseRecoveryPending);
    }

    snapshot.stalePageData = stalePageData;
    snapshot.mismatchChecks = consecutiveMismatchChecks;
    return publishState(snapshot);
  };

  // Public/manual checks and delayed work always read current native state.
  const runCoherenceCheck = () => checkSnapshot(buildSnapshot());

  const clearScheduledChecks = () => {
    checkTimers.forEach((timerId) => clearTimeout(timerId));
    checkTimers.clear();
  };

  const beginNavigationGeneration = (videoId = "") => {
    navigationGeneration += 1;
    navigationVideoId = videoId;
    staleRecoveryKey = "";
    consecutiveMismatchChecks = 0;
    navigationStartedAt = Date.now();
    navigationRecoveryEvidenceVideoId = "";
    loadingRecoveryStatus = "not-attempted";
    clearScheduledChecks();
    clearStaleRecoveryChecks();
  };

  const alignNavigationGenerationToCurrentUrl = () => {
    const currentVideoId = getVideoIdFromUrl(location.href);
    if (!navigationVideoId) {
      navigationVideoId = currentVideoId;
      return false;
    }
    if (currentVideoId === navigationVideoId) return false;

    beginNavigationGeneration(currentVideoId);
    return true;
  };

  const scheduleChecks = (eventSnapshot = null) => {
    if (!isWatchPath()) {
      clearStaleRecoveryChecks();
      // The event recorder just read this same off-watch state synchronously.
      // Reuse only that call's snapshot, not data from an earlier event/check.
      if (eventSnapshot) checkSnapshot(eventSnapshot);
      else runCoherenceCheck();
      return;
    }

    const generation = navigationGeneration;
    const videoId = getVideoIdFromUrl(location.href);

    CONFIG.checkDelaysMs.forEach((delay) => {
      if (checkTimers.has(delay)) return;

      const timerId = setTimeout(() => {
        if (checkTimers.get(delay) === timerId) {
          checkTimers.delete(delay);
        }
        if (
          generation !== navigationGeneration ||
          getVideoIdFromUrl(location.href) !== videoId
        ) {
          return;
        }
        runCoherenceCheck();
      }, delay);
      checkTimers.set(delay, timerId);
    });
  };

  const recordNavigationEvent = (type) => {
    const snapshot = buildSnapshot();
    navigationEvents.push({
      type,
      identityStatus: snapshot.identityStatus,
      ...(INCLUDE_DETAILED_DIAGNOSTICS && {
        timestamp: Date.now(),
        urlVideoId: snapshot.urlVideoId,
        playerVideoId: snapshot.playerVideoId,
        flexyVideoId: snapshot.flexyVideoId,
        queueVideoId: snapshot.queueVideoId,
        identityReasons: snapshot.identityReasons,
      }),
    });
    if (navigationEvents.length > CONFIG.eventHistoryLimit) {
      navigationEvents.splice(0, navigationEvents.length - CONFIG.eventHistoryLimit);
    }
    return publishState(snapshot);
  };

  const handleNavigateStart = () => {
    navigationSourceVideoId = getVideoIdFromUrl(location.href);
    beginNavigationGeneration();
    navigationInProgress = true;
    recordNavigationEvent("yt-navigate-start");
  };

  const handleNavigationUpdate = (event) => {
    alignNavigationGenerationToCurrentUrl();
    if (event.type === "yt-navigate-finish") navigationInProgress = false;
    if (event.type === "yt-page-data-updated") {
      navigationRecoveryEvidenceVideoId = getVideoIdFromUrl(location.href);
    }
    scheduleChecks(recordNavigationEvent(event.type));
  };

  const handleNativeCommentsReady = (event) => {
    if (
      loadingRecoveryStatus !== "pending" ||
      pageSuspended ||
      document.visibilityState !== "visible" ||
      !isWatchPath()
    ) return;

    const player = getActivePlayer();
    const flexy = getActiveWatchFlexy(player);
    if (
      event.target !== flexy ||
      !isRenderedWatchFlexy(flexy) ||
      flexy.loading !== false
    ) return;

    const snapshot = buildSnapshot(true, { player, flexy });
    if (
      !snapshot.confirmedCoherent ||
      snapshot.watchControllerVideoId !== snapshot.urlVideoId ||
      snapshot.commentVideoIds.length !== 1 ||
      snapshot.commentVideoIds[0] !== snapshot.urlVideoId
    ) return;

    // Native comments refresh is asynchronous. Reconcile its diagnostic
    // result only; never replay completion or replenish the attempt budget.
    loadingRecoveryStatus = "completed";
    publishState({ ...snapshot, loadingRecoveryStatus });
  };

  const handlePageHide = () => {
    pageSuspended = true;
    beginNavigationGeneration();
    navigationInProgress = true;
  };

  const handlePageShow = () => {
    // Initial pageshow can follow an SPA start. Only a real restoration
    // supersedes that navigation and replenishes the recovery budget.
    if (pageSuspended) {
      pageSuspended = false;
      beginNavigationGeneration(getVideoIdFromUrl(location.href));
      navigationInProgress = false;
    } else {
      alignNavigationGenerationToCurrentUrl();
    }
    scheduleChecks(recordNavigationEvent("pageshow"));
  };

  globalThis.__YT_MASTER_STATE__ = Object.freeze({
    check: () => diagnosticSnapshot(runCoherenceCheck()),
    events: diagnosticEvents,
    snapshot: () => diagnosticSnapshot(publishState(buildSnapshot())),
  });

  window.addEventListener("yt-navigate-start", handleNavigateStart, true);
  window.addEventListener("yt-navigate-finish", handleNavigationUpdate, true);
  window.addEventListener("yt-page-data-updated", handleNavigationUpdate, true);
  window.addEventListener("yt-watch-comments-ready", handleNativeCommentsReady, true);
  window.addEventListener("pagehide", handlePageHide, true);
  window.addEventListener("pageshow", handlePageShow, true);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState !== "visible") return;

      alignNavigationGenerationToCurrentUrl();
      scheduleChecks();
    },
    true,
  );
  document.addEventListener(
    "loadedmetadata",
    (event) => {
      if (!isWatchPath()) return;

      const player = getActivePlayer();
      const activeVideo =
        player?.querySelector("video.html5-main-video") ||
        player?.querySelector("video");
      if (event.target !== activeVideo) return;

      alignNavigationGenerationToCurrentUrl();
      // Current-video progress can outlive a lost navigate-finish event.
      // Recovery still requires a changed URL and the exact accepted response.
      navigationRecoveryEvidenceVideoId = getVideoIdFromUrl(location.href);
      recordNavigationEvent("loadedmetadata");
      scheduleChecks();
    },
    true,
  );

  const flexyIdentityObserver = new MutationObserver((mutations) => {
    if (pageSuspended || !isWatchPath()) return;
    // Feed cards also change video-id. Avoid layout and player reads for
    // unrelated mutations, and resolve the current watch host at most once.
    let activeFlexy;
    if (!mutations.some(({ type, target }) => {
      if (type !== "attributes" || target.localName !== "ytd-watch-flexy") return false;
      if (activeFlexy === undefined) activeFlexy = getActiveWatchFlexy();
      return target === activeFlexy;
    })) return;

    alignNavigationGenerationToCurrentUrl();
    runCoherenceCheck();
    scheduleChecks();
  });
  flexyIdentityObserver.observe(document.documentElement, {
    attributeFilter: ["video-id"],
    attributes: true,
    subtree: true,
  });

  removeLegacyNotice();
  navigationVideoId = getVideoIdFromUrl(location.href);
  publishState();
  scheduleChecks();
})();
