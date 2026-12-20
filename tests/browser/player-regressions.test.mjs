import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { launchFixtureBrowser, waitForSuiteHealth } from "./fixture-browser.mjs";

const SUITE = readFileSync(new URL("../../youtube-master-suite.user.js", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../../release-manifest.json", import.meta.url), "utf8"));
const FIXTURE = readFileSync(new URL("./watch-page.html", import.meta.url), "utf8");
const WATCH_URL = "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=fixture-queue";
let browser;

before(async () => {
  assert.equal(createHash("sha256").update(SUITE).digest("hex"), MANIFEST.sha256);
  browser = await launchFixtureBrowser();
}, { timeout: 30000 });
after(async () => { await browser?.close(); }, { timeout: 10000 });

async function openFixture(t, settings, { detailedDiagnostics = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 }, serviceWorkers: "block",
  });
  // No requests reach YouTube or other services; use an isolated, disposable profile.
  await context.route("**/*", route => route.request().url() === WATCH_URL
    ? route.fulfill({ contentType: "text/html", body: FIXTURE })
    : route.abort());
  const source = detailedDiagnostics ? SUITE.replace('const INCLUDE_DETAILED_DIAGNOSTICS = false;', 'const INCLUDE_DETAILED_DIAGNOSTICS = true;') : SUITE;
  const content = settings === undefined ? source :
    `if (location.origin === "https://www.youtube.com") localStorage.setItem("yt-master-suite.settings.v1", ${JSON.stringify(JSON.stringify({ version: 1, values: settings }))});\n${source}`;
  await context.addInitScript({ content });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    try {
      assert.deepEqual(errors, [], "The complete generated suite must have no uncaught page errors");
      const runtimeErrors = await page.getAttribute("html", "data-yt-master-runtime-errors");
      assert.ok(!runtimeErrors || runtimeErrors === "[]", `Suite runtime errors: ${runtimeErrors}`);
    } finally {
      await context.close();
    }
  });
  await page.goto(WATCH_URL);
  await waitForSuiteHealth(page, MANIFEST.registeredModules, { timeoutMs: 10000, requireReady: true, errors });
  return page;
}

async function openMenu(page) {
  await page.locator("video").click({ button: "right" });
  await page.locator(".ytp-contextmenu").waitFor({ state: "visible" });
}

for (const background of ["rgb(255, 255, 255)", "rgb(0, 0, 0)"]) {
  test(`player controls retain legible contrast over ${background} footage without changing geometry`, async t => {
    const page = await openFixture(t);
    await page.evaluate(background => {
      const player = document.querySelector("#movie_player");
      const bar = document.createElement("div");
      bar.className = "ytp-chrome-controls";
      bar.style.cssText = "position:absolute;bottom:0;width:400px;height:48px";
      player.style.backgroundColor = background;
      player.querySelector("video").style.backgroundColor = background;
      const button = document.createElement("button");
      button.className = "ytp-button";
      button.setAttribute("aria-label", "Test native control");
      button.style.cssText = "width:48px;height:48px;background:transparent";
      button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="white" d="M2 2h20v20H2z"/></svg>';
      button.querySelector("svg").style.filter = "brightness(0.8)";
      const time = document.createElement("span");
      time.className = "ytp-time-display"; time.textContent = "7:22 / 10:00"; time.style.color = "white";
      const gradient = document.createElement("div"); gradient.className = "ytp-gradient-bottom";
      gradient.style.background = "linear-gradient(transparent, rgba(0, 0, 0, 0.45))";
      player.append(gradient, bar); bar.append(button, time);
      window.contrastClicks = 0; button.addEventListener("click", () => window.contrastClicks++);
    }, background);
    const state = await page.evaluate(() => {
      const bar = document.querySelector(".ytp-chrome-controls"), button = bar.querySelector(".ytp-button");
      const icon = button.querySelector("svg"), time = bar.querySelector(".ytp-time-display");
      const gradient = document.querySelector(".ytp-gradient-bottom");
      const rect = button.getBoundingClientRect();
      return { shadow: getComputedStyle(time).textShadow, filter: getComputedStyle(icon).filter,
        background: getComputedStyle(bar).backgroundColor, gradient: getComputedStyle(gradient).backgroundImage,
        width: rect.width, height: rect.height, name: button.getAttribute("aria-label") };
    });
    assert.match(state.shadow, /rgba\(0, 0, 0/);
    assert.equal(state.filter, "brightness(0.8)", "existing native or extension filters remain intact");
    assert.equal(state.background, "rgba(0, 0, 0, 0.45)");
    assert.match(state.gradient, /0\.45/);
    assert.deepEqual([state.width, state.height, state.name], [48, 48, "Test native control"]);
    await page.locator('.ytp-chrome-controls [aria-label="Test native control"]').click();
    assert.equal(await page.evaluate(() => window.contrastClicks), 1);
  });
}

test("modern inset controls retain native pills without a dark strip between the player edges", async t => {
  const page = await openFixture(t);
  const state = await page.evaluate(() => {
    const player = document.querySelector("#movie_player");
    const bottom = document.createElement("div");
    bottom.className = "ytp-chrome-bottom";
    bottom.style.cssText = "position:absolute;bottom:0;left:12px;right:12px";
    bottom.innerHTML = '<div class="ytp-progress-bar"></div><div class="ytp-chrome-controls"><button class="ytp-play-button" style="background:rgba(0,0,0,.3);border-radius:20px">Play</button></div>';
    player.append(bottom);
    const bar = bottom.lastElementChild;
    const geometry = () => [bottom.firstElementChild, bar, bar.firstElementChild].map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height];
    });
    const before = geometry();
    player.classList.add("ytp-delhi-modern");
    return { before, after: geometry(), strip: getComputedStyle(bar).backgroundColor,
      pill: getComputedStyle(bar.firstElementChild).backgroundColor };
  });
  assert.equal(state.strip, "rgba(0, 0, 0, 0)");
  assert.equal(state.pill, "rgba(0, 0, 0, 0.3)");
  assert.deepEqual(state.after, state.before);
});

