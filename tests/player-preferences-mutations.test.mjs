import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const PLAYER_PREFERENCES_SOURCE = readFileSync(
  new URL(
    "../sources/modules/youtube-player-preferences-lite.user.js",
    import.meta.url,
  ),
  "utf8",
);

test("restored Like button keeps an unmistakable selected state", () => {
  assert.match(
    PLAYER_PREFERENCES_SOURCE,
    /button\[aria-pressed="true"\]/,
  );
  assert.match(
    PLAYER_PREFERENCES_SOURCE,
    /button\[aria-label\^="Unlike" i\]/,
  );
  assert.match(PLAYER_PREFERENCES_SOURCE, /color: #3ea6ff !important;/);
});

function extractFunction(source, functionName) {
  const marker = `function ${functionName}(`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Missing ${functionName}`);

  const bodyStart = source.indexOf("{", start);
  assert.notEqual(bodyStart, -1, `Missing ${functionName} body`);

  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = bodyStart; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];

    if (lineComment) {
      if (character === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === "*" && nextCharacter === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = "";
      }
      continue;
    }
    if (character === "/" && nextCharacter === "/") {
      lineComment = true;
      index += 1;
      continue;
    }
    if (character === "/" && nextCharacter === "*") {
      blockComment = true;
      index += 1;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") {
      quote = character;
      continue;
    }
    if (character === "{") depth += 1;
    if (character !== "}") continue;

    depth -= 1;
    if (depth === 0) {
      return source.slice(start, index + 1);
    }
  }

  assert.fail(`Unterminated ${functionName}`);
}

test("volume getter falls back when the player API is unavailable", () => {
  const context = vm.createContext({ clamp: (n, low, high) => Math.max(low, Math.min(high, n)) });
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "getPlayerVolume"), context);
  const video = { volume: 0.15 };
  for (const unavailable of [{}, { getVolume() { throw new Error("transition"); } }, { getVolume: () => NaN }]) {
    assert.equal(context.getPlayerVolume(unavailable, video), 0.15);
  }
  assert.equal(context.getPlayerVolume({ getVolume: () => 0 }, video), 0);
});

test("disabled card filters clear existing markers without scanning ordinary cards", () => {
  const marked = {}, ancestor = {}, ordinary = {};
  const scans = [], writes = [];
  const root = { nodeType: 1, closest: () => ancestor };
  const context = vm.createContext({
    Node: { ELEMENT_NODE: 1 },
    FEED_CARD_CONTAINER_SELECTOR: "outer", closestElement: card => card,
    CARD_HIDE_ATTRIBUTES: { owned: "data-owned" },
    collectMatchingElements: (_, selector) => {
      scans.push(selector);
      return new Set(selector === "ordinary" ? [ordinary] : [marked]);
    },
    setCardHidden: (card, key, hidden) => writes.push({ card, key, hidden }),
  });
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "hideMatchingCards"), context);
  for (let index = 0; index < 100; index += 1) {
    context.hideMatchingCards(root, false, "ordinary", "owned", () => { throw new Error("disabled predicate"); });
  }
  assert.equal(scans.length, 100);
  assert.ok(scans.every(selector => selector === '[data-owned="1"]'));
  assert.equal(writes.length, 200);
  assert.ok(writes.every(write => !write.hidden && write.key === "owned" && write.card !== ordinary));
  scans.length = 0; writes.length = 0;
  context.hideMatchingCards(root, true, "ordinary", "owned", card => card === ordinary);
  assert.deepEqual(scans, ["ordinary", '[data-owned="1"]']);
  assert.equal(writes.find(write => write.card === ordinary).hidden, true);
  assert.equal(writes.find(write => write.card === marked).hidden, false);
  assert.equal(writes.find(write => write.card === ancestor).hidden, false);
});

test("timeline wheel seeks only eligible videos and preserves other gestures", () => {
  const classes = new Set();
  const player = { classList: { contains: name => classes.has(name) } };
  const timeline = {}, video = { currentTime: 20, duration: 100 };
  const context = vm.createContext({
    CONFIG: { enableTimelineWheelSeek: true }, rightButtonHeldOnPlayer: false,
    closestElement: target => target === timeline ? timeline : null,
    getPlayerFromTarget: () => player, getPlayerVideo: () => video,
    clamp: (n, low, high) => Math.max(low, Math.min(high, n)),
  });
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "handleTimelineWheelSeek"), context);
  const wheel = (overrides = {}) => {
    const event = { target: timeline, deltaY: -100, deltaX: 0, buttons: 0, cancelable: true,
      preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...overrides };
    context.handleTimelineWheelSeek(event); return event;
  };
  assert.equal(wheel().prevented, true); assert.equal(video.currentTime, 25);
  assert.equal(wheel({ deltaY: 100 }).stopped, true); assert.equal(video.currentTime, 20);
  video.currentTime = 99; wheel(); assert.equal(video.currentTime, 100);
  video.currentTime = 2; wheel({ deltaY: 1 }); assert.equal(video.currentTime, 0);
  for (const overrides of [{ target: {} }, { buttons: 2 }, { ctrlKey: true }, { shiftKey: true },
    { deltaX: 100 }, { deltaY: 0 }, { defaultPrevented: true }, { cancelable: false }]) {
    assert.equal(wheel(overrides).prevented, undefined);
  }
  for (const name of ['ad-showing', 'ytp-live']) { classes.add(name); assert.equal(wheel().prevented, undefined); classes.delete(name); }
  video.duration = Infinity; assert.equal(wheel().prevented, undefined);
  video.duration = 100; context.CONFIG.enableTimelineWheelSeek = false; assert.equal(wheel().prevented, undefined);
});

function createWheelVolumeHarness({ player, video }) {
  const overlays = [];
  const context = vm.createContext({
    CONFIG: {
      enablePlayerWheelVolume: true,
      requireRightMouseButtonForWheelVolume: true,
      wheelVolumeStep: 5,
      contextMenuSuppressionWindowMs: 500,
    },
    wheelFallback: new WeakMap(),
    rightButtonHeldOnPlayer: false,
    contextMenuSuppressionExpiresAt: 0,
    clamp: (n, low, high) => Math.max(low, Math.min(high, n)),
    getPlayerFromTarget: (target) => target,
    getPlayerVideo: () => video,
    hasNestedFullscreenWheelSurface: () => false,
    showVolumeOverlay: (_, percent) => overlays.push(percent),
  });
  vm.runInContext(
    ["getPlayerVolume", "setPlayerVolume", "handleWheelVolume"]
      .map((name) => extractFunction(PLAYER_PREFERENCES_SOURCE, name))
      .join("\n"),
    context,
  );
  return {
    overlays,
    context,
    wheel(deltaY = -1, buttons = 2, target = player) {
      const event = {
        deltaY, buttons, target, cancelable: true,
        prevented: false, stopped: false,
        preventDefault() { this.prevented = true; },
        stopImmediatePropagation() { this.stopped = true; },
      };
      context.handleWheelVolume(event);
      return event;
    },
  };
}

test("full wheel handler progresses beyond 20 percent despite reset media volume", () => {
  let selected = 15;
  const video = { volume: 0.15, muted: false };
  const player = { getVolume: () => selected, setVolume: (n) => { selected = n; } };
  const harness = createWheelVolumeHarness({ player, video });
  for (let i = 0; i < 20; i++) {
    video.volume = 0.15;
    const event = harness.wheel();
    assert.equal(event.prevented, true);
    assert.equal(event.stopped, true);
  }
  assert.deepEqual(harness.overlays.slice(0, 3), [20, 25, 30]);
  assert.equal(selected, 100);
  for (let i = 0; i < 25; i++) harness.wheel(1);
  assert.equal(selected, 0);
  assert.equal(video.volume, 0);
});

test("wheel handler falls back when setVolume and unMute throw", () => {
  const video = { volume: 0.15, muted: true };
  const unavailable = () => { throw new Error("player transitioning"); };
  const player = { getVolume: unavailable, setVolume: unavailable, unMute: unavailable };
  const harness = createWheelVolumeHarness({ player, video });
  const event = harness.wheel();
  assert.equal(video.volume, 0.2);
  assert.equal(video.muted, false);
  assert.deepEqual(harness.overlays, [20]);
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.ok(harness.context.contextMenuSuppressionExpiresAt > Date.now());
  harness.wheel();
  assert.equal(video.volume, 0.25);
});

test("wheel handler falls back without player APIs and keeps zero volume muted", () => {
  const video = { volume: 0.05, muted: true };
  const harness = createWheelVolumeHarness({ player: {}, video });
  harness.wheel(1);
  assert.equal(video.volume, 0);
  assert.equal(video.muted, true);
  harness.wheel();
  assert.equal(video.volume, 0.05);
  assert.equal(video.muted, false);
});

test("wheel handler leaves unrelated scrolling and missing players untouched", () => {
  const video = { volume: 0.5, muted: false };
  const harness = createWheelVolumeHarness({ player: {}, video });
  for (const event of [harness.wheel(-1, 0), harness.wheel(0), harness.wheel(-1, 2, null)]) {
    assert.equal(event.prevented, false);
    assert.equal(event.stopped, false);
  }
  assert.equal(video.volume, 0.5);
  assert.deepEqual(harness.overlays, []);
  const missing = createWheelVolumeHarness({ player: {}, video: null });
  assert.equal(missing.wheel().prevented, false);
});

class CountingClassList {
  constructor(classNames) {
    this.classNames = new Set(classNames);
    this.addCalls = 0;
    this.removeCalls = 0;
  }

  contains(className) {
    return this.classNames.has(className);
  }

  add(...classNames) {
    this.addCalls += 1;
    classNames.forEach((className) => this.classNames.add(className));
  }

  remove(...classNames) {
    this.removeCalls += 1;
    classNames.forEach((className) => this.classNames.delete(className));
  }
}

test("RYD class normalisation makes no writes once the button is stable", () => {
  const context = {};
  vm.runInNewContext(
    `${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "applyRydIconLeadingClasses",
    )}; this.applyRydIconLeadingClasses = applyRydIconLeadingClasses;`,
    context,
  );

  const stableClassList = new CountingClassList([
    "ytSpecButtonShapeNextIconLeading",
    "yt-spec-button-shape-next--icon-leading",
  ]);
  const stableButton = { classList: stableClassList };

  context.applyRydIconLeadingClasses(stableButton);
  context.applyRydIconLeadingClasses(stableButton);

  assert.equal(stableClassList.removeCalls, 0);
  assert.equal(stableClassList.addCalls, 0);

  const oldClassList = new CountingClassList([
    "ytSpecButtonShapeNextIconButton",
    "yt-spec-button-shape-next--icon-button",
  ]);
  const oldButton = { classList: oldClassList };

  context.applyRydIconLeadingClasses(oldButton);
  context.applyRydIconLeadingClasses(oldButton);

  assert.equal(oldClassList.removeCalls, 1);
  assert.equal(oldClassList.addCalls, 1);
});

function createSurfaceRoot({ matches = [], contains = [], closest = {} } = {}) {
  const matchingSelectors = new Set(matches);
  const containedSelectors = new Set(contains);
  const closestSelectors = new Map(Object.entries(closest));
  const root = {
    nodeType: 1,
    matches: (selector) => matchingSelectors.has(selector),
    closest: (selector) =>
      matchingSelectors.has(selector) ? root : closestSelectors.get(selector),
    querySelector: (selector) =>
      containedSelectors.has(selector) ? { nodeType: 1 } : null,
  };
  return root;
}

function createDynamicApplyHarness() {
  const calls = [];
  const callRoots = new Map();
  const document = { nodeType: 9 };
  const context = {
    document,
    Node: { DOCUMENT_NODE: 9 },
    getApplyRoot: (root) => root,
    closestElement: (target, selector) => target?.closest?.(selector) || null,
    CONFIG: {},
    needsTileFocusGuard: true,
    UPCOMING_STREAM_SCAN_SELECTOR: "feed-card",
    TOPBAR_DYNAMIC_MUTATION_SURFACE_SELECTOR: "topbar",
    SHORTS_DYNAMIC_MUTATION_SURFACE_SELECTOR: "shorts",
    FEED_DYNAMIC_MUTATION_SURFACE_SELECTOR: "feed",
    WATCH_PRIMARY_ACTION_MUTATION_SURFACE_SELECTOR: "primary-actions",
    WATCH_PRIMARY_ACTION_CONTAINER_SELECTOR: "primary-action-container",
    DYNAMIC_MUTATION_SURFACE_SELECTOR: "dynamic-surface",
    WATCH_ACTION_BUTTON_SELECTOR: "watch-action",
    WATCH_INFO_TEXT_SELECTOR: "watch-info",
    WATCH_DESCRIPTION_MUTATION_SURFACE_SELECTOR: "description",
    WATCH_ACTION_MENU_MUTATION_SURFACE_SELECTOR: "action-menu",
  };

  for (const functionName of [
    "useStandardMastheadLogo",
    "clearLegacyHiddenWatchActionButtons",
    "syncRecommendationFocus",
    "rewriteShortsLinks",
    "hideUpcomingStreams",
    "hideLiveVideos",
    "hidePayToWatchCards",
    "hideWatchedVideos",
    "normaliseReturnYoutubeLikeButtons",
    "normaliseReturnYoutubeDislikeButtons",
    "normaliseWatchInfoText",
    "runDescriptionCleanup",
    "hideWatchActionMenuItems",
  ]) {
    context[functionName] = (root) => {
      calls.push(functionName);
      callRoots.set(functionName, root);
    };
  }

  context.collectMatchingElements = (root) => root?.watchActions || [];
  context.isPreservedWatchActionButton = (actionElement) =>
    actionElement?.isLike === true;
  context.setWatchActionHidden = (actionElement, hidden) => {
    actionElement.hidden = hidden;
  };
  context.isConfiguredWatchActionMatch = () => false;
  context.isConfiguredInlineWatchActionMatch = () => false;

  vm.runInNewContext(
    `${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "hideWatchActionButtons",
    )}; this.sourceHideWatchActionButtons = hideWatchActionButtons;`,
    context,
  );
  context.hideWatchActionButtons = (root) => {
    calls.push("hideWatchActionButtons");
    callRoots.set("hideWatchActionButtons", root);
    context.sourceHideWatchActionButtons(root);
  };

  vm.runInNewContext(
    `${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "rootIntersectsSurface",
    )}\n${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "getFeedApplyRoot",
    )}\n${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "getWatchPrimaryActionApplyRoot",
    )}\n${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "applyDynamicPreferences",
    )}\n${extractFunction(
      PLAYER_PREFERENCES_SOURCE,
      "getScopedMutationRoot",
    )}\nthis.applyDynamicPreferences = applyDynamicPreferences;\nthis.getScopedMutationRoot = getScopedMutationRoot;`,
    context,
  );

  return {
    apply: context.applyDynamicPreferences,
    scope: context.getScopedMutationRoot,
    calls,
    callRoots,
    document,
  };
}

test("description mutations run only description cleanup", () => {
  const harness = createDynamicApplyHarness();

  harness.apply(createSurfaceRoot({ matches: ["description"] }));

  assert.deepEqual(harness.calls, ["runDescriptionCleanup"]);
});

test("feed-card mutations do not run watch-page handlers", () => {
  const harness = createDynamicApplyHarness();
  const enclosingCard = { nodeType: 1 };
  const nestedFeedSurface = createSurfaceRoot({
    matches: ["feed"],
    closest: { "feed-card": enclosingCard },
  });

  harness.apply(nestedFeedSurface);

  assert.deepEqual(harness.calls, [
    "hideUpcomingStreams",
    "hideLiveVideos",
    "hidePayToWatchCards",
    "hideWatchedVideos",
  ]);
  for (const handler of harness.calls) {
    assert.equal(harness.callRoots.get(handler), enclosingCard);
  }
});

test("the primary-action surface retains late standalone RYD controls", () => {
  const definition = PLAYER_PREFERENCES_SOURCE.match(
    /const WATCH_PRIMARY_ACTION_MUTATION_SURFACE_SELECTOR = \[[\s\S]+?\]\.join\(","\);/,
  )?.[0];

  assert.ok(definition, "Missing primary-action mutation surface");
  assert.match(definition, /RYD_LIKE_BUTTON_SELECTOR/);
  assert.match(definition, /RYD_DISLIKE_BUTTON_SELECTOR/);
});

test("a late RYD mutation clears a recycled hidden action through its enclosing menu", () => {
  const harness = createDynamicApplyHarness();
  const recycledLikeAction = { hidden: true, isLike: true };
  const enclosingMenu = {
    nodeType: 1,
    watchActions: [recycledLikeAction],
  };
  const rydButton = createSurfaceRoot({
    matches: ["dynamic-surface", "primary-actions"],
    closest: { "primary-action-container": enclosingMenu },
  });

  const scopedRoot = harness.scope(rydButton);
  assert.equal(scopedRoot, rydButton);

  harness.apply(scopedRoot);

  assert.equal(harness.callRoots.get("hideWatchActionButtons"), enclosingMenu);
  assert.equal(recycledLikeAction.hidden, false);
});

test("an inserted wrapper runs only handlers for surfaces it contains", () => {
  const harness = createDynamicApplyHarness();

  harness.apply(
    createSurfaceRoot({ contains: ["primary-actions", "description"] }),
  );

  assert.deepEqual(harness.calls, [
    "normaliseReturnYoutubeLikeButtons",
    "normaliseReturnYoutubeDislikeButtons",
    "hideWatchActionButtons",
    "runDescriptionCleanup",
  ]);
});

test("a full document reconciliation retains every dynamic preference", () => {
  const harness = createDynamicApplyHarness();

  harness.apply(harness.document);

  assert.deepEqual(harness.calls, [
    "useStandardMastheadLogo",
    "clearLegacyHiddenWatchActionButtons",
    "syncRecommendationFocus",
    "rewriteShortsLinks",
    "hideUpcomingStreams",
    "hideLiveVideos",
    "hidePayToWatchCards",
    "hideWatchedVideos",
    "normaliseReturnYoutubeLikeButtons",
    "normaliseReturnYoutubeDislikeButtons",
    "hideWatchActionButtons",
    "normaliseWatchInfoText",
    "runDescriptionCleanup",
    "hideWatchActionMenuItems",
  ]);
});

test("Shorts conversion keeps linked comments and timestamps only on both watch routes", () => {
  const context = vm.createContext({ URL, location: { origin: "https://www.youtube.com" } });
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "getWatchUrlForShort"), context);
  for (const alternate of [false, true]) {
    for (const [input, output] of [
      ["lc=Ugw_abc-123.reply&t=1h2m3s&si=track&list=abc", "lc=Ugw_abc-123.reply&t=1h2m3s"],
      ["t=90&feature=share", "t=90"], ["t=35s&lc=bad%26id", "t=35s"],
      ["lc=abc&t=1m3m", "lc=abc"], ["lc=a..b&t=-1", ""],
    ]) {
      const url = new URL(context.getWatchUrlForShort("aaaaaaaaaaa", "/shorts/aaaaaaaaaaa?" + input, alternate));
      assert.equal(url.pathname, alternate ? "/watch/aaaaaaaaaaa" : "/watch");
      assert.equal(url.searchParams.get("v"), alternate ? null : "aaaaaaaaaaa");
      url.searchParams.delete("v");
      assert.equal(url.searchParams.toString(), output);
    }
  }
});

test("nested lockups contribute evidence and never overwrite a canonical card marker", () => {
  const inner = { dataset: {} };
  const outer = { dataset: {}, closest: () => null, matches: () => false,
    querySelectorAll: selector => selector.includes("ytd-rich-grid-media") ? [inner] :
      selector === "paid" ? [{ textContent: "Pay to watch", getAttribute: () => "" }] : [] };
  const context = vm.createContext({
    Node: { ELEMENT_NODE: 1 }, CARD_HIDE_ATTRIBUTES: {}, FEED_CARD_CONTAINER_SELECTOR: "outer",
    UPCOMING_STREAM_BADGE_SELECTOR: "badges", STREAM_METADATA_SELECTOR: "metadata", PAY_TO_WATCH_TEXT_SELECTOR: "paid",
    closestElement: () => outer, isExcludedSurface: () => false, isStreamFilterRoute: () => true,
    collectMatchingElements: root => new Set(root === inner ? [inner] : [outer, inner]),
    isCardEvidence: () => true,
    getElementText: element => element.textContent,
  });
  for (const name of ["getStreamCardState", "hasPayToWatchText", "isPayToWatchCard", "setCardHidden", "hideMatchingCards"]) {
    vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, name), context);
  }
  for (const root of [outer, inner]) {
    for (const source of [outer, inner]) {
      source.data = { isLiveNow: true };
      let calls = 0;
      context.hideMatchingCards(root, true, "cards", "live", card => {
        calls++;
        return context.getStreamCardState(card) === "live";
      });
      assert.equal(calls, 1);
      assert.equal(outer.dataset.live, "1");
      source.data = {};
      context.hideMatchingCards(root, true, "cards", "live", card => context.getStreamCardState(card) === "live");
      assert.equal(outer.dataset.live, undefined);
    }
    context.hideMatchingCards(root, true, "cards", "paid", context.isPayToWatchCard);
    assert.equal(outer.dataset.paid, "1");
  }
});

test("a readable getter cannot freeze wheel adjustment after the setter fails", () => {
  for (const setter of [undefined, () => { throw Error("transition"); }]) {
    const player = { getVolume: () => 15, setVolume: setter };
    const h = createWheelVolumeHarness({ player, video: { volume: 0.15 } });
    for (let i = 0; i < 4; i++) h.wheel();
    h.wheel(1);
    assert.deepEqual(h.overlays, [20, 25, 30, 35, 30]);
  }
});

test("alternating automatic Shorts redirects are bounded across fresh history entries", () => {
  let item = null;
  const context = vm.createContext({
    CONFIG: { convertShortsToWatch: true }, SHORTS_NAVIGATION_KEY: "guard", SHORTS_NAVIGATION_WINDOW_MS: 60000,
    handledShortsId: "", shortsWatchConfirmation: 0, clearTimeout, isShortsPath: () => true,
    getShortsIdFromUrl: url => url, getWatchUrlForShort: id => id, location: { replace: () => context.visits++ },
    window: { sessionStorage: { getItem: () => item, setItem: (_, value) => { item = value; }, removeItem: () => { item = null; } },
      navigation: { currentEntry: {} } }, visits: 0,
  });
  for (const name of ["getRecentShortsNavigation", "trackScriptedReturnToShorts", "convertCurrentShortsPage"]) {
    vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, name), context);
  }
  for (let i = 0; i < 8; i++) {
    const url = i % 2 ? "aaaaaaaaaaa" : "bbbbbbbbbbb";
    context.trackScriptedReturnToShorts({ destination: { url } });
    context.window.navigation.currentEntry.key = String(i);
    context.location.href = url;
    context.convertCurrentShortsPage();
    if (context.visits <= i) break;
    item = JSON.stringify({ ...JSON.parse(item), watchEntry: String(i) });
  }
  assert.equal(context.visits, 2);
  context.trackScriptedReturnToShorts({ userInitiated: true });
  context.location.href = "aaaaaaaaaaa";
  context.convertCurrentShortsPage();
  assert.equal(context.visits, 3);
});

test("wheel fallback uses one visible video and leaves ambiguous wheel events alone", () => {
  const retained = { volume: 0.3, muted: true, hidden: true };
  const active = { volume: 0.8, muted: true };
  const player = { querySelectorAll: () => [retained, active] };
  const harness = createWheelVolumeHarness({ player });
  harness.context.isVisibleVideoMirrorSurface = video => !video.hidden;
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "getPlayerVideo"), harness.context);
  assert.equal(harness.wheel().prevented, true);
  assert.deepEqual(active, { volume: 0.85, muted: false });
  assert.deepEqual(retained, { volume: 0.3, muted: true, hidden: true });
  retained.hidden = false;
  assert.equal(harness.wheel().prevented, false);
  assert.deepEqual(harness.overlays, [85]);
});

test("parent routing is bounded without dropping later sibling surfaces", () => {
  const target = {}, child = {}, visits = [];
  const context = vm.createContext({
    isPreviewPlaybackMutation: () => false,
    addScopedMutationRoot: (_, node) => visits.push(node),
    addAddedNodeMutationRoot: (roots, node) => node === child && roots.add(node),
  });
  vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, "addMutationApplyRoots"), context);
  const roots = new Set(), routed = new Set();
  for (const node of [{}, {}, child]) {
    context.addMutationApplyRoots(roots, { type: "childList", target, addedNodes: [node] }, routed);
  }
  assert.deepEqual(visits, [target]);
  assert.ok(roots.has(child));
  context.addMutationApplyRoots(roots, { type: "childList", target, removedNodes: [child] }, new Set());
  assert.equal(visits.length, 2);
});

test("stream and price filters share fields for one pass and refresh on reuse", () => {
  let queries = 0, classifications = 0;
  const field = { textContent: "Pay to watch", getAttribute: () => null };
  const card = { matches: () => false, querySelectorAll: () => { queries++; return [field]; } };
  const context = vm.createContext({
    PAY_TO_WATCH_TEXT_SELECTOR: "fields", isCardEvidence: () => true,
    getElementText: node => node.textContent,
    getStreamCardState: (_, fields) => { classifications++; return fields[0].textContent; },
  });
  for (const name of ["streamState", "hasPayToWatchText"]) {
    vm.runInContext(extractFunction(PLAYER_PREFERENCES_SOURCE, name), context);
  }
  for (const label of ["Pay to watch", "Live"]) {
    field.textContent = label;
    const pass = { paid: true, fields: new Map(), states: new Map() };
    assert.equal(context.streamState(card, pass), label);
    assert.equal(context.streamState(card, pass), label);
    assert.equal(context.hasPayToWatchText(card, pass.fields.get(card)), label === "Pay to watch");
  }
  assert.equal(queries, 2);
  assert.equal(classifications, 2);
});
