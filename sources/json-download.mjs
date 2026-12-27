// Each panel owns its own URL and expiry timer.
export function createJsonDownload(document) {
  let url = null, timer = null;
  const view = document.defaultView;
  function clear() {
    if (timer !== null) view.clearTimeout(timer);
    if (url) view.URL.revokeObjectURL(url);
    url = timer = null;
  }
  function save(parent, text, filename) {
    clear();
    url = view.URL.createObjectURL(new view.Blob([text], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.hidden = true;
    parent.append(link);
    try { link.click(); } finally { link.remove(); }
    timer = view.setTimeout(clear, 30000);
  }
  return { clear, save };
}
