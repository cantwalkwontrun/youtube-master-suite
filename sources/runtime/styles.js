function getCombinedCss() {
  return STYLE_ORDER.filter((id) => styleParts.has(id))
    .map((id) => `/* ${id} */\n${styleParts.get(id)}`)
    .join("\n\n");
}

function requestStyleRender() {
  styleRenderPending = true;
  if (!batchDepth) renderStyles();
}

function renderStyles() {
  styleRenderPending = false;
  const css = getCombinedCss();
  if (!css) {
    styleElement?.remove();
    styleElement = null;
    return;
  }

  let restored = false;
  if (!styleElement?.isConnected) {
    const parent = document.head || document.documentElement;
    if (!parent) {
      styleRenderPending = true;
      return;
    }
    styleElement = document.createElement("style");
    styleElement.id = "yt-master-suite-style";
    parent.appendChild(styleElement);
    restored = true;
  }
  if (restored || styleElement.textContent !== css) {
    styleElement.textContent = css;
  }
}

function setStyle(id, css) {
  const normalisedCss = String(css || "");
  const changed = styleParts.get(id) !== normalisedCss;
  const missingElement = !styleElement?.isConnected;
  if (changed) styleParts.set(id, normalisedCss);
  if (changed || missingElement) requestStyleRender();
  return changed || missingElement;
}

function removeStyle(id) {
  if (!styleParts.delete(id)) return false;
  requestStyleRender();
  return true;
}
