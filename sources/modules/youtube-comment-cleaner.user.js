// ==UserScript==
// @name         YouTube Comment Cleaner
// @namespace    cantwalkwontrun.youtube.comment-cleaner
// @version      1.43
// @description  Cleans YouTube comments, prevents stale comments across SPA navigation, preserves replies, compacts spacing, and colours commenter/uploader names.
// @author       cantwalkwontrun
// @license      MIT
// @updateURL    none
// @downloadURL  none
// @run-at       document-idle
// @match        *://www.youtube.com/*
// @grant        GM_addStyle
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  const CONFIG = {
    hideCommentControls: true,
    colourCommenters: true,
    compactComments: true,
    commenterColour: "#82a3e6",
    uploaderColour: "#ff9f1c",
  };
  const COMMENTER_BLUE = CONFIG.commenterColour;
  const UPLOADER_ORANGE = CONFIG.uploaderColour;

  const COMMENT_CONTROL_SELECTORS = [
    "ytd-comment-renderer ytd-comment-engagement-bar#action-buttons",
    "ytd-comment-renderer #like-button",
    "ytd-comment-renderer #dislike-button",
    "ytd-comment-renderer #vote-count-left",
    "ytd-comment-renderer #vote-count-middle",
    "ytd-comment-renderer like-button-view-model",
    "ytd-comment-renderer dislike-button-view-model",
    "ytd-comment-renderer #reply-button-end",
    "ytd-comment-renderer #action-menu",
    "ytd-comment-renderer ytd-menu-renderer",
    "ytd-comment-view-model ytd-comment-engagement-bar#action-buttons",
    "ytd-comment-view-model #like-button",
    "ytd-comment-view-model #dislike-button",
    "ytd-comment-view-model #vote-count-left",
    "ytd-comment-view-model #vote-count-middle",
    "ytd-comment-view-model like-button-view-model",
    "ytd-comment-view-model dislike-button-view-model",
    "ytd-comment-view-model #reply-button-end",
    "ytd-comment-view-model #action-menu",
    "ytd-comment-view-model ytd-menu-renderer",
    "yt-comment-view-model ytd-comment-engagement-bar#action-buttons",
    "yt-comment-view-model #like-button",
    "yt-comment-view-model #dislike-button",
    "yt-comment-view-model #vote-count-left",
    "yt-comment-view-model #vote-count-middle",
    "yt-comment-view-model like-button-view-model",
    "yt-comment-view-model dislike-button-view-model",
    "yt-comment-view-model #reply-button-end",
    "yt-comment-view-model #action-menu",
    "yt-comment-view-model ytd-menu-renderer",
    "ytd-comments #reply-dialog",
    "ytd-comments #simple-box",
    "ytd-comments #teaser-carousel",
    "ytd-comment-renderer #reply-dialog",
    "ytd-comment-renderer #simple-box",
    "ytd-comment-renderer #teaser-carousel",
    "ytd-comment-view-model #reply-dialog",
    "ytd-comment-view-model #simple-box",
    "ytd-comment-view-model #teaser-carousel",
    "yt-comment-view-model #reply-dialog",
    "yt-comment-view-model #simple-box",
    "yt-comment-view-model #teaser-carousel",
  ];

  const COMMENT_CONTROL_SELECTOR = COMMENT_CONTROL_SELECTORS.join(",");

  const COMMENT_OVERFLOW_BUTTON_SELECTORS = [
    'ytd-comment-renderer yt-icon-button > button#button[aria-label*="Action menu" i]',
    'ytd-comment-renderer yt-icon-button > button#button[aria-label*="More actions" i]',
    'ytd-comment-renderer yt-icon-button > button#button[aria-label*="More options" i]',
    'ytd-comment-view-model yt-icon-button > button#button[aria-label*="Action menu" i]',
    'ytd-comment-view-model yt-icon-button > button#button[aria-label*="More actions" i]',
    'ytd-comment-view-model yt-icon-button > button#button[aria-label*="More options" i]',
    'yt-comment-view-model yt-icon-button > button#button[aria-label*="Action menu" i]',
    'yt-comment-view-model yt-icon-button > button#button[aria-label*="More actions" i]',
    'yt-comment-view-model yt-icon-button > button#button[aria-label*="More options" i]',
  ];

  const COMMENT_OVERFLOW_BUTTON_SELECTOR =
    COMMENT_OVERFLOW_BUTTON_SELECTORS.join(",");

  const COMMENT_AUTHOR_SELECTOR = `
    ytd-comments a[href^="/@"],
    ytd-comments a[href^="https://www.youtube.com/@"]
  `;
  const COMMENT_PERMALINK_LINK_SELECTOR =
    'a[href*="/watch?"][href*="lc="], a[href*="youtube.com/watch?"][href*="lc="]';
  const STALE_COMMENTS_ATTRIBUTE = "data-iow-stale-video";
  const SCROLL_PLAYER_PLACEHOLDER_ID = "ytsmp-player-placeholder";
  const COMMENT_RENDERER_SELECTOR = [
    "ytd-comment-thread-renderer",
    "ytd-comment-renderer",
    "ytd-comment-view-model",
    "yt-comment-view-model",
  ].join(",");
  const COMMENTS_VIDEO_GUARD_CHECK_DELAYS_MS = [600, 1600, 3200, 6400];
  const COMMENTS_VIDEO_GUARD_FAIL_OPEN_DELAY_MS = 8000;

  const COMMENT_MUTATION_SURFACE_SELECTOR = [
    "ytd-comments",
    "ytd-comments-header-renderer",
    "ytd-comment-thread-renderer",
    "ytd-comment-renderer",
    "ytd-comment-view-model",
    "yt-comment-view-model",
    "ytd-comment-replies-renderer",
  ].join(",");
  const UPLOADER_SOURCE_SELECTOR = [
    "ytd-watch-metadata #owner",
    "ytd-watch-flexy ytd-video-owner-renderer",
    "ytd-watch-flexy #upload-info",
    "ytd-pinned-comment-badge-renderer",
    "#pinned-comment-badge",
  ].join(",");
  const UPLOADER_PATHS_FALLBACK_DELAY_MS = 3000;

  let scheduled = false;
  let delayedScheduled = false;
  const pendingApplyRoots = new Set();
  let lastVideoKey = "";
  let cachedUploaderPaths = new Set();
  let uploaderPathsReadyVideoKey = "";
  let uploaderPathsFallbackTimer = 0;
  let observing = false;
  let commentsVideoGuardPending = false;
  let commentsVideoGuardSawFreshContainer = false;
  let commentsVideoGuardGeneration = 0;
  let commentsVideoGuardSourceVideoId = "";
  let commentsVideoGuardDestinationVideoId = "";
  let commentsVideoGuardTrackedVideoId = "";
  let commentsVideoGuardFailOpenVideoId = "";
  let preNavigationCommentNodes = new Set();
  const pendingStaleCommentContainers = new Set();
  const staleCommentNotices = new Map();
  const commentsVideoGuardRecoveryTimers = new Map();
  const commentsVideoGuardScheduledDelays = new Set();

  const isWatchPath = () =>
    location.pathname === "/watch" || location.pathname.startsWith("/live/");

  const collectDeepQueryScopes = (root = document) => {
    const scopes = [];
    const crawl = (node) => {
      if (!node || !node.querySelectorAll) return;
      scopes.push(node);
      node.querySelectorAll("*").forEach((el) => {
        if (el.shadowRoot) crawl(el.shadowRoot);
      });
    };

    crawl(root);
    return scopes;
  };

  const queryAllDeep = (
    sel,
    root = document,
    scopes = collectDeepQueryScopes(root),
  ) => {
    const out = [];
    scopes.forEach((node) => {
      if (node.matches && node.matches(sel)) out.push(node);
      node.querySelectorAll(sel).forEach((n) => out.push(n));
    });
    return out;
  };

  const normalisePath = (href) => {
    if (!href) return "";

    try {
      return new URL(href, location.origin).pathname.toLowerCase();
    } catch {
      return href.toLowerCase();
    }
  };

  const getText = (el) => {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  };

  const getVideoKey = () => {
    const url = new URL(location.href);
    return `${url.pathname}?v=${url.searchParams.get("v") || ""}`;
  };

  const getCurrentVideoId = () => {
    const url = new URL(location.href);
    if (url.pathname === "/watch") {
      return url.searchParams.get("v") || "";
    }
    if (url.pathname.startsWith("/live/")) {
      return url.pathname.split("/")[2] || "";
    }
    return "";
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

  const readPlayerVideoId = (player) => {
    try {
      return player?.getVideoData?.()?.video_id || "";
    } catch {
      return "";
    }
  };

  const getActivePlayer = () => {
    const players = Array.from(
      document.querySelectorAll('[id="movie_player"]'),
    );
    const renderedPlayers = players.filter(isRenderedElement);
    const currentVideoId = getCurrentVideoId();

    return (
      renderedPlayers.find(
        (player) => readPlayerVideoId(player) === currentVideoId,
      ) ||
      renderedPlayers[0] ||
      players.find(
        (player) =>
          player.isConnected && readPlayerVideoId(player) === currentVideoId,
      ) ||
      players.find((player) => player.isConnected) ||
      null
    );
  };

  const getPlayerVideoId = () => readPlayerVideoId(getActivePlayer());

  const getFlexyVideoId = (flexy, urlVideoId = "", playerVideoId = "") => {
    try {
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
      ) return watchResponseVideoId;

      if (
        dataVideoId &&
        attributeVideoId &&
        dataVideoId !== attributeVideoId &&
        urlVideoId &&
        urlVideoId === playerVideoId
      ) {
        if (attributeVideoId === urlVideoId) return attributeVideoId;
        if (dataVideoId === urlVideoId) return dataVideoId;
      }

      return dataVideoId || attributeVideoId;
    } catch {
      return "";
    }
  };

  const isRenderedWatchFlexy = (flexy) => isRenderedElement(flexy);

  const getActiveWatchFlexy = (player = getActivePlayer()) => {
    const playerFlexy = player?.closest("ytd-watch-flexy");
    if (isRenderedWatchFlexy(playerFlexy)) return playerFlexy;

    const placeholderFlexy = document
      .getElementById(SCROLL_PLAYER_PLACEHOLDER_ID)
      ?.closest("ytd-watch-flexy");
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

  const destinationVideoIdentityIsCoherent = (destinationVideoId) => {
    const currentVideoId = getCurrentVideoId();
    const playerVideoId = getPlayerVideoId();
    const flexyVideoId = getFlexyVideoId(
      getActiveWatchFlexy(),
      currentVideoId,
      playerVideoId,
    );
    return Boolean(
      destinationVideoId &&
        currentVideoId === destinationVideoId &&
        playerVideoId &&
        flexyVideoId &&
        currentVideoId === playerVideoId &&
        playerVideoId === flexyVideoId,
    );
  };

  // Retained comments are checked by multiple navigation events. Re-evaluate
  // ancestry every time, but only parse a timestamp URL when it changes.
  const permalinkIds = new WeakMap();
  const getCommentsVideoIds = (comments) => {
    const videoIds = new Set();
    if (!comments) return videoIds;

    for (const link of comments.querySelectorAll(COMMENT_PERMALINK_LINK_SELECTOR)) {
      const publishedTime = link.matches?.("#published-time-text")
        ? link
        : link.closest?.("#published-time-text");
      if (!publishedTime || !link.closest?.(COMMENT_RENDERER_SELECTOR)) {
        continue;
      }

      try {
        const href = link.href || link.getAttribute("href");
        let entry = permalinkIds.get(link);
        if (!entry || entry.href !== href) {
          entry = { href, videoId: new URL(href, location.origin).searchParams.get("v") };
          permalinkIds.set(link, entry);
        }
        if (entry.videoId) videoIds.add(entry.videoId);
      } catch {}
    }
    return videoIds;
  };

  // The guard sets visibility and opacity on the comments host itself.
  // Native ancestor hiding still applies, even while that guard is active.
  const activeCommentsSurface = (comments, watch) => {
    const owner = comments.closest("ytd-watch-flexy");
    if (!comments.isConnected || (owner && owner !== watch) ||
        comments.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    for (let node = comments; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.contentVisibility === "hidden") return false;
      if (node === comments && node.hasAttribute("data-iow-stale-video")) continue;
      if (style.visibility === "hidden" || style.visibility === "collapse" || style.opacity === "0") return false;
    }
    return true;
  };

  const getCommentContainers = (root = document, visibility) => {
    const containers = new Set();
    if (!root || !root.querySelectorAll) return containers;

    if (root.matches?.("ytd-comments")) containers.add(root);
    root.querySelectorAll("ytd-comments").forEach((comments) =>
      containers.add(comments),
    );
    const closestComments = root.closest?.("ytd-comments");
    if (closestComments) containers.add(closestComments);
    if (containers.size) {
      let watch;
      for (const comments of containers) {
        let active = visibility?.get(comments);
        if (active === undefined) {
          if (watch === undefined) watch = getActiveWatchFlexy();
          active = activeCommentsSurface(comments, watch);
          visibility?.set(comments, active);
        }
        if (!active) containers.delete(comments);
      }
    }
    return containers;
  };

  const getRenderedCommentNodes = (comments) =>
    new Set(comments.querySelectorAll(COMMENT_RENDERER_SELECTOR));

  const cancelCommentsVideoGuardRecovery = () => {
    commentsVideoGuardRecoveryTimers.forEach((timerId) =>
      clearTimeout(timerId),
    );
    commentsVideoGuardRecoveryTimers.clear();
    commentsVideoGuardScheduledDelays.clear();
  };

  const clearDisconnectedPendingCommentContainers = () => {
    pendingStaleCommentContainers.forEach((comments) => {
      if (!comments.isConnected) pendingStaleCommentContainers.delete(comments);
    });
  };

  const finishCommentsVideoGuardIfComplete = () => {
    clearDisconnectedPendingCommentContainers();
    if (
      !commentsVideoGuardSawFreshContainer ||
      pendingStaleCommentContainers.size
    ) {
      return false;
    }

    commentsVideoGuardPending = false;
    commentsVideoGuardSawFreshContainer = false;
    commentsVideoGuardSourceVideoId = "";
    commentsVideoGuardDestinationVideoId = "";
    commentsVideoGuardTrackedVideoId = getCurrentVideoId();
    commentsVideoGuardFailOpenVideoId = "";
    preNavigationCommentNodes = new Set();
    cancelCommentsVideoGuardRecovery();
    return true;
  };

  const preNavigationCommentNodesAreDetached = (comments) => {
    return Array.from(preNavigationCommentNodes).every(
      (node) => !node.isConnected || !comments.contains(node),
    );
  };

  const preNavigationCommentNodesMatchDestination = (
    comments,
    destinationVideoId,
  ) => {
    return Array.from(preNavigationCommentNodes).every((node) => {
      if (!node.isConnected || !comments.contains(node)) return true;

      const nodeVideoIds = getCommentsVideoIds(node);
      return Boolean(
        destinationVideoId &&
          nodeVideoIds.size &&
          Array.from(nodeVideoIds).every(
            (videoId) => videoId === destinationVideoId,
          ),
      );
    });
  };

  const guardCommentsAsStale = (comments) => {
    comments.setAttribute(STALE_COMMENTS_ATTRIBUTE, "1");
    pendingStaleCommentContainers.add(comments);
    commentsVideoGuardPending = true;
  };

  const clearStaleCommentNotice = (comments) => {
    staleCommentNotices.get(comments)?.remove();
    staleCommentNotices.delete(comments);
  };

  const clearStaleCommentNotices = () => {
    staleCommentNotices.forEach((notice) => notice.remove());
    staleCommentNotices.clear();
  };

  // After the bounded grace period, protect only positively identified old
  // comments. Unknown or mixed provenance must remain available.
  const reconcileTimedOutComments = (destinationVideoId, root = document) => {
    staleCommentNotices.forEach((notice, comments) => {
      if (!activeCommentsSurface(comments, getActiveWatchFlexy()) || notice.parentElement !== comments.parentElement) {
        clearStaleCommentNotice(comments);
      }
    });
    getCommentContainers(root).forEach((comments) => {
      const ids = getCommentsVideoIds(comments);
      const knownOld = destinationVideoIdentityIsCoherent(destinationVideoId) &&
        ids.size > 0 && !ids.has(destinationVideoId);
      if (!knownOld || !comments.parentElement || (typeof suite !== "undefined" && suite.settings?.initial?.hideAllComments)) {
        if (comments.hasAttribute(STALE_COMMENTS_ATTRIBUTE)) {
          comments.removeAttribute(STALE_COMMENTS_ATTRIBUTE);
        }
        clearStaleCommentNotice(comments);
        return;
      }
      if (!staleCommentNotices.has(comments)) {
        const notice = document.createElement("div");
        notice.setAttribute("data-iow-stale-notice", "1");
        notice.setAttribute("role", "status");
        const message = document.createElement("span");
        message.textContent = "Comments may belong to the previous video. ";
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Reload page (restarts video)";
        button.addEventListener("click", () => {
          if (notice.isConnected && getCurrentVideoId() === destinationVideoId &&
              commentsVideoGuardFailOpenVideoId === destinationVideoId) {
            location.reload();
          }
        });
        notice.appendChild(message);
        notice.appendChild(button);
        comments.parentElement.insertBefore(notice, comments);
        staleCommentNotices.set(comments, notice);
      }
      if (comments.getAttribute(STALE_COMMENTS_ATTRIBUTE) !== "1") {
        comments.setAttribute(STALE_COMMENTS_ATTRIBUTE, "1");
      }
    });
  };

  const releaseFreshCommentGuard = (comments, destination) => {
    if (comments.isConnected && comments.hasAttribute(STALE_COMMENTS_ATTRIBUTE) &&
        getCommentsVideoIds(comments).has(destination)) {
      comments.removeAttribute(STALE_COMMENTS_ATTRIBUTE);
      clearStaleCommentNotice(comments);
    }
  };

  // Permalinks can arrive after timeout while the host is hidden. Reuse the
  // delivery cache before each reset without observing all hidden attributes.
  const releaseFreshHiddenGuards = (visibility) => {
    if (!visibility.size || !commentsVideoGuardFailOpenVideoId ||
        commentsVideoGuardFailOpenVideoId !== getCurrentVideoId()) return;
    for (const [comments, visible] of visibility) {
      if (!visible) releaseFreshCommentGuard(comments, commentsVideoGuardFailOpenVideoId);
    }
  };

  const releaseCommentsVideoGuardAfterTimeout = (destinationVideoId) => {
    if (!destinationVideoId || getCurrentVideoId() !== destinationVideoId) {
      return false;
    }

    commentsVideoGuardPending = false;
    commentsVideoGuardSawFreshContainer = false;
    commentsVideoGuardSourceVideoId = "";
    commentsVideoGuardDestinationVideoId = "";
    commentsVideoGuardTrackedVideoId = destinationVideoId;
    commentsVideoGuardFailOpenVideoId = destinationVideoId;
    preNavigationCommentNodes = new Set();
    // A temporarily hidden container is excluded from visible reconciliation.
    // Release its guard only on positive evidence of the destination video.
    for (const comments of pendingStaleCommentContainers) {
      releaseFreshCommentGuard(comments, destinationVideoId);
    }
    pendingStaleCommentContainers.clear();
    cancelCommentsVideoGuardRecovery();
    reconcileTimedOutComments(destinationVideoId);
    return true;
  };

  const resetCommentsVideoGuard = (
    trackedVideoId = getCurrentVideoId(),
  ) => {
    commentsVideoGuardGeneration += 1;
    cancelCommentsVideoGuardRecovery();
    commentsVideoGuardPending = false;
    commentsVideoGuardSawFreshContainer = false;
    commentsVideoGuardSourceVideoId = "";
    commentsVideoGuardDestinationVideoId = "";
    commentsVideoGuardTrackedVideoId = trackedVideoId;
    commentsVideoGuardFailOpenVideoId = "";
    preNavigationCommentNodes = new Set();
    pendingStaleCommentContainers.clear();
    clearStaleCommentNotices();
    document.querySelectorAll("ytd-comments").forEach((comments) =>
      comments.removeAttribute(STALE_COMMENTS_ATTRIBUTE),
    );
  };

  const bindCommentsVideoGuardDestination = () => {
    if (!commentsVideoGuardPending || !isWatchPath()) return "";

    const currentVideoId = getCurrentVideoId();
    if (!currentVideoId) return "";

    if (
      commentsVideoGuardSourceVideoId === currentVideoId &&
      destinationVideoIdentityIsCoherent(currentVideoId)
    ) {
      resetCommentsVideoGuard();
      return currentVideoId;
    }

    if (!commentsVideoGuardDestinationVideoId) {
      commentsVideoGuardDestinationVideoId = currentVideoId;
    }
    return commentsVideoGuardDestinationVideoId === currentVideoId
      ? currentVideoId
      : "";
  };

  const scheduleCommentsVideoGuardRecovery = () => {
    if (!commentsVideoGuardPending || !isWatchPath()) return;

    const generation = commentsVideoGuardGeneration;
    const failOpenDelay = COMMENTS_VIDEO_GUARD_FAIL_OPEN_DELAY_MS;
    if (!commentsVideoGuardScheduledDelays.has(failOpenDelay)) {
      commentsVideoGuardScheduledDelays.add(failOpenDelay);
      const timerId = setTimeout(() => {
        commentsVideoGuardRecoveryTimers.delete(failOpenDelay);
        if (
          generation !== commentsVideoGuardGeneration ||
          !commentsVideoGuardPending
        ) return;

        if (!isWatchPath() || !getCurrentVideoId()) {
          resetCommentsVideoGuard();
          return;
        }

        // A missing finish event must not leave an unbound guard permanent.
        // A newly discovered later destination receives its own deadline.
        alignCommentsVideoGuardToCurrentUrl();
        if (generation !== commentsVideoGuardGeneration) return;
        releaseCommentsVideoGuardAfterTimeout(getCurrentVideoId());
      }, failOpenDelay);
      commentsVideoGuardRecoveryTimers.set(failOpenDelay, timerId);
    }

    const destinationVideoId = commentsVideoGuardDestinationVideoId;
    if (
      !destinationVideoId ||
      getCurrentVideoId() !== destinationVideoId
    ) {
      return;
    }

    COMMENTS_VIDEO_GUARD_CHECK_DELAYS_MS.forEach((delay) => {
      if (commentsVideoGuardScheduledDelays.has(delay)) return;

      commentsVideoGuardScheduledDelays.add(delay);
      const timerId = setTimeout(() => {
        commentsVideoGuardRecoveryTimers.delete(delay);
        if (
          generation !== commentsVideoGuardGeneration ||
          !commentsVideoGuardPending ||
          !isWatchPath() ||
          getCurrentVideoId() !== destinationVideoId
        ) {
          return;
        }

        syncCommentsVideoGuard();
      }, delay);
      commentsVideoGuardRecoveryTimers.set(delay, timerId);
    });
  };

  const beginCommentsVideoGuard = ({
    sourceVideoId = commentsVideoGuardTrackedVideoId || getCurrentVideoId(),
    destinationVideoId = "",
    affectedRoot = document,
  } = {}) => {
    commentsVideoGuardGeneration += 1;
    clearStaleCommentNotices();
    cancelCommentsVideoGuardRecovery();
    commentsVideoGuardPending = true;
    commentsVideoGuardSawFreshContainer = false;
    commentsVideoGuardSourceVideoId = sourceVideoId;
    commentsVideoGuardDestinationVideoId = destinationVideoId;
    commentsVideoGuardFailOpenVideoId = "";
    preNavigationCommentNodes = new Set();
    pendingStaleCommentContainers.clear();
    getCommentContainers(affectedRoot).forEach((comments) => {
      getRenderedCommentNodes(comments).forEach((node) =>
        preNavigationCommentNodes.add(node),
      );
      comments.setAttribute(STALE_COMMENTS_ATTRIBUTE, "1");
      pendingStaleCommentContainers.add(comments);
    });
    scheduleCommentsVideoGuardRecovery();
  };

  const markCurrentCommentsStale = () => beginCommentsVideoGuard();

  const alignCommentsVideoGuardToCurrentUrl = () => {
    const currentVideoId = getCurrentVideoId();
    if (!currentVideoId) return false;
    if (!commentsVideoGuardTrackedVideoId) {
      commentsVideoGuardTrackedVideoId = currentVideoId;
      return false;
    }
    if (currentVideoId === commentsVideoGuardTrackedVideoId) return false;

    if (
      commentsVideoGuardPending &&
      !commentsVideoGuardDestinationVideoId
    ) {
      commentsVideoGuardDestinationVideoId = currentVideoId;
      return true;
    }

    if (
      commentsVideoGuardPending &&
      commentsVideoGuardDestinationVideoId === currentVideoId
    ) {
      return false;
    }

    beginCommentsVideoGuard({
      sourceVideoId: commentsVideoGuardTrackedVideoId,
      destinationVideoId: currentVideoId,
    });
    return true;
  };

  const syncCommentsVideoGuard = (root = document) => {
    const currentVideoId = getCurrentVideoId();
    if (!currentVideoId) {
      resetCommentsVideoGuard();
      return;
    }

    alignCommentsVideoGuardToCurrentUrl();

    if (commentsVideoGuardFailOpenVideoId === currentVideoId) {
      reconcileTimedOutComments(currentVideoId, root);
      return;
    }

    getCommentContainers(root).forEach((comments) => {
      const commentsVideoIds = getCommentsVideoIds(comments);
      if (!commentsVideoIds.size) {
        const guarded =
          commentsVideoGuardPending ||
          pendingStaleCommentContainers.has(comments) ||
          comments.getAttribute(STALE_COMMENTS_ATTRIBUTE) === "1";
        if (!guarded) return;

        if (
          destinationVideoIdentityIsCoherent(
            commentsVideoGuardDestinationVideoId,
          ) &&
          preNavigationCommentNodesAreDetached(comments)
        ) {
          comments.removeAttribute(STALE_COMMENTS_ATTRIBUTE);
          pendingStaleCommentContainers.delete(comments);
          commentsVideoGuardSawFreshContainer = true;
        } else {
          guardCommentsAsStale(comments);
        }
        return;
      }

      const expectedVideoId = commentsVideoGuardPending
        ? commentsVideoGuardDestinationVideoId
        : currentVideoId;
      const stale =
        !expectedVideoId ||
        currentVideoId !== expectedVideoId ||
        !preNavigationCommentNodesMatchDestination(
          comments,
          expectedVideoId,
        ) ||
        Array.from(commentsVideoIds).some(
          (commentsVideoId) => commentsVideoId !== expectedVideoId,
        );
      comments.toggleAttribute(STALE_COMMENTS_ATTRIBUTE, stale);
      if (stale) {
        if (!commentsVideoGuardPending) {
          beginCommentsVideoGuard({
            sourceVideoId: "",
            destinationVideoId: currentVideoId,
            affectedRoot: comments,
          });
        }
        guardCommentsAsStale(comments);
      } else {
        pendingStaleCommentContainers.delete(comments);
        commentsVideoGuardSawFreshContainer = true;
      }
    });

    finishCommentsVideoGuardIfComplete();
    if (commentsVideoGuardPending) scheduleCommentsVideoGuardRecovery();
  };

  const clearUploaderPathsFallback = () => {
    if (!uploaderPathsFallbackTimer) return;

    clearTimeout(uploaderPathsFallbackTimer);
    uploaderPathsFallbackTimer = 0;
  };

  const invalidateCachedUploaderPaths = () => {
    lastVideoKey = "";
    cachedUploaderPaths = new Set();
  };

  const invalidateUploaderPaths = () => {
    clearUploaderPathsFallback();
    invalidateCachedUploaderPaths();
    uploaderPathsReadyVideoKey = "";
  };

  const markUploaderPathsReady = () => {
    clearUploaderPathsFallback();
    lastVideoKey = "";
    cachedUploaderPaths = new Set();
    uploaderPathsReadyVideoKey = getVideoKey();
  };

  const readUploaderPaths = () => {
    const paths = new Set();

    // Retained watch trees must not donate creator identities to this video.
    const player = getActivePlayer();
    const root = getActiveWatchFlexy(player);
    if (!root) return paths;
    const visibleRoots = Array.from(document.querySelectorAll("ytd-watch-flexy")).filter(isRenderedWatchFlexy);
    if (!visibleRoots.includes(root)) return paths;
    const videoId = getCurrentVideoId();
    const playerId = readPlayerVideoId(player);
    const ownerId = getFlexyVideoId(root, videoId, playerId);
    if (videoId && ownerId && ownerId !== videoId) return paths;
    if (visibleRoots.length > 1) {
      const playerOwnsRoot = player?.closest("ytd-watch-flexy") === root ||
        document.getElementById(SCROLL_PLAYER_PLACEHOLDER_ID)?.closest("ytd-watch-flexy") === root;
      if (!playerOwnsRoot || playerId !== videoId) return paths;
    }

    root
      .querySelectorAll(
        `
      ytd-watch-metadata #owner a[href^="/@"],
      ytd-watch-flexy ytd-video-owner-renderer a[href^="/@"],
      ytd-watch-flexy #upload-info a[href^="/@"]
    `,
      )
      .forEach((a) => {
        const path = normalisePath(a.getAttribute("href"));
        if (path.startsWith("/@")) paths.add(path);
      });

    root
      .querySelectorAll(
        `
      ytd-pinned-comment-badge-renderer,
      #pinned-comment-badge
    `,
      )
      .forEach((el) => {
        const matches = getText(el).match(/@[\p{L}\p{M}\p{N}._\u00b7-]+(?=\s|$)/gu) || [];

        matches.forEach((handle) => {
          paths.add(normalisePath("/" + handle));
        });
      });

    return paths;
  };

  const getUploaderPaths = () => {
    const videoKey = getVideoKey();

    if (videoKey !== lastVideoKey || !cachedUploaderPaths.size) {
      lastVideoKey = videoKey;
      cachedUploaderPaths = readUploaderPaths();
    }

    return cachedUploaderPaths;
  };

  const colourChildSelector = "span, yt-formatted-string, yt-attributed-string, .yt-core-attributed-string";
  const ownedLinkStyles = new WeakMap();
  const setLinkColour = (link, colour) => {
    const desired = { color: colour, "-webkit-text-fill-color": colour, "font-weight": "700", opacity: "1" };
    for (const node of [link, ...link.querySelectorAll(colourChildSelector)]) {
      let state = ownedLinkStyles.get(node);
      if (state?.link === link && state.colour === colour) continue;
      if (!state) {
        state = { properties: new Map() };
        ownedLinkStyles.set(node, state);
      }
      state.link = link;
      state.colour = colour;
      for (const [name, next] of Object.entries(desired)) {
        const value = node.style.getPropertyValue(name);
        const priority = node.style.getPropertyPriority(name);
        let saved = state.properties.get(name);
        if (!saved || saved.applied !== value || priority !== "important") {
          saved = { value, priority };
          state.properties.set(name, saved);
        }
        node.style.setProperty(name, next, "important");
        saved.applied = node.style.getPropertyValue(name);
      }
    }
    if (link.dataset.iowColour !== colour) link.dataset.iowColour = colour;
  };

  const restoreLinkNode = (node, state) => {
    for (const [name, saved] of state.properties) {
      if (node.style.getPropertyValue(name) !== saved.applied || node.style.getPropertyPriority(name) !== "important") continue;
      if (saved.value) node.style.setProperty(name, saved.value, saved.priority);
      else node.style.removeProperty(name);
    }
    ownedLinkStyles.delete(node);
  };
  const releaseLinkColour = (link) => {
    const owner = ownedLinkStyles.get(link);
    if (!owner || owner.link !== link) return;
    for (const node of [link, ...link.querySelectorAll(colourChildSelector)]) {
      const state = ownedLinkStyles.get(node);
      if (state?.link !== link) continue;
      restoreLinkNode(node, state);
    }
    if (link.dataset.iowColour === owner.colour) delete link.dataset.iowColour;
  };

  const colourCommentAuthorLinks = (root = document, queryScopes) => {
    if (uploaderPathsReadyVideoKey !== getVideoKey()) return;

    const uploaderPaths = getUploaderPaths();

    queryAllDeep(COMMENT_AUTHOR_SELECTOR, root, queryScopes).forEach((link) => {
      const path = normalisePath(link.getAttribute("href"));
      const colour = uploaderPaths.has(path) ? UPLOADER_ORANGE : COMMENTER_BLUE;

      setLinkColour(link, colour);
    });
  };

  const hideNode = (el) => {
    if (el.dataset.iowHidden === "1") return;

    el.setAttribute("hidden", "");
    el.style.setProperty("display", "none", "important");
    el.style.setProperty("margin", "0", "important");
    el.style.setProperty("padding", "0", "important");
    el.style.setProperty("height", "0", "important");
    el.style.setProperty("min-height", "0", "important");
    el.dataset.iowHidden = "1";
  };

  const hideCommentControls = (root = document, queryScopes) => {
    queryAllDeep(COMMENT_CONTROL_SELECTOR, root, queryScopes).forEach(hideNode);

    queryAllDeep(COMMENT_OVERFLOW_BUTTON_SELECTOR, root, queryScopes).forEach((button) => {
      const rootNode = button.getRootNode && button.getRootNode();
      const shadowHost =
        rootNode && rootNode.host && rootNode.host.matches("yt-icon-button")
          ? rootNode.host
          : null;
      const host = button.closest("yt-icon-button") || shadowHost;

      hideNode(host || button);
    });
  };

  const getActiveCommentApplyRoot = () => {
    const watch = getActiveWatchFlexy();
    return getCommentContainers(watch || document).values().next().value || watch || document;
  };

  const applyAll = (root = document) => {
    if (!isWatchPath()) return;

    const applyRoot =
      root === document ? getActiveCommentApplyRoot() : root;
    // Share discovery only for this synchronous pass; later passes must find
    // newly stamped comments and open shadow roots. Preserve the uploader wait.
    const queryScopes = (
      CONFIG.hideCommentControls ||
      (CONFIG.colourCommenters && uploaderPathsReadyVideoKey === getVideoKey())
    )
      ? collectDeepQueryScopes(applyRoot)
      : [];

    if (CONFIG.hideCommentControls) hideCommentControls(applyRoot, queryScopes);
    if (CONFIG.colourCommenters) colourCommentAuthorLinks(applyRoot, queryScopes);
  };

  const buildHideRule = (selectors) => `
${selectors.join(",\n")} {
  display:none !important;
  margin:0 !important;
  padding:0 !important;
  height:0 !important;
  min-height:0 !important;
}
`;

  const buildBaseCss = () => `
/* Shared colours */
:root {
  --commenter-blue: ${COMMENTER_BLUE};
  --uploader-orange: ${UPLOADER_ORANGE};
}

${CONFIG.compactComments ? `/* Compact comments header */
ytd-comments-header-renderer {
  margin-top:2px !important;
  margin-bottom:2px !important;
}
` : ""}

/* Keep stale SPA comments out of view without collapsing YouTube's lazy-load area. */
ytd-comments[${STALE_COMMENTS_ATTRIBUTE}="1"] {
  visibility:hidden !important;
  opacity:0 !important;
  pointer-events:none !important;
}
[data-iow-stale-notice="1"] {
  color:var(--yt-spec-text-primary, inherit);
  background:var(--yt-spec-badge-chip-background, transparent);
  padding:12px;
  margin:8px 0;
  border-radius:8px;
  font-size:1.4rem;
}
[data-iow-stale-notice="1"] button {
  color:inherit;
  background:transparent;
  border:1px solid currentColor;
  border-radius:18px;
  padding:6px 12px;
  cursor:pointer;
}
`;

  const buildCommentControlsCss = () => {
    return CONFIG.hideCommentControls
      ? `/* Collapse engagement/action areas */${buildHideRule(COMMENT_CONTROL_SELECTORS)}
/* Hide per-comment overflow buttons */${buildHideRule(COMMENT_OVERFLOW_BUTTON_SELECTORS)}`
      : "";
  };

  const buildCompactCommentsCss = () => {
    if (!CONFIG.compactComments) return "";

    return `
/* Tighten comment spacing */
ytd-comment-renderer #main,
ytd-comment-view-model #main,
yt-comment-view-model #main {
  margin:0 !important;
}

ytd-comment-renderer #body,
ytd-comment-view-model #body,
yt-comment-view-model #body {
  margin:0 !important;
  padding:0 !important;
}

ytd-comment-renderer #footer,
ytd-comment-view-model #footer,
yt-comment-view-model #footer {
  margin:0 !important;
  padding:0 !important;
}
`;
  };

  const buildColourCommentsCss = () => {
    if (!CONFIG.colourCommenters) return "";

    return `
/* All normal commenter/channel links inside comments: blue */
ytd-comments a[href^="/@"],
ytd-comments a[href^="https://www.youtube.com/@"] {
  color:var(--commenter-blue) !important;
  -webkit-text-fill-color:var(--commenter-blue) !important;
  font-weight:700 !important;
  opacity:1 !important;
}

/* Pinned-by line: orange */
ytd-pinned-comment-badge-renderer,
ytd-pinned-comment-badge-renderer a,
ytd-pinned-comment-badge-renderer yt-formatted-string,
ytd-comment-renderer #pinned-comment-badge,
ytd-comment-renderer #pinned-comment-badge a,
ytd-comment-renderer #pinned-comment-badge yt-formatted-string,
ytd-comment-view-model #pinned-comment-badge,
ytd-comment-view-model #pinned-comment-badge a,
ytd-comment-view-model #pinned-comment-badge yt-formatted-string,
yt-comment-view-model #pinned-comment-badge,
yt-comment-view-model #pinned-comment-badge a,
yt-comment-view-model #pinned-comment-badge yt-formatted-string {
  color:var(--uploader-orange) !important;
  -webkit-text-fill-color:var(--uploader-orange) !important;
  background:transparent !important;
  font-weight:700 !important;
}

/* Creator/owner badge only: orange */
ytd-author-comment-badge-renderer,
ytd-author-comment-badge-renderer a,
ytd-author-comment-badge-renderer yt-formatted-string,
#author-comment-badge,
#author-comment-badge a,
#author-comment-badge yt-formatted-string {
  color:var(--uploader-orange) !important;
  -webkit-text-fill-color:var(--uploader-orange) !important;
  background:transparent !important;
  font-weight:700 !important;
  --yt-basic-background-color:transparent !important;
  --yt-basic-foreground-title-color:var(--uploader-orange) !important;
}

/* Neutralise badge chip backgrounds */
ytd-comment-renderer #header-badge,
ytd-comment-renderer #header-author-badges,
ytd-comment-view-model #header-badge,
ytd-comment-view-model #header-author-badges,
yt-comment-view-model #header-badge,
yt-comment-view-model #header-author-badges {
  background:transparent !important;
}
`;
  };

  const buildCss = () =>
    [
      buildBaseCss(),
      buildCommentControlsCss(),
      buildCompactCommentsCss(),
      buildColourCommentsCss(),
    ]
      .filter((css) => css.trim())
      .join("\n");

  const addPendingApplyRoot = (root) => {
    if (!root || !root.querySelectorAll) return;
    pendingApplyRoots.add(root);
  };

  const scheduleApply = (root = document) => {
    if (!isWatchPath()) return;
    addPendingApplyRoot(root);
    if (!pendingApplyRoots.size) return;
    if (scheduled) return;

    scheduled = true;

    requestAnimationFrame(() => {
      scheduled = false;
      const roots = new Set(pendingApplyRoots);
      pendingApplyRoots.clear();
      roots.forEach((pendingRoot) => {
        if (pendingRoot.isConnected === false) return;
        // Use the current DOM tree so reparented comments are not discarded.
        // parentNode deliberately stops at shadow roots, just like contains.
        for (let parent = pendingRoot.parentNode; parent; parent = parent.parentNode) {
          if (roots.has(parent)) return;
        }
        applyAll(pendingRoot);
      });
    });
  };

  const scheduleDelayedApply = () => {
    if (!isWatchPath()) return;
    if (delayedScheduled) return;

    delayedScheduled = true;

    setTimeout(() => {
      delayedScheduled = false;
      applyAll();
    }, 300);
  };

  const scheduleUploaderPathsFallback = () => {
    clearUploaderPathsFallback();
    if (!isWatchPath()) return;

    const videoKey = getVideoKey();
    if (uploaderPathsReadyVideoKey === videoKey) return;

    uploaderPathsFallbackTimer = setTimeout(() => {
      uploaderPathsFallbackTimer = 0;

      if (
        !isWatchPath() ||
        getVideoKey() !== videoKey ||
        uploaderPathsReadyVideoKey === videoKey
      ) {
        return;
      }

      markUploaderPathsReady();
      scheduleApply(getActiveCommentApplyRoot());
      scheduleDelayedApply();
    }, UPLOADER_PATHS_FALLBACK_DELAY_MS);
  };

  const getMutationElement = (node) => {
    if (!node) return null;
    return node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  };

  const getCommentMutationApplyRoot = (node) => {
    const element = getMutationElement(node);
    if (!element) return null;

    if (element.closest(COMMENT_MUTATION_SURFACE_SELECTOR)) return element;
    if (node.nodeType === Node.ELEMENT_NODE && element.querySelector(COMMENT_MUTATION_SURFACE_SELECTOR)) return element;
    return null;
  };

  const containsUploaderSource = (node) => {
    const element = getMutationElement(node);
    if (!element) return false;

    return Boolean(
      element.closest(UPLOADER_SOURCE_SELECTOR) ||
        (node.nodeType === Node.ELEMENT_NODE && element.querySelector(UPLOADER_SOURCE_SELECTOR)),
    );
  };

  const collectCommentsVideoGuardRoots = (roots, node, visibility) => {
    const applyRoot = getCommentMutationApplyRoot(node);
    if (!applyRoot) return null;

    if (node.nodeType === Node.ELEMENT_NODE) getCommentContainers(applyRoot, visibility).forEach((comments) => roots.add(comments));
    return applyRoot;
  };

  const observer = new MutationObserver((mutations) => {
    if (!isWatchPath()) return;

    const commentsVideoGuardRoots = new Set();
    // Siblings share the same final DOM for this delivery only.
    const visibility = new Map();

    if (staleCommentNotices.size && mutations.some((mutation) => mutation.removedNodes?.length)) {
      staleCommentNotices.forEach((notice, comments) => {
        if (!comments.isConnected || !notice.isConnected) clearStaleCommentNotice(comments);
      });
    }

    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        if (containsUploaderSource(mutation.target)) {
          invalidateCachedUploaderPaths();
          scheduleApply(getActiveCommentApplyRoot());
        }
        continue;
      }
      if (mutation.type === "attributes") {
        if (mutation.attributeName === "href" && ownedLinkStyles.has(mutation.target) &&
            !mutation.target.matches(COMMENT_AUTHOR_SELECTOR)) releaseLinkColour(mutation.target);
        if (
          mutation.attributeName === "video-id" &&
          mutation.target === getActiveWatchFlexy()
        ) {
          bindCommentsVideoGuardDestination();
          syncCommentsVideoGuard();
          releaseFreshHiddenGuards(visibility);
          visibility.clear();
          scheduleCommentsVideoGuardRecovery();
          continue;
        }

        collectCommentsVideoGuardRoots(
          commentsVideoGuardRoots,
          mutation.target,
          visibility,
        );

        if (containsUploaderSource(mutation.target)) {
          invalidateCachedUploaderPaths();
          scheduleApply(getActiveCommentApplyRoot());
        } else if (CONFIG.colourCommenters && mutation.attributeName === "href" &&
            mutation.target.matches?.(COMMENT_AUTHOR_SELECTOR)) {
          // Recycled authors can retain their text/children while changing
          // channel. Refresh only this link, not the entire comments section.
          scheduleApply(mutation.target);
        }
        continue;
      }

      // A child-list change can affect its enclosing comments and any newly
      // mounted containers. Sibling comments under the same app are unrelated.
      const enclosingComments = getMutationElement(mutation.target)?.closest("ytd-comments");
      if (enclosingComments && Array.from(mutation.removedNodes).some(node => node.nodeType === Node.ELEMENT_NODE)) {
        commentsVideoGuardRoots.add(enclosingComments);
      }
      if (CONFIG.colourCommenters && mutation.removedNodes.length) {
        const link = mutation.target.closest?.('a');
        if (link && ownedLinkStyles.has(link)) for (const removed of mutation.removedNodes) {
          if (removed.nodeType !== 1) continue;
          for (const node of [removed, ...removed.querySelectorAll(colourChildSelector)]) {
            const state = ownedLinkStyles.get(node);
            if (state?.link === link && !link.contains(node)) restoreLinkNode(node, state);
          }
        }
      }
      if (getMutationElement(mutation.target)?.closest(UPLOADER_SOURCE_SELECTOR) ||
          Array.from(mutation.removedNodes).some(containsUploaderSource)) {
        invalidateCachedUploaderPaths();
        scheduleApply(getActiveCommentApplyRoot());
      }
      if (!mutation.addedNodes.length) continue;

      mutation.addedNodes.forEach((node) => {
        const applyRoot = collectCommentsVideoGuardRoots(
          commentsVideoGuardRoots,
          node,
          visibility,
        );
        if (applyRoot) {
          // A replacement label can arrive without a change to the author's
          // href. Include its link so the colour and restoration state follow it.
          const author = CONFIG.colourCommenters && applyRoot.closest(COMMENT_AUTHOR_SELECTOR);
          scheduleApply(author || applyRoot);
        }

        if (containsUploaderSource(node)) {
          invalidateCachedUploaderPaths();
          scheduleApply(getActiveCommentApplyRoot());
        }
      });
    }

    releaseFreshHiddenGuards(visibility);
    commentsVideoGuardRoots.forEach((comments) =>
      syncCommentsVideoGuard(comments),
    );
  });

  const startObserving = () => {
    if (observing || !isWatchPath()) return;

    observer.observe(document.documentElement, {
      attributeFilter: ["href", "video-id"],
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
    });
    observing = true;
  };

  const stopObserving = () => {
    if (!observing) return;

    observer.disconnect();
    observing = false;
  };

  const syncRouteState = () => {
    if (isWatchPath()) {
      startObserving();
      applyAll();
      scheduleDelayedApply();
      return;
    }

    stopObserving();
    pendingApplyRoots.clear();
    invalidateUploaderPaths();
    resetCommentsVideoGuard();
  };

  if (isWatchPath()) markUploaderPathsReady();
  syncRouteState();

  window.addEventListener(
    "yt-navigate-start",
    () => {
      if (isWatchPath()) {
        markCurrentCommentsStale();
      } else {
        resetCommentsVideoGuard();
      }
      invalidateUploaderPaths();
    },
    true,
  );

  window.addEventListener(
    "yt-navigate-finish",
    () => {
      syncRouteState();
      if (!isWatchPath()) return;
      bindCommentsVideoGuardDestination();
      syncCommentsVideoGuard();
      scheduleCommentsVideoGuardRecovery();
      scheduleUploaderPathsFallback();
    },
    true,
  );

  window.addEventListener(
    "yt-page-data-updated",
    () => {
      if (!isWatchPath()) return;

      markUploaderPathsReady();
      bindCommentsVideoGuardDestination();
      syncCommentsVideoGuard();
      scheduleCommentsVideoGuardRecovery();
      scheduleApply(getActiveCommentApplyRoot());
      scheduleDelayedApply();
    },
    true,
  );

  // Player identity can become coherent after the timeout without a DOM
  // mutation. Recheck on the active player's native metadata event only.
  document.addEventListener("loadedmetadata", (event) => {
    if (!commentsVideoGuardFailOpenVideoId || !isWatchPath()) return;
    const player = event.target?.closest?.('[id="movie_player"]');
    if (player && player === getActivePlayer()) syncCommentsVideoGuard();
  }, true);

  window.addEventListener(
    "pageshow",
    () => {
      if (isWatchPath()) {
        markUploaderPathsReady();
      } else {
        invalidateUploaderPaths();
      }
      syncRouteState();
      if (!isWatchPath()) return;
      bindCommentsVideoGuardDestination();
      syncCommentsVideoGuard();
      scheduleCommentsVideoGuardRecovery();
    },
    true,
  );

  window.addEventListener("pagehide", () => resetCommentsVideoGuard(""), true);

  GM_addStyle(buildCss());
  syncCommentsVideoGuard();
})();