test("player toolbar contrast leaves forced-colours mode and existing icon filters under native control", async t => {
  const page = await openFixture(t);
  await page.emulateMedia({ forcedColors: "active" });
  await page.evaluate(() => {
    const bar = document.createElement("div"), button = document.createElement("button");
    bar.className = "ytp-chrome-controls"; button.className = "ytp-button";
    button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z"/></svg>';
    button.querySelector("svg").style.filter = "brightness(0.8)";
    bar.append(button); document.querySelector("#movie_player").append(bar);
  });
  const actual = await page.locator(".ytp-chrome-controls").evaluate(bar => ({
    forced: matchMedia("(forced-colors: active)").matches,
    background: getComputedStyle(bar).backgroundColor,
    filter: getComputedStyle(bar.querySelector("svg")).filter,
  }));
  assert.equal(actual.forced, true);
  assert.notEqual(actual.background, "rgba(0, 0, 0, 0.45)");
  assert.equal(actual.filter, "brightness(0.8)");
});

test("Firefox native pointer copy cleans the URL and preserves timestamp copying", { timeout: 20000 }, async t => {
  const page = await openFixture(t);
  await openMenu(page);
  await page.locator("#copy-url").click();
  assert.deepEqual(await page.evaluate(() => fixture.copies[0]), {
    trusted: true, customised: true, value: "https://youtu.be/aaaaaaaaaaa",
  });
  assert.equal(await page.evaluate(() => fixture.copyResults[0]), true);
  await page.locator(".ytp-contextmenu").waitFor({ state: "hidden" });
  await openMenu(page);
  await page.locator("#copy-time").click();
  assert.deepEqual(await page.evaluate(() => fixture.copies[1]), {
    trusted: true, customised: false,
    value: "https://youtu.be/aaaaaaaaaaa?list=fixture-queue&index=2&t=90",
  });
  assert.equal(await page.evaluate(() => fixture.copyResults[1]), true);
  await page.locator(".ytp-contextmenu").waitFor({ state: "hidden" });
});

test('disabling clean video URL copy preserves the native playlist parameters', async t => {
  const page = await openFixture(t, { theatreMode: false, enableCleanVideoUrlCopy: false });
  await openMenu(page);
  await page.locator('#copy-url').click();
  assert.deepEqual(await page.evaluate(() => fixture.copies[0]), {
    trusted: true, customised: false, value: 'https://youtu.be/aaaaaaaaaaa?list=fixture-queue&index=2',
  });
});

