import { connectFeatureControls } from "./sources/runtime/feature-startup.mjs";
import { presentStorageFailure } from "./sources/runtime/storage-failure.mjs";
import { createSettingsSchema } from "./sources/settings-schema.mjs";
import { sidebarLinks } from "./sources/sidebar-links.mjs";
import { connectSuiteStorage } from "./sources/runtime/storage.mjs";
import { validateCanonicalInventory } from "./sources/source-inventory.mjs";
import { modules } from "./sources/runtime/module-config.mjs";
import { coverageHelpers } from "./sources/runtime/mutation-coverage.mjs";
import { createJsonDownload } from './sources/json-download.mjs';
import { extractMetadata } from "./verify-userscript-metadata.mjs";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSuiteSettings } from "./sources/suite-settings.mjs";
import { createMenuLayout } from "./sources/menu-layout.mjs";
import { createMenuEditor } from "./sources/menu-editor.mjs";
import { createChannelLookup } from "./sources/channel-lookup.mjs";
import { createFeatureCatalogue } from "./sources/feature-catalogue.mjs";
import { installDeArrowGuard } from "./sources/dearrow-guard.mjs";
import { installPlayerControls } from "./sources/player-controls.mjs";
import { badgeVisible, classifyCatalogueFilm } from './sources/catalogue-film.mjs';
import { installDiscoveryControls } from "./sources/discovery-controls.mjs";
import { isUnrelatedFeedDecorationMutation } from "./sources/feed-decoration-mutations.mjs";
import { installLayoutControls } from "./sources/layout-controls.mjs";
import { installCompactNativeQueue } from "./sources/compact-native-queue.mjs";
import { installMiniplayerControls } from "./sources/miniplayer-controls.mjs";
import { installMembershipOffers } from "./sources/membership-offers.mjs";
import { installFeedbackConfirmation } from "./sources/feedback-confirmation.mjs";
import { installCurrentQueueMenu } from "./sources/current-queue-menu.mjs";
import { installQueueHeaderActions } from "./sources/queue-header-actions.mjs";
import { installQueueCollapse } from "./sources/queue-collapse.mjs";
import { installNativeMenuVisibility } from "./sources/native-menu-visibility.mjs";
import { installWatchLaterControls } from "./sources/watch-later-controls.mjs";
import { createSettingsDialog } from "./sources/settings-panel-dom.mjs";
import { createChannelAgeService } from "./sources/channel-age.mjs";
import { createChannelAgeDialog } from "./sources/channel-age-dialog.mjs";
import { createSuiteBackup } from "./sources/suite-backup.mjs";
import { createSuiteSupport } from "./sources/suite-support.mjs";
import { createPerformanceMonitor } from "./sources/performance-monitor.mjs";
import { createSettingsSupportPanel } from "./sources/settings-support-panel.mjs";
import { installVideoMenu } from "./sources/video-menu.mjs";
import { createQueueMenuBindings } from "./sources/queue-menu-bindings.mjs";
import { rejectYouTubeOptionalCookies } from "./sources/youtube-cookie-consent.mjs";
import { installPlayerPresentation } from "./sources/player-presentation.mjs";
import { createPlayheadMarker } from "./sources/playhead-marker.mjs";
import { createSuiteUpdates } from "./sources/suite-updates.mjs";
import { createSettingsExtraControls } from "./sources/settings-extra-controls.mjs";
import { createIsolatedStorage } from "./sources/isolated-storage.mjs";
import { initialiseIsolatedStorage } from "./sources/storage-bootstrap.mjs";
import { createSettingsWriteGuard } from "./sources/settings-write-guard.mjs";
import { createCustomJavascript } from "./sources/custom-javascript.mjs";
import { createCustomJavascriptPanel } from "./sources/custom-javascript-panel.mjs";
import { scopeStorageApis } from "./sources/storage-context.mjs";

