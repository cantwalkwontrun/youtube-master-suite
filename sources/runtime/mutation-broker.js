function dispatchMutations(mutations) {
  // This map is replaced, never mutated, when registrations change.
  const batch = prepareMutationBatch(mutations, nativeLogicalObserverStates.values());
  flushPreservedMutationBatches();
  deliverMutationBatch(batch);
}

function snapshotLogicalMutationObservers(activeObservers) {
  return new Map(
    activeObservers.map((observer) => [
      observer,
      {
        observer,
        generation: observer.generation,
        types: mutationTypes(observer.registrations),
        registrations: cloneLogicalMutationRegistrations(
          observer.registrations,
        ),
      },
    ]),
  );
}

function mutationTypes(registrations) {
  const types = new Set();
  for (const options of registrations.values()) {
    if (options.attributes) types.add("attributes");
    if (options.childList) types.add("childList");
    if (options.characterData) types.add("characterData");
    if (types.size === 3) break;
  }
  return types;
}

function prepareMutationBatch(records, observerStates, preserved = false) {
  let filterTime = 0;
  const sample = performanceMonitor.batch(records.length);
  const deliveries = [];
  const started = DIAGNOSTICS.enabled ? now() : 0;
  // A detached subtree can be observed directly before it is inserted.
  // Walk backwards only if a later tree edit could affect an earlier record.
  let paths;
  if (records.length > 1 && records.some((record, i) => i > 0 && record.type === "childList" &&
      (record.removedNodes?.length || record.addedNodes?.length))) {
    const parents = new Map(), cached = new Map();
    for (let i = records.length - 1; i >= 0; i--) {
      const record = records[i];
      if (parents.size) {
        let path = cached.get(record.target);
        if (!path) {
          path = new Set();
          for (let node = record.target; node && !path.has(node); node = parents.has(node) ? parents.get(node) : node.parentNode) {
            path.add(node);
          }
          cached.set(record.target, path);
        }
        (paths ||= new Map()).set(record, path);
      }
      if (record.type === "childList") {
        // Inserting or removing children cannot change their parent's own
        // ancestry. Keep that exact path across a run of sibling updates.
        if (cached.size !== 1 || !cached.has(record.target)) cached.clear();
        for (const node of record.addedNodes || []) parents.set(node, null);
        for (const node of record.removedNodes || []) parents.set(node, record.target);
      }
    }
  }
  // Resolve all recipients before any callback can change the live tree.
  for (const state of observerStates) {
    const { observer, generation, registrations } = state;
    if (!observer.active || observer.generation !== generation) continue;
    const filterStart = DIAGNOSTICS.enabled ? now() : 0;
    const matches = records.filter(record => state.types.has(record.type) && mutationMatchesRegistrations(
      registrations, record, RUNTIME_ERRORS_ATTRIBUTE, paths?.get(record),
    ));
    if (DIAGNOSTICS.enabled) {
      const elapsed = now() - filterStart;
      filterTime += elapsed;
      recordDiagnosticMeasurement(observer.ownerId, "mutation:filter", records.length, elapsed);
    }
    if (matches.length) deliveries.push({ observer, generation, matches });
  }
  if (DIAGNOSTICS.enabled) recordDiagnosticMeasurement("suite",
    preserved ? "mutation:preserved-dispatch" : "mutation:dispatch-overhead",
    records.length, Math.max(0, now() - started - filterTime));
  return { deliveries, sample };
}

function deliverMutationBatch({ deliveries, sample }) {
  for (const { observer, generation, matches } of deliveries) {
    if (!observer.active || observer.generation !== generation) continue;
    const callbackStart = sample ? now() : 0;
    try {
      if (DIAGNOSTICS.enabled) runWithDiagnostics(observer.ownerId, "mutation", matches.length, () => observer.callback(matches, observer));
      else observer.callback(matches, observer);
    } catch (error) {
      reportModuleError(
        observer.ownerId,
        "mutation observer callback",
        error,
      );
    } finally {
      if (sample) performanceMonitor.record(sample, observer.ownerId, matches.length, now() - callbackStart);
    }
  }
}