test("Firefox trusted keyboard selection survives the native synthetic menu click", { timeout: 20000 }, async t => {
  const page = await openFixture(t);
  for (const key of ["Enter", "Space", "ArrowRight"]) {
    await openMenu(page);
    await page.locator("#copy-url").focus();
    await page.keyboard.press(key);
    await page.locator(".ytp-contextmenu").waitFor({ state: "hidden" });
  }
  const copies = await page.evaluate(() => fixture.copies);
  assert.equal(copies.length, 3);
  assert.ok(copies.every(copy => copy.trusted && copy.customised &&
    copy.value === "https://youtu.be/aaaaaaaaaaa"));
});

test("real DOM queue navigation replaces old comments and resets the mirror", { timeout: 20000 }, async t => {
  const page = await openFixture(t);
  await page.locator("#ytppl-video-mirror-button").click();
  assert.equal(await page.locator("video").evaluate(video => getComputedStyle(video).scale), "-1 1");
  assert.equal(await page.locator(".ytp-caption-window-container").evaluate(captions => getComputedStyle(captions).scale), "none");
  await page.locator("#next-video").click();
  await page.waitForFunction(() => document.querySelector("h1").textContent === "Video B" &&
    !document.querySelector("ytd-comments").hasAttribute("data-iow-stale-video"));
  assert.equal(await page.locator(".comment-message").innerText(), "Comment for Video B");
  assert.equal(await page.locator("ytd-comments").isVisible(), true);
  assert.equal(await page.locator("video").getAttribute("data-ytppl-video-mirrored"), null);
  await openMenu(page);
  await page.locator("#copy-url").click();
  assert.equal(await page.evaluate(() => fixture.copies.at(-1).value), "https://youtu.be/bbbbbbbbbbb");
});

test("a retained watch controller recovers current title and comments in the complete suite", { timeout: 20000 }, async t => {
  const page = await openFixture(t);
  await page.locator("#stalled-next-video").click();
  assert.equal(await page.locator("h1").innerText(), "Video A");
  await page.waitForFunction(() => document.querySelector("h1").textContent === "Video B" &&
    !document.querySelector("ytd-comments").hasAttribute("data-iow-stale-video"));
  assert.equal(await page.evaluate(() => fixture.completionCalls), 1);
  assert.equal(await page.locator(".comment-message").innerText(), "Comment for Video B");
  assert.equal(await page.locator("ytd-comments").evaluate(comments => getComputedStyle(comments).visibility), "visible");
});

