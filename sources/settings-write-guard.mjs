// Language: en-GB. Serialise saves and detect a stale Tampermonkey cache.
export function createSettingsWriteGuard({ locks, getCoordinationStorage, getValue, setValue, getMainRecord, newRevision,
  recoverInterrupted = false, protectWrite, key = 'yt-master-suite.settings-write.v1' }) {
  const conflict = () => ({ ok: false, conflict: true,
    error: 'Saved settings are still synchronising or changed in another tab. Keep your draft and try again.' });
  // Never expose recovery data to the page. A new instance can finish a
  // failed confirmation only with the exact proof saved in protected storage.
  const recoveryKey = key.replace(/(:recovered)?$/, '.interrupted$1');
  let pendingReceipt = null;
  function rememberFailure() {
    if (recoverInterrupted && !protectWrite && pendingReceipt) {
      try { setValue(recoveryKey, JSON.stringify(pendingReceipt)); } catch { /* Same-tab retry still works. */ }
    }
    return unconfirmed();
  }
  const unconfirmed = () => ({ ok: false, conflict: true, unconfirmed: true,
    error: 'The settings were written but could not be confirmed. Keep this tab open and retry here to finish the save.' });
  let recoveryReceipt = null;
  try {
    // After clearing site data, a newly opened tab can re-establish the opaque
    // marker from its initial protected receipt. Existing tabs cannot do this.
    if (getCoordinationStorage().getItem(key) === null) recoveryReceipt = getValue(key, null);
  } catch { /* The settings remain readable if coordination storage is unavailable. */ }
  function matchingProof(revision, value, previous) {
    if (!recoverInterrupted || typeof revision !== 'string' || !revision) return null;
    const proof = getValue(recoveryKey, null);
    if (typeof proof !== 'string' || !proof) return null;
    let saved;
    try { saved = JSON.parse(proof); } catch { return null; }
    return saved?.revision === revision && saved.value === value && saved.previous === previous &&
      saved.receipt === JSON.stringify({ revision, value }) ? saved : null;
  }
  async function writeSettings(write, coordinate = callback => callback(), checks = []) {
    if (typeof locks?.request !== 'function') {
      return { ok: false, error: 'This browser cannot coordinate safe settings saves. Your draft is still open.' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await locks.request(key, { signal: controller.signal }, () => coordinate(() => {
        let coordination, revision, rawReceipt, before, next;
        const restoreRevision = () => {
          if (coordination.getItem(key) !== next) return false;
          if (revision === null) coordination.removeItem(key);
          else coordination.setItem(key, revision);
          return true;
        };
        const confirmReceipt = (after, receipt) => {
          const confirmed = () => getValue(key, null) === receipt &&
            getMainRecord() === after && coordination.getItem(key) === next;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              if (coordination.getItem(key) !== next || getMainRecord() !== after) return false;
              const current = getValue(key, null);
              if (current === receipt) return confirmed();
              if (current !== rawReceipt) return false;
              setValue(key, receipt);
              if (confirmed()) return true;
            } catch {
              // A synchronous storage error can occur just before or after
              // writing the receipt. Recheck our reservation before retrying.
            }
          }
          return confirmed();
        };
        try {
          coordination = getCoordinationStorage();
          revision = coordination.getItem(key);
          rawReceipt = getValue(key, null);
          before = getMainRecord();
          if (!pendingReceipt) pendingReceipt = matchingProof(revision, before, rawReceipt);
          if (pendingReceipt) {
            const pending = pendingReceipt;
            if (revision === pending.revision && before === pending.value && rawReceipt === pending.previous) {
              next = revision;
              if (!confirmReceipt(before, pending.receipt)) return unconfirmed();
              rawReceipt = pending.receipt;
              next = undefined;
            }
            // Do not clear another revision's evidence.
            if (recoverInterrupted && rawReceipt === pending.receipt &&
                getValue(recoveryKey, null) === JSON.stringify(pending)) {
              try { setValue(recoveryKey, null); } catch { /* A committed revision supersedes its proof. */ }
            }
            pendingReceipt = null;
          }
          const committed = JSON.parse(rawReceipt);
          if (revision === null && committed && committed.value === before && rawReceipt === recoveryReceipt) {
            coordination.setItem(key, committed.revision);
            revision = coordination.getItem(key);
          }
          recoveryReceipt = null;
          if (revision !== (committed?.revision ?? null) || (committed && committed.value !== before)) return conflict();

          // Publish only an opaque revision before writing. A stale cache cannot
          // pass until both its private receipt and its actual record agree.
          next = newRevision();
          coordination.setItem(key, next);
          if (coordination.getItem(key) !== next) return conflict();
          let staged, prepared = false, preparedValue;
          const prepare = value => {
            prepared = false;
            if (value === before) return; // Includes rollback to the original.
            if (coordination.getItem(key) !== next || getMainRecord() !== before ||
                getValue(key, null) !== rawReceipt) throw Error('Settings changed before writing');
            const receipt = JSON.stringify({ revision: next, value });
            staged = JSON.stringify({ revision: next, value, previous: rawReceipt, receipt });
            setValue(recoveryKey, staged);
            if (getValue(recoveryKey, null) !== staged || coordination.getItem(key) !== next ||
                getMainRecord() !== before || getValue(key, null) !== rawReceipt) throw Error('Cannot protect changes');
            preparedValue = value;
            prepared = true;
          };
          const result = protectWrite ? protectWrite(prepare, write) : write();
          const after = getMainRecord();
          if (after === before) {
            if (!restoreRevision()) return conflict();
          } else {
            // A storage adapter can catch a failed preparation and return a
            // failure result while another writer has changed the record.
            if (protectWrite && (!prepared || preparedValue !== after)) return conflict();
            const receipt = JSON.stringify({ revision: next, value: after });
            pendingReceipt = { revision: next, value: after, previous: rawReceipt, receipt };
            if (!confirmReceipt(after, receipt)) return rememberFailure();
            pendingReceipt = null;
          }
          if (staged) {
            try {
              if (getValue(recoveryKey, null) === staged) setValue(recoveryKey, null);
            } catch { /* The committed receipt or restored revision supersedes the proof. */ }
          }
          // Nested saves finish from the inside out. Check earlier records
          // again after receipt and journal writes, while all locks are held.
          if (result?.ok && protectWrite) {
            const expectedRevision = after === before ? revision : next;
            const expectedReceipt = after === before ? rawReceipt : JSON.stringify({ revision: next, value: after });
            checks.push(() => coordination.getItem(key) === expectedRevision &&
              getValue(key, null) === expectedReceipt && getMainRecord() === after);
            if (!checks.every(check => check())) return conflict();
          }
          return result;
        } catch {
          if (pendingReceipt) return rememberFailure();
          // Release only our own failed reservation when neither the protected
          // record nor its receipt changed. Ambiguous partial writes stay blocked.
          try {
            if (next !== undefined && getMainRecord() === before && getValue(key, null) === rawReceipt) restoreRevision();
          } catch { /* Preserve the failure when storage cannot be inspected safely. */ }
          return { ok: false, error: 'Settings could not be confirmed in protected storage. Keep your draft and review the saved settings before retrying.' };
        }
      }));
    } catch { return conflict(); }
    finally { clearTimeout(timer); }
  }
  // UI hint only. Proof is checked again under the lock before any repair.
  writeSettings.hasPendingConfirmation = () => {
    try { return Boolean(matchingProof(getCoordinationStorage().getItem(key), getMainRecord(), getValue(key, null))); }
    catch { return false; }
  };
  return writeSettings;
}
