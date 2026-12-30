function getCapture(options) {
  return typeof options === "boolean" ? options : Boolean(options?.capture);
}

function invokeEventListener(listener, event) {
  if (typeof listener === "function") {
    listener.call(globalThis, event);
    return;
  }
  listener?.handleEvent?.(event);
}

function addWindowListener(type, listener, options) {
  const ownerId = activeModuleId;
  if (!SHARED_WINDOW_EVENTS.has(type)) {
    let registeredListener = listener;
    if (DIAGNOSTICS.enabled && listener !== null &&
        (typeof listener === "function" || typeof listener === "object")) {
      let registrations = diagnosticWindowListeners.get(listener);
      if (!registrations) { registrations = new Map(); diagnosticWindowListeners.set(listener, registrations); }
      const key = String(type) + "|" + Number(getCapture(options));
      registeredListener = registrations.get(key);
      if (!registeredListener) {
        registeredListener = (event) => runWithDiagnostics(ownerId, `event:${type}`, 1, () => invokeEventListener(listener, event));
        registrations.set(key, registeredListener);
      }
    }
    globalThis.addEventListener(type, registeredListener, options);
    return;
  }

  if (listener == null || options?.signal?.aborted) return;
  const capture = getCapture(options);
  const key = type + "|" + (capture ? "capture" : "bubble");
  let group = sharedWindowListeners.get(key);
  if (!group) {
    const listeners = new Map();
    const dispatch = event => {
      beginBatch();
      try {
        // Freeze eligibility, not membership. A re-added callback has a new entry.
        for (const registeredListener of [...listeners.values()]) {
          const { listener, once } = registeredListener;
          if (listeners.get(listener) !== registeredListener) continue;
          // Another abort listener may have stopped propagation before ours ran.
          const aborted = registeredListener.signal?.aborted;
          if (once || aborted) removeWindowListener(type, listener, capture);
          if (aborted) continue;
          try {
            runWithDiagnostics(registeredListener.ownerId, `event:${type}`, 1,
              () => invokeEventListener(listener, event));
          } catch (error) {
            reportModuleError(
              registeredListener.ownerId,
              `${type} event listener`,
              error,
            );
          }
        }
      } finally {
        try {
          endBatch();
        } catch (error) {
          reportModuleError("suite", `${type} batch finalisation`, error);
        }
      }
    };
    group = { listeners, dispatch };
    globalThis.addEventListener(type, dispatch, capture);
    sharedWindowListeners.set(key, group);
  }
  if (group.listeners.has(listener)) return;
  const signal = options?.signal;
  const abort = signal && (() => removeWindowListener(type, listener, capture));
  signal?.addEventListener("abort", abort, { once: true });
  group.listeners.set(listener, { listener, ownerId, once: options?.once, signal, abort });
}

function removeWindowListener(type, listener, options) {
  const capture = getCapture(options);
  if (SHARED_WINDOW_EVENTS.has(type)) {
    const groupKey = type + "|" + (capture ? "capture" : "bubble");
    const group = sharedWindowListeners.get(groupKey);
    const entry = group?.listeners.get(listener);
    if (!entry) return;
    entry.signal?.removeEventListener("abort", entry.abort);
    group.listeners.delete(listener);
    if (!group.listeners.size) {
      globalThis.removeEventListener(type, group.dispatch, capture);
      sharedWindowListeners.delete(groupKey);
    }
    return;
  }
  const registrations = listener !== null && (typeof listener === "function" || typeof listener === "object")
    ? diagnosticWindowListeners.get(listener) : null;
  const key = String(type) + "|" + Number(capture);
  const registeredListener = registrations?.get(key) || listener;
  globalThis.removeEventListener(type, registeredListener, options);
  registrations?.delete(key);
}
