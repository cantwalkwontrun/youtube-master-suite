// Language: en-GB. Native catalogue evidence only; no title or duration guesses.
export function badgeVisible(node, card) {
  if (node.closest('[hidden]')) return false;
  // Inspect just the badge branch. The suite can hide the entire card.
  for (let el = node; el && el !== card; el = el.parentElement) {
    const css = el.ownerDocument.defaultView.getComputedStyle(el);
    if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse') return false;
  }
  return true;
}

export function classifyCatalogueFilm(card) {
  const selector = 'ytd-badge-supported-renderer,ytd-badge-supported-renderer .badge,ytd-badge-supported-renderer .badge-label,.ytBadgeShapeText,.ytBadgeShapeBadgeText,.yt-badge-shape__text,.ytThumbnailOverlayBadgeViewModelHost';
  const visibleBadge = node => badgeVisible(node, card);
  const labels = [...card.querySelectorAll(selector)].filter(visibleBadge).map(node => {
    if (!node.firstElementChild) return node.textContent.trim();
    const walker = node.ownerDocument.createTreeWalker(node, 4);
    let value = '';
    for (let part = walker.nextNode(); part; part = walker.nextNode()) {
      if (visibleBadge(part.parentElement)) value += part.data;
    }
    return value.trim();
  });
  let catalogue = card.matches('ytd-movie-renderer') || [...card.querySelectorAll('ytd-movie-renderer,ytd-badge-supported-renderer .badge-style-type-ypc,ytd-badge-supported-renderer .badge-style-type-ypc-green,ytd-badge-supported-renderer .badge-style-type-ypc-transparent')].some(visibleBadge);
  const nativeData = node => {
    try { return typeof node?.componentProps?.data === 'function' ? node.componentProps.data() : (node?.inst || node?.polymerController || node)?.data; }
    catch { return null; }
  };
  const inspectBadge = badge => {
    badge = badge?.metadataBadgeRenderer || badge;
    if (!/^BADGE_STYLE_TYPE_YPC(?:_GREEN|_TRANSPARENT)?$/.test(badge?.style || '')) return;
    catalogue = true;
    if (typeof badge.label === 'string') labels.push(badge.label.trim());
  };
  for (const node of [card, card.querySelector('ytd-rich-grid-media'), card.querySelector('yt-lockup-view-model')].filter(Boolean)) {
    const model = nativeData(node);
    if (model?.movieRenderer || model?.content?.movieRenderer) catalogue = true;
    for (const candidate of [model, model?.videoRenderer, model?.content?.videoRenderer, model?.movieRenderer, model?.content?.movieRenderer])
      if (Array.isArray(candidate?.badges)) candidate.badges.slice(0, 8).forEach(inspectBadge);
  }
  for (const node of [...card.querySelectorAll('ytd-badge-supported-renderer')].filter(visibleBadge).slice(0, 8)) {
    const data = nativeData(node);
    (Array.isArray(data) ? data.slice(0, 8) : [data]).forEach(inspectBadge);
  }
  const free = labels.some(label => /^(?:Free(?: with ads)?|Gratis|Gratuit|Kostenlos|Gratuito|Grátis)$/iu.test(label));
  const paid = labels.some(label => /^(?:Buy or rent|Pay to watch|(?:Buy|Rent)(?: from)?(?:\s+.*)?|[£$€]\s*\d[\d.,]*)$/i.test(label));
  const rating = labels.some(label => /^(?:U|PG|12A?|15|18|G|PG-13|R|NC-17|TV-(?:Y7?|G|PG|14|MA)|Not rated|Unrated)$/i.test(label));
  catalogue ||= labels.some(label => /^(?:Movies?\s*(?:&|and)\s*TV|Buy or rent)$/i.test(label)) || (free || paid) && rating;
  if (!catalogue) return null;
  // Conflicting or absent price evidence is intentionally left visible.
  return free === paid ? 'unknown' : free ? 'free' : 'paid';
}