test("clear-queue selection dispatches one accepted-response reload for retained comments", { timeout: 20000 }, async t => {
  const page = await openFixture(t, undefined, { detailedDiagnostics: true });
  assert.equal(await page.locator(".comment-message").innerText(), "Comment for Video A");
  await page.evaluate(() => {
    fixture.originalCommentNodes = [...document.querySelectorAll('ytd-comment-thread-renderer')];
  });
  await page.locator("#clear-queue").click();
  assert.equal(await page.evaluate(() => fixture.queueClears), 1);
  assert.equal(new URL(page.url()).searchParams.has("list"), false);
  assert.equal(await page.locator(".comment-message").innerText(), "Comment for Video A");

  await page.locator("#select-video").click();
  const retained = await page.evaluate(() => {
    fixture.selectionObservedAt = performance.now();
    const state = globalThis.__YT_MASTER_STATE__.snapshot();
    return {
      urlVideoId: state.urlVideoId,
      playerVideoId: state.playerVideoId,
      flexyVideoId: state.flexyVideoId,
      watchControllerVideoId: state.watchControllerVideoId,
      metadataTitle: state.metadataTitle,
      nativeLoading: state.nativeLoading,
      commentVideoIds: state.commentVideoIds,
      confirmedCoherent: state.confirmedCoherent,
      completionCalls: fixture.completionCalls,
      originalNodesConnected: fixture.originalCommentNodes.every(node => node.isConnected),
    };
  });
  assert.deepEqual(retained, {
    urlVideoId: "bbbbbbbbbbb", playerVideoId: "bbbbbbbbbbb", flexyVideoId: "bbbbbbbbbbb",
    watchControllerVideoId: "bbbbbbbbbbb", metadataTitle: "Video B", nativeLoading: false,
    commentVideoIds: ["aaaaaaaaaaa"], confirmedCoherent: true,
    completionCalls: 0, originalNodesConnected: true,
  }, "coherent metadata/controller must not certify retained previous-video comments");
  assert.equal(await page.locator("ytd-comments").getAttribute("data-iow-stale-video"), "1");

  await page.waitForFunction(() => fixture.completionCalls === 1 && fixture.reloadCommentsPending);
  assert.deepEqual(await page.evaluate(() => {
    const state = globalThis.__YT_MASTER_STATE__.snapshot();
    return {
      loadingRecoveryStatus: state.loadingRecoveryStatus,
      commentVideoIds: state.commentVideoIds,
      originalNodesConnected: fixture.originalCommentNodes.every(node => node.isConnected),
      commentsReadyEvents: fixture.commentsReadyEvents,
    };
  }), {
    loadingRecoveryStatus: "pending", commentVideoIds: ["aaaaaaaaaaa"],
    originalNodesConnected: true, commentsReadyEvents: [],
  }, "native entry dispatch must remain pending until asynchronous comments are delivered");
  await page.waitForFunction(() => fixture.completionCalls === 1 &&
    document.querySelector('.comment-message').textContent === 'Comment for Video B' &&
    !document.querySelector('ytd-comments').hasAttribute('data-iow-stale-video') &&
    globalThis.__YT_MASTER_STATE__.snapshot().loadingRecoveryStatus === 'completed');
  assert.deepEqual(await page.evaluate(() => fixture.completionArguments), [true]);
  assert.deepEqual(await page.evaluate(() => fixture.responseEvents), [{
    type: "WATCH_NEXT_RESPONSE_RELOADED", videoId: "bbbbbbbbbbb", acceptedResponse: true,
  }], "same-response native entry must publish RELOADED using the exact accepted response");
  assert.equal(await page.evaluate(() => fixture.originalCommentNodes.every(node => !node.isConnected)), true);
  assert.deepEqual(await page.evaluate(() => globalThis.__YT_MASTER_STATE__.snapshot().commentVideoIds), ["bbbbbbbbbbb"]);
  assert.deepEqual(await page.evaluate(() => fixture.commentsReadyEvents), [{
    videoId: "bbbbbbbbbbb", acceptedResponse: true,
  }]);
  assert.equal(await page.locator("ytd-comments").isVisible(), true);

  // Let the former comments fail-open deadline and ordinary recovery checks
  // expire; repeat native progress without replenishing the generation budget.
  await page.waitForFunction(() => performance.now() - fixture.selectionObservedAt >= 8500);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-page-data-updated'));
    document.querySelector('video').dispatchEvent(new Event('loadedmetadata', { bubbles: true }));
    globalThis.__YT_MASTER_STATE__.check();
  });
  assert.equal(await page.evaluate(() => fixture.completionCalls), 1);
  assert.equal(await page.locator(".comment-message").innerText(), "Comment for Video B");
});

test("native page fullscreen scrolls to comments and releases its state on exit", { timeout: 20000 }, async t => {
  const page = await openFixture(t, { wheelVolume: true, requireRightMouseButtonForWheelVolume: false });
  await page.locator("#page-fullscreen").click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement &&
    document.documentElement.hasAttribute("data-ytppl-fullscreen-comments"));
  assert.equal(await page.locator("ytd-app").evaluate(app => getComputedStyle(app).overflowY), "auto");
  const initialBounds = await page.locator(".comment-message").boundingBox();
  assert.ok(initialBounds, "The comment must have real layout geometry");
  await page.locator("video").hover();
  const volume = await page.locator('video').evaluate(video => video.volume);
  const modifier = await page.locator('video').evaluate(video => video.dispatchEvent(
    new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: 50 })));
  assert.equal(modifier, true);
  await page.mouse.wheel(0, Math.ceil(Math.max(200, initialBounds.y - 120)));
  await page.waitForFunction(() => {
    const bounds = document.querySelector(".comment-message").getBoundingClientRect();
    return document.querySelector("ytd-app").scrollTop > 0 &&
      bounds.bottom > 0 && bounds.top < innerHeight;
  });
  assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true);
  assert.equal(await page.locator('video').evaluate(video => video.volume), volume);
  const bounds = await page.locator(".comment-message").boundingBox();
  assert.ok(bounds && bounds.y + bounds.height > 0 && bounds.y < 720, "Comments must enter the fullscreen viewport");
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.fullscreenElement &&
    !document.documentElement.hasAttribute("data-ytppl-fullscreen-comments"));
});

