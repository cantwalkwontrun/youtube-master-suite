function getCombinedCss() {
  return STYLE_ORDER.filter((id) => styleParts.has(id))
    .map((id) => `/* ${id} */\n${styleParts.get(id)}`)
    .join("\n\n");
}

// Observe only the two owned sheets and their immediate containers. A healthy
// module registry can outlive a replaced head or a cleared style element.
const managedStyles = new Map();
let styleObserver, observedHead;
let repairWindow = 0, repairs = 0;

function observeStyleTargets() {
  observedHead = document.head;
  const children = { childList: true };
  const targets = new Map([[document.documentElement, children]]);
  if (observedHead) targets.set(observedHead, children);
  for (const node of managedStyles.keys()) {
    targets.set(node, { childList: true, characterData: true, subtree: true });
  }
  styleObserver.replaceRegistrations(targets);
}

function recoverStyles() {
  const parent = document.head || document.documentElement;
  if (!parent || !managedStyles.size) return;
  if (observedHead !== document.head) observeStyleTargets();
  for (const [node, css] of managedStyles) {
    if (node.isConnected && node.firstChild?.length) continue;
    // Bound retries if another extension continually strips injected CSS.
    const now = performance.now();
    if (now - repairWindow >= 1000) { repairWindow = now; repairs = 0; }
    if (repairs >= 8) return;
    repairs++;
    if (!node.firstChild?.length) node.textContent = css;
    if (!node.isConnected) parent.appendChild(node);
  }
}

function watchStyle(node, css) {
  if (typeof SharedMutationObserver !== "function") return;
  const known = managedStyles.has(node);
  managedStyles.set(node, css);
  if (!known) {
    styleObserver ??= new SharedMutationObserver(recoverStyles);
    observeStyleTargets();
  }
  return () => {
    if (!managedStyles.delete(node)) return;
    if (managedStyles.size) observeStyleTargets();
    else { styleObserver.disconnect(); observedHead = null; }
  };
}

let unwatchCombinedStyle;

function requestStyleRender() {
  styleRenderPending = true;
  if (!batchDepth) renderStyles();
}

function renderStyles() {
  styleRenderPending = false;
  const css = getCombinedCss();
  if (!css) {
    unwatchCombinedStyle?.();
    unwatchCombinedStyle = null;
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
    unwatchCombinedStyle?.();
    styleElement = document.createElement("style");
    styleElement.id = "yt-master-suite-style";
    parent.appendChild(styleElement);
    restored = true;
  }
  if (restored || styleElement.textContent !== css) {
    styleElement.textContent = css;
    unwatchCombinedStyle = watchStyle(styleElement, css);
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
