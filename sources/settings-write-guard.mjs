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
  const unconfirmed = () => ({ ok: false, conflict: true, unconfirmed: true, retryRevision: pendingReceipt?.revision,
    error: 'The settings were written but could not be confirmed. Keep this tab open and retry here to finish the save.' });
  let recoveryReceipt = null, initialProof;
  try {
    // After clearing site data, a newly opened tab can re-establish the opaque
    // marker from its initial protected receipt. Existing tabs cannot do this.
    if (getCoordinationStorage().getItem(key) === null) {
      recoveryReceipt = getValue(key, null);
    }
    // Only recover the exact journal seen at startup.
    if (recoverInterrupted) initialProof = getValue(recoveryKey, null);
  } catch { /* The settings remain readable if coordination storage is unavailable. */ }
  // Only the temporary marker can authorise rolling back a staged write.
  // A completed UUID may already have newer protected data in another tab.
  const pendingPrefix = 'pending:';
  function matchingProof(revision, value, previous, includeMissing = false) {
    if (revision?.startsWith(pendingPrefix)) revision = revision.slice(pendingPrefix.length);
    if (!recoverInterrupted || (!includeMissing && !revision)) return null;
    const proof = getValue(recoveryKey, null);
    if (typeof proof !== 'string' || !proof) return null;
    let saved;
    try { saved = JSON.parse(proof); } catch { return null; }
    if (includeMissing && revision === null) revision = saved?.revision;
    return typeof revision === 'string' && revision && saved?.revision === revision && saved.value === value && saved.previous === previous &&
      saved.receipt === JSON.stringify({ revision, value }) ? saved : null;
  }
  async function writeSettings(write, coordinate = callback => callback(), checks = [], retry = null, review = null) {
    if (typeof locks?.request !== 'function') {
      return { ok: false, error: 'This browser cannot coordinate safe settings saves. Your draft is still open.' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await locks.request(key, { signal: controller.signal }, () => coordinate(() => {
        let coordination, revision, rawReceipt, before, next, replacedProof, staged;
        let missingReviewed = false;
        const restoreRevision = (reapproved = false) => {
          if (coordination.getItem(key) !== next) return false;
          if (next === revision) return true;
          if (replacedProof && staged && getValue(recoveryKey, null) === staged) setValue(recoveryKey, replacedProof);
          if (missingReviewed && !reapproved) {
            coordination.removeItem(key);
            recoveryReceipt = rawReceipt;
          } else if (revision === null) coordination.removeItem(key);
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
          if (review && before !== review.expected) return { ...conflict(),
            error: 'Saved JavaScript changed in another tab. Copy any edits you want to keep, then choose Reload saved code.' };
          if (protectWrite && recoverInterrupted && revision?.startsWith(pendingPrefix)) {
            const id = revision.slice(pendingPrefix.length);
            // Only our own unconfirmed save or the exact startup journal can repair a marker.
            const evidence = pendingReceipt?.revision === id ? JSON.stringify(pendingReceipt) : initialProof;
            const proof = JSON.parse(evidence);
            if (!id || !proof || proof.revision !== id || proof.previous !== rawReceipt ||
                proof.receipt !== JSON.stringify({ revision: id, value: proof.value }) ||
                getValue(recoveryKey, null) !== evidence || getMainRecord() !== before ||
                getValue(key, null) !== rawReceipt || coordination.getItem(key) !== revision) return conflict();
            const previous = JSON.parse(rawReceipt);
            if (proof.value === before) {
              // The record landed. Resume confirmation through the normal proof checks.
              coordination.setItem(key, id);
              revision = id;
            } else if (rawReceipt === null ? proof.original === before : previous?.value === before && previous.revision) {
              // The record never landed. A first save has no committed UUID.
              revision = previous?.revision ?? null;
              if (revision === null) coordination.removeItem(key);
              else coordination.setItem(key, revision);
            } else return conflict();
            if (coordination.getItem(key) !== revision) return conflict();
          }
          // Validate a reviewed script under the lock before repairing any receipt.
          // An edit replaces the pending script without ever enabling its old contents.
          if (!review && !retry && recoverInterrupted && revision === null && initialProof &&
              recoveryReceipt === rawReceipt) {
            const proof = matchingProof(null, before, rawReceipt, true);
            if (proof && JSON.stringify(proof) === initialProof) {
              if (coordination.getItem(key) !== null || getMainRecord() !== before ||
                  getValue(key, null) !== rawReceipt) return conflict();
              coordination.setItem(key, proof.revision);
              revision = coordination.getItem(key);
              if (revision !== proof.revision) return conflict();
            }
          }
          if (review) {
            const proof = matchingProof(revision, before, rawReceipt, true);
            if (proof && revision === null) {
              if (initialProof !== JSON.stringify(proof) || recoveryReceipt !== rawReceipt ||
                  (retry && retry.revision !== proof.revision) || coordination.getItem(key) !== null ||
                  getMainRecord() !== before || getValue(key, null) !== rawReceipt) return conflict();
              coordination.setItem(key, proof.revision);
              revision = coordination.getItem(key);
              if (revision !== proof.revision) return conflict();
            }
            if (!retry && proof) replacedProof = JSON.stringify(proof);
            pendingReceipt = null;
          }
          if (retry) {
            if (revision !== retry.revision || before !== retry.value ||
                !matchingProof(revision, before, rawReceipt)) return conflict();
            const check = retry.validate();
            if (!check?.ok) return check;
            pendingReceipt = matchingProof(revision, before, rawReceipt);
            if (!pendingReceipt) return conflict();
          }
          if (!review && !pendingReceipt) pendingReceipt = matchingProof(revision, before, rawReceipt);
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
            // Never make paused code runnable while replacing or disabling it.
            if (review && !retry && !replacedProof) {
              missingReviewed = true;
              revision = committed.revision;
            } else {
              coordination.setItem(key, committed.revision);
              revision = coordination.getItem(key);
            }
          }
          recoveryReceipt = null;
          if (replacedProof) {
            if (getValue(recoveryKey, null) !== replacedProof || coordination.getItem(key) !== revision) return conflict();
          } else if (revision !== (committed?.revision ?? null) || (committed && committed.value !== before)) return conflict();

          if (retry) {
            if (coordination.getItem(key) !== revision || getMainRecord() !== before ||
                getValue(key, null) !== rawReceipt) return conflict();
            return { ok: true };
          }

          // Publish only an opaque revision before writing. A stale cache cannot
          // pass until both its private receipt and its actual record agree.
          const commitId = newRevision();
          // Stage the proof before publishing a pending marker. Otherwise a
          // crash before prepare() would leave a reservation with no proof.
          // Replacing an unconfirmed script or restoring a missing marker must
          // keep the previous script paused until the user completes review.
          const deferReservation = protectWrite && recoverInterrupted && !replacedProof && !missingReviewed;
          next = deferReservation ? revision : commitId;
          if (!deferReservation) coordination.setItem(key, next);
          if (coordination.getItem(key) !== next) return conflict();
          let prepared = false, preparedValue;
          const prepare = value => {
            prepared = false;
            if (value === before) return; // Includes rollback to the original.
            if (coordination.getItem(key) !== next || getMainRecord() !== before ||
                getValue(key, null) !== rawReceipt) throw Error('Settings changed before writing');
            const receipt = JSON.stringify({ revision: commitId, value });
            staged = JSON.stringify({ revision: commitId, value, previous: rawReceipt, receipt,
              ...(rawReceipt === null && deferReservation ? { original: before } : {}) });
            setValue(recoveryKey, staged);
            if (getValue(recoveryKey, null) !== staged || coordination.getItem(key) !== next ||
                getMainRecord() !== before || getValue(key, null) !== rawReceipt) throw Error('Cannot protect changes');
            if (deferReservation) {
              next = pendingPrefix + commitId;
              coordination.setItem(key, next);
              if (coordination.getItem(key) !== next) throw Error('Cannot reserve changes');
            }
            preparedValue = value;
            prepared = true;
          };
          const result = protectWrite ? protectWrite(prepare, write) : write();
          const after = getMainRecord();
          if (after === before) {
            if (!restoreRevision(!!result?.ok)) return conflict();
          } else {
            // A storage adapter can catch a failed preparation and return a
            // failure result while another writer has changed the record.
            if (protectWrite && (!prepared || preparedValue !== after)) return conflict();
            if (next !== commitId) {
              if (coordination.getItem(key) !== next || getValue(recoveryKey, null) !== staged ||
                  getValue(key, null) !== rawReceipt || getMainRecord() !== after) return conflict();
              // If promotion fails the record already landed. Keep the proof
              // available for a same-tab retry, including explicit script review.
              pendingReceipt = JSON.parse(staged);
              coordination.setItem(key, commitId);
              if (coordination.getItem(key) !== commitId) return rememberFailure();
              next = commitId;
            }
            const receipt = JSON.stringify({ revision: next, value: after });
            // Keep the exact staged proof, including the original value for first-save retries.
            pendingReceipt = staged ? JSON.parse(staged) : { revision: next, value: after, previous: rawReceipt, receipt };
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
  writeSettings.pendingRevision = (value, includeMissing = false) => {
    try {
      if (getMainRecord() !== value) return null;
      return matchingProof(getCoordinationStorage().getItem(key), value, getValue(key, null), includeMissing)?.revision ?? null;
    } catch (error) {
      // A script must not be mistaken for legacy code when its proof is unreadable.
      if (includeMissing) throw error;
      return null;
    }
  };
  writeSettings.writeReviewed = (write, expected) => writeSettings(write, undefined, [], null, { expected });
  writeSettings.confirmReviewed = (revision, value) =>
    writeSettings(null, undefined, [], { revision, value, validate: () => ({ ok: true }) }, { expected: value });
  writeSettings.confirmOnly = (revision, value, validate = () => ({ ok: true })) =>
    writeSettings(null, undefined, [], { revision, value, validate });
  writeSettings.hasPendingConfirmation = () => {
    try { return Boolean(matchingProof(getCoordinationStorage().getItem(key), getMainRecord(), getValue(key, null))); }
    catch { return false; }
  };
  return writeSettings;
}