test('fullscreen comments scroll the active player when a transparent old watch remains', { timeout: 20000 }, async t => {
  const page = await openFixture(t, { fullscreenComments: true, wheelVolume: false, theatreMode: false });
  await page.locator('#page-fullscreen').click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement &&
    document.documentElement.hasAttribute('data-ytppl-fullscreen-comments'));
  const result = await page.evaluate(() => {
    const app = document.querySelector('ytd-app');
    const video = document.querySelector('ytd-watch-flexy video.html5-main-video');
    const retained = document.createElement('ytd-watch-flexy');
    retained.style.cssText = 'display:block;position:absolute;opacity:0;width:640px;height:360px';
    retained.innerHTML = '<div id="movie_player" style="width:640px;height:360px"></div>';
    app.prepend(retained);
    app.scrollTop = 0;
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 });
    video.dispatchEvent(event);
    return { prevented: event.defaultPrevented, scrollTop: app.scrollTop };
  });
  assert.equal(result.prevented, true);
  assert.ok(result.scrollTop > 0);
  await page.evaluate(() => document.exitFullscreen());
});

test('production coherence diagnostics omit URLs, titles and video identities', async t => {
  const page = await openFixture(t);
  const diagnostic = await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-page-data-updated'));
    const root = document.documentElement;
    return { snapshot: window.__YT_MASTER_STATE__.snapshot(), events: window.__YT_MASTER_STATE__.events(),
      published: root.getAttribute('data-yt-master-state') + root.getAttribute('data-yt-master-events') };
  });
  assert.equal(diagnostic.snapshot.confirmedCoherent, true);
  assert.ok(diagnostic.events.length);
  assert.doesNotMatch(JSON.stringify(diagnostic), /aaaaaaaaaaa|Video A|https?:|videoId|title/i);
});

test("native player-only fullscreen never enables page-comment scrolling", { timeout: 20000 }, async t => {
  const page = await openFixture(t);
  await page.locator(".ytp-fullscreen-button").click();
  await page.waitForFunction(() => document.fullscreenElement?.id === "movie_player");
  assert.equal(await page.locator("html").getAttribute("data-ytppl-fullscreen-comments"), null);
  assert.equal(await page.locator("ytd-app").getAttribute("fullscreen"), null);
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.fullscreenElement);
});

async function installQuickActionsFixture(page, { stamp = true } = {}) {
  await page.evaluate(({ stamp }) => {
    const player = document.getElementById("movie_player");
    const overlay = document.createElement("div");
    overlay.className = "ytp-overlay-bottom-right";
    player.append(overlay);
    fixture.stampQuickActions = () => {
      const strip = document.createElement("div");
      strip.id = "fixture-fullscreen-quick-actions";
      strip.className = "ytp-fullscreen-quick-actions";
      const actions = document.createElement("yt-player-quick-action-buttons");
      for (const label of ["Like", "Dislike", "Comments", "Share", "Ask", "More"]) {
        const button = document.createElement("button");
        button.textContent = label;
        actions.append(button);
      }
      strip.append(actions);
      const before = document.createElement("button");
      before.id = "fixture-quick-actions-before";
      before.textContent = "Before strip";
      const after = document.createElement("button");
      after.id = "fixture-quick-actions-after";
      after.textContent = "After strip";
      overlay.replaceChildren(before, strip, after);
    };
    if (stamp) fixture.stampQuickActions();

    const outside = document.createElement("div");
    outside.id = "fixture-quick-actions-outside-player";
    outside.className = "ytp-fullscreen-quick-actions";
    outside.textContent = "Outside-player decoy";
    document.body.append(outside);
    const title = document.createElement("div");
    title.id = "fixture-player-title";
    title.className = "ytp-title-text";
    title.textContent = "Player title";
    player.append(title);
    const chrome = document.createElement("div");
    chrome.className = "ytp-chrome-bottom";
    const progress = document.createElement("div");
    progress.id = "fixture-player-progress";
    progress.className = "ytp-progress-bar-container";
    progress.style.cssText = "height: 4px; width: 200px; background: red;";
    const play = document.createElement("button");
    play.id = "fixture-native-play";
    play.className = "ytp-play-button ytp-button";
    play.textContent = "Play";
    fixture.playClicks = 0;
    play.onclick = () => fixture.playClicks++;
    chrome.append(progress, play);
    player.append(chrome);
    for (const [id, className] of [
      ["fixture-autoplay", "ytp-autonav-endscreen-upnext-container"],
      ["fixture-endscreen", "ytp-endscreen-content"],
    ]) {
      const surface = document.createElement("div");
      surface.id = id;
      surface.className = className;
      surface.textContent = "Native playback surface";
      player.append(surface);
    }
    const like = document.createElement("button");
    like.id = "fixture-watch-like";
    like.textContent = "Like";
    document.querySelector("ytd-watch-metadata").append(like);
  }, { stamp });
}