function preserveNativeMutationRecords(records) {
  if (!records.length) return;
  const observerStates = [...nativeLogicalObserverStates.values()].filter(
    ({ observer, generation }) =>
      observer.active && observer.generation === generation,
  );
  if (!observerStates.length) return;

  // Resolve before a later move changes which subtree owns the record.
  const batch = prepareMutationBatch(records, observerStates, true);
  if (!batch.deliveries.length) return;
  preservedMutationBatches.push(batch);
  if (preservedMutationFlushPending) return;
  preservedMutationFlushPending = true;
  queueMicrotask(flushPreservedMutationBatches);
}

function flushPreservedMutationBatches() {
  preservedMutationFlushPending = false;
  const batches = preservedMutationBatches.splice(0);
  for (const batch of batches) deliverMutationBatch(batch);
}

function requestMutationRefresh() {
  mutationRefreshPending = true;
  if (!batchDepth) refreshNativeMutationObserver();
}

function refreshNativeMutationObserver() {
  mutationRefreshPending = false;
  const activeObservers = [...sharedMutationObservers].filter(
    (observer) => observer.active,
  );
  if (!activeObservers.length) {
    nativeMutationObserver?.disconnect();
    nativeMutationObserver = null;
    nativeMutationCoverage = null;
    nativeLogicalObserverStates = new Map();
    return;
  }

  const requestedCoverage = buildMutationCoverage(activeObservers);
  const requestedLogicalObserverStates =
    snapshotLogicalMutationObservers(activeObservers);
  if (
    nativeMutationObserver &&
    mutationCoverageCovers(nativeMutationCoverage, requestedCoverage)
  ) {
    preserveNativeMutationRecords(nativeMutationObserver.takeRecords());
    nativeLogicalObserverStates = requestedLogicalObserverStates;
    return;
  }

  const replacementObserver = installReplacementMutationObserver(
    NativeMutationObserver,
    dispatchMutations,
    requestedCoverage,
    nativeMutationObserver,
    preserveNativeMutationRecords,
  );
  nativeMutationObserver = replacementObserver;
  nativeMutationCoverage = requestedCoverage;
  nativeLogicalObserverStates = requestedLogicalObserverStates;
}

class SharedMutationObserver {
  constructor(callback) {
    if (typeof callback !== "function") {
      throw new TypeError("MutationObserver callback must be a function");
    }
    this.callback = callback;
    this.ownerId = activeModuleId;
    this.registrations = new Map();
    this.active = false;
    this.generation = 0;
  }

  observe(target, options) {
    if (!target || (typeof Node === "function" && !(target instanceof Node))) {
      throw new TypeError("MutationObserver target must be a Node");
    }
    const wasActive = this.active, previous = this.registrations.get(target);
    const pending = mutationRefreshPending;
    const changed = setLogicalMutationRegistration(this.registrations, target, options);
    if (wasActive && !changed) return;
    if (!wasActive) this.generation += 1;
    this.active = true;
    setSharedMutationObserverRegistryState(sharedMutationObservers, this, true);
    try {
      requestMutationRefresh();
    } catch (error) {
      mutationRefreshPending = pending;
      if (previous) this.registrations.set(target, previous);
      else this.registrations.delete(target);
      if (!wasActive) this.generation -= 1;
      this.active = wasActive;
      setSharedMutationObserverRegistryState(sharedMutationObservers, this, wasActive);
      throw error;
    }
  }

  replaceRegistrations(registrations) {
    replaceLogicalMutationRegistrations(
      this,
      sharedMutationObservers,
      registrations,
      () =>
        refreshImmediatelyPreservingPendingState(
          () => mutationRefreshPending,
          (pending) => {
            mutationRefreshPending = pending;
          },
          refreshNativeMutationObserver,
        ),
    );
  }

  disconnect() {
    if (!this.active) return;
    clearLogicalMutationRegistrations(this.registrations);
    this.active = false;
    this.generation += 1;
    setSharedMutationObserverRegistryState(
      sharedMutationObservers,
      this,
      false,
    );
    // No new coverage is needed. Invalidate delivery immediately, then shrink
    // the shared native registration once for all teardown in this turn.
    if (!sharedMutationObservers.size || batchDepth) requestMutationRefresh();
    else if (!mutationRefreshPending) {
      mutationRefreshPending = true;
      queueMicrotask(() => {
        if (mutationRefreshPending && !batchDepth) refreshNativeMutationObserver();
      });
    }
  }

  // No takeRecords method. The shared native queue belongs to every listener.
}
