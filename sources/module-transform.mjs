export function extractModuleBody(source, sourcePath) {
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

export function transformModuleBody(moduleDefinition, body) {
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