async function assertQuickActionsScope(page) {
  assert.equal(await page.locator("#fixture-fullscreen-quick-actions").isVisible(), false,
    "The whole dedicated action strip must be removed from layout");
  assert.equal(await page.locator("#fixture-fullscreen-quick-actions").evaluate(strip => getComputedStyle(strip).display), "none");
  for (const selector of [
    "video", ".ytp-right-controls", ".ytp-settings-button", ".ytp-fullscreen-button",
    "#ytppl-video-mirror-button", "#ytms-player-settings-button", ".ytp-caption-window-container",
    "#fixture-player-title", "#fixture-player-progress", "#fixture-native-play", "#fixture-autoplay", "#fixture-endscreen",
  ]) assert.equal(await page.locator(selector).isVisible(), true, `${selector} must remain visible`);
  for (const selector of ["#fixture-watch-like", "#fixture-quick-actions-outside-player"]) {
    assert.notEqual(await page.locator(selector).evaluate(element => getComputedStyle(element).display), "none",
      `${selector} is outside the dedicated player strip`);
  }
  await page.locator("#fixture-quick-actions-before").focus();
  await page.keyboard.press("Tab");
  assert.equal(await page.locator("#fixture-quick-actions-after").evaluate(element => element === document.activeElement), true,
    "Keyboard navigation must skip every hidden quick-action button");
}

for (const mode of ["page", "player"]) {
  for (const hide of [undefined, false]) {
    test(`${mode} fullscreen keeps the native action strip visible when hiding is ${hide === undefined ? "unset" : "off"}`, { timeout: 20000 }, async t => {
      const page = await openFixture(t, hide === undefined ? undefined : { hideFullscreenQuickActions: hide });
      await installQuickActionsFixture(page);
      await page.locator(mode === "page" ? "#page-fullscreen" : ".ytp-fullscreen-button").click();
      await page.waitForFunction(mode => document.fullscreenElement ===
        (mode === "page" ? document.documentElement : document.getElementById("movie_player")), mode);
      assert.equal(await page.locator("#fixture-fullscreen-quick-actions").isVisible(), true);
      await page.locator("#fixture-quick-actions-before").focus();
      await page.keyboard.press("Tab");
      assert.equal(await page.locator("#fixture-fullscreen-quick-actions button").first().evaluate(element => element === document.activeElement), true);
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => !document.fullscreenElement);
    });
  }

  test(`${mode} fullscreen removes only the dedicated quick-action strip and preserves playback controls`, { timeout: 20000 }, async t => {
    const page = await openFixture(t, { hideFullscreenQuickActions: true });
    await installQuickActionsFixture(page);
    await page.locator(mode === "page" ? "#page-fullscreen" : ".ytp-fullscreen-button").click();
    await page.waitForFunction(mode => document.fullscreenElement ===
      (mode === "page" ? document.documentElement : document.getElementById("movie_player")), mode);
    await assertQuickActionsScope(page);
    await page.locator("#fixture-native-play").click();
    assert.equal(await page.evaluate(() => fixture.playClicks), 1, "Native playback handler remains clickable");
    await page.locator("#ytppl-video-mirror-button").click();
    assert.equal(await page.locator("video").getAttribute("data-ytppl-video-mirrored"), "1");
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await page.locator("#fixture-watch-like").isVisible(), true);
    assert.equal(await page.locator("#fixture-quick-actions-outside-player").isVisible(), true);
    await assertQuickActionsScope(page);
  });
}

