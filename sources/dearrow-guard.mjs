// DeArrow reuses an image before its next frame is ready. Only suppress a frame
// we have seen belonging to another Home video. Never change either image URL.
export function installDeArrowGuard({ document, window, MutationObserver = window.MutationObserver }) {
  const custom = 'img.cbCustomThumbnailCanvas';
  const box = 'yt-thumbnail-view-model,ytd-thumbnail';
  const marker = 'data-ytms-stale-frame';
  const fallback = 'data-ytms-original-frame';
  const frames = new WeakMap();
  const style = document.createElement('style');
  style.textContent = `
    ytd-rich-grid-renderer img.cbCustomThumbnailCanvas[${marker}] { display:none!important }
    ytd-rich-grid-renderer img[${fallback}] { display:block!important }
  `;
  const videoId = href => {
    try {
      const url = new URL(href, window.location.href);
      const id = url.searchParams.get('v');
      return url.origin === window.location.origin && url.pathname === '/watch' &&
        /^[\w-]{11}$/.test(id || '') ? id : null;
    } catch { return null; }
  };
  function sync(parent) {
    if (!parent?.isConnected || !parent.closest(box)) return;
    const image = parent.querySelector(':scope > img.cbCustomThumbnailCanvas');
    const original = parent.querySelector(':scope > img:not(.cbCustomThumbnailCanvas)');
    const link = parent.closest('a[href]') || parent.closest(box).querySelector('a#thumbnail');
    const id = link?.closest('ytd-rich-grid-renderer') && videoId(link.href);
    let stale = false;
    if (image && id) {
      const src = image.getAttribute('src');
      let frame = frames.get(image);
      if (src && frame?.src !== src) {
        frame = { src, id, replacing: !!frame && (frame.id !== id || frame.replacing) };
        frames.set(image, frame);
      }
      if (frame?.replacing && image.complete && image.naturalWidth) frame.replacing = false;
      stale = !!frame && (frame.id !== id || !src || frame.replacing);
    }
    image?.toggleAttribute(marker, stale);
    if (original) {
      const nativeId = (original.currentSrc || original.src).match(/\/vi(?:_webp)?\/([\w-]{11})\//)?.[1];
      original.toggleAttribute(fallback, stale && (!nativeId || nativeId === id));
    }
  }
  const onImage = event => {
    if (event.target.localName === 'img' && (event.target.matches(custom) || event.target.parentElement?.querySelector(custom))) sync(event.target.parentElement);
  };
  const observer = new MutationObserver(records => {
    const parents = new Set();
    for (const {target, attributeName, addedNodes, removedNodes} of records) {
      if (attributeName === 'href' && target.localName === 'a') {
        if (!target.firstElementChild || !target.closest('ytd-rich-grid-renderer')) continue;
        for (const image of target.querySelectorAll(custom)) parents.add(image.parentElement);
      } else if (attributeName === 'src' && target.localName === 'img') {
        if (target.matches(custom) || target.hasAttribute(fallback)) parents.add(target.parentElement);
      } else if (!attributeName) {
        // A detached wrapper can finish loading before it joins the grid.
        for (const node of addedNodes) {
          if (!node.firstElementChild || !node.isConnected) continue;
          for (const image of node.querySelectorAll(custom)) parents.add(image.parentElement);
        }
        for (const nodes of [addedNodes, removedNodes]) {
          for (const node of nodes) {
            if (node.localName === 'img' && (node.matches(custom) || target.querySelector?.(custom))) parents.add(target);
          }
        }
      }
    }
    for (const parent of parents) sync(parent);
  });
  function stop() {
    observer.disconnect();
    document.removeEventListener('load', onImage, true);
    document.removeEventListener('error', onImage, true);
    if (!style.isConnected) return;
    style.remove();
    for (const el of document.querySelectorAll(`[${marker}],[${fallback}]`)) {
      el.removeAttribute(marker);
      el.removeAttribute(fallback);
    }
  }
  function start() {
    if (!['/', '/feed/recommended'].includes(window.location.pathname)) return stop();
    if (style.isConnected) return;
    (document.head || document.documentElement).append(style);
    document.addEventListener('load', onImage, true);
    document.addEventListener('error', onImage, true);
    observer.observe(document, {subtree:true, childList:true, attributes:true, attributeFilter:['href','src']});
    for (const image of document.querySelectorAll(custom)) sync(image.parentElement);
  }
  window.addEventListener('yt-navigate-start', stop, true);
  window.addEventListener('yt-navigate-finish', start, true);
  window.addEventListener('pagehide', stop, true);
  window.addEventListener('pageshow', start, true);
  start();
}