const MASTER_VERSION = "1.2.222";
const featureInstallers = {
  playerControls: installPlayerControls, discoveryControls: installDiscoveryControls,
  deArrowGuard: installDeArrowGuard, layoutControls: installLayoutControls,
  miniplayerControls: installMiniplayerControls, membershipOffers: installMembershipOffers,
  feedbackConfirmation: installFeedbackConfirmation, currentQueueMenu: installCurrentQueueMenu,
  queueHeaderActions: installQueueHeaderActions, queueCollapse: installQueueCollapse,
  nativeMenuVisibility: installNativeMenuVisibility, watchLaterControls: installWatchLaterControls,
};
const suiteDirectory = dirname(fileURLToPath(import.meta.url));
const outputPath = join(suiteDirectory, "youtube-master-suite.user.js");
const releaseManifestPath = join(suiteDirectory, "release-manifest.json");
const sourceLockPath = join(suiteDirectory, "sources.lock.json");

const BUILD_USAGE =
  "Usage: node build-master.mjs [--check | --self-test]";

function parseBuildArguments(arguments_) {
  const allowedArguments = new Set(["--check", "--self-test"]);
  if (
    arguments_.some((argument) => !allowedArguments.has(argument)) ||
    new Set(arguments_).size !== arguments_.length ||
    arguments_.length > 1
  ) {
    throw new Error(BUILD_USAGE);
  }

  return {
    checkOnly: arguments_[0] === "--check",
    selfTestMode: arguments_[0] === "--self-test",
  };
}

const { checkOnly, selfTestMode } = parseBuildArguments(
  process.argv.slice(2),
);
const sourceLock = JSON.parse(readFileSync(sourceLockPath, "utf8"));
if (sourceLock.schemaVersion !== 2) {
  throw new Error(`Unsupported source-lock schema ${sourceLock.schemaVersion}`);
}

validateCanonicalInventory(sourceLock, suiteDirectory);