test("late and replaced fullscreen quick actions stay hidden with fullscreen comments disabled", { timeout: 20000 }, async t => {
  const page = await openFixture(t, { fullscreenComments: false, hideFullscreenQuickActions: true });
  await installQuickActionsFixture(page, { stamp: false });
  await page.locator("#page-fullscreen").click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
  assert.equal(await page.locator("html").getAttribute("data-ytppl-fullscreen-comments"), null);
  for (let pass = 0; pass < 2; pass++) {
    await page.evaluate(() => fixture.stampQuickActions());
    await assertQuickActionsScope(page);
  }
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.evaluate(() => fixture.stampQuickActions());
  await assertQuickActionsScope(page);
});

for (const scenario of ["threshold", "below", "unrelated", "playlist", "queue", "disabled", "delayed", "completed", "navigation", "ad"]) {
  test("watched autoplay guard " + scenario, async t => {
    const page = await openFixture(t, { watchedThreshold: "75", ...(scenario === "disabled" ? {stopWatchedAutoplay:false} : {}) });
    await page.evaluate(mode => {
      if (mode !== "playlist") history.replaceState({}, "", "/watch?v=aaaaaaaaaaa");
      const player = document.querySelector("#movie_player");
      const video = player.querySelector("video");
      Object.defineProperty(video, "ended", {get: () => true});
      player.getPlaylist = () => mode === "queue" ? ["aaaaaaaaaaa","bbbbbbbbbbb"] : null;
      if (mode === "ad") player.classList.add("ad-showing");
      window.cancelled = 0;
      const id = mode === "unrelated" ? "ccccccccccc" : "bbbbbbbbbbb";
      document.querySelector("#secondary").insertAdjacentHTML("beforeend",
        '<div id="related"><yt-lockup-view-model><a href="/watch?v='+id+'">Video</a><yt-thumbnail-overlay-progress-bar-view-model><div class="ytThumbnailOverlayProgressBarProgress" style="width:'+(mode === "below" ? 74 : 75)+'%"></div></yt-thumbnail-overlay-progress-bar-view-model></yt-lockup-view-model></div>');
      player.insertAdjacentHTML("beforeend", '<a class="ytp-next-button" href="/watch?v=bbbbbbbbbbb"></a>');
      function show() {
        const button = document.createElement("button");
        button.className = "ytp-autonav-endscreen-upnext-cancel-button";
        button.onclick = () => window.cancelled++;
        player.append(button);
      }
      if (mode === "completed") {
        document.querySelector("#related").remove();
        player.querySelector(".ytp-next-button").href = "/watch?v=aaaaaaaaaaa";
      }
      if (["delayed","navigation"].includes(mode)) setTimeout(show, 75);
      else show();
      video.dispatchEvent(new Event("ended"));
      if (mode === "navigation") window.dispatchEvent(new Event("yt-navigate-start"));
    }, scenario);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.cancelled), ["threshold","delayed","completed"].includes(scenario) ? 1 : 0);
  });
}

test("whole-strip hiding follows standalone quick actions into and out of fullscreen", async t => {
  const page = await openFixture(t, { hideFullscreenQuickActions: true });
  await page.evaluate(() => {
    const strip = document.createElement("yt-player-quick-action-buttons");
    strip.innerHTML = "<button>Like</button>";
    document.querySelector("#movie_player").append(strip);
    document.querySelector("ytd-watch-metadata").append(strip.cloneNode(true));
  });
  const playerButton = page.locator("#movie_player yt-player-quick-action-buttons button");
  assert.equal(await playerButton.isVisible(), true);
  await page.locator(".ytp-fullscreen-button").click();
  await page.waitForFunction(() => document.fullscreenElement === document.querySelector("#movie_player"));
  assert.equal(await playerButton.isVisible(), false);
  assert.notEqual(await page.locator("ytd-watch-metadata yt-player-quick-action-buttons")
    .evaluate(node => getComputedStyle(node).display), "none");
  await page.evaluate(() => document.exitFullscreen());
  await playerButton.waitFor({ state: "visible" });
});
