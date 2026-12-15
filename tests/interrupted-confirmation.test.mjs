import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettingsWriteGuard } from '../sources/settings-write-guard.mjs';
import { createChannelAgeService } from '../sources/channel-age.mjs';
import { createChannelAgeDialog } from '../sources/channel-age-dialog.mjs';
import { createSuiteBackup } from '../sources/suite-backup.mjs';
import { createCustomJavascript } from '../sources/custom-javascript.mjs';
import { createCustomJavascriptPanel } from '../sources/custom-javascript-panel.mjs';
import { createSettingsExtraControls } from '../sources/settings-extra-controls.mjs';
import { createSuiteUpdates } from '../sources/suite-updates.mjs';

// Exercise the real panel event handlers without a page or a userscript manager.
function controls() {
  const nodes = new Map();
  function element() {
    const events = {};
    return {
      value: '', classList: { add() {}, remove() {}, toggle() {} },
      set id(value) { this.nameId = value; nodes.set(value, this); },
      get id() { return this.nameId; },
      setAttribute(key, value) { this[key] = value; },
      addEventListener(type, callback) { events[type] = callback; },
      fire(type = 'click') { return events[type]({ currentTarget: this, isTrusted: true }); },
      append(...children) { this.lastElementChild = children.at(-1); },
      replaceChildren() {}, removeAttribute() {}, querySelector() { return element(); }, focus() {},
    };
  }
  const document = { createElement: element, createTextNode: element, createDocumentFragment: element,
    defaultView: { dispatchEvent() {}, CustomEvent: class {} } };
  return { document, element, get: id => nodes.get('ytms-' + id) };
}

function interrupted(recordKey) {
  const data = new Map();
  let failures = 2, writes = 0, revision = null, sequence = 0, prepare;
  const getValue = key => data.get(key) ?? null;
  function setValue(key, value) {
    if (key === 'receipt' && failures-- > 0) throw Error('confirmation unavailable');
    if (key === recordKey) { prepare(value); writes++; }
    data.set(key, value);
  }
  const storage = { getItem: getValue, setItem: setValue };
  const coordination = { key: 'receipt', getRevision: () => revision };
  const guard = () => createSettingsWriteGuard({
    key: coordination.key, recoverInterrupted: true, getValue, setValue,
    locks: { request: (_, options, callback) => callback() },
    getCoordinationStorage: () => ({ getItem: coordination.getRevision, setItem: (_, value) => revision = value }),
    getMainRecord: () => getValue(recordKey), newRevision: () => String(++sequence),
    protectWrite(protect, callback) { prepare = protect; try { return callback(); } finally { prepare = null; } },
  });
  return { storage, guard, getValue, setValue, coordination,
    clearMarker() { revision = null; }, failReceipts(count) { failures = count; }, get writes() { return writes; } };
}

const rule = { channelId: 'UC' + 'a'.repeat(22), name: 'Channel', maxAge: 1, unit: 'weeks', enabled: true, blocked: false };
for (const mode of ['save', 'import', 'reselect']) test('channel confirmation without rewriting after ' + mode, async () => {
  const f = interrupted('yt-master-suite.channel-age.v1');
  const service = createChannelAgeService(() => f.storage);
  const { document, get, element } = controls();
  const channelBackup = createSuiteBackup(() => f.storage, { defaults: {} }, service);
  const dialog = createChannelAgeDialog(document, service, null, { host: element(), footerHost: element(), write: f.guard(), channelBackup });
  dialog.open(mode === 'save' ? rule : null);
  async function preview() {
    const file = get('import-channels');
    file.files = [{ text: () => JSON.stringify({ format: 'youtube-master-suite-channel-filters', version: 1, language: 'en-GB', channelFilters: [rule] }) }];
    get('channel-import-mode').value = 'merge';
    await file.fire('change');
    get('confirm-channel-import').checked = true;
    get('confirm-channel-import').fire('change');
  }
  if (mode !== 'save') await preview();
  const action = () => get(mode === 'save' ? 'age-save' : 'apply-channel-import');
  assert.equal(action().disabled, false);
  await action().fire();
  assert.equal(f.guard().hasPendingConfirmation(), true);
  if (mode !== 'save') assert.equal(get('channel-import-preview').hidden, false);
  if (mode === 'reselect') await preview();
  assert.equal(action().textContent, 'Retry confirmation');
  assert.equal(action().disabled, false);
  await action().fire();
  assert.equal(f.writes, 1);
  assert.equal(f.guard().hasPendingConfirmation(), false);
  assert.deepEqual(service.read(), [rule]);
  assert.equal(dialog.hasDraft(), false);
});

