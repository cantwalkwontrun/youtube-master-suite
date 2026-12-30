function publishRuntimeErrors() {
  const root = document.documentElement;
  if (!root || !runtimeErrors.length) return false;
  root.setAttribute(RUNTIME_ERRORS_ATTRIBUTE, JSON.stringify(runtimeErrors));
  return true;
}

function recordRuntimeError(ownerId, operation) {
  runtimeErrors.push({
    module: String(ownerId || "suite").slice(0, 100),
    operation: String(operation || "runtime").slice(0, 160),
  });
  if (runtimeErrors.length > MAX_RUNTIME_ERRORS) {
    runtimeErrors.splice(0, runtimeErrors.length - MAX_RUNTIME_ERRORS);
  }

  if (publishRuntimeErrors() || runtimeErrorPublishPending) return;
  runtimeErrorPublishPending = true;
  document.addEventListener(
    "readystatechange",
    () => {
      runtimeErrorPublishPending = false;
      publishRuntimeErrors();
    },
    { once: true },
  );
}

function reportModuleError(ownerId, label) {
  console.error(`[YouTube Master Suite] [${ownerId}] ${label} failed`);
  recordRuntimeError(ownerId, label);
}

function now() {
  return globalThis.performance?.now?.() ?? Date.now();
}

function recordDiagnosticMeasurement(moduleId, operation, units, elapsedMs) {
  const key = `${moduleId}:${operation}`;
  const current = diagnosticStats.get(key) || {
    module: moduleId,
    operation,
    calls: 0,
    units: 0,
    totalMs: 0,
    maxMs: 0,
  };
  current.calls += 1;
  current.units += units;
  current.totalMs += elapsedMs;
  current.maxMs = Math.max(current.maxMs, elapsedMs);
  diagnosticStats.set(key, current);
}

function runWithDiagnostics(moduleId, operation, units, callback) {
  if (!DIAGNOSTICS.enabled) {
    return callback();
  }

  const startedAt = now();
  try {
    return callback();
  } finally {
    recordDiagnosticMeasurement(
      moduleId,
      operation,
      units,
      now() - startedAt,
    );
  }
}

function getDiagnosticsSnapshot() {
  return [...diagnosticStats.values()]
    .map((entry) => ({
      ...entry,
      averageMs: entry.calls ? entry.totalMs / entry.calls : 0,
    }))
    .sort(
      (left, right) =>
        right.totalMs - left.totalMs ||
        left.module.localeCompare(right.module) ||
        left.operation.localeCompare(right.operation),
    );
}

function reportDiagnostics() {
  const snapshot = getDiagnosticsSnapshot();
  document.documentElement?.setAttribute(
    DIAGNOSTICS_ATTRIBUTE,
    JSON.stringify(snapshot),
  );
  if (snapshot.length) {
    console.table(snapshot);
  }
  return snapshot;
}

function installDiagnostics() {
  if (!DIAGNOSTICS.enabled) return;

  globalThis.__YT_MASTER_DIAGNOSTICS__ = Object.freeze({
    clear: () => {
      diagnosticStats.clear();
      reportDiagnostics();
    },
    report: reportDiagnostics,
    snapshot: getDiagnosticsSnapshot,
  });
  reportDiagnostics();
  setInterval(reportDiagnostics, DIAGNOSTICS.reportIntervalMs);
}
