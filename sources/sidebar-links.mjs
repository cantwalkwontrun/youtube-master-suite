// Discover native guide entries without moving nodes or persisting page URLs.
export function sidebarLinks(sections) {
  const links = new Map();
  const rank = link => {
    const entry = link.closest('ytd-guide-entry-renderer');
    const concealed = link.closest('[hidden],[aria-hidden="true"]') || link.style.display === 'none' || entry?.style.display === 'none';
    return (concealed ? 0 : 4) + (entry ? 2 : 0) + (link.textContent.trim() || link.title || link.getAttribute('aria-label') ? 1 : 0);
  };
  for (const anchor of sections.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('#')) continue;
    let url;
    try { url = new URL(href, 'https://www.youtube.com'); } catch { continue; }
    if (url.protocol !== 'https:') continue;
    const unavailable = anchor.closest('[inert]');
    if (unavailable && sections.contains(unavailable)) continue;
    const path = url.pathname.replace(/\/$/, '') || '/';
    const list = url.searchParams.get('list');
    let id;
    if (url.hostname === 'www.youtube.com' || url.hostname === 'youtube.com') {
      id = ({'/':'sidebarHome', '/feed/history':'sidebarHistory', '/feed/playlists':'sidebarPlaylists',
        '/feed/subscriptions':'sidebarSubscriptions'})[path];
      if (path === '/playlist' && list === 'WL') id = 'sidebarWatchLater';
    }
    if (!id) {
      // Non-security checksum for matching the same native entry after navigation.
      const video = url.searchParams.get('v');
      const converted = path === '/watch' && video && anchor.getAttribute('data-ytppl-shorts-converted') === video;
      const itemPath = converted ? '/shorts/' + video : url.pathname;
      const query = new URLSearchParams();
      for (const key of ['list','v','search_query','q']) {
        if (!converted && url.searchParams.has(key)) query.set(key,url.searchParams.get(key));
      }
      const identity = url.origin + itemPath + (url.searchParams.has('bp') ? url.search : query.size ? '?' + query : '');
      let a = 2166136261, b = 5381;
      for (const ch of identity) {
        a = Math.imul(a ^ ch.codePointAt(0), 16777619);
        b = Math.imul(b, 33) ^ ch.codePointAt(0);
      }
      id = (a >>> 0).toString(16).padStart(8,'0') + (b & 65535).toString(16).padStart(4,'0');
    }
    if (!links.has(id) || rank(anchor) > rank(links.get(id))) links.set(id, anchor);
  }
  return links;
}