test('fresh JavaScript panel requires acknowledgement and only confirms the pending source for a later load', async () => {
  const f = interrupted('yt-master-suite.custom-javascript.v1');
  const { document, get } = controls();
  const window = { URL, Function, location: { href: 'https://www.youtube.com/' }, addEventListener() {}, setTimeout: fn => fn() };
  document.removeEventListener = () => {};
  const fresh = () => createCustomJavascript({ ...f, document, window, write: f.guard() });
  const value = { enabled: true, code: 'this.ran = true;' };
  assert.equal((await fresh().save(value, null, true)).unconfirmed, true);
  const service = fresh();
  service.start();
  const baseline = service.read();
  assert.equal((await service.save({ ...value, code: 'return;' }, baseline.raw, true, baseline.pendingRevision)).conflict, true);
  assert.equal((await f.guard().confirmOnly('other', baseline.raw)).conflict, true);
  assert.equal(f.guard().hasPendingConfirmation(), true);
  const panel = createCustomJavascriptPanel(document, service);
  panel.open(); panel.selectTab('javascript');
  const save = get('custom-js-save');
  assert.equal(save.textContent, 'Retry confirmation');
  assert.equal(save.disabled, true);
  get('custom-js-acknowledge').checked = true;
  get('custom-js-acknowledge').fire('change');
  assert.equal(save.disabled, false);
  await save.fire();
  assert.equal(f.writes, 1);
  assert.equal(service.status, 'ready-next-load');
  assert.equal(window.ran, undefined);
  fresh().start();
  assert.equal(window.ran, true);
});

for (const choice of ['review', 'reload']) test('damaged source reset keeps the draft until ' + choice, async () => {
  const { document, get, element } = controls();
  let raw = null, notify;
  const storage = { getItem: () => raw, removeItem: () => raw = null, subscribe(fn) { notify = fn; } };
  const defaultSourceUrl = 'https://default.example/release-manifest.json';
  const updates = createSuiteUpdates({ getStorage: () => storage, defaultSourceUrl });
  const panel = createSettingsExtraControls(document, {}, { storage, updates, playheadMarker: { read: () => ({ ok: true, value: null }) } }, element());
  panel.open();
  const field = get('updates-source'), draft = 'https://draft.example/release-manifest.json';
  field.value = draft; field.fire('input');
  raw = JSON.stringify({ version: 1, url: 'bad' });
  notify({ key: updates.key });
  await get('updates-reset-source').fire();
  assert.equal(raw, null);
  assert.equal(field.value, draft);
  assert.equal(get('updates-save-source').disabled, true);
  const button = get('updates-' + choice + '-source');
  assert.equal(button.hidden, false);
  button.fire();
  assert.equal(field.value, choice === 'review' ? draft : defaultSourceUrl);
  assert.equal(get('updates-save-source').disabled, choice !== 'review');
});

for (const existing of [false, true]) for (const disable of [false, true]) {
  test('missing marker with interrupted JavaScript, prior receipt ' + existing + ', disable ' + disable, async () => {
    const f = interrupted('yt-master-suite.custom-javascript.v1');
    const document = new EventTarget();
    const window = { URL, Function, location: { href: 'https://www.youtube.com/' }, addEventListener() {}, setTimeout: fn => fn() };
    const fresh = () => createCustomJavascript({ ...f, document, window, write: f.guard() });
    const draft = { enabled: true, code: 'this.ran = true;' };
    if (existing) {
      f.failReceipts(0);
      assert.equal((await fresh().save({ enabled: false, code: '' }, null, false)).ok, true);
      f.failReceipts(2);
    }
    const baseline = fresh().read().raw;
    const stale = fresh();
    const failed = await fresh().save(draft, baseline, true);
    assert.equal(failed.unconfirmed, true);
    assert.equal((await stale.save({ enabled: false, code: 'return;' }, baseline, false)).conflict, true);
    assert.equal(f.guard().hasPendingConfirmation(), true);
    f.clearMarker();
    const service = fresh();
    service.start();
    assert.equal(window.ran, undefined);
    const saved = service.read();
    assert.equal(saved.pendingRevision, failed.retryRevision);
    const writes = f.writes;
    if (disable) {
      const broken = createCustomJavascript({ ...f, document, window, write: f.guard(),
        setValue(key, value) {
          // Exercise a failed write after the protected adapter prepares its proof.
          f.setValue(key, value);
          throw Error('write failed');
        } });
      assert.equal((await broken.save({ ...draft, enabled: false }, saved.raw, false)).ok, false);
      assert.equal(f.guard().hasPendingConfirmation(), true);
      fresh().start();
      assert.equal(window.ran, undefined);
    }
    const result = disable ? await service.save({ ...draft, enabled: false }, saved.raw, false)
      : await service.save(draft, saved.raw, true, saved.pendingRevision);
    assert.equal(result.ok, true);
    assert.equal(f.writes, writes + (disable ? 3 : 0));
    assert.equal(window.ran, undefined);
    fresh().start();
    assert.equal(window.ran, disable ? undefined : true);
  });
}