function normaliseNewlines(value) {
  return value.replace(/\r\n/g, "\n");
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function getLockedSource(moduleDefinition) {
  const lockedSource = sourceLock.modules?.[moduleDefinition.id];
  if (!lockedSource) {
    throw new Error(`Missing source lock for ${moduleDefinition.id}`);
  }
  return lockedSource;
}

async function readModuleSource(moduleDefinition) {
  const lockedSource = getLockedSource(moduleDefinition);
  if (!/^[0-9a-f]{64}$/.test(lockedSource.sha256)) {
    throw new Error(`${moduleDefinition.id}: invalid locked source hash`);
  }

  const source = normaliseNewlines(
    readFileSync(join(suiteDirectory, lockedSource.path), "utf8"),
  );
  if (sha256(source) !== lockedSource.sha256) {
    throw new Error(
      `${moduleDefinition.id}: canonical source does not match its locked hash; ` +
        "run refresh-source-lock.mjs after reviewing the source change",
    );
  }
  if (extractMetadata(source, "version") !== lockedSource.version) {
    throw new Error(
      `${moduleDefinition.id}: canonical source version does not match its lock`,
    );
  }

  return {
    sourcePath: lockedSource.path,
    source,
  };
}


function extractModuleBody(source, sourcePath) {
  const metadataEnd = "// ==/UserScript==";
  const metadataEndIndex = source.indexOf(metadataEnd);
  if (metadataEndIndex === -1) {
    throw new Error(`${sourcePath}: userscript metadata end not found`);
  }

  let body = source.slice(metadataEndIndex + metadataEnd.length).trim();
  const openingPatterns = ["(function () {", "(() => {"];
  const opening = openingPatterns.find((pattern) => body.startsWith(pattern));
  if (!opening) throw new Error(`${sourcePath}: unsupported outer wrapper`);

  body = body.slice(opening.length).trimStart();
  if (!body.endsWith("})();")) {
    throw new Error(`${sourcePath}: unsupported wrapper ending`);
  }

  return body.slice(0, -5).trimEnd();
}

function replaceExactly(source, before, after, description) {
  const firstIndex = source.indexOf(before);
  if (firstIndex === -1) throw new Error(`Missing transform: ${description}`);
  if (source.indexOf(before, firstIndex + before.length) !== -1) {
    throw new Error(`Ambiguous transform: ${description}`);
  }
  return source.slice(0, firstIndex) + after + source.slice(firstIndex + before.length);
}

const simpleEnsureStyles = `  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = buildCss();
    (document.head || document.documentElement).appendChild(style);
  }`;

const scrollEnsureStyles = `  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = buildCss();

    (document.head || document.documentElement).appendChild(style);
  }`;

const playerPreferencesEnsureStyles = `  function ensureStyles() {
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
  }`;

const watchLayoutStyles = `  function ensureStyle() {
    const css = isWatchPath() ? buildCss() : buildQueueCompatibilityCss();
    if (!css) {
      removeStyle();
      return;
    }

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }

    if (style.textContent !== css) style.textContent = css;
  }

  function removeStyle() {
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }`;

const queueDragMarkerStyles = `    function setMarkerStyle(css) {
      const style = document.createElement("style");
      style.id = "tm-youtube-watch-layout-cleaner-drag";
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
      return style;
    }

    function removeMarkerStyle(style) {
      style?.remove();
    }`;

const queueStepStandaloneStyles = `    let style = null;
    if (sharedStyle) suite.setStyle('watchLayoutCleanerQueueSteps', stepCss);
    else {
      style = document.createElement('style'); style.id = 'ywlc-queue-step-style'; style.textContent = stepCss;
      (document.head || document.documentElement).append(style);
    }`;

const watchLayoutSidebarCss = [
  '@media (min-width: ${px(CONFIG.queueLayoutBreakpointPx + 1)}) {',
  '  ${TWO_COLUMN_WATCH_FLEXY_SELECTOR}{',
  '    --ytd-watch-flexy-sidebar-width: ${px(CONFIG.sidebarWidthPx)} !important;',
  "  }",
  "}",
].join("\n");

const consolidatedWatchLayoutSidebarCss = [
  '@media (min-width: ${px(CONFIG.queueLayoutBreakpointPx + 1)}) {',
  '  ${WATCH_FLEXY_SELECTOR}{',
  '    --tm-yw-sidebar-width: ${px(CONFIG.sidebarWidthPx)} !important;',
  '    --ytd-watch-flexy-sidebar-width: ${px(CONFIG.sidebarWidthPx)} !important;',
  "  }",
  "",
  '  ${watchFlexyChildSelector("#secondary.ytd-watch-flexy")}{',
  '    flex: 0 0 ${px(CONFIG.sidebarWidthPx)} !important;',
  '    width: ${px(CONFIG.sidebarWidthPx)} !important;',
  '    min-width: ${px(CONFIG.sidebarWidthPx)} !important;',
  '    max-width: ${px(CONFIG.sidebarWidthPx)} !important;',
  "  }",
  "",
  '  ${TWO_COLUMN_WATCH_FLEXY_SELECTORS.map((watchSelector) => `${watchSelector}[${EMPTY_SECONDARY_RAIL_ATTRIBUTE}="1"] #secondary.ytd-watch-flexy`).join(",\\n  ")}{',
  "    flex: 0 0 0 !important;",
  "    width: 0 !important;",
  "    min-width: 0 !important;",
  "    max-width: 0 !important;",
  "  }",
  "}",
].join("\n");

function transformModuleBody(moduleDefinition, body) {
  if (["commentCleaner", "feedUiCleaner", "miniplayerButtonRestorer", "playerPreferencesLite", "scrollMiniplayer", "watchLayoutCleaner"].includes(moduleDefinition.id)) {
    const configBlock = body.match(/  const CONFIG = \{[\s\S]*?\n  \};/);
    if (!configBlock) throw new Error(`${moduleDefinition.id}: missing settings integration point`);
    body = replaceExactly(body, configBlock[0], configBlock[0] +
      `\n  Object.assign(CONFIG, suite.settings.overrides(${JSON.stringify(moduleDefinition.id)}, CONFIG));`,
      `${moduleDefinition.id}: validated preference overrides`);
  }
  let transformed = body.replace(
    /\bwindow\s*\.\s*addEventListener\s*\(/g,
    "suite.addWindowListener(",
  ).replace(/\bwindow\s*\.\s*removeEventListener\s*\(/g, "suite.removeWindowListener(");

  if (moduleDefinition.id === "miniplayerButtonRestorer") {
    transformed = replaceExactly(
      transformed,
      simpleEnsureStyles,
      `  function ensureStyles() {
    suite.setStyle("${moduleDefinition.id}", buildCss());
  }`,
      "Miniplayer Button Restorer stylesheet",
    );
  }

  if (moduleDefinition.id === "playerPreferencesLite") {
    transformed = replaceExactly(transformed, "    return hasPayToWatchText(card, fields);", "    return hasPayToWatchText(card, fields) && !suite.classifyFilm(card);", "Catalogue film preference owns catalogue price filtering");
    transformed = replaceExactly(
      transformed,
      playerPreferencesEnsureStyles,
      `  function ensureStyles() {
    const css = buildCss();
    if (!css.trim()) {
      suite.removeStyle("${moduleDefinition.id}");
      return;
    }

    if (suite.setStyle("${moduleDefinition.id}", css)) {
      schedulePlayerLayoutRefreshAttempts();
    }
  }`,
      "Player Preferences Lite stylesheet",
    );
  }

  if (moduleDefinition.id === "scrollMiniplayer") {
    transformed = replaceExactly(
      transformed,
      scrollEnsureStyles,
      `  function ensureStyles() {
    suite.setStyle("${moduleDefinition.id}", buildCss());
  }`,
      "Scroll Miniplayer stylesheet",
    );
  }

  if (moduleDefinition.id === "watchLayoutCleaner") {
    transformed = replaceExactly(
      transformed,
      "  installQueuePlayNext();",
      "  installQueuePlayNext({ suite, uniqueVideos: suite.settings.initial.uniqueQueueVideos, menuBindings: suite.queueMenuBindings });",
      "Native queue uniqueness preferences and verified menu bindings",
    );
    transformed = replaceExactly(
      transformed,
      watchLayoutStyles,
      `  function ensureStyle() {
    const css = isWatchPath() ? buildCss() : buildQueueCompatibilityCss();
    if (!css) {
      removeStyle();
      return;
    }

    suite.setStyle("${moduleDefinition.id}", css);
  }

  function removeStyle() {
    suite.removeStyle("${moduleDefinition.id}");
  }`,
      "Watch Layout Cleaner stylesheet",
    );
    transformed = replaceExactly(
      transformed,
      queueDragMarkerStyles,
      `    function setMarkerStyle(css) {
      suite.setStyle("watchLayoutCleanerDrag", css);
      return true;
    }

    function removeMarkerStyle(style) {
      if (style) suite.removeStyle("watchLayoutCleanerDrag");
    }`,
      "Queue drag marker shared stylesheet",
    );
    transformed = replaceExactly(
      transformed,
      queueStepStandaloneStyles,
      `    suite.setStyle('watchLayoutCleanerQueueSteps', stepCss);`,
      "Queue step controls shared stylesheet",
    );
    transformed = replaceExactly(
      transformed,
      `    const sharedStyle = typeof suite !== 'undefined' && typeof suite.setStyle === 'function' && typeof suite.removeStyle === 'function';\n`,
      "",
      "Queue step controls shared stylesheet capability",
    );
    transformed = replaceExactly(
      transformed,
      `      if (sharedStyle) suite.removeStyle('watchLayoutCleanerQueueSteps');\n      else style?.remove();`,
      `      suite.removeStyle('watchLayoutCleanerQueueSteps');`,
      "Queue step controls shared stylesheet disposal",
    );
    transformed = replaceExactly(
      transformed,
      watchLayoutSidebarCss,
      consolidatedWatchLayoutSidebarCss,
      "SponsorBlock queue width consolidation",
    );
  }

  if (/\bwindow\s*\.\s*addEventListener\s*\(/.test(transformed)) {
    throw new Error(`${moduleDefinition.source}: window listener transform failed`);
  }
  if (
    /\bdocument\s*\.\s*createElement\s*\(\s*["']style["']\s*\)/.test(
      transformed,
    )
  ) {
    throw new Error(`${moduleDefinition.source}: stylesheet transform incomplete`);
  }

  // The combined stylesheet replaces the standalone style elements. Keep
  // the original identifier only if a module still references it.
  if (transformed.match(/\bSTYLE_ID\b/g)?.length === 1) {
    transformed = transformed.replace(/^  const STYLE_ID = "[^"]+";\n/m, "");
  }
  return transformed;
}

if (selfTestMode) {
  const { runTransformSelfTests } = await import("./sources/build-self-tests.mjs");
  runTransformSelfTests({ BUILD_USAGE, parseBuildArguments, transformModuleBody });
  process.exit(0);
}

const sourceModules = await Promise.all(
  modules.map(async (moduleDefinition) => {
    const { sourcePath, source } = await readModuleSource(moduleDefinition);
    const canonicalDefinition = {
      ...moduleDefinition,
      source: sourcePath,
    };
    const body = transformModuleBody(
      canonicalDefinition,
      extractModuleBody(source, sourcePath),
    );

    return {
      ...canonicalDefinition,
      version: extractMetadata(source, "version"),
      body,
    };
  }),
);

// Keep standalone fallbacks in the input scripts, but emit their identical
// registration helper once. Do not silently combine divergent implementations.
let registrationHelper;
for (const module of sourceModules) {
  const helper = module.body.match(/^  function replaceObserverRegistrations\([^\n]*\) \{[\s\S]*?^  \}$/m)?.[0];
  if (!helper) continue;
  if (registrationHelper && helper !== registrationHelper) throw new Error('Observer helpers differ');
  registrationHelper = helper;
  module.body = module.body.replace(helper, '');
}

// Standalone modules need their own helpers. In the bundle only share
// identical bodies and pass each module's own watch visibility policy.
function shareModuleHelper(pattern, canonical, replacement) {
  const bodies = [];
  for (const module of sourceModules) {
    const match = module.body.match(pattern);
    if (!match) continue;
    bodies.push(canonical(match));
    module.body = module.body.replace(match[0], replacement(match));
  }
  if (bodies.length !== 2 || bodies[0] !== bodies[1]) {
    throw new Error("Expected two equivalent helpers for " + pattern);
  }
  return bodies[0];
}
const renderedElementHelper = shareModuleHelper(
  /^  const isRenderedElement = \(element\) => \{[\s\S]*?^  \};/m,
  match => match[0], () => "",
);
const watchSelectionHelper = shareModuleHelper(
  /^  function (getActiveWatchFlexy|getWatchFlexy)\(\) \{[\s\S]*?^  \}/m,
  ([body, name]) => body.replace(name + "()", "selectWatchFlexy(isRenderedWatchFlexy)"),
  ([, name]) => "  function " + name + "() { return selectWatchFlexy(isRenderedWatchFlexy); }",
);

// The standalone queue handlers are also evaluated independently in fixtures.
// Share their target check only when all three still agree on its semantics.
const queueMatcher = source => source.match(/const matches = target => target && typeof target === 'object' &&[\s\S]*?;/)?.[0];
const queueTargetCheck = queueMatcher(installVideoMenu.toString());
function shareQueueCheck(source, id) {
  const local = queueMatcher(source);
  const canonical = text => text?.replace(/\s+/g, ' ');
  if (!local || canonical(local.replaceAll(id, 'id')) !== canonical(queueTargetCheck)) {
    throw new Error("Queue target checks differ");
  }
  return source.replace(local, "const matches = target => matchesQueueTarget(target, " + id + ");");
}
const watchLayout = sourceModules.find(module => module.id === "watchLayoutCleaner");
watchLayout.body = shareQueueCheck(watchLayout.body, "id");

const moduleSwitches = sourceModules
  .map(({ id }) => `    ${id}: true,`)
  .join("\n");

const moduleInitialisers = sourceModules
  .map(
    ({ id, label, phase, version, body }) => `
  suite.registerModule(
    ${JSON.stringify(id)},
    ${JSON.stringify(`${label} v${version}`)},
    ${JSON.stringify(phase)},
    () => {
      const MutationObserver = class extends suite.SharedMutationObserver {
        constructor(callback) {
          super(callback);
          this.ownerId = ${JSON.stringify(id)};
        }
      };
${/\bGM_addStyle\s*\(/.test(body) ? `      const GM_addStyle = (css) => suite.setStyle(${JSON.stringify(id)}, css);\n` : ""}

${body
  .split("\n")
  .map((line) => (line ? `      ${line}` : ""))
  .join("\n")}
    },
  );`,
  )
  .join("\n");

const runtimeMutationCoverageHelpers = coverageHelpers
  .map((helper) =>
    helper
      .toString()
      .split("\n")
      .map((line) => (line ? `  ${line}` : ""))
      .join("\n"),
  )
  .join("\n\n");

const settingsAssets = Object.fromEntries(["css", "logo", "playerLogo"].map((name) => {
  const path = name === "css" ? "assets/settings-panel.css" : name === "logo"
    ? "assets/YouTube_Master_Suite_Logo.svg" : "assets/YouTube_Master_Suite_Logo_Monochrome.svg";
  const content = normaliseNewlines(readFileSync(join(suiteDirectory, path), "utf8"));
  if (name !== "css" && (/<(?:script|image|foreignObject)\b|\bon\w+\s*=|\b(?:href|src)\s*=|<!DOCTYPE|<!ENTITY/i.test(content))) {
    throw new Error("The suite logo must be a self-contained, passive vector asset");
  }
  return [name, name !== "css" ? `data:image/svg+xml;base64,${Buffer.from(content).toString("base64")}` : content];
}));

const recommendedExtensions = JSON.parse(readFileSync(join(suiteDirectory, "assets/recommended-extensions.json"), "utf8"));
const recommendedExtensionIds = ["ryd", "sponsorblock", "dearrow", "ublock"];
if (!Array.isArray(recommendedExtensions) || recommendedExtensions.length !== recommendedExtensionIds.length) {
  throw new Error("The recommended extensions list must contain exactly four entries");
}
for (const [index, extension] of recommendedExtensions.entries()) {
  if (extension?.id !== recommendedExtensionIds[index] ||
      !["name", "description", "note", "url", "logo"].every(key => typeof extension[key] === "string" && extension[key].length > 0)) {
    throw new Error("Invalid recommended extension entry");
  }
  const url = new URL(extension.url);
  const logo = extension.logo.match(/^data:(image\/(?:png|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (url.protocol !== "https:" || url.username || url.password || !logo) {
    throw new Error("Recommended extensions require HTTPS links and embedded logos");
  }
  const image = Buffer.from(logo[2], "base64");
  if (!image.length || image.length > 32768 || image.toString("base64") !== logo[2]) {
    throw new Error("Invalid or oversized recommended extension logo");
  }
  if (logo[1] === "image/svg+xml" &&
      /<(?:script|image|foreignObject)\b|\bon\w+\s*=|\b(?:href|src)\s*=|<!DOCTYPE|<!ENTITY|url\s*\(|@import/i.test(image.toString("utf8"))) {
    throw new Error("Recommended extension SVG logos must be passive and self-contained");
  }
  if (logo[1] === "image/png" && !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error("Invalid recommended extension PNG logo");
  }
}
settingsAssets.recommendedExtensions = recommendedExtensions;

const licence = normaliseNewlines(readFileSync(join(suiteDirectory, "LICENSE"), "utf8")).trimEnd();
// Shared declarations are compiled into the one private userscript scope.
// Keep them as ordinary JS so syntax checks, editors and tests see the actual code.
function runtimeSection(name) {
  const path = join(suiteDirectory, "sources", "runtime", name + ".js");
  return normaliseNewlines(readFileSync(path, "utf8")).trimEnd().replace(/^(.+)/gm, "  $1");
}

const output = normaliseNewlines(`// ==UserScript==
// @name         YouTube Master Suite
// @namespace    youtube.master-suite
// @version      ${MASTER_VERSION}
// @description  Video mirroring, volume and quality controls, scrolling miniplayer, fullscreen comments, play next in queue, queue layout, feed and comment cleanup, colour settings, clean video links and optional-cookie rejection.
// @author       cantwalkwontrun
// @license      MIT
// @updateURL    https://github.com/cantwalkwontrun/youtube-master-suite/releases/latest/download/youtube-master-suite.user.js
// @downloadURL  https://github.com/cantwalkwontrun/youtube-master-suite/releases/latest/download/youtube-master-suite.user.js
// @match        https://www.youtube.com/*
// @match        https://consent.youtube.com/*
// @run-at       document-start
// @sandbox      raw
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_removeValueChangeListener
// @noframes
// ==/UserScript==

${licence.split("\n").map(line => line ? "// " + line : "//").join("\n")}
// Extension logos retain their original licences. See assets/recommended-extensions.NOTICE.txt.

(async () => {
  "use strict";
  if (window.top !== window) return;

  const rejectYouTubeOptionalCookies = ${rejectYouTubeOptionalCookies.toString()};
  rejectYouTubeOptionalCookies(window, document);
  // Consent pages need only the rejection action, not player/feed modules.
  if (window.location.hostname !== "www.youtube.com") return;

  const MASTER_VERSION = ${JSON.stringify(MASTER_VERSION)};
  const EXPECTED_MODULE_COUNT = ${sourceModules.length};
  const HEALTH_ATTRIBUTE = "data-yt-master-suite";
  const ENABLED_MODULES = Object.freeze({
${moduleSwitches}
  });
  const DIAGNOSTICS = Object.freeze({
    enabled: false,
    reportIntervalMs: 30000,
  });
  const DIAGNOSTICS_ATTRIBUTE = "data-yt-master-diagnostics";
  const RUNTIME_ERRORS_ATTRIBUTE = "data-yt-master-runtime-errors";
  const MAX_RUNTIME_ERRORS = 20;

  const NativeMutationObserver = globalThis.MutationObserver;
  const SHARED_WINDOW_EVENTS = new Set([
    "pageshow",
    "yt-navigate-finish",
    "yt-navigate-start",
    "yt-page-data-updated",
  ]);
  const STYLE_ORDER = [
${sourceModules.flatMap(({ id }) => id === "watchLayoutCleaner" ? [id, "watchLayoutCleanerDrag", "watchLayoutCleanerQueueSteps"] : [id]).map(id => `    ${JSON.stringify(id)},`).join("\n")}
  ];
  const sharedWindowListeners = new Map();
  const diagnosticWindowListeners = new WeakMap();
  const sharedMutationObservers = new Set();
  const styleParts = new Map();
  const idleModules = [];
  const preservedMutationBatches = [];
  const registeredModuleIds = new Set();
  const moduleStates = new Map();
  const diagnosticStats = new Map();
  const performanceMonitor = (${createPerformanceMonitor.toString()})(now, globalThis);
  globalThis.addEventListener("pagehide", performanceMonitor.clear);
  const runtimeErrors = [];
  let nativeMutationObserver = null;
  let nativeMutationCoverage = null;
  let nativeLogicalObserverStates = new Map();
  let styleElement = null;
  let batchDepth = 0;
  let activeModuleId = "suite";
  let mutationRefreshPending = false;
  let preservedMutationFlushPending = false;
  let runtimeErrorPublishPending = false;
  let styleRenderPending = false;

${runtimeMutationCoverageHelpers}
${registrationHelper || ""}

${renderedElementHelper}
${watchSelectionHelper}

${runtimeSection("diagnostics")}

${runtimeSection("batch")}

${runtimeSection("window-events")}

${runtimeSection("mutation-broker")}

${runtimeSection("styles")}

${runtimeSection("lifecycle")}

  ${queueTargetCheck.replace("const matches = target", "const matchesQueueTarget = (target, id)")}
  ${badgeVisible.toString()}
  ${createJsonDownload.toString()}
  const createFeatureCatalogue = ${createFeatureCatalogue.toString()};
  const createMenuLayout = ${createMenuLayout.toString()};
  const menuLayout = createMenuLayout();
  ${createSettingsSchema.toString()}
  ${sidebarLinks.toString()}
  const createSuiteSettings = ${createSuiteSettings.toString()};
  const createChannelAgeService = ${createChannelAgeService.toString()};
  const createSettingsWriteGuard = ${createSettingsWriteGuard.toString()};
  let storage;
  let storageApis;
${runtimeSection("protected-write")}
  const openSuiteStorage = recoverEmpty => (${initialiseIsolatedStorage.toString()})({
    createAdapter: ${createIsolatedStorage.toString()},
    adapterOptions: { ...storageApis, getLegacyStorage: () => window.localStorage,
      setValue: setProtectedRecord,
    },
    locks: navigator.locks, recoverEmpty,
  });
  try {
    storageApis = (${scopeStorageApis.toString()})({
      info: typeof GM_info === 'object' ? GM_info : null,
      getValue: typeof GM_getValue === 'function' ? GM_getValue : null,
      setValue: typeof GM_setValue === 'function' ? GM_setValue : null,
      addValueChangeListener: typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : null,
      removeValueChangeListener: typeof GM_removeValueChangeListener === 'function' ? GM_removeValueChangeListener : null,
    });
    storage = await openSuiteStorage(false);
  } catch (error) {
    (${presentStorageFailure.toString()})(document, error, openSuiteStorage);
    return;
  }
  const suite = {
    version: MASTER_VERSION,
    storage,
    playerVolume: {
      read: () => storageApis.getValue("yt-master-suite.player-volume.v1", null),
      write: value => storageApis.setValue("yt-master-suite.player-volume.v1", value),
    },
    SharedMutationObserver,
    addWindowListener,
    removeWindowListener,
    registerModule,
    reportModuleError,
    removeStyle,
    setStyle,
    settings: createSuiteSettings(() => storage, () => Boolean(document.documentElement?.hasAttribute("dark")), createFeatureCatalogue(), menuLayout),
    menuLayout,
    isUnrelatedFeedDecorationMutation: ${isUnrelatedFeedDecorationMutation.toString()},
    createMenuEditor: ${createMenuEditor.toString()},
    classifyFilm: ${classifyCatalogueFilm.toString()},
    channelAge: createChannelAgeService(() => storage),
    createChannelAgeDialog: ${createChannelAgeDialog.toString()},
    installVideoMenu: ${shareQueueCheck(installVideoMenu.toString(), "id")},
    installPlayerPresentation: ${installPlayerPresentation.toString()},
    settingsAssets: ${JSON.stringify(settingsAssets)},
    createSettingsDialog: ${createSettingsDialog.toString()},
    performanceMonitor,
    createSettingsSupportPanel: ${createSettingsSupportPanel.toString()},
    createSettingsExtraControls: ${createSettingsExtraControls.toString()},
    createCustomJavascriptPanel: ${createCustomJavascriptPanel.toString()},
  };
  if (suite.settings.initial.uniqueQueueVideos) {
    suite.queueMenuBindings = (${createQueueMenuBindings.toString()})({ document, window });
  }
  suite.channelLookup = (${createChannelLookup.toString()})({ fetch: (...args) => window.fetch(...args), origin: location.origin });
  suite.backup = (${createSuiteBackup.toString()})(() => storage, suite.settings, suite.channelAge);
  suite.support = (${createSuiteSupport.toString()})(document, MASTER_VERSION, Object.keys(ENABLED_MODULES), ${JSON.stringify(Object.keys(featureInstallers))});
  suite.playheadMarker = (${createPlayheadMarker.toString()})({ document, window, getStorage: () => storage, subscribeStorage: storage.subscribe });
  suite.updates = (${createSuiteUpdates.toString()})({
    getStorage: () => storage, installedVersion: MASTER_VERSION,
    defaultSourceUrl: 'https://github.com/cantwalkwontrun/youtube-master-suite/releases/latest',
    fetch: (...args) => window.fetch(...args),
  });
  (${connectSuiteStorage.toString()})({
    suite, storage, storageApis, protectRecord, setProtectedRecord, createSettingsWriteGuard,
    document, window, createCustomJavascript: ${createCustomJavascript.toString()},
  });

  (${connectFeatureControls.toString()})(suite, document, window, ${installCompactNativeQueue.toString()}, {
      ${Object.entries(featureInstallers).map(([id, install]) => id + ': ' + (install === installCurrentQueueMenu ? shareQueueCheck(install.toString(), 'current.videoId') : install.toString())).join(',\n      ')}
  });

  installDiagnostics();
${moduleInitialisers}

  if (!publishHealthMarker()) {
    document.addEventListener("readystatechange", publishHealthMarker, {
      once: true,
    });
  }
  startIdleModules();
  suite.customJavascript.start();
})();
`);

const releaseManifest = `${JSON.stringify(
  {
    schemaVersion: 1,
    name: "YouTube Master Suite",
    version: MASTER_VERSION,
    source: "youtube-master-suite.user.js",
    sha256: sha256(output),
    bytes: Buffer.byteLength(output, "utf8"),
    characters: output.length,
    registeredModules: sourceModules.length,
  },
  null,
  2,
)}\n`;

if (checkOnly) {
  const existingOutput = readFileSync(outputPath, "utf8");
  if (existingOutput !== output) {
    throw new Error(
      `${outputPath} is stale; run node build-master.mjs before publishing`,
    );
  }
  const existingReleaseManifest = readFileSync(releaseManifestPath, "utf8");
  if (existingReleaseManifest !== releaseManifest) {
    throw new Error(
      `${releaseManifestPath} is stale; run node build-master.mjs before publishing`,
    );
  }
  console.log(`Verified ${outputPath}`);
} else {
  writeFileSync(outputPath, output, "utf8");
  writeFileSync(releaseManifestPath, releaseManifest, "utf8");
  console.log(`Wrote ${outputPath}`);
  console.log(`Wrote ${releaseManifestPath}`);
}
console.log(`SHA-256 ${sha256(output)}`);
