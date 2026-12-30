// The six persistence channels share lock/recovery semantics. Custom JS uses
// protected GM directly, while settings and the corner share the same transaction.
export function connectSuiteStorage({ suite, storage, storageApis, protectRecord,
  setProtectedRecord, createCustomJavascript, createSettingsWriteGuard, window, document }) {
  function guard(record, key, getMainRecord = () => storage.getItem(record)) {
    return createSettingsWriteGuard({
      recoverInterrupted: true, protectWrite: protectRecord(storage.namespaceKey(record)),
      key, locks: window.navigator.locks, getCoordinationStorage: () => window.localStorage,
      getValue: storageApis.getValue, setValue: storageApis.setValue, getMainRecord,
      newRevision: () => window.crypto.randomUUID(),
    });
  }

  const coordinationKey = storage.namespaceKey;
  const customJavascriptWriteKey = coordinationKey('yt-master-suite.custom-javascript-write.v1');
  const customJavascriptKey = 'yt-master-suite.custom-javascript.v1';
  suite.customJavascript = createCustomJavascript({ document, window,
    getValue: (key, fallback) => storageApis.getValue(key === customJavascriptKey ? coordinationKey(key) : key, fallback),
    setValue: (key, value) => setProtectedRecord(coordinationKey(key), value),
    coordination: { key: customJavascriptWriteKey, getRevision: () => window.localStorage.getItem(customJavascriptWriteKey) },
    write: guard(customJavascriptKey, customJavascriptWriteKey, () => storageApis.getValue(coordinationKey(customJavascriptKey), null)),
  });
  const writeMainSettings = guard(suite.settings.key, coordinationKey('yt-master-suite.settings-write.v1'));
  suite.writeCorner = guard(suite.settings.cornerKey, coordinationKey('yt-master-suite.corner-write.v1'));
  // Every main save/restore also writes the corner. Share its lock with the
  // live player control, including when a tab's protected GM cache is delayed.
  suite.writeSettings = (write, coordinate) => {
    const checks = [];
    return writeMainSettings(write, callback => suite.writeCorner(callback,
      coordinate && (run => coordinate(run, undefined, checks)), checks), checks);
  };
  suite.writeChannelFilters = guard(suite.channelAge.key, coordinationKey('yt-master-suite.channel-filters-write.v1'));
  suite.writeMarker = guard(suite.playheadMarker.key, coordinationKey('yt-master-suite.marker-write.v1'));
  suite.writeUpdateSource = guard(suite.updates.key, coordinationKey('yt-master-suite.update-source-write.v1'));

  suite.hasPendingRestore = () => [writeMainSettings, suite.writeCorner, suite.writeChannelFilters]
    .some(guard => guard.hasPendingConfirmation());
}
