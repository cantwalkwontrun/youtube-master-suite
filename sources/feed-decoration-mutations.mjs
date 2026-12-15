// Text-only updates from the Return YouTube Dislike decoration do not change
// video metadata when the decoration is outside native metadata/badge hosts.
// Keep structural changes and ambiguous placements on the normal path.
export function isUnrelatedFeedDecorationMutation(mutation) {
  const target = mutation.target;
  // The reason bar has no light-DOM content. Native metadata and other
  // siblings added or removed in the same record still need classification.
  if (mutation.type === 'childList' && mutation.addedNodes.length + mutation.removedNodes.length === 1) {
    const node = mutation.addedNodes[0] || mutation.removedNodes[0];
    if (node?.shadowRoot && node.classList.contains('ytms-filter-reasons') && !node.firstChild) return true;
  }
  if (mutation.type !== 'childList' || !target?.matches?.('.return-youtube-dislike')) return false;
  if ([...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType !== 3)) return false;
  if (!target.closest('ytd-rich-grid-media,yt-lockup-view-model,ytd-video-renderer,ytd-grid-video-renderer')) return false;
  return !target.closest('a[href],button,[role="button"],ytd-badge-supported-renderer,yt-badge-view-model,badge-shape,yt-badge-shape,.badge,.badge-label,.ytBadgeShapeBadgeText,.yt-badge-shape__text,.ytThumbnailOverlayBadgeViewModelHost,ytd-thumbnail-overlay-time-status-renderer,yt-thumbnail-overlay-badge-view-model,yt-thumbnail-bottom-overlay-view-model,[overlay-style],#metadata-line,#metadata,.yt-content-metadata-view-model__metadata-text,.ytContentMetadataViewModelMetadataText,yt-lockup-metadata-view-model,yt-lockup-metadata-view-model-wiz,ytd-video-meta-block,.yt-lockup-metadata-view-model__title');
}
