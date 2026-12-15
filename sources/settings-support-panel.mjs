// Lazy, native-DOM tools. No background work, remote storage or automatic reloads.
export function createSettingsSupportPanel(document, suite, hooks) {
  const node = (tag, text = '', attributes = {}) => {
    const element = document.createElement(tag);
    element.textContent = text;
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
  };
  const button = (id, text, primary = false) => node('button', text, {
    id: `ytms-${id}`, type: 'button', class: `text-button ${primary ? 'primary' : 'outlined-button'}`,
  });
  const root = node('div', '', { class: 'support-tools' });
  const backup = node('section', '', { 'aria-labelledby': 'ytms-backup-heading' });
  const heading = node('h3', 'Full backup and restore', { id: 'ytms-backup-heading' });
  const description = node('p', 'Download saved settings and channel upload filters for this browser profile. Unsaved edits are not included. The file includes channel names and IDs, so keep it private.', { class: 'section-note' });
  const exportButton = button('export-backup', 'Download backup');
  const fileLabel = node('label', 'Choose a backup to preview', { for: 'ytms-import-backup' });
  const fileInput = node('input', '', { id: 'ytms-import-backup', type: 'file', accept: '.json,application/json' });
  const fileField = node('div', '', { class: 'support-file-field' }); fileField.append(fileLabel, fileInput);
  const preview = node('div', '', { id: 'ytms-backup-preview', class: 'support-preview', hidden: '' });
  const backupStatus = node('p', '', { id: 'ytms-backup-status', class: 'section-note', role: 'status' });
  const actions = node('div', '', { class: 'support-actions' }); actions.append(exportButton);
  backup.append(heading, description, actions, fileField, preview, backupStatus);

  const troubleshooting = node('section', '', { 'aria-labelledby': 'ytms-support-heading' });
  const supportHeading = node('h3', 'Troubleshooting', { id: 'ytms-support-heading' });
  const supportNote = node('p', 'A local snapshot of module health and the last video-menu check. Reports exclude account data, video titles, URLs, channel IDs and raw error messages. Nothing is sent automatically. Performance samples stay separate from this report.', { class: 'section-note' });
  const refreshButton = button('refresh-support', 'Refresh report');
  const copyButton = button('copy-support', 'Copy report');
  const supportActions = node('div', '', { class: 'support-actions' }); supportActions.append(refreshButton, copyButton);
  const summary = node('p', '', { id: 'ytms-support-summary', class: 'section-note' });
  const report = node('textarea', '', {
    id: 'ytms-support-report', readonly: '', rows: '9', spellcheck: 'false', 'aria-label': 'Privacy-safe troubleshooting report',
  });
  const supportStatus = node('p', '', { id: 'ytms-support-status', class: 'section-note', role: 'status' });
  troubleshooting.append(supportHeading, supportNote, summary, supportActions, report, supportStatus);
  root.append(backup, troubleshooting);
  const monitor = suite.performanceMonitor;
  const performanceSection = node('section', '', {'aria-labelledby':'ytms-performance-heading'});
  const performanceHeading = node('h3', 'Local performance monitor', {id:'ytms-performance-heading'});
  const instructions = node('p', 'Start a 60-second sample, close settings and use YouTube normally. Return here to see which Suite components spent the most time responding to page changes. Results stay in this tab until cleared or the page unloads.', {class:'section-note'});
  const capture = button('performance-capture', 'Start sample');
  const update = button('performance-refresh', 'Refresh results');
  const clear = button('performance-clear', 'Clear results');
  const controls = node('div', '', {class:'support-actions'});
  controls.append(capture, update, clear);
  const status = node('p', '', {class:'section-note',role:'status',id:'ytms-performance-status'});
  const results = node('div', '', {id:'ytms-performance-results'});
  performanceSection.append(performanceHeading, instructions, controls, status, results);
  if (monitor) root.append(performanceSection);
  function renderPerformance() {
    if (!monitor) return;
    const sample = monitor.snapshot();
    capture.textContent = sample?.active ? 'Stop sample' : sample ? 'Start new sample' : 'Start sample';
    clear.disabled = !sample;
    update.disabled = !sample?.active;
    results.replaceChildren();
    if (!sample) {
      status.textContent = 'Off by default. No URLs, titles or account details are collected.';
      return;
    }
    status.textContent = [sample.active ? 'Recording' : 'Stopped', sample.seconds + ' s',
      sample.batches + ' batches', sample.records + ' page changes'].join(' · ');
    if (!sample.rows.length) return;
    const table = node('table');
    const header = node('tr');
    for (const label of ['Component','Calls','Changes','Total (ms)','Peak (ms)']) header.append(node('th', label, {scope:'col'}));
    const head = node('thead'), body = node('tbody');
    head.append(header);
    table.append(head, body);
    for (const row of sample.rows) {
      const tr = node('tr');
      tr.append(node('th', row.label, {scope:'row'}));
      for (const value of [row.calls,row.records,row.total.toFixed(2),row.peak.toFixed(2)]) tr.append(node('td', String(value)));
      body.append(tr);
    }
    results.append(table, node('p', 'Times cover synchronous callbacks routed through the Suite’s shared observer. Separate observers and deferred work are excluded. Peak is the longest call. Several components can respond to one change. Browser timer precision can round short calls to zero.', {class:'section-note'}));
  }
  capture.addEventListener('click', event => {
    if (!event.isTrusted || !isActive()) return;
    if (monitor.snapshot()?.active) monitor.stop();
    else monitor.start(() => { if (isActive()) renderPerformance(); });
    renderPerformance();
  });
  update.addEventListener('click', event => { if (event.isTrusted && isActive()) renderPerformance(); });
  clear.addEventListener('click', event => {
    if (!event.isTrusted || !isActive()) return;
    monitor.clear(); renderPerformance(); capture.focus();
  });

  let token = null;
  let updatePreview = null;
  let generation = 0;
  let downloadUrl = null;
  let downloadTimer = null;
  let disposed = false;
  let restoring = false;
  const isActive = () => !disposed && (typeof hooks.isActive !== 'function' || hooks.isActive());
  function clearDownload() {
    if (downloadTimer !== null) document.defaultView.clearTimeout(downloadTimer);
    if (downloadUrl) document.defaultView.URL.revokeObjectURL(downloadUrl);
    downloadUrl = null; downloadTimer = null;
  }
  function clearPreview() {
    generation++; token = null; updatePreview = null; fileInput.value = ''; preview.replaceChildren(); preview.hidden = true;
  }
  function setBackupStatus(text, error = false) {
    backupStatus.textContent = text; backupStatus.classList.toggle('support-error', error);
  }
  function refresh() {
    renderPerformance();
    const snapshot = suite.support.snapshot();
    report.value = JSON.stringify(snapshot, null, 2);
    // Descriptions are provided by the sanitising service, not page content.
    summary.textContent = snapshot.summary || 'Report refreshed. Module health describes initialisation, not every YouTube feature.';
    supportStatus.textContent = '';
    updatePreview?.();
  }
  exportButton.addEventListener('click', event => {
    if (!event.isTrusted || !isActive()) return;
    const result = suite.backup.exportData();
    if (!result.ok) { setBackupStatus(result.error, true); return; }
    try {
      clearDownload();
      const view = document.defaultView;
      downloadUrl = view.URL.createObjectURL(new view.Blob([result.text], { type: 'application/json;charset=utf-8' }));
      const link = node('a', '', { href: downloadUrl, download: 'youtube-master-suite-backup.json', hidden: '' });
      root.append(link);
      try { link.click(); } finally { link.remove(); }
      downloadTimer = view.setTimeout(clearDownload, 30000);
      setBackupStatus('Backup download requested. It contains saved settings and channel filters only.');
    } catch { clearDownload(); setBackupStatus('The backup could not be downloaded. Browser file access may be restricted.', true); }
  });
  function describeValue(value, name) {
    if (name === 'menuLayout') {
      if (value === null) return 'Use saved menu order and visibility';
      const layout = suite.menuLayout?.validate(value);
      if (!layout) return 'Unrecognised menu layout';
      const labels = suite.menuLayout.labels;
      function children(parent) {
        return layout.nodes.filter(node => node.parent === parent).map(node =>
          Object.hasOwn(labels, node.id) ? labels[node.id] + (node.visible ? '' : ' (hidden)') :
            node.name + ': [' + children(node.id) + ']').join('; ');
      }
      return children('root');
    }
    return Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? (value ? 'On' : 'Off') : String(value);
  }
  const settingName = value => value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, letter => letter.toUpperCase());
  function showPreview(result) {
    token = result.preview; preview.replaceChildren(); preview.hidden = false;
    const { settingChanges, filters, orderChanged, warning } = result.summary;
    preview.append(node('h4', 'Restore preview'), node('p', warning),
      node('p', `${settingChanges.length} ${settingChanges.length === 1 ? 'setting' : 'settings'} changed. Channel filters: ${filters.added} added, ${filters.changed} updated, ${filters.removed} removed; ${filters.total} after restore.`));
    if (orderChanged) preview.append(node('p', 'Channel filter order will change.'));
    if (settingChanges.length) {
      const details = node('details'); details.append(node('summary', 'Review setting changes'));
      const list = node('ul');
      for (const change of settingChanges) list.append(node('li', `${settingName(change.name)}: ${describeValue(change.before, change.name)} → ${describeValue(change.after, change.name)}`));
      details.append(list); preview.append(details);
    }
    const acknowledgement = node('label', '', { class: 'support-confirm' });
    const check = node('input', '', { type: 'checkbox', id: 'ytms-confirm-restore' });
    acknowledgement.append(check, document.createTextNode('Replace my saved settings and channel filters with this backup.'));
    const restore = button('restore-backup', 'Restore this backup', true); restore.disabled = true;
    const cancel = button('cancel-restore', 'Cancel restore');
    const buttons = node('div', '', { class: 'support-actions' }); buttons.append(restore, cancel);
    preview.append(acknowledgement, buttons);
    const changed = settingChanges.length || filters.added || filters.changed || filters.removed || orderChanged;
    let retry = !changed && suite.hasPendingRestore?.();
    const update = () => {
      const dirty = hooks.hasDraft();
      restore.disabled = restoring || !check.checked || (!changed && !retry) || dirty;
      if (retry) {
        restore.textContent = 'Retry confirmation';
        acknowledgement.lastChild.textContent = 'Check the restored data and confirm it without replacing any settings.';
        cancel.textContent = 'Close preview';
      }
      if (dirty) setBackupStatus('Save or discard your settings edits before restoring a backup.', true);
      else if (retry) setBackupStatus('Data written but unconfirmed. Retry confirmation to check the saved settings and channel filters.', true);
      else if (!changed) setBackupStatus('This backup already matches your saved settings and channel filters.');
      else setBackupStatus('Preview only. Nothing has been changed. Restoring will not reload or interrupt playback.');
    };
    updatePreview = update;
    check.addEventListener('change', update);
    cancel.addEventListener('click', () => {
      if (restoring) return;
      clearPreview();
      setBackupStatus(retry ? 'Confirmation pending. Choose the same backup to retry.' : 'Restore cancelled. Nothing has been changed.');
    });
    restore.addEventListener('click', async event => {
      if (!event.isTrusted || !isActive() || restoring) return;
      if (hooks.hasDraft()) { update(); return; }
      if (!check.checked || restore.disabled || !token) return;
      const confirmed = token;
      restore.disabled = fileInput.disabled = cancel.disabled = true;
      let applied = false;
      const write = () => {
        if (!isActive() || token !== confirmed || !check.checked || hooks.hasDraft()) {
          return { ok: false, error: 'The restore preview changed. Review it and try again.' };
        }
        const result = retry ? suite.backup.confirmRestore(confirmed) : suite.backup.restore(confirmed);
        applied = result.ok;
        return result;
      };
      let restored;
      restoring = true;
      try { restored = suite.writeSettings ? await suite.writeSettings(write, suite.writeChannelFilters) : write(); }
      catch { restored = { ok: false, error: 'The backup could not be restored. Review your saved settings before retrying.' }; }
      finally { restoring = fileInput.disabled = cancel.disabled = false; }
      if (token !== confirmed) return;
      if (restored.unconfirmed && (applied || retry)) {
        retry = true;
        update();
        hooks.onUnconfirmed?.();
        return;
      }
      clearPreview();
      if (!restored.ok) { setBackupStatus(restored.error, true); return; }
      hooks.onRestored(restored);
      setBackupStatus('Backup restored. Channel filters are active. Reload when ready to apply any changed settings.');
      refresh();
    });
    update();
  }
  fileInput.addEventListener('change', async () => {
    if (!isActive()) return;
    const file = fileInput.files?.[0];
    token = null; updatePreview = null; preview.replaceChildren(); preview.hidden = true;
    const request = ++generation;
    if (!file) return;
    if (file.size > 131072) { setBackupStatus('Choose a JSON backup no larger than 128 KiB.', true); return; }
    setBackupStatus('Reading backup for preview…');
    try {
      const text = await file.text();
      if (request !== generation) return;
      if (!isActive()) { fileInput.value = ''; setBackupStatus('Preview cancelled. Choose the file again.'); return; }
      const result = suite.backup.preview(text);
      if (result.ok) showPreview(result); else setBackupStatus(result.error, true);
    } catch {
      if (request !== generation) return;
      if (!isActive()) { fileInput.value = ''; setBackupStatus('Preview cancelled. Choose the file again.'); return; }
      setBackupStatus('The selected file could not be read.', true);
    }
  });
  refreshButton.addEventListener('click', refresh);
  copyButton.addEventListener('click', async event => {
    if (!event.isTrusted || !isActive()) return;
    refresh();
    const request = generation;
    try {
      const clipboard = document.defaultView.navigator.clipboard;
      if (!clipboard?.writeText) throw new Error('Clipboard unavailable');
      await clipboard.writeText(report.value);
      if (!disposed && request === generation && isActive()) supportStatus.textContent = 'Report copied. Review it before sharing.';
    } catch {
      if (disposed || request !== generation || !isActive()) return;
      report.focus(); report.select();
      supportStatus.textContent = 'Clipboard access is unavailable. The report is selected; copy it manually.';
    }
  });
  // File selection and restore acknowledgement are not unsaved preferences.
  for (const type of ['input', 'change']) root.addEventListener(type, event => event.stopPropagation());
  return Object.freeze({
    element: root,
    isSaving: () => restoring,
    refresh,
    updateDraftState() { updatePreview?.(); },
    reset() {
      disposed = false; clearPreview(); setBackupStatus('');
      report.value = ''; summary.textContent = ''; supportStatus.textContent = '';
    },
    close() { disposed = true; results.replaceChildren(); status.textContent = ''; clearPreview(); clearDownload(); },
  });
}
