function beginBatch() {
  batchDepth += 1;
}

function endBatch() {
  batchDepth -= 1;
  if (batchDepth > 0) return;

  if (mutationRefreshPending) refreshNativeMutationObserver();
  if (styleRenderPending) renderStyles();
}
